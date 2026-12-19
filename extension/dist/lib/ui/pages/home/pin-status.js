import { evaluateMany } from '@atlas/core';
import { hasCommittedCollection } from '../../app/data-view.js';
/** Display of acknowledged rules only. Opening always obtains a fresh Core decision. */
export function pinAccessStatus(view, url, now) {
    return pinAccessStatuses(view, [url], now)[0];
}
/** Validate once for this render, with one timestamp for all the displayed deadlines. */
export function pinAccessStatuses(view, urls, now) {
    if (!urls.length)
        return [];
    const state = view?.controller;
    if (!hasCommittedCollection(state) || !state?.snapshot)
        return urls.map(() => 'Access unverified');
    return evaluateMany(urls, state.snapshot.policy).map(result => statusLabel(view, result, now));
}
function statusLabel(view, result, now) {
    if (result.outcome === 'DENY')
        return 'Blocked';
    if (result.outcome === 'ALLOW')
        return result.reason === 'WHITELISTED_SCOPE' ? 'Domain rule · safety checks apply' : 'Allowed';
    if ('target' in result) {
        const host = result.target.hostname;
        if (view?.temporaryAccess?.some(g => g.hostnames.includes(host) && g.expiresAt > now))
            return 'Temporary access';
        if (view?.pendingAccess?.some(g => g.hostnames.includes(host) && g.confirmBy > now))
            return 'Access request in progress';
    }
    return 'No saved access rule · checked when opened';
}
