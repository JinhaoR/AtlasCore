import { unpinWarning } from '../../components/bookmarks/unpin-warning.js';
import { directoryActions } from '../../components/action-menu/action-menu.js';
import { within, setProperty } from '../../dom.js';
import { destinationId, pinnedDestinations } from '../../presentation/home-model.js';
import { uiText } from '../../ui-text.js';
export function createSiteActions(panel, options, view, page) {
    const element = within(panel);
    const actions = directoryActions(panel, () => {
        const list = document.getElementById('sites-list');
        return list?.checkVisibility() ? list : document.getElementById('sites-search');
    });
    const text = (id, value) => setProperty(element(id), 'textContent', value);
    const { begin, inspect, stageRemoval, entries, notice } = page;
    let iconTarget = null;
    let pinSaving = false;
    function siteItem(button, id, label) {
        return actions.item(button, label, () => {
            iconTarget = null;
            view.selection = id;
            page.render(options.canEdit());
        });
    }
    function categoryItem(button, key, label) {
        return actions.item(button, label, source => {
            iconTarget = { key, source };
            page.render(options.canEdit());
        });
    }
    function render(selected, ready, locked) {
        text('pin-site', selected && pinnedDestinations([selected], options.pins()).length ? uiText.unpinFromHome : uiText.pinToHome);
        for (const id of ['edit-site', 'pin-site', 'site-info-action', 'remove-site'])
            setProperty(element(id), 'hidden', iconTarget !== null);
        setProperty(element('category-icon-action'), 'hidden', !iconTarget);
        setProperty(element('category-icon-action'), 'disabled', !options.canChooseIcon?.());
        setProperty(element('pin-site'), 'disabled', !ready || !selected || pinSaving);
        for (const id of ['edit-site', 'remove-site'])
            setProperty(element(id), 'disabled', locked || !selected);
        setProperty(element('site-info-action'), 'disabled', !selected);
    }
    element('edit-site').addEventListener('click', () => begin(view.selection));
    element('site-info-action').addEventListener('click', () => inspect(view.selection));
    element('category-icon-action').addEventListener('click', () => { if (iconTarget)
        options.chooseIcon?.(iconTarget.source, iconTarget.key); });
    element('pin-site').addEventListener('click', () => void (async () => {
        if (!page.available() || pinSaving)
            return;
        const selected = entries().find(entry => destinationId(entry) === view.selection);
        if (!selected)
            return;
        const pinned = !!pinnedDestinations([selected], options.pins()).length;
        const warning = pinned && unpinWarning(destinationId(selected));
        if (warning && !window.confirm(warning + ' Continue?'))
            return;
        pinSaving = true;
        options.changed();
        try {
            const result = await options.pin(destinationId(selected), !pinned, selected.hostnames);
            notice(result === 'SAVED' ? '' : uiText.pinSaveFailed, result === 'SAVED' ? 'status' : result === 'UNCERTAIN' ? 'uncertain' : 'error');
        }
        catch {
            notice(uiText.pinSaveFailed, 'uncertain');
        }
        finally {
            pinSaving = false;
            options.changed();
        }
    })());
    element('remove-site').addEventListener('click', () => void stageRemoval(view.selection));
    return { siteItem, categoryItem, render, close: actions.close };
}
