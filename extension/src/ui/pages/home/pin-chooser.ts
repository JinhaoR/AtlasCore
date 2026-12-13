import type { DestinationEntry } from '../../destinations/destinations.js';
import { defaultBookmarkPages, type BookmarkPage } from '../../presentation/home-bookmarks.js';
import { reconcileChildren, setProperty, within } from '../../dom.js';

export interface Pin { node: HTMLButtonElement; entry: DestinationEntry; pages: readonly BookmarkPage[]; folder?: string | undefined; children?: string[] | undefined }
export function initializePinChooser(chooser: HTMLElement, options: {
  current(): Pin | undefined;
  child(id: string): Pin | undefined;
  showChild(id: string): void;
  open(url: string): void;
  enabled(): boolean;
  customPages(): boolean;
  status(url: string): string | undefined;
}) {
  const el = within(chooser);
  const chooserRows = new Map<string, HTMLButtonElement>();
  function position(trigger: HTMLElement) {
    const rect = trigger.getBoundingClientRect(), box = chooser.getBoundingClientRect();
    chooser.style.left = `${Math.max(12, Math.min(innerWidth - box.width - 12, rect.left + rect.width / 2 - box.width / 2))}px`;
    chooser.style.top = `${Math.max(12, rect.bottom + box.height + 10 < innerHeight ? rect.bottom + 8 : rect.top - box.height - 8)}px`;
  }
  function render(pin: Pin) {
    setProperty(el('pin-chooser-title'), 'textContent', pin.entry.label);
    setProperty(el('edit-pin-pages'),'hidden',!!pin.folder || !!pin.children);
    setProperty(el('edit-folder-icon'),'hidden',!pin.folder);
    setProperty(el('pin-folder-note'),'hidden',!pin.folder);
    const pages = pin.children ? pin.children.map(id=>({id,label:options.child(id)!.entry.label,url:''})) : pin.pages;
    const wanted = pages.map(page => {
      let button = chooserRows.get(page.id);
      if (!button) {
        button = document.createElement('button'); button.type = 'button'; button.className = 'bookmark-open';
        button.append(document.createElement('strong'), document.createElement('span'));
        button.addEventListener('click', () => {
          if (options.current()?.children?.includes(page.id)) { options.showChild(page.id); return; }
          const current = options.current()?.pages.find(p => p.id === page.id);
          if (current) options.open(current.url);
        }); chooserRows.set(page.id, button);
      }
      setProperty(button.querySelector('strong')!, 'textContent', page.label);
      // The private URL is displayed only here and in its explicit editor, never in telemetry.
      const status=page.url?options.status(page.url):'';
      setProperty(button.querySelector('span')!, 'textContent', `${page.url}${status?` · ${status}`:''}`);
      setProperty(button, 'disabled', !options.enabled());
      return button;
    });
    const focused = document.activeElement as HTMLElement | null;
    reconcileChildren(el('pin-chooser-pages'), wanted);
    for (const [id] of chooserRows) if (!pages.some(p => p.id === id)) chooserRows.delete(id);
    if (focused && !focused.isConnected) (wanted.find(b => !b.disabled) ?? el('edit-pin-pages')).focus({ preventScroll: true });
    else if (focused?.isConnected && document.activeElement === document.body) focused.focus({ preventScroll: true });
    const defaults = pin.folder || pin.children ? [] : defaultBookmarkPages(pin.entry), key = JSON.stringify(defaults);
    const list = el('pin-service-pages');
    if (list.dataset.key !== key) {
      list.dataset.key = key;
      reconcileChildren(list, defaults.map(page => {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'text-button size-small'; button.textContent = page.label;
        button.addEventListener('click', () => options.open(page.url)); return button;
      }));
    }
    for (const button of list.querySelectorAll('button')) setProperty(button, 'disabled', !options.enabled());
    setProperty(el('pin-service-entry-points'), 'hidden', !options.customPages());
  }
  return { position, render };
}
