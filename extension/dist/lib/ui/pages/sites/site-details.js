import { evaluate } from '@atlas/core';
import { within, setProperty } from '../../dom.js';
import { uiText } from '../../ui-text.js';
export function createSiteDetails(root) {
    const element = within(root);
    const text = (id, value) => setProperty(element(id), 'textContent', value);
    let detailKey = '';
    function render(selected, policy, editing) {
        setProperty(root, 'hidden', !selected || editing);
        const detail = JSON.stringify([selected, policy]);
        if (selected && policy && detail !== detailKey) {
            detailKey = detail;
            text('site-detail-title', selected.label);
            text('site-detail-category', selected.category);
            element('site-detail-hosts').replaceChildren(...selected.hostnames.map(hostname => {
                const row = document.createElement('li'), result = evaluate({ hostname }, policy);
                const heading = document.createElement('div');
                heading.className = 'site-host-heading';
                const address = document.createElement('strong'), status = document.createElement('span');
                status.className = 'policy-result';
                address.textContent = hostname;
                status.textContent = result.outcome === 'DENY' ? uiText.blocked : result.outcome === 'ALLOW' ? uiText.allowed : uiText.greylist;
                heading.append(address, status);
                row.append(heading);
                if (policy.whitelistSubdomains?.includes(hostname)) {
                    const scope = document.createElement('p');
                    scope.className = 'note';
                    scope.textContent = uiText.includedSubdomains;
                    row.append(scope);
                }
                return row;
            }));
        }
    }
    return { render, invalidate() { detailKey = ''; } };
}
