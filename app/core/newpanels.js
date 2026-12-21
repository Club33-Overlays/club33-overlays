'use strict';
// When a pack gains a new default panel, people who already chose their panels would never see it.
// Offer each new default once: add it at the top and remember that every current panel has been offered.
// Panels that existed before this was tracked count as already offered, except the ones named here.
const ADDED_LATER = ['nav'];

function offerNewPanels(ov, packPanels) {
  if (!ov || !Array.isArray(ov.panels)) return null;
  const offered = ov.panelsOffered || packPanels.map((p) => p.id).filter((id) => !ADDED_LATER.includes(id));
  const fresh = packPanels.filter((p) => p.default && !offered.includes(p.id) && !ov.panels.includes(p.id)).map((p) => p.id);
  const all = packPanels.map((p) => p.id);
  if (!fresh.length && ov.panelsOffered && all.every((id) => offered.includes(id))) return null;
  if (!fresh.length && !ov.panelsOffered) return null;
  return { panels: [...fresh, ...ov.panels], panelsOffered: all };
}

module.exports = { offerNewPanels, ADDED_LATER };
