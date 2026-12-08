/** @typedef {import('./doc.js').Unit} Unit */

/**
 * Pack units into chunks of about `maxChars` English characters. Order is kept and no unit is split.
 * @param {Unit[]} units
 * @param {number} [maxChars]
 * @returns {Unit[][]}
 */
export function chunkUnits(units, maxChars = 6000) {
  const chunks = [];
  let current = [];
  let size = 0;
  for (const unit of units) {
    if (current.length && size + unit.en.length > maxChars) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(unit);
    size += unit.en.length;
  }
  if (current.length) chunks.push(current);
  return chunks;
}
