/**
 * Shared DOM helpers — no chrome.* calls, importable in popup and library.
 */

/**
 * Create a DOM element with optional attributes and children.
 * Never uses innerHTML. Children can be Node objects or plain strings (safe TextNodes).
 * @param {string} tag
 * @param {Object} [attrs]
 * @param {...(Node|string|null|undefined)} children
 * @returns {HTMLElement}
 */
export function el(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue;
    if (key === 'className') {
      element.className = value;
    } else if (key === 'textContent') {
      element.textContent = value;
    } else if (key === 'style' && typeof value === 'object') {
      Object.assign(element.style, value);
    } else if (key.startsWith('data-')) {
      element.setAttribute(key, value);
    } else if (key.startsWith('aria-')) {
      element.setAttribute(key, value);
    } else if (key === 'htmlFor') {
      element.setAttribute('for', value);
    } else if (key in element) {
      element[key] = value;
    } else {
      element.setAttribute(key, value);
    }
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    if (child instanceof Node) {
      element.appendChild(child);
    } else {
      element.appendChild(document.createTextNode(String(child)));
    }
  }
  return element;
}

/**
 * Display a toast notification.
 * @param {string} message
 * @param {'info'|'success'|'error'|'warning'} [type]
 * @param {number} [durationMs]
 * @param {{ label?: string; onClick?: () => void }} [action]
 * @returns {() => void} cancel function
 */
export function toast(message, type = 'info', durationMs = 4000, action) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = el('div', { id: 'toast-container', role: 'status', 'aria-live': 'polite' });
    document.body.appendChild(container);
  }

  const toastEl = el('div', { className: `toast toast--${type}` });
  const msgEl = el('span', { className: 'toast__message' }, message);
  toastEl.appendChild(msgEl);

  if (action?.label && action?.onClick) {
    const btn = el('button', { className: 'toast__action', type: 'button' }, action.label);
    btn.addEventListener('click', () => {
      action.onClick();
      dismiss();
    });
    toastEl.appendChild(btn);
  }

  container.appendChild(toastEl);

  let timerId = setTimeout(dismiss, durationMs);

  function dismiss() {
    clearTimeout(timerId);
    if (toastEl.parentNode) {
      toastEl.parentNode.removeChild(toastEl);
    }
  }

  return dismiss;
}

/**
 * Escape HTML special characters for use in element attributes.
 * Prefer textContent over this whenever possible.
 * @param {string} str
 * @returns {string}
 */
export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Render plain text into a container with specific character ranges wrapped in <mark> elements.
 * Never uses innerHTML.
 * @param {HTMLElement} container
 * @param {string} text
 * @param {[number, number][]} ranges - non-overlapping, sorted by start index (exclusive end)
 */
export function renderWithHighlights(container, text, ranges) {
  container.textContent = '';
  if (!ranges || ranges.length === 0) {
    container.appendChild(document.createTextNode(text));
    return;
  }

  let cursor = 0;
  for (const [start, end] of ranges) {
    if (start > cursor) {
      container.appendChild(document.createTextNode(text.slice(cursor, start)));
    }
    const mark = document.createElement('mark');
    mark.appendChild(document.createTextNode(text.slice(start, end)));
    container.appendChild(mark);
    cursor = end;
  }
  if (cursor < text.length) {
    container.appendChild(document.createTextNode(text.slice(cursor)));
  }
}

/**
 * Returns a debounced version of fn that delays invocation by ms after the last call.
 * @param {Function} fn
 * @param {number} ms
 * @returns {Function}
 */
export function debounce(fn, ms) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), ms);
  };
}

/**
 * Trap focus within a container element (for modal dialogs).
 * Returns a cleanup function to remove the event listener.
 * @param {HTMLElement} container
 * @returns {() => void} cleanup
 */
export function trapFocus(container) {
  const focusable = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

  function handleKeydown(e) {
    if (e.key !== 'Tab') return;
    const elements = [...container.querySelectorAll(focusable)].filter(
      (el) => !el.disabled && el.offsetParent !== null
    );
    if (elements.length === 0) { e.preventDefault(); return; }
    const first = elements[0];
    const last = elements[elements.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first) {
        e.preventDefault();
        last.focus();
      }
    } else {
      if (document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  container.addEventListener('keydown', handleKeydown);
  return () => container.removeEventListener('keydown', handleKeydown);
}
