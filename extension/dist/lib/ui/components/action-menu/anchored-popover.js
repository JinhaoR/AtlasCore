import { setAttribute } from '../../dom.js';
function available(node) {
    return !!node?.isConnected && !node.matches(':disabled') && !node.closest('[inert]')
        && node.checkVisibility({ visibilityProperty: true });
}
/** A native auto popover lives in the same modal or parent popover as its
 * source. Watch its actual ancestors only for the lifetime of an opening. */
export function anchoredPopover(panel, fallback) {
    let dismiss;
    const close = (restore = false) => dismiss?.(restore);
    panel.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            close(true);
        }
        else if (event.key === 'Tab') {
            // Firefox continues its native Tab step from the restored source.
            close(true);
        }
    });
    panel.addEventListener('toggle', () => { if (!panel.matches(':popover-open'))
        close(); });
    function open(source, initial, expanded, pointer) {
        close();
        if (!available(source))
            return;
        const host = source.closest('dialog[open], :popover-open');
        const parent = panel.parentElement, next = panel.nextSibling;
        if (host && !host.contains(panel))
            host.append(panel);
        panel.showPopover({ source });
        if (expanded)
            setAttribute(expanded, 'aria-expanded', 'true');
        const label = expanded?.getAttribute('aria-label');
        const listeners = new AbortController();
        const { signal } = listeners;
        let anchor = source.getBoundingClientRect();
        function place() {
            if (!panel.matches(':popover-open'))
                return;
            anchor = source.getBoundingClientRect();
            const box = panel.getBoundingClientRect();
            const edge = 8, maxTop = window.innerHeight - box.height - edge;
            const maxLeft = document.documentElement.clientWidth - box.width - edge;
            const left = pointer?.clientX ?? anchor.left;
            const below = anchor.bottom + 4, above = anchor.top - box.height - 4;
            const top = pointer?.clientY ?? (below > maxTop && above >= edge ? above : below);
            panel.style.left = Math.max(edge, Math.min(left, maxLeft)) + 'px';
            panel.style.top = Math.max(edge, Math.min(top, maxTop)) + 'px';
        }
        function invalidate(scrolled = false) {
            const restore = panel.contains(document.activeElement) || document.activeElement === document.body;
            close(restore && !scrolled);
            if (restore && scrolled)
                restoreFocus(null);
        }
        function restoreFocus(preferred) {
            const target = available(preferred) ? preferred : fallback?.();
            if (target && available(target) && (!host || host.contains(target)))
                target.focus({ preventScroll: true });
        }
        const changes = new MutationObserver(() => {
            if (!available(source) || !panel.isConnected || (host && !host.contains(source))
                || expanded?.getAttribute('aria-label') !== label)
                invalidate();
        });
        const size = new ResizeObserver(place);
        dismiss = restore => {
            dismiss = undefined;
            listeners.abort();
            changes.disconnect();
            size.disconnect();
            if (panel.matches(':popover-open'))
                panel.hidePopover();
            if (expanded)
                setAttribute(expanded, 'aria-expanded', 'false');
            if (parent && panel.parentElement !== parent)
                parent.insertBefore(panel, next?.parentElement === parent ? next : null);
            if (restore)
                restoreFocus(source);
        };
        for (let node = source; node; node = node.parentElement) {
            changes.observe(node, { childList: true, attributes: true,
                attributeFilter: ['hidden', 'disabled', 'open', 'inert', 'class', 'style', 'aria-label', 'data-view'] });
        }
        size.observe(source);
        size.observe(panel);
        window.addEventListener('resize', place, { signal });
        window.addEventListener('pagehide', () => close(), { signal });
        document.addEventListener('scroll', event => {
            if (!(event.target instanceof Node) || !event.target.contains(source))
                return;
            const current = source.getBoundingClientRect();
            if (current.x !== anchor.x || current.y !== anchor.y)
                invalidate(true);
        }, { capture: true, signal });
        panel.scrollTop = 0;
        place();
        initial.focus();
    }
    return { open, close };
}
