import { evaluateMany, type Decision } from '@atlas/core';
import type { AdapterView } from '../../../adapter/firefox-adapter.js';
import { hasCommittedCollection } from '../../app/data-view.js';

/** Display of acknowledged rules only. Opening always obtains a fresh Core decision. */
export function pinAccessStatus(view: AdapterView | null, url: string, now: number): string {
  return pinAccessStatuses(view, [url], now)[0]!;
}

/** Validate once for this render, with one timestamp for all the displayed deadlines. */
export function pinAccessStatuses(view: AdapterView | null, urls: readonly string[], now: number): readonly string[] {
  if (!urls.length) return [];
  const state = view?.controller;
  if (!hasCommittedCollection(state) || !state?.snapshot) return urls.map(() => 'Access unverified');
  return evaluateMany(urls, state.snapshot.policy).map(result => statusLabel(view, result, now));
}

function statusLabel(view: AdapterView | null, result: Decision, now: number): string {
  if (result.outcome === 'DENY') return 'Blocked';
  if (result.outcome === 'ALLOW') return result.reason === 'WHITELISTED_SCOPE' ? 'Domain rule · safety checks apply' : 'Allowed';
  if ('target' in result) {
    const host = result.target.hostname;
    if (view?.temporaryAccess?.some(g => g.hostnames.includes(host) && g.expiresAt > now)) return 'Temporary access';
    if (view?.pendingAccess?.some(g => g.hostnames.includes(host) && g.confirmBy > now)) return 'Access request in progress';
  }
  return 'No saved access rule · checked when opened';
}
