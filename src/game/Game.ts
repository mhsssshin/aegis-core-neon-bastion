import { AudioManager } from '../core/AudioManager';
import { Engine } from '../core/Engine';
import { InputManager } from '../core/InputManager';
import { Pool } from '../core/pool';
import { SaveManager } from '../core/SaveManager';
import { TAU, clamp, dist, dist2, rand, randInt } from '../core/math';
import { CrazyGamesAdapter } from '../sdk/CrazyGamesAdapter';
import type { OverlayUI } from '../ui/OverlayUI';
import { CHASSIS, ARMORY, chassisById, type ChassisId } from './data/armory';
import { ENEMIES, type EnemyKind } from './data/enemies';
import { t } from './data/locales';
import {
  PASSIVES,
  WEAPONS,
  passiveEffects,
  type PassiveId,
  type WeaponId,
} from './data/weapons';
import { AegisCore } from './entities/AegisCore';
import { DamageText } from './entities/DamageText';
import { Effect } from './entities/Effect';
import { Enemy } from './entities/Enemy';
import { Particle } from './entities/Particle';
import { Player } from './entities/Player';
import { Projectile } from './entities/Projectile';
import { Turret } from './entities/Turret';
import { XpGem } from './entities/XpGem';
import { GamePhase } from './GameState';
import { CombatSystem } from './systems/CombatSystem';
import { UpgradeSystem, type CardOffer } from './systems/UpgradeSystem';
import { WaveDirector } from './systems/WaveDirector';
import type {
  BulletConfig,
  DamageOptions,
  EffectConfig,
  GameDebugState,
  RunStats,
  WeaponSlot,
} from './types';
import { CanvasHUD } from '../ui/CanvasHUD';
import { WorldRenderer } from '../ui/WorldRenderer';

export const ARENA = { left: 44, right: 1236, top: 100, bottom: 686 };

export interface GameDeps {
  engine: Engine;
  input: InputManager;
  audio: AudioManager;
  sdk: CrazyGamesAdapter;
  save: SaveManager;
}

const MAX_WEAPONS = 4;
const MAX_PASSIVES = 4;

export function xpNeededFor(level: number): number {
  // v1.2.1: about half of before (10 + 8L + 2.2 L^1.5), so the build keeps up with the waves
  return Math.floor(6 + 4 * level + 1.1 * Math.pow(level, 1.5));
}

export const HURT_FLASH = 0.45;

/** sniper aim lines on screen at the same time, at most */
export const MAX_TELEGRAPHS = 3;

export class Game {
  readonly engine: Engine;
  readonly input: InputManager;
  readonly audio: AudioManager;
  readonly sdk: CrazyGamesAdapter;
  readonly save: SaveManager;
  ui: OverlayUI | null = null;

  phase: GamePhase = GamePhase.TITLE;
  player = new Player();
  core = new AegisCore();

  /** Grows past 150 on demand so a spawn never has to overwrite a living enemy. */
  enemyPool = new Pool<Enemy>(() => new Enemy(), 150, 400);
  projectiles = new Pool<Projectile>(() => new Projectile(), 420);
  particlePool = new Pool<Particle>(() => new Particle(), 620);
  gems = new Pool<XpGem>(() => new XpGem(), 220);
  damageTexts = new Pool<DamageText>(() => new DamageText(), 90);
  effects = new Pool<Effect>(() => new Effect(), 140);
  turrets: Turret[] = [];

  weapons: WeaponSlot[] = [];
  passives = new Map<PassiveId, number>();
  cards: CardOffer[] = [];

  level = 1;
  xp = 0;
  xpNeeded = xpNeededFor(1);

  runStats: RunStats = this.freshStats();

  // Derived combat multipliers (meta + passives).
  damageMult = 1;
  fireRateMult = 1;
  teslaMult = 1;
  bladeSpeedMult = 1;
  critChance = 0.08;
  magnetRadius = 115;
  greedMult = 1;

  // Run flow
  victory = false;
  endless = false;
  reviveUsed = false;
  rerollsFree = 1;
  adRerollsLeft = 2;
  cardsOfferedAt = 0;
  pendingCores = 0;
  coresClaimed = false;
  claimedMultiplier = 0;

  // Ad bookkeeping (real time in seconds)
  /** QA-only flag (?debug=1) so automated runs can observe every wave. */
  debugInvincible = false;
  /** store-asset capture: hide the canvas HUD (set through the ?debug=1 hook only) */
  debugHideHud = false;
  /** store-asset capture: core ring scale (>1 = larger and brighter, for 250 px thumbnails); set through ?debug=1 only */
  debugCoreBoost = 1;

  private adInFlight = false;
  lastMidgameAt = -1e9;
  lastRewardedAt = -1e9;
  lastFreezeAt = -1e9;

  waveDirector: WaveDirector;
  combat: CombatSystem;
  upgrades: UpgradeSystem;
  hud: CanvasHUD;
  world: WorldRenderer;

  private coreAuraTick = 0;
  hintTimer = 0;
  /** kill combo: kills chained within COMBO_WINDOW seconds */
  combo = 0;
  comboTimer = 0;
  bestCombo = 0;
  /** cinematic banner (wave start / boss warning) */
  banner: { text: string; sub: string; color: string; t: number; dur: number } | null = null;

  showBanner(text: string, sub: string, color: string, dur = 2.2): void {
    this.banner = { text, sub, color, t: 0, dur };
  }
  hintMoved = false;
  /** seconds left of the player-hit flash (red screen edges); the core has its own feedback */
  hurtFlash = 0;
  private lastHurtStopAt = -1e9;
  private pauseBtn = { x: 1204, y: 20, w: 48, h: 44 };
  private muteBtn = { x: 1148, y: 20, w: 48, h: 44 };

  constructor(deps: GameDeps) {
    this.engine = deps.engine;
    this.input = deps.input;
    this.audio = deps.audio;
    this.sdk = deps.sdk;
    this.save = deps.save;

    this.waveDirector = new WaveDirector(this);
    this.combat = new CombatSystem(this);
    this.upgrades = new UpgradeSystem(this);
    this.hud = new CanvasHUD(this);
    this.world = new WorldRenderer(this);

    this.engine.onUpdate = (dt) => this.update(dt);
    this.engine.onRender = () => this.render();
    this.input.onCanvasTap = (x, y) => this.onCanvasTap(x, y);
    this.input.canDrag = () => this.phase === GamePhase.PLAYING;

    this.applySettings();
    this.refreshStats();
    this.audio.setMuted(this.save.data.muted);
    this.engine.shakeEnabled = this.save.data.shake;
    this.input.mouseFollow = this.save.data.mouseFollow;

    for (let i = 0; i < 26; i++) this.spawnAmbientParticle();
  }

  // ------------------------------------------------------------------ setup

  private freshStats(): RunStats {
    return { kills: 0, elites: 0, bosses: 0, damageDealt: 0, coresRun: 0, xpGained: 0, wave: 1, time: 0 };
  }

  applySettings(): void {
    this.audio.setMuted(this.save.data.muted);
    this.engine.shakeEnabled = this.save.data.shake;
    this.input.mouseFollow = this.save.data.mouseFollow;
  }

  toggleMute(): void {
    this.save.data.muted = !this.save.data.muted;
    this.applySettings();
    this.save.save();
    this.audio.play('ui');
    this.ui?.refresh();
  }

  toggleShake(): void {
    this.save.data.shake = !this.save.data.shake;
    this.applySettings();
    this.save.save();
    this.audio.play('ui');
    this.ui?.refresh();
  }

  toggleMouseFollow(): void {
    this.save.data.mouseFollow = !this.save.data.mouseFollow;
    this.applySettings();
    this.save.save();
    this.audio.play('ui');
    this.ui?.refresh();
  }

  get chassis() {
    return chassisById(this.save.data.chassis);
  }

  refreshStats(): void {
    const chassis = this.chassis;
    const arm = this.save.data.armory;
    const pe = passiveEffects(this.passives);

    const oldMax = this.player.maxHp;
    const maxHp = Math.round(chassis.hp + 15 * arm.hull + pe.bonusHp);
    this.player.maxHp = maxHp;
    if (oldMax > 0 && maxHp > oldMax && this.phase === GamePhase.PLAYING) {
      this.player.hp += maxHp - oldMax;
    }
    this.player.hp = Math.min(this.player.hp, maxHp);

    this.player.speed = chassis.speed * (1 + 0.05 * arm.thruster);
    this.player.dashCdMax = chassis.dashCd * (1 - 0.05 * arm.thruster);
    this.player.r = 16;

    const coreMax = 300 + 40 * arm.shield;
    const coreRatio = this.core.maxHp > 0 ? this.core.hp / this.core.maxHp : 1;
    this.core.maxHp = coreMax;
    if (this.phase === GamePhase.PLAYING || this.phase === GamePhase.TITLE) {
      this.core.hp = Math.min(coreMax, Math.max(this.core.hp, coreMax * coreRatio));
    }

    this.magnetRadius = 115 * (1 + 0.15 * arm.magnet) * pe.magnet;
    this.damageMult = (1 + 0.08 * arm.weapon) * pe.damage;
    this.fireRateMult = pe.attackSpeed;
    this.teslaMult = pe.teslaDamage;
    this.bladeSpeedMult = pe.bladeSpeed;
    this.critChance = pe.critChance;
    this.greedMult = 1 + 0.12 * arm.greed;
  }

  // -------------------------------------------------------------- run flow

  startRun(endless = false): void {
    this.endless = endless;
    this.victory = false;
    this.reviveUsed = false;
    this.rerollsFree = 1;
    this.adRerollsLeft = 2;
    this.pendingCores = 0;
    this.coresClaimed = false;
    this.claimedMultiplier = 0;
    this.runStats = this.freshStats();
    this.combo = 0;
    this.comboTimer = 0;
    this.bestCombo = 0;
    this.banner = null;
    this.hurtFlash = 0;
    this.level = 1;
    this.xp = 0;
    this.xpNeeded = xpNeededFor(1);
    this.cards = [];
    this.weapons = [];
    this.passives.clear();
    this.turrets.length = 0;
    this.clearEntities();

    this.refreshStats();
    const chassis = this.chassis;
    this.player.reset(this.player.maxHp, this.player.speed, this.player.dashCdMax);
    this.core.reset(this.core.maxHp);
    this.core.x = 640;
    this.core.y = 392;

    this.weapons.push({
      id: chassis.startWeapon as WeaponId,
      level: 1,
      evolved: false,
      cd: 0,
      turretCd: 0,
    });

    this.phase = GamePhase.PLAYING;
    this.input.clearQueue(); // keys pressed while a modal was up must not fire now (e.g. Esc on the card screen)
    this.engine.resume();
    this.waveDirector.start(endless ? 11 : 1);
    this.runStats.wave = this.waveDirector.wave;
    this.hintTimer = 5;
    this.showBanner(t('waveStart', { n: this.waveDirector.wave }), t('waveSub'), '#00F0FF');
    this.hintMoved = false;

    this.save.data.plays += 1;
    this.save.save(true);

    this.sdk.gameplayStart();
    this.audio.resume();
    this.ui?.hideAll();
    this.ui?.refresh();
    if (endless) this.ui?.toast(t('endless'), 'gold');
  }

  private clearEntities(): void {
    for (const e of this.enemyPool.items) e.active = false;
    for (const p of this.projectiles.items) p.active = false;
    for (const g of this.gems.items) g.active = false;
    for (const p of this.particlePool.items) p.active = false;
    for (const d of this.damageTexts.items) d.active = false;
    for (const f of this.effects.items) f.active = false;
  }

  pauseGame(): void {
    if (this.phase !== GamePhase.PLAYING) return;
    this.phase = GamePhase.PAUSED;
    this.engine.pause();
    this.sdk.gameplayStop();
    this.ui?.showPause();
  }

  resumeGame(): void {
    if (this.phase !== GamePhase.PAUSED) return;
    this.phase = GamePhase.PLAYING;
    this.input.clearQueue(); // keys pressed while a modal was up must not fire now (e.g. Esc on the card screen)
    this.engine.resume();
    this.sdk.gameplayStart();
    this.ui?.hideAll();
  }

  restartRun(): void {
    this.startRun(this.endless);
  }

  quitToTitle(): void {
    this.phase = GamePhase.TITLE;
    this.engine.resume();
    this.clearEntities();
    this.player.reset(this.player.maxHp, this.player.speed, this.player.dashCdMax);
    this.core.reset(this.core.maxHp);
    this.sdk.gameplayStop();
    this.refreshStats();
    this.ui?.showTitle();
  }

  // ------------------------------------------------------------- level up UI

  private openLevelUp(): void {
    this.phase = GamePhase.LEVEL_UP;
    this.engine.pause();
    this.sdk.gameplayStop();
    this.input.clearQueue();
    this.cards = this.upgrades.buildOffers();
    this.cardsOfferedAt = this.now();
    this.audio.play('levelUp');
    this.ui?.showLevelUp(this.cards);
  }

  selectCard(index: number): void {
    if (this.phase !== GamePhase.LEVEL_UP) return;
    const card = this.cards[index];
    if (!card) return;
    this.upgrades.apply(card);
    this.refreshStats();
    this.cards = [];
    this.phase = GamePhase.PLAYING;
    this.input.clearQueue(); // keys pressed while a modal was up must not fire now (e.g. Esc on the card screen)
    this.engine.resume();
    this.sdk.gameplayStart();
    this.audio.play('ui');
    this.ui?.hideAll();
    this.ui?.refresh();
  }

  rerollFree(): void {
    if (this.phase !== GamePhase.LEVEL_UP || this.rerollsFree <= 0) return;
    this.rerollsFree -= 1;
    this.cards = this.upgrades.buildOffers();
    this.audio.play('ui');
    this.ui?.showLevelUp(this.cards);
  }

  rerollCores(): void {
    if (this.phase !== GamePhase.LEVEL_UP) return;
    if (this.save.data.cores < 50) {
      this.ui?.toast(t('notEnoughCores'));
      return;
    }
    this.save.data.cores -= 50;
    this.save.save();
    this.cards = this.upgrades.buildOffers();
    this.audio.play('ui');
    this.ui?.showLevelUp(this.cards);
  }

  rerollAd(): void {
    if (this.phase !== GamePhase.LEVEL_UP) return;
    if (this.adRerollsLeft <= 0) return;
    if (!this.sdk.adsAvailable) {
      this.ui?.toast(t('adUnavailable'));
      return;
    }
    this.runRewardedAd(() => {
      this.adRerollsLeft -= 1;
      this.cards = this.upgrades.buildOffers();
      this.ui?.showLevelUp(this.cards);
    });
  }

  // --------------------------------------------------------------- revive

  private offerRevive(): void {
    this.phase = GamePhase.REVIVE_OFFER;
    this.engine.pause();
    this.sdk.gameplayStop();
    this.audio.play('defeat');
    this.ui?.showRevive();
  }

  reviveWithAd(): void {
    if (this.phase !== GamePhase.REVIVE_OFFER) return;
    if (!this.sdk.adsAvailable) {
      this.ui?.toast(t('adUnavailable'));
      return;
    }
    this.runRewardedAd(() => this.doRevive());
  }

  reviveWithCores(): void {
    if (this.phase !== GamePhase.REVIVE_OFFER) return;
    if (this.save.data.cores < 150) {
      this.ui?.toast(t('notEnoughCores'));
      return;
    }
    this.save.data.cores -= 150;
    this.save.save();
    this.doRevive();
  }

  endRunFromRevive(): void {
    if (this.phase !== GamePhase.REVIVE_OFFER) return;
    this.endRun(false);
  }

  private doRevive(): void {
    this.reviveUsed = true;
    this.player.hp = Math.round(this.player.maxHp * 0.6);
    this.player.invuln = 2.5;
    this.hurtFlash = 0;
    this.player.dashCd = 0;
    this.core.hp = Math.max(this.core.hp, this.core.maxHp * 0.4);
    this.phase = GamePhase.PLAYING;
    this.input.clearQueue(); // keys pressed while a modal was up must not fire now (e.g. Esc on the card screen)
    this.engine.resume();
    this.sdk.gameplayStart();
    this.ui?.hideAll();
    this.addEffect({ kind: 'shockwave', x: this.player.x, y: this.player.y, r: 150, life: 0.5, color: '#4ADE80' });
    this.audio.play('levelUp');
  }

  // -------------------------------------------------------------- summary

  endRun(victory: boolean): void {
    if (this.phase === GamePhase.SUMMARY) return;
    this.phase = GamePhase.SUMMARY;
    this.victory = victory;
    this.engine.pause();
    this.sdk.gameplayStop();
    this.pendingCores = Math.round(this.runStats.coresRun * this.greedMult);
    this.runStats.coresRun = this.pendingCores;

    const s = this.save.data;
    const isNewBest = this.waveDirector.wave > s.bestWave;
    s.bestWave = Math.max(s.bestWave, this.waveDirector.wave);
    s.bestTime = Math.max(s.bestTime, this.runStats.time);
    s.totalKills += this.runStats.kills;
    if (victory) s.endlessUnlocked = true;
    this.save.save();

    if (victory || isNewBest) this.sdk.happytime();
    if (victory) {
      this.audio.play('victory');
    } else {
      this.audio.play('defeat');
    }
    this.ui?.showSummary(isNewBest);
  }

  claimCores(multiplier: number): void {
    if (this.phase !== GamePhase.SUMMARY || this.coresClaimed) return;
    this.coresClaimed = true;
    this.claimedMultiplier = multiplier;
    this.save.data.cores += this.pendingCores * multiplier;
    this.save.save();
    this.audio.play('chest');
    this.ui?.refresh();
    this.ui?.showSummary(false);
  }

  claimCoresWithAd(): void {
    if (this.phase !== GamePhase.SUMMARY || this.coresClaimed) return;
    if (!this.sdk.adsAvailable) {
      this.ui?.toast(t('adUnavailable'));
      return;
    }
    this.runRewardedAd(() => {
      this.coresClaimed = true;
      this.claimedMultiplier = 2;
      this.save.data.cores += this.pendingCores * 2;
      this.save.save();
      this.audio.play('chest');
      this.ui?.showSummary(false);
    });
  }

  playAgain(): void {
    if (this.phase !== GamePhase.SUMMARY && this.phase !== GamePhase.TITLE) return;
    this.maybeMidgameAd(() => this.startRun(this.endless));
  }

  // ------------------------------------------------------------------ ads

  private now(): number {
    return performance.now() / 1000;
  }

  /** Midgame ad on PLAY AGAIN only: never on the first run, menus or store. */
  private maybeMidgameAd(next: () => void): void {
    const t0 = this.now();
    if (!this.sdk.adsAvailable) return next();
    if (this.save.data.plays <= 1) return next();
    if (t0 - this.lastMidgameAt < 180) return next();
    if (t0 - this.lastRewardedAt < 90) return next();
    if (this.adInFlight) return next();

    this.adInFlight = true;
    this.engine.pauseForAd();
    this.ui?.showAdSpinner();
    this.sdk.requestAd('midgame', {
      onStart: () => {
        this.audio.setAdMute(true);
      },
      onFinish: () => {
        this.finishAd();
        this.lastMidgameAt = this.now();
        next();
      },
      onError: () => {
        this.finishAd();
        next();
      },
    });
  }

  /** Rewarded ad: spinner + audio mute + pause until the ad resolves. */
  private runRewardedAd(onReward: () => void): void {
    if (this.adInFlight) return;
    this.adInFlight = true;
    this.engine.pauseForAd();
    this.ui?.showAdSpinner();
    this.sdk.requestAd('rewarded', {
      onStart: () => {
        this.audio.setAdMute(true);
      },
      onFinish: () => {
        this.finishAd();
        this.lastRewardedAt = this.now();
        onReward();
      },
      onError: () => {
        this.finishAd();
        this.ui?.toast(t('adUnavailable'));
      },
    });
  }

  private finishAd(): void {
    this.adInFlight = false;
    this.audio.setAdMute(false);
    this.engine.resumeFromAd();
    this.ui?.hideAdSpinner();
  }

  // --------------------------------------------------------------- armory

  openArmory(): void {
    if (this.phase === GamePhase.PLAYING || this.phase === GamePhase.LEVEL_UP) return;
    this.phase = GamePhase.ARMORY;
    this.engine.pause();
    this.sdk.gameplayStop();
    this.ui?.showArmory();
  }

  closeArmory(): void {
    this.save.save();
    this.phase = GamePhase.TITLE;
    this.engine.resume();
    this.refreshStats();
    this.ui?.showTitle();
  }

  buyUpgrade(id: string): void {
    const def = (this.save.data.armory as Record<string, number>)[id];
    const armoryDef = this.armoryDefById(id);
    if (!armoryDef || def === undefined) return;
    if (def >= armoryDef.maxLevel) return;
    const cost = armoryDef.cost(def);
    if (this.save.data.cores < cost) {
      this.ui?.toast(t('notEnoughCores'));
      return;
    }
    this.save.data.cores -= cost;
    (this.save.data.armory as Record<string, number>)[id] = def + 1;
    this.save.save();
    this.refreshStats();
    this.audio.play('ui');
    this.ui?.showArmory();
    this.ui?.refresh();
  }

  private armoryDefById(id: string) {
    return ARMORY.find((d) => d.id === id);
  }

  buyChassis(id: ChassisId): void {
    const def = CHASSIS.find((c) => c.id === id);
    if (!def) return;
    if (this.save.data.unlocked.includes(id)) {
      this.selectChassis(id);
      return;
    }
    if (this.save.data.cores < def.cost) {
      this.ui?.toast(t('notEnoughCores'));
      return;
    }
    this.save.data.cores -= def.cost;
    this.save.data.unlocked.push(id);
    this.save.data.chassis = id;
    this.save.save();
    this.refreshStats();
    this.audio.play('evolve');
    this.ui?.showArmory();
    this.ui?.refresh();
  }

  selectChassis(id: ChassisId): void {
    if (!this.save.data.unlocked.includes(id)) return;
    this.save.data.chassis = id;
    this.save.save();
    this.refreshStats();
    this.audio.play('ui');
    this.ui?.showArmory();
    this.ui?.refresh();
  }

  // --------------------------------------------------------------- combat

  /** All enemy slots (inactive included); the renderer/AI skip inactive ones. */
  get enemies(): Enemy[] {
    return this.enemyPool.items;
  }

  aliveEnemies(): number {
    let n = 0;
    for (const e of this.enemyPool.items) if (e.active) n++;
    return n;
  }

  nearestEnemy(x: number, y: number, range: number, exclude?: Enemy[]): Enemy | null {
    let best: Enemy | null = null;
    let bestD = range * range;
    for (const e of this.enemyPool.items) {
      if (!e.active) continue;
      if (exclude && exclude.indexOf(e) !== -1) continue;
      const d = dist2(x, y, e.x, e.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  spawnEnemy(
    kind: EnemyKind,
    x: number,
    y: number,
    hpScale = 1,
    speedScale = 1,
  ): Enemy {
    // Last resort only (400 enemies alive): recycle a regular enemy, never a boss or elite.
    const e =
      this.enemyPool.acquire() ??
      this.enemyPool.items.find((x) => !x.boss && !x.elite) ??
      this.enemyPool.items[this.enemyPool.items.length - 1];
    e.reset(kind, x, y, hpScale, speedScale, Math.floor(Math.random() * 1e9));
    e.active = true;
    this.addEffect({ kind: 'spawn', x, y, r: e.r * 2.4, life: 0.35, color: '#FF2A6D' });
    return e;
  }

  spawnBullet(cfg: BulletConfig): void {
    const proj = this.projectiles.acquire();
    if (!proj) return;
    proj.reset();
    proj.x = cfg.x;
    proj.y = cfg.y;
    proj.vx = cfg.vx;
    proj.vy = cfg.vy;
    proj.damage = cfg.damage;
    proj.r = cfg.r ?? 5;
    proj.width = cfg.width ?? cfg.r ?? 5;
    proj.kind = cfg.kind ?? 'bullet';
    proj.color = cfg.color ?? '#00F0FF';
    proj.pierce = cfg.pierce ?? 0;
    proj.life = cfg.life ?? 2.2;
    proj.aoe = cfg.aoe ?? 0;
    proj.homing = cfg.homing ?? 0;
    proj.target = cfg.target ?? null;
    proj.slowAmt = cfg.slowAmt ?? 0;
    proj.slowTime = cfg.slowTime ?? 0;
    proj.crit = cfg.crit ?? false;
    proj.friendly = cfg.friendly ?? true;
    proj.active = true;
  }

  addEffect(cfg: EffectConfig): void {
    const fx = this.effects.acquire();
    if (!fx) return;
    fx.reset(cfg.kind, cfg.x, cfg.y, cfg.life);
    fx.x2 = cfg.x2 ?? cfg.x;
    fx.y2 = cfg.y2 ?? cfg.y;
    fx.r = cfg.r ?? 0;
    fx.r2 = cfg.r2 ?? 0;
    fx.color = cfg.color ?? '#00F0FF';
    fx.width = cfg.width ?? 2;
    fx.angle = cfg.angle ?? 0;
    if (cfg.points) fx.setPoints(cfg.points);
    fx.active = true;
  }

  addParticles(x: number, y: number, count: number, color: string, speed = 140): void {
    for (let i = 0; i < count; i++) {
      const p = this.particlePool.acquire();
      if (!p) return;
      const a = Math.random() * TAU;
      const s = rand(speed * 0.35, speed);
      p.reset(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.25, 0.6), rand(1.5, 4), color, 'shard');
    }
  }

  /** additive flash + streak sparks used on kills and big hits */
  addGlowBurst(x: number, y: number, color: string, size: number): void {
    const flash = this.particlePool.acquire();
    if (flash) {
      flash.reset(x, y, 0, 0, 0.22, size * 1.4, '#FFFFFF', 'glow');
      flash.drag = 1;
    }
    const halo = this.particlePool.acquire();
    if (halo) {
      halo.reset(x, y, 0, 0, 0.4, size * 1.9, color, 'glow');
      halo.drag = 1;
    }
    const n = Math.min(14, 4 + Math.round(size / 3));
    for (let i = 0; i < n; i++) {
      const p = this.particlePool.acquire();
      if (!p) return;
      const a = Math.random() * TAU;
      const sp = rand(160, 420) * (0.6 + size / 40);
      p.reset(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.18, 0.4), rand(1.5, 2.8), i % 3 === 0 ? '#FFFFFF' : color, 'spark');
    }
  }

  addTurret(x: number, y: number, life: number, damage: number, interval: number, range: number): void {
    let turret = this.turrets.find((t) => !t.active);
    if (!turret) {
      turret = new Turret();
      this.turrets.push(turret);
    }
    turret.reset(x, y, life, damage, interval, range);
    turret.active = true;
    this.addEffect({ kind: 'shockwave', x, y, r: 44, life: 0.28, color: '#A3E635' });
    this.audio.play('ui');
  }

  findFreeSpot(x: number, y: number, radius: number): { x: number; y: number } {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const px = clamp(x + Math.cos(a) * radius, ARENA.left + 20, ARENA.right - 20);
      const py = clamp(y + Math.sin(a) * radius, ARENA.top + 20, ARENA.bottom - 20);
      if (dist2(px, py, this.core.x, this.core.y) > (this.core.r + 16) ** 2) return { x: px, y: py };
    }
    return { x, y };
  }

  // --------------------------------------------------------------- damage

  damageEnemy(e: Enemy, amount: number, opts: DamageOptions = {}): void {
    if (!e.active) return;
    let dmg = amount;
    const crit = opts.crit ?? Math.random() < this.critChance;
    if (crit) dmg *= 2;

    if (e.kind === 'shielder') {
      const incoming = Math.atan2(e.y - this.player.y, e.x - this.player.x);
      let diff = incoming - e.angle;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      if (Math.abs(diff) < 1.05) dmg *= 0.18;
    }

    e.hp -= dmg;
    e.flash = 0.06;
    this.runStats.damageDealt += dmg;

    if (!opts.silent) {
      const color = crit ? '#FDE047' : '#FFFFFF';
      this.spawnDamageText(e.x, e.y - e.r, `${Math.round(dmg)}`, color, crit ? 30 : 22, crit);
      if (Math.random() < 0.35) this.audio.play('hit');
    }

    if (opts.knockX || opts.knockY) {
      const mass = e.boss ? 8 : e.elite ? 3 : 1;
      e.knockX += (opts.knockX ?? 0) / mass;
      e.knockY += (opts.knockY ?? 0) / mass;
    }
    if (opts.slowAmt) {
      e.slowAmt = Math.max(e.slowAmt, opts.slowAmt);
      e.slowT = Math.max(e.slowT, opts.slowTime ?? 1.5);
    }
    if (crit) {
      const nw = this.now();
      if (nw - this.lastFreezeAt > 0.35) {
        this.lastFreezeAt = nw;
        this.engine.freeze(38);
      }
    }

    if (e.hp <= 0) this.killEnemy(e);
  }

  private killEnemy(e: Enemy): void {
    if (!e.active) return;
    e.active = false;
    this.runStats.kills += 1;
    this.runStats.coresRun += e.def.cores;
    this.combo += 1;
    this.comboTimer = 2.2;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    const milestones: Record<number, [number, string]> = { 25: [3, 'comboNice'], 50: [6, 'comboGreat'], 100: [12, 'comboRampage'], 200: [25, 'comboGodlike'] };
    const m = milestones[this.combo];
    if (m) {
      this.runStats.coresRun += m[0];
      this.spawnDamageText(this.player.x, this.player.y - 46, `${t(m[1])} +${m[0]}`, '#FDE047', 30, true);
      this.addEffect({ kind: 'shockwave', x: this.player.x, y: this.player.y, r: 220, life: 0.5, color: '#FDE047' });
      this.audio.play('chest');
    }

    const shards = e.boss ? 34 : e.elite ? 20 : randInt(6, 12);
    this.addParticles(e.x, e.y, shards, e.def.color, e.boss ? 300 : 190);
    this.addEffect({ kind: 'decal', x: e.x, y: e.y, r: e.r * 1.8, life: 2, color: e.def.color });
    // juice: flash, ring and sparks scaled to enemy size
    this.addEffect({ kind: 'shockwave', x: e.x, y: e.y, r: e.r * (e.boss ? 5 : 2.8), life: e.boss ? 0.6 : 0.26, color: e.def.color });
    this.addGlowBurst(e.x, e.y, e.def.color, e.r);
    if (!e.boss && !e.elite && e.r >= 15) this.engine.shake(2.5, 0.15);
    this.audio.play('kill');

    if (e.kind === 'splitter') {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + Math.random();
        this.spawnEnemy('mini', e.x + Math.cos(a) * 22, e.y + Math.sin(a) * 22, 1, 1);
      }
    }

    const gem = this.gems.acquire();
    if (gem) {
      gem.reset(e.x, e.y, 'xp', Math.max(1, e.def.xp));
      gem.active = true;
    }

    if (e.elite) {
      this.runStats.elites += 1;
      const chest = this.gems.acquire();
      if (chest) {
        chest.reset(e.x + 14, e.y - 10, 'chest', 1);
        chest.active = true;
      }
      this.engine.freeze(60);
      this.engine.shake(11, 0.45);
      this.audio.play('chest');
    }

    if (e.boss) {
      this.runStats.bosses += 1;
      this.engine.freeze(60);
      this.engine.shake(18, 0.8);
      this.sdk.happytime();
      this.victoryBanner(e.kind);
    } else {
      this.engine.shake(1.6, 0.16);
    }
  }

  private victoryBanner(kind: EnemyKind): void {
    if (kind === 'boss1') this.ui?.toast(t('waveClear', { n: 5 }), 'gold');
    if (kind === 'boss2') this.ui?.toast(t('victory'), 'gold');
  }

  // ------------------------------------------------------------ wave hooks

  onWaveComplete(wave: number): void {
    this.core.hitGlow = 0;
    if (!this.endless && wave >= 10) {
      this.endRun(true);
      return;
    }
    const next = wave + 1;
    this.waveDirector.start(next);
    this.runStats.wave = next;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 6);
    this.showBanner(t('waveStart', { n: next }), this.waveDirector.def.boss ? t('bossIncoming') : t('waveSub'), this.waveDirector.def.boss ? '#FF2A6D' : '#00F0FF');
    this.ui?.refresh();
  }

  onBossSpawned(_boss: Enemy): void {
    this.audio.play('boss');
    this.engine.shake(9, 0.6);
    this.showBanner(t('bossWarn'), _boss.def.name.toUpperCase(), '#FF2A6D', 2.6);
  }

  onEliteSpawned(_elite: Enemy): void {
    this.audio.play('chest');
    this.ui?.toast(t('eliteIncoming'), 'gold');
  }

  damagePlayer(amount: number): void {
    if (this.debugInvincible) return;
    if (this.player.invuln > 0 || this.phase !== GamePhase.PLAYING) return;
    this.player.hp -= amount;
    this.player.invuln = 0.5;
    this.player.hitFlash = 0.2;
    this.hurtFlash = HURT_FLASH;
    this.spawnDamageText(this.player.x, this.player.y - 28, `-${Math.round(amount)}`, '#FF5C7A', 34, true);
    this.addEffect({ kind: 'shockwave', x: this.player.x, y: this.player.y, r: 64, life: 0.3, color: '#FF3B5C' });
    this.audio.play('hurt');
    this.engine.shake(10, 0.3);
    // short freeze-frame, rate limited so a swarm cannot make the game stutter
    const nw = this.now();
    if (nw - this.lastHurtStopAt > 0.6) {
      this.lastHurtStopAt = nw;
      this.engine.freeze(55);
    }
    if (this.player.hp <= 0) {
      this.player.hp = 0;
      if (!this.reviveUsed && this.waveDirector.wave >= 3) this.offerRevive();
      else this.endRun(false);
    }
  }

  damageCore(amount: number): void {
    if (this.debugInvincible) return;
    if (this.phase !== GamePhase.PLAYING) return;
    this.core.hp = Math.max(0, this.core.hp - amount);
    this.core.hitFlash = 0.25;
    this.spawnDamageText(this.core.x, this.core.y - 40, `${Math.round(amount)}`, '#FF4D6D', 22, false);
    this.audio.play('coreHit');
    this.engine.shake(4, 0.25);
    if (this.core.hp <= 0) this.endRun(false);
  }

  spawnDamageText(x: number, y: number, text: string, color: string, size: number, crit: boolean): void {
    const d = this.damageTexts.acquire();
    if (!d) return;
    d.reset(x, y, text, color, size, crit);
    d.active = true;
  }

  // --------------------------------------------------------------- update

  update(dt: number): void {
    {
      const playing = this.phase !== GamePhase.TITLE && this.phase !== GamePhase.SUMMARY && this.phase !== GamePhase.ARMORY;
      const bossUp = playing && this.enemies.some((e) => e.active && e.boss);
      const danger = playing ? Math.max(1 - this.player.hp / this.player.maxHp, 1 - this.core.hp / this.core.maxHp) : 0;
      this.audio.syncMusic(bossUp ? 'boss' : playing ? 'battle' : 'menu', danger * 0.8);
    }
    if (this.phase !== GamePhase.PLAYING) {
      this.updateVisuals(dt);
      return;
    }

    if (this.input.consumePause()) {
      this.pauseGame();
      return;
    }

    const p = this.player;
    this.runStats.time += dt;
    this.runStats.wave = this.waveDirector.wave;

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t >= this.banner.dur) this.banner = null;
    }
    if (this.hintTimer > 0) {
      this.hintTimer -= dt;
    }

    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.input.consumeDash()) this.tryDash();

    this.updatePlayer(dt);
    this.combat.update(dt);
    this.updateEnemies(dt);
    this.updateCoreAura(dt);
    this.updateGems(dt);
    this.waveDirector.update(dt);
    this.updateVisuals(dt);
    this.checkLevelUp();

    this.core.pulse += dt;
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const move = this.input.getMove();
    let mx = move.x;
    let my = move.y;

    if (mx === 0 && my === 0 && this.input.mouseFollow) {
      const dx = this.input.pointer.x - p.x;
      const dy = this.input.pointer.y - p.y;
      const len = Math.hypot(dx, dy);
      if (len > 26) {
        mx = dx / len;
        my = dy / len;
      }
    }

    const moving = mx !== 0 || my !== 0;
    if (moving && this.hintTimer > 0) this.hintMoved = true;
    p.moving = moving;

    if (p.dashTime > 0) {
      p.dashTime -= dt;
      p.x += p.dashDirX * 960 * dt;
      p.y += p.dashDirY * 960 * dt;
      p.trailTimer -= dt;
      if (p.trailTimer <= 0) {
        p.trailTimer = 0.022;
        this.addEffect({
          kind: 'afterimage',
          x: p.x,
          y: p.y,
          r: p.r,
          life: 0.3,
          color: this.chassis.color,
          angle: p.angle,
        });
      }
    } else {
      p.x += mx * p.speed * dt;
      p.y += my * p.speed * dt;
    }

    if (moving) p.angle = Math.atan2(my, mx);

    p.x = clamp(p.x, ARENA.left + p.r, ARENA.right - p.r);
    p.y = clamp(p.y, ARENA.top + p.r, ARENA.bottom - p.r);

    p.dashCd = Math.max(0, p.dashCd - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.thrust = (p.thrust + dt * (moving ? 8 : 2)) % TAU;

    // Player collides with the core: keep a little breathing room.
    const dc = dist(p.x, p.y, this.core.x, this.core.y);
    const min = this.core.r + p.r - 4;
    if (dc < min && dc > 0.001) {
      const a = Math.atan2(p.y - this.core.y, p.x - this.core.x);
      p.x = this.core.x + Math.cos(a) * min;
      p.y = this.core.y + Math.sin(a) * min;
    }
  }

  private tryDash(): void {
    const p = this.player;
    if (p.dashCd > 0) return;
    let dx = 0;
    let dy = 0;
    const move = this.input.getMove();
    if (Math.hypot(move.x, move.y) > 0.05) {
      const len = Math.hypot(move.x, move.y);
      dx = move.x / len;
      dy = move.y / len;
    } else {
      dx = Math.cos(p.angle);
      dy = Math.sin(p.angle);
    }
    p.dashDirX = dx;
    p.dashDirY = dy;
    p.dashTime = 0.2;
    p.invuln = 0.25;
    p.dashCd = p.dashCdMax;
    this.audio.play('dash');
    this.addEffect({ kind: 'shockwave', x: p.x, y: p.y, r: 46, life: 0.26, color: '#38BDF8' });
    for (let i = 0; i < 6; i++) {
      this.addParticles(p.x - dx * 12, p.y - dy * 12, 1, '#38BDF8', 120);
    }
  }

  private seek(e: Enemy, tx: number, ty: number, dt: number, mul = 1): void {
    const a = Math.atan2(ty - e.y, tx - e.x);
    const sp = e.speed * (e.slowT > 0 ? 1 - e.slowAmt : 1) * mul;
    e.vx = Math.cos(a) * sp;
    e.vy = Math.sin(a) * sp;
    e.x += (e.vx + e.knockX) * dt;
    e.y += (e.vy + e.knockY) * dt;
    e.angle = a;
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const core = this.core;

    for (const e of this.enemyPool.items) {
      if (!e.active) continue;

      e.flash = Math.max(0, e.flash - dt);
      e.slowT = Math.max(0, e.slowT - dt);
      e.bladeCd = Math.max(0, e.bladeCd - dt);
      e.attackCd = Math.max(0, e.attackCd - dt);
      e.spawnT += dt;
      e.knockX *= 1 - Math.min(1, dt * 6);
      e.knockY *= 1 - Math.min(1, dt * 6);
      e.timer -= dt;

      switch (e.kind) {
        case 'breaker':
          this.seek(e, core.x, core.y, dt);
          if (dist(e.x, e.y, core.x, core.y) < core.r + e.r + 8 && e.attackCd <= 0) {
            this.damageCore(e.damage * 0.75);
            e.attackCd = 1.0;
            this.addParticles(e.x, e.y, 6, '#FF2A6D', 130);
          }
          break;
        case 'sniper':
          this.updateSniper(e, dt);
          break;
        case 'boss1':
          this.updateBoss1(e, dt);
          break;
        case 'boss2':
          this.updateBoss2(e, dt);
          break;
        case 'shielder':
          this.seek(e, p.x, p.y, dt);
          e.angle = Math.atan2(p.y - e.y, p.x - e.x);
          break;
        case 'elite':
          this.seek(e, p.x, p.y, dt);
          break;
        default:
          this.seek(e, p.x, p.y, dt);
          break;
      }

      if (!e.boss) {
        e.x = clamp(e.x, ARENA.left - 90, ARENA.right + 90);
        e.y = clamp(e.y, ARENA.top - 90, ARENA.bottom + 90);
      }

      // Contact damage to the player.
      const rr = e.r + p.r;
      if (dist2(e.x, e.y, p.x, p.y) < rr * rr) {
        if (e.attackCd <= 0) {
          this.damagePlayer(e.damage);
          e.attackCd = e.def.contactCd;
        }
      }
    }

    this.separateEnemies();
    if (this.phase !== GamePhase.PLAYING) return;
  }

  private separateEnemies(): void {
    const items = this.enemyPool.items;
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      if (!a.active || a.boss) continue;
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j];
        if (!b.active || b.boss) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 > min * min || d2 < 0.0001) continue;
        const d = Math.sqrt(d2);
        const push = ((min - d) / d) * 0.5;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }

  private updateSniper(e: Enemy, dt: number): void {
    const p = this.player;
    const d = dist(e.x, e.y, p.x, p.y);

    if (e.state === 'windup') {
      // The aim line is locked when the windup starts so it can be dodged.
      if (e.timer <= 0) {
        e.state = 'move';
        e.timer = 2.2;
        this.fireEnemyShot(e.x, e.y, e.telegraphAngle, 660, e.damage);
      }
      return;
    }

    const desired = rand(320, 420);
    if (d > desired + 30) {
      this.seek(e, p.x, p.y, dt);
    } else if (d < desired - 70) {
      this.seek(e, e.x * 2 - p.x, e.y * 2 - p.y, dt);
    } else {
      const strafe = Math.atan2(p.y - e.y, p.x - e.x) + Math.PI / 2;
      e.x += Math.cos(strafe) * e.speed * 0.45 * dt;
      e.y += Math.sin(strafe) * e.speed * 0.45 * dt;
      e.angle = Math.atan2(p.y - e.y, p.x - e.x);
    }

    if (e.timer <= 0) {
      // at most MAX_TELEGRAPHS aim lines at once, so each one can be read and dodged
      let aiming = 0;
      for (const o of this.enemyPool.items) if (o.active && o.kind === 'sniper' && o.state === 'windup') aiming++;
      if (aiming >= MAX_TELEGRAPHS) {
        e.timer = rand(0.25, 0.6);
        return;
      }
      e.state = 'windup';
      e.timer = 1.2;
      e.telegraphAngle = Math.atan2(p.y - e.y, p.x - e.x);
      this.audio.play('ui');
    }
  }

  private fireEnemyShot(x: number, y: number, angle: number, speed: number, damage: number): void {
    this.spawnBullet({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      damage,
      r: 6,
      width: 6,
      kind: 'enemy',
      color: '#FF2A6D',
      life: 3,
      friendly: false,
    });
    this.audio.play('shoot', { pitch: 0.6 });
  }

  private updateBoss1(e: Enemy, dt: number): void {
    const p = this.player;
    const core = this.core;

    // Slow drift toward the core, keeping a firing distance.
    const dc = dist(e.x, e.y, core.x, core.y);
    if (dc > 300) this.seek(e, core.x, core.y, dt, 0.55);
    else this.seek(e, p.x, p.y, dt, 0.3);
    e.angle += dt * 0.5;
    e.wobble += dt;

    e.summonT -= dt;
    if (e.summonT <= 0) {
      e.summonT = 6;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        this.spawnEnemy('swarmer', e.x + Math.cos(a) * 60, e.y + Math.sin(a) * 60, 1.2, 1);
      }
      this.addEffect({ kind: 'shockwave', x: e.x, y: e.y, r: 90, life: 0.4, color: '#FF2A6D' });
    }

    e.burstT -= dt;
    if (e.burstT <= 0) {
      e.burstT = 5.5;
      e.state = 'windup';
      e.timer = 0.9;
      this.audio.play('boss');
    }

    if (e.state === 'windup' && e.timer <= 0) {
      e.state = 'charge';
      e.timer = 1.8;
      e.laserAngle = Math.atan2(p.y - e.y, p.x - e.x);
      e.laserT = 0;
    }

    if (e.state === 'charge') {
      e.laserAngle += dt * 1.35;
      e.laserT += dt;
      // Three rotating beams; contact damage with a short cooldown.
      for (let i = 0; i < 3; i++) {
        const a = e.laserAngle + (i * TAU) / 3;
        const ex = e.x + Math.cos(a);
        const ey = e.y + Math.sin(a);
        const pd = this.pointLineDistance(p.x, p.y, e.x, e.y, ex, ey);
        if (pd < 22 && e.attackCd <= 0) {
          this.damagePlayer(e.damage);
          e.attackCd = 0.45;
        }
      }
      if (e.timer <= 0) {
        e.state = 'move';
        e.timer = 1.2;
      }
    }
  }

  private updateBoss2(e: Enemy, dt: number): void {
    const p = this.player;
    const hpRatio = e.hp / e.maxHp;
    e.phase = hpRatio > 0.5 ? 1 : 2;
    e.wobble += dt;

    if (e.state === 'charge') {
      e.x += e.chargeDirX * 520 * dt;
      e.y += e.chargeDirY * 520 * dt;
      e.x = clamp(e.x, ARENA.left + e.r, ARENA.right - e.r);
      e.y = clamp(e.y, ARENA.top + e.r, ARENA.bottom - e.r);
      this.addParticles(e.x, e.y, 1, '#F43F5E', 60);
      if (e.timer <= 0) {
        e.state = 'move';
        e.timer = 1.5;
      }
      return;
    }

    this.seek(e, p.x, p.y, dt, e.phase === 2 ? 0.7 : 0.5);
    e.angle = Math.atan2(p.y - e.y, p.x - e.x);

    e.burstT -= dt;
    if (e.burstT <= 0) {
      e.burstT = e.phase === 2 ? 1.7 : 2.6;
      const count = e.phase === 2 ? 18 : 13;
      const base = e.wobble;
      for (let i = 0; i < count; i++) {
        const a = base + (i / count) * TAU;
        this.fireEnemyShot(e.x, e.y, a, e.phase === 2 ? 240 : 200, 10);
      }
      this.engine.shake(4, 0.25);
    }

    if (e.phase === 2) {
      e.summonT -= dt;
      if (e.summonT <= 0) {
        e.summonT = 4.6;
        e.state = 'charge';
        e.timer = 0.55;
        const a = Math.atan2(p.y - e.y, p.x - e.x);
        e.chargeDirX = Math.cos(a);
        e.chargeDirY = Math.sin(a);
        this.audio.play('boss');
      }
    } else {
      e.summonT -= dt;
      if (e.summonT <= 0) {
        e.summonT = 7;
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * TAU;
          this.spawnEnemy('swarmer', e.x + Math.cos(a) * 70, e.y + Math.sin(a) * 70, 1.2, 1);
        }
      }
    }
  }

  private pointLineDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
    const vx = bx - ax;
    const vy = by - ay;
    const wx = px - ax;
    const wy = py - ay;
    const l2 = vx * vx + vy * vy;
    let t = l2 > 0 ? (wx * vx + wy * vy) / l2 : 0;
    t = clamp(t, 0, 2400);
    const cx = ax + vx * t;
    const cy = ay + vy * t;
    return Math.hypot(px - cx, py - cy);
  }

  private updateCoreAura(dt: number): void {
    if (!this.chassis.coreAura) return;
    this.coreAuraTick += dt;
    if (this.coreAuraTick < 0.5) return;
    this.coreAuraTick = 0;
    for (const e of this.enemyPool.items) {
      if (!e.active) continue;
      const rr = 150 + e.r;
      if (dist2(e.x, e.y, this.core.x, this.core.y) > rr * rr) continue;
      this.damageEnemy(e, 4 * this.damageMult, { silent: true, slowAmt: 0.25, slowTime: 0.8 });
    }
  }

  private updateGems(dt: number): void {
    const p = this.player;
    for (const gem of this.gems.items) {
      if (!gem.active) continue;
      gem.life -= dt;
      if (gem.life <= 0) {
        gem.active = false;
        continue;
      }
      gem.bob += dt * 4;
      const d = dist(gem.x, gem.y, p.x, p.y);
      // Gems within the magnet radius snap in immediately; the rest drift home
      // after a short delay so distant kills are never lost forever.
      if (!gem.magnet && (d < this.magnetRadius || gem.life < 21.5)) gem.magnet = true;

      if (gem.magnet) {
        const a = Math.atan2(p.y - gem.y, p.x - gem.x);
        const sp = 300 + (this.magnetRadius - Math.min(d, this.magnetRadius)) * 3;
        gem.vx += Math.cos(a) * sp * dt * 4;
        gem.vy += Math.sin(a) * sp * dt * 4;
        const vlen = Math.hypot(gem.vx, gem.vy);
        const maxV = 720;
        if (vlen > maxV) {
          gem.vx = (gem.vx / vlen) * maxV;
          gem.vy = (gem.vy / vlen) * maxV;
        }
        gem.x += gem.vx * dt;
        gem.y += gem.vy * dt;
      }

      if (d < p.r + 16) {
        gem.active = false;
        if (gem.kind === 'chest') {
          this.openChest();
        } else {
          this.addXp(gem.value);
          this.audio.play('xp');
          this.addEffect({ kind: 'pickup', x: gem.x, y: gem.y, r: 16, life: 0.18, color: '#4ADE80' });
        }
      }
    }
  }

  private openChest(): void {
    const granted = this.upgrades.grantRandom(randInt(1, 3));
    const bonus = Math.round(randInt(20, 40) * this.greedMult);
    this.runStats.coresRun += bonus;
    this.refreshStats();
    this.audio.play('chest');
    this.engine.freeze(45);
    this.ui?.toast(t('chest', { a: granted, b: bonus }), 'gold');
  }

  addXp(amount: number): void {
    this.xp += amount;
    this.runStats.xpGained += amount;
  }

  private checkLevelUp(): void {
    if (this.phase !== GamePhase.PLAYING) return;
    if (this.xp < this.xpNeeded) return;
    this.xp -= this.xpNeeded;
    this.level += 1;
    this.xpNeeded = xpNeededFor(this.level);
    this.openLevelUp();
  }

  private updateVisuals(dt: number): void {
    for (const p of this.particlePool.items) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - Math.min(1, dt * 3.2);
      p.vy *= 1 - Math.min(1, dt * 3.2);
      p.rot += p.vr * dt;
    }

    for (const fx of this.effects.items) {
      if (!fx.active) continue;
      fx.life -= dt;
      if (fx.kind === 'slowField') {
        for (const e of this.enemyPool.items) {
          if (!e.active) continue;
          const rr = fx.r + e.r;
          if (dist2(fx.x, fx.y, e.x, e.y) <= rr * rr) {
            e.slowAmt = Math.max(e.slowAmt, 0.25);
            e.slowT = Math.max(e.slowT, 0.4);
          }
        }
      }
      if (fx.life <= 0) fx.active = false;
    }

    for (const d of this.damageTexts.items) {
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        continue;
      }
      d.y += d.vy * dt;
      d.vy += 90 * dt;
    }

    if (this.phase === GamePhase.PLAYING || this.phase === GamePhase.TITLE) {
      this.core.hitFlash = Math.max(0, this.core.hitFlash - dt);
      this.core.hitGlow = Math.max(0, this.core.hitGlow - dt);
    }

    // Ambient sparks keep the title arena alive.
    if (this.phase === GamePhase.TITLE && Math.random() < dt * 6) this.spawnAmbientParticle();
  }

  spawnAmbientParticle(): void {
    const p = this.particlePool.acquire();
    if (!p) return;
    const x = rand(ARENA.left, ARENA.right);
    const y = rand(ARENA.top, ARENA.bottom);
    p.reset(x, y, rand(-8, 8), rand(-16, -4), rand(1.4, 3.2), rand(1, 2.6), '#1E3A5F', 'glow');
    p.active = true;
  }

  // --------------------------------------------------------------- render

  render(): void {
    this.world.render(this.engine.ctx);
    this.hud.render(this.engine.ctx);
    this.ui?.frame();
  }

  /** Returns true when the tap hit a canvas HUD button. */
  private onCanvasTap(x: number, y: number): boolean {
    if (this.phase !== GamePhase.PLAYING) return false;
    if (hit(this.pauseBtn, x, y)) {
      this.pauseGame();
      return true;
    }
    if (hit(this.muteBtn, x, y)) {
      this.toggleMute();
      return true;
    }
    return false;
  }

  get pauseButton() {
    return this.pauseBtn;
  }

  get muteButton() {
    return this.muteBtn;
  }

  // ---------------------------------------------------------------- debug

  debugState(): GameDebugState {
    return {
      phase: this.phase,
      wave: this.waveDirector.wave,
      waveTimeLeft: this.waveDirector.timeLeft,
      level: this.level,
      xp: this.xp,
      xpNeeded: this.xpNeeded,
      playerHp: this.player.hp,
      playerMaxHp: this.player.maxHp,
      playerX: this.player.x,
      playerY: this.player.y,
      dashCd: this.player.dashCd,
      invuln: this.player.invuln,
      coreHp: this.core.hp,
      coreMaxHp: this.core.maxHp,
      kills: this.runStats.kills,
      coresRun: this.runStats.coresRun,
      enemies: this.aliveEnemies(),
      projectiles: this.projectiles.activeCount,
      particles: this.particlePool.activeCount,
      fps: this.engine.fps,
      gameTime: this.engine.gameTime,
      weapons: this.weapons.map((w) => ({ id: w.id, level: w.level, evolved: w.evolved })),
      passives: [...this.passives.entries()].map(([id, level]) => ({ id, level })),
      adsAvailable: this.sdk.adsAvailable,
      environment: this.sdk.environment,
      endless: this.endless,
      victory: this.victory,
    };
  }

  /** QA helper: grants XP so the level-up modal can be exercised quickly. */
  debugGrantXp(amount: number): void {
    this.addXp(amount);
    this.checkLevelUp();
  }
}

function hit(r: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
