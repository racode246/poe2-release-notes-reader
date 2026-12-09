import { describe, expect, it } from 'vitest';
import { classify, sectionDefaultKind } from '../src/lib/classify.js';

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

describe('classify (official Japanese notes)', () => {
  it.each([
    ['新スキル「ヘモレッジ」を追加しました。', 'new'],
    ['新スキル：ソウルレンド。新たなベースアイテムであるレンディングスタッフによって使用できる。', 'new'],
    ['新たにプレイ可能なクラス「デュエリスト」が追加された。', 'new'],
    ['火ダメージの増加量が30～50%になりました（従来は20～40%）。', 'change'],
    ['フォーリングサンダー：付与した感電の強度が20%増加するようになりました（従来は20%の確率でチャージを消費しない）。', 'change'],
    ['実践的魔術 II：入手できなくなりました。', 'change'],
    ['ユニークアイテム「無垢なる忠誠」のバランスを調整しました。', 'change'],
    ['インタールードは削除された。', 'change'],
    ['クールダウンを8秒に変更しました。', 'change'],
    ['スキルのコストを引き下げました。', 'change'],
    ['アーマー寸断は、付与時に持続時間を引き継ぐようになった（以前は6秒が経過すると終了していた）。', 'change'],
    ['特定の武器セットに割り当てられたスキルによるコンパニオンが、出現しないことがあったバグを修正しました。', 'fix'],
    ['追加された項目の表示がずれるバグを修正しました。', 'fix'],
    ['ユニークアイテム「アッツィリの軽蔑」のバランス調整が行われました。', 'change'],
    ['チャームスロットの最大数を3から6に増やしました。', 'change'],
    ['ショックウェーブトーテム：マナコストが70%減少した。', 'change'],
    ['ジュエルの大半のモッドで、取り得る数値の範囲が狭くなりました。', 'change'],
    ['断固の一撃 II：効果を作り直しました。', 'change'],
    ['猫の精霊が憑依したプレイヤーは、回避力が60%増加し、移動スピードが5%増加します。', null],
    ['既存のアイテムはこれらの変更の影響を受けません。', null],
    ['物理ダメージの20%を追加火ダメージとして獲得する。', null],
  ])('%s -> %s', (text, kind) => {
    expect(classify(text)).toBe(kind);
  });

  it('treats sections titled 新… as new content', () => {
    expect(sectionDefaultKind('新クラス: デュエリスト')).toBe('new');
    expect(sectionDefaultKind('その他の新スキル')).toBe('new');
    expect(sectionDefaultKind('スキルの変更')).toBe(null);
    expect(sectionDefaultKind('New Class: The Duelist')).toBe('new');
  });
});
