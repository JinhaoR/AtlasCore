"""Native checks for the disposable Home study. Run after building the extension."""
import argparse
import math
from pathlib import Path
import time

from preview_layers import grid, preview, resize, screenshot_to, select, settle


def key(c, text):
    c.call("WebDriver:PerformActions", actions=[{"id": "study", "type": "key", "actions": [
        {"type": action, "value": char} for char in text for action in ("keyDown", "keyUp")]}])


def pose(c):
    return c.script("""
        const {renderer,view}=document.getElementById('orbital-center').orbitalStudy.orbital;
        return [renderer.seconds,...view];
    """)


def sequence(c, output):
    # Observe the real animation clock. Do not drive the player or advance wall time artificially.
    resize(c, 1440, 900)
    screenshot_to(c, output / "controls.png")
    key(c, "h")
    assert c.script("return document.getElementById('exposure-panel').hidden")
    start = pose(c)[0]
    samples, target = 0, 0
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        t, yaw, pitch = pose(c)
        assert abs(math.remainder(yaw - (.34 + math.tau*t/36), math.tau)) < 1e-6, (t, yaw)
        assert abs(pitch - (.52 + math.radians(5)*math.sin(math.tau*t/32))) < 1e-6, (t, pitch)
        samples += 1
        if t >= target:
            screenshot_to(c, output / f"frame-{target:02}.png")
            target += 1
        if t >= start + 42:
            print(f"36-second yaw and 32-second tilt over {t-start:.2f}s of playback, {samples} samples. All six holds and morphs.", flush=True)
            return
        time.sleep(.14)
    raise AssertionError("Playback did not complete a cycle")


def check_motion(c):
    for name, period in (("current", 96), ("faster", 48)):
        select(c, "camera", name)
        t, yaw, pitch = pose(c)
        time.sleep(.7)
        end, y, p = pose(c)
        rate = math.remainder(y-yaw, math.tau)/(end-t)
        assert end > t and p == pitch and abs(rate - math.tau/period) < 1e-6
        print(f"{period}s fixed pitch, {rate:.6f} rad/s", flush=True)
    select(c, "camera", "axes")
    x, y = c.script("""const r=document.querySelector('#orbital-center canvas').getBoundingClientRect();
        return [Math.round(r.x+r.width/2), Math.round(r.y+r.height/2)]""")

    def pointer(*actions):
        c.call("WebDriver:PerformActions", actions=[{"type": "pointer", "id": "study-drag", "actions": actions}])

    down, up = {"type": "pointerDown", "button": 0}, {"type": "pointerUp", "button": 0}
    pointer({"type": "pointerMove", "x": x, "y": y}, down,
            {"type": "pointerMove", "x": x+60, "y": y+310, "duration": 200})
    t, yaw, pitch = pose(c)
    assert pitch > math.pi/2, "drag should cross the pole"
    time.sleep(.4)
    end, y2, p2 = pose(c)
    assert end > t and [y2, p2] == [yaw, pitch]
    pointer(up)
    time.sleep(.4)
    t2, after, resumed = pose(c)
    assert math.remainder(after-yaw, math.tau) > 0
    assert 0 < abs(resumed-pitch) <= math.radians(5)*math.tau/32*(t2-end)
    c.script("document.querySelector('#orbital-center canvas').focus()")
    key(c, " ")
    held = pose(c)
    select(c, "light", "incandescent")
    select(c, "search", "underline")
    key(c, "b")
    assert c.script("return [...document.querySelectorAll('#exposure-panel select')].every(s=>s.value==='current')")
    key(c, "b")
    assert c.script("return [...document.querySelectorAll('#exposure-panel select')].map(s=>s.value)") == [
        "axes", "incandescent", "underline"]
    assert pose(c) == held
    key(c, "\ue014\ue013")  # Right, Up
    assert pose(c)[1:] == [held[1]+.12, held[2]+.12]
    key(c, "\ue011")  # Home
    assert pose(c)[1:] == [.34, .52]
    # More than one full revolution each way, including repeated drags through both poles.
    for direction, arrow in [(1, "\ue013"), (-1, "\ue015")]:
        key(c, "\ue011")
        key(c, arrow*60)
        assert abs(math.remainder(pose(c)[2] - (.52 + direction*60*.12), math.tau)) < 1e-6
        key(c, "\ue011")
        width = c.script("return document.querySelector('#orbital-center canvas').getBoundingClientRect().width")
        for step in range(1, 4):
            pointer({"type": "pointerMove", "x": x, "y": y-direction*270}, down,
                    {"type": "pointerMove", "x": x, "y": y+direction*270, "duration": 180}, up)
            expected = .52 + direction*step*540*math.pi/width
            assert abs(math.remainder(pose(c)[2]-expected, math.tau)) < .01, (direction, step, pose(c))
    pointer(down, up, down, up)
    assert pose(c)[1:] == [.34, .52]
    c.script("document.getElementById('play-pause').click()")
    time.sleep(.6)
    t, yaw, pitch = pose(c)
    assert t > held[0] and abs(pitch-.52-math.radians(5)*math.sin(math.tau*(t-held[0])/32)) < 1e-6
    c.script("document.querySelector('#show-sites').click()")
    away = pose(c)
    time.sleep(.35)
    assert pose(c) == away
    c.script("document.querySelector('#show-home').click()")
    time.sleep(.5)
    assert pose(c)[0] > away[0]
    print("Drag, release, pause, A/B, arrows, full turns in both directions, resets, phase and route visibility verified.", flush=True)


def check_controls(c, output):
    # Reduced motion freezes the real field without disabling manual input or redraw.
    assert pose(c) == [0, .34, .52]
    assert c.script("return document.getElementById('play-pause').disabled")
    sizes = [("desktop", 1440, 900), ("short", 1060, 680), ("narrow", 540, 800)]
    for name, width, height in sizes:
        resize(c, width, height)
        grid(c, 6, 3)
        c.script("""
            const panel=document.getElementById('exposure-panel');
            panel.open=true;
            panel.hidden=false;
        """)
        settle(c)
        screenshot_to(c, output / f"{name}-panel.png")
        assert c.script("""
            const panel=document.querySelector('#exposure-panel');
            return panel.scrollWidth<=panel.clientWidth &&
              [...panel.querySelectorAll('summary,select,button:not(#reset-layers)')].every(e=>{
                const r=e.getBoundingClientRect();
                return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e;
              })
        """), name
        key(c, "h")
        assert c.script("return document.getElementById('exposure-panel').hidden")
        original = None
        for variant in ["current", "precision", "exposure", "underline"]:
            select(c, "search", variant)
            settle(c)
            for state in ["empty", "focus", "results", "closed"]:
                if state == "focus":
                    c.script("document.querySelector('#destination-search').focus()")
                    assert c.script("""
                        const style=getComputedStyle(document.querySelector('.search-field'));
                        return style.outlineStyle!=='none' || style.boxShadow.includes('inset') && style.boxShadow.includes('-2px');
                    """)
                if state == "results":
                    key(c, "github\ue015")  # Down. Both shortcut letters must reach search.
                    assert c.script("""
                        const s=document.querySelector('#destination-search');
                        return s.value==='github' && s.getAttribute('aria-expanded')==='true' &&
                          document.getElementById(s.getAttribute('aria-activedescendant')).textContent.toLowerCase().includes('github') &&
                          document.querySelector('#exposure-panel').hidden && document.querySelector('#study-camera').value==='axes';
                    """)
                if state == "closed":
                    key(c, "\ue00c")  # Escape
                    assert c.script("return document.querySelector('#home-search-panel').hidden")
                rects = c.script("""
                    return ['.search-field','.search-field .icon','#destination-search','#pinned-primary'].map(s=>{
                        const {x,y,width,height}=document.querySelector(s).getBoundingClientRect();
                        return [x,y,width,height];
                    })
                """)
                original = original or rects
                assert rects == original, (name, variant, state, rects, original)
                if state == "results" or (state == "focus" and name == "desktop"):
                    screenshot_to(c, output / f"{name}-{variant}-{state}.png")
            c.script("""
                const s=document.querySelector('#destination-search');
                s.value='';s.dispatchEvent(new Event('input'));s.blur();
            """)
        key(c, "h")
        assert not c.script("return document.querySelector('#exposure-panel').hidden")
        print(f"{name} {width} x {height}, all search states, stable geometry and keyboard", flush=True)
    assert pose(c) == [0, .34, .52]
    assert c.script("""
        const panel=document.querySelector('#exposure-panel'), grid=document.querySelector('#plate');
        panel.querySelector('details').open=true;
        const slider=document.querySelector('#plate-size'), initial=slider.value;
        slider.value=120;slider.dispatchEvent(new Event('input'));
        document.querySelector('#plate-visible').click();
        if (!grid.hidden || slider.value===initial) return false;
        document.querySelector('#reset-layers').click();
        return !grid.hidden && slider.value===initial && !panel.hidden;
    """)
    settle(c)
    screenshot_to(c, output / "grid-panel.png")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Local scratch directory for motion review")
    parser.add_argument("--controls-only", action="store_true")
    args = parser.parse_args()
    output = args.output
    output.mkdir(parents=True, exist_ok=True)
    with preview(reduced=True) as (client, version, _):
        print(f"Firefox {version}", flush=True)
        check_controls(client, output)
    if not args.controls_only:
        with preview() as (client, version, _):
            sequence(client, output)
            check_motion(client)
