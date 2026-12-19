"""Production header and pinned-site checks on the installed package in a disposable profile."""
import base64


def run_appearance(c, wait_for, run, baseline):
    js = c.script
    facts = {}
    modern = js("return !!document.querySelector('.sidebar-nav #show-vault')")
    destinations = ('home', 'sites', 'access', 'vault', 'settings') if modern else ('home', 'sites', 'access', 'settings')
    labels = ['Home', 'Sites', 'Temporary access', 'Vault', 'Settings']
    icons = ['home', 'globe', 'clock', 'padlock', 'gear']

    def shot(name):
        (run / (name + '.png')).write_bytes(base64.b64decode(c.call('WebDriver:TakeScreenshot', full=False)))

    def settle():
        js("""const done=arguments[0];document.fonts.ready.then(()=>
            requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))));""", asynchronous=True)

    def theme(name):
        js("""document.querySelector('#show-settings').click();
            document.querySelector('[data-settings-panel=appearance-settings]').click();
            const select=document.querySelector('#atlas-theme');
            select.value=arguments[0];select.dispatchEvent(new Event('change',{bubbles:true}));""", name)
        wait_for(lambda: js('return document.documentElement.dataset.theme===arguments[0]', name), name)
        js("document.querySelector('#show-sites').click()")
        wait_for(lambda: js("return document.querySelectorAll('#sites-categories .category-shortcut').length > 4"), "loaded Sites")
        settle()

    def move(x, y):
        c.call("WebDriver:PerformActions", actions=[{"id": "nav", "type": "pointer", "actions": [
            {"type": "pointerMove", "origin": "viewport", "x": x, "y": y}]}])
        settle()

    def key(value):
        c.call('WebDriver:PerformActions', actions=[{'type': 'key', 'id': 'keyboard',
             'actions': [{'type': phase, 'value': value} for phase in ('keyDown', 'keyUp')]}])

    def center(selector):
        return js("""const b=document.querySelector(arguments[0]).getBoundingClientRect();
            return [Math.floor(b.x+b.width/2), Math.floor(b.y+b.height/2)]""", selector)

    def header():
        return js("""const q=s=>document.querySelector(s), buttons=[...document.querySelectorAll('.sidebar-nav button')];
            const rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
            const boxes=()=>buttons.map(b=>[rect(b),rect(b.querySelector('.nav-label')),rect(b.querySelector('svg'))]);
            const geometry=boxes(), dots=[q('#sites-nav-status'),q('#settings-nav-status')];
            // Exercise the display slot synchronously, then restore its real value.
            // Retained four-route packages still have the two pending dots.
            const count=q('#vault-ready-count'), sizes=['','1','12','256'];
            const stable=count ? sizes.map(value=>{
              const old=count.textContent;
              try {
                count.textContent=value;
                const range=document.createRange();range.selectNodeContents(count);
                const r=range.getBoundingClientRect(), settings=q('#show-settings').getBoundingClientRect();
                const fits=!value || (r.width>0 && r.left>=0 && r.right<=Math.min(innerWidth,settings.left));
                return fits && JSON.stringify(boxes())===JSON.stringify(geometry);
              } finally {count.textContent=old}
            }) : dots.map(d=>{
              const old=d.hidden;
              try {d.hidden=false;return d.offsetWidth>0 && JSON.stringify(boxes())===JSON.stringify(geometry)}
              finally {d.hidden=old}
            });
            const marked=b=>{const m=getComputedStyle(b,'::before');
              return m.content!=='none' && m.visibility==='visible' && parseFloat(m.borderTopWidth)>0};
            return {viewport:[innerWidth,innerHeight],scale:devicePixelRatio,scroll:scrollY,
              brand:!!q('.sidebar-heading,.brand,#brand-home'),atlas:q('.home-intro h1').checkVisibility()
                && q('.home-intro h1').textContent==='Atlas',geometry,stable,
              labels:buttons.map(b=>b.querySelector('.nav-label').textContent.trim()),
              ids:buttons.map(b=>b.id),icons:buttons.map(b=>b.querySelector('use')?.getAttribute('href')),
              legacyDots:dots.some(Boolean),badge:count?.textContent ?? null,vault:q('.sidebar-nav #show-vault')?.ariaLabel ?? null,
              title:document.title,route:location.hash,
              current:buttons.filter(b=>b.ariaCurrent==='page').map(b=>b.id),
              markers:buttons.filter(marked).map(b=>b.id),canvas:getComputedStyle(document.body).backgroundColor,
              plot:getComputedStyle(document.body).backgroundImage.includes('/themes/oppenheimer/plot.svg'),
              wide:document.documentElement.scrollWidth>innerWidth};""")

    def resize(width, height, zoom):
        c.call("WebDriver:SetWindowRect", width=width, height=height)
        c.call('Marionette:SetContext', value='chrome')
        try:
            js('gBrowser.selectedBrowser.fullZoom = arguments[0]', zoom)
        finally:
            c.call('Marionette:SetContext', value='content')
        wait_for(lambda: js('return innerWidth') == width // zoom, 'Firefox zoom')
        settle()

    def interact(selector, surfaced=False):
        def read():
            settle()
            return js("""const n=document.querySelector(arguments[0]), s=getComputedStyle(n), r=n.getBoundingClientRect();
                return {box:[r.x,r.y,r.width,r.height],ink:s.color,fill:s.backgroundColor,
                  hover:n.matches(':hover'),held:n.matches(':active'),shadow:s.boxShadow,
                  current:n.getAttribute('aria-current'),edge:s.borderInlineStartColor,
                  marker:getComputedStyle(n,'::before').visibility,
                  plain:[n,...n.querySelectorAll('*')].every(e=>[null,'::before','::after'].every(p=>
                    !getComputedStyle(e,p).textDecorationLine.includes('underline')))}""", selector)

        def press(phase):
            c.call('WebDriver:PerformActions', actions=[{'type':'pointer','id':'nav',
                'actions':[{'type':phase,'button':0}]}])

        move(3,3)
        rest = read()
        move(*center(selector))
        hover = read()
        press('pointerDown')
        try:
            held = read()
        finally:
            move(3,3)
            press('pointerUp')
        released = read()
        states = [rest,hover,held,released]
        assert not rest['hover'] and hover['hover'] and held['held'] and released == rest, (selector,states)
        assert all(s['plain'] and s['box']==rest['box'] for s in states), (selector,states)
        if surfaced:
            assert rest['fill'] != hover['fill'] != held['fill'], states
        else:
            assert all(s['fill']=='rgba(0, 0, 0, 0)' and s['shadow']=='none' and
                       s['current']==rest['current'] and s['marker']==rest['marker'] for s in states), states
            assert rest['ink'] != hover['ink'] != held['ink'], states
            if rest['current']=='page' and selector.startswith('[data-settings-panel'):
                assert all(s['edge']==rest['edge'] for s in states), states
        return states

    def interactions(name):
        timing = '[data-settings-panel=timing-settings]'
        appearance = '[data-settings-panel=appearance-settings]'
        states = facts[name + '-pointer'] = {}
        selectors = ['#show-' + route for route in destinations] + [timing, appearance]
        if modern:
            selectors.append('[data-settings-panel=advanced-settings]')
        for selector in selectors:
            states[selector] = interact(selector)
        js("document.querySelector('#show-settings').focus()")
        key('\ue004')
        assert js("""return document.activeElement.matches('[data-settings-panel=timing-settings]:focus-visible')
            && getComputedStyle(document.activeElement).outlineStyle==='solid'""")
        key('\ue007')
        settle()
        if modern:
            assert js("return document.activeElement.matches('#timing-settings h2')")
            js("document.querySelector('[data-settings-panel=advanced-settings]').click()")
            settle()
            js("const diag=document.querySelector('#diagnostics'); if (!diag.open) diag.querySelector('summary').click()")
            wait_for(lambda:js("return document.querySelector('#export-diagnostics').checkVisibility()"), 'diagnostics visible')
            settle()
            js("document.querySelector('#export-diagnostics').scrollIntoView({block:'nearest'})")
        else:
            assert js("return document.activeElement.matches('#timing-settings summary')")
            js("document.querySelector('[data-settings-panel=diagnostics]').click()")
        settle()
        states['#export-diagnostics'] = interact('#export-diagnostics', True)
        js("document.querySelector('#diagnostic-scope').focus()")
        key('\ue004')
        assert js("""return document.activeElement.matches('#export-diagnostics:focus-visible')
            && getComputedStyle(document.activeElement).outlineStyle==='solid'""")
        js("document.querySelector('#skip-to-content').focus()")
        key('\ue007')
        settle()
        assert js("return document.activeElement.id==='main-content' && location.hash==='#settings'")
        js("document.querySelector('#skip-to-content').focus()")
        key('\ue004')
        assert js("""return document.activeElement.matches('#show-home:focus-visible')
            && getComputedStyle(document.activeElement).outlineStyle==='solid'""")
        key('\ue007')
        settle()
        home = header()
        assert home['atlas'] and home['markers'] == ([] if modern else ['show-home'])
        assert home['current'] == ['show-home']

    def routes(name, size):
        first = None
        for route in destinations:
            label = name + '-' + size + '-' + route
            js("document.getElementById('show-'+arguments[0]).click()", route)
            settle()
            state = header()
            facts[label] = state
            shot(label)
            if baseline:
                continue
            assert not state['wide'] and not state['brand'] and state['atlas'] == (route == 'home'), (label,state)
            assert all(state['stable']) and state['current'] == ['show-' + route], (label,state)
            if modern:
                assert not state['markers'] and not state['legacyDots'], (label,state)
                assert state['labels'] == labels and state['ids'] == ['show-' + d for d in destinations], (label,state)
                assert state['icons'] == ['#icon-' + icon for icon in icons], (label,state)
                assert state['title'] == labels[destinations.index(route)] + ' · Atlas' and state['route'] == '#' + route, (label,state)
                if route == 'vault':
                    assert js("return document.activeElement.id === 'vault-heading'"), label
            else:
                assert state['markers'] == state['current'], (label,state)
            assert all(button[2]>=40 and button[3]>=40 and label[2]>0 and icon[2]>0
                       for button,label,icon in state['geometry']), (label,state)
            boxes = [row[0] for row in state['geometry']]
            if modern:
                assert all(x >= 0 and x + w <= state['viewport'][0] for row in state['geometry'] for x,y,w,h in row), (label,state)
                rows = {}
                for box in boxes:
                    rows.setdefault(round(box[1]+box[3]/2), []).append(box)
                assert [len(row) for row in rows.values()] in ([5], [3,2]), (label,state)
                for row in rows.values():
                    assert all(a[0]+a[2] <= b[0] for a,b in zip(row,row[1:])), (label,state)
            if not modern or len(rows) == 1:
                assert abs(min(b[0] for b in boxes)+max(b[0]+b[2] for b in boxes)-state['viewport'][0]) < 1, (label,state)
            else:
                assert js('''const n=document.querySelector('.sidebar-nav').getBoundingClientRect();
                    return Math.abs(n.left+n.right-innerWidth)<1'''), (label,state)
            assert min(b[1] for b in boxes) >= state['viewport'][1] * 38 / 1440 + 5, (label,state)
            if first:
                for k in ('geometry', 'viewport', 'scale', 'canvas'):
                    assert state[k] == first[k], (label,k,state[k],first[k])
            else:
                first = state
            assert state['plot'] == (name == 'oppenheimer'), state
            if name == 'oppenheimer':
                assert state['canvas'] == 'rgb(13, 7, 5)', state

    def ready_badge():
        """Use real protected proposals and wall time in the disposable profile."""
        js("document.querySelector('#show-vault').click()")
        wait_for(lambda: js("return document.querySelector('#vault-empty').checkVisibility()"), "verified empty Vault")
        empty = header()
        assert empty['badge'] == '' and empty['vault'] is None, empty
        initial = c.message({'kind':'GET_VIEW'})['view']['controller']['snapshot']
        policy, config = initial['policy'], initial['configuration']
        ids = []
        for host in ('atlas-header-a.example','atlas-header-b.example'):
            candidate = {**policy, 'whitelist': [*policy['whitelist'], host]}
            result = c.message({'kind': 'PROPOSE_SITE', 'candidatePolicy': candidate,
                                'basePolicyRevision': initial['policyRevision']})['result']
            assert result['type'] == 'COMMITTED', result.get('reason')
            ids.append(result['referenceId'])
        access = config['accessTiming']
        proposed = {**config, 'accessTiming': {**access, 'waitMs':access['waitMs'] + 1000}}
        result = c.message({'kind':'PROPOSE_SETTINGS', 'candidateConfiguration':proposed,
                            'baseConfigurationRevision':initial['configurationRevision']})['result']
        assert result['type'] == 'COMMITTED', result.get('reason')
        ids.append(result['referenceId'])
        wait_for(lambda: js("return document.querySelectorAll('#waiting-list > li').length===3"), "three waiting entries")
        waiting = header()
        assert waiting['badge'] == '' and waiting['vault'] is None, waiting
        assert waiting['geometry'] == empty['geometry']
        shot('vault-waiting')
        # Native polling moves the exact same row and button into the ready list.
        js("""const edit=document.querySelector('#waiting-list [data-action=edit]');
            window.atlasAppearanceButton=edit;edit.focus()""")
        wait_for(lambda: js("return document.querySelector('#vault-ready-count').textContent==='3'"),
                 'two ready sites and a separate ready setting', timeout=config['vaultTiming']['waitMs']/1000+12)
        ready = header()
        assert ready['vault'] == 'Vault, 3 changes ready' and ready['geometry'] == empty['geometry'], ready
        assert js("""const b=document.querySelector('#confirm-sites');
            return b.checkVisibility() && !b.disabled && b.textContent==='Confirm all (2)' &&
                document.activeElement===window.atlasAppearanceButton && !!document.activeElement.closest('#ready-list')""")
        shot('vault-ready')
        js("document.querySelector('#show-home').click()")
        settle()
        assert header()['badge']=='3' and header()['current']==['show-home']
        js("history.back()")
        wait_for(lambda: js("return location.hash==='#vault' && document.querySelector('#show-vault').ariaCurrent==='page'"),
                 'Back restores Vault')
        js("history.forward()")
        wait_for(lambda: js("return location.hash==='#home' && document.querySelector('#show-home').ariaCurrent==='page'"),
                 'Forward restores Home')
        js("document.querySelector('#show-vault').click()")
        c.call("WebDriver:Refresh")
        wait_for(lambda: js("return document.querySelector('#vault-ready-count')?.textContent==='3'"),
                 'reload preserves ready count')
        assert header()['current']==['show-vault'] and header()['geometry']==empty['geometry']
        for index,identity in enumerate(ids):
            remaining = 2-index
            cancel = '#vault-' + str(identity) + '-cancel'
            wait_for(lambda: js("return !!document.querySelector(arguments[0]+':enabled')", cancel), 'row action')
            js("document.querySelector(arguments[0]).click()", cancel)
            wait_for(lambda: js("return document.querySelector('#vault-ready-count').textContent===arguments[0]",
                                str(remaining) if remaining else ''), 'updated count')
            state = header()
            expected = 'Vault, 2 changes ready' if remaining == 2 else 'Vault, 1 change ready' if remaining else None
            assert state['vault'] == expected and state['geometry'] == empty['geometry'], state
            assert js("return !document.querySelector('#confirm-sites').checkVisibility()")
        final = c.message({'kind':'GET_VIEW'})['view']['controller']['snapshot']
        assert final['policy'] == policy and final['configuration'] == config
        assert not final['vaultState']['changes']
        facts['badge'] = {'waiting':waiting,'ready':ready,'bulk':2,'cancelled':len(ids)}

    resize(540,885,1)
    if not baseline:
        routes('first','compact')
    matrix = [('compact',540,885,1), ('desktop',1440,1045,1), ('zoom',1440,1045,2), ('narrow',640,1045,2)]
    if modern:
        matrix.append(('short',1060,730,1))
    for size, w, h, zoom in matrix:
        resize(w,h,zoom)
        for name in ('celestial', 'oppenheimer', 'parchment'):
            theme(name)
            move(3,3)
            routes(name,size)
            if size == "desktop" and not baseline:
                interactions(name)

    for w,h in ((1024,853),(2560,1525)):
        resize(w,h,1)
        js("document.querySelector('#show-access').focus()")
        key('\ue004')
        if modern:
            assert js('''return document.activeElement.matches('#show-vault:focus-visible')
                && getComputedStyle(document.activeElement).outlineStyle==='solid' ''')
            key('\ue004')
        state = header()
        facts['parchment-' + str(w)] = state
        if w == 2560:
            shot('parchment-wide')
        if not baseline:
            assert not state['wide'] and js("""return document.activeElement.matches('#show-settings:focus-visible')
                && getComputedStyle(document.activeElement).outlineStyle==='solid'""")
            assert min(row[0][1] for row in state['geometry']) >= state['viewport'][1]*38/1440+5, state
    resize(1440,1045,1)
    theme('oppenheimer')
    js("document.querySelector('#show-home').click()")
    grid = '#pinned-primary'
    def pins():
        return js("""const g=document.querySelector('#pinned-primary'),s=getComputedStyle(g);
            return {count:g.childElementCount,visible:g.clientHeight,total:g.scrollHeight,scroll:g.scrollTop,
                color:s.scrollbarColor,width:s.scrollbarWidth,hover:g.matches(':hover'),
                keyboard:g.matches(':focus-within'),boxes:[...g.children].map(c=>c.clientWidth)}""")

    def pin(host):
        reply=c.message({'kind':'PIN_SET','id':'service:'+host,'pinned':True,'hosts':[host]})
        assert reply.get('type')=='SAVED', reply.get('type')
    for host in ('webmail.kth.se','chatgpt.com','github.com','overleaf.com','scholar.google.com','mail.google.com'):
        pin(host)
    wait_for(lambda: pins()['count'] == 6, 'six saved pins')
    settle()
    facts['six'] = pins()
    print('Six', facts['six'], flush=True)
    for host in ('arxiv.org','nature.com','notion.so'):
        pin(host)
    wait_for(lambda: pins()['count'] == 9, 'extra pins')
    settle()
    move(3, 3)
    idle = pins()
    facts['idle'] = idle
    print('Overflow', idle, flush=True)
    shot('oppenheimer-idle')
    assert idle['total'] > idle['visible'] and not idle['hover'] and not idle['keyboard']
    x,y = center(grid)
    move(x, y)
    facts['pointer'] = pins()
    shot('oppenheimer-pointer')
    c.call("WebDriver:PerformActions", actions=[{"id":"pin-wheel","type":"wheel","actions":[
        {"type":"scroll","x":x,"y":y,"deltaX":0,"deltaY":180,"duration":120}]}])
    wait_for(lambda: pins()['scroll'] > 0, 'wheel scroll')
    move(3, 3)
    facts['leave'] = pins()
    js("const g=document.querySelector('#pinned-primary'); g.scrollTop=0;g.children[5].focus()")
    key('\ue004')
    wait_for(lambda: js("""const g=document.querySelector('#pinned-primary');
            return g.scrollTop>0 && document.activeElement===g.children[6] &&
            document.activeElement.matches(':focus-visible') && scrollY===0"""), 'Tab scrolls only pins')
    facts['keyboard'] = pins()
    assert all(facts[k]['boxes'] == idle['boxes'] for k in ('pointer','leave','keyboard'))
    if not baseline:
        assert facts['six']['visible'] == facts['six']['total']
        assert idle['color'] == facts['leave']['color'] == 'rgba(0, 0, 0, 0) rgba(0, 0, 0, 0)', idle
        assert facts['pointer']['color'] != idle['color'] and facts['keyboard']['color'] != idle['color']
    if modern and not baseline:
        ready_badge()
    return facts
