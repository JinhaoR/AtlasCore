"""Mount the Parchment specimens in a temporary copy of Atlas and capture native Home."""
import argparse
import base64
from contextlib import contextmanager
import importlib.util
import io
import json
import math
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
from xml.etree import ElementTree as ET

from compass import ORIGINAL, mount_pair
from generate import HERE, save_svg


ROOT = HERE.parents[2]
STUDY_CSS = """
:root[data-theme="parchment"] {
  --page-home-compact-background: var(--page-workspace-background);
  --page-workspace-background: var(--page-background);
  --page-home-background: url("themes/parchment/corner.svg") left top / contain no-repeat, var(--page-background);
  --compass-decoration: url("themes/parchment/bearings.svg");
  --compass-artwork: url("themes/parchment/study-rose.svg");
}
@media (max-width: 1000px) {
  :root[data-theme="parchment"] { --compass-decoration: none; }
}
"""
PINS = ["webmail.kth.se","chatgpt.com","github.com","overleaf.com","scholar.google.com","mail.google.com"]
SIZES = [(1920,1080),(2560,1440),(2160,1350)]


def stage(addon, generated, previous_pair=None):
    shutil.copytree(ROOT/"extension/dist",addon)
    themes = addon/"ui/themes"
    shutil.copyfile(ORIGINAL, themes/"parchment/rose.svg")
    for name in ("corner.svg","bearings.svg"):
        shutil.copyfile(generated/name,themes/"parchment"/name)
    rose = ET.parse(themes/"parchment/rose.svg").getroot()
    mount_pair(rose,ET.parse(generated/"compass-pair.svg").getroot())
    save_svg(themes/"parchment/study-rose.svg",rose)
    if previous_pair:
        previous = ET.parse(themes/"parchment/rose.svg").getroot()
        mount_pair(previous, ET.parse(previous_pair).getroot(), reserve_ground=False)
        save_svg(themes/"parchment/previous-rose.svg", previous)
    with (themes/"parchment.css").open("a",encoding="utf-8") as css:
        css.write(STUDY_CSS)


def harness():
    spec = importlib.util.spec_from_file_location("atlas_firefox",ROOT/"extension/scripts/firefox-e2e.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@contextmanager
def firefox(session, generated, interactive, previous_pair=None, prepare=None):
    native = harness()
    addon, profile = session/"addon", session/"profile"
    stage(addon,generated,previous_pair)
    if prepare:
        prepare(addon)
    profile.mkdir()
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        port = sock.getsockname()[1]
    prefs = {
        "marionette.port":port, "extensions.webextensions.uuids":json.dumps({native.ADDON_ID:native.UUID}),
        "browser.startup.page":0, "browser.startup.homepage":"about:blank", "browser.aboutwelcome.enabled":False,
        "browser.shell.checkDefaultBrowser":False, "layout.css.devPixelsPerPx":"1.0",
        "toolkit.telemetry.reportingpolicy.firstRun":False, "datareporting.healthreport.uploadEnabled":False,
        "network.proxy.type":1, "network.proxy.http":"127.0.0.1", "network.proxy.http_port":9,
        "network.proxy.ssl":"127.0.0.1", "network.proxy.ssl_port":9,
    }
    (profile/"user.js").write_text("\n".join(f"user_pref({json.dumps(k)}, {json.dumps(v)});" for k,v in prefs.items()),
                                   encoding="utf-8")
    binary = os.environ.get("FIREFOX_BINARY") or shutil.which("firefox") or r"C:\Program Files\Mozilla Firefox\firefox.exe"
    args = [binary,"-no-remote","-profile",str(profile),"-marionette","--remote-allow-system-access","about:blank"]
    env = {**os.environ,"MOZ_NO_REMOTE":"1","MOZ_REMOTE_ALLOW_SYSTEM_ACCESS":"1"}
    if not interactive:
        args.insert(1,"-headless")
        env.update(MOZ_HEADLESS_WIDTH="3200",MOZ_HEADLESS_HEIGHT="1920")
    proc = subprocess.Popen(args,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
                            creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
    client = None
    try:
        def connect():
            if proc.poll() is not None:
                raise RuntimeError("The isolated Firefox process exited.")
            try:
                return native.Marionette(port)
            except (ConnectionRefusedError,TimeoutError):
                return None
        client = native.wait_for(connect,"isolated Firefox",35)
        version = client.call("WebDriver:NewSession")["capabilities"]["browserVersion"]
        client.call("Marionette:SetContext",value="chrome")
        client.script("Services.io.offline=true;")
        client.call("Marionette:SetContext",value="content")
        client.call("Addon:Install",path=str(addon),temporary=True)
        client.call("WebDriver:SwitchToWindow",handle=client.call("WebDriver:GetWindowHandles")[-1])
        client.call("Marionette:SetContext",value="chrome")
        client.script("gBrowser.selectedBrowser.loadURI(Services.io.newURI(arguments[0]),"
                      "{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()});",native.UI_URL)
        client.call("Marionette:SetContext",value="content")
        native.wait_for(lambda:client.script("return location.href.startsWith(arguments[0]) && document.readyState==='complete';",
                                             native.UI_URL),"Atlas control page")
        def authority():
            return (client.message({"kind":"GET_VIEW"}).get("view",{}).get("controller") or {}).get("status")
        if native.wait_for(lambda: (v:=authority()) in ("UNINITIALIZED","READY") and v,"first run",30) == "UNINITIALIZED":
            client.script("document.querySelector('#setup-form').requestSubmit();")
        native.wait_for(lambda:authority()=="READY","curated first run",30)
        # Display-only synthetic fixtures in the disposable profile.
        client.script("localStorage.setItem('atlas-home-pins-v1',JSON.stringify(arguments[0]));"
                      "localStorage.setItem('atlas-theme-v1','parchment');",["service:"+host for host in PINS])
        client.call("WebDriver:Refresh")
        native.wait_for(lambda:client.script("return document.documentElement.dataset.theme==='parchment' && "
                                             "document.querySelectorAll('#pinned-primary .compass-pin').length===6 && "
                                             "!document.querySelector('#compass-handle').disabled;"),"Home with six pins",30)
        client.script("const done=arguments[0];document.fonts.ready.then(()=>requestAnimationFrame(()=>done(true)));",asynchronous=True)
        yield client,native.wait_for,version
    finally:
        if client:
            try:
                client.call("Marionette:Quit",flags=["eForceQuit"])
            except (OSError,RuntimeError):
                pass
            client.socket.close()
        try:
            proc.wait(timeout=12)
        except subprocess.TimeoutExpired:
            proc.terminate()
            proc.wait(timeout=10)


def viewport(client, wait, size):
    outer = list(size)
    for _ in range(3):
        client.call("WebDriver:SetWindowRect",width=outer[0],height=outer[1])
        actual = client.script("return [innerWidth,innerHeight];")
        if tuple(actual)==size:
            return
        outer = [o+w-a for o,w,a in zip(outer,size,actual)]
    wait(lambda:client.script("return [innerWidth,innerHeight];")==list(size),f"{size} content viewport")


def geometry(client):
    return client.script("""
        const by = s => document.querySelector(s), root = document.documentElement;
        const rect = s => { const r=by(s).getBoundingClientRect();return [r.x,r.y,r.width,r.height]; };
        const frame=by('.compass-composition'), rose=by('#pin-compass');
        const layer=by('#pinned-primary'), pin=layer.querySelector('.compass-pin');
        const matrix = n => new DOMMatrix(getComputedStyle(n).transform === 'none' ? undefined : getComputedStyle(n).transform);
        const pinFace = matrix(layer).multiply(matrix(pin));
        return {width:innerWidth,height:innerHeight,wheel:rect('.compass-composition'),rose:rect('#pin-compass'),
          handle:rect('#compass-handle'),search:rect('#destination-search'),pins:by('#pinned-primary').childElementCount,
          scroll:[root.scrollWidth,root.scrollHeight,scrollX,scrollY],
          angle:parseFloat(frame.style.getPropertyValue('--wheel-angle')) || 0,pinTilt:Math.atan2(pinFace.b,pinFace.a),
          bearings:getComputedStyle(frame,'::before').backgroundImage,corner:getComputedStyle(document.body).backgroundImage,
          roseImage:getComputedStyle(rose).backgroundImage, bearingTransform:getComputedStyle(frame,'::before').transform};
    """)


def shot(client):
    from PIL import Image
    data = client.call("WebDriver:TakeScreenshot",full=False)
    return Image.open(io.BytesIO(base64.b64decode(data))).convert("RGB")


def spin(client, wait, output):
    initial = geometry(client)
    x,y,w,h = initial["wheel"]
    box = (math.floor(x)-1,math.floor(y)-1,math.ceil(x+w)+1,math.ceil(y+h)+1)
    cx,cy,r = x+w/2,y+h/2,w*.19
    def pointer(*actions):
        client.call("WebDriver:PerformActions",actions=[{"type":"pointer","id":"pen","parameters":{"pointerType":"mouse"},
                                                         "actions":list(actions)}])
    def move(n):
        a = n*math.tau/48
        return {"type":"pointerMove","origin":"viewport","duration":0,"x":round(cx+r*math.cos(a)),"y":round(cy+r*math.sin(a))}
    frames = [shot(client).crop(box)]
    pointer(move(0),{"type":"pointerDown","button":0})
    last = initial["angle"]
    travelled = 0
    try:
        for i in range(1,49):
            pointer(move(i))
            state = wait(lambda:(g:=geometry(client)) and abs(g["angle"]-last)>1 and g,"real drag rotation")
            delta = (state["angle"]-last+180)%360-180
            travelled += delta
            last = state["angle"]
            assert state["wheel"]==initial["wheel"] and state["scroll"]==initial["scroll"]
            assert state["bearingTransform"]=="none" and state["bearings"]==initial["bearings"]
            assert abs(state["pinTilt"])<.0001
            frames.append(shot(client).crop(box))
    finally:
        pointer({"type":"pointerUp","button":0})
    assert abs(travelled-360)<2, travelled
    frames[0].save(output/"compass-spin.webp",save_all=True,append_images=frames[1:],quality=90,
                   duration=[700]+[62]*48,loop=0,method=4)
    return round(travelled,2)


def capture(client, wait, version, output):
    from PIL import Image, ImageDraw, ImageFont
    output.mkdir(parents=True,exist_ok=True)
    for w,h in SIZES:
        viewport(client,wait,(w,h))
        state = geometry(client)
        assert state["pins"]==6 and state["scroll"][:2]==[w,h],state
        # The browser must have decoded each actual CSS image, not just resolved its URL.
        for asset in ("corner","bearings","roseImage"):
            loaded = client.script(r"""const [value,done]=arguments, u=/url\("([^"]+)"\)/.exec(value);
                if(!u){done(false);return;}const i=new Image();i.src=u[1];i.decode().then(()=>done(true),()=>done(false));""",
                                   state[asset],asynchronous=True)
            assert loaded,(asset,state[asset])
        image = shot(client)
        assert image.size==(w,h),image.size
        image.save(output/f"home-{w}x{h}.png",optimize=True)
        print(f"Captured {w} x {h} CSS px",flush=True)

    viewport(client,wait,SIZES[0])
    state = geometry(client)
    x,y,w,h = state["rose"]
    box = tuple(round(v) for v in (x+w*251/600,y+h*68/600,x+w*351/600,y+h*292/600))
    painted = shot(client)
    # Capture the stock drawing in the same live box for a 1:1 visual comparison.
    loaded = client.script("""
        const done=arguments[0], image=new Image();image.src="themes/parchment/rose.svg";
        image.decode().then(()=>{
          document.querySelector('#pin-compass').style.backgroundImage='url(themes/parchment/rose.svg)';
          requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)));
        },()=>done(false));
    """,asynchronous=True)
    assert loaded, "Stock rose did not decode"
    stock = shot(client).crop(box)
    client.script("document.querySelector('#pin-compass').style.removeProperty('background-image');")
    after = painted.crop(box)
    assert stock.tobytes()!=after.tobytes(), "The painted faces must differ from the stock rose"
    corner = painted.crop((12,12,512,346))
    sheet = Image.new("RGB",(942,408),"#f9f5eb")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=17)
    for label,px in (("Corner at 1x",16),("Original at 1x",529),("Study at 1x",642),("Study at 3x",772)):
        draw.text((px,13),label,font=font,fill="#453a2b")
    sheet.paste(corner,(16,45))
    sheet.paste(stock,(529,45))
    sheet.paste(after,(642,45))
    for top,bounds in ((45,(271,108,302,154)),(216,(307,223,335,271))):
        x1,y1,x2,y2 = bounds
        detail = painted.crop((round(x+w*x1/600),round(y+h*y1/600),round(x+w*x2/600),round(y+h*y2/600)))
        sheet.paste(detail.resize((detail.width*3,detail.height*3),Image.Resampling.NEAREST),(772,top))
    draw.text((16,382),"Firefox at 1920 x 1080. Outer north point in blue and inner north-northeast point in ochre.",
              font=ImageFont.load_default(size=15),fill="#5d503e")
    sheet.save(output/"actual-size.png",optimize=True)
    rotation = spin(client,wait,output)
    client.call("Marionette:SetContext",value="chrome")
    client.script("ZoomManager.setZoomForBrowser(gBrowser.selectedBrowser,1.4);")
    client.call("Marionette:SetContext",value="content")
    zoomed = geometry(client)
    assert zoomed["width"]>1000 and zoomed["scroll"][0]==zoomed["width"] and "corner.svg" in zoomed["corner"]
    assert zoomed["search"][2]>0 and zoomed["pins"]==6
    client.call("Marionette:SetContext",value="chrome")
    client.script("ZoomManager.setZoomForBrowser(gBrowser.selectedBrowser,1);")
    client.call("Marionette:SetContext",value="content")
    for size in ((960,760),(540,650)):
        viewport(client,wait,size)
        narrow = geometry(client)
        assert narrow["corner"]=="none" and narrow["bearings"]=="none" and narrow["scroll"][0]==size[0]
        assert narrow["pins"]==6 and narrow["search"][2]>0
    print(f"Firefox {version}. Real drag {rotation:g} degrees, stationary bearings, upright pins, stable scroll geometry. "
          "140% zoom and narrow fallback passed.")


def compare_compass(client, wait, output):
    """Capture matched live Home samples, redrawing the SVG for the detail views."""
    from PIL import Image, ImageChops, ImageDraw, ImageFont

    viewport(client, wait, SIZES[0])
    x, y, w, h = geometry(client)["rose"]
    panels = []
    for asset in ("previous-rose.svg", "study-rose.svg"):
        column = []
        for scale, bounds in ((1,(148,69,452,332)), (3,(265,78,335,163)), (3,(294,216,339,280))):
            left, top, right, bottom = bounds
            width, height = w*scale, h*scale
            # Centre the enlarged detail in the existing rose box. The SVG is
            # painted at the requested size before clipping or PNG capture.
            dx = (w-width*(left+right)/600)/2 if scale>1 else 0
            dy = (h-height*(top+bottom)/600)/2 if scale>1 else 0
            loaded = client.script("""
                const [file,w,h,x,y,done]=arguments, img=new Image();
                img.src='themes/parchment/'+file;
                img.decode().then(()=>{
                  const rose=document.querySelector('#pin-compass'), s=rose.style;
                  const zoom=rose.getBoundingClientRect().width/parseFloat(getComputedStyle(rose).width);
                  s.backgroundImage='url("'+img.src+'")'; s.backgroundSize=w/zoom+'px '+h/zoom+'px';
                  s.backgroundPosition=x/zoom+'px '+y/zoom+'px';
                  requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)));
                },()=>done(false));
            """,asset,width,height,dx,dy,asynchronous=True)
            assert loaded, asset
            crop = (round(x+dx+width*left/600), round(y+dy+height*top/600),
                    round(x+dx+width*right/600), round(y+dy+height*bottom/600))
            column.append(shot(client).crop(crop))
        panels.append(column)
    client.script("const s=document.querySelector('#pin-compass').style; "
                  "for(const k of ['background-image','background-size','background-position']) s.removeProperty(k);")
    for label, (old, new) in zip(("Home", "blue detail", "ochre detail"), zip(*panels)):
        assert old.size==new.size and ImageChops.difference(old,new).getbbox(), label

    col_width = max(panels[0][0].width, panels[0][1].width+panels[0][2].width+18)
    gap = 22
    detail_y = 83+panels[0][0].height
    sheet = Image.new("RGB", (2*col_width+3*gap, detail_y+max(im.height for im in panels[0][1:])+42), "#f8f3e7")
    draw = ImageDraw.Draw(sheet)
    heading, label = ImageFont.load_default(size=20), ImageFont.load_default(size=15)
    for i, (native,blue,ochre) in enumerate(panels):
        start = gap+i*(col_width+gap)
        draw.text((start,10), ("Previous prototype","Refined prototype")[i], font=heading, fill="#453628")
        draw.text((start,39), "Home size (1x)", font=label, fill="#685945")
        sheet.paste(native,(start,61))
        for detail, offset, title in ((blue,0,"Outer blue"),(ochre,blue.width+18,"Inner ochre")):
            draw.text((start+offset,detail_y), title+" (3x)", font=label, fill="#685945")
            sheet.paste(detail,(start+offset,detail_y+24))
    output.mkdir(parents=True,exist_ok=True)
    sheet.save(output/"compass-material.png",optimize=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--interactive",action="store_true",help="Open the disposable Firefox window to try the artwork")
    mode.add_argument("--compare-compass",action="store_true",help="Capture the previous and refined points at 1× and 3×")
    parser.add_argument("--generated",type=Path,default=HERE/"generated")
    parser.add_argument("--out",type=Path,default=HERE/"proof")
    args = parser.parse_args()
    if not (ROOT/"extension/dist/manifest.json").is_file():
        parser.error("Build the extension first (npm --prefix extension run build).")
    with tempfile.TemporaryDirectory(prefix="atlas-parchment-proof-") as tmp:
        previous = HERE/"proof/previous-compass-pair.svg" if args.compare_compass else None
        with firefox(Path(tmp),args.generated,args.interactive,previous) as (client, wait, version):
            if args.interactive:
                client.call("WebDriver:MaximizeWindow")
                input("Parchment proof is open in an isolated offline Firefox. Press Enter here to close it. ")
            elif args.compare_compass:
                compare_compass(client, wait, args.out)
                print(f"Firefox {version}. Captured previous and refined SVGs at 1× and 3×.")
            else:
                capture(client,wait,version,args.out)


if __name__ == "__main__":
    main()
