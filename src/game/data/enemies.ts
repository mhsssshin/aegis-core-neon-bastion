export type EnemyKind =
  | 'swarmer'
  | 'breaker'
  | 'sniper'
  | 'splitter'
  | 'shielder'
  | 'elite'
  | 'mini'
  | 'boss1'
  | 'boss2';

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  hp: number;
  speed: number;
  radius: number;
  damage: number;
  contactCd: number;
  xp: number;
  cores: number;
  color: string;
  glow: string;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  swarmer: {
    kind: 'swarmer',
    name: 'Swarmer',
    hp: 14,
    speed: 96,
    radius: 11,
    damage: 8,
    contactCd: 0.8,
    xp: 1,
    cores: 1,
    color: '#FF2A6D',
    glow: 'rgba(255,42,109,0.55)',
  },
  mini: {
    kind: 'mini',
    name: 'Shardling',
    hp: 8,
    speed: 120,
    radius: 8,
    damage: 6,
    contactCd: 0.7,
    xp: 1,
    cores: 0,
    color: '#FB7185',
    glow: 'rgba(251,113,133,0.5)',
  },
  breaker: {
    kind: 'breaker',
    name: 'Breaker',
    hp: 62,
    speed: 56,
    radius: 20,
    damage: 10,
    contactCd: 0.9,
    xp: 3,
    cores: 3,
    color: '#FF2A6D',
    glow: 'rgba(255,42,109,0.45)',
  },
  sniper: {
    kind: 'sniper',
    name: 'Sniper',
    hp: 40,
    speed: 72,
    radius: 13,
    damage: 12,
    contactCd: 1.0,
    xp: 3,
    cores: 2,
    color: '#FB7185',
    glow: 'rgba(251,113,133,0.5)',
  },
  splitter: {
    kind: 'splitter',
    name: 'Splitter',
    hp: 58,
    speed: 62,
    radius: 18,
    damage: 9,
    contactCd: 0.85,
    xp: 3,
    cores: 2,
    color: '#FF2A6D',
    glow: 'rgba(255,42,109,0.42)',
  },
  shielder: {
    kind: 'shielder',
    name: 'Shielder',
    hp: 78,
    speed: 66,
    radius: 17,
    damage: 9,
    contactCd: 0.85,
    xp: 4,
    cores: 3,
    color: '#F43F5E',
    glow: 'rgba(244,63,94,0.5)',
  },
  elite: {
    kind: 'elite',
    name: 'Elite Warden',
    hp: 420,
    speed: 68,
    radius: 26,
    damage: 14,
    contactCd: 0.9,
    xp: 26,
    cores: 22,
    color: '#FBBF24',
    glow: 'rgba(251,191,36,0.6)',
  },
  boss1: {
    kind: 'boss1',
    name: 'Prism Warden',
    hp: 1700,
    speed: 52,
    radius: 52,
    damage: 16,
    contactCd: 1.0,
    xp: 90,
    cores: 140,
    color: '#FF2A6D',
    glow: 'rgba(255,42,109,0.6)',
  },
  boss2: {
    kind: 'boss2',
    name: 'Omega Construct',
    hp: 3400,
    speed: 58,
    radius: 62,
    damage: 20,
    contactCd: 1.0,
    xp: 140,
    cores: 260,
    color: '#F43F5E',
    glow: 'rgba(244,63,94,0.65)',
  },
};
