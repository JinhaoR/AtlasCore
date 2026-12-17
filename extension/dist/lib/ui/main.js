import { serviceLabel } from '../presets/curated-whitelist.js';
import { initializeSetup } from './app/setup.js';
import { initializeTopNavigation } from './app/top-navigation.js';
import { initializeBookmarkSync } from './components/bookmarks/bookmark-sync.js';
import { initializeSiteMarks } from './components/site-mark/site-mark.js';
import { initializeHomeGreylist } from './pages/access/access.js';
import { initializeHome } from './pages/home/home.js';
import { initializeSettings } from './pages/settings/settings-page.js';
import { initializeHomeOrganization } from './pages/sites/category-organization.js';
import { initializeSites } from './pages/sites/sites-page.js';
import { initializeVault } from './pages/vault/vault.js';
import { setProperty, within } from './dom.js';
import { actionFeedback, renderFeedback } from './components/feedback.js';
import { atlasPage, navigationMemory } from './app/navigation-state.js';
import { readVerifiedController } from './app/verified-view.js';
import { canQueueOperation, selectedContext, startupCopy } from './app/presentation.js';
import { RefreshLoop } from './app/refresh-loop.js';
import { hasSettingsChange, matchingReview, needsPolicyReview } from './pages/vault/vault-presentation.js';
import { viewportScrollSurface } from './app/viewport-scroll.js';
const element = within(document.body);
const text = (id, value) => { const node = element(id); if (node.textContent !== value)
    setProperty(node, 'textContent', value); };
const params = new URL(location.href).searchParams;
const navigation = navigationMemory({ getItem: key => sessionStorage.getItem(key), setItem: (key, value) => sessionStorage.setItem(key, value) });
// Tab identity belongs to explicit access details, never to a Home launcher.
let selected = (((!location.hash && params.get('view') === 'access') || location.hash === '#access') ? params.get('tab') : null) ?? '';
let view = null;
let queryAttempted = false;
let busy = false;
let disposed = false;
let renderQueued = false;
/** Several field/session callbacks can describe the same event-loop state. */
function requestRender() {
    if (disposed || renderQueued)
        return;
    renderQueued = true;
    queueMicrotask(() => { if (renderQueued && !disposed) {
        renderQueued = false;
        render();
    } });
}
let epoch = 0;
const preparingScopes = new Set();
let policyReview = null;
let policyReviewError = '';
let page = atlasPage(location.hash.slice(1)) ?? (params.get('view') === 'access' ? 'access' : 'home');
let vaultSection = history.state?.atlasVaultSection === 'settings' ? 'settings' : 'sites';
let section = page === 'vault' ? vaultSection : page;
const setup = initializeSetup(element('setup'), send);
const topNavigation = initializeTopNavigation(element('atlas-sidebar'), target => navigate(target));
const siteMarks = initializeSiteMarks(element('main-content'));
const homeGreylist = initializeHomeGreylist(element('access-section'), { send, prepare: prepareScope, label: serviceLabel, dismiss: dismissGreylist });
const settings = initializeSettings(element('settings'), {
    current: () => view, selected: () => selected, visible: () => page === 'settings', inVault: () => page === 'vault',
    send, feedback, openVault: preserve => navigate('vault', preserve), leaveVault: () => navigate('settings', true),
    openBookmarkEditor: trigger => home.openBookmarkEditor(trigger),
    initial: history.state?.atlasSettings,
    remember: () => { if (page === 'settings')
        history.pushState(historyData(), '', '#settings'); requestRender(); },
});
const vault = initializeVault(element('vault-section'), () => view?.controller, send, render, () => navigate(vaultSection, true));
const homeOrganization = initializeHomeOrganization(element('sites-section'), element('home-layout-warning'), requestRender);
const bookmarkSync = initializeBookmarkSync(element('bookmark-sync-dialog'), element('settings-connect-bookmarks'), element('bookmark-sync-warning'), requestRender);
setProperty(document.body.dataset, 'mode', 'control');
function feedback(message, tone = 'status') {
    renderFeedback(element('feedback'), { message, tone });
    element('feedback').dataset.source = '';
    syncSiteFeedback();
}
function syncSiteFeedback() {
    sites.syncFeedback(element('feedback'), section === 'sites');
}
async function send(command) {
    if (busy)
        return;
    busy = true;
    ++epoch;
    render();
    try {
        const response = await browser.runtime.sendMessage(command);
        if (response?.view)
            view = response.view;
        policyReview = matchingReview(view?.controller, policyReview);
        policyReviewError = '';
        const kind = command.kind;
        const result = actionFeedback(kind, response);
        // The Settings Vault shows the acknowledged change and announces completion in place.
        const vaultStatusVisible = section === 'settings' && response?.result?.type === 'COMMITTED'
            && (kind === 'PROPOSE_SETTINGS' || page === 'vault' && ['PROPOSE_CURATED_DEFAULTS', 'CONFIRM_POLICY', 'CANCEL_POLICY'].includes(kind));
        renderFeedback(element('feedback'), vaultStatusVisible ? { ...result, message: '' } : result);
        settings.diagnostics.lastAction(result.detail);
        return response;
    }
    catch {
        view = null;
        queryAttempted = true;
        const result = actionFeedback(command.kind, undefined);
        renderFeedback(element('feedback'), result);
    }
    finally {
        busy = false;
        ++epoch;
        render();
    }
}
function prepareScope(context) {
    const key = `${context.contextId}:${context.navigationId}:${view?.controller?.snapshot?.policyRevision}`;
    if (preparingScopes.has(key))
        return;
    preparingScopes.add(key);
    const ticket = epoch;
    void browser.runtime.sendMessage({ kind: 'PREPARE_ACCESS', tabId: context.tabId }).then(response => {
        const current = selectedContext(view?.contexts ?? [], selected);
        if (ticket === epoch && current?.contextId === context.contextId
            && current.navigationId === context.navigationId && response?.view) {
            view = response.view;
            render();
        }
    }).catch(() => { })
        .finally(() => { preparingScopes.delete(key); });
}
function dismissGreylist(contextId, navigationId) {
    const context = view?.contexts.find(c => String(c.tabId) === selected);
    if (context?.contextId !== contextId || context.navigationId !== navigationId)
        return;
    selected = '';
    // Clear the intercepted route too, so reloading Home cannot resurrect the
    // cancelled prompt. A new explicit navigation can still request access normally.
    const url = new URL(location.href);
    url.searchParams.delete('tab');
    url.searchParams.delete('view');
    history.replaceState(history.state, '', url);
    requestRender();
}
const sites = initializeSites(element('sites-section'), {
    initialView: history.state?.atlasSitesView,
    initialDirectory: history.state?.atlasSitesDirectory,
    directoryChanged: () => { if (page === 'sites')
        history.pushState(historyData(), '', '#sites'); },
    categoryIcon: (key, label) => homeOrganization.icon(key, label),
    chooseIcon: (source, key) => homeOrganization.chooseIcon(source, key),
    canChooseIcon: () => homeOrganization.canChooseIcon(),
    categoryOrder: () => homeOrganization.orderKeys(),
    categoryOrderMode: () => homeOrganization.orderMode(),
    canMoveCategories: homeOrganization.canMove,
    reorderCategory: homeOrganization.reorder,
    initialSelection: history.state?.atlasSitesSelection,
    viewChanged: () => { if (page === 'sites')
        history.pushState(historyData(), '', '#sites'); },
    siteMark: siteMarks.siteMark,
    controller: () => view?.controller, pins: () => home.pins(), propose: send, vault: () => navigate('vault', true),
    feedback: (message, tone = 'status') => {
        // Routine local draft progress belongs beside the workspace; actionable
        // failures still use the shared error surface and retain retry controls.
        if (tone === 'error' || tone === 'uncertain') {
            feedback(message, tone);
            element('feedback').dataset.source = 'sites';
        }
        else if (element('feedback').dataset.source === 'sites')
            feedback('');
        else
            syncSiteFeedback();
    },
    canEdit: () => !busy && canQueueOperation(view?.controller),
    attempted: () => queryAttempted && view?.startup?.status !== 'LOADING',
    changed: requestRender,
    position: navigation.value().sites,
    positionChanged: position => navigation.save({ ...navigation.value(), sites: position }),
    verify: () => readVerifiedController(async () => {
        const ticket = ++epoch;
        const response = await browser.runtime.sendMessage({ kind: 'GET_VIEW' });
        if (!response?.view || ticket !== epoch)
            return null;
        view = response.view;
        ++epoch;
        return view.controller;
    }),
    pin: (id, pinned, hosts) => home.savePin(id, pinned, hosts),
});
const home = initializeHome(element('workspace'), {
    chooser: element('pin-chooser'), editor: element('bookmark-editor'),
    setBookmarkEditorAvailable: settings.setBookmarkEditorAvailable,
    current: () => view, busy: () => busy, attempted: () => queryAttempted, metadata: () => sites.metadata(),
    chooseCategory: key => { sites.chooseCategory(key); navigate('sites'); }, categories: homeOrganization,
    siteMark: siteMarks.siteMark, open: url => send({ kind: 'OPEN_DESTINATION', url }),
    feedback, changed: requestRender, renderApp: render, retry: () => { void poll(); }, recover: openRecovery,
});
let restoredPage = false;
function render() {
    if (disposed)
        return;
    renderQueued = false;
    const focused = document.activeElement;
    const title = page === 'vault' ? 'Vault' : section === 'settings' ? 'Settings'
        : section === 'sites' ? 'Sites' : section === 'access' ? 'Greylist & Journeys' : 'Home';
    setProperty(document, 'title', `${title} · Atlas`);
    setProperty(document.body.dataset, 'section', section);
    setProperty(document.body.dataset, 'page', page);
    setProperty(document.body.dataset, 'mode', 'control');
    const controller = view?.controller;
    const ready = canQueueOperation(controller);
    const status = controller?.status;
    const startupMessage = startupCopy(view?.startup);
    text('startup-warning', startupMessage);
    setProperty(element('startup-warning'), 'hidden', startupMessage === '');
    setup.render(status === 'UNINITIALIZED', busy);
    setProperty(element('workspace'), 'hidden', status === 'UNINITIALIZED' || section !== 'home');
    setProperty(element('settings'), 'hidden', section !== 'settings');
    const vaultHost = element(vaultSection === 'sites' ? 'sites-vault-host' : 'settings-workspace');
    if (element('vault-section').parentElement !== vaultHost)
        vaultHost.append(element('vault-section'));
    settings.navigation.render(section === 'settings', page === 'vault' ? 'vault-section' : undefined);
    setProperty(element('sites-workspace'), 'hidden', page === 'vault');
    setProperty(element('sites-section'), 'hidden', section !== 'sites');
    setProperty(element('access-section'), 'hidden', section !== 'access');
    setProperty(element('destinations'), 'hidden', false);
    const proposal = controller?.snapshot?.vaultState.pendingProposal;
    topNavigation.render(section, proposal != null, hasSettingsChange(controller));
    const now = Date.now(); // Display only; controller uses its injected clock.
    const vaultStatus = vault.render(policyReview, policyReviewError, ready, busy, now, vaultSection, page === 'vault');
    sites.setVaultStatus(vaultStatus);
    settings.render(view, ready, busy, vaultStatus);
    bookmarkSync.render();
    home.render();
    sites.render(ready && !busy);
    vault.renderReceipt(sites.frozenReceipt());
    syncSiteFeedback();
    homeGreylist.render(view, now, busy, selected);
    if (!restoredPage && ready && sites.session()?.loaded && homeOrganization.session()?.saved) {
        restoredPage = true;
        const position = navigation.value().pages[page], initialPage = page;
        if (position)
            requestAnimationFrame(() => {
                if (page !== initialPage)
                    return;
                viewportScrollSurface(page, sites.view()).scrollTop = position.scroll;
                if (page === 'sites')
                    sites.focusSelection();
                else
                    document.getElementById(position.focus)?.focus({ preventScroll: true });
            });
    }
    if (focused instanceof HTMLButtonElement && focused.closest('#vault-section') && (focused.disabled || focused.closest('[hidden]'))
        && page === 'vault')
        element('vault-heading').focus();
}
function rememberPage() {
    const focus = document.activeElement;
    navigation.save({ ...navigation.value(), tab: selected, sites: sites.navigation(),
        pages: { ...navigation.value().pages, [page]: { scroll: viewportScrollSurface(page, sites.view()).scrollTop, focus: focus?.id ?? '' } } });
}
function historyData() {
    return { atlasSitesDirectory: sites.directory(), atlasSettings: settings.navigation.value(), atlasSitesView: sites.view(), atlasSitesSelection: sites.navigation().selection, atlasVaultSection: vaultSection };
}
function navigate(name, preserveFeedback = false, fromHistory = false) {
    const accessLink = name === 'access';
    if (name === 'home' && !fromHistory)
        selected = '';
    rememberPage();
    home.leave();
    sites.leave();
    if (!preserveFeedback)
        feedback('');
    if (name === 'vault' && !fromHistory && page !== 'vault')
        vaultSection = section === 'settings' ? 'settings' : 'sites';
    if (!fromHistory && page !== name)
        history.pushState(historyData(), '', `#${name}`);
    if (fromHistory) {
        sites.restoreDirectory(history.state?.atlasSitesDirectory);
        settings.navigation.restore(history.state?.atlasSettings);
        sites.restoreView(history.state?.atlasSitesView, history.state?.atlasSitesSelection);
    }
    if (fromHistory)
        vaultSection = history.state?.atlasVaultSection === 'settings' ? 'settings' : 'sites';
    page = name;
    section = name === 'vault' ? vaultSection : name;
    render();
    const target = name === 'vault' ? element('vault-section') : accessLink ? element('temporary-title') : element('main-content');
    if (name === 'sites')
        sites.focusSelection();
    else
        (name === 'vault' ? element('vault-heading') : target.id === 'main-content' ? target : target.querySelector('summary, h2') ?? target).focus({ preventScroll: true });
    const initialFocus = document.activeElement;
    const saved = navigation.value().pages[name];
    requestAnimationFrame(() => {
        if (page !== name)
            return;
        if (saved)
            viewportScrollSurface(page, sites.view()).scrollTop = saved.scroll;
        else if (name === 'vault')
            target.scrollIntoView({ block: 'start' });
        // Align first visits with the shared header, including in document flow.
        else
            window.scrollTo(0, 0);
        if (name === 'settings' && document.activeElement === initialFocus && !fromHistory) {
            element('settings-workspace').querySelector('.settings-card:not([hidden]) > summary')?.focus();
        }
        if (saved?.focus && document.activeElement === initialFocus && fromHistory) {
            const remembered = document.getElementById(saved.focus);
            if (remembered && !remembered.closest('[hidden]'))
                remembered.focus({ preventScroll: true });
        }
        // A previous Vault offset can belong to the other host. Keep the new
        // reading destination in view without undoing a user's move to a control.
        if (name === 'vault' && document.activeElement === element('vault-heading')) {
            element('vault-heading').scrollIntoView({ block: 'nearest' });
        }
    });
}
history.replaceState(historyData(), '', `#${page}`);
history.scrollRestoration = 'manual';
let controlTabId;
void browser.tabs.getCurrent().then(tab => { controlTabId = tab?.id; }).catch(() => undefined);
const controlNavigation = (message, sender) => {
    if (sender.id !== browser.runtime.id || sender.tab || sender.url !== browser.runtime.getURL('_generated_background_page.html')
        || disposed || controlTabId === undefined || message?.controlTabId !== controlTabId
        || message.kind !== 'CONTROL_NAVIGATE' || !atlasPage(message.page ?? '') || !Number.isSafeInteger(message.tabId))
        return false;
    const target = atlasPage(message.page);
    if (target === 'access')
        selected = String(message.tabId);
    navigate(target);
    void poll();
    return Promise.resolve({ navigated: true });
};
browser.runtime.onMessage.addListener(controlNavigation);
addEventListener('pagehide', () => browser.runtime.onMessage.removeListener(controlNavigation));
window.addEventListener('popstate', () => { navigate(atlasPage(location.hash.slice(1)) ?? 'home', true, true); });
window.addEventListener('pagehide', rememberPage);
// The fragment is the active route. A fragment navigation to #main-content
// would discard the route and could return the user to Home on reload.
element('skip-to-content').addEventListener('click', event => {
    event.preventDefault();
    const main = element('main-content');
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: 'start' });
});
function openRecovery() { navigate('settings'); settings.recovery(); }
element('sites-recovery').addEventListener('click', openRecovery);
document.addEventListener('keydown', (event) => {
    if (document.querySelector('dialog[open]'))
        return;
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLElement
        && (event.target.closest('input, textarea, select') || event.target.isContentEditable))
        return;
    event.preventDefault();
    navigate('home');
    home.focusSearch();
});
async function refreshView() {
    const ticket = epoch;
    try {
        const response = await browser.runtime.sendMessage({ kind: 'GET_VIEW' });
        if (!response?.view)
            throw new Error('VIEW_UNAVAILABLE');
        if (ticket === epoch && response?.view) {
            queryAttempted = true;
            view = response.view;
            const proposalId = view?.controller?.snapshot?.vaultState.pendingProposal?.id;
            if (proposalId !== undefined && !busy && needsPolicyReview(view?.controller, policyReview, Date.now())) {
                const reviewed = await browser.runtime.sendMessage({ kind: 'REVIEW_POLICY', proposalId });
                if (ticket === epoch && reviewed?.view) {
                    view = reviewed.view;
                    policyReview = reviewed.result?.type === 'REVIEW' ? reviewed.result.review : null;
                    policyReviewError = reviewed.result?.reason ?? '';
                }
            }
            else if (proposalId === undefined) {
                policyReview = null;
                policyReviewError = '';
            }
            if (ticket === epoch)
                render();
            if (ticket === epoch)
                void homeOrganization.refresh();
            if (ticket === epoch)
                void home.refresh();
            if (ticket === epoch)
                void sites.refresh();
        }
    }
    catch {
        if (ticket === epoch) {
            queryAttempted = true;
            view = null;
            policyReview = null;
            render();
        }
    }
    finally {
        await settings.diagnostics.refresh();
    }
}
const refreshLoop = new RefreshLoop(refreshView, { delay: () => view?.controller?.status === 'COMMITTING' || view?.controller?.status === 'LOADING' ? 100 : 1000 });
function poll() { return refreshLoop.request(); }
document.addEventListener('visibilitychange', () => {
    ++epoch;
    settings.diagnostics.invalidate();
    refreshLoop.setActive(!document.hidden);
    if (!document.hidden)
        render();
});
window.addEventListener('pagehide', () => {
    disposed = true;
    ++epoch;
    settings.diagnostics.dispose();
    refreshLoop.dispose();
    home.dispose();
    siteMarks.dispose();
});
home.loadPins();
render();
refreshLoop.setActive(!document.hidden);
