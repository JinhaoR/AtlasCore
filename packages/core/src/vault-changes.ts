import type { AtlasConfiguration, AtlasSnapshot } from './atlas-models.js';
import { nonnegativeInteger, positiveInteger } from './access-state.js';
import { readConfiguration, readVaultTiming, sameConfiguration } from './configuration.js';
import { hasJourneyFields as fields } from './journey-state.js';
import { managedBlacklistContains, type ManagedBlacklist } from './managed-blacklist.js';
import type { Policy } from './models.js';
import { normalizeHostname } from './target.js';
import type { AppliedPolicyProposal, SiteChange, VaultChange, VaultChangeStatus, VaultState } from './vault-models.js';
import { canonicalPolicy, sameEntries, samePolicy } from './vault-policy.js';

export const maxPending = 256;
export const maxApplied = 1024;
const maxHosts = 4096;
const maxHostEntries = 32768;
const lists = ['whitelist','blacklist','whitelistSubdomains'] as const;
export const validSubmissionId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);

export function boundedList(input: unknown, limit: number): input is unknown[] {
  return Array.isArray(input) && input.length <= limit && Object.keys(input).length === input.length;
}

export function readScope(input: unknown, allowEmpty = false): string[] | null {
  if (!boundedList(input, maxHosts) || !allowEmpty && !input.length) return null;
  const hosts: string[] = [];
  for (const host of input) {
    if (typeof host !== 'string' || normalizeHostname(host) !== host) return null;
    hosts.push(host);
  }
  return new Set(hosts).size === hosts.length ? hosts.sort() : null;
}

function readTerms(input: unknown): Policy | null {
  if (!fields(input, lists) || !lists.every(k => boundedList(input[k], maxHosts))) return null;
  const policy = canonicalPolicy(input);
  return policy && lists.every(k => sameEntries(policy[k]!, input[k] as string[])) ? policy : null;
}

/** Collect exactly the addresses whose explicit terms differ, including hidden exact exceptions. */
export function changedHosts(a: Policy, b: Policy): string[] {
  const hosts = new Set<string>();
  for (const key of lists) {
    const before = new Set(a[key]), after = new Set(b[key]);
    for (const host of before) if (!after.has(host)) hosts.add(host);
    for (const host of after) if (!before.has(host)) hosts.add(host);
  }
  return [...hosts].sort();
}

export function termsAt(policy: Policy, names: ReadonlySet<string>): Policy {
  const pick = (entries: readonly string[] = []) => [...new Set(entries.filter(host => names.has(host)))].sort();
  return { whitelist: pick(policy.whitelist), blacklist: pick(policy.blacklist), whitelistSubdomains: pick(policy.whitelistSubdomains) };
}

function underRoot(host: string, roots: ReadonlySet<string>): boolean {
  for (let i = host.indexOf('.'); i >= 0; i = host.indexOf('.', i+1)) {
    if (roots.has(host.slice(i+1))) return true;
  }
  return false;
}

type Scope = Pick<SiteChange, 'scopeHostnames' | 'before' | 'after'>;
type Reservation = (Scope & Pick<SiteChange, 'kind'>) | { kind: 'SETTINGS' };
function roots(change: Scope): Set<string> {
  return new Set([...(change.before.whitelistSubdomains ?? []), ...(change.after.whitelistSubdomains ?? [])]);
}

/** Compare parent permissions and descendant exceptions without writing either. */
export function surroundingTerms(policy: Policy, change: Scope): Policy {
  const names = new Set(change.scopeHostnames);
  const scopes = roots(change), parents = new Set<string>();
  for (const host of names) {
    for (let i = host.indexOf('.'); i >= 0; i = host.indexOf('.', i+1)) parents.add(host.slice(i+1));
  }
  function related(entries: readonly string[] = [], broad = false) {
    if (!scopes.size && !broad) return [];
    const terms = entries.filter(host => !names.has(host) && (broad && parents.has(host) || scopes.size && underRoot(host, scopes)));
    return [...new Set(terms)].sort();
  }
  return { whitelist: related(policy.whitelist), blacklist: related(policy.blacklist),
    whitelistSubdomains: related(policy.whitelistSubdomains, true) };
}

export function managedAdditions(change: Scope, managed?: ManagedBlacklist): string[] {
  const before = new Set(change.before.whitelist), blocked = new Set(change.before.blacklist);
  const stillBlocked = new Set(change.after.blacklist);
  return change.after.whitelist.filter(host => (!before.has(host) || blocked.has(host))
    && !stillBlocked.has(host) && managed && managedBlacklistContains(managed, host));
}

export function validTerms(change: SiteChange): boolean {
  const { scopeHostnames, before, after, coverage, managedExceptions } = change;
  const hosts = new Set(scopeHostnames);
  if (!samePolicy(termsAt(before, hosts), before) || !samePolicy(termsAt(after, hosts), after)
    || samePolicy(before, after) || !samePolicy(surroundingTerms(coverage, change), coverage)) return false;
  const known = new Set(lists.flatMap(k => [...(before[k] ?? []), ...(after[k] ?? [])]));
  if (scopeHostnames.some(host => !known.has(host))) return false;
  const exceptions = new Set(managedExceptions);
  const blocked = new Set(after.blacklist), allowed = new Set(after.whitelist);
  const wasBlocked = new Set(before.blacklist), wasAllowed = new Set(before.whitelist);
  const broad = new Set(after.whitelistSubdomains), wasBroad = new Set(before.whitelistSubdomains);
  for (const host of hosts) {
    // Preserve existing mixed addresses exactly. Never add a hidden permission
    // under a manual block or hide an existing exact permission behind a new block.
    if (blocked.has(host) && (allowed.has(host) || broad.has(host))
      && (!wasBlocked.has(host) || allowed.has(host) && !wasAllowed.has(host)
        || broad.has(host) && !wasBroad.has(host))) return false;
    if (exceptions.has(host) && (!allowed.has(host) || blocked.has(host)
      || wasAllowed.has(host) && !wasBlocked.has(host))) return false;
  }
  if (managedExceptions.some(h => !hosts.has(h))) return false;
  return change.kind !== 'RESTORE' || (sameEntries(before.blacklist, after.blacklist)
    && before.whitelist.every(h => allowed.has(h)) && (before.whitelistSubdomains ?? []).every(h => broad.has(h)));
}

/** Cap the entire collection as well as each list, including surrounding terms. */
export function withinBudget(changes: readonly VaultChange[]): boolean {
  if (changes.length > maxPending) return false;
  let entries = 0;
  for (const change of changes) if (change.kind !== 'SETTINGS') {
    entries += change.scopeHostnames.length + change.managedExceptions.length;
    for (const policy of [change.before, change.after, change.coverage]) for (const list of lists) {
      const count = policy[list]?.length ?? 0;
      if (count > maxHosts) return false;
      entries += count;
    }
  }
  return entries <= maxHostEntries;
}

/** One owner for settings and for each address or descendant of a pending scope. */
export function disjoint(changes: readonly Reservation[]): boolean {
  const names = new Set<string>(), scopes = new Set<string>();
  let settings = false, restoration = false;
  for (const c of changes) {
    if (c.kind === 'SETTINGS') {
      if (settings) return false;
      settings = true;
    } else {
      if (c.kind === 'RESTORE' && restoration) return false;
      if (c.kind === 'RESTORE') restoration = true;
      for (const host of c.scopeHostnames) {
        if (names.has(host)) return false;
        names.add(host);
      }
      for (const root of roots(c)) scopes.add(root);
    }
  }
  for (const c of changes) if (c.kind !== 'SETTINGS') {
    const own = roots(c);
    for (const host of c.scopeHostnames) {
      for (let i = host.indexOf('.'); i >= 0; i = host.indexOf('.', i+1)) {
        const parent = host.slice(i+1);
        if (scopes.has(parent) && !own.has(parent)) return false;
      }
    }
  }
  return true;
}

/** UI projection and commit share the exact same scoped write. Validate against authority before applying. */
export function vaultCandidatePolicy(change: VaultChange, policy: Policy): Policy {
  return combinedPolicy([change], policy);
}

export function combinedPolicy(changes: readonly VaultChange[], policy: Policy): Policy {
  const sites = changes.filter((c): c is SiteChange => c.kind !== 'SETTINGS');
  if (!sites.length) return policy;
  const hosts = new Set(sites.flatMap(c => c.scopeHostnames));
  const merge = (k: keyof Policy) => [
    ...(policy[k] ?? []).filter(h => !hosts.has(h)), ...sites.flatMap(c => c.after[k] ?? []),
  ];
  const scopes = merge('whitelistSubdomains');
  return { whitelist: merge('whitelist'), blacklist: merge('blacklist'),
    ...(policy.whitelistSubdomains || scopes.length ? { whitelistSubdomains: scopes } : {}) };
}

export function matchingBaseline(change: SiteChange, policy: Policy): boolean {
  return samePolicy(termsAt(policy, new Set(change.scopeHostnames)), change.before)
    && samePolicy(surroundingTerms(policy, change), change.coverage);
}

/** For presentation with validated data. The planner repeats this check with its own time and managed authority. */
export function vaultChangeStatus(change: VaultChange, snapshot: AtlasSnapshot, now: number,
  managed?: ManagedBlacklist): VaultChangeStatus {
  if (now >= change.confirmBy) return 'EXPIRED';
  if (change.kind === 'SETTINGS' ? change.baseConfigurationRevision !== snapshot.configurationRevision
    : !matchingBaseline(change, snapshot.policy)
      || managed && !sameEntries(change.managedExceptions, managedAdditions(change, managed))) return 'CONFLICT';
  return now < change.readyAt ? 'WAITING' : 'READY';
}

function readChange(value: unknown): VaultChange | null {
  if (value === null || typeof value !== 'object') return null;
  const kind = (value as Record<string, unknown>).kind;
  if (kind !== 'SETTINGS' && kind !== 'SITE' && kind !== 'RESTORE') return null;
  const receipt = kind === 'SITE' && Object.hasOwn(value, 'submissionId');
  if (!fields(value, ['id','kind','basePolicyRevision','baseConfigurationRevision','createdAt','readyAt','confirmBy','timing',
    ...(kind === 'SETTINGS' ? ['candidateConfiguration'] : ['scopeHostnames','before','after','coverage','managedExceptions']),
    ...(receipt ? ['submissionId'] : [])])) return null;
  const { id, basePolicyRevision, baseConfigurationRevision, createdAt, readyAt, confirmBy } = value;
  const timing = readVaultTiming(value.timing);
  if (!positiveInteger(id) || !nonnegativeInteger(basePolicyRevision) || !nonnegativeInteger(baseConfigurationRevision)
    || !nonnegativeInteger(createdAt) || !positiveInteger(readyAt) || !positiveInteger(confirmBy)
    || !timing || readyAt !== createdAt + timing.waitMs || confirmBy !== readyAt + timing.confirmationWindowMs) return null;
  const common = { id, basePolicyRevision, baseConfigurationRevision, createdAt, readyAt, confirmBy, timing };
  if (kind === 'SETTINGS') {
    const candidateConfiguration = readConfiguration(value.candidateConfiguration);
    return candidateConfiguration && { ...common, kind, candidateConfiguration };
  }
  const scopeHostnames = readScope(value.scopeHostnames), managedExceptions = readScope(value.managedExceptions, true);
  const before = readTerms(value.before), after = readTerms(value.after), coverage = readTerms(value.coverage);
  if (!scopeHostnames || !sameEntries(scopeHostnames, value.scopeHostnames as string[])
    || !managedExceptions || !sameEntries(managedExceptions, value.managedExceptions as string[])
    || !before || !after || !coverage || receipt && !validSubmissionId(value.submissionId)) return null;
  const change: SiteChange = { ...common, kind, scopeHostnames, before, after, coverage, managedExceptions,
    ...(receipt ? { submissionId: value.submissionId as string } : {}) };
  return validTerms(change) ? change : null;
}

type Shared = Omit<VaultState, 'changes' | 'schema' | 'applied'>;
export function readVaultCollections(raw: unknown, evidence: unknown, state: Shared):
  Pick<VaultState, 'changes' | 'applied'> | null {
  if (!boundedList(raw, maxPending) || !boundedList(evidence, maxApplied)) return null;
  const ids = new Set<number>(), receipts = new Set<string>();
  const { pendingProposal, lastApplied, nextProposalId } = state;
  function unique(id: number, receipt?: string) {
    if (id >= nextProposalId || ids.has(id) || receipt && receipts.has(receipt)) return false;
    ids.add(id);
    if (receipt) receipts.add(receipt);
    return true;
  }
  if (pendingProposal) ids.add(pendingProposal.id);
  if (lastApplied) ids.add(lastApplied.proposalId);
  const changes: VaultChange[] = [], applied: AppliedPolicyProposal[] = [];
  for (const entry of raw) {
    const change = readChange(entry);
    const prev = changes.at(-1);
    if (change === null || !unique(change.id, change.kind === 'SETTINGS' ? undefined : change.submissionId)
      || change.createdAt > state.lastObservedAt || change.basePolicyRevision > state.policyRevision
      || prev && (prev.id >= change.id || prev.createdAt > change.createdAt
        || prev.basePolicyRevision > change.basePolicyRevision
        || prev.baseConfigurationRevision > change.baseConfigurationRevision)) return null;
    changes.push(change);
  }
  if (!withinBudget(changes) || !disjoint(changes)) return null;
  for (const entry of evidence) {
    const receipt = entry !== null && typeof entry === 'object' && Object.hasOwn(entry, 'submissionId');
    if (!fields(entry, ['proposalId','policyRevision','configurationRevision', ...(receipt ? ['submissionId'] : [])])) return null;
    const { proposalId, policyRevision, configurationRevision } = entry;
    const prev = applied.at(-1);
    if (!positiveInteger(proposalId) || !nonnegativeInteger(policyRevision) || !nonnegativeInteger(configurationRevision)
      || policyRevision + configurationRevision === 0 || policyRevision > state.policyRevision
      || prev && (prev.policyRevision > policyRevision || prev.configurationRevision! > configurationRevision)
      || receipt && (!validSubmissionId(entry.submissionId) || !policyRevision)
      || !unique(proposalId, entry.submissionId as string | undefined)) return null;
    applied.push({ proposalId, policyRevision, configurationRevision,
      ...(receipt ? { submissionId: entry.submissionId as string } : {}) });
  }
  return { changes, applied };
}

export function validChangeAuthority(state: VaultState, policy: Policy, revision: number,
  configuration: AtlasConfiguration, configRevision: number): boolean {
  return state.changes.every(c =>
    c.baseConfigurationRevision <= configRevision
    && (c.baseConfigurationRevision !== configRevision || c.timing.waitMs === configuration.vaultTiming.waitMs
      && c.timing.confirmationWindowMs === configuration.vaultTiming.confirmationWindowMs)
    && (c.kind === 'SETTINGS' ? c.baseConfigurationRevision !== configRevision
      || !sameConfiguration(configuration, c.candidateConfiguration)
      : c.basePolicyRevision !== revision || matchingBaseline(c, policy)))
    && state.applied.every(a => a.configurationRevision! <= configRevision);
}
