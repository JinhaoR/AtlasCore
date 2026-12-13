"""Use Firefox's real directory popovers in the disposable package harness."""
import base64


def run_menus(client, wait_for, run, baseline):
    js = client.script
    result = {}

    def key(value):
        client.call('WebDriver:PerformActions', actions=[{'type': 'key', 'id': 'menu',
            'actions': [{'type': action, 'value': value} for action in ('keyDown', 'keyUp')]}])

    def click(selector):
        js('document.querySelector(arguments[0]).click()', selector)

    def settle():
        js('const done = arguments[0]; requestAnimationFrame(() => requestAnimationFrame(() => done(true)))', asynchronous=True)

    def capture(name):
        settle()
        (run / (name + '.png')).write_bytes(base64.b64decode(client.call('WebDriver:TakeScreenshot', full=False)))

    def check(name, passed):
        result[name] = passed
        if not baseline:
            assert passed, (name, result)

    menu = '#directory-actions:popover-open'
    row = '#sites-list .directory-more'
    tile = '#sites-categories .directory-more'
    picker = '.category-icon-picker:popover-open'
    enter, escape, tab = '\ue007', '\ue00c', '\ue004'

    def open_menu(selector):
        js('window.menuSource = document.querySelector(arguments[0]); menuSource.focus()', selector)
        key(enter)
        wait_for(lambda: js('return !!document.querySelector(arguments[0])', menu), 'open menu')
        settle()

    def open_icons():
        open_menu(tile)
        key(enter)
        wait_for(lambda: js('return !!document.querySelector(arguments[0])', picker), 'icon choices')
        settle()

    def reset():
        js('for (const el of document.querySelectorAll(":popover-open")) el.hidePopover()')

    def pointer(*steps):
        client.call('WebDriver:PerformActions', actions=[{'type': 'pointer', 'id': 'menu-mouse',
            'parameters': {'pointerType': 'mouse'}, 'actions': list(steps)}])

    def center(selector):
        return js('''const r=document.querySelector(arguments[0]).getBoundingClientRect();
            return {type:"pointerMove",origin:"viewport",x:Math.floor(r.x+r.width/2),y:Math.floor(r.y+r.height/2)}''', selector)

    def pointer_states(theme):
        down, up = ({'type': action, 'button': 0} for action in ('pointerDown', 'pointerUp'))
        safe = {'type': 'pointerMove', 'origin': 'viewport', 'x': 4, 'y': 4}
        pointer(center(row))
        hover = js('return getComputedStyle(document.querySelector(arguments[0])).backgroundColor', row)
        pointer(down, up)
        settle()
        check(theme + 'Expanded', js('''const e=document.querySelector(arguments[0]), s=getComputedStyle(e);
            return e.getAttribute("aria-expanded")==="true" && s.backgroundColor!==arguments[1]
                && s.boxShadow!=="none"''', row, hover))
        pointer(down, up)
        settle()
        check(theme + 'Toggle', js('return !document.querySelector(arguments[0])', menu))
        reset()
        pointer(down, up)
        settle()
        pointer(center('#remove-site'))
        settle()
        fill = js('return getComputedStyle(document.querySelector("#remove-site")).backgroundColor')
        pointer(down)
        try:
            settle()
            check(theme + 'RemovePress', js('''const e=document.querySelector("#remove-site"), s=getComputedStyle(e);
                return e.matches(":hover:active") && s.backgroundColor!==arguments[0]''', fill))
        finally:
            # Release off the command to avoid staging a removal.
            pointer(safe, up)
        pointer(down, up)
        settle()
        check(theme + 'Dismiss', js('''return !document.querySelector(arguments[0])
            && document.querySelector(arguments[1]).getAttribute("aria-expanded")==="false"''', menu, row))

    click('#show-sites')
    click('#sites-categories-back')
    wait_for(lambda: js('return !!document.querySelector("#sites-categories .directory-more")'), 'seeded directory')
    result['environment'] = js('return {theme:document.documentElement.dataset.theme, viewport:[innerWidth,innerHeight]}')
    client.call('Marionette:SetContext', value='chrome')
    result['environment']['zoom'] = js('return gBrowser.selectedBrowser.fullZoom')
    client.call('Marionette:SetContext', value='content')

    # Fail one presentation write only. The original, retry and reload use real IndexedDB.
    open_icons()
    click(picker + ' [data-icon=code]')
    code = '#sites-categories .category-shortcut use'
    wait_for(lambda: js('return document.querySelector(arguments[0]).getAttribute("href")==="#icon-code"', code), 'saved icon')
    js('''const put=IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put=function(value,key) {
            if (this.name==="layout" && key==="category-icons-v1") {
                IDBObjectStore.prototype.put=put;
                throw Error("synthetic presentation write failure");
            }
            return put.apply(this,arguments);
        }''')
    open_icons()
    click(picker + ' [data-icon=brain]')
    wait_for(lambda: js('return !document.querySelector("#retry-category-icons").hidden'), 'retained icon retry')
    open_icons()
    result['failedIcon'] = js('''return {tile:document.querySelector(arguments[0]).getAttribute("href"),
        selected:document.querySelector(".category-icon-picker:popover-open [aria-pressed=true]").dataset.icon}''', code)
    capture('icon-write-failure')
    check('acknowledgedChoice', result['failedIcon'] == {'tile': '#icon-code', 'selected': 'code'})
    key(escape)
    check('pickerEscape', js('return document.activeElement===menuSource && !document.querySelector(arguments[0])', picker))
    click('#retry-category-icons')
    wait_for(lambda: js('return document.querySelector(arguments[0]).getAttribute("href")==="#icon-brain"', code), 'retried icon')
    client.call('WebDriver:Refresh')
    wait_for(lambda: js('return document.querySelector(arguments[0])?.getAttribute("href")==="#icon-brain"', code), 'icon after reload')
    open_icons()
    check('retryPersisted', js('return document.activeElement.dataset.icon==="brain" && document.activeElement.getAttribute("aria-pressed")==="true"'))
    key(tab)
    check('pickerTab', js('return !document.querySelector(arguments[0]) && document.activeElement.matches(".category-shortcut")', picker))
    reset()

    click('#sites-show-all')
    wait_for(lambda: js('return !!document.querySelector("#sites-list .directory-more")?.checkVisibility()'), 'site rows')
    open_menu(row)
    key('\ue010')  # End
    check('lastItem', js('return document.activeElement.id==="remove-site"'))
    key('\ue015')  # ArrowDown
    check('wraps', js('return document.activeElement.id==="edit-site"'))
    key(escape)
    check('menuEscape', js('return document.activeElement===menuSource && !document.querySelector(arguments[0])', menu))
    pointer_states('celestial')

    # Simulate a list refresh under an open menu through the existing filter handler.
    open_menu(row)
    js('''const control=document.querySelector("#sites-filter"); control.value="BLACKLIST";
        control.dispatchEvent(new Event("input",{bubbles:true}))''')
    wait_for(lambda: js('return !menuSource.isConnected'), 'source leaves the list')
    capture('filtered-menu')
    check('removedAnchor', js('''return !document.querySelector(arguments[0]) && menuSource.getAttribute("aria-expanded")==="false"
        && document.activeElement!==document.body && document.activeElement.checkVisibility()''', menu))
    reset()
    js('''const control=document.querySelector("#sites-filter"); control.value="ALL";
        control.dispatchEvent(new Event("input",{bubbles:true}))''')
    open_menu(row)
    js('document.getElementById("sites-list").scrollTop=500')
    settle()
    check('scrolledAnchor', js('return !document.querySelector(arguments[0])', menu))
    reset()
    js('document.getElementById("sites-list").scrollTop=0')

    # No shipped modal currently contains a directory. Move a real bound row
    # into a test dialog to exercise Firefox inertness and sequential focus.
    js('''const modal=document.createElement("dialog");modal.id="menu-fixture";
        const after=document.createElement("button");after.textContent="After row";after.id="after-row";
        modal.append(document.querySelector("#sites-list .directory-item"),after);
        document.body.append(modal); modal.showModal()''')
    open_menu('#menu-fixture .directory-more')
    capture('dialog-menu')
    check('modalMenuFocus', js('return document.activeElement.id==="edit-site" && !!document.activeElement.closest("#menu-fixture")'))
    key(tab)
    check('modalTab', js('return !document.querySelector(arguments[0]) && document.activeElement.id==="after-row"', menu))
    reset()
    open_menu('#menu-fixture .directory-more')
    key(escape)
    check('modalEscape', js('return document.querySelector("#menu-fixture").open && document.activeElement===menuSource && !document.querySelector(arguments[0])', menu))
    js('''const modal=document.querySelector("#menu-fixture"); modal.close();
        document.querySelector("#sites-list").prepend(modal.querySelector(".directory-item")); modal.remove()''')
    for theme in ('parchment', 'oppenheimer'):
        click('#show-settings')
        click('[data-settings-panel=appearance-settings]')
        js('''const e=document.querySelector("#atlas-theme"); e.value=arguments[0];
            e.dispatchEvent(new Event("change",{bubbles:true}))''', theme)
        wait_for(lambda: js('return document.documentElement.dataset.theme===arguments[0]', theme), theme)
        click('#show-sites')
        click('#sites-show-all')
        settle()
        pointer_states(theme)

    client.call('WebDriver:SetWindowRect', width=720, height=1000)
    client.call('Marionette:SetContext', value='chrome')
    js('gBrowser.selectedBrowser.fullZoom=2')
    client.call('Marionette:SetContext', value='content')
    wait_for(lambda: js('return innerWidth===360'), 'narrow width')
    click('#sites-categories-back')
    open_icons()
    key('\ue010')
    capture('narrow-picker')
    result['narrow'] = js('return [innerWidth,innerHeight,document.documentElement.dataset.theme]')
    check('narrowPicker', js('''const p=document.querySelector(arguments[0]), b=p.getBoundingClientRect();
        const last=p.querySelector("button:last-child"), r=last.getBoundingClientRect();
        return b.left>=0 && b.right<=innerWidth && b.top>=0 && b.bottom<=innerHeight
            && last===document.activeElement && last.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))''', picker))
    return result
