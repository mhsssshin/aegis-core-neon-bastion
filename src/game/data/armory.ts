export type ArmoryId = 'hull' | 'weapon' | 'shield' | 'magnet' | 'greed' | 'thruster';

export interface ArmoryDef {
  id: ArmoryId;
  name: string;
  maxLevel: number;
  /** Cost in Cores to buy the next level, given the current level (0-based). */
  cost: (level: number) => number;
  /** Localization key suffix for the per-level effect line. */
  effectKey: string;
  color: string;
}

export const ARMORY: ArmoryDef[] = [
  {
    id: 'hull',
    name: 'Hull Plating',
    maxLevel: 10,
    cost: (level) => Math.round(50 * Math.pow(level + 1, 1.4)),
    effectKey: 'armory_hull',
    color: '#00F0FF',
  },
  {
    id: 'weapon',
    name: 'Weapon Output',
    maxLevel: 10,
    cost: (level) => Math.round(60 * Math.pow(level + 1, 1.45)),
    effectKey: 'armory_weapon',
    color: '#FBBF24',
  },
  {
    id: 'shield',
    name: 'Core Shield',
    maxLevel: 8,
    cost: (level) => Math.round(55 * Math.pow(level + 1, 1.4)),
    effectKey: 'armory_shield',
    color: '#FACC15',
  },
  {
    id: 'magnet',
    name: 'Magnet Field',
    maxLevel: 6,
    cost: (level) => Math.round(40 * Math.pow(level + 1, 1.35)),
    effectKey: 'armory_magnet',
    color: '#A78BFA',
  },
  {
    id: 'greed',
    name: 'Core Greed',
    maxLevel: 6,
    cost: (level) => Math.round(80 * Math.pow(level + 1, 1.5)),
    effectKey: 'armory_greed',
    color: '#4ADE80',
  },
  {
    id: 'thruster',
    name: 'Thruster',
    maxLevel: 5,
    cost: (level) => Math.round(70 * Math.pow(level + 1, 1.45)),
    effectKey: 'armory_thruster',
    color: '#38BDF8',
  },
];

export type ChassisId = 'vanguard' | 'volt' | 'bulwark';

export interface ChassisDef {
  id: ChassisId;
  name: string;
  cost: number;
  hp: number;
  speed: number;
  dashCd: number;
  startWeapon: 'pulse' | 'tesla' | 'blades';
  color: string;
  coreAura?: boolean;
}

export const CHASSIS: ChassisDef[] = [
  {
    id: 'vanguard',
    name: 'Vanguard',
    cost: 0,
    hp: 100,
    speed: 240,
    dashCd: 2.5,
    startWeapon: 'pulse',
    color: '#00F0FF',
  },
  {
    id: 'volt',
    name: 'Volt',
    cost: 500,
    hp: 80,
    speed: 288,
    dashCd: 1.875,
    startWeapon: 'tesla',
    color: '#38BDF8',
  },
  {
    id: 'bulwark',
    name: 'Bulwark',
    cost: 1200,
    hp: 140,
    speed: 216,
    dashCd: 2.5,
    startWeapon: 'blades',
    color: '#FACC15',
    coreAura: true,
  },
];

export function chassisById(id: string): ChassisDef {
  return CHASSIS.find((c) => c.id === id) ?? CHASSIS[0];
}
