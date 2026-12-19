import { evaluateMany, type AtlasControllerView, type AtlasSnapshot, type Decision } from '@atlas/core';
import { within, setProperty, setAttribute, reconcileChildren } from '../../dom.js';
import { destinationId } from '../../presentation/home-model.js';
import { policyDestinationIndex, type DestinationEntry } from '../../destinations/destinations.js';
import { uiText } from '../../ui-text.js';
import { categoryKey } from '../../destinations/categories.js';
import { orderCategories } from '../../presentation/category-order.js';
import { readDestinationUsage, usagePreferencesKey } from '../../destinations/destination-usage.js';
import { emptySitesPosition, type SitesPosition } from '../../app/navigation-state.js';
import { collectionPresentation } from '../../app/data-view.js';
import { directoryCategories, directoryView, matchesSite } from './directory-model.js';
import { siteResultCopy } from '../../components/search-results.js';
import { createSiteRows } from './site-row.js';
import { createCategoryGrid } from './category-grid.js';
import type { createSiteActions } from './site-actions.js';
import type { SiteWorkflow } from './site-workflow.js';
import type { SitesOptions, SiteView } from './sites-options.js';

export function createSiteDirectory(root: HTMLElement, options: SitesOptions, workflow: SiteWorkflow, view: SiteView,
  actions: ReturnType<typeof createSiteActions>, page: {
    render(ready: boolean): void;
    display(): AtlasSnapshot | null | undefined;
    openSite(id: string): void;
  }) {
  const element = within(root), input = (id: string) => element<HTMLInputElement>(id);
  const text = (id: string, value: string) => setProperty(element(id), 'textContent', value);
  const json = JSON.stringify;
  const { openSite } = page;
  const { siteItem, categoryItem } = actions;
  const rows = createSiteRows(element('sites-list'), options, openSite, siteItem);
  const position = options.position ?? emptySitesPosition();
  let restoredList = false;
  let directory = directoryView(options.initialDirectory), searchFocused = false, suggestionKey = '';
  const renderCategories = createCategoryGrid(element('sites-categories'), chooseCategory, options.reorderCategory, categoryItem);
  let entriesKey = '', savedEntries: readonly DestinationEntry[] = [];
  // Display-only projection, invalidated with the collection's policy/metadata key.
  // Opening or changing a destination still requires the controller.
  let savedOutcomes = new Map<string, Decision['outcome']>();
  function chooseDirectory(value: string | null, record = true): void {
    if (directory === directoryView(value) && !searchFocused) return;
    directory = directoryView(value); searchFocused = false;
    element('sites-list').scrollTop = 0;
    if (record) options.directoryChanged?.();
    options.changed();
  }
  function chooseCategory(key: string): void {
    const next = 'category:' + key;
    chooseDirectory(next);
    queueMicrotask(() => {
      if (directory === next && !root.hidden) element('sites-directory-title').focus();
    });
  }
  setProperty(input('sites-search'), 'value', position.search); setProperty(element<HTMLSelectElement>('sites-filter'), 'value', position.filter);
  const navigation = (): SitesPosition => ({ selection: view.selection, search: input('sites-search').value,
    filter: element<HTMLSelectElement>('sites-filter').value, scroll: element('sites-list').scrollTop ?? 0 });
  const remember = () => options.positionChanged?.(navigation());
  const entries = () => {
    const policy = page.display()?.policy;
    const key = json([policy, workflow.preferences.destinations, options.pins()]);
    if (key !== entriesKey) {
      entriesKey = key; savedEntries = policy ? policyDestinationIndex(policy, workflow.preferences.destinations, options.pins()) : [];
      const hosts = [...new Set(savedEntries.flatMap(entry => entry.hostnames))];
      const decisions = evaluateMany(hosts, policy);
      savedOutcomes = new Map(hosts.map((host, index) => [host, decisions[index]!.outcome]));
    }
    return savedEntries;
  };
  const classification = (entry: DestinationEntry): string => {
    const outcomes = new Set(entry.hostnames.map(hostname => savedOutcomes.get(hostname)));
    return outcomes.size > 1 ? 'MIXED' : outcomes.has('DENY') ? 'BLACKLIST' : outcomes.has('ALLOW') ? 'WHITELIST' : 'GREYLIST';
  };
  function renderSuggestions(matches: readonly DestinationEntry[], categories: ReturnType<typeof directoryCategories>,
    query: string, ready: boolean, emptyMessage: string): void {
    const panel = element('sites-search-results');
    const matchingCategories = query ? categories.filter(c => query.toLowerCase().split(/\s+/).every(w => c.label.toLowerCase().includes(w))) : [];
    const key = json([query, matches, matchingCategories, ready, emptyMessage]);
    if (key !== suggestionKey) {
      suggestionKey = key;
      const nodes: HTMLElement[] = [];
      const button = (label: string | HTMLElement, action: () => void, wrap?: (node: HTMLButtonElement) => HTMLElement) => {
        const node = document.createElement('button'); node.type = 'button';
        if (typeof label === 'string') node.textContent = label;
        else node.append(label);
        node.addEventListener('click', action); node.disabled = !ready; node.className = 'directory-result'; nodes.push(wrap ? wrap(node) : node);
      };
      for (const category of matchingCategories) button(`${category.label} · ${category.count} sites`, () => { input('sites-search').value = ''; chooseCategory(category.key); remember(); }, node => categoryItem(node, category.key, category.label));
      for (const entry of matches.slice(0, 12)) button(siteResultCopy(entry.label, entry.hostname), () => openSite(destinationId(entry)), node => siteItem(node, destinationId(entry), entry.label));
      if (matches.length) button(`View all ${matches.length} results`, () => {
        chooseDirectory('all');
        queueMicrotask(() => {
          if (directory === 'all' && !root.hidden) element('sites-list').focus();
        });
      });
      else if (!matchingCategories.length) {
        const message = document.createElement('p');
        message.className = 'empty-state';
        message.setAttribute('role', 'status');
        message.textContent = emptyMessage;
        nodes.push(message);
      }
      reconcileChildren(panel, nodes);
    }
    setProperty(panel, 'hidden', !searchFocused || !query);
    setAttribute(input('sites-search'), 'aria-expanded', String(searchFocused && !!query));
  }
  function render(ready: boolean, controller: AtlasControllerView | null | undefined): readonly DestinationEntry[] {
    const display = page.display(), session = workflow.session;
    const all = entries(), query = input('sites-search').value.trim(), filter = element<HTMLSelectElement>('sites-filter').value;
    const allowedByFilter = all.filter(entry => (filter === 'ALL' || classification(entry) === filter
      || filter === 'WHITELIST' && entry.hostnames.some(host => savedOutcomes.get(host) === 'ALLOW')
      || filter === 'BLACKLIST' && entry.hostnames.some(host => savedOutcomes.get(host) === 'DENY')));
    const matches = allowedByFilter.filter(entry => matchesSite(entry, query));
    const visible = directory?.startsWith('category:') ? allowedByFilter.filter(entry => categoryKey(entry.category || 'Uncategorized') === directory!.slice(9)) : matches;
    let usage = {};
    try { usage = readDestinationUsage(JSON.parse(localStorage.getItem(usagePreferencesKey) ?? 'null')); } catch { /* No usage is not missing authority. */ }
    const categories = orderCategories(directoryCategories(allowedByFilter), options.categoryOrderMode?.() ?? 'custom',
      options.categoryOrder?.() ?? [], allowedByFilter, usage, Date.now());
    renderCategories(categories.map(category => ({ ...category, icon: options.categoryIcon?.(category.key, category.label) ?? 'category' })),
      null, options.canMoveCategories?.() ?? false);
    setProperty(element('sites-categories'), 'hidden', directory !== null);
    setProperty(element('sites-category-order-label'), 'hidden', directory !== null);
    setProperty(element('sites-list'), 'hidden', directory === null);
    setAttribute(element('sites-categories-back'), 'aria-pressed', String(directory !== 'all'));
    setAttribute(element('sites-show-all'), 'aria-pressed', String(directory === 'all'));
    // The view buttons already name the two roots. A category needs its own visible title.
    const category = directory?.startsWith('category:') ? directory.slice(9) : null;
    setProperty(element('sites-directory-title'), 'className', category ? '' : 'sr-only');
    text('sites-directory-title', category
      ? (filter === 'ALL' ? categories : directoryCategories(all)).find(c => c.key === category)?.label ?? 'Category'
      : directory === 'all' ? uiText.allSites : uiText.categories);
    const phase = collectionPresentation(controller, all.length, options.attempted?.() === true || controller != null, display != null);
    const emptyMessage = phase.message || (phase.phase === 'EMPTY'
      ? 'No saved sites yet. Choose Add site to prepare your first change.'
      : filter !== 'ALL' ? 'No sites match these filters. Choose All access or change your search.'
      : 'No matching sites. Try another name, category or hostname.');
    renderSuggestions(matches, categories, query, ready, emptyMessage);
    setProperty(root.dataset, 'phase', phase.phase); setProperty(element('sites-recovery'), 'hidden', phase.phase !== 'UNAVAILABLE');
    text('sites-status', phase.phase === 'READY' || phase.phase === 'EMPTY' ? `${all.length} sites` : phase.message);
    const marked = new Set(session?.value.draft?.changes.map(change => change.id));
    rows.render(all, visible, display?.policy, marked, classification, ready);
    if (!restoredList && all.length && !root.hidden) {
      element('sites-list').scrollTop = position.scroll; restoredList = true;
    }
    const empty = (directory === null ? categories : visible).length === 0;
    setProperty(element('sites-empty'), 'hidden', !empty || !!phase.message);
    if (empty && !phase.message) text('sites-empty',
      directory?.startsWith('category:') && filter === 'ALL' && phase.phase !== 'EMPTY'
        ? 'No sites remain in this category. Choose Categories or All sites.' : emptyMessage);
    return all;
  }
  for (const id of ['sites-search', 'sites-filter']) element(id).addEventListener('input', () => {
    searchFocused = id === 'sites-search';
    page.render(options.canEdit());
    remember();
  });
  element('sites-search').addEventListener('focus', () => { searchFocused = true; page.render(options.canEdit()); });
  element('sites-categories-back').addEventListener('click', () => { chooseDirectory(null); });
  element('sites-show-all').addEventListener('click', () => { chooseDirectory('all'); });
  function dismissSearch(): void {
    searchFocused = false;
    setProperty(element('sites-search-results'), 'hidden', true);
    setAttribute(input('sites-search'), 'aria-expanded', 'false');
  }
  const searchKey = (event: KeyboardEvent) => {
    const panel = element('sites-search-results');
    if (event.key === 'Escape' && !panel.hidden) {
      event.preventDefault();
      input('sites-search').focus();
      dismissSearch();
      return;
    }
    if (panel.hidden || !['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) return;
    const buttons = [...panel.querySelectorAll<HTMLButtonElement>('.directory-result:not(:disabled)')];
    if (!buttons.length) return;
    if (event.key === 'Enter' && document.activeElement === input('sites-search')) { event.preventDefault(); buttons[0]!.click(); return; }
    if (event.key !== 'Enter') {
      event.preventDefault();
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === 'ArrowDown' ? index + 1 : Math.max(0, index) - 1;
      buttons[(next + buttons.length) % buttons.length]!.focus();
    }
  };
  input('sites-search').addEventListener('keydown', searchKey);
  element('sites-search-results').addEventListener('keydown', searchKey);
  // Both the action menu and the icon picker open outside the results.
  // Keep the originating button visible until focus leaves this interaction.
  function outside(event: Event): void {
    const target = event.target;
    if (!searchFocused || !(target instanceof Element) || target.closest(':popover-open')) return;
    if (target !== input('sites-search') && !element('sites-search-results').contains(target)) dismissSearch();
  }
  window.addEventListener('pointerdown', outside);
  window.addEventListener('focusin', outside);
  element('sites-list').addEventListener('scroll', remember, { passive: true });
  return { entries, render, chooseCategory, navigation, remember,
    category: () => directory?.startsWith('category:') ?
      directoryCategories(entries()).find(c => c.key === directory!.slice(9))?.label : undefined,
    directory: () => directory, search: () => input('sites-search').value,
    restoreDirectory(value: unknown) { directory = directoryView(value); },
    leave() { searchFocused = false; },
    focusSelection() {
      const row = [...element('sites-list').querySelectorAll<HTMLButtonElement>('.site-row')].find(r => r.dataset.destinationId === view.selection);
      (directory !== null && row ? row : input('sites-search')).focus({ preventScroll: true });
    },
    clear() {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('focusin', outside);
      rows.clear();
    },
  };
}
