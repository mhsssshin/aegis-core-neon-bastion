import type { Enemy } from './entities/Enemy';
import type { ProjectileKind } from './entities/Projectile';
import type { WeaponId } from './data/weapons';
import type { PassiveId } from './data/weapons';
import type { GamePhase } from './GameState';

export interface WeaponSlot {
  id: WeaponId;
  level: number;
  evolved: boolean;
  /** Seconds until the next automatic shot. */
  cd: number;
  /** Turret Pod only: seconds until the next deployment. */
  turretCd: number;
}

export interface BulletConfig {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  r?: number;
  width?: number;
  kind?: ProjectileKind;
  color?: string;
  pierce?: number;
  life?: number;
  aoe?: number;
  homing?: number;
  target?: Enemy | null;
  slowAmt?: number;
  slowTime?: number;
  crit?: boolean;
  friendly?: boolean;
}

export type EffectKind =
  | 'lightning'
  | 'frostRing'
  | 'shockwave'
  | 'slowField'
  | 'decal'
  | 'afterimage'
  | 'telegraph'
  | 'beam'
  | 'pickup'
  | 'spawn'
  | 'aura';

export interface EffectConfig {
  kind: EffectKind;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  r?: number;
  r2?: number;
  life: number;
  color?: string;
  width?: number;
  points?: number[];
  angle?: number;
  rot?: number;
}

export interface RunStats {
  kills: number;
  elites: number;
  bosses: number;
  damageDealt: number;
  coresRun: number;
  xpGained: number;
  wave: number;
  time: number;
}

export interface DamageOptions {
  crit?: boolean;
  knockX?: number;
  knockY?: number;
  slowAmt?: number;
  slowTime?: number;
  silent?: boolean;
  shake?: number;
}

export interface GameDebugState {
  phase: GamePhase;
  wave: number;
  waveTimeLeft: number;
  level: number;
  xp: number;
  xpNeeded: number;
  playerHp: number;
  playerMaxHp: number;
  playerX: number;
  playerY: number;
  dashCd: number;
  invuln: number;
  coreHp: number;
  coreMaxHp: number;
  kills: number;
  coresRun: number;
  enemies: number;
  projectiles: number;
  particles: number;
  fps: number;
  gameTime: number;
  weapons: { id: WeaponId; level: number; evolved: boolean }[];
  passives: { id: PassiveId; level: number }[];
  adsAvailable: boolean;
  environment: string;
  endless: boolean;
  victory: boolean;
}
