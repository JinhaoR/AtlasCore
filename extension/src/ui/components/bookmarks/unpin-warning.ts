import { presentationView } from '../../presentation/presentation-client.js';

/** Only direct Firefox toolbar bookmarks participate in synchronized unpinning. */
export function unpinWarning(id: string): string {
  const view = presentationView();
  if (!view?.sync.enabled || view.sync.scope !== 'toolbar' || id.startsWith('folder:')) return '';
  return 'Unpinning this site also deletes its synced Firefox toolbar bookmarks. Folders stay in Firefox.';
}
