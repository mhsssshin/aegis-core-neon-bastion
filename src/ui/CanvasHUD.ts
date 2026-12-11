import { VIEW_W, clamp, formatNumber, formatTime, TAU } from '../core/math';
import { t } from '../game/data/locales';
import type { Game } from '../game/Game';
import { GamePhase } from '../game/GameState';

const FONT = "'Segoe UI', 'Noto Sans', 'Noto Sans KR', 'Liberation Sans', Arial, sans-serif";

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
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(142,164,199,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * r), h - 2);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * r), Math.max(1, (h - 2) * 0.4));
}

/** Canvas HUD: hull / core bars, wave + boss bars, cores, mute + pause. */
export class CanvasHUD {
  constructor(private game: Game) {}

  render(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    if (g.phase !== GamePhase.TITLE) this.drawHud(ctx, g);
    this.drawDamageTexts(ctx, g);
    this.drawJoystick(ctx, g);
    this.drawHint(ctx, g);
    this.drawVignette(ctx, g);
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

    // --- top-left: hull / core / level (18px body, 22px values)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = 'rgba(142,164,199,0.95)';
    ctx.fillText(t('hudHull'), 24, 30);
    ctx.textAlign = 'right';
    ctx.font = `800 22px ${FONT}`;
    ctx.fillStyle = p.hp / p.maxHp < 0.3 ? '#FB7185' : '#E6F1FF';
    ctx.fillText(`${Math.ceil(p.hp)} / ${Math.round(p.maxHp)}`, 300, 30);
    bar(ctx, 24, 36, 276, 14, p.hp / p.maxHp, p.hp / p.maxHp < 0.3 ? '#FB7185' : '#00F0FF');

    ctx.textAlign = 'left';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = 'rgba(250,204,21,0.9)';
    ctx.fillText(t('hudCore'), 24, 70);
    ctx.textAlign = 'right';
    ctx.font = `800 22px ${FONT}`;
    ctx.fillStyle = c.hp / c.maxHp < 0.3 ? '#FB7185' : '#FEF08A';
    ctx.fillText(`${Math.ceil(c.hp)} / ${Math.round(c.maxHp)}`, 300, 70);
    bar(ctx, 24, 76, 276, 12, c.hp / c.maxHp, c.hp / c.maxHp < 0.3 ? '#FB7185' : '#FACC15');

    ctx.textAlign = 'left';
    ctx.font = `800 18px ${FONT}`;
    ctx.fillStyle = '#8EA4C7';
    ctx.fillText(`${t('hudLevel')} ${g.level}`, 24, 108);
    ctx.textAlign = 'right';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = 'rgba(142,164,199,0.85)';
    ctx.fillText(`${Math.ceil(g.xp)} / ${g.xpNeeded} XP`, 300, 108);
    bar(ctx, 24, 114, 276, 8, g.xp / g.xpNeeded, '#4ADE80');

    // --- top-center: wave + timer or boss bar
    ctx.textAlign = 'center';
    ctx.font = `900 36px ${FONT}`;
    ctx.fillStyle = '#EAFBFF';
    const total = g.endless ? '\u221e' : '10';
    ctx.fillText(`${t('wave')} ${g.waveDirector.wave} / ${total}`, VIEW_W / 2, 44);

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
    ctx.font = `900 26px ${FONT}`;
    ctx.fillStyle = '#FBBF24';
    ctx.fillText(formatNumber(g.save.data.cores), mb.x - 16, 60);

    this.drawIconButton(ctx, mb.x, mb.y, mb.w, mb.h, 'mute', g.save.data.muted);
    this.drawIconButton(ctx, pb.x, pb.y, pb.w, pb.h, 'pause', false);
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
    ctx.fillStyle = 'rgba(8,16,30,0.82)';
    ctx.strokeStyle = 'rgba(0,240,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 9);
    ctx.fill();
    ctx.stroke();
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
      ctx.font = `900 ${d.size}px ${FONT}`;
      ctx.fillStyle = d.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 3;
      ctx.strokeText(d.text, d.x, d.y);
      ctx.fillText(d.text, d.x, d.y);
      ctx.globalAlpha = 1;
    }
  }

  private drawHint(ctx: CanvasRenderingContext2D, g: Game): void {
    if (g.phase !== GamePhase.PLAYING) return;
    if (g.hintTimer <= 0) return;
    const hint = g.input.touchSeen ? t('hintMobile') : t('hintDesktop');
    const timer = g.hintTimer;
    const alpha = clamp(timer / 1.4, 0, 1) * 0.85;
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = 'rgba(230,241,255,0.92)';
    ctx.fillText(hint, VIEW_W / 2, 470);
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

  private drawJoystick(ctx: CanvasRenderingContext2D, g: Game): void {
    const j = g.input.joystick;
    if (!j.active) return;
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = '#00F0FF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(j.ox, j.oy, 58, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,240,255,0.28)';
    ctx.beginPath();
    ctx.arc(j.ox + j.x * 58, j.oy + j.y * 58, 24, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
