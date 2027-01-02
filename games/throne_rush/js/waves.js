// Война за трон (Throne Rush v2) — 7-Wave Campaign & Infinite Endless Siege Director
// Owns ONLY games/throne_rush/js/waves.js.

import { MAP, WAVES, BOSS_TYPES } from './config.js';
import { EVENTS } from './events.js';

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function getWaveConfig(waveNum) {
  const w = Math.max(1, Math.floor(Number(waveNum) || 1));
  if (w <= WAVES.length) {
    return WAVES[w - 1];
  }
  // Infinite escalating Endless Siege waves beyond Wave 7
  const extra = w - WAVES.length;
  const last = WAVES[WAVES.length - 1];
  const bossKeys = Object.keys(BOSS_TYPES);
  const bossId = bossKeys[(w - 2) % bossKeys.length] || 'horde_overlord';
  return {
    wave: w,
    title: `ВОЛНА ${w} · БЕСКОНЕЧНАЯ ОСАДА`,
    initialBurst: Math.min(130, (last.initialBurst || 110) + extra * 8),
    totalEnemies: Math.min(640, (last.totalEnemies || 420) + extra * 50),
    maxConcurrent: 420,
    spawnRate: Math.min(44, (last.spawnRate || 28) + extra * 3.0),
    hpScale: Number(((last.hpScale || 1.7) * Math.pow(1.16, extra)).toFixed(2)),
    composition: { raider: 0.34, sprinter: 0.24, brute: 0.24, bomber: 0.18 },
    bossId,
    bossDelaySec: Math.max(7, 11 - Math.min(3, Math.floor(extra / 2))),
    kegCount: 3,
    clearBonus: (last.clearBonus || 80) + extra * 14,
    restSec: 3.5,
  };
}

function pickEnemyType(composition) {
  const raiderP = Math.max(0, Number(composition?.raider) || 0);
  const sprinterP = Math.max(0, Number(composition?.sprinter) || 0);
  const bruteP = Math.max(0, Number(composition?.brute) || 0);
  const bomberP = Math.max(0, Number(composition?.bomber) || 0);
  const total = raiderP + sprinterP + bruteP + bomberP;

  if (total <= 0) return 'raider';

  const r = Math.random() * total;
  if (r < raiderP) return 'raider';
  if (r < raiderP + sprinterP) return 'sprinter';
  if (r < raiderP + sprinterP + bruteP) return 'brute';
  return 'bomber';
}

function avoidOutpostLedge(x, z) {
  const ledge = MAP.outpostLedge;
  if (!ledge) return { x, z };
  const halfW = (ledge.width || 4.2) * 0.5 + 0.9;
  const halfD = (ledge.depth || 4.2) * 0.5 + 0.9;
  if (Math.abs(x - ledge.x) < halfW && Math.abs(z - ledge.z) < halfD) {
    // Push cleanly to the left flank or behind the ledge toward the valley floor
    if (x < ledge.x) {
      return { x: ledge.x - halfW - 0.5, z };
    }
    return { x, z: ledge.z + halfD + 0.6 };
  }
  return { x, z };
}

function pickSpawnPosition(waveNum, bandMode = 'normal') {
  const sz = MAP.spawnZone || { minX: -16.5, maxX: 16.5, minZ: 17.5, maxZ: 25.2 };

  if (bandMode === 'instant') {
    // Front red-sea band right below the stairs and outpost so towers fire within 0.1s!
    const x = -12.5 + Math.random() * 25.0;
    const z = 10.5 + Math.random() * 10.5;
    return avoidOutpostLedge(x, z);
  }

  if (bandMode === 'flank_left') {
    const x = sz.minX + Math.random() * 8.5;
    const z = 14.5 + Math.random() * 9.5;
    return avoidOutpostLedge(x, z);
  }

  if (bandMode === 'flank_right') {
    const x = sz.maxX - Math.random() * 8.5;
    const z = 15.5 + Math.random() * 9.0;
    return avoidOutpostLedge(x, z);
  }

  if (waveNum >= 4 && Math.random() < 0.55) {
    // Dramatic dual-flank pincer avalanche on Waves 4+
    const leftSide = Math.random() < 0.5;
    const x = leftSide
      ? sz.minX + Math.random() * 9.0
      : sz.maxX - Math.random() * 9.0;
    const z = sz.minZ - 1.5 + Math.random() * (sz.maxZ - sz.minZ + 1.5);
    return avoidOutpostLedge(x, z);
  }

  // Natural dense center-weighted valley horde flow
  const u = (Math.random() + Math.random()) * 0.5; // bell-shaped bias toward stairs
  const x = sz.minX + u * (sz.maxX - sz.minX);
  const z = sz.minZ + Math.random() * (sz.maxZ - sz.minZ);
  return avoidOutpostLedge(x, z);
}

export function createWaves({
  state,
  events,
  horde,
  towers = null,
  kegs = null,
  blessings = null,
} = {}) {
  let active = false;
  let resting = false;
  let waveFinished = false;
  let waitedForBlessing = false;
  let currentWaveNum = 1;
  let currentCfg = getWaveConfig(1);
  let waveElapsed = 0;
  let restTimer = 0;
  let spawnedCount = 0;
  let spawnAccum = 0;
  let bossSpawned = false;
  let flankSurgeTimer = 0;

  function getEffectiveMaxConcurrent(cfg) {
    const isMobile =
      typeof window !== 'undefined' &&
      Boolean(window.__TR_PERF__?.isMobile);
    const mobileCap = 360;
    const desktopCap = 420;
    const hwCap = isMobile ? mobileCap : desktopCap;
    const cfgCap = Number.isFinite(cfg?.maxConcurrent) ? cfg.maxConcurrent : 200;
    // Allow Wave 6-7+ desktop to hit 400-420 simultaneous red sea while strictly capping mobile at 360!
    if (!isMobile && cfg.wave >= 6) {
      return Math.min(desktopCap, Math.max(cfgCap, 400));
    }
    return Math.min(hwCap, cfgCap);
  }

  function spawnOne(cfg, bandMode = 'normal') {
    if (!horde || typeof horde.spawnUnit !== 'function') return false;
    const type = pickEnemyType(cfg.composition);
    const pos = pickSpawnPosition(cfg.wave, bandMode);
    const ok = horde.spawnUnit(type, pos.x, pos.z, cfg.hpScale);
    if (ok !== false) {
      spawnedCount += 1;
      return true;
    }
    return false;
  }

  function spawnBossNow(waveNumOverride = null) {
    if (!horde || typeof horde.spawnBoss !== 'function') return null;
    const targetWave = Math.max(2, Math.floor(Number(waveNumOverride ?? currentWaveNum) || 2));
    bossSpawned = true;
    // Spawn towering Crimson Boss (Tiers 1-4; Tier 4 Emperor handles its own bomber summons in horde.js!)
    const bx = (Math.random() - 0.5) * 3.0;
    const bz = 20.5;
    return horde.spawnBoss(targetWave, bx, bz);
  }

  function repairBarricadeBetweenWaves() {
    if (towers && typeof towers.repairBarricade === 'function') {
      towers.repairBarricade();
      return;
    }
    const bar = towers?.getBarricade?.();
    if (bar && Number.isFinite(bar.maxHp) && bar.maxHp > 0) {
      bar.hp = bar.maxHp;
      if ('alive' in bar) bar.alive = true;
      if ('active' in bar) bar.active = true;
    }
  }

  function startWave(waveNum = 1, { clearExisting = false } = {}) {
    const w = Math.max(1, Math.floor(Number(waveNum) || 1));
    currentWaveNum = w;
    currentCfg = getWaveConfig(w);
    active = true;
    resting = false;
    waveFinished = false;
    waitedForBlessing = false;
    waveElapsed = 0;
    restTimer = 0;
    spawnedCount = 0;
    spawnAccum = 0;
    bossSpawned = !currentCfg.bossId;
    flankSurgeTimer = w >= 4 ? 4.0 : 999;

    if (clearExisting) {
      horde?.reset?.();
    }

    if (state) {
      state.wave = w;
      state.waveRestTimer = 0;
      state.blessingPending = false;
      state.blessingChoices = [];
      if (w > (state.bestWave || 1)) {
        state.bestWave = w;
      }
    }

    // Spawn 2-3 explosive red Powder Kegs across the valley approach!
    if (kegs && typeof kegs.spawnForWave === 'function') {
      kegs.spawnForWave(w);
    }

    // Immediate opening burst so action & golden arrows start at t = 0.0-0.1s!
    const maxConc = getEffectiveMaxConcurrent(currentCfg);
    const liveNow = horde?.getActiveCount?.() || 0;
    const burstTarget = Math.min(
      currentCfg.initialBurst || 45,
      currentCfg.totalEnemies,
      Math.max(0, maxConc - liveNow)
    );

    for (let i = 0; i < burstTarget; i += 1) {
      // Spread initial burst across immediate visible valley so the red sea fills the screen instantly
      const mode = i < Math.floor(burstTarget * 0.65) ? 'instant' : 'normal';
      spawnOne(currentCfg, mode);
    }

    events?.emit?.(EVENTS.WAVE_START, {
      wave: w,
      maxWaves: state?.maxWaves ?? WAVES.length,
      title: currentCfg.title,
      totalEnemies: currentCfg.totalEnemies,
      hasBoss: Boolean(currentCfg.bossId),
      bossId: currentCfg.bossId,
      kegCount: currentCfg.kegCount || 2,
    });

    return getWaveInfo();
  }

  // Live 3D showcase behind the Main Menu (towers firing at a pulsing red sea below!)
  function seedMenuShowcase(count = 65) {
    if (!horde || typeof horde.spawnUnit !== 'function') return;
    const live = horde.getActiveCount?.() || 0;
    const needed = Math.max(0, count - live);
    for (let i = 0; i < needed; i += 1) {
      const pos = pickSpawnPosition(1, i < count * 0.7 ? 'instant' : 'normal');
      horde.spawnUnit(i % 7 === 0 ? 'sprinter' : 'raider', pos.x, pos.z, 1.0);
    }
  }

  function handleWaveCleared() {
    if (waveFinished) return;
    waveFinished = true;

    const bonus = Math.max(0, Math.round(currentCfg.clearBonus || 20));
    if (state) {
      state.coins = (state.coins || 0) + bonus;
      state.totalCoinsEarned = (state.totalCoinsEarned || 0) + bonus;
      state.score = (state.score || 0) + currentWaveNum * 150;
    }

    repairBarricadeBetweenWaves();

    events?.emit?.(EVENTS.WAVE_CLEAR, {
      wave: currentWaveNum,
      bonusCoins: bonus,
      repairBarricade: true,
    });

    const isEndless = state?.mode === 'endless';
    const maxWaves = isEndless ? Infinity : (state?.maxWaves || WAVES.length);

    if (!isEndless && currentWaveNum >= maxWaves) {
      active = false;
      resting = false;
      waitedForBlessing = false;
      if (state) {
        state.waveRestTimer = 0;
      }
      events?.emit?.(EVENTS.GAME_VICTORY, {
        wave: currentWaveNum,
        score: state?.score || 0,
        coins: state?.coins || 0,
        kills: state?.kills || 0,
      });
      return;
    }

    // Between-wave Roguelike «ДАР КОРОЛЯ» Blessing offer:
    // Campaign: after Waves 1-6; Endless: every 2 waves (Waves 2, 4, 6, 8...)
    const shouldOfferBlessing = isEndless
      ? currentWaveNum % 2 === 0
      : currentWaveNum >= 1 && currentWaveNum < maxWaves;

    resting = true;
    restTimer = Number.isFinite(currentCfg.restSec) ? currentCfg.restSec : 3.5;

    if (shouldOfferBlessing && blessings && typeof blessings.rollChoices === 'function') {
      const choices = blessings.rollChoices(3);
      if (Array.isArray(choices) && choices.length > 0) {
        waitedForBlessing = true;
        // Brief snappy breather after picking a blessing card
        restTimer = Math.min(restTimer, 1.6);
      }
    }

    if (state) {
      state.waveRestTimer = restTimer;
    }
  }

  function update(dt) {
    if (!active) return;
    if (state && state.phase !== 'playing') return;
    // Pause wave director & countdown cleanly while King's Blessing modal is open
    if (state && state.blessingPending) return;

    const stepDt = clamp(Number(dt) || 0, 0, 0.1);
    if (stepDt <= 0) return;

    // 1) Short rest breather between waves
    if (resting) {
      if (waitedForBlessing) {
        restTimer = Math.min(restTimer, 1.4);
        waitedForBlessing = false;
      }
      restTimer = Math.max(0, restTimer - stepDt);
      if (state) {
        state.waveRestTimer = restTimer;
      }
      if (restTimer <= 0) {
        startWave(currentWaveNum + 1);
      }
      return;
    }

    waveElapsed += stepDt;

    const maxConc = getEffectiveMaxConcurrent(currentCfg);
    let liveCount = horde?.getActiveCount?.() || 0;

    // 2) Continuous horde stream up to totalEnemies & hardware concurrency cap
    if (spawnedCount < currentCfg.totalEnemies) {
      // Dynamic pacing boost if players are shredding the wave fast (keep the red sea dense!)
      const lowSeaBoost = liveCount < Math.min(45, currentCfg.totalEnemies - spawnedCount) ? 1.85 : 1.0;
      spawnAccum += (currentCfg.spawnRate || 12) * lowSeaBoost * stepDt;

      const toSpawn = Math.floor(spawnAccum);
      if (toSpawn > 0) {
        spawnAccum -= toSpawn;
        const allowed = Math.min(
          toSpawn,
          currentCfg.totalEnemies - spawnedCount,
          Math.max(0, maxConc - liveCount)
        );
        for (let i = 0; i < allowed; i += 1) {
          if (spawnOne(currentCfg, 'normal')) {
            liveCount += 1;
          }
        }
      }

      // Waves 4+: periodic dramatic dual-flank surges
      if (currentWaveNum >= 4) {
        flankSurgeTimer -= stepDt;
        if (flankSurgeTimer <= 0) {
          flankSurgeTimer = 5.5;
          const surge = Math.min(
            18,
            currentCfg.totalEnemies - spawnedCount,
            Math.max(0, maxConc - liveCount)
          );
          for (let i = 0; i < surge; i += 1) {
            if (spawnOne(currentCfg, i % 2 === 0 ? 'flank_left' : 'flank_right')) {
              liveCount += 1;
            }
          }
        }
      }
    }

    // 3) Boss arrival timing (Waves 2, 4, 6, 7 & Endless waves)
    if (!bossSpawned && currentCfg.bossId) {
      const progressRatio = spawnedCount / Math.max(1, currentCfg.totalEnemies);
      const timeReady = waveElapsed >= (currentCfg.bossDelaySec || 9);
      const earlyClearReady = progressRatio >= 0.45 && liveCount <= 35;
      if (timeReady || earlyClearReady || spawnedCount >= currentCfg.totalEnemies) {
        spawnBossNow(currentWaveNum);
      }
    }

    // 4) Wave completion check
    const activeBoss = horde?.getBoss?.();
    const bossAlive = Boolean(activeBoss && activeBoss.alive !== false && activeBoss.hp > 0);
    if (
      spawnedCount >= currentCfg.totalEnemies &&
      bossSpawned &&
      liveCount <= 0 &&
      !bossAlive
    ) {
      handleWaveCleared();
    }
  }

  function getWaveInfo() {
    return {
      wave: currentWaveNum,
      title: currentCfg.title,
      active,
      resting,
      restTimer: Number(restTimer.toFixed(2)),
      elapsed: Number(waveElapsed.toFixed(2)),
      spawnedCount,
      totalEnemies: currentCfg.totalEnemies,
      bossSpawned,
      bossId: currentCfg.bossId,
      kegCount: currentCfg.kegCount || 0,
    };
  }

  function reset() {
    active = false;
    resting = false;
    waveFinished = false;
    waitedForBlessing = false;
    currentWaveNum = 1;
    currentCfg = getWaveConfig(1);
    waveElapsed = 0;
    restTimer = 0;
    spawnedCount = 0;
    spawnAccum = 0;
    bossSpawned = false;
    flankSurgeTimer = 999;
    if (state) {
      state.waveRestTimer = 0;
    }
  }

  function dispose() {
    reset();
  }

  return {
    startWave,
    update,
    spawnBossNow,
    seedMenuShowcase,
    getWaveInfo,
    reset,
    dispose,
  };
}

export default createWaves;
