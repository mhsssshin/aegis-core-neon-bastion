import type { EffectKind } from '../types';

const MAX_POINTS = 24;

export class Effect {
  active = false;
  kind: EffectKind = 'shockwave';
  x = 0;
  y = 0;
  x2 = 0;
  y2 = 0;
  r = 0;
  r2 = 0;
  life = 0;
  maxLife = 1;
  color = '#00F0FF';
  width = 2;
  angle = 0;
  rot = 0;
  points: number[] = new Array(MAX_POINTS * 2).fill(0);
  pointCount = 0;

  reset(kind: EffectKind, x: number, y: number, life: number): void {
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.x2 = x;
    this.y2 = y;
    this.r = 0;
    this.r2 = 0;
    this.life = life;
    this.maxLife = life;
    this.color = '#00F0FF';
    this.width = 2;
    this.angle = 0;
    this.rot = 0;
    this.pointCount = 0;
  }

  setPoints(pts: number[]): void {
    const n = Math.min(MAX_POINTS * 2, pts.length);
    for (let i = 0; i < n; i++) this.points[i] = pts[i];
    this.pointCount = n / 2;
  }

  get t(): number {
    return 1 - this.life / this.maxLife;
  }
}
