import { setProperty } from '../dom.js';
/** Native focus containment. The feature owns the draft and the decision to close. */
export function nativeDialog(dialog, busy, dismiss) {
    let opener = null;
    const requestClose = () => { if (!busy())
        dismiss(); };
    dialog.addEventListener('cancel', event => { event.preventDefault(); requestClose(); });
    return {
        requestClose,
        show(from = document.activeElement) {
            if (dialog.open)
                return;
            opener = from;
            setProperty(dialog, 'hidden', false);
            dialog.showModal();
        },
        close() {
            if (dialog.open)
                dialog.close();
            setProperty(dialog, 'hidden', true);
        },
        restoreFocus(fallback) {
            if (dialog.open)
                return;
            if (opener && opener !== document.body && opener.isConnected !== false && !opener.closest('[hidden]')
                && !opener.matches(':disabled') && opener.getClientRects?.().length !== 0)
                opener.focus({ preventScroll: true });
            else
                fallback?.();
        },
    };
}
