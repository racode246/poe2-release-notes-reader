import { describe, expect, it } from 'vitest';
import { MODIFIER_TERMS, hasWrongModifier } from '../src/lib/modifiers.js';
import { SYSTEM_PROMPT } from '../src/lib/translate-common.js';

describe('modifier wording', () => {
  it('fixes the four stat-modifier words (additive: increased/reduced, multiplicative: more/less)', () => {
    expect(Object.fromEntries(MODIFIER_TERMS.map((t) => [t.en, t.ja]))).toEqual({
      increased: '増加',
      reduced: '減少',
      more: '上昇',
      less: '低下',
    });
  });

  it('is part of the prompt every provider gets', () => {
    for (const { en, ja } of MODIFIER_TERMS) expect(SYSTEM_PROMPT).toContain(`"${en}" = ${ja}`);
    expect(SYSTEM_PROMPT).toMatch(/モア/); // names the transliteration as forbidden
  });
});

describe('hasWrongModifier', () => {
  const en = 'Falling Thunder: now gains 30% more damage per power charge at 20% quality (previously 20%).';

  it('flags "more" written as モア', () => {
    expect(hasWrongModifier(en, 'フォーリングサンダー: 品質20%でパワーチャージ1個につき30%モアのダメージを得るようになった(以前は20%)。')).toBe(true);
  });

  it('flags "more" written with another word (増加 is the additive modifier)', () => {
    expect(hasWrongModifier('Now deals 20% more Damage.', 'ダメージが20%増加するようになった。')).toBe(true);
    expect(hasWrongModifier('Now has 20% more Area of Effect.', '効果範囲20%増大。')).toBe(true);
  });

  it('accepts the fixed wording', () => {
    expect(hasWrongModifier(en, 'フォーリングサンダー: 品質20%でパワーチャージ1個につきダメージが30%上昇するようになった(以前は20%)。')).toBe(false);
    expect(hasWrongModifier('Deals 15% less Damage and has 10% reduced Attack Speed.', 'ダメージが15%低下し、アタックスピードが10%減少する。')).toBe(false);
    expect(hasWrongModifier('Now has 30% increased Stun Buildup.', 'スタン蓄積が30%増加するようになった。')).toBe(false);
  });

  it('flags the other three words when their fixed wording is missing', () => {
    expect(hasWrongModifier('Deals 15% less Damage.', 'ダメージが15%減少する。')).toBe(true);
    expect(hasWrongModifier('Has 10% reduced Attack Speed.', 'アタックスピードが10%低下する。')).toBe(true);
    expect(hasWrongModifier('Now has 30% increased Stun Buildup.', 'スタン蓄積が30%上昇するようになった。')).toBe(true);
  });

  it('handles ranges and bold markers between the number and the word', () => {
    expect(hasWrongModifier('Grants (20-30)% more Spell Damage.', 'スペルダメージが(20-30)%増加。')).toBe(true);
    expect(hasWrongModifier('Grants **20%** more Spell Damage.', 'スペルダメージが**20%**上昇。')).toBe(false);
  });

  it('leaves everyday uses of the words alone', () => {
    expect(hasWrongModifier('Added more variety to boss arenas.', 'ボスアリーナのバリエーションを増やした。')).toBe(false);
    expect(hasWrongModifier('This is no longer possible.', 'これは不可能になった。')).toBe(false);
    expect(hasWrongModifier('The Moa pack is now less common.', 'モアの群れの出現頻度を下げた。')).toBe(false);
  });

  it('does not flag an untranslated line', () => {
    expect(hasWrongModifier(en, '')).toBe(false);
    expect(hasWrongModifier(en, undefined)).toBe(false);
  });
});
