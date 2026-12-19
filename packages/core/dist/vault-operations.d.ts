import type { AtlasError, AtlasOperation, AtlasSnapshot } from './atlas-models.js';
import type { ManagedBlacklist } from './managed-blacklist.js';
import type { Policy } from './models.js';
import type { VaultChange } from './vault-models.js';
type Proposal = Extract<AtlasOperation, {
    kind: 'PROPOSE_SITE' | 'PROPOSE_RESTORE' | 'PROPOSE_SETTINGS';
}>;
type Checked<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    reason: AtlasError;
};
export declare function readProposalOperation(input: Record<string, unknown>): Checked<Proposal>;
export declare function readBulkIds(input: unknown): number[] | null;
/** A legacy full-policy proposal remains whole. While current, reserve only its actual differences. */
export declare function legacyConflict(s: AtlasSnapshot, candidate: Policy, settings: boolean, changes: readonly VaultChange[]): boolean;
export declare function proposeChange(s: AtlasSnapshot, now: number, op: Proposal, managed?: ManagedBlacklist): Checked<{
    snapshot: AtlasSnapshot;
    id: number;
}>;
/** Validate every selected member against the same immutable snapshot and time before computing any result. */
export declare function confirmChanges(s: AtlasSnapshot, now: number, ids: readonly number[], bulk: boolean, managed?: ManagedBlacklist): Checked<AtlasSnapshot>;
export {};
