const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// react-native-svg imports the standard `buffer` package on the JS side.
// Resolve it explicitly so Metro never mistakes it for a Node-only builtin.
config.resolver.extraNodeModules = {
  ...(config.resolver.extraNodeModules || {}),
  buffer: path.dirname(require.resolve('buffer/package.json')),
};

module.exports = config;
