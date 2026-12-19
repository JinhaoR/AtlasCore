import type { AtlasConfiguration, AtlasSnapshot } from './atlas-models.js';
import { type ManagedBlacklist } from './managed-blacklist.js';
import type { Policy } from './models.js';
import type { SiteChange, VaultChange, VaultChangeStatus, VaultState } from './vault-models.js';
export declare const maxPending = 256;
export declare const maxApplied = 1024;
export declare const validSubmissionId: (id: unknown) => id is string;
export declare function boundedList(input: unknown, limit: number): input is unknown[];
export declare function readScope(input: unknown, allowEmpty?: boolean): string[] | null;
/** Collect exactly the addresses whose explicit terms differ, including hidden exact exceptions. */
export declare function changedHosts(a: Policy, b: Policy): string[];
export declare function termsAt(policy: Policy, names: ReadonlySet<string>): Policy;
type Scope = Pick<SiteChange, 'scopeHostnames' | 'before' | 'after'>;
type Reservation = (Scope & Pick<SiteChange, 'kind'>) | {
    kind: 'SETTINGS';
};
/** Compare parent permissions and descendant exceptions without writing either. */
export declare function surroundingTerms(policy: Policy, change: Scope): Policy;
export declare function managedAdditions(change: Scope, managed?: ManagedBlacklist): string[];
export declare function validTerms(change: SiteChange): boolean;
/** Cap the entire collection as well as each list, including surrounding terms. */
export declare function withinBudget(changes: readonly VaultChange[]): boolean;
/** One owner for settings and for each address or descendant of a pending scope. */
export declare function disjoint(changes: readonly Reservation[]): boolean;
/** UI projection and commit share the exact same scoped write. Validate against authority before applying. */
export declare function vaultCandidatePolicy(change: VaultChange, policy: Policy): Policy;
export declare function combinedPolicy(changes: readonly VaultChange[], policy: Policy): Policy;
export declare function matchingBaseline(change: SiteChange, policy: Policy): boolean;
/** For presentation with validated data. The planner repeats this check with its own time and managed authority. */
export declare function vaultChangeStatus(change: VaultChange, snapshot: AtlasSnapshot, now: number, managed?: ManagedBlacklist): VaultChangeStatus;
type Shared = Omit<VaultState, 'changes' | 'schema' | 'applied'>;
export declare function readVaultCollections(raw: unknown, evidence: unknown, state: Shared): Pick<VaultState, 'changes' | 'applied'> | null;
export declare function validChangeAuthority(state: VaultState, policy: Policy, revision: number, configuration: AtlasConfiguration, configRevision: number): boolean;
export {};
