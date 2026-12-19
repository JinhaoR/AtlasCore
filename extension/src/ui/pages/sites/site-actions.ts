import { unpinWarning } from '../../components/bookmarks/unpin-warning.js';
import { directoryActions } from '../../components/action-menu/action-menu.js';
import type { DestinationEntry } from '../../destinations/destinations.js';
import { within, setProperty } from '../../dom.js';
import { destinationId, pinnedDestinations } from '../../presentation/home-model.js';
import { uiText } from '../../ui-text.js';
import type { FeedbackTone } from '../../components/feedback.js';
import type { SitesOptions, SiteView } from './sites-options.js';

export function createSiteActions(panel: HTMLElement, options: SitesOptions, view: SiteView, page: {
  render(ready: boolean): void;
  begin(id: string): void;
  inspect(id: string): void;
  stageRemoval(id: string): Promise<void>;
  entries(): readonly DestinationEntry[];
  available(): boolean;
  notice(message: string, tone?: FeedbackTone): void;
}) {
  const element = within(panel);
  const actions = directoryActions(panel, () => {
    const list = document.getElementById('sites-list');
    return list?.checkVisibility() ? list : document.getElementById('sites-search');
  });
  const text = (id: string, value: string) => setProperty(element(id), 'textContent', value);
  const { begin, inspect, stageRemoval, entries, notice } = page;
  let iconTarget: { key: string; source: HTMLButtonElement } | null = null;
  let pinSaving = false;
  function siteItem(button: HTMLButtonElement, id: string, label: string): HTMLElement {
    return actions.item(button, label, () => {
      iconTarget = null; view.selection = id; page.render(options.canEdit());
    });
  }
  function categoryItem(button: HTMLButtonElement, key: string, label: string): HTMLElement {
    return actions.item(button, label, source => {
      iconTarget = { key, source }; page.render(options.canEdit());
    });
  }
  function render(selected: DestinationEntry | undefined, ready: boolean, locked: boolean): void {
    text('pin-site', selected && pinnedDestinations([selected], options.pins()).length ? uiText.unpinFromHome : uiText.pinToHome);
    for (const id of ['edit-site', 'pin-site', 'site-info-action', 'remove-site']) setProperty(element(id), 'hidden', iconTarget !== null);
    setProperty(element('category-icon-action'), 'hidden', !iconTarget);
    setProperty(element<HTMLButtonElement>('category-icon-action'), 'disabled', !options.canChooseIcon?.());
    setProperty(element<HTMLButtonElement>('pin-site'), 'disabled', !ready || !selected || pinSaving);
    for (const id of ['edit-site', 'remove-site']) setProperty(element<HTMLButtonElement>(id), 'disabled', locked || !selected);
    setProperty(element<HTMLButtonElement>('site-info-action'), 'disabled', !selected);
  }
  element('edit-site').addEventListener('click', () => begin(view.selection));
  element('site-info-action').addEventListener('click', () => inspect(view.selection));
  element('category-icon-action').addEventListener('click', () => { if (iconTarget) options.chooseIcon?.(iconTarget.source, iconTarget.key); });
  element('pin-site').addEventListener('click', () => void (async () => {
    if (!page.available() || pinSaving) return;
    const selected = entries().find(entry => destinationId(entry) === view.selection); if (!selected) return;
    const pinned = !!pinnedDestinations([selected], options.pins()).length;
    const warning = pinned && unpinWarning(destinationId(selected));
    if (warning && !window.confirm(warning + ' Continue?')) return;
    pinSaving = true; options.changed();
    try {
      const result = await options.pin(destinationId(selected), !pinned, selected.hostnames);
      notice(result === 'SAVED' ? '' : uiText.pinSaveFailed, result === 'SAVED' ? 'status' : result === 'UNCERTAIN' ? 'uncertain' : 'error');
    } catch { notice(uiText.pinSaveFailed, 'uncertain'); }
    finally { pinSaving = false; options.changed(); }
  })());
  element('remove-site').addEventListener('click', () => void stageRemoval(view.selection));
  return { siteItem, categoryItem, render, close: actions.close };
}
