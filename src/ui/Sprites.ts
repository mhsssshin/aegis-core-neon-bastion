/**
 * Sprites — pre-rendered "neon-mech" art for Aegis Core.
 *
 * Dark gunmetal hulls with bevels and rim light, plus neon emissive parts.
 * Everything is painted once into offscreen canvases (2× supersampled) and
 * blitted per frame, so the game keeps 60 fps with hundreds of enemies.
 */

import { ARENA } from '../game/Game';
import { VIEW_H, VIEW_W } from '../core/math';

export interface Sprite {
  c: HTMLCanvasElement;
  w: number;
  h: number;
}

const SS = 2;

function make(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void): Sprite {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * SS);
  c.height = Math.ceil(h * SS);
  const ctx = c.getContext('2d')!;
  ctx.scale(SS, SS);
  ctx.translate(w / 2, h / 2);
  paint(ctx);
  return { c, w, h };
}

export function hexA(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return `rgba(${parseInt(f.slice(0, 2), 16)},${parseInt(f.slice(2, 4), 16)},${parseInt(f.slice(4, 6), 16)},${a})`;
}

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function poly(ctx: CanvasRenderingContext2D, pts: number[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

function ngon(n: number, r: number, rot = 0, inner?: number): number[] {
  const pts: number[] = [];
  const total = inner ? n * 2 : n;
  for (let i = 0; i < total; i++) {
    const a = rot + (i / total) * Math.PI * 2;
    const rr = inner && i % 2 ? inner : r;
    pts.push(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return pts;
}

function lin(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

function rad(ctx: CanvasRenderingContext2D, x: number, y: number, r0: number, r1: number, stops: [number, string][], fx = x, fy = y): CanvasGradient {
  const g = ctx.createRadialGradient(fx, fy, r0, x, y, r1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

const METAL: [number, string][] = [
  [0, '#5B6577'],
  [0.45, '#2B3242'],
  [1, '#11151E'],
];

/** gunmetal fill with top-left key light */
function metal(ctx: CanvasRenderingContext2D, r: number, dark = false): CanvasGradient {
  return rad(ctx, 0, 0, r * 0.05, r * 1.2, dark ? [[0, '#3A4152'], [0.5, '#1C212C'], [1, '#090B10']] : METAL, -r * 0.35, -r * 0.45);
}

/** neon emissive stroke: soft halo + bright core */
function neon(ctx: CanvasRenderingContext2D, color: string, width: number): void {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = width * 4;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = Math.max(0.6, width * 0.35);
  ctx.stroke();
  ctx.restore();
}

function glowDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = rad(ctx, x, y, 0, r * 2.4, [
    [0, '#FFFFFF'],
    [0.25, color],
    [1, hexA(color, 0)],
  ]);
  ctx.beginPath();
  ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
  ctx.fill();
}

function outline(ctx: CanvasRenderingContext2D, w = 1.6): void {
  ctx.strokeStyle = '#05070B';
  ctx.lineWidth = w;
  ctx.stroke();
}

function rimLight(ctx: CanvasRenderingContext2D, pts: number[]): void {
  ctx.save();
  poly(ctx, pts);
  ctx.clip();
  ctx.translate(1.2, 1.4);
  poly(ctx, pts);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

/** white silhouette (for hit flash) */
function silhouette(s: Sprite): Sprite {
  const c = document.createElement('canvas');
  c.width = s.c.width;
  c.height = s.c.height;
  const x = c.getContext('2d')!;
  x.drawImage(s.c, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = '#FFFFFF';
  x.fillRect(0, 0, c.width, c.height);
  return { c, w: s.w, h: s.h };
}

export class AegisAtlas {
  floor!: HTMLCanvasElement;
  glow = new Map<string, Sprite>();
  enemies = new Map<string, Sprite>();
  enemyFlash = new Map<string, Sprite>();
  ships = new Map<string, Sprite>();
  coreBase!: Sprite;
  coreRing!: Sprite;
  turret!: Sprite;
  gem!: Sprite;
  chest!: Sprite;
  blade!: Sprite;
  bladeEvo!: Sprite;
  missile!: Sprite;
  shard!: Sprite;

  constructor() {
    this.floor = this.paintFloor();
    this.coreBase = this.paintCoreBase();
    this.coreRing = this.paintCoreRing();
    this.turret = this.paintTurret();
    this.gem = this.paintGem();
    this.chest = this.paintChest();
    this.blade = this.paintBlade('#5EEAD4', 15);
    this.bladeEvo = this.paintBlade('#99F6E4', 20);
    this.missile = this.paintMissile();
    for (const k of ['swarmer', 'mini', 'breaker', 'sniper', 'splitter', 'shielder', 'elite', 'boss1', 'boss2']) {
      const s = this.paintEnemy(k);
      this.enemies.set(k, s);
      this.enemyFlash.set(k, silhouette(s));
    }
  }

  glowOf(color: string): Sprite {
    let s = this.glow.get(color);
    if (!s) {
      s = make(64, 64, (ctx) => {
        ctx.fillStyle = rad(ctx, 0, 0, 0, 32, [
          [0, hexA(color, 1)],
          [0.18, hexA(color, 0.6)],
          [0.45, hexA(color, 0.18)],
          [1, hexA(color, 0)],
        ]);
        ctx.fillRect(-32, -32, 64, 64);
      });
      this.glow.set(color, s);
    }
    return s;
  }

  ship(color: string): Sprite {
    let s = this.ships.get(color);
    if (!s) {
      s = this.paintShip(color);
      this.ships.set(color, s);
    }
    return s;
  }

  // ------------------------------------------------------------------ floor

  private paintFloor(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = VIEW_W * 1.5;
    c.height = VIEW_H * 1.5;
    const g = c.getContext('2d')!;
    g.scale(1.5, 1.5);
    const r = rng(42);

    // void around the arena
    g.fillStyle = '#04060C';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    const sky = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 100, VIEW_W / 2, VIEW_H / 2, 900);
    sky.addColorStop(0, '#0E1530');
    sky.addColorStop(1, '#03040A');
    g.fillStyle = sky;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    const L = ARENA.left;
    const T = ARENA.top;
    const W = ARENA.right - ARENA.left;
    const H = ARENA.bottom - ARENA.top;

    // arena deck plates
    g.save();
    g.beginPath();
    g.rect(L, T, W, H);
    g.clip();
    g.fillStyle = '#0B101C';
    g.fillRect(L, T, W, H);
    const S = 64;
    for (let y = T; y < T + H; y += S) {
      for (let x = L; x < L + W; x += S) {
        const k = r();
        const pg = g.createLinearGradient(x, y, x + S, y + S);
        const base = 14 + Math.floor(k * 8);
        pg.addColorStop(0, `rgb(${base + 6},${base + 10},${base + 22})`);
        pg.addColorStop(1, `rgb(${base - 4},${base - 2},${base + 8})`);
        g.fillStyle = pg;
        g.fillRect(x + 2, y + 2, S - 4, S - 4);
        // bevel
        g.fillStyle = 'rgba(255,255,255,0.05)';
        g.fillRect(x + 2, y + 2, S - 4, 1.5);
        g.fillRect(x + 2, y + 2, 1.5, S - 4);
        g.fillStyle = 'rgba(0,0,0,0.45)';
        g.fillRect(x + 2, y + S - 3.5, S - 4, 1.5);
        g.fillRect(x + S - 3.5, y + 2, 1.5, S - 4);
        // occasional detail
        if (k > 0.82) {
          g.fillStyle = 'rgba(0,0,0,0.22)';
          for (let i = 0; i < 4; i++) g.fillRect(x + 14 + i * 9, y + 22, 5, 20);
        } else if (k < 0.08) {
          g.strokeStyle = 'rgba(0,240,255,0.10)';
          g.lineWidth = 1;
          g.strokeRect(x + 12, y + 12, S - 24, S - 24);
        }
        // bolts
        g.fillStyle = 'rgba(160,180,210,0.18)';
        for (const [bx, by] of [[6, 6], [S - 6, 6], [6, S - 6], [S - 6, S - 6]]) {
          g.beginPath();
          g.arc(x + bx, y + by, 1.3, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    // emissive seams
    g.strokeStyle = 'rgba(0,240,255,0.07)';
    g.lineWidth = 1;
    for (let x = L; x <= L + W; x += S) {
      g.beginPath();
      g.moveTo(x + 0.5, T);
      g.lineTo(x + 0.5, T + H);
      g.stroke();
    }
    for (let y = T; y <= T + H; y += S) {
      g.beginPath();
      g.moveTo(L, y + 0.5);
      g.lineTo(L + W, y + 0.5);
      g.stroke();
    }
    // scuffs
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = r() > 0.5 ? 'rgba(0,0,0,0.25)' : 'rgba(180,200,255,0.04)';
      g.fillRect(L + r() * W, T + r() * H, 1 + r() * 2, 1);
    }

    // core platform
    const cx = VIEW_W / 2;
    const cy = 392;
    const plat = g.createRadialGradient(cx - 40, cy - 50, 10, cx, cy, 190);
    plat.addColorStop(0, '#2A3142');
    plat.addColorStop(0.7, '#151A26');
    plat.addColorStop(1, '#0B0F18');
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.beginPath();
    g.arc(cx + 4, cy + 6, 186, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = plat;
    g.beginPath();
    g.arc(cx, cy, 180, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#05070B';
    g.lineWidth = 3;
    g.stroke();
    // yellow hazard ring
    g.save();
    g.beginPath();
    g.arc(cx, cy, 172, 0, Math.PI * 2);
    g.arc(cx, cy, 160, 0, Math.PI * 2, true);
    g.clip();
    for (let i = 0; i < 64; i++) {
      g.fillStyle = i % 2 ? '#0D1018' : 'rgba(250,204,21,0.55)';
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, 180, (i / 64) * Math.PI * 2, ((i + 1) / 64) * Math.PI * 2);
      g.closePath();
      g.fill();
    }
    g.restore();
    // engraved rings and glyph ticks
    g.strokeStyle = 'rgba(250,204,21,0.25)';
    g.lineWidth = 1.5;
    for (const rr of [140, 112]) {
      g.beginPath();
      g.arc(cx, cy, rr, 0, Math.PI * 2);
      g.stroke();
    }
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const l = i % 3 === 0 ? 12 : 6;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 140, cy + Math.sin(a) * 140);
      g.lineTo(cx + Math.cos(a) * (140 - l), cy + Math.sin(a) * (140 - l));
      g.stroke();
    }
    // radial conduits
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      g.strokeStyle = 'rgba(0,0,0,0.6)';
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 182, cy + Math.sin(a) * 182);
      g.lineTo(cx + Math.cos(a) * 330, cy + Math.sin(a) * 330);
      g.stroke();
      g.strokeStyle = 'rgba(250,204,21,0.16)';
      g.lineWidth = 2;
      g.stroke();
    }
    g.restore();

    // arena wall
    g.save();
    g.lineJoin = 'round';
    g.strokeStyle = '#05070C';
    g.lineWidth = 16;
    g.strokeRect(L - 8, T - 8, W + 16, H + 16);
    const wall = g.createLinearGradient(0, T - 14, 0, T + 2);
    wall.addColorStop(0, '#3A4356');
    wall.addColorStop(1, '#151A25');
    g.strokeStyle = wall;
    g.lineWidth = 10;
    g.strokeRect(L - 8, T - 8, W + 16, H + 16);
    g.shadowColor = '#00F0FF';
    g.shadowBlur = 14;
    g.strokeStyle = 'rgba(0,240,255,0.65)';
    g.lineWidth = 2;
    g.strokeRect(L - 2, T - 2, W + 4, H + 4);
    g.shadowBlur = 0;
    g.restore();

    // corner pylons
    for (const [x, y] of [[L, T], [L + W, T], [L, T + H], [L + W, T + H]]) {
      g.save();
      g.translate(x, y);
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.beginPath();
      g.arc(3, 4, 20, 0, Math.PI * 2);
      g.fill();
      const pg = g.createRadialGradient(-6, -7, 2, 0, 0, 20);
      pg.addColorStop(0, '#606B80');
      pg.addColorStop(1, '#141822');
      g.fillStyle = pg;
      g.beginPath();
      g.arc(0, 0, 18, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#05070B';
      g.lineWidth = 2;
      g.stroke();
      g.shadowColor = '#00F0FF';
      g.shadowBlur = 16;
      g.fillStyle = '#7DF9FF';
      g.beginPath();
      g.arc(0, 0, 5, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
      g.restore();
    }

    // vignette
    const v = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 260, VIEW_W / 2, VIEW_H / 2, 820);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = v;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    return c;
  }

  // ------------------------------------------------------------------ core

  private paintCoreBase(): Sprite {
    return make(150, 150, (ctx) => {
      const R = 52;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.arc(4, 6, R + 10, 0, Math.PI * 2);
      ctx.fill();
      // armored hex housing with 6 struts
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);
        poly(ctx, [R - 4, -10, R + 14, -6, R + 14, 6, R - 4, 10]);
        ctx.fillStyle = lin(ctx, R, -10, R, 10, [
          [0, '#6A7488'],
          [1, '#1A1F2B'],
        ]);
        ctx.fill();
        outline(ctx, 1.4);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(R + 8, -3, 4, 6);
        ctx.restore();
      }
      const hex = ngon(6, R, Math.PI / 6);
      poly(ctx, hex);
      ctx.fillStyle = metal(ctx, R);
      ctx.fill();
      rimLight(ctx, hex);
      poly(ctx, hex);
      outline(ctx, 2.4);
      // inner well
      ctx.fillStyle = '#05070B';
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.66, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(250,204,21,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        ctx.fillStyle = '#C9D2E3';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (R - 8), Math.sin(a) * (R - 8), 2, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  private paintCoreRing(): Sprite {
    return make(170, 170, (ctx) => {
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a0 = (i / 3) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(0, 0, 76, a0 + 0.15, a0 + Math.PI * 0.55);
        neon(ctx, '#FACC15', 3);
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.fillStyle = 'rgba(254,240,138,0.7)';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 66, Math.sin(a) * 66, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  // ------------------------------------------------------------------ player

  private paintShip(color: string): Sprite {
    // ship points up (-y); renderer rotates by angle + 90°
    return make(64, 64, (ctx) => {
      // wings
      const wing = [0, -8, 22, 12, 24, 20, 8, 16, 0, 20, -8, 16, -24, 20, -22, 12];
      ctx.save();
      ctx.translate(2, 3);
      poly(ctx, wing);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fill();
      ctx.restore();
      poly(ctx, wing);
      ctx.fillStyle = lin(ctx, 0, -8, 0, 22, [
        [0, '#566175'],
        [1, '#161A24'],
      ]);
      ctx.fill();
      outline(ctx, 1.6);
      // wing neon edges
      ctx.beginPath();
      ctx.moveTo(6, -2);
      ctx.lineTo(22, 12);
      ctx.lineTo(24, 19);
      neon(ctx, color, 1.6);
      ctx.beginPath();
      ctx.moveTo(-6, -2);
      ctx.lineTo(-22, 12);
      ctx.lineTo(-24, 19);
      neon(ctx, color, 1.6);
      // wing-tip cannons
      for (const s of [-1, 1]) {
        ctx.fillStyle = lin(ctx, s * 17, 0, s * 21, 0, [
          [0, '#A9B4C8'],
          [1, '#3A4252'],
        ]);
        ctx.fillRect(s * 19 - 2, -2, 4, 14);
        ctx.strokeStyle = '#05070B';
        ctx.lineWidth = 1;
        ctx.strokeRect(s * 19 - 2, -2, 4, 14);
      }
      // fuselage
      const body = [0, -26, 7, -10, 8, 14, 4, 22, -4, 22, -8, 14, -7, -10];
      poly(ctx, body);
      ctx.fillStyle = lin(ctx, -8, 0, 8, 0, [
        [0, '#1E2430'],
        [0.35, '#8995AA'],
        [0.6, '#4A5468'],
        [1, '#161A24'],
      ]);
      ctx.fill();
      outline(ctx, 1.6);
      // panel lines
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-6, 4);
      ctx.lineTo(6, 4);
      ctx.moveTo(-7, 12);
      ctx.lineTo(7, 12);
      ctx.stroke();
      // spine light
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(0, -12);
      neon(ctx, color, 1.4);
      // canopy
      poly(ctx, [0, -16, 4, -6, 3, 2, -3, 2, -4, -6]);
      ctx.fillStyle = lin(ctx, 0, -16, 0, 2, [
        [0, '#E0FDFF'],
        [0.4, hexA(color, 1)],
        [1, '#062A33'],
      ]);
      ctx.fill();
      ctx.strokeStyle = '#03141A';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      poly(ctx, [-1, -13, 1.5, -8, 0, -6, -2, -9]);
      ctx.fill();
      // engine nozzles
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#0A0D13';
        ctx.fillRect(s * 3 - 2, 19, 4, 4);
        glowDot(ctx, s * 3, 22, 1.4, color);
      }
    });
  }

  // ------------------------------------------------------------------ enemies

  private paintEnemy(kind: string): Sprite {
    switch (kind) {
      case 'swarmer':
        return this.paintDart(11, '#FF2A6D', false);
      case 'mini':
        return this.paintDart(8, '#FB7185', true);
      case 'breaker':
        return this.paintBreaker();
      case 'sniper':
        return this.paintSniper();
      case 'splitter':
        return this.paintSplitter();
      case 'shielder':
        return this.paintShielder();
      case 'elite':
        return this.paintElite();
      case 'boss1':
        return this.paintPrism();
      default:
        return this.paintOmega();
    }
  }

  /** small insect-like attack drone, facing +x */
  private paintDart(r: number, color: string, mini: boolean): Sprite {
    const S = r * 4;
    return make(S, S, (ctx) => {
      // mandibles
      ctx.strokeStyle = '#1A1F2A';
      ctx.lineWidth = r * 0.28;
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(r * 0.6, s * r * 0.35);
        ctx.quadraticCurveTo(r * 1.4, s * r * 0.55, r * 1.55, s * r * 0.12);
        ctx.stroke();
      }
      // wings (blurred membranes)
      for (const s of [-1, 1]) {
        ctx.fillStyle = hexA(color, 0.28);
        ctx.beginPath();
        ctx.ellipse(-r * 0.2, s * r * 0.85, r * 0.85, r * 0.38, s * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = hexA(color, 0.6);
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      const body = [r * 1.15, 0, r * 0.2, -r * 0.62, -r * 0.95, -r * 0.42, -r * 1.2, 0, -r * 0.95, r * 0.42, r * 0.2, r * 0.62];
      poly(ctx, body);
      ctx.fillStyle = metal(ctx, r);
      ctx.fill();
      rimLight(ctx, body);
      poly(ctx, body);
      outline(ctx, 1.4);
      // neon stripe
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, 0);
      ctx.lineTo(r * 0.2, 0);
      neon(ctx, color, mini ? 1.1 : 1.4);
      glowDot(ctx, r * 0.55, 0, r * 0.2, color);
    });
  }

  /** heavy hex crawler that rams the core */
  private paintBreaker(): Sprite {
    const r = 20;
    return make(r * 3.4, r * 3.4, (ctx) => {
      // legs
      ctx.strokeStyle = '#141820';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
        ctx.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35);
        ctx.stroke();
      }
      const hex = ngon(6, r, 0);
      poly(ctx, hex);
      ctx.fillStyle = metal(ctx, r);
      ctx.fill();
      rimLight(ctx, hex);
      poly(ctx, hex);
      outline(ctx, 2);
      // armor plates
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const b = a + Math.PI / 3;
        poly(ctx, [Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, Math.cos(b) * r * 0.9, Math.sin(b) * r * 0.9, Math.cos(b) * r * 0.55, Math.sin(b) * r * 0.55, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55]);
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)';
        ctx.fill();
      }
      // ram horn (+x)
      poly(ctx, [r * 1.3, 0, r * 0.75, -r * 0.35, r * 0.75, r * 0.35]);
      ctx.fillStyle = lin(ctx, r * 0.7, -r * 0.3, r * 0.7, r * 0.3, [
        [0, '#C2CBDA'],
        [1, '#3B4352'],
      ]);
      ctx.fill();
      outline(ctx, 1.2);
      // core eye
      poly(ctx, ngon(6, r * 0.42, 0));
      ctx.fillStyle = '#0A0C12';
      ctx.fill();
      poly(ctx, ngon(6, r * 0.42, 0));
      neon(ctx, '#FF2A6D', 1.6);
      glowDot(ctx, 0, 0, r * 0.18, '#FF2A6D');
    });
  }

  /** long-barrel sniper walker, facing +x */
  private paintSniper(): Sprite {
    const r = 13;
    return make(r * 5, r * 4, (ctx) => {
      // barrel
      ctx.fillStyle = lin(ctx, 0, -2, 0, 2, [
        [0, '#B9C3D3'],
        [1, '#2E3644'],
      ]);
      ctx.fillRect(r * 0.5, -2.2, r * 1.7, 4.4);
      ctx.strokeStyle = '#05070B';
      ctx.lineWidth = 1;
      ctx.strokeRect(r * 0.5, -2.2, r * 1.7, 4.4);
      glowDot(ctx, r * 2.2, 0, 1.6, '#FB7185');
      const body = [r * 0.9, 0, 0, -r * 1.1, -r * 0.9, 0, 0, r * 1.1];
      poly(ctx, body);
      ctx.fillStyle = metal(ctx, r);
      ctx.fill();
      rimLight(ctx, body);
      poly(ctx, body);
      outline(ctx, 1.6);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.8);
      ctx.lineTo(r * 0.6, 0);
      ctx.lineTo(0, r * 0.8);
      neon(ctx, '#FB7185', 1.3);
      // scope lens
      ctx.fillStyle = '#05070B';
      ctx.beginPath();
      ctx.arc(-r * 0.1, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      glowDot(ctx, -r * 0.1, 0, r * 0.14, '#FB7185');
    });
  }

  /** cube that splits into shardlings */
  private paintSplitter(): Sprite {
    const r = 18;
    return make(r * 3, r * 3, (ctx) => {
      const s = r * 0.92;
      const sq = [-s, -s, s, -s, s, s, -s, s];
      ctx.save();
      ctx.translate(2, 3);
      poly(ctx, sq);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fill();
      ctx.restore();
      poly(ctx, sq);
      ctx.fillStyle = metal(ctx, r);
      ctx.fill();
      rimLight(ctx, sq);
      poly(ctx, sq);
      outline(ctx, 2);
      // 4 sub-cubes seams
      ctx.beginPath();
      ctx.moveTo(-s, 0);
      ctx.lineTo(s, 0);
      ctx.moveTo(0, -s);
      ctx.lineTo(0, s);
      neon(ctx, '#FF2A6D', 1.3);
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fillRect(x * s * 0.5 - s * 0.32, y * s * 0.5 - s * 0.32, s * 0.64, s * 0.64);
        glowDot(ctx, x * s * 0.5, y * s * 0.5, 1.5, '#FF2A6D');
      }
    });
  }

  /** pentagon tank with a frontal energy shield (shield drawn live), facing +x */
  private paintShielder(): Sprite {
    const r = 17;
    return make(r * 3.2, r * 3.2, (ctx) => {
      const pent = ngon(5, r, 0);
      poly(ctx, pent);
      ctx.fillStyle = metal(ctx, r);
      ctx.fill();
      rimLight(ctx, pent);
      poly(ctx, pent);
      outline(ctx, 2);
      // shield emitter arms
      for (const s of [-1, 1]) {
        ctx.fillStyle = lin(ctx, 0, s * r * 0.4, 0, s * r * 0.9, [
          [0, '#9AA5B8'],
          [1, '#262C38'],
        ]);
        poly(ctx, [r * 0.4, s * r * 0.4, r * 1.05, s * r * 0.75, r * 0.95, s * r * 0.95, r * 0.2, s * r * 0.7]);
        ctx.fill();
        outline(ctx, 1);
        glowDot(ctx, r * 1.0, s * r * 0.85, 1.4, '#F43F5E');
      }
      poly(ctx, ngon(5, r * 0.5, 0));
      ctx.fillStyle = '#0A0C12';
      ctx.fill();
      poly(ctx, ngon(5, r * 0.5, 0));
      neon(ctx, '#F43F5E', 1.4);
      glowDot(ctx, 0, 0, r * 0.14, '#F43F5E');
    });
  }

  private paintElite(): Sprite {
    const r = 26;
    return make(r * 3.2, r * 3.2, (ctx) => {
      const star = ngon(8, r, 0, r * 0.64);
      poly(ctx, star);
      ctx.fillStyle = metal(ctx, r);
      ctx.fill();
      rimLight(ctx, star);
      poly(ctx, star);
      outline(ctx, 2.2);
      poly(ctx, star);
      ctx.save();
      ctx.globalAlpha = 0.55;
      neon(ctx, '#FBBF24', 1.4);
      ctx.restore();
      // gold armor crown
      const oct = ngon(8, r * 0.55, Math.PI / 8);
      poly(ctx, oct);
      ctx.fillStyle = rad(ctx, 0, 0, 1, r * 0.55, [
        [0, '#FFE8A3'],
        [0.6, '#C98A0B'],
        [1, '#5A3A04'],
      ], -r * 0.2, -r * 0.25);
      ctx.fill();
      outline(ctx, 1.6);
      ctx.fillStyle = '#0A0C12';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      glowDot(ctx, 0, 0, r * 0.12, '#FBBF24');
    });
  }

  private paintPrism(): Sprite {
    const r = 52;
    return make(r * 3, r * 3, (ctx) => {
      const star = ngon(12, r * 1.08, 0, r * 0.62);
      ctx.save();
      ctx.translate(4, 6);
      poly(ctx, star);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fill();
      ctx.restore();
      poly(ctx, star);
      ctx.fillStyle = metal(ctx, r);
      ctx.fill();
      // crystal facets
      for (let i = 0; i < 12; i += 2) {
        const a0 = (i / 12) * Math.PI * 2;
        const a1 = ((i + 1) / 12) * Math.PI * 2;
        const am = ((i - 1) / 12) * Math.PI * 2;
        poly(ctx, [0, 0, Math.cos(am) * r * 0.62, Math.sin(am) * r * 0.62, Math.cos(a0) * r * 1.08, Math.sin(a0) * r * 1.08, Math.cos(a1) * r * 0.62, Math.sin(a1) * r * 0.62]);
        ctx.fillStyle = i % 4 === 0 ? 'rgba(255,42,109,0.22)' : 'rgba(255,180,210,0.12)';
        ctx.fill();
      }
      poly(ctx, star);
      outline(ctx, 3);
      poly(ctx, star);
      neon(ctx, '#FF2A6D', 2);
      // core
      ctx.fillStyle = '#08090E';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rad(ctx, 0, 0, 0, r * 0.32, [
        [0, '#FFFFFF'],
        [0.3, '#FF9EC0'],
        [1, '#7A0A2E'],
      ]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  private paintOmega(): Sprite {
    const r = 62;
    return make(r * 2.8, r * 2.8, (ctx) => {
      const gear = ngon(16, r * 1.02, 0, r * 0.82);
      ctx.save();
      ctx.translate(5, 7);
      poly(ctx, gear);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fill();
      ctx.restore();
      poly(ctx, gear);
      ctx.fillStyle = metal(ctx, r);
      ctx.fill();
      rimLight(ctx, gear);
      poly(ctx, gear);
      outline(ctx, 3);
      // armor ring with vents
      ctx.fillStyle = metal(ctx, r * 0.75, true);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#05070B';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i / 8) * Math.PI * 2);
        ctx.fillStyle = '#06080C';
        ctx.fillRect(r * 0.42, -4, r * 0.24, 8);
        ctx.fillStyle = hexA('#F43F5E', 0.8);
        ctx.fillRect(r * 0.44, -1.5, r * 0.2, 3);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      neon(ctx, '#F43F5E', 1.6);
      // eye
      ctx.fillStyle = '#06070A';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rad(ctx, 0, 0, 0, r * 0.28, [
        [0, '#FFFFFF'],
        [0.3, '#FF6B8A'],
        [1, '#5A0618'],
      ]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // ------------------------------------------------------------------ props

  private paintTurret(): Sprite {
    return make(48, 48, (ctx) => {
      const hex = ngon(6, 15, Math.PI / 6);
      ctx.save();
      ctx.translate(2, 3);
      poly(ctx, hex);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fill();
      ctx.restore();
      poly(ctx, hex);
      ctx.fillStyle = metal(ctx, 15);
      ctx.fill();
      rimLight(ctx, hex);
      poly(ctx, hex);
      outline(ctx, 1.6);
      poly(ctx, hex);
      ctx.save();
      ctx.globalAlpha = 0.6;
      neon(ctx, '#A3E635', 1.2);
      ctx.restore();
    });
  }

  private paintGem(): Sprite {
    return make(20, 24, (ctx) => {
      const pts = [0, -9, 6, -2, 0, 9, -6, -2];
      poly(ctx, pts);
      ctx.fillStyle = lin(ctx, -6, -9, 6, 9, [
        [0, '#DCFCE7'],
        [0.4, '#4ADE80'],
        [1, '#14532D'],
      ]);
      ctx.fill();
      poly(ctx, [0, -9, 6, -2, 0, -1]);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fill();
      poly(ctx, [0, -1, 6, -2, 0, 9]);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fill();
      poly(ctx, pts);
      ctx.strokeStyle = '#052E16';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
  }

  private paintChest(): Sprite {
    return make(36, 34, (ctx) => {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(-13, -9, 30, 24);
      ctx.fillStyle = lin(ctx, 0, -12, 0, 12, [
        [0, '#6B7488'],
        [1, '#1A1F2B'],
      ]);
      ctx.fillRect(-15, -11, 30, 22);
      ctx.strokeStyle = '#05070B';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-15, -11, 30, 22);
      ctx.fillStyle = lin(ctx, 0, -11, 0, -3, [
        [0, '#FFE8A3'],
        [1, '#B7791F'],
      ]);
      ctx.fillRect(-15, -11, 30, 6);
      ctx.fillRect(-3, -11, 6, 22);
      ctx.strokeStyle = '#3A2604';
      ctx.lineWidth = 1;
      ctx.strokeRect(-3, -11, 6, 22);
      glowDot(ctx, 0, 1, 2.2, '#FBBF24');
    });
  }

  private paintBlade(color: string, r: number): Sprite {
    return make(r * 3, r * 3, (ctx) => {
      const pts = ngon(4, r, 0, r * 0.32);
      poly(ctx, pts);
      ctx.fillStyle = rad(ctx, 0, 0, 1, r, [
        [0, '#FFFFFF'],
        [0.4, '#C7D2E3'],
        [1, '#4B5568'],
      ], -r * 0.2, -r * 0.2);
      ctx.fill();
      outline(ctx, 1.2);
      poly(ctx, pts);
      neon(ctx, color, 1.4);
      ctx.fillStyle = '#0B0E14';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      glowDot(ctx, 0, 0, r * 0.1, color);
    });
  }

  private paintMissile(): Sprite {
    return make(26, 14, (ctx) => {
      poly(ctx, [10, 0, 4, -3.5, -8, -3.5, -10, -6, -10, 6, -8, 3.5, 4, 3.5]);
      ctx.fillStyle = lin(ctx, 0, -4, 0, 4, [
        [0, '#E5E9F0'],
        [1, '#4B5563'],
      ]);
      ctx.fill();
      outline(ctx, 1);
      ctx.fillStyle = '#FBBF24';
      poly(ctx, [10, 0, 5, -3, 5, 3]);
      ctx.fill();
    });
  }
}
