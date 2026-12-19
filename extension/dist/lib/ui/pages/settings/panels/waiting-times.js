import { setAttribute, setProperty, within } from '../../../dom.js';
import { configurationFromDraft, durationUnits, timingDisplay, timingFields, timingLabel, timingValue } from '../settings-model.js';
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
const groups = ['settings', 'journey'];
const groupOf = (id) => id.startsWith('journey-') ? 'journey' : 'settings';
const waitField = timingFields.find(f => f.id === 'vault-wait');
const same = (a, b) => timingFields.every(f => f.value(a) === f.value(b));
function baseline(snapshot, now) {
    const change = snapshot.vaultState.changes.find(c => c.kind === 'SETTINGS' && c.confirmBy > now);
    const pending = change?.kind === 'SETTINGS' ? change : undefined;
    const { configuration: active, configurationRevision: revision } = snapshot;
    return { active, revision, pending, values: pending?.candidateConfiguration ?? active, key: `${revision}/${pending?.id ?? ''}` };
}
/** One editable section at a time. Never read a hidden form to construct a command. */
export function initializeWaitingTimes(root, options) {
    const el = within(root);
    const amount = (id) => el(id);
    const units = (id) => el(`${id}-unit`);
    const button = (id) => el(id);
    const fields = timingFields.map(field => ({
        ...field, input: amount(field.id), select: field.id === 'journey-hops' ? null : units(field.id), group: groupOf(field.id),
    }));
    for (const { select } of fields)
        if (select) {
            for (const unit of Object.keys(durationUnits))
                select.add(new Option(unit, unit));
        }
    let base;
    let dirty = null, saving = false, disabled = true, verified = false, now = 0;
    let notice = '';
    let unverified;
    const shown = (group) => group === 'settings' ? !el('timing-settings').hidden
        : !el('advanced-settings').hidden && el('journey-settings').open;
    function populate(next) {
        base = next;
        for (const field of fields) {
            const { amount, unit } = timingDisplay(field, next.values);
            setProperty(field.input, 'value', amount);
            if (field.select)
                setProperty(field.select, 'value', unit);
        }
        notice = '';
    }
    function candidate(group, values) {
        const draft = {}, selected = {};
        for (const field of fields) {
            if (field.group === group) {
                draft[field.id] = field.input.value;
                if (field.select)
                    selected[field.id] = field.select.value;
            }
            else {
                const { amount, unit } = timingDisplay(field, values);
                draft[field.id] = amount;
                if (unit !== 'hops')
                    selected[field.id] = unit;
            }
        }
        return configurationFromDraft(draft, selected);
    }
    function renderEdits() {
        const snapshot = options.snapshot();
        const latest = snapshot && baseline(snapshot, now);
        // A lost reply requires a fresh, verified controller read. Never replay a command.
        if (unverified && verified && snapshot && latest && !disabled && (snapshot !== unverified || latest.key !== base?.key)) {
            unverified = undefined;
            const proposed = base && dirty && candidate(dirty, base.values);
            if (proposed && same(proposed, latest.values))
                dirty = null;
            else
                notice = 'The saved values differ from your edit. Review them before trying again.';
        }
        if (!dirty && !saving && latest && latest.key !== base?.key)
            populate(latest);
        const stale = latest && base && latest.key !== base.key;
        const pending = base?.pending;
        const wait = base && timingLabel(waitField, base.active);
        const locked = !latest || disabled || saving || !!unverified;
        for (const field of fields) {
            const { input, select, id, group } = field;
            const blocked = locked || dirty !== null && dirty !== group;
            setProperty(input, 'disabled', blocked);
            if (select) {
                setProperty(select, 'disabled', blocked);
                for (const option of select.options)
                    setProperty(option, 'label', Number(input.value) === 1 ? option.value.slice(0, -1) : option.value);
            }
            if (!base)
                continue;
            const value = timingValue(input.value, select ? select.value : 'hops');
            const invalid = !(value > 0);
            if (invalid !== (input.getAttribute('aria-invalid') === 'true')) {
                setAttribute(input, 'aria-invalid', invalid ? 'true' : null);
                input.setCustomValidity(!invalid ? '' : select ? 'Enter a positive duration exact to a millisecond.' : 'Enter a positive whole number of steps.');
            }
            const edited = value !== field.value(base.active);
            setProperty(input.dataset, 'edited', String(edited));
            const hint = el(`active-${id}`);
            setProperty(hint, 'hidden', !edited);
            if (edited)
                setProperty(hint, 'textContent', `Current value · ${timingLabel(field, base.active)}`);
        }
        setProperty(el('settings-unsaved'), 'hidden', dirty === null || shown(dirty));
        if (dirty)
            setProperty(el('settings-unsaved-message'), 'textContent', dirty === 'journey'
                ? 'You have unsaved Journey limits.' : 'You have unsaved access settings.');
        for (const group of groups) {
            const editing = dirty === group;
            const submit = button(`propose-${group}`);
            const draft = editing && base && candidate(group, base.values);
            const reset = pending && draft && base && same(draft, base.active);
            setProperty(el(`${group}-actions`), 'hidden', !editing);
            setProperty(button(`discard-${group}`), 'disabled', saving || !latest || !!unverified);
            setProperty(submit, 'disabled', locked || !!stale || !!reset || !editing);
            setAttribute(submit, 'aria-busy', editing && saving ? 'true' : null);
            setProperty(submit, 'textContent', saving && editing ? 'Saving…' : pending ? 'Update pending change' : 'Save changes');
            let message = '';
            if (base && latest && !stale && pending) {
                const waiting = now < pending.readyAt;
                const date = new Date(waiting ? pending.readyAt : pending.confirmBy);
                const when = Number.isFinite(date.getTime()) ? ` ${waiting ? 'after' : 'by'} ${dateFormat.format(date)}` : '';
                message = `Proposed values shown. Current values stay active until you confirm in Vault${when}.`;
            }
            if (editing) {
                if (!latest)
                    message = 'Your edits are here. Verify saved settings before trying again.';
                else if (stale)
                    message = 'These values are out of date. Your edits are still here. Discard them to load the latest settings.';
                else if (notice)
                    message = notice;
                else if (reset)
                    message = 'To keep all current values, cancel the pending settings change in Vault.';
                else if (pending) {
                    const retained = fields.filter(f => f.group !== group && f.value(base.values) !== f.value(base.active))
                        .map(f => `${f.label} (${timingLabel(f, base.values)})`);
                    message = `Updating this change restarts its ${wait} wait in Vault.`;
                    if (retained.length)
                        message += ` Other proposed values stay the same, including ${retained.join(', ')}.`;
                }
                else
                    message = `Confirm in Vault after ${wait}. Current values stay in effect until confirmation.`;
            }
            setProperty(el(`${group}-notice`), 'hidden', !message);
            setProperty(el(`${group}-message`), 'textContent', message);
            setProperty(el(`${group}-vault`), 'hidden', !latest?.pending && !(editing && snapshot?.vaultState.pendingProposal));
        }
    }
    function focusEdit(group) {
        const target = fields.find(f => f.group === group && f.input.getAttribute('aria-invalid') === 'true')
            ?? fields.find(f => f.group === group && f.input.dataset.edited === 'true')
            ?? fields.find(f => f.group === group);
        target?.input.focus();
    }
    function resume(group) {
        options.showGroup(group);
        renderEdits();
        focusEdit(group);
    }
    async function submit(group) {
        if (saving || disabled || unverified || !base || dirty !== group || !shown(group))
            return;
        const snapshot = options.snapshot();
        if (!snapshot || baseline(snapshot, now).key !== base.key) {
            renderEdits();
            return;
        }
        const proposed = candidate(group, base.values);
        if (!proposed || same(proposed, base.values) || same(proposed, base.active)) {
            focusEdit(group);
            return;
        }
        saving = true;
        const command = { kind: 'PROPOSE_SETTINGS', candidateConfiguration: proposed, baseConfigurationRevision: base.revision,
            ...(base.pending && { replaceId: base.pending.id }) };
        renderEdits();
        try {
            const response = await options.send(command);
            if (response?.result?.type === 'COMMITTED')
                dirty = null;
            else if (!response?.result || response.result.reason === 'COMMIT_UNKNOWN') {
                unverified = snapshot;
                notice = 'Save could not be verified. Checking saved settings before trying again.';
            }
            else
                notice = response.result.reason === 'PROPOSAL_CONFLICT'
                    ? 'Another pending change affects these settings. Review it in Vault before trying again.'
                    : 'Your settings could not be saved. Check the message above before retrying.';
        }
        finally {
            saving = false;
            renderEdits();
            if (shown(group) && document.activeElement === document.body) {
                if (dirty)
                    focusEdit(group);
                else
                    button(`${group}-vault`).focus();
            }
        }
    }
    for (const group of groups) {
        const form = el(`${group}-form`);
        form.addEventListener('input', () => {
            if (!base || saving || unverified || dirty && dirty !== group)
                return;
            const next = candidate(group, base.values);
            dirty = next && same(next, base.values) ? null : group;
            notice = '';
            renderEdits();
        });
        form.addEventListener('submit', event => { event.preventDefault(); void submit(group); });
        button(`discard-${group}`).addEventListener('click', () => {
            if (saving || unverified)
                return;
            dirty = null;
            base = undefined;
            renderEdits();
            focusEdit(group);
        });
        button(`${group}-vault`).addEventListener('click', options.openVault);
    }
    el('settings-resume').addEventListener('click', () => { if (dirty)
        resume(dirty); });
    el('journey-settings').addEventListener('toggle', renderEdits);
    return {
        render(locked, at = Date.now(), confirmed = !locked) {
            disabled = locked;
            verified = confirmed;
            now = at;
            renderEdits();
        },
        editPending(id) {
            if (dirty) {
                resume(dirty);
                return;
            }
            if (!base || base.pending?.id !== id)
                return;
            const first = fields.find(f => f.value(base.active) !== f.value(base.values));
            resume(first?.group ?? 'settings');
        },
    };
}
