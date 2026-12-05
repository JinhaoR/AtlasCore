/** A site label and its ordinary hostname inside a launchable search result. */
export function siteResultCopy(name: string, hostname: string): HTMLElement {
  const copy = document.createElement('span');
  copy.className = 'result-copy';
  const label = document.createElement('strong');
  label.textContent = name;
  const host = document.createElement('small');
  host.textContent = hostname;
  copy.append(label, host);
  return copy;
}
