"""Inspect the built UI in the existing disposable Firefox harness."""
import base64

TAB, ENTER, ESCAPE, UP, DOWN = '\ue004', '\ue007', '\ue00c', '\ue013', '\ue015'


def check_ui_audit(result):
    """Keep the original captures available with --visual-baseline for a matched comparison."""
    modern = result['independentVault']
    assert result['forcedNavigation'], 'Keep the route and selected view distinct without text underlines'
    assert all(result['search'].values()), result['search']
    for theme, popup in result['popup'].items():
        assert popup['overflow'] <= 1 and popup['controls'] > 0 and popup['targets'], (theme, popup)
        main, listings = (result['lists'][theme][key] for key in ('main', '#sites-list'))
        assert main['scroll'] <= main['height'] + 1 and listings['scroll'] > listings['height'], theme
        assert float(result['states'][theme + '-more-rest']['opacity']) > 0, theme
    for name, state in result['states'].items():
        if name.endswith('-focus'):
            assert state['focus'] and state['outlined'], (name, state)
        if name.endswith('-hover'):
            assert state['underline'] == 'none', (name, state)
    for name, capture in result['captures'].items():
        assert capture['overflow'] <= 1 and not capture['clipped'], (name, capture)
        if 'directory' in capture:
            directory = capture['directory']
            assert directory['labels'] == ['Sites', 'Categories', 'All sites'], (name, directory)
            assert directory['completeTiles'] > 0 and directory['sortClear'], (name, directory)
        if 'access' in capture:
            row = capture['access']
            assert row['separate'] and row['clear'], (name, row)
            assert (row['label'], row['actions']) == {
                'waiting': ('Confirmation available in', ['Cancel request']),
                'ready': ('Confirm within', ['Cancel request', 'Confirm access'] if modern else ['Allow access', 'Cancel request']),
                'active': ('Access expires in', ['End access', 'Open site']),
            }[row['phase']], (name, row)
            if name in ('waiting', 'active-access'):
                assert capture['focus'] == ('access-title' if modern else 'temporary-title') and capture['focusInView'], (name, capture)
        if name.endswith('-menu') or name in ('reflow-appearance', 'reflow-settings', 'reflow-vault', 'reflow-invalid'):
            assert capture['focusInView'], (name, capture)


def run_ui_audit(client, wait_for, run, ui_url):
    js = client.script
    captures, states, popup, lists = {}, {}, {}, {}
    modern = js("return !!document.querySelector('.sidebar-nav #show-vault')")

    def wait(expression):
        wait_for(lambda: js('return ' + expression), expression)

    def click(selector):
        js("document.querySelector(arguments[0]).click()", selector)

    def chrome(source, *args):
        client.call('Marionette:SetContext', value='chrome')
        try:
            return js(source, *args)
        finally:
            client.call('Marionette:SetContext', value='content')

    def resize(width, zoom=1):
        client.call('WebDriver:SetWindowRect', width=width, height=1000)
        chrome("gBrowser.selectedBrowser.fullZoom = arguments[0]", zoom)
        wait(f'innerWidth === {width // zoom}')

    def key(value):
        client.call('WebDriver:PerformActions', actions=[{'type': 'key', 'id': 'audit',
            'actions': [{'type': action, 'value': value} for action in ('keyDown', 'keyUp')]}])

    def hover(selector):
        point = js("""
            const el = document.querySelector(arguments[0]);
            el.scrollIntoView({block: 'nearest'});
            const r = el.getBoundingClientRect();
            return {x: Math.floor(r.x + r.width / 2), y: Math.floor(r.y + r.height / 2)};
        """, selector)
        client.call('WebDriver:PerformActions', actions=[{'type': 'pointer', 'id': 'audit-pointer',
            'parameters': {'pointerType': 'mouse'}, 'actions': [{'type': 'pointerMove', 'origin': 'viewport', **point}]}])
        wait(f'document.querySelector("{selector}").matches(":hover")')

    def settle():
        js("""
            const done = arguments[0];
            document.fonts.ready.then(() => requestAnimationFrame(() => {
                const transitions = document.getAnimations().filter(a => a instanceof CSSTransition);
                Promise.allSettled(transitions.map(a => a.finished)).then(() => requestAnimationFrame(() => done(true)));
            }));
        """, asynchronous=True)

    def inspect(name, selector):
        settle()
        states[name] = js("""
            const e = document.querySelector(arguments[0]), s = getComputedStyle(e);
            return {color: s.color, fill: s.backgroundColor, underline: s.textDecorationLine,
                opacity: s.opacity, focus: e.matches(':focus-visible'), outline: s.outline, outlined: s.outlineStyle !== 'none',
                size: [e.offsetWidth, e.offsetHeight]};
        """, selector)

    def capture(name):
        settle()
        # Detect clipped controls inside a scroll container as well as root overflow.
        captures[name] = js("""
            const visible = [...document.querySelectorAll('button, summary, dialog, [popover], h1, h2, label, .duration-input, .directory-item')]
                .filter(n => n.checkVisibility());
            const clipped = visible.filter(n => n.scrollWidth > n.clientWidth + 1 && n.clientWidth &&
                !n.classList.contains('sr-only')).map(n => n.id || n.className || n.localName);
            const active = document.activeElement, r = active.getBoundingClientRect();
            return {viewport: [innerWidth, innerHeight], overflow: document.documentElement.scrollWidth - innerWidth,
                clipped: [...new Set(clipped)], focus: active.id || active.className || active.localName,
                focusInView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
                theme: document.documentElement.dataset.theme};
        """)
        (run / (name + '.png')).write_bytes(base64.b64decode(client.call('WebDriver:TakeScreenshot', full=False)))
        if captures[name]['clipped'] or captures[name]['overflow'] > 1:
            print(name, captures[name], flush=True)

    def menu(label):
        js("document.querySelector('.site-row').focus()")
        key(TAB)
        wait("document.activeElement.matches('#sites-list .directory-more')")
        key(ENTER)
        wait("document.activeElement.id === 'edit-site'")
        key(DOWN)
        wait("document.activeElement.id === 'pin-site'")
        inspect(label + '-menu-focus', '#pin-site')
        capture(label + '-menu')
        key(ESCAPE)
        wait("document.activeElement.matches('#sites-list .directory-more[aria-expanded=false]')")
        assert js("""const e = document.activeElement, r = e.getBoundingClientRect();
            return e.matches(':focus-visible') && getComputedStyle(e).outlineStyle !== 'none' &&
                e.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));""")

    def field(selector, value):
        js("""const e = document.querySelector(arguments[0]); e.focus(); e.value = arguments[1];
            e.dispatchEvent(new Event('input',{bubbles:true}));""", selector, value)

    def select_theme(theme):
        js("""const e = document.getElementById('atlas-theme'); e.value = arguments[0];
              e.dispatchEvent(new Event('change', {bubbles:true}));""", theme)
        wait(f'document.documentElement.dataset.theme === "{theme}"')

    def initial_view(name):
        js("scrollTo(0,0); document.querySelector('main').scrollTop = 0")
        capture(name)
        assert js("return !scrollY && !document.querySelector('main').scrollTop")

    def access_view(name, phase, *, initial=False):
        if initial:
            initial_view(name)
        else:
            capture(name)
        captures[name]['access'] = js("""
            const row = document.querySelector('#pending-access-list li');
            const status = row.querySelector('.access-status'), timer = row.querySelector('.access-countdown');
            const buttons = [...row.querySelectorAll('button')].filter(e => e.checkVisibility());
            const boxes = [status, ...buttons].filter(Boolean).map(e => e.getBoundingClientRect());
            return {phase: arguments[0], label: status?.firstElementChild.innerText.trim(),
                actions: buttons.map(b => b.innerText.trim()).sort(),
                separate: status?.dataset.phase === arguments[0] && status.contains(timer) && timer.checkVisibility() &&
                    !timer.closest('button, [role=status], [aria-live=polite], [aria-live=assertive]') && !!timer.innerText.trim(),
                clear: boxes.every((a, i) => boxes.slice(i+1).every(b =>
                    a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom))};
        """, phase)

    def categories(name):
        js("document.getElementById('sites-categories').scrollTop = 0")
        initial_view(name)
        dimensions = js("""
            const tiles = [...document.querySelectorAll('#sites-categories .category-shortcut')]
                .map(e => e.getBoundingClientRect());
            const sort = document.getElementById('sites-category-order').getBoundingClientRect();
            const views = ['#show-sites', '#sites-categories-back', '#sites-show-all'].map(s => document.querySelector(s));
            const limit = Math.min(innerHeight, document.getElementById('sites-categories').getBoundingClientRect().bottom);
            return {labels: views.map(b => b.innerText.trim()), firstTop: Math.round(tiles[0].top),
                firstHeight: Math.round(tiles[0].height), completeTiles: tiles.filter(r => r.top >= 0 && r.bottom <= limit).length,
                sortClear: sort.height >= 24 && sort.bottom <= tiles[0].top && views.slice(1).every(b => {
                    const r = b.getBoundingClientRect();
                    return r.height >= 24 && (r.right <= sort.left || r.bottom <= sort.top || r.top >= sort.bottom);
                })};
        """)
        captures[name]['directory'] = dimensions
        print(name, dimensions, flush=True)

    def suggestions():
        # Home is a combobox. Sites offers actual result and menu buttons.
        checks = {}
        click('#show-home')
        field('#destination-search', 'mail')
        key(UP)
        checks['homeUp'] = js("""const list = document.getElementById('search-results');
            return list.childElementCount > 1 && document.activeElement.id === 'destination-search' &&
                list.lastElementChild.getAttribute('aria-selected') === 'true' &&
                document.activeElement.getAttribute('aria-activedescendant') === list.lastElementChild.id""")
        key(ESCAPE)
        checks['homeEscape'] = js("""return document.activeElement.matches('#destination-search[aria-expanded=false]')
            && document.getElementById('home-search-panel').hidden""")
        field('#destination-search', 'mail')
        key(TAB)
        settle()
        checks['homeTab'] = js("return document.getElementById('home-search-panel').hidden")
        field('#destination-search', '')
        click('#show-sites')
        field('#sites-search', 'chatgpt')
        key(UP)
        checks['sitesUp'] = js("""const list = document.querySelectorAll('#sites-search-results .directory-result');
            return list.length > 1 && document.activeElement === list[list.length-1]""")
        key(ESCAPE)
        checks['sitesEscape'] = js("""return document.activeElement.id === 'sites-search' &&
            document.getElementById('sites-search-results').hidden""")
        field('#sites-search', 'chatgpt')
        key(DOWN)
        key(TAB)
        wait("document.activeElement.matches('#sites-search-results .directory-more')")
        key(ENTER)
        wait("document.activeElement.id === 'edit-site'")
        key(ESCAPE)
        settle()
        checks['sitesMenuEscape'] = js("""return document.activeElement.matches('#sites-search-results .directory-more')
            && document.activeElement.checkVisibility() && !document.querySelector('#directory-actions:popover-open')""")
        key(ESCAPE)
        checks['sitesReturn'] = js("""return document.activeElement.id === 'sites-search' &&
            document.getElementById('sites-search-results').hidden""")
        field('#sites-search', 'chatgpt')
        js("document.querySelector('#sites-search-results').lastElementChild.focus()")
        key(TAB)
        settle()
        checks['sitesTab'] = js("""return document.getElementById('sites-search-results').hidden &&
            document.activeElement.id === 'sites-filter'""")
        # Both the actions and the icon chooser are detached popovers. The
        # originating search result must remain available until focus returns.
        field('#sites-search', js("return document.querySelector('.category-shortcut span').textContent"))
        key(DOWN)
        key(TAB)
        key(ENTER)
        wait("document.activeElement.id === 'category-icon-action'")
        key(ENTER)
        wait("document.activeElement.matches('.category-icon-picker [aria-pressed=true]')")
        key(ESCAPE)
        settle()
        checks['categoryPickerReturn'] = js("""return document.activeElement.matches('#sites-search-results .directory-more')
            && document.activeElement.checkVisibility() && !document.querySelector('.category-icon-picker:popover-open')""")
        field('#sites-search', 'chatgpt')
        key(UP)
        key(ENTER)
        settle()
        checks['allResultsFocus'] = js("""const list=document.querySelector('#sites-list');
            return document.activeElement===list && list.checkVisibility() &&
                list.matches(':focus-visible') && getComputedStyle(list).outlineStyle==='solid' &&
                document.getElementById(list.getAttribute('aria-labelledby')).textContent==='All sites'""")
        field('#sites-search', '')
        js("document.querySelector('.skip-link').focus()")
        key(ENTER)
        settle()
        checks['skipKeepsRoute'] = js("""return document.activeElement.id === 'main-content'
            && location.hash === '#sites' && document.body.dataset.section === 'sites'""")
        print('Search behavior:', checks, flush=True)
        return checks

    def greylist():
        control = client.call('WebDriver:GetWindowHandle')
        # A retained development runtime may still combine the timer and button.
        legacy = not js("return !!document.getElementById('access-announcement')")
        request = '.access-signal' if legacy else '[data-action=request-access]'
        cancel = '.access-cancel' if legacy else '[data-action=cancel-request]'
        allow = '.access-signal[data-tone=ready]' if legacy else '[data-action=allow-access]'
        waiting = '.access-signal[data-tone=waiting]:disabled' if legacy else '.access-status[data-phase=waiting]'

        def start(host, *, inspect_request=False):
            tab = client.message({'kind': 'OPEN_DESTINATION', 'url': f'http://{host}.localhost/'})['tabId']
            client.call('WebDriver:SwitchToWindow', handle=control)
            client.call('WebDriver:Navigate', url=f'{ui_url}?view=access&tab={tab}')
            wait(f"document.querySelector('{request}:enabled')")
            if inspect_request:
                hover(request)
                inspect('request-hover', request)
                capture('request')
            js("document.querySelector(arguments[0]).focus()", request)
            key(ENTER)
            wait(f"document.querySelector('{waiting}') && document.querySelector('{cancel}:enabled')")

        def access_state():
            return client.message({'kind': 'GET_VIEW'})['view']['controller']['snapshot']['accessState']

        start('reading-room', inspect_request=True)
        access_view('waiting', 'waiting')
        # Fail one UI reply before dispatch. The real request must remain cancellable.
        js("""const send = browser.runtime.sendMessage;
            browser.runtime.sendMessage = function(command, ...args) {
                if (command.kind !== 'CANCEL_ACCESS') return send.call(this, command, ...args);
                browser.runtime.sendMessage = send;
                return Promise.resolve({result:{type:'BLOCKED',reason:'WRITE_FAILED'}});
            };""")
        js("document.querySelector(arguments[0]).focus()", cancel)
        key(ENTER)
        wait(f"document.querySelector('#feedback:not([hidden])') && document.querySelector('{cancel}:enabled')")
        if not legacy:
            assert js("return document.activeElement.matches(arguments[0])", cancel)
        capture('failed-cancel')
        resize(640, 2)
        wait(f"document.querySelector('{allow}:enabled:not([hidden])')")
        assert not access_state()['grants']
        js("document.querySelector(arguments[0]).scrollIntoView({block:'center'})", allow)
        access_view('reflow-ready', 'ready')
        click(cancel)
        wait("!document.querySelector('#pending-access-list li')")
        assert not access_state()['pendingRequests']
        resize(1440)

        # A clean request lets us compare the initial layout, without a failure
        # notice or the deliberate scroll used in the reflow test above.
        start('reading')
        js("window.auditCancel = document.querySelector(arguments[0]); auditCancel.focus()", cancel)
        if not legacy:
            js("""window.auditLive = document.querySelector('#access-announcement[role=status][aria-atomic=true]');
                window.auditTick = document.querySelector('.access-countdown').textContent;
                window.auditChanges = [];
                window.auditObserver = new MutationObserver(() => auditChanges.push(auditLive.textContent));
                auditObserver.observe(auditLive, {childList:true, characterData:true, subtree:true});""")
            wait("document.querySelector('.access-countdown').textContent !== auditTick")
            assert js("return !auditChanges.length && !document.querySelector('[data-action=allow-access]:enabled:not([hidden])')")
        wait(f"document.querySelector('{allow}:enabled:not([hidden])')")
        assert not access_state()['grants']
        if not legacy:
            assert js("""return document.activeElement === auditCancel && auditChanges.length === 1 &&
                auditChanges[0].endsWith('Ready to confirm access.')""")
        for theme in themes:
            select_theme(theme)
            access_view(theme + '-ready', 'ready', initial=True)
            resize(1402, 2)
            access_view(theme + '-ready-701', 'ready', initial=True)
            resize(1440)
        if not legacy:
            assert js("return auditChanges.length === 1 && document.activeElement === auditCancel")
            inspect('cancel-focus', cancel)
        js("document.querySelector(arguments[0]).focus()", allow)
        key(ENTER)
        wait("document.querySelector('.access-signal[data-tone=active]:enabled')" if legacy else
             "document.querySelector('[data-action=open-site]:enabled') && document.querySelector('.access-status[data-phase=active]')")
        assert len(access_state()['grants']) == 1
        access_view('active-access', 'active')
        resize(640, 2)
        end = '.access-cancel' if legacy else '[data-action=end-access]'
        js("document.querySelector(arguments[0]).focus()", end)
        access_view('reflow-active', 'active')
        key(ENTER)
        wait("!document.querySelector('#pending-access-list li')")
        assert not access_state()['grants']
        if not legacy:
            assert js("""auditObserver.disconnect();
                return document.activeElement.id === (document.querySelector('.sidebar-nav #show-vault') ? 'access-title' : 'temporary-title') && auditChanges.length === 3 &&
                    auditChanges[1].endsWith('Access active.') && auditChanges[2].endsWith('Access ended.')""")
        resize(1440)

    resize(1440)
    click('#show-sites')
    click('#sites-show-all')
    wait("!document.getElementById('add-site').disabled && !!document.querySelector('.site-row')")
    catalog = js("return document.querySelectorAll('#sites-list .site-row').length")
    themes = js("return [...document.querySelector('#atlas-theme').options].map(o => o.value)")
    for theme in themes:
        click('#show-settings')
        click('[data-settings-panel=appearance-settings]')
        select_theme(theme)
        capture(theme + '-appearance')
        click('#show-home')
        capture(theme + '-home')
        click('#show-access')
        capture(theme + '-access')
        click('#show-sites')
        click('#sites-categories-back')
        hover('#add-site')
        inspect(theme + '-ordinary-hover', '#add-site')
        inspect(theme + '-more-rest', '#sites-categories .directory-more')
        categories(theme + '-categories')
        resize(1402, 2)
        categories(theme + '-categories-701')
        resize(1440)
        click('#sites-show-all')
        hover('.site-row')
        inspect(theme + '-row-hover', '.site-row strong')
        capture(theme + '-sites')
        lists[theme] = js("""return Object.fromEntries(['main', '#sites-browser', '.sites-directory', '#sites-list'].map(s=>{
            const el = document.querySelector(s);
            return [s, {height:el.clientHeight, scroll:el.scrollHeight}];
        }))""")
        print(theme, lists[theme], flush=True)
        menu(theme)
        click('#show-settings')
        for panel in js("return [...document.querySelectorAll('[data-settings-panel]')].map(e=>e.dataset.settingsPanel)"):
            if panel != 'appearance-settings':
                click(f'[data-settings-panel={panel}]')
                capture(theme + '-' + panel)
        click('#show-vault')
        capture(theme + '-vault')
        assert js("""const done = arguments[0];
            browser.browserAction.openPopup().then(() => done(true), () => done(false));""", asynchronous=True)
        wait("browser.extension.getViews({type:'popup'})[0]?.document.querySelector('[data-page=home]:enabled')")
        # A toolbar popup can start as a tiny browser. Allow Firefox to size
        # it from the document before reading the actual button hit areas.
        wait("browser.extension.getViews({type:'popup'})[0]?.document.fonts.status === 'loaded'")
        js("""const done = arguments[0], w = browser.extension.getViews({type:'popup'})[0];
            w.requestAnimationFrame(() => w.requestAnimationFrame(() => done(true)));""", asynchronous=True)
        popup[theme] = js("""
            const w = browser.extension.getViews({type:'popup'})[0], d = w.document;
            const buttons = [...d.querySelectorAll('button:enabled')];
            return {theme: d.documentElement.dataset.theme, width: w.innerWidth,
                overflow: d.documentElement.scrollWidth - w.innerWidth,
                controls: buttons.length,
                targets: buttons.every(b => b.clientWidth >= 24 && b.clientHeight >= 24 && b.scrollWidth <= b.clientWidth + 1)};
        """)
        print('Popup:', popup[theme], flush=True)
        assert popup[theme]['theme'] == theme
        js("browser.extension.getViews({type:'popup'})[0].document.querySelector('[data-page=home]').click()")
        wait("document.body.dataset.section === 'home' && !browser.extension.getViews({type:'popup'}).length")

    search = suggestions()
    greylist()
    click('#show-sites')
    for width in (421, 701, 801):
        resize(width * 2, 2)
        capture('sites-' + str(width))
    resize(640, 2)
    for page in ('home', 'access', 'settings', 'sites'):
        click('#show-' + page)
        if page == 'settings':
            js("document.querySelector('[data-settings-panel=appearance-settings]').focus()")
            key(ENTER)
            capture('reflow-appearance')
            js("document.getElementById('show-vault').focus()")
            key(ENTER)
            wait("document.activeElement.id === 'vault-heading'")
            capture('reflow-vault')
            if modern:
                click('#show-settings')
            js("document.querySelector('[data-settings-panel=timing-settings]').focus()")
            key(ENTER)
        if page == 'sites':
            click('#sites-categories-back')
        if page != 'settings':
            js('scrollTo(0,0)')
        capture('reflow-' + page)
    click('#sites-show-all')
    js("document.querySelector('#sites-categories-back').focus()")
    key(TAB)
    wait("document.activeElement.id === 'sites-show-all'")
    inspect('selected-focus', '#sites-show-all')
    menu('reflow')
    field('#sites-search', 'no-match.example')
    key(ESCAPE)
    wait("!document.getElementById('sites-empty').hidden")
    capture('reflow-no-match')
    field('#sites-search', '')
    js("document.querySelector('#add-site').focus()")
    key(ENTER)
    wait("document.activeElement.id === 'site-hostname'")
    field('#site-hostname', 'invalid example')
    click('#propose-site')
    wait("document.activeElement.matches('#site-hostname[aria-invalid=true]')")
    capture('reflow-invalid')
    field('#site-hostname', 'https://' + 'a' * 63 + '.' + 'b' * 63 + '.example/research')
    click('#site-form details summary')
    capture('reflow-host')
    js("document.getElementById('site-www-label').scrollIntoView({block:'center', inline:'nearest'})")
    capture('reflow-scope')
    click('#site-form details summary')
    field('#site-hostname', 'reading.example')
    field('#site-name', 'Reading' * 13)
    field('#site-category', 'Reference' * 7)
    hover('#cancel-site-draft')
    inspect('discard-hover', '#cancel-site-draft')
    capture('reflow-editor')
    click('#propose-site')
    if modern:
        wait("!document.querySelector('#sites-editor').open && document.querySelector('#sites-review-pending').checkVisibility()")
        wait("location.hash === '#sites' && document.activeElement.id === 'add-site'")
        click('#sites-review-pending')
        wait("document.querySelector('#waiting-list .vault-row')?.checkVisibility()")
    else:
        wait("!document.querySelector('#sites-editor').open && document.querySelector('#review-destination-draft:enabled')")
        click('#review-destination-draft')
        wait("document.getElementById('draft-review-title').checkVisibility()")
    capture('reflow-review')
    resize(1440)
    capture('review')
    chrome("""Services.prefs.setIntPref('ui.prefersReducedMotion', 1);
              Services.prefs.setIntPref('browser.display.document_color_use', 2);""")
    wait("matchMedia('(prefers-reduced-motion: reduce)').matches")
    wait("matchMedia('(forced-colors: active)').matches")
    assert js("""return [...document.querySelectorAll('button')].every(e =>
        parseFloat(getComputedStyle(e).transitionDuration) === 0)""")
    click('#show-sites' if modern else '#continue-destination-editing')
    menu('forced-colors')
    forced_navigation = js("""return [...document.querySelectorAll('body, body *')].every(e =>
        [null,'::before','::after'].every(p=>!getComputedStyle(e,p).textDecorationLine.includes('underline')))
        && (document.querySelector('.sidebar-nav #show-vault')
            ? getComputedStyle(document.querySelector('.sidebar-nav [aria-current=page]')).outlineStyle==='solid'
            : getComputedStyle(document.querySelector('.sidebar-nav [aria-current=page]'),'::before').visibility==='visible')
        && getComputedStyle(document.querySelector('.directory-navigation [aria-pressed=true]')).borderInlineStartStyle==='solid'
        && getComputedStyle(document.querySelector('.directory-navigation [aria-pressed=false]')).borderInlineStartStyle==='none'""")
    return {'independentVault': modern, 'catalog': catalog, 'states': states, 'popup': popup, 'captures': captures, 'lists': lists,
            'search': search, 'forcedNavigation': forced_navigation}
