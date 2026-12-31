/**
 * Localization. English is the source of truth; Korean is provided for the
 * `ko` locale. Anything missing falls back to English, and an unknown locale
 * also falls back to English as the CrazyGames requirement demands.
 */
export type LocaleCode = 'en' | 'ko';

type Dict = Record<string, string>;

const en: Dict = {
  // --- title / menu
  kicker: 'NEON ARENA DEFENSE',
  titleLine1: 'AEGIS CORE',
  titleLine2: 'NEON BASTION',
  tagline: 'Hold the core. Survive ten waves. Evolve your arsenal.',
  play: 'PLAY',
  armory: 'ARMORY',
  bestWave: 'BEST WAVE',
  coresLabel: 'CORES',
  settings: 'SETTINGS',
  close: 'CLOSE',
  back: 'BACK',
  on: 'ON',
  off: 'OFF',
  mute: 'Mute',
  unmute: 'Unmute',
  shake: 'Screen Shake',
  mouseFollow: 'Mouse Follow',
  sfx: 'Sound',
  firstRunTip: 'First run? Press PLAY — the arena explains the rest.',

  // --- HUD
  hudHull: 'HULL',
  hudCore: 'AEGIS CORE',
  hudLevel: 'LV',
  wave: 'WAVE',
  bossLabel: 'BOSS',
  hintDesktop: 'WASD / ARROWS · MOVE     SPACE / SHIFT · DASH     P / ESC · PAUSE',
  hintMobile: 'DRAG TO MOVE · TAP DASH TO EVADE',
  paused: 'PAUSED',
  resume: 'RESUME',
  restart: 'RESTART',
  quitToTitle: 'QUIT TO TITLE',

  // --- level up
  levelUp: 'LEVEL {n}',
  chooseUpgrade: 'CHOOSE AN UPGRADE',
  newWeapon: 'NEW WEAPON',
  newPassive: 'NEW PASSIVE',
  upgrade: 'UPGRADE',
  evolution: 'EVOLUTION',
  maxLabel: 'MAX',
  rerollFree: 'REROLL · FREE ({n})',
  rerollCores: 'REROLL · {n} CORES',
  rerollAd: 'REROLL · WATCH AD ({n} LEFT)',
  adUnavailable: 'Ad unavailable — try again later',
  notEnoughCores: 'Not enough Cores',
  weaponSlotsFull: 'Weapon slots full — upgrade what you have',
  passiveSlotsFull: 'Passive slots full',
  evoHint: 'EVOLUTION READY',
  dmg: 'DMG',
  rate: 'RATE',
  perSec: '/s',
  dps: 'DPS',
  radius: 'RADIUS',
  targets: 'TARGETS',

  // --- revive
  chassisDestroyed: 'CHASSIS DESTROYED',
  reviveSub: 'The Aegis Core still stands. Reboot once?',
  watchAdRevive: 'WATCH AD · REVIVE',
  reviveCores: 'REVIVE · 150 CORES',
  endRun: 'END RUN',
  reviveUsed: 'Revive already used this run',
  adBadge: 'AD',

  // --- summary
  victory: 'VICTORY',
  defeat: 'DEFEAT',
  runOver: 'RUN COMPLETE',
  waveReached: 'WAVE',
  timeSurvived: 'TIME',
  killsLabel: 'KILLS',
  levelLabel: 'LEVEL',
  coresEarned: 'CORES EARNED',
  claimDouble: 'CLAIM 2× CORES · WATCH AD',
  claimSingle: 'CLAIM 1× CORES',
  claimed: 'CORES CLAIMED',
  playAgain: 'PLAY AGAIN',
  titleBtn: 'TITLE',
  newBest: 'NEW BEST WAVE',
  endlessUnlocked: 'ENDLESS MODE UNLOCKED',
  endless: 'ENDLESS',

  // --- armory
  armoryTitle: 'ARMORY',
  upgradesTab: 'UPGRADES',
  chassisTab: 'CHASSIS',
  buy: 'BUY',
  maxed: 'MAXED',
  select: 'SELECT',
  selected: 'SELECTED',
  locked: 'LOCKED',
  armoryTip: 'Cores are permanent — they carry over between runs.',
  armoryTip2: 'Spend Cores on permanent upgrades and new chassis.',

  // --- toasts / messages
  adFailed: 'Ad unavailable — try again later',
  chest: 'TREASURE CACHE: +{a} upgrades, +{b} Cores',
  bossIncoming: 'WARNING — BOSS APPROACHING',
  bossWarn: 'WARNING',
  waveSub: 'HOLD THE CORE',
  combo: 'COMBO',
  comboNice: 'NICE!',
  comboGreat: 'GREAT!',
  comboRampage: 'RAMPAGE!',
  comboGodlike: 'GODLIKE!',
  eliteIncoming: 'ELITE WARDEN DETECTED',
  waveClear: 'WAVE {n} CLEAR',
  coreUnderAttack: 'AEGIS CORE UNDER ATTACK',
  evolvedToast: '{n} ONLINE',
  waveStart: 'WAVE {n}',

  // --- weapons
  w_pulse: 'Pulse Cannon',
  w_tesla: 'Arc Tesla',
  w_blades: 'Orbital Blades',
  w_missiles: 'Seeker Missiles',
  w_frost: 'Frost Nova',
  w_turret: 'Turret Pod',
  w_railgun: 'Hyper Railgun',
  w_storm: 'Storm Matrix',
  w_sawstorm: 'Sawstorm Ring',

  wdesc_pulse: 'Rapid energy bolts fired at the nearest enemy.',
  wdesc_tesla: 'Chain lightning that arcs between nearby enemies.',
  wdesc_blades: 'Plasma blades orbit your chassis, shredding what they touch.',
  wdesc_missiles: 'Homing micro-missiles that detonate in a small blast.',
  wdesc_frost: 'Cryo shockwave that damages and slows everything nearby.',
  wdesc_turret: 'Deploys an auto-turret that holds position for 10s.',
  wdesc_railgun: 'A piercing laser beam that punches through every enemy in line.',
  wdesc_storm: 'Six-target chain lightning that leaves a shocking slow field.',
  wdesc_sawstorm: 'Six high-speed blades that knock enemies back.',

  // --- passives
  p_overclock: 'Overclock Core',
  p_capacitor: 'Capacitor',
  p_gyro: 'Kinetic Gyro',
  p_targeter: 'Targeting Lens',
  p_nanoweave: 'Nanoweave Plating',
  p_magnet: 'Magnetic Coil',
  pdesc_overclock: 'Attack speed +8% per level.',
  pdesc_capacitor: 'Arc Tesla damage +12% per level.',
  pdesc_gyro: 'Blade rotation speed +12% per level.',
  pdesc_targeter: 'Damage +4%, crit chance +3% per level.',
  pdesc_nanoweave: 'Max hull +10 per level.',
  pdesc_magnet: 'XP and Core pickup radius +15% per level.',

  // --- armory effects
  armory_hull: 'Max hull +15',
  armory_weapon: 'Weapon damage +8%',
  armory_shield: 'Core HP +40',
  armory_magnet: 'Pickup radius +15%',
  armory_greed: 'Cores earned +12%',
  armory_thruster: 'Move speed +5%, dash CD -5%',

  // --- chassis
  chassis_vanguard: 'Balanced frame. Starts with Pulse Cannon.',
  chassis_volt: 'Speed +20%, dash CD -25%, hull -20%. Starts with Arc Tesla.',
  chassis_bulwark: 'Hull +40%, core defense aura, speed -10%. Starts with Orbital Blades.',
  coreAura: 'CORE AURA',

  // --- misc
  paused_hint: 'Combat is paused. Ads never play during a fight.',
  coins: '{n}',
  waveOf: '/ {n}',

  // --- touch controls + synergies
  dashBtn: 'DASH',
  pauseBtn: 'Pause',
  loadingAd: 'Loading ad…',
  stickLabel: 'DRAG',
  tipTitle: 'ONE THUMB IS ENOUGH',
  tipMove: 'Drag anywhere to move. Weapons fire on their own.',
  tipDash: 'Double-tap or press DASH to evade.',
  tipSkip: 'SKIP',
  synTitle: 'Evolutions',
  synEvolve: 'EVOLVES',
  synReady: 'EVOLVE READY ★',
  synEvolved: 'EVOLVED ★',
  synBlocked: 'SLOTS FULL',
  synCollected: '{n} OF 2 COLLECTED',
  synCompletes: 'THIS PICK → EVOLVE READY',
  synNone: 'NO EVOLUTION PAIR',
  hudWaveShort: 'WAVE {n}',
};

const ko: Dict = {
  kicker: '네온 아레나 디펜스',
  titleLine1: 'AEGIS CORE',
  titleLine2: 'NEON BASTION',
  tagline: '코어를 지켜라. 10개 웨이브를 버텨라. 무기를 진화시켜라.',
  play: '플레이',
  armory: '격납고',
  bestWave: '최고 웨이브',
  coresLabel: '코어',
  settings: '설정',
  close: '닫기',
  back: '뒤로',
  on: '켜짐',
  off: '꺼짐',
  mute: '음소거',
  unmute: '음소거 해제',
  shake: '화면 흔들림',
  mouseFollow: '마우스 추종',
  sfx: '사운드',
  firstRunTip: '처음이라면 PLAY를 누르세요. 나머지는 아레나가 알려줍니다.',

  hudHull: '선체',
  hudCore: '에게스 코어',
  hudLevel: '레벨',
  wave: '웨이브',
  bossLabel: '보스',
  hintDesktop: 'WASD / 방향키 · 이동     SPACE / SHIFT · 대시     P / ESC · 일시정지',
  hintMobile: '드래그로 이동 · 대시 버튼으로 회피',
  paused: '일시정지',
  resume: '계속하기',
  restart: '다시 시작',
  quitToTitle: '타이틀로',

  levelUp: '레벨 {n}',
  chooseUpgrade: '업그레이드 선택',
  newWeapon: '새 무기',
  newPassive: '새 패시브',
  upgrade: '강화',
  evolution: '진화',
  maxLabel: '최대',
  rerollFree: '리롤 · 무료 ({n})',
  rerollCores: '리롤 · 코어 {n}',
  rerollAd: '리롤 · 광고 보기 (남은 {n}회)',
  adUnavailable: '광고를 사용할 수 없습니다 — 나중에 다시 시도하세요',
  notEnoughCores: '코어가 부족합니다',
  weaponSlotsFull: '무기 슬롯이 가득 찼습니다 — 보유 무기를 강화하세요',
  passiveSlotsFull: '패시브 슬롯이 가득 찼습니다',
  evoHint: '진화 가능',
  dmg: '공격력',
  rate: '연사',
  perSec: '/s',
  dps: 'DPS',
  radius: '범위',
  targets: '대상',

  chassisDestroyed: '기체 파괴',
  reviveSub: '에게스 코어는 아직 살아 있습니다. 한 번 복구할까요?',
  watchAdRevive: '광고 보고 · 부활',
  reviveCores: '부활 · 코어 150',
  endRun: '런 종료',
  reviveUsed: '이번 런에서는 이미 부활했습니다',
  adBadge: 'AD',

  victory: '승리',
  defeat: '패배',
  runOver: '런 종료',
  waveReached: '웨이브',
  timeSurvived: '시간',
  killsLabel: '처치',
  levelLabel: '레벨',
  coresEarned: '획득 코어',
  claimDouble: '코어 2배 받기 · 광고 보기',
  claimSingle: '코어 1배 받기',
  claimed: '코어 획득 완료',
  playAgain: '다시 플레이',
  titleBtn: '타이틀',
  newBest: '최고 웨이브 갱신',
  endlessUnlocked: '무한 모드 해금',
  endless: '무한 모드',

  armoryTitle: '격납고',
  upgradesTab: '영구 강화',
  chassisTab: '기체',
  buy: '구매',
  maxed: '최대',
  select: '선택',
  selected: '선택됨',
  locked: '잠김',
  armoryTip: '코어는 영구 재화입니다 — 런이 끝나도 유지됩니다.',
  armoryTip2: '코어로 영구 강화와 새 기체를 해금하세요.',

  adFailed: '광고를 사용할 수 없습니다 — 나중에 다시 시도하세요',
  chest: '보물 상자: 업그레이드 +{a}, 코어 +{b}',
  bossIncoming: '경고 — 보스 접근 중',
  bossWarn: '경고',
  waveSub: '코어를 사수하라',
  combo: '콤보',
  comboNice: '좋아요!',
  comboGreat: '훌륭해요!',
  comboRampage: '폭주!',
  comboGodlike: '신의 경지!',
  eliteIncoming: '엘리트 워든 출현',
  waveClear: '웨이브 {n} 클리어',
  coreUnderAttack: '에게스 코어가 공격받고 있습니다',
  evolvedToast: '{n} 가동',
  waveStart: '웨이브 {n}',

  w_pulse: '펄스 캐논',
  w_tesla: '아크 테슬라',
  w_blades: '궤도 블레이드',
  w_missiles: '시커 미사일',
  w_frost: '프로스트 노바',
  w_turret: '터렛 포드',
  w_railgun: '하이퍼 레일건',
  w_storm: '스톰 매트릭스',
  w_sawstorm: '쏘스톰 링',

  wdesc_pulse: '가장 가까운 적에게 고속 에너지탄을 연사합니다.',
  wdesc_tesla: '주변 적들 사이를 연쇄 번개가 튀어 오릅니다.',
  wdesc_blades: '플라즈마 칼날이 기체 주위를 회전하며 베어냅니다.',
  wdesc_missiles: '유도 미사일을 발사해 폭발시킵니다.',
  wdesc_frost: '주기적으로 빙결 충격파를 터뜨려 피해와 둔화를 줍니다.',
  wdesc_turret: '10초간 유지되는 자동 포탑을 설치합니다.',
  wdesc_railgun: '일직선상의 모든 적을 관통하는 레이저 빔입니다.',
  wdesc_storm: '6연쇄 번개와 감전 둔화 장판을 남깁니다.',
  wdesc_sawstorm: '6개의 고속 칼날이 적을 밀쳐냅니다.',

  p_overclock: '오버클럭 코어',
  p_capacitor: '커패시터',
  p_gyro: '키네틱 자이로',
  p_targeter: '조준 렌즈',
  p_nanoweave: '나노위브 장갑',
  p_magnet: '자기 코일',
  pdesc_overclock: '레벨당 공격 속도 +8%.',
  pdesc_capacitor: '레벨당 아크 테슬라 공격력 +12%.',
  pdesc_gyro: '레벨당 칼날 회전 속도 +12%.',
  pdesc_targeter: '레벨당 공격력 +4%, 치명타 확률 +3%.',
  pdesc_nanoweave: '레벨당 최대 선체 +10.',
  pdesc_magnet: '레벨당 흡수 반경 +15%.',

  armory_hull: '최대 선체 +15',
  armory_weapon: '무기 공격력 +8%',
  armory_shield: '코어 HP +40',
  armory_magnet: '흡수 반경 +15%',
  armory_greed: '획득 코어 +12%',
  armory_thruster: '이동 속도 +5%, 대시 쿨 -5%',

  chassis_vanguard: '균형형. 펄스 캐논으로 시작합니다.',
  chassis_volt: '속도 +20%, 대시 쿨 -25%, 선체 -20%. 아크 테슬라로 시작합니다.',
  chassis_bulwark: '선체 +40%, 코어 방어 오라, 속도 -10%. 궤도 블레이드로 시작합니다.',
  coreAura: '코어 오라',

  paused_hint: '전투가 일시정지되었습니다. 전투 중에는 광고가 재생되지 않습니다.',
  coins: '{n}',
  waveOf: '/ {n}',

  dashBtn: '대시',
  pauseBtn: '일시정지',
  loadingAd: '광고 불러오는 중…',
  stickLabel: '드래그',
  tipTitle: '한 손이면 충분합니다',
  tipMove: '화면 아무 곳이나 드래그해 이동하세요. 무기는 자동 발사됩니다.',
  tipDash: '두 번 탭하거나 대시 버튼으로 회피하세요.',
  tipSkip: '건너뛰기',
  synTitle: '진화',
  synEvolve: '진화',
  synReady: '진화 가능 ★',
  synEvolved: '진화 완료 ★',
  synBlocked: '슬롯 가득 참',
  synCollected: '2개 중 {n}개 보유',
  synCompletes: '이 카드로 진화 가능',
  synNone: '진화 조합 없음',
  hudWaveShort: '웨이브 {n}',
};

const DICTS: Record<LocaleCode, Dict> = { en, ko };
let current: LocaleCode = 'en';

export function setLocale(code: string | undefined | null): LocaleCode {
  const base = String(code ?? '')
    .toLowerCase()
    .split(/[-_]/)[0];
  current = base === 'ko' ? 'ko' : 'en';
  return current;
}

export function getLocale(): LocaleCode {
  return current;
}

export function t(key: string, vars?: Record<string, string | number>): string {
  const dict = DICTS[current];
  let out = dict[key] ?? en[key] ?? key;
  if (vars) {
    for (const k of Object.keys(vars)) {
      out = out.split(`{${k}}`).join(String(vars[k]));
    }
  }
  return out;
}
