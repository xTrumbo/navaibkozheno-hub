// Война за трон (Throne Rush v2) — Mutable Game State Factory & Run Reset
import { KING_CFG, MAP, START_COINS, WAVES } from './config.js';

export function createGameState() {
  const baseKeepHp = MAP.keep.maxHpByLevel[1] || 300;
  return {
    phase: 'menu', // 'menu' | 'playing' | 'paused' | 'victory' | 'gameover'
    mode: 'campaign', // 'campaign' | 'endless' | 'adbot'
    wave: 1,
    maxWaves: WAVES.length, // 7
    coins: START_COINS, // 18 coins on start (7 short of 25-coin pad!)
    totalCoinsEarned: 0,
    score: 0,
    kills: 0,
    keepHp: baseKeepHp,
    keepMaxHp: baseKeepHp,
    keepLevel: 1,
    kingHp: KING_CFG.maxHp,
    kingMaxHp: KING_CFG.maxHp,
    kingArmorMult: 1,
    kingX: MAP.kingStart.x,
    kingZ: MAP.kingStart.z,
    kingRespawnTimer: 0,
    mounted: false,
    whirlwindCd: 0,
    whirlwindMaxCd: KING_CFG.whirlwindCooldown,
    fever: 0, // 0..100 -> Meteor Storm ready at 100
    meteorActive: false,
    combo: 0,
    comboTimer: 0,
    activeBlessings: [],
    blessingPending: false,
    blessingChoices: [],
    bossActive: false,
    bossName: '',
    bossHp: 0,
    bossMaxHp: 1,
    enemyCount: 0,
    waveRestTimer: 0,
    time: 0,
    muted: false,
    isFromHub: false,
    bestScore: 0,
    bestWave: 1,
  };
}

export function resetRunState(state, opts = {}) {
  const cfg = opts && typeof opts === 'object' ? opts : {};
  const baseKeepHp = MAP.keep.maxHpByLevel[1] || 300;
  const kingArmorMult = Number.isFinite(cfg.kingArmorMult) && cfg.kingArmorMult > 0
    ? cfg.kingArmorMult
    : (Number.isFinite(cfg.kingHpMult) && cfg.kingHpMult > 0 ? cfg.kingHpMult : 1);
  const scaledKingMaxHp = Math.round(KING_CFG.maxHp * kingArmorMult);

  if (cfg.mode) {
    state.mode = cfg.mode;
  }
  if (cfg.phase) {
    state.phase = cfg.phase;
  }
  if (typeof cfg.isFromHub === 'boolean') {
    state.isFromHub = cfg.isFromHub;
  }

  state.wave = Number.isFinite(cfg.wave) && cfg.wave >= 1 ? Math.floor(cfg.wave) : 1;
  state.maxWaves = state.mode === 'endless' ? 999 : WAVES.length;
  state.coins = Number.isFinite(cfg.coins) && cfg.coins >= 0
    ? Math.floor(cfg.coins)
    : START_COINS;
  state.totalCoinsEarned = 0;
  state.score = 0;
  state.kills = 0;
  state.keepLevel = 1;
  state.keepHp = baseKeepHp;
  state.keepMaxHp = baseKeepHp;
  state.kingArmorMult = kingArmorMult;
  state.kingMaxHp = scaledKingMaxHp;
  state.kingHp = scaledKingMaxHp;
  state.kingX = MAP.kingStart.x;
  state.kingZ = MAP.kingStart.z;
  state.kingRespawnTimer = 0;
  state.mounted = false;
  state.whirlwindCd = 0;
  state.whirlwindMaxCd = KING_CFG.whirlwindCooldown;
  state.fever = 0;
  state.meteorActive = false;
  state.combo = 0;
  state.comboTimer = 0;
  state.activeBlessings = [];
  state.blessingPending = false;
  state.blessingChoices = [];
  state.bossActive = false;
  state.bossName = '';
  state.bossHp = 0;
  state.bossMaxHp = 1;
  state.enemyCount = 0;
  state.waveRestTimer = 0;
  state.time = 0;

  return state;
}
