'use strict';

/**
 * Installs the example app, starts it, and reads the results of its checks from the log.
 *
 * Usage: node self-test.js android <file.apk>   on the connected phone or emulator. With several,
 *                                               set ANDROID_SERIAL
 *        node self-test.js ios <folder.app>     on the simulator that runs, or else on a new one
 */
const { execFileSync, spawn } = require('node:child_process');
const readline = require('node:readline');

const main = require('./lib/main');

const LIMIT = 180_000;
const MARK = '[self-test] ';
const ANDROID_ID = 'pythonmobilereactnative.example';
const IOS_ID = 'org.reactjs.native.example.PythonMobileExample';

const run = (command, ...args) =>
  execFileSync(command, args, { encoding: 'utf8' });

const platforms = {
  android(apk) {
    run('adb', 'install', '-r', apk);
    run('adb', 'shell', 'am', 'force-stop', ANDROID_ID);
    return {
      // Only what comes from now on, without deleting the log of a phone.
      log: [
        'adb',
        'logcat',
        '-v',
        'raw',
        '-T',
        '1',
        '-s',
        'ReactNativeJS:V',
        'AndroidRuntime:E',
      ],
      start: () =>
        run('adb', 'shell', 'am', 'start', '-n', `${ANDROID_ID}/.MainActivity`),
    };
  },
  ios(app) {
    const device = simulator();
    run('xcrun', 'simctl', 'install', device, app);
    return {
      log: [
        ...[
          'xcrun',
          'simctl',
          'spawn',
          device,
          'log',
          'stream',
          '--style',
          'compact',
        ],
        ...['--predicate', `eventMessage CONTAINS "${MARK}"`],
      ],
      start: () => launch(device),
    };
  },
};

/** A simulator that has just started can ignore the first request. */
function launch(device) {
  const request = ['simctl', 'launch', '--terminate-running-process', device];
  for (let attempt = 1; ; attempt += 1) {
    try {
      execFileSync('xcrun', [...request, IOS_ID], { timeout: 120_000 });
      return;
    } catch (error) {
      if (attempt === 3) throw error;
      console.log('The simulator did not start the app. Trying again.');
    }
  }
}

function simulator() {
  const list = (...args) =>
    JSON.parse(run('xcrun', 'simctl', 'list', '--json', ...args));
  const devices = Object.values(list('devices', 'available').devices).flat();
  const running = devices.find(({ state }) => state === 'Booted');
  if (running) return running.udid;
  const { runtimes } = list('runtimes', 'available');
  const system = runtimes.filter(({ platform }) => platform === 'iOS').at(-1);
  const phone = system.supportedDeviceTypes.find(
    ({ productFamily }) => productFamily === 'iPhone'
  );
  const device = run(
    ...[
      'xcrun',
      'simctl',
      'create',
      'python-mobile',
      phone.identifier,
      system.identifier,
    ]
  ).trim();
  run('xcrun', 'simctl', 'bootstatus', device, '-b');
  return device;
}

async function selfTest([platform, app]) {
  if (!platforms[platform] || !app)
    throw new Error('Usage: self-test.js android|ios <app>');
  const { log, start } = platforms[platform](app);
  const reader = spawn(log[0], log.slice(1), {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let timer;
  try {
    // The log has to be open before the app writes to it.
    await new Promise((resolve) => setTimeout(resolve, 2000));
    start();
    // Only now, because a new simulator can need minutes to start an app.
    timer = setTimeout(() => reader.kill(), LIMIT);
    for await (const line of readline.createInterface({
      input: reader.stdout,
    })) {
      if (line.includes('FATAL EXCEPTION')) throw new Error('The app crashed.');
      const position = line.indexOf(MARK);
      // `log stream` repeats the search text first.
      if (position === -1 || line.includes('Filtering the log data')) continue;
      const text = line.slice(position + MARK.length);
      console.log(text);
      const done = text.match(/^DONE (\d+) passed, (\d+) failed/);
      if (done) {
        if (done[1] === '0' || done[2] !== '0')
          throw new Error('The self-test failed.');
        return;
      }
    }
    throw new Error(`The app wasn't done after ${LIMIT / 1000} seconds.`);
  } finally {
    clearTimeout(timer);
    reader.kill();
  }
}

main(selfTest);
