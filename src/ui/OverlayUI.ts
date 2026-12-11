import { formatNumber, formatTime } from '../core/math';
import { ARMORY, CHASSIS, type ArmoryId, type ChassisId } from '../game/data/armory';
import { t } from '../game/data/locales';
import { WEAPONS } from '../game/data/weapons';
import type { Game } from '../game/Game';
import { GamePhase } from '../game/GameState';
import type { CardOffer } from '../game/systems/UpgradeSystem';
import type { RunStats } from '../game/types';

const AD_ICON = '<span class="ad-icon" aria-hidden="true"></span>';
const AD_BADGE = `<span class="ad-badge">${'AD'}</span>`;

/**
 * Responsive DOM overlay: every modal lives in logical 1280x720 coordinates
 * inside #stage, which is uniformly scaled, so nothing clips at 821x462.
 */
export class OverlayUI {
  private root: HTMLElement;
  private screens: Record<string, HTMLElement> = {};
  private spinner: HTMLElement;
  private spinnerLabel: HTMLElement;
  private toastEl: HTMLElement;
  private toastTimer = 0;
  private dashBtn: HTMLButtonElement;
  private armoryTab: 'upgrades' | 'chassis' = 'upgrades';
  private lastNewBest = false;

  constructor(private game: Game) {
    const uiRoot = document.getElementById('ui');
    if (!uiRoot) throw new Error('#ui overlay root is missing');
    this.root = uiRoot;

    const make = (id: string, cls: string) => {
      const el = document.createElement('div');
      el.id = id;
      el.className = `screen ${cls}`;
      this.root.appendChild(el);
      this.screens[id] = el;
      return el;
    };

    make('title-screen', '');
    make('levelup-modal', '');
    make('pause-modal', '');
    make('revive-modal', '');
    make('summary-modal', '');
    make('armory-modal', '');

    this.spinner = document.createElement('div');
    this.spinner.id = 'ad-spinner';
    this.spinner.innerHTML = `<div class="ring"></div><div class="label">Loading ad…</div>`;
    this.root.appendChild(this.spinner);
    this.spinnerLabel = this.spinner.querySelector('.label') as HTMLElement;

    this.toastEl = document.createElement('div');
    this.toastEl.id = 'toast';
    this.root.appendChild(this.toastEl);

    this.dashBtn = document.createElement('button');
    this.dashBtn.id = 'mobile-dash';
    this.dashBtn.textContent = 'DASH';
    this.dashBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game.input.dashQueued = true;
      this.game.input.touchSeen = true;
      this.dashBtn.classList.add('show');
    });
    this.root.appendChild(this.dashBtn);

    window.addEventListener(
      'touchstart',
      () => {
        this.dashBtn.classList.add('show');
      },
      { passive: true },
    );
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      this.dashBtn.classList.add('show');
    }

    this.showTitle();
  }

  // ------------------------------------------------------------- utilities

  private hideAllScreens(): void {
    for (const key of Object.keys(this.screens)) this.screens[key].classList.remove('show');
  }

  hideAll(): void {
    this.hideAllScreens();
    this.spinner.classList.remove('show');
  }

  private show(id: string): void {
    this.hideAllScreens();
    const el = this.screens[id];
    el.classList.add('show');
    // Re-bind the common mute/settings buttons after every re-render.
    el.querySelectorAll<HTMLElement>('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => this.handleAction(btn.dataset.action ?? ''));
    });
  }

  private handleAction(action: string): void {
    const g = this.game;
    g.audio.resume();
    g.audio.play('ui');
    switch (action) {
      case 'play':
        g.startRun(false);
        break;
      case 'armory':
        g.openArmory();
        break;
      case 'mute':
        g.toggleMute();
        break;
      case 'resume':
        g.resumeGame();
        break;
      case 'restart':
        g.restartRun();
        break;
      case 'quit':
        g.quitToTitle();
        break;
      case 'shake':
        g.toggleShake();
        break;
      case 'mouse':
        g.toggleMouseFollow();
        break;
      case 'revive-ad':
        g.reviveWithAd();
        break;
      case 'revive-cores':
        g.reviveWithCores();
        break;
      case 'end-run':
        g.endRunFromRevive();
        break;
      case 'claim-ad':
        g.claimCoresWithAd();
        break;
      case 'claim-1x':
        g.claimCores(1);
        break;
      case 'play-again':
        g.playAgain();
        break;
      case 'summary-armory':
        g.openArmory();
        break;
      case 'summary-title':
        g.quitToTitle();
        break;
      case 'endless':
        g.startRun(true);
        break;
      case 'armory-back':
        g.closeArmory();
        break;
      case 'tab-upgrades':
        this.armoryTab = 'upgrades';
        this.showArmory();
        break;
      case 'tab-chassis':
        this.armoryTab = 'chassis';
        this.showArmory();
        break;
      default:
        break;
    }
    if (action === 'mute' || action === 'shake' || action === 'mouse') this.refresh();
  }

  refresh(): void {
    const g = this.game;
    switch (g.phase) {
      case GamePhase.TITLE:
        this.showTitle();
        break;
      case GamePhase.PAUSED:
        this.showPause();
        break;
      case GamePhase.LEVEL_UP:
        this.showLevelUp(g.cards);
        break;
      case GamePhase.REVIVE_OFFER:
        this.showRevive();
        break;
      case GamePhase.SUMMARY:
        this.showSummary(this.lastNewBest);
        break;
      case GamePhase.ARMORY:
        this.showArmory();
        break;
      default:
        break;
    }
  }

  toast(message: string, tone: 'cyan' | 'gold' | 'red' = 'cyan'): void {
    this.toastEl.textContent = message;
    this.toastEl.style.borderColor =
      tone === 'gold' ? 'rgba(250,204,21,0.6)' : tone === 'red' ? 'rgba(255,42,109,0.65)' : 'rgba(0,240,255,0.5)';
    this.toastEl.style.color = tone === 'gold' ? '#FEF08A' : tone === 'red' ? '#FFD7E2' : '#D6F8FF';
    this.toastEl.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), 2400);
  }

  showAdSpinner(): void {
    this.spinnerLabel.textContent = 'Loading ad…';
    this.spinner.classList.add('show');
  }

  hideAdSpinner(): void {
    this.spinner.classList.remove('show');
  }

  // ---------------------------------------------------------------- title

  showTitle(): void {
    const g = this.game;
    const s = g.save.data;
    const armoryEmphasis = s.plays > 0 ? 'pulse' : '';
    this.screens['title-screen'].innerHTML = `
      <div class="top-right">
        <button class="btn ghost iconbtn" data-action="mute" title="${t('mute')}" aria-label="${t('mute')}">
          ${s.muted ? '🔇' : '🔊'}
        </button>
      </div>
      <div class="title-wrap">
        <div class="kicker">${t('kicker')}</div>
        <h1 class="title">${t('titleLine1')}<span>${t('titleLine2')}</span></h1>
        <div class="subline">${t('tagline')}</div>
      </div>
      <div class="play-wrap">
        <button class="btn primary btn-play" data-action="play" id="btn-play">${t('play')}</button>
        <div class="meta">
          <span>${t('bestWave')}<b>${s.bestWave}</b></span>
          <span>${t('coresLabel')}<b>${formatNumber(s.cores)}</b></span>
        </div>
        <div class="meta" style="font-size:16px;color:#7c8ba6">${s.plays === 0 ? t('firstRunTip') : ''}</div>
      </div>
      <div class="armory-wrap">
        <button class="btn gold ${armoryEmphasis}" data-action="armory" id="btn-armory">${t('armory')}</button>
      </div>
    `;
    this.show('title-screen');
  }

  // -------------------------------------------------------------- level up

  showLevelUp(cards: CardOffer[]): void {
    const g = this.game;
    const chips = cards
      .map((card, i) => {
        const pips = Array.from({ length: card.maxLevel })
          .map((_, p) => `<i class="pip ${p < card.nextLevel ? 'on' : ''}"></i>`)
          .join('');
        const newTag = card.level === 0 ? `<div class="card-new">${card.tag}</div>` : '';
        return `
          <button class="card ${card.kind === 'evolution' ? 'evo' : ''}" data-card="${i}" id="card-${i}">
            <div class="card-tag">${card.tag}</div>
            <div class="card-name" style="color:${card.kind === 'evolution' ? '#FEF08A' : '#EAFBFF'}">${card.name}</div>
            <div class="card-lv">${pips}</div>
            <div class="card-desc">${card.desc.replace(/\n/g, '<br/>')}</div>
            ${newTag}
          </button>`;
      })
      .join('');

    const adsOk = g.sdk.adsAvailable;
    const freeReroll = g.rerollsFree;
    const coreReroll = 50;
    const canPayCores = g.save.data.cores >= coreReroll;
    const adLeft = g.adRerollsLeft;

    const adStyle = 'min-width:250px';
    const coreBtn = canPayCores
      ? `<button class="btn ghost" data-reroll="cores" id="btn-reroll-cores" style="${adStyle}">${t('rerollCores', { n: coreReroll })}</button>`
      : `<button class="btn ghost" disabled id="btn-reroll-cores" style="${adStyle}">${t('rerollCores', { n: coreReroll })}</button>`;

    let adBtn: string;
    if (adsOk && adLeft > 0) {
      adBtn = `<button class="btn gold" data-reroll="ad" id="btn-reroll-ad" style="${adStyle}">${AD_ICON} ${t('rerollAd', { n: adLeft })} ${AD_BADGE}</button>`;
    } else if (adsOk) {
      adBtn = `<button class="btn ghost" disabled style="${adStyle}">${t('rerollAd', { n: 0 })}</button>`;
    } else {
      adBtn = `<button class="btn ghost" disabled style="${adStyle}">${t('adUnavailable')}</button>`;
    }

    const freeBtn =
      freeReroll > 0
        ? `<button class="btn primary" data-reroll="free" id="btn-reroll-free" style="${adStyle}">${t('rerollFree', { n: freeReroll })}</button>`
        : `<button class="btn ghost" disabled id="btn-reroll-free" style="${adStyle}">${t('rerollFree', { n: 0 })}</button>`;

    this.screens['levelup-modal'].innerHTML = `
      <div class="dim"></div>
      <div class="wrap">
        <div class="header">
          <div class="lvl">${t('levelUp', { n: g.level })}</div>
          <div class="sub">${t('chooseUpgrade')}</div>
        </div>
        <div class="cards">${chips}</div>
        <div class="footer">
          ${freeBtn}
          ${coreBtn}
          ${adBtn}
        </div>
        <div class="hint"></div>
      </div>
    `;
    this.show('levelup-modal');
    this.screens['levelup-modal'].querySelectorAll<HTMLElement>('[data-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.card);
        g.audio.resume();
        g.audio.play('ui');
        g.selectCard(idx);
      });
    });
    this.screens['levelup-modal'].querySelectorAll<HTMLElement>('[data-reroll]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.reroll;
        g.audio.resume();
        g.audio.play('ui');
        if (kind === 'free') g.rerollFree();
        else if (kind === 'cores') g.rerollCores();
        else if (kind === 'ad') g.rerollAd();
      });
    });
  }

  // ---------------------------------------------------------------- pause

  showPause(): void {
    const g = this.game;
    const s = g.save.data;
    const rowToggle = (action: string, label: string, value: boolean, id: string) => `
      <div class="setting-row">
        <span>${label}</span>
        <button class="btn ghost toggle" data-action="${action}" id="${id}">${value ? t('on') : t('off')}</button>
      </div>`;

    this.screens['pause-modal'].innerHTML = `
      <div class="dim"></div>
      <div class="wrap">
        <div class="panel panel-wrap">
          <h2>${t('paused')}</h2>
          <div class="rows">
            <button class="btn primary" data-action="resume" id="btn-resume">${t('resume')}</button>
            <div class="row">
              <button class="btn ghost" data-action="restart" id="btn-restart">${t('restart')}</button>
              <button class="btn ghost" data-action="quit" id="btn-quit">${t('quitToTitle')}</button>
            </div>
          </div>
          <div style="margin-top:18px">
            ${rowToggle('mute', t('sfx'), !s.muted, 'btn-toggle-mute')}
            ${rowToggle('shake', t('shake'), s.shake, 'btn-toggle-shake')}
            ${rowToggle('mouse', t('mouseFollow'), s.mouseFollow, 'btn-toggle-mouse')}
          </div>
          <div class="hint" style="margin-top:14px;color:#8EA4C7;font-size:16px">${t('paused_hint')}</div>
        </div>
      </div>
    `;
    this.show('pause-modal');
  }

  // --------------------------------------------------------------- revive

  showRevive(): void {
    const g = this.game;
    const adsOk = g.sdk.adsAvailable;
    const coreCost = 150;
    const canCore = g.save.data.cores >= coreCost;

    const adButton = adsOk
      ? `<button class="btn gold" data-action="revive-ad" id="btn-revive-ad">${AD_ICON} ${t('watchAdRevive')} ${AD_BADGE}</button>`
      : `<button class="btn gold" disabled id="btn-revive-ad">${t('adUnavailable')}</button>`;

    this.screens['revive-modal'].innerHTML = `
      <div class="dim"></div>
      <div class="wrap">
        <div class="panel panel-wrap">
          <h2>${t('chassisDestroyed')}</h2>
          <div class="sub">${t('reviveSub')}</div>
          <div class="options">
            ${adButton}
            <button class="btn gold" data-action="revive-cores" id="btn-revive-cores" ${
              canCore ? '' : 'disabled'
            }>${t('reviveCores')}</button>
            <button class="btn gold" data-action="end-run" id="btn-end-run">${t('endRun')}</button>
          </div>
          <div class="hint" style="margin-top:14px;font-size:16px;color:#8EA4C7">${t('reviveUsed')} · 1 / 1</div>
        </div>
      </div>
    `;
    this.show('revive-modal');
  }

  // -------------------------------------------------------------- summary

  showSummary(newBest: boolean): void {
    const g = this.game;
    this.lastNewBest = newBest;
    const s = g.save.data;
    const stats: RunStats = g.runStats;
    const win = g.victory;
    const waveLabel = g.endless ? `${g.waveDirector.wave}` : `${g.waveDirector.wave} / 10`;

    const claimed = g.coresClaimed;
    const claimBlock = claimed
      ? `<div class="line">${t('claimed')}</div>
         <div class="big">+ ${formatNumber(g.pendingCores * g.claimedMultiplier)} ${t('coresLabel')}</div>`
      : `<div class="line">${t('coresEarned')}</div>
         <div class="big">+ ${formatNumber(g.pendingCores)} ${t('coresLabel')}</div>
         <div class="ad-row">
           ${
             g.sdk.adsAvailable
               ? `<button class="btn gold" data-action="claim-ad" id="btn-claim-ad">${AD_ICON} ${t('claimDouble')} ${AD_BADGE}</button>`
               : `<button class="btn gold" disabled id="btn-claim-ad">${t('adUnavailable')}</button>`
           }
           <button class="btn gold" data-action="claim-1x" id="btn-claim-1x">${t('claimSingle')}</button>
         </div>`;

    const endlessBtn =
      g.victory && s.endlessUnlocked
        ? `<button class="btn gold" data-action="endless" id="btn-endless">${t('endless')}</button>`
        : '';

    this.screens['summary-modal'].innerHTML = `
      <div class="dim"></div>
      <div class="wrap">
        <div class="panel panel-wrap">
          <h2 class="verdict ${win ? 'win' : 'lose'}">${win ? t('victory') : t('defeat')}</h2>
          <div style="font-size:19px;color:#8EA4C7;margin-top:6px">${t('waveReached')} ${waveLabel}${newBest ? ` · ${t('newBest')}` : ''}</div>
          <div class="stats">
            <div class="stat"><div class="k">${t('waveReached')}</div><div class="v">${g.waveDirector.wave}</div></div>
            <div class="stat"><div class="k">${t('timeSurvived')}</div><div class="v">${formatTime(stats.time)}</div></div>
            <div class="stat"><div class="k">${t('killsLabel')}</div><div class="v">${formatNumber(stats.kills)}</div></div>
            <div class="stat"><div class="k">${t('levelLabel')}</div><div class="v">${g.level}</div></div>
            <div class="stat"><div class="k">${t('bossLabel')}</div><div class="v">${stats.bosses}</div></div>
            <div class="stat"><div class="k">${t('coresEarned')}</div><div class="v">${formatNumber(g.pendingCores)}</div></div>
          </div>
          <div class="reward">${claimBlock}</div>
          <div class="actions">
            <button class="btn primary" data-action="play-again" id="btn-play-again">${t('playAgain')}</button>
            <button class="btn ghost" data-action="summary-armory" id="btn-summary-armory">${t('armory')}</button>
            <button class="btn ghost" data-action="summary-title" id="btn-summary-title">${t('titleBtn')}</button>
          </div>
          ${endlessBtn ? `<div class="actions">${endlessBtn}</div>` : ''}
        </div>
      </div>
    `;
    this.show('summary-modal');
  }

  // --------------------------------------------------------------- armory

  showArmory(): void {
    const g = this.game;
    const s = g.save.data;
    const tabUp = this.armoryTab === 'upgrades';

    let body = '';
    if (tabUp) {
      body = `<div class="upgrades">${ARMORY.map((def) => {
        const lv = s.armory[def.id as ArmoryId] ?? 0;
        const maxed = lv >= def.maxLevel;
        const cost = def.cost(lv);
        const canBuy = !maxed && s.cores >= cost;
        const pips = Array.from({ length: def.maxLevel })
          .map((_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`)
          .join('');
        return `
          <div class="upg">
            <div class="info">
              <div class="name" style="color:${def.color}">${def.name}</div>
              <div class="eff">${t(def.effectKey)} · Lv ${lv}/${def.maxLevel}</div>
              <div class="pips">${pips}</div>
            </div>
            <button class="btn small ${canBuy ? 'primary' : 'ghost'}" data-buy="${def.id}" ${
              maxed || !canBuy ? 'disabled' : ''
            }>${maxed ? t('maxed') : formatNumber(cost)}</button>
          </div>`;
      }).join('')}</div>`;
    } else {
      body = `<div class="chassis-grid">${CHASSIS.map((c) => {
        const owned = s.unlocked.includes(c.id as ChassisId);
        const active = s.chassis === c.id;
        const canBuy = s.cores >= c.cost;
        let label = t('buy');
        let disabled = false;
        if (active) {
          label = t('selected');
          disabled = true;
        } else if (owned) {
          label = t('select');
        } else if (!canBuy) {
          label = `${formatNumber(c.cost)}`;
          disabled = true;
        } else {
          label = `${t('buy')} · ${formatNumber(c.cost)}`;
        }
        const stats = `${Math.round(c.hp)} HP · ${Math.round(c.speed)} SPD · ${c.dashCd.toFixed(2)}s DASH`;
        return `
          <div class="chassis ${active ? 'active' : ''}">
            <div class="cname" style="color:${c.color}">${c.name}</div>
            <div class="cdesc">${t(`chassis_${c.id}`)}</div>
            <div style="font-size:15px;color:#8EA4C7">${stats}</div>
            <div style="font-size:15px;color:#8EA4C7">${t('w_' + c.startWeapon)}${c.coreAura ? ' · ' + t('coreAura') : ''}</div>
            <button class="btn small ${owned ? 'primary' : 'gold'}" data-chassis="${c.id}" ${
              disabled ? 'disabled' : ''
            }>${label}</button>
          </div>`;
      }).join('')}</div>`;
    }

    this.screens['armory-modal'].innerHTML = `
      <div class="dim"></div>
      <div class="wrap">
        <div class="panel panel-wrap">
          <div class="head">
            <h2>${t('armoryTitle')}</h2>
            <div class="balance">${t('coresLabel')}<b>${formatNumber(s.cores)}</b></div>
          </div>
          <div class="tabs">
            <button class="btn ghost tab ${tabUp ? 'active' : ''}" data-action="tab-upgrades" id="tab-upgrades">${t('upgradesTab')}</button>
            <button class="btn ghost tab ${!tabUp ? 'active' : ''}" data-action="tab-chassis" id="tab-chassis">${t('chassisTab')}</button>
          </div>
          ${body}
          <div class="foot">
            <div class="tip">${t('armoryTip2')}</div>
            <button class="btn primary" data-action="armory-back" id="btn-armory-back">${t('back')}</button>
          </div>
        </div>
      </div>
    `;
    this.show('armory-modal');

    this.screens['armory-modal'].querySelectorAll<HTMLElement>('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        g.audio.resume();
        g.audio.play('ui');
        g.buyUpgrade(btn.dataset.buy ?? '');
      });
    });
    this.screens['armory-modal'].querySelectorAll<HTMLElement>('[data-chassis]').forEach((btn) => {
      btn.addEventListener('click', () => {
        g.audio.resume();
        g.audio.play('ui');
        g.buyChassis(btn.dataset.chassis as ChassisId);
      });
    });
  }
}
