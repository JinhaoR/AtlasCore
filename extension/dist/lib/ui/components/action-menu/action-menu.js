import { setAttribute } from '../../dom.js';
import { anchoredPopover } from './anchored-popover.js';
/** One native light-dismiss popover for directory rows, tiles and search suggestions. */
export function directoryActions(panel, fallback) {
    const popover = anchoredPopover(panel, fallback);
    const actions = () => [...panel.querySelectorAll('button:not([hidden]):not(:disabled)')];
    panel.addEventListener('keydown', event => {
        if (!event.altKey && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            const items = actions(), index = items.indexOf(document.activeElement);
            if (!items.length)
                return;
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
                : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
            items[next]?.focus();
        }
    });
    // Restore focus before an action opens a dialog or a second native picker.
    panel.addEventListener('click', event => { if (event.target.closest('button:enabled'))
        popover.close(true); }, true);
    function item(primary, label, prepare) {
        const wrapper = document.createElement('div'), more = document.createElement('button');
        wrapper.className = 'directory-item';
        more.type = 'button';
        more.className = 'directory-more size-small';
        more.textContent = '⋯';
        more.setAttribute('aria-label', 'Actions for ' + label);
        more.setAttribute('aria-haspopup', 'menu');
        more.setAttribute('aria-controls', panel.id);
        more.setAttribute('aria-expanded', 'false');
        primary.setAttribute('aria-keyshortcuts', [primary.getAttribute('aria-keyshortcuts'), 'Shift+F10'].filter(Boolean).join(' '));
        function open(source, pointer) {
            popover.close();
            prepare(source);
            setAttribute(panel, 'aria-label', more.getAttribute('aria-label'));
            popover.open(source, actions()[0] ?? panel, more, pointer);
        }
        // Let Firefox recognize a trigger click before native light dismissal.
        // One handler still owns preparation and switching between rows.
        more.popoverTargetElement = panel;
        more.addEventListener('click', event => {
            event.preventDefault();
            if (more.getAttribute('aria-expanded') === 'true')
                popover.close(true);
            else
                open(more);
        });
        wrapper.addEventListener('contextmenu', event => {
            event.preventDefault();
            open(more.contains(event.target) ? more : primary, event.button === 2 ? event : undefined);
        });
        wrapper.addEventListener('keydown', event => {
            if (event.key === 'ContextMenu' || event.shiftKey && event.key === 'F10') {
                event.preventDefault();
                event.stopPropagation();
                open(event.target === more ? more : primary);
            }
        });
        wrapper.append(primary, more);
        return wrapper;
    }
    return { item, close: popover.close };
}
