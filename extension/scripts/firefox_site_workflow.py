"""Direct site submission, independent Vault and historical review usability in the existing isolated native Firefox harness."""
import base64
import json
import time


def check_pressed(client, selector, surface, border=None, width='1px'):
    """Hold the real target, then release off it without invoking its action."""
    def pointer(steps):
        client.call('WebDriver:PerformActions', actions=[{'type':'pointer','id':'state-probe',
            'parameters':{'pointerType':'mouse'},'actions':steps}])
    point = client.script("""
        const n=document.querySelector(arguments[0]);
        n.scrollIntoView({block:'nearest'});
        const r=n.getBoundingClientRect();
        return {x:Math.floor(r.x+r.width/2),y:Math.floor(r.y+r.height/2)};
    """, selector)
    pointer([{'type':'pointerMove','origin':'viewport',**point}, {'type':'pointerDown','button':0}])
    try:
        paint = client.script("""
            const n=document.querySelector(arguments[0]), s=getComputedStyle(n);
            const probe=document.createElement('span'); n.append(probe);
            const color=key=>{probe.style.color='var('+key+')'; return getComputedStyle(probe).color;};
            const expected=[arguments[1] ? color(arguments[1]) : 'rgba(0, 0, 0, 0)', arguments[2] ? arguments[3] : '0px'];
            const actual=[s.backgroundColor,s.borderBottomWidth];
            if (arguments[2]) { expected.push(color(arguments[2])); actual.push(s.borderBottomColor); }
            probe.remove();
            return {pressed:n.matches(':active'),actual,expected};
        """, selector, surface, border, width)
        assert paint['pressed'] and paint['actual']==paint['expected'], (selector, paint)
    finally:
        pointer([{'type':'pointerMove','origin':'viewport','x':2,'y':2}, {'type':'pointerUp','button':0}])


def check_directory_buttons(client, *cases):
    original = client.script('return document.documentElement.dataset.theme;')
    try:
        for theme in client.script("return [...document.querySelector('#atlas-theme').options].map(o=>o.value);"):
            client.script('document.documentElement.dataset.theme=arguments[0];', theme)
            for case in cases:
                check_pressed(client, *case)
    finally:
        client.script('document.documentElement.dataset.theme=arguments[0];', original)


def check_control_states(client):
    """Measure production selectors under a real pointer with the native icon picker open."""
    picker = '.category-icon-picker:popover-open'
    original = client.script('return document.documentElement.dataset.theme;')
    client.script("""
        const panel = document.querySelector(arguments[0]);
        const sample = document.createElement('div');
        sample.id = 'control-state-sample';
        sample.style.gridColumn = '1 / -1';
        // Keep specimens inside the open popover so they receive pointer events.
        sample.innerHTML = '<button type="button" class="primary">Primary</button><button type="button" data-ordinary>Other</button>'
          + '<button class="text-button">Edit</button><button class="text-button destructive">Discard</button>'
          + '<button class="bookmark-open">Shortcut</button><button class="destructive">End access</button>'
          + '<div class="search-dropdown" style="position:static"><button class="directory-result" disabled>Unavailable</button></div>';
        panel.append(sample);
        // Let the anchored popover settle after the sample changes its height.
        const done = arguments[1];
        requestAnimationFrame(() => requestAnimationFrame(() => done(true)));
    """, picker, asynchronous=True)
    try:
        cases = [
            (picker + ' .icon-option[aria-pressed=true]', '--accent', '--selected'),
            (picker + ' .icon-option[aria-pressed=false]', '--accent', '--surface'),
            ('#control-state-sample > button:first-child', '--on-accent', '--accent-hover'),
            ('[data-ordinary]', '--ink', '--hover'), ('.text-button:not(.destructive)', '--ink', None),
            ('.text-button.destructive', '--ink', None), ('.bookmark-open', '--ink', '--hover'),
            ('button.destructive:not(.text-button)', '--cancel-ink', '--cancel-surface'), ('.directory-result', '--ink', None),
        ]
        for palette in client.script("return [...document.querySelector('#atlas-theme').options].map(o=>o.value);"):
            client.script('document.documentElement.dataset.theme=arguments[0];', palette)
            for selector, ink, surface in cases:
                target = selector if selector.startswith((picker, '#')) else '#control-state-sample ' + selector
                x, y = client.script("""
                    const node = document.querySelector(arguments[0]);
                    node.scrollIntoView({block:'nearest'});
                    const r=node.getBoundingClientRect();
                    return [Math.floor(r.x+r.width/2), Math.floor(r.y+r.height/2)];
                """, target)
                client.call('WebDriver:PerformActions', actions=[{'type':'pointer','id':'state-probe','parameters':{'pointerType':'mouse'},
                    'actions':[{'type':'pointerMove','duration':0,'origin':'viewport','x':x,'y':y}]}])
                result = client.script("""
                    const n=document.querySelector(arguments[0]), s=getComputedStyle(n);
                    const probe=document.createElement('span'); n.append(probe);
                    const color = key => {probe.style.color=key ? 'var('+key+')' : 'transparent'; return getComputedStyle(probe).color;};
                    const expected=[color(arguments[1]),color(arguments[2])]; probe.remove();
                    return {hover:n.matches(':hover'), actual:[s.color,s.backgroundColor], expected};
                """, target, ink, surface)
                assert result['hover'] and result['actual'] == result['expected'], (palette, target, result)
            check_pressed(client, '#control-state-sample > button:first-child', '--accent', '--on-accent')
            check_pressed(client, '#control-state-sample [data-ordinary]', '--selected', '--accent')
            check_pressed(client, '#control-state-sample .destructive:not(.text-button)', '--cancel-hover', '--cancel-border')
    finally:
        client.script("document.querySelector('#control-state-sample').remove();document.documentElement.dataset.theme=arguments[0];", original)


def run_site_workflow(c, ui_handle, wait_for, artifacts, baseline=False):
    def state():
        return c.message({'kind': 'GET_VIEW'})['view']['controller']

    def wait(script, label, timeout=20):
        try:
            return wait_for(lambda: c.script(script), label, timeout)
        except Exception:
            report=c.script('''return {page:location.hash,section:document.body.dataset.section,
              view:document.getElementById('sites-section').dataset.view,
              messages:['destination-draft-status','destination-draft-stale','site-field-error','feedback','draft-submit-help','draft-problem'].map(id=>[id,document.getElementById(id).textContent]),
              drag:window.categoryDragProbe, first:window.firstTile?.dataset.categoryKey,
              order:[...document.querySelectorAll('#sites-categories .category-shortcut')].map(e=>e.dataset.categoryKey).slice(0,4),
              selectedIcon:window.tile?.querySelector('use')?.getAttribute('href'),
              focus:document.activeElement?.id || document.activeElement?.className,
              values:['site-name','site-hostname','site-category','site-access'].map(id=>[id,document.getElementById(id).value])};''')
            (artifacts/'workflow-failure.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
            shot('workflow-failure')
            raise

    def click(identity):
        c.script('document.getElementById(arguments[0]).click();', identity)

    def fields(values):
        c.script('for(const [id,value] of Object.entries(arguments[0])){const n=document.getElementById(id);n.value=value;n.dispatchEvent(new Event("input",{bubbles:true}));}', values)

    def shot(name):
        # Capture the settled palette, including when comparing an older build.
        c.script("""const done = arguments[0];
          requestAnimationFrame(() => {
            const transitions = document.getAnimations().filter(a => a instanceof CSSTransition);
            Promise.allSettled(transitions.map(a => a.finished)).then(() => requestAnimationFrame(() => done(true)));
          });""", asynchronous=True)
        (artifacts/(name+'.png')).write_bytes(base64.b64decode(c.call('WebDriver:TakeScreenshot')))

    c.call('WebDriver:SwitchToWindow', handle=ui_handle)
    c.call('WebDriver:SetWindowRect', width=1440, height=1000)
    before = wait_for(lambda: (s := state())['status'] == 'READY' and s['snapshot'], 'workflow authority')
    # The shared harness changed its fixture policy through Core. Let this page
    # load that acknowledged revision before starting a user draft against it.
    c.call('WebDriver:Refresh')
    wait_for(lambda: c.script('return document.getElementById("policy")?.textContent.includes(arguments[0]) && !document.getElementById("add-site").disabled;',
                             'Policy revision: '+str(before['policyRevision'])), 'UI sees fixture policy', 25)
    independent = c.script("return !!document.querySelector('#confirm-sites') && !!document.querySelector('#site-allow');")
    click('show-settings')
    c.script('document.querySelector("[data-settings-panel=appearance-settings]").click();')
    fields({'atlas-theme': 'parchment'})
    c.script('document.getElementById("atlas-theme").dispatchEvent(new Event("change",{bubbles:true}));')
    shot('settings-parchment')
    directory_actions = c.script("return !!document.getElementById('directory-actions');")
    click('show-sites')
    if directory_actions:
        # A fresh profile can briefly enable reordering and then disable it
        # during startup. Observe readiness across a UI polling interval.
        ready_since = None
        def category_ready():
            nonlocal ready_since
            if not c.script("return document.querySelector('#sites-categories .category-shortcut')?.dataset.reorderable === 'true';"):
                ready_since = None
                return False
            now = time.monotonic()
            if ready_since is None:
                ready_since = now
            return now - ready_since >= 1
        wait_for(category_ready, 'settled category directory')
        if not baseline:
            check_directory_buttons(c, ('#add-site', '--selected', '--accent'),
                ('#show-sites', None), ('#sites-categories-back', None))
        # Reordering uses the wrapper's grid slot and preserves the primary tile.
        points=c.script("""window.firstTile=document.querySelector('#sites-categories .category-shortcut');
          window.categoryDragProbe=[];
          const grid=document.getElementById('sites-categories');
          for(const type of ['pointerdown','gotpointercapture','pointerup','lostpointercapture','pointercancel','click'])
            grid.addEventListener(type,e=>window.categoryDragProbe.push([type,e.target.closest('.category-shortcut')?.dataset.categoryKey,e.clientX,e.clientY,!!grid.querySelector('[data-dragging]')]),true);
          return [...grid.querySelectorAll('.category-shortcut')].slice(0,2).map(tile=>{
            const r=tile.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};});""")
        c.call('WebDriver:PerformActions', actions=[{'type':'pointer','id':'tile-drag','parameters':{'pointerType':'mouse'},'actions':[
            {'type':'pointerMove','origin':'viewport',**points[0]}, {'type':'pointerDown','button':0},
            {'type':'pointerMove','origin':'viewport','duration':150,'x':points[0]['x']+20,'y':points[0]['y']},
            {'type':'pointerMove','origin':'viewport','duration':400,**points[1]}, {'type':'pointerUp','button':0}]}])
        wait("return document.querySelectorAll('#sites-categories .category-shortcut')[1]===firstTile && !document.getElementById('sites-categories').hidden;",'category drag saved without opening')
        c.script("firstTile.focus();")
        c.call('WebDriver:PerformActions',actions=[{'type':'key','id':'tile-order','actions':[
            {'type':'keyDown','value':'\ue00a'},{'type':'keyDown','value':'\ue012'},{'type':'keyUp','value':'\ue012'},{'type':'keyUp','value':'\ue00a'}]}])
        wait("return document.querySelector('#sites-categories .category-shortcut')===firstTile && document.activeElement===firstTile;",'keyboard reorder and focus')
        c.script("window.tile=document.querySelector('#sites-categories .category-shortcut');window.categoryMore=tile.nextElementSibling;categoryMore.focus();categoryMore.click();")
        wait("return document.activeElement.id === 'category-icon-action';", 'category actions')
        assert c.script("return [...document.querySelectorAll('#directory-actions button:not([hidden])')].length===1;")
        shot('category-actions-parchment')
        if not baseline:
            check_directory_buttons(c, ('#category-icon-action', '--selected'))
        click('category-icon-action')
        wait("return !!document.querySelector('.category-icon-picker:popover-open');", 'category icon picker')
        if not baseline:
            check_control_states(c)
        c.script("document.querySelector('.category-icon-picker:popover-open [data-icon=feather]').click();")
        wait("return tile.querySelector('use').getAttribute('href')==='#icon-feather' && document.activeElement===categoryMore;", 'saved icon and focus')
        c.script("window.navigationTop=document.querySelector('.directory-navigation').getBoundingClientRect().top;tile.click();")
        wait("return document.getElementById('sites-list').checkVisibility();", 'category opens its sites')
        assert c.script("return document.activeElement.id === 'sites-directory-title';")
        assert c.script("return Math.abs(document.querySelector('.directory-navigation').getBoundingClientRect().top-window.navigationTop)<=1;")
        click('sites-categories-back')
        wait("return tile.checkVisibility();", 'return to categories')
        click('add-site')
        wait("return document.getElementById('sites-editor').open;",'blank form')
        click('keep-site-edit')
        wait("return !document.getElementById('sites-editor').open;", 'close blank form')
        assert not c.script("return document.getElementById('resume-destination-editor').checkVisibility() || document.getElementById('destination-draft-panel').checkVisibility();")
        click('sites-show-all')
        wait("return document.getElementById('sites-list').checkVisibility();", 'all sites visible')
        directory_position = c.script("""for(let node=document.getElementById('sites-list');node;node=node.parentElement){
          if(node.scrollHeight-node.clientHeight>200 && (node===document.scrollingElement || ['auto','scroll'].includes(getComputedStyle(node).overflowY))){
            window.scroller=node;break;}}
          scroller.scrollTop=180;document.getElementById('add-site').focus({preventScroll:true});return scroller.scrollTop;""")
        assert directory_position > 0
    click('add-site')
    wait('return document.getElementById("sites-editor").open;', 'site editor')
    foundation = c.script("return !!document.querySelector('link[href*=foundation]');")
    if foundation:
        wait('return document.activeElement.id === "site-hostname";', 'website receives initial focus')
        version = tuple(map(int, c.script("return browser.runtime.getManifest().version;").split('.')))
        expected = ['celestial', 'oppenheimer', 'parchment'] if version >= (0, 3, 6) else ['celestial', 'parchment']
        assert c.script("return [...document.querySelector('#atlas-theme').options].map(o=>o.value).sort();") == expected
        for field in ['site-hostname', 'site-name', 'site-category', 'site-pin', 'site-access']:
            assert c.script("return document.getElementById(arguments[0]).checkVisibility();", field), field
        assert not c.script("return document.getElementById('site-extra').closest('details').open;")
    shot('add-parchment')
    fields({'site-name': 'Quiet reading', 'site-hostname': 'quiet.example', 'site-category': 'Reading'})
    c.script('document.getElementById("site-form").requestSubmit();')
    if independent:
        wait('''return !document.querySelector('#sites-editor').open &&
          document.querySelector('#sites-feedback').checkVisibility() &&
          document.querySelector('#sites-feedback').textContent.includes('Quiet reading added to Vault') &&
          document.querySelector('#sites-review-pending').checkVisibility();''', 'acknowledged direct addition')
        initial_change, = state()['snapshot']['vaultState']['changes']
    else:
        wait('return !document.getElementById("sites-editor").open && !document.getElementById("review-destination-draft").disabled && document.getElementById("sites-section").dataset.view!=="detail";', 'acknowledged draft')
    after_stage = c.script('return document.getElementById("sites-section").dataset.view;')
    if directory_actions:
        assert after_stage == 'browse'
        assert c.script("return document.activeElement.id === 'add-site' && scroller.scrollTop === arguments[0];", directory_position)
        def pending_count(count):
            if independent:
                wait('''return !document.querySelector('#sites-editor').open &&
                  !document.querySelector('#review-destination-draft').checkVisibility() &&
                  document.querySelector('#sites-review-pending').checkVisibility() &&
                  document.querySelector('#add-site:enabled') && location.hash==='#sites';''', 'directory after submission')
                changes = state()['snapshot']['vaultState']['changes']
                assert len(changes) == count and changes[0] == initial_change
                assert state()['snapshot']['policy'] == before['policy']
                return
            wait("return !document.getElementById('sites-editor').open && document.getElementById('sites-section').dataset.view==='browse' && document.getElementById('review-destination-draft').checkVisibility() && document.getElementById('review-destination-draft').textContent === '"+str(count)+(' change' if count == 1 else ' changes')+" to review';", 'batch count')
        pending_count(1)
        click('add-site')
        fields({'site-hostname': 'workshop.example'})
        c.script('document.getElementById("site-form").requestSubmit();')
        pending_count(2)
        assert not state()['snapshot']['vaultState']['pendingProposal']

        # One native popover, including keyboard focus restoration and informational details.
        c.script("window.testRow=[...document.querySelectorAll('.site-row')].find(row=>row.title==='root.localhost');window.more=testRow.nextElementSibling;more.focus();more.click();")
        wait("return document.getElementById('directory-actions').matches(':popover-open') && document.activeElement.id==='edit-site';",'site action focus')
        menu = c.script("return [...document.querySelectorAll('#directory-actions button:not([hidden])')].map(e=>e.id);")
        assert menu == ['edit-site','pin-site','site-info-action','remove-site']
        def escape():
            c.call('WebDriver:PerformActions', actions=[{'type':'key','id':'escape','actions':[{'type':'keyDown','value':'\ue00c'},{'type':'keyUp','value':'\ue00c'}]}])
        escape()
        wait("return document.activeElement===more;", 'ellipsis returns focus')
        c.script("testRow.focus();testRow.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));")
        assert c.script("return [...document.querySelectorAll('#directory-actions button:not([hidden])')].map(e=>e.id);")==menu
        click('site-info-action')
        wait("return document.getElementById('sites-editor').open && document.getElementById('site-detail').checkVisibility();",'informational site details')
        assert not c.script("return !!document.querySelector('#site-detail button');")
        click('sites-back')
        wait("return document.activeElement===testRow;",'details return focus')
        c.call('WebDriver:PerformActions',actions=[{'type':'key','id':'context','actions':[{'type':'keyDown','value':'\ue008'},{'type':'keyDown','value':'\ue03a'},{'type':'keyUp','value':'\ue03a'},{'type':'keyUp','value':'\ue008'}]}])
        wait("return document.getElementById('directory-actions').matches(':popover-open');",'Shift+F10')
        assert c.script("return [...document.querySelectorAll('#directory-actions button:not([hidden])')].map(e=>e.id);")==menu
        escape()
        wait("return document.activeElement===testRow;",'keyboard returns focus')
        c.call('WebDriver:SetWindowRect', width=720, height=1000)
        c.call('Marionette:SetContext',value='chrome');c.script('gBrowser.selectedBrowser.fullZoom=2;');c.call('Marionette:SetContext',value='content')
        c.script("more.scrollIntoView({block:'center'});more.focus();more.click();")
        wait("return document.getElementById('directory-actions').matches(':popover-open');",'narrow menu')
        assert c.script("const r=document.getElementById('directory-actions').getBoundingClientRect();return r.left>=0 && r.right<=innerWidth+1 && r.top>=0 && r.bottom<=innerHeight+1 && document.documentElement.scrollWidth<=innerWidth+1;")
        assert c.script("const pin=document.getElementById('pin-site'),r=document.createRange();r.selectNodeContents(pin);return r.getClientRects().length===1;"), 'ordinary menu labels fit one line at this width'
        shot('directory-actions-narrow')
        escape()
        c.call('Marionette:SetContext',value='chrome');c.script('gBrowser.selectedBrowser.fullZoom=1;');c.call('Marionette:SetContext',value='content')
        c.call('WebDriver:SetWindowRect', width=1440, height=1000)
        shot('directory-two-pending')
        # Both launch surfaces go through the browser adapter. Only open a local fixture.
        def open_local(selector):
            handles=set(c.call('WebDriver:GetWindowHandles'))
            # A refresh can replace a suggestion between separate WebDriver commands.
            # Dispatch once, on the same enabled element that was checked.
            wait_for(lambda:c.script("""
                const e=document.querySelector(arguments[0]);
                if (!e || e.disabled || !e.checkVisibility()) return false;
                e.click(); return true;
            """,selector),'enabled site launcher')
            opened=wait_for(lambda:next((h for h in c.call('WebDriver:GetWindowHandles') if h not in handles),None),'gated site tab')
            # The adapter first creates a blank tab. Wait for its gated navigation
            # before closing it or starting the next user action.
            wait_for(lambda:c.script("const done=arguments[0];browser.tabs.query({}).then(tabs=>done(tabs.some(t=>t.url?.startsWith('https://root.localhost/'))));",asynchronous=True),'local navigation dispatched')
            c.call('WebDriver:SwitchToWindow',handle=opened)
            c.call('WebDriver:CloseWindow')
            c.call('WebDriver:SwitchToWindow',handle=ui_handle)
            wait("return !document.getElementById('add-site').disabled;",'directory ready after launch')
        open_local('.site-row[title="root.localhost"]')
        fields({'sites-search':'root.localhost'})
        wait("return document.querySelector('#sites-search-results .directory-result')?.checkVisibility();",'search result')
        open_local('#sites-search-results .directory-result')
        pending_count(2)
        assert c.script("return document.getElementById('sites-search').value==='root.localhost';")
        fields({'sites-search':''})
        click('add-site')
        fields({'site-hostname':'archive.example'})
        click('keep-site-edit')
        wait("return document.getElementById('resume-destination-editor').checkVisibility();",'resume beside two changes')
        pending_count(2)
        c.call('WebDriver:Refresh')
        wait("return document.getElementById('resume-destination-editor').checkVisibility();",'saved unfinished edit and staged batch after reload')
        pending_count(2)
        shot('directory-resume-and-pending')
        if not independent:
            click('review-destination-draft')
            wait("return document.getElementById('resume-reviewed-edit').checkVisibility() && document.getElementById('submit-destination-draft').disabled;",'unfinished work cannot be implicitly submitted')
            click('continue-destination-editing')
        click('resume-destination-editor')
        wait("return document.getElementById('sites-editor').open && document.getElementById('site-hostname').value==='archive.example';",'resume exact unfinished site')
        c.script('document.getElementById("site-form").requestSubmit();')
        pending_count(3)
        click('sites-show-all')
        wait("""return document.querySelector('.site-row[title="root.localhost"]')?.checkVisibility();""", 'browse after staging three sites')
        open_local('.site-row[title="root.localhost"]')
        click('add-site')
        wait("return document.getElementById('sites-editor').open;", 'new edit after three staged sites')
        fields({'site-hostname':'unfinished.example'})
        click('keep-site-edit')
        wait("return document.getElementById('resume-destination-editor').checkVisibility();", 'unfinished edit beside three staged sites')
        pending_count(3)
        click('resume-destination-editor')
        wait("return document.getElementById('site-hostname').value==='unfinished.example' && !document.getElementById('cancel-site-draft').disabled;", 'resume fourth site separately')
        click('cancel-site-draft')
        pending_count(3)
        if independent:
            return confirm_independent_sites(c, state, before, wait_for, wait, click, fields, shot)
        # Historical runtimes used one preliminary batch review.
        click('review-destination-draft')
        wait("return document.getElementById('draft-review-workspace').checkVisibility();",'batch Review')
        assert set(c.script("return [...document.querySelectorAll('#destination-draft-items > li')].map(e=>e.dataset.destinationId);"))=={'host:quiet.example','host:workshop.example','host:archive.example'}
    elif baseline:
        assert after_stage == 'browse'
        wait('return !document.getElementById("review-destination-draft").disabled;', 'saved review action')
        click('review-destination-draft')
    else:
        assert after_stage == 'review', f'saved edits go straight to review, got {after_stage}'
    wait('return !document.getElementById("submit-destination-draft").disabled;', 'review ready')
    shot('review-parchment')
    click('submit-destination-draft')
    wait('return location.hash==="#vault" && !document.getElementById("vault-panel").hidden;', 'saved Vault proposal')
    wait('return document.getElementById("vault-phase").textContent === "Waiting";', 'verified waiting phase')
    location = c.script('return {section:document.body.dataset.section,settingsHidden:document.getElementById("settings").hidden};')
    assert location['section'] == ('settings' if baseline else 'sites')
    if not baseline:
        assert location['settingsHidden']
        assert c.script('return !document.getElementById("sites-nav-status").hidden && document.getElementById("settings-nav-status").hidden;')
    pending = state()['snapshot']['vaultState']['pendingProposal']
    assert state()['snapshot']['policy'] == before['policy']
    assert c.script('return document.getElementById("confirm-policy").disabled || document.getElementById("confirm-policy").hidden;')
    if directory_actions:
        expected = {'quiet.example', 'workshop.example', 'archive.example'}
        assert set(pending['candidatePolicy']['whitelist']) - set(before['policy']['whitelist']) == expected
        click('return-to-sites')
        wait("return document.getElementById('sites-review-pending').checkVisibility() && document.getElementById('sites-review-pending').textContent==='Waiting in Vault';",'waiting indicator')
        click('sites-review-pending')
    shot('vault-parchment')
    # Native frames check retained content and stable positions during idle ticks.
    measured = c.script('''const done=arguments[0],ids=['vault-heading','vault-destination-items','return-to-sites'],
      nodes=ids.map(id=>document.getElementById(id)),before=nodes.map(n=>n.getBoundingClientRect().toJSON()),
      samples=[];const end=performance.now()+2200;function frame(){samples.push(nodes.map(n=>n.getBoundingClientRect().toJSON()));
      if(performance.now()<end)requestAnimationFrame(frame);else done({frames:samples.length,
        retained:nodes.every((n,i)=>n===document.getElementById(ids[i])),
        maxMovement:Math.max(...samples.flatMap(s=>s.map((r,i)=>Math.max(Math.abs(r.x-before[i].x),Math.abs(r.y-before[i].y)))))});}requestAnimationFrame(frame);''', asynchronous=True)
    assert measured['retained']
    if not baseline:
        assert measured['maxMovement'] <= 1
        c.call('WebDriver:SetWindowRect', width=720, height=1000)
        c.call('Marionette:SetContext', value='chrome');c.script('gBrowser.selectedBrowser.fullZoom=2;');c.call('Marionette:SetContext', value='content')
        wait('return innerWidth < 500;', 'narrow viewport')
        assert c.script('return document.documentElement.scrollWidth<=innerWidth+1;'), 'no narrow horizontal overflow'
        shot('vault-narrow-parchment')
        c.call('Marionette:SetContext', value='chrome');c.script('gBrowser.selectedBrowser.fullZoom=1;');c.call('Marionette:SetContext', value='content')
        c.call('WebDriver:SetWindowRect', width=1440, height=1000)
        # Back and forward retain the owning section and the same saved proposal.
        c.script('history.back();')
        wait('return location.hash==="#sites";', 'back to sites')
        c.script('history.forward();')
        wait('return location.hash==="#vault" && document.body.dataset.section==="sites";', 'forward to site Vault')
        c.call('WebDriver:Refresh')
        wait('return location.hash==="#vault" && document.body.dataset.section==="sites" && !document.getElementById("vault-destination-review").hidden;', 'reload preserves site Vault')
    wait_for(lambda: time.time()*1000 >= pending['readyAt'], 'real Vault waiting period', 40)
    wait('return !document.getElementById("confirm-policy").disabled && !document.getElementById("confirm-policy").hidden;', 'explicit confirmation available')
    assert state()['snapshot']['policy'] == before['policy'], 'time alone grants nothing'
    if directory_actions:
        click('return-to-sites')
        wait("return document.getElementById('sites-review-pending').checkVisibility() && document.getElementById('sites-review-pending').textContent==='Ready to confirm';",'ready indicator')
        click('sites-review-pending')
    click('confirm-policy')
    wait_for(lambda: (s := state())['status'] == 'READY' and 'quiet.example' in s['snapshot']['policy']['whitelist'], 'acknowledged policy change')
    if directory_actions:
        assert set(state()['snapshot']['policy']['whitelist']) - set(before['policy']['whitelist']) == expected
    wait('return document.getElementById("vault-panel").hidden;', 'completed Vault')
    if not baseline:
        wait('return document.getElementById("vault-empty").textContent==="Access rules updated.";', 'accurate site completion')
    click('return-to-sites')
    wait('return document.body.dataset.section === "sites";', 'return to sites')
    if not baseline:
        click('show-settings')
        c.script('document.querySelector("[data-settings-panel=appearance-settings]").click();')
        fields({'atlas-theme': 'celestial'})
        c.script('document.getElementById("atlas-theme").dispatchEvent(new Event("change",{bubbles:true}));')
        shot('settings-celestial')
        click('show-sites'); wait('return !document.getElementById("add-site").disabled;', 'previous display save complete'); click('add-site')
        wait('return document.getElementById("sites-editor").open;', 'second site editor')
        shot('add-celestial')
        if foundation:
            fields({'site-hostname': 'https://second.example:8443/books?q=test#chapter'})
            assert c.script("return document.getElementById('site-hostname').value === 'second.example' && !document.getElementById('site-name').value;")
            click('keep-site-edit')
            wait("return !document.getElementById('sites-editor').open;", 'keep unfinished edit')
            click('add-site')
            wait("return document.getElementById('sites-editor').open && document.getElementById('site-hostname').value === 'second.example';", 'resume unfinished edit')
        else:
            fields({'site-name': 'Second site', 'site-hostname': 'second.example', 'site-category': 'Reading'})
        c.script('document.getElementById("site-form").requestSubmit();')
        if directory_actions:
            wait("return !document.getElementById('sites-editor').open && document.getElementById('sites-section').dataset.view==='browse' && document.getElementById('review-destination-draft').checkVisibility();",'second batch ready to review')
            click('review-destination-draft')
        wait('return !document.getElementById("submit-destination-draft").disabled;', 'second review')
        shot('review-celestial'); click('submit-destination-draft')
        wait('return location.hash==="#vault" && document.getElementById("vault-phase").textContent==="Waiting";', 'second Vault')
        shot('vault-celestial'); click('cancel-policy')
        wait_for(lambda: state()['snapshot']['vaultState']['pendingProposal'] is None, 'cancel without permission')
        assert 'second.example' not in state()['snapshot']['policy']['whitelist']
        # Timing changes remain within Settings, using the same Vault node.
        click('show-settings'); c.script('document.querySelector("[data-settings-panel=timing-settings]").click();')
        wait('return !document.getElementById("propose-settings").disabled;', 'timing editor ready')
        fields({'journey-hops': str(before['configuration']['journeyLimits']['maxHops'] + 1)})
        c.script('document.getElementById("settings-form").requestSubmit();')
        wait('return location.hash==="#vault" && document.body.dataset.section==="settings" && !document.getElementById("vault-panel").hidden;', 'settings Vault stays in Settings')
        assert c.script('return document.getElementById("sites-nav-status").hidden && !document.getElementById("settings-nav-status").hidden;')
        assert c.script('return document.querySelectorAll("#vault-section").length===1;')
        click('cancel-policy')
        wait_for(lambda: state()['snapshot']['vaultState']['pendingProposal'] is None, 'cancel timing change')
    return {'suite':'site-workflow','baseline':baseline,'afterStage':after_stage,'sitesInConfirmedBatch':3 if directory_actions else 1,'vaultLocation':location,
            'idle':measured,'waitedForRealDeadline':True,'explicitConfirmation':True,
            'candidateChecks':[] if baseline else ['narrow viewport','history back/forward','reload','both themes','cancellation','Settings context'],
            'normalProfileAccessed':False}



def confirm_independent_sites(c, state, before, wait_for, wait, click, fields, shot):
    """Continue after three acknowledged submissions and an abandoned fourth edit."""
    expected = {'quiet.example', 'workshop.example', 'archive.example'}
    submitted = state()['snapshot']['vaultState']['changes']
    assert len(submitted) == 3 and all(item['kind'] == 'SITE' for item in submitted)
    assert {host for item in submitted for host in item['after']['whitelist']} == expected
    assert len({item['id'] for item in submitted}) == 3
    assert all(item['readyAt'] == item['createdAt'] + before['configuration']['vaultTiming']['waitMs']
               for item in submitted)
    click('sites-review-pending')
    wait("""return location.hash==='#vault' && document.querySelector('#show-vault[aria-current=page]') &&
         document.querySelectorAll('.vault-row').length===3;""", 'first-class Vault')
    assert all(host in c.script("return document.querySelector('#vault-section').innerText;") for host in expected)
    shot('vault-parchment')
    # Resizes, history and reload cannot alter the submitted set or its deadlines.
    c.call('WebDriver:SetWindowRect', width=720, height=1000)
    c.call('Marionette:SetContext', value='chrome')
    c.script('gBrowser.selectedBrowser.fullZoom=2;')
    c.call('Marionette:SetContext', value='content')
    wait('return innerWidth < 500;', 'narrow viewport')
    assert c.script('return document.documentElement.scrollWidth<=innerWidth+1;')
    shot('vault-narrow-parchment')
    c.call('Marionette:SetContext', value='chrome')
    c.script('gBrowser.selectedBrowser.fullZoom=1;')
    c.call('Marionette:SetContext', value='content')
    c.call('WebDriver:SetWindowRect', width=1440, height=1000)
    c.script('history.back();')
    wait("return location.hash==='#sites' && document.querySelector('#sites-review-pending').checkVisibility();", 'back to Sites')
    c.script('history.forward();')
    wait("return location.hash==='#vault' && document.body.dataset.page==='vault';", 'forward to Vault')
    c.call('WebDriver:Refresh')
    wait("return document.body.dataset.page==='vault' && document.querySelectorAll('.vault-row').length===3;", 'reload Vault')
    assert state()['snapshot']['vaultState']['changes'] == submitted
    wait("""return document.querySelector('#confirm-sites:enabled')?.textContent==='Confirm all (3)' &&
         document.querySelectorAll('#ready-list .vault-row').length===3;""", 'three ready site changes', 45)
    # Measure away from the deliberate transition from Waiting to Ready.
    measured = c.script("""const done=arguments[0], selector='#ready-list .vault-row [data-action=confirm]';
      const nodes=Array.from(document.querySelectorAll(selector)),start=performance.now();
      const before=nodes.map(n=>n.getBoundingClientRect());let frames=0,maxMovement=0;
      function frame(){frames++;nodes.forEach((n,i)=>{const r=n.getBoundingClientRect();
        maxMovement=Math.max(maxMovement,Math.abs(r.x-before[i].x),Math.abs(r.y-before[i].y));});
        if(performance.now()-start<2200)requestAnimationFrame(frame);
        else done({frames,maxMovement,retained:nodes.every((n,i)=>n===document.querySelectorAll(selector)[i])});}
      requestAnimationFrame(frame);""", asynchronous=True)
    assert measured['retained'] and measured['maxMovement'] <= 1, measured
    assert state()['snapshot']['policy'] == before['policy'], 'time alone grants nothing'
    click('confirm-sites')
    wait("return document.querySelector('#vault-empty').checkVisibility();", 'confirmed all ready sites')
    after = state()['snapshot']
    assert set(after['policy']['whitelist']) - set(before['policy']['whitelist']) == expected
    assert after['policyRevision'] == before['policyRevision'] + 1
    wait("""return JSON.parse(localStorage.getItem('atlas-destinations-v1'))?.destinations
        .some(entry=>entry.label==='Quiet reading' && entry.category==='Reading');""", 'confirmed site details')
    click('show-settings')
    c.script('document.querySelector("[data-settings-panel=appearance-settings]").click();')
    fields({'atlas-theme':'celestial'})
    c.script('document.querySelector("#atlas-theme").dispatchEvent(new Event("change",{bubbles:true}));')
    shot('settings-celestial')
    click('show-sites')
    wait("return !!document.querySelector('#add-site:enabled');", 'next site available')
    click('add-site')
    wait("return document.activeElement.id==='site-hostname';", 'website focused')
    fields({'site-hostname':'https://second.example:8443/books?q=test#chapter'})
    assert c.script("""const n=document.querySelector('#site-hostname'), note=document.querySelector('#site-address-note');
      return n.value==='second.example' && !document.querySelector('#site-name').value &&
        note.checkVisibility() && note.textContent.includes(n.value) &&
        note.getBoundingClientRect().top>=n.getBoundingClientRect().bottom;""")
    shot('add-celestial')
    click('propose-site')
    wait("return !document.querySelector('#sites-editor').open && document.querySelector('#sites-review-pending').checkVisibility();", 'direct addition')
    click('sites-review-pending')
    wait("return document.querySelector('#waiting-list [data-action=cancel]')?.checkVisibility();", 'cancel waiting site')
    shot('vault-celestial')
    c.script("document.querySelector('#waiting-list [data-action=cancel]').click();")
    wait_for(lambda: not state()['snapshot']['vaultState']['changes'], 'cancel without permission')
    assert state()['snapshot']['policy'] == after['policy']
    click('show-settings')
    c.script('document.querySelector("[data-settings-panel=timing-settings]").click();')
    fields({'access-wait':'23'})
    wait("return document.querySelector('#propose-settings:enabled')?.checkVisibility();", 'timing edit')
    click('propose-settings')
    wait("return document.querySelector('#settings-vault').checkVisibility();", 'timing acknowledged in Settings')
    click('settings-vault')
    wait("""return document.body.dataset.page==='vault' && document.querySelectorAll('#vault-section').length===1
      && document.querySelector('#waiting-list [data-action=cancel]')?.checkVisibility();""", 'one shared Vault')
    c.script("document.querySelector('#waiting-list [data-action=cancel]').click();")
    wait_for(lambda: not state()['snapshot']['vaultState']['changes'], 'cancel timing change')
    assert state()['snapshot']['configuration'] == before['configuration']
    return {'suite':'site-workflow', 'baseline':False, 'sitesInConfirmedBatch':3, 'vaultLocation':'vault',
            'idle':measured, 'waitedForRealDeadline':True, 'explicitConfirmation':True,
            'candidateChecks':['narrow viewport','history back/forward','reload','two themes',
                               'site and settings cancellation','direct independent additions'],
            'normalProfileAccessed':False}
