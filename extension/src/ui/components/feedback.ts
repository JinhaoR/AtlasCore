import { setAttribute, setProperty } from '../dom.js';
import type { AtlasControllerResponse } from '@atlas/core';

export type FeedbackTone = 'status' | 'success' | 'error' | 'uncertain';
export interface ActionFeedback { readonly message: string; readonly tone: FeedbackTone; readonly detail?: string }
interface ActionResponse {
  readonly result?: AtlasControllerResponse; readonly error?: string;
  readonly opened?: boolean; readonly initialized?: boolean;
  readonly view?: { readonly controller?: { readonly status: string } | null };
}

/** Copy describes acknowledged operations, never grants permission or retries commands. */
export function actionFeedback(kind: string, response: ActionResponse | undefined): ActionFeedback {
  if (!response) return { tone: 'uncertain', message: 'Atlas could not establish the outcome. Check Troubleshooting before repeating this action.' };
  const reason = response.error ?? (response.result?.type === 'BLOCKED' || response.result?.type === 'REJECTED' ? response.result.reason : undefined);
  if (reason) {
    if (reason === 'COMMIT_UNKNOWN') return { tone: 'uncertain', message: 'Atlas could not verify whether the change was saved. Recover saved state before trying again.', detail: reason };
    if (kind === 'CONFIRM_SITES' && response.result?.type === 'REJECTED')
      return { tone: 'error', message: 'A selected change is no longer eligible. No changes were applied by this action. Check the updated list in Vault.', detail: reason };
    const known: Record<string, string> = {
      CONTENT_REMOVAL_IN_PROGRESS: 'Atlas is closing the previous page. Restart will be available in a moment.',
      POLICY_DRAFT_STALE: 'Your saved rules changed in another window. Review the newer rules before continuing.',
      PROPOSAL_PENDING: 'A change is already waiting in Vault. Confirm or cancel it first.',
      NO_POLICY_CHANGE: 'These changes are already in effect.',
      PROPOSAL_EXPIRED: 'The confirmation window ended. Check the remaining changes in Vault.',
      PROPOSAL_NOT_FOUND: 'That change is no longer pending. Review the current list in Vault.',
      ALREADY_COMMITTED: 'This change was already confirmed. Check your saved sites or settings.',
      PROPOSAL_CONFLICT: 'Another rule affects the same addresses. Edit or cancel the overlapping change in Vault.',
      VAULT_FULL: 'Vault is full. Confirm or cancel pending changes before adding another.',
      JOURNEY_NOT_FOUND: 'This Journey has already ended.',
      REQUEST_EXPIRED: 'Time ran out. Request access again if you still need it.',
      GRANT_NOT_FOUND: 'That temporary access is no longer active. Check the refreshed access list.',
      GRANT_EXPIRED: 'That temporary access has already expired.',
      POLICY_CHANGED: 'Your saved rules changed. Review them before requesting access again.',
      CONFIGURATION_CHANGED: 'Your settings changed. Review the current values before saving again.',
      INVALID_CANDIDATE_POLICY: 'Check the website names and review your changes again.',
      NOT_READY: 'Confirmation is not available yet. Keep the current request and wait for its confirmation window.',
      EXPIRED: 'The confirmation window ended. No new permission was created; start a new request if needed.',
      WRITE_FAILED: 'Atlas couldn’t save this change. Check the saved state in Settings → Advanced → Troubleshooting before trying again.',
      STORAGE_CONFLICT: 'Another window saved a change. Review the newer version before trying again.',
      STORAGE_UNAVAILABLE: 'Atlas could not open saved state. Use Troubleshooting to retry; no new access has been confirmed.',
      INVALID_POLICY: 'Check the website names and review your changes again.',
    };
    return { tone: reason === 'CONTENT_REMOVAL_IN_PROGRESS' || reason === 'NO_POLICY_CHANGE' ? 'status' : 'error', message: known[reason]
      ?? 'Atlas could not complete this action. Review the current state and Troubleshooting before trying again.', detail: reason };
  }
  if (response.initialized === false) return { tone: 'error', message: 'Initial policy was not saved. Check the hostnames; an existing policy cannot be replaced here.' };
  if (response.opened === false) return { tone: 'error', message: 'The tab changed before opening. Check the selected tab before continuing.' };
  if (response.result?.type === 'COMMITTED') {
    if (['PROPOSE_POLICY', 'PROPOSE_SETTINGS', 'PROPOSE_CURATED_DEFAULTS'].includes(kind))
      return { tone: 'success', message: 'Vault proposal saved. Active policy and settings are unchanged. Wait, review, then explicitly confirm.' };
    if (kind === 'CONFIRM_POLICY' || kind === 'CONFIRM_SITES') return { tone: 'success', message: 'Confirmed changes are now active.' };
    if (kind === 'CANCEL_POLICY') return { tone: 'success', message: 'Vault proposal cancelled. Active policy and settings are unchanged.' };
    if (kind === 'START_ACCESS') return { tone: 'success', message: 'Access request saved. Wait, then return to confirm temporary access.' };
    if (kind === 'CONFIRM_ACCESS') return { tone: 'success', message: 'Temporary access confirmed and saved. Its original expiry applies.' };
    if (kind === 'END_ACCESS') return { tone: 'success', message: 'Temporary access ended.' };
    if (kind === 'CANCEL_ACCESS') return { tone: 'success', message: 'Access request cancelled.' };
  }
  if (kind === 'RECOVER') return response.view?.controller?.status === 'READY'
    ? { tone: 'success', message: 'Saved state verified. Recovery has not confirmed any proposal or reset your policy.' }
    : { tone: 'error', message: 'Saved state is still unavailable. Your policy has not been reset. Check the recovery details.' };
  return { tone: 'status', message: '' };
}

/** Local outcomes keep their message beside the control, including acknowledged saves. */
export function renderInlineFeedback(node: HTMLElement, message: string, tone: 'error' | 'uncertain' | 'unavailable' | null = null): void {
  setAttribute(node, 'data-tone', tone);
  setAttribute(node, 'role', tone === 'error' || tone === 'uncertain' ? 'alert' : 'status');
  setProperty(node, 'textContent', message);
}

export function renderFeedback(node: HTMLElement, feedback: ActionFeedback): void {
  // Acknowledged changes are shown in their controls; avoid routine success banners.
  if(feedback.tone === 'success')feedback={...feedback,message:''};
  // Polling identical state must not repeatedly mutate a live region.
  if (node.dataset.tone !== feedback.tone) node.dataset.tone = feedback.tone;
  const role = feedback.tone === 'error' || feedback.tone === 'uncertain' ? 'alert' : 'status';
  if (node.getAttribute('role') !== role) node.setAttribute('role', role);
  if (node.getAttribute('aria-atomic') !== 'true') node.setAttribute('aria-atomic', 'true');
  if (node.textContent !== feedback.message) node.textContent = feedback.message;
  if (node.hidden !== (feedback.message === '')) node.hidden = feedback.message === '';
}
