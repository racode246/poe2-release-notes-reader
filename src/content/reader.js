import css from './reader.css';
import { chunkUnits } from '../lib/chunk.js';
import { allUnits, buildDoc, markupToInlines } from '../lib/doc.js';
import { isJapanese } from '../lib/language.js';
import { createLightbox } from '../lib/lightbox.js';
import { filterDoc } from '../lib/filter.js';
import { hasWrongModifier } from '../lib/modifiers.js';
import { translationKey } from '../lib/storage-keys.js';

const KIND_LABEL = { new: '新規', change: '変更', fix: '修正' };
const LANG_LABEL = { en: '原文', ja: '日本語', both: '併記' };
const CONCURRENCY = 3;
const HIGHLIGHT = 'poe2rn-hit';
const MAX_HIGHLIGHTS = 4000;

/** Tiny DOM builder: h('a.link', { href }, 'text', child). */
function h(spec, props = {}, ...children) {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (value !== false && value != null) el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.filter((c) => c != null && c !== false));
  return el;
}

function renderMarkup(markup, allowedHrefs) {
  const frag = document.createDocumentFragment();
  for (const { text, bold, href } of markupToInlines(markup, allowedHrefs)) {
    let node = document.createTextNode(text);
    if (href) node = h('a.link', { href, target: '_blank', rel: 'noopener noreferrer' }, node);
    if (bold) node = h('strong', {}, node);
    frag.append(node);
  }
  return frag;
}

async function send(message) {
  try {
    return (await chrome.runtime.sendMessage(message)) ?? { ok: false, error: '拡張機能から応答がありません。' };
  } catch (error) {
    return { ok: false, error: `拡張機能に接続できません。ページを再読み込みしてください。(${error.message})` };
  }
}

/**
 * Full-screen reader for one post.
 * @param {{ post: any, onClose: () => void }} options  `post` is `data` of the post API
 * @returns {{ close: () => void }}
 */
export function openReader({ post, onClose }) {
  const doc = buildDoc(post.content);
  const units = allUnits(doc);
  const sourceIsJapanese = isJapanese(units);
  const cacheKey = translationKey(post.id, post.content);
  /** @type {Record<string, string>} Japanese markup by unit id */
  const ja = {};
  const state = { lang: 'en', query: '', kinds: /** @type {string[]} */ ([]) };
  let closed = false;
  let translating = false;

  /** unit id -> every element showing it (content and table of contents) */
  const unitEls = new Map();
  /** unit id of an item / paragraph -> its row element */
  const rowEls = new Map();
  /** section id -> { el, details, tocLi, tocLink, count, tocCount } */
  const sectionEls = new Map();
  const kindCounts = { new: 0, change: 0, fix: 0 };

  const unitEl = (unit) => {
    const el = h('span.u', {}, h('span.en', {}, renderMarkup(unit.en)), h('span.ja', { lang: 'ja' }));
    if (!unitEls.has(unit.id)) unitEls.set(unit.id, []);
    unitEls.get(unit.id).push(el);
    return el;
  };

  const unitById = new Map(units.map((u) => [u.id, u]));
  const showJa = (id) => {
    const unit = unitById.get(id);
    if (!unit) return;
    // A translation may only link where the original links.
    const sourceHrefs = markupToInlines(unit.en).flatMap((i) => (i.href ? [i.href] : []));
    for (const el of unitEls.get(id) ?? []) {
      el.lastChild.replaceChildren(renderMarkup(ja[id], sourceHrefs));
      el.classList.add('has-ja');
    }
  };

  // ---------- content ----------
  const renderBlocks = (blocks) =>
    blocks.map((block) => {
      if (block.type === 'p') {
        const el = h('p.para', {}, unitEl(block.unit));
        rowEls.set(block.unit.id, el);
        return el;
      }
      if (block.type === 'image') {
        const show = (e) => lightbox.open(block.src, block.alt, e.currentTarget);
        return h('img', {
          src: block.src,
          alt: block.alt,
          loading: 'lazy',
          tabindex: '0',
          role: 'button',
          title: 'クリックで元のサイズを表示',
          onclick: show,
          onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), show(e)),
        });
      }
      return h(
        'ul.items',
        {},
        ...block.items.map((item) => {
          if (item.kind) kindCounts[item.kind]++;
          const el = h(
            `li.item${item.kind ? `.k-${item.kind}` : ''}`,
            {},
            h('div.line', {}, h('span.badge', {}, KIND_LABEL[item.kind] ?? ''), unitEl(item.unit)),
            ...renderBlocks(item.blocks),
          );
          rowEls.set(item.unit.id, el);
          return el;
        }),
      );
    });

  const renderSection = (section) => {
    const count = h('span.n');
    // Registered before the children so the map stays in document order.
    const entry = { count };
    sectionEls.set(section.id, entry);
    const details = h(
      'details',
      { open: true },
      h('summary', {}, h('span.h', { role: 'heading', 'aria-level': section.level }, unitEl(section.title)), count),
      h('div.sec-body', {}, ...renderBlocks(section.blocks), ...section.children.map(renderSection)),
    );
    const el = h('section.sec', { id: section.id, dataset: { level: section.level } }, details);
    Object.assign(entry, { el, details });
    return el;
  };

  const renderToc = (sections) =>
    h(
      'ul',
      {},
      ...sections.map((section) => {
        const tocCount = h('span.n');
        const tocLink = h('a', { href: `#${section.id}`, onclick: (e) => (e.preventDefault(), goTo(section.id)) }, unitEl(section.title), tocCount);
        const tocLi = h(`li.lvl${section.level}`, {}, tocLink, section.children.length ? renderToc(section.children) : null);
        Object.assign(sectionEls.get(section.id), { tocLi, tocLink, tocCount });
        return tocLi;
      }),
    );

  const content = h('div.content', {}, ...doc.sections.map(renderSection));
  const main = h('main', {}, content);
  const toc = h('nav.toc', { 'aria-label': 'セクション' }, renderToc(doc.sections));

  const goTo = (sectionId) => {
    const { el } = sectionEls.get(sectionId);
    for (let node = el; node && node !== content; node = node.parentElement) if (node.tagName === 'DETAILS') node.open = true;
    el.scrollIntoView({ block: 'start' });
  };

  // ---------- scroll spy ----------
  let spyQueued = false;
  const spy = () => {
    spyQueued = false;
    const top = main.getBoundingClientRect().top + 60;
    let active = null;
    for (const [id, { el }] of sectionEls) {
      if (el.hidden) continue;
      if (el.getBoundingClientRect().top <= top) active = id;
    }
    for (const [id, { tocLink }] of sectionEls) {
      const on = id === active;
      if (tocLink.classList.contains('active') === on) continue;
      tocLink.classList.toggle('active', on);
      if (on) tocLink.scrollIntoView({ block: 'nearest' });
    }
  };
  main.addEventListener('scroll', () => {
    if (!spyQueued) requestAnimationFrame(spy);
    spyQueued = true;
  });

  // ---------- filter ----------
  const hits = h('span.hits', { 'aria-live': 'polite' });

  const highlight = (words) => {
    if (!globalThis.CSS?.highlights) return;
    CSS.highlights.delete(HIGHLIGHT);
    if (!words.length) return;
    const ranges = [];
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node && ranges.length < MAX_HIGHLIGHTS; node = walker.nextNode()) {
      if (!node.parentElement.checkVisibility()) continue;
      const text = node.data.toLowerCase();
      for (const word of words) {
        for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + word.length)) {
          const range = new Range();
          range.setStart(node, at);
          range.setEnd(node, at + word.length);
          ranges.push(range);
        }
      }
    }
    if (ranges.length) CSS.highlights.set(HIGHLIGHT, new Highlight(...ranges));
  };

  const applyFilter = () => {
    const result = filterDoc(doc, state, ja);
    for (const [id, el] of rowEls) el.hidden = result ? !result.visible.has(id) : false;
    let total = 0;
    for (const [id, s] of sectionEls) {
      const n = result?.sections.get(id);
      s.el.hidden = s.tocLi.hidden = result ? !n : false;
      s.count.textContent = s.tocCount.textContent = result && n ? String(n) : '';
      if (result && n) s.details.open = true;
    }
    if (result) for (const section of doc.sections) total += result.sections.get(section.id) ?? 0;
    hits.textContent = result ? `${total.toLocaleString()} 件` : '';
    highlight(state.query.toLowerCase().split(/\s+/).filter(Boolean));
    spy();
  };

  let filterTimer = 0;
  const searchInput = h('input', {
    type: 'search',
    placeholder: '単語で絞り込み ( / )',
    'aria-label': '単語で絞り込み',
    oninput: (e) => {
      state.query = e.target.value;
      clearTimeout(filterTimer);
      filterTimer = setTimeout(applyFilter, 120);
    },
  });

  const chip = (kind) =>
    h(
      `button.chip.k-${kind}`,
      {
        'aria-pressed': 'false',
        title: `${KIND_LABEL[kind]}だけを表示`,
        onclick: (e) => {
          const on = !state.kinds.includes(kind);
          state.kinds = on ? [...state.kinds, kind] : state.kinds.filter((k) => k !== kind);
          e.currentTarget.setAttribute('aria-pressed', String(on));
          applyFilter();
        },
      },
      `${KIND_LABEL[kind]} ${kindCounts[kind].toLocaleString()}`,
    );

  // ---------- translation ----------
  const statusText = h('span');
  const statusProgress = h('progress', { hidden: true });
  const statusAction = h('button.btn', { hidden: true });
  const status = h('div.status', { hidden: true, role: 'status' }, statusText, statusProgress, statusAction);

  /** @param {string} text @param {{ error?: boolean, progress?: [number, number], action?: [string, () => void] }} [options] */
  const setStatus = (text, { error = false, progress, action } = {}) => {
    status.hidden = !text;
    status.classList.toggle('error', error);
    statusText.textContent = text;
    statusProgress.hidden = !progress;
    if (progress) [statusProgress.value, statusProgress.max] = progress;
    statusAction.hidden = !action;
    if (action) {
      statusAction.textContent = action[0];
      statusAction.onclick = action[1];
    }
  };

  /** Merge with what is stored: another reader of this post (other tab, reopened) may have saved lines we lack. */
  const save = async () => {
    const stored = (await chrome.storage.local.get(cacheKey))[cacheKey];
    for (const [id, text] of Object.entries(stored ?? {})) {
      if (ja[id]) continue;
      ja[id] = text;
      showJa(id);
    }
    await chrome.storage.local.set({ [cacheKey]: ja });
  };

  /** Lines translated here in this session: not asked again, even if the wording check still fails. */
  const retried = new Set();
  /** Saved lines whose "more / less / increased / reduced" got the wrong Japanese word. */
  const wrongUnits = () => units.filter((u) => !retried.has(u.id) && hasWrongModifier(u.en, ja[u.id]));
  const pendingUnits = () =>
    units.filter((u) => /[A-Za-z]/.test(u.en) && (!ja[u.id] || (!retried.has(u.id) && hasWrongModifier(u.en, ja[u.id]))));

  const translate = async () => {
    if (translating) return;
    const { ok, hasKey, providerLabel, error } = await send({ type: 'status' });
    if (!ok) return setStatus(error, { error: true });
    if (!hasKey) {
      return setStatus(`日本語訳には ${providerLabel} の API キーの設定が必要です。`, {
        action: ['設定を開く', () => send({ type: 'openOptions' })],
      });
    }
    translating = true;
    const queue = chunkUnits(pendingUnits());
    const total = units.length;
    let failure = '';
    const progress = () => setStatus('日本語に翻訳中…', { progress: [total - pendingUnits().length, total] });
    progress();
    const worker = async () => {
      while (queue.length && !failure && !closed) {
        const res = await send({ type: 'translate', units: queue.shift() });
        if (!res.ok) {
          failure = res.error;
          return;
        }
        Object.assign(ja, res.translations);
        for (const id of Object.keys(res.translations)) {
          retried.add(id);
          showJa(id);
        }
        await save();
        if (!failure) progress();
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    translating = false;
    if (closed) return;
    if (state.query) applyFilter();
    offerTranslation(failure);
  };

  /** Show what is left to translate. Translation costs money, so it only starts on a click. */
  const offerTranslation = (failure = '') => {
    if (sourceIsJapanese || state.lang === 'en') return setStatus('');
    const left = pendingUnits();
    if (failure) return setStatus(`翻訳を中断しました: ${failure}`, { error: true, action: ['再開', translate] });
    if (!left.length) return setStatus('');
    const chars = left.reduce((sum, u) => sum + u.en.length, 0);
    const done = Object.keys(ja).length > 0;
    const wrong = wrongUnits().length;
    const missing = left.length - wrong;
    if (!done) {
      return setStatus(`この記事はまだ翻訳されていません (約 ${chars.toLocaleString()} 文字、API の利用料がかかります)。`, {
        action: ['翻訳を開始', translate],
      });
    }
    const parts = [];
    if (missing) parts.push(`未翻訳の行が ${missing.toLocaleString()} 件`);
    if (wrong) parts.push(`増加・上昇などの訳語が原文と合わない行が ${wrong.toLocaleString()} 件`);
    setStatus(`${parts.join('、')}あります (約 ${chars.toLocaleString()} 文字)。`, {
      action: [missing ? '残りを翻訳' : '訳し直す', translate],
    });
  };

  // ---------- toolbar ----------
  const app = h('div.app', { dataset: { lang: 'en' } });
  const lightbox = createLightbox(app);
  const langButtons = Object.entries(LANG_LABEL).map(([lang, label]) =>
    h('button', { 'aria-pressed': 'false', onclick: () => setLang(lang) }, label),
  );
  const setLang = (lang, save = true) => {
    state.lang = lang;
    app.dataset.lang = lang;
    langButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(LANG_LABEL)[i] === lang)));
    if (save) chrome.storage.local.set({ lang });
    if (!translating) offerTranslation();
    if (state.query) applyFilter();
  };

  const setAllOpen = (open) => {
    for (const { details, el } of sectionEls.values()) if (el.dataset.level !== '1') details.open = open;
  };

  const close = () => {
    if (closed) return;
    closed = true;
    globalThis.CSS?.highlights?.delete(HIGHLIGHT);
    document.removeEventListener('keydown', onKey, true);
    document.documentElement.style.overflow = previousOverflow;
    host.remove();
    onClose();
  };

  const onKey = (e) => {
    if (lightbox.isOpen()) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      return lightbox.close();
    }
    if (e.key === '/' && shadow.activeElement !== searchInput) {
      e.preventDefault();
      e.stopPropagation();
      searchInput.focus();
      searchInput.select();
    }
  };

  app.append(
    h(
      'header.bar',
      {},
      h('span.brand', {}, 'PoE2 Release Notes'),
      sourceIsJapanese ? null : h('div.seg', { role: 'group', 'aria-label': '表示言語' }, ...langButtons),
      h('div.search', {}, searchInput),
      hits,
      h('div.chips', { role: 'group', 'aria-label': '種類で絞り込み' }, chip('new'), chip('change'), chip('fix')),
      h('span.spacer'),
      h('button.btn', { onclick: () => setAllOpen(true) }, 'すべて開く'),
      h('button.btn', { onclick: () => setAllOpen(false) }, 'すべて閉じる'),
      h('button.btn', { onclick: () => send({ type: 'openOptions' }), title: '設定' }, '設定'),
      h('button.btn.primary', { onclick: close, title: '元のページに戻る' }, '閉じる'),
    ),
    status,
    h('div.body', {}, toc, main),
  );

  const host = h('div', { id: 'poe2rn-reader' });
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.append(h('style', {}, css), app);
  const previousOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';
  document.documentElement.append(host);
  document.addEventListener('keydown', onKey, true);
  langButtons[0].setAttribute('aria-pressed', 'true');
  // Images and translations change heights, so follow layout changes as well as scrolling.
  new ResizeObserver(spy).observe(content);

  // Saved translation and language preference.
  chrome.storage.local.get([cacheKey, 'lang']).then((stored) => {
    if (closed) return;
    Object.assign(ja, stored[cacheKey]);
    Object.keys(ja).forEach(showJa);
    if (!sourceIsJapanese && stored.lang in LANG_LABEL) setLang(stored.lang, false);
  });

  return { close };
}
