import { setAttribute, setProperty, within } from '../dom.js';
import { controlPages } from '../../adapter/toolbar.js';
export function initializeTopNavigation(root, navigate) {
    const element = within(root);
    for (const page of controlPages)
        element(`show-${page}`).addEventListener('click', () => navigate(page));
    function render(page, ready) {
        for (const name of controlPages)
            setAttribute(element(`show-${name}`), 'aria-current', page === name ? 'page' : null);
        setProperty(element('vault-ready-count'), 'textContent', ready ? String(ready) : '');
        setAttribute(element('show-vault'), 'aria-label', ready ? `Vault, ${ready} ${ready === 1 ? 'change' : 'changes'} ready` : null);
    }
    return { render };
}
