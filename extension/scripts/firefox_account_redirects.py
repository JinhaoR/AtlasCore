"""Reproduce the observed Journey and optional-download interaction with local HTML."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import time


def verify(client, harness, expect_block):
    root, chooser, callback = 'root.localhost', 'chooser.localhost', 'auth.provider.localhost'
    policy = {'whitelist': [root], 'whitelistSubdomains': ['provider.localhost'], 'blacklist': []}
    proposal = client.message({'kind': 'PROPOSE_POLICY', 'candidatePolicy': policy})
    pending = proposal['view']['controller']['snapshot']['vaultState']['pendingProposal']
    harness.wait_for(lambda: time.time() * 1000 >= pending['readyAt'], 'fixture Vault wait', 40)
    assert client.message({'kind': 'CONFIRM_POLICY', 'proposalId': pending['id']})['result']['type'] == 'COMMITTED'
    delivered = []

    class Page(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def redirect(self, host, path):
            self.send_response(302)
            self.send_header('Location', url(host, path))
            self.end_headers()

        def do_GET(self):
            host = self.headers['Host'].split(':')[0]
            # Traverse the scoped host before showing the chooser. The callback
            # then returns to the Journey root while the chooser is still loaded.
            if host == callback and self.path == '/choose':
                self.redirect(chooser, '/')
                return
            if self.path.startswith('/step-'):
                step = int(self.path.removeprefix('/step-'))
                if step < 6:
                    self.redirect(chooser if step < 4 else callback, f'/step-{step + 1}')
                    return
                delivered.append(host)
            link = url(callback, '/choose') if host == root else url(chooser, '/step-0')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html')
            self.end_headers()
            self.wfile.write(f'<title>Local fixture</title><a id="next" href="{link}">Continue</a>'.encode())

    with ThreadingHTTPServer(('127.0.0.1', 0), Page) as server:
        def url(host, path):
            return f'http://{host}:{server.server_port}{path}'

        Thread(target=server.serve_forever, daemon=True).start()
        try:
            ui = client.call('WebDriver:GetWindowHandle')
            tab = client.call('WebDriver:NewWindow', type='tab')['handle']
            client.call('WebDriver:SwitchToWindow', handle=tab)
            client.call('WebDriver:Navigate', url=url(root, '/'))
            for source in [root, chooser]:
                client.call('WebDriver:SwitchToWindow', handle=ui)
                harness.wait_for(lambda: any(c['displayedHostname'] == source for c in
                    client.message({'kind': 'GET_VIEW'})['view']['contexts']), 'ordinary document arrival')
                client.call('WebDriver:SwitchToWindow', handle=tab)
                link = client.call('WebDriver:FindElement', using='css selector', value='#next')
                client.call('WebDriver:ElementClick', id=link['element-6066-11e4-a52e-4f735466cecf'])
            client.call('WebDriver:SwitchToWindow', handle=ui)

            def observed():
                events = client.message({'kind': 'GET_DIAGNOSTICS', 'tabId': None})['entries']
                limit = next((e for e in events if e['hostname'] == callback and e['reason'] == 'DOWNLOAD_REDIRECT_LIMIT'), None)
                if not limit:
                    return None
                return next((e for e in events if e['tabId'] == limit['tabId'] and e['navigationId'] == limit['navigationId']
                             and e['event'] == ('CONTENT_REMOVED' if expect_block else 'ARRIVED')), None)

            event = harness.wait_for(observed, 'final scoped callback', 15)
            assert event['reason'] == ('RECHECK_REQUIRED' if expect_block else 'WHITELISTED_SCOPE'), event['reason']
            assert delivered == ([] if expect_block else [callback])
            return {'finalHost': callback, 'event': event['event'], 'reason': event['reason'], 'delivered': bool(delivered)}
        finally:
            server.shutdown()
