import './style.css';
import { AudioManager } from './core/AudioManager';
import { Engine } from './core/Engine';
import { InputManager } from './core/InputManager';
import { SaveManager } from './core/SaveManager';
import { setLocale } from './game/data/locales';
import { Game } from './game/Game';
import { CrazyGamesAdapter } from './sdk/CrazyGamesAdapter';
import { OverlayUI } from './ui/OverlayUI';

async function boot(): Promise<void> {
  const canvas = document.getElementById('game') as HTMLCanvasElement | null;
  const stage = document.getElementById('stage');
  if (!canvas || !stage) throw new Error('Game canvas is missing from the page');

  // Uniform 16:9 scaling: the logical stage is always 1280x720.
  const layout = () => {
    const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    stage.style.transform = `scale(${scale})`;
  };
  layout();
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', layout);

  const params = new URLSearchParams(window.location.search);

  const sdk = new CrazyGamesAdapter();
  sdk.loadingStart();
  await sdk.init();
  // CrazyGames locale, with an explicit override for QA builds (?lang=ko).
  setLocale(params.get('lang') ?? sdk.locale);

  const save = new SaveManager(sdk);
  save.load();

  const audio = new AudioManager();
  audio.setMuted(save.data.muted);

  const engine = new Engine(canvas);
  const input = new InputManager(canvas);
  const game = new Game({ engine, input, audio, sdk, save });
  const ui = new OverlayUI(game);
  game.ui = ui;
  game.applySettings();
  ui.showTitle();

  const resumeAudio = () => audio.resume();
  window.addEventListener('pointerdown', resumeAudio, { once: true });
  window.addEventListener('keydown', resumeAudio, { once: true });
  window.addEventListener('touchstart', resumeAudio, { once: true });

  // warm up the bundled fonts used by the canvas HUD (non-blocking)
  try {
    void document.fonts.load('900 24px Orbitron');
    void document.fonts.load('700 16px "Exo 2"');
  } catch {
    /* ignore */
  }
  engine.start();
  sdk.loadingStop();

  // QA hook, enabled only with ?debug=1 (used by the automated E2E suite).
  if (params.get('debug') === '1') {
    (window as any).__aegis = {
      game,
      state: () => game.debugState(),
      grantXp: (n: number) => game.debugGrantXp(n),
      setCores: (n: number) => {
        game.save.data.cores = n;
        game.save.save();
        game.ui?.refresh();
      },
      setWave: (n: number) => {
        game.waveDirector.start(n);
        game.runStats.wave = n;
      },
      hurt: (n: number) => {
        game.player.invuln = 0;
        game.damagePlayer(n);
      },
      endRun: (win: boolean) => game.endRun(win),
      spawnBoss: (kind: 'boss1' | 'boss2') => {
        const e = game.spawnEnemy(kind, game.core.x, 200, 1, 1);
        game.waveDirector.trackBoss(e);
        game.onBossSpawned(e);
      },
      clearEnemies: () => {
        for (const e of game.enemyPool.items) e.active = false;
      },
      damageBoss: (n: number) => {
        for (const e of game.enemyPool.items) {
          if (e.active && e.boss) game.damageEnemy(e, n, {});
        }
      },
      bossCount: () => game.enemyPool.items.filter((e) => e.active && e.boss).length,
      coreBoost: (k: number) => {
        game.debugCoreBoost = k;
      },
      hideHud: (v: boolean) => {
        game.debugHideHud = v;
      },
      godMode: () => {
        game.debugInvincible = true;
        game.player.hp = game.player.maxHp;
      },
      chestCount: () => game.gems.items.filter((g) => g.active && g.kind === 'chest').length,
      eliteCount: () => game.enemyPool.items.filter((e) => e.active && e.elite).length,
      ready: true,
    };
  }
}

boot().catch((err) => {
  console.error('[AegisCore] boot failed', err);
  const el = document.getElementById('ui');
  if (el) {
    el.innerHTML =
      '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#ff9fb4;font:20px sans-serif">Failed to start. Please reload.</div>';
  }
});
