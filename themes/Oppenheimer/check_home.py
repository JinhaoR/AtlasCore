"""Check the real packaged orbital Home in an offline, disposable desktop Firefox."""
import argparse
import base64
import io
import math
import tempfile
import time
from pathlib import Path

from PIL import Image
from compass.native_preview import ROOT, PINS, firefox_home, native, verify_pin_launch


def select_theme(client, name):
    client.script("""
        document.querySelector('#show-settings').click();
        document.querySelector('[data-settings-panel=appearance-settings]').click();
        const theme = document.querySelector('#atlas-theme');
        theme.value = arguments[0];
        theme.dispatchEvent(new Event('change', {bubbles:true}));
    """, name)
    native.wait_for(lambda: client.script('return document.documentElement.dataset.theme') == name, name)
    if name == 'oppenheimer':
        client.script("""const details = document.querySelector('#animation-options');
            if (details && !details.open) details.querySelector('summary').click();""")


def seed_fixture_icons(c):
    """Use Atlas glyphs as cached favicons in the offline screenshot profile."""
    marks = {**PINS, "arxiv.org": "atom", "nature.com": "leaf", "notion.so": "book"}
    assert c.script("""
        const [marks, done]=arguments;
        (async()=>{
          const cache=await caches.open('atlas-website-icons-v1');
          for (const [host,name] of Object.entries(marks)) {
            const glyph=document.getElementById('icon-'+name);
            const ink=['#b2c7dc','#d3ac89','#e3ded2'][Object.keys(marks).indexOf(host)%3];
            const art='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="'+
              ink+'" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+glyph.innerHTML+'</svg>';
            const blob=new Blob([art],{type:'image/svg+xml'});
            await cache.put('https://atlas-assets.invalid/icons/'+host,new Response(blob,{headers:{
              'Content-Type':blob.type,'Content-Length':String(blob.size),'x-atlas-created':String(Date.now())}}));
          }
        })().then(()=>done(true),()=>done(false));
    """, marks, asynchronous=True)
    c.call("WebDriver:Refresh")


def grid(c, count, columns):
    state = c.script("""
        const grid=document.querySelector('#pinned-primary'), pins=[...grid.children];
        const box=grid.getBoundingClientRect();
        const title=document.querySelector('.home-intro h1').getBoundingClientRect();
        const search=document.querySelector('#search-form .search-field').getBoundingClientRect();
        return {titleOffset:(title.left+title.right-search.left-search.right)/2,
          above:title.bottom < search.top, count:pins.length, cols:getComputedStyle(grid).gridTemplateColumns.split(' ').length,
          dividers:pins.some(p=>['::before','::after'].some(pseudo=>
            !['none','normal'].includes(getComputedStyle(p,pseudo).content))),
          visible:pins.filter(p=>{const r=p.getBoundingClientRect();return r.top>=box.top-.5 && r.bottom<=box.bottom+.5}).length,
          height:grid.clientHeight, overflow:grid.scrollHeight>grid.clientHeight,
          width:innerWidth, heightOfPage:innerHeight, pageWide:document.documentElement.scrollWidth>innerWidth};
    """)
    assert state['above'] and abs(state['titleOffset']) < 1, state
    assert (state['count'], state['cols'], state['visible']) == (count, columns, min(6, count)), state
    assert state['overflow'] == (count > 6) and not state['pageWide'] and not state['dividers'], state
    return state


def check_pin_paint(c):
    """The orbital grid stays borderless, including while a pin is pressed."""
    selector = '#pinned-primary .compass-pin:enabled'
    center = c.script("""const r=document.querySelector(arguments[0]).getBoundingClientRect();
        return {type:'pointerMove', x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)};""", selector)
    away = {"type": "pointerMove", "x": 4, "y": 4}

    def pointer(*actions):
        c.call("WebDriver:PerformActions", actions=[{"id": "orbital-pin", "type": "pointer", "actions": actions}])

    def paint(hover, pressed):
        state = c.script("""
            const pin=document.querySelector(arguments[0]), css=getComputedStyle(pin);
            const swatch=document.createElement('span').style;
            swatch.color=css.getPropertyValue('--orbital-pin-hover');
            return {hover:pin.matches(':hover'), pressed:pin.matches(':active'),
                border:css.borderColor, width:css.borderWidth, style:css.borderStyle, ink:css.color,
                fill:css.backgroundColor, hoverFill:swatch.color};
        """, selector)
        assert (state['hover'], state['pressed']) == (hover, pressed), state
        assert (state['style'], state['width'], state['border']) == ('none', '0px', state['ink']), state
        assert state['fill'] == (state['hoverFill'] if hover else 'rgba(0, 0, 0, 0)'), state
        return state['border'], state['fill']

    pointer(away)
    rest = paint(False, False)
    pointer(center)
    hover = paint(True, False)
    pointer({"type": "pointerDown", "button": 0})
    try:
        pressed = paint(True, True)
    finally:
        pointer(away, {"type": "pointerUp", "button": 0})
    print(f"Orbital pin border and background at rest {rest}, hover {hover}, pressed {pressed}", flush=True)


def screenshot_to(c, path, full=False):
    path.write_bytes(base64.b64decode(c.call("WebDriver:TakeScreenshot", full=full)))


def zoom(c, scale):
    c.call("Marionette:SetContext", value="chrome")
    c.script("ZoomManager.setZoomForBrowser(gBrowser.selectedBrowser,arguments[0]);", scale)
    c.call("Marionette:SetContext", value="content")


def check(addon, screenshot, still=None, fallback=False):
    with tempfile.TemporaryDirectory(prefix="atlas-orbital-home-") as directory:
        prefs = {"ui.prefersReducedMotion": 0, "webgl.disabled": fallback, "layout.css.devPixelsPerPx": "1.0"}
        with firefox_home(Path(directory), addon.resolve(), True, prefs) as (c, version, _):
            c.call("WebDriver:SetWindowRect", width=1500, height=1030)
            if screenshot:
                seed_fixture_icons(c)
            select_theme(c, "oppenheimer")
            assert c.script("const f=document.querySelector('#orbital-settings');return f.checkVisibility() && "
                            "[...f.elements.count.options].map(o=>o.value).join(',')==='25000,50000,100000';")
            c.script("document.querySelector('#show-home').click();")
            canvas = "#orbital-center canvas"
            if fallback:
                native.wait_for(lambda: c.script("return !!document.querySelector('#orbital-center[data-fallback]')"),
                                "confirmed WebGL fallback")
                exists = c.script(r"""
                    const done=arguments[0], e=document.querySelector('#orbital-center'), img=new Image();
                    img.src=getComputedStyle(e).backgroundImage.match(/url\("(.*)"\)/)[1];
                    img.decode().then(()=>done(e.checkVisibility() && img.naturalWidth===600),()=>done(false));
                """, asynchronous=True)
                assert exists and not c.script("return !!document.querySelector(arguments[0]);", canvas)
                print("Verified packaged still and shortcuts with WebGL disabled.", flush=True)
                verify_pin_launch(c)
                return
            native.wait_for(lambda: c.script("return !!document.querySelector(arguments[0]);", canvas),
                            "live WebGL orbital on Home", 45)
            # Observe the shader clock in this disposable profile, including when Home is hidden.
            c.script("""
                const gl=document.querySelector(arguments[0]).getContext('webgl2'), use=gl.useProgram;
                gl.useProgram=function(program) {
                    use.call(this,program);
                    if (gl.getUniformLocation(program,'zoom')) {
                      const time=gl.getUniformLocation(program,'time');
                      const camera=gl.getUniformLocation(program,'camera');
                      window.orbitalTime=()=>gl.getUniform(program,time);
                      window.orbitalCamera=()=>Array.from(gl.getUniform(program,camera));
                      delete gl.useProgram;
                    }
                };
            """, canvas)
            native.wait_for(lambda: c.script("""
                const plate=document.querySelector('#plate[data-drawn]');
                return plate?.checkVisibility() && plate.inert && plate.tabIndex<0 &&
                  getComputedStyle(plate).pointerEvents==='none' && !document.querySelector('#tracks') &&
                  !!window.orbitalCamera;
            """), "inert Home grid and live camera")
            wide=grid(c, 6, 3)
            assert c.script("return document.scrollingElement.scrollHeight<=innerHeight+1;"), "desktop Home fits"
            assert c.script("""
                const search=document.querySelector('#destination-search');
                search.focus();search.value='github';search.dispatchEvent(new Event('input'));
                const result=document.querySelector('#search-results [role=option]');
                const open=result?.checkVisibility() && result.textContent.includes('GitHub');
                search.value='';search.dispatchEvent(new Event('input'));search.blur();
                return open;
            """), "shared Home search opens above the grid"
            assert c.script("""
                const pins=[...document.querySelectorAll('.compass-pin:enabled')];
                return pins.length===6 && !document.querySelector('#pin-compass').checkVisibility() && pins.every(p=>{
                    const r=p.getBoundingClientRect();
                    return p.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
                });
            """), "six reachable shortcuts"
            check_pin_paint(c)
            element = c.call("WebDriver:FindElement", using="css selector", value=canvas)
            element_id = element["element-6066-11e4-a52e-4f735466cecf"]

            def frame():
                data = c.call("WebDriver:TakeScreenshot", id=element_id, full=False)
                with Image.open(io.BytesIO(base64.b64decode(data))) as image:
                    w,h = image.size
                    return image.crop((w//4,h//4,3*w//4,3*h//4)).tobytes()

            def key(k):
                c.call("WebDriver:PerformActions", actions=[{"id":"orbital-keys", "type":"key", "actions":[
                    {"type":"keyDown","value":k},{"type":"keyUp","value":k}]}])

            def pose():
                return c.script("return [window.orbitalTime(),...window.orbitalCamera()]")

            start, yaw, pitch = pose()
            assert frame() != frame(), "particles should move"
            end, rotated, tilted = pose()
            delta = math.remainder(rotated-yaw, math.tau)
            assert end > start and abs(delta/(end-start)-math.tau/36) < .0001, "36-second idle turn"
            for t, angle in [(start, pitch), (end, tilted)]:
                assert abs(angle - (.52 + math.radians(5)*math.sin(math.tau*t/32))) < 1e-5, "idle tilt"
            x,y = c.script("const r=document.querySelector(arguments[0]).getBoundingClientRect();"
                           "return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)];", canvas)
            c.call("WebDriver:PerformActions", actions=[{"type":"pointer","id":"turn","actions":[
                {"type":"pointerMove","x":x,"y":y},{"type":"pointerDown","button":0}]}])
            try:
                start, yaw, pitch = pose()
                time.sleep(.25)
                end, held, elevation = pose()
                assert end > start and (held, elevation) == (yaw, pitch), "drag owns both axes while particles move"
            finally:
                c.call("WebDriver:PerformActions", actions=[{"type":"pointer","id":"turn","actions":[
                    {"type":"pointerUp","button":0}]}])
            native.wait_for(lambda: math.remainder(pose()[1]-held, math.tau) > 0, "idle turn resumes on release")

            c.script("document.querySelector(arguments[0]).focus();", canvas)
            key(" ")
            original = frame()
            assert original == frame(), "Space should hold the frame"
            c.call("WebDriver:PerformActions", actions=[{"type":"pointer","id":"turn","actions":[
                {"type":"pointerMove","x":x,"y":y},{"type":"pointerDown","button":0},
                {"type":"pointerMove","x":x+65,"y":y+38,"duration":250},{"type":"pointerUp","button":0}]}])
            assert original != frame(), "horizontal and vertical drag should rotate the field"
            key("\ue011")  # Home
            reset = frame()
            key("\ue014")  # ArrowRight
            assert reset != frame(), "camera turn"
            key("\ue011")
            assert reset == frame(), "repeatable reset"
            for _ in range(12):
                key("\ue013")  # Up beyond the old north pole stop.
            assert abs(pose()[2] - (.52 + 12*.12)) < 1e-5, "unrestricted keyboard rotation"
            key("\ue011")
            key(" ")
            c.script("document.querySelector(arguments[0]).blur();", canvas)
            native.wait_for(lambda: c.script("return window.orbitalTime?.()>0;"), "live simulation clock")
            c.script("""
                window.hiddenClocks=[];
                document.addEventListener('visibilitychange',()=>window.hiddenClocks.push(
                    [document.hidden,window.orbitalTime()]));
            """)
            home_tab=c.call("WebDriver:GetWindowHandle")
            other=c.call("WebDriver:NewWindow", type="tab")["handle"]
            c.call("WebDriver:SwitchToWindow", handle=other)
            time.sleep(.5)
            c.call("WebDriver:CloseWindow")
            c.call("WebDriver:SwitchToWindow", handle=home_tab)
            assert c.script("""
                const events=window.hiddenClocks, i=events.findIndex(([hidden])=>hidden);
                return i>=0 && events[i+1]?.[0]===false && events[i][1]===events[i+1][1];
            """), "background tab preserves the simulation clock"
            c.script("document.querySelector('#show-sites').click();")
            stopped=c.script("return window.orbitalTime();")
            time.sleep(.35)
            assert stopped == c.script("return window.orbitalTime();"), "field suspended away from Home"
            c.script("document.querySelector('#show-home').click();")
            if screenshot or still:
                # Pause the real default loop on Six petals without changing its speed or settings.
                native.wait_for(lambda: c.script("return window.orbitalTime()%42>=28 && window.orbitalTime()%42<32;"),
                                "six-petal hold", 150)
                c.script("document.querySelector(arguments[0]).focus();", canvas)
                key(" ")
                c.script("document.activeElement.blur();")
                if screenshot:
                    screenshot_to(c, screenshot)
                if still:
                    data=c.script("""
                        const live=document.querySelector(arguments[0]), copy=document.createElement('canvas');
                        live.dispatchEvent(new KeyboardEvent('keydown',{key:'Home'}));
                        copy.width=copy.height=600;
                        copy.getContext('2d').drawImage(live,0,0,600,600);
                        return copy.toDataURL().split(',')[1];
                    """, canvas)
                    with Image.open(io.BytesIO(base64.b64decode(data))) as image:
                        lo, hi=image.getextrema()[3]
                        assert lo == 0 and hi > 170, "transparent sky and luminous peaks"
                        image.save(still, format='WEBP', quality=94, method=5)

            c.call("WebDriver:SetWindowRect", width=1280, height=720)
            laptop=grid(c, 6, 3)
            assert c.script("""
                const r=document.querySelector('#orbital-center').getBoundingClientRect();
                return r.left>=document.querySelector('#destinations').getBoundingClientRect().right &&
                  r.top>=0 && r.bottom<=innerHeight && document.scrollingElement.scrollHeight<=innerHeight+1;
            """), "complete orbital beside controls at laptop height"
            if screenshot:
                screenshot_to(c, screenshot.with_stem(screenshot.stem+'-laptop'))
            c.call("WebDriver:SetWindowRect", width=540, height=960)
            zoom(c, 1.4)
            native.wait_for(lambda: c.script("return innerWidth<=420;"), "narrow zoomed viewport")
            narrow=grid(c, 6, 2)
            assert c.script("""
                const r=document.querySelector('#orbital-center').getBoundingClientRect();
                return r.width>0 && r.top>=document.querySelector('#pinned-section').getBoundingClientRect().bottom &&
                  document.scrollingElement.scrollHeight>innerHeight;
            """), "shortcuts before orbital with document scrolling"
            if screenshot:
                screenshot_to(c, screenshot.with_stem(screenshot.stem+'-narrow'), full=True)
            zoom(c, 1)
            c.call("WebDriver:SetWindowRect", width=1500, height=1030)
            extras=['arxiv.org','nature.com','notion.so']
            def pin(host, enabled):
                reply=c.message({'kind':'PIN_SET','id':'service:'+host,'pinned':enabled,'hosts':[host]})
                assert reply.get('type')=='SAVED', reply.get('type')
            for host in extras:
                pin(host, True)
            native.wait_for(lambda: c.script("return document.querySelectorAll('#pinned-primary button').length===9;"),
                            "saved extra pins")
            assert wide['height']==grid(c, 9, 3)['height']
            x,y=c.script("const r=document.querySelector('#pinned-primary').getBoundingClientRect();"
                         "return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)];")
            c.call("WebDriver:PerformActions", actions=[{"id":"pin-wheel","type":"wheel","actions":[
                {"type":"scroll","x":x,"y":y,"deltaX":0,"deltaY":180,"duration":120}]}])
            native.wait_for(lambda: c.script("return document.querySelector('#pinned-primary').scrollTop>0 && scrollY===0;"),
                            "wheel scroll stays in pins")
            c.script("document.querySelector('#pinned-primary').scrollTop=0;")
            c.script("document.querySelector('#pinned-primary').children[5].focus();")
            key("\ue004")  # Tab into the third row of the native scroll area.
            native.wait_for(lambda: c.script("""
                const g=document.querySelector('#pinned-primary'), p=document.activeElement, r=p.getBoundingClientRect();
                return p===g.children[6] && p.matches(':focus-visible') && g.scrollTop>0 && scrollY===0 &&
                  r.bottom<=g.getBoundingClientRect().bottom+1;
            """), "keyboard reaches offscreen pin without moving the page")
            if screenshot:
                screenshot_to(c, screenshot.with_stem(screenshot.stem+'-overflow'))
            c.script("document.querySelector('[data-destination-id=\"service:notion.so\"]').focus();")
            key("\ue007")  # Enter opens the existing multi-page chooser.
            assert c.script("return document.querySelector('#pin-chooser').matches(':popover-open') && "
                            "document.querySelectorAll('#pin-chooser-pages button').length===3;")
            key("\ue00c")  # Escape restores the scrolled trigger.
            assert c.script("return document.activeElement.dataset.destinationId==='service:notion.so';")
            for host in extras:
                pin(host, False)
            verify_pin_launch(c)
            select_theme(c, "oppenheimer")
            c.script("const f=document.querySelector('#orbital-settings');f.elements.count.value='25000';"
                     "f.elements.hold.value='2.75';f.elements.morph.value='0.8';f.elements.cool.value='#7795bb';f.requestSubmit();")
            c.call("WebDriver:Refresh")
            select_theme(c, "oppenheimer")
            assert c.script("const e=document.querySelector('#orbital-settings').elements;return "
                            "e.count.value==='25000' && e.hold.value==='2.75' && e.morph.value==='0.8' && e.cool.value==='#7795bb';")
            c.call("Marionette:SetContext", value="chrome")
            c.script("Services.prefs.setIntPref('ui.prefersReducedMotion',1);")
            c.call("Marionette:SetContext", value="content")
            c.script("document.querySelector('#show-home').click();")
            native.wait_for(lambda: c.script("return !!document.querySelector(arguments[0]) && "
                "matchMedia('(prefers-reduced-motion: reduce)').matches;", canvas), "reduced motion")
            element_id = c.call("WebDriver:FindElement", using="css selector", value=canvas)["element-6066-11e4-a52e-4f735466cecf"]
            assert frame() == frame(), "reduced motion should show a stationary orbital"
            for name in ("parchment","celestial"):
                select_theme(c, name)
                c.script("document.querySelector('#show-home').click();")
                assert c.script("""return document.querySelector('#pin-compass').checkVisibility() &&
                    [...document.querySelectorAll('.home-exposure')].every(el=>!el.checkVisibility()) &&
                    !document.querySelector('#orbital-center').checkVisibility() &&
                    getComputedStyle(document.querySelector('.compass-pin')).position==='absolute' &&
                    document.querySelectorAll('.compass-pin').length===6;""")
            select_theme(c, 'oppenheimer')
            c.script("document.querySelector('#show-home').click();")
            for host in PINS:
                pin(host, False)
            native.wait_for(lambda: c.script("return document.querySelector('#pinned-empty').checkVisibility();"), "shared empty state")
            grid(c, 0, 3)
            assert c.script("return document.querySelector(arguments[0]).checkVisibility();", canvas)
            print(f"Firefox {version}: layout, empty/six/nine pins, keyboard overflow, gated launch, camera, motion and theme checks passed. "
                  f"Viewports: {[(v['width'],v['heightOfPage']) for v in (wide,laptop,narrow)]}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--addon", type=Path, default=ROOT/"extension/dist")
    parser.add_argument("--screenshot", type=Path)
    parser.add_argument("--still", type=Path, help="Export the live paused field on transparency for the WebGL fallback")
    args = parser.parse_args()
    check(args.addon, args.screenshot, args.still)
    check(args.addon, None, fallback=True)
