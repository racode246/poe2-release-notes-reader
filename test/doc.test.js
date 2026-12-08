import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDoc, inlinesToMarkup, markupToInlines, allUnits } from '../src/lib/doc.js';

const post = JSON.parse(readFileSync(new URL('./fixtures/sample-post.json', import.meta.url), 'utf8')).data;

const p = (...content) => ({ type: 'paragraph', content });
const t = (text, marks) => ({ type: 'text', text, ...(marks ? { marks } : {}) });
const h = (level, text) => ({ type: 'heading', attrs: { level }, content: [t(text, [{ type: 'bold' }])] });
const li = (...content) => ({ type: 'listItem', content });
const ul = (...items) => ({ type: 'bulletList', content: items });

describe('inline markup', () => {
  it('round-trips bold and links', () => {
    const inlines = [
      { text: 'See ' },
      { text: 'the site', href: 'https://pathofexile2.com/fullrelease' },
      { text: ' for ' },
      { text: 'details', bold: true },
    ];
    const markup = inlinesToMarkup(inlines);
    expect(markup).toBe('See [the site](https://pathofexile2.com/fullrelease) for **details**');
    expect(markupToInlines(markup)).toEqual(inlines);
  });

  it('keeps plain text with brackets and asterisks intact', () => {
    expect(markupToInlines('Deals 2 * 3 damage [sic]')).toEqual([{ text: 'Deals 2 * 3 damage [sic]' }]);
  });

  it.each([
    [[{ text: 'Damage is 2**3 = 8 and 2**4 = 16.' }]],
    [[{ text: 'See ' }, { text: 'Vaal', href: 'https://en.wikipedia.org/wiki/Vaal_(river)' }, { text: ' for lore.' }]],
    [[{ text: 'Item [Tier 1] list', href: 'https://example.com/t1' }]],
    [[{ text: 'a', href: 'https://example.com/a?b=(1)&c=2' }, { text: ' [x](https://example.com) \\ end' }]],
  ])('round-trips text that looks like markup: %j', (inlines) => {
    const back = markupToInlines(inlinesToMarkup(inlines));
    expect(back.map((i) => i.text).join('')).toBe(inlines.map((i) => i.text).join(''));
    expect(back.filter((i) => i.href).map((i) => decodeURIComponent(i.href))).toEqual(inlines.filter((i) => i.href).map((i) => i.href));
    expect(back.some((i) => i.bold)).toBe(false);
  });

  it('drops links that are not in the allowed list', () => {
    const markup = '詳細は[公式サイト](https://evil.example/login)と[こちら](https://pathofexile2.com/x)を参照';
    expect(markupToInlines(markup, ['https://pathofexile2.com/x'])).toEqual([
      { text: '詳細は公式サイトと' },
      { text: 'こちら', href: 'https://pathofexile2.com/x' },
      { text: 'を参照' },
    ]);
  });
});

describe('buildDoc with images inside paragraphs', () => {
  // The site puts images inside paragraphs, and its src can carry a trailing space.
  const img = (src) => ({ type: 'image', attrs: { src, alt: null, title: null } });
  const doc = buildDoc({
    type: 'doc',
    content: [
      h(2, 'New Class'),
      p(img('https://example.com/a.png ')),
      p(t('Before the picture.'), img('https://example.com/b.png')),
      p(img('https://example.com/c.png'), t('After the picture.')),
      ul(li(p(t('Item with a picture.'), img('https://example.com/d.png')), ul(li(p(t('Nested.')))))),
      p(t('Last.')),
    ],
  });
  const [section] = doc.sections;

  it('keeps the images, in reading order', () => {
    expect(section.blocks.slice(0, 5)).toEqual([
      { type: 'image', src: 'https://example.com/a.png', alt: '' },
      { type: 'p', unit: { id: 'u1', en: 'Before the picture.' } },
      { type: 'image', src: 'https://example.com/b.png', alt: '' },
      { type: 'image', src: 'https://example.com/c.png', alt: '' },
      { type: 'p', unit: { id: 'u2', en: 'After the picture.' } },
    ]);
    const [item] = section.blocks[5].items;
    expect(item.unit).toEqual({ id: 'u3', en: 'Item with a picture.' });
    expect(item.blocks[0]).toEqual({ type: 'image', src: 'https://example.com/d.png', alt: '' });
    expect(item.blocks[1].type).toBe('list');
  });

  it('does not change unit ids: saved translations are keyed by them', () => {
    expect(allUnits(doc).map((u) => [u.id, u.en])).toEqual([
      ['u0', 'New Class'],
      ['u1', 'Before the picture.'],
      ['u2', 'After the picture.'],
      ['u3', 'Item with a picture.'],
      ['u4', 'Nested.'],
      ['u5', 'Last.'],
    ]);
  });
});

describe('buildDoc with unknown nodes', () => {
  it('keeps the text of nodes it has no layout for', () => {
    const cell = (text) => ({ type: 'tableCell', content: [p(t(text))] });
    const doc = buildDoc({
      type: 'doc',
      content: [
        h(2, 'Balance'),
        { type: 'blockquote', content: [p(t('quoted'))] },
        { type: 'table', content: [{ type: 'tableRow', content: [cell('cell 1'), cell('cell 2')] }] },
        { type: 'codeBlock', content: [t('code text')] },
        ul(li(p(t('kept item')), { type: 'blockquote', content: [p(t('quote in item'))] })),
      ],
    });
    expect(allUnits(doc).map((u) => u.en)).toEqual(['Balance', 'quoted', 'cell 1', 'cell 2', 'code text', 'kept item', 'quote in item']);
  });
});

describe('buildDoc', () => {
  const doc = buildDoc({
    type: 'doc',
    content: [
      h(1, 'Update 1.0'),
      p(t('Intro text.')),
      h(2, 'New Class: The Duelist'),
      ul(li(p(t('Uses swords.'))), li(p(t('Fixed a crash.')))),
      h(3, 'Sub'),
      ul(li(p(t('Parent now has more life.')), ul(li(p(t('Existing items are unaffected.')))))),
      h(2, 'Item Changes'),
      p(t('Note.')),
    ],
  });

  it('nests sections by heading level', () => {
    expect(doc.sections).toHaveLength(1);
    const root = doc.sections[0];
    expect(root.title.en).toBe('Update 1.0');
    expect(root.children.map((s) => s.title.en)).toEqual(['New Class: The Duelist', 'Item Changes']);
    expect(root.children[0].children.map((s) => s.title.en)).toEqual(['Sub']);
  });

  it('strips bold from headings and gives every unit a unique id', () => {
    const ids = allUnits(doc).map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(10);
  });

  it('classifies items, inheriting from "New ..." sections and parent items', () => {
    const duelist = doc.sections[0].children[0];
    const [uses, fixed] = duelist.blocks[0].items;
    expect(uses.kind).toBe('new');
    expect(fixed.kind).toBe('fix');
    const parent = duelist.children[0].blocks[0].items[0];
    expect(parent.kind).toBe('change');
    expect(parent.blocks[0].items[0].kind).toBe('change');
  });

  it('parses a post in the shape the site API returns', () => {
    const sample = buildDoc(post.content);
    expect(sample.sections).toHaveLength(1);
    const [root] = sample.sections;
    expect(root.children.map((s) => s.title.en)).toEqual(['New Skills', 'Skill Changes', 'Bug Fixes']);
    expect(root.children[1].children.map((s) => s.title.en)).toEqual(['Sorceress']);
    expect(root.blocks).toEqual([
      { type: 'p', unit: { id: 'u1', en: 'This is a made-up post in the shape the site\'s API returns. See [the overview page](https://example.com/overview) for **details**.' } },
      { type: 'image', src: 'https://example.com/banner.png', alt: 'Banner' },
    ]);
    expect(allUnits(sample)).toHaveLength(14);
    const kinds = [];
    const fromBlocks = (blocks) => {
      for (const b of blocks) if (b.type === 'list') for (const i of b.items) (kinds.push(i.kind), fromBlocks(i.blocks));
    };
    const walk = (s) => (fromBlocks(s.blocks), s.children.forEach(walk));
    sample.sections.forEach(walk);
    expect(kinds).toEqual(['new', 'new', 'change', 'change', 'change', 'new', 'fix', 'fix']);
  });
});
