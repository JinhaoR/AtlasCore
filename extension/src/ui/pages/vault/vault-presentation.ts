import type { AtlasSnapshot, VaultChange, PolicyProposal, Policy, AtlasConfiguration } from '@atlas/core';
import { timingFields, timingLabel } from '../settings/settings-model.js';

/** Display only. Round long waits up; Core still owns readiness and confirmation. */
export function vaultWait(deadline: number, now: number): string {
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  if (seconds < 60) return `${seconds}s left`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `${minutes}m left`;
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return `${hours}h${rest ? ` ${rest}m` : ''} left`;
}

export type Phase = 'ready' | 'waiting' | 'conflict';
export interface DecisionRow {
  id: number;
  phase: Phase;
  kind: VaultChange['kind'] | 'LEGACY';
  deadline: number;
  name: string;
  terms: string[];
  details: string[];
  policy: boolean;
}

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
export function deadlineLabel(deadline: number, now: number): string {
  if (deadline - now <= 3_600_000) {
    const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2,'0')}`;
  }
  const target = new Date(deadline), today = new Date(now), tomorrow = new Date(now);
  if (!Number.isFinite(target.getTime())) return vaultWait(deadline, now);
  tomorrow.setDate(today.getDate() + 1);
  const day = target.toDateString() === today.toDateString() ? 'Today'
    : target.toDateString() === tomorrow.toDateString() ? 'Tomorrow' : date.format(target);
  return `${day}, ${time.format(target)}`;
}

function configurationDiff(before: AtlasConfiguration, after: AtlasConfiguration) {
  return timingFields.filter(field => field.value(before) !== field.value(after))
    .map(field => `${field.label} · ${timingLabel(field,before)} → ${timingLabel(field,after)}`);
}
function ruleDiff(before: Policy, after: Policy) {
  const changes: string[] = [];
  for (const [key, add, remove] of [
    ['whitelist','Allow','Remove allowance for'], ['blacklist','Block','Unblock'],
    ['whitelistSubdomains','Allow all subdomains of','Remove subdomain rule for'],
  ] as const) {
    const old = new Set(before[key]), next = new Set(after[key]);
    for (const host of next) if (!old.has(host)) changes.push(`${add} ${host}`);
    for (const host of old) if (!next.has(host)) changes.push(`${remove} ${host}`);
  }
  return changes;
}

function describe(item: VaultChange | PolicyProposal, snapshot: AtlasSnapshot, label: string | undefined) {
  if (!('kind' in item)) {
    const policy = ruleDiff(snapshot.policy, item.candidatePolicy);
    const settings = item.candidateConfiguration ? configurationDiff(snapshot.configuration, item.candidateConfiguration) : [];
    return { name: 'Earlier change · confirm together', terms: [...policy, ...settings], details: [], policy: policy.length > 0 };
  }
  if (item.kind === 'SETTINGS') return { name: 'Change protection settings',
    terms: configurationDiff(snapshot.configuration, item.candidateConfiguration), details: [], policy: false };
  const terms = ruleDiff(item.before, item.after);
  const action = item.kind === 'RESTORE' ? 'Restore bundled sites'
    : item.after.blacklist.some(host => !item.before.blacklist.includes(host)) ? 'Block'
    : item.after.whitelist.some(host => !item.before.whitelist.includes(host)) ? 'Allow'
    : item.before.blacklist.some(host => !item.after.blacklist.includes(host)) ? 'Unblock' : 'Change access for';
  const name = item.kind === 'RESTORE' ? action : `${action} ${label || item.scopeHostnames[0]}`;
  // Keep the action in the heading for a single address. More complex edits
  // spell out each exact and broad rule separately.
  if (terms.length === 1 && terms[0] === `${action} ${item.scopeHostnames[0]}`) {
    if (label && label !== item.scopeHostnames[0]) terms[0] = item.scopeHostnames[0]!;
    else terms.length = 0;
  }
  if (item.managedExceptions.length) terms.unshift(`Overrides the built-in block list for ${item.managedExceptions.join(', ')}`);
  if (item.after.whitelistSubdomains?.length) terms.push('Subdomain rules include future subdomains. Blocked sites stay blocked.');
  const details = item.scopeHostnames.filter(host => (['whitelist','blacklist','whitelistSubdomains'] as const)
    .every(key => !!item.before[key]?.includes(host) === !!item.after[key]?.includes(host)))
    .map(host => `Unchanged · ${host}`);
  for (const root of item.coverage.whitelistSubdomains ?? []) details.push(`Subdomains of ${root} remain allowed unless blocked.`);
  return { name, terms, details, policy: true };
}

/** A read-only projection of acknowledged data. Time changes labels, never authority. */
export function decisions(snapshot: AtlasSnapshot, now: number, conflicts: readonly number[], label: (id:number) => string | undefined): DecisionRow[] {
  const { changes, pendingProposal } = snapshot.vaultState;
  const items = pendingProposal ? [...changes, pendingProposal] : changes;
  const rows: DecisionRow[] = [];
  for (const entry of items) {
    const phase = phaseOf(entry,snapshot,now,conflicts);
    if (!phase) continue;
    rows.push({ id:entry.id, phase, kind:'kind' in entry ? entry.kind : 'LEGACY',
      deadline:phase === 'waiting' ? entry.readyAt : entry.confirmBy, ...describe(entry,snapshot,label(entry.id)) });
  }
  return rows.sort((a,b) => a.deadline - b.deadline || a.id - b.id);
}

function phaseOf(entry: VaultChange | PolicyProposal, snapshot: AtlasSnapshot, now: number, conflicts: readonly number[]) {
  if (now >= entry.confirmBy) return null;
  const conflict = 'kind' in entry ? conflicts.includes(entry.id)
    : entry.baseConfigurationRevision !== snapshot.configurationRevision || entry.basePolicyRevision !== snapshot.policyRevision;
  return conflict ? 'conflict' : now >= entry.readyAt ? 'ready' : 'waiting';
}

/** The header does not need to format dates, receipts or policy diffs on every Home refresh. */
export function readyCount(snapshot: AtlasSnapshot, now: number, conflicts: readonly number[]) {
  const {pendingProposal, changes} = snapshot.vaultState;
  let count = pendingProposal && phaseOf(pendingProposal,snapshot,now,conflicts) === 'ready' ? 1 : 0;
  for (const change of changes) if (phaseOf(change,snapshot,now,conflicts) === 'ready') count++;
  return count;
}
