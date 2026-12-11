export type WeaponId = 'pulse' | 'tesla' | 'blades' | 'missiles' | 'frost' | 'turret';
export type PassiveId = 'overclock' | 'capacitor' | 'gyro' | 'targeter' | 'nanoweave' | 'magnet';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  color: string;
  maxLevel: number;
  /** Evolution pairing (weapon Lv.5 + this passive owned). */
  evo?: { id: string; name: string; requires: PassiveId; color: string };
}

export interface PassiveDef {
  id: PassiveId;
  name: string;
  color: string;
  maxLevel: number;
  /** Weapon this passive unlocks an evolution for. */
  evoFor?: WeaponId;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pulse: {
    id: 'pulse',
    name: 'Pulse Cannon',
    color: '#00F0FF',
    maxLevel: 5,
    evo: { id: 'railgun', name: 'Hyper Railgun', requires: 'overclock', color: '#7DF9FF' },
  },
  tesla: {
    id: 'tesla',
    name: 'Arc Tesla',
    color: '#38BDF8',
    maxLevel: 5,
    evo: { id: 'storm', name: 'Storm Matrix', requires: 'capacitor', color: '#A5F3FC' },
  },
  blades: {
    id: 'blades',
    name: 'Orbital Blades',
    color: '#5EEAD4',
    maxLevel: 5,
    evo: { id: 'sawstorm', name: 'Sawstorm Ring', requires: 'gyro', color: '#99F6E4' },
  },
  missiles: { id: 'missiles', name: 'Seeker Missiles', color: '#FBBF24', maxLevel: 5 },
  frost: { id: 'frost', name: 'Frost Nova', color: '#93C5FD', maxLevel: 5 },
  turret: { id: 'turret', name: 'Turret Pod', color: '#A3E635', maxLevel: 5 },
};

export const PASSIVES: Record<PassiveId, PassiveDef> = {
  overclock: { id: 'overclock', name: 'Overclock Core', color: '#00F0FF', maxLevel: 5, evoFor: 'pulse' },
  capacitor: { id: 'capacitor', name: 'Capacitor', color: '#38BDF8', maxLevel: 5, evoFor: 'tesla' },
  gyro: { id: 'gyro', name: 'Kinetic Gyro', color: '#5EEAD4', maxLevel: 5, evoFor: 'blades' },
  targeter: { id: 'targeter', name: 'Targeting Lens', color: '#FBBF24', maxLevel: 5 },
  nanoweave: { id: 'nanoweave', name: 'Nanoweave Plating', color: '#4ADE80', maxLevel: 5 },
  magnet: { id: 'magnet', name: 'Magnetic Coil', color: '#A78BFA', maxLevel: 5 },
};

export const WEAPON_ORDER: WeaponId[] = ['pulse', 'tesla', 'blades', 'missiles', 'frost', 'turret'];
export const PASSIVE_ORDER: PassiveId[] = ['overclock', 'capacitor', 'gyro', 'targeter', 'nanoweave', 'magnet'];

// ---------------------------------------------------------------------------
// Per-level stat curves. Base DPS at Lv.1 follows the PRD table:
// Pulse 24, Tesla 28, Blades 22, Missiles 30, Frost 18, Turret 20.
// ---------------------------------------------------------------------------

export interface PulseStats {
  damage: number;
  interval: number;
  shots: number;
  speed: number;
  pierce: number;
  width: number;
  evolved: boolean;
}

export function pulseStats(lv: number, evolved: boolean): PulseStats {
  if (evolved) {
    return { damage: 42 + 6 * (lv - 5), interval: 0.3, shots: 1, speed: 2000, pierce: 99, width: 14, evolved: true };
  }
  return {
    damage: 8 + 4 * (lv - 1),
    interval: Math.max(0.2, 0.34 - 0.02 * (lv - 1)),
    shots: lv >= 5 ? 3 : lv >= 3 ? 2 : 1,
    speed: 780,
    pierce: lv >= 4 ? 1 : 0,
    width: 6,
    evolved: false,
  };
}

export interface TeslaStats {
  damage: number;
  interval: number;
  chain: number;
  range: number;
  evolved: boolean;
}

export function teslaStats(lv: number, evolved: boolean): TeslaStats {
  if (evolved) {
    return { damage: (9 + 3 * (lv - 1)) * 1.5, interval: 0.66, chain: 6, range: 300, evolved: true };
  }
  return {
    damage: 9 + 3 * (lv - 1),
    interval: Math.max(0.55, 0.95 - 0.05 * (lv - 1)),
    chain: lv >= 5 ? 5 : lv >= 4 ? 4 : lv >= 3 ? 4 : 3,
    range: 240 + 8 * (lv - 1),
    evolved: false,
  };
}

export interface BladeStats {
  damage: number;
  count: number;
  radius: number;
  rotSpeed: number;
  hitCd: number;
  knock: number;
  evolved: boolean;
}

export function bladeStats(lv: number, evolved: boolean): BladeStats {
  if (evolved) {
    return { damage: 30, count: 6, radius: 96, rotSpeed: 5.4, hitCd: 0.42, knock: 190, evolved: true };
  }
  return {
    damage: 10 + 3 * (lv - 1),
    count: lv >= 5 ? 4 : lv >= 3 ? 3 : 2,
    radius: 72 + 4 * (lv - 1),
    rotSpeed: 2.6 + 0.25 * (lv - 1),
    hitCd: 0.9,
    knock: 40,
    evolved: false,
  };
}

export interface MissileStats {
  damage: number;
  interval: number;
  count: number;
  aoe: number;
  speed: number;
}

export function missileStats(lv: number): MissileStats {
  return {
    damage: 15 + 5 * (lv - 1),
    interval: Math.max(0.62, 1.0 - 0.06 * (lv - 1)),
    count: lv >= 4 ? 3 : 2,
    aoe: 62 + 4 * (lv - 1),
    speed: 430,
  };
}

export interface FrostStats {
  damage: number;
  interval: number;
  radius: number;
  slow: number;
  slowTime: number;
}

export function frostStats(lv: number): FrostStats {
  return {
    damage: 54 + 16 * (lv - 1),
    interval: Math.max(1.8, 3.0 - 0.15 * (lv - 1)),
    radius: 150 + 10 * (lv - 1),
    slow: 0.45,
    slowTime: 1.8,
  };
}

export interface TurretStats {
  damage: number;
  interval: number;
  life: number;
  placeCd: number;
  range: number;
}

export function turretStats(lv: number): TurretStats {
  return {
    damage: 10 + 3 * (lv - 1),
    interval: Math.max(0.32, 0.55 - 0.03 * (lv - 1)),
    life: 10,
    placeCd: Math.max(4.2, 7 - 0.4 * (lv - 1)),
    range: 430,
  };
}

/** Passive multipliers, read by the game when a card is applied. */
export function passiveEffects(levels: Map<PassiveId, number>) {
  const lv = (id: PassiveId) => levels.get(id) ?? 0;
  return {
    attackSpeed: 1 + 0.08 * lv('overclock'),
    teslaDamage: 1 + 0.12 * lv('capacitor'),
    bladeSpeed: 1 + 0.12 * lv('gyro'),
    damage: 1 + 0.04 * lv('targeter'),
    critChance: 0.08 + 0.03 * lv('targeter'),
    bonusHp: 10 * lv('nanoweave'),
    magnet: 1 + 0.15 * lv('magnet'),
  };
}
