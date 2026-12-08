import { describe, expect, it } from 'vitest';
import { buildDoc } from '../src/lib/doc.js';
import { filterDoc } from '../src/lib/filter.js';

const t = (text) => ({ type: 'text', text });
const p = (text) => ({ type: 'paragraph', content: [t(text)] });
const h = (level, text) => ({ type: 'heading', attrs: { level }, content: [t(text)] });
const li = (...content) => ({ type: 'listItem', content });
const ul = (...items) => ({ type: 'bulletList', content: items });

const doc = buildDoc({
  type: 'doc',
  content: [
    h(1, 'Update'),
    h(2, 'Skill Changes'),
    ul(li(p('Fireball now deals more damage.')), li(p('Added Ice Nova.'))),
    h(2, 'Item Changes'),
    ul(li(p('Rings reworked.'), ul(li(p('Fireball ring removed.'))))),
    h(2, 'Fireball Notes'),
    p('Plain paragraph.'),
  ],
});
const [root] = doc.sections;
const [skills, items, notes] = root.children;
const ja = { [skills.blocks[0].items[1].unit.id]: 'アイスノヴァを追加' };

describe('filterDoc', () => {
  it('shows everything without a query or kind filter', () => {
    expect(filterDoc(doc, { query: '', kinds: [] }, {})).toBeNull();
  });

  it('keeps matching items, their ancestors and their sections', () => {
    const r = filterDoc(doc, { query: 'fireball', kinds: [] }, {});
    const skillItems = skills.blocks[0].items;
    expect(r.visible.has(skillItems[0].unit.id)).toBe(true);
    expect(r.visible.has(skillItems[1].unit.id)).toBe(false);
    const ring = items.blocks[0].items[0];
    expect(r.visible.has(ring.unit.id)).toBe(true);
    expect(r.visible.has(ring.blocks[0].items[0].unit.id)).toBe(true);
    expect(r.sections.get(skills.id)).toBe(1);
    expect(r.sections.get(items.id)).toBe(1);
    expect(r.sections.has(root.id)).toBe(true);
  });

  it('counts only lines that contain the words, not lines under a matching title', () => {
    const r = filterDoc(doc, { query: 'fireball', kinds: [] }, {});
    expect(r.visible.has(notes.blocks[0].unit.id)).toBe(false);
    expect(r.sections.has(notes.id)).toBe(false);
    expect(r.sections.get(root.id)).toBe(2);
  });

  it('requires every word of the query', () => {
    const r = filterDoc(doc, { query: 'fireball ring', kinds: [] }, {});
    expect([...r.sections.keys()].sort()).toEqual([root.id, items.id].sort());
  });

  it('matches translated text too', () => {
    const r = filterDoc(doc, { query: 'アイスノヴァ', kinds: [] }, ja);
    expect(r.visible.has(skills.blocks[0].items[1].unit.id)).toBe(true);
    expect(r.sections.has(items.id)).toBe(false);
  });

  it('filters by kind and combines with the query', () => {
    const onlyNew = filterDoc(doc, { query: '', kinds: ['new'] }, {});
    expect(onlyNew.visible.has(skills.blocks[0].items[1].unit.id)).toBe(true);
    expect(onlyNew.visible.has(skills.blocks[0].items[0].unit.id)).toBe(false);
    const none = filterDoc(doc, { query: 'fireball', kinds: ['new'] }, {});
    expect(none.sections.size).toBe(0);
  });
});
