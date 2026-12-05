import { setAttribute, setProperty, within } from '../../../dom.js';
import { configurationFromDraft, durationUnits, timingDisplay, timingFields, timingLabel, timingValue } from '../settings-model.js';
export function initializeWaitingTimes(root, configuration, send, feedback, openVault) {
    const element = within(root);
    const text = (id, value) => setProperty(element(id), 'textContent', value);
    let settingsKey = '';
    for (const field of timingFields) {
        if (field.id !== 'journey-hops') {
            const select = element(`${field.id}-unit`);
            for (const unit of Object.keys(durationUnits))
                select.add(new Option(unit, unit));
        }
    }
    function timingUnit(id) {
        return element(`${id}-unit`).value;
    }
    function renderTimingEdits() {
        const config = configuration();
        let count = 0;
        for (const field of timingFields) {
            const input = element(field.id);
            if (field.id !== 'journey-hops') {
                for (const option of element(`${field.id}-unit`).options) {
                    setProperty(option, 'label', Number(input.value) === 1 ? option.value.slice(0, -1) : option.value);
                }
            }
            const value = timingValue(input.value, field.id === 'journey-hops' ? 'hops' : timingUnit(field.id));
            const edited = config != null && value !== field.value(config);
            const invalid = edited && !(value > 0);
            setAttribute(input, 'aria-invalid', invalid ? 'true' : null);
            input.setCustomValidity(invalid ? field.id === 'journey-hops' ? 'Enter a positive whole number of hops.'
                : 'Enter a positive duration that is exact to a millisecond.' : '');
            setProperty(input.dataset, 'edited', String(edited));
            setProperty(element(`active-${field.id}`), 'hidden', !edited);
            if (edited)
                count++;
        }
        text('timing-edited-count', count ? `${count} ${count === 1 ? 'edited value' : 'edited values'}` : '');
    }
    element('settings-form').addEventListener('input', renderTimingEdits);
    element('settings-form').addEventListener('submit', (event) => {
        event.preventDefault();
        const draft = Object.fromEntries(timingFields.map((field) => [field.id, element(field.id).value]));
        const units = {};
        for (const field of timingFields)
            if (field.id !== 'journey-hops')
                units[field.id] = timingUnit(field.id);
        const candidateConfiguration = configurationFromDraft(draft, units);
        if (candidateConfiguration === null) {
            feedback('Enter a positive duration for each field and a whole number of hops. Durations must be exact to a millisecond.', 'error');
            return;
        }
        void send({ kind: 'PROPOSE_SETTINGS', candidateConfiguration }).then(response => {
            if (response?.result?.type === 'COMMITTED')
                openVault();
        });
    });
    return { render(disabled) {
            const activeConfiguration = configuration();
            if (activeConfiguration) {
                const configKey = JSON.stringify(activeConfiguration);
                if (configKey !== settingsKey) {
                    settingsKey = configKey;
                    for (const field of timingFields) {
                        const { amount, unit } = timingDisplay(field, activeConfiguration);
                        setProperty(element(field.id), 'value', amount);
                        if (unit !== 'hops')
                            setProperty(element(`${field.id}-unit`), 'value', unit);
                        text(`active-${field.id}`, `Current: ${timingLabel(field, activeConfiguration)}`);
                    }
                    renderTimingEdits();
                }
            }
            setProperty(element('propose-settings'), 'disabled', disabled);
        } };
}
