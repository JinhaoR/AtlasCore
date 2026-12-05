import { within, setAttribute, setProperty } from '../../dom.js';

export function createPendingChanges(root: HTMLElement, openReview: () => void, resume: () => void, vault: () => void) {
  const element = within(root);
  const review = element<HTMLButtonElement>('review-destination-draft'), edit = element('resume-destination-editor');
  review.addEventListener('click', openReview);
  edit.addEventListener('click', resume);
  element('sites-review-pending').addEventListener('click', vault);
  return {
    render(count: number, unfinished: boolean, reviewing: boolean, editing: boolean) {
      setProperty(edit, 'hidden', !unfinished || editing || reviewing);
      setProperty(review, 'disabled', !count);
      setProperty(review, 'hidden', !count || reviewing);
      setAttribute(review, 'aria-expanded', String(reviewing));
      setProperty(review, 'textContent', `${count} ${count === 1 ? 'change' : 'changes'} to review`);
    },
    vaultPending(pending: boolean) { setProperty(element('sites-pending'), 'hidden', !pending); },
    setVaultStatus(label: string) { setProperty(element('sites-review-pending'), 'textContent', label); },
    focusReview() { review.focus({ preventScroll: true }); },
  };
}
