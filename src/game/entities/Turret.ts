export class Turret {
  active = false;
  x = 0;
  y = 0;
  life = 0;
  maxLife = 10;
  cd = 0;
  angle = 0;
  range = 430;
  damage = 10;
  interval = 0.5;
  flash = 0;

  reset(x: number, y: number, life: number, damage: number, interval: number, range: number): void {
    this.x = x;
    this.y = y;
    this.life = life;
    this.maxLife = life;
    this.cd = 0.25;
    this.angle = 0;
    this.damage = damage;
    this.interval = interval;
    this.range = range;
    this.flash = 0;
  }
}
