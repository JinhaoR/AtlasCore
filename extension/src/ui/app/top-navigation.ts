import { setAttribute, setProperty, within } from '../dom.js';
import { uiText } from '../ui-text.js';

const sections = ['home', 'sites', 'access', 'settings'] as const;
type Section = typeof sections[number];

export function initializeTopNavigation(root: HTMLElement, navigate: (section: Section) => void) {
  const element = within(root);
  for (const section of sections) element(`show-${section}`).addEventListener('click', () => navigate(section));
  element('brand-home').addEventListener('click', event => { event.preventDefault(); navigate('home'); });

  function render(section: Section, hasProposal: boolean, timingPending: boolean): void {
    for (const name of sections) {
      const button = element(`show-${name}`);
      setAttribute(button, 'aria-current', section === name ? 'page' : null);
    }
    const sitesPending = hasProposal && !timingPending;
    setProperty(element('settings-nav-status'), 'hidden', !timingPending);
    setProperty(element('sites-nav-status'), 'hidden', !sitesPending);
    const sitesLabel = sitesPending ? `${uiText.sites}, pending change` : uiText.sites;
    setAttribute(element('show-sites'), 'aria-label', sitesLabel);
    setProperty(element('show-sites'), 'title', sitesLabel);
    const label = timingPending ? 'Settings, pending change' : 'Settings';
    setAttribute(element('show-settings'), 'aria-label', label);
    setProperty(element('show-settings'), 'title', label);
  }
  return { render };
}
