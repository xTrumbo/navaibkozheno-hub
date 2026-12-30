// Bridge Rush — Mutable Game State Factory & Run Reset
import { BRIDGE, WEAPONS } from './config.js';

export const MIN_SQUAD = 1;
export const MAX_SQUAD = 120;

const clampSquad = (value) => {
  const n = Number.isFinite(value) ? Math.round(value) : MIN_SQUAD;
  return Math.max(MIN_SQUAD, Math.min(MAX_SQUAD, n));
};

export function createGameState() {
  return {
    mode: 'campaign', // 'campaign' | 'endless' | 'adbot'
    phase: 'menu', // 'menu' | 'playing' | 'paused' | 'victory' | 'gameover'
    level: 1,
    progress: 0, // 0..1
    score: 0,
    coins: 0,
    runCoins: 0,
    kills: 0,
    squadCount: 1, // 1..120
    squadX: 0,
    weaponId: 'pistol',
    damageMult: 1,
    fireRateMult: 1,
    coinMult: 1,
    giantBulletsTimer: 0,
    frenzyTimer: 0,
    hasTank: false,
    hasDrone: false,
    bossActive: false,
    bossHp: 0,
    bossMaxHp: 1,
    bossName: '',
    bossRage: false,
    combo: 0,
    comboTimer: 0,
    driveLevel: 0, // 0 | 1 | 2
    speed: BRIDGE.baseSpeed,
    time: 0,
    muted: false,
    adBotMode: false,
    peakSquad: 1,
  };
}

export function resetRunState(state, metaBonuses = {}) {
  const bonuses = metaBonuses && typeof metaBonuses === 'object' ? metaBonuses : {};

  if (bonuses.mode) {
    state.mode = bonuses.mode;
  }
  if (bonuses.phase) {
    state.phase = bonuses.phase;
  }
  if (Number.isFinite(bonuses.level) && bonuses.level >= 1) {
    state.level = Math.floor(bonuses.level);
  } else if (!Number.isFinite(state.level) || state.level < 1) {
    state.level = 1;
  }
  if (Number.isFinite(bonuses.coins)) {
    state.coins = Math.max(0, Math.floor(bonuses.coins));
  }

  let startSquad = 1;
  if (Number.isFinite(bonuses.startSquad)) {
    startSquad = bonuses.startSquad;
  } else if (Number.isFinite(bonuses.extraSquad)) {
    startSquad = 1 + bonuses.extraSquad;
  }
  const squadCount = clampSquad(startSquad);

  const requestedWeapon = bonuses.startWeapon || bonuses.weaponId || 'pistol';
  const weaponId = Object.prototype.hasOwnProperty.call(WEAPONS, requestedWeapon)
    ? requestedWeapon
    : 'pistol';

  const damageMult = Number.isFinite(bonuses.damageMult)
    ? Math.max(0.1, bonuses.damageMult)
    : 1 + (Number.isFinite(bonuses.damageBonus) ? bonuses.damageBonus : 0);

  const fireRateMult = Number.isFinite(bonuses.fireRateMult)
    ? Math.max(0.1, bonuses.fireRateMult)
    : 1 + (Number.isFinite(bonuses.fireRateBonus) ? bonuses.fireRateBonus : 0);

  const coinMult = Number.isFinite(bonuses.coinMult)
    ? Math.max(0.1, bonuses.coinMult)
    : 1 + (Number.isFinite(bonuses.coinBonus) ? bonuses.coinBonus : 0);

  state.progress = 0;
  state.score = 0;
  state.runCoins = 0;
  state.kills = 0;
  state.squadCount = squadCount;
  state.peakSquad = squadCount;
  state.squadX = 0;
  state.weaponId = weaponId;
  state.damageMult = damageMult;
  state.fireRateMult = fireRateMult;
  state.coinMult = coinMult;
  state.giantBulletsTimer = 0;
  state.frenzyTimer = 0;
  state.hasTank = false;
  state.hasDrone = false;
  state.bossActive = false;
  state.bossHp = 0;
  state.bossMaxHp = 1;
  state.bossName = '';
  state.bossRage = false;
  state.combo = 0;
  state.comboTimer = 0;
  state.driveLevel = 0;
  state.speed = BRIDGE.baseSpeed;
  state.time = 0;
  state.adBotMode = state.mode === 'adbot' || Boolean(bonuses.adBotMode);

  return state;
}
