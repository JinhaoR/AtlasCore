import type { AdapterView } from '../../../../adapter/firefox-adapter.js';
import type { SendCommand } from '../../../app/command.js';
import { countdown } from '../../../app/presentation.js';
import { reconcileChildren, setAttribute, setProperty, within } from '../../../dom.js';
import { homeAccessSummary } from '../../access/home-access.js';

type ActiveJourney = ReturnType<typeof homeAccessSummary>['journeys'][number];

/** The visible-page refresh drives both countdowns and expiry. No Journey can start here. */
export function initializeJourneys(root: HTMLElement, send: SendCommand) {
  const el = within(root), list = el('other-journeys');
  const rows = new Map<string, ReturnType<typeof createRow>>();
  const keyOf = ({ tabId, contextId, journey }: ActiveJourney) => `${tabId}/${contextId}/${journey.id}`;

  function createRow(item: ActiveJourney) {
    const { tabId, contextId, journey } = item;
    const li = document.createElement('li'), copy = document.createElement('span');
    const host = document.createElement('strong'), timer = document.createElement('span');
    host.textContent = journey.rootHostname;
    timer.className = 'note';
    const end = document.createElement('button');
    end.type = 'button';
    end.className = 'size-small destructive';
    end.textContent = 'End Journey';
    end.dataset.action = 'end-journey';
    setAttribute(end, 'aria-label', `End Journey to ${journey.rootHostname} in tab ${tabId}`);
    end.addEventListener('click', () => {
      if (end.disabled || rows.get(keyOf(item))?.end !== end) return;
      void send({ kind: 'CANCEL_JOURNEY', tabId, contextId, journeyId: journey.id });
    });
    copy.append(host, timer);
    li.append(copy, end);
    return { li, timer, end };
  }

  return function render(view: AdapterView | null, now: number, disabled: boolean) {
    const summary = homeAccessSummary(view, now);
    const active = new Set(summary.journeys.map(keyOf));
    const nodes = summary.journeys.map(item => {
      const key = keyOf(item), row = rows.get(key) ?? createRow(item);
      rows.set(key, row);
      const { journey, tabId } = item;
      setProperty(row.timer, 'textContent', `Tab ${tabId} · ${journey.hopCount} of ${journey.maxHops} steps · ${countdown(journey.expiresAt, now)} left`);
      setProperty(row.end, 'disabled', disabled);
      return row.li;
    });
    for (const [key, row] of rows) if (!active.has(key)) {
      if (row.end === document.activeElement) root.querySelector('summary')?.focus();
      rows.delete(key);
    }
    reconcileChildren(list, nodes);
    setProperty(list, 'hidden', !nodes.length);
    setProperty(el('journey-status'), 'textContent', summary.available ? '' : 'Active Journeys could not be verified.');
  };
}
