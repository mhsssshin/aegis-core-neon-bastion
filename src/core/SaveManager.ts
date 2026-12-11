import type { CrazyGamesAdapter } from '../sdk/CrazyGamesAdapter';
import type { ArmoryId, ChassisId } from '../game/data/armory';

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
      const parsed = JSON.parse(raw);
      const base = defaults();
      const merged: SaveData = {
        ...base,
        ...parsed,
        armory: { ...base.armory, ...(parsed?.armory ?? {}) },
        unlocked: Array.isArray(parsed?.unlocked) && parsed.unlocked.length ? parsed.unlocked : base.unlocked,
      };
      merged.version = 1;
      merged.cores = Math.max(0, Math.floor(Number(merged.cores) || 0));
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
