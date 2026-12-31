module.exports = {
  dependency: {
    platforms: {
      android: {},
      ios: {
        scriptPhases: [
          {
            name: '[python-mobile] Copy Python modules',
            path: './scripts/ios-copy-modules.sh',
            execution_position: 'after_compile',
            always_out_of_date: '1',
          },
        ],
      },
    },
  },
};
