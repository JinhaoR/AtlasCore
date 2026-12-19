import { nonnegativeInteger, positiveInteger } from "./access-state.js";
import { evaluateMany } from "./evaluate.js";
import type { Policy, Decision } from "./models.js";
import type { AtlasConfiguration } from './atlas-models.js';
import type {
  PolicyCancellation, PolicyClassification, PolicyClassificationChange, PolicyListChanges,
  PolicyProposal, PolicyProposalResult, PolicyReview, PolicyReviewResult, VaultCommitPreparation,
  VaultContext, VaultError, VaultRejection, VaultState,
} from "./vault-models.js";
import {
  canonicalPolicy, freezeVaultData, prepareVaultContext, readVaultTiming, samePolicy,
} from "./vault-state.js";

import { readConfiguration, sameConfiguration } from "./configuration.js";

function reject(reason: VaultError, nextState: VaultState | null): VaultRejection {
  return freezeVaultData({ ok: false, reason, nextState });
}

/** Freeze one complete proposed policy without changing active policy or access. */
function createProposal(
  candidateInput: unknown, configurationInput: unknown, input: unknown, timingInput: unknown,
): PolicyProposalResult {
  const prepared = prepareVaultContext(input);
  if (!prepared.ok) return reject(prepared.reason, null);
  const { policy, policyRevision, state, now, configuration, configurationRevision } = prepared.value;
  if (state.pendingProposal !== null) return reject("PROPOSAL_PENDING", state);
  const candidatePolicy = canonicalPolicy(candidateInput);
  if (candidatePolicy === null) return reject("INVALID_CANDIDATE_POLICY", state);
  const candidateConfiguration = configuration === undefined ? undefined
    : readConfiguration(configurationInput === undefined ? configuration : configurationInput);
  if (candidateConfiguration === null || (configuration === undefined && configurationInput !== undefined)) return reject('INVALID_CONFIGURATION', state);
  if (samePolicy(candidatePolicy, policy) && (configuration === undefined
    || sameConfiguration(candidateConfiguration!, configuration))) return reject("NO_POLICY_CHANGE", state);
  // Active protection governs its own replacement. Candidate terms never control this delay.
  const timing = readVaultTiming(configuration?.vaultTiming ?? timingInput);
  if (timing === null) return reject("INVALID_TIMING", state);
  if (!positiveInteger(state.nextProposalId + 1)) return reject("ID_EXHAUSTED", state);
  const readyAt = now + timing.waitMs;
  const confirmBy = readyAt + timing.confirmationWindowMs;
  if (!nonnegativeInteger(readyAt) || !nonnegativeInteger(confirmBy)) return reject("TIME_OVERFLOW", state);
  const proposal: PolicyProposal = {
    id: state.nextProposalId, basePolicyRevision: policyRevision, candidatePolicy,
    createdAt: now, readyAt, confirmBy,
    ...(candidateConfiguration === undefined ? {} : { candidateConfiguration, baseConfigurationRevision: configurationRevision! }),
  };
  return freezeVaultData({
    ok: true, type: "PROPOSED", proposal,
    nextState: { ...state, pendingProposal: proposal, nextProposalId: state.nextProposalId + 1 },
  });
}

export function createPolicyProposal(candidateInput: unknown, input: unknown, timingInput: unknown): PolicyProposalResult {
  return createProposal(candidateInput, undefined, input, timingInput);
}

/** Settings share the same pending slot, freeze, review, confirmation and consumption. */
export function createSettingsProposal(candidateInput: unknown, input: unknown): PolicyProposalResult {
  const prepared = prepareVaultContext(input);
  if (!prepared.ok) return reject(prepared.reason, null);
  if (prepared.value.configuration === undefined) return reject('INVALID_CONFIGURATION', prepared.value.state);
  return createProposal(prepared.value.policy, candidateInput, input, undefined);
}

function findProposal(proposalId: unknown, context: VaultContext): PolicyProposal | VaultError {
  if (!positiveInteger(proposalId)) return "INVALID_PROPOSAL_ID";
  if (context.state.lastApplied?.proposalId === proposalId) return "ALREADY_COMMITTED";
  const proposal = context.state.pendingProposal;
  if (proposal === null || proposal.id !== proposalId) return "PROPOSAL_NOT_FOUND";
  return proposal;
}

function listChanges(before: readonly string[], after: readonly string[]): PolicyListChanges {
  const beforeSet = new Set(before);
  const afterSet = new Set(after);
  return {
    added: after.filter((host) => !beforeSet.has(host)),
    removed: before.filter((host) => !afterSet.has(host)),
  };
}

function classification(decision: Decision): PolicyClassification {
  return decision.outcome === "ALLOW" ? "WHITELIST"
    : decision.outcome === "DENY" ? "BLACKLIST" : "GREYLIST";
}

/** A read-only view of the frozen proposal, including actual Blacklist precedence. */
export function reviewPolicyProposal(proposalId: unknown, input: unknown): PolicyReviewResult {
  const prepared = prepareVaultContext(input);
  if (!prepared.ok) return { ok: false, reason: prepared.reason };
  const { policy, policyRevision, now, configuration, configurationRevision } = prepared.value;
  const proposal = findProposal(proposalId, prepared.value);
  if (typeof proposal === "string") return { ok: false, reason: proposal };
  if (proposal.basePolicyRevision !== policyRevision) return { ok: false, reason: "POLICY_CHANGED" };
  if (configuration !== undefined && proposal.baseConfigurationRevision !== configurationRevision) return { ok: false, reason: 'CONFIGURATION_CHANGED' };
  return freezeVaultData({ ok: true, review: reviewTerms(proposal, policy, now, configuration) });
}

/** Operates only on terms from the already validated snapshot. */
export function reviewTerms(proposal: PolicyProposal, policy: Policy, now: number,
  configuration?: AtlasConfiguration): PolicyReview {
  const candidate = proposal.candidatePolicy;
  const hosts = [...new Set([
    ...policy.whitelist, ...policy.blacklist, ...candidate.whitelist, ...candidate.blacklist,
    ...(policy.whitelistSubdomains ?? []), ...(candidate.whitelistSubdomains ?? []),
  ])].sort();
  const classifications: PolicyClassificationChange[] = [];
  const prior = evaluateMany(hosts, policy), proposed = evaluateMany(hosts, candidate);
  for (const [i, hostname] of hosts.entries()) {
    const before = classification(prior[i]!);
    const after = classification(proposed[i]!);
    if (before !== after) classifications.push({ hostname, before, after });
  }
  return {
    proposalId: proposal.id, basePolicyRevision: proposal.basePolicyRevision,
    candidatePolicy: candidate, createdAt: proposal.createdAt,
    readyAt: proposal.readyAt, confirmBy: proposal.confirmBy,
    phase: now >= proposal.confirmBy ? "EXPIRED" : now < proposal.readyAt ? "WAITING" : "READY",
    whitelist: listChanges(policy.whitelist, candidate.whitelist),
    ...(policy.whitelistSubdomains === undefined && candidate.whitelistSubdomains === undefined ? {}
      : { whitelistSubdomains: listChanges(policy.whitelistSubdomains ?? [], candidate.whitelistSubdomains ?? []) }),
    blacklist: listChanges(policy.blacklist, candidate.blacklist),
    classifications, invalidatesAccess: !samePolicy(candidate, policy),
    ...(configuration === undefined ? {} : { currentConfiguration: configuration,
      candidateConfiguration: proposal.candidateConfiguration!, baseConfigurationRevision: proposal.baseConfigurationRevision! }),
  };
}

/** Explicit confirmation computes a complete candidate. It does not publish or save policy. */
export function prepareVaultCommit(proposalId: unknown, input: unknown): VaultCommitPreparation {
  const prepared = prepareVaultContext(input);
  if (!prepared.ok) return reject(prepared.reason, null);
  const { policy, policyRevision, state, accessState, now, configuration, configurationRevision } = prepared.value;
  const proposal = findProposal(proposalId, prepared.value);
  if (typeof proposal === "string") return reject(proposal, state);
  if (proposal.basePolicyRevision !== policyRevision) return reject("POLICY_CHANGED", state);
  if (configuration !== undefined && proposal.baseConfigurationRevision !== configurationRevision) return reject('CONFIGURATION_CHANGED', state);
  if (now >= proposal.confirmBy) return reject("PROPOSAL_EXPIRED", state);
  if (now < proposal.readyAt) return reject("NOT_READY", state);
  const nextRevision = policyRevision + (samePolicy(policy, proposal.candidatePolicy) ? 0 : 1);
  const nextConfigurationRevision = configuration === undefined ? undefined : configurationRevision!
    + (sameConfiguration(configuration, proposal.candidateConfiguration!) ? 0 : 1);
  if (!nonnegativeInteger(nextRevision) || (nextConfigurationRevision !== undefined && !nonnegativeInteger(nextConfigurationRevision))) return reject("REVISION_EXHAUSTED", state);
  return freezeVaultData({
    ok: true, type: "COMMIT_PREPARED", nextState: state,
    candidate: {
      proposalId: proposal.id, expectedPolicyRevision: policyRevision, preparedAt: now,
      nextSnapshot: {
        ...(configuration === undefined ? {} : { configuration: proposal.candidateConfiguration!, configurationRevision: nextConfigurationRevision! }),
        policy: proposal.candidatePolicy,
        policyRevision: nextRevision,
        vaultState: {
          ...state, pendingProposal: null, policyRevision: nextRevision,
          lastApplied: { proposalId: proposal.id, policyRevision: nextRevision,
            ...(configuration === undefined ? {} : { configurationRevision: nextConfigurationRevision! }) },
        },
        accessState: { ...accessState, policyRevision: nextRevision },
      },
    },
  });
}

/** Consume a pending proposal, including expired/stale ones, without changing policy. */
export function cancelPolicyProposal(proposalId: unknown, input: unknown): PolicyCancellation {
  const prepared = prepareVaultContext(input);
  if (!prepared.ok) return reject(prepared.reason, null);
  const { state } = prepared.value;
  const proposal = findProposal(proposalId, prepared.value);
  if (typeof proposal === "string") return reject(proposal, state);
  return freezeVaultData({
    ok: true, type: "CANCELLED", proposalId: proposal.id,
    nextState: { ...state, pendingProposal: null },
  });
}
