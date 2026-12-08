import { markupToText } from './doc.js';

/**
 * @typedef {{ query: string, kinds: string[] }} FilterState
 * @typedef {{ visible: Set<string>, sections: Map<string, number> }} FilterResult
 *   `visible`: unit ids of items / paragraphs to show.
 *   `sections`: section id -> number of matching lines inside it (sub-sections included);
 *   sections that are absent have nothing to show.
 */

/**
 * @param {import('./doc.js').Doc} doc
 * @param {FilterState} state
 * @param {Record<string, string>} ja translations by unit id (searched together with the English)
 * @returns {FilterResult | null} null when no filter is active
 */
export function filterDoc(doc, state, ja) {
  const words = state.query.toLowerCase().split(/\s+/).filter(Boolean);
  const kinds = new Set(state.kinds);
  if (!words.length && !kinds.size) return null;

  const visible = new Set();
  const sections = new Map();
  const textOf = (unit) => `${markupToText(unit.en)}\n${ja[unit.id] ? markupToText(ja[unit.id]) : ''}`.toLowerCase();
  const hasAll = (text) => words.every((w) => text.includes(w));
  const matches = (unit, kind) => (!kinds.size || kinds.has(kind)) && hasAll(textOf(unit));

  /** @returns {number} matching lines in these blocks; marks what to show */
  const visitBlocks = (blocks, forced) => {
    let count = 0;
    for (const block of blocks) {
      if (block.type === 'p') {
        const hit = matches(block.unit, null);
        if (hit || forced) visible.add(block.unit.id);
        if (hit) count++;
      } else if (block.type === 'list') {
        for (const item of block.items) {
          const hit = matches(item.unit, item.kind);
          // A matching item brings its nested detail lines along.
          const inner = visitBlocks(item.blocks, forced || hit);
          if (hit || inner || forced) visible.add(item.unit.id);
          count += (hit ? 1 : 0) + inner;
        }
      }
    }
    return count;
  };

  const visitSection = (section) => {
    let count = visitBlocks(section.blocks, false);
    for (const child of section.children) count += visitSection(child);
    if (count) sections.set(section.id, count);
    return count;
  };
  doc.sections.forEach(visitSection);
  return { visible, sections };
}
