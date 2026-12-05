import { loadWebsiteIcon } from './website-icons.js';
import { createWebsiteIconCache } from './website-icon-cache.js';
import { setAttribute, setProperty } from '../../dom.js';
/** Resolve and refresh website marks for the current page; release icon resources on disposal. */
export function initializeSiteMarks(root) {
    let disposed = false;
    const websiteIcons = new Map();
    const observedIcons = new Map();
    const assetCache = createWebsiteIconCache(browser.extension?.inIncognitoContext ? null : globalThis.caches);
    const iconSnapshot = browser.tabs.query({}).then((tabs) => {
        if (disposed)
            return;
        for (const tab of tabs)
            if (tab.url && tab.favIconUrl) {
                try {
                    const hostname = new URL(tab.url).hostname;
                    if (!observedIcons.has(hostname))
                        observedIcons.set(hostname, tab.favIconUrl);
                }
                catch { /* No website metadata. */ }
            }
    }).catch(() => { });
    const iconObserver = new IntersectionObserver((changes) => {
        for (const change of changes)
            if (change.isIntersecting) {
                iconObserver.unobserve(change.target);
                const image = change.target;
                void displayWebsiteIcon(image, image.dataset.hostname);
            }
    }, { rootMargin: '160px' });
    async function displayWebsiteIcon(image, hostname, refresh = false) {
        if (disposed)
            return;
        setProperty(image.dataset, 'hostname', hostname);
        if (!websiteIcons.has(hostname))
            websiteIcons.set(hostname, (async () => {
                const cached = refresh ? null : await assetCache.read(hostname);
                if (cached || disposed)
                    return cached;
                await iconSnapshot;
                const blob = disposed ? null : await loadWebsiteIcon(hostname, observedIcons.get(hostname));
                if (blob)
                    void assetCache.write(hostname, blob);
                return blob;
            })()
                .then((blob) => blob && !disposed ? URL.createObjectURL(blob) : null).catch(() => null));
        const loading = websiteIcons.get(hostname);
        const url = await loading;
        // Entry point changes and policy redraws can outlive an earlier lookup.
        if (!image.isConnected || image.dataset.hostname !== hostname || websiteIcons.get(hostname) !== loading)
            return;
        if (image.getAttribute('src') !== (url ?? 'site.svg'))
            image.src = url ?? 'site.svg';
    }
    function makeSiteMark(hostname, existing) {
        if (existing) {
            if (existing.dataset.hostname === hostname)
                return existing;
            const image = existing.querySelector('img');
            setProperty(existing.dataset, 'hostname', hostname);
            setProperty(image.dataset, 'hostname', hostname);
            image.src = 'site.svg';
            iconObserver.observe(image);
            return existing;
        }
        const mark = document.createElement('span');
        mark.className = 'service-mark';
        setAttribute(mark, 'aria-hidden', 'true');
        setProperty(mark.dataset, 'hostname', hostname);
        const image = document.createElement('img');
        image.className = 'site-icon';
        image.width = 32;
        image.height = 32;
        image.alt = '';
        image.src = 'site.svg';
        image.loading = 'lazy';
        setProperty(image.dataset, 'hostname', hostname);
        image.addEventListener('error', () => { if (!image.src.endsWith('/site.svg'))
            image.src = 'site.svg'; });
        mark.append(image);
        iconObserver.observe(image);
        return mark;
    }
    function observeWebsiteIcon(_tabId, changes, tab) {
        if ((!changes.favIconUrl && !changes.url) || !tab.url || !tab.favIconUrl)
            return;
        try {
            const hostname = new URL(tab.url).hostname;
            if (observedIcons.get(hostname) === tab.favIconUrl)
                return;
            observedIcons.set(hostname, tab.favIconUrl);
            const previous = websiteIcons.get(hostname);
            websiteIcons.delete(hostname);
            if (previous)
                void previous.then(url => { if (url)
                    URL.revokeObjectURL(url); });
            for (const image of root.querySelectorAll('.site-icon'))
                if (image.dataset.hostname === hostname)
                    void displayWebsiteIcon(image, hostname, true);
        }
        catch { /* Missing/unsupported website metadata creates no icon or permission. */ }
    }
    browser.tabs.onUpdated.addListener(observeWebsiteIcon);
    function dispose() {
        disposed = true;
        iconObserver.disconnect();
        browser.tabs.onUpdated.removeListener(observeWebsiteIcon);
        for (const promise of websiteIcons.values())
            void promise.then(url => { if (url)
                URL.revokeObjectURL(url); });
        websiteIcons.clear();
        observedIcons.clear();
    }
    return { siteMark: makeSiteMark, dispose };
}
