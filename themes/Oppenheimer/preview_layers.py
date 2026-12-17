"""Stage the artwork controls on a disposable copy of the real Atlas Home."""
import argparse
import base64
from pathlib import Path
import shutil
import tempfile

from check_home import grid, screenshot_to, seed_fixture_icons, select_theme
from compass.native_preview import ROOT, firefox_home, native

HERE = Path(__file__).resolve().parent


def stage(addon):
    shutil.copytree(ROOT / "extension/dist", addon)
    ui = addon / "ui"
    (ui / "layers").mkdir()
    for name in ('preview.js', 'preview.css'):
        shutil.copyfile(HERE / 'layers' / name, ui / 'layers' / name)
    page = ui / "index.html"
    assets = ('<link rel="stylesheet" href="layers/preview.css">'
              '<script type="module" src="layers/preview.js"></script>')
    html = page.read_text(encoding="utf-8")
    page.write_text(html.replace("</head>", assets + "</head>"), encoding="utf-8")


def settle(c):
    c.script("""const done=arguments[0]; document.fonts.ready.then(() =>
        requestAnimationFrame(() => requestAnimationFrame(() => done(true))));""", asynchronous=True)


def resize(c, width, height):
    # Firefox can change the toolbar height when crossing a width threshold.
    for _ in range(2):
        dx, dy = c.script("return [outerWidth-innerWidth,outerHeight-innerHeight]")
        c.call("WebDriver:SetWindowRect", width=width + dx, height=height + dy)
        settle(c)
        if c.script("return [innerWidth,innerHeight]") == [width, height]:
            return
    raise AssertionError(f"Could not set a {width} × {height} content viewport")


def grid_detail(c, output):
    """Frame a 2× detail from the already drawn desktop grid in Firefox."""
    c.script("""
        const frame = document.createElement('div');
        frame.id = 'material-detail';
        frame.style.cssText = 'position:fixed;inset:0 auto auto 0;width:1000px;height:536px;pointer-events:none';
        document.body.append(frame);
        document.querySelector('.app-shell').style.opacity = '0';
        const plate = document.getElementById('plate');
        plate.style.transformOrigin = '0 0';
        plate.style.transform = 'scale(2) translate(-936px, -632px)';
    """)
    settle(c)
    frame = c.call("WebDriver:FindElement", using="css selector", value="#material-detail")
    data = c.call("WebDriver:TakeScreenshot", id=frame["element-6066-11e4-a52e-4f735466cecf"], full=False)
    (output / "detail-grid.png").write_bytes(base64.b64decode(data))
    c.script("""
        document.getElementById('material-detail').remove();
        document.querySelector('.app-shell').style.removeProperty('opacity');
        const plate = document.getElementById('plate');
        plate.style.removeProperty('transform');
        plate.style.removeProperty('transform-origin');
    """)


def capture(c, output):
    output.mkdir(parents=True, exist_ok=True)
    c.script("document.querySelector('#hide-layers').click();")
    for size, w, h in [('desktop', 1440, 900), ('small', 1060, 680)]:
        resize(c, w, h)
        grid(c, 6, 3)
        screenshot_to(c, output / f"{size}-grid.png")
        if size == 'desktop':
            grid_detail(c, output)


def run(output):
    with tempfile.TemporaryDirectory(prefix="atlas-layers-") as directory:
        session = Path(directory)
        addon = session / "addon"
        stage(addon)
        # Match the orbital pose across the comparison images only.
        prefs = {"ui.prefersReducedMotion": 1} if output else {}
        with firefox_home(session, addon, not output, prefs) as (c, version, proc):
            seed_fixture_icons(c)
            select_theme(c, "oppenheimer")
            c.script("document.querySelector('#show-home').click();")
            native.wait_for(lambda: c.script("return !!document.querySelector('#plate[data-drawn]')"), "layer study")
            settle(c)
            if output:
                capture(c, output)
                print(f"Firefox {version}. Saved paired Home captures to {output}")
            else:
                print(f"Firefox {version}. Open Adjust grid or press H for a clean view. Close Firefox to finish.", flush=True)
                proc.wait()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capture", type=Path, help="Save matched desktop and small Home captures and a grid detail")
    run(parser.parse_args().capture)
