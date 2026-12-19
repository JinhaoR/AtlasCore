import { within, setAttribute, setProperty } from '../../dom.js';
import type { SiteWorkflow } from './site-workflow.js';
import type { SitesOptions } from './sites-options.js';

export function createPendingChanges(root: HTMLElement, openReview: () => void, resume: () => void, options: SitesOptions, workflow: SiteWorkflow) {
  const element = within(root);
  const review = element<HTMLButtonElement>('review-destination-draft'), edit = element('resume-destination-editor');
  const owner = workflow.submissions;
  review.addEventListener('click', openReview);
  edit.addEventListener('click', resume);
  element('sites-review-pending').addEventListener('click', options.vault);
  element('verify-site-save').addEventListener('click', () => void owner.check());
  function retry(keep = false) {
    const item = owner.failed();
    if (!item || owner.busy || workflow.submitting) return;
    if (keep && !window.confirm('Keep current site details and discard the remaining edits? Your access rules will stay the same.')) return;
    void owner.settle(undefined, item, keep).finally(options.changed);
    options.changed();
  }
  element('retry-site-details').addEventListener('click', () => retry());
  element('keep-site-details').addEventListener('click', () => retry(true));
  return {
    render(count: number, unfinished: boolean, reviewing: boolean, editing: boolean) {
      const prepared = owner.prepared(), failed = owner.failed(), warning = element('site-details-warning');
      setProperty(edit, 'hidden', !unfinished || editing || reviewing || !!prepared);
      setProperty(review, 'disabled', !count);
      setProperty(review, 'hidden', !count || reviewing);
      setAttribute(review, 'aria-expanded', String(reviewing));
      setProperty(element('verify-site-save'), 'hidden', !prepared || workflow.submitting);
      setProperty(element('retry-site-details'), 'hidden', !failed);
      setProperty(element('keep-site-details'), 'hidden', !failed);
      for (const id of ['verify-site-save','retry-site-details','keep-site-details'])
        setProperty(element<HTMLButtonElement>(id), 'disabled', owner.busy || workflow.submitting || !!workflow.session?.conflict || !!workflow.session?.failure);
      setProperty(warning, 'hidden', !failed && (!prepared || workflow.submitting));
      setProperty(warning, 'textContent', failed ? 'Access confirmed. Check the details for ' +
        (failed.change.after ?? failed.change.before)!.metadata.label + '.' : prepared ? 'Check whether this change was saved.' : '');
      setProperty(element('sites-status'), 'hidden', !element('sites-feedback').hidden || !warning.hidden);
    },
    vaultPending(pending: boolean) { setProperty(element('sites-pending'), 'hidden', !pending); },
    focusReview() { review.focus({ preventScroll: true }); },
  };
}
