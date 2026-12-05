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
    if (!workflow.session || !window.confirm('Load the newer shared draft? Unsaved local edits in this window will be discarded.')) return;
    await workflow.session.idle(); await workflow.session.load(); reloaded(); notice('Newer saved draft loaded. Review it before submission.');
  })());
  return function render() {
    const { session, loadFailure } = workflow;
    const problem = !!loadFailure || !!session?.failure || !!session?.conflict;
    setProperty(root, 'hidden', !problem);
    text('draft-problem-title', session?.conflict ? 'A newer draft exists in another Atlas page' : !session?.loaded ? 'Your saved draft could not be loaded' : session.failure === 'UNCERTAIN' ? 'Your draft save could not be verified' : 'Your draft could not be saved');
    text('draft-problem-copy', session?.conflict ? 'Your edits remain in this page. Loading the newer shared draft will ask before replacing them.' : !session?.loaded ? 'Existing saved data has not been replaced. Retry loading before preparing or submitting changes.' : session.failure === 'UNCERTAIN' ? 'Your entered values remain in this page. The saved outcome is uncertain. Keep this page open and retry verification before submitting or closing.' : 'Your entered values remain in this page. Keep it open and retry saving before submitting or closing.');
    text('draft-problem-detail', session?.conflict ? 'DRAFT_CONFLICT' : session?.loadReason ?? session?.failure ?? (loadFailure ? 'DRAFT_STORAGE_UNAVAILABLE' : ''));
    setProperty(element('retry-destination-draft'), 'hidden', !loadFailure && !session?.unsaved && !session?.failure);
    setProperty(element('discard-damaged-draft'), 'hidden', session?.loadReason !== 'INVALID');
    setProperty(element('reload-shared-draft'), 'hidden', !session?.conflict);
  };
}
