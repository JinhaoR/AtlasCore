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
    element('propose-defaults').addEventListener('click', async () => {
        const response = await send({ kind: 'PROPOSE_CURATED_DEFAULTS' });
        if (response?.result?.type === 'COMMITTED')
            openVault();
    });
    element('restoration-vault').addEventListener('click', openVault);
    return function render(view, ready, busy, showCoverage) {
        const controller = view?.controller;
        const status = controller?.status;
        const policy = controller?.snapshot?.policy;
        const now = Date.now();
        const pending = controller?.snapshot?.vaultState.changes.some(c => c.kind === 'RESTORE' && now < c.confirmBy);
        // Evaluate optional coverage only while Troubleshooting is open.
        const missing = showCoverage && policy ? presetCoverage(policy).filter(host => !policy.blacklist.includes(host)) : [];
        setProperty(element('curated-settings'), 'hidden', !pending && !missing.length);
        text('preset-update-status', pending ? 'A request to restore bundled sites is in Vault.'
            : `${missing.length} bundled ${missing.length === 1 ? 'address is' : 'addresses are'} missing. Restoring them requires a wait and confirmation in Vault. Your sites and blocks are kept.`);
        setProperty(element('restoration-vault'), 'hidden', !pending);
        setProperty(element('propose-defaults'), 'hidden', !missing.length || !!pending);
        setProperty(element('propose-defaults'), 'disabled', busy || !ready);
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
