'use strict';

// android/build.gradle starts this to add Python packages to the app.
const main = require('./lib/main');
const { pythonMobile } = require('./lib/tools');

main(pythonMobile);
