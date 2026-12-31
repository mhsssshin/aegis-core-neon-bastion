import { rand } from '../../core/math';
import { getWave, type WaveDef } from '../data/waves';
import type { Enemy } from '../entities/Enemy';
import type { Game } from '../Game';
import { ARENA } from '../Game';

/** at most this many snipers alive at once (their telegraph lines must stay readable) */
export const MAX_SNIPERS = 8;
/** Breakers alive at once on a wave */
export const maxBreakers = (wave: number): number => 2 + Math.floor(wave / 3);

export class WaveDirector {
  wave = 1;
  def: WaveDef = getWave(1);
  timeLeft = 0;
  private spawnAcc = 0;
  private eliteSpawned = false;
  bossRef: Enemy | null = null;
  /** Id stamped on the boss at spawn; a pooled slot reused by another enemy gets a new id. */
  private bossId = -1;

  constructor(private game: Game) {}

  start(wave: number): void {
    this.wave = wave;
    this.def = getWave(wave);
    this.timeLeft = this.def.duration;
    this.spawnAcc = this.def.opening ?? 0;
    this.eliteSpawned = false;
    this.bossRef = null;
    this.bossId = -1;

    if (this.def.boss) this.spawnBoss(this.def.boss);
  }

  update(dt: number): void {
    const g = this.game;

    if (this.def.boss) {
      if (!this.bossAlive()) {
        this.bossRef = null;
        g.onWaveComplete(this.wave);
        return;
      }
    } else {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      // Timed waves end when their timer runs out (boss waves end on the boss kill).
      if (this.timeLeft <= 0) {
        g.onWaveComplete(this.wave);
        return;
      }
    }

    if (this.def.eliteAt !== undefined && !this.eliteSpawned && this.def.duration - this.timeLeft >= this.def.eliteAt) {
      this.eliteSpawned = true;
      this.spawnElite();
    }

    const alive = g.aliveEnemies();
    let cap = this.def.maxAlive;
    if (this.def.boss) cap = Math.max(10, this.def.maxAlive - 8);
    if (alive < cap) {
      this.spawnAcc += dt * this.def.spawnRate;
      while (this.spawnAcc >= 1 && g.aliveEnemies() < cap) {
        this.spawnAcc -= 1;
        this.spawnAdd();
      }
    } else {
      this.spawnAcc = Math.min(this.spawnAcc, 1.4);
    }
  }

  /** Makes `boss` the enemy this wave waits on (also used by the QA hook). */
  trackBoss(boss: Enemy): void {
    this.bossRef = boss;
    this.bossId = boss.id;
  }

  /**
   * True while the boss this wave spawned is still on the field. Also guards against the
   * boss being removed without a kill (its pooled slot deactivated or reused by another
   * enemy): the wave would otherwise wait forever for a boss that no longer exists.
   */
  private bossAlive(): boolean {
    const b = this.bossRef;
    return !!b && b.active && b.boss && b.id === this.bossId && b.hp > 0;
  }

  private spawnAdd(): void {
    // readability: snipers keep their distance and pile up in long waves; past the cap their slot goes to
    // the rest of the wave's pool (tests/wave7_density.mjs)
    const snipers = this.def.pool.some((p) => p.kind === 'sniper') ? this.game.enemies.filter((e) => e.active && e.kind === 'sniper').length : 0;
    let pool = snipers >= MAX_SNIPERS && this.def.pool.length > 1 ? this.def.pool.filter((p) => p.kind !== 'sniper') : this.def.pool;
    // tanky Breakers are capped per wave too (v1.2.1: 2 on wave 2, +1 every third wave)
    if (pool.some((p) => p.kind === 'breaker') && pool.length > 1) {
      const breakers = this.game.enemies.filter((e) => e.active && e.kind === 'breaker').length;
      if (breakers >= maxBreakers(this.wave)) pool = pool.filter((p) => p.kind !== 'breaker');
    }
    let total = 0;
    for (const entry of pool) total += entry.weight;
    let roll = Math.random() * total;
    let kind = pool[0].kind;
    for (const entry of pool) {
      roll -= entry.weight;
      if (roll <= 0) {
        kind = entry.kind;
        break;
      }
    }
    const pos = this.edgePosition();
    const enemy = this.game.spawnEnemy(kind, pos.x, pos.y, this.def.hpScale, this.def.speedScale);
    enemy.damage *= this.def.damageScale ?? 1;
  }

  private spawnBoss(kind: 'boss1' | 'boss2'): void {
    const g = this.game;
    const x = g.core.x;
    const y = ARENA.top + 90;
    const boss = g.spawnEnemy(kind, x, y, 1, 1);
    this.trackBoss(boss);
    g.onBossSpawned(boss);
  }

  private spawnElite(): void {
    const pos = this.edgePosition(160);
    const elite = this.game.spawnEnemy('elite', pos.x, pos.y, this.def.hpScale, this.def.speedScale);
    this.game.onEliteSpawned(elite);
  }

  private edgePosition(extra = 50): { x: number; y: number } {
    const side = Math.floor(rand(0, 4));
    const pad = extra;
    switch (side) {
      case 0:
        return { x: rand(ARENA.left, ARENA.right), y: ARENA.top - pad };
      case 1:
        return { x: ARENA.right + pad, y: rand(ARENA.top, ARENA.bottom) };
      case 2:
        return { x: rand(ARENA.left, ARENA.right), y: ARENA.bottom + pad };
      default:
        return { x: ARENA.left - pad, y: rand(ARENA.top, ARENA.bottom) };
    }
  }
}
