import { setAttribute } from '../../dom.js';
/** One native light-dismiss popover for directory rows, tiles and search suggestions. */
export function directoryActions(panel) {
    let trigger = null;
    const actions = () => [...panel.querySelectorAll('button:not([hidden]):not(:disabled)')];
    function close(restore = false) {
        if (panel.matches(':popover-open'))
            panel.hidePopover();
        if (restore && trigger?.isConnected)
            trigger.focus({ preventScroll: true });
    }
    panel.addEventListener('keydown', event => {
        if (event.key === 'Escape' || event.key === 'Tab') {
            if (event.key === 'Escape')
                event.preventDefault();
            close(true);
        }
        else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            const items = actions(), index = items.indexOf(document.activeElement);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
                : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
            items[next]?.focus();
        }
    });
    // Restore focus before an action opens a dialog or a second native picker.
    panel.addEventListener('click', event => { if (event.target.closest('button'))
        close(true); }, true);
    function item(primary, label, prepare) {
        const wrapper = document.createElement('div'), more = document.createElement('button');
        wrapper.className = 'directory-item';
        more.type = 'button';
        more.className = 'directory-more secondary size-small';
        more.textContent = '⋯';
        more.setAttribute('aria-label', 'Actions for ' + label);
        more.setAttribute('aria-haspopup', 'menu');
        more.setAttribute('aria-controls', panel.id);
        more.setAttribute('aria-expanded', 'false');
        primary.setAttribute('aria-keyshortcuts', [primary.getAttribute('aria-keyshortcuts'), 'Shift+F10'].filter(Boolean).join(' '));
        function open(source) {
            close();
            trigger = source;
            prepare(source);
            panel.showPopover({ source });
            const rect = source.getBoundingClientRect(), box = panel.getBoundingClientRect();
            panel.style.left = Math.max(0, Math.min(window.innerWidth - box.width, rect.right - box.width)) + 'px';
            panel.style.top = Math.max(0, Math.min(window.innerHeight - box.height, rect.bottom)) + 'px';
            (actions()[0] ?? panel).focus({ preventScroll: true });
        }
        more.addEventListener('click', () => open(more));
        wrapper.addEventListener('contextmenu', event => {
            event.preventDefault();
            open(more.contains(event.target) ? more : primary);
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
    // toggle events can coalesce when switching directly between items.
    let expanded = null;
    panel.addEventListener('toggle', () => {
        if (expanded)
            setAttribute(expanded, 'aria-expanded', 'false');
        expanded = panel.matches(':popover-open') ? trigger?.parentElement?.querySelector('.directory-more') ?? null : null;
        if (expanded)
            setAttribute(expanded, 'aria-expanded', 'true');
    });
    return { item, close };
}
