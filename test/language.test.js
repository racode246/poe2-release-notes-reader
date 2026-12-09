import { describe, expect, it } from 'vitest';
import { isJapanese } from '../src/lib/language.js';

const units = (...texts) => texts.map((en, i) => ({ id: `u${i}`, en }));

describe('isJapanese', () => {
  it('is true for a post written in Japanese, even with English names in it', () => {
    expect(isJapanese(units('コンテンツアップデート 1.0.0 — Path of Exile 2: 正式リリース', '新スキル「ヘモレッジ」を追加しました。', 'Conquerors of Wraeclast リーグ', 'Wiki jp'))).toBe(true);
  });

  it('is false for an English post, even with a Japanese word in it', () => {
    expect(isJapanese(units('Content Update 1.0.0', 'Added a new Skill: Hemorrhage.', 'Added Japanese (日本語) language support.', 'Fixed a bug.'))).toBe(false);
  });

  it('is false for a post served under a Japanese locale but not translated yet', () => {
    expect(isJapanese(units('Content Update 1.0.1', 'Fixed a crash.'))).toBe(false);
  });

  it('ignores lines without words (numbers, images) and is false for an empty post', () => {
    expect(isJapanese(units('1.0.0', '修正しました。'))).toBe(true);
    expect(isJapanese([])).toBe(false);
  });
});
