'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const { download } = require('./download');
const { cacheDir, checkout, release } = require('./settings');
const { readFromZip } = require('./zip');

/** This computer's system and processor, as python-mobile names them. */
function computer(platform = process.platform, arch = process.arch) {
  const system = { darwin: 'macos', win32: 'windows' }[platform] ?? platform;
  const processor = { arm64: 'aarch64', x64: 'x86_64' }[arch] ?? arch;
  return `${system}-${processor}`;
}

/**
 * Returns the path of uv, which runs Python tools and brings Python along. So nobody has to install
 * anything: https://docs.astral.sh/uv/
 */
async function uv() {
  if (process.env.PYTHON_MOBILE_UV) return process.env.PYTHON_MOBILE_UV;
  const name = process.platform === 'win32' ? 'uv.exe' : 'uv';
  const target = path.join(cacheDir(), `uv-${release.uv.version}`, name);
  if (fs.existsSync(target)) return target;
  const file = release.uv.files[computer()];
  if (!file) {
    throw new Error(
      `Python packages can't be added on this kind of computer: ${computer()}`
    );
  }
  const wheel = await download(
    file.url,
    file.sha256,
    path.join(cacheDir(), 'downloads')
  );
  fs.mkdirSync(path.dirname(target), { recursive: true });
  // Only a complete file gets the final name.
  const partial = `${target}.${process.pid}.partial`;
  const content = readFromZip(wheel, (entry) =>
    entry.endsWith(`/scripts/${name}`)
  );
  fs.writeFileSync(partial, content, { mode: 0o755 });
  fs.renameSync(partial, target);
  fs.rmSync(wheel);
  return target;
}

/** Runs the command `python-mobile` in the version that belongs to this package. */
async function pythonMobile(args) {
  let source = ['--from', `python-mobile-tools==${release.version}`];
  const own = [];
  if (checkout) {
    // Without the refresh, uv would not notice changes in the folder.
    source = ['--from', path.join(checkout, 'tools')];
    source.push('--refresh-package', 'python-mobile-tools');
    const packages = path.join(checkout, 'build', 'packages');
    if (fs.existsSync(packages)) own.push('--wheels', packages);
  }
  const { status, error } = spawnSync(
    await uv(),
    [
      ...['tool', 'run', '--quiet', '--python', release.pythonSeries],
      ...source,
      'python-mobile',
      ...args,
      ...own,
    ],
    { stdio: 'inherit' }
  );
  if (error) throw error;
  if (status !== 0)
    throw new Error(
      'The Python packages could not be added, see the message above.'
    );
}

module.exports = { computer, pythonMobile, uv };
