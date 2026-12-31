import { t } from '../data/locales';
import {
  PASSIVES,
  WEAPONS,
  bladeStats,
  frostStats,
  missileStats,
  pulseStats,
  teslaStats,
  turretStats,
  type PassiveId,
  type WeaponId,
} from '../data/weapons';
import type { Game } from '../Game';

export interface CardOffer {
  kind: 'weapon' | 'passive' | 'evolution';
  id: string;
  name: string;
  tag: string;
  desc: string;
  color: string;
  /** Current level (0 when the item is new). */
  level: number;
  /** Level after picking this card. */
  nextLevel: number;
  maxLevel: number;
}

export interface Synergy {
  evoId: string;
  weaponId: WeaponId;
  passiveId: PassiveId;
  /** shape + colour, so the three pairs are told apart without colour vision */
  shape: string;
  color: string;
  weaponLv: number;
  passiveLv: number;
  ready: boolean;
  evolved: boolean;
  /** the missing half cannot be taken any more (all four slots are used) */
  blocked: boolean;
}

const SHAPES: Partial<Record<WeaponId, string>> = { pulse: '▲', tesla: '■', blades: '●' };

/** Every weapon + passive evolution and how far this run is from it. */
export function synergyList(g: Game): Synergy[] {
  const out: Synergy[] = [];
  for (const def of Object.values(WEAPONS)) {
    if (!def.evo) continue;
    const slot = g.weapons.find((w) => w.id === def.id);
    const weaponLv = slot?.level ?? 0;
    const passiveLv = g.passives.get(def.evo.requires) ?? 0;
    const evolved = !!slot?.evolved;
    out.push({
      evoId: def.evo.id,
      weaponId: def.id,
      passiveId: def.evo.requires,
      shape: SHAPES[def.id] ?? '◆',
      color: def.color,
      weaponLv,
      passiveLv,
      evolved,
      ready: !evolved && weaponLv >= def.maxLevel && passiveLv >= 1,
      blocked: (!weaponLv && g.weapons.length >= 4) || (!passiveLv && g.passives.size >= 4),
    });
  }
  return out;
}

function dpsOf(id: WeaponId, lv: number, evolved: boolean): number {
  switch (id) {
    case 'pulse': {
      const s = pulseStats(lv, evolved);
      return (s.damage * s.shots) / s.interval;
    }
    case 'tesla': {
      const s = teslaStats(lv, evolved);
      return (s.damage * s.chain) / s.interval;
    }
    case 'blades': {
      const s = bladeStats(lv, evolved);
      return (s.damage * s.count) / s.hitCd;
    }
    case 'missiles': {
      const s = missileStats(lv);
      return (s.damage * s.count) / s.interval;
    }
    case 'frost': {
      const s = frostStats(lv);
      return s.damage / s.interval;
    }
    case 'turret': {
      const s = turretStats(lv);
      return s.damage / s.interval;
    }
    default:
      return 0;
  }
}

function weaponCard(id: WeaponId, level: number, evolved: boolean): CardOffer {
  const def = WEAPONS[id];
  const next = Math.min(def.maxLevel, level + 1);
  const descKey = `wdesc_${evolved ? def.evo?.id ?? id : id}`;
  const dpsNow = level > 0 ? Math.round(dpsOf(id, level, evolved)) : 0;
  const dpsNext = Math.round(dpsOf(id, next, evolved));
  const dpsLine =
    level > 0
      ? `${t('dps')} ${dpsNow} → ${dpsNext}`
      : `${t('dps')} ${dpsNext}`;
  return {
    kind: 'weapon',
    id,
    name: t(`w_${evolved ? def.evo?.id ?? id : id}`),
    tag: level === 0 ? t('newWeapon') : t('upgrade'),
    desc: `${t(descKey)}\n${dpsLine}`,
    color: def.color,
    level,
    nextLevel: next,
    maxLevel: def.maxLevel,
  };
}

function passiveCard(id: PassiveId, level: number): CardOffer {
  const def = PASSIVES[id];
  return {
    kind: 'passive',
    id,
    name: t(`p_${id}`),
    tag: level === 0 ? t('newPassive') : t('upgrade'),
    desc: `${t(`pdesc_${id}`)}\nLv.${level} → ${Math.min(def.maxLevel, level + 1)}`,
    color: def.color,
    level,
    nextLevel: Math.min(def.maxLevel, level + 1),
    maxLevel: def.maxLevel,
  };
}

function evolutionCard(game: Game, weaponIndex: number): CardOffer {
  const slot = game.weapons[weaponIndex];
  const def = WEAPONS[slot.id];
  const evo = def.evo!;
  return {
    kind: 'evolution',
    id: slot.id,
    name: t(`w_${evo.id}`),
    tag: t('evolution'),
    desc: t(`wdesc_${evo.id}`),
    color: '#FACC15',
    level: 5,
    nextLevel: 5,
    maxLevel: 5,
  };
}

export class UpgradeSystem {
  constructor(private game: Game) {}

  /** Builds the three (or fewer) cards shown on level-up. */
  buildOffers(): CardOffer[] {
    const g = this.game;
    const cards: CardOffer[] = [];
    const evoOptions: CardOffer[] = [];

    for (let i = 0; i < g.weapons.length; i++) {
      const slot = g.weapons[i];
      const def = WEAPONS[slot.id];
      if (def.evo && !slot.evolved && slot.level >= 5) {
        const passiveLv = g.passives.get(def.evo.requires) ?? 0;
        if (passiveLv >= 1) evoOptions.push(evolutionCard(g, i));
      }
    }

    // A ready evolution is always shown first (golden card).
    if (evoOptions.length) cards.push(evoOptions[0]);

    const weaponPool: CardOffer[] = [];
    for (const slot of g.weapons) {
      if (slot.level < 5 && !slot.evolved) weaponPool.push(weaponCard(slot.id, slot.level, false));
    }
    if (g.weapons.length < 4) {
      for (const id of Object.keys(WEAPONS) as WeaponId[]) {
        if (!g.weapons.some((w) => w.id === id)) weaponPool.push(weaponCard(id, 0, false));
      }
    }

    const passivePool: CardOffer[] = [];
    for (const [id, lv] of g.passives) {
      if (lv < PASSIVES[id].maxLevel) passivePool.push(passiveCard(id, lv));
    }
    if (g.passives.size < 4) {
      for (const id of Object.keys(PASSIVES) as PassiveId[]) {
        if (!g.passives.has(id)) passivePool.push(passiveCard(id, 0));
      }
    }

    const shuffledWeapons = this.shuffle(weaponPool);
    const shuffledPassives = this.shuffle(passivePool);
    const all = [...shuffledWeapons, ...shuffledPassives];
    this.shuffle(all);

    while (cards.length < 3 && all.length) {
      const card = all.pop()!;
      if (!cards.some((c) => c.kind === card.kind && c.id === card.id)) cards.push(card);
    }

    // Never show fewer than 3 cards while anything is upgradable.
    while (cards.length < 3) {
      const filler = passiveCard('nanoweave', g.passives.get('nanoweave') ?? 0);
      if (!cards.some((c) => c.id === filler.id)) cards.push(filler);
      else break;
    }

    return cards.slice(0, 3);
  }

  apply(card: CardOffer): void {
    const g = this.game;
    if (card.kind === 'evolution') {
      const slot = g.weapons.find((w) => w.id === card.id);
      if (slot) {
        slot.evolved = true;
        g.audio.play('evolve');
        g.ui?.toast(t('evolvedToast', { n: card.name }), 'gold');
      }
      return;
    }
    if (card.kind === 'weapon') {
      const id = card.id as WeaponId;
      let slot = g.weapons.find((w) => w.id === id);
      if (!slot) {
        if (g.weapons.length >= 4) return;
        g.weapons.push({ id, level: 1, evolved: false, cd: 0, turretCd: 0 });
      } else if (slot.level < 5) {
        slot.level += 1;
      }
      return;
    }
    const id = card.id as PassiveId;
    const lv = g.passives.get(id) ?? 0;
    if (lv === 0 && g.passives.size >= 4) return;
    g.passives.set(id, Math.min(PASSIVES[id].maxLevel, lv + 1));
    g.refreshStats();
  }

  /** Elite treasure cache: 1-3 silent upgrades. */
  grantRandom(count: number): number {
    const g = this.game;
    let granted = 0;
    for (let i = 0; i < count; i++) {
      const pool: CardOffer[] = [];
      for (const slot of g.weapons) {
        if (slot.level < 5) pool.push(weaponCard(slot.id, slot.level, slot.evolved));
      }
      if (g.weapons.length < 4) {
        for (const id of Object.keys(WEAPONS) as WeaponId[]) {
          if (!g.weapons.some((w) => w.id === id)) pool.push(weaponCard(id, 0, false));
        }
      }
      for (const [id, lv] of g.passives) {
        if (lv < PASSIVES[id].maxLevel) pool.push(passiveCard(id, lv));
      }
      if (g.passives.size < 4) {
        for (const id of Object.keys(PASSIVES) as PassiveId[]) {
          if (!g.passives.has(id)) pool.push(passiveCard(id, 0));
        }
      }
      if (!pool.length) break;
      const card = pool[Math.floor(Math.random() * pool.length)];
      this.apply(card);
      granted++;
    }
    return granted;
  }

  private shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }
}
