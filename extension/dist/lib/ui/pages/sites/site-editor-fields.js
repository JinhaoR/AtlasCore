import { waitText } from './site-submissions.js';
import { editorHostname } from '../../destinations/search-prefill.js';
import { evaluate, isWhitelistRemoval, normalizeTarget } from '@atlas/core';
import { siteTerms } from '../../destinations/pending-sites.js';
import { samePolicy } from '../../destinations/destination-draft.js';
import { commonWwwCounterpart, explicitDestinationHosts } from '../../destinations/destination-policy.js';
import { canUseSubdomainScope, subdomainScopeDescription } from '../../destinations/subdomain-scope.js';
import { within, setProperty } from '../../dom.js';
import { fieldError } from '../../components/field-error.js';
/** Own form DOM/caret identity and scope copy. The workspace remains the only
 * draft owner; this component neither saves nor submits permission changes. */
export function editorFields(root, options) {
    const element = within(root);
    const error = fieldError(element('site-field-error'));
    const input = (id) => element(id);
    const text = (id, value) => setProperty(element(id), 'textContent', value);
    const json = (value) => JSON.stringify(value);
    let editorKey = '';
    function accessChoice() {
        if (input('site-preserve').checked)
            return 'PRESERVE';
        return input('site-block').checked ? 'BLACKLIST' : 'WHITELIST';
    }
    function currentEditor() {
        const editor = options.editor();
        if (!editor)
            return null;
        return { ...(editor.replaceId ? { replaceId: editor.replaceId } : {}), id: editor.id, name: input('site-name').value, hostname: editorHostname(input('site-hostname').value), category: input('site-category').value,
            access: accessChoice(), www: input('site-www').checked,
            extra: input('site-extra').value, pinned: input('site-pin').checked,
            ...(input('site-subdomains').checked ? { includeSubdomains: true } : {}) };
    }
    function restoreEditor() {
        if (!options.live())
            return;
        const editor = options.editor();
        if (!editor) {
            setProperty(root, 'hidden', true);
            editorKey = '';
            return;
        }
        if (json(editor) === editorKey)
            return;
        error.clear();
        editorKey = json(editor);
        setProperty(root, 'hidden', false);
        text('site-draft-title', editor.replaceId ? 'Edit pending change' : editor.id ? 'Edit site' : 'Add site');
        text('site-name-label', editor.id ? 'Name' : 'Name (optional)');
        setProperty(input('site-name'), 'value', editor.name);
        setProperty(input('site-hostname'), 'value', editor.hostname);
        setProperty(input('site-category'), 'value', editor.category);
        setProperty(element('site-preserve-rules'), 'hidden', editor.id === null);
        setProperty(input('site-preserve'), 'checked', editor.access === 'PRESERVE');
        setProperty(input('site-allow'), 'checked', editor.access === 'WHITELIST');
        setProperty(input('site-block'), 'checked', editor.access === 'BLACKLIST');
        setProperty(input('site-www'), 'checked', editor.www);
        setProperty(input('site-extra'), 'value', editor.extra);
        setProperty(input('site-pin'), 'checked', editor.pinned);
        setProperty(input('site-subdomains'), 'checked', editor.includeSubdomains === true);
        scope();
    }
    function scope(locked = false) {
        const hostname = editorHostname(input('site-hostname').value);
        const counterpart = commonWwwCounterpart(hostname);
        setProperty(input('site-name'), 'placeholder', options.editor()?.id ? '' : normalizeTarget({ hostname })?.hostname.slice(0, 100) ?? 'Site name');
        setProperty(input('site-www'), 'disabled', locked || counterpart === null);
        // Partial hostname typing must not reset a deliberate checkbox choice.
        text('site-www-label', counterpart === null ? 'Include the matching www address' : `Include ${counterpart}`);
        const hosts = explicitDestinationHosts(hostname, counterpart !== null && input('site-www').checked, input('site-extra').value);
        const access = accessChoice(), editor = options.editor(), policy = options.policy();
        const scopeAvailable = canUseSubdomainScope(hostname);
        setProperty(input('site-subdomains'), 'disabled', locked || access !== 'WHITELIST' || !scopeAvailable);
        text('site-subdomains-label', `Also allow all subdomains of ${hostname || 'this website'}`);
        text('site-subdomains-help', subdomainScopeDescription(hostname));
        setProperty(element('site-subdomains-help'), 'hidden', !input('site-subdomains').checked && scopeAvailable);
        const coverage = [];
        const originals = editor?.id ? options.originalHosts(editor.id) : null;
        const roots = !hosts || access === 'BLACKLIST' ? [] : hosts.filter(h => h === hosts[0] && access !== 'PRESERVE' ? input('site-subdomains').checked : policy?.whitelistSubdomains?.includes(h));
        if (hosts && (editor?.id || hosts.length > 1 || input('site-subdomains').checked)) {
            if (access === 'PRESERVE' && policy) {
                const allowed = hosts.filter(h => policy.whitelist.includes(h)), blocked = hosts.filter(h => policy.blacklist.includes(h));
                if (allowed.length)
                    coverage.push('Allowed: ' + allowed.join(', ') + '.');
                if (blocked.length)
                    coverage.push('Blocked: ' + blocked.join(', ') + '.');
            }
            else
                coverage.push('Exact addresses: ' + hosts.join(', ') + '.');
            const removed = originals?.filter(h => !hosts.includes(h));
            if (removed?.length && access !== 'PRESERVE')
                coverage.push('Removing rules for ' + removed.join(', ') + '.');
            if (roots.length)
                coverage.push('Includes all current and future subdomains of ' + roots.join(', ') + '. Built-in and manual blocks still apply to additional subdomains.');
        }
        text('site-scope-preview', coverage.join(' '));
        const time = options.wait(), after = time ? ' after ' + waitText(time) : '';
        let display = access === 'PRESERVE', immediate = false;
        if (originals && policy && hosts && access !== 'PRESERVE' && !editor?.replaceId) {
            // Preview only this site's terms. The final save validates the full policy.
            const current = siteTerms(policy, originals);
            const desired = { whitelist: access === 'WHITELIST' ? hosts : [],
                blacklist: access === 'BLACKLIST' ? hosts : [], whitelistSubdomains: roots };
            display = samePolicy(current, desired);
            immediate = !display && isWhitelistRemoval(current, desired);
        }
        text('propose-site', editor?.replaceId ? 'Save changes' : !editor?.id ? 'Add site' : display ? 'Save details' : 'Save changes');
        text('site-next-step', editor?.replaceId ? `Changing access or addresses restarts this change’s wait. Confirm in Vault${after}.`
            : immediate ? 'You can remove this access now. You’ll be asked to confirm the removal.'
                : display ? access === 'PRESERVE' ? 'Details save immediately. Choose a new access rule to change addresses.'
                    : 'Details save immediately. Access stays the same.'
                    : access === 'BLACKLIST' ? `Confirm the block in Vault${after}.`
                        : `You can confirm ${editor?.id ? 'this change' : 'this site'} in Vault${after}.`);
        const meaningfulPin = access !== 'BLACKLIST' && (access !== 'PRESERVE'
            || hosts?.some(host => evaluate({ hostname: host }, options.policy() ?? { whitelist: [], blacklist: [] }).outcome === 'ALLOW'));
        setProperty(element('site-pin-field'), 'hidden', !meaningfulPin);
        setProperty(input('site-pin'), 'disabled', locked || !meaningfulPin);
    }
    return { read: currentEditor, restore: restoreEditor, scope, error,
        remember(editor) { editorKey = json(editor); },
        lock(locked) {
            for (const field of element('site-form').querySelectorAll('input, select'))
                if (!['site-www', 'site-pin', 'site-subdomains'].includes(field.id))
                    setProperty(field, 'disabled', locked);
            if (options.editor())
                scope(locked);
        },
    };
}
