export type ParticleShape = 'shard' | 'spark' | 'glow' | 'ring';

export class Particle {
  active = false;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  life = 0;
  maxLife = 1;
  size = 3;
  color = '#00F0FF';
  rot = 0;
  vr = 0;
  shape: ParticleShape = 'spark';
  drag = 0.9;
  glow = 0;

  reset(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: string,
    shape: ParticleShape,
  ): void {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = life;
    this.maxLife = life;
    this.size = size;
    this.color = color;
    this.shape = shape;
    this.rot = Math.random() * Math.PI * 2;
    this.vr = (Math.random() - 0.5) * 8;
    this.drag = 0.88;
    this.glow = 8;
  }
}
