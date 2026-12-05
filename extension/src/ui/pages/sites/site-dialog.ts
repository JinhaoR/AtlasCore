import { within, setAttribute } from '../../dom.js';

export function createSiteDialog(dialog: HTMLDialogElement, closeDetails: () => void, keepEdit: () => Promise<void>) {
  const element = within(dialog);
  let opener: HTMLElement | null = null;
  element('sites-back').addEventListener('click', closeDetails);
  element('keep-site-edit').addEventListener('click', keepEdit);
  dialog.addEventListener('cancel', event => { event.preventDefault(); keepEdit(); });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) keepEdit();
  });
  return {
    render(open: boolean, editing: boolean) {
      setAttribute(dialog, 'aria-labelledby', editing ? 'site-draft-title' : 'site-detail-title');
      if (open && !dialog.open) { opener = document.activeElement as HTMLElement | null; dialog.showModal?.(); }
      if (!open && dialog.open) dialog.close();
    },
    close() { if (dialog.open) dialog.close(); },
    restoreFocus(visible: () => boolean, fallback: () => void) {
      const previous = opener;
      queueMicrotask(() => {
        if (!visible()) return;
        if (previous?.isConnected && previous !== document.body && previous.getClientRects().length) previous.focus({ preventScroll: true });
        else fallback();
      });
    },
  };
}
