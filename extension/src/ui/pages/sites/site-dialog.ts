import { within, setAttribute } from '../../dom.js';
import { nativeDialog } from '../../components/dialog.js';

export function createSiteDialog(dialog: HTMLDialogElement, closeDetails: () => void, keepEdit: () => Promise<void>) {
  const element = within(dialog);
  const modal = nativeDialog(dialog, () => element<HTMLButtonElement>('keep-site-edit').disabled, keepEdit);
  element('sites-back').addEventListener('click', closeDetails);
  element('keep-site-edit').addEventListener('click', modal.requestClose);
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) modal.requestClose();
  });
  return {
    render(open: boolean, editing: boolean) {
      setAttribute(dialog, 'aria-labelledby', editing ? 'site-draft-title' : 'site-detail-title');
      if (open) modal.show();
      else if (dialog.open) modal.close();
    },
    close: modal.close,
    restoreFocus(visible: () => boolean, fallback: () => void) {
      queueMicrotask(() => {
        if (visible()) modal.restoreFocus(fallback);
      });
    },
  };
}
