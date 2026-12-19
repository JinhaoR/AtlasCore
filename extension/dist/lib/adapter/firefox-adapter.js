import { evaluate, vaultChangeStatus, normalizeTarget, } from '@atlas/core';
import { Diagnostics } from './diagnostics.js';
import { RuntimeDiagnostics } from './runtime-diagnostics.js';
import { compileCuratedWhitelist } from '../presets/curated-whitelist.js';
import { equivalentServiceHostnames } from '../presets/access-aliases.js';
import { journeyIndicator, journeyPresentation, journeyRetry } from './journey-indicator.js';
import { accessOverview } from './temporary-access.js';
import { canonicalDiscoveryOrigin, canonicalEntryCounterpart } from './canonical-entry.js';
import { startupFailure, StartupError } from './startup-status.js';
import { downloadRedirectUrl, hasUserActivation, isAttachment, isHttpRedirect } from './download-response.js';
import { toolbarRequest } from './toolbar.js';
import { presentationCommands } from '../bookmarks/model.js';
function destination(url) {
    if (!/^https?:\/\//i.test(url))
        return null;
    const target = normalizeTarget(url);
    if (target === null)
        return null;
    return { target, origin: new URL(url).origin };
}
const withoutFragment = (url) => url.split('#', 1)[0];
const allowed = (result) => result.type === 'ASSESSMENT' && result.decision.outcome === 'ALLOW';
// This classifies only a fresh Core result; it never matches a hostname itself.
const whitelisted = (result) => allowed(result) && ['WHITELISTED', 'WHITELISTED_SCOPE'].includes(result.decision.reason);
const error = (reason) => ({ type: 'ADAPTER_ERROR', reason });
/** Browser facts and effects only. Every permission is obtained from the shared Core controller. */
export class FirefoxAdapter {
    api;
    hostSource;
    newContextId;
    now;
    schedule;
    unschedule;
    discoverCanonicalEntry;
    onDestinationLaunch;
    runtimeDiagnostics;
    contexts = new Map();
    queue = Promise.resolve();
    queued = 0;
    activeSince = null;
    completed = 0;
    host = null;
    startup = { status: 'LOADING' };
    refreshPending = null;
    storageRecoveryUsed = false;
    authorityInterruption = null;
    interruptionKey = '';
    stopped = false;
    nextNavigation = 0;
    nextAccessScope = 0;
    diagnostics = new Diagnostics();
    downloadTargets = new Map();
    ready;
    uiUrl;
    constructor(api, hostSource, newContextId, now, schedule = (callback, delay) => setTimeout(callback, delay), unschedule = (id) => clearTimeout(id), discoverCanonicalEntry, onDestinationLaunch, runtimeDiagnostics = new RuntimeDiagnostics(api.runtime.getURL('background.js'), now)) {
        this.api = api;
        this.hostSource = hostSource;
        this.newContextId = newContextId;
        this.now = now;
        this.schedule = schedule;
        this.unschedule = unschedule;
        this.discoverCanonicalEntry = discoverCanonicalEntry;
        this.onDestinationLaunch = onDestinationLaunch;
        this.runtimeDiagnostics = runtimeDiagnostics;
        this.uiUrl = api.runtime.getURL('ui/index.html');
        // Listeners are installed synchronously, before loading authority.
        api.webRequest.onBeforeRequest.addListener(this.beforeRequest, { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] }, ['blocking']);
        api.webRequest.onErrorOccurred.addListener(this.requestFailed, { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] });
        api.webRequest.onBeforeRedirect.addListener(this.redirected, { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] });
        api.webRequest.onBeforeSendHeaders.addListener(this.downloadSending, { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] }, ['blocking', 'requestHeaders']);
        api.webRequest.onHeadersReceived.addListener(this.downloadResponse, { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] }, ['blocking', 'responseHeaders']);
        api.webRequest.onCompleted.addListener(this.downloadFinished, { urls: ['http://*/*', 'https://*/*'], types: ['main_frame'] });
        api.webNavigation.onCreatedNavigationTarget.addListener(this.downloadTargetCreated);
        api.webNavigation.onCommitted.addListener(this.arrived);
        api.webNavigation.onHistoryStateUpdated.addListener(this.changed);
        api.webNavigation.onReferenceFragmentUpdated.addListener(this.changed);
        api.tabs.onRemoved.addListener(this.closed);
        api.tabs.onUpdated.addListener(this.updated);
        api.runtime.onMessage.addListener(this.message);
        this.ready = this.loadHost();
    }
    async loadHost() {
        this.startup = { status: 'LOADING' };
        let candidate = null;
        try {
            // Defer construction until listeners and the background adapter are assigned.
            const opened = await Promise.resolve().then(() => typeof this.hostSource === 'function'
                ? this.hostSource() : this.hostSource);
            candidate = opened;
            try {
                await opened.controller.open();
            }
            catch {
                throw new StartupError('CONTROLLER', 'CONTROLLER_UNAVAILABLE');
            }
            if (this.stopped) {
                opened.repository.close();
                return;
            }
            this.host = opened;
            this.startup = { status: 'READY' };
        }
        catch (error) {
            try {
                candidate?.repository.close();
            }
            catch { /* Keep the safe startup reason. */ }
            this.host = null;
            this.startup = startupFailure(error);
        }
    }
    startupReason() {
        return this.startup.status === 'FAILED' ? this.startup.reason : 'STARTUP_FAILED';
    }
    run(work) {
        this.queued++;
        const next = this.queue.then(async () => {
            this.queued--;
            try {
                this.activeSince = this.now();
            }
            catch {
                this.activeSince = null;
            }
            try {
                await this.ready;
                try {
                    return await work();
                }
                finally {
                    const authority = this.host?.controller.getView();
                    this.rememberAuthorityInterruption(authority);
                    const status = authority?.status;
                    if (status === 'UNAVAILABLE' || status === 'RECONCILING') {
                        for (const context of this.contexts.values())
                            if (context.latest !== null)
                                this.publish(context, context.latest);
                    }
                }
            }
            finally {
                this.activeSince = null;
                this.completed++;
            }
        });
        this.queue = next.catch(error => { this.runtimeDiagnostics.record('ADAPTER_QUEUE', error); });
        return next;
    }
    /** Wait for queued adapter effects; read-only views deliberately do not wait. */
    whenIdle() { return this.queue; }
    /** Out-of-band observation remains available while an asynchronous queue is held. */
    runtimeView() {
        const controller = this.host?.controller;
        const view = controller?.getView();
        return { ...this.runtimeDiagnostics.read(),
            adapter: { queued: this.queued, activeSince: this.activeSince, completed: this.completed,
                contexts: this.contexts.size, refreshPending: this.refreshPending !== null },
            controller: { status: view?.status ?? null, reason: view?.reason ?? null,
                policyRevision: view?.snapshot?.policyRevision ?? null,
                configurationRevision: view?.snapshot?.configurationRevision ?? null,
                pendingCommit: view?.pendingCommitId !== null && view?.pendingCommitId !== undefined,
                activity: controller?.getActivity?.() ?? null } };
    }
    /** Only schedules publication; managed membership and precedence remain in Core. */
    publishManagedUpdate(work) { return this.run(work); }
    context(tabId) {
        let context = this.contexts.get(tabId);
        if (context === undefined) {
            context = { tabId, id: this.newContextId(), generation: 0, flight: null, launching: false,
                requested: null, displayed: null, displayedDecision: null, latest: null,
                effect: 'NONE', removalTimer: null, lastArrival: -1, navigationId: 0, badge: '', pill: '', pillSentAt: null, rootOrigin: null,
                accessScope: null, launchIntent: false, timeoutReturn: null };
            this.contexts.set(tabId, context);
        }
        return context;
    }
    live(context, generation) {
        return !this.stopped && this.contexts.get(context.tabId) === context && context.generation === generation;
    }
    journey(context) {
        return this.host?.controller.getView().snapshot?.journeyState.journeys
            .find((journey) => journey.contextId === context.id) ?? null;
    }
    binding(context, continuation) {
        return { contextId: context.id, journeyId: this.journey(context)?.id ?? null,
            ...(continuation === undefined ? {} : { continuation }) };
    }
    trace(event, context, result = context.latest, hostname = context.requested?.target.hostname ?? null) {
        // Diagnostics never participate in authorization, including on diagnostic failure.
        try {
            const journey = this.journey(context);
            const at = this.now();
            this.diagnostics.add({ event, at: Number.isSafeInteger(at) ? at : null,
                tabId: context.tabId, contextId: context.id, navigationId: context.navigationId, hostname,
                outcome: result?.type === 'ASSESSMENT' ? result.decision.outcome : result?.type ?? null,
                reason: result?.type === 'ASSESSMENT' ? result.decision.reason
                    : result !== null && 'reason' in result ? result.reason : null,
                method: context.flight?.method ?? null, sourceHostname: context.flight?.sourceHostname ?? null,
                continuationKind: context.flight?.continuationKind ?? null,
                journey: journey === null ? null : { id: journey.id, phase: journey.phase,
                    rootHostname: journey.rootHostname, hopCount: journey.hopCount,
                    maxHops: journey.maxHops, expiresAt: journey.expiresAt, endReason: journey.endReason } });
        }
        catch { /* Observability failure cannot release or cancel a navigation. */ }
    }
    publish(context, result) {
        const signature = (response) => response?.type === 'ASSESSMENT'
            ? JSON.stringify(response.decision) : JSON.stringify(response);
        if (signature(context.latest) !== signature(result))
            this.trace('DECISION', context, result);
        context.latest = result;
        this.publishJourney(context);
        const authority = this.host?.controller.getView() ?? null;
        const unavailable = authority?.status === 'UNAVAILABLE' || authority?.status === 'RECONCILING';
        const decision = result.type === 'ASSESSMENT' ? result.decision : null;
        const journey = this.journey(context);
        const indicator = decision?.outcome === 'ALLOW'
            ? journeyIndicator(authority, journey, this.now()) : null;
        const text = unavailable ? '!' : decision?.outcome === 'ALLOW' ? indicator !== null ? 'J' : ''
            : decision?.outcome === 'WAIT' ? 'WAIT' : decision?.outcome === 'REQUIRE_CONFIRMATION' ? 'GO' : '!';
        const title = unavailable ? 'Atlas · Access unavailable' : indicator ?? `Atlas · ${decision?.outcome ?? result.type} · ${decision?.reason ?? ('reason' in result ? result.reason : '')}`;
        const badge = `${text}:${title}`;
        if (context.badge === badge)
            return;
        context.badge = badge;
        void Promise.allSettled([
            this.api.browserAction.setBadgeText({ tabId: context.tabId, text }),
            this.api.browserAction.setTitle({ tabId: context.tabId, title }),
            this.api.browserAction.setBadgeBackgroundColor({ tabId: context.tabId,
                color: decision?.outcome === 'ALLOW' ? '#24675c' : '#895327' }),
        ]);
    }
    pageJourney(context) {
        const journey = this.journey(context);
        if (context.flight !== null || context.launching || context.displayed === null
            || context.latest === null || !allowed(context.latest)
            || !('target' in context.latest.decision) || context.latest.decision.target?.hostname !== context.displayed.target.hostname
            || journey?.currentHostname !== context.displayed.target.hostname)
            return null;
        return journeyPresentation(this.host?.controller.getView() ?? null, journey, this.now());
    }
    publishJourney(context) {
        const presentation = this.pageJourney(context);
        const key = JSON.stringify([context.generation, presentation]);
        const now = this.now();
        // Active display receives a heartbeat from the existing Core recheck, rather
        // than a second content-script polling loop. Its original deadline never moves.
        if (context.pill === key && (presentation === null || context.pillSentAt !== null && now - context.pillSentAt < 1000))
            return;
        context.pill = key;
        context.pillSentAt = now;
        // Passive display only. Content scripts have no privileged command channel.
        void this.api.tabs.sendMessage(context.tabId, { kind: 'ATLAS_JOURNEY_DISPLAY', presentation }, { frameId: 0 })
            .catch(() => { if (context.pill === key)
            context.pill = ''; });
    }
    async check(context, target, record = false, continuation, begin = false) {
        return this.host?.controller.handle({ kind: record ? 'RECORD_JOURNEY_NAVIGATION' : begin ? 'BEGIN_NAVIGATION' : 'CHECK_NAVIGATION',
            target, context: this.binding(context, continuation) }) ?? error(this.startupReason());
    }
    async loseJourney(context) {
        const journey = this.journey(context);
        if (journey !== null && journey.phase !== 'ENDED') {
            await this.host?.controller.handle({ kind: 'CLOSE_JOURNEY_CONTEXT',
                contextId: context.id, journeyId: journey.id });
            this.trace('CONTEXT_CLOSED', context);
        }
    }
    async abandonUnreleasedDeparture(context, flight) {
        // A saved first hop was never executed. End only that still-bound attempt,
        // before the newer queued request receives a fresh Core assessment.
        if (!this.stopped && this.contexts.get(context.tabId) === context && !flight.released
            && flight.journeyId !== null && this.journey(context)?.id === flight.journeyId) {
            await this.loseJourney(context);
        }
    }
    clearRemoval(context) {
        if (context.removalTimer !== null)
            this.unschedule(context.removalTimer);
        context.removalTimer = null;
    }
    beforeRequest = (details) => {
        // Firefox does not turn listener exceptions into denials. Never let this gate reject.
        try {
            return this.gate(details).catch(() => ({ cancel: true }));
        }
        catch {
            return Promise.resolve({ cancel: true });
        }
    };
    gate = (details) => {
        if (details.type !== 'main_frame' || details.frameId !== 0 || !/^https?:\/\//i.test(details.url)) {
            return Promise.resolve({});
        }
        if (details.tabId < 0 || this.stopped)
            return Promise.resolve({ cancel: true });
        const context = this.context(details.tabId);
        const previous = context.flight;
        const correlated = previous !== null && (previous.released || previous.download?.intent?.phase === 'REQUESTING') && previous.requestId === details.requestId
            && previous.redirectUrl === withoutFragment(details.url) && previous.timeStamp <= details.timeStamp;
        const initiator = details.originUrl === undefined ? null : destination(details.originUrl);
        const targetEvidence = this.downloadTargets.get(details.tabId);
        this.downloadTargets.delete(details.tabId); // First request consumes lineage, even if it does not match.
        const downloadSource = targetEvidence && targetEvidence.url === withoutFragment(details.url)
            && targetEvidence.timeStamp <= details.timeStamp && this.now() >= targetEvidence.at && this.now() - targetEvidence.at < 3000
            && targetEvidence.source.document.origin === initiator?.origin ? targetEvidence.source
            : previous === null && initiator?.origin === context.displayed?.origin ? this.captureDownloadSource(context) : null;
        const sourceDocument = context.displayed;
        const sourceAuthority = context.displayedDecision;
        if (context.flight !== null && (!context.flight.released || context.flight.requestId !== details.requestId))
            this.trace('SUPERSEDED', context);
        const generation = ++context.generation;
        const launchIntent = context.launchIntent;
        context.launchIntent = false;
        context.navigationId = ++this.nextNavigation;
        context.launching = false;
        this.clearRemoval(context);
        context.effect = 'NONE';
        const flight = { requestId: details.requestId, url: withoutFragment(details.url),
            timeStamp: details.timeStamp, destination: destination(details.url), released: false, journeyId: null, authority: null, redirectUrl: null,
            method: details.method === 'GET' || details.method === 'POST' ? details.method : 'OTHER',
            sourceHostname: initiator?.target.hostname ?? null, continuationKind: null, launchRecorded: false, syntheticReturn: false,
            download: correlated && previous.download !== null && !previous.download.consumed ? previous.download
                : downloadSource && details.method === 'GET' ? { source: downloadSource, operationId: this.newContextId(),
                    intent: null, exceptional: false, redirectResponse: null, consumed: false } : null,
            fileResponse: false, downloadAuthorityFailed: false };
        context.flight = flight;
        if (flight.download)
            flight.download.redirectResponse = null;
        context.requested = flight.destination;
        this.trace('REQUEST', context, null);
        // Invalidate earlier work before joining the queue, including a result waiting on a save.
        return this.run(async () => {
            if (!this.live(context, generation))
                return { cancel: true };
            const active = this.journey(context);
            const timeout = context.timeoutReturn;
            // A browser HTTPS upgrade may change scheme/port before the first request event.
            const syntheticReturn = timeout !== null && timeout.awaitingRequest && flight.destination?.target.hostname === timeout.hostname;
            flight.syntheticReturn = syntheticReturn && !launchIntent;
            if (syntheticReturn)
                timeout.awaitingRequest = false;
            if (launchIntent)
                context.timeoutReturn = null;
            // Attest the authorization cursor, including a root traversed without document arrival.
            // Request ID alone never proves a redirect: the expected target must also match.
            const existingContinuation = active !== null && active.phase !== 'ENDED'
                ? correlated && previous.journeyId === active.id
                    ? { kind: 'HTTP_REDIRECT', sourceHostname: active.currentHostname }
                    : initiator?.target.hostname === context.displayed?.target.hostname
                        && initiator?.target.hostname === active.currentHostname
                        && flight.destination?.target.hostname === active.currentHostname
                        ? { kind: 'SAME_HOST', sourceHostname: active.currentHostname }
                        : active.phase === 'IN_TRANSIT' && details.method === 'POST'
                            && context.displayed?.target.hostname === active.currentHostname
                            && initiator?.origin === context.displayed?.origin
                            && context.displayedDecision !== null && allowed(context.displayedDecision)
                            ? { kind: 'FORM_POST', sourceHostname: active.currentHostname } : undefined
                : undefined;
            // Browser provenance establishes one departure from the actual loaded root,
            // never authentication purpose. Core revalidates its current Whitelist status.
            const rootDeparture = context.timeoutReturn === null && sourceDocument !== null && context.displayed === sourceDocument
                && sourceAuthority !== null && whitelisted(sourceAuthority)
                && initiator?.origin === sourceDocument.origin
                && flight.destination !== null && flight.destination.target.hostname !== sourceDocument.target.hostname
                && (active === null || active.phase === 'ENDED'
                    || active.phase === 'STARTED' && active.rootHostname === sourceDocument.target.hostname);
            const continuation = existingContinuation
                ?? (rootDeparture ? { kind: 'ROOT_DEPARTURE', sourceHostname: sourceDocument.target.hostname } : undefined);
            flight.continuationKind = continuation?.kind ?? null; // Diagnostic projection only.
            let result = flight.destination === null ? error('INVALID_TARGET')
                : await this.check(context, flight.destination.target, false, continuation, context.timeoutReturn === null);
            const journey = this.journey(context);
            flight.journeyId = journey?.id ?? null;
            if (!this.live(context, generation)) {
                if (rootDeparture)
                    await this.abandonUnreleasedDeparture(context, flight);
                return { cancel: true };
            }
            if (allowed(result) && journey !== null && journey.phase !== 'ENDED'
                && journey.rootHostname === flight.destination?.target.hostname && context.rootOrigin?.journeyId !== journey.id)
                context.rootOrigin = { journeyId: journey.id, origin: flight.destination.origin };
            if (allowed(result) && journey !== null && journey.phase !== 'ENDED'
                && continuation?.kind === 'ROOT_DEPARTURE' && journey.rootHostname === sourceDocument?.target.hostname)
                context.rootOrigin = { journeyId: journey.id, origin: sourceDocument.origin };
            if (allowed(result) && journey !== null && journey.phase !== 'ENDED'
                && flight.destination.target.hostname !== journey.rootHostname) {
                result = await this.check(context, flight.destination.target, true, continuation);
            }
            if (!this.live(context, generation)) {
                if (rootDeparture)
                    await this.abandonUnreleasedDeparture(context, flight);
                return { cancel: true };
            }
            // The exception is distinct from navigation ALLOW. Its held response must pass
            // the attachment gate before any file is delivered; HTML still uses Core.
            if (result.type === 'ASSESSMENT' && result.decision.outcome !== 'ALLOW' && result.decision.outcome !== 'DENY'
                && flight.destination !== null && flight.method === 'GET' && flight.download !== null) {
                flight.download.exceptional = true;
                const stage = correlated && flight.download.intent?.phase === 'REQUESTING' ? 'REDIRECT' : 'PREPARE';
                if (stage === 'PREPARE' && flight.download.intent !== null)
                    flight.download.consumed = true;
                if (await this.advanceDownload(context, flight, stage)) {
                    this.trace(stage === 'PREPARE' ? 'DOWNLOAD_PREPARED' : 'DOWNLOAD_FETCH', context, error('DOWNLOAD_RESPONSE_PENDING'));
                    return {};
                }
                if (!this.live(context, generation))
                    return { cancel: true };
            }
            else if (correlated && flight.download?.intent?.phase === 'REQUESTING') {
                // Ordinary permission still wins; an optional download chain cannot renew.
                if (!await this.advanceDownload(context, flight, 'REDIRECT'))
                    flight.download = null;
            }
            if (allowed(result) && (flight.downloadAuthorityFailed || this.host?.controller.getView().status !== 'READY'
                || ('expiresAt' in result.decision && this.now() >= result.decision.expiresAt)
                || result.policyRevision !== this.host.controller.getView().snapshot?.policyRevision))
                result = error('RECHECK_REQUIRED');
            if (!this.live(context, generation))
                return { cancel: true };
            this.publish(context, result);
            if (allowed(result)) {
                flight.released = true;
                flight.authority = result;
                if (launchIntent && whitelisted(result)) {
                    this.recordLaunch(flight.destination.target.hostname);
                    flight.launchRecorded = true;
                }
                this.trace('RELEASED', context, result);
                return {};
            }
            // Let Firefox receive cancellation before changing its tab to the private UI.
            this.schedule(() => { void this.run(() => this.removeContent(context, generation)); }, 0);
            return { cancel: true };
        }).catch(() => {
            if (this.live(context, generation)) {
                this.publish(context, error('ADAPTER_FAILURE'));
                this.schedule(() => { void this.run(() => this.removeContent(context, generation)); }, 0);
            }
            return { cancel: true };
        });
    };
    captureDownloadSource(context) {
        if (context.displayed === null || context.displayedDecision === null || !allowed(context.displayedDecision)
            || context.flight !== null || context.effect !== 'NONE' || context.launching)
            return null;
        return { context, document: context.displayed, generation: context.generation, arrival: context.lastArrival,
            binding: { target: context.displayed.target, context: { contextId: context.id, journeyId: this.journey(context)?.id ?? null } } };
    }
    downloadTargetCreated = (details) => {
        if (this.stopped || details.sourceFrameId !== 0 || details.tabId === details.sourceTabId
            || destination(details.url) === null || this.contexts.get(details.tabId)?.flight)
            return;
        const source = this.contexts.get(details.sourceTabId);
        const captured = source === undefined ? null : this.captureDownloadSource(source);
        if (captured !== null)
            this.downloadTargets.set(details.tabId, { source: captured, url: withoutFragment(details.url), at: this.now(), timeStamp: details.timeStamp });
        // Bound even if Firefox never delivers a request/closure for a target.
        if (this.downloadTargets.size > 100)
            this.downloadTargets.delete(this.downloadTargets.keys().next().value);
    };
    downloadLive(context, flight) {
        const download = flight.download;
        if (this.stopped || context.flight !== flight || this.contexts.get(context.tabId) !== context
            || download === null || download.consumed || flight.destination === null || flight.method !== 'GET')
            return false;
        const source = download.source;
        return this.contexts.get(source.context.tabId) === source.context
            && (source.context === context || source.context.generation === source.generation && source.context.flight === null)
            && source.context.lastArrival === source.arrival && source.context.effect === 'NONE'
            && source.context.displayed?.origin === source.document.origin
            && source.context.displayed.target.hostname === source.document.target.hostname;
    }
    async advanceDownload(context, flight, stage) {
        if (!this.downloadLive(context, flight))
            return false;
        const download = flight.download;
        const result = await this.host?.controller.handle({ kind: 'CHECK_DOWNLOAD', stage, source: download.source.binding,
            binding: { operationId: download.operationId, contextId: context.id }, target: flight.destination.target,
            intent: download.intent });
        const now = this.now();
        if (!this.downloadLive(context, flight) || result?.type !== 'DOWNLOAD' || result.outcome === 'DENY'
            || this.host?.controller.getView().status !== 'READY'
            || result.intent.policyRevision !== this.host.controller.getView().snapshot?.policyRevision
            || !Number.isSafeInteger(now) || now < result.observedAt || now >= result.intent.expiresAt) {
            // The redirect limit retires the optional file operation. A document
            // with its own current ALLOW still passes the ordinary release checks.
            const optionalRedirectLimit = stage === 'REDIRECT' && !download.exceptional
                && result?.type === 'DOWNLOAD' && result.outcome === 'DENY' && result.reason === 'DOWNLOAD_REDIRECT_LIMIT';
            if (result?.type !== 'DOWNLOAD' || result.outcome === 'DENY' && result.reason !== 'DOWNLOAD_SOURCE_UNAUTHORIZED' && !optionalRedirectLimit)
                flight.downloadAuthorityFailed = true;
            download.consumed = true;
            this.trace('DOWNLOAD_BLOCKED', context, result ?? error(this.startupReason()));
            return false;
        }
        download.intent = result.intent;
        return true;
    }
    matchingFlight(details) {
        const context = this.contexts.get(details.tabId);
        const flight = context?.flight;
        return details.type === 'main_frame' && details.frameId === 0 && context !== undefined && flight != null
            && flight.requestId === details.requestId && flight.url === withoutFragment(details.url)
            && details.timeStamp >= flight.timeStamp ? { context, flight } : null;
    }
    blockDownload(context, flight, reason) {
        if (flight.download)
            flight.download.consumed = true;
        if (context.flight === flight) {
            const generation = context.generation;
            this.trace('DOWNLOAD_BLOCKED', context, error(reason));
            this.schedule(() => {
                void this.run(async () => {
                    if (!this.live(context, generation) || context.flight !== flight)
                        return;
                    const result = flight.destination === null ? error('INVALID_TARGET') : await this.check(context, flight.destination.target);
                    if (!this.live(context, generation) || context.flight !== flight)
                        return;
                    this.publish(context, allowed(result) ? error(reason) : result);
                    await this.removeContent(context, generation);
                });
            }, 0);
        }
        return { cancel: true };
    }
    downloadSending = (details) => {
        const match = this.matchingFlight(details);
        if (match === null)
            return Promise.resolve({ cancel: true });
        const { context, flight } = match;
        if (flight.download === null)
            return Promise.resolve(flight.released ? {} : { cancel: true });
        return this.run(async () => {
            const download = flight.download;
            if (context.flight !== flight)
                return { cancel: true };
            if (download.intent?.phase === 'REQUESTING') {
                if (await this.advanceDownload(context, flight, 'CHECK'))
                    return {};
            }
            else if (hasUserActivation(details.requestHeaders)) {
                const prepared = download.intent !== null || await this.advanceDownload(context, flight, 'PREPARE');
                if (prepared && await this.advanceDownload(context, flight, 'REQUEST')) {
                    this.trace('DOWNLOAD_FETCH', context, error('DOWNLOAD_RESPONSE_PENDING'));
                    return {};
                }
            }
            if (!download.exceptional && flight.released && !flight.downloadAuthorityFailed
                && this.host?.controller.getView().status === 'READY'
                && flight.authority?.policyRevision === this.host.controller.getView().snapshot?.policyRevision) {
                flight.download = null;
                return {};
            }
            return this.blockDownload(context, flight, 'DOWNLOAD_ACTIVATION_OR_AUTHORITY_MISSING');
        }).catch(() => this.blockDownload(context, flight, 'DOWNLOAD_CHECK_FAILED'));
    };
    downloadResponse = (details) => {
        const match = this.matchingFlight(details);
        if (match === null)
            return Promise.resolve({ cancel: true });
        const { context, flight } = match;
        return this.run(async () => {
            if (context.flight !== flight || this.stopped)
                return { cancel: true };
            const file = isAttachment(details.statusCode, details.responseHeaders);
            if (!flight.download?.exceptional) {
                if (!flight.released)
                    return { cancel: true };
                flight.fileResponse = file;
                if (isHttpRedirect(details.statusCode) && flight.download)
                    flight.download.redirectResponse = downloadRedirectUrl(details.url, details.responseHeaders);
                return {};
            }
            if (flight.download.intent?.phase !== 'REQUESTING')
                return this.blockDownload(context, flight, 'DOWNLOAD_NOT_STARTED');
            if (isHttpRedirect(details.statusCode)) {
                const redirect = downloadRedirectUrl(details.url, details.responseHeaders);
                if (redirect === null)
                    return this.blockDownload(context, flight, 'DOWNLOAD_UNSUPPORTED_REDIRECT');
                if (!await this.advanceDownload(context, flight, 'CHECK'))
                    return this.blockDownload(context, flight, 'DOWNLOAD_INVALIDATED');
                flight.download.redirectResponse = redirect;
                return {};
            }
            if (file) {
                if (!await this.advanceDownload(context, flight, 'ATTACHMENT'))
                    return this.blockDownload(context, flight, 'DOWNLOAD_INVALIDATED');
                flight.fileResponse = true;
                flight.download.consumed = true;
                this.trace('DOWNLOAD_FILE', context, error('DOWNLOAD_ATTACHMENT_ACCEPTED'));
                return {};
            }
            flight.download.consumed = true;
            const result = flight.destination === null ? error('INVALID_TARGET') : await this.check(context, flight.destination.target);
            if (context.flight !== flight || this.stopped)
                return { cancel: true };
            if (!allowed(result)) {
                this.publish(context, result);
                return this.blockDownload(context, flight, 'DOWNLOAD_DOCUMENT_REQUIRES_ACCESS');
            }
            // Independent current authorization only. The intent cannot render a document.
            flight.download = null;
            flight.released = true;
            flight.authority = result;
            this.publish(context, result);
            return {};
        }).catch(() => this.blockDownload(context, flight, 'DOWNLOAD_CHECK_FAILED'));
    };
    downloadFinished = (details) => {
        const match = this.matchingFlight(details);
        if (match === null || !match.flight.fileResponse)
            return;
        const { context, flight } = match;
        if (flight.download)
            flight.download.consumed = true;
        context.flight = null;
        context.requested = context.displayed;
        this.trace('DOWNLOAD_FINISHED', context, error('DOWNLOAD_HANDED_TO_FIREFOX'), flight.destination?.target.hostname ?? null);
        // Attachments do not commit a new page. Reconcile the retained document normally.
        void this.refresh();
    };
    async removeContent(context, generation) {
        if (!this.live(context, generation))
            return;
        if (await this.returnExpiredJourney(context, generation))
            return;
        if (!this.live(context, generation))
            return;
        context.flight = null;
        context.launching = false;
        context.effect = 'REMOVING';
        this.clearRemoval(context);
        context.removalTimer = this.schedule(() => {
            if (this.live(context, generation) && context.effect === 'REMOVING')
                void this.closeUncontrolled(context);
        }, 3000);
        try {
            // update resolves before document arrival: only arrived/recheck may report REMOVED.
            await this.api.tabs.update(context.tabId, { url: `${this.uiUrl}?view=access&tab=${context.tabId}` });
        }
        catch {
            if (this.live(context, generation))
                await this.closeUncontrolled(context);
        }
    }
    /** Browser effect after saved expiry and a fresh Core Whitelist assessment. */
    async returnExpiredJourney(context, generation) {
        const journey = this.journey(context);
        const origin = context.rootOrigin;
        if (context.timeoutReturn !== null || journey?.phase !== 'ENDED' || journey.endReason !== 'EXPIRED'
            || origin?.journeyId !== journey.id || this.host?.controller.getView().status !== 'READY')
            return false;
        // A newer unrelated request owns this tab now; an older excursion cannot redirect it.
        if (context.requested?.target.hostname !== journey.currentHostname)
            return false;
        const root = destination(`${origin.origin}/`);
        if (root === null || root.target.hostname !== journey.rootHostname)
            return false;
        const result = await this.check(context, root.target);
        if (!this.live(context, generation) || !whitelisted(result))
            return false;
        context.timeoutReturn = { journeyId: journey.id, hostname: root.target.hostname, awaitingRequest: true };
        context.displayed = null;
        context.displayedDecision = null;
        context.requested = root;
        context.effect = 'NONE';
        this.publish(context, result);
        this.navigate(context, `${origin.origin}/`);
        return true;
    }
    recordLaunch(hostname) {
        try {
            this.onDestinationLaunch?.(hostname, this.now());
        }
        catch { /* Local popularity never affects browser authorization. */ }
    }
    async closeUncontrolled(context) {
        this.clearRemoval(context);
        try {
            await this.api.tabs.remove(context.tabId);
        }
        catch {
            context.effect = 'FAILED';
            this.publish(context, error('CONTENT_REMOVAL_FAILED'));
        }
    }
    acknowledgeRemoval(context) {
        if (context.effect !== 'REMOVED')
            this.trace('CONTENT_REMOVED', context);
        this.clearRemoval(context);
        context.effect = 'REMOVED';
        context.displayed = null;
        context.displayedDecision = null;
        context.flight = null;
        context.launching = false;
    }
    arrived = (details) => {
        if (details.frameId !== 0 || this.stopped)
            return;
        const context = this.context(details.tabId);
        const generation = context.generation;
        const received = destination(details.url);
        const released = context.flight;
        const receivedJourney = this.journey(context);
        const matchedAtReceipt = received !== null && released !== null && released.released && released.authority !== null
            && released.url === withoutFragment(details.url) && released.timeStamp <= details.timeStamp
            && details.timeStamp > context.lastArrival;
        if (matchedAtReceipt) {
            // Capture the browser fact before an immediate form submission can supersede
            // queued processing. This uses an already saved released-request assessment.
            context.displayed = received;
            context.displayedDecision = released.authority;
        }
        else if (received === null && !/^https?:\/\//i.test(details.url)
            && details.timeStamp > context.lastArrival) {
            // Replacing the loaded document also retires its source authority. Capture
            // this veto before a following request can supersede queued reconciliation.
            // Retiring the source leaves a newer held HTTP request or launch intact.
            context.displayed = null;
            context.displayedDecision = null;
        }
        void this.run(async () => {
            if (details.timeStamp <= context.lastArrival)
                return;
            if (!this.live(context, generation)) {
                // New requests may supersede publication, but not a real arrival's domain
                // bookkeeping. In particular, a root arrival must end the old attempt before
                // the following root login request starts its fresh one.
                if (this.stopped || this.contexts.get(context.tabId) !== context || received === null
                    || receivedJourney === null || this.journey(context)?.id !== receivedJourney.id)
                    return;
                if (matchedAtReceipt && released.journeyId === receivedJourney.id && receivedJourney.phase !== 'ENDED') {
                    await this.host?.controller.handle({ kind: 'RECORD_JOURNEY_NAVIGATION', target: received.target,
                        context: { contextId: context.id, journeyId: receivedJourney.id,
                            continuation: { kind: 'ARRIVAL', sourceHostname: receivedJourney.currentHostname } } });
                    context.lastArrival = details.timeStamp;
                }
                else if (!matchedAtReceipt && (released === null || details.timeStamp >= released.timeStamp)) {
                    // A restored document cannot borrow the previous request's authority merely
                    // by submitting a new same-host action before reconciliation runs.
                    await this.loseJourney(context);
                    context.lastArrival = details.timeStamp;
                }
                return;
            }
            let tab;
            try {
                tab = await this.api.tabs.get(details.tabId);
            }
            catch (failure) {
                // A close/superseding event can retire this context while Firefox is
                // resolving the tab read. There is no arrival left to reconcile. A
                // failure for a still-live generation remains an observable failure.
                if (!this.live(context, generation))
                    return;
                throw failure;
            }
            if (!this.live(context, generation) || tab.url === undefined
                || withoutFragment(tab.url) !== withoutFragment(details.url))
                return;
            // Firefox resets per-tab browserAction properties on document navigation.
            // Reapply once after arrival; timer-only publication still deduplicates.
            context.badge = '';
            context.pill = '';
            if (withoutFragment(details.url).split('?', 1)[0] === this.uiUrl) {
                if (context.flight !== null || context.launching)
                    return;
                context.lastArrival = details.timeStamp;
                this.acknowledgeRemoval(context);
                if (context.latest !== null)
                    this.publish(context, context.latest);
                return;
            }
            const observed = destination(details.url);
            if (observed === null) {
                if (/^https?:\/\//i.test(details.url)) {
                    this.publish(context, error('INVALID_TARGET'));
                    await this.removeContent(context, generation);
                    return;
                }
                // Firefox can commit the initial about:blank after the HTTP request is already held.
                // Its arrival must not discard that newer request or the deliberate Journey start.
                if (!context.launching && context.flight === null) {
                    context.lastArrival = details.timeStamp;
                    context.displayed = null;
                    context.displayedDecision = null;
                    await this.loseJourney(context);
                }
                return;
            }
            context.lastArrival = details.timeStamp;
            const flight = context.flight;
            const matched = flight !== null && flight.released && flight.url === withoutFragment(details.url)
                && flight.timeStamp <= details.timeStamp;
            // Browser arrival is a fact even while its Core checkpoint is being saved.
            // A document can immediately submit a same-host form during that save; retaining
            // the previous document here would misclassify that action as unrelated.
            context.displayed = observed;
            context.displayedDecision = matched ? flight.authority : null;
            if (context.launching) {
                context.launching = false;
                this.clearRemoval(context);
            }
            context.flight = null;
            if (!matched)
                await this.loseJourney(context);
            const journey = this.journey(context);
            const active = matched && journey !== null && journey.phase !== 'ENDED' && journey.id === flight.journeyId;
            const continuation = active
                ? { kind: 'ARRIVAL', sourceHostname: journey.currentHostname } : undefined;
            const result = await this.check(context, observed.target, active, continuation);
            if (!this.live(context, generation))
                return;
            this.publish(context, result);
            context.displayedDecision = result.type === 'ADAPTER_ERROR' ? null : result;
            context.requested = observed;
            if (allowed(result))
                context.effect = 'NONE';
            this.publishJourney(context);
            this.trace('ARRIVED', context, result, observed.target.hostname);
            const userArrival = matched && !flight.syntheticReturn && flight.continuationKind !== 'HTTP_REDIRECT'
                && (details.transitionType === 'typed' || details.transitionType === 'auto_bookmark');
            // Missing origin metadata is not evidence of user intent. Only a real committed
            // browser-attested destination can clear the guard outside explicit Atlas commands.
            if (whitelisted(result) && userArrival)
                context.timeoutReturn = null;
            if (whitelisted(result) && matched && !flight.launchRecorded
                && context.timeoutReturn === null && userArrival)
                this.recordLaunch(observed.target.hostname);
            if (!allowed(result))
                await this.removeContent(context, generation);
        }).catch(() => {
            if (this.live(context, generation)) {
                this.publish(context, error('ARRIVAL_RECONCILIATION_FAILED'));
                void this.run(() => this.removeContent(context, generation));
            }
        });
    };
    requestFailed = (details) => {
        if (this.matchingFlight(details)?.flight.fileResponse) {
            this.downloadFinished(details);
            return;
        }
        const downloadMatch = this.matchingFlight(details);
        if (downloadMatch?.flight.download?.exceptional) {
            if (!downloadMatch.flight.download.consumed)
                this.blockDownload(downloadMatch.context, downloadMatch.flight, 'DOWNLOAD_NETWORK_FAILED');
            return;
        }
        if (details.type !== 'main_frame' || details.frameId !== 0)
            return;
        const context = this.contexts.get(details.tabId);
        const flight = context?.flight;
        if (context === undefined || flight === null || flight === undefined
            || flight.requestId !== details.requestId || flight.url !== withoutFragment(details.url))
            return;
        // A denied request also generates an error. Keep its semantic explanation and UI action.
        if (flight.released) {
            context.flight = null;
            this.publish(context, error('NAVIGATION_FAILED'));
            this.trace('FAILED', context);
            void this.refresh();
        }
    };
    redirected = (details) => {
        const context = this.contexts.get(details.tabId);
        if (details.type !== 'main_frame' || details.frameId !== 0 || context?.flight === null
            || context?.flight === undefined || context.flight.requestId !== details.requestId
            || (!context.flight.released && !(context.flight.download?.redirectResponse && context.flight.download.intent?.phase === 'REQUESTING'))
            || context.flight.timeStamp > details.timeStamp
            || context.flight.url !== withoutFragment(details.url))
            return;
        if (context.flight.download?.exceptional && context.flight.download.redirectResponse !== withoutFragment(details.redirectUrl))
            return;
        context.flight.redirectUrl = withoutFragment(details.redirectUrl);
        this.trace('REDIRECT', context, null, destination(details.redirectUrl)?.target.hostname ?? null);
        // Correlation is evidence for the next held request; Core still decides permission.
    };
    closed = (tabId) => {
        this.downloadTargets.delete(tabId);
        const context = this.contexts.get(tabId);
        if (context === undefined)
            return;
        this.contexts.delete(tabId);
        this.clearRemoval(context);
        context.generation++;
        this.trace('CONTEXT_CLOSED', context);
        void this.run(() => this.loseJourney(context));
    };
    changed = () => { void this.refresh(); };
    updated = (_tabId, change) => {
        if (change.status === 'complete')
            void this.refresh();
    };
    /** Coalesce timer/lifecycle checks so a slow backend cannot create an unbounded timer queue. */
    refresh() {
        if (this.refreshPending !== null)
            return this.refreshPending;
        this.refreshPending = this.run(() => this.recheck()).catch(async () => {
            for (const context of this.contexts.values()) {
                this.publish(context, error('BROWSER_STATE_UNAVAILABLE'));
                await this.removeContent(context, context.generation);
            }
        })
            .finally(() => { this.refreshPending = null; });
        return this.refreshPending;
    }
    /** Recover transient storage failures, never replay an operation. Unknown
     * writes, damaged data and quota still require explicit recovery. Core alone
     * handles clock catch-up through OBSERVE_TIME, outside this storage path. */
    async recoverTransientStorage() {
        const host = this.host;
        const view = host?.controller.getView();
        this.rememberAuthorityInterruption(view);
        const failure = this.storageDiagnostics()?.lastFailure;
        if (!host || this.storageRecoveryUsed || view?.status !== 'UNAVAILABLE'
            || view.pendingCommitId !== null
            || !(view.reason === 'WRITE_FAILED' && failure?.operation === 'COMMIT'
                || view.reason === 'STORAGE_UNAVAILABLE' && failure?.operation === 'LOAD')
            || failure?.stage !== 'TRANSACTION_ABORT'
            || (failure.cause !== 'ABORTED' && failure.cause !== 'IO_ERROR'))
            return false;
        this.storageRecoveryUsed = true;
        // Same owner, time floor and repository. Core reloads/validates complete
        // authority and saves recovery housekeeping before returning READY.
        await host.controller.open();
        const recovered = host.controller.getView();
        this.rememberAuthorityInterruption(recovered);
        return recovered.status === 'READY';
    }
    rememberAuthorityInterruption(current) {
        // Observability must not throw, resample Core time or trigger a recovery.
        try {
            const view = current ?? this.host?.controller.getView();
            if (view?.status === 'READY') {
                this.interruptionKey = '';
                return;
            }
            if (!view || (view.status !== 'UNAVAILABLE' && view.status !== 'RECONCILING') || view.reason === null)
                return;
            const failure = this.storageDiagnostics()?.lastFailure ?? null;
            const fault = view.internalFault;
            const relatedFault = fault && (view.reason === 'INTERNAL_ERROR' && fault.pendingCommitId === null
                || view.reason === 'COMMIT_UNKNOWN' && view.pendingCommitId !== null && fault.pendingCommitId === view.pendingCommitId)
                ? fault : undefined;
            const key = JSON.stringify([view.status, view.reason, failure?.sequence, relatedFault?.sequence]);
            if (key === this.interruptionKey)
                return;
            let at = null;
            try {
                const now = this.now();
                if (Number.isSafeInteger(now) && now >= 0)
                    at = now;
            }
            catch { /* Clock failure is itself diagnostic. */ }
            const snapshot = view.snapshot;
            this.authorityInterruption = Object.freeze({ status: view.status, reason: view.reason, observedAt: at,
                checkpointAt: snapshot ? Math.max(snapshot.accessState.lastObservedAt, snapshot.vaultState.lastObservedAt, snapshot.journeyState.lastObservedAt) : null, latestStorageFailure: failure,
                ...(relatedFault === undefined ? {} : { internalFault: relatedFault }) });
            this.interruptionKey = key;
        }
        catch { /* No diagnostic can disable otherwise healthy authority. */ }
    }
    storageDiagnostics() {
        try {
            const source = this.host?.repository.getDiagnostics?.();
            if (!source)
                return null;
            const failure = source.lastFailure;
            // Read optional diagnostic getters inside the guard and publish only the
            // closed fields. Observability must never break healthy authorization.
            return Object.freeze({ readTransactions: source.readTransactions, writeTransactions: source.writeTransactions,
                committedWrites: source.committedWrites, failedCommits: source.failedCommits,
                lastFailure: failure ? Object.freeze({ sequence: failure.sequence, operation: failure.operation,
                    stage: failure.stage, cause: failure.cause }) : null });
        }
        catch {
            return null;
        }
    }
    curatedUpgrade() {
        try {
            return this.host?.repository.getCuratedUpgrade?.() ?? null;
        }
        catch {
            return null;
        }
    }
    async checkRetained(context, target) {
        const assess = () => {
            const retained = this.journey(context);
            return this.check(context, target, false, retained !== null && retained.phase !== 'ENDED'
                ? { kind: 'RETAINED', sourceHostname: retained.currentHostname } : undefined);
        };
        const result = await assess();
        return result.type === 'BLOCKED' && await this.recoverTransientStorage() ? assess() : result;
    }
    async recheck(endedGrant) {
        if (this.host?.controller.getView().status === 'READY')
            this.storageRecoveryUsed = false;
        const generations = new Map([...this.contexts.values()].map(context => [context.tabId, context.generation]));
        await this.recoverTransientStorage();
        let observation = await this.host?.controller.handle({ kind: 'OBSERVE_TIME' });
        if (observation?.type === 'BLOCKED' && await this.recoverTransientStorage())
            observation = await this.host?.controller.handle({ kind: 'OBSERVE_TIME' });
        for (const [tabId, target] of this.downloadTargets)
            if (this.now() - target.at >= 3000 || this.contexts.get(target.source.context.tabId) !== target.source.context)
                this.downloadTargets.delete(tabId);
        for (const context of this.contexts.values()) {
            const flight = context.flight;
            // Revoke a released grant-backed request even if Firefox still reports an
            // about:blank/control-page URL. Waiting for a document URL would miss it.
            if (endedGrant !== undefined && flight?.authority?.type === 'ASSESSMENT'
                && flight.authority.decision.reason === 'ACTIVE_GRANT'
                && flight.authority.decision.requestId === endedGrant) {
                ++context.generation;
                context.flight = null;
                this.publish(context, error('RECHECK_REQUIRED'));
                await this.loseJourney(context);
                await this.removeContent(context, context.generation);
                continue;
            }
            const intent = flight?.download?.intent;
            if (flight && intent && flight.download?.exceptional && !flight.fileResponse
                && (observation?.type !== 'OBSERVED' || !this.downloadLive(context, flight)
                    || intent.policyRevision !== this.host?.controller.getView().snapshot?.policyRevision || this.now() >= intent.expiresAt)) {
                this.blockDownload(context, flight, 'DOWNLOAD_INVALIDATED');
            }
        }
        const returned = new Set();
        if (observation?.type === 'OBSERVED')
            for (const context of this.contexts.values()) {
                const generation = generations.get(context.tabId);
                if (generation !== undefined && this.live(context, generation) && await this.returnExpiredJourney(context, generation))
                    returned.add(context.tabId);
            }
        for (const context of this.contexts.values()) {
            if (context.latest !== null)
                this.publish(context, context.latest);
        }
        const tabs = await this.api.tabs.query({});
        for (const tab of tabs) {
            if (tab.id === undefined || tab.url === undefined || tab.incognito)
                continue;
            if (returned.has(tab.id))
                continue;
            const observed = destination(tab.url);
            const previous = this.contexts.get(tab.id);
            if (previous !== undefined && generations.has(tab.id) && previous.generation !== generations.get(tab.id))
                continue;
            if (withoutFragment(tab.url).split('?', 1)[0] === this.uiUrl) {
                if (previous !== undefined && previous.flight === null && !previous.launching) {
                    this.acknowledgeRemoval(previous);
                    if (previous.requested !== null)
                        this.publish(previous, await this.checkRetained(previous, previous.requested.target));
                }
                continue;
            }
            // Until removal arrives, Firefox may still report the previous document.
            // Keep the denied request's explanation and the original close watchdog.
            // A new held navigation clears REMOVING through the ordinary gate.
            if (previous?.effect === 'REMOVING')
                continue;
            if (observed === null) {
                if (/^https?:\/\//i.test(tab.url)) {
                    const context = previous ?? this.context(tab.id);
                    this.publish(context, error('INVALID_TARGET'));
                    await this.removeContent(context, context.generation);
                }
                else if (previous !== undefined && !previous.launching && previous.flight === null) {
                    await this.loseJourney(previous);
                    previous.displayed = null;
                    previous.displayedDecision = null;
                }
                continue;
            }
            const context = previous ?? this.context(tab.id);
            const generation = context.generation;
            if (context.flight !== null || context.launching) {
                const authorities = [context.displayedDecision, context.flight?.authority];
                // A deadline on a previously issued assessment may only veto retention, never grant it.
                // Do not feed the old displayed host into Journey's prospective-hop evaluator.
                const expired = authorities.some((retained) => retained?.type === 'ASSESSMENT' && 'expiresAt' in retained.decision
                    && this.now() >= retained.decision.expiresAt);
                const revisionChanged = authorities.some((retained) => retained != null && 'policyRevision' in retained
                    && retained.policyRevision !== this.host?.controller.getView().snapshot?.policyRevision);
                if (observation?.type === 'OBSERVED' && !expired && !revisionChanged)
                    continue;
                ++context.generation;
                context.flight = null;
                this.publish(context, error('RECHECK_REQUIRED'));
                await this.loseJourney(context);
                await this.removeContent(context, context.generation);
                continue;
            }
            const journey = this.journey(context);
            if (context.displayed?.target.hostname !== observed.target.hostname
                || (journey !== null && journey.phase !== 'ENDED' && journey.currentHostname !== observed.target.hostname)) {
                await this.loseJourney(context);
            }
            const result = await this.checkRetained(context, observed.target);
            if (!this.live(context, generation))
                continue;
            context.displayed = observed;
            context.displayedDecision = result.type === 'ADAPTER_ERROR' ? null : result;
            this.publish(context, result);
            context.requested = observed;
            if (!allowed(result))
                await this.removeContent(context, generation);
        }
    }
    preparedAccessScope(context) {
        const scope = context.accessScope;
        const snapshot = this.host?.controller.getView().snapshot;
        return scope !== null && snapshot !== null && snapshot !== undefined
            && this.live(context, scope.generation) && context.requested?.origin === scope.origin
            && snapshot.policyRevision === scope.policyRevision ? scope : null;
    }
    /** Discovery runs outside the operation queue and can never hold navigation checks. */
    async prepareAccessScope(tabId) {
        if (!Number.isSafeInteger(tabId))
            return { error: 'INVALID_CONTEXT' };
        const prepared = await this.run(async () => {
            const context = this.contexts.get(tabId);
            const controller = this.host?.controller;
            if (context?.requested === null || context === undefined || controller === undefined)
                return { error: 'CONTEXT_UNAVAILABLE' };
            const generation = context.generation;
            const result = await this.check(context, context.requested.target);
            if (!this.live(context, generation))
                return { error: 'REQUEST_CONTEXT_CHANGED' };
            this.publish(context, result);
            if (result.type !== 'ASSESSMENT' || result.decision.outcome !== 'GREYLIST')
                return { error: 'NOT_GREYLIST' };
            const snapshot = controller.getView().snapshot;
            if (snapshot == null)
                return { error: this.host === null ? this.startupReason() : 'STORAGE_UNAVAILABLE' };
            const existing = this.preparedAccessScope(context);
            if (existing !== null)
                return { work: existing.work };
            const aliases = equivalentServiceHostnames(context.requested.target.hostname);
            const hostnames = aliases.filter(host => evaluate({ hostname: host }, snapshot.policy).outcome !== 'ALLOW');
            const discoveryOrigin = canonicalDiscoveryOrigin(context.requested.origin);
            const discover = aliases.length === 1 && discoveryOrigin !== null && this.discoverCanonicalEntry !== undefined;
            const scope = {
                generation, origin: context.requested.origin, policyRevision: snapshot.policyRevision,
                preview: Object.freeze({ id: `${context.id}:${++this.nextAccessScope}`, status: discover ? 'PREPARING' : 'READY',
                    hostnames: Object.freeze(hostnames), source: aliases.length > 1 ? 'DECLARED' : 'EXACT' }),
                work: Promise.resolve(),
            };
            context.accessScope = scope;
            if (discover) {
                // Inspect HTTPS for the same hostname; retain the original browsing origin and binding.
                // A saved path/query is never replayed or passed to discovery.
                scope.work = Promise.resolve().then(() => this.discoverCanonicalEntry(discoveryOrigin))
                    .catch(() => null).then(partner => this.run(() => {
                    if (this.preparedAccessScope(context) !== scope)
                        return;
                    const current = controller.getView().snapshot;
                    // Revalidate injected metadata as well as transport's own validation.
                    const sanitized = typeof partner === 'string'
                        ? canonicalEntryCounterpart(discoveryOrigin, `https://${partner}/`) : null;
                    const counterpart = sanitized === partner ? sanitized : null;
                    const members = counterpart === null ? hostnames : [...hostnames, counterpart]
                        .filter(host => evaluate({ hostname: host }, current.policy).outcome !== 'ALLOW');
                    scope.preview = Object.freeze({ ...scope.preview, status: 'READY', hostnames: Object.freeze(members),
                        source: counterpart === null ? 'EXACT' : 'CANONICAL_REDIRECT' });
                })).then(() => undefined);
            }
            return { work: scope.work };
        });
        if ('work' in prepared)
            await prepared.work;
        return { ...('error' in prepared ? { error: prepared.error } : {}), view: this.view() };
    }
    view() {
        const controller = this.host?.controller.getView() ?? null;
        const snapshot = controller?.snapshot, now = this.now(), managed = this.host?.managed?.getBlacklist();
        // Only send conflicting identities. The managed feed never leaves its owner.
        const vaultConflicts = snapshot?.vaultState.changes.filter(change => vaultChangeStatus(change, snapshot, now, managed) === 'CONFLICT').map(change => change.id) ?? [];
        return { startup: this.startup, controller, vaultConflicts, managed: this.host?.managed?.getView(controller?.snapshot?.policy.whitelist) ?? null,
            storage: this.storageDiagnostics(),
            authorityInterruption: this.authorityInterruption,
            curatedUpgrade: this.curatedUpgrade(),
            ...accessOverview(controller, now, managed),
            contexts: [...this.contexts.values()].map((context) => ({ tabId: context.tabId,
                contextId: context.id, navigationId: context.navigationId,
                hostname: context.requested?.target.hostname ?? null,
                displayedHostname: context.displayed?.target.hostname ?? null,
                latest: context.latest, journey: this.journey(context), effect: context.effect,
                retry: journeyRetry(controller, this.journey(context)),
                accessScope: this.preparedAccessScope(context)?.preview ?? null })) };
    }
    message = (input, sender) => {
        // Closed read-only projection for our top-level content script. No state/UI commands.
        if (sender.id === this.api.runtime.id && sender.tab?.id !== undefined && sender.frameId === 0
            && input !== null && typeof input === 'object' && !Array.isArray(input)
            && Object.keys(input).length === 1 && Object.hasOwn(input, 'kind')
            && input.kind === 'GET_JOURNEY_DISPLAY') {
            const context = this.contexts.get(sender.tab.id);
            const observed = sender.url === undefined ? null : destination(sender.url);
            return Promise.resolve({ presentation: context && observed?.target.hostname === context.displayed?.target.hostname
                    ? this.pageJourney(context) : null });
        }
        if (sender.id === this.api.runtime.id && sender.url?.split(/[?#]/, 1)[0] === this.api.runtime.getURL('ui/popup.html') && (sender.frameId ?? 0) === 0) {
            if (!toolbarRequest(input))
                return Promise.resolve({ error: 'INVALID_COMMAND' });
            const context = this.contexts.get(input.tabId);
            if (input.kind === 'GET_TOOLBAR_STATUS') {
                const ready = this.host?.controller.getView().status === 'READY';
                const journey = ready && context ? this.journey(context) : null;
                const status = { ready, tabId: input.tabId, contextId: context?.id ?? null,
                    hostname: context?.requested?.target.hostname ?? null,
                    decision: ready && context?.latest?.type === 'ASSESSMENT' ? context.latest.decision : null,
                    journey: journey && journey.phase !== 'ENDED' ? { hostname: journey.rootHostname, expiresAt: journey.expiresAt } : null };
                return Promise.resolve({ status });
            }
            return this.run(async () => {
                if (input.page === 'access' && (!context || context.id !== input.contextId || this.contexts.get(input.tabId) !== context))
                    return { error: 'CONTEXT_CLOSED' };
                const tabs = await this.api.tabs.query({});
                const source = tabs.find(t => t.id === input.tabId);
                if (!source && input.page === 'access')
                    return { error: 'CONTEXT_CLOSED' };
                const existing = tabs.find(t => t.windowId === source?.windowId && t.url?.split(/[?#]/, 1)[0] === this.uiUrl
                    && new URL(t.url).searchParams.get('view') !== 'access');
                if (existing?.id !== undefined) {
                    // runtime.sendMessage reaches extension pages (tabs.sendMessage only reaches content scripts).
                    const result = await this.api.runtime.sendMessage({ kind: 'CONTROL_NAVIGATE', controlTabId: existing.id, page: input.page, tabId: input.tabId });
                    if (!result?.navigated)
                        return { error: 'CONTROL_UNAVAILABLE' };
                    await this.api.tabs.update(existing.id, { active: true });
                }
                else
                    await this.api.tabs.create({ url: `${this.uiUrl}?view=control&tab=${input.tabId}#${input.page}`, active: true });
                return { opened: true };
            }).catch(() => ({ error: 'CONTROL_UNAVAILABLE' }));
        }
        if (sender.id !== this.api.runtime.id || sender.url === undefined
            || sender.url.split(/[?#]/, 1)[0] !== this.uiUrl || (sender.frameId ?? 0) !== 0)
            return false;
        // A trusted extension page still must use a closed, explicit command shape.
        if (input === null || typeof input !== 'object' || Array.isArray(input)
            || !Object.hasOwn(input, 'kind') || !('kind' in input) || typeof input.kind !== 'string')
            return Promise.resolve({ error: 'INVALID_COMMAND' });
        const command = input;
        if (presentationCommands.includes(command.kind))
            return false;
        const keys = {
            GET_VIEW: [], RECOVER: [], SETUP: ['policy'], OPEN_JOURNEY: ['url'], OPEN_DESTINATION: ['url'],
            START_JOURNEY: ['tabId'], CANCEL_JOURNEY: ['tabId'], START_ACCESS: ['tabId'],
            PREPARE_ACCESS: ['tabId'],
            RESTART_JOURNEY: ['tabId', 'journeyId'],
            CONFIRM_ACCESS: ['requestId'], CANCEL_ACCESS: ['requestId'], END_ACCESS: ['requestId'], OPEN_HOME: ['tabId'],
            CONFIRM_ACCESS_AND_OPEN: ['tabId', 'requestId'], GET_DIAGNOSTICS: ['tabId'], CLEAR_DIAGNOSTICS: [],
            PROPOSE_CURATED_DEFAULTS: [], REVIEW_POLICY: ['proposalId'], CONFIRM_POLICY: ['proposalId'], CANCEL_POLICY: ['proposalId'],
            PROPOSE_SETTINGS: ['candidateConfiguration'], PROPOSE_POLICY: ['candidatePolicy'],
            REMOVE_WHITELIST: ['candidatePolicy', 'basePolicyRevision'],
            PROPOSE_SITE: ['candidatePolicy', 'basePolicyRevision'], CONFIRM_SITES: ['proposalIds'],
        };
        const optional = {
            START_ACCESS: ['scopeId'], PROPOSE_POLICY: ['basePolicyRevision'],
            PROPOSE_SITE: ['scopeHostnames', 'replaceId', 'submissionId'],
            PROPOSE_SETTINGS: ['baseConfigurationRevision', 'replaceId'],
            CLEAR_DIAGNOSTICS: ['tabId'], CANCEL_JOURNEY: ['contextId', 'journeyId'],
        };
        const kind = input.kind;
        if (!Object.hasOwn(keys, kind))
            return Promise.resolve({ error: 'INVALID_COMMAND' });
        const required = keys[kind];
        if (required.some(key => !Object.hasOwn(command, key))
            || Object.keys(command).some(key => key !== 'kind' && !required.includes(key) && !optional[kind]?.includes(key))
            || kind === 'CANCEL_JOURNEY' && Object.hasOwn(command, 'contextId') !== Object.hasOwn(command, 'journeyId')
            || kind === 'PROPOSE_SETTINGS' && Object.hasOwn(command, 'replaceId') && !Object.hasOwn(command, 'baseConfigurationRevision'))
            return Promise.resolve({ error: 'INVALID_COMMAND' });
        if (command.kind === 'GET_VIEW') {
            try {
                return Promise.resolve({ view: this.view() });
            }
            catch (error) {
                this.runtimeDiagnostics.record('VIEW', error);
                return Promise.resolve({ error: 'ADAPTER_FAILURE' });
            }
        }
        if (command.kind === 'GET_DIAGNOSTICS')
            return Promise.resolve(command.tabId === null || Number.isSafeInteger(command.tabId)
                ? { entries: this.diagnostics.read(command.tabId), storage: this.storageDiagnostics(), authorityInterruption: this.authorityInterruption, curatedUpgrade: this.curatedUpgrade(), runtime: this.runtimeView() } : { error: 'INVALID_CONTEXT' });
        if (command.kind === 'CLEAR_DIAGNOSTICS') {
            if (Object.hasOwn(command, 'tabId') && command.tabId !== null && (!Number.isSafeInteger(command.tabId) || command.tabId < 0))
                return Promise.resolve({ error: 'INVALID_CONTEXT' });
            this.diagnostics.clear(command.tabId);
            return Promise.resolve({ entries: [] });
        }
        if (command.kind === 'PREPARE_ACCESS')
            return this.prepareAccessScope(command.tabId)
                .catch(() => ({ error: 'SCOPE_PREPARATION_FAILED', view: this.view() }));
        return this.run(() => this.command(command)).catch(() => ({ error: 'ADAPTER_FAILURE' }));
    };
    async command(command) {
        if (command.kind === 'RECOVER') {
            this.rememberAuthorityInterruption();
            // Failed startup has no controller to reconcile. Retry construction once,
            // through the same serialized queue used by all privileged commands.
            if (this.host === null)
                await this.loadHost();
            else
                await this.host.controller.open();
            if (this.host === null)
                return { error: this.startupReason(), view: this.view() };
            if (this.host.controller.getView().status === 'READY')
                this.storageRecoveryUsed = false;
            await this.recheck();
            return { view: this.view() };
        }
        const controller = this.host?.controller;
        if (controller === undefined)
            return { error: this.startupReason(), view: this.view() };
        if (command.kind === 'SETUP') {
            const initialized = await this.host.repository.initialize(command.policy);
            if (initialized)
                await controller.open();
            return { initialized, view: this.view() };
        }
        if (command.kind === 'PROPOSE_CURATED_DEFAULTS') {
            // Refresh verified authority before constructing the explicit proposed batch.
            const observed = await controller.handle({ kind: 'OBSERVE_TIME' });
            const snapshot = controller.getView().snapshot;
            if (observed.type !== 'OBSERVED' || !snapshot)
                return { result: observed, view: this.view() };
            const { policy, policyRevision } = snapshot;
            const result = await controller.handle({ kind: 'PROPOSE_RESTORE', basePolicyRevision: policyRevision, candidatePolicy: {
                    ...policy, whitelist: [...new Set([...policy.whitelist, ...compileCuratedWhitelist().whitelist
                                .filter(host => !policy.blacklist.includes(host) && evaluate({ hostname: host }, policy).outcome !== 'ALLOW')])],
                    blacklist: policy.blacklist,
                    whitelistSubdomains: [...new Set([...(policy.whitelistSubdomains ?? []),
                            ...(compileCuratedWhitelist().whitelistSubdomains ?? []).filter(host => !policy.blacklist.includes(host))])],
                } });
            return { result, view: this.view() };
        }
        if (command.kind === 'REVIEW_POLICY' || command.kind === 'CONFIRM_POLICY' || command.kind === 'CANCEL_POLICY') {
            const result = await controller.handle({ kind: command.kind, proposalId: command.proposalId });
            if (command.kind === 'CONFIRM_POLICY' && result.type === 'COMMITTED')
                await this.recheck();
            return { result, view: this.view() };
        }
        if (command.kind === 'PROPOSE_SITE') {
            return { result: await controller.handle(command), view: this.view() };
        }
        if (command.kind === 'REMOVE_WHITELIST' || command.kind === 'CONFIRM_SITES') {
            const result = await controller.handle(command);
            if (result.type === 'COMMITTED')
                await this.recheck();
            return { result, view: this.view() };
        }
        if (command.kind === 'PROPOSE_SETTINGS' || command.kind === 'PROPOSE_POLICY') {
            if (command.kind === 'PROPOSE_POLICY' && Object.hasOwn(command, 'basePolicyRevision')) {
                if (!Number.isSafeInteger(command.basePolicyRevision) || command.basePolicyRevision < 0)
                    return { error: 'INVALID_COMMAND', view: this.view() };
                const observed = await controller.handle({ kind: 'OBSERVE_TIME' });
                if (observed.type !== 'OBSERVED')
                    return { result: observed, view: this.view() };
                if (controller.getView().snapshot?.policyRevision !== command.basePolicyRevision)
                    return { error: 'POLICY_DRAFT_STALE', view: this.view() };
            }
            const result = await controller.handle(command.kind === 'PROPOSE_POLICY'
                ? { kind: 'PROPOSE_POLICY', candidatePolicy: command.candidatePolicy } : command);
            return { result, view: this.view() };
        }
        let result;
        if (command.kind === 'OPEN_DESTINATION') {
            if (typeof command.url !== 'string' || command.url.length > 4096)
                return { error: 'INVALID_TARGET' };
            const url = /^https?:\/\//i.test(command.url) ? command.url : `https://${command.url}`;
            const selected = destination(url);
            if (selected === null)
                return { error: 'INVALID_TARGET' };
            const tab = await this.api.tabs.create({ url: 'about:blank', active: false });
            if (tab.id === undefined)
                return { error: 'CONTEXT_UNAVAILABLE' };
            const context = this.context(tab.id);
            context.requested = selected;
            context.launchIntent = true;
            this.navigate(context, url);
            void this.api.tabs.update(tab.id, { active: true }).catch(() => undefined);
            return { opened: true, tabId: tab.id, view: this.view() };
        }
        if (command.kind === 'OPEN_JOURNEY') {
            if (typeof command.url !== 'string' || command.url.length > 4096)
                return { error: 'INVALID_TARGET' };
            const url = /^https?:\/\//i.test(command.url) ? command.url : `https://${command.url}`;
            const selected = destination(url);
            if (selected === null)
                return { error: 'INVALID_TARGET' };
            const tab = await this.api.tabs.create({ url: 'about:blank', active: false });
            if (tab.id === undefined)
                return { error: 'CONTEXT_UNAVAILABLE' };
            const context = this.context(tab.id);
            context.requested = selected;
            context.launchIntent = true;
            result = await controller.handle({ kind: 'START_JOURNEY', root: selected.target, contextId: context.id });
            this.trace('COMMAND', context, result);
            this.publish(context, result);
            if (result.type === 'COMMITTED' && this.contexts.get(tab.id) === context) {
                this.navigate(context, url);
                void this.api.tabs.update(tab.id, { active: true }).catch(() => undefined);
            }
            else
                await this.api.tabs.remove(tab.id);
            return { result, tabId: tab.id, view: this.view() };
        }
        if (command.kind === 'CONFIRM_ACCESS' || command.kind === 'CANCEL_ACCESS' || command.kind === 'END_ACCESS') {
            result = await controller.handle({ kind: command.kind, requestId: command.requestId });
            if (command.kind === 'END_ACCESS' && result.type === 'COMMITTED')
                await this.recheck(command.requestId);
            return { result, view: this.view() };
        }
        if (!Number.isSafeInteger(command.tabId))
            return { error: 'INVALID_CONTEXT' };
        const context = this.contexts.get(command.tabId);
        if (context === undefined || context.requested === null)
            return { error: 'CONTEXT_UNAVAILABLE' };
        if (command.kind === 'RESTART_JOURNEY') {
            const retry = journeyRetry(controller.getView(), this.journey(context));
            if (retry === null || retry.journeyId !== command.journeyId)
                return { error: 'JOURNEY_RETRY_UNAVAILABLE' };
            // Finish removing the previous document before issuing a new browser effect.
            // Its expired authorization must not be retained or used to veto a fresh retry.
            if (context.effect === 'REMOVING')
                return { error: 'CONTENT_REMOVAL_IN_PROGRESS', opened: false, view: this.view() };
            if (context.launching || context.flight !== null)
                return { error: 'NAVIGATION_IN_PROGRESS' };
            const generation = context.generation;
            // A fresh current Core assessment/checkpoint must succeed before any browser effect.
            result = await this.check(context, { hostname: retry.rootHostname });
            if (!whitelisted(result) || !this.live(context, generation))
                return { result, opened: false, view: this.view() };
            const origin = context.rootOrigin?.journeyId === retry.journeyId ? context.rootOrigin.origin : `https://${retry.rootHostname}`;
            context.requested = destination(`${origin}/`);
            context.launchIntent = true;
            context.timeoutReturn = null;
            this.publish(context, result);
            this.navigate(context, `${origin}/`);
            return { opened: true, view: this.view() };
        }
        if (command.kind === 'CONFIRM_ACCESS_AND_OPEN') {
            const pending = controller.getView().snapshot?.accessState.pendingRequests
                .find((request) => request.id === command.requestId);
            if (pending === undefined || !(pending.scopeHostnames ?? [pending.hostname]).includes(context.requested.target.hostname))
                return { error: 'REQUEST_CONTEXT_CHANGED', view: this.view() };
            const generation = context.generation;
            const selected = context.requested;
            result = await controller.handle({ kind: 'CONFIRM_ACCESS', requestId: command.requestId });
            this.trace('COMMAND', context, result);
            const opened = result.type === 'COMMITTED' && this.live(context, generation) && context.requested === selected;
            if (opened)
                this.navigate(context, `${selected.origin}/`);
            return { result, opened, view: this.view() };
        }
        if (command.kind === 'OPEN_HOME') {
            this.navigate(context, `${context.requested.origin}/`);
            return { view: this.view() };
        }
        if (command.kind === 'START_ACCESS') {
            const policy = controller.getView().snapshot?.policy;
            const prepared = this.preparedAccessScope(context);
            let scopeHostnames = prepared?.preview.hostnames ?? equivalentServiceHostnames(context.requested.target.hostname)
                .filter((host) => !policy || evaluate({ hostname: host }, policy).outcome !== 'ALLOW');
            if (this.discoverCanonicalEntry !== undefined || Object.hasOwn(command, 'scopeId')) {
                const generation = context.generation;
                const current = await this.check(context, context.requested.target);
                if (!this.live(context, generation))
                    return { error: 'REQUEST_CONTEXT_CHANGED', view: this.view() };
                this.publish(context, current);
                if (current.type === 'ASSESSMENT'
                    && (current.decision.outcome === 'WAIT' || current.decision.outcome === 'REQUIRE_CONFIRMATION')) {
                    // Repeated Start refers to the existing request, whose saved terms never change.
                    const requestId = current.decision.requestId;
                    const pending = controller.getView().snapshot?.accessState.pendingRequests.find(request => request.id === requestId);
                    if (pending === undefined)
                        return { error: 'REQUEST_CONTEXT_CHANGED', view: this.view() };
                    scopeHostnames = pending.scopeHostnames ?? [pending.hostname];
                }
                else if (current.type !== 'ASSESSMENT' || current.decision.outcome !== 'GREYLIST'
                    || this.preparedAccessScope(context) !== prepared || prepared?.preview.status !== 'READY'
                    || command.scopeId !== prepared.preview.id)
                    return { error: 'SCOPE_REVIEW_REQUIRED', view: this.view() };
            }
            result = await controller.handle({ kind: 'START_ACCESS', target: context.requested.target, scopeHostnames });
            if (result.type === 'COMMITTED')
                context.accessScope = null;
        }
        else if (command.kind === 'START_JOURNEY') {
            if (context.flight !== null)
                return { error: 'NAVIGATION_IN_PROGRESS' };
            result = await controller.handle({ kind: 'START_JOURNEY', root: context.requested.target, contextId: context.id });
        }
        else {
            const journey = this.journey(context);
            if (journey === null || Object.hasOwn(command, 'journeyId') &&
                (command.journeyId !== journey.id || command.contextId !== context.id))
                return { error: 'JOURNEY_NOT_FOUND', view: this.view() };
            result = await controller.handle({ kind: 'CANCEL_JOURNEY', journeyId: journey.id, contextId: context.id });
        }
        this.trace('COMMAND', context, result);
        this.publish(context, result);
        if (command.kind === 'CANCEL_JOURNEY')
            await this.recheck();
        else if (result.type === 'COMMITTED' && this.contexts.get(context.tabId) === context && context.requested !== null)
            this.publish(context, await this.check(context, context.requested.target));
        return { result, view: this.view() };
    }
    navigate(context, url) {
        // Every resulting HTTP(S) request reenters the blocking gate; no cached ALLOW is replayed.
        const generation = ++context.generation;
        context.flight = null;
        context.launching = true;
        this.clearRemoval(context);
        // This is an effect watchdog, not a policy deadline or a source of permission.
        context.removalTimer = this.schedule(() => {
            if (this.live(context, generation) && context.launching) {
                void this.run(async () => {
                    if (!this.live(context, generation) || !context.launching)
                        return;
                    this.publish(context, error('NAVIGATION_DID_NOT_START'));
                    this.trace('FAILED', context);
                    await this.loseJourney(context);
                    await this.removeContent(context, generation);
                });
            }
        }, 10_000);
        void this.api.tabs.update(context.tabId, { url }).catch(() => {
            if (this.live(context, generation)) {
                context.launching = false;
                this.clearRemoval(context);
                this.publish(context, error('NAVIGATION_FAILED'));
                this.trace('FAILED', context);
                void this.run(() => this.loseJourney(context));
            }
        });
    }
    stop() {
        this.stopped = true;
        for (const context of this.contexts.values())
            this.clearRemoval(context);
        this.api.webRequest.onBeforeRequest.removeListener(this.beforeRequest);
        this.api.webRequest.onErrorOccurred.removeListener(this.requestFailed);
        this.api.webRequest.onBeforeRedirect.removeListener(this.redirected);
        this.api.webRequest.onBeforeSendHeaders.removeListener(this.downloadSending);
        this.api.webRequest.onHeadersReceived.removeListener(this.downloadResponse);
        this.api.webRequest.onCompleted.removeListener(this.downloadFinished);
        this.api.webNavigation.onCreatedNavigationTarget.removeListener(this.downloadTargetCreated);
        this.downloadTargets.clear();
        this.api.webNavigation.onCommitted.removeListener(this.arrived);
        this.api.webNavigation.onHistoryStateUpdated.removeListener(this.changed);
        this.api.webNavigation.onReferenceFragmentUpdated.removeListener(this.changed);
        this.api.tabs.onRemoved.removeListener(this.closed);
        this.api.tabs.onUpdated.removeListener(this.updated);
        this.api.runtime.onMessage.removeListener(this.message);
    }
}
