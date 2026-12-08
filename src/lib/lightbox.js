/**
 * Pop-up that shows one image at its original size. Larger images scroll; a click anywhere,
 * the close button or Esc closes it. Styles are in reader.css (.lightbox).
 *
 * @param {HTMLElement} container element the pop-up covers (it is appended there)
 */
export function createLightbox(container) {
  /** @type {HTMLElement | null} */
  let box = null;
  /** @type {Element | null} */
  let opener = null;

  const close = () => {
    if (!box) return;
    box.remove();
    box = null;
    if (opener instanceof HTMLElement) opener.focus();
    opener = null;
  };

  /** @param {string} src @param {string} alt @param {Element} [from] element to give the focus back to */
  const open = (src, alt, from) => {
    close();
    opener = from ?? null;
    const overlay = document.createElement('div');
    overlay.className = 'lightbox';
    overlay.tabIndex = -1;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '画像を元のサイズで表示');
    overlay.addEventListener('click', close);

    const button = document.createElement('button');
    button.className = 'btn lightbox-close';
    button.textContent = '閉じる (Esc)';

    const img = document.createElement('img');
    img.alt = alt;
    // Start in the middle of an image larger than the window.
    img.addEventListener('load', () => {
      overlay.scrollLeft = (overlay.scrollWidth - overlay.clientWidth) / 2;
      overlay.scrollTop = (overlay.scrollHeight - overlay.clientHeight) / 2;
    });
    img.src = src;

    overlay.append(button, img);
    container.append(overlay);
    box = overlay;
    overlay.focus();
  };

  return { open, close, isOpen: () => box !== null };
}
