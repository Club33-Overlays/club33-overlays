'use strict';
// The overlay's close button only hides it — except while the app quits or the window is destroyed on purpose.
function closeDecision({ allowClose, quitting }) { return allowClose || quitting ? 'close' : 'hide'; }
let quitting = false;
module.exports = { closeDecision, setQuitting: (v = true) => { quitting = v; }, isQuitting: () => quitting };
