"""Run after the Worker fixtures. Use an isolated localhost origin."""
import json
import os
import struct
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path('dist/client').resolve()
manifest = json.loads((root / 'app.webmanifest').read_text())
# Since d7938d2 the manifest scope is "/" (standalone wallet PWA); id stays /app/.
assert manifest['id'] == '/app/' and manifest['scope'] == '/'
assert manifest['start_url'] == '/app/'
assert manifest['display'] == 'standalone'
assert {'192x192', '512x512'} <= {i['sizes'] for i in manifest['icons'] if i['purpose'] == 'any'}
for icon in manifest['icons'] + [{'src':'/images/wallet-180.png','sizes':'180x180'}]:
    raw = (root / icon['src'][1:]).read_bytes()
    assert raw.startswith(b'\x89PNG\r\n\x1a\n')
    assert '%dx%d' % struct.unpack('>II', raw[16:24]) == icon['sizes']

class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        # Older Chromium can leave service-worker fetches online during emulation.
        if getattr(self.server, "disconnected", False):
            self.close_connection = True
            return
        if self.path in ('/app/', '/app/wallet/'):
            self.path = '/test-' + ('home' if self.path == '/app/' else 'wallet') + '-bn.html'
        super().do_GET()

    def end_headers(self):
        self.send_header('Content-Security-Policy', "script-src 'self'")
        super().end_headers()

os.chdir(root)
with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    browser = pw.chromium.launch(executable_path=os.getenv('GP_TEST_CHROME'))
    for path in ('/app/wallet/', '/app/'):
        ctx = browser.new_context(viewport={'width':360,'height':780}, is_mobile=True)
        page = ctx.new_page()
        page.route('**/app/control**', lambda r: r.fulfill(status=401, json={}))
        page.goto(base + path)
        # Poll from the test runner so the page's CSP can keep blocking string evaluation.
        deadline = time.monotonic() + 10
        while not page.evaluate('() => navigator.serviceWorker.controller !== null'):
            assert time.monotonic() < deadline, 'Service worker did not take control'
            time.sleep(0.05)
        assert page.evaluate('async () => (await navigator.serviceWorker.ready).scope') == base + '/app/'
        assert page.evaluate('navigator.serviceWorker.controller.scriptURL') == base + '/app-sw.js'
        cdp = ctx.new_cdp_session(page)
        result = cdp.send('Page.getAppManifest')
        assert not result['errors'] and json.loads(result['data']) == manifest
        print(path, cdp.send('Page.getInstallabilityErrors'))
        assert page.locator('[data-install-wallet]:not([hidden])').count()
        # Since ff6e33e the wallet SW precaches ONLY public static logos/icons (0ms header logo).
        # Authenticated pages, API responses and navigations must never be cached.
        assert page.evaluate('caches.keys()') == ['gp-wallet-assets-v2']
        cached = page.evaluate("async () => (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname)))).flat()")
        assert cached and all(c.startswith('/images/') or c == '/global-pay-favicon.png' or c.startswith('/fonts/') or c.startswith('/_astro/') for c in cached), cached
        server.disconnected = True
        assert page.reload().status == 503
        assert 'Reconnect' in page.inner_text('body')
        ctx.close()
        server.disconnected = False
    browser.close()
    server.shutdown()
