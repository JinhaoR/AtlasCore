"""Settings acceptance through the installed extension in the disposable Firefox harness."""
import base64
import json


PANELS = {
    'waiting-times': 'timing-settings', 'appearance': 'appearance-settings',
    'bookmarks': 'home-settings', 'vault': 'vault-section', 'block-list': 'managed-section',
    'troubleshooting': 'recovery-section', 'diagnostics': 'diagnostics',
}


def run_settings(client, wait_for, run, restart, port, configure_policy):
    def wait(expression, label, timeout=20):
        return wait_for(lambda: client.script('return ' + expression), label, timeout)

    def click(selector):
        client.script('document.querySelector(arguments[0]).click();', selector)

    def set_field(id_, value, event='input'):
        client.script('const e=document.getElementById(arguments[0]);e.value=arguments[1];e.dispatchEvent(new Event(arguments[2],{bubbles:true}));', id_, value, event)

    def panel(id_):
        click('#show-vault' if id_ == 'vault-section' else f'[data-settings-panel="{id_}"]')
        wait(f'document.getElementById("{id_}").getClientRects().length > 0', id_)

    def geometry(id_):
        return client.script('''const p=document.getElementById(arguments[0]), t=p.querySelector(':scope > summary, #vault-heading');
          const r=t.getBoundingClientRect();return [r.x,r.y,r.width];''', id_)

    def theme(value):
        panel('appearance-settings')
        set_field('atlas-theme', value, 'change')
        wait(f'document.documentElement.dataset.theme === "{value}"', value)

    def screenshot(name):
        client.script('''const done=arguments[0];document.activeElement.blur();document.fonts.ready.then(()=>
          requestAnimationFrame(()=>Promise.allSettled(document.getAnimations().filter(a=>a instanceof CSSTransition)
          .map(a=>a.finished)).then(()=>requestAnimationFrame(()=>done(true)))));''', asynchronous=True)
        (run / (name + '.png')).write_bytes(base64.b64decode(client.call('WebDriver:TakeScreenshot')))

    def chrome(script):
        client.call('Marionette:SetContext', value='chrome')
        try:
            return client.script(script)
        finally:
            client.call('Marionette:SetContext', value='content')

    def key(value):
        client.call('WebDriver:PerformActions', actions=[{'type': 'key', 'id': 'keyboard', 'actions': [
            {'type': 'keyDown', 'value': value}, {'type': 'keyUp', 'value': value}]}])

    def snapshot():
        return client.message({'kind': 'GET_VIEW'})['view']['controller']['snapshot']

    client.call('WebDriver:SetWindowRect', width=1440, height=1000)
    click('#show-settings')
    panel('timing-settings')
    wait('!document.querySelector("#propose-settings").disabled', 'timing ready')
    original = snapshot()
    before_title = geometry('timing-settings')
    # Generate a real, local navigation event for the diagnostics table and export.
    client.script('const [url,done]=arguments;browser.tabs.create({url,active:false}).then(t=>done(t.id));',
                  f'http://root.localhost:{port}/settings', asynchronous=True)
    panel('diagnostics')
    set_field('diagnostic-scope', 'all', 'change')
    wait('document.getElementById("diagnostic-rows").textContent.includes("root.localhost")', 'diagnostic scope')
    click('#export-diagnostics')
    download = run / 'downloads' / 'atlas-diagnostics.json'
    wait_for(download.is_file, 'downloaded JSON')
    exported = json.loads(download.read_text(encoding='utf-8'))
    assert exported['format'] == 'atlas-diagnostics-v1' and exported['storage'] and exported['entries']
    title_rects = {}
    for palette in ['parchment', 'celestial']:
        theme(palette)
        title_rects[palette] = {}
        for name, id_ in PANELS.items():
            panel(id_)
            rect = geometry(id_)
            title_rects[palette][name] = rect
            assert max(abs(a-b) for a,b in zip(rect, before_title)) < 1, (name, rect, before_title)
            if name == 'vault':
                assert client.script('return document.getElementById("vault-empty").textContent.includes("No changes");')
            elif name == 'troubleshooting':
                assert client.script('return document.getElementById("curated-settings").hidden && document.getElementById("recover").disabled;')
            elif name == 'block-list':
                assert client.script('return document.getElementById("managed-status").textContent.includes("domains") && !document.querySelector("#managed-section details").open;')
                click('#managed-section details > summary')
                assert 'StevenBlack' in client.script('return document.getElementById("managed-details").innerText;')
                click('#managed-section details > summary')
            if name != 'vault':
                screenshot(palette + '-' + name)
            if name == 'diagnostics':
                assert client.script("""
                    return ['diagnostic-scope','export-diagnostics','clear-diagnostics']
                      .every(id=>document.getElementById(id).getBoundingClientRect().height===32);
                """), 'Compact diagnostic controls align'

    theme('parchment')
    client.script('document.querySelector("[data-settings-panel=home-settings]").focus();')
    key('\ue007')
    wait('document.activeElement === document.querySelector("#home-settings > summary")', 'keyboard opens bookmarks')
    key('\ue004')
    wait('document.activeElement.id === "settings-connect-bookmarks"', 'Tab reaches connection')
    if client.script('return document.getElementById("settings-connect-bookmarks").textContent === "Manage bookmark connection";'):
        key('\ue007')
        click('#disconnect-bookmark-sync')
        wait('document.getElementById("settings-connect-bookmarks").textContent === "Connect Firefox bookmarks"', 'disconnected')
        click('#close-bookmark-sync')
    button = client.call('WebDriver:FindElement', using='css selector', value='#settings-connect-bookmarks')
    client.call('WebDriver:ElementClick', id=button['element-6066-11e4-a52e-4f735466cecf'])
    def connected():
        if chrome('return !!document.getElementById("addon-webext-permissions-notification")?.button;'):
            chrome('document.getElementById("addon-webext-permissions-notification").button.click();')
        return client.script('return document.getElementById("settings-connect-bookmarks").textContent === "Manage bookmark connection";')
    try:
        wait_for(connected, 'connection acknowledged')
    except AssertionError:
        print(client.script('return ["settings-connect-bookmarks","bookmark-sync-status","bookmark-sync-feedback","sync-ongoing-warnings"].map(id=>document.getElementById(id).textContent);'), flush=True)
        sync = client.message({'kind':'PRESENTATION_READ'}).get('sync', {})
        print({key:sync.get(key) for key in ['enabled','scope','issue','pending']}, flush=True)
        raise
    click('#settings-connect-bookmarks')
    wait('document.getElementById("bookmark-sync-dialog").open', 'manage bookmarks')
    key('\ue00c')
    wait('!document.getElementById("bookmark-sync-dialog").open && document.activeElement.id==="settings-connect-bookmarks"', 'connection returns focus')
    click('#advanced-pin-settings > summary')
    wait('!document.getElementById("edit-pins").disabled', 'named shortcuts available')
    click('#edit-pins')
    wait('document.getElementById("bookmark-editor").open && !document.getElementById("save-bookmark-label").disabled', 'shortcut editor')
    shortcut = client.script('return document.getElementById("bookmark-parent").value;')
    set_field('bookmark-label', 'Reading desk')
    click('#save-bookmark-label')
    wait('document.getElementById("bookmark-label-status").textContent.includes("saved")', 'shortcut name saved')
    click('#cancel-bookmarks')
    # An external Firefox edit must leave a dirty Atlas field available for comparison.
    bookmark = client.script("""
        const done=arguments[0];
        browser.bookmarks.create({parentId:'toolbar_____', title:'Original page', url:'https://folio.example/read'}).then(done);
    """, asynchronous=True)
    click('#edit-pins')
    wait('document.querySelector("#bookmark-parent option[value=\'host:folio.example\']")', 'imported bookmark available')
    set_field('bookmark-parent', 'host:folio.example', 'change')
    field = '#bookmark-pages [data-field=label]'
    wait(f'document.querySelector("{field}")?.value==="Original page"', 'imported page title')
    client.script("""
        const n=document.querySelector(arguments[0]); n.value='Atlas edit'; n.dispatchEvent(new Event('input',{bubbles:true}));
    """, field)
    # Exercise known and unknown responses inside this isolated editor without writing either candidate.
    client.script("""
        const send=browser.runtime.sendMessage.bind(browser.runtime), outcomes=['FAILED','UNCERTAIN'];
        browser.runtime.sendMessage=(message,...args)=>{
          if(message.kind==='BOOKMARK_SAVE' && outcomes.length) {
            const type=outcomes.shift(); if(!outcomes.length)browser.runtime.sendMessage=send;
            return Promise.resolve({type});
          }
          return send(message,...args);
        };
    """)
    for tone in ['error', 'uncertain']:
        click('#save-bookmarks')
        wait(f'document.getElementById("bookmark-status").dataset.tone==="{tone}"', 'visible bookmark save outcome')
        assert client.script('return document.querySelector(arguments[0]).value;', field) == 'Atlas edit'
    client.script("browser.bookmarks.update(arguments[0],{title:'Firefox edit'}).then(arguments[1]);", bookmark['id'], asynchronous=True)
    wait('!document.getElementById("review-bookmark-conflict").hidden', 'concurrent bookmark edit')
    click('#review-bookmark-conflict')
    wait('document.getElementById("bookmark-latest").textContent.includes("Firefox edit")', 'review current saved copy')
    assert client.script('return document.querySelector(arguments[0]).value;', field) == 'Atlas edit'
    click('#save-reviewed-bookmarks')
    wait('!document.getElementById("bookmark-editor").open && document.activeElement.id==="edit-pins"', 'acknowledged retry restores focus')
    client.call('WebDriver:Refresh')
    wait('document.querySelector("#home-settings > summary")?.getClientRects().length > 0 && history.state.atlasSettings==="home-settings"', 'saved section on reload')
    assert client.script('return document.documentElement.dataset.theme') == 'parchment'

    panel('timing-settings')
    set_field('access-wait-unit', 'minutes')
    set_field('access-wait', '0')
    x, y = client.script("""
        const n=document.getElementById('access-wait'); n.focus(); const r=n.getBoundingClientRect();
        return [Math.floor(r.x+r.width/2),Math.floor(r.y+r.height/2)];
    """)
    client.call('WebDriver:PerformActions', actions=[{'type':'pointer','id':'field-probe','parameters':{'pointerType':'mouse'},
        'actions':[{'type':'pointerMove','duration':0,'origin':'viewport','x':x,'y':y}]}])
    assert client.script("""
        const n=document.getElementById('access-wait'), reference=document.createElement('span');
        reference.style.color='var(--error)'; n.parentElement.append(reference);
        const matches=n.matches(':focus:hover') && n.getAttribute('aria-invalid')==='true'
          && getComputedStyle(n).borderTopColor===getComputedStyle(reference).color;
        reference.remove(); return matches;
    """), 'Invalid border survives editing, hover and focus'
    set_field('access-wait', '1.00005')
    wait('document.getElementById("timing-edited-count").textContent==="1 edited value"', 'exact fractional edit')
    click('#propose-settings')
    wait('!document.getElementById("vault-panel").hidden && document.getElementById("vault-phase").textContent==="Waiting"', 'protected timing review')
    assert geometry('vault-section') == before_title, 'starting the waiting period shifted the title'
    assert snapshot()['configuration'] == original['configuration']
    assert client.script('return document.getElementById("confirm-policy").disabled;')
    for palette in ['parchment', 'celestial']:
        theme(palette)
        assert geometry('appearance-settings') == title_rects[palette]['appearance'], 'pending status shifted title'
        panel('vault-section')
        wait('document.getElementById("settings-pending").textContent==="Waiting in Vault"', 'waiting status')
        screenshot(palette + '-vault')
    wait('!document.getElementById("confirm-policy").disabled && document.getElementById("settings-pending").textContent==="Ready to confirm"', 'real deadline', 45)
    assert snapshot()['configuration'] == original['configuration']
    click('#confirm-policy')
    wait_for(lambda: snapshot()['configuration']['accessTiming']['waitMs'] == 60003, 'confirmed milliseconds')
    committed = snapshot()
    assert committed['policy'] == original['policy'] and committed['vaultState']['pendingProposal'] is None

    panel('diagnostics')
    click('#clear-diagnostics')
    wait('!document.getElementById("diagnostic-empty").hidden && !document.getElementById("diagnostic-rows").children.length', 'cleared log')
    client.call('WebDriver:SetWindowRect', width=720, height=900)
    chrome('ZoomManager.setZoomForBrowser(gBrowser.selectedBrowser,1.5);')
    wait('innerWidth < 500', 'narrow zoomed viewport')
    narrow_width = client.script('return innerWidth;')
    for palette in ['parchment', 'celestial']:
        theme(palette)
        for id_ in PANELS.values():
            panel(id_)
            assert client.script('return document.documentElement.scrollWidth <= innerWidth;'), (palette, id_)
    client, _ = restart()
    wait('document.getElementById("show-settings") && !document.getElementById("propose-settings").disabled', 'restarted settings')
    click('#show-settings')
    panel('timing-settings')
    assert snapshot()['configuration'] == committed['configuration']
    assert client.script('return [document.getElementById("access-wait").value,document.getElementById("access-wait-unit").value]') == ['60.003','seconds']
    assert client.script('return document.documentElement.dataset.theme') == 'celestial'
    panel('home-settings')
    wait('document.getElementById("settings-connect-bookmarks").textContent==="Manage bookmark connection"', 'bookmark connection after restart')
    click('#advanced-pin-settings > summary')
    click('#edit-pins')
    wait('document.getElementById("bookmark-editor").open', 'shortcut editor after restart')
    set_field('bookmark-parent', shortcut, 'change')
    wait('document.getElementById("bookmark-label").value==="Reading desk"', 'saved shortcut after restart')
    click('#cancel-bookmarks')
    # Remove one bundled address in this fixture through the ordinary protected
    # policy workflow, then review and cancel its restoration in Troubleshooting.
    policy = committed['policy']
    missing = 'canvas.kth.se'
    assert missing in policy['whitelist']
    configure_policy(client, {**policy, 'whitelist':[h for h in policy['whitelist'] if h != missing]})
    panel('recovery-section')
    wait('!document.getElementById("curated-settings").hidden', 'relevant bundled recovery')
    click('#curated-settings > summary')
    click('#propose-defaults')
    wait_for(lambda: (p := snapshot()['vaultState']['pendingProposal']) and missing in p['candidatePolicy']['whitelist'], 'frozen restoration')
    assert missing not in snapshot()['policy']['whitelist']
    click('#cancel-policy')
    wait_for(lambda: snapshot()['vaultState']['pendingProposal'] is None, 'cancelled recovery proposal')
    print('PASS Settings geometry, keyboard, themes, bookmark connection and shortcut, diagnostics export/clear, exact protected edit and Firefox restart', flush=True)
    return {'suite':'settings', 'titleRects':title_rects, 'zoomedCssWidth':narrow_width, 'confirmedAccessWaitMs':60003}
