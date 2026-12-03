"""Native zoom/rotation overflow and matched frame samples in a disposable profile."""
import math
import statistics
import time


def measure_cost(c,h,shot):
    from firefox_compass_frames import verify as measure
    c.script("document.documentElement.dataset.theme='parchment';")
    c.call('Marionette:SetContext',value='chrome')
    c.script('ZoomManager.setZoomForBrowser(gBrowser.selectedBrowser,1.4);')
    c.call('Marionette:SetContext',value='content')
    data=measure(c,h,shot,size=(2560,1440))
    return {'zoom':1.4,'window':[2560,1440],**data}


def verify(c, h, shot, pins, baseline=False):
    def js(source, *args): return c.script(source, *args)
    def zoom(value):
        c.call('Marionette:SetContext', value='chrome')
        c.script('ZoomManager.setZoomForBrowser(gBrowser.selectedBrowser,arguments[0]);', value)
        c.call('Marionette:SetContext', value='content')
    def geometry():
        return js('''const main=document.querySelector('main'),root=document.documentElement,
          r=document.querySelector('.compass-composition').getBoundingClientRect();
          return {viewport:[innerWidth,innerHeight],mainOverflow:getComputedStyle(main).overflowY,main:[main.clientHeight,main.scrollHeight,main.scrollTop],
          document:[root.clientHeight,root.scrollHeight,scrollY],width:[root.clientWidth,root.scrollWidth],
          compass:[r.x,r.y,r.width,r.height]};''')
    def sweep():
        return c.script('''const done=arguments[0],node=document.querySelector('.compass-composition'),main=document.querySelector('main'),root=document.documentElement,rows=[];
          let angle=0;function frame(){node.style.setProperty('--wheel-angle',angle+'deg');requestAnimationFrame(()=>{
          rows.push({angle,mainHeight:main.scrollHeight,documentHeight:root.scrollHeight,mainTop:main.scrollTop,documentTop:scrollY,width:root.scrollWidth});
          angle+=15;if(angle<360)frame();else{node.style.setProperty('--wheel-angle','0deg');done(rows);}});}frame();''', asynchronous=True)
    pins(8)
    before=c.message({'kind':'GET_VIEW'})['view']['controller']['snapshot']
    results=[]
    for theme in ['parchment','celestial']:
        js("document.documentElement.dataset.theme=arguments[0];",theme)
        for width,height,scale in [(2560,1440,1.4),(1920,1080,1),(1752,1202,1),(2200,1500,1.5),(1752,1202,1.25),(1488,1143,1.5),(1488,1143,2),(540,1000,1)]:
            c.call('WebDriver:SetWindowRect',width=width,height=height);zoom(scale)
            js("document.querySelector('main').scrollTop=0;window.scrollTo(0,0);")
            time.sleep(.2)
            start=geometry();rows=sweep()
            result={'theme':theme,'zoom':scale,'initial':start,'sweep':rows}
            results.append(result)
            print(theme,scale,start['viewport'],'height ranges',
                  [min(r['mainHeight'] for r in rows),max(r['mainHeight'] for r in rows)],
                  [min(r['documentHeight'] for r in rows),max(r['documentHeight'] for r in rows)],flush=True)
            if not baseline:
                if start['mainOverflow'] in ['auto','scroll']:
                    assert max(r['mainHeight'] for r in rows)-min(r['mainHeight'] for r in rows)<=1,result
                assert max(r['documentHeight'] for r in rows)-min(r['documentHeight'] for r in rows)<=1,result
                assert max(r['width'] for r in rows)<=start['width'][0]+1,result
                if start['viewport'][0]>=1200 and start['viewport'][1]>=800:
                    assert start['document'][0]==start['document'][1],result
                    if start['mainOverflow'] in ['auto','scroll']: assert start['main'][0]==start['main'][1],result
            if scale==1.4: shot(theme+'-140-percent')
    # Real pointer input; sample frame intervals and scroll positions together.
    c.call('WebDriver:SetWindowRect',width=2200,height=1500);zoom(1.5)
    js("document.documentElement.dataset.theme='parchment';document.querySelector('main').scrollTop=0;window.scrollTo(0,0);")
    h.wait_for(lambda:js('return !document.getElementById("compass-handle").disabled;'),'draggable compass')
    runs=[]
    for repeat in range(3):
        js("document.getElementById('compass-handle').blur();document.querySelector('main').scrollTop=20;window.scrollTo(0,20);")
        time.sleep(.2)
        x,y,r=js('const b=document.getElementById("compass-handle").getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2,b.width*.3];')
        js('''window.__scrollFrames=[];window.__scrollEvents=0;window.__measureScroll=true;let last;
          window.__observeScroll=()=>window.__scrollEvents++;document.addEventListener('scroll',window.__observeScroll,true);
          const main=document.querySelector('main');function frame(t){if(last)window.__scrollFrames.push([t-last,main.scrollTop,scrollY,main.scrollHeight]);last=t;if(window.__measureScroll)requestAnimationFrame(frame);}requestAnimationFrame(frame);''')
        def move(angle,duration): return {'type':'pointerMove','origin':'viewport','x':round(x+r*math.cos(angle)),'y':round(y+r*math.sin(angle)),'duration':duration}
        actions=[move(0,0),{'type':'pointerDown','button':0}]
        actions += [move(i*math.pi/12,24) for i in range(1,49)]
        actions.append({'type':'pointerUp','button':0})
        c.call('WebDriver:PerformActions',actions=[{'type':'pointer','id':'scroll-spin','parameters':{'pointerType':'mouse'},'actions':actions}])
        time.sleep(1)
        data=js('window.__measureScroll=false;document.removeEventListener("scroll",window.__observeScroll,true);return {frames:window.__scrollFrames,scrollEvents:window.__scrollEvents,angle:document.querySelector(".compass-composition").style.getPropertyValue("--wheel-angle")};')
        frames=data.pop('frames');times=sorted(row[0] for row in frames)
        data.update(samples=len(times),medianMs=statistics.median(times),p95Ms=times[int(len(times)*.95)],
                    mainScrollRange=[min(row[1] for row in frames),max(row[1] for row in frames)],
                    documentScrollRange=[min(row[2] for row in frames),max(row[2] for row in frames)],
                    mainHeightRange=[min(row[3] for row in frames),max(row[3] for row in frames)])
        runs.append(data)
        if not baseline: assert data['scrollEvents']==0,data
        shot('compass-spin-'+str(repeat));time.sleep(4.1)
    # Preserve upright pin centers and unobstructed hit targets at multiple angles.
    c.call('WebDriver:SetWindowRect',width=2560,height=1440);zoom(1.4)
    for degrees in [0,45,90,225,315]:
        geometry_check=js('''const a=arguments[0]*Math.PI/180,composition=document.querySelector('.compass-composition');
          composition.style.setProperty('--wheel-angle',arguments[0]+'deg');const r=composition.getBoundingClientRect(),scale=r.width/360;
          return [...document.querySelectorAll('.compass-pin')].every(n=>{const b=n.getBoundingClientRect(),x=parseFloat(n.style.getPropertyValue('--pin-x')),y=parseFloat(n.style.getPropertyValue('--pin-y'));
            const expectedX=r.x+r.width/2+(x*Math.cos(a)-y*Math.sin(a))*scale,expectedY=r.y+r.height/2+(x*Math.sin(a)+y*Math.cos(a))*scale;
            return Math.abs(b.x+b.width/2-expectedX)<1&&Math.abs(b.y+b.height/2-expectedY)<1&&Math.abs(b.width-56*scale)<1&&Math.abs(b.height-56*scale)<1&&document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('.compass-pin')===n;});''',degrees)
        if not baseline: assert geometry_check, degrees
    js("document.querySelector('.compass-composition').style.setProperty('--wheel-angle','0deg');")
    # Test keyboard focus and a maximum-length tooltip.
    c.call('WebDriver:PerformActions',actions=[{'type':'key','id':'focus-pin','actions':[{'type':'keyDown','value':'\ue004'},{'type':'keyUp','value':'\ue004'}]}])
    js("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));const n=document.querySelector('.compass-pin');n.focus({preventScroll:true});window.__oldPinLabel=n.querySelector('.pin-label').textContent;n.querySelector('.pin-label').textContent='Long destination name '.repeat(5).slice(0,100);")
    label=js("const n=document.activeElement,l=n.querySelector('.pin-label');return {visible:getComputedStyle(l).visibility,focusVisible:n.matches(':focus-visible'),outline:getComputedStyle(n).outlineStyle};")
    assert label['visible']=='visible' and label['focusVisible'] and label['outline']!='none',label
    shot('keyboard-label')
    js("const n=document.activeElement;n.querySelector('.pin-label').textContent=window.__oldPinLabel;n.blur();delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));")
    # Short/narrow windows still scroll normally to reach every labelled pin.
    c.call('WebDriver:SetWindowRect',width=540,height=650);zoom(1)
    js("document.getElementById('main-content').focus({preventScroll:true});window.scrollTo(0,0);")
    c.call('WebDriver:PerformActions',actions=[{'type':'key','id':'page-scroll','actions':[{'type':'keyDown','value':'\ue00f'},{'type':'keyUp','value':'\ue00f'}]}])
    h.wait_for(lambda:js('return scrollY>0;'),'ordinary narrow document scrolling')
    narrow=geometry();shot('narrow-document-scroll')
    from firefox_theme_prototypes import verify_compass_feedback
    feedback={}
    c.call('WebDriver:SetWindowRect',width=1752,height=1202);zoom(1)
    for theme in ['parchment','celestial']:
        js("document.documentElement.dataset.theme=arguments[0];window.scrollTo(0,0);document.querySelector('main').scrollTop=0;",theme)
        feedback[theme]=verify_compass_feedback(c,h,shot,theme)
    # Actual flow content must be reachable, even when it exceeds a desktop page.
    expanded=None
    if not baseline:
        js("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));const n=document.getElementById('feedback');window.__oldFeedback=[n.hidden,n.textContent];n.hidden=false;n.textContent='Synthetic long notice for scroll accessibility. '.repeat(100);")
        expanded=geometry()
        assert expanded['document'][1]>expanded['document'][0],expanded
        js("window.scrollTo(0,document.documentElement.scrollHeight);")
        h.wait_for(lambda:js("return document.getElementById('pinned-section').getBoundingClientRect().bottom<=innerHeight;"),'last controls remain reachable below a long notice')
        js("const n=document.getElementById('feedback');[n.hidden,n.textContent]=window.__oldFeedback;delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));window.scrollTo(0,0);")
    # The Home rule must not change the other workspaces' scroll ownership.
    ownership={}
    for section in ['settings','sites','home']:
        js("document.getElementById('show-'+arguments[0]).click();",section)
        h.wait_for(lambda:js('return document.body.dataset.section===arguments[0];',section),'workspace '+section)
        ownership[section]=js("return getComputedStyle(document.querySelector('main')).overflowY;")
    if not baseline: assert ownership=={'settings':'auto','sites':'auto','home':'clip'},ownership
    after=c.message({'kind':'GET_VIEW'})['view']['controller']['snapshot']
    for key in ['policy','policyRevision','configuration','configurationRevision']:assert before[key]==after[key],key
    return {'baseline':baseline,'viewports':results,'pointerRuns':runs,'keyboardLabel':label,'narrowDocumentScroll':narrow,'feedback':feedback,'expandedNotice':expanded,'scrollOwnership':ownership,
            'authorityUnchanged':True,'note':'Headless Firefox with actual zoom and pointer input. Geometry sampling adds work; frame times are not a hardware GPU benchmark.'}
