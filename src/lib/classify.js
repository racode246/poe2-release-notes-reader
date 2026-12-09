/** @typedef {'new' | 'change' | 'fix' | null} Kind */

/** First matching rule wins. Order matters: "Fixed ... now ..." is a fix, "Added ... now ..." is new. */
const RULES = /** @type {[Exclude<Kind, null>, RegExp][]} */ ([
  ['fix', /^Fixed\b/],
  ['new', /^(New|Added|Introduced)\b/],
  ['new', /\b(has|have) been added\b/],
  [
    'change',
    /\b(now|no longer|rebalanced|reworked|increased|reduced|updated|removed|adjusted|changed|replaced|renamed|instead|improved|moved|lowered|raised|once again|previously|rather than)\b/i,
  ],
]);

/** "…しました / …した / …された / …されます" after a verbal noun: 追加しました, 削除された. */
const DID = '(?:しま|した|され)';
/** The same rules for the official Japanese notes. A "(従来は …)" remark must not make a line "new". */
const JA_RULES = /** @type {[Exclude<Kind, null>, RegExp, boolean?][]} */ ([
  ['fix', new RegExp(`修正${DID}`)],
  ['new', new RegExp(`追加${DID}`), true],
  ['new', /^新(?:スキル|サポート|ユニーク|クラス|アイテム)/],
  [
    'change',
    new RegExp(
      `ようにな(?:りま|った|る)|くな(?:りま|った)|にな(?:りました|った)|(?:変更|調整|削除|更新|リワーク|延長|短縮|改善|移動|改名|統合|強化|弱体化|無効化|明記)${DID}|(?:増加|減少|上昇|低下)(?:しました|した|されました)|調整が行われ|引き上げ|引き下げ|置き換え|増やしま|減らしま|作り直し|無効にし|やすくしま|従来は|以前は|代わりに`,
    ),
  ],
]);
const JAPANESE = /[\u3040-\u30ff\u4e00-\u9fff]/;
const withoutRemarks = (text) => text.replace(/[（(][^（()）]*[)）]/g, '');

/**
 * Classify one release-note line from its text (English, or the official Japanese).
 * @param {string} text plain text
 * @param {Kind} [inherited] kind of the enclosing item or section, used when no rule matches
 * @returns {Kind}
 */
export function classify(text, inherited = null) {
  const trimmed = text.trim();
  if (JAPANESE.test(trimmed)) {
    for (const [kind, pattern, ignoreRemarks] of JA_RULES) if (pattern.test(ignoreRemarks ? withoutRemarks(trimmed) : trimmed)) return kind;
    return inherited;
  }
  for (const [kind, pattern] of RULES) if (pattern.test(trimmed)) return kind;
  return inherited;
}

/** Sections titled "New ..." / "Other New ..." (新… / その他の新…) describe new content by default. */
export function sectionDefaultKind(title, inherited = null) {
  return /^(Other )?New\b|^(その他の)?新/.test(title.trim()) ? 'new' : inherited;
}
