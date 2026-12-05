import type { Policy } from '@atlas/core';
import type { AdapterView } from '../../../adapter/firefox-adapter.js';
import { within, setAttribute, setProperty } from '../../dom.js';
import { destinationIndex, policyDestinationIndex, type DestinationEntry } from '../../destinations/destinations.js';
import type { DestinationMetadata } from '../../destinations/destination-metadata.js';
import type { FeedbackTone } from '../../components/feedback.js';
import { canQueueOperation } from '../../app/presentation.js';
import { collectionPresentation, hasCommittedCollection } from '../../app/data-view.js';
import { destinationId, pinnedDestinations, readPins, updateDestinationPin } from '../../presentation/home-model.js';
import { presentationView, setPin } from '../../presentation/presentation-client.js';
import { homeCategories } from '../../presentation/home-layout.js';
import { initializeHomeOrganization } from '../sites/category-organization.js';
import { initializeHomePins } from './compass.js';
import { pinAccessStatus } from './pin-status.js';
import { initializeHomeSearch } from './search.js';
import type { PresentationSaveResult } from '../../presentation/presentation-storage.js';

export function initializeHome(root: HTMLElement, options: {
  chooser: HTMLElement; editor: HTMLDialogElement; setBookmarkEditorAvailable(available: boolean): void;
  siteMark(host: string, existing?: HTMLElement): HTMLElement; open(url: string): Promise<unknown>;
  current(): AdapterView | null; busy(): boolean; attempted(): boolean; metadata(): readonly DestinationMetadata[];
  categories: ReturnType<typeof initializeHomeOrganization>; chooseCategory(key: string): void;
  feedback(message: string, tone?: FeedbackTone): void; changed(): void; renderApp(): void;
  retry(): void; recover(): void;
}) {
  const element = within(root);
  const text = (id: string, value: string) => setProperty(element(id), 'textContent', value);
  let lastVerifiedPolicy: Policy | undefined;
  let destinationsKey = '';
  let entries: readonly DestinationEntry[] = [];
  const pinsStorageKey = 'atlas-home-pins-v1';
  let pins: readonly string[] = [];
  let pinsLoaded = false;
  let savingPins = false;
  let homeCatalog: ReturnType<typeof homeCategories> = [];
  const { feedback, changed } = options;
  const compass = initializeHomePins(element('pinned-section'), options.chooser, options.editor, {
    siteMark: options.siteMark, open: options.open, togglePin, changed,
    setBookmarkEditorAvailable: options.setBookmarkEditorAvailable,
    status: url => pinAccessStatus(options.current(), url, Date.now()),
  });
  const search = initializeHomeSearch(element('search-form'), {
    entries: pinEntries, categories: () => homeCatalog, catalogKey: () => destinationsKey,
    busy: options.busy, current: options.current, open: options.open, chooseCategory: options.chooseCategory,
  });
  element('retry-destinations').addEventListener('click', options.retry);
  element('open-destination-recovery').addEventListener('click', options.recover);

  function render(): void {
    const view = options.current(), policy = view?.controller?.snapshot?.policy;
    const savedPins = presentationView(); if (savedPins) { pins = savedPins.pins; pinsLoaded = true; }
    const verified = view?.controller?.status === 'READY' && policy !== undefined;
    if (verified) lastVerifiedPolicy = policy;
    const displayPolicy = verified ? policy : lastVerifiedPolicy ?? policy;
    const metadata = options.metadata();
    const destinationKey = JSON.stringify([displayPolicy ?? null, metadata, pins]);
    if (destinationsKey !== destinationKey) {
      destinationsKey = destinationKey;
      entries = displayPolicy ? destinationIndex(displayPolicy, metadata, pins) : [];
      homeCatalog = homeCategories(entries, displayPolicy ? policyDestinationIndex(displayPolicy, metadata, pins) : [], metadata.map(d => d.category));
    }
    const catalog = homeCatalog;
    options.categories.observe(catalog, verified);
    renderPins();
    options.categories.render();
    search.render();
    const state = collectionPresentation(view?.controller, entries.length, options.attempted() && view?.startup?.status !== 'LOADING', displayPolicy !== undefined);
    setAttribute(element('destinations'), 'aria-busy', String(state.phase === 'LOADING'));
    setProperty(element('destinations').dataset, 'phase', state.phase);
    text('destination-state-message', state.message);
    // Keep the reserved startup shell quiet. Recovery is for an unavailable response.
    setProperty(element('destination-state'), 'hidden', state.phase !== 'UNAVAILABLE');
    setProperty(element('retry-destinations'), 'hidden', state.phase !== 'UNAVAILABLE');
    setProperty(element('open-destination-recovery'), 'hidden', state.phase !== 'UNAVAILABLE');
    setProperty(element('empty-destinations'), 'hidden', state.phase !== 'EMPTY');
    setProperty(element('pinned-empty'), 'hidden', state.phase !== 'READY' && state.phase !== 'EMPTY' || pinnedDestinations(pinEntries(), pins).length > 0);
  }
  function pinEntries(): readonly DestinationEntry[] {
    const v = presentationView();
    const combined = entries.map(e=>v?.sync.labels[destinationId(e)] ? {...e,label:v.sync.labels[destinationId(e)]!} : e);
    for (const g of v?.sync.groups ?? []) {
      const index = combined.findIndex(e => destinationId(e) === g.id);
      const entry = { id: g.id, label: v?.sync.labels[g.id] ?? g.label, hostname: g.hostname, hostnames: [g.hostname], category: 'Bookmarks' };
      if (index < 0) combined.push(entry); else combined[index] = { ...combined[index]!, label: entry.label };
    }
    return combined;
  }
  function renderPins(): void {
    const view = options.current(), busy = options.busy();
    const saved = presentationView(); if (saved) { pins = saved.pins; pinsLoaded = true; }
    const all = pinEntries();
    // Local command serialization is not authority loss. Keep disabled launchers
    // visually stable while a Greylist action is acknowledged; real unavailability
    // still dims them. Buttons remain disabled and all launches still use Core.
    setAttribute(element('pinned-section'),'data-action-pending',busy&&hasCommittedCollection(view?.controller)&&canQueueOperation(view?.controller)?'true':null);
    compass.render(all, pins, !busy && hasCommittedCollection(view?.controller) && canQueueOperation(view?.controller), pinsLoaded && !savingPins && canQueueOperation(view?.controller));
  }
  async function togglePin(id: string): Promise<void> {
    if (!pinsLoaded || savingPins) return;
    const focused = document.activeElement;
    const pinnedFocus = focused instanceof HTMLButtonElement && focused.closest('#pinned-list') !== null;
    const entry = pinEntries().find(item => destinationId(item) === id);
    const pinned = pins.includes(id);
    const next = updateDestinationPin(pins, id, !pinned, entry?.hostnames);
    if (next.length > 200) { feedback('Your pinned list is full. Unpin a site first.', 'error'); return; }
    savingPins = true; renderPins();
    try {
      const saved = await setPin(id, !pinned, entry?.hostnames);
      if (saved === 'SAVED') { pins = presentationView()!.pins; feedback(''); }
      else feedback(saved === 'FAILED' ? 'Your pin could not be saved. Access and policy are unchanged.' : 'The pin save outcome could not be verified. Access and policy are unchanged.', saved === 'FAILED' ? 'error' : 'uncertain');
    }
    finally {
      savingPins = false; options.renderApp();
      if (pinnedFocus && !focused.isConnected) {
        search.focus();
      }
    }
  }
  async function savePin(id: string, pinned: boolean, hosts: readonly string[]): Promise<PresentationSaveResult> {
    const result = await setPin(id, pinned, hosts);
    if (result === 'SAVED') pins = presentationView()!.pins;
    else feedback('Your pin could not be verified as saved. Retry the pin change; access rules are unchanged.', 'error');
    return result;
  }
  async function refresh() {
    const before = presentationView();
    await compass.refresh();
    const after = presentationView();
    if (before?.sync.revision !== after?.sync.revision || before?.bookmarks.revision !== after?.bookmarks.revision
      || JSON.stringify(before?.pins) !== JSON.stringify(after?.pins)
      || JSON.stringify(before?.sync.warnings) !== JSON.stringify(after?.sync.warnings)) changed();
  }
  function onStorage(event: StorageEvent) {
    if (event.key !== pinsStorageKey && event.key !== null) return;
    void Promise.resolve(compass.refresh()).then(changed);
    const before = JSON.stringify(pins);
    try { pins = readPins(JSON.parse(localStorage.getItem(pinsStorageKey) ?? 'null')); }
    catch { /* Invalid presentation data cannot change permissions. */ }
    if (before !== JSON.stringify(pins)) options.renderApp();
  }
  window.addEventListener('storage', onStorage);
  return {
    openBookmarkEditor: compass.openBookmarkEditor,
    render, refresh, togglePin, savePin, pins: (): readonly string[] => presentationView()?.pins ?? pins, focusSearch: search.focus,
    loadPins() {
      try { pins = readPins(JSON.parse(localStorage.getItem(pinsStorageKey) ?? 'null')); }
      catch { feedback('Pinned sites are unavailable. Your saved policy is unaffected.', 'error'); }
      pinsLoaded = true;
    },
    leave() { compass.leave(); search.leave(); },
    dispose() { window.removeEventListener('storage', onStorage); search.dispose(); compass.dispose(); },
  };
}
