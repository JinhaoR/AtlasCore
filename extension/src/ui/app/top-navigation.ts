import { setAttribute, setProperty, within } from '../dom.js';
import { controlPages, type ControlPage } from '../../adapter/toolbar.js';

export function initializeTopNavigation(root: HTMLElement, navigate: (page: ControlPage) => void) {
  const element = within(root);
  for (const page of controlPages) element(`show-${page}`).addEventListener('click', () => navigate(page));

  function render(page: ControlPage, ready: number): void {
    for (const name of controlPages) setAttribute(element(`show-${name}`), 'aria-current', page === name ? 'page' : null);
    setProperty(element('vault-ready-count'), 'textContent', ready ? String(ready) : '');
    setAttribute(element('show-vault'), 'aria-label', ready ? `Vault, ${ready} ${ready === 1 ? 'change' : 'changes'} ready` : null);
  }
  return { render };
}
