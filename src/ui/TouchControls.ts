import { JOY_RADIUS } from '../core/InputManager';
import { formatTime } from '../core/math';
import { t } from '../game/data/locales';
import type { Game } from '../game/Game';
import { GamePhase } from '../game/GameState';

/** seconds of steering after which the first-time tip has done its job */
const TIP_DRAG_S = 1.5;
const TIP_MAX_S = 8;

/**
 * Touch-only chrome: the visible virtual stick, a thumb-sized pause button, the one-time
 * control tip and the readable HUD under the game strip on portrait screens.
 */
export class TouchControls {
  private stick: HTMLElement;
  private knob: HTMLElement;
  private pauseBtn: HTMLButtonElement;
  private tip: HTMLElement;
  private hud: HTMLElement;
  private hudText = '';
  private tipTime = 0;
  private tipDrag = 0;
  private last = 0;

  constructor(
    private game: Game,
    root: HTMLElement,
    private touchCapable: () => boolean,
  ) {
    // the stick lives in screen coordinates, outside the scaled stage
    this.stick = document.createElement('div');
    this.stick.id = 'stick';
    this.stick.style.width = this.stick.style.height = `${JOY_RADIUS * 2}px`;
    this.stick.innerHTML = `<i class="up"></i><i class="down"></i><i class="left"></i><i class="right"></i><b></b><span>${t('stickLabel')}</span>`;
    document.body.appendChild(this.stick);
    this.knob = this.stick.querySelector('b') as HTMLElement;

    this.pauseBtn = document.createElement('button');
    this.pauseBtn.id = 'touch-pause';
    this.pauseBtn.setAttribute('aria-label', t('pauseBtn'));
    this.pauseBtn.innerHTML = '<i></i><i></i>';
    this.pauseBtn.addEventListener('click', () => this.game.pauseGame());
    root.appendChild(this.pauseBtn);

    this.tip = document.createElement('div');
    this.tip.id = 'touch-tip';
    this.tip.innerHTML = `<strong>${t('tipTitle')}</strong><span>${t('tipMove')}</span><span>${t('tipDash')}</span><button class="btn ghost" id="btn-tip-skip">${t('tipSkip')}</button>`;
    root.appendChild(this.tip);
    this.tip.querySelector('button')?.addEventListener('click', () => this.dismissTip());

    this.hud = document.createElement('div');
    this.hud.id = 'portrait-hud';
    root.appendChild(this.hud);
  }

  private dismissTip(): void {
    this.game.save.data.touchTipSeen = true;
    this.game.save.save();
    this.tip.classList.remove('show');
  }

  frame(): void {
    const g = this.game;
    const now = performance.now();
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;

    const touch = this.touchCapable();
    const playing = g.phase === GamePhase.PLAYING;
    document.body.classList.toggle('touch', touch);
    this.pauseBtn.classList.toggle('show', touch && playing);

    const tipUp = touch && playing && !g.save.data.touchTipSeen;
    this.tip.classList.toggle('show', tipUp);
    if (tipUp) {
      this.tipTime += dt;
      if (g.input.joystick.active && (g.input.joystick.x || g.input.joystick.y)) this.tipDrag += dt;
      if (this.tipDrag >= TIP_DRAG_S || this.tipTime >= TIP_MAX_S) this.dismissTip();
    }

    this.drawStick(touch && playing);
    this.drawHud(playing);
  }

  private drawStick(visible: boolean): void {
    this.stick.classList.toggle('show', visible);
    if (!visible) return;
    const j = this.game.input.joystick;
    let x = j.ox;
    let y = j.oy;
    if (!j.active) {
      // resting position: bottom left of the game, or left of the thumb zone in portrait
      const portrait = document.body.classList.contains('portrait');
      const r = document.getElementById('stage')!.getBoundingClientRect();
      x = portrait ? window.innerWidth * 0.3 : r.left + r.width * 0.14;
      y = portrait ? window.innerHeight * 0.78 : r.top + r.height * 0.74;
    }
    this.stick.classList.toggle('active', j.active);
    this.stick.style.transform = `translate(${x - JOY_RADIUS}px, ${y - JOY_RADIUS}px)`;
    const kx = j.active ? j.x : 0;
    const ky = j.active ? j.y : 0;
    this.knob.style.transform = `translate(${kx * JOY_RADIUS}px, ${ky * JOY_RADIUS}px)`;
  }

  private drawHud(playing: boolean): void {
    const g = this.game;
    const show = playing && document.body.classList.contains('portrait');
    this.hud.classList.toggle('show', show);
    if (!show) return;
    const bar = (label: string, value: number, max: number, color: string) => `
      <div class="row"><span>${label}</span>
        <div class="bar"><i style="width:${Math.round((100 * Math.max(0, value)) / Math.max(1, max))}%;background:${color}"></i></div>
        <b>${Math.ceil(value)}</b></div>`;
    const boss = g.waveDirector.def.boss;
    const html = `
      <div class="head"><span>${t('hudWaveShort', { n: g.waveDirector.wave })}${boss ? ` · ${t('bossLabel')}` : ` · ${formatTime(Math.ceil(g.waveDirector.timeLeft))}`}</span><span>${t('hudLevel')} ${g.level}</span></div>
      ${bar(t('hudHull'), g.player.hp, g.player.maxHp, '#00F0FF')}
      ${bar(t('hudCore'), g.core.hp, g.core.maxHp, '#FACC15')}
      ${bar('XP', g.xp, g.xpNeeded, '#4ADE80')}`;
    if (html !== this.hudText) {
      this.hudText = html;
      this.hud.innerHTML = html;
    }
  }
}
