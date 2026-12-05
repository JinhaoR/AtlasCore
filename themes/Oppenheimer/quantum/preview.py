"""Open the live quantum cloud on the built Atlas Home in a disposable Firefox."""
import argparse
import base64
import io
import json
from pathlib import Path
import shutil
import sys
import tempfile
import time


HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "compass"))
import native_preview as atlas


def stage(addon, quality, probe, study=False):
    shutil.copytree(atlas.ROOT / "extension/dist", addon)
    ui = addon / "ui"
    assets = ui / "quantum"
    assets.mkdir()
    for name in ("basis.mjs", "state.mjs", "render.mjs", "experiments.mjs", "home.mjs", "cloud.css"):
        shutil.copyfile(HERE / name, assets / name)
    (ui / "quantum-pin-marks.css").write_text(atlas.pin_marks(ui), encoding="utf-8")
    page = ui / "index.html"
    html = page.read_text(encoding="utf-8")
    attributes = f'data-quantum-quality="{quality}"' if quality else ""
    if probe:
        attributes += " data-quantum-probe"
    if study:
        attributes += " data-quantum-study"
    html = html.replace("<html ", f"<html {attributes} ", 1).replace("</head>", """
      <link rel="stylesheet" href="quantum-pin-marks.css">
      <link rel="stylesheet" href="quantum/cloud.css">
      <script type="module" src="quantum/home.mjs"></script>
    </head>""", 1)
    page.write_text(html, encoding="utf-8")


def snapshot(client, selector=None):
    element = None
    if selector:
        found = client.call("WebDriver:FindElement", using="css selector", value=selector)
        element = found["element-6066-11e4-a52e-4f735466cecf"]
    return base64.b64decode(client.call("WebDriver:TakeScreenshot", id=element, full=False))


def viewport(client, width, height):
    outer = [width, height]
    for _ in range(3):
        client.call("WebDriver:SetWindowRect", width=outer[0], height=outer[1])
        actual = client.script("return [innerWidth, innerHeight];")
        if actual == [width, height]:
            return
        outer = [outer[0] + width - actual[0], outer[1] + height - actual[1]]
    raise AssertionError(f"Requested {width} x {height} content pixels; Firefox gave {actual}.")


def status(client):
    return client.script("""
        const c = document.querySelector('#quantum-cloud');
        if (!c?.dataset.renderer || !c.checkVisibility() || c.getBoundingClientRect().width < 10) return null;
        return {renderer: c.dataset.renderer, quality: c.dataset.quality, points: Number(c.dataset.particleCount),
                reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches};
    """)


def geometry(client):
    return client.script("""
        const rect = n => {const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
        const hub = document.querySelector('#quantum-hub'), c=document.querySelector('#quantum-cloud');
        const pins = [...document.querySelectorAll('.compass-pin')];
        return {canvas:rect(c), frame:rect(document.querySelector('.compass-composition')),
            search:rect(document.querySelector('#search-form')), navigation:rect(document.querySelector('.sidebar-nav')),
            pins:pins.map(rect), hittable:pins.every(p=>{
                const r=p.getBoundingClientRect();
                return !p.disabled && p.getAttribute('aria-label') && p.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            }),scroll:[scrollX,scrollY,document.documentElement.scrollWidth,document.documentElement.scrollHeight],
            yaw:Number(hub.dataset.yaw), pitch:Number(hub.dataset.pitch), phase:Number(hub.dataset.phase)};
    """)


def check_layout(g):
    x, y, w, h = g["canvas"]
    fx, fy, fw, fh = g["frame"]
    assert abs(x+w/2-fx-fw/2) < 2 and abs(y+h/2-fy-fh/2) < 2, g
    assert abs(w-h) < 2 and w > 140 and len(g["pins"]) == 6 and g["hittable"], g
    assert y >= max(g["search"][1]+g["search"][3], g["navigation"][1]+g["navigation"][3]), g


def timing(client):
    # Count distinct draws observed by rAF. This measures browser cadence, not display scanout.
    return client.script("""
        const done = arguments[0], hub = document.querySelector('#quantum-hub');
        const gaps = [], start = performance.now(); let last = 0, previous = '';
        function tick(now) {
            const phase = hub.dataset.phase;
            if (phase !== previous) {
                if (last) gaps.push(now-last);
                last = now; previous = phase;
            }
            if (now-start < 4000) return requestAnimationFrame(tick);
            gaps.sort((a,b)=>a-b);
            done({frames:gaps.length,elapsedMs:Math.round(now-start),
                  fps:Math.round(10000*gaps.length/(now-start))/10,
                  medianMs:gaps[Math.floor(gaps.length/2)], p95Ms:gaps[Math.floor(.95*gaps.length)]});
        }
        requestAnimationFrame(tick);
    """, asynchronous=True)


def verify_frames(client, reduced_motion):
    from PIL import Image, ImageChops, ImageStat
    def frame():
        image = Image.open(io.BytesIO(snapshot(client, "#quantum-cloud"))).convert("RGB")
        w, h = image.size
        # Exclude neighboring pin edges and the corner playback affordance.
        return image.crop((w//5,h//5,w-w//5,h-h//5))
    first = frame()
    assert max(ImageStat.Stat(first).stddev) > 2, "Cloud capture is blank."
    if reduced_motion:
        return None
    time.sleep(.65)
    second = frame()
    difference = max(ImageStat.Stat(ImageChops.difference(first, second)).mean)
    assert difference > .015, ("Rendered cloud pixels did not evolve.", difference)
    return round(difference, 3)


def experiment_checks(client):
    from PIL import Image, ImageChops, ImageStat
    from evolution_sheet import packets, seek
    fields = ("speed", "period", "cohort", "glow", "color")

    def values():
        return client.script("""return arguments[0].map(id => {
            const el = document.getElementById('quantum-' + id);
            return el.tagName === 'SELECT' ? el.value : el.valueAsNumber;
        });""", fields)

    def select(packet):
        client.script("""
            const menu = document.getElementById('quantum-packet');
            menu.value = arguments[0];
            menu.dispatchEvent(new Event('change', {bubbles:true}));
        """, packet)
        atlas.native.wait_for(lambda: client.script("return document.querySelector('#quantum-hub').dataset.packet;") == packet,
                              f"renderer drew {packet} from the selector")

    def artwork():
        image = Image.open(io.BytesIO(snapshot(client, "#quantum-cloud"))).convert("RGB")
        w, h = image.size
        return image.crop((w//7,h//7,w-w//7,h-h//7))

    def change(field, value):
        valid = client.script("""
            const input = document.getElementById('quantum-' + arguments[0]);
            input.value = String(arguments[1]);
            if (!input.checkValidity()) return false;
            input.dispatchEvent(new Event('change', {bubbles:true}));
            return true;
        """, field, value)
        assert valid, (field, value)

    # Pure references draw on demand, even if the previous form was playing.
    default = client.script("return document.querySelector('#quantum-packet').value;")
    for pure in ("torus-pure", "axial"):
        select(pure)
        assert client.script("return document.querySelector('#quantum-playback').hidden;")
        phase = geometry(client)["phase"]
        time.sleep(.15)
        assert geometry(client)["phase"] == phase, (pure, "Pure reference is still drawing while idle.")
    select(default)
    assert not client.script("return document.querySelector('#quantum-playback').hidden;")
    # Stop time so each new bitmap must come from the selected basis or setting.
    client.script("document.querySelector('#quantum-playback').click();")
    client.script("const done=arguments[0]; requestAnimationFrame(()=>requestAnimationFrame(done));",
                  asynchronous=True)
    client.script("window.studyPins = [...document.querySelectorAll('.compass-pin')];")
    before = geometry(client)
    choices = [key for key, _ in packets(client)]
    images = []
    for packet in choices:
        select(packet)
        frame = artwork()
        for previous in images:
            assert max(ImageStat.Stat(ImageChops.difference(frame, previous)).mean) > 0.5, (packet, "packet not redrawn")
        images.append(frame)
    client.script("document.querySelector('#quantum-tuning').open = true;")
    experiment = choices[-1]
    other = choices[0]
    original = values()
    tuned = [1.5, 8, 8000, 0.8, 0.3]
    for name, value in zip(fields, tuned):
        change(name, value)
    assert values() == tuned
    atlas.native.wait_for(lambda: status(client)["points"] == tuned[2], "updated particle count")
    assert ImageChops.difference(images[-1], artwork()).getbbox(), "Paused settings did not redraw the cloud."
    select(other)
    assert values() != tuned, "Tuning one packet affected another."
    select(experiment)
    assert values() == tuned, "A packet lost its own tuning on return."
    for name, value in zip(fields, original):
        change(name, value)
    select(default)
    client.script("document.querySelector('#quantum-tuning').open = false;")
    after = geometry(client)
    assert before["yaw"] == after["yaw"] and before["pitch"] == after["pitch"], (
        "Packet selection moved the camera.", (before["yaw"], before["pitch"]), (after["yaw"], after["pitch"]))
    assert before["pins"] == after["pins"] and after["hittable"], "Switching packets displaced a pin."
    assert client.script("return [...document.querySelectorAll('.compass-pin')].every((p, i) => p === window.studyPins[i]);")
    client.script("document.querySelector('#quantum-playback').click();")
    atlas.native.wait_for(lambda: geometry(client)["phase"] != after["phase"], "live evolution after selecting a packet")
    # A short main-thread stall in the disposable test page skips several
    # refreshes; phase must still follow elapsed time at each display speed.
    initial_speed = values()[0]
    speed_delta = {}
    for speed in [1, 2]:
        change("speed", speed)
        speed_delta[speed] = client.script("""
            const done=arguments[0], h=document.querySelector('#quantum-hub');
            requestAnimationFrame(() => requestAnimationFrame(start => {
                const initial=Number(h.dataset.phase), finish=performance.now()+100;
                while(performance.now()<finish){}
                function read(now) {
                    if(now-start<525) return requestAnimationFrame(read);
                    done((Number(h.dataset.phase)-initial)*1000/(now-start));
                }
                requestAnimationFrame(read);
            }));
        """, asynchronous=True)
        expected = speed / values()[1]
        assert abs(speed_delta[speed] / expected - 1) < .15, (speed, speed_delta[speed], expected)
    change("speed", initial_speed)
    return {"cyclesPerSecond": speed_delta}


def playback_checks(client):
    from PIL import Image, ImageChops, ImageStat
    def key(value):
        client.call("WebDriver:PerformActions", actions=[{"type":"key","id":"quantum-key","actions":[
            {"type":"keyDown","value":value},{"type":"keyUp","value":value}]}])
    def settled():
        return client.script("const done=arguments[0]; requestAnimationFrame(()=>requestAnimationFrame(done));",
                             asynchronous=True)
    def stationary():
        settled()
        start = geometry(client)["phase"]
        time.sleep(.16)
        assert geometry(client)["phase"] == start, "Cloud should be stationary."
        return start
    client.script("document.querySelector('#quantum-hub').focus();")
    key(" ")
    paused = stationary()
    before_yaw = geometry(client)["yaw"]
    before = Image.open(io.BytesIO(snapshot(client,"#quantum-cloud"))).convert("L")
    for _ in range(3):
        key("\ue014")  # Right arrow
    settled()
    assert geometry(client)["yaw"] != before_yaw and geometry(client)["phase"] == paused
    turned = Image.open(io.BytesIO(snapshot(client,"#quantum-cloud"))).convert("L")
    assert ImageStat.Stat(ImageChops.difference(before, turned)).mean[0] > .2, "Turning the paused cloud did not change its projection."
    key(" ")
    atlas.native.wait_for(lambda: geometry(client)["phase"] != paused, "resume from keyboard")
    client.script("document.querySelector('#show-sites').click();")
    atlas.native.wait_for(lambda: client.script("return document.body.dataset.section !== 'home';"), "leave Home")
    hidden = stationary()
    client.script("document.querySelector('#show-home').click();")
    atlas.native.wait_for(lambda: geometry(client)["phase"] != hidden, "return to Home")
    # Apply the OS preference to this disposable process and observe it at runtime.
    client.call("Marionette:SetContext", value="chrome")
    client.script("Services.prefs.setIntPref('ui.prefersReducedMotion', 1);")
    client.call("Marionette:SetContext", value="content")
    atlas.native.wait_for(lambda: status(client)["reducedMotion"], "reduced motion preference")
    stationary()


def narrow_checks(client, output):
    # Give desktop Firefox a 390 CSS-pixel viewport at native 150% page zoom.
    viewport(client, 585, 1266)
    def zoom(value):
        client.call("Marionette:SetContext", value="chrome")
        client.script("gBrowser.selectedBrowser.browsingContext.fullZoom = arguments[0];", value)
        client.call("Marionette:SetContext", value="content")
    zoom(1.5)
    atlas.native.wait_for(lambda: client.script("return innerWidth === 390;"), "390 CSS pixel viewport")
    client.script("window.scrollTo(0,0); document.querySelector('#quantum-packet').focus({preventScroll:true});")
    def targets(selector):
        return client.script("""
            return [...document.querySelectorAll(arguments[0])].every(el => {
                el.scrollIntoView({block:'center', behavior:'instant'});
                const r=el.getBoundingClientRect();
                return !el.disabled && el.tabIndex>=0 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            });
        """, selector)
    assert targets("#quantum-packet"), "Packet selector is not reachable at narrow zoom."
    client.script("document.querySelector('#quantum-tuning').open=true;")
    assert targets("#quantum-tuning input"), "Narrow tuning field is outside the scrolling page."
    client.script("document.querySelector('#quantum-tuning').open=false;")
    assert targets(".compass-pin"), "Narrow native pin is not reachable."
    client.script("document.querySelector('#quantum-packet').scrollIntoView({block:'start', behavior:'instant'});")
    data = client.script("""
        return {width:innerWidth, height:innerHeight, pageWidth:document.documentElement.scrollWidth,
                reachablePins:document.querySelectorAll('.compass-pin').length};
    """)
    assert data["pageWidth"] == data["width"] and data["reachablePins"] == 6, data
    (output / "narrow.png").write_bytes(snapshot(client))
    zoom(1)
    viewport(client, 1100, 720)
    client.script("document.querySelector('#quantum-hub').scrollIntoView({block:'center', behavior:'instant'});")
    return data


def verify(client, version, output, home_phase):
    from PIL import Image
    from evolution_sheet import seek, luminous_extent, set_matte
    output.mkdir(parents=True, exist_ok=True)
    report = {"firefox": version, **status(client), "viewports": {}}
    default = client.script("return document.querySelector('#quantum-packet').value;")
    report["packet"] = default
    report["settings"] = client.script("""
        return Object.fromEntries(['period','speed','color','glow','cohort'].map(id =>
            [id, document.getElementById('quantum-' + id).valueAsNumber]));
    """)
    for name, width, height in [("desktop", 1536, 1024), ("laptop", 1440, 900), ("small", 1100, 720)]:
        viewport(client, width, height)
        atlas.native.wait_for(lambda: geometry(client)["hittable"], "responsive pin layout")
        g = geometry(client)
        check_layout(g)
        seek(client, atlas.native.wait_for, default, home_phase)
        panel = "document.querySelector('#quantum-experiments')"
        client.script(f"{panel}.style.display='none';")
        (output / (name+".png")).write_bytes(snapshot(client))
        if name == "desktop":
            (output / "cloud.png").write_bytes(snapshot(client, "#quantum-cloud"))
            (output / "hub.png").write_bytes(snapshot(client, ".compass-composition"))
        set_matte(client)
        material = luminous_extent(Image.open(io.BytesIO(snapshot(client,"#quantum-cloud"))))
        client.script(f"document.querySelector('#comparison-matte').remove(); {panel}.style.removeProperty('display');")
        client.script("document.querySelector('#quantum-playback').click();")
        report["viewports"][name] = {"viewport":[width,height], "canvas":g["canvas"], "light":material,
                                     "pins":g["pins"], "renderedFrameIntervals":timing(client)}
        assert report["viewports"][name]["renderedFrameIntervals"]["frames"] > 2, "Expected real-time evolution."
    report["motionDifference"] = verify_frames(client, False)
    before = geometry(client)
    x,y,w,h = before["canvas"]
    x,y = round(x+w/2), round(y+h/2)
    def move(px, py, duration=0):
        return {"type":"pointerMove","origin":"viewport","duration":duration,"x":px,"y":py}
    client.script("""
        const hub=document.querySelector('#quantum-hub'), gaps=[];
        window.quantumDragGaps=gaps;
        hub.addEventListener('pointerdown', () => {
            let last=0, previous='';
            function sample(now) {
                if (!hub.hasAttribute('data-dragging')) return;
                if (previous !== hub.dataset.phase) {
                    if (last) gaps.push(now-last);
                    last=now; previous=hub.dataset.phase;
                }
                requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
        }, {once:true});
    """)
    drag = [move(x,y), {"type":"pointerDown","button":0}]
    for dx, dy in [(24,17), (56,32), (22,52), (-28,25), (12,6), (48,31)]:
        drag.append(move(x+dx, y+dy, 225))
    client.call("WebDriver:PerformActions", actions=[{"type":"pointer","id":"orbital-pointer",
        "parameters":{"pointerType":"mouse"}, "actions":drag}])
    held = geometry(client)
    assert abs(held["yaw"]-before["yaw"]) > .01 and abs(held["pitch"]-before["pitch"]) > .01, (before, held)
    assert held["phase"] != before["phase"], "The quantum phase stopped during drag."
    client.call("WebDriver:PerformActions", actions=[{"type":"pointer","id":"orbital-pointer","parameters":{"pointerType":"mouse"},
                                                      "actions":[{"type":"pointerUp","button":0}]}])
    after = geometry(client)
    assert before["pins"] == after["pins"] and before["scroll"] == after["scroll"] and after["hittable"], after
    gaps = sorted(client.script("return window.quantumDragGaps;"))
    assert len(gaps) >= 2, "No frames observed during the held native drag."
    report["smallViewportDragFrameIntervals"] = {"frames":len(gaps), "elapsedMs":round(sum(gaps)),
                                                 "fps":round(1000*len(gaps)/sum(gaps), 1), "medianMs":gaps[len(gaps)//2],
                                                 "p95Ms":gaps[int(.95*len(gaps))]}
    report["experiments"] = experiment_checks(client)
    playback_checks(client)
    report["narrowLayout"] = narrow_checks(client, output)
    if report["renderer"] == "webgl":
        lost = client.script("""
            const gl=document.querySelector('#quantum-cloud').getContext('webgl');
            const loss=gl.getExtension('WEBGL_lose_context');
            loss?.loseContext(); return !!loss;
        """)
        if lost:
            fallback = atlas.native.wait_for(lambda: (s := status(client)) and s["renderer"]=="canvas2d" and s,
                                              "software renderer after context loss")
            # Context creation publishes the backend before its first draw.
            atlas.native.wait_for(lambda: client.script("""
                const c=document.querySelector('#quantum-cloud'), ctx=c.getContext('2d');
                const pixels=ctx.getImageData(0,0,c.width,c.height).data;
                for(let i=3;i<pixels.length;i+=4) if(pixels[i]>24) return true;
                return false;
            """), "painted software buffer after context loss")
            verify_frames(client, True)
            report["contextLossFallback"] = {"renderer":fallback["renderer"], "points":fallback["points"]}
    atlas.verify_pin_launch(client)
    report["interaction"] = ["yaw + pitch", "phase progressed during drag", "fixed pin positions",
                             "stable scroll", "six pin hit targets", "keyboard gated site launch",
                             "space pauses/resumes", "arrow rotation while paused", "hidden Home suspension",
                             "reduced motion", "three distinct cloud studies", "per-form settings retained",
                             "paused settings redraw", "camera and pin identity across selections",
                             "elapsed-time progression at two speeds"]
    (output / "result.json").write_text(json.dumps(report,indent=2)+"\n", encoding="utf-8")
    print(json.dumps(report, indent=2), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--interactive", action="store_true", help="Leave the real Atlas page open until Firefox is closed")
    mode.add_argument("--output-dir", type=Path, help="Verify and capture the integrated prototype")
    mode.add_argument("--home", type=Path, metavar="HOME.webp", help="Photograph Home with the selected centerpiece")
    mode.add_argument("--compare", nargs="?", const=HERE / "evolution.webp", type=Path, metavar="SHEET.webp",
                      help="Capture the three cloud studies at five equally spaced phases")
    parser.add_argument("--frames-dir", type=Path, help="Keep individual full-resolution crops from --compare")
    parser.add_argument("--packet", help="Limit the comparison to one packet key")
    parser.add_argument("--study", action="store_true", help="Show the development form selector and tuning controls")
    parser.add_argument("--home-phase", type=float, default=0, help="Cycle fraction for the integrated Home capture")
    parser.add_argument("--windowed", action="store_true", help="Capture using a visible Firefox compositor")
    parser.add_argument("--disable-webgl", action="store_true", help="Exercise the Canvas 2D fallback in this profile")
    parser.add_argument("--quality", choices=("low","medium","high"), help="Override the tier in state.mjs")
    parser.add_argument("--ready-file", type=Path, help="Write verified interactive startup details here")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="atlas-quantum-") as directory:
        session = Path(directory)
        addon = session / "addon"
        checking = bool(args.output_dir or args.compare or args.home)
        study = args.study or bool(args.output_dir or args.compare)
        stage(addon, args.quality, checking, study)
        prefs = {"ui.prefersReducedMotion": 0, "layout.css.devPixelsPerPx": "1.0"} if checking else {}
        if args.disable_webgl:
            prefs["webgl.disabled"] = True
        with atlas.firefox_home(session, addon, args.interactive or args.windowed, prefs) as (client, version, proc):
            current = atlas.native.wait_for(lambda: status(client), "painted quantum canvas", 30)
            has_studies = client.script("return Boolean(document.querySelector('#quantum-experiments'));")
            assert has_studies == study, "The form selector must belong only to the development study."
            if args.interactive:
                # Only request screenshot-based checks when the caller wants a readiness receipt.
                if args.ready_file:
                    diff = verify_frames(client, current["reducedMotion"])
                    args.ready_file.write_text(json.dumps({"firefox":version, **current, "study":has_studies, "motionDifference":diff})+"\n",
                                               encoding="utf-8")
                print(f"Firefox {version}, {current['renderer']}, {current['quality']} quality. Drag the cloud to turn it.", flush=True)
                proc.wait()
            elif args.home:
                from PIL import Image
                from evolution_sheet import seek
                viewport(client, 1536, 1024)
                chosen = atlas.native.wait_for(lambda: client.script("return document.querySelector('#quantum-hub').dataset.packet;"), "default form")
                seek(client, atlas.native.wait_for, chosen, args.home_phase)
                args.home.parent.mkdir(parents=True, exist_ok=True)
                Image.open(io.BytesIO(snapshot(client))).convert("RGB").save(args.home, format="WEBP", lossless=True, method=5)
                print(f"Home: {args.home.resolve()}", flush=True)
            elif args.compare:
                from evolution_sheet import capture
                print(f"Firefox {version}, {current['renderer']}, {current['quality']} quality, {current['points']} particles.",
                      flush=True)
                viewport(client, 1536, 1024)
                capture(client, snapshot, atlas.native.wait_for, args.compare, args.frames_dir, args.packet)
            else:
                verify(client, version, args.output_dir, args.home_phase)


if __name__ == "__main__":
    main()
