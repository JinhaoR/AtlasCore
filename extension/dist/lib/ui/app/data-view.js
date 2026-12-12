/** Transient reads/saves expose acknowledged data; candidates stay private until commit. */
export function hasCommittedCollection(controller) {
    return controller?.snapshot != null && ['READY', 'LOADING', 'COMMITTING'].includes(controller.status);
}
/** Last-verified collections are display-only. Current controller results still govern every action. */
export function collectionPresentation(controller, count, attempted, hasLastVerified) {
    if (hasCommittedCollection(controller))
        return { phase: count === 0 ? 'EMPTY' : 'READY', stale: false, message: '' };
    const loading = !attempted || controller?.status === 'LOADING' || controller?.status === 'COMMITTING';
    return { phase: loading ? 'LOADING' : 'UNAVAILABLE', stale: hasLastVerified,
        message: `${loading ? 'Loading verified sites.' : 'Sites are temporarily unavailable. Open Troubleshooting in Settings.'}${hasLastVerified ? ' Showing last verified information; it may be out of date. Browsing actions are unavailable.' : ''}` };
}
