import { createAtlasController } from '@atlas/core';
import { IDBFactory } from 'fake-indexeddb';
import { accessOverview } from '../dist/lib/adapter/temporary-access.js';
import { configuration } from '../dist/lib/background/configuration.js';
import { serviceLabel } from '../dist/lib/presets/curated-whitelist.js';
import { openRepository } from '../dist/lib/storage/indexeddb-repository.js';
import { actionFeedback, renderFeedback } from '../dist/lib/ui/components/feedback.js';
import { within } from '../dist/lib/ui/dom.js';
import { initializeHomeGreylist } from '../dist/lib/ui/pages/access/access.js';

// Keep clock jumps and failed writes independent of the Vault and Sites examples.
export async function initializeAccessExample(root) {
  const el = within(root.parentElement);
  const busy = el('access-busy'), failure = el('access-failure'), recover = el('access-recover');
  const tick = el('access-tick'), advance = el('access-advance');
  const context = { tabId: 7, contextId: 'preview_tab_7' };
  const store = await openRepository(new IDBFactory(), () => crypto.randomUUID());
  await store.initialize({ whitelist: ['atlas.example'], blacklist: [] });
  let now = Date.UTC(2026, 11, 12, 12);
  const core = createAtlasController({
    ownerId: 'access-preview', configuration, clock: { now: () => now },
    repository: {
      load: () => store.load(),
      resolveCommit: id => store.resolveCommit(id),
      async commit(request) {
        if (!failure.checked) return store.commit(request);
        failure.checked = false;
        return { type: 'NOT_WRITTEN', commitId: request.commitId };
      },
    },
  });
  await core.open();
  async function seed(command) {
    const result = await core.handle(command);
    if (result.type !== 'COMMITTED') throw new Error('Cannot prepare ' + command.kind);
    return result.referenceId;
  }
  const requestId = await seed({ kind: 'START_ACCESS', target: { hostname: 'archive.example' } });
  now += configuration.accessTiming.waitMs;
  await seed({ kind: 'CONFIRM_ACCESS', requestId });
  await seed({ kind: 'START_ACCESS', target: { hostname: 'journal.example' } });
  now += configuration.accessTiming.waitMs;
  await seed({ kind: 'START_ACCESS', target: { hostname: 'observatory.example' },
    scopeHostnames: ['observatory.example', 'www.observatory.example'] });
  await seed({ kind: 'START_JOURNEY', root: { hostname: 'atlas.example' }, contextId: context.contextId });

  const access = initializeHomeGreylist(root, { send, label: serviceLabel });
  const currentJourney = () => core.getView().snapshot?.journeyState.journeys.find(j => j.contextId === context.contextId);
  let inFlight = false, nextDeadline;
  function render() {
    const controller = core.getView(), overview = accessOverview(controller, now);
    const journey = currentJourney();
    const disabled = inFlight || busy.checked;
    access.render({ controller, ...overview, contexts: [{ ...context, journey }] }, now, disabled, '');
    nextDeadline = Math.min(...[
      ...(overview.pendingAccess ?? []).flatMap(p => [p.readyAt, p.confirmBy]),
      ...(overview.temporaryAccess ?? []).map(g => g.expiresAt),
      journey?.phase !== 'ENDED' && journey?.expiresAt,
    ].filter(deadline => deadline > now));
    recover.hidden = controller.status === 'READY';
    recover.disabled = disabled;
    tick.disabled = advance.disabled = disabled || !recover.hidden || !Number.isFinite(nextDeadline);
  }
  async function send(command, time = now) {
    if (inFlight || busy.checked) return;
    const outcome = el('access-outcome');
    if (command.kind === 'OPEN_DESTINATION') {
      renderFeedback(outcome, { tone: 'status', message: 'Preview only. No tab was opened.' });
      return;
    }
    const focused = document.activeElement;
    inFlight = true;
    render();
    try {
      if (command.kind === 'CANCEL_JOURNEY')
        command = { kind: command.kind, contextId: context.contextId, journeyId: currentJourney().id };
      now = time;
      const response = command.kind === 'RECOVER' ? { view: { controller: await core.open() } }
        : { result: await core.handle(command) };
      renderFeedback(outcome, actionFeedback(command.kind, response));
      return response;
    } finally {
      inFlight = false;
      render();
      // Firefox drops focus when a clock button is disabled during the save.
      if ([focused, document.body].includes(document.activeElement) && [tick, advance, recover].includes(focused)) {
        (focused.disabled || focused.hidden ? el('access-title') : focused).focus();
      }
    }
  }
  busy.addEventListener('change', render);
  recover.addEventListener('click', () => send({ kind: 'RECOVER' }));
  tick.addEventListener('click', () => send({ kind: 'OBSERVE_TIME' }, now + 1000));
  advance.addEventListener('click', () => send({ kind: 'OBSERVE_TIME' }, nextDeadline));
  render();
}
