import type { EnemyKind } from './enemies';

export interface WaveDef {
  index: number;
  /** Wave length in seconds (boss waves end on the boss kill). */
  duration: number;
  /** Enemies per second fed into the arena. */
  spawnRate: number;
  /** Hard cap of simultaneously living enemies. */
  maxAlive: number;
  pool: { kind: EnemyKind; weight: number }[];
  /** Seconds into the wave when the Elite Warden arrives. */
  eliteAt?: number;
  boss?: 'boss1' | 'boss2';
  hpScale: number;
  speedScale: number;
}

export const WAVES: WaveDef[] = [
  {
    index: 1,
    duration: 30,
    spawnRate: 1.55,
    maxAlive: 22,
    pool: [{ kind: 'swarmer', weight: 1 }],
    hpScale: 1,
    speedScale: 1,
  },
  {
    index: 2,
    duration: 35,
    spawnRate: 1.9,
    maxAlive: 30,
    pool: [
      { kind: 'swarmer', weight: 3 },
      { kind: 'breaker', weight: 0.7 },
    ],
    hpScale: 1.08,
    speedScale: 1.02,
  },
  {
    index: 3,
    duration: 40,
    spawnRate: 2.15,
    maxAlive: 36,
    pool: [
      { kind: 'swarmer', weight: 3 },
      { kind: 'breaker', weight: 1 },
      { kind: 'sniper', weight: 0.9 },
    ],
    eliteAt: 8,
    hpScale: 1.16,
    speedScale: 1.04,
  },
  {
    index: 4,
    duration: 45,
    spawnRate: 2.4,
    maxAlive: 42,
    pool: [
      { kind: 'swarmer', weight: 2.4 },
      { kind: 'splitter', weight: 1.6 },
      { kind: 'sniper', weight: 1 },
    ],
    hpScale: 1.26,
    speedScale: 1.06,
  },
  {
    index: 5,
    duration: 60,
    spawnRate: 1.2,
    maxAlive: 40,
    pool: [{ kind: 'swarmer', weight: 1 }],
    boss: 'boss1',
    hpScale: 1,
    speedScale: 1,
  },
  {
    index: 6,
    duration: 45,
    spawnRate: 2.7,
    maxAlive: 46,
    pool: [
      { kind: 'swarmer', weight: 2 },
      { kind: 'breaker', weight: 1 },
      { kind: 'splitter', weight: 1.2 },
      { kind: 'sniper', weight: 0.9 },
      { kind: 'shielder', weight: 0.8 },
    ],
    eliteAt: 12,
    hpScale: 1.35,
    speedScale: 1.08,
  },
  {
    index: 7,
    duration: 45,
    spawnRate: 2.9,
    maxAlive: 50,
    pool: [
      { kind: 'swarmer', weight: 2 },
      { kind: 'breaker', weight: 1.1 },
      { kind: 'splitter', weight: 1.2 },
      { kind: 'sniper', weight: 1 },
      { kind: 'shielder', weight: 1 },
    ],
    hpScale: 1.5,
    speedScale: 1.1,
  },
  {
    index: 8,
    duration: 50,
    spawnRate: 3.15,
    maxAlive: 56,
    pool: [
      { kind: 'swarmer', weight: 2.2 },
      { kind: 'breaker', weight: 1.2 },
      { kind: 'splitter', weight: 1.2 },
      { kind: 'sniper', weight: 1.1 },
      { kind: 'shielder', weight: 1.1 },
    ],
    eliteAt: 10,
    hpScale: 1.68,
    speedScale: 1.12,
  },
  {
    index: 9,
    duration: 50,
    spawnRate: 3.5,
    maxAlive: 62,
    pool: [
      { kind: 'swarmer', weight: 2.4 },
      { kind: 'breaker', weight: 1.3 },
      { kind: 'splitter', weight: 1.4 },
      { kind: 'sniper', weight: 1.2 },
      { kind: 'shielder', weight: 1.3 },
    ],
    hpScale: 1.88,
    speedScale: 1.14,
  },
  {
    index: 10,
    duration: 90,
    spawnRate: 0.8,
    maxAlive: 44,
    pool: [{ kind: 'swarmer', weight: 1 }],
    boss: 'boss2',
    hpScale: 1,
    speedScale: 1,
  },
];

/** Wave definition for Endless mode (wave 11 and beyond). */
export function endlessWave(index: number): WaveDef {
  const over = index - 10;
  const boss = index % 5 === 0 ? (over % 10 >= 5 ? 'boss2' : 'boss1') : undefined;
  return {
    index,
    duration: boss ? 90 : 55,
    spawnRate: 3.6 + over * 0.08,
    maxAlive: Math.min(96, 62 + over * 2),
    pool: [
      { kind: 'swarmer', weight: 2.6 },
      { kind: 'breaker', weight: 1.4 },
      { kind: 'splitter', weight: 1.5 },
      { kind: 'sniper', weight: 1.3 },
      { kind: 'shielder', weight: 1.4 },
    ],
    eliteAt: index % 2 === 0 ? 12 : undefined,
    boss,
    hpScale: 2.0 * Math.pow(1.16, over),
    speedScale: Math.min(1.45, 1.14 + over * 0.02),
  };
}

export function getWave(index: number): WaveDef {
  if (index <= WAVES.length) return WAVES[index - 1];
  return endlessWave(index);
}
