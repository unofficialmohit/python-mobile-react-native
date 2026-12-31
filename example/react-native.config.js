const path = require('path');
const pkg = require('../package.json');
const { dependency } = require('../react-native.config');

module.exports = {
  project: {
    ios: {
      automaticPodsInstallation: true,
    },
  },
  dependencies: {
    // The package is the parent directory instead of being in node_modules.
    [pkg.name]: { ...dependency, root: path.join(__dirname, '..') },
  },
};
