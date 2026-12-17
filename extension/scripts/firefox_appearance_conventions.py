"""Production header and pinned-site checks on the installed package in a disposable profile."""
import base64


def run_appearance(c, wait_for, run, baseline):
    js = c.script
    facts = {}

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
            // Exercise the real status slots without creating proposals in this layout fixture.
            const stable=dots.map(d=>{
              const old=d.hidden;
              try {d.hidden=false;return d.offsetWidth>0 && JSON.stringify(boxes())===JSON.stringify(geometry)}
              finally {d.hidden=old}
            });
            const marked=b=>{const m=getComputedStyle(b,'::before');
              return m.content!=='none' && m.visibility==='visible' && parseFloat(m.borderTopWidth)>0};
            return {viewport:[innerWidth,innerHeight],scale:devicePixelRatio,scroll:scrollY,
              brand:!!q('.sidebar-heading,.brand,#brand-home'),atlas:q('.home-intro h1').checkVisibility()
                && q('.home-intro h1').textContent==='Atlas',geometry,stable,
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
        for selector in ('#show-home','#show-sites','#show-access','#show-settings',timing,appearance):
            states[selector] = interact(selector)
        js("document.querySelector('#show-settings').focus()")
        key('\ue004')
        assert js("""return document.activeElement.matches('[data-settings-panel=timing-settings]:focus-visible')
            && getComputedStyle(document.activeElement).outlineStyle==='solid'""")
        key('\ue007')
        settle()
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
        assert header()['atlas'] and header()['markers']==['show-home']

    def routes(name, size):
        first = None
        for route in ('home', 'sites', 'access', 'settings'):
            label = name + '-' + size + '-' + route
            js("document.getElementById('show-'+arguments[0]).click()", route)
            settle()
            state = header()
            facts[label] = state
            shot(label)
            if baseline:
                continue
            assert not state['wide'] and not state['brand'] and state['atlas'] == (route == 'home'), (label,state)
            assert all(state['stable']) and state['current'] == state['markers'] == ['show-' + route], (label,state)
            assert all(button[2]>=40 and button[3]>=40 and label[2]>0 and icon[2]>0
                       for button,label,icon in state['geometry']), (label,state)
            boxes = [row[0] for row in state['geometry']]
            assert abs(min(b[0] for b in boxes)+max(b[0]+b[2] for b in boxes)-state['viewport'][0]) < 1, (label,state)
            assert min(b[1] for b in boxes) >= state['viewport'][1] * 38 / 1440 + 5, (label,state)
            if first:
                for k in ('geometry', 'viewport', 'scale', 'canvas'):
                    assert state[k] == first[k], (label,k,state[k],first[k])
            else:
                first = state
            assert state['plot'] == (name == 'oppenheimer'), state
            if name == 'oppenheimer':
                assert state['canvas'] == 'rgb(13, 7, 5)', state

    resize(540,885,1)
    if not baseline:
        routes('first','compact')
    for size, w, h, zoom in (('compact',540,885,1), ('desktop',1440,1045,1), ('zoom',1440,1045,2), ('narrow',640,1045,2)):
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
    return facts
