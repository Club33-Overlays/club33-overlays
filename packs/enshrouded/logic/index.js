// Node-side bundle of the Enshrouded logic (tests use it; the browser gets the same API on window.C33E).
module.exports = { ...require('./recipes.js'), ...require('./upgrades.js'), ...require('./compare.js'), ...require('./builds.js'), ...require('./search.js'), ...require('./needs.js'), ...require('./gearrec.js') };
