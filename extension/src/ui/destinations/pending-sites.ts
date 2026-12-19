import { evaluate, type AtlasSnapshot, type Policy } from '@atlas/core';
import { assessDraft, samePolicy, type DraftChange } from './destination-draft.js';
import { readDestinationPreferences, validDestinationId, type DestinationMetadata } from './destination-metadata.js';

/** Small, presentation-only counterpart of a protected change. Never store a
 * whole catalog or a candidate snapshot for every pending website. */
export interface PendingSite {
  readonly submissionId: string;
  readonly proposalId: number | null;
  readonly replaceId?: number;
  readonly phase: 'PREPARED' | 'PROPOSED' | 'APPLYING';
  readonly change: DraftChange;
  readonly previous: DestinationMetadata | null;
  readonly before: Policy;
  readonly after: Policy;
}

export function changeHosts(change: DraftChange): readonly string[] {
  return [...new Set([...(change.before?.metadata.hostnames ?? []), ...(change.after?.metadata.hostnames ?? [])])].sort();
}

export function siteTerms(policy: Policy, hosts: readonly string[]): Policy {
  const match = (host: string) => hosts.includes(host);
  return { whitelist: policy.whitelist.filter(match), blacklist: policy.blacklist.filter(match),
    whitelistSubdomains: policy.whitelistSubdomains?.filter(match) ?? [] };
}

const validMetadata = (item: DestinationMetadata, id: string) => item?.id === id &&
  readDestinationPreferences({ version: 1, destinations: [item], pending: null }).destinations.length === 1;
const validId = (id: number) => Number.isSafeInteger(id) && id > 0;
const validPolicy = (policy: Policy) => policy && Array.isArray(policy.whitelist) && Array.isArray(policy.blacklist)
  && evaluate('validation.example', policy).reason !== 'INVALID_POLICY';

function validSite(s: PendingSite): boolean {
  if (!s || typeof s.submissionId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(s.submissionId)
    || !['PREPARED','PROPOSED','APPLYING'].includes(s.phase)
    || (s.phase === 'PREPARED' ? s.proposalId !== null : !validId(s.proposalId!))
    || s.replaceId !== undefined && (!validId(s.replaceId) || s.replaceId === s.proposalId)
    || !validPolicy(s.before) || !validPolicy(s.after) || samePolicy(s.before, s.after)) return false;
  const c = s.change;
  if (!c || !validDestinationId(c.id) || !c.before && !c.after || s.previous !== null && !validMetadata(s.previous, c.id)) return false;
  for (const entry of [c.before, c.after]) if (entry !== null && (!entry || !validMetadata(entry.metadata, c.id)
    || typeof entry.pinned !== 'boolean' || !['WHITELIST','BLACKLIST','PRESERVE'].includes(entry.classification)
    || entry.includeSubdomains !== undefined && typeof entry.includeSubdomains !== 'boolean')) return false;
  const baseline = { policyRevision: 0, policy: s.before, metadata: [], pins: [], entries: c.before ? [c.before] : [] };
  const expected = assessDraft({ version: 1, id: s.submissionId, baseline, changes: [c], editor: null }, baseline).candidatePolicy;
  return !!expected && samePolicy(expected, s.after) && samePolicy(s.before, siteTerms(s.before, changeHosts(c)));
}

export function validPendingSites(sites: readonly PendingSite[]): boolean {
  return Array.isArray(sites) && sites.length <= 512 && sites.every(validSite)
    && new Set(sites.map(s => s.submissionId)).size === sites.length
    && new Set(sites.map(s => s.proposalId)).size === sites.length;
}

/** Never correlate a lost reply using the next sequential ID alone. */
export function siteOutcome(item: PendingSite, state: AtlasSnapshot) {
  const { changes, applied, nextProposalId } = state.vaultState;
  const match = changes.find(p => p.kind === 'SITE' && p.submissionId === item.submissionId
    && (item.proposalId === null || p.id === item.proposalId));
  const hosts = changeHosts(item.change);
  if (match?.kind === 'SITE' && match.confirmBy > state.vaultState.lastObservedAt
    && match.scopeHostnames.length === hosts.length && match.scopeHostnames.every(host => hosts.includes(host))
    && samePolicy(item.before, match.before) && samePolicy(item.after, match.after)) {
    return { type: 'WAITING' as const, proposal: match, id: match.id };
  }
  const committed = applied.find(p => p.submissionId === item.submissionId
    && (item.proposalId === null || p.proposalId === item.proposalId));
  if (committed) return { type: samePolicy(item.after, siteTerms(state.policy, changeHosts(item.change))) ? 'COMMITTED' as const : 'CONFLICT' as const,
    id: committed.proposalId };
  // An old poll can complete just before the newer workspace is read.
  return { type: item.proposalId !== null && nextProposalId <= item.proposalId ? 'UNVERIFIED' as const : 'RESOLVED' as const };
}
