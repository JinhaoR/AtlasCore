import type { Policy } from './models.js';
export declare function canonicalPolicy(value: unknown): Policy | null;
export declare function sameEntries(left: readonly string[], right: readonly string[]): boolean;
/** Both arguments have already been canonicalized. */
export declare function samePolicy(left: Policy, right: Policy): boolean;
