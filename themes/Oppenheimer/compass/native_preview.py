"""Try the Oppenheimer wheel artwork on Atlas Home in a temporary Firefox profile."""
import argparse
import base64
from contextlib import contextmanager
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import tempfile


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
MODELS = {"atom": "Atomic Age", "shells": "Electron shells",
          "cloud": "Probability cloud", "chamber": "Chamber tracks"}
PINS = {"webmail.kth.se": "university", "chatgpt.com": "brain", "github.com": "code",
        "overleaf.com": "feather", "scholar.google.com": "book", "mail.google.com": "mail"}
spec = importlib.util.spec_from_file_location("atlas_native", ROOT / "extension/scripts/firefox-e2e.py")
native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(native)


def pin_marks(ui):
    """Make recognisable offline site icons from the installed Atlas sprite."""
    art = ui / "themes/oppenheimer"
    art.mkdir(exist_ok=True)
    rules = ""
    html = (ui / "index.html").read_text(encoding="utf-8")
    # Give the offline fixture's six fallback globes distinct, legible marks
    # from Atlas's own sprite. The real pin DOM and its launch action stay live.
    for host, glyph in PINS.items():
        symbol = re.search(rf'<symbol id="icon-{glyph}" viewBox="([^"]+)">(.*?)</symbol>', html, re.DOTALL)
        if not symbol:
            raise ValueError(f"Missing Atlas icon: {glyph}")
        markup = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{symbol[1]}" fill="none" stroke="#e0cfac" '
                  f'stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">{symbol[2]}</svg>')
        (art / f"pin-{glyph}.svg").write_text(markup, encoding="utf-8")
        rules += (f'\n.compass-pin[data-destination-id="service:{host}"] .site-icon[src="site.svg"] '
                  f'{{ content: url("themes/oppenheimer/pin-{glyph}.svg"); }}\n')
    return rules


def stage(addon):
    shutil.copytree(ROOT / "extension/dist", addon)
    ui = addon / "ui"
    art = ui / "themes/oppenheimer"
    rules = (HERE / "study.css").read_text(encoding="utf-8") + pin_marks(ui)
    page = ui / "index.html"
    html = page.read_text(encoding="utf-8")
    for model in MODELS:
        shutil.copyfile(HERE / f"{model}.svg", art / f"{model}.svg")
        rules += (f'\nbody[data-section="home"]:has(#study-model option[value="{model}"]:checked) '
                  f'{{ --compass-artwork: url("themes/oppenheimer/{model}.svg"); }}\n')
    (ui / "compass-study.css").write_text(rules, encoding="utf-8")
    options = "".join(f'<option value="{key}">{label}</option>' for key, label in MODELS.items())
    selector = f'<label id="study-picker">Wheel study <select id="study-model">{options}</select></label>'
    html = html.replace("</body>", selector + "</body>")
    page.write_text(html.replace("</head>", '<link rel="stylesheet" href="compass-study.css"></head>'),
                    encoding="utf-8")


def open_home(client, addon):
    client.call("Marionette:SetContext", value="chrome")
    client.script("Services.io.offline = true;")
    client.call("Marionette:SetContext", value="content")
    client.call("Addon:Install", path=str(addon), temporary=True)
    client.call("Marionette:SetContext", value="chrome")
    client.script("gBrowser.selectedBrowser.loadURI(Services.io.newURI(arguments[0]), "
                  "{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()});", native.UI_URL)
    client.call("Marionette:SetContext", value="content")
    client.call("WebDriver:SwitchToWindow", handle=client.call("WebDriver:GetWindowHandles")[-1])
    native.wait_for(lambda: client.script("return location.href.startsWith(arguments[0]) && "
                                          "document.readyState === 'complete';", native.UI_URL), "Atlas Home")

    def authority():
        return (client.message({"kind": "GET_VIEW"}).get("view", {}).get("controller") or {}).get("status")

    if native.wait_for(lambda: (v := authority()) in ("UNINITIALIZED", "READY") and v, "Atlas startup", 30) == "UNINITIALIZED":
        client.script("document.querySelector('#setup-form').requestSubmit();")
    native.wait_for(lambda: authority() == "READY", "curated sites", 30)
    client.script("localStorage.setItem('atlas-home-pins-v1', JSON.stringify(arguments[0]));",
                  ["service:" + host for host in PINS])
    client.call("WebDriver:Refresh")
    native.wait_for(lambda: client.script("return document.querySelectorAll('#pinned-primary .compass-pin:enabled').length === 6;"),
                    "six active pins", 30)


def capture(client, output):
    output.mkdir(parents=True, exist_ok=True)
    client.call("WebDriver:SetWindowRect", width=1760, height=1190)
    client.script("window.studyPins = [...document.querySelectorAll('.compass-pin')];")
    element = client.call("WebDriver:FindElement", using="css selector", value=".compass-composition")
    for model in MODELS:
        loaded = client.script("""
            const [model, done] = arguments, select = document.querySelector('#study-model');
            select.value = model;
            const image = new Image();
            image.src = 'themes/oppenheimer/' + model + '.svg';
            image.decode().then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
                const actual = getComputedStyle(document.querySelector('#pin-compass')).backgroundImage;
                const pins = [...document.querySelectorAll('.compass-pin')];
                done(actual.includes(image.src) && pins.every((e, i) => {
                    const r = e.getBoundingClientRect();
                    return e === window.studyPins[i] && !e.disabled && e.getAttribute('aria-label') &&
                        e.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
                }));
            })), () => done(false));
        """, model, asynchronous=True)
        assert loaded, f"{model}: image, native buttons, labels or hit targets"
        data = client.call("WebDriver:TakeScreenshot", id=element["element-6066-11e4-a52e-4f735466cecf"], full=False)
        (output / f"{model}.png").write_bytes(base64.b64decode(data))
    # A real pointer gesture exercises the shared motion owner. All artwork
    # choices must preserve the angle and the identity of the six pin buttons.
    x, y = client.script("const r = document.querySelector('#compass-handle').getBoundingClientRect(); "
                         "return [Math.round(r.x+r.width/2), Math.round(r.y+r.height/2)];")
    def move(dx, dy):
        return {"type": "pointerMove", "origin": "viewport", "duration": 0, "x": x+dx, "y": y+dy}
    client.call("WebDriver:PerformActions", actions=[{"type": "pointer", "id": "rotation",
                "parameters": {"pointerType": "mouse"}, "actions": [
                    move(68, 0), {"type": "pointerDown", "button": 0}, move(0, 68),
                    {"type": "pause", "duration": 130}, {"type": "pointerUp", "button": 0}]}])
    stable = client.script("""
        const comp = document.querySelector('.compass-composition'), select = document.querySelector('#study-model');
        const angle = comp.style.getPropertyValue('--wheel-angle'), scroll = document.documentElement.scrollHeight;
        if (Math.abs(parseFloat(angle)) < 45 || !matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
        return [...select.options].every(o => {
            select.value = o.value;
            return getComputedStyle(document.querySelector('#pin-compass')).backgroundImage.includes('/' + o.value + '.svg') &&
                comp.style.getPropertyValue('--wheel-angle') === angle && document.documentElement.scrollHeight === scroll;
        });
    """)
    assert stable, "Switching artwork after a real drag must preserve the angle and scroll range."
    verify_pin_launch(client)


def verify_pin_launch(client):
    # Follow the normal launch path with a real key press in the offline test
    # profile. The observer records the adapter reply after the original call.
    client.script("""
        const target = document.querySelector('[data-destination-id="service:github.com"]');
        target.previousElementSibling.focus();
        const send = browser.runtime.sendMessage.bind(browser.runtime);
        browser.runtime.sendMessage = async (m, ...args) => {
            const reply = await send(m, ...args);
            if (m.kind === 'OPEN_DESTINATION' && m.url === 'https://github.com/' && reply.opened)
                window.studyOpenedTab = reply.tabId;
            return reply;
        };
    """)
    def key(value):
        client.call("WebDriver:PerformActions", actions=[{"type": "key", "id": "review-key",
                    "actions": [{"type": "keyDown", "value": value}, {"type": "keyUp", "value": value}]}])
    key("\ue004")  # Tab
    assert client.script("return document.activeElement.matches('[data-destination-id=\"service:github.com\"]:focus-visible');")
    home = client.call("WebDriver:GetWindowHandle")
    key("\ue007")  # Enter
    client.call("WebDriver:SwitchToWindow", handle=home)
    native.wait_for(lambda: client.script("return Number.isInteger(window.studyOpenedTab);"), "gated keyboard pin launch")


@contextmanager
def firefox_home(session, addon, interactive, prefs_override=None):
    """Open the staged extension in its own offline Firefox; clean up on exit."""
    profile = session / "profile"
    profile.mkdir()
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    prefs = {"marionette.port": port, "extensions.webextensions.uuids": json.dumps({native.ADDON_ID: native.UUID}),
             "browser.aboutwelcome.enabled": False, "browser.shell.checkDefaultBrowser": False,
             "browser.startup.page": 0, "browser.startup.homepage": "about:blank",
             "toolkit.telemetry.reportingpolicy.firstRun": False, "datareporting.healthreport.uploadEnabled": False,
             "network.proxy.type": 1, "network.proxy.http": "127.0.0.1", "network.proxy.http_port": 9,
             "network.proxy.ssl": "127.0.0.1", "network.proxy.ssl_port": 9}
    if not interactive:
        prefs["layout.css.devPixelsPerPx"] = "1.0"
    prefs.update(prefs_override or {})
    (profile / "user.js").write_text("\n".join(f"user_pref({json.dumps(k)}, {json.dumps(v)});"
                                               for k, v in prefs.items()), encoding="utf-8")
    exe = os.environ.get("FIREFOX_BINARY") or shutil.which("firefox") or r"C:\Program Files\Mozilla Firefox\firefox.exe"
    args = [exe, "-no-remote", "-profile", str(profile), "-marionette", "--remote-allow-system-access", "about:blank"]
    env = {**os.environ, "MOZ_NO_REMOTE": "1", "MOZ_REMOTE_ALLOW_SYSTEM_ACCESS": "1"}
    if not interactive:
        args.insert(1, "-headless")
        env.update(MOZ_HEADLESS_WIDTH="2200", MOZ_HEADLESS_HEIGHT="1500")
    proc = subprocess.Popen(args, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    client = None
    try:
        def connect():
            if proc.poll() is not None:
                raise RuntimeError("The isolated Firefox process exited.")
            try:
                return native.Marionette(port)
            except (ConnectionRefusedError, TimeoutError):
                return None
        client = native.wait_for(connect, "isolated Firefox", 35)
        version = client.call("WebDriver:NewSession")["capabilities"]["browserVersion"]
        open_home(client, addon)
        yield client, version, proc
    finally:
        if client:
            if proc.poll() is None:
                try:
                    client.call("Marionette:Quit", flags=["eForceQuit"])
                except (OSError, RuntimeError):
                    pass
            client.socket.close()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.terminate()
            proc.wait(timeout=10)


def run(session, interactive, output):
    addon = session / "addon"
    stage(addon)
    prefs = {} if interactive else {"ui.prefersReducedMotion": 1}
    with firefox_home(session, addon, interactive, prefs) as (client, version, proc):
        native.wait_for(lambda: client.script("return document.querySelector('#compass-handle')?.disabled === false;"),
                        "active compass handle")
        if interactive:
            print(f"Firefox {version}. Choose a Wheel study on Home. Close the preview window to finish.", flush=True)
            proc.wait()
        else:
            capture(client, output)
            print(f"Firefox {version}. Four wheel captures, six pin hit targets, reduced-motion drag, "
                  "artwork switching and gated keyboard launch passed.", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--interactive", action="store_true", help="Open the wheel selector on a disposable Atlas Home")
    mode.add_argument("--output-dir", type=Path, help="Verify and capture the four native wheel crops as PNGs")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="atlas-oppenheimer-") as session:
        run(Path(session), args.interactive, args.output_dir)
