import type { AdapterView } from '../../../adapter/firefox-adapter.js';
import { within, setProperty } from '../../dom.js';
import type { FeedbackTone } from '../../components/feedback.js';
import type { SendCommand } from '../../app/command.js';
import { initializeDiagnosticsPanel } from './panels/diagnostics.js';
import { initializeSettingsNavigation } from './settings-navigation.js';
import { initializeWaitingTimes } from './panels/waiting-times.js';
import { initializeTroubleshooting } from './panels/troubleshooting.js';
import { initializeManagedBlocking } from './panels/managed-blocking.js';
import { initializeJourneys } from './panels/journeys.js';

export function initializeSettings(root: HTMLElement, options: {
  current(): AdapterView | null; selected(): string; visible(): boolean;
  send: SendCommand; feedback(message: string, tone?: FeedbackTone): void;
  openVault(preserveFeedback?: boolean): void;
  openBookmarkEditor(trigger: HTMLButtonElement): void;
  initial: unknown; remember(): void;
}) {
  const element = within(root);
  const navigation = initializeSettingsNavigation(root, { initial: options.initial, remember: options.remember });
  const advanced = () => options.visible() && navigation.value() === 'advanced-settings';
  const diagnostics = initializeDiagnosticsPanel(element('diagnostics'), {
    visible: advanced, selected: options.selected, feedback: options.feedback,
  });
  const waitingTimes = initializeWaitingTimes(element('settings-workspace'), {
    snapshot: () => options.current()?.controller?.snapshot ?? undefined,
    send: options.send, openVault: () => options.openVault(),
    showGroup: group => navigation.choose(group === 'journey' ? 'journey-settings' : 'timing-settings'),
  });
  const recoveryPanel = element<HTMLDetailsElement>('recovery-section');
  const troubleshoot = initializeTroubleshooting(recoveryPanel, options.send, () => options.openVault());
  const managed = initializeManagedBlocking(element('managed-section'));
  const journeyPanel = element<HTMLDetailsElement>('journey-settings');
  const journeys = initializeJourneys(journeyPanel, options.send);
  const editPins = element<HTMLButtonElement>('edit-pins');
  editPins.addEventListener('click', () => options.openBookmarkEditor(editPins));
  function recovery() {
    navigation.choose('recovery-section');
    const recover = element<HTMLButtonElement>('recover');
    if (!recover.disabled) recover.focus();
  }
  element('settings-troubleshoot').addEventListener('click', recovery);
  let locked = true, available = false, working = false;
  recoveryPanel.addEventListener('toggle', () => {
    if (recoveryPanel.open && advanced()) troubleshoot(options.current(), available, working, true);
  });
  journeyPanel.addEventListener('toggle', () => {
    if (journeyPanel.open && advanced()) journeys(options.current(), Date.now(), locked);
  });
  function render(view: AdapterView | null, ready: boolean, busy: boolean, queryAttempted = false) {
    const now = Date.now();
    available = ready; working = busy; locked = busy || !ready;
    const status = view?.controller?.status;
    const failed = !view && queryAttempted || status === 'UNAVAILABLE' || status === 'RECONCILING' || view?.startup.status === 'FAILED';
    setProperty(element('settings-unavailable'), 'hidden', !failed || advanced() && recoveryPanel.open);
    waitingTimes.render(locked, now, status === 'READY');
    troubleshoot(view, ready, busy, advanced() && recoveryPanel.open);
    if (advanced() && journeyPanel.open) journeys(view, now, locked);
    if (advanced()) managed(view?.managed);
    diagnostics.render(view);
  }
  return {
    navigation, diagnostics, render, recovery, editPending: waitingTimes.editPending,
    setBookmarkEditorAvailable(available: boolean) { setProperty(editPins, 'disabled', !available); },
  };
}
