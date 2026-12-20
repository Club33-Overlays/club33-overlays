'use strict';
// Entry point. If the app fails while loading and this is a fresh update, updater.startupCrash()
// reinstalls the last good version and keeps a report for the main screen.
try {
  require('./updater').testBreakCheck();
  module.exports = require('./app');
} catch (e) {
  console.error('startup failed:', e);
  require('./updater').startupCrash(e);
}
