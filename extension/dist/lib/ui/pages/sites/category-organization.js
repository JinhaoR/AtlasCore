import { setProperty, within } from '../../dom.js';
import { reconcileHomeLayout } from '../../presentation/home-layout.js';
import { openHomeLayoutRepository } from '../../presentation/home-layout-storage.js';
import { HomeLayoutSession } from '../../presentation/home-layout-session.js';
import { renderFeedback } from '../../components/feedback.js';
import { categoryIconPicker } from '../../components/icon-picker/icon-picker.js';
import { CategoryIconSession, openCategoryIconRepository, defaultCategoryIcon } from '../../presentation/category-icons.js';
import { CategoryOrderSession, openCategoryOrderRepository, categoryOrderKeys } from '../../presentation/category-order.js';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** One presentation surface; successful writes alone change the Home arrangement. */
export function initializeHomeOrganization(root, warning, changed, repository = () => openHomeLayoutRepository()) {
    const el = within(root);
    let session = null, catalog = [], verified = false;
    let failed = false, opening = false, disposed = false;
    let storage = null;
    let ordering = null, orderFailed = false;
    async function openOrder() {
        try {
            const repo = await openCategoryOrderRepository();
            if (disposed) {
                repo.close();
                return;
            }
            ordering = new CategoryOrderSession(repo, changed);
            orderFailed = false;
            await ordering.refresh();
        }
        catch {
            orderFailed = true;
        }
        if (!disposed)
            changed();
    }
    const orderKeys = () => categoryOrderKeys(ordering?.saved?.value, catalog, layout());
    async function reorder(key, target, visible) {
        if (!ordering)
            return;
        const next = [...visible], from = next.indexOf(key), to = next.indexOf(target);
        if (from < 0 || to < 0 || from === to)
            return;
        next.splice(to, 0, next.splice(from, 1)[0]);
        await ordering.change({ version: 1, mode: 'custom', keys: [...next, ...orderKeys().filter(k => !next.includes(k))], catalog: layout() });
    }
    let icons = null, iconStorage = null, iconOpenFailed = false, iconsOpening = false;
    const pickIcon = categoryIconPicker((key, value) => { void icons?.change(key, value); }, 'Category icon', () => el('sites-search'));
    async function openIcons() {
        if (iconsOpening || disposed)
            return;
        iconsOpening = true;
        try {
            iconStorage = await openCategoryIconRepository();
            if (disposed) {
                iconStorage.close();
                return;
            }
            icons = new CategoryIconSession(iconStorage, () => { if (!disposed)
                changed(); });
            iconOpenFailed = false;
            await icons.refresh();
        }
        catch {
            iconOpenFailed = true;
        }
        finally {
            iconsOpening = false;
            if (!disposed)
                changed();
        }
    }
    async function open() {
        if (opening || disposed)
            return;
        opening = true;
        try {
            storage = await repository();
            if (disposed) {
                storage.close();
                return;
            }
            session = new HomeLayoutSession(storage, () => { if (!disposed)
                changed(); });
            failed = false;
            await session.refresh();
            if (disposed)
                return;
            if (verified)
                await session.refresh(catalog);
        }
        catch {
            failed = true;
        }
        finally {
            opening = false;
            changed();
        }
    }
    function observe(next, available) {
        verified = available;
        if (!same(catalog, next)) {
            catalog = next;
            if (available)
                void session?.refresh(catalog);
        }
        else if (available && session?.saved === null && !session.busy && !session.failure)
            void session.refresh(catalog);
    }
    const layout = () => session?.current() ?? reconcileHomeLayout(null, catalog);
    async function change(key, action, completeDirectory = false) {
        if (!session)
            return;
        const visible = layout().categories.filter(c => (completeDirectory || c.visible) && catalog.some(item => item.key === c.key && (completeDirectory ? item.members.length > 0 : item.count > 0))).map(c => c.key);
        await session.change(key, action, typeof action === 'object' ? visible : undefined);
        changed();
    }
    function render() {
        const sort = el('sites-category-order');
        setProperty(sort, 'value', ordering?.saved?.value?.mode ?? 'custom');
        setProperty(sort, 'disabled', !ordering?.saved || ordering.busy || ordering.conflict || !!ordering.failure || !!ordering.draft);
        const orderIssue = orderFailed || !!ordering?.failure || !!ordering?.conflict;
        setProperty(el('category-order-error'), 'hidden', !orderIssue);
        setProperty(el('category-order-message'), 'textContent', ordering?.conflict
            ? 'Another window saved a newer order. Your change is retained; load the saved order to reconcile.'
            : 'Category order could not be saved or verified. Your change is retained; retry.');
        setProperty(el('retry-category-order'), 'hidden', !!ordering?.conflict);
        setProperty(el('reload-category-order'), 'hidden', !ordering?.conflict);
        const draft = session?.draft != null;
        const unavailable = failed || session?.failure === 'UNAVAILABLE';
        const message = session?.conflict ? 'Another Atlas page saved a newer layout. Your arrangement is retained here. Load the saved layout before making further changes.'
            : unavailable ? 'Home preferences could not be verified. Saved policy is unaffected. Retry loading preferences.'
                : session?.failure ? 'Your arrangement is not verified as saved. It is retained in this page; retry before closing the page. Home still uses the acknowledged layout.'
                    : session?.busy ? session.draft ? 'Saving Home layout…' : 'Loading Home preferences…'
                        : draft ? 'Your arrangement is awaiting a verified save. Home still uses the acknowledged layout.'
                            : session?.saved ? 'Category order saved. Hidden categories remain in All sites and search; pins are unchanged.'
                                : 'Loading Home preferences…';
        renderFeedback(el('home-layout-status'), { message: session?.conflict || session?.failure || failed ? message : '', tone: session?.conflict || session?.failure === 'UNCERTAIN' ? 'uncertain' : 'error' });
        setProperty(warning, 'hidden', !unavailable && !session?.failure && !session?.conflict);
        setProperty(warning, 'textContent', message);
        setProperty(el('retry-home-layout'), 'hidden', !failed && !session?.failure);
        setProperty(el('retry-home-layout'), 'disabled', opening || session?.busy === true || session?.conflict === true);
        setProperty(el('load-saved-home-layout'), 'hidden', !session?.conflict);
        setProperty(el('load-saved-home-layout'), 'disabled', session?.busy === true);
        const iconMessage = icons?.conflict ? 'Another Atlas page saved newer icons. Your choices are retained here. Load saved icons to reconcile.'
            : iconOpenFailed || icons?.failure === 'UNAVAILABLE' ? 'Category icons could not be loaded. Retry; saved order and access rules are unchanged.'
                : icons?.failure ? 'Icon changes are not verified as saved. Your choices are retained here; retry before closing.'
                    : icons?.busy ? 'Saving category icon…' : icons?.saved ? 'Icons save automatically. Automatic uses the category name.' : 'Loading category icons…';
        renderFeedback(el('category-icon-status'), { message: icons?.conflict || icons?.failure || iconOpenFailed ? iconMessage : '', tone: icons?.conflict || icons?.failure === 'UNCERTAIN' ? 'uncertain' : 'error' });
        setProperty(el('retry-category-icons'), 'hidden', !iconOpenFailed && !icons?.failure);
        setProperty(el('retry-category-icons'), 'disabled', iconsOpening || icons?.busy === true || icons?.conflict === true);
        setProperty(el('load-saved-category-icons'), 'hidden', !icons?.conflict);
    }
    el('retry-home-layout').addEventListener('click', () => {
        void (async () => {
            if (!session)
                await open();
            else
                await session.retry(catalog);
            changed();
        })();
    });
    el('load-saved-home-layout').addEventListener('click', () => {
        if (window.confirm('Load the newer saved Home layout? The unsaved arrangement in this page will be discarded. Policy, sites and pins will remain.'))
            void session?.useSaved(catalog).then(changed);
    });
    el('retry-category-icons').addEventListener('click', () => { void (icons ? icons.retry() : openIcons()); });
    el('load-saved-category-icons').addEventListener('click', () => {
        if (window.confirm('Discard these unsaved icon choices and load the newer saved icons?'))
            void icons?.useSaved();
    });
    window.addEventListener('pagehide', () => { disposed = true; storage?.close(); iconStorage?.close(); });
    el('sites-category-order').addEventListener('change', () => {
        const mode = el('sites-category-order').value;
        void ordering?.change({ version: 1, mode, keys: orderKeys(), catalog: layout() });
    });
    el('retry-category-order').addEventListener('click', () => { void (ordering ? ordering.retry() : openOrder()); });
    el('reload-category-order').addEventListener('click', () => { void ordering?.useSaved(); });
    window.addEventListener('pagehide', () => ordering?.repository.close());
    const initialized = Promise.all([open(), openIcons(), openOrder()]);
    const canChooseIcon = () => !!icons?.saved && !icons.busy && !icons.conflict && icons.failure !== 'UNAVAILABLE';
    function chooseIcon(button, key) {
        // A failed choice belongs to Retry. The picker and tile both show the last acknowledged icon.
        if (canChooseIcon())
            pickIcon(button, key, icons?.saved?.value?.entries.find(entry => entry.key === key)?.icon ?? '');
    }
    return { canChooseIcon, chooseIcon, observe, layout, render, change, initialized,
        reorder, orderKeys, orderMode: () => ordering?.saved?.value?.mode ?? 'custom',
        icon: (key, label) => icons?.icon(key, label) ?? defaultCategoryIcon(label),
        canMove: () => !!session?.saved && !session.busy && !session.conflict && !session.failure && !!ordering?.saved && !ordering.busy && !ordering.conflict && !ordering.draft && ordering.failure === null,
        loading: () => opening || (!session?.saved && !failed && !session?.failure),
        refresh: () => Promise.all([verified ? session?.refresh(catalog) : undefined, icons?.refresh(), ordering?.refresh()]), session: () => session };
}
