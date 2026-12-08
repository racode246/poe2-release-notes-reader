import { describe, expect, it } from 'vitest';
import { classify } from '../src/lib/classify.js';

describe('classify', () => {
  it.each([
    ['Added a new playable character class, the Duelist.', 'new'],
    ['New Skill: Arcane Parry.', 'new'],
    ['Ice Nova: Now has 20% chance to not consume Infusions (previously 40%).', 'change'],
    ['No longer has Decimating Strike or +20-30 to Intelligence.', 'change'],
    ['Rebalanced Unique item: Adonia\'s Ego', 'change'],
    ['The Interludes have been removed.', 'change'],
    ['Fixed a bug where some Slams were not considered Empowered.', 'fix'],
    ['Existing items are unaffected by these changes.', null],
  ])('%s -> %s', (text, kind) => {
    expect(classify(text)).toBe(kind);
  });

  it('falls back to the inherited kind when no rule matches', () => {
    expect(classify('18 Unique Bosses and over 20 Champion Rare encounters.', 'new')).toBe('new');
  });

  it('prefers an explicit rule over the inherited kind', () => {
    expect(classify('Poison now has a base duration of 4 seconds (previously 2).', 'new')).toBe('change');
  });
});
