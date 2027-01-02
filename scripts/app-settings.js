'use strict';

// android/build.gradle and the podspec start this to read the app's settings. They use only the last line, because a
// configuration file can print something as well.
const main = require('./lib/main');
const { appSettings } = require('./lib/settings');

main(async ([appDir]) => {
  console.log(`\n${JSON.stringify(appSettings(appDir))}`);
});
