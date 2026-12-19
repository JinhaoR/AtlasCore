import assert from 'node:assert/strict';
import { initializeSites } from '../../dist/lib/ui/pages/sites/sites-page.js';
import { openDraftRepository } from '../../dist/lib/ui/destinations/draft-storage.js';
import { draftBaseline, newDestinationDraft, stageDestination } from '../../dist/lib/ui/destinations/destination-draft.js';
import { fixture } from './fixture.mjs';

export const metadataKey = 'atlas-destinations-v1';
export const original = { id: 'host:root.example', label: 'Original', category: 'Your destinations', primaryHostname: 'root.example', hostnames: ['root.example'] };
export class Node {
  constructor(tag = '') { this.tag = tag; }
  classList = { add: name => { this.className = [this.className, name].filter(Boolean).join(' '); } };
  value = ''; checked = false; hidden = false; disabled = false; ownText = ''; dataset = {}; children = []; attrs = {}; listeners = {};
  get textContent() { return this.ownText + this.children.map(node => node.textContent).join(''); }
  set textContent(value) { this.replaceChildren(); this.ownText = String(value); }
  parentElement = null;
  setAttribute(key, value) { this.attrs[key] = value; }
  removeAttribute(key) { delete this.attrs[key]; }
  getAttribute(key) { return this.attrs[key] ?? null; }
  closest() { return null; }
  addEventListener(type, listener) { (this.listeners[type] ??= []).push(listener); }
  fire(type) { for (const listener of this.listeners[type] ?? []) listener({ type, target: this, preventDefault() {} }); }
  click() { if (!this.disabled) this.fire('click'); }
  append(...nodes) { for (const node of nodes) { node.remove(); node.parentElement = this; this.children.push(node); } }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(n => n !== this); this.parentElement = null; }
  insertBefore(node, before) { node.remove(); node.parentElement = this; this.children.splice(before === null ? this.children.length : this.children.indexOf(before), 0, node); }
  replaceChildren(...nodes) { for (const child of [...this.children]) child.remove(); this.append(...nodes); }
  querySelector(selector) {
    for (const child of this.children) {
      if (child.tag === selector || selector.startsWith('.') && child.className?.split(' ').includes(selector.slice(1))) return child;
      const nested = child.querySelector(selector);
      if (nested) return nested;
    }
    return null;
  }
  querySelectorAll(selector) { return selector === '.site-row' ? this.children.map(row => row.children[0]) : []; }
  matches(selector) { return selector === ':popover-open' && !!this.popoverOpen; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  showPopover() { this.popoverOpen = true; }
  hidePopover() { this.popoverOpen = false; }
  style = {};
  getBoundingClientRect() { return { left: 0, top: 0, right: 80, bottom: 40, width: 80, height: 40 }; }
  focus() { globalThis.document.activeElement = this; }
}
export function dom(t, saved = new Map([[metadataKey, JSON.stringify({ version: 1, destinations: [original], pending: null })]])) {
  const previous = Object.fromEntries(['document', 'window', 'localStorage', 'matchMedia'].map(name => [name, globalThis[name]]));
  const nodes = new Map();
  const el = id => {
    if (!nodes.has(id)) {
      const node = new Node();
      node.id = id;
      const findChild = node.querySelector.bind(node);
      node.querySelector = selector => selector.startsWith('#') ? el(selector.slice(1)) : findChild(selector);
      nodes.set(id, node);
    }
    return nodes.get(id);
  };
  globalThis.document = Object.assign(new Node('document'), {
    getElementById: el, createElement: tag => new Node(tag), createElementNS: (_namespace, tag) => new Node(tag),
  });
  globalThis.window = { innerWidth: 1200, innerHeight: 800, removeEventListener(type, cb) { this.listeners[type] = this.listeners[type]?.filter(f => f !== cb); }, confirm: () => true, listeners: {}, addEventListener(type, callback) { (this.listeners[type] ??= []).push(callback); } };
  globalThis.matchMedia = () => ({ matches: false });
  let mode = 'OK', writes = 0;
  const storage = { getItem(k) { if (mode === 'UNKNOWN') throw Error('unavailable'); return saved.get(k) ?? null; },
    setItem(k, value) { ++writes; if (mode !== 'OK') throw Error('write failure'); saved.set(k, value); } };
  globalThis.localStorage = storage;
  el('sites-filter').value = 'ALL'; el('site-draft').hidden = true; el('retry-site-save').hidden = true;
  t.after(() => { for (const listener of window.listeners.pagehide ?? []) listener();
    for (const [name, value] of Object.entries(previous)) if (value === undefined) delete globalThis[name]; else globalThis[name] = value; });
  return { el, storage, saved, clearHandlers: () => { for (const node of nodes.values()) node.listeners = {}; window.listeners = {}; }, writes: () => writes, mode: value => { mode = value; } };
}
export async function sitesFixture(t, options = {}) {
  const context = await fixture(t, true, options), d = dom(t);
  const feedback = []; let proposals = 0, removals = 0, pins = [], failPin = false, available = true, draftMode = 'OK', commandMode = 'OK';
  const raw = await openDraftRepository(context.factory);
  t.after(() => raw.close());
  const repository = { load: () => raw.load(), close() {}, save: (revision, value) => draftMode === 'OK' ? raw.save(revision, value) : Promise.resolve({ type: draftMode }) };
  const settings = { initialDirectory: 'all', drafts: Promise.resolve(repository), controller: () => available ? context.controller.getView() : undefined,
    attempted: () => true, canEdit: () => available && context.controller.getView().status === 'READY', pins: () => pins,
    pin: (id, pinned) => { if (failPin) return 'FAILED'; pins = [...pins.filter(pin => pin !== id), ...(pinned ? [id] : [])]; return 'SAVED'; },
    propose: async command => {
      if (['PROPOSE_SITE', 'PROPOSE_POLICY', 'REMOVE_WHITELIST'].includes(command.kind)) {
        if (command.kind !== 'REMOVE_WHITELIST') ++proposals; else ++removals;
        if (commandMode === 'FAIL') return { result: { type: 'BLOCKED', reason: 'WRITE_FAILED', status: 'READY' } };
        if (commandMode === 'UNKNOWN_BEFORE') return undefined;
        const result = await context.firefox.send(command);
        if (commandMode === 'UNKNOWN_AFTER') return undefined;
        return result;
      }
      return context.firefox.send(command);
    }, vault() {}, changed() {}, feedback: (message, tone) => feedback.push({ message, tone }) };
  const sites = initializeSites(d.el('sites-section'), settings); await sites.initialized; sites.render(true);
  const edit = (id = original.id) => { sites.render(true); d.el('sites-list').children.find(n => n.dataset.destinationId === id).children[1].click(); d.el('edit-site').fire('click'); };
  const flush = async (target = sites) => { for (let i = 0; i < 12; i++) { await target.refresh(); await target.idle(); await context.adapter.whenIdle(); await new Promise(resolve => setImmediate(resolve)); } };
  const access = choice => {
    const radios = { WHITELIST:'site-allow', BLACKLIST:'site-block', PRESERVE:'site-preserve' };
    for (const [value,id] of Object.entries(radios)) d.el(id).checked = choice === value;
    d.el(radios[choice]).fire('input');
  };
  // Only for compatibility tests that start with actual version-one local work.
  const recover = async (id, after) => {
    const current = sites.session().value.draft ?? newDestinationDraft('previous',
      draftBaseline(settings.controller().snapshot, { destinations:sites.metadata() }, pins));
    await sites.session().setDraft(stageDestination(current,id,after));
    sites.render(true);
  };
  const stage = async () => { d.el('site-form').fire('submit'); await flush(); sites.render(true); };
  const submit = async () => { if (d.el('review-destination-draft').getAttribute('aria-expanded') !== 'true') d.el('review-destination-draft').fire('click'); sites.render(true); d.el('submit-destination-draft').fire('click'); await flush(); sites.render(true); };
  const confirm = async () => {
    const vault = context.controller.getView().snapshot.vaultState;
    const pending = vault.pendingProposal ?? vault.changes[0];
    assert.ok(pending); context.clock.time = pending.readyAt;
    const result = await context.firefox.send({ kind: 'CONFIRM_POLICY', proposalId: pending.id });
    sites.render(true); await flush(); sites.render(true); return result;
  };
  return { ...context, ...d, sites, settings, raw, feedback, edit, flush, access, recover, stage, submit, confirm, proposals: () => proposals, removals: () => removals,
    failPin: value => { failPin = value; }, available: value => { available = value; }, draftMode: value => { draftMode = value; }, commandMode: value => { commandMode = value; } };
}
