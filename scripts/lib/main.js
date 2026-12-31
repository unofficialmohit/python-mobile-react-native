'use strict';

/** Runs the main function of a script. Errors become one line, because their text says what to do. */
module.exports = function main(run) {
  run(process.argv.slice(2)).catch((error) => {
    console.error(`error: [python-mobile] ${error.message}`);
    process.exitCode = 1;
  });
};
