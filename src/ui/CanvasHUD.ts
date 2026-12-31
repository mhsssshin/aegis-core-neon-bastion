import { VIEW_W, clamp, formatNumber, formatTime } from '../core/math';
import { t } from '../game/data/locales';
import { HURT_FLASH, type Game } from '../game/Game';
import { synergyList } from '../game/systems/UpgradeSystem';
import { GamePhase } from '../game/GameState';

const FONT = "'Exo 2', 'Segoe UI', 'Noto Sans KR', 'Malgun Gothic', Arial, sans-serif";
const HEAD = "Orbitron, 'Exo 2', 'Segoe UI', 'Noto Sans KR', 'Malgun Gothic', Arial, sans-serif";

/** chamfered dark-glass HUD plate */
function plate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, accent: string, cut = 10): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(16,24,44,0.88)');
  g.addColorStop(1, 'rgba(6,10,22,0.82)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,150,200,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + cut, y + 0.5);
  ctx.lineTo(x + Math.min(w, 90), y + 0.5);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 8;
  ctx.stroke();
  ctx.restore();
}

function bar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  color: string,
  bg = 'rgba(6,12,24,0.85)',
): void {
  const r = clamp(ratio, 0, 1);
  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  const fw = Math.max(0, (w - 2) * r);
  if (fw > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.3, color);
    g.addColorStop(1, color);
    ctx.fillStyle = g;
    ctx.fillRect(x + 1, y + 1, fw, h - 2);
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = 'rgba(2,6,14,0.55)';
  const seg = Math.max(8, Math.round(w / 20));
  for (let sx = x + seg; sx < x + w - 1; sx += seg) ctx.fillRect(sx, y + 1, 1.5, h - 2);
  ctx.strokeStyle = 'rgba(142,164,199,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.restore();
}

/** Canvas HUD: hull / core bars, wave + boss bars, cores, mute + pause. */
export class CanvasHUD {
  private hurtGradient: CanvasGradient | null = null;

  constructor(private game: Game) {}

  render(ctx: CanvasRenderingContext2D): void {
    if (this.game.debugHideHud) return; // QA/store capture only (?debug=1)
    const g = this.game;
    if (g.phase !== GamePhase.TITLE) this.drawHud(ctx, g);
    this.drawDamageTexts(ctx, g);
    if (g.phase !== GamePhase.TITLE) {
      this.drawCombo(ctx, g);
      this.drawBanner(ctx, g);
    }
    this.drawHint(ctx, g);
    this.drawVignette(ctx, g);
    this.drawHurtFlash(ctx, g);
  }

  private drawHud(ctx: CanvasRenderingContext2D, g: Game): void {
    const p = g.player;
    const c = g.core;

    // Top scrim keeps the HUD readable when enemies stream in from the edge.
    const scrim = ctx.createLinearGradient(0, 0, 0, 122);
    scrim.addColorStop(0, 'rgba(4,8,18,0.92)');
    scrim.addColorStop(0.72, 'rgba(4,8,18,0.72)');
    scrim.addColorStop(1, 'rgba(4,8,18,0)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, 1280, 122);
    plate(ctx, 12, 8, 302, 124, '#00F0FF');

    // --- top-left: hull / core / level (18px body, 22px values)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 15px ${HEAD}`;
    ctx.fillStyle = 'rgba(142,164,199,0.95)';
    ctx.fillText(t('hudHull'), 24, 30);
    ctx.textAlign = 'right';
    ctx.font = `800 22px ${FONT}`;
    ctx.fillStyle = p.hp / p.maxHp < 0.3 ? '#FB7185' : '#E6F1FF';
    ctx.fillText(`${Math.ceil(p.hp)} / ${Math.round(p.maxHp)}`, 300, 30);
    bar(ctx, 24, 36, 276, 14, p.hp / p.maxHp, p.hp / p.maxHp < 0.3 ? '#FB7185' : '#00F0FF');

    ctx.textAlign = 'left';
    ctx.font = `700 15px ${HEAD}`;
    ctx.fillStyle = 'rgba(250,204,21,0.9)';
    ctx.fillText(t('hudCore'), 24, 70);
    ctx.textAlign = 'right';
    ctx.font = `800 22px ${FONT}`;
    ctx.fillStyle = c.hp / c.maxHp < 0.3 ? '#FB7185' : '#FEF08A';
    ctx.fillText(`${Math.ceil(c.hp)} / ${Math.round(c.maxHp)}`, 300, 70);
    bar(ctx, 24, 76, 276, 12, c.hp / c.maxHp, c.hp / c.maxHp < 0.3 ? '#FB7185' : '#FACC15');

    ctx.textAlign = 'left';
    ctx.font = `800 15px ${HEAD}`;
    ctx.fillStyle = '#8EA4C7';
    ctx.fillText(`${t('hudLevel')} ${g.level}`, 24, 108);
    ctx.textAlign = 'right';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = 'rgba(142,164,199,0.85)';
    ctx.fillText(`${Math.ceil(g.xp)} / ${g.xpNeeded} XP`, 300, 108);
    bar(ctx, 24, 114, 276, 8, g.xp / g.xpNeeded, '#4ADE80');

    // --- top-center: wave + timer or boss bar
    ctx.textAlign = 'center';
    ctx.font = `900 32px ${HEAD}`;
    const total = g.endless ? '∞' : '10';
    const waveText = `${t('wave')} ${g.waveDirector.wave} / ${total}`;
    ctx.save();
    ctx.shadowColor = '#00F0FF';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#EAFBFF';
    ctx.fillText(waveText, VIEW_W / 2, 44);
    ctx.restore();

    const boss = g.enemies.find((e) => e.active && e.boss);
    if (boss) {
      ctx.font = `700 18px ${FONT}`;
      ctx.fillStyle = '#FB7185';
      ctx.fillText(`${t('bossLabel')} \u00b7 ${boss.def.name.toUpperCase()}`, VIEW_W / 2, 68);
      bar(ctx, VIEW_W / 2 - 240, 76, 480, 12, boss.hp / boss.maxHp, '#FF2A6D');
    } else if (!g.waveDirector.def.boss) {
      ctx.font = `700 22px ${FONT}`;
      ctx.fillStyle = 'rgba(142,164,199,0.95)';
      ctx.fillText(formatTime(Math.ceil(g.waveDirector.timeLeft)), VIEW_W / 2, 74);
    }

    // --- top-right: cores + mute/pause buttons
    const mb = g.muteButton;
    const pb = g.pauseButton;
    ctx.textAlign = 'right';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = 'rgba(251,191,36,0.85)';
    ctx.fillText(t('coresLabel'), mb.x - 16, 30);
    ctx.font = `900 24px ${HEAD}`;
    ctx.save();
    ctx.shadowColor = '#FBBF24';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#FDE68A';
    ctx.fillText(formatNumber(g.save.data.cores), mb.x - 16, 60);
    ctx.restore();
    const ix = mb.x - 16 - ctx.measureText(formatNumber(g.save.data.cores)).width - 16;
    ctx.save();
    ctx.translate(ix, 51);
    ctx.rotate(Math.PI / 4);
    const ig = ctx.createLinearGradient(-6, -6, 6, 6);
    ig.addColorStop(0, '#FFF7C2');
    ig.addColorStop(0.5, '#FBBF24');
    ig.addColorStop(1, '#92400E');
    ctx.fillStyle = ig;
    ctx.shadowColor = '#FBBF24';
    ctx.shadowBlur = 10;
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();

    this.drawIconButton(ctx, mb.x, mb.y, mb.w, mb.h, 'mute', g.save.data.muted);
    this.drawIconButton(ctx, pb.x, pb.y, pb.w, pb.h, 'pause', false);
    this.drawSynergies(ctx, g);
  }

  /** compact build tracker under the hull plate: only the evolutions the run has started */
  private drawSynergies(ctx: CanvasRenderingContext2D, g: Game): void {
    let y = 140;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 15px ${FONT}`;
    for (const s of synergyList(g)) {
      if (!s.weaponLv && !s.passiveLv) continue;
      const status = s.evolved ? t('synEvolved') : s.ready ? t('synReady') : `${s.weaponLv}/5 ${s.passiveLv ? '✓' : '✗'}`;
      const line = `${s.shape} ${t('w_' + s.evoId)}  ${status}`;
      ctx.fillStyle = 'rgba(4,8,18,0.72)';
      ctx.fillRect(12, y, ctx.measureText(line).width + 20, 22);
      ctx.fillStyle = s.ready || s.evolved ? '#FEF08A' : s.color;
      ctx.fillText(line, 22, y + 16);
      y += 25;
    }
  }

  private drawIconButton(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    icon: 'mute' | 'pause',
    off: boolean,
  ): void {
    const bgr = ctx.createLinearGradient(0, y, 0, y + h);
    bgr.addColorStop(0, 'rgba(26,38,64,0.95)');
    bgr.addColorStop(1, 'rgba(8,14,28,0.95)');
    ctx.fillStyle = bgr;
    ctx.strokeStyle = 'rgba(0,240,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x + 3, y + 2, w - 6, h * 0.4);
    ctx.strokeStyle = off ? '#FB7185' : '#D6F8FF';
    ctx.fillStyle = off ? '#FB7185' : '#D6F8FF';
    const cx = x + w / 2;
    const cy = y + h / 2;
    if (icon === 'pause') {
      ctx.fillRect(cx - 7, cy - 9, 5, 18);
      ctx.fillRect(cx + 2, cy - 9, 5, 18);
    } else {
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 4);
      ctx.lineTo(cx - 4, cy - 4);
      ctx.lineTo(cx + 2, cy - 9);
      ctx.lineTo(cx + 2, cy + 9);
      ctx.lineTo(cx - 4, cy + 4);
      ctx.lineTo(cx - 10, cy + 4);
      ctx.closePath();
      ctx.fill();
      if (off) {
        ctx.beginPath();
        ctx.moveTo(cx + 5, cy - 8);
        ctx.lineTo(cx + 12, cy + 8);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx + 3, cy, 8, -0.9, 0.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 3, cy, 12, -0.7, 0.7);
        ctx.stroke();
      }
    }
  }

  private drawDamageTexts(ctx: CanvasRenderingContext2D, g: Game): void {
    ctx.textAlign = 'center';
    for (const d of g.damageTexts.items) {
      if (!d.active) continue;
      const a = clamp(d.life / d.maxLife, 0, 1);
      ctx.globalAlpha = a;
      const age = d.maxLife - d.life;
      const pop = age < 0.08 ? 0.5 + (age / 0.08) * 0.8 : age < 0.16 ? 1.3 - ((age - 0.08) / 0.08) * 0.3 : 1;
      ctx.font = `900 ${Math.round(d.size * pop * 0.85)}px ${HEAD}`;
      ctx.fillStyle = d.color;
      ctx.strokeStyle = 'rgba(4,6,14,0.9)';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeText(d.text, d.x, d.y);
      ctx.fillText(d.text, d.x, d.y);
      ctx.globalAlpha = 1;
    }
  }

  private drawCombo(ctx: CanvasRenderingContext2D, g: Game): void {
    if (g.combo < 5) return;
    const k = clamp(g.comboTimer / 2.2, 0, 1);
    const x = 1256;
    const y = 128;
    ctx.save();
    ctx.textAlign = 'right';
    ctx.font = `900 34px ${HEAD}`;
    const col = g.combo >= 100 ? '#FF2A6D' : g.combo >= 50 ? '#FDE047' : g.combo >= 25 ? '#FBBF24' : '#7DF9FF';
    ctx.shadowColor = col;
    ctx.shadowBlur = 14;
    ctx.fillStyle = col;
    ctx.fillText(`${g.combo}`, x, y);
    ctx.shadowBlur = 0;
    ctx.font = `700 13px ${HEAD}`;
    ctx.fillStyle = 'rgba(230,241,255,0.8)';
    ctx.fillText(t('combo'), x, y + 18);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 90, y + 24, 90, 4);
    ctx.fillStyle = col;
    ctx.fillRect(x - 90 * k, y + 24, 90 * k, 4);
    ctx.restore();
  }

  private drawBanner(ctx: CanvasRenderingContext2D, g: Game): void {
    const b = g.banner;
    if (!b) return;
    const tin = clamp(b.t / 0.25, 0, 1);
    const tout = clamp((b.dur - b.t) / 0.4, 0, 1);
    const a = Math.min(tin, tout);
    const cy = 250;
    ctx.save();
    ctx.globalAlpha = a;
    // band
    const bandH = 92 * (0.4 + 0.6 * tin);
    const grad = ctx.createLinearGradient(0, 0, VIEW_W, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.2, 'rgba(4,8,18,0.82)');
    grad.addColorStop(0.8, 'rgba(4,8,18,0.82)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, cy - bandH / 2, VIEW_W, bandH);
    ctx.fillStyle = b.color;
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 12;
    const lw = VIEW_W * 0.6 * tin;
    ctx.fillRect(VIEW_W / 2 - lw / 2, cy - bandH / 2, lw, 2);
    ctx.fillRect(VIEW_W / 2 - lw / 2, cy + bandH / 2 - 2, lw, 2);
    // warning stripes for boss
    if (b.color === '#FF2A6D') {
      ctx.shadowBlur = 0;
      ctx.globalAlpha = a * 0.35;
      for (let i = -2; i < 26; i++) {
        const x = i * 52 + ((b.t * 120) % 52);
        ctx.beginPath();
        ctx.moveTo(x, cy - bandH / 2);
        ctx.lineTo(x + 24, cy - bandH / 2);
        ctx.lineTo(x + 24 - 14, cy - bandH / 2 + 10);
        ctx.lineTo(x - 14, cy - bandH / 2 + 10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = a;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const scale = 1 + (1 - tin) * 0.4;
    ctx.translate(VIEW_W / 2, cy - 10);
    ctx.scale(scale, scale);
    ctx.font = `900 44px ${HEAD}`;
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(b.text, 0, 0);
    ctx.shadowBlur = 0;
    ctx.font = `700 16px ${HEAD}`;
    ctx.fillStyle = b.color;
    ctx.fillText(b.sub, 0, 32);
    ctx.restore();
  }

  private drawHint(ctx: CanvasRenderingContext2D, g: Game): void {
    if (g.phase !== GamePhase.PLAYING) return;
    if (g.hintTimer <= 0 || g.input.touchSeen) return; // touch has its own tip (TouchControls)
    const hint = t('hintDesktop');
    const timer = g.hintTimer;
    const alpha = clamp(timer / 1.4, 0, 1) * 0.85;
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.font = `700 17px ${HEAD}`;
    const hw = ctx.measureText(hint).width + 40;
    ctx.fillStyle = 'rgba(4,8,18,0.75)';
    ctx.fillRect(VIEW_W / 2 - hw / 2, 590, hw, 34);
    ctx.fillStyle = '#00F0FF';
    ctx.fillRect(VIEW_W / 2 - hw / 2, 590, 3, 34);
    ctx.fillStyle = 'rgba(230,241,255,0.95)';
    ctx.fillText(hint, VIEW_W / 2, 613);
    ctx.globalAlpha = 1;
  }

  private drawVignette(ctx: CanvasRenderingContext2D, g: Game): void {
    const p = g.player;
    const ratio = p.hp / p.maxHp;
    if (ratio > 0.32) return;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 220);
    const a = (1 - ratio / 0.32) * 0.45 * (0.6 + 0.4 * pulse);
    const grad = ctx.createRadialGradient(VIEW_W / 2, 400, 320, VIEW_W / 2, 400, 760);
    grad.addColorStop(0, 'rgba(255,42,109,0)');
    grad.addColorStop(1, `rgba(255,42,109,${a})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1280, 720);
  }

  /** the ship took a hit: red edges that fade once (no strobing; a new hit restarts, never stacks) */
  private drawHurtFlash(ctx: CanvasRenderingContext2D, g: Game): void {
    if (g.hurtFlash <= 0 || g.phase !== GamePhase.PLAYING) return;
    // cached: building the gradient every frame is wasted work
    if (!this.hurtGradient) {
      const grad = ctx.createRadialGradient(VIEW_W / 2, 360, 250, VIEW_W / 2, 360, 740);
      grad.addColorStop(0, 'rgba(255,20,50,0)');
      grad.addColorStop(0.6, 'rgba(255,20,50,0.3)');
      grad.addColorStop(1, 'rgba(255,20,50,0.85)');
      this.hurtGradient = grad;
    }
    ctx.save();
    ctx.globalAlpha = g.hurtFlash / HURT_FLASH;
    ctx.fillStyle = this.hurtGradient;
    ctx.fillRect(-30, -30, VIEW_W + 60, 780);
    ctx.strokeStyle = '#FF2038';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, VIEW_W - 14, 706);
    ctx.restore();
  }
}
