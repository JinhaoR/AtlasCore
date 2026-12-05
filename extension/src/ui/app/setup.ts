import { compileCuratedWhitelist, curatedWhitelist } from '../../presets/curated-whitelist.js';
import { within, setProperty } from '../dom.js';
import type { SendCommand } from './command.js';

export function initializeSetup(root: HTMLElement, send: SendCommand) {
  const element = within(root);
  element('preset-preview').replaceChildren(...curatedWhitelist.map((group) => {
    const detail = document.createElement('details'); detail.className = 'preset-group';
    const summary = document.createElement('summary'); setProperty(summary, 'textContent', group.label);
    const content = document.createElement('p'); setProperty(content, 'textContent', group.services.map((service) => service.label).join(' · '));
    detail.append(summary, content); return detail;
  }));
  element('setup-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const hosts = (id: string) => element<HTMLTextAreaElement>(id).value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
    const defaults = element<HTMLInputElement>('use-defaults').checked ? compileCuratedWhitelist() : null;
    const blacklist = hosts('blacklist');
    void send({ kind: 'SETUP', policy: { whitelist: [...new Set([...(defaults?.whitelist ?? []), ...hosts('whitelist')])], blacklist,
      ...(defaults ? { whitelistSubdomains: defaults.whitelistSubdomains?.filter(host => !blacklist.includes(host)) } : {}) } });
  });
  return { render(uninitialized: boolean, busy: boolean) {
    setProperty(root, 'hidden', !uninitialized);
    setProperty(element<HTMLButtonElement>('save-setup'), 'disabled', busy || !uninitialized);
  } };
}
