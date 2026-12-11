import type { Enemy } from './Enemy';

export type ProjectileKind = 'bullet' | 'missile' | 'rail' | 'enemy' | 'laser';

export class Projectile {
  active = false;
  kind: ProjectileKind = 'bullet';
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  r = 5;
  width = 5;
  damage = 0;
  life = 0;
  pierce = 0;
  aoe = 0;
  friendly = true;
  color = '#00F0FF';
  homing = 0;
  target: Enemy | null = null;
  slowAmt = 0;
  slowTime = 0;
  crit = false;
  trailTimer = 0;
  /** Enemies already hit (piercing shots). */
  hitIds: number[] = [];

  reset(): void {
    this.hitIds.length = 0;
    this.target = null;
    this.pierce = 0;
    this.aoe = 0;
    this.slowAmt = 0;
    this.slowTime = 0;
    this.crit = false;
    this.life = 3;
    this.r = 5;
    this.width = 5;
    this.homing = 0;
    this.trailTimer = 0;
  }

  hasHit(id: number): boolean {
    return this.hitIds.indexOf(id) !== -1;
  }

  markHit(id: number): void {
    this.hitIds.push(id);
  }
}
