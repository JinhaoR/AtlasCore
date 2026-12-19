import type { AtlasError, AtlasOperation, AtlasSnapshot } from './atlas-models.js';
import { nonnegativeInteger, positiveInteger } from './access-state.js';
import { readConfiguration, sameConfiguration } from './configuration.js';
import { hasJourneyFields as fields } from './journey-state.js';
import type { ManagedBlacklist } from './managed-blacklist.js';
import type { Policy } from './models.js';
import type { VaultChange } from './vault-models.js';
import { canonicalPolicy, sameEntries, samePolicy } from './vault-policy.js';
import {
  boundedList, changedHosts, combinedPolicy, disjoint, managedAdditions, maxApplied, maxPending, readScope,
  surroundingTerms, termsAt, validSubmissionId, validTerms, vaultChangeStatus, withinBudget,
} from './vault-changes.js';

type Proposal = Extract<AtlasOperation, { kind: 'PROPOSE_SITE' | 'PROPOSE_RESTORE' | 'PROPOSE_SETTINGS' }>;
type Checked<T> = { ok: true; value: T } | { ok: false; reason: AtlasError };
const invalid = (reason: AtlasError = 'INVALID_OPERATION') => ({ ok: false as const, reason });
const valid = <T>(value: T) => ({ ok: true as const, value });

export function readProposalOperation(input: Record<string, unknown>): Checked<Proposal> {
  const { kind } = input;
  const editing = Object.hasOwn(input, 'replaceId');
  if (editing && !positiveInteger(input.replaceId)) return invalid('INVALID_PROPOSAL_ID');
  const edit = editing ? { replaceId: input.replaceId as number } : {};
  if (kind === 'PROPOSE_SETTINGS') {
    const guarded = Object.hasOwn(input, 'baseConfigurationRevision');
    if (!fields(input, ['kind', 'candidateConfiguration', ...Object.keys(edit),
      ...(guarded ? ['baseConfigurationRevision'] : [])]) || editing && !guarded) return invalid();
    const candidateConfiguration = readConfiguration(input.candidateConfiguration);
    if (!candidateConfiguration) return invalid('INVALID_CONFIGURATION');
    if (!guarded) return valid<Proposal>({ kind, candidateConfiguration });
    if (!nonnegativeInteger(input.baseConfigurationRevision)) return invalid('INVALID_CONFIGURATION');
    return valid<Proposal>({ kind, candidateConfiguration, baseConfigurationRevision: input.baseConfigurationRevision, ...edit });
  }
  const correlated = Object.hasOwn(input, 'submissionId'), scoped = Object.hasOwn(input, 'scopeHostnames');
  if (!fields(input, ['kind','candidatePolicy','basePolicyRevision', ...Object.keys(edit),
    ...(correlated ? ['submissionId'] : []), ...(scoped ? ['scopeHostnames'] : [])])) return invalid();
  const { basePolicyRevision } = input;
  if (!nonnegativeInteger(basePolicyRevision)) return invalid('INVALID_POLICY_REVISION');
  const candidatePolicy = canonicalPolicy(input.candidatePolicy);
  if (!candidatePolicy) return invalid('INVALID_CANDIDATE_POLICY');
  if (kind === 'PROPOSE_RESTORE' && !editing && !correlated && !scoped)
    return valid<Proposal>({ kind, candidatePolicy, basePolicyRevision });
  if (kind !== 'PROPOSE_SITE' || correlated && !validSubmissionId(input.submissionId)) return invalid();
  const scopeHostnames = scoped ? readScope(input.scopeHostnames) : undefined;
  if (scopeHostnames === null) return invalid('INVALID_SCOPE');
  return valid<Proposal>({ kind, candidatePolicy, basePolicyRevision, ...edit,
    ...(scopeHostnames ? { scopeHostnames } : {}), ...(correlated ? { submissionId: input.submissionId as string } : {}) });
}

export function readBulkIds(input: unknown): number[] | null {
  if (!boundedList(input, maxPending) || !input.length) return null;
  const ids = [...input];
  return ids.every(positiveInteger) && new Set(ids).size === ids.length ? ids : null;
}

function scopeOf(policy: Policy, candidate: Policy, explicit?: readonly string[]) {
  const difference = changedHosts(policy, candidate);
  if (!difference.length) return invalid('NO_POLICY_CHANGE');
  const scopeHostnames = explicit ?? readScope(difference);
  if (!scopeHostnames) return invalid('VAULT_FULL');
  const names = new Set(scopeHostnames);
  if (difference.some(host => !names.has(host))) return invalid('INVALID_SCOPE');
  const scope = { scopeHostnames, before: termsAt(policy, names), after: termsAt(candidate, names) };
  return valid({ ...scope, coverage: surroundingTerms(policy, scope) });
}

function equivalent(a: VaultChange, b: VaultChange): boolean {
  if (a.kind === 'SETTINGS') return b.kind === 'SETTINGS'
    && sameConfiguration(a.candidateConfiguration, b.candidateConfiguration);
  return a.kind === b.kind && samePolicy(a.before, b.before) && samePolicy(a.after, b.after)
    && sameEntries(a.scopeHostnames, b.scopeHostnames) && samePolicy(a.coverage, b.coverage)
    && sameEntries(a.managedExceptions, b.managedExceptions);
}

/** A legacy full-policy proposal remains whole. While current, reserve only its actual differences. */
export function legacyConflict(s: AtlasSnapshot, candidate: Policy, settings: boolean,
  changes: readonly VaultChange[]): boolean {
  if (!changes.length) return false;
  if (settings && changes.some(c => c.kind === 'SETTINGS')) return true;
  const scope = scopeOf(s.policy, candidate);
  if (!scope.ok) return scope.reason !== 'NO_POLICY_CHANGE';
  return !disjoint([...changes, { ...scope.value, kind: 'SITE' }]);
}

export function proposeChange(s: AtlasSnapshot, now: number, op: Proposal, managed?: ManagedBlacklist):
  Checked<{ snapshot: AtlasSnapshot; id: number }> {
  const state = s.vaultState;
  const current = state.changes.filter(c => now < c.confirmBy);
  const replaceId = op.kind !== 'PROPOSE_RESTORE' ? op.replaceId : undefined;
  const replacing = current.find(c => c.id === replaceId);
  if (replaceId !== undefined && !replacing) return invalid('PROPOSAL_NOT_FOUND');
  const timing = s.configuration.vaultTiming;
  const readyAt = now + timing.waitMs, confirmBy = readyAt + timing.confirmationWindowMs;
  const id = state.nextProposalId;
  const common = { id, createdAt: now, readyAt, confirmBy, timing,
    basePolicyRevision: s.policyRevision, baseConfigurationRevision: s.configurationRevision };
  let change: VaultChange;
  if (op.kind === 'PROPOSE_SETTINGS') {
    if (op.baseConfigurationRevision !== s.configurationRevision) return invalid('CONFIGURATION_CHANGED');
    if (sameConfiguration(op.candidateConfiguration, s.configuration)) return invalid('NO_POLICY_CHANGE');
    change = { ...common, kind: 'SETTINGS', candidateConfiguration: op.candidateConfiguration };
  } else {
    if (op.basePolicyRevision !== s.policyRevision) return invalid('POLICY_CHANGED');
    const scope = scopeOf(s.policy, op.candidatePolicy, op.kind === 'PROPOSE_SITE' ? op.scopeHostnames : undefined);
    if (!scope.ok) return scope;
    change = { ...common, ...scope.value, kind: op.kind === 'PROPOSE_SITE' ? 'SITE' : 'RESTORE',
      managedExceptions: managedAdditions(scope.value, managed),
      ...(op.kind === 'PROPOSE_SITE' && op.submissionId ? { submissionId: op.submissionId } : {}) };
    if (!validTerms(change)) return invalid('PROPOSAL_CONFLICT');
  }
  if (replacing && replacing.kind !== change.kind) return invalid('INVALID_OPERATION');
  const receipt = change.kind === 'SETTINGS' ? undefined : change.submissionId;
  const prior = receipt && state.changes.find(c => c.kind !== 'SETTINGS' && c.submissionId === receipt);
  if (receipt && (state.applied.some(a => a.submissionId === receipt)
    || prior && !equivalent(prior, change))) return invalid('PROPOSAL_CONFLICT');
  for (const other of current) {
    if (equivalent(other, change) && vaultChangeStatus(other, s, now, managed) !== 'CONFLICT') {
      if (replacing && other.id !== replacing.id) return invalid('PROPOSAL_CONFLICT');
      return valid({ snapshot: s, id: other.id });
    }
  }
  if (prior) return invalid('PROPOSAL_CONFLICT');
  const pending = state.pendingProposal;
  if (pending && pending.confirmBy > now && pending.basePolicyRevision === s.policyRevision
    && pending.baseConfigurationRevision === s.configurationRevision
    && legacyConflict(s, pending.candidatePolicy,
      !sameConfiguration(s.configuration, pending.candidateConfiguration!), [change])) return invalid('PROPOSAL_CONFLICT');
  const changes = [...current.filter(c => c.id !== replaceId), change];
  if (!withinBudget(changes)) return invalid('VAULT_FULL');
  if (!disjoint(changes)) return invalid('PROPOSAL_CONFLICT');
  if (!positiveInteger(id + 1)) return invalid('ID_EXHAUSTED');
  if (!positiveInteger(readyAt) || !positiveInteger(confirmBy)) return invalid('TIME_OVERFLOW');
  return valid({ id, snapshot: { ...s, vaultState: { ...state, changes, nextProposalId: id + 1 } } });
}

/** Validate every selected member against the same immutable snapshot and time before computing any result. */
export function confirmChanges(s: AtlasSnapshot, now: number, ids: readonly number[], bulk: boolean,
  managed?: ManagedBlacklist): Checked<AtlasSnapshot> {
  const state = s.vaultState, selected: VaultChange[] = [];
  for (const id of ids) {
    const c = state.changes.find(change => change.id === id);
    if (!c) {
      if (state.applied.some(a => a.proposalId === id)) return invalid('ALREADY_COMMITTED');
      return invalid(state.pendingProposal?.id === id ? 'INVALID_OPERATION' : 'PROPOSAL_NOT_FOUND');
    }
    if (bulk && c.kind !== 'SITE') return invalid();
    switch (vaultChangeStatus(c, s, now, managed)) {
      case 'EXPIRED': return invalid('PROPOSAL_EXPIRED');
      case 'CONFLICT': return invalid('PROPOSAL_CONFLICT');
      case 'WAITING': return invalid('NOT_READY');
    }
    selected.push(c);
  }
  if (!disjoint(selected)) return invalid('PROPOSAL_CONFLICT');
  const settings = selected[0]?.kind === 'SETTINGS' ? selected[0] : null;
  const policyRevision = s.policyRevision + (settings ? 0 : 1);
  const configurationRevision = s.configurationRevision + (settings ? 1 : 0);
  if (!nonnegativeInteger(policyRevision) || !nonnegativeInteger(configurationRevision)) return invalid('REVISION_EXHAUSTED');
  const policy = combinedPolicy(selected, s.policy);
  if (!canonicalPolicy(policy)) return invalid('INVALID_CANDIDATE_POLICY');
  const consumed = new Set(ids);
  const applied = [...state.applied, ...selected.map(c => ({ proposalId: c.id, policyRevision, configurationRevision,
    ...(c.kind !== 'SETTINGS' && c.submissionId ? { submissionId: c.submissionId } : {}) }))].slice(-maxApplied);
  return valid({ ...s, policy, policyRevision, configuration: settings?.candidateConfiguration ?? s.configuration,
    configurationRevision, accessState: { ...s.accessState, policyRevision },
    vaultState: { ...state, policyRevision, changes: state.changes.filter(c => !consumed.has(c.id)), applied } });
}
