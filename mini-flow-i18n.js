// Translates the demo page's interface in place. The page and the editor keep writing English;
// this layer swaps known strings for the chosen language as they appear. Board content (labels,
// notes, comments, project names) sits inside translate="no" and is never changed.

const attributes = ['aria-label', 'title', 'placeholder', 'aria-description'];
const skipSelector = 'textarea, script, style, code, pre, [contenteditable]';

export const languages = { en: 'English', ja: '日本語' };

// The language to use: ?lang= in the address, then a saved choice, then the browser's first language.
export function chooseLanguage({ search = globalThis.location?.search ?? '', stored,
  preferred = globalThis.navigator?.languages?.length ? globalThis.navigator.languages : [globalThis.navigator?.language ?? 'en'] } = {}) {
  const requested = new URLSearchParams(search).get('lang');
  if (Object.hasOwn(languages, requested ?? '')) return requested;
  if (Object.hasOwn(languages, stored ?? '')) return stored;
  return /^ja\b/i.test(preferred[0] ?? '') ? 'ja' : 'en';
}

export function createTranslator({ strings = {}, patterns = [] }) {
  function exact(text) {
    if (Object.hasOwn(strings, text)) return strings[text];
    for (const [pattern, replace] of patterns) {
      const match = text.match(pattern);
      if (match) return typeof replace === 'function' ? replace(...match.slice(1)) : replace;
    }
    return undefined;
  }

  // Translates one string. Multi-line titles and "A · B" status lines are translated piece by piece.
  function translate(text) {
    const trimmed = text.trim();
    if (!trimmed || !/[A-Za-z]/.test(trimmed)) return text;
    let result = exact(trimmed);
    if (result === undefined && trimmed.includes('\n')) {
      const lines = trimmed.split('\n').map(line => translate(line));
      if (lines.join('\n') !== trimmed) result = lines.join('\n');
    }
    if (result === undefined && trimmed.includes(' · ')) {
      const parts = trimmed.split(' · ').map(part => exact(part.trim()) ?? part);
      if (parts.join(' · ') !== trimmed) result = parts.join(' · ');
    }
    if (result === undefined) return text;
    const start = text.indexOf(trimmed);
    return text.slice(0, start) + result + text.slice(start + trimmed.length);
  }

  // As in HTML, the nearest translate="yes" or translate="no" ancestor decides.
  function skipped(node) {
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (!element || element.closest(skipSelector)) return true;
    return element.closest('[translate]')?.getAttribute('translate') === 'no';
  }

  function translateNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (skipped(node)) return;
      const next = translate(node.nodeValue);
      if (next !== node.nodeValue) node.nodeValue = next;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
    if (node.nodeType === Node.ELEMENT_NODE) {
      for (const name of attributes) translateAttribute(node, name);
      if (node.matches(skipSelector)) return;
    }
    for (const child of node.childNodes) translateNode(child);
  }

  // A text field's own labels are interface text; only its content is the user's.
  function translateAttribute(element, name) {
    const value = element.getAttribute(name);
    if (value === null) return;
    const host = element.matches(skipSelector) ? element.parentElement : element;
    if (!host || skipped(host)) return;
    const next = translate(value);
    if (next !== value) element.setAttribute(name, next);
  }

  // Translates root now and whenever its content changes.
  function observe(root) {
    translateNode(root);
    new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'characterData') translateNode(record.target);
        else if (record.type === 'attributes') translateAttribute(record.target, record.attributeName);
        else for (const node of record.addedNodes) translateNode(node);
      }
    }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attributes });
  }

  return { translate, observe };
}
