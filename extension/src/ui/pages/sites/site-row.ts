import type { Policy } from '@atlas/core';
import { destinationId } from '../../presentation/home-model.js';
import { reconcileChildren, setAttribute, setProperty } from '../../dom.js';
import type { DestinationEntry } from '../../destinations/destinations.js';
import type { SitesOptions } from './sites-options.js';

export function createSiteRows(list: HTMLElement, options: SitesOptions, openSite: (id: string) => void,
  siteItem: (button: HTMLButtonElement, id: string, label: string) => HTMLElement) {
  let listKey = '';
  const siteRows = new Map<string, { wrapper: HTMLElement; node: HTMLButtonElement; name: HTMLElement; category: HTMLElement; badge: HTMLElement; mark: HTMLElement | undefined }>();
  function render(all: readonly DestinationEntry[], visible: readonly DestinationEntry[], policy: Policy | undefined,
    marked: Set<string>, classification: (entry: DestinationEntry) => string, ready: boolean): void {
    const key = JSON.stringify([visible, policy, visible.map(entry => marked.has(destinationId(entry)))]);
    if (key !== listKey) {
      listKey = key;
      const scroll = list.scrollTop ?? 0;
      const focused = document.activeElement as HTMLElement | null, focusId = focused?.dataset.destinationId;
      const nodes = visible.map(entry => {
        const id = destinationId(entry); let row = siteRows.get(id);
        if (!row) {
          const node = document.createElement('button'); node.type = 'button'; node.className = 'site-row'; node.dataset.destinationId = id;
          const name = document.createElement('strong'), category = document.createElement('span'), badge = document.createElement('span');
          category.className = 'note'; badge.className = 'policy-result';
          const mark = options.siteMark?.(entry.hostname); if (mark) node.append(mark);
          node.append(name, category, badge);
          node.addEventListener('click', () => openSite(id));
          const wrapper = siteItem(node, id, entry.label); wrapper.dataset.destinationId = id;
          row = { wrapper, node, name, category, badge, mark }; siteRows.set(id, row);
        }
        setProperty(row.name, 'textContent', entry.label); setProperty(row.category, 'textContent', `${entry.hostname} · ${entry.category}`);
        if (row.mark && row.mark.dataset.hostname !== entry.hostname) options.siteMark!(entry.hostname, row.mark);
        const kind = classification(entry);
        setProperty(row.badge, 'textContent', `${kind === 'WHITELIST' ? 'Allowed' : kind === 'BLACKLIST' ? 'Blocked' : 'Mixed rules'}${marked.has(id) ? ' · Unfinished edit' : ''}`);
        setProperty(row.node, 'title', entry.hostnames.join(', '));
        setAttribute(row.wrapper.children[1]!, 'aria-label', 'Actions for ' + entry.label);
        return row.wrapper;
      });
      const liveIds = new Set(all.map(destinationId));
      for (const id of siteRows.keys()) if (!liveIds.has(id)) siteRows.delete(id);
      reconcileChildren(list, nodes);
      list.scrollTop = scroll;
      if (focusId) [...list.querySelectorAll<HTMLButtonElement>('.site-row')].find(r => r.dataset.destinationId === focusId)?.focus({ preventScroll: true });
    }
    for (const row of list.querySelectorAll<HTMLButtonElement>('.site-row')) setProperty(row, 'disabled', !ready);
  }
  return { render, clear: () => siteRows.clear() };
}
