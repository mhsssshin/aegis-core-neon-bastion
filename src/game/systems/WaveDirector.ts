import { rand } from '../../core/math';
import { getWave, type WaveDef } from '../data/waves';
import type { Enemy } from '../entities/Enemy';
import type { Game } from '../Game';
import { ARENA } from '../Game';

export class WaveDirector {
  wave = 1;
  def: WaveDef = getWave(1);
  timeLeft = 0;
  private spawnAcc = 0;
  private eliteSpawned = false;
  bossRef: Enemy | null = null;

  constructor(private game: Game) {}

  start(wave: number): void {
    this.wave = wave;
    this.def = getWave(wave);
    this.timeLeft = this.def.duration;
    this.spawnAcc = 0;
    this.eliteSpawned = false;
    this.bossRef = null;

    if (this.def.boss) this.spawnBoss(this.def.boss);
  }

  update(dt: number): void {
    const g = this.game;

    if (this.def.boss) {
      if (!this.bossRef || !this.bossRef.active) {
        this.bossRef = null;
        g.onWaveComplete(this.wave);
        return;
      }
    } else {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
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

  private spawnAdd(): void {
    const pool = this.def.pool;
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
    this.game.spawnEnemy(kind, pos.x, pos.y, this.def.hpScale, this.def.speedScale);
  }

  private spawnBoss(kind: 'boss1' | 'boss2'): void {
    const g = this.game;
    const x = g.core.x;
    const y = ARENA.top + 90;
    const boss = g.spawnEnemy(kind, x, y, 1, 1);
    this.bossRef = boss;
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
