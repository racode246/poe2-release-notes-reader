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

/**
 * Classify one release-note line from its English text.
 * @param {string} text plain English text
 * @param {Kind} [inherited] kind of the enclosing item or section, used when no rule matches
 * @returns {Kind}
 */
export function classify(text, inherited = null) {
  const trimmed = text.trim();
  for (const [kind, pattern] of RULES) if (pattern.test(trimmed)) return kind;
  return inherited;
}

/** Sections titled "New ..." / "Other New ..." describe new content by default. */
export function sectionDefaultKind(title, inherited = null) {
  return /^(Other )?New\b/.test(title.trim()) ? 'new' : inherited;
}
