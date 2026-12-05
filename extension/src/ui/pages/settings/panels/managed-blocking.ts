import type { AdapterView } from '../../../../adapter/firefox-adapter.js';
import { within, setProperty } from '../../../dom.js';

export function initializeManagedBlocking(root: HTMLElement) {
  const element = within(root);
  const text = (id: string, value: string) => setProperty(element(id), 'textContent', value);
  return function render(managed: AdapterView['managed'] | undefined) {
    text('managed-status', managed?.active ? `Active · ${managed.count.toLocaleString()} domains` : 'The built-in block list is unavailable.');
    text('managed-details', managed ? `StevenBlack · Categories: ${managed.categories.join(' + ')}. Last updated: ${managed.lastUpdatedAt === null ? 'bundled offline snapshot' : new Date(managed.lastUpdatedAt).toLocaleString()}. Upstream: ${managed.upstreamDate ?? 'unknown'}.` : '');
    text('managed-source', managed ? `Origin: ${managed.origin}\nUpdate: ${managed.updateStatus}\nLast attempt: ${managed.lastAttemptAt === null ? 'none' : new Date(managed.lastAttemptAt).toLocaleString()}\nSource: ${managed.sourceUrl}\nVersion: ${managed.upstreamVersion ?? 'unknown'}\nUnsupported names skipped: ${managed.ignoredNames}` : '');
  };
}
