import { classify, sectionDefaultKind } from './classify.js';

/**
 * Reader model built from the site's ProseMirror JSON.
 *
 * @typedef {{ text: string, bold?: true, href?: string }} Inline
 * @typedef {{ id: string, en: string }} Unit  one translatable text; `en` is inline markup
 * @typedef {{ type: 'p', unit: Unit } | { type: 'list', items: Item[] } | { type: 'image', src: string, alt: string }} Block
 * @typedef {{ unit: Unit, kind: import('./classify.js').Kind, blocks: Block[] }} Item
 * @typedef {{ id: string, level: number, title: Unit, blocks: Block[], children: Section[] }} Section
 * @typedef {{ sections: Section[] }} Doc
 */

// Inline markup: **bold**, [label](url), **[label](url)**. A backslash escapes the next character,
// so source text that merely looks like markup survives the round trip.
const LABEL = String.raw`((?:\\[\s\S]|[^\]\\])+)`;
const URL_PART = String.raw`\((https?:[^)\s]+)\)`;
const BOLD = String.raw`\*\*((?:\\[\s\S]|[^*\\]|\*(?!\*))+?)\*\*`;
const MARKUP = new RegExp(String.raw`\\[\s\S]|\*\*\[${LABEL}\]${URL_PART}\*\*|\[${LABEL}\]${URL_PART}|${BOLD}`, 'g');

const escapeText = (text) => text.replace(/[\\*[\]]/g, '\\$&');
const unescapeText = (text) => text.replace(/\\([\s\S])/g, '$1');
const escapeHref = (href) => href.replace(/[()\s]/g, (ch) => encodeURIComponent(ch).replace('(', '%28').replace(')', '%29'));

/** @param {Inline[]} inlines */
export function inlinesToMarkup(inlines) {
  return inlines
    .map(({ text, bold, href }) => {
      const escaped = escapeText(text);
      const linked = href ? `[${escaped}](${escapeHref(href)})` : escaped;
      return bold ? `**${linked}**` : linked;
    })
    .join('');
}

/**
 * @param {string} markup
 * @param {string[]} [allowedHrefs] when given, links to any other address become plain text
 *   (a translation must not introduce links the source does not have)
 * @returns {Inline[]}
 */
export function markupToInlines(markup, allowedHrefs) {
  /** @type {Inline[]} */
  const out = [];
  const push = (/** @type {Inline} */ inline) => {
    if (inline.href && allowedHrefs && !allowedHrefs.includes(inline.href)) delete inline.href;
    const prev = out[out.length - 1];
    if (prev && !prev.bold && !prev.href && !inline.bold && !inline.href) prev.text += inline.text;
    else out.push(inline);
  };
  let last = 0;
  for (const m of markup.matchAll(MARKUP)) {
    if (m[0].length === 2 && m[0][0] === '\\') continue; // escaped character: part of the plain text
    if (m.index > last) push({ text: unescapeText(markup.slice(last, m.index)) });
    if (m[1]) push({ text: unescapeText(m[1]), bold: true, href: m[2] });
    else if (m[3]) push({ text: unescapeText(m[3]), href: m[4] });
    else push({ text: unescapeText(m[5]), bold: true });
    last = m.index + m[0].length;
  }
  if (last < markup.length) push({ text: unescapeText(markup.slice(last)) });
  return out;
}

/** Markup without the markers, for classification and search. */
export function markupToText(markup) {
  return markupToInlines(markup)
    .map((i) => i.text)
    .join('');
}

function pmInlines(node) {
  /** @type {Inline[]} */
  const out = [];
  for (const child of node.content ?? []) {
    if (child.type === 'hardBreak') {
      out.push({ text: '\n' });
      continue;
    }
    if (typeof child.text !== 'string') continue;
    /** @type {Inline} */
    const inline = { text: child.text };
    for (const mark of child.marks ?? []) {
      if (mark.type === 'bold') inline.bold = true;
      if (mark.type === 'link' && /^https?:/.test(mark.attrs?.href ?? '')) inline.href = mark.attrs.href;
    }
    const prev = out[out.length - 1];
    if (prev && prev.bold === inline.bold && prev.href === inline.href) prev.text += inline.text;
    else out.push(inline);
  }
  return out;
}

const plainText = (node) => pmInlines(node).map((i) => i.text).join('');

/**
 * @param {{ content?: any[] }} pmDoc ProseMirror document (`data.content` of the post API)
 * @returns {Doc}
 */
export function buildDoc(pmDoc) {
  let unitSeq = 0;
  let sectionSeq = 0;
  /** @returns {Unit} */
  const unit = (en) => ({ id: `u${unitSeq++}`, en });

  const isImage = (node) => node.type === 'image' && node.attrs?.src;
  /** @returns {Block} */
  const imageOf = (node) => ({ type: 'image', src: String(node.attrs.src).trim(), alt: node.attrs.alt ?? '' });
  /**
   * The site puts images inside paragraphs. They become blocks of their own: those ahead of the
   * text go before it, the rest after. The text stays one unit, so unit ids do not depend on images.
   * @returns {{ before: Block[], after: Block[] }}
   */
  const imagesIn = (node) => {
    const children = node.content ?? [];
    const firstText = children.findIndex((child) => typeof child.text === 'string');
    const lead = firstText === -1 ? children.length : firstText;
    return { before: children.slice(0, lead).filter(isImage).map(imageOf), after: children.slice(lead).filter(isImage).map(imageOf) };
  };

  /** @returns {Block[]} */
  const blocksOf = (nodes, inheritedKind) => {
    const blocks = [];
    for (const node of nodes) {
      const holdsText = (node.content ?? []).some((child) => typeof child.text === 'string');
      if (node.type === 'paragraph' || holdsText) {
        const { before, after } = imagesIn(node);
        const en = inlinesToMarkup(pmInlines(node));
        blocks.push(...before);
        if (en.trim()) blocks.push({ type: 'p', unit: unit(en) });
        blocks.push(...after);
      } else if (node.type === 'bulletList' || node.type === 'orderedList') {
        blocks.push({ type: 'list', items: (node.content ?? []).map((li) => itemOf(li, inheritedKind)) });
      } else if (isImage(node)) {
        blocks.push(imageOf(node));
      } else if (node.content) {
        // No layout for this node (quote, table, ...): keep its text rather than dropping it.
        blocks.push(...blocksOf(node.content, inheritedKind));
      }
    }
    return blocks;
  };

  /** @returns {Item} */
  const itemOf = (li, inheritedKind) => {
    const [first, ...rest] = li.content ?? [];
    const lead = first?.type === 'paragraph' ? first : null;
    const itemUnit = unit(lead ? inlinesToMarkup(pmInlines(lead)) : '');
    const kind = classify(lead ? plainText(lead) : '', inheritedKind);
    const leadImages = lead ? imagesIn(lead) : { before: [], after: [] };
    return { unit: itemUnit, kind, blocks: [...leadImages.before, ...leadImages.after, ...blocksOf(lead ? rest : li.content ?? [], kind)] };
  };

  /** @type {Section[]} */
  const roots = [];
  /** @type {{ section: Section, defaultKind: import('./classify.js').Kind }[]} */
  const stack = [];
  const open = (level, title) => {
    while (stack.length && stack[stack.length - 1].section.level >= level) stack.pop();
    const parent = stack[stack.length - 1];
    /** @type {Section} */
    const section = { id: `s${sectionSeq++}`, level, title: unit(title), blocks: [], children: [] };
    (parent ? parent.section.children : roots).push(section);
    stack.push({ section, defaultKind: sectionDefaultKind(title, parent?.defaultKind ?? null) });
  };

  for (const node of pmDoc.content ?? []) {
    if (node.type === 'heading') {
      open(node.attrs?.level ?? 2, plainText(node));
      continue;
    }
    if (!stack.length) open(1, '');
    const top = stack[stack.length - 1];
    top.section.blocks.push(...blocksOf([node], top.defaultKind));
  }
  return { sections: roots };
}

/** Every unit in reading order. @param {Doc} doc @returns {Unit[]} */
export function allUnits(doc) {
  const out = [];
  const fromBlocks = (blocks) => {
    for (const block of blocks) {
      if (block.type === 'p') out.push(block.unit);
      else if (block.type === 'list')
        for (const item of block.items) {
          out.push(item.unit);
          fromBlocks(item.blocks);
        }
    }
  };
  const fromSection = (section) => {
    out.push(section.title);
    fromBlocks(section.blocks);
    section.children.forEach(fromSection);
  };
  doc.sections.forEach(fromSection);
  return out;
}
