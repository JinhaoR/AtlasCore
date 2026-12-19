"""Check first-paint geometry and independent pin/view reads in disposable Firefox."""
import argparse
from pathlib import Path
import shutil
import tempfile

from check_home import grid, select_theme
from compass.native_preview import PINS, ROOT, firefox_home, native
from preview_layers import resize, settle


# Install before the deferred Home scripts in a temporary copy. Hold actual replies
# at the page boundary, without changing the saved data, the adapter or its clock.
PROBE = """
(() => {
  const kind = sessionStorage.getItem('hold-read');
  if (!kind) return;
  const p = window.homeProbe = {held:false, frames:0, still:false, drift:{}, faded:{}};
  const gate = new Promise(resolve => {p.release = resolve;});
  const send = browser.runtime.sendMessage.bind(browser.runtime);
  browser.runtime.sendMessage = async (message, ...args) => {
    const reply = await send(message, ...args);
    if (message.kind === kind) {
      p.held = true;
      if (sessionStorage.getItem('fail-read')) throw new Error('Test read unavailable');
      await gate;
    }
    return reply;
  };
  const first = {};
  function sample() {
    if (p.done) return;
    requestAnimationFrame(sample);
    const host = document.querySelector('#orbital-center');
    if (!host || !host.getBoundingClientRect().width) return;
    p.frames++;
    p.still ||= getComputedStyle(host).backgroundImage.includes('still.webp');
    for (const node of [host, document.querySelector('#pinned-list')]) {
      const alpha = Number(getComputedStyle(node).opacity);
      if (alpha > 0 && alpha < 1) p.faded[node.id] = true;
    }
    for (const selector of ['.home-intro h1', '.search-field', '#orbital-center']) {
      const {x,y,width,height} = document.querySelector(selector).getBoundingClientRect();
      // Text ink can change width as fonts load. Its centre and line box must stay put.
      const box = selector === '.home-intro h1' ? [x+width/2, y, height] : [x, y, width, height];
      first[selector] ??= box;
      p.drift[selector] = Math.max(p.drift[selector] || 0,
        ...box.map((n,i) => Math.abs(n-first[selector][i])));
    }
  }
  requestAnimationFrame(sample);
})();
"""


def check_reload(c, kind, count, fallback=False, fail=False):
    c.script("""
        sessionStorage.setItem('hold-read',arguments[0]);
        if (arguments[1]) sessionStorage.setItem('fail-read','true');
        else sessionStorage.removeItem('fail-read');
    """, kind, fail)
    c.call("WebDriver:Refresh")
    other = '#pinned-list[data-loading="false"]' if kind == 'GET_VIEW' else '#destinations[data-phase="READY"]'
    native.wait_for(lambda: c.script("""
        return window.homeProbe?.held && !!document.querySelector(arguments[0])
    """, other), f"{kind} isolated from the other read")
    settle(c)
    assert c.script("""
        return homeProbe.frames > 0 && !document.querySelector('#pinned-empty').checkVisibility() &&
          document.querySelector('#destination-search').checkVisibility({opacityProperty:true,visibilityProperty:true});
    """), 'search available and no premature empty message'
    if fail:
        retry = '#retry-destinations' if kind == 'GET_VIEW' else '#retry-bookmarks'
        assert c.script("""
            const button = document.querySelector(arguments[0]);
            if (!button.checkVisibility({opacityProperty:true,visibilityProperty:true}) ||
                button.disabled || document.querySelector('#pinned-primary button:enabled')) return false;
            sessionStorage.removeItem('fail-read');
            homeProbe.release();
            button.click();
            return true;
        """, retry), f"{kind} must expose retry and disable launchers"
    else:
        c.script("homeProbe.release()")
    native.wait_for(lambda: c.script("""
        const n = arguments[0], host = document.querySelector('#orbital-center');
        const visible = node => node?.checkVisibility({opacityProperty:true,visibilityProperty:true});
        const pins = [...document.querySelectorAll('#pinned-primary button:enabled')];
        const art = arguments[1] ? visible(host) && !host.querySelector('canvas') &&
                                   getComputedStyle(host).backgroundImage.includes('still.webp')
                                 : visible(host.querySelector('canvas'));
        const opaque = node => getComputedStyle(node).opacity === '1';
        return art && opaque(host) && (!n || opaque(document.querySelector('#pinned-list'))) &&
          document.querySelector('#destinations').dataset.phase === 'READY' &&
          pins.length === n && pins.every(visible) && visible(document.querySelector('#pinned-empty')) === !n;
    """, count, fallback), f"complete Home after {kind}", 30)
    settle(c)
    grid(c, count, 2 if c.script('return innerWidth<=420') else 3)
    report = c.script("""
        const {drift,still,faded} = homeProbe;
        homeProbe.done = true;
        return {size:[innerWidth,innerHeight], drift, still, faded,
          reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
    """)
    print(kind, count, 'retry' if fail else 'delay', report, flush=True)
    return report, count, fallback, fail


def check(source, reduced, fallback):
    with tempfile.TemporaryDirectory(prefix='atlas-home-startup-') as directory:
        session = Path(directory)
        addon = session / 'addon'
        shutil.copytree(source, addon)
        ui = addon / 'ui'
        (ui / 'home-probe.js').write_text(PROBE, encoding='utf-8')
        html = ui / 'index.html'
        html.write_text(html.read_text(encoding='utf-8').replace(
            '<head>', '<head><script src="home-probe.js"></script>', 1), encoding='utf-8')
        prefs = {'ui.prefersReducedMotion': int(reduced), 'webgl.disabled': fallback}
        with firefox_home(session, addon, False, prefs) as (c, version, _):
            print(f'Firefox {version}, reduced={reduced}, fallback={fallback}', flush=True)
            select_theme(c, 'oppenheimer')
            c.script("document.querySelector('#show-home').click()")
            resize(c, 1440, 900)
            yield check_reload(c, 'GET_VIEW', 6, fallback)
            if fallback:
                return
            resize(c, 1060, 680)
            yield check_reload(c, 'PRESENTATION_READ', 6)
            if reduced:
                for kind in ('GET_VIEW', 'PRESENTATION_READ'):
                    yield check_reload(c, kind, 6, fail=True)
                return
            # Firefox's outer-window minimum exceeds the two-column breakpoint.
            # Narrow the temporary tab's viewport without touching Home CSS.
            resize(c, 540, 860)
            c.call("Marionette:SetContext", value="chrome")
            c.script("gBrowser.selectedBrowser.style.setProperty('max-width','390px','important')")
            c.call("Marionette:SetContext", value="content")
            native.wait_for(lambda: c.script('return innerWidth<=420'), 'narrow Home')
            yield check_reload(c, 'GET_VIEW', 6)
            previous = len(PINS)
            for count, kind in [(1, 'PRESENTATION_READ'), (0, 'GET_VIEW')]:
                for host in list(PINS)[count:previous]:
                    result = c.message({'kind':'PIN_SET', 'id':'service:'+host, 'pinned':False, 'hosts':[host]})
                    assert result.get('type') == 'SAVED'
                previous = count
                yield check_reload(c, kind, count)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--addon', type=Path, default=ROOT / 'extension/dist')
    source = parser.parse_args().addon.resolve()
    reports = list(check(source, reduced=False, fallback=False))
    reports.extend(check(source, reduced=True, fallback=False))
    reports.extend(check(source, reduced=True, fallback=True))
    for report, count, fallback, failed_read in reports:
        assert report['still'] == fallback, "unexpected fallback orbital during startup"
        if report['reduced']:
            assert not report['faded'], report
        elif not failed_read:
            assert report['faded'].get('orbital-center'), report
            if count:
                assert report['faded'].get('pinned-list'), report
        # Real unavailability notices intentionally take room for recovery controls.
        if not failed_read:
            assert max(report['drift'].values()) <= 1, report
