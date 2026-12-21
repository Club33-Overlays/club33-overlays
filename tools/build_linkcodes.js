// Builds packs/enshrouded/data/linkcodes.json: what other planners' share links need to be read exactly.
// metabot.gg: ?b= holds 2 bits per node in metabot's node order. That order is mapped onto our tree by
// position (both sites use the game's coordinates; all 243 match within 3 units, checked 2026-12-21).
const fs = require('fs');
const path = require('path');

function buildLinkCodes(tree, metabot) {
  const order = metabot.nodes.map((m) => {
    let best = null, bd = Infinity;
    for (const n of tree.nodes) { const d = Math.hypot(n.x - m.x, n.y - m.y); if (d < bd) { bd = d; best = n; } }
    if (!best || bd > 3) throw new Error(`metabot ${m.slug}: no node at ${m.x},${m.y}`);
    return best.id;
  });
  return { metabot: { source: 'https://metabot.gg/en/enshrouded/skill-tree', verified: true, note: 'Node order for ?b= links, matched to our tree by position.', order } };
}

if (require.main === module) {
  const tree = require('../packs/enshrouded/data/tree.json');
  const mb = JSON.parse(fs.readFileSync(path.join(__dirname, 'input', 'c33-metabot-nodes.json'), 'utf8'));
  const out = buildLinkCodes(tree, mb);
  fs.writeFileSync(path.join(__dirname, '..', 'packs', 'enshrouded', 'data', 'linkcodes.json'), JSON.stringify(out));
  console.log(`linkcodes.json: metabot ${out.metabot.order.length} nodes`);
}
module.exports = { buildLinkCodes };
