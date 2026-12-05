import { compileCuratedWhitelist } from '../../../../presets/curated-whitelist.js';
import { createPresetCoverage } from '../settings-model.js';
import { authorityInterruptionCopy, storageFailureCopy, startupCopy } from '../../../app/presentation.js';
import { within, setProperty } from '../../../dom.js';
export function initializeTroubleshooting(root, send, openVault) {
    const element = within(root);
    const text = (id, value) => setProperty(element(id), 'textContent', value);
    const presetHostnames = compileCuratedWhitelist().whitelist;
    const presetCoverage = createPresetCoverage(presetHostnames);
    element('recover').addEventListener('click', () => { void send({ kind: 'RECOVER' }); });
    element('propose-defaults').addEventListener('click', () => { void send({ kind: 'PROPOSE_CURATED_DEFAULTS' }); openVault(); });
    return function render(view, ready, busy, showCoverage) {
        const controller = view?.controller;
        const status = controller?.status;
        const policy = controller?.snapshot?.policy;
        const proposal = controller?.snapshot?.vaultState.pendingProposal;
        // This optional 294-host projection measured ~75 ms on first load. Do it only
        // when its Settings section is actually opened, retaining Core evaluation.
        const missingDefaults = showCoverage ? presetCoverage(policy) : null;
        const missingCount = policy ? missingDefaults?.length ?? 0 : 0;
        setProperty(element('curated-settings'), 'hidden', missingCount === 0);
        if (missingCount)
            text('preset-update-status', `${missingCount} bundled ${missingCount === 1 ? 'address is' : 'addresses are'} missing from your allowed sites. Your saved sites and blocks are kept.`);
        setProperty(element('propose-defaults'), 'hidden', missingCount === 0);
        setProperty(element('propose-defaults'), 'disabled', busy || !ready || proposal != null);
        setProperty(element('recover'), 'disabled', busy || ready || status === 'UNINITIALIZED' || status === 'COMMITTING');
        text('recover', view?.startup.status === 'FAILED' ? 'Retry startup' : 'Recover saved rules');
        const interruption = authorityInterruptionCopy(view?.authorityInterruption);
        const curated = view?.curatedUpgrade;
        text('policy', controller?.snapshot
            ? `Exact Allowed sites hosts: ${policy.whitelist.length}\nManual Blocked sites hosts: ${policy.blacklist.length}\nPolicy revision: ${controller.snapshot.policyRevision}\nState: ${status}${controller.reason ? ` · ${controller.reason}` : ''}${status === 'UNAVAILABLE' && view?.storage?.lastFailure ? `\n${storageFailureCopy(view.storage)}` : ''}`
                + (policy.whitelistSubdomains?.length ? `\nSubdomain scope bases: ${policy.whitelistSubdomains.join(', ')}` : '')
                + (curated ? `\nCurated expansion: ${curated.added.length} added, ${curated.alreadyPresent.length} already present, ${curated.skippedBlacklisted.length + curated.skippedManaged.length} skipped. Exact results are in the diagnostics export.` : '')
                + (interruption ? `\n${interruption}` : '')
            : startupCopy(view?.startup) || 'No verified policy loaded.');
    };
}
