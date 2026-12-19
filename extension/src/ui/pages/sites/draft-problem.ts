import { within, setProperty } from '../../dom.js';
import type { FeedbackTone } from '../../components/feedback.js';
import type { SiteWorkflow } from './site-workflow.js';

/** Recovery actions for persisted work that is unavailable, unsaved or conflicting. */
export function createDraftProblem(root: HTMLElement, workflow: SiteWorkflow, reloaded: () => void,
  notice: (message: string, tone?: FeedbackTone) => void) {
  const element = within(root);
  const text = (id: string, value: string) => setProperty(element(id), 'textContent', value);
  element('retry-destination-draft').addEventListener('click', () => void workflow.retryDraft());
  element('discard-damaged-draft').addEventListener('click', () => void workflow.discardDamagedDraft());
  element('reload-shared-draft').addEventListener('click', () => void (async () => {
    if (!workflow.session || !window.confirm('Load the edits saved in the other window? Unsaved local edits in this window will be discarded.')) return;
    await workflow.session.idle(); await workflow.session.load(); reloaded(); notice('Saved edits loaded.');
  })());
  return function render() {
    const { session, loadFailure } = workflow;
    const problem = !!loadFailure || !!session?.failure || !!session?.conflict;
    setProperty(root, 'hidden', !problem);
    text('draft-problem-title', session?.conflict ? 'Another window has newer edits' : !session?.loaded ? 'Your saved edits could not be loaded' : session.failure === 'UNCERTAIN' ? 'Atlas couldn’t verify the save' : 'Atlas couldn’t save your edits');
    text('draft-problem-copy', session?.conflict ? 'Your edits remain in this page. Loading the saved edits will ask before replacing them.' : !session?.loaded ? 'Existing saved data has not been replaced. Retry loading before preparing or submitting changes.' : session.failure === 'UNCERTAIN' ? 'Your entered values remain in this page. The saved outcome is uncertain. Keep this page open and retry verification before submitting or closing.' : 'Your entered values remain in this page. Keep it open and retry saving before submitting or closing.');
    text('draft-problem-detail', session?.conflict ? 'DRAFT_CONFLICT' : session?.loadReason ?? session?.failure ?? (loadFailure ? 'DRAFT_STORAGE_UNAVAILABLE' : ''));
    setProperty(element('retry-destination-draft'), 'hidden', !loadFailure && !session?.unsaved && !session?.failure);
    setProperty(element('discard-damaged-draft'), 'hidden', session?.loadReason !== 'INVALID');
    setProperty(element('reload-shared-draft'), 'hidden', !session?.conflict);
  };
}
