import { describe, expect, it } from 'vitest';
import { buildGlossary, createMatcher, mergeGlossaries } from '../src/lib/glossary.js';

const us = [
  { label: 'Fireball', value: 'Fireball', desc: 'Skill Gems' },
  { label: 'Fire', value: 'Fire', desc: 'Gem Tags' },
  { label: 'Fire Damage', value: 'Fire_Damage', desc: 'Keywords' },
  { label: ' Divine Orb', value: 'Divine_Orb', desc: 'Stackable Currency' },
  { label: '0.1.0f Patch Notes', value: 'Version_0.1.0f', desc: 'Wiki' },
  { label: 'Headhunter', value: 'Headhunter', desc: 'Unique' },
  { label: 'OnlyEnglish', value: 'Only', desc: 'Keywords' },
];
const jp = [
  { label: 'ファイヤーボール', value: 'Fireball', desc: 'スキルジェム' },
  { label: '火', value: 'Fire', desc: 'ジェムタグ' },
  { label: '火ダメージ', value: 'Fire_Damage', desc: 'Keywords' },
  { label: '神のオーブ', value: 'Divine_Orb', desc: 'カレンシー' },
  { label: '0.1.0f パッチノート', value: 'Version_0.1.0f', desc: 'Wiki' },
  { label: 'Headhunter', value: 'Headhunter', desc: 'ユニーク' },
];

describe('buildGlossary', () => {
  const glossary = buildGlossary(us, jp);

  it('joins english and japanese labels by page value', () => {
    expect(glossary['Fireball']).toEqual({ ja: 'ファイヤーボール', category: 'Skill Gems' });
    expect(glossary['Divine Orb'].ja).toBe('神のオーブ');
  });

  it('drops wiki pages, untranslated labels and entries without a japanese page', () => {
    expect(glossary['0.1.0f Patch Notes']).toBeUndefined();
    expect(glossary['Headhunter']).toBeUndefined();
    expect(glossary['OnlyEnglish']).toBeUndefined();
  });
});

describe('mergeGlossaries', () => {
  it('keeps the primary entry when both have the term', () => {
    const merged = mergeGlossaries({ A: { ja: 'あ', category: 'x' } }, { A: { ja: 'ア', category: 'y' }, B: { ja: 'ビ', category: 'y' } });
    expect(merged).toEqual({ A: { ja: 'あ', category: 'x' }, B: { ja: 'ビ', category: 'y' } });
  });
});

describe('createMatcher', () => {
  const find = createMatcher(buildGlossary(us, jp));

  it('prefers the longest term and respects word boundaries', () => {
    const hits = find('Fireball now deals 20% more Fire Damage. Fireballs are unaffected.');
    expect(hits).toEqual([
      { en: 'Fireball', ja: 'ファイヤーボール', category: 'Skill Gems' },
      { en: 'Fire Damage', ja: '火ダメージ', category: 'Keywords' },
    ]);
  });

  it('finds terms in possessive, plural and hyphenated forms', () => {
    const match = createMatcher({
      Kaom: { ja: 'カオム', category: 'Monster' },
      "Kaom's Roots": { ja: 'カオムの根', category: 'Unique' },
      'Skeletal Warrior': { ja: 'スケルタルウォーリアー', category: 'Skill Gems' },
      Unique: { ja: 'ユニーク', category: 'Keywords' },
      Fire: { ja: '火', category: 'Gem Tags' },
    });
    const names = (text) => match(text).map((h) => h.en);
    expect(names("Kaom's Heart now grants more Life.")).toEqual(['Kaom']);
    expect(names("Kaom's Roots are unchanged.")).toEqual(["Kaom's Roots"]);
    expect(names('Skeletal Warriors now deal more damage.')).toEqual(['Skeletal Warrior']);
    expect(names('Now drops non-Unique items. Fire-based skills.')).toEqual(['Unique', 'Fire']);
    expect(names('Firestorm and Uniqueness are not terms.')).toEqual([]);
  });

  it('is case-sensitive and returns each term once', () => {
    expect(find('fire and Fire and Fire, plus a Divine Orb.').map((h) => h.en)).toEqual(['Fire', 'Divine Orb']);
  });
});
