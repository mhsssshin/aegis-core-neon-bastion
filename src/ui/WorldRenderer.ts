import { TAU, VIEW_H, VIEW_W, clamp } from '../core/math';
import { ENEMIES } from '../game/data/enemies';
import type { Enemy } from '../game/entities/Enemy';
import type { Game } from '../game/Game';
import { ARENA } from '../game/Game';

function hexToRgba(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

/**
 * Draws the arena, entities and effects. Everything is procedural vector art
 * (no sprite sheets), rendered into a 1280x720 logical space.
 */
export class WorldRenderer {
  private bg: HTMLCanvasElement;
  private glowCache = new Map<string, HTMLCanvasElement>();
  private time = 0;

  constructor(private game: Game) {
    this.bg = document.createElement('canvas');
    this.bg.width = VIEW_W;
    this.bg.height = VIEW_H;
    this.paintBackground();
  }

  private paintBackground(): void {
    const g = this.bg.getContext('2d');
    if (!g) return;
    g.fillStyle = '#0A0E1A';
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    const vignette = g.createRadialGradient(VIEW_W / 2, VIEW_H * 0.55, 120, VIEW_W / 2, VIEW_H * 0.55, 780);
    vignette.addColorStop(0, 'rgba(22,32,56,0.35)');
    vignette.addColorStop(1, 'rgba(2,4,10,0.95)');
    g.fillStyle = vignette;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    // Hex-ish grid.
    g.strokeStyle = 'rgba(22,32,56,0.95)';
    g.lineWidth = 1;
    const step = 48;
    for (let x = 0; x <= VIEW_W; x += step) {
      g.beginPath();
      g.moveTo(x + 0.5, 0);
      g.lineTo(x + 0.5, VIEW_H);
      g.stroke();
    }
    for (let y = 0; y <= VIEW_H; y += step) {
      g.beginPath();
      g.moveTo(0, y + 0.5);
      g.lineTo(VIEW_W, y + 0.5);
      g.stroke();
    }

    // Arena frame.
    g.strokeStyle = 'rgba(0,240,255,0.18)';
    g.lineWidth = 2;
    g.strokeRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
    g.strokeStyle = 'rgba(0,240,255,0.07)';
    g.strokeRect(ARENA.left + 14, ARENA.top + 14, ARENA.right - ARENA.left - 28, ARENA.bottom - ARENA.top - 28);

    // Corner brackets.
    g.strokeStyle = 'rgba(0,240,255,0.5)';
    g.lineWidth = 3;
    const b = 26;
    const corners: [number, number, number, number][] = [
      [ARENA.left, ARENA.top, 1, 1],
      [ARENA.right, ARENA.top, -1, 1],
      [ARENA.left, ARENA.bottom, 1, -1],
      [ARENA.right, ARENA.bottom, -1, -1],
    ];
    for (const [x, y, sx, sy] of corners) {
      g.beginPath();
      g.moveTo(x + b * sx, y);
      g.lineTo(x, y);
      g.lineTo(x, y + b * sy);
      g.stroke();
    }
  }

  private glow(color: string): HTMLCanvasElement {
    const cached = this.glowCache.get(color);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, hexToRgba(color, 0.85));
      grad.addColorStop(0.35, hexToRgba(color, 0.3));
      grad.addColorStop(1, hexToRgba(color, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
    }
    this.glowCache.set(color, c);
    return c;
  }

  private drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1): void {
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.glow(color), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }

  render(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    this.time += 1 / 60;

    ctx.drawImage(this.bg, 0, 0);

    this.drawCorePad(ctx);
    this.drawCore(ctx);
    this.drawFloorEffects(ctx);
    this.drawGems(ctx);
    this.drawTurrets(ctx);
    this.drawEnemies(ctx);
    this.drawPlayer(ctx);
    this.drawProjectiles(ctx);
    this.drawTopEffects(ctx);
    this.drawParticles(ctx);
  }

  // ---------------------------------------------------------------- floor

  private drawCorePad(ctx: CanvasRenderingContext2D): void {
    const c = this.game.core;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 2);
    ctx.save();
    ctx.globalAlpha = 0.25 + pulse * 0.1;
    ctx.strokeStyle = 'rgba(250,204,21,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r + 46 + pulse * 6, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r + 82, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  private drawFloorEffects(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    for (const fx of g.effects.items) {
      if (!fx.active) continue;
      const t01 = clamp(fx.t, 0, 1);
      switch (fx.kind) {
        case 'decal': {
          ctx.globalAlpha = (1 - t01) * 0.4;
          this.drawGlow(ctx, fx.x, fx.y, fx.r * 1.4, fx.color, 0.5 * (1 - t01));
          break;
        }
        case 'slowField': {
          ctx.globalAlpha = (1 - t01) * 0.35;
          ctx.fillStyle = hexToRgba(fx.color, 0.18);
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, fx.r, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(fx.color, 0.6);
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 8]);
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, fx.r, 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
          break;
        }
        case 'spawn': {
          ctx.globalAlpha = (1 - t01) * 0.7;
          ctx.strokeStyle = hexToRgba(fx.color, 0.8);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, fx.r * (0.4 + t01), 0, TAU);
          ctx.stroke();
          break;
        }
        default:
          break;
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawGems(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    for (const gem of g.gems.items) {
      if (!gem.active) continue;
      const bob = Math.sin(gem.bob) * 2;
      const fading = gem.life < 4;
      ctx.globalAlpha = fading ? 0.4 + 0.6 * Math.abs(Math.sin(gem.life * 6)) : 1;
      if (gem.kind === 'chest') {
        this.drawGlow(ctx, gem.x, gem.y, 26, '#FBBF24', 0.7);
        ctx.fillStyle = '#FBBF24';
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2;
        const s = 11;
        ctx.beginPath();
        ctx.rect(gem.x - s, gem.y - s + bob, s * 2, s * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        this.drawGlow(ctx, gem.x, gem.y, 13, '#4ADE80', 0.55);
        ctx.fillStyle = '#4ADE80';
        ctx.beginPath();
        ctx.moveTo(gem.x, gem.y - 6 + bob);
        ctx.lineTo(gem.x + 5, gem.y + bob);
        ctx.lineTo(gem.x, gem.y + 6 + bob);
        ctx.lineTo(gem.x - 5, gem.y + bob);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawTurrets(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    for (const turret of g.turrets) {
      if (!turret.active) continue;
      ctx.save();
      ctx.translate(turret.x, turret.y);
      this.drawGlow(ctx, 0, 0, 30, '#A3E635', 0.35);
      ctx.fillStyle = 'rgba(10,20,30,0.9)';
      ctx.strokeStyle = '#A3E635';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + Math.PI / 6;
        const px = Math.cos(a) * 15;
        const py = Math.sin(a) * 15;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.rotate(turret.angle);
      ctx.fillStyle = turret.flash > 0 ? '#F7FEE7' : '#A3E635';
      ctx.fillRect(4, -4, 20, 8);
      ctx.restore();
      // Lifetime ring.
      const ratio = turret.life / turret.maxLife;
      ctx.strokeStyle = hexToRgba('#A3E635', 0.5);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(turret.x, turret.y, 22, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.stroke();
    }
  }

  // --------------------------------------------------------------- enemies

  private drawEnemies(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    for (const e of g.enemies) {
      if (!e.active) continue;
      this.drawEnemy(ctx, e);
    }
  }

  private drawEnemyShape(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const r = e.r;
    const kind = e.kind;
    ctx.beginPath();
    if (kind === 'swarmer' || kind === 'mini') {
      const a = e.angle;
      ctx.moveTo(e.x + Math.cos(a) * r * 1.5, e.y + Math.sin(a) * r * 1.5);
      ctx.lineTo(e.x + Math.cos(a + 2.5) * r, e.y + Math.sin(a + 2.5) * r);
      ctx.lineTo(e.x + Math.cos(a - 2.5) * r, e.y + Math.sin(a - 2.5) * r);
      ctx.closePath();
    } else if (kind === 'breaker') {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + this.time * 0.4;
        const px = e.x + Math.cos(a) * r;
        const py = e.y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (kind === 'sniper') {
      ctx.moveTo(e.x, e.y - r * 1.5);
      ctx.lineTo(e.x + r, e.y);
      ctx.lineTo(e.x, e.y + r * 1.5);
      ctx.lineTo(e.x - r, e.y);
      ctx.closePath();
    } else if (kind === 'splitter') {
      const s = r * 0.92;
      ctx.rect(e.x - s, e.y - s, s * 2, s * 2);
    } else if (kind === 'shielder') {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU - Math.PI / 2;
        const px = e.x + Math.cos(a) * r;
        const py = e.y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (kind === 'elite') {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + this.time * 0.8;
        const rr = i % 2 === 0 ? r : r * 0.62;
        const px = e.x + Math.cos(a) * rr;
        const py = e.y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (kind === 'boss1') {
      // Prism Warden: 12-point crystal star.
      for (let i = 0; i < 12; i++) {
        const a = this.time * 0.7 + (i / 12) * TAU;
        const rr = i % 2 === 0 ? r * 1.08 : r * 0.6;
        const px = e.x + Math.cos(a) * rr;
        const py = e.y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else {
      // Omega Construct: heavy 16-tooth gear.
      for (let i = 0; i < 16; i++) {
        const a = -this.time * 0.5 + (i / 16) * TAU;
        const rr = i % 2 === 0 ? r * 1.02 : r * 0.8;
        const px = e.x + Math.cos(a) * rr;
        const py = e.y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const def = ENEMIES[e.kind];

    if (e.elite) {
      this.drawGlow(ctx, e.x, e.y, e.r * 2.6, '#FBBF24', 0.5 + 0.2 * Math.sin(this.time * 4));
    } else if (e.boss) {
      this.drawGlow(ctx, e.x, e.y, e.r * 2.4, def.color, 0.5);
    } else if (e.kind !== 'swarmer' && e.kind !== 'mini') {
      this.drawGlow(ctx, e.x, e.y, e.r * 1.9, def.color, 0.24);
    }

    // Sniper telegraph line (locked 1.2s before the shot).
    if (e.kind === 'sniper' && e.state === 'windup') {
      const wob = 0.18 + 0.12 * Math.sin(this.time * 24);
      ctx.strokeStyle = `rgba(255,42,109,${wob})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x + Math.cos(e.telegraphAngle) * 760, e.y + Math.sin(e.telegraphAngle) * 760);
      ctx.stroke();
    }

    // Boss rotating lasers.
    if (e.kind === 'boss1' && e.state === 'charge') {
      for (let i = 0; i < 3; i++) {
        const a = e.laserAngle + (i / 3) * TAU;
        ctx.strokeStyle = 'rgba(255,42,109,0.55)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(a) * 1400, e.y + Math.sin(a) * 1400);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,220,230,0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(a) * 1400, e.y + Math.sin(a) * 1400);
        ctx.stroke();
      }
    }

    ctx.fillStyle = e.flash > 0 ? '#FFFFFF' : hexToRgba(def.color, 0.18);
    ctx.strokeStyle = e.flash > 0 ? '#FFFFFF' : def.color;
    ctx.lineWidth = e.boss ? 4 : 2;
    this.drawEnemyShape(ctx, e);
    ctx.fill();
    ctx.stroke();

    // Inner glyph.
    ctx.fillStyle = e.flash > 0 ? '#FFFFFF' : hexToRgba(def.color, 0.85);
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r * (e.boss ? 0.28 : 0.3), 0, TAU);
    ctx.fill();

    if (e.kind === 'shielder') {
      ctx.strokeStyle = hexToRgba('#F43F5E', 0.85);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 7, e.angle - 1.0, e.angle + 1.0);
      ctx.stroke();
    }

    if (e.kind === 'boss1') {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(this.time * 1.6);
      ctx.strokeStyle = 'rgba(255,214,228,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        ctx.moveTo(Math.cos(a) * e.r * 0.72, Math.sin(a) * e.r * 0.72);
        ctx.lineTo(Math.cos(a + 0.5) * e.r * 0.34, Math.sin(a + 0.5) * e.r * 0.34);
      }
      ctx.stroke();
      ctx.restore();
    } else if (e.kind === 'boss2') {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(-this.time * 0.9);
      ctx.strokeStyle = 'rgba(255,214,228,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const px = Math.cos(a) * e.r * 0.62;
        const py = Math.sin(a) * e.r * 0.62;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    if (e.boss) {
      // Boss health ring.
      const ratio = clamp(e.hp / e.maxHp, 0, 1);
      ctx.strokeStyle = 'rgba(255,42,109,0.25)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 16, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#FF2A6D';
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 16, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.stroke();
    } else if (e.hp < e.maxHp) {
      const w = e.r * 2;
      const x = e.x - e.r;
      const y = e.y - e.r - 10;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x, y, w, 4);
      ctx.fillStyle = e.elite ? '#FBBF24' : '#FF6B8A';
      ctx.fillRect(x, y, w * clamp(e.hp / e.maxHp, 0, 1), 4);
    }
  }

  // ---------------------------------------------------------------- player

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    const p = g.player;
    const color = g.chassis.color;
    const flicker = p.invuln > 0 && Math.floor(this.time * 20) % 2 === 0;

    this.drawGlow(ctx, p.x, p.y, 44, color, flicker ? 0.25 : 0.55);

    // Thruster flame.
    const back = p.angle + Math.PI;
    const flick = 0.7 + 0.3 * Math.sin(p.thrust * 2);
    ctx.fillStyle = hexToRgba('#38BDF8', 0.6);
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(back) * 12, p.y + Math.sin(back) * 12);
    ctx.lineTo(p.x + Math.cos(back + 0.45) * 12, p.y + Math.sin(back + 0.45) * 12);
    ctx.lineTo(p.x + Math.cos(back) * (26 * flick), p.y + Math.sin(back) * (26 * flick));
    ctx.lineTo(p.x + Math.cos(back - 0.45) * 12, p.y + Math.sin(back - 0.45) * 12);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle + Math.PI / 2);
    ctx.fillStyle = p.hitFlash > 0 ? '#FFFFFF' : hexToRgba(color, 0.22);
    ctx.strokeStyle = flicker ? 'rgba(255,255,255,0.5)' : color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -p.r * 1.35);
    ctx.lineTo(p.r, p.r * 0.9);
    ctx.lineTo(0, p.r * 0.45);
    ctx.lineTo(-p.r, p.r * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EAFBFF';
    ctx.beginPath();
    ctx.arc(0, -2, 3.4, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Dash cooldown ring.
    if (p.dashCd > 0.01) {
      const ratio = 1 - p.dashCd / p.dashCdMax;
      ctx.strokeStyle = hexToRgba('#38BDF8', 0.55);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 9, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.stroke();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    for (const proj of g.projectiles.items) {
      if (!proj.active) continue;
      const a = proj.life < 0.15 ? Math.max(0.15, proj.life / 0.15) : 1;
      ctx.globalAlpha = a;
      if (proj.kind === 'rail') {
        ctx.strokeStyle = proj.color;
        ctx.lineWidth = proj.width;
        ctx.beginPath();
        ctx.moveTo(proj.x, proj.y);
        ctx.lineTo(proj.x - proj.vx * 0.02, proj.y - proj.vy * 0.02);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(proj.x, proj.y);
        ctx.lineTo(proj.x - proj.vx * 0.014, proj.y - proj.vy * 0.014);
        ctx.stroke();
        this.drawGlow(ctx, proj.x, proj.y, 20, proj.color, 0.6);
      } else if (proj.kind === 'missile') {
        const ang = Math.atan2(proj.vy, proj.vx);
        ctx.save();
        ctx.translate(proj.x, proj.y);
        ctx.rotate(ang);
        ctx.fillStyle = proj.color;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-6, 5);
        ctx.lineTo(-6, -5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        this.drawGlow(ctx, proj.x, proj.y, 16, proj.color, 0.5);
      } else if (proj.friendly) {
        ctx.strokeStyle = proj.color;
        ctx.lineWidth = proj.width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(proj.x, proj.y);
        ctx.lineTo(proj.x - proj.vx * 0.016, proj.y - proj.vy * 0.016);
        ctx.stroke();
        ctx.lineCap = 'butt';
        this.drawGlow(ctx, proj.x, proj.y, 11, proj.color, 0.45);
      } else {
        this.drawGlow(ctx, proj.x, proj.y, 18, '#FF2A6D', 0.55);
        ctx.fillStyle = '#FF2A6D';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#FFE0E8';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.r * 0.45, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawTopEffects(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    for (const fx of g.effects.items) {
      if (!fx.active) continue;
      const t01 = clamp(fx.t, 0, 1);
      switch (fx.kind) {
        case 'lightning': {
          ctx.globalAlpha = 1 - t01;
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = fx.width;
          ctx.beginPath();
          if (fx.pointCount >= 2) {
            ctx.moveTo(fx.points[0], fx.points[1]);
            for (let i = 1; i < fx.pointCount; i++) {
              const jx = (Math.random() - 0.5) * 7;
              const jy = (Math.random() - 0.5) * 7;
              ctx.lineTo(fx.points[i * 2] + jx, fx.points[i * 2 + 1] + jy);
            }
          }
          ctx.stroke();
          break;
        }
        case 'frostRing':
        case 'shockwave': {
          const r = fx.r * (0.25 + t01 * 0.85);
          ctx.globalAlpha = (1 - t01) * (fx.kind === 'frostRing' ? 0.9 : 0.75);
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = fx.kind === 'frostRing' ? 5 : 3;
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, r, 0, TAU);
          ctx.stroke();
          if (fx.kind === 'frostRing') {
            ctx.globalAlpha = (1 - t01) * 0.18;
            ctx.fillStyle = fx.color;
            ctx.beginPath();
            ctx.arc(fx.x, fx.y, r, 0, TAU);
            ctx.fill();
          }
          break;
        }
        case 'afterimage': {
          ctx.globalAlpha = (1 - t01) * 0.4;
          ctx.save();
          ctx.translate(fx.x, fx.y);
          ctx.rotate((fx.angle ?? 0) + Math.PI / 2);
          ctx.fillStyle = fx.color;
          ctx.beginPath();
          ctx.moveTo(0, -fx.r * 1.35);
          ctx.lineTo(fx.r, fx.r * 0.9);
          ctx.lineTo(0, fx.r * 0.45);
          ctx.lineTo(-fx.r, fx.r * 0.9);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          break;
        }
        case 'pickup': {
          ctx.globalAlpha = (1 - t01) * 0.8;
          this.drawGlow(ctx, fx.x, fx.y, fx.r * (1 + t01 * 2), fx.color, 0.8);
          break;
        }
        default:
          break;
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    for (const p of g.particlePool.items) {
      if (!p.active) continue;
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = a;
      if (p.shape === 'glow') {
        this.drawGlow(ctx, p.x, p.y, p.size * 3, p.color, a * 0.5);
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.6);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
  }

  // ------------------------------------------------------------ title/help

  drawTitleArena(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    // A live, idle arena behind the title screen.
    this.drawCore(ctx);
    const p = g.player;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle + Math.PI / 2);
    ctx.fillStyle = 'rgba(0,240,255,0.2)';
    ctx.strokeStyle = '#00F0FF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(16, 14);
    ctx.lineTo(0, 7);
    ctx.lineTo(-16, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawCore(ctx: CanvasRenderingContext2D): void {
    const c = this.game.core;
    const pulse = 0.5 + 0.5 * Math.sin(c.pulse * 2);
    this.drawGlow(ctx, c.x, c.y, 110, '#FACC15', 0.4 + pulse * 0.12);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.pulse * 0.35);
    ctx.strokeStyle = 'rgba(250,204,21,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const px = Math.cos(a) * c.r;
      const py = Math.sin(a) * c.r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.rotate(-c.pulse * 0.8);
    ctx.strokeStyle = 'rgba(254,240,138,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      const px = Math.cos(a) * c.r * 0.6;
      const py = Math.sin(a) * c.r * 0.6;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = c.hitFlash > 0 ? '#FFFFFF' : '#FEF08A';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 14 + pulse * 3, 0, TAU);
    ctx.fill();

    // Core HP arc.
    const ratio = clamp(c.hp / c.maxHp, 0, 1);
    ctx.strokeStyle = 'rgba(250,204,21,0.2)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r + 6, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = ratio < 0.3 ? '#FF2A6D' : '#FACC15';
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r + 6, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
    ctx.stroke();

    if (this.game.chassis.coreAura) {
      ctx.strokeStyle = 'rgba(250,204,21,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 150, 0, TAU);
      ctx.stroke();
    }
  }
}
