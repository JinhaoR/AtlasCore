import { setAttribute, setProperty, within } from '../../dom.js';
export const settingsSections = ['timing-settings', 'appearance-settings', 'advanced-settings'];
const disclosures = ['journey-settings', 'home-settings', 'managed-section', 'recovery-section', 'diagnostics'];
export function settingsSection(value) {
    if (typeof value === 'string' && disclosures.includes(value))
        return 'advanced-settings';
    return settingsSections.includes(value) ? value : 'timing-settings';
}
/** Keep all controls mounted. Old links to individual panels open the matching disclosure. */
export function initializeSettingsNavigation(root, options) {
    const element = within(root);
    const buttons = [...root.querySelectorAll('[data-settings-panel]')];
    let selected = settingsSection(options.initial);
    function render(_visible) {
        for (const id of settingsSections)
            setProperty(element(id), 'hidden', id !== selected);
        for (const button of buttons)
            setAttribute(button, 'aria-current', button.dataset.settingsPanel === selected ? 'page' : null);
    }
    function restore(value) {
        selected = settingsSection(value);
        render(true);
        if (typeof value === 'string' && disclosures.includes(value)) {
            const detail = element(value);
            setProperty(detail, 'open', true);
            return detail.querySelector('summary');
        }
        return element(selected).querySelector('h2');
    }
    function choose(value, remember = true) {
        const target = restore(value);
        if (remember)
            options.remember(selected);
        target.focus();
    }
    for (const button of buttons)
        button.addEventListener('click', () => choose(button.dataset.settingsPanel));
    restore(options.initial);
    return { render, choose, value: () => selected, restore };
}
