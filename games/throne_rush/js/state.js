// Война за трон (Throne Rush) — Mutable Game State Factory & Run Reset
import { KING_CFG, MAP, START_COINS, WAVES } from './config.js';

export function createGameState() {
  const baseKeepHp = MAP.keep.maxHpByLevel[1] || 300;
  return {
    phase: 'menu', // 'menu' | 'playing' | 'paused' | 'victory' | 'gameover'
    mode: 'campaign', // 'campaign' | 'endless' | 'adbot'
    wave: 1,
    maxWaves: WAVES.length,
    coins: START_COINS, // 18 coins on start (7 short of 25-coin pad!)
    totalCoinsEarned: 0,
    score: 0,
    kills: 0,
    keepHp: baseKeepHp,
    keepMaxHp: baseKeepHp,
    keepLevel: 1,
    kingHp: KING_CFG.maxHp,
    kingMaxHp: KING_CFG.maxHp,
    kingX: MAP.kingStart.x,
    kingZ: MAP.kingStart.z,
    kingRespawnTimer: 0,
    whirlwindCd: 0,
    whirlwindMaxCd: KING_CFG.whirlwindCooldown,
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
  state.kingMaxHp = KING_CFG.maxHp;
  state.kingHp = KING_CFG.maxHp;
  state.kingX = MAP.kingStart.x;
  state.kingZ = MAP.kingStart.z;
  state.kingRespawnTimer = 0;
  state.whirlwindCd = 0;
  state.whirlwindMaxCd = KING_CFG.whirlwindCooldown;
  state.bossActive = false;
  state.bossName = '';
  state.bossHp = 0;
  state.bossMaxHp = 1;
  state.enemyCount = 0;
  state.waveRestTimer = 0;
  state.time = 0;

  return state;
}
