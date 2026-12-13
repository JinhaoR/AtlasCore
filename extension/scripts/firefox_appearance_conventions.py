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
        return js("""const brand=document.querySelector('.brand img').getBoundingClientRect();
            return {viewport:[innerWidth,innerHeight],scale:devicePixelRatio,brand:[brand.left,brand.top],
              nav:[...document.querySelectorAll('.sidebar-nav button')].map(n=>{
                const b=n.getBoundingClientRect(),s=getComputedStyle(n);
                return {id:n.id,box:[b.x,b.y,b.width,b.height],hover:n.matches(':hover'),
                  fill:s.backgroundColor,ink:s.color,marker:s.borderBottomColor,active:n.getAttribute('aria-current')};
              }),wide:document.documentElement.scrollWidth>innerWidth};""")

    c.call("WebDriver:SetWindowRect", width=1440, height=1045)
    for name in ('celestial', 'oppenheimer', 'parchment'):
        theme(name)
        move(3, 3)
        rest = header()
        assert not rest['wide']
        for i, button in enumerate(rest['nav']):
            move(*center('#' + button['id']))
            now = header()
            hovered = now['nav'][i]
            assert hovered['hover'] and hovered['box'] == button['box'], hovered
            assert now['nav'][1]['active'] == 'page' and now['nav'][1]['marker'] == rest['nav'][1]['marker']
            if i == 2:
                shot(name + '-routes')
                facts[name] = now
            if not baseline:
                assert hovered['fill'] == 'rgba(0, 0, 0, 0)', hovered
                if i != 1:
                    assert hovered['ink'] != button['ink'], hovered
        js("document.querySelector('#brand-home').focus()")
        key('\ue004')
        assert js("return document.activeElement.id==='show-home' && document.activeElement.matches(':focus-visible')")
        key('\ue004')
        assert js("""return document.activeElement.id==='show-sites' && document.activeElement.matches(':focus-visible')
            && getComputedStyle(document.activeElement).outlineStyle==='solid'""")
        move(3, 3)
    for w,h in ((2560,1525),(1024,853),(540,885),(1440,1045)):
        c.call("WebDriver:SetWindowRect", width=w, height=h)
        settle()
        state = header()
        facts['parchment-' + str(w)] = state
        if w == 2560:
            shot('parchment-wide')
        if not baseline:
            assert not state['wide']
            # The survey ticks reach 38 of the original 1440 units from the top.
            limit = state['viewport'][1] * 38 / 1440 + 5
            assert min(state['brand'][1], *(b['box'][1] for b in state['nav'])) >= limit, state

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
