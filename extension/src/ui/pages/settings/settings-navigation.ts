import { setAttribute, setProperty, within } from '../../dom.js';

export const settingsSections = ['timing-settings', 'appearance-settings', 'advanced-settings'] as const;
const disclosures = ['journey-settings', 'home-settings', 'managed-section', 'recovery-section', 'diagnostics'];
export type SettingsSection = typeof settingsSections[number];
export function settingsSection(value: unknown): SettingsSection {
  if (typeof value === 'string' && disclosures.includes(value)) return 'advanced-settings';
  return settingsSections.includes(value as SettingsSection) ? value as SettingsSection : 'timing-settings';
}

/** Keep all controls mounted. Old links to individual panels open the matching disclosure. */
export function initializeSettingsNavigation(root: HTMLElement, options: { initial?: unknown; remember(value: SettingsSection): void }) {
  const element = within(root);
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-settings-panel]')];
  let selected = settingsSection(options.initial);
  function render(_visible: boolean): void {
    for (const id of settingsSections) setProperty(element(id), 'hidden', id !== selected);
    for (const button of buttons) setAttribute(button, 'aria-current', button.dataset.settingsPanel === selected ? 'page' : null);
  }
  function restore(value: unknown): HTMLElement {
    selected = settingsSection(value);
    render(true);
    if (typeof value === 'string' && disclosures.includes(value)) {
      const detail = element<HTMLDetailsElement>(value);
      setProperty(detail, 'open', true);
      return detail.querySelector<HTMLElement>('summary')!;
    }
    return element(selected).querySelector<HTMLElement>('h2')!;
  }
  function choose(value: unknown, remember = true): void {
    const target = restore(value);
    if (remember) options.remember(selected);
    target.focus();
  }
  for (const button of buttons) button.addEventListener('click', () => choose(button.dataset.settingsPanel));
  restore(options.initial);
  return { render, choose, value: () => selected, restore };
}
