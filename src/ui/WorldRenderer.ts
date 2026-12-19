import { TAU, VIEW_H, VIEW_W, clamp } from '../core/math';
import { ENEMIES } from '../game/data/enemies';
import { bladeStats } from '../game/data/weapons';
import type { Enemy } from '../game/entities/Enemy';
import type { Game } from '../game/Game';
import { ARENA } from '../game/Game';
import { AegisAtlas, hexA, type Sprite } from './Sprites';

/**
 * Draws the arena, entities and effects with the pre-rendered neon-mech
 * sprite atlas, using additive blending for every light source (bolts,
 * engines, explosions, lasers) so the scene reads as glowing hardware.
 */
export class WorldRenderer {
  private atlas: AegisAtlas;
  private time = 0;

  constructor(private game: Game) {
    this.atlas = new AegisAtlas();
  }

  private blit(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number, rot = 0, scale = 1): void {
    if (rot) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.drawImage(s.c, (-s.w * scale) / 2, (-s.h * scale) / 2, s.w * scale, s.h * scale);
      ctx.restore();
    } else {
      ctx.drawImage(s.c, x - (s.w * scale) / 2, y - (s.h * scale) / 2, s.w * scale, s.h * scale);
    }
  }

  private drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1): void {
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.atlas.glowOf(color).c, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }

  render(ctx: CanvasRenderingContext2D): void {
    this.time += 1 / 60;

    ctx.drawImage(this.atlas.floor, 0, 0, VIEW_W, VIEW_H);
    this.drawFloorLights(ctx);

    this.drawCorePad(ctx);
    this.drawFloorEffects(ctx);
    this.drawCore(ctx);
    this.drawGems(ctx);
    this.drawTurrets(ctx);
    this.drawEnemies(ctx);
    this.drawBlades(ctx);
    this.drawPlayer(ctx);
    this.drawProjectiles(ctx);
    this.drawTopEffects(ctx);
    this.drawParticles(ctx);
  }

  // ---------------------------------------------------------------- floor

  private drawFloorLights(ctx: CanvasRenderingContext2D): void {
    // slow scan line sweeping across the deck
    ctx.save();
    ctx.beginPath();
    ctx.rect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    const span = ARENA.right - ARENA.left + 400;
    const x = ARENA.left - 200 + ((this.time * 120) % span);
    const g = ctx.createLinearGradient(x - 160, 0, x + 40, 0);
    g.addColorStop(0, 'rgba(0,240,255,0)');
    g.addColorStop(0.85, 'rgba(0,240,255,0.05)');
    g.addColorStop(1, 'rgba(0,240,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 160, ARENA.top, 200, ARENA.bottom - ARENA.top);
    // conduit pulses toward the core
    const c = this.game.core;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      const k = 1 - ((this.time * 0.6 + i * 0.17) % 1);
      const d = 182 + k * 148;
      this.drawGlow(ctx, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 12, '#FACC15', 0.5 * (1 - k * 0.6));
    }
    ctx.restore();
  }

  private drawCorePad(ctx: CanvasRenderingContext2D): void {
    const c = this.game.core;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(250,204,21,${0.12 + pulse * 0.12})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r + 66 + pulse * 6, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  private drawFloorEffects(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    ctx.save();
    for (const fx of g.effects.items) {
      if (!fx.active) continue;
      const t01 = clamp(fx.t, 0, 1);
      switch (fx.kind) {
        case 'decal': {
          // scorch mark + fading ember glow
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = (1 - t01) * 0.5;
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, fx.r * 0.7, 0, TAU);
          ctx.fill();
          ctx.globalCompositeOperation = 'lighter';
          this.drawGlow(ctx, fx.x, fx.y, fx.r * 1.2, fx.color, 0.35 * (1 - t01));
          break;
        }
        case 'slowField': {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = (1 - t01) * 0.5;
          const sg = ctx.createRadialGradient(fx.x, fx.y, fx.r * 0.2, fx.x, fx.y, fx.r);
          sg.addColorStop(0, hexA(fx.color, 0.02));
          sg.addColorStop(1, hexA(fx.color, 0.25));
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, fx.r, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = hexA(fx.color, 0.7);
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 8]);
          ctx.lineDashOffset = -this.time * 30;
          ctx.stroke();
          ctx.setLineDash([]);
          break;
        }
        case 'spawn': {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = (1 - t01) * 0.9;
          ctx.strokeStyle = hexA(fx.color, 0.9);
          ctx.lineWidth = 3 * (1 - t01) + 1;
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, fx.r * (1.4 - t01), 0, TAU);
          ctx.stroke();
          this.drawGlow(ctx, fx.x, fx.y, fx.r * 1.2, fx.color, 0.4 * (1 - t01));
          break;
        }
        default:
          break;
      }
    }
    ctx.restore();
  }

  private drawGems(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    for (const gem of g.gems.items) {
      if (!gem.active) continue;
      const bob = Math.sin(gem.bob) * 2;
      const fading = gem.life < 4;
      const a = fading ? 0.4 + 0.6 * Math.abs(Math.sin(gem.life * 6)) : 1;
      ctx.globalCompositeOperation = 'lighter';
      if (gem.kind === 'chest') {
        this.drawGlow(ctx, gem.x, gem.y, 34, '#FBBF24', 0.6 * a);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = a;
        this.blit(ctx, this.atlas.chest, gem.x, gem.y + bob);
        // beam of light
        ctx.globalCompositeOperation = 'lighter';
        const bg = ctx.createLinearGradient(0, gem.y - 70, 0, gem.y);
        bg.addColorStop(0, 'rgba(251,191,36,0)');
        bg.addColorStop(1, 'rgba(251,191,36,0.25)');
        ctx.fillStyle = bg;
        ctx.fillRect(gem.x - 8, gem.y - 70, 16, 70);
      } else {
        this.drawGlow(ctx, gem.x, gem.y + bob, 12, '#4ADE80', 0.45 * a);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = a;
        this.blit(ctx, this.atlas.gem, gem.x, gem.y + bob, Math.sin(gem.bob * 0.7) * 0.3);
      }
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawTurrets(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    for (const turret of g.turrets) {
      if (!turret.active) continue;
      this.blit(ctx, this.atlas.turret, turret.x, turret.y);
      ctx.save();
      ctx.translate(turret.x, turret.y);
      ctx.rotate(turret.angle);
      ctx.fillStyle = '#C7D0DE';
      ctx.fillRect(2, -3.5, 20, 7);
      ctx.strokeStyle = '#05070B';
      ctx.lineWidth = 1;
      ctx.strokeRect(2, -3.5, 20, 7);
      ctx.globalCompositeOperation = 'lighter';
      if (turret.flash > 0) this.drawGlow(ctx, 24, 0, 14, '#A3E635', 0.9);
      this.drawGlow(ctx, 0, 0, 10, '#A3E635', 0.7);
      ctx.restore();
      const ratio = turret.life / turret.maxLife;
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hexA('#A3E635', 0.6);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(turret.x, turret.y, 22, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // --------------------------------------------------------------- enemies

  private drawEnemies(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    // shadows/glows first so bodies overlap cleanly
    ctx.globalCompositeOperation = 'lighter';
    for (const e of g.enemies) {
      if (!e.active) continue;
      const def = ENEMIES[e.kind];
      if (e.elite) this.drawGlow(ctx, e.x, e.y, e.r * 2.6, '#FBBF24', 0.4 + 0.2 * Math.sin(this.time * 4));
      else if (e.boss) this.drawGlow(ctx, e.x, e.y, e.r * 2.4, def.color, 0.45);
      else this.drawGlow(ctx, e.x, e.y, e.r * 2.0, def.color, 0.34);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const e of g.enemies) {
      if (!e.active) continue;
      this.drawEnemy(ctx, e);
    }
  }

  /** seconds of sniper windup (Game.updateSniper) */
  static readonly SNIPER_WINDUP = 1.2;

  private drawSniperTelegraph(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const k = clamp(1 - e.timer / WorldRenderer.SNIPER_WINDUP, 0, 1);
    const hot = e.timer < 0.3;
    const x2 = e.x + Math.cos(e.telegraphAngle) * 900;
    const y2 = e.y + Math.sin(e.telegraphAngle) * 900;
    ctx.save();
    ctx.lineCap = 'round';
    // dark under-stroke keeps the line readable over bright effects
    ctx.strokeStyle = 'rgba(5,7,11,0.55)';
    ctx.lineWidth = 6 + k * 3;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255,42,109,${0.16 + 0.22 * k})`;
    ctx.lineWidth = 10 + k * 8;
    ctx.stroke();
    if (hot) {
      const blink = 0.75 + 0.25 * Math.sin(this.time * 50);
      ctx.strokeStyle = `rgba(255,235,240,${blink})`;
      ctx.lineWidth = 3.5;
      ctx.stroke();
    } else {
      ctx.strokeStyle = `rgba(255,90,140,${0.55 + 0.4 * k})`;
      ctx.lineWidth = 2.5 + k * 1.5;
      ctx.setLineDash([16, 8]);
      ctx.lineDashOffset = -this.time * 120;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // charge ring: fills up until the shot
    ctx.strokeStyle = hot ? '#FFEBF0' : '#FF5A8C';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r + 9, -Math.PI / 2, -Math.PI / 2 + TAU * k);
    ctx.stroke();
    this.drawGlow(ctx, e.x, e.y, e.r * 2.4, '#FF2A6D', 0.25 + 0.35 * k);
    ctx.restore();
  }

  /** Breakers ignore the ship and run at the core: a bright two-tone outline, a chevron toward the core,
   *  a pulse when they are close, and an edge arrow while they are still off screen. */
  private drawBreakerMark(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const c = this.game.core;
    const a = Math.atan2(c.y - e.y, c.x - e.x);
    const d = Math.hypot(c.x - e.x, c.y - e.y);
    const near = clamp(1 - (d - c.r - 40) / 260, 0, 1);
    const pulse = near > 0 ? 0.5 + 0.5 * Math.sin(this.time * 14) : 0;
    const R = e.r + 5;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(5,7,11,0.85)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(e.x, e.y, R, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = near > 0 ? `rgb(255,${Math.round(170 - 110 * pulse)},${Math.round(60 - 40 * pulse)})` : '#FFAA3C';
    ctx.lineWidth = 3 + near * 1.5;
    ctx.stroke();
    // chevron toward the core
    ctx.translate(e.x, e.y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(R + 13, 0);
    ctx.lineTo(R + 3, -8);
    ctx.lineTo(R + 6, 0);
    ctx.lineTo(R + 3, 8);
    ctx.closePath();
    ctx.fillStyle = '#FFD27A';
    ctx.strokeStyle = 'rgba(5,7,11,0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    if (near > 0) {
      ctx.globalCompositeOperation = 'lighter';
      this.drawGlow(ctx, e.x, e.y, e.r * (2.4 + pulse), '#FF7A2A', 0.25 + 0.35 * near);
      ctx.globalCompositeOperation = 'source-over';
    }
    // off screen: arrow on the edge where it will enter
    const m = 18;
    if (e.x < 0 || e.y < 0 || e.x > VIEW_W || e.y > VIEW_H) {
      const ex = clamp(e.x, m, VIEW_W - m);
      const ey = clamp(e.y, m, VIEW_H - m);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, -10);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 10);
      ctx.closePath();
      ctx.fillStyle = '#FFAA3C';
      ctx.strokeStyle = 'rgba(5,7,11,0.9)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }
  }

  private enemyRotation(e: Enemy): number {
    switch (e.kind) {
      case 'breaker':
        return Math.atan2(this.game.core.y - e.y, this.game.core.x - e.x);
      case 'splitter':
        return this.time * 0.6 + e.id;
      case 'elite':
        return this.time * 0.8;
      case 'boss1':
        return this.time * 0.7;
      case 'boss2':
        return -this.time * 0.5;
      default:
        return e.angle;
    }
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const def = ENEMIES[e.kind];

    // Sniper telegraph (locked 1.2 s before the shot): it brightens and thickens as the shot nears and turns
    // solid white-hot for the last 0.3 s, with a charge ring around the sniper, so it reads through a dense wave.
    if (e.kind === 'sniper' && e.state === 'windup') this.drawSniperTelegraph(ctx, e);

    // Boss rotating lasers.
    if (e.kind === 'boss1' && e.state === 'charge') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = e.laserAngle + (i / 3) * TAU;
        const x2 = e.x + Math.cos(a) * 1400;
        const y2 = e.y + Math.sin(a) * 1400;
        ctx.strokeStyle = 'rgba(255,42,109,0.18)';
        ctx.lineWidth = 34;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,42,109,0.6)';
        ctx.lineWidth = 12;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,235,240,0.95)';
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    const flash = e.flash > 0;
    const spr = (flash ? this.atlas.enemyFlash : this.atlas.enemies).get(e.kind)!;
    // sprites are painted at the def radius; scale to the live radius
    const scale = e.r / def.radius;
    const wob = e.spawnT > 0 ? 1 + Math.sin(this.time * 30) * 0.08 : 1;
    this.blit(ctx, spr, e.x, e.y, this.enemyRotation(e), scale * wob);
    if (e.slowT > 0) {
      ctx.globalCompositeOperation = 'lighter';
      this.drawGlow(ctx, e.x, e.y, e.r * 1.4, '#93C5FD', 0.35);
      ctx.globalCompositeOperation = 'source-over';
    }

    if (e.kind === 'breaker') this.drawBreakerMark(ctx, e);

    if (e.kind === 'shielder') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(244,63,94,0.25)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 8, e.angle - 1.0, e.angle + 1.0);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,190,205,0.95)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    if (e.kind === 'boss1' || e.kind === 'boss2') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(e.x, e.y);
      ctx.rotate(this.time * (e.kind === 'boss1' ? 1.6 : -0.9));
      ctx.strokeStyle = 'rgba(255,170,200,0.6)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 14]);
      ctx.beginPath();
      ctx.arc(0, 0, e.r * 1.22, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (e.boss) {
      const ratio = clamp(e.hp / e.maxHp, 0, 1);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 18, 0, TAU);
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#FF2A6D';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 18, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.stroke();
      ctx.restore();
    } else if (e.hp < e.maxHp) {
      const w = Math.max(18, e.r * 2);
      const x = e.x - w / 2;
      const y = e.y - e.r - 11;
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(x - 1, y - 1, w + 2, 6);
      ctx.fillStyle = e.elite ? '#FBBF24' : '#FF4D7A';
      ctx.fillRect(x, y, w * clamp(e.hp / e.maxHp, 0, 1), 4);
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(x, y, w * clamp(e.hp / e.maxHp, 0, 1), 1.5);
    }
  }

  // ---------------------------------------------------------------- weapons

  private drawBlades(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    const slot = g.weapons.find((w) => w.id === 'blades');
    if (!slot || !g.player.active) return;
    const s = bladeStats(slot.level, slot.evolved);
    const color = s.evolved ? '#99F6E4' : '#5EEAD4';
    const p = g.player;
    const base = g.combat.bladeAngle;
    ctx.save();
    // faint orbit track
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = hexA(color, 0.12);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, s.radius, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < s.count; i++) {
      const a = base + (i * TAU) / s.count;
      const bx = p.x + Math.cos(a) * s.radius;
      const by = p.y + Math.sin(a) * s.radius;
      // motion trail
      for (let k = 1; k <= 4; k++) {
        const ta = a - k * 0.09;
        this.drawGlow(ctx, p.x + Math.cos(ta) * s.radius, p.y + Math.sin(ta) * s.radius, 12 - k * 2, color, 0.3 - k * 0.06);
      }
      this.drawGlow(ctx, bx, by, s.evolved ? 26 : 20, color, 0.55);
      ctx.globalCompositeOperation = 'source-over';
      this.blit(ctx, s.evolved ? this.atlas.bladeEvo : this.atlas.blade, bx, by, this.time * 14 + i);
      ctx.globalCompositeOperation = 'lighter';
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- player

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    const p = g.player;
    const color = g.chassis.color;
    const flicker = p.invuln > 0 && Math.floor(this.time * 20) % 2 === 0;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this.drawGlow(ctx, p.x, p.y, 40, color, flicker ? 0.15 : 0.35);
    // engine plume
    const back = p.angle + Math.PI;
    const flick = 0.75 + 0.25 * Math.sin(this.time * 40);
    const len = (p.moving ? 30 : 14) * flick;
    for (const side of [-1, 1]) {
      const ox = Math.cos(p.angle + Math.PI / 2) * side * 3;
      const oy = Math.sin(p.angle + Math.PI / 2) * side * 3;
      for (let k = 0; k < 4; k++) {
        const d = 20 + (k / 3) * len;
        this.drawGlow(ctx, p.x + ox + Math.cos(back) * d, p.y + oy + Math.sin(back) * d, 9 - k * 1.6, k === 0 ? '#E0FDFF' : '#38BDF8', 0.75 - k * 0.15);
      }
    }
    ctx.restore();

    ctx.globalAlpha = flicker ? 0.45 : 1;
    const spr = this.atlas.ship(color);
    this.blit(ctx, spr, p.x, p.y, p.angle + Math.PI / 2, p.r / 16);
    if (p.hitFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      this.drawGlow(ctx, p.x, p.y, 30, '#FFFFFF', 0.8);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;

    // Dash cooldown ring.
    if (p.dashCd > 0.01) {
      const ratio = 1 - p.dashCd / p.dashCdMax;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = hexA('#38BDF8', 0.6);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 12, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    ctx.save();
    ctx.lineCap = 'round';
    for (const proj of g.projectiles.items) {
      if (!proj.active) continue;
      const a = proj.life < 0.15 ? Math.max(0.15, proj.life / 0.15) : 1;
      ctx.globalAlpha = a;
      if (proj.kind === 'rail') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = hexA(proj.color, 0.35);
        ctx.lineWidth = proj.width * 3;
        ctx.beginPath();
        ctx.moveTo(proj.x, proj.y);
        ctx.lineTo(proj.x - proj.vx * 0.03, proj.y - proj.vy * 0.03);
        ctx.stroke();
        ctx.strokeStyle = proj.color;
        ctx.lineWidth = proj.width;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(proj.x, proj.y);
        ctx.lineTo(proj.x - proj.vx * 0.018, proj.y - proj.vy * 0.018);
        ctx.stroke();
        this.drawGlow(ctx, proj.x, proj.y, 24, proj.color, 0.7 * a);
      } else if (proj.kind === 'missile') {
        const ang = Math.atan2(proj.vy, proj.vx);
        ctx.globalCompositeOperation = 'lighter';
        const bx = proj.x - Math.cos(ang) * 10;
        const by = proj.y - Math.sin(ang) * 10;
        this.drawGlow(ctx, bx, by, 14, '#FB923C', 0.8 * a);
        this.drawGlow(ctx, bx - Math.cos(ang) * 8, by - Math.sin(ang) * 8, 9, '#FBBF24', 0.5 * a);
        ctx.globalCompositeOperation = 'source-over';
        this.blit(ctx, this.atlas.missile, proj.x, proj.y, ang);
      } else if (proj.friendly) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = hexA(proj.color, 0.45);
        ctx.lineWidth = proj.width * 2.6;
        ctx.beginPath();
        ctx.moveTo(proj.x, proj.y);
        ctx.lineTo(proj.x - proj.vx * 0.02, proj.y - proj.vy * 0.02);
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = Math.max(1.5, proj.width * 0.7);
        ctx.beginPath();
        ctx.moveTo(proj.x, proj.y);
        ctx.lineTo(proj.x - proj.vx * 0.014, proj.y - proj.vy * 0.014);
        ctx.stroke();
        this.drawGlow(ctx, proj.x, proj.y, 12, proj.color, 0.6 * a);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        this.drawGlow(ctx, proj.x, proj.y, proj.r * 3.4, '#FF2A6D', 0.75 * a);
        ctx.fillStyle = '#FF4D7A';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#FFF0F4';
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, proj.r * 0.5, 0, TAU);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  private drawTopEffects(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const fx of g.effects.items) {
      if (!fx.active) continue;
      const t01 = clamp(fx.t, 0, 1);
      switch (fx.kind) {
        case 'lightning': {
          if (fx.pointCount < 2) break;
          ctx.globalCompositeOperation = 'lighter';
          const pts: number[] = [];
          for (let i = 0; i < fx.pointCount; i++) {
            const j = i === 0 || i === fx.pointCount - 1 ? 0 : 7;
            pts.push(fx.points[i * 2] + (Math.random() - 0.5) * j, fx.points[i * 2 + 1] + (Math.random() - 0.5) * j);
          }
          const path = () => {
            ctx.beginPath();
            ctx.moveTo(pts[0], pts[1]);
            for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
          };
          ctx.globalAlpha = (1 - t01) * 0.5;
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = fx.width * 3.5;
          path();
          ctx.stroke();
          ctx.globalAlpha = 1 - t01;
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = Math.max(1, fx.width * 0.8);
          path();
          ctx.stroke();
          for (let i = 0; i < pts.length; i += 2) this.drawGlow(ctx, pts[i], pts[i + 1], 10, fx.color, 0.5 * (1 - t01));
          break;
        }
        case 'frostRing':
        case 'shockwave': {
          const ease = 1 - Math.pow(1 - t01, 3);
          const r = fx.r * (0.2 + ease * 0.9);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = (1 - t01) * 0.45;
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = (fx.kind === 'frostRing' ? 16 : 10) * (1 - t01 * 0.6);
          ctx.beginPath();
          ctx.arc(fx.x, fx.y, r, 0, TAU);
          ctx.stroke();
          ctx.globalAlpha = 1 - t01;
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2;
          ctx.stroke();
          if (fx.kind === 'frostRing') {
            ctx.globalAlpha = (1 - t01) * 0.22;
            ctx.fillStyle = fx.color;
            ctx.beginPath();
            ctx.arc(fx.x, fx.y, r, 0, TAU);
            ctx.fill();
            // ice crystals on the rim
            ctx.globalAlpha = 1 - t01;
            for (let i = 0; i < 12; i++) {
              const a = (i / 12) * TAU;
              this.drawGlow(ctx, fx.x + Math.cos(a) * r, fx.y + Math.sin(a) * r, 8, '#E0F2FE', 0.8);
            }
          }
          break;
        }
        case 'afterimage': {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = (1 - t01) * 0.4;
          const spr = this.atlas.ship(fx.color);
          this.blit(ctx, spr, fx.x, fx.y, (fx.angle ?? 0) + Math.PI / 2);
          break;
        }
        case 'pickup': {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 1;
          this.drawGlow(ctx, fx.x, fx.y, fx.r * (1 + t01 * 2), fx.color, 0.8 * (1 - t01));
          break;
        }
        default:
          break;
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of g.particlePool.items) {
      if (!p.active) continue;
      const a = clamp(p.life / p.maxLife, 0, 1);
      if (p.shape === 'glow') {
        this.drawGlow(ctx, p.x, p.y, p.size * 3 * (1.6 - a * 0.6), p.color, a * 0.7);
      } else if (p.shape === 'ring') {
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (2 - a) * 3, 0, TAU);
        ctx.stroke();
      } else if (p.shape === 'spark') {
        const sp = Math.hypot(p.vx, p.vy) || 1;
        const l = Math.min(14, sp * 0.035) + p.size;
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.8;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - (p.vx / sp) * l, p.y - (p.vy / sp) * l);
        ctx.stroke();
      } else {
        // shard: bright metal fragment with glow
        ctx.globalAlpha = a;
        this.drawGlow(ctx, p.x, p.y, p.size * 2.6, p.color, a * 0.45);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.6);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.5);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ title/help

  drawTitleArena(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    this.drawCore(ctx);
    const p = g.player;
    ctx.globalAlpha = 0.95;
    this.blit(ctx, this.atlas.ship(g.chassis.color), p.x, p.y, p.angle + Math.PI / 2);
    ctx.globalAlpha = 1;
  }

  drawCore(ctx: CanvasRenderingContext2D): void {
    const c = this.game.core;
    const pulse = 0.5 + 0.5 * Math.sin(c.pulse * 2);
    const low = c.hp / c.maxHp < 0.3;
    const energy = low ? '#FF6B6B' : '#FACC15';

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const boost = this.game.debugCoreBoost || 1;
    this.drawGlow(ctx, c.x, c.y, 130 * boost, energy, (boost > 1 ? 0.6 : 0.28) + pulse * 0.1 + c.hitGlow * 0.3);
    ctx.restore();

    this.blit(ctx, this.atlas.coreBase, c.x, c.y);

    // energy orb
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const orbR = 22 + pulse * 3;
    const og = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, orbR);
    og.addColorStop(0, '#FFFFFF');
    og.addColorStop(0.35, c.hitFlash > 0 ? '#FFFFFF' : '#FEF08A');
    og.addColorStop(0.7, hexA(energy, 0.8));
    og.addColorStop(1, hexA(energy, 0));
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(c.x, c.y, orbR, 0, TAU);
    ctx.fill();
    // plasma arcs inside the well
    ctx.strokeStyle = hexA('#FFF7C2', 0.7);
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const a = c.pulse * 3 + i * 2.1;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      let x = c.x;
      let y = c.y;
      for (let k = 1; k <= 4; k++) {
        x = c.x + Math.cos(a + Math.sin(this.time * 9 + k) * 0.4) * k * 8;
        y = c.y + Math.sin(a + Math.sin(this.time * 9 + k) * 0.4) * k * 8;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // rotating rings (store-asset capture can enlarge them so the core still reads at 250 px)
    const k = this.game.debugCoreBoost || 1;
    ctx.translate(c.x, c.y);
    ctx.rotate(c.pulse * 0.35);
    ctx.drawImage(this.atlas.coreRing.c, -85 * k, -85 * k, 170 * k, 170 * k);
    if (k > 1) ctx.drawImage(this.atlas.coreRing.c, -85 * k, -85 * k, 170 * k, 170 * k);
    ctx.rotate(-c.pulse * 0.9);
    ctx.globalAlpha = 0.6;
    ctx.drawImage(this.atlas.coreRing.c, -64 * k, -64 * k, 128 * k, 128 * k);
    ctx.globalAlpha = 1;
    // crisp bright rim so the ring holds its shape over dense effects
    ctx.strokeStyle = hexA('#FFF1A8', k > 1 ? 0.95 : 0.5);
    ctx.lineWidth = k > 1 ? 5 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, 86 * k, 0, TAU);
    ctx.stroke();
    if (k > 1) {
      ctx.strokeStyle = hexA('#7DF9FF', 0.85);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 96 * k, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();

    // Core HP arc.
    const ratio = clamp(c.hp / c.maxHp, 0, 1);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r + 40, 0, TAU);
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = low ? '#FF2A6D' : '#FACC15';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r + 40, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
    ctx.stroke();
    ctx.restore();

    if (this.game.chassis.coreAura) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(250,204,21,0.22)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 10]);
      ctx.lineDashOffset = this.time * 20;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 150, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }
}
