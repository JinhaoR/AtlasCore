"""Exercise the actual packaged editor, recovery and Vault in a disposable Firefox profile."""
import base64

ENTER, ESCAPE, TAB = '\ue007', '\ue00c', '\ue004'

# Explicit role expectations for production consumers, independent of their classes.
# Ink, fill and inline-start border in rest, hover and held-pointer order.
ROLES = {
    'ordinary': [('ink', fill, edge) for fill, edge in
                 [('surface', 'control-border'), ('hover', 'control-border'), ('selected', 'accent')]],
    'primary': [('on-accent', fill, edge) for fill, edge in
                [('accent', 'accent'), ('accent-hover', 'accent'), ('accent', 'on-accent')]],
    'discard': [(ink, 'transparent', None) for ink in ('cancel-ink', 'ink', 'cancel-ink')],
    'selected': [(ink, 'transparent', 'accent') for ink in ('accent', 'ink', 'accent-hover')],
}


def run_conventions(client, wait_for, run, baseline):
    js = client.script
    facts, states = {}, {}

    def record(name, value):
        facts[name] = value
        print(name, value, flush=True)

    def wait(expression, timeout=15):
        wait_for(lambda: js('return ' + expression), expression, timeout)

    def click(selector):
        js('document.querySelector(arguments[0]).click()', selector)

    def key(value):
        client.call('WebDriver:PerformActions', actions=[{'type': 'key', 'id': 'keyboard',
             'actions': [{'type': phase, 'value': value} for phase in ('keyDown', 'keyUp')]}])

    def field(selector, value):
        js("""const n = document.querySelector(arguments[0]); n.focus(); n.value = arguments[1];
            n.dispatchEvent(new Event('input', {bubbles:true}));""", selector, value)

    def settle():
        js("""const done = arguments[0];
            document.fonts.ready.then(() => requestAnimationFrame(() => {
                const transitions = document.getAnimations().filter(a => a instanceof CSSTransition);
                Promise.allSettled(transitions.map(a => a.finished)).then(() => requestAnimationFrame(() => done(true)));
            }));""", asynchronous=True)

    def shot(name):
        settle()
        (run / (name + '.png')).write_bytes(base64.b64decode(client.call('WebDriver:TakeScreenshot', full=False)))

    def pointer(*steps):
        client.call('WebDriver:PerformActions', actions=[{'type': 'pointer', 'id': 'probe',
                    'parameters': {'pointerType': 'mouse'}, 'actions': list(steps)}])

    def paint(selector):
        settle()
        return js("""const n = document.querySelector(arguments[0]), s = getComputedStyle(n);
            return {hover:n.matches(':hover'), active:n.matches(':active'), disabled:n.disabled,
                focus:n.matches(':focus-visible'), outline:s.outlineStyle, ring:s.outlineWidth,
                ink:s.color, fill:s.backgroundColor, edge:s.borderInlineStartColor, width:s.borderInlineStartWidth,
                opacity:s.opacity, busy:n.getAttribute('aria-busy'), cursor:s.cursor, line:s.textDecorationLine}""", selector)

    def probe(selector, role):
        name, point, safe, expected = js("""
            const node = document.querySelector(arguments[0]), dialog = node.closest('dialog');
            node.scrollIntoView({block:'nearest'});
            const r = node.getBoundingClientRect(), left = dialog?.getBoundingClientRect().left ?? 0;
            const point = (x,y) => ({type:'pointerMove', origin:'viewport', x:Math.floor(x), y:Math.floor(y)});
            const sample = document.createElement('span');
            document.body.append(sample);
            const expected = arguments[1].map(keys => keys.map(k => {
                if (!k) return null;
                sample.style.color = k === 'transparent' ? k : 'var(--'+k+')';
                return getComputedStyle(sample).color;
            }));
            sample.remove();
            return [document.documentElement.dataset.theme+arguments[0], point(r.x+r.width/2,r.y+r.height/2),
                point(left+6, r.y+r.height/2), expected];
        """, selector, ROLES[role])
        pointer(safe)
        rest = paint(selector)
        pointer(point)
        hover = paint(selector)
        pointer({'type': 'pointerDown', 'button': 0})
        try:
            held = paint(selector)
        finally:
            pointer(safe, {'type': 'pointerUp', 'button': 0})
        assert not rest['hover'] and hover['hover'] and held['active'], (name, rest, hover, held)
        states[name] = {'rest': rest, 'hover': hover, 'held': held}
        if not baseline:
            assert all(state['line'] == 'none' for state in states[name].values()), (name, states[name])
            for state, (ink, fill, edge) in zip((rest, hover, held), expected):
                assert (state['ink'], state['fill']) == (ink, fill), (name, state, ink, fill)
                assert state['width'] == ('2px' if role == 'selected' else '1px' if edge else '0px'), (name, state)
                if edge:
                    assert state['edge'] == edge, (name, state, edge)

    def focus_from(previous, selector):
        js("document.querySelector(arguments[0]).focus()", previous)
        key(TAB)
        state = paint(selector)
        assert state['focus'] and state['outline'] != 'none' and state['ring'] == '2px', (selector, state)
        if selector == '#sites-categories-back':
            assert state['width'] == '2px' and state['edge'] == state['ink']

    def snapshot():
        return client.message({'kind': 'GET_VIEW'})['view']['controller']['snapshot']

    def abort_workspace(*, clearing=False):
        # Abort one real transaction on this disposable page. Never touch the
        # authority database, clock or saved package.
        js("""const put = IDBObjectStore.prototype.put, clearing = arguments[0];
            IDBObjectStore.prototype.put = function (envelope, ...args) {
                if (this.name === 'workspace' && (clearing ? !envelope.value.draft?.changes.length :
                        envelope.value.draft?.editor?.hostname === 'retry.example')) {
                    IDBObjectStore.prototype.put = put;
                    if (clearing) window.removing = !!document.querySelector('[data-draft-action=REMOVE]:disabled[aria-busy=true]');
                    this.transaction.abort();
                    return;
                }
                return put.call(this, envelope, ...args);
            }""", clearing)

    def theme(value):
        click('#show-settings')
        click('[data-settings-panel=appearance-settings]')
        js("""const e = document.querySelector('#atlas-theme'); e.value = arguments[0];
              e.dispatchEvent(new Event('change', {bubbles:true}));""", value)
        wait(f'document.documentElement.dataset.theme === "{value}"')

    def add():
        click('#show-sites')
        wait("document.querySelector('#add-site:enabled')")
        js("document.querySelector('#add-site').focus()")
        key(ENTER)
        wait("document.activeElement.id === 'site-hostname'")

    def narrow_editor():
        client.call('WebDriver:SetWindowRect', width=720, height=1000)
        client.call('Marionette:SetContext', value='chrome')
        js("gBrowser.selectedBrowser.fullZoom = 2")
        client.call('Marionette:SetContext', value='content')
        wait('innerWidth === 360')
        field('#site-hostname', 'a' * 63 + '.' + 'b' * 63 + '.example')
        click('#site-form details summary')
        focus_from('#keep-site-edit', '#propose-site')
        shot('narrow-editor')
        record('narrow', js("""const dialog = document.querySelector('#sites-editor');
            const action = document.querySelector('#propose-site'), r = action.getBoundingClientRect();
            return {viewport:[innerWidth, innerHeight], overflow:dialog.scrollWidth-dialog.clientWidth,
                visible:r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
                reachable:document.elementFromPoint(r.x+r.width/2, r.y+r.height/2) === action}"""))
        if not baseline:
            assert facts['narrow']['visible'] and facts['narrow']['reachable'] and facts['narrow']['overflow'] <= 1
        click('#site-form details summary')
        field('#site-hostname', 'controls.example')
        client.call('Marionette:SetContext', value='chrome')
        js("gBrowser.selectedBrowser.fullZoom = 1")
        client.call('Marionette:SetContext', value='content')
        client.call('WebDriver:SetWindowRect', width=1280, height=1000)
        wait('innerWidth === 1280')

    def editor_states():
        # Use the same unfinished edit across real changes of theme and route.
        for value in ('celestial', 'parchment', 'oppenheimer'):
            theme(value)
            click('#show-sites')
            wait("document.querySelector('#add-site:enabled')")
            click('#sites-categories-back')
            probe('#add-site', 'ordinary')
            probe('#sites-categories-back', 'selected')
            focus_from('#add-site', '#sites-categories-back')
            shot(value + '-sites')
            click('#add-site')
            wait("document.activeElement.id === 'site-hostname'")
            if value == 'celestial':
                field('#site-hostname', 'controls.example')
            assert js("return document.querySelector('#site-hostname').value === 'controls.example'")
            probe('#cancel-site-draft', 'discard')
            probe('#keep-site-edit', 'ordinary')
            probe('#propose-site', 'primary')
            focus_from('#keep-site-edit', '#propose-site')
            shot(value + '-editor')
            if value == 'parchment':
                narrow_editor()
            key(ESCAPE)
            wait("!document.querySelector('#sites-editor').open")

    def discard_batch(policy):
        click('#resume-destination-editor')
        wait("document.activeElement.id === 'site-hostname'")
        key(ENTER)
        wait("!document.querySelector('#sites-editor').open && document.querySelector('#review-destination-draft').checkVisibility()")
        click('#review-destination-draft')
        wait("document.querySelector('#submit-destination-draft:enabled')")
        abort_workspace(clearing=True)
        click('[data-draft-action=REMOVE]')
        wait("document.querySelector('#draft-problem:not([hidden])')")
        shot('failed-removal')
        record('failedRemoval', js("""return {pending: window.removing, focus: document.activeElement.id,
            retained:document.querySelector('#destination-draft-items').checkVisibility() &&
                document.querySelector('#destination-draft-items').innerText.includes('controls.example')}"""))
        assert snapshot()['policy'] == policy and not snapshot()['vaultState']['pendingProposal']
        if baseline:
            return  # The old UI only has a window.confirm discard prompt.
        assert facts['failedRemoval'] == {'pending': True, 'focus': 'retry-destination-draft', 'retained': True}
        key(ENTER)
        wait("document.querySelector('#draft-problem').hidden && document.querySelector('#submit-destination-draft:enabled')")
        for dismiss in (ENTER, ESCAPE):
            click('#discard-destination-draft')
            wait("document.activeElement.id === 'keep-destination-draft'")
            key(dismiss)
            wait("!document.querySelector('#discard-draft-dialog').open && document.activeElement.id === 'discard-destination-draft'")
        click('#discard-destination-draft')
        wait("document.activeElement.id === 'keep-destination-draft'")
        shot('discard-batch')
        abort_workspace(clearing=True)
        click('#confirm-discard-draft')
        wait("document.activeElement.id === 'retry-destination-draft'")
        assert js("return document.querySelector('#destination-draft-items').innerText.includes('controls.example')")
        shot('failed-discard-batch')
        key(ENTER)
        wait("document.querySelector('#draft-problem').hidden && document.querySelector('#submit-destination-draft:enabled')")
        click('#discard-destination-draft')
        wait("document.activeElement.id === 'keep-destination-draft'")
        click('#confirm-discard-draft')
        wait("document.querySelector('#sites-section').dataset.view === 'browse' && document.querySelector('#review-destination-draft').hidden")
        assert snapshot()['policy'] == policy and not snapshot()['vaultState']['pendingProposal']
        record('batchDiscard', 'cancelled, escaped, aborted, retried and explicitly confirmed')

    client.call('WebDriver:SetWindowRect', width=1280, height=1000)
    original = snapshot()
    direct = 'changes' in original['vaultState']
    theme('oppenheimer')
    add()
    record('viewport', js("return [innerWidth, innerHeight, document.documentElement.dataset.theme]"))
    field('#site-hostname', 'invalid address')
    key(ENTER)
    wait("document.activeElement.matches('#site-hostname[aria-invalid=true]')")
    record('describedByError', js("""return [...document.querySelectorAll('#site-form [aria-describedby~=site-field-error]')].map(n => n.id)"""))
    shot('invalid-address')
    abort_workspace()
    field('#site-hostname', 'retry.example')
    wait("document.querySelector('#draft-problem:not([hidden])')")
    shot('failed-save')
    record('blockedDuringFailure', js("""return document.querySelector('#propose-site').disabled &&
        (!document.querySelector('#save-site-display') || document.querySelector('#save-site-display').disabled)"""))
    click('#cancel-site-draft')
    shot('discard')
    record('failedDiscard', js("""return {
        open:document.querySelector('#sites-editor').open,
        canResume:document.querySelector('#resume-destination-editor').checkVisibility(),
        retry:document.querySelector('#retry-destination-draft').checkVisibility(),
        text:document.querySelector('#site-hostname').value,
        feedback:document.querySelector('#draft-problem-copy').textContent
    }"""))
    if facts['failedDiscard']['open']:
        click('#keep-site-edit')
    wait("!document.querySelector('#sites-editor').open")
    click('#retry-destination-draft')
    wait("document.querySelector('#draft-problem').hidden")
    record('resumableAfterRetry', js("return document.querySelector('#resume-destination-editor').checkVisibility()"))
    if not baseline:
        assert facts['describedByError'] == ['site-hostname']
        assert facts['blockedDuringFailure']
        assert facts['failedDiscard']['open'] and facts['failedDiscard']['text'] == 'retry.example'
        assert facts['resumableAfterRetry']
    client.call('WebDriver:Refresh')
    wait("document.querySelector('#add-site:enabled') && document.body.dataset.section === 'sites'")
    if facts['resumableAfterRetry']:
        if direct:
            # Add site resumes the one unfinished editor, with a persistent return target.
            add()
        else:
            click('#resume-destination-editor')
        wait("document.activeElement.id === 'site-hostname'")
        assert js("return document.querySelector('#site-hostname').value === 'retry.example'")
    else:
        # The old package can lose Resume. Re-enter the same data to continue the comparison.
        add()
        field('#site-hostname', 'retry.example')
    field('#site-name', 'Reading room' if direct else 'Reading')
    # Hold delivery of the staged workspace's real completion callback. The
    # write has committed, but the submitting page has not seen its response.
    js("""const put = IDBObjectStore.prototype.put;
        const state = window.auditState = {writes: 0};
        IDBObjectStore.prototype.put = function (envelope, ...args) {
            if (this.name === 'workspace' && (envelope.value.sites?.some(s => s.phase === 'PREPARED') ||
                envelope.value.draft?.changes.length && !envelope.value.draft.editor)) {
                const tx = this.transaction, complete = tx.oncomplete;
                if (++state.writes === 1) tx.oncomplete = () => {
                    window.releaseDraft = () => complete.call(tx);
                };
            }
            return put.call(this, envelope, ...args);
        };
        window.restorePut = () => { IDBObjectStore.prototype.put = put; }""")
    js("document.querySelector('#propose-site').focus()")
    key(ENTER)
    wait("typeof window.releaseDraft === 'function'")
    record('pendingStage', paint('#propose-site'))
    busy = facts['pendingStage']
    assert busy['disabled']
    if not baseline:
        assert busy['busy'] == 'true' and busy['cursor'] == 'progress' and busy['outline'] == 'dashed', busy
    shot('pending-stage')
    click('#propose-site')
    key(ESCAPE)
    assert js("return document.querySelector('#sites-editor').open && document.querySelector('#keep-site-edit').disabled")
    assert not snapshot()['vaultState']['pendingProposal']
    assert js("return window.auditState.writes === 1")
    js("releaseDraft()")
    if direct:
        wait("!document.querySelector('#sites-editor').open && document.querySelector('#sites-review-pending').checkVisibility()")
        record('submissionWrites', js("restorePut(); return window.auditState.writes"))
        assert facts['submissionWrites'] == 1
        assert js("return location.hash === '#sites' && document.activeElement.id === 'add-site'")
        click('#sites-review-pending')
        wait("location.hash === '#vault' && document.querySelector('#waiting-list .vault-row')?.checkVisibility()")
        pending, = snapshot()['vaultState']['changes']
        assert pending['after']['whitelist'] == ['retry.example'] and snapshot()['policy'] == original['policy']
        assert not js("return !!document.querySelector('.vault-row [data-action=confirm]:enabled')")
        shot('vault-waiting')
        client.call('WebDriver:Refresh')
        wait("location.hash === '#vault' && document.querySelector('#waiting-list .vault-row')?.checkVisibility()")
        assert snapshot()['vaultState']['changes'] == [pending]
        wait("document.querySelector('#ready-list [data-action=confirm]:enabled')?.checkVisibility()", 45)
        assert snapshot()['policy'] == original['policy']
        shot('vault-ready')
        probe('#ready-list [data-action=confirm]', 'primary')
        js("document.querySelector('#ready-list [data-action=confirm]').focus()")
        key(ENTER)
        wait("document.querySelector('#vault-empty').checkVisibility()")
        click('#show-sites')
        wait("document.querySelector('#add-site:enabled')")
        client.call('WebDriver:Refresh')
        wait("document.querySelector('#add-site:enabled')")
        saved = snapshot()
        assert not saved['vaultState']['changes'] and saved['policy']['blacklist'] == original['policy']['blacklist']
        assert set(saved['policy']['whitelist']) == set(original['policy']['whitelist']) | {'retry.example'}
        assert saved['policy'].get('whitelistSubdomains', []) == original['policy'].get('whitelistSubdomains', [])
    else:
        wait("!document.querySelector('#sites-editor').open && document.querySelector('#review-destination-draft').checkVisibility()")
        click('#review-destination-draft')
        wait("document.querySelector('#submit-destination-draft:enabled')")
        record('stageWrites', js("restorePut(); return window.auditState.writes"))
        assert facts['stageWrites'] == 1
        click('[data-draft-action=EDIT]')
        wait("document.activeElement.id === 'site-hostname'")
        field('#site-name', 'Reading room')
        key(ENTER)
        wait("!document.querySelector('#sites-editor').open && document.querySelector('#submit-destination-draft:enabled')")
        assert js("""return document.querySelectorAll('#destination-draft-items > li').length === 1 &&
            document.querySelector('#destination-draft-items').innerText.includes('Reading room')""")
        shot('review')
        probe('#submit-destination-draft', 'primary')
        js("document.querySelector('#submit-destination-draft').focus()")
        key(ENTER)
        wait("location.hash === '#vault' && document.querySelector('#vault-phase').textContent === 'Waiting'")
        pending = snapshot()['vaultState']['pendingProposal']
        assert set(pending['candidatePolicy']['whitelist']) - set(original['policy']['whitelist']) == {'retry.example'}
        assert snapshot()['policy'] == original['policy']
        assert js("return !document.querySelector('#confirm-policy').checkVisibility() || document.querySelector('#confirm-policy').disabled")
        shot('vault-waiting')
        client.call('WebDriver:Refresh')
        wait("location.hash === '#vault' && document.querySelector('#vault-phase').textContent === 'Waiting'")
        assert snapshot()['vaultState']['pendingProposal'] == pending
        wait("document.querySelector('#confirm-policy:enabled')?.checkVisibility()", 45)
        assert snapshot()['policy'] == original['policy']
        shot('vault-ready')
        js("document.querySelector('#confirm-policy').focus()")
        key(ENTER)
        wait("document.querySelector('#vault-empty').textContent === 'Access rules updated.'")
        click('#return-to-sites')
        wait("document.querySelector('#add-site:enabled')")
        client.call('WebDriver:Refresh')
        wait("document.querySelector('#add-site:enabled')")
        saved = snapshot()
        assert not saved['vaultState']['pendingProposal'] and saved['policy'] == pending['candidatePolicy']
    assert saved['policyRevision'] == original['policyRevision'] + 1
    click('#sites-show-all')
    wait("""[...document.querySelectorAll('.site-row')].some(row =>
        row.title === 'retry.example' && row.innerText.includes('Reading room'))""")
    record('policy', {'waitMs': original['configuration']['vaultTiming']['waitMs'], 'changes': 1})
    editor_states()
    if direct:
        click('#resume-destination-editor')
        wait("document.activeElement.id === 'site-hostname'")
        abort_workspace(clearing=True)
        click('#cancel-site-draft')
        wait("document.querySelector('#draft-problem:not([hidden])')")
        assert js("return document.querySelector('#sites-editor').open && document.querySelector('#site-hostname').value === 'controls.example'")
        click('#keep-site-edit')
        wait("!document.querySelector('#sites-editor').open")
        click('#retry-destination-draft')
        wait("document.querySelector('#draft-problem').hidden && document.querySelector('#resume-destination-editor:enabled')")
        click('#resume-destination-editor')
        wait("document.activeElement.id === 'site-hostname'")
        click('#cancel-site-draft')
        wait("!document.querySelector('#sites-editor').open && document.querySelector('#resume-destination-editor').hidden")
        assert snapshot()['policy'] == saved['policy'] and not snapshot()['vaultState']['changes']
        record('discard', 'aborted, restored input, retried and explicitly discarded')
        click('#show-settings')
        click('[data-settings-panel=advanced-settings]')
        click('#home-settings > summary')
    else:
        discard_batch(saved['policy'])
        click('#show-settings')
        click('[data-settings-panel=home-settings]')
        click('#advanced-pin-settings > summary')
    wait("document.querySelector('#edit-pins:enabled')")
    click('#edit-pins')
    wait("document.querySelector('#bookmark-editor').open && document.querySelector('#add-bookmark-page:enabled')")
    disabled = paint('#save-bookmarks')
    assert disabled['disabled'] and not disabled['busy'] and float(disabled['opacity']) < 1, disabled
    click('#add-bookmark-page')
    probe('#save-bookmarks', 'primary')
    js("document.querySelector('#save-bookmarks').focus()")
    key(ENTER)
    shot('invalid-shortcut')
    record('shortcutError', js("""return {
        focused:document.activeElement.id || document.activeElement.tagName,
        field:document.activeElement.matches('#bookmark-pages input[aria-invalid=true]'),
        message:document.querySelector('#bookmark-status').innerText
    }"""))
    if not baseline:
        assert facts['shortcutError']['field']
        assert js("""return document.activeElement.matches('[data-field=label][aria-describedby~=bookmark-page-error]')
            && document.querySelector('#bookmark-page-error').checkVisibility()""")
    return {'checks': facts, 'states': states}
