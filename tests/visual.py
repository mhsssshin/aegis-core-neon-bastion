import os
import json, sys
from playwright.sync_api import sync_playwright
from server import serve
httpd, port = serve()
try:
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--disable-gpu', '--no-sandbox', '--lang=en-US'])
        for (w,h) in [(1920,1080),(821,462)]:
            pg=b.new_page(viewport={'width':w,'height':h})
            errs=[]
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(f'http://127.0.0.1:{port}/?debug=1')
            pg.wait_for_function('window.__aegis && window.__aegis.ready')
            pg.click('#btn-play'); pg.evaluate('window.__aegis.godMode()')
            pg.evaluate('window.__aegis.setWave(8)')
            pg.wait_for_timeout(14000)
            # keep picking cards if a level-up modal opened
            for _ in range(8):
                if pg.locator('#levelup-modal.show').count():
                    pg.locator('#levelup-modal .card').first.click(); pg.wait_for_timeout(200)
                else: break
            pg.wait_for_timeout(1500)
            st=pg.evaluate('window.__aegis.state()')
            print(w,h,json.dumps({k:st[k] for k in ('fps','enemies','projectiles','particles','wave','level','kills')}))
            pg.screenshot(path=f'tests/artifacts/visual-{w}x{h}-wave8.png')
            pg.close()
        b.close()
finally:
    httpd.shutdown()
