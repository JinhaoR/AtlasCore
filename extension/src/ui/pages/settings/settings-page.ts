import type { AdapterView } from '../../../adapter/firefox-adapter.js';
import { within, setAttribute, setProperty } from '../../dom.js';
import type { FeedbackTone } from '../../components/feedback.js';
import type { SendCommand } from '../../app/command.js';
import { initializeDiagnosticsPanel } from './panels/diagnostics.js';
import { initializeSettingsNavigation } from './settings-navigation.js';
import { initializeWaitingTimes } from './panels/waiting-times.js';
import { initializeTroubleshooting } from './panels/troubleshooting.js';
import { initializeManagedBlocking } from './panels/managed-blocking.js';

export function initializeSettings(root: HTMLElement, options: {
  current(): AdapterView | null; selected(): string; visible(): boolean; inVault(): boolean;
  send: SendCommand; feedback(message: string, tone?: FeedbackTone): void;
  openVault(preserveFeedback?: boolean): void; leaveVault(): void;
  openBookmarkEditor(trigger: HTMLButtonElement): void;
  initial: unknown; remember(): void;
}) {
  const element = within(root);
  const navigation = initializeSettingsNavigation(root, { initial: options.initial, remember: options.remember });
  const diagnosticRoot = element('diagnostics');
  const diagnostics = initializeDiagnosticsPanel(diagnosticRoot, {
    visible: () => options.visible() && !diagnosticRoot.hidden, selected: options.selected, feedback: options.feedback,
  });
  const waitingTimes = initializeWaitingTimes(element('timing-settings'), () => options.current()?.controller?.snapshot?.configuration,
    options.send, options.feedback, () => options.openVault(true));
  const troubleshoot = initializeTroubleshooting(element('recovery-section'), options.send, () => options.openVault());
  const managed = initializeManagedBlocking(element('managed-section'));
  const editPins = element<HTMLButtonElement>('edit-pins');
  editPins.addEventListener('click', () => options.openBookmarkEditor(editPins));
  element('show-vault').addEventListener('click', () => options.openVault());
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-settings-panel]')) {
    button.addEventListener('click', () => { if (options.inVault()) options.leaveVault(); });
  }
  function render(view: AdapterView | null, ready: boolean, busy: boolean, vaultStatus: string) {
    const proposal = view?.controller?.snapshot?.vaultState.pendingProposal;
    const visible = options.inVault();
    setAttribute(element('show-vault'), 'aria-current', visible ? 'page' : 'false');
    setAttribute(element('show-vault'), 'aria-pressed', String(visible));
    setProperty(element('settings-pending'), 'textContent', vaultStatus);
    setProperty(element('settings-pending'), 'hidden', proposal == null);
    setProperty(element('settings-vault-label'), 'hidden', proposal != null);
    setAttribute(element('show-vault'), 'aria-label', proposal ? `Vault, ${vaultStatus}` : 'Vault');
    waitingTimes.render(busy || !ready || proposal != null);
    troubleshoot(view, ready, busy, options.visible() && navigation.value() === 'recovery-section');
    managed(view?.managed);
    diagnostics.render(view);
  }
  return {
    navigation, diagnostics, render,
    setBookmarkEditorAvailable(available: boolean) { setProperty(editPins, 'disabled', !available); },
    recovery() { navigation.choose('recovery-section'); element('recover').focus(); },
  };
}
