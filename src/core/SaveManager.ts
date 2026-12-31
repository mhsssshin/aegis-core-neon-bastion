import type { CrazyGamesAdapter } from '../sdk/CrazyGamesAdapter';
import { ARMORY, CHASSIS, type ArmoryId, type ChassisId } from '../game/data/armory';

const CHASSIS_IDS: ChassisId[] = CHASSIS.map((c) => c.id);

export const SAVE_KEY = 'aegis_core_save_v1';

export interface SaveData {
  version: 1;
  cores: number;
  armory: Record<ArmoryId, number>;
  chassis: ChassisId;
  unlocked: ChassisId[];
  bestWave: number;
  bestTime: number;
  totalKills: number;
  plays: number;
  muted: boolean;
  shake: boolean;
  mouseFollow: boolean;
  endlessUnlocked: boolean;
  /** the one-time touch control tip has been shown or skipped */
  touchTipSeen: boolean;
}

function defaults(): SaveData {
  return {
    version: 1,
    cores: 0,
    armory: { hull: 0, weapon: 0, shield: 0, magnet: 0, greed: 0, thruster: 0 },
    chassis: 'vanguard',
    unlocked: ['vanguard'],
    bestWave: 0,
    bestTime: 0,
    totalKills: 0,
    plays: 0,
    muted: false,
    shake: true,
    mouseFollow: false,
    endlessUnlocked: false,
    touchTipSeen: false,
  };
}

export class SaveManager {
  data: SaveData = defaults();
  private saveTimer = 0;

  constructor(private adapter: CrazyGamesAdapter) {}

  load(): SaveData {
    const raw = this.adapter.dataGet(SAVE_KEY);
    if (!raw) return (this.data = defaults());
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('save is not an object');
      const p = parsed as Record<string, unknown>;
      const base = defaults();
      // type-check every field: strings / null / NaN from a damaged save must never reach the game
      const num = (v: unknown, def: number, max = Number.MAX_SAFE_INTEGER) =>
        typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : def;
      const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
      const arm = (p.armory && typeof p.armory === 'object' ? p.armory : {}) as Record<string, unknown>;
      const armory = { ...base.armory };
      for (const k of Object.keys(armory) as ArmoryId[]) armory[k] = num(arm[k], 0, ARMORY.find((a) => a.id === k)?.maxLevel ?? 10);
      const valid = new Set<string>(CHASSIS_IDS);
      const unlocked = (Array.isArray(p.unlocked) ? p.unlocked : []).filter((c): c is ChassisId => typeof c === 'string' && valid.has(c));
      const merged: SaveData = {
        version: 1,
        cores: num(p.cores, 0),
        armory,
        chassis: (typeof p.chassis === 'string' && valid.has(p.chassis) ? p.chassis : 'vanguard') as ChassisId,
        unlocked: unlocked.length ? [...new Set(unlocked)] : base.unlocked,
        bestWave: num(p.bestWave, 0, 9999),
        bestTime: num(p.bestTime, 0),
        totalKills: num(p.totalKills, 0),
        plays: num(p.plays, 0),
        muted: bool(p.muted, false),
        shake: bool(p.shake, true),
        mouseFollow: bool(p.mouseFollow, false),
        endlessUnlocked: bool(p.endlessUnlocked, false),
        touchTipSeen: bool(p.touchTipSeen, false),
      };
      if (!merged.unlocked.includes('vanguard')) merged.unlocked.unshift('vanguard');
      if (!merged.unlocked.includes(merged.chassis)) merged.chassis = 'vanguard';
      this.data = merged;
      return merged;
    } catch (e) {
      console.warn('[AegisCore] save data unreadable, starting fresh', e);
      this.data = defaults();
      return this.data;
    }
  }

  save(immediate = true): void {
    if (!immediate) {
      if (this.saveTimer) return;
      this.saveTimer = window.setTimeout(() => {
        this.saveTimer = 0;
        this.save(true);
      }, 250);
      return;
    }
    try {
      this.adapter.dataSet(SAVE_KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('[AegisCore] save failed', e);
    }
  }

  reset(): void {
    this.data = defaults();
    this.save();
  }
}
