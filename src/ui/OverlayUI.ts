import { formatNumber, formatTime } from '../core/math';
import { ARMORY, CHASSIS, type ArmoryId, type ChassisId } from '../game/data/armory';
import { t } from '../game/data/locales';
import { WEAPONS } from '../game/data/weapons';
import type { Game } from '../game/Game';
import { GamePhase } from '../game/GameState';
import { synergyList, type CardOffer, type Synergy } from '../game/systems/UpgradeSystem';
import type { RunStats } from '../game/types';
import { TouchControls } from './TouchControls';

const AD_ICON = '<span class="ad-icon" aria-hidden="true"></span>';
const AD_BADGE = `<span class="ad-badge">${'AD'}</span>`;

/**
 * Responsive DOM overlay: every modal lives in logical 1280x720 coordinates
 * inside #stage, which is uniformly scaled, so nothing clips at 821x462.
 */
const SVGI = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const CARD_ICONS: Record<string, string> = {
  pulse: SVGI('<path d="M3 12h10"/><path d="M13 8l6 4-6 4z" fill="currentColor"/><circle cx="5" cy="12" r="1.5" fill="currentColor"/>'),
  railgun: SVGI('<path d="M2 12h20"/><path d="M2 9h14M2 15h14"/><circle cx="20" cy="12" r="2" fill="currentColor"/>'),
  tesla: SVGI('<path d="M13 2L5 13h6l-1 9 8-12h-6z" fill="currentColor" fill-opacity=".25"/><path d="M13 2L5 13h6l-1 9 8-12h-6z"/>'),
  storm: SVGI('<path d="M13 2L5 13h6l-1 9 8-12h-6z"/><circle cx="12" cy="12" r="10" stroke-dasharray="3 3"/>'),
  blades: SVGI('<circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 3l2 5-2 1-2-1zM21 12l-5 2-1-2 1-2zM12 21l-2-5 2-1 2 1zM3 12l5-2 1 2-1 2z" fill="currentColor" fill-opacity=".3"/><circle cx="12" cy="12" r="9" stroke-dasharray="2 4"/>'),
  sawstorm: SVGI('<circle cx="12" cy="12" r="3"/><path d="M12 2l2 6M22 12l-6 2M12 22l-2-6M2 12l6-2M19 5l-5 4M19 19l-4-5M5 19l5-4M5 5l4 5"/>'),
  missiles: SVGI('<path d="M5 19l4-4M14 4l6 6-8 8-6-6z" fill="currentColor" fill-opacity=".25"/><path d="M14 4l6 6-8 8-6-6z"/><path d="M3 21l3-1-2-2z" fill="currentColor"/>'),
  frost: SVGI('<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7"/><path d="M9 4l3 2 3-2M9 20l3-2 3 2"/>'),
  turret: SVGI('<path d="M7 20h10l-1-5H8z" fill="currentColor" fill-opacity=".25"/><path d="M7 20h10l-1-5H8z"/><circle cx="12" cy="11" r="3"/><path d="M14 9l6-4"/>'),
  overclock: SVGI('<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" fill="currentColor"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>'),
  capacitor: SVGI('<path d="M9 4v16M15 4v16M3 12h6M15 12h6"/>'),
  gyro: SVGI('<circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="8" ry="3"/><circle cx="12" cy="12" r="2" fill="currentColor"/>'),
  targeter: SVGI('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>'),
  nanoweave: SVGI('<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="currentColor" fill-opacity=".2"/><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/><path d="M8 9l8 6M16 9l-8 6"/>'),
  magnet: SVGI('<path d="M6 3v8a6 6 0 0 0 12 0V3"/><path d="M6 3h3v8a3 3 0 0 0 6 0V3h3" fill="currentColor" fill-opacity=".2"/><path d="M6 6h3M15 6h3"/>'),
  heal: SVGI('<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z" fill="currentColor" fill-opacity=".25"/><path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z"/>'),
};
const ICON_SOUND = SVGI('<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>');
const ICON_MUTE = SVGI('<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/>');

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
  private touchCapable = false;
  private touch: TouchControls;
  private cardsShownAt = 0;
  private lastPointerWasTouch = false;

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
    this.spinner.innerHTML = `<div class="ring"></div><div class="label">${t('loadingAd')}</div>`;
    this.root.appendChild(this.spinner);
    this.spinnerLabel = this.spinner.querySelector('.label') as HTMLElement;

    this.toastEl = document.createElement('div');
    this.toastEl.id = 'toast';
    this.root.appendChild(this.toastEl);

    this.dashBtn = document.createElement('button');
    this.dashBtn.id = 'mobile-dash';
    this.dashBtn.textContent = t('dashBtn');
    this.dashBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game.input.dashQueued = true;
      this.game.input.touchSeen = true;
      this.touchCapable = true;
      this.syncDash();
    });
    this.root.appendChild(this.dashBtn);

    window.addEventListener(
      'touchstart',
      () => {
        this.touchCapable = true;
        this.syncDash();
      },
      { passive: true },
    );
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      this.touchCapable = true;
    }
    window.addEventListener('pointerdown', (e) => (this.lastPointerWasTouch = e.pointerType === 'touch'), { capture: true });
    this.touch = new TouchControls(game, this.root, () => this.touchCapable);

    this.showTitle();
  }

  // ------------------------------------------------------------- utilities

  /** called once per rendered frame */
  frame(): void {
    this.touch.frame();
  }

  private hideAllScreens(): void {
    for (const key of Object.keys(this.screens)) this.screens[key].classList.remove('show');
  }

  // The DASH pad is only usable while a run is live: hide it on the title, armory,
  // level-up, pause, revive and summary screens (on phones it covered ARMORY).
  private syncDash(): void {
    this.dashBtn.classList.toggle('show', this.touchCapable && this.game.phase === GamePhase.PLAYING);
  }

  hideAll(): void {
    this.hideAllScreens();
    this.spinner.classList.remove('show');
    this.syncDash();
  }

  private show(id: string): void {
    this.hideAllScreens();
    this.syncDash();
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
    this.spinnerLabel.textContent = t('loadingAd');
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
          ${s.muted ? ICON_MUTE : ICON_SOUND}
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
          <button class="card ${card.kind === 'evolution' ? 'evo' : ''}" data-card="${i}" id="card-${i}" style="--cc:${card.color}">
            <div class="card-icon" style="color:${card.color}">${CARD_ICONS[card.id] ?? CARD_ICONS.pulse}</div>
            <div class="card-tag">${card.tag}</div>
            <div class="card-name" style="color:${card.kind === 'evolution' ? '#FEF08A' : '#EAFBFF'}">${card.name}</div>
            <div class="card-lv">${pips}</div>
            <div class="card-desc">${card.desc.replace(/\n/g, '<br/>')}</div>
            ${this.cardSynergy(card)}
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
        ${this.buildPanel()}
        <div class="footer">
          ${freeBtn}
          ${coreBtn}
          ${adBtn}
        </div>
        <div class="hint"></div>
      </div>
    `;
    this.show('levelup-modal');
    this.cardsShownAt = performance.now();
    this.screens['levelup-modal'].querySelectorAll<HTMLElement>('[data-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        // a thumb that was tapping to dash must not pick a card the instant it appears
        if (this.lastPointerWasTouch && performance.now() - this.cardsShownAt < 350) return;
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

  // ------------------------------------------------------------- synergies

  private synergyStatus(s: Synergy): string {
    if (s.evolved) return t('synEvolved');
    if (s.ready) return t('synReady');
    if (s.blocked) return t('synBlocked');
    const n = (s.weaponLv ? 1 : 0) + (s.passiveLv ? 1 : 0);
    return t('synCollected', { n });
  }

  /** the combo line on a level-up card: recipe, what you have, and whether this pick completes it */
  private cardSynergy(card: CardOffer): string {
    const s = synergyList(this.game).find((x) => (card.kind === 'passive' ? x.passiveId : x.weaponId) === card.id);
    if (!s) return `<div class="card-syn none">${t('synNone')}</div>`;
    const weaponLv = card.kind === 'weapon' ? card.nextLevel : s.weaponLv;
    const passiveLv = card.kind === 'passive' ? card.nextLevel : s.passiveLv;
    const completes = card.kind !== 'evolution' && !s.ready && !s.evolved && weaponLv >= 5 && passiveLv >= 1;
    const mark = (ok: boolean) => (ok ? '✓' : '✗');
    return `
      <div class="card-syn" style="--sc:${s.color}">
        <div class="syn-name">${s.shape} ${t('synEvolve')}: ${t('w_' + s.evoId)}</div>
        <div>${mark(s.weaponLv >= 5)} ${t('w_' + s.weaponId)} ${s.weaponLv}/5</div>
        <div>${mark(s.passiveLv >= 1)} ${t('p_' + s.passiveId)}</div>
        ${completes ? `<div class="syn-now">${t('synCompletes')}</div>` : ''}
      </div>`;
  }

  /** all three recipes with this run's progress, so there is a build to aim for */
  private buildPanel(): string {
    const rows = synergyList(this.game)
      .map(
        (s) => `
        <div class="syn ${s.ready || s.evolved ? 'ready' : ''}" style="--sc:${s.color}">
          <div class="syn-name">${s.shape} ${t('w_' + s.evoId)}</div>
          <div class="syn-recipe">${t('w_' + s.weaponId)} ${s.weaponLv}/5 + ${t('p_' + s.passiveId)} ${s.passiveLv ? '✓' : '✗'}</div>
          <div class="syn-status">${this.synergyStatus(s)}</div>
        </div>`,
      )
      .join('');
    return `<div class="build-panel" aria-label="${t('synTitle')}">${rows}</div>`;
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
          ${this.buildPanel()}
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
