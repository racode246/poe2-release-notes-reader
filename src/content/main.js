import { openReader } from './reader.js';

/** The site is a single-page app: /community/post/<id>, optionally behind a locale like /jp. */
const POST_PATH = /^\/(?:[a-z]{2}\/)?community\/post\/(\d+)/;
const LAUNCHER_ID = 'poe2rn-launcher';

let currentId = null;
let reader = null;
let launcher = null;

async function fetchPost(id) {
  try {
    const res = await fetch(`/internal-api/community/posts/${id}`, { headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    const { data } = await res.json();
    return data?.content?.type === 'doc' ? data : null;
  } catch {
    return null;
  }
}

function showLauncher(post) {
  launcher = document.createElement('button');
  launcher.id = LAUNCHER_ID;
  launcher.textContent = 'リーダー表示';
  launcher.title = 'PoE2 Release Notes Reader で読む';
  Object.assign(launcher.style, {
    position: 'fixed',
    right: '20px',
    bottom: '20px',
    zIndex: '2147482000',
    padding: '10px 18px',
    background: '#c8a86b',
    color: '#14110f',
    border: '0',
    borderRadius: '999px',
    font: '600 14px "Segoe UI", "Yu Gothic UI", sans-serif',
    cursor: 'pointer',
    boxShadow: '0 4px 16px rgba(0,0,0,.5)',
  });
  launcher.addEventListener('click', () => open(post));
  document.documentElement.append(launcher);
}

function open(post) {
  if (reader) return;
  reader = openReader({ post, onClose: () => (reader = null) });
}

function teardown() {
  reader?.close();
  launcher?.remove();
  reader = launcher = null;
}

async function sync() {
  const id = location.pathname.match(POST_PATH)?.[1] ?? null;
  if (id === currentId) return;
  teardown();
  currentId = id;
  if (!id) return;
  const [post, { autoOpen = true }] = await Promise.all([fetchPost(id), chrome.storage.local.get('autoOpen')]);
  if (currentId !== id || !post) return;
  showLauncher(post);
  if (autoOpen && post.type === 'patch_notes') open(post);
}

// Content scripts cannot observe the page's history.pushState calls, so poll the path.
setInterval(sync, 500);
sync();
