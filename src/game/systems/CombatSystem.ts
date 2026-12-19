import { TAU, dist, dist2 } from '../../core/math';
import { t } from '../data/locales';
import {
  bladeStats,
  frostStats,
  missileStats,
  pulseStats,
  teslaStats,
  turretStats,
} from '../data/weapons';
import type { Enemy } from '../entities/Enemy';
import type { Projectile } from '../entities/Projectile';
import type { Game } from '../Game';
import { ARENA } from '../Game';

export class CombatSystem {
  bladeAngle = 0;

  constructor(private game: Game) {}

  update(dt: number): void {
    this.updateBlades(dt);
    this.updateWeapons(dt);
    this.updateTurrets(dt);
    this.updateProjectiles(dt);
  }

  // ---------------------------------------------------------------- weapons

  private updateWeapons(dt: number): void {
    const g = this.game;
    for (const w of g.weapons) {
      if (w.id === 'blades') continue;

      if (w.id === 'turret') {
        if (w.turretCd > 0) {
          w.turretCd -= dt;
          continue;
        }
        const s = turretStats(w.level);
        const p = g.player;
        const spot = g.findFreeSpot(p.x, p.y, 40);
        g.addTurret(spot.x, spot.y, s.life, s.damage * g.damageMult, s.interval, s.range);
        w.turretCd = s.placeCd;
        continue;
      }

      w.cd -= dt * g.fireRateMult;
      if (w.cd > 0) continue;

      switch (w.id) {
        case 'pulse':
          this.firePulse(w.level, w.evolved, () => {
            w.cd = pulseStats(w.level, w.evolved).interval;
          });
          break;
        case 'tesla':
          this.fireTesla(w.level, w.evolved, () => {
            w.cd = teslaStats(w.level, w.evolved).interval;
          });
          break;
        case 'missiles':
          this.fireMissiles(w.level, () => {
            w.cd = missileStats(w.level).interval;
          });
          break;
        case 'frost':
          this.fireFrost(w.level, () => {
            w.cd = frostStats(w.level).interval;
          });
          break;
        default:
          w.cd = 0.5;
      }
    }
  }

  private firePulse(level: number, evolved: boolean, onFired: () => void): void {
    const g = this.game;
    const p = g.player;
    const target = g.nearestEnemy(p.x, p.y, 640);
    if (!target) return;

    const s = pulseStats(level, evolved);
    const base = Math.atan2(target.y - p.y, target.x - p.x);
    for (let i = 0; i < s.shots; i++) {
      const spread = s.shots > 1 ? (i - (s.shots - 1) / 2) * 0.11 : 0;
      const a = base + spread;
      g.spawnBullet({
        x: p.x + Math.cos(a) * 18,
        y: p.y + Math.sin(a) * 18,
        vx: Math.cos(a) * s.speed,
        vy: Math.sin(a) * s.speed,
        damage: s.damage * g.damageMult,
        r: s.evolved ? 7 : 5,
        width: s.width,
        kind: evolved ? 'rail' : 'bullet',
        color: evolved ? '#7DF9FF' : '#00F0FF',
        pierce: s.pierce,
        life: 1.3,
      });
    }
    p.angle = base;
    g.audio.play('shoot');
    g.addEffect({
      kind: 'pickup',
      x: p.x + Math.cos(base) * 20,
      y: p.y + Math.sin(base) * 20,
      r: 12,
      life: 0.12,
      color: evolved ? '#7DF9FF' : '#00F0FF',
    });
    if (!evolved) g.addParticles(p.x + Math.cos(base) * 18, p.y + Math.sin(base) * 18, 2, '#00F0FF', 18);
    onFired();
  }

  private fireTesla(level: number, evolved: boolean, onFired: () => void): void {
    const g = this.game;
    const p = g.player;
    const s = teslaStats(level, evolved);
    let current = g.nearestEnemy(p.x, p.y, s.range);
    if (!current) return;

    const hit: Enemy[] = [];
    let fx = p.x;
    let fy = p.y;
    const dmg = s.damage * g.damageMult * g.teslaMult;
    for (let i = 0; i < s.chain && current; i++) {
      g.addEffect({
        kind: 'lightning',
        x: fx,
        y: fy,
        life: 0.18,
        color: evolved ? '#A5F3FC' : '#7DD3FC',
        width: 3,
        points: [fx, fy, current.x, current.y],
      });
      g.damageEnemy(current, dmg, {
        slowAmt: evolved ? 0.4 : 0,
        slowTime: evolved ? 1.6 : 0,
      });
      hit.push(current);
      fx = current.x;
      fy = current.y;
      current = g.nearestEnemy(fx, fy, 172, hit);
    }

    if (evolved) {
      g.addEffect({
        kind: 'slowField',
        x: fx,
        y: fy,
        r: 112,
        life: 2.4,
        color: '#A5F3FC',
      });
    }
    g.audio.play('tesla');
    onFired();
  }

  private updateBlades(dt: number): void {
    const g = this.game;
    const slot = g.weapons.find((w) => w.id === 'blades');
    if (!slot) return;
    const s = bladeStats(slot.level, slot.evolved);
    this.bladeAngle = (this.bladeAngle + s.rotSpeed * g.bladeSpeedMult * dt) % TAU;

    const p = g.player;
    for (let i = 0; i < s.count; i++) {
      const a = this.bladeAngle + (i * TAU) / s.count;
      const bx = p.x + Math.cos(a) * s.radius;
      const by = p.y + Math.sin(a) * s.radius;
      const bladeR = s.evolved ? 20 : 15;
      for (const e of g.enemies) {
        if (!e.active) continue;
        if (e.bladeCd > 0) continue;
        const rr = e.r + bladeR;
        if (dist2(bx, by, e.x, e.y) > rr * rr) continue;
        const ang = Math.atan2(e.y - p.y, e.x - p.x);
        g.damageEnemy(e, s.damage * g.damageMult, {
          knockX: Math.cos(ang) * s.knock,
          knockY: Math.sin(ang) * s.knock,
        });
        e.bladeCd = s.hitCd;
        g.addParticles(bx, by, 3, slot.evolved ? '#99F6E4' : '#5EEAD4', 90);
      }
    }
  }

  private fireMissiles(level: number, onFired: () => void): void {
    const g = this.game;
    const p = g.player;
    const s = missileStats(level);
    const target = g.nearestEnemy(p.x, p.y, 700);
    if (!target) return;
    const base = Math.atan2(target.y - p.y, target.x - p.x);
    for (let i = 0; i < s.count; i++) {
      const spread = (i - (s.count - 1) / 2) * 0.5;
      const a = base + spread;
      g.spawnBullet({
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * s.speed * 0.6,
        vy: Math.sin(a) * s.speed * 0.6,
        damage: s.damage * g.damageMult,
        r: 7,
        width: 8,
        kind: 'missile',
        color: '#FBBF24',
        homing: 5.5,
        target,
        aoe: s.aoe,
        life: 2.4,
      });
    }
    g.audio.play('missile');
    onFired();
  }

  private fireFrost(level: number, onFired: () => void): void {
    const g = this.game;
    const p = g.player;
    const s = frostStats(level);
    g.addEffect({ kind: 'frostRing', x: p.x, y: p.y, r: s.radius, life: 0.5, color: '#93C5FD' });
    for (const e of g.enemies) {
      if (!e.active) continue;
      const rr = s.radius + e.r;
      if (dist2(p.x, p.y, e.x, e.y) > rr * rr) continue;
      g.damageEnemy(e, s.damage * g.damageMult, { slowAmt: s.slow, slowTime: s.slowTime });
    }
    g.audio.play('frost');
    g.engine.shake(3, 0.2);
    onFired();
  }

  private updateTurrets(dt: number): void {
    const g = this.game;
    for (const turret of g.turrets) {
      if (!turret.active) continue;
      turret.life -= dt;
      turret.flash = Math.max(0, turret.flash - dt);
      if (turret.life <= 0) {
        turret.active = false;
        g.addParticles(turret.x, turret.y, 8, '#A3E635', 120);
        continue;
      }
      turret.cd -= dt;
      if (turret.cd > 0) continue;
      const target = g.nearestEnemy(turret.x, turret.y, turret.range);
      if (!target) {
        turret.cd = 0.15;
        continue;
      }
      const a = Math.atan2(target.y - turret.y, target.x - turret.x);
      turret.angle = a;
      turret.cd = turret.interval;
      turret.flash = 0.06;
      g.spawnBullet({
        x: turret.x + Math.cos(a) * 14,
        y: turret.y + Math.sin(a) * 14,
        vx: Math.cos(a) * 820,
        vy: Math.sin(a) * 820,
        damage: turret.damage,
        r: 4,
        width: 4,
        color: '#A3E635',
        life: 1.1,
      });
      g.audio.play('shoot', { pitch: 1.35 });
    }
  }

  // ------------------------------------------------------------ projectiles

  private updateProjectiles(dt: number): void {
    const g = this.game;
    const p = g.player;

    for (const proj of g.projectiles.items) {
      if (!proj.active) continue;
      proj.life -= dt;
      if (proj.life <= 0) {
        this.expireProjectile(proj);
        continue;
      }

      if (proj.friendly && proj.homing > 0) {
        if (!proj.target || !proj.target.active) proj.target = g.nearestEnemy(proj.x, proj.y, 520);
        if (proj.target) {
          const desired = Math.atan2(proj.target.y - proj.y, proj.target.x - proj.x);
          const cur = Math.atan2(proj.vy, proj.vx);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          const turn = proj.homing * dt;
          const na = cur + Math.max(-turn, Math.min(turn, diff));
          const sp = Math.hypot(proj.vx, proj.vy);
          proj.vx = Math.cos(na) * sp;
          proj.vy = Math.sin(na) * sp;
        }
      }

      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      if (proj.kind === 'missile') {
        proj.trailTimer -= dt;
        if (proj.trailTimer <= 0) {
          proj.trailTimer = 0.03;
          const pt = g.particlePool.acquire();
          if (pt) {
            pt.reset(proj.x, proj.y, -proj.vx * 0.05, -proj.vy * 0.05, 0.35, 4, '#FBBF24', 'glow');
            pt.glow = 12;
          }
        }
      }

      if (!proj.friendly) {
        // Enemy shots are aimed at the ship. The core's shield stops any shot that reaches it, without damage,
        // so a dodged shot never hurts the core (v1.2.1, player feedback); the core only takes damage from
        // enemies that reach it.
        const rrP = p.r + proj.r;
        if (p.invuln <= 0 && dist2(proj.x, proj.y, p.x, p.y) <= rrP * rrP) {
          g.damagePlayer(proj.damage);
          this.impact(proj);
          continue;
        }
        const rrC = g.core.r + proj.r;
        if (dist2(proj.x, proj.y, g.core.x, g.core.y) <= rrC * rrC) {
          g.addEffect({ kind: 'shockwave', x: proj.x, y: proj.y, r: 26, life: 0.22, color: '#7DF9FF' });
          g.addParticles(proj.x, proj.y, 4, '#7DF9FF', 90);
          proj.active = false;
          continue;
        }
      } else {
        // Player shots hit enemies (pierce is tracked per enemy).
        for (const e of g.enemies) {
          if (!e.active || proj.hasHit(e.id)) continue;
          const rr = e.r + proj.r;
          if (dist2(proj.x, proj.y, e.x, e.y) > rr * rr) continue;
          proj.markHit(e.id);
          g.damageEnemy(e, proj.damage, { crit: proj.crit, shake: 0 });
          if (proj.slowAmt > 0) {
            e.slowAmt = Math.max(e.slowAmt, proj.slowAmt);
            e.slowT = Math.max(e.slowT, proj.slowTime);
          }
          if (proj.aoe > 0) {
            this.explode(proj);
            proj.active = false;
            break;
          }
          if (proj.pierce > 0) {
            proj.pierce -= 1;
          } else {
            proj.active = false;
            break;
          }
        }
      }

      if (!proj.active) continue;
      if (
        proj.x < ARENA.left - 60 ||
        proj.x > ARENA.right + 60 ||
        proj.y < ARENA.top - 60 ||
        proj.y > ARENA.bottom + 60
      ) {
        if (proj.aoe > 0) this.explode(proj);
        proj.active = false;
      }
    }
  }

  private expireProjectile(proj: Projectile): void {
    if (proj.aoe > 0 && proj.active) this.explode(proj);
    proj.active = false;
  }

  private impact(proj: Projectile): void {
    const g = this.game;
    g.addParticles(proj.x, proj.y, 5, proj.color, 110);
    if (proj.aoe > 0) this.explode(proj);
    proj.active = false;
  }

  private explode(proj: Projectile): void {
    const g = this.game;
    g.addEffect({ kind: 'shockwave', x: proj.x, y: proj.y, r: proj.aoe, life: 0.32, color: '#FBBF24' });
    g.audio.play('kill');
    g.engine.shake(3.5, 0.18);
    g.addParticles(proj.x, proj.y, 10, '#FBBF24', 190);
    for (const e of g.enemies) {
      if (!e.active) continue;
      const d = dist(proj.x, proj.y, e.x, e.y);
      if (d > proj.aoe + e.r) continue;
      const falloff = 1 - Math.min(1, d / (proj.aoe + e.r)) * 0.45;
      g.damageEnemy(e, proj.damage * falloff, { shake: 0 });
    }
  }

  /** Opacity/tint helper used by the renderer for bullets. */
  static bulletAlpha(proj: Projectile): number {
    return proj.life < 0.15 ? Math.max(0.15, proj.life / 0.15) : 1;
  }
}
