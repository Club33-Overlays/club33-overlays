import { describe, it, expect } from 'vitest';
const { buildLinkCodes } = require('../../tools/build_linkcodes.js');
const tree = require('../../packs/enshrouded/data/tree.json');
const mb = require('../../tools/input/c33-metabot-nodes.json');

describe('build_linkcodes: metabot node order mapped onto our tree by position', () => {
  const out = buildLinkCodes(tree, mb);
  it('maps all 243 metabot nodes to our nodes, in metabot order', () => {
    expect(out.metabot.order).toHaveLength(243);
    expect(out.metabot.order.every((id) => tree.nodes.some((n) => n.id === id))).toBe(true);
    expect(new Set(out.metabot.order).size).toBe(243);
    expect(out.metabot.order[0]).toBe('giant-slayer-hook');
    expect(out.metabot.verified).toBe(true);
  });
  it('refuses a node with no tree node at its position', () => {
    const bad = { nodes: [...mb.nodes.slice(0, 2), { slug: 'x', name: 'X', kind: 'passive', x: 1, y: 1, max: 1 }] };
    expect(() => buildLinkCodes(tree, bad)).toThrow(/no node at/);
  });
});
