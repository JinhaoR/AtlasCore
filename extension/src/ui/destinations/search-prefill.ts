import { normalizeTarget } from '@atlas/core';

/** Only the hostname may leave the address input and enter a saved edit. */
export function editorHostname(value: string): string {
  const text = value.trim();
  if (/[:/?#@\\]/.test(text)) return normalizeTarget(text)?.hostname ?? '';
  return text.length <= 253 ? text : '';
}

export function siteSearchPrefill(query: string): { name: string; hostname: string } {
  const text = query.trim();
  const address = /[:/?#@\\]/.test(text) || /^[^\s/]+\.[^\s/]+/.test(text);
  if (!address) return { name: text.slice(0, 100), hostname: '' };
  const hostname = normalizeTarget(text)?.hostname ?? '';
  return { name: '', hostname };
}
