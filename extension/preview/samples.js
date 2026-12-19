import { createAtlasController } from '@atlas/core';
import { IDBFactory } from 'fake-indexeddb';
import { openRepository } from '../dist/lib/storage/indexeddb-repository.js';
import { configuration } from '../dist/lib/background/configuration.js';
import { initializeTopNavigation } from '../dist/lib/ui/app/top-navigation.js';
import { initializeSites } from '../dist/lib/ui/pages/sites/sites-page.js';
import { initializeVault } from '../dist/lib/ui/pages/vault/vault.js';
import { initializeWaitingTimes } from '../dist/lib/ui/pages/settings/panels/waiting-times.js';
import { categoryIconPicker } from '../dist/lib/ui/components/icon-picker/icon-picker.js';
import { actionFeedback, renderFeedback } from '../dist/lib/ui/components/feedback.js';
import { openDraftRepository } from '../dist/lib/ui/destinations/draft-storage.js';
import { destinationPreferencesKey } from '../dist/lib/ui/destinations/destination-metadata.js';
import { updateDestinationPin } from '../dist/lib/ui/presentation/home-model.js';
import { localStorage } from './memory.js';
import { initializeAccessExample } from './access.js';
import shell from '../dist/ui/index.html';

const byId = id => document.getElementById(id);
const feedback = (message, tone = 'status') => renderFeedback(byId('outcome'), { message, tone });

// Import only production fragments. The shell's startup scripts never execute.
const source = document.createElement('template');
source.innerHTML = shell;
function mount(parent, selector) {
  const node = document.importNode(source.content.querySelector(selector), true);
  node.hidden = false;
  parent.append(node);
  return node;
}
mount(document.body, '.icon-library');
const pendingExample = byId('pending-example');
let route = 'home';
const navigation = initializeTopNavigation(mount(byId('navigation-example'), '#atlas-sidebar'), next => {
  route = next;
  renderNavigation();
});
function renderNavigation() {
  navigation.render(route, Number(pendingExample.value));
}
pendingExample.addEventListener('change', renderNavigation);
renderNavigation();

const directory = mount(byId('directory'), '#sites-section');
const form = mount(byId('fields'), '#settings-workspace');
// Reuse both production forms without staging the browser-specific disclosures.
const journey = byId('journey-settings');
byId('appearance-settings').remove();
byId('advanced-settings').replaceChildren(journey);
byId('advanced-settings').hidden = false;
const review = mount(byId('review'), '#vault-section');

byId('variants').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button) byId('variant').textContent = ['button', ...button.classList].join('.');
});
function notice() {
  const error = byId('result').value;
  renderFeedback(byId('notice'), error === 'loading' ? { tone: 'status', message: 'Loading your edits…' }
    : actionFeedback('PROPOSE_POLICY', error === 'unknown' ? undefined : { error }));
}
byId('result').addEventListener('change', notice);
byId('failure').addEventListener('change', event => { byId('retry-help').hidden = !event.target.checked; });
notice();

async function examples() {
  await initializeAccessExample(mount(byId('access'), '#access-section'));
  const destinations = [
    ['atlas.example', 'Atlas library', 'Reference'],
    ['observations.northern-observatory-data-archive.example', 'Northern Observatory • Long-term atmospheric observations and instrument calibrations', 'Research'],
    ['news.example', 'Daily news', 'Reading'],
    ['papers.example', 'Journal archive', 'Research'],
  ].map(([primaryHostname, label, category]) => ({
    id: 'host:' + primaryHostname, label, category, primaryHostname, hostnames: [primaryHostname],
  }));
  localStorage.setItem(destinationPreferencesKey, JSON.stringify({ version: 1, destinations, pending: null }));
  // Use the ordinary controller and draft owners with throwaway stores and a fixed clock.
  const factory = new IDBFactory();
  const repository = await openRepository(factory, () => crypto.randomUUID());
  await repository.initialize({ whitelist: ['atlas.example', destinations[1].primaryHostname, 'papers.example'], blacklist: ['news.example'] });
  let now = Date.UTC(2026, 11, 12, 12);
  const core = createAtlasController({ repository, clock: { now: () => now }, configuration, ownerId: 'preview' });
  await core.open();
  const current = () => core.getView();
  const drafts = await openDraftRepository(factory);
  const icons = new Map();
  let pins = [];
  const pick = categoryIconPicker((key, value) => { icons.set(key, value); render(); });
  let nextDeadline;
  const ready = () => current().status === 'READY';
  const sites = initializeSites(directory, {
    initialDirectory: 'all', controller: current, canEdit: ready,
    drafts: Promise.resolve({ ...drafts, save: async (...args) => byId('failure').checked ? { type: 'FAILED' } : drafts.save(...args) }),
    categoryOrderMode: () => byId('sites-category-order').value,
    categoryIcon: key => icons.get(key) || 'folder', canChooseIcon: () => true,
    chooseIcon: (source, key) => pick(source, key, icons.get(key) ?? ''),
    pins: () => pins,
    pin(id, pinned, hosts) {
      pins = updateDestinationPin(pins, id, pinned, hosts);
      return 'SAVED';
    },
    // Keep website icon requests and browser tab commands out of this offline gallery.
    siteMark(hostname) {
      const mark = document.createElement('span'), image = new Image();
      image.className = 'site-icon'; image.alt = ''; image.src = 'site.svg';
      mark.className = 'service-mark'; mark.dataset.hostname = hostname; mark.append(image);
      return mark;
    },
    changed: render, feedback, propose: send, vault: () => show('review'),
  });
  byId('sites-category-order').addEventListener('change', render);
  const waiting = initializeWaitingTimes(form, {
    snapshot: () => current().snapshot, send, openVault: () => show('review'),
    showGroup: group => { journey.open = group === 'journey'; },
  });
  const vault = initializeVault(review, {
    send, recover: () => show('fields'), settled: () => void sites.refresh(),
    label: id => sites.frozenReceipt(id)?.draft.changes[0]?.after?.metadata.label,
    edit(id,kind) {
      if (kind === 'SETTINGS') { show('fields'); waiting.editPending(id); }
      else { show('directory'); sites.editPending(id); }
    },
  });
  function render() {
    sites.render(ready());
    waiting.render(!ready(), now);
    vault.render({ controller:current(), contexts:[], vaultConflicts:[] }, now, false, true, true);
    const { changes, pendingProposal } = current().snapshot.vaultState;
    const entries = pendingProposal ? [...changes,pendingProposal] : changes;
    nextDeadline = Math.min(...entries.flatMap(c=>[c.readyAt,c.confirmBy]).filter(t=>t>now));
    byId('propose-example').hidden = changes.some(c => c.kind === 'SETTINGS' && c.confirmBy > now);
    byId('advance').hidden = !Number.isFinite(nextDeadline);
    byId('advance').textContent = entries.some(c=>c.readyAt===nextDeadline) ? 'Advance to ready' : 'Advance to expiry';
  }
  async function send(command) {
    if (command.kind === 'OPEN_DESTINATION') {
      feedback('Preview only. No tab was opened.');
      return;
    }
    // The Firefox adapter normally checks the editor revision before forwarding.
    if (command.kind === 'PROPOSE_POLICY' && command.basePolicyRevision !== current().snapshot.policyRevision)
      return { error: 'POLICY_DRAFT_STALE' };
    const result = await core.handle(command.kind === 'PROPOSE_POLICY'
      ? { kind: command.kind, candidatePolicy: command.candidatePolicy } : command);
    if (result.type === 'REJECTED' || result.type === 'BLOCKED') {
      renderFeedback(byId('outcome'), actionFeedback(command.kind, { result }));
    } else feedback('');
    if (['CONFIRM_POLICY', 'CANCEL_POLICY', 'CONFIRM_SITES'].includes(command.kind)) {
      await sites.refresh();
      byId('vault-heading').focus();
    }
    render();
    return { result, view: { controller: current() } };
  }
  byId('propose-example').addEventListener('click', async () => {
    const candidateConfiguration = structuredClone(current().snapshot.configuration);
    candidateConfiguration.accessTiming.waitMs += 60_000;
    await send({ kind: 'PROPOSE_SETTINGS', candidateConfiguration, baseConfigurationRevision: current().snapshot.configurationRevision });
    byId('advance').focus();
  });
  byId('advance').addEventListener('click', async () => {
    now = nextDeadline;
    await send({ kind: 'OBSERVE_TIME' });
    byId('vault-heading').focus();
  });
  function show(id, focus = true) {
    if (id !== 'directory') sites.leave();
    for (const section of document.querySelectorAll('.preview-page > section')) section.hidden = section.id !== id;
    for (const link of document.querySelectorAll('.preview-links a')) {
      if (link.hash === '#' + id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    feedback('');
    render();
    scrollTo(0, 0);
    if (focus) document.querySelector('.preview-links [aria-current]').focus();
  }
  await sites.initialized;
  for (const link of document.querySelectorAll('.preview-links a, #controls a')) link.addEventListener('click', event => {
    event.preventDefault();
    show(link.hash.slice(1));
  });
  show('controls', false);
}
examples().catch(error => {
  feedback('The examples could not load. Rebuild the extension and regenerate this preview.', 'error');
  console.error(error);
});
