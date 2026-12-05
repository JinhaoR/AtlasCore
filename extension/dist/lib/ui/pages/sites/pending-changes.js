import { within, setAttribute, setProperty } from '../../dom.js';
export function createPendingChanges(root, openReview, resume, vault) {
    const element = within(root);
    const review = element('review-destination-draft'), edit = element('resume-destination-editor');
    review.addEventListener('click', openReview);
    edit.addEventListener('click', resume);
    element('sites-review-pending').addEventListener('click', vault);
    return {
        render(count, unfinished, reviewing, editing) {
            setProperty(edit, 'hidden', !unfinished || editing || reviewing);
            setProperty(review, 'disabled', !count);
            setProperty(review, 'hidden', !count || reviewing);
            setAttribute(review, 'aria-expanded', String(reviewing));
            setProperty(review, 'textContent', `${count} ${count === 1 ? 'change' : 'changes'} to review`);
        },
        vaultPending(pending) { setProperty(element('sites-pending'), 'hidden', !pending); },
        setVaultStatus(label) { setProperty(element('sites-review-pending'), 'textContent', label); },
        focusReview() { review.focus({ preventScroll: true }); },
    };
}
