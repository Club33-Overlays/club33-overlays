import { describe, it, expect } from 'vitest';
const { offerNewPanels } = require('../../app/core/newpanels.js');
const pack = [{ id: 'nav', default: true }, { id: 'chasing', default: true }, { id: 'bosses', default: false }];

describe('new default panels reach people who already picked their panels', () => {
  it('adds a new default panel once, at the top', () => {
    expect(offerNewPanels({ panels: ['chasing'] }, pack)).toEqual({ panels: ['nav', 'chasing'], panelsOffered: ['nav', 'chasing', 'bosses'] });
  });
  it('does not add it again after the player turned it off', () => {
    expect(offerNewPanels({ panels: ['chasing'], panelsOffered: ['nav', 'chasing', 'bosses'] }, pack)).toBeNull();
  });
  it('leaves people with no saved choice to the defaults', () => {
    expect(offerNewPanels({}, pack)).toBeNull();
  });
  it('a player who saved panels before this change gets only defaults they have never seen', () => {
    expect(offerNewPanels({ panels: [] }, pack)).toEqual({ panels: ['nav'], panelsOffered: ['nav', 'chasing', 'bosses'] });
  });
});
