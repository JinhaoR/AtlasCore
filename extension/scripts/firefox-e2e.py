"""Native development smoke test. Python stdlib + installed Firefox; no real accounts.

Uses Mozilla's length-prefixed Marionette protocol in a fresh, headless profile.
The profile and logs remain under the ignored .tools directory for diagnosis.
"""
import argparse
import base64
import json
import os
from pathlib import Path
import shutil
import socket
import ssl
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


EXTENSION = Path(__file__).resolve().parents[1]
ADDON_ID = "atlas-development@atlas.invalid"
UUID = "85b4a551-0305-4eb5-aac8-8d127445c879"
UI_URL = f"moz-extension://{UUID}/ui/index.html"


class Marionette:
    def __init__(self, port):
        self.socket = socket.create_connection(("127.0.0.1", port), timeout=20)
        self.sequence = 0
        self.receive()  # protocol handshake

    def receive(self):
        length = b""
        while not length.endswith(b":"):
            part = self.socket.recv(1)
            if not part:
                raise RuntimeError("Firefox closed the automation connection")
            length += part
        payload = b""
        size = int(length[:-1])
        while len(payload) < size:
            part = self.socket.recv(size - len(payload))
            if not part:
                raise RuntimeError("Incomplete Firefox response")
            payload += part
        return json.loads(payload)

    def call(self, method, **parameters):
        self.sequence += 1
        data = json.dumps([0, self.sequence, method, parameters]).encode()
        self.socket.sendall(str(len(data)).encode() + b":" + data)
        _, identity, error, result = self.receive()
        assert identity == self.sequence
        if error:
            raise RuntimeError(f"{method}: {error['error']}: {error['message']}")
        return result["value"] if isinstance(result, dict) and set(result) == {"value"} else result

    def script(self, script, *args, asynchronous=False):
        result = self.call("WebDriver:ExecuteAsyncScript" if asynchronous else "WebDriver:ExecuteScript",
                           script=script, args=list(args), sandbox=None, newSandbox=False,
                           scriptTimeout=15000, filename="atlas-smoke", line=1)
        return result

    def message(self, command):
        return self.script("""
            const [command, done] = arguments;
            browser.runtime.sendMessage(command).then(done, () => done({error: 'MESSAGE_FAILED'}));
        """, command, asynchronous=True)


def wait_for(predicate, description, timeout=15):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        value = predicate()
        if value:
            return value
        time.sleep(0.1)
    raise AssertionError(f"Timed out: {description}")


def configure_policy(client, policy):
    """Fresh-profile fixtures use real Vault protection after automatic first-run seeding.

    Historical builds can still use their explicit first setup. No installed user
    profile, direct state edit, artificial clock or production bypass is used.
    """
    policy = {key: sorted(set(policy[key])) for key in ['whitelist', 'blacklist']}
    def authority():
        return client.message({'kind': 'GET_VIEW'}).get('view', {}).get('controller') or {}
    initial = wait_for(lambda: (v := authority()) and v.get('status') in ['READY', 'UNINITIALIZED'] and v, 'fixture authority')
    if initial['status'] == 'UNINITIALIZED':
        assert client.message({'kind': 'SETUP', 'policy': policy})['initialized']
    elif initial['snapshot']['policy'] != policy:
        proposed = client.message({'kind': 'PROPOSE_POLICY', 'candidatePolicy': policy})
        assert proposed['result']['type'] == 'COMMITTED'
        pending = proposed['view']['controller']['snapshot']['vaultState']['pendingProposal']
        assert authority()['snapshot']['policy'] == initial['snapshot']['policy']
        assert client.message({'kind': 'CONFIRM_POLICY', 'proposalId': pending['id']})['result']['reason'] == 'NOT_READY'
        wait_for(lambda: time.time() * 1000 >= pending['readyAt'], 'fixture Vault wait', 40)
        assert client.message({'kind': 'CONFIRM_POLICY', 'proposalId': pending['id']})['result']['type'] == 'COMMITTED'
    ready = wait_for(lambda: (v := authority()) and v.get('status') == 'READY' and v, 'fixture policy save')
    assert ready['snapshot']['policy'] == policy
    return ready


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--firefox", default=os.environ.get("FIREFOX_BINARY") or shutil.which("firefox")
                        or r"C:\Program Files\Mozilla Firefox\firefox.exe")
    parser.add_argument("--existing-policy", action="store_true", help="Exercise reload and explicit Vault upgrade from an older saved policy")
    parser.add_argument("--productization", action="store_true", help="Add native badge/search/protected settings and schema migration checks")
    parser.add_argument("--productization-only", action="store_true", help="Run the isolated D19 checks after fresh setup")
    parser.add_argument("--coherence-only", action="store_true", help="Run isolated adapter/source, UI draft and keyboard-focus regressions")
    parser.add_argument("--ui-reliability-only", action="store_true", help="Exercise rendered presentation failures/retries, exact search, unavailable state and Vault feedback")
    parser.add_argument("--destination-batch-only", action="store_true", help="Exercise persistent batch drafts, one Vault cycle, failures, stale reconciliation and full Firefox restarts")
    parser.add_argument("--home-organization-only", action="store_true", help="Exercise Home layout, presentation conflicts, access links and Sites navigation with an isolated restart")
    parser.add_argument("--visual-polish-only", action="store_true", help="Capture synthetic visual states and measure responsive controls, contrast and focus")
    parser.add_argument("--ui-stability-only", action="store_true", help="Measure idle DOM/focus stability in a disposable native Firefox profile")
    parser.add_argument("--ui-stability-baseline", action="store_true", help="Record pre-fix measurements without asserting the corrected mutation budget")
    parser.add_argument("--ui-stability-interactions-only", action="store_true", help="Exercise rendering races, failed responses, native controls, toolbar reuse and the passive indicator")
    parser.add_argument("--ui-stability-indicator-only", action="store_true", help="Measure the passive Journey indicator for 60 seconds in isolation")
    parser.add_argument("--storage-reliability-only", action="store_true", help="Exercise real IndexedDB abort recovery and conservative storage failures in a disposable profile")
    parser.add_argument("--clock-recovery-only", action="store_true", help="Exercise clock rollback and catch-up with the real timer in a disposable profile")
    parser.add_argument("--site-workflow-only", action="store_true", help="Exercise direct site additions and independent Vault confirmation in an isolated profile")
    parser.add_argument("--ui-audit-only", action="store_true", help="Capture all current themes, control states and 320 CSS px reflow on the fresh catalog")
    packages = parser.add_mutually_exclusive_group()
    packages.add_argument("--conventions-only", type=Path, metavar="PACKAGE", help="Exercise site edits and retry on a signed XPI, temporary candidate ZIP or development folder")
    packages.add_argument("--appearance-conventions-only", type=Path, metavar="PACKAGE", help="Check navigation, frame clearance and pin scrolling")
    packages.add_argument("--menu-conventions-only", type=Path, metavar="PACKAGE", help="Exercise menus on a signed XPI, temporary candidate ZIP or development folder")
    parser.add_argument("--settings-only", action="store_true", help="Exercise Settings across all three themes and verify saved values after restarting Firefox")
    parser.add_argument("--site-workflow-baseline", action="store_true", help="Record the prior Add Site and Vault navigation")
    parser.add_argument("--clock-recovery-baseline", action="store_true", help="With --clock-recovery-only, reproduce the old permanent clock latch")
    parser.add_argument("--storage-baseline", action="store_true", help="Record the preserved release's sticky storage failure without expecting automatic recovery")
    parser.add_argument("--storage-read-baseline", action="store_true", help="Reproduce the preserved runtime's readonly-load outage without expecting automatic recovery")
    parser.add_argument("--internal-fault-only", action="store_true", help="Exercise an idle controller exception, safe retained diagnostics and explicit recovery in a disposable profile")
    parser.add_argument("--long-reliability-only", action="store_true", help="Five-minute native history/idle soak, delayed real storage, tab races and background reload")
    parser.add_argument("--extended-reliability", action="store_true", help="With long reliability, run ten minutes with 100,000 receipts and interleaved Greylist/Journey activity")
    parser.add_argument("--quality-pass-only", action="store_true", help="Matched native navigation and consecutive editing measurements")
    parser.add_argument("--history-navigation-only", action="store_true", help="Focused 0/2500-history navigation comparison, without editor/visual scenarios")
    parser.add_argument("--startup-layout-only", action="store_true", help="Measure control-page startup/icons and viewport scroll regions in isolation")
    parser.add_argument("--startup-layout-baseline", action="store_true", help="Record old startup/layout without asserting repaired geometry")
    parser.add_argument("--release-upgrade-only", action="store_true", help="Signed baseline upgrade and rollback in this isolated profile")
    parser.add_argument("--release-baseline-version", choices=['0.1.19', '0.2.0', '0.2.1', '0.2.2', '0.2.3', '0.2.4', '0.2.5', '0.2.6', '0.2.7', '0.2.8', '0.3.1', '0.3.2', '0.3.3', '0.3.4', '0.3.5', '0.4.0', '0.4.1', '0.4.3', '0.4.4', '0.4.5'], default='0.2.8', help="Signed upgrade/rollback baseline (older versions require externally retained artifacts)")
    parser.add_argument("--visual-redesign-only", action="store_true", help="0.2.0 presentation screenshots, stable pins and responsive native checks")
    parser.add_argument("--management-ux-only", action="store_true", help="0.2.0 directory, draft review, Vault and Settings presentation workflows")
    parser.add_argument("--visual-redesign-baseline", action="store_true", help="Run matched checks against the preserved prior UI")
    parser.add_argument("--quality-pass-baseline", action="store_true", help="Record pre-improvement quality-pass behavior")
    parser.add_argument("--internal-fault-baseline", action="store_true", help="With --internal-fault-only, verify preserved code's generic exception record")
    parser.add_argument("--curated-upgrade-only", action="store_true", help="Upgrade a preserved signed baseline in a disposable profile, keeping saved custom policy/settings")
    parser.add_argument("--curated-upgrade-applied", action="store_true", help="With --curated-upgrade-only, retain signed 0.1.18's applied v2 receipt and legacy draft/display data")
    parser.add_argument("--engineering-review-only", action="store_true", help="Measure expired-history projections, empty-workspace navigation and unavailable UI in a disposable runtime")
    parser.add_argument("--engineering-review-baseline", action="store_true", help="Record the preserved pre-review development build")
    parser.add_argument("--performance-audit-only", action="store_true", help="Measure synthetic large drafts, idle work and repeated UI lifecycles using an instrumented disposable runtime")
    parser.add_argument("--performance-baseline", action="store_true", help="Collect performance baseline without post-fix thresholds")
    parser.add_argument("--editor-followup-only", action="store_true", help="Exercise editor/review after a completed large Vault batch using an instrumented runtime")
    parser.add_argument("--editor-followup-baseline", action="store_true", help="Record prior blank-editor/review blocking without asserting corrected behavior")
    parser.add_argument("--subdomain-scope-only", action="store_true", help="Exercise optional Whitelist scopes through native UI, real Vault waits and loopback DNS fixtures")
    parser.add_argument("--whitelist-removal-only", action="store_true", help="Exercise immediate reviewed removals, mixed Vault batches and two isolated Firefox restarts")
    parser.add_argument("--upgrade-addon-dir", type=Path, default=EXTENSION / 'dist', help="Development runtime to install during the curated upgrade fixture")
    parser.add_argument("--visual-baseline", action="store_true", help="Record pre-polish metrics without enforcing the new visual targets")
    parser.add_argument("--destination-polish-only", action="store_true", help="Exercise Sites, compact Home, protected timing, local preferences and timeout renewal guards")
    parser.add_argument("--friend-prototype-only", action="store_true", help="Check automatic first-run policy, temporary access overview/countdown, expiry and restart")
    parser.add_argument("--journey-retry-only", action="store_true", help="Run Journey interruption/retry and visibility checks")
    parser.add_argument("--journey-probe", action="store_true", help="Record pre-fix Journey interruption behavior")
    parser.add_argument("--journey-polish-only", action="store_true", help="Exercise loaded-root login, immediate SAML-style submission and repeated same-tab retry")
    parser.add_argument("--root-departure-probe", action="store_true", help="With --journey-polish-only, record prior strict denial of a direct loaded-root Login link")
    parser.add_argument("--addon-dir", type=Path, default=EXTENSION / 'dist', help="Built add-on directory (default: extension/dist)")
    arguments = parser.parse_args()
    if arguments.engineering_review_baseline and not arguments.engineering_review_only:
        parser.error('--engineering-review-baseline requires --engineering-review-only')
    if arguments.clock_recovery_baseline and not arguments.clock_recovery_only:
        parser.error('--clock-recovery-baseline requires --clock-recovery-only')
    if arguments.internal_fault_baseline and not arguments.internal_fault_only:
        parser.error('--internal-fault-baseline requires --internal-fault-only')
    if arguments.curated_upgrade_applied and not arguments.curated_upgrade_only:
        parser.error('--curated-upgrade-applied requires --curated-upgrade-only')
    if not Path(arguments.firefox).is_file():
        raise SystemExit("Firefox not found. Set FIREFOX_BINARY or pass --firefox.")
    package = arguments.conventions_only or arguments.menu_conventions_only or arguments.appearance_conventions_only
    if package:
        unpacked = (package / 'manifest.json').is_file()
        if not unpacked and (not package.is_file() or package.suffix.lower() not in ('.xpi', '.zip')):
            parser.error('Supply a signed XPI, unsigned release ZIP or development folder')
        if any(value for name, value in vars(arguments).items() if name.endswith('_only') and value is True):
            parser.error('Run one package scenario per fresh profile')
    elif not (arguments.addon_dir / "manifest.json").is_file():
        raise SystemExit("Build the extension first: npm --prefix extension run build")
    artifacts = EXTENSION.parent / ".tools"
    artifacts.mkdir(exist_ok=True)
    run = Path(tempfile.mkdtemp(prefix="firefox-e2e-", dir=artifacts))
    print(f'Test artifacts: {run}', flush=True)
    if arguments.startup_layout_only:
        from firefox_startup_layout import instrument_runtime
        arguments.addon_dir = instrument_runtime(arguments.addon_dir, run/'instrumented-addon')
    profile = run / "profile"
    profile.mkdir()
    hits = []
    timeout_mode = None

    class Pages(BaseHTTPRequestHandler):
        def do_POST(self):
            host = self.headers.get('Host', '').split(':')[0]
            if arguments.journey_polish_only and host == 'login.localhost' and self.path == '/polish-mfa-approved':
                hits.append((host, self.path))
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.end_headers()
                self.wfile.write((f'<!doctype html><title>Synthetic confirmation return</title><form id="return" method="POST" action="http://app.localhost:{server.server_port}/polish-mfa-callback"></form><script>document.getElementById("return").submit()</script>').encode())
                return
            if arguments.journey_polish_only and host == 'app.localhost' and self.path == '/polish-mfa-callback':
                hits.append((host, self.path))
                self.send_response(303)
                self.send_header('Location', f'http://root.localhost:{server.server_port}/polish-complete')
                self.end_headers()
                return
            if arguments.journey_polish_only and host == 'app.localhost' and self.path == '/polish-app-post':
                hits.append((host, self.path))
                self.send_response(303)
                self.send_header('Location', f'http://login.localhost:{server.server_port}/polish-auto')
                self.end_headers()
                return
            if arguments.journey_polish_only and self.path == '/polish-select':
                hits.append((host, self.path))
                self.send_response(303)
                self.send_header('Location', f'http://identity.localhost:{server.server_port}/polish-identity')
                self.end_headers()
                return
            self.send_response(404)
            self.end_headers()

        def do_GET(self):
            nonlocal timeout_mode
            host = self.headers.get("Host", "").split(":")[0]
            hits.append((host, self.path))
            port = server.server_port
            if arguments.destination_polish_only and host == 'root.localhost':
                if self.path in ['/timeout-http-arm', '/timeout-script-arm', '/timeout-meta-arm']:
                    timeout_mode = {'/timeout-http-arm': 'HTTP', '/timeout-script-arm': 'SCRIPT', '/timeout-meta-arm': 'META'}[self.path]
                    self.send_response(302)
                    self.send_header('Location', f'http://login.localhost:{port}/')
                    self.end_headers()
                    return
                if self.path == '/' and timeout_mode == 'HTTP':
                    self.send_response(302)
                    self.send_header('Location', f'http://login.localhost:{port}/')
                    self.end_headers()
                    return
                if self.path == '/' and timeout_mode == 'SCRIPT':
                    self.send_response(200)
                    self.send_header('Content-Type', 'text/html')
                    self.end_headers()
                    self.wfile.write(f'<title>Synthetic timeout return</title><script>location.href="http://login.localhost:{port}/"</script>'.encode())
                    return
                if self.path == '/' and timeout_mode == 'META':
                    self.send_response(200)
                    self.send_header('Content-Type', 'text/html')
                    self.end_headers()
                    self.wfile.write(f'<title>Synthetic timeout reload</title><meta http-equiv="refresh" content="0;url=http://root.localhost:{port}/timeout-meta-next">'.encode())
                    return
                if self.path == '/timeout-meta-next':
                    self.send_response(302)
                    self.send_header('Location', f'http://login.localhost:{port}/')
                    self.end_headers()
                    return
            if self.path == '/atlas-site-icon.svg':
                self.send_response(200)
                self.send_header('Content-Type', 'image/svg+xml')
                self.end_headers()
                self.wfile.write(b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#405b68"/><circle cx="16" cy="16" r="7" fill="#faf7f0"/></svg>')
                return
            redirects = {
                ("root.localhost", "/begin-login"): f"http://login.localhost:{port}/",
                ("login.localhost", "/choose"): f"http://root.localhost:{port}/bounce",
                ("root.localhost", "/bounce"): f"http://identity.localhost:{port}/",
                ("identity.localhost", "/finish"): f"http://root.localhost:{port}/complete",
            }
            if arguments.journey_retry_only:
                redirects[("root.localhost", "/")] = f"http://login.localhost:{port}/"
            if arguments.journey_polish_only:
                redirects[("root.localhost", "/polish-login")] = f"http://login.localhost:{port}/polish-auto"
                redirects[("identity.localhost", "/polish-finish")] = f"http://root.localhost:{port}/polish-complete"
                redirects[("app.localhost", "/polish-app")] = f"http://login.localhost:{port}/polish-auto"
                redirects[("app.localhost", "/polish-app-script")] = f"http://login.localhost:{port}/polish-auto"
            if (host, self.path) in redirects:
                self.send_response(302)
                self.send_header("Location", redirects[(host, self.path)])
                self.end_headers()
                return
            links = {
                "root.localhost": ("login", f"http://root.localhost:{port}/begin-login", "Choose login"),
                "login.localhost": ("identity", f"http://login.localhost:{port}/choose", "Choose identity"),
                "identity.localhost": ("finish", f"http://identity.localhost:{port}/finish", "Finish"),
            }
            link = links.get(host)
            body = f'<!doctype html><title>{host}</title><link rel="icon" type="image/svg+xml" href="/atlas-site-icon.svg"><h1>{host}</h1>'
            if arguments.journey_retry_only and host == 'login.localhost':
                body += '<form id="synthetic-login" style="position:absolute;left:25%;top:25%;width:40%;height:120px"><label>Synthetic identity<input name="identity"></label><button type="button">Continue</button></form>'
            if arguments.journey_polish_only:
                if host == 'root.localhost':
                    if self.path == '/polish-slow':
                        time.sleep(4)
                    body += f'<a id="polish-login" href="http://root.localhost:{port}/polish-login">Log in</a>'
                    body += f'<p><a id="polish-direct-login" href="http://app.localhost:{port}/polish-app">Direct Login</a></p>'
                    body += f'<form method="POST" action="http://app.localhost:{port}/polish-app-post"><button id="polish-direct-post" type="submit">Direct POST Login</button></form>'
                    body += f'<button id="polish-direct-script" onclick="location.href=\'http://app.localhost:{port}/polish-app-script\'">Script Login</button>'
                elif host == 'login.localhost' and self.path == '/polish-auto':
                    body += '<form id="polish-auto" method="POST" action="/polish-select"></form><script>document.getElementById("polish-auto").submit()</script>'
                elif host == 'identity.localhost':
                    body += f'<a id="polish-finish" href="http://identity.localhost:{port}/polish-finish">Finish</a>'
                    body += f'<p><a id="polish-unrelated" href="http://evil.localhost:{port}/polish-uncorrelated">Unrelated destination</a></p>'
                    body += f'<form method="POST" action="http://login.localhost:{port}/polish-mfa-approved"><button id="polish-mfa-confirm">Complete synthetic phone confirmation</button></form>'
            if link:
                body += f'<a id="{link[0]}" href="{link[1]}">{link[2]}</a>'
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "max-age=120" if arguments.journey_retry_only else "no-store")
            self.end_headers()
            self.wfile.write(body.encode())

        def log_message(self, *_args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Pages)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    port = server.server_port
    secure_server = None
    if arguments.journey_retry_only:
        # Exercise the actual Home cards/search (HTTPS root, port 443), without changing
        # their URL or intercepting Core. Certificate exceptions are profile-local test setup.
        openssl = shutil.which('openssl') or r'C:\Program Files\Git\usr\bin\openssl.exe'
        subprocess.run([openssl, 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
                        '-subj', '/CN=root.localhost', '-addext', 'subjectAltName=DNS:root.localhost',
                        '-keyout', str(run / 'fixture.key'), '-out', str(run / 'fixture.crt')],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                       creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0)
        secure_server = ThreadingHTTPServer(('127.0.0.1', 443), Pages)
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.load_cert_chain(run / 'fixture.crt', run / 'fixture.key')
        secure_server.socket = tls.wrap_socket(secure_server.socket, server_side=True)
        threading.Thread(target=secure_server.serve_forever, daemon=True).start()
    with socket.socket() as reservation:
        reservation.bind(("127.0.0.1", 0))
        marionette_port = reservation.getsockname()[1]
    preferences = {
        "marionette.port": marionette_port,
        "browser.startup.page": 0,
        "browser.startup.homepage": "about:blank",
        "browser.aboutwelcome.enabled": False,
        "browser.shell.checkDefaultBrowser": False,
        "browser.sessionstore.resume_from_crash": False,
        "datareporting.policy.dataSubmissionEnabled": False,
        "datareporting.healthreport.uploadEnabled": False,
        "toolkit.telemetry.reportingpolicy.firstRun": False,
        "extensions.webextensions.uuids": json.dumps({ADDON_ID: UUID}),
    }
    if arguments.settings_only:
        downloads = run / 'downloads'
        downloads.mkdir()
        preferences.update({'browser.download.folderList': 2, 'browser.download.dir': str(downloads),
                            'browser.download.useDownloadDir': True})
    if arguments.subdomain_scope_only:
        # Reserved fixture domains resolve to loopback in this disposable profile
        # only. Do not change DNS or permissions in a user's Firefox installation.
        preferences['network.dns.localDomains'] = ','.join([
            'scope.example.org', 'deep.scope.example.org',
            'nested.deep.scope.example.org', 'blocked.scope.example.org',
        ])
    (profile / "user.js").write_text("\n".join(
        f"user_pref({json.dumps(key)}, {json.dumps(value)});" for key, value in preferences.items()), encoding="utf-8")
    log = (run / "firefox.log").open("w", encoding="utf-8")
    environment = {**os.environ, "MOZ_HEADLESS": "1", "MOZ_NO_REMOTE": "1", "MOZ_REMOTE_ALLOW_SYSTEM_ACCESS": "1"}
    process = subprocess.Popen([arguments.firefox, "-headless", "-no-remote", "-profile", str(profile),
                                "-marionette", "--remote-allow-system-access", "about:blank"], stdout=log, stderr=log, env=environment,
                               creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
    client = None
    try:
        def connect():
            if process.poll() is not None:
                raise RuntimeError(f"Firefox exited with {process.returncode}; see {run}")
            try:
                return Marionette(marionette_port)
            except (ConnectionRefusedError, TimeoutError):
                return None
        client = wait_for(connect, "Firefox automation startup", 30)
        session = client.call("WebDriver:NewSession", acceptInsecureCerts=True) if arguments.journey_retry_only else client.call("WebDriver:NewSession")
        if arguments.journey_retry_only:
            assert session['capabilities']['acceptInsecureCerts'], 'synthetic HTTPS fixture capability'
        version = session["capabilities"]["browserVersion"]
        client.call("WebDriver:SetWindowRect", width=1280, height=1100)
        needs_restart = arguments.destination_batch_only or arguments.home_organization_only or arguments.curated_upgrade_only or arguments.whitelist_removal_only or arguments.release_upgrade_only or arguments.startup_layout_only or arguments.settings_only
        if needs_restart:
            # A permanent signed baseline preserves the same origin across full process
            # restarts. Development overlays run only in this disposable profile.
            if arguments.settings_only:
                baseline_version = '0.3.4'
            elif arguments.startup_layout_only:
                baseline_version = '0.2.0'
            elif arguments.release_upgrade_only:
                baseline_version = arguments.release_baseline_version
            elif arguments.whitelist_removal_only:
                baseline_version = '0.1.18'
            elif arguments.curated_upgrade_only:
                baseline_version = '0.1.18' if arguments.curated_upgrade_applied else '0.1.17'
            else:
                baseline_version = '0.1.14' if arguments.home_organization_only else '0.1.13'
            signed = EXTENSION / f'release/{baseline_version}/signed/d7b2a7bba5e34ed685e3-{baseline_version}.xpi'
            client.call("Addon:Install", path=str(signed.resolve()), temporary=False)
        if package:
            import hashlib
            temporary = unpacked or package.suffix.lower() == '.zip'
            digest = None if unpacked else hashlib.sha256(package.read_bytes()).hexdigest()
            # Firefox accepts an XPI filename. Keep the release ZIP byte-for-byte.
            install = package
            if temporary and not unpacked:
                install = run / 'candidate.xpi'
                shutil.copyfile(package, install)
                assert hashlib.sha256(install.read_bytes()).hexdigest() == digest
            client.call("Addon:Install", path=str(install.resolve()), temporary=temporary)
        elif not arguments.release_upgrade_only:
            client.call("Addon:Install", path=str(arguments.addon_dir.resolve()), temporary=True)
        handles = client.call("WebDriver:GetWindowHandles")
        client.call("WebDriver:SwitchToWindow", handle=handles[-1])
        # WebDriver forbids content-context navigation to privileged extension URLs.
        # Open it through Firefox chrome, as the toolbar would, then return to content.
        client.call("Marionette:SetContext", value="chrome")
        client.script("""
            gBrowser.selectedBrowser.loadURI(Services.io.newURI(arguments[0]), {
                triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal()
            });
        """, UI_URL)
        client.call("Marionette:SetContext", value="content")
        wait_for(lambda: client.script("return location.href.split(/#/,1)[0] === arguments[0] && document.readyState === 'complete';", UI_URL), "extension UI")
        ui_handle = client.call("WebDriver:GetWindowHandle")
        wait_for(lambda: client.message({"kind": "GET_VIEW"}).get("view", {}).get("controller"), "Core startup")
        assert client.script("return document.getElementById('use-defaults').checked;"), "preset offered by default"
        assert client.script("return document.querySelectorAll('#preset-preview details').length;") >= 7
        startup = wait_for(lambda: (v := client.message({'kind': 'GET_VIEW'})['view']['controller'])
                           and v['status'] in ['READY', 'UNINITIALIZED'] and v, 'first-run authority')
        if package:
            assert startup['status'] == 'READY', 'Expected the fresh seeded catalog'
            extension = client.script('return {id: browser.runtime.id, version: browser.runtime.getManifest().version}')
            assert extension['id'] == ADDON_ID, extension
            info = {'firefox': version, 'package': package.name, 'sha256': digest, 'temporary': temporary,
                    'unpacked': unpacked, 'extension': extension}
            print(json.dumps(info), flush=True)
            if arguments.appearance_conventions_only:
                from firefox_appearance_conventions import run_appearance as scenario
            elif arguments.conventions_only:
                from firefox_conventions import run_conventions as scenario
            else:
                from firefox_menu_conventions import run_menus as scenario
            result = scenario(client, wait_for, run, arguments.visual_baseline)
            (run / 'result.json').write_text(json.dumps({**result, **info}, indent=2), encoding='utf-8')
            print(f'Firefox {version}: package scenario saved to {run}', flush=True)
            return
        if arguments.ui_audit_only:
            from firefox_ui_audit import check_ui_audit, run_ui_audit
            assert startup['status'] == 'READY', 'Expected the fresh seeded catalog'
            result = run_ui_audit(client, wait_for, run, UI_URL)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            if not arguments.visual_baseline:
                check_ui_audit(result)
            print(f'Firefox {version}: UI audit saved to {run}', flush=True)
            return
        if startup['status'] == 'UNINITIALIZED':
            if arguments.existing_policy:
                client.script("document.getElementById('use-defaults').checked = false;")
            client.script("""
                document.getElementById('whitelist').value = arguments[0];
                document.getElementById('blacklist').value = arguments[1];
                document.getElementById('setup-form').requestSubmit();
            """, "root.localhost", "black.localhost")
        else:
            assert client.script("return document.getElementById('setup').hidden;"), 'friend seed needs no setup'
            fixture_white = (['root.localhost', 'other.localhost'] if arguments.release_upgrade_only else ['root.localhost']) if (arguments.existing_policy or arguments.release_upgrade_only) else startup['snapshot']['policy']['whitelist'] + ['root.localhost']
            configure_policy(client, {'whitelist': fixture_white, 'blacklist': ['black.localhost']})
        # Retain the verified observation itself. A second query can interleave
        # with normal background housekeeping and observe COMMITTING instead.
        initial = wait_for(lambda: (v := client.message({"kind": "GET_VIEW"})["view"]["controller"])
                           and v["status"] == "READY" and v, "fixture policy saved")
        assert initial["status"] == "READY", initial
        policy = initial["snapshot"]["policy"]
        # Settle the one startup refresh before testing ordered navigation effects.
        wait_for(lambda: client.message({"kind": "GET_VIEW"})["view"].get("managed", {}).get("updateStatus") != "UPDATING",
                 "startup managed refresh", 40)
        managed = client.message({"kind": "GET_VIEW"})["view"]["managed"]
        assert managed["active"] and managed["count"] >= 100000, managed
        assert managed["categories"] == ["base", "fakenews", "gambling", "porn", "social"]
        if arguments.existing_policy:
            assert policy == {"whitelist": ["root.localhost"], "blacklist": ["black.localhost"]}
            spare_id = client.script("""
                const done = arguments[arguments.length - 1];
                browser.tabs.create({url: 'about:blank', active: false}).then(tab => done(tab.id));
            """, asynchronous=True)
            client.script("setTimeout(() => browser.runtime.reload(), 0); return true;")
            wait_for(lambda: ui_handle not in client.call("WebDriver:GetWindowHandles"), "old UI closes for preset upgrade reload")
            client.call("WebDriver:SwitchToWindow", handle=client.call("WebDriver:GetWindowHandles")[0])
            client.call("Marionette:SetContext", value="chrome")
            client.script("gBrowser.selectedTab = gBrowser.addTrustedTab(arguments[0]);", UI_URL)
            client.call("Marionette:SetContext", value="content")
            ui_handle = client.call("WebDriver:GetWindowHandles")[-1]
            client.call("WebDriver:SwitchToWindow", handle=ui_handle)
            wait_for(lambda: client.script("return location.href.split(/#/,1)[0] === arguments[0] && document.readyState === 'complete';", UI_URL), "upgrade UI after reload")
            wait_for(lambda: client.message({"kind": "GET_VIEW"}).get("view", {}).get("controller", {}).get("status") == "READY", "existing policy recovered")
            client.script("""
                const done = arguments[arguments.length - 1]; browser.tabs.remove(arguments[0]).then(() => done(true));
            """, spare_id, asynchronous=True)
            assert client.message({"kind": "GET_VIEW"})["view"]["controller"]["snapshot"]["policy"] == policy
            wait_for(lambda: client.script("return document.getElementById('propose-defaults')?.hidden === false && !document.getElementById('propose-defaults').disabled;"), "preset upgrade button")
            client.script("document.getElementById('show-settings').click(); document.getElementById('vault-heading').click(); document.getElementById('propose-defaults').scrollIntoView({block:'center'}); document.getElementById('propose-defaults').click();")
            def proposal():
                return client.message({"kind": "GET_VIEW"})["view"]["controller"]["snapshot"]["vaultState"]["pendingProposal"]
            frozen = wait_for(proposal, "frozen preset proposal")
            assert frozen["candidatePolicy"]["blacklist"] == policy["blacklist"]
            assert client.message({"kind": "CONFIRM_POLICY", "proposalId": frozen["id"]})["result"]["reason"] == "NOT_READY"
            wait_for(lambda: client.script("return document.getElementById('vault-review').textContent.includes('chatgpt.com') && document.getElementById('vault-deadline').textContent.startsWith('Vault wait ');"), "visible frozen review and Vault wait")
            print("PASS reload retained old policy; preset proposal/review did not change permission", flush=True)
            wait_for(lambda: client.script("return document.getElementById('confirm-policy').hidden === false && !document.getElementById('confirm-policy').disabled;"), "Vault readiness", 40)
            assert client.message({"kind": "GET_VIEW"})["view"]["controller"]["snapshot"]["policy"] == policy
            client.script("document.getElementById('confirm-policy').click();")
            wait_for(lambda: proposal() is None, "preset confirmation persisted")
            updated = client.message({"kind": "GET_VIEW"})["view"]["controller"]["snapshot"]
            assert updated["policyRevision"] == initial['snapshot']['policyRevision'] + 1
            policy = updated["policy"]
            assert client.message({"kind": "CONFIRM_POLICY", "proposalId": frozen["id"]})["result"]["type"] == "REJECTED"
            print("PASS explicit native Vault confirmation saved curated defaults and retained manual Blacklist", flush=True)
        if startup['status'] == 'READY' and not arguments.release_upgrade_only:
            assert len(policy['whitelist']) == len(startup['snapshot']['policy']['whitelist']) + 1
        assert ({"root.localhost"} if arguments.release_upgrade_only else {"root.localhost", "chatgpt.com", "canvas.kth.se"}) <= set(policy["whitelist"])
        assert "google.com" not in policy["whitelist"] and "www.google.com" not in policy["whitelist"]
        assert policy["blacklist"] == ["black.localhost"]
        print(f"Firefox {version}: curated setup, real IndexedDB, managed list active ({managed['count']} domains)", flush=True)
        if arguments.subdomain_scope_only:
            from firefox_subdomain_scope import run_subdomain_scope
            result = run_subdomain_scope(client, ui_handle, UI_URL, port, wait_for, hits, run)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.editor_followup_only:
            from firefox_editor_followup import run_editor_followup
            result = run_editor_followup(client, ui_handle, UI_URL, wait_for, run, process.pid, arguments.editor_followup_baseline)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.engineering_review_only:
            from firefox_engineering_review import run_engineering_review
            result = run_engineering_review(client, wait_for, run, process.pid, arguments.engineering_review_baseline)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.performance_audit_only:
            from firefox_performance_audit import run_performance_audit
            result = run_performance_audit(client, ui_handle, UI_URL, port, wait_for, run, process.pid, arguments.performance_baseline)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.site_workflow_only:
            from firefox_site_workflow import run_site_workflow
            result = run_site_workflow(client, ui_handle, wait_for, run, arguments.site_workflow_baseline)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.clock_recovery_only:
            from firefox_clock_recovery import run_clock_recovery
            result = run_clock_recovery(client, ui_handle, port, wait_for, arguments.clock_recovery_baseline)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.storage_reliability_only:
            from firefox_storage_reliability import run_storage_reliability
            result = run_storage_reliability(client, ui_handle, UI_URL, port, wait_for, run, arguments.storage_baseline, arguments.storage_read_baseline)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.internal_fault_only:
            from firefox_internal_fault import run_internal_fault
            result = run_internal_fault(client, ui_handle, UI_URL, port, wait_for, arguments.internal_fault_baseline, run)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.long_reliability_only:
            from firefox_long_reliability import run_long_reliability
            result = run_long_reliability(client, ui_handle, UI_URL, port, wait_for, run, process.pid, arguments.extended_reliability)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.management_ux_only:
            from firefox_management_ux import run_management_ux
            result = run_management_ux(client, ui_handle, UI_URL, port, wait_for, run)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.history_navigation_only:
            from firefox_release_checks import run_history_navigation
            result = run_history_navigation(client, port, wait_for)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.visual_redesign_only:
            from firefox_visual_redesign import run_visual_redesign
            result = run_visual_redesign(client, ui_handle, UI_URL, port, wait_for, run, arguments.visual_redesign_baseline)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.quality_pass_only:
            from firefox_quality_pass import run_quality_pass
            result = run_quality_pass(client, ui_handle, UI_URL, port, wait_for, run, arguments.quality_pass_baseline)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.ui_stability_interactions_only or arguments.ui_stability_indicator_only:
            from firefox_ui_stability_interactions import run_interactions
            result = run_interactions(client, ui_handle, UI_URL, port, wait_for, run, arguments.ui_stability_baseline, arguments.ui_stability_indicator_only)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.ui_stability_only:
            from firefox_ui_stability import run_ui_stability
            result = run_ui_stability(client, ui_handle, UI_URL, port, wait_for, run, arguments.ui_stability_baseline)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.visual_polish_only:
            from firefox_visual_polish import run_visual_polish
            result = run_visual_polish(client, ui_handle, UI_URL, port, wait_for, run, arguments.visual_baseline)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.friend_prototype_only:
            from firefox_friend_prototype import run_friend_prototype
            ui_handle, result = run_friend_prototype(client, ui_handle, UI_URL, port, wait_for, hits, run, startup)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.coherence_only:
            from firefox_coherence import run_coherence
            result = run_coherence(client, ui_handle, UI_URL, port, wait_for, run)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if needs_restart:
            def restart_batch_browser(overlay=True, *, backup=False, restore=False):
                nonlocal process, client, ui_handle
                client.call('Marionette:Quit', flags=['eForceQuit'])
                client.socket.close()
                process.wait(timeout=20)
                # Take a closed-profile copy before the one-way Vault migration.
                # Rollback boots the copy, leaving the migrated profile untouched.
                rollback = run / 'rollback-profile'
                if backup:
                    shutil.copytree(profile, rollback)
                if restore:
                    assert not overlay and rollback.is_dir()
                process = subprocess.Popen([arguments.firefox, '-headless', '-no-remote', '-profile', str(rollback if restore else profile),
                    '-marionette', '--remote-allow-system-access', 'about:blank'], stdout=log, stderr=log, env=environment,
                    creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0)
                client = wait_for(connect, 'restarted Firefox automation', 30)
                client.call('WebDriver:NewSession')
                current_addon = arguments.upgrade_addon_dir if arguments.curated_upgrade_only else arguments.addon_dir
                if overlay:
                    client.call('Addon:Install', path=str(current_addon.resolve()), temporary=True)
                existing_handles = client.call('WebDriver:GetWindowHandles')
                client.call('Marionette:SetContext', value='chrome')
                client.script('gBrowser.selectedTab = gBrowser.addTrustedTab(arguments[0]);', UI_URL)
                client.call('Marionette:SetContext', value='content')
                handle = wait_for(lambda: next((h for h in client.call('WebDriver:GetWindowHandles') if h not in existing_handles), None), 'new control tab after restart')
                client.call('WebDriver:SwitchToWindow', handle=handle)
                wait_for(lambda: client.script('return location.href.split(/#/,1)[0]===arguments[0] && document.readyState==="complete";', UI_URL), 'restarted development UI')
                ui_handle = handle
                return client, handle
            if arguments.settings_only:
                from firefox_settings import run_settings
                result = run_settings(client, wait_for, run, restart_batch_browser, port, configure_policy)
            elif arguments.startup_layout_only:
                from firefox_startup_layout import run_startup_layout
                result = run_startup_layout(client, ui_handle, UI_URL, port, wait_for, run, restart_batch_browser, arguments.startup_layout_baseline)
            elif arguments.release_upgrade_only:
                from firefox_release_checks import run_release_upgrade
                result = run_release_upgrade(client, ui_handle, UI_URL, port, wait_for, restart_batch_browser, arguments.release_baseline_version, json.loads((arguments.addon_dir / 'manifest.json').read_text(encoding='utf-8'))['version'])
            elif arguments.whitelist_removal_only:
                from firefox_whitelist_removal import run_whitelist_removal
                result = run_whitelist_removal(client, ui_handle, UI_URL, port, wait_for, restart_batch_browser)
            elif arguments.curated_upgrade_only:
                from firefox_curated_upgrade import run_curated_upgrade
                result = run_curated_upgrade(client, port, wait_for, restart_batch_browser, configure_policy,
                                             already_applied=arguments.curated_upgrade_applied)
            elif arguments.home_organization_only:
                from firefox_home_organization import run_home_organization
                result = run_home_organization(client, ui_handle, UI_URL, port, wait_for, run, restart_batch_browser)
            else:
                from firefox_destination_batch import run_destination_batch
                result = run_destination_batch(client, ui_handle, UI_URL, wait_for, run, restart_batch_browser)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.ui_reliability_only:
            from firefox_ui_reliability import run_ui_reliability
            result = run_ui_reliability(client, ui_handle, UI_URL, port, wait_for, run)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.destination_polish_only:
            from firefox_destination_polish import run_destination_polish
            result = run_destination_polish(client, ui_handle, UI_URL, port, wait_for, hits, run)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.journey_polish_only:
            from firefox_journey_polish import run_journey_polish
            result = run_journey_polish(client, ui_handle, UI_URL, port, wait_for, hits, run,
                root_departure_probe=arguments.root_departure_probe)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.journey_retry_only or arguments.journey_probe:
            from firefox_journey_retry import run_journey_retry
            result = run_journey_retry(client, ui_handle, UI_URL, port, wait_for, hits, run, probe=arguments.journey_probe)
            (run / 'result.json').write_text(json.dumps({'firefox': version, **result}, indent=2), encoding='utf-8')
            print(f'Artifacts: {run}', flush=True)
            return
        if arguments.productization_only:
            from firefox_productization import run_productization
            ui_handle, product = run_productization(client, ui_handle, UI_URL, port, wait_for, run)
            (run / 'result.json').write_text(json.dumps({'firefox': version, 'productization': product}, indent=2), encoding='utf-8')
            for surface in ['home', 'settings']:
                client.script(f"document.getElementById('show-{surface}').click();")
                wait_for(lambda: client.script("return !document.getAnimations().some(animation => animation.playState === 'running');"), f'{surface} presentation settles')
                shot = client.call('WebDriver:TakeScreenshot', id=None, highlights=[], full=True)
                (run / f'{surface}.png').write_bytes(base64.b64decode(shot))
            print(f'Artifacts: {run}', flush=True)
            return

        denied_id = client.script("""
            const done = arguments[arguments.length - 1];
            browser.tabs.create({url: 'http://doubleclick.net/atlas-synthetic-denial', active: false}).then(tab => done(tab.id));
        """, asynchronous=True)
        def managed_denied():
            current = client.message({"kind": "GET_VIEW"})["view"]
            return next((context for context in current["contexts"] if context["tabId"] == denied_id
                         and context["effect"] == "REMOVED"), None)
        denied = wait_for(managed_denied, "native managed denial")
        assert denied["latest"]["decision"]["reason"] == "MANAGED_BLACKLISTED", denied
        refused = client.message({"kind": "START_ACCESS", "tabId": denied_id})
        assert refused['error'] == 'SCOPE_REVIEW_REQUIRED'
        assert refused['view']['controller']['snapshot']['accessState']['pendingRequests'] == []
        assert refused['view']['controller']['snapshot']['accessState']['grants'] == []
        client.script("""
            const done = arguments[arguments.length - 1]; browser.tabs.remove(arguments[0]).then(() => done(true));
        """, denied_id, asynchronous=True)
        print("PASS native managed denial and blocked Greylist request", flush=True)

        def client_view():
            client.call("WebDriver:SwitchToWindow", handle=ui_handle)
            return client.message({"kind": "GET_VIEW"})["view"]

        # Real chrome-driven ordinary/new-tab and address-bar navigation use the same gate.
        for origin in ["ordinary", "typed"]:
            client.call("Marionette:SetContext", value="chrome")
            client.script("gBrowser.selectedTab = gBrowser.addTrustedTab('about:blank');")
            client.call("Marionette:SetContext", value="content")
            ordinary_handle = client.call("WebDriver:GetWindowHandles")[-1]
            if origin == "typed":
                client.call("Marionette:SetContext", value="chrome")
                client.script("gURLBar.value = arguments[0]; gURLBar.handleCommand();", f"http://root.localhost:{port}/begin-login")
                client.call("Marionette:SetContext", value="content")
            else:
                client.call("WebDriver:SwitchToWindow", handle=ordinary_handle)
                client.call("WebDriver:Navigate", url=f"http://root.localhost:{port}/begin-login")
            context = wait_for(lambda: next((c for c in client_view()["contexts"] if c["displayedHostname"] == "login.localhost"), None),
                               f"{origin} Whitelist authentication redirect")
            assert context["journey"]["rootHostname"] == "root.localhost"
            assert context["journey"]["phase"] == "IN_TRANSIT"
            assert context["latest"]["decision"]["reason"] == "ACTIVE_JOURNEY"
            assert client_view()["controller"]["snapshot"]["accessState"]["grants"] == []
            # Actual address-bar unrelated navigation must not contact the destination.
            before_hits = len(hits)
            client.call("WebDriver:SwitchToWindow", handle=ordinary_handle)
            client.call("Marionette:SetContext", value="chrome")
            client.script("gURLBar.value = arguments[0]; gURLBar.handleCommand();", f"http://unrelated.localhost:{port}/typed")
            client.call("Marionette:SetContext", value="content")
            stopped = wait_for(lambda: next((c for c in client_view()["contexts"] if c["tabId"] == context["tabId"]
                                            and c["hostname"] == "unrelated.localhost" and c["effect"] == "REMOVED"), None),
                               "typed unrelated destination denied")
            assert stopped["latest"]["decision"]["outcome"] == "GREYLIST"
            assert stopped["journey"]["endReason"] == "UNRELATED_NAVIGATION"
            assert ("unrelated.localhost", "/typed") not in hits[before_hits:]
            client.script("const done = arguments[arguments.length - 1]; browser.tabs.remove(arguments[0]).then(() => done(true));",
                          context["tabId"], asynchronous=True)
        print("PASS ordinary/new-tab and actual address-bar Whitelist redirects; typed unrelated target denied without server contact", flush=True)

        opened = client.message({"kind": "OPEN_JOURNEY", "url": f"http://root.localhost:{port}/"})
        assert opened["result"]["type"] == "COMMITTED", opened
        tab_id = opened["tabId"]
        journey_context = next(c["contextId"] for c in opened["view"]["contexts"] if c["tabId"] == tab_id)
        journey_handle = wait_for(lambda: next((handle for handle in client.call("WebDriver:GetWindowHandles")
                                                if handle != ui_handle), None), "Journey tab")

        def view():
            client.call("WebDriver:SwitchToWindow", handle=ui_handle)
            return client.message({"kind": "GET_VIEW"})["view"]

        def journey():
            return next(item for item in view()["controller"]["snapshot"]["journeyState"]["journeys"]
                        if item["contextId"] == journey_context)

        def displayed(host):
            return any(context["tabId"] == tab_id and context["displayedHostname"] == host
                       for context in view()["contexts"])

        def click(identity):
            client.call("WebDriver:SwitchToWindow", handle=journey_handle)
            wait_for(lambda: client.script("return !!document.getElementById(arguments[0]);", identity), "fixture control ready")
            client.script("document.getElementById(arguments[0]).click();", identity)

        wait_for(lambda: displayed("root.localhost"), "root page arrival")
        # Access selection now belongs to the tab-specific route.
        client.call("WebDriver:Navigate", url=f"{UI_URL}?view=access&tab={tab_id}")
        assert journey()["endReason"] == "REACHED", journey()
        click("login")
        wait_for(lambda: displayed("login.localhost"), "provider page arrival")
        first = journey()
        assert first["phase"] == "IN_TRANSIT", first
        assert first["hopCount"] == 1
        click("identity")
        wait_for(lambda: displayed("identity.localhost"), "identity page after HTTP redirect")
        intermediate = journey()
        assert intermediate["phase"] == "IN_TRANSIT"
        assert intermediate["hopCount"] == 2
        assert intermediate["expiresAt"] == first["expiresAt"]
        click("finish")
        wait_for(lambda: journey()["endReason"] == "RETURNED" and displayed("root.localhost"), "return completes Journey and root document arrives")
        snapshot = view()["controller"]["snapshot"]
        assert snapshot["policy"] == policy
        assert snapshot["accessState"]["grants"] == []
        assert journey()["expiresAt"] == first["expiresAt"]
        print("PASS root -> provider -> root redirect -> identity -> root; fixed deadline, no policy/grant changes", flush=True)

        counts = len(hits)
        client.call("WebDriver:SwitchToWindow", handle=journey_handle)
        # Independent access is an address-bar request. A script departure from
        # this loaded Whitelist root intentionally starts a fresh D22 Journey.
        completed_id = journey()["id"]
        client.call("WebDriver:SwitchToWindow", handle=journey_handle)
        client.call("Marionette:SetContext", value="chrome")
        client.script("gURLBar.value = arguments[0]; gURLBar.handleCommand();", f"http://identity.localhost:{port}/after")
        client.call("Marionette:SetContext", value="content")
        wait_for(lambda: any(context["tabId"] == tab_id and context["hostname"] == "identity.localhost"
                            and context["effect"] == "REMOVED" and context["latest"]["type"] == "ASSESSMENT"
                            and context["latest"]["decision"]["outcome"] == "GREYLIST"
                            for context in view()["contexts"]), "post-Journey Greylist UI")
        assert ("identity.localhost", "/after") not in hits[counts:]
        assert journey()["id"] == completed_id and journey()["phase"] == "ENDED"
        selected = next(context for context in view()["contexts"] if context["tabId"] == tab_id)
        assert selected["latest"]["decision"]["outcome"] == "GREYLIST", selected
        print("PASS intermediate access ends; independent server saw no denied /after request", flush=True)

        # Exercise real UI actions. Time availability alone must leave the page blocked.
        client.call("WebDriver:SwitchToWindow", handle=journey_handle)
        wait_for(lambda: client.script("return !!document.querySelector('[data-action=request-access]:enabled:not([hidden])');"), "prepared request button")
        client.script("document.querySelector('[data-action=request-access]').click();")
        request = wait_for(lambda: next((item for item in view()["controller"]["snapshot"]["accessState"]["pendingRequests"]
                                        if item["hostname"] == "identity.localhost"), None), "request saved from UI")
        request_id = request["id"]
        early = client.message({"kind": "CONFIRM_ACCESS", "requestId": request_id})
        assert early["result"]["reason"] == "NOT_READY"
        client.call("WebDriver:SwitchToWindow", handle=journey_handle)
        wait_for(lambda: client.script("return !!document.querySelector('.access-status[data-phase=waiting] .access-countdown')?.textContent;"), "visible countdown")
        client.script("document.querySelector('[data-action=cancel-request]').focus();")
        wait_for(lambda: client.script("return document.querySelector('#pending-access-list').textContent.includes('identity.localhost');"), "verified waiting view")
        mutations = client.script("""
            const done = arguments[arguments.length - 1];
            const count = {major: 0, controls: 0, countdown: 0};
            const observers = [];
            for (const id of ['access-announcement', 'access-title', document.getElementById('temporary-count') ? 'temporary-count' : 'temporary-title', 'pending-access-list']) {
                const observer = new MutationObserver(records => { count.major += records.length; });
                observer.observe(document.getElementById(id), {childList: true, characterData: true, subtree: id !== 'pending-access-list'});
                observers.push(observer);
            }
            const buttons = new MutationObserver(records => { count.controls += records.length; });
            buttons.observe(document.getElementById('access-section'), {subtree: true, attributes: true, attributeFilter: ['disabled']});
            observers.push(buttons);
            const clock = new MutationObserver(records => { count.countdown += records.length; });
            clock.observe(document.querySelector('.access-status[data-phase=waiting] .access-countdown'), {childList: true, subtree: true, characterData: true});
            observers.push(clock);
            setTimeout(() => { observers.forEach(observer => observer.disconnect()); done(count); }, 2500);
        """, asynchronous=True)
        assert mutations["major"] == 0 and mutations["controls"] == 0, mutations
        assert mutations["countdown"] > 0, mutations
        assert client.script("return document.activeElement.matches('[data-action=cancel-request]');"), "polling must preserve focus"
        print("PASS countdown updates without replacing destination rows or blinking headings/buttons", flush=True)
        shot = client.call("WebDriver:TakeScreenshot", id=None, highlights=[], full=True)
        (run / "waiting.png").write_bytes(base64.b64decode(shot))
        wait_for(lambda: next(context for context in view()["contexts"] if context["tabId"] == tab_id)
                 ["latest"].get("decision", {}).get("outcome") == "REQUIRE_CONFIRMATION", "Access cooldown", 15)
        assert view()["controller"]["snapshot"]["accessState"]["grants"] == []
        client.call("WebDriver:SwitchToWindow", handle=journey_handle)
        wait_for(lambda: client.script("return !!document.querySelector('[data-action=allow-access]:enabled:not([hidden])');"), "confirmation button")
        client.script("document.querySelector('[data-action=allow-access]').click();")
        # Allow access only commits the grant. Open the original fixture origin
        # separately so Firefox reaches its loopback port instead of HTTPS 443.
        wait_for(lambda: client.script("return !!document.querySelector('.temporary-row:has([data-phase=active]) [data-action=open-site]:enabled');"),
                 "active grant with a separate Open site action")
        assert any(g['requestId'] == request_id for g in view()['controller']['snapshot']['accessState']['grants'])
        assert not displayed("identity.localhost")
        client.message({"kind": "OPEN_HOME", "tabId": tab_id})
        wait_for(lambda: displayed("identity.localhost"), "explicit open reaches the granted homepage")
        assert client.message({"kind": "CONFIRM_ACCESS", "requestId": request_id})["result"]["type"] == "REJECTED"
        assert ("identity.localhost", "/after") not in hits[counts:]
        client.script("document.getElementById('show-settings').click(); document.querySelector('[data-settings-panel=advanced-settings]')?.click(); document.querySelector('[data-settings-panel=diagnostics], #diagnostics > summary').click();")
        wait_for(lambda: client.script("return document.querySelectorAll('#diagnostic-rows tr').length > 0;"), "visible diagnostics")
        entries = client.message({"kind": "GET_DIAGNOSTICS", "tabId": tab_id})["entries"]
        assert any(item["event"] == "REDIRECT" and item["hostname"] == "identity.localhost" for item in entries)
        assert all('url' not in item for item in entries)
        print("PASS native countdown, focus, explicit Allow access, separate open, duplicate rejection, diagnostics", flush=True)

        # Keep the selected identity after closure; never target another live tab silently.
        extra = client.message({"kind": "OPEN_JOURNEY", "url": f"http://root.localhost:{port}/"})
        extra_id = extra["tabId"]
        # Opening intentionally activates the destination. Control pages pause
        # polling when hidden; return to the actual UI before asserting its list.
        wait_for(lambda: any(c['tabId'] == extra_id and c.get('displayedHostname') == 'root.localhost'
                            for c in view()['contexts']), 'extra destination arrived')
        client.call("WebDriver:SwitchToWindow", handle=ui_handle)
        client.call("WebDriver:Navigate", url=f"{UI_URL}?view=access&tab={extra_id}")
        wait_for(lambda: client.script("return document.getElementById('access-section').checkVisibility();"), "selected tab route")
        client.script("const done=arguments[1]; browser.tabs.remove(arguments[0]).then(() => done(true));", extra_id, asynchronous=True)
        wait_for(lambda: client.script("return document.querySelector('#pending-access-list .temporary-name')?.textContent === 'Tab unavailable';"), "closed selected context")
        assert client.script("return new URLSearchParams(location.search).get('tab') === String(arguments[0]);", extra_id)
        assert client.script("""
            const closed = document.querySelector('#pending-access-list .temporary-row');
            return !closed.querySelector('button:not([hidden])') &&
                !document.querySelector('#pending-access-list :is([data-action=allow-access],[data-action=request-access],[data-action=retry-site]):not([hidden])');
        """), "closing the selected tab must not transfer its actions"
        print("PASS closed tab remains selected without transferring actions to another context", flush=True)

        client.call("WebDriver:SwitchToWindow", handle=ui_handle)
        def directory_categories():
            client.script("document.getElementById('show-sites').click();")
            return wait_for(lambda: client.script("return [...document.querySelectorAll('#sites-categories .category-shortcut')].map(g=>g.dataset.categoryKey).sort();"), "current Sites categories")

        restored_categories = directory_categories()

        # Keep both a grant and a pending request across a real background reload.
        client.call("WebDriver:SwitchToWindow", handle=journey_handle)
        client.script("location.href = arguments[0];", f"http://unknown.localhost:{port}/")
        wait_for(lambda: any(context["tabId"] == tab_id and context["hostname"] == "unknown.localhost"
                            and context["effect"] == "REMOVED" for context in view()["contexts"]), "second Greylist page")
        prepared = client.message({"kind": "PREPARE_ACCESS", "tabId": tab_id})
        scope = next(c for c in prepared['view']['contexts'] if c['tabId'] == tab_id)['accessScope']
        assert scope['status'] == 'READY' and scope['hostnames'] == ['unknown.localhost']
        assert client.message({"kind": "START_ACCESS", "tabId": tab_id, "scopeId": scope['id']})["result"]["type"] == "COMMITTED"
        active = client.message({"kind": "OPEN_JOURNEY", "url": f"http://root.localhost:{port}/begin-login"})
        assert active["result"]["type"] == "COMMITTED"
        wait_for(lambda: any(c["tabId"] == active["tabId"] and c["displayedHostname"] == "login.localhost"
                             for c in view()["contexts"]), "active Journey before reload")
        saved = view()["controller"]["snapshot"]
        client.script("setTimeout(() => browser.runtime.reload(), 0); return true;")
        # Firefox closes extension UI tabs on reload. Reopen the private UI through chrome;
        # its old WebDriver handle is deliberately not treated as a surviving context.
        wait_for(lambda: ui_handle not in client.call("WebDriver:GetWindowHandles"), "old UI closes on reload")
        client.call("Marionette:SetContext", value="chrome")
        client.script("gBrowser.selectedTab = gBrowser.addTrustedTab(arguments[0]);", UI_URL)
        client.call("Marionette:SetContext", value="content")
        ui_handle = client.call("WebDriver:GetWindowHandles")[-1]
        client.call("WebDriver:SwitchToWindow", handle=ui_handle)
        wait_for(lambda: client.script("return location.href.split(/#/,1)[0] === arguments[0] && document.readyState === 'complete';", UI_URL), "reopened UI")

        def recovered():
            try:
                current = view()["controller"]
                if current is None or current["status"] != "READY":
                    return None
                records = current["snapshot"]["journeyState"]["journeys"]
                return current if any(item["id"] == active["result"]["referenceId"]
                                      and item["endReason"] == "CONTEXT_CLOSED" for item in records) else None
            except RuntimeError:
                return None
        restored = wait_for(recovered, "background restart reconciliation", 20)["snapshot"]
        assert restored["accessState"]["grants"] == saved["accessState"]["grants"]
        assert restored["accessState"]["pendingRequests"] == saved["accessState"]["pendingRequests"]
        assert restored["policy"] == policy
        assert view()["managed"]["active"] and view()["managed"]["origin"] == "CACHE"
        assert view()["managed"]["lastAttemptAt"] == managed["lastAttemptAt"]
        print("PASS real background reload: pending/grant deadlines preserved; old Journey binding ended", flush=True)
        client.call("WebDriver:SwitchToWindow", handle=ui_handle)
        assert directory_categories() == restored_categories, "restored curated and custom categories"
        client.script("document.getElementById('show-settings').click(); document.querySelector('[data-settings-panel=advanced-settings]')?.click(); document.querySelector('[data-settings-panel=managed-section], #managed-section > summary').click();")
        wait_for(lambda: client.script("const status=document.getElementById('managed-status'); return status.checkVisibility() && status.textContent.startsWith('Active');"),
                 "restored managed status in UI")
        shot = client.call("WebDriver:TakeScreenshot", id=None, highlights=[], full=True)
        (run / "ui.png").write_bytes(base64.b64decode(shot))
        report = {"firefox": version, "journey": journey(), "requests": hits, "managed": view()["managed"],
                  "checks": ["curated initialization UI", "managed denial", "managed cache restart", "journey", "redirect", "greylist", "confirmation UI", "focus retention", "diagnostics UI", "closed-tab selection", "request withholding", "background restart"]}
        if arguments.existing_policy:
            report["checks"].remove("curated initialization UI")
            report["checks"].extend(["existing policy reload", "preset Vault review", "preset Vault confirmation"])
        if arguments.productization:
            from firefox_productization import run_productization
            ui_handle, report["productization"] = run_productization(client, ui_handle, UI_URL, port, wait_for, run)
            client.call("WebDriver:SwitchToWindow", handle=ui_handle)
            shot = client.call("WebDriver:TakeScreenshot", id=None, highlights=[], full=True)
            (run / "home.png").write_bytes(base64.b64decode(shot))
            client.script("document.getElementById('show-settings').click();")
            shot = client.call("WebDriver:TakeScreenshot", id=None, highlights=[], full=True)
            (run / "settings.png").write_bytes(base64.b64decode(shot))
        (run / "result.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"Artifacts: {run}", flush=True)
    except Exception:
        if arguments.home_organization_only and client is not None:
            try:
                client.call('WebDriver:SwitchToWindow', handle=ui_handle)
                debug = client.script('return {home:document.getElementById("home-layout-status")?.textContent, groups:[...document.querySelectorAll(".service-group")].map(g=>g.dataset.categoryKey),focus:document.activeElement.id,route:location.hash,sites:document.getElementById("site-save-feedback")?.textContent};')
                (run / 'failure-home.json').write_text(json.dumps(debug,indent=2), encoding='utf-8')
                print('Home fixture:', json.dumps(debug), flush=True)
            except Exception:
                pass
        if client is not None:
            try:
                client.call("WebDriver:SwitchToWindow", handle=journey_handle)
                print("Fixture UI state:", json.dumps(client.script("""
                    const confirm = document.querySelector('[data-action=allow-access]');
                    return { phase: document.querySelector('.access-status')?.dataset.phase,
                        selected: new URLSearchParams(location.search).get('tab'),
                        confirmVisible: !!confirm?.checkVisibility(), confirmDisabled: confirm?.disabled };
                """)), flush=True)
                client.call("WebDriver:SwitchToWindow", handle=ui_handle)
                diagnostic = client.message({"kind": "GET_VIEW"})["view"]
                print("Controller status:", (diagnostic.get("controller") or {}).get("status"), flush=True)
                print("Fixture server request count:", len(hits), flush=True)
            except Exception:
                pass
        raise
    finally:
        if client is not None:
            try:
                client.call("Marionette:Quit", flags=["eForceQuit"])
            except (OSError, RuntimeError, ValueError):
                pass
            client.socket.close()
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            process.terminate()
            process.wait(timeout=10)
        server.shutdown()
        if secure_server is not None:
            secure_server.shutdown()
        log.close()


if __name__ == "__main__":
    main()
