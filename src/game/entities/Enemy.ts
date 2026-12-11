import { ENEMIES, type EnemyDef, type EnemyKind } from '../data/enemies';

export class Enemy {
  active = false;
  id = 0;
  kind: EnemyKind = 'swarmer';
  def: EnemyDef = ENEMIES.swarmer;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  speed = 80;
  r = 12;
  hp = 10;
  maxHp = 10;
  damage = 8;
  flash = 0;
  /** Slow multiplier timer and strength. */
  slowT = 0;
  slowAmt = 0;
  angle = 0;
  state: 'move' | 'windup' | 'charge' | 'recover' = 'move';
  timer = 0;
  attackCd = 0;
  /** Per-enemy cooldown so orbiting blades cannot hit every frame. */
  bladeCd = 0;
  elite = false;
  boss = false;
  phase = 0;
  telegraphAngle = 0;
  /** Boss pattern timers. */
  laserAngle = 0;
  laserT = 0;
  summonT = 4;
  burstT = 2;
  chargeDirX = 0;
  chargeDirY = 0;
  spawnT = 0;
  wobble = 0;
  knockX = 0;
  knockY = 0;

  reset(kind: EnemyKind, x: number, y: number, hpScale = 1, speedScale = 1, id = 0): void {
    const def = ENEMIES[kind];
    this.def = def;
    this.kind = kind;
    this.id = id;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.speed = def.speed * speedScale;
    this.r = def.radius;
    this.hp = def.hp * hpScale;
    this.maxHp = this.hp;
    this.damage = def.damage;
    this.flash = 0;
    this.slowT = 0;
    this.slowAmt = 0;
    this.angle = 0;
    this.state = 'move';
    this.timer = 0;
    this.attackCd = 0;
    this.bladeCd = 0;
    this.elite = kind === 'elite';
    this.boss = kind === 'boss1' || kind === 'boss2';
    this.phase = 0;
    this.telegraphAngle = 0;
    this.laserAngle = 0;
    this.laserT = 0;
    this.summonT = 4;
    this.burstT = 2.4;
    this.chargeDirX = 0;
    this.chargeDirY = 0;
    this.spawnT = 0;
    this.wobble = Math.random() * Math.PI * 2;
    this.knockX = 0;
    this.knockY = 0;
  }

  get isBoss(): boolean {
    return this.boss;
  }

  /** Facing direction used by the Shielder front shield. */
  get faceX(): number {
    return Math.cos(this.angle);
  }

  get faceY(): number {
    return Math.sin(this.angle);
  }
}
