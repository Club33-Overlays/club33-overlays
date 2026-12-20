'use strict';
// Entry point. Started with --c33-apply-update, this exe is the NEW version finishing a one-click
// update (see updatehelper.js) and opens no windows. Otherwise it starts the app.
const { parseApplyArgs } = require('../core/applyupdate');

const helper = parseApplyArgs(process.argv);
if (helper) require('./updatehelper').run(helper);
else module.exports = require('./app');
