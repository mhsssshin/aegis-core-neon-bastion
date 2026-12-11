export type GemKind = 'xp' | 'core' | 'chest' | 'heal';

export class XpGem {
  active = false;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  value = 1;
  kind: GemKind = 'xp';
  magnet = false;
  bob = 0;
  life = 24;

  reset(x: number, y: number, kind: GemKind, value: number): void {
    this.x = x;
    this.y = y;
    this.kind = kind;
    this.value = value;
    this.vx = 0;
    this.vy = 0;
    this.magnet = false;
    this.bob = Math.random() * Math.PI * 2;
    this.life = 24;
  }
}
