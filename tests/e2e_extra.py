"""Extra browser E2E cases for v1.1: a full 10-wave run with real card picks, kill combo +
milestone cores, wave/boss banners, orbital blades, performance under load, corrupted saves,
resizes, input spam during modals.   CHROME=<chrome.exe> python tests/e2e_extra.py
"""
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import serve  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

KEY = 'aegis_core_save_v1'
PORT = 0
results = []


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('  ok   ' if ok else '  FAIL ') + name + (f' :: {detail}' if detail and not ok else ''))


def new_page(browser, w=1280, h=720, raw_save=None):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, locale='en-US')
    if raw_save is not None:
        ctx.add_init_script(f"if(!sessionStorage.getItem('x')){{localStorage.setItem({json.dumps(KEY)}, {json.dumps(raw_save)});sessionStorage.setItem('x','1')}}")
    page = ctx.new_page()
    page.errs = []
    page.on('pageerror', lambda e: page.errs.append(str(e)))
    page.on('console', lambda m: page.errs.append(m.text) if m.type == 'error' else None)
    page.goto(f'http://127.0.0.1:{PORT}/?debug=1')
    page.wait_for_function('window.__aegis && window.__aegis.ready === true', timeout=10000)
    page.wait_for_timeout(300)
    return page


def st(page):
    return page.evaluate('window.__aegis.state()')


def pick_cards(page, prefer=None, tries=8, fallback=None):
    picked = []
    for _ in range(tries):
        if page.locator('#levelup-modal.show').count() == 0:
            break
        cards = page.locator('#levelup-modal .card')
        idx = 0
        if prefer:
            names = [cards.nth(i).inner_text() for i in range(cards.count())]
            found = False
            for i, n in enumerate(names):
                if any(p.lower() in n.lower() for p in prefer):
                    idx = i
                    found = True
                    break
            if not found and fallback:
                for i, n in enumerate(names):
                    if any(f.lower() in n.lower() for f in fallback):
                        idx = i
                        break
        picked.append(cards.nth(idx).inner_text().split('\n')[1] if cards.count() else '?')
        cards.nth(idx).click()
        page.wait_for_timeout(120)
    return picked


def t_full_run(browser):
    page = new_page(browser)
    page.click('#btn-play')
    page.evaluate('window.__aegis.godMode()')
    keys = ['KeyW', 'KeyD', 'KeyS', 'KeyA']
    min_fps = 999
    max_particles = 0
    waves_seen = set()
    t0 = time.time()
    k = 0
    while time.time() - t0 < 170:
        s = st(page)
        if s['phase'] == 'SUMMARY' or s['victory']:
            break
        if s['phase'] == 'LEVELUP' or page.locator('#levelup-modal.show').count():
            pick_cards(page, prefer=['Blade', 'Tesla', 'Missile', 'Frost'])
            continue
        if s['phase'] == 'PLAYING':
            waves_seen.add(s['wave'])
            # skip the waiting: jump to the next wave every ~9 s, clearing the field but keeping bosses honest
            if (time.time() - t0) > 9 * len(waves_seen) and s['wave'] < 10:
                page.evaluate('window.__aegis.clearEnemies()')
                page.evaluate(f"window.__aegis.setWave({s['wave'] + 1})")
            if s['wave'] in (5, 10) and page.evaluate('window.__aegis.bossCount()') > 0:
                page.evaluate('window.__aegis.damageBoss(400)')
            min_fps = min(min_fps, s['fps'] or 999) if (time.time() - t0) > 3 else min_fps
            max_particles = max(max_particles, s['particles'])
        key = keys[k % 4]
        page.keyboard.down(key)
        page.wait_for_timeout(220)
        page.keyboard.up(key)
        if k % 7 == 0:
            page.keyboard.press('Space')
        k += 1
    s = st(page)
    check('full run: reached wave 10', 10 in waves_seen, sorted(waves_seen))
    check('full run: victory summary shown', s['victory'] or s['phase'] == 'SUMMARY', {x: s[x] for x in ('phase', 'wave', 'victory')})
    check('full run: picked weapons were added', len(s['weapons']) >= 2, s['weapons'])
    check('full run: fps stayed >= 45 under load', min_fps >= 45, min_fps)
    check('full run: particle pool bounded', max_particles < 3000, max_particles)
    check('full run: no console errors', not page.errs, page.errs[:3])
    page.context.close()


def t_combo_banner(browser):
    page = new_page(browser)
    page.click('#btn-play')
    page.wait_for_timeout(300)
    b = page.evaluate('window.__aegis.game.banner && window.__aegis.game.banner.text')
    check('banner: wave banner on run start', bool(b), b)
    page.evaluate('window.__aegis.godMode()')
    # kill 25 enemies inside the combo window: milestone pays +3 cores
    page.evaluate('''(() => { const g = window.__aegis.game;
        for (let i = 0; i < 25; i++) { const e = g.spawnEnemy('swarmer', 300 + i * 20, 200, 1, 1); g.damageEnemy(e, 9999, {}); } })()''')
    page.wait_for_timeout(100)
    s = page.evaluate('({ combo: window.__aegis.game.combo, best: window.__aegis.game.bestCombo, cores: window.__aegis.state().coresRun })')
    check('combo: 25 quick kills counted', s['combo'] >= 25 and s['best'] >= 25, s)
    check('combo: milestone bonus cores added', s['cores'] >= 3, s)
    # auto-fire keeps killing spawns, so test the window directly: no kill for longer than the window -> 0
    page.evaluate('window.__aegis.clearEnemies(); window.__aegis.game.comboTimer = 0.05')
    page.wait_for_timeout(120)
    c2 = page.evaluate('window.__aegis.game.combo')
    check('combo: resets when the window runs out', c2 <= 2, c2)
    page.evaluate("window.__aegis.spawnBoss('boss1')")
    page.wait_for_timeout(150)
    b2 = page.evaluate('window.__aegis.game.banner && window.__aegis.game.banner.text')
    check('banner: boss warning banner', b2 == 'WARNING', b2)
    page.evaluate('window.__aegis.endRun(false)')
    page.wait_for_timeout(600)
    page.locator('#summary-modal .btn', has_text='PLAY AGAIN').first.click()
    page.wait_for_timeout(400)
    s3 = page.evaluate('({ combo: window.__aegis.game.combo, best: window.__aegis.game.bestCombo })')
    check('combo: cleared on a new run', s3['combo'] == 0 and s3['best'] == 0, s3)
    check('combo/banner: no console errors', not page.errs, page.errs[:3])
    page.context.close()


def t_blades(browser):
    page = new_page(browser)
    page.click('#btn-play')
    page.evaluate('window.__aegis.godMode()')
    got = False
    for _ in range(12):
        page.evaluate('window.__aegis.grantXp(400)')
        page.wait_for_timeout(150)
        picked = pick_cards(page, prefer=['Orbital Blades'], fallback=['PASSIVE', 'UPGRADE'])
        if any('Blade' in p for p in picked):
            got = True
            break
    check('blades: card offered and picked', got)
    # leftover XP can queue more level-ups (cheaper since v1.2.1): clear them so the game is running again
    page.evaluate('window.__aegis.game.xp = 0')
    for _ in range(6):
        if page.locator('#levelup-modal.show').count() == 0:
            break
        pick_cards(page, prefer=['PASSIVE', 'UPGRADE'])
        page.evaluate('window.__aegis.game.xp = 0')
    a0 = page.evaluate('window.__aegis.game.combat.bladeAngle')
    page.wait_for_timeout(500)
    a1 = page.evaluate('window.__aegis.game.combat.bladeAngle')
    check('blades: orbit animates', abs(a1 - a0) > 0.01, (a0, a1))
    # an enemy parked on the blade orbit must take damage
    page.evaluate('''(() => { const g = window.__aegis.game; window.__bt = g.spawnEnemy('breaker', g.player.x + 70, g.player.y, 1, 1); window.__bt.speed = 0; })()''')
    hp0 = page.evaluate('window.__bt.hp')
    page.wait_for_timeout(1200)
    hp1 = page.evaluate('window.__bt.active ? window.__bt.hp : -1')
    check('blades: shred enemies on the orbit', hp1 < hp0, (hp0, hp1))
    check('blades: no console errors', not page.errs, page.errs[:3])
    page.context.close()


def t_corrupt(browser):
    cases = ['{bad', '[]', '"s"', '{"cores":"lots","armory":{"hull":"x","weapon":99},"unlocked":"all","chassis":"tank","bestWave":null,"muted":"yes"}', '{"version":7,"cores":1e400}']
    for raw in cases:
        page = new_page(browser, raw_save=raw)
        ok = True
        try:
            cores = page.evaluate('window.__aegis.game.save.data.cores')
            arm = page.evaluate('window.__aegis.game.save.data.armory')
            ok = isinstance(cores, (int, float)) and cores == cores and all(isinstance(v, (int, float)) and 0 <= v <= 10 for v in arm.values())
            page.click('#btn-play')
            page.wait_for_timeout(500)
            s = st(page)
            ok = ok and s['phase'] == 'PLAYING' and s['playerHp'] == s['playerHp'] and s['playerMaxHp'] > 0
        except Exception as e:  # noqa: BLE001
            ok = False
            page.errs.append(str(e)[:120])
        check(f'corrupt save {raw[:18]!r}: sane values, playable', ok and not page.errs, page.errs[:2])
        page.context.close()


def t_resize_spam(browser):
    page = new_page(browser)
    page.click('#btn-play')
    page.evaluate('window.__aegis.godMode()')
    bad = []
    for w, h in [(800, 450), (1920, 1080), (600, 900), (1366, 768), (821, 462), (1280, 720)]:
        page.set_viewport_size({'width': w, 'height': h})
        page.wait_for_timeout(200)
        r = page.evaluate("(() => { const c = document.getElementById('game').getBoundingClientRect(); return [c.left, c.top, c.right, c.bottom] })()")
        if r[0] < -1 or r[1] < -1 or r[2] > w + 1 or r[3] > h + 1:
            bad.append((w, h, r))
    check('resize: canvas stays inside every viewport', not bad, bad)
    # mash keys while the level-up modal is open, then keep playing
    page.evaluate('window.__aegis.grantXp(60)')
    page.wait_for_timeout(200)
    for _ in range(6):
        for key in ['Escape', 'KeyP', 'Space', 'Digit1', 'Enter', 'KeyM', 'KeyM', 'Escape']:
            page.keyboard.press(key)
            page.wait_for_timeout(20)
    page.wait_for_timeout(200)
    pick_cards(page)
    if page.locator('#pause-modal.show').count():
        page.keyboard.press('Escape')
        page.wait_for_timeout(200)
    if page.locator('#pause-modal.show').count():
        page.locator('#pause-modal .btn').first.click()
        page.wait_for_timeout(200)
    s = st(page)
    x0 = s['playerX']
    page.keyboard.down('KeyD'); page.wait_for_timeout(400); page.keyboard.up('KeyD')
    s2 = st(page)
    check('spam: still playable after key mash in modals', s2['phase'] == 'PLAYING' and s2['playerX'] != x0, {x: s2[x] for x in ('phase', 'playerX')})
    check('resize/spam: no console errors', not page.errs, page.errs[:3])
    page.context.close()


def main():
    global PORT
    httpd, PORT = serve()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox', '--lang=en-US'])
        only = [a for a in sys.argv[1:]]
        for fn in (t_combo_banner, t_blades, t_corrupt, t_resize_spam, t_full_run):
            if only and fn.__name__ not in only:
                continue
            print('---', fn.__name__)
            try:
                fn(browser)
            except Exception as e:  # noqa: BLE001
                check(fn.__name__ + ' (exception)', False, str(e)[:300])
        browser.close()
    httpd.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'{len(results) - len(bad)}/{len(results)} checks passed')
    for n, _, d in bad:
        print(' -', n, '::', d)
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
