import { normalizePolicy } from './policy.js';
export function canonicalPolicy(value) {
    const policy = normalizePolicy(value);
    if (policy === null)
        return null;
    return {
        whitelist: [...new Set(policy.whitelist)].sort(),
        blacklist: [...new Set(policy.blacklist)].sort(),
        ...(policy.whitelistSubdomains === undefined ? {} : { whitelistSubdomains: [...new Set(policy.whitelistSubdomains)].sort() }),
    };
}
export function sameEntries(left, right) {
    return left.length === right.length && left.every((host, index) => host === right[index]);
}
/** Both arguments have already been canonicalized. */
export function samePolicy(left, right) {
    return sameEntries(left.whitelist, right.whitelist) && sameEntries(left.blacklist, right.blacklist)
        && sameEntries(left.whitelistSubdomains ?? [], right.whitelistSubdomains ?? []);
}
