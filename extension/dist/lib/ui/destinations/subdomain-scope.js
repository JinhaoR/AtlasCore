import { normalizeTarget } from '@atlas/core';
import { parse } from 'tldts';
/** Presentation validation for an explicit Vault proposal, never authorization.
 * The private PSL section prevents selecting a whole hosting provider suffix. */
export function canUseSubdomainScope(hostname) {
    const target = normalizeTarget({ hostname: hostname.trim() });
    if (!target)
        return false;
    const parsed = parse(target.hostname, { allowPrivateDomains: true });
    return !parsed.isIp && (parsed.isIcann === true || parsed.isPrivate === true) && parsed.domain !== null
        && parsed.publicSuffix !== target.hostname;
}
export function subdomainScopeDescription(hostname) {
    const target = normalizeTarget({ hostname: hostname.trim() });
    if (!target)
        return 'Enter a website to see which subdomains you can include.';
    const parsed = parse(target.hostname, { allowPrivateDomains: true });
    if (parsed.publicSuffix === target.hostname && (parsed.isPrivate || parsed.isIcann)) {
        const kind = parsed.isPrivate ? 'shared by many sites' : 'shared by many domains';
        return `${target.hostname} is ${kind}. To include subdomains, enter your own site, such as your-site.${target.hostname}. You can still add ${target.hostname} on its own.`;
    }
    if (!canUseSubdomainScope(hostname))
        return 'Choose a registered hostname before including all subdomains.';
    return `Includes every current and future subdomain of ${target.hostname}. Your block list and the built-in block list still apply to them.`;
}
