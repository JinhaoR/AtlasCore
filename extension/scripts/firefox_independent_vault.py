"""Ordinary Add site, protected changes and responsive views in an offline temporary Firefox."""
import argparse
from pathlib import Path
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'themes/Oppenheimer'))
from preview_layers import resize, settle, screenshot_to, select_theme, native, firefox_home


def check(c, output, matrix, only_matrix, navigation_only):
    output.mkdir(exist_ok=True, parents=True)
    js = c.script
    def wait(expr, reason, timeout=12):
        native.wait_for(lambda: js('return ' + expr), reason, timeout)
    def click(selector):
        assert js("""const n=document.querySelector(arguments[0]);
          if(!n || n.disabled || !n.checkVisibility())return false;
          n.focus(); n.click(); return true""", selector), selector
    def key(value):
        c.call('WebDriver:PerformActions', actions=[{'type':'key','id':'keys','actions':[
            {'type':event,'value':value} for event in ('keyDown','keyUp')]}])
    def fill(selector, value):
        js("""const n=document.querySelector(arguments[0]); n.focus();n.value=arguments[1];
          n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}));""",selector,value)
    def shot(name, save=True):
        settle(c)
        dim = js("""const buttons=[...document.querySelectorAll('.sidebar-nav button')];
          const boxes=buttons.map(b=>b.getBoundingClientRect());
          const page=buttons.filter(b=>b.getAttribute('aria-current')==='page');
          return [innerWidth,innerHeight,document.documentElement.scrollWidth,
            page.map(b=>b.id),document.body.dataset.page,
            boxes.every(r=>r.x>=0&&r.right<=innerWidth+1),buttons.map(b=>b.textContent.trim())];""")
        if save:
            screenshot_to(c, output / (name+'.png'))
        assert dim[0] + 1 >= dim[2] and dim[3] == ['show-'+dim[4]] and dim[5] and len(dim[6]) == 5, (name,dim)
    def state():
        return c.message({'kind':'GET_VIEW'})['view']['controller']['snapshot']
    def route(name):
        click('#show-'+name)
        wait('document.body.dataset.page===arguments[0]'.replace('arguments[0]',repr(name)),name)
        settle(c)
    def add(host, title, block=False, capture=False, pin=False):
        wait('document.querySelector("#add-site:enabled")', 'New entry available')
        click('#add-site')
        wait('document.activeElement.id==="site-hostname"', 'Address focused')
        fill('#site-hostname','https://'+host+'/article?draft=1')
        fill('#site-name',title)
        if block:
            click('#site-block')
        if pin:
            click('#site-pin')
        wait('document.querySelector("#propose-site:enabled")', 'Ready to submit')
        if capture:
            shot('add-site')
        js("document.querySelector('#propose-site').focus()")
        key('\ue007')
        try:
            wait('!document.querySelector("#sites-editor").open', 'Acknowledged Add site',6)
        except Exception:
            print(js("return document.querySelector('#sites-editor').innerText"), flush=True)
            raise
        assert js("return location.hash==='#sites' && document.activeElement.id==='add-site'"), js('return document.activeElement.id')
        assert js("return /Confirm/.test(document.querySelector('#directory-status').innerText) && !!document.querySelector('#sites-review-pending').getClientRects().length")
        assert host not in state()['policy']['whitelist']
        assert host not in state()['policy']['blacklist']
        print('Submitted',host,js("return document.querySelector('#directory-status').innerText"),flush=True)

    if navigation_only:
        resize(c,1440,900)
        route('sites')
        assert js("const done=arguments[0];browser.browserAction.openPopup().then(()=>done(true),()=>done(false))",asynchronous=True)
        wait("""browser.extension.getViews({type:'popup'})[0]?.document.querySelector('[data-page=vault]:enabled')""", 'Popup loaded')
        js("browser.extension.getViews({type:'popup'})[0].document.querySelector('[data-page=vault]').click()")
        wait("location.hash==='#vault' && document.querySelector('#show-vault[aria-current=page]')", 'Popup opened Vault')
        js("history.back()")
        wait("location.hash==='#sites' && document.querySelector('#show-sites[aria-current=page]')", 'Back to Sites')
        js("history.forward()")
        wait("location.hash==='#vault' && document.querySelector('#show-vault[aria-current=page]')", 'Forward to Vault')
        print('Native popup shortcut, Back and Forward passed.', flush=True)
        base=js("return location.origin+location.pathname")
        def intercept(host):
            tab=js("""const done=arguments[1];
                browser.tabs.create({active:false,url:'https://'+arguments[0]+'/'}).then(t=>done(t.id))""",host,asynchronous=True)
            native.wait_for(lambda:any(ctx.get('tabId')==tab and ctx.get('hostname')==host
                for ctx in c.message({'kind':'GET_VIEW'})['view']['contexts']), 'Intercepted request')
            c.call('WebDriver:Navigate',url=base+'?view=access&tab='+str(tab))
            wait("document.querySelector('[data-action=request-access]:enabled')",'Temporary request ready')
            click('[data-action=request-access]')
            wait("document.querySelector('[data-action=cancel-request]:enabled')", 'Waiting request')
        intercept('archive.example')
        wait("document.querySelector('[data-action=allow-access]:enabled')", 'Confirmation available', 20)
        assert not state()['accessState']['grants']
        click('[data-action=allow-access]')
        wait("document.querySelector('[data-action=end-access]:enabled')", 'Active visit')
        intercept('catalogue.example')
        shot('active-temporary')
        click('[data-action=cancel-request]')
        wait("!document.querySelector('[data-action=cancel-request]') && document.querySelector('[data-action=end-access]:enabled')", 'Cancelled request')
        click('[data-action=end-access]')
        wait("document.querySelector('#temporary-empty').checkVisibility()", 'Visit ended')
        assert not state()['accessState']['grants']
        print('Intercept, wait, confirm, cancel and end visit passed.', flush=True)
        return
    if only_matrix:
        inspect(c,shot,route,click,state)
        return
    resize(c,1440,900)
    route('vault')
    wait('document.querySelector("#vault-empty").checkVisibility()', 'Empty Vault')
    shot('empty-vault')
    route('sites')
    add('archive.example','Archive',capture=True,pin=True)
    first = state()['vaultState']['changes'][0]
    add('news.example','News',block=True)
    shot('sites')
    click('#sites-review-pending')
    assert js("return location.hash==='#vault'")
    shot('waiting')
    route('settings')
    click('[data-settings-panel="timing-settings"]')
    shot('settings')
    fill('#access-wait','23')
    click('#propose-settings')
    wait('document.querySelector("#settings-vault").checkVisibility()', 'Timing acknowledged')
    click('#settings-vault')
    wait('document.querySelectorAll("#waiting-list li.vault-row").length===3', 'Two sites plus settings')
    changes = state()['vaultState']['changes']
    assert changes[0] == first
    c.call('WebDriver:Refresh')
    wait("document.querySelectorAll('.vault-row').length===3", 'Reload Vault')
    assert state()['vaultState']['changes'] == changes
    route('access')
    shot('temporary')
    # Wait out the actual development setting. Changes are never pre-confirmed.
    wait("document.querySelector('#vault-ready-count').textContent==='3'", 'Ready site and setting changes', 48)
    route('sites')
    add('observations.northern-observatory-data-archive.example','Northern Observatory')
    route('vault')
    wait("document.querySelector('#confirm-sites').textContent==='Confirm all (2)'",'Bulk site count')
    assert js("return document.querySelector('#show-vault').getAttribute('aria-label')==='Vault, 3 changes ready'")
    shot('vault')
    assert 'archive.example' not in state()['policy']['whitelist']
    click('#confirm-sites')
    wait('document.querySelectorAll(".vault-row").length===2','Only settings and waiting remain')
    snapshot = state()
    assert 'archive.example' in snapshot['policy']['whitelist'] and 'news.example' in snapshot['policy']['blacklist']
    assert snapshot['policyRevision'] == 1
    assert snapshot['configuration']['accessTiming']['waitMs'] == 10000
    assert snapshot['vaultState']['changes'][0] == changes[2]
    click('#ready-list [data-action="confirm"]')
    wait('document.querySelectorAll(".vault-row").length===1','Separate settings')
    assert state()['configuration']['accessTiming']['waitMs']==23000
    click('#waiting-list [data-action="edit"]')
    wait('document.querySelector("#sites-editor").open','Edit pending site')
    fill('#site-hostname','observatory.example')
    click('#propose-site')
    wait('!document.querySelector("#sites-editor").open','Edit submitted')
    route('vault')
    new = state()['vaultState']['changes']
    assert len(new)==1 and new[0]['id'] != snapshot['vaultState']['changes'][1]['id']
    click('#waiting-list [data-action="cancel"]')
    wait('document.querySelector("#vault-empty").checkVisibility()', 'Cancelled site')
    assert not state()['vaultState']['changes']
    route('home')
    wait('!!document.querySelector("#pinned-primary [data-destination-id*=archive]")','Pin after confirmation')
    fill('#destination-search','missing.example')
    wait('document.querySelector("#home-add-site").checkVisibility()', 'Add from search miss')
    key('\ue004')
    assert js("return document.activeElement.id==='home-add-site'")
    key('\ue007')
    wait('document.querySelector("#sites-editor").open','Keyboard search prefill')
    assert js("return document.querySelector('#site-hostname').value==='missing.example'")
    key('\ue00c')
    wait('!document.querySelector("#sites-editor").open','Escape')
    assert not state()['vaultState']['changes']
    print('Confirmation, settings, replacement, cancellation, recovery of pins, keyboard search and Escape passed.',flush=True)
    if matrix:
        inspect(c,shot,route,click,state)


def inspect(c,shot,route,click,state):
    js = c.script
    def send(command):
        response = c.message(command)
        assert response.get('result',{}).get('type')=='COMMITTED', response.get('result')
    def site(host,block=False,scope=False):
        snapshot=state()
        policy=snapshot['policy']
        policy['blacklist' if block else 'whitelist'].append(host)
        if scope:
            policy.setdefault('whitelistSubdomains',[]).append(host)
        send({'kind':'PROPOSE_SITE','candidatePolicy':policy,'basePolicyRevision':snapshot['policyRevision']})
    def layout(width,height,zoom=1):
        def chrome(scale,narrow):
            c.call('Marionette:SetContext',value='chrome')
            js("""const b=gBrowser.selectedBrowser; b.fullZoom=arguments[0];
                if(arguments[1]) b.style.setProperty('max-width','320px','important');
                else b.style.removeProperty('max-width');""",scale,narrow)
            c.call('Marionette:SetContext',value='content')
            settle(c)
        chrome(1,False)
        resize(c,max(540,width),height)
        if zoom!=1 or width==320:
            chrome(zoom,width==320)
        native.wait_for(lambda:js('return innerWidth')==width//zoom,'Measured viewport')
    layout(1440,900)
    site('archive.example',scope=True)
    site('community.example',block=True)
    snapshot=state()
    proposal=snapshot['configuration']
    proposal['accessTiming']['waitMs']+=5000
    send({'kind':'PROPOSE_SETTINGS','baseConfigurationRevision':snapshot['configurationRevision'],'candidateConfiguration':proposal})
    # Exercise row and count stability while an extra site becomes ready.
    time.sleep(4)
    site('literature.example')
    route('vault')
    native.wait_for(lambda:js("return document.querySelectorAll('.vault-row').length===4"),'Waiting changes')
    native.wait_for(lambda:js("return document.querySelector('#vault-ready-count').textContent==='3'"),'First ready group',38)
    js("""const button=document.querySelector('#confirm-sites');
      button.focus();window.originalBulk=button;
      button.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));""")
    native.wait_for(lambda:js("return document.querySelector('#vault-ready-count').textContent==='4'"),'Another ready site',9)
    assert js("return window.originalBulk===document.querySelector('#confirm-sites') && window.originalBulk.textContent==='Confirm all (2)'")
    click('#confirm-sites')
    native.wait_for(lambda:len(state()['vaultState']['changes'])==2,'Gesture keeps exact two IDs')
    assert 'literature.example' not in state()['policy']['whitelist']
    site('catalogue.northern-observatory-data-archive.example')
    for i in range(7):
        site('index-'+str(i)+'.example',block=i%2==0)
    native.wait_for(lambda:js("return document.querySelectorAll('.vault-row').length===10"),'Busy Vault')
    print('Gesture confirmed only the original two sites.',flush=True)
    for theme in ['celestial','parchment','oppenheimer']:
        layout(1440,900)
        select_theme(c,theme)
        for size,w,h,zoom in [('desktop',1440,900,1),('compact',760,740,1),('short',1100,560,1),('narrow',320,840,1),('zoom',1400,900,2)]:
            layout(w,h,zoom)
            for page in ['home','sites','access','settings','vault']:
                route(page)
                if page=='settings':
                    click('[data-settings-panel="timing-settings"]')
                if page=='sites':
                    assert js("return document.querySelectorAll('#sites-categories .category-shortcut').length>=10")
                js("window.scrollTo(0,0); document.querySelector('main').scrollTop=0;document.activeElement.blur()")
                shot('-'.join([theme,size,page]))
                if page=='sites' and size=='narrow':
                    click('#add-site')
                    native.wait_for(lambda:js("return document.activeElement.id==='site-hostname'"),'Focus narrow dialog')
                    assert js("const d=document.querySelector('#sites-editor'); return d.scrollWidth<=d.clientWidth+1")
                    shot(theme+'-narrow-add')
                    js("document.querySelector('#sites-editor').requestClose()")
                    native.wait_for(lambda:js("return !document.querySelector('#sites-editor').open"),'Close narrow dialog')
            print(theme,size,js('return [innerWidth,innerHeight]'),flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--matrix', action='store_true')
    parser.add_argument('--only-matrix', action='store_true')
    parser.add_argument('--navigation-only', action='store_true')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='atlas-vault-') as scratch:
        with firefox_home(Path(scratch),ROOT/'extension/dist',False,{'ui.prefersReducedMotion':1}) as (c,version,_):
            print('Firefox',version,flush=True)
            check(c,args.output,args.matrix,args.only_matrix,args.navigation_only)
