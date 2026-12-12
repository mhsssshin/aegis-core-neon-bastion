"""Automated end-to-end QA for Aegis Core: Neon Bastion.

Runs the production build in headless Chromium across the viewports the
CrazyGames QA checklist names, exercises the full loop (1-click start, move,
dash, combat, level-up, reroll, pause, armory, revive, summary, ad fallbacks)
and asserts there are no console errors and no clipped / overflowing UI.
"""

import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

from server import serve

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'artifacts')
os.makedirs(ART, exist_ok=True)

VIEWPORTS = [
    (821, 462),
    (907, 510),
    (1920, 1080),
    (800, 450),
    (1077, 606),
    (1216, 684),
    (1080, 607),
    (1366, 768),
]

results = []
failures = []


def check(name, ok, detail=''):
    results.append({'check': name, 'ok': bool(ok), 'detail': detail})
    if not ok:
        failures.append(f'{name} :: {detail}')


def layout_report(page):
    return page.evaluate(
        """() => {
        const stage = document.getElementById('stage').getBoundingClientRect();
        const issues = [];
        const els = document.querySelectorAll('#ui *');
        for (const el of els) {
            const st = getComputedStyle(el);
            if (st.display === 'none' || st.visibility === 'hidden') continue;
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 1) continue;
            const label = (el.id || el.className || el.tagName) + ':' + (el.textContent || '').trim().slice(0, 24);
            if (r.left < stage.left - 1 || r.top < stage.top - 1 || r.right > stage.right + 1 || r.bottom > stage.bottom + 1) {
                issues.push('outside-stage ' + label + ' ' + JSON.stringify({l: Math.round(r.left - stage.left), t: Math.round(r.top - stage.top), r: Math.round(stage.right - r.right), b: Math.round(stage.bottom - r.bottom)}));
            }
            if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 2) {
                issues.push('clipped-text ' + label + ' ' + el.scrollWidth + '>' + el.clientWidth);
            }
            if (el.scrollHeight > el.clientHeight + 2 && st.overflow === 'hidden') {
                issues.push('clipped-box ' + label);
            }
        }
        return issues;
    }"""
    )


def new_page(browser, w, h, query='', init_script=None):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
    page = ctx.new_page()
    errors = []
    page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    if init_script:
        page.add_init_script(init_script)
    page.goto(f'http://127.0.0.1:{PORT}/?debug=1{query}', wait_until='load')
    page.wait_for_function('window.__aegis && window.__aegis.ready === true', timeout=10000)
    page.wait_for_timeout(400)
    return ctx, page, errors


def state(page):
    return page.evaluate('window.__aegis.state()')


def settle(page, tries=6):
    """Pick cards until no level-up modal is left (XP can grant several)."""
    for _ in range(tries):
        if page.locator('#levelup-modal.show').count() == 0:
            break
        page.locator('#levelup-modal .card').first.click()
        page.wait_for_timeout(220)
    page.wait_for_timeout(150)


def run_scenario(browser, w, h):
    tag = f'{w}x{h}'
    ctx, page, errors = new_page(browser, w, h)

    # --- title
    check(f'{tag} title PLAY visible', page.locator('#btn-play').is_visible())
    check(f'{tag} title ARMORY visible', page.locator('#btn-armory').is_visible())
    check(f'{tag} title state', state(page)['phase'] == 'TITLE', state(page)['phase'])
    issues = layout_report(page)
    check(f'{tag} title layout', not issues, '; '.join(issues[:6]))
    page.screenshot(path=os.path.join(ART, f'{tag}-title.png'))

    # --- 1 click start
    t0 = time.time()
    page.click('#btn-play')
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=2000)
    check(f'{tag} 1-click start < 2s', time.time() - t0 < 2.0, f'{time.time() - t0:.2f}s')
    page.wait_for_timeout(1200)
    st = state(page)
    check(f'{tag} wave 1 running', st['wave'] == 1 and st['waveTimeLeft'] > 20, json.dumps({'wave': st['wave'], 'left': round(st['waveTimeLeft'], 1)}))
    check(f'{tag} starter weapon', len(st['weapons']) == 1, json.dumps(st['weapons']))
    check(f'{tag} no external links', page.locator('#ui a').count() == 0)

    # --- movement (WASD)
    before = state(page)
    page.keyboard.down('KeyD')
    page.wait_for_timeout(600)
    page.keyboard.up('KeyD')
    after = state(page)
    check(f'{tag} WASD moves player', abs(after['playerX'] - before['playerX']) > 60, f"dx={after['playerX'] - before['playerX']:.1f}")

    # arrows also move
    before = after
    page.keyboard.down('ArrowUp')
    page.wait_for_timeout(400)
    page.keyboard.up('ArrowUp')
    after = state(page)
    check(f'{tag} arrows move player', abs(after['playerY'] - before['playerY']) > 30, f"dy={after['playerY'] - before['playerY']:.1f}")

    # --- dash
    page.keyboard.press('Space')
    page.wait_for_timeout(120)
    mid = state(page)
    check(f'{tag} dash invulnerability', mid['invuln'] > 0 or mid['dashCd'] > 0, json.dumps({'invuln': round(mid['invuln'], 2), 'cd': round(mid['dashCd'], 2)}))
    page.wait_for_timeout(700)

    # --- combat actually happens
    page.wait_for_timeout(2600)
    st = state(page)
    check(f'{tag} enemies spawn', st['enemies'] > 0, str(st['enemies']))
    check(f'{tag} player shoots', st['projectiles'] > 0 or st['kills'] > 0, json.dumps({'proj': st['projectiles'], 'kills': st['kills']}))

    # --- level-up modal
    page.evaluate('window.__aegis.grantXp(80)')
    page.wait_for_selector('#levelup-modal.show', timeout=3000)
    cards = page.locator('#levelup-modal .card').count()
    check(f'{tag} 3 upgrade cards', cards == 3, str(cards))
    issues = layout_report(page)
    check(f'{tag} level-up layout', not issues, '; '.join(issues[:6]))
    page.screenshot(path=os.path.join(ART, f'{tag}-levelup.png'))
    # reroll (free) then pick a card
    page.click('#btn-reroll-free')
    page.wait_for_timeout(150)
    check(f'{tag} free reroll keeps 3 cards', page.locator('#levelup-modal .card').count() == 3)
    page.locator('#levelup-modal .card').first.click()
    page.wait_for_timeout(300)
    settle(page)
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=2000)
    check(f'{tag} card pick resumes combat', True)

    # --- pause / resume + settings
    page.keyboard.press('KeyP')
    page.wait_for_selector('#pause-modal.show', timeout=2000)
    check(f'{tag} pause overlay', True)
    issues = layout_report(page)
    check(f'{tag} pause layout', not issues, '; '.join(issues[:6]))
    page.screenshot(path=os.path.join(ART, f'{tag}-pause.png'))
    page.click('#btn-toggle-shake')
    page.click('#btn-toggle-mute')
    page.wait_for_timeout(120)
    page.click('#btn-resume')
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=2000)
    check(f'{tag} resume returns to combat', True)
    page.keyboard.press('KeyP')
    page.wait_for_selector('#pause-modal.show', timeout=2000)
    # restore settings for the next viewport
    page.click('#btn-toggle-mute')
    page.click('#btn-toggle-shake')
    page.click('#btn-resume')
    page.wait_for_timeout(200)

    # --- armory (from pause -> quit)
    page.keyboard.press('KeyP')
    page.wait_for_selector('#pause-modal.show', timeout=2000)
    page.click('#btn-quit')
    page.wait_for_selector('#title-screen.show', timeout=2000)
    page.click('#btn-armory')
    page.wait_for_selector('#armory-modal.show', timeout=2000)
    upg = page.locator('#armory-modal .upg').count()
    check(f'{tag} armory 6 upgrades', upg == 6, str(upg))
    issues = layout_report(page)
    check(f'{tag} armory layout', not issues, '; '.join(issues[:6]))
    page.screenshot(path=os.path.join(ART, f'{tag}-armory.png'))
    page.click('#tab-chassis')
    page.wait_for_timeout(150)
    check(f'{tag} armory chassis tab', page.locator('#armory-modal .chassis').count() == 3)
    issues = layout_report(page)
    check(f'{tag} chassis layout', not issues, '; '.join(issues[:6]))
    page.screenshot(path=os.path.join(ART, f'{tag}-chassis.png'))
    # buy with granted cores, then back
    page.evaluate('window.__aegis.setCores(5000)')
    page.click('#tab-upgrades')
    page.wait_for_timeout(150)
    page.locator('#armory-modal [data-buy="hull"]').first.click()
    page.wait_for_timeout(200)
    check(f'{tag} armory purchase works', 'Lv 1/10' in page.locator('#armory-modal .upg').first.inner_text(), page.locator('#armory-modal .upg').first.inner_text()[:60])
    page.screenshot(path=os.path.join(ART, f'{tag}-armory-bought.png'))
    page.click('#btn-armory-back')
    page.wait_for_selector('#title-screen.show', timeout=2000)

    # --- revive offer + summary
    page.click('#btn-play')
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=3000)
    page.evaluate('window.__aegis.setWave(3)')
    page.wait_for_timeout(700)
    page.evaluate('window.__aegis.hurt(500)')
    page.wait_for_selector('#revive-modal.show', timeout=3000)
    check(f'{tag} revive offer at wave>=3', True)
    issues = layout_report(page)
    check(f'{tag} revive layout', not issues, '; '.join(issues[:6]))
    page.screenshot(path=os.path.join(ART, f'{tag}-revive.png'))
    page.evaluate('window.__aegis.game.runStats.coresRun = 120')
    cores_before = page.evaluate('window.__aegis.game.save.data.cores')
    page.click('#btn-end-run')
    page.wait_for_selector('#summary-modal.show', timeout=2000)
    check(f'{tag} summary shows after run', True)
    issues = layout_report(page)
    check(f'{tag} summary layout', not issues, '; '.join(issues[:6]))
    page.screenshot(path=os.path.join(ART, f'{tag}-summary.png'))
    page.click('#btn-claim-1x')
    page.wait_for_timeout(250)
    cores_after = page.evaluate('window.__aegis.game.save.data.cores')
    check(f'{tag} core claim 1x banks 120', cores_after - cores_before == 120, f'{cores_before}->{cores_after}')
    check(f'{tag} claim buttons hidden after claim', page.locator('#btn-claim-1x').count() == 0)

    check(f'{tag} console errors == 0', not errors, '; '.join(errors[:5]))
    ctx.close()


def run_ad_mode(browser, mode, w=1280, h=720):
    tag = f'ads={mode}'
    ctx, page, errors = new_page(browser, w, h, query=f'&ads={mode}')
    st = state(page)
    expected = mode == 'mock'
    check(f'{tag} adsAvailable={expected}', st['adsAvailable'] == expected, json.dumps({'env': st['environment'], 'ads': st['adsAvailable']}))

    page.click('#btn-play')
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=2000)
    page.evaluate('window.__aegis.grantXp(80)')
    page.wait_for_selector('#levelup-modal.show', timeout=3000)

    ad_btn = page.locator('#btn-reroll-ad')
    if mode == 'mock':
        check(f'{tag} ad reroll offered', ad_btn.count() == 1 and ad_btn.is_enabled())
        ad_btn.click()
        page.wait_for_selector('#ad-spinner.show', timeout=1000)
        page.wait_for_selector('#ad-spinner.show', state='hidden', timeout=5000)
        page.wait_for_selector('#levelup-modal.show', timeout=3000)
        check(f'{tag} rewarded reroll completes', page.locator('#levelup-modal .card').count() == 3)
    else:
        text = page.locator('#levelup-modal .footer').inner_text()
        check(f'{tag} ad unavailable label', 'unavailable' in text.lower(), text.replace('\n', ' | ')[:80])
        disabled = ad_btn.count() == 0 or ad_btn.is_disabled()
        check(f'{tag} no dead ad button', disabled, text.replace('\n', ' | ')[:80])
        issues = layout_report(page)
        check(f'{tag} layout clean', not issues, '; '.join(issues[:5]))

    settle(page)
    page.wait_for_timeout(300)
    # summary + cores claim fallback
    page.evaluate('window.__aegis.game.runStats.coresRun = 120')
    page.evaluate('window.__aegis.endRun(false)')
    page.wait_for_selector('#summary-modal.show', timeout=2000)
    summary = page.locator('#summary-modal').inner_text()
    if mode == 'mock':
        cores_before = page.evaluate('window.__aegis.game.save.data.cores')
        page.click('#btn-claim-ad')
        page.wait_for_timeout(1800)
        cores_after = page.evaluate('window.__aegis.game.save.data.cores')
        check(f'{tag} rewarded 2x claim banks 240', cores_after - cores_before == 240, f'{cores_before}->{cores_after}')
        check(f'{tag} ad claim removed', page.locator('#btn-claim-1x').count() == 0)
    else:
        check(f'{tag} summary ad label', 'unavailable' in summary.lower(), summary[-120:])
        cores_before = page.evaluate('window.__aegis.game.save.data.cores')
        page.click('#btn-claim-1x')
        page.wait_for_timeout(250)
        cores_after = page.evaluate('window.__aegis.game.save.data.cores')
        check(f'{tag} 1x claim fallback banks 120', cores_after - cores_before == 120, f'{cores_before}->{cores_after}')
    page.screenshot(path=os.path.join(ART, f'summary-{mode}.png'))
    check(f'{tag} console errors == 0', not errors, '; '.join(errors[:5]))
    ctx.close()


def run_midgame(browser):
    """Midgame ad fires on PLAY AGAIN (after the first run) and never chains after a rewarded ad."""
    ctx, page, errors = new_page(browser, 1280, 720, query='&ads=mock')
    page.click('#btn-play')
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=2000)
    page.wait_for_timeout(500)
    page.evaluate(
        "window.__aegis.game.save.data.plays = 2;"
        "window.__aegis.game.lastMidgameAt = -1e9;"
        "window.__aegis.game.lastRewardedAt = -1e9;"
    )
    page.evaluate('window.__aegis.endRun(false)')
    page.wait_for_selector('#summary-modal.show', timeout=2000)
    page.click('#btn-play-again')
    page.wait_for_selector('#ad-spinner.show', timeout=1500)
    ad_shown = True
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=6000)
    check('midgame ad plays on PLAY AGAIN', ad_shown)
    page.wait_for_timeout(400)
    # A rewarded ad right before PLAY AGAIN must suppress the midgame ad (no chaining).
    page.evaluate(
        "window.__aegis.game.lastRewardedAt = performance.now() / 1000;"
        "window.__aegis.game.lastMidgameAt = -1e9;"
    )
    page.evaluate('window.__aegis.endRun(false)')
    page.wait_for_selector('#summary-modal.show', timeout=2000)
    page.click('#btn-play-again')
    page.wait_for_timeout(600)
    chained = page.locator('#ad-spinner.show').count() > 0
    check('midgame suppressed after rewarded (no chaining)', not chained)
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=4000)
    check('midgame console errors == 0', not errors, '; '.join(errors[:5]))
    ctx.close()


def run_hz(browser, hz):
    """Frame-rate independence: wave clock must track wall time at 60 and 144Hz."""
    interval = 1000 / hz
    script = f"""
    (() => {{
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), {interval});
      window.cancelAnimationFrame = (id) => clearTimeout(id);
    }})();
    """
    ctx, page, errors = new_page(browser, 1280, 720, init_script=script)
    page.click('#btn-play')
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=2000)
    page.wait_for_timeout(500)
    t0 = page.evaluate('performance.now()')
    w0 = state(page)['waveTimeLeft']
    page.wait_for_timeout(3000)
    t1 = page.evaluate('performance.now()')
    w1 = state(page)['waveTimeLeft']
    wall = (t1 - t0) / 1000.0
    game = w0 - w1
    delta = abs(game - wall)
    check(f'{hz}Hz wave clock matches wall time', delta < 0.35, f'wall={wall:.2f}s game={game:.2f}s delta={delta:.2f}s')
    ctx.close()


TOUCH_JS = """
(sel) => {
  const canvas = document.getElementById('game');
  const r = canvas.getBoundingClientRect();
  const sx = r.left + r.width * 0.26;
  const sy = r.top + r.height * 0.62;
  const mk = (type, x, y) => {
    const t = new Touch({ identifier: 7, target: canvas, clientX: x, clientY: y, pageX: x, pageY: y });
    const ev = new TouchEvent(type, {
      touches: type === 'touchend' ? [] : [t],
      targetTouches: type === 'touchend' ? [] : [t],
      changedTouches: [t],
      bubbles: true,
      cancelable: true,
    });
    canvas.dispatchEvent(ev);
  };
  if (sel === 'start') { mk('touchstart', sx, sy); mk('touchmove', sx + 70, sy); }
  if (sel === 'move') { mk('touchmove', sx + 70, sy); }
  if (sel === 'end') { mk('touchend', sx + 70, sy); }
  return true;
}
"""


def run_mobile(browser):
    """Touch: floating joystick moves the ship and the DASH button fires."""
    ctx = browser.new_context(viewport={'width': 800, 'height': 450}, device_scale_factor=1, has_touch=True)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.goto(f'http://127.0.0.1:{PORT}/?debug=1', wait_until='load')
    page.wait_for_function('window.__aegis && window.__aegis.ready', timeout=10000)
    page.click('#btn-play')
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=2000)
    page.wait_for_timeout(700)
    before = state(page)
    page.evaluate(TOUCH_JS, 'start')
    page.wait_for_timeout(700)
    mid = state(page)
    check('mobile joystick active', page.evaluate('window.__aegis.game.input.joystick.active') is True)
    check('mobile joystick moves ship', mid['playerX'] - before['playerX'] > 40, f"dx={mid['playerX'] - before['playerX']:.0f}")
    joystick_hint = page.evaluate('window.__aegis.game.input.touchSeen')
    check('mobile input mode detected', joystick_hint is True)
    check('mobile DASH button visible', page.locator('#mobile-dash').is_visible())
    page.locator('#mobile-dash').tap()
    page.wait_for_timeout(150)
    after = state(page)
    check('mobile DASH triggers dash', after['dashCd'] > 0 or after['invuln'] > 0, json.dumps({'cd': round(after['dashCd'], 2)}))
    page.evaluate(TOUCH_JS, 'end')
    issues = layout_report(page)
    check('mobile layout clean', not issues, '; '.join(issues[:5]))
    page.screenshot(path=os.path.join(ART, 'mobile-800x450.png'))
    check('mobile console errors == 0', not errors, '; '.join(errors[:5]))
    ctx.close()


def run_locale(browser):
    """Korean locale renders fully within the smallest supported viewport."""
    ctx = browser.new_context(viewport={'width': 821, 'height': 462}, device_scale_factor=1)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{PORT}/?debug=1&lang=ko', wait_until='load')
    page.wait_for_function('window.__aegis && window.__aegis.ready', timeout=10000)
    page.wait_for_timeout(400)
    title = page.locator('#title-screen').inner_text()
    check('ko title localized', '플레이' in title and '격납고' in title, title.replace('\n', ' | ')[:80])
    issues = layout_report(page)
    check('ko title layout clean', not issues, '; '.join(issues[:5]))
    page.screenshot(path=os.path.join(ART, 'ko-title-821x462.png'))
    page.click('#btn-play')
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=2000)
    page.evaluate('window.__aegis.grantXp(60)')
    page.wait_for_selector('#levelup-modal.show', timeout=3000)
    modal = page.locator('#levelup-modal').inner_text()
    check('ko level-up localized', '업그레이드' in modal or '레벨' in modal, modal.replace('\n', ' | ')[:80])
    issues = layout_report(page)
    check('ko level-up layout clean', not issues, '; '.join(issues[:5]))
    page.screenshot(path=os.path.join(ART, 'ko-levelup-821x462.png'))
    check('ko console errors == 0', not errors, '; '.join(errors[:5]))
    ctx.close()


def run_progression(browser):
    """Wave 1-10 progression: bosses, elite chest, victory and Endless unlock."""
    ctx, page, errors = new_page(browser, 1280, 720)
    page.click('#btn-play')
    page.evaluate('window.__aegis.godMode()')

    # Wave 3: Elite Warden + treasure chest
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=2000)
    page.evaluate('window.__aegis.setWave(3)')
    page.wait_for_timeout(9200)
    check('progression elite spawns on wave 3', page.evaluate('window.__aegis.eliteCount()') > 0, str(page.evaluate('window.__aegis.eliteCount()')))
    page.screenshot(path=os.path.join(ART, 'progression-wave3-elite.png'))

    # Wave 5: Prism Warden boss
    page.evaluate('window.__aegis.clearEnemies()')
    page.evaluate('window.__aegis.setWave(5)')
    page.wait_for_timeout(800)
    check('progression boss1 on wave 5', page.evaluate('window.__aegis.bossCount()') == 1)
    page.wait_for_timeout(2600)
    page.screenshot(path=os.path.join(ART, 'progression-wave5-boss1.png'))
    page.evaluate('window.__aegis.damageBoss(999999)')
    page.wait_for_timeout(500)
    settle(page)
    page.wait_for_timeout(600)
    st = state(page)
    check('progression wave 5 -> 6', st['wave'] == 6, json.dumps({'wave': st['wave'], 'phase': st['phase']}))
    check('progression boss1 happytime/no crash', st['phase'] == 'PLAYING')

    # Wave 10: Omega Construct -> victory + endless unlock
    page.evaluate('window.__aegis.clearEnemies()')
    page.evaluate('window.__aegis.setWave(10)')
    page.wait_for_timeout(900)
    check('progression boss2 on wave 10', page.evaluate('window.__aegis.bossCount()') == 1)
    page.wait_for_timeout(2400)
    page.screenshot(path=os.path.join(ART, 'progression-wave10-boss2.png'))
    page.evaluate('window.__aegis.damageBoss(999999)')
    page.wait_for_timeout(600)
    settle(page)
    page.wait_for_timeout(500)
    try:
        page.wait_for_selector('#summary-modal.show', timeout=4000)
    except Exception:
        print('DEBUG state:', json.dumps(state(page)))
    txt = page.locator('#summary-modal').inner_text()
    check('progression victory summary', page.locator('#summary-modal .verdict.win').count() == 1, txt[:60].replace('\n', ' | '))
    check('progression endless unlocked', page.locator('#btn-endless').count() == 1)
    issues = layout_report(page)
    check('progression summary layout', not issues, '; '.join(issues[:5]))
    page.screenshot(path=os.path.join(ART, 'progression-victory.png'))
    page.click('#btn-endless')
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=3000)
    st = state(page)
    check('progression endless starts at wave 11', st['wave'] == 11 and st['endless'], json.dumps({'wave': st['wave']}))

    # restart from pause keeps working
    page.keyboard.press('KeyP')
    page.wait_for_selector('#pause-modal.show', timeout=2000)
    page.click('#btn-restart')
    page.wait_for_function("window.__aegis.state().phase === 'PLAYING'", timeout=3000)
    st = state(page)
    check('progression restart resets run', st['phase'] == 'PLAYING' and st['kills'] == 0 and st['level'] == 1, json.dumps({'wave': st['wave'], 'kills': st['kills']}))

    check('progression console errors == 0', not errors, '; '.join(errors[:5]))
    ctx.close()


def run_onboarding(browser):
    """First level-up must arrive naturally within 25s of pressing PLAY."""
    ctx, page, errors = new_page(browser, 1280, 720)
    page.click('#btn-play')
    t0 = time.time()
    reached = False
    while time.time() - t0 < 26:
        if page.locator('#levelup-modal.show').count() > 0:
            reached = True
            break
        page.keyboard.down('KeyD')
        page.wait_for_timeout(400)
        page.keyboard.up('KeyD')
        page.keyboard.down('KeyA')
        page.wait_for_timeout(400)
        page.keyboard.up('KeyA')
    st = state(page)
    check('onboarding first level-up within 25s', reached, f't={time.time() - t0:.1f}s level={st["level"]} kills={st["kills"]}')
    check('onboarding player alive', st['playerHp'] > 0, json.dumps({'hp': st['playerHp']}))
    check('onboarding kills happened', st['kills'] >= 3, str(st['kills']))
    page.screenshot(path=os.path.join(ART, 'onboarding-first-levelup.png'))
    check('onboarding console errors == 0', not errors, '; '.join(errors[:5]))
    ctx.close()


def main():
    global PORT
    httpd, PORT = serve()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--disable-gpu', '--no-sandbox', '--lang=en-US'])
            for (w, h) in VIEWPORTS:
                print(f'--- viewport {w}x{h}')
                run_scenario(browser, w, h)
            for mode in ('blocked', 'mock'):
                print(f'--- ads {mode}')
                run_ad_mode(browser, mode)
            for hz in (60, 144):
                print(f'--- {hz}Hz')
                run_hz(browser, hz)
            print('--- progression')
            run_progression(browser)
            print('--- onboarding')
            run_onboarding(browser)
            print('--- mobile touch')
            run_mobile(browser)
            print('--- korean locale')
            run_locale(browser)
            print('--- midgame ad')
            run_midgame(browser)
            browser.close()
    finally:
        httpd.shutdown()

    passed = sum(1 for r in results if r['ok'])
    print(f'\n{passed}/{len(results)} checks passed')
    for f in failures:
        print('FAIL:', f)
    with open(os.path.join(ART, 'e2e-results.json'), 'w') as fh:
        json.dump({'results': results, 'failures': failures, 'passed': passed, 'total': len(results)}, fh, indent=2)
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
