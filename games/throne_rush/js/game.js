// Война за трон (Throne Rush v2) — Core Integrator, Fixed-Capped rAF Loop & QA Handle
// Owns ONLY games/throne_rush/js/game.js. Wires all 18 v2 ES modules cleanly with zero uncaught errors.

import * as THREE from '../vendor/three.module.min.js';
import CONFIG, {
  MAP,
  PADS,
  PADS_BY_ID,
  TOWER_TIERS,
  ENEMY_TYPES,
  BOSS_TYPES,
  WAVES,
  BLESSINGS,
  FEVER_CFG,
  KEG_CFG,
  KING_CFG,
  COLORS,
  START_COINS,
} from './config.js';
import { createGameState, resetRunState } from './state.js';
import { createEventBus, EVENTS } from './events.js';
import { createScene } from './scene.js';
import { createMap } from './world/map.js';
import { createMapProps } from './world/props.js';
import { createInput } from './input.js';
import { createUpgrades } from './upgrades.js';
import { createBlessings } from './blessings.js';
import { createKing } from './entities/king.js';
import { createTowers } from './entities/towers.js';
import { createHorde } from './entities/horde.js';
import { createCombatFx } from './entities/combat_fx.js';
import { createKegs } from './entities/kegs.js';
import { createRoyalSkills } from './entities/skills.js';
import { createVfxPopups } from './vfx_popups.js';
import { createWaves } from './waves.js';
import { createAudio } from './audio.js';
import { createTelegram } from './telegram.js';
import { createHud } from './hud.js';

const MAX_FRAME_DT = 0.05; // Fixed cap (20fps floor) to prevent tunneling on tab switch

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function byId(id) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') {
    return null;
  }
  return document.getElementById(id);
}

function parseUrlParams(searchOverride) {
  let search = '';
  if (typeof searchOverride === 'string') {
    search = searchOverride;
  } else if (typeof window !== 'undefined' && window.location && typeof window.location.search === 'string') {
    search = window.location.search;
  }
  if (!search) {
    return { wave: null, mode: null, isFromHub: false, demo: false, adbot: false };
  }

  try {
    const params = new URLSearchParams(search);
    const rawWave = Number(params.get('wave') ?? params.get('level'));
    const wave = Number.isFinite(rawWave) && rawWave >= 1 ? Math.floor(rawWave) : null;

    const rawMode = (params.get('mode') || '').trim().toLowerCase();
    let mode = null;
    if (rawMode === 'campaign' || rawMode === 'endless' || rawMode === 'adbot') {
      mode = rawMode;
    }

    const isTruthy = (val) =>
      val !== null &&
      !['0', 'false', 'off', 'no', 'null', 'none'].includes(String(val).trim().toLowerCase());

    const demo = isTruthy(params.get('demo')) || rawMode === 'demo';
    const adbot = isTruthy(params.get('adbot')) || rawMode === 'adbot';

    const hubTruthy = isTruthy(params.get('hub'));
    const fromRaw = (params.get('from') || '').trim().toLowerCase();
    const isFromHub = hubTruthy || fromRaw === 'hub';

    return { wave, mode, isFromHub, demo, adbot };
  } catch {
    return { wave: null, mode: null, isFromHub: false, demo: false, adbot: false };
  }
}

export function initGame(options = {}) {
  const hasWindow = typeof window !== 'undefined';
  const hasDocument = typeof document !== 'undefined';

  const gameContainer =
    options.containerEl ||
    byId('game-container') ||
    (hasDocument ? document.body : null);
  const vfxContainer =
    options.vfxContainerEl ||
    byId('vfx-layer') ||
    gameContainer;

  // 1) Core State, Event Bus & URL Flags
  const urlFlags = parseUrlParams(options.search);
  const isFromHub = Boolean(options.fromHub || urlFlags.isFromHub);

  const events = createEventBus();
  const state = createGameState();
  state.isFromHub = isFromHub;

  // 2) Telegram Mini App Bridge & 6-Upgrade Permanent Meta Store (synced to Hub meta_v1!)
  const telegram = createTelegram({ events });
  try {
    telegram.init();
  } catch (err) {
    console.warn('[ThroneRush] telegram.init warning:', err);
  }

  const upgrades = createUpgrades({ state, events });
  state.bestScore = upgrades.data?.bestScore || 0;
  state.bestWave = upgrades.data?.bestWave || 1;

  // 3) Procedural Medieval Audio (strictly gesture-gated -> 0 autoplay warnings on ?demo=1)
  const audio = createAudio({ state, events });

  // 4) Three.js Mobile-First Scene, Mediterranean Arena & Props
  const sceneCtrl = createScene(gameContainer, events);
  const { renderer, scene, camera } = sceneCtrl;

  const map = createMap({ scene, state });
  const props = createMapProps({ scene, map });

  // 5) Roguelike Blessings, Combat Pools, Powder Kegs, Towers, Horde, Royal King, Skills, Waves & Popups
  const blessings = createBlessings({ state, events, map });
  const combatFx = createCombatFx({ scene, state, events, map });
  const horde = createHorde({ scene, state, events, map });
  const towers = createTowers({ scene, state, events, map });
  const kegs = createKegs({ scene, state, events, map });

  // Pass an inert element so input.js is the single owner of canvas drag/touch joystick
  const inertDomEl = { addEventListener() {}, removeEventListener() {} };
  const king = createKing({
    scene,
    state,
    events,
    map,
    domElement: inertDomEl,
    camera,
  });

  const skills = createRoyalSkills({ scene, state, events, map, towers, blessings });
  const popups = createVfxPopups({ containerEl: vfxContainer, camera, events });
  const waves = createWaves({ state, events, horde, towers, kegs, blessings });

  // 6) Unified Input (Floating 1-Finger Isometric Joystick + WASD + Space/Q/R + ?demo=1 / ?adbot=1)
  const input = createInput({
    canvasEl: gameContainer,
    state,
    events,
    camera,
  });

  // ---- Runtime Lifecycle State ----
  let selectedMode = 'campaign';
  let currentScreen = 'menu';
  let runFinalized = false;
  let menuShowcaseCooldown = 0;
  let audioGestureUnlocked = false;
  let disposed = false;
  let rafId = null;
  let lastFrameMs = 0;
  let smoothedFps = 60;
  let frameCount = 0;
  let peakCombo = 0;
  let bossesKilledThisRun = 0;
  const cleanups = [];

  function applyMetaMultipliers() {
    const mults = upgrades.getMultipliers();
    const armorMult = mults.kingArmorMult || mults.kingHpMult || 1;
    const feverMult = mults.feverGainMult || mults.feverMult || 1;

    state.swordDamageMult = mults.swordDamageMult || 1;
    state.swordMult = mults.swordDamageMult || 1;
    state.magnetMult = mults.magnetRadiusMult || 1;
    state.archerFireRateMult = mults.towerFireRateMult || 1;
    state.towerFireRateMult = mults.towerFireRateMult || 1;
    state.keepHpMult = mults.keepHpMult || 1;
    state.barricadeHpMult = mults.barricadeHpMult || 1;
    state.kingArmorMult = armorMult;
    state.kingHpMult = armorMult;
    state.feverGainMult = feverMult;
    state.bestScore = upgrades.data?.bestScore || 0;
    state.bestWave = upgrades.data?.bestWave || 1;
    return mults;
  }

  function unlockAudioOnGesture() {
    audioGestureUnlocked = true;
    try {
      audio.unlock();
    } catch {
      // ignore audio unlock errors
    }
  }

  function playUiClick() {
    unlockAudioOnGesture();
    audio.play?.('ui:click');
    telegram.haptic('selection');
  }

  function addFever(rawGain) {
    if (state.phase !== 'playing' || state.meteorActive) return;
    const gain = Number(rawGain);
    if (!Number.isFinite(gain) || gain <= 0) return;

    const maxFever = FEVER_CFG?.max ?? 100;
    const feverMult =
      Number.isFinite(state.feverGainMult) && state.feverGainMult > 0
        ? state.feverGainMult
        : 1;
    const prev = Number.isFinite(state.fever) ? state.fever : 0;
    const next = Math.min(maxFever, prev + gain * feverMult);
    state.fever = next;

    if (prev < maxFever && next >= maxFever) {
      events.emit(EVENTS.FEVER_READY, { fever: next, max: maxFever });
    }
  }

  function bumpCombo(delta = 1) {
    if (state.phase !== 'playing') return;
    const inc = Math.max(1, Math.floor(Number(delta) || 1));
    state.combo = (state.combo || 0) + inc;
    state.comboTimer = FEVER_CFG?.comboDecaySec ?? 3.2;
    if (state.combo > peakCombo) {
      peakCombo = state.combo;
    }
  }

  function syncKingMountState(emitIfNewlyMounted = true) {
    const shouldMount =
      Boolean(state.mounted) ||
      Boolean(blessings.mounted) ||
      (state.keepLevel || 1) >= 2;
    if (shouldMount && !state.mounted) {
      state.mounted = true;
      king.setMounted?.(true, emitIfNewlyMounted && state.phase === 'playing');
    } else if (shouldMount) {
      king.setMounted?.(true, false);
    }
  }

  function handlePickBlessing(id) {
    let targetId = id;
    if (!targetId) {
      const choices = blessings.getChoices();
      targetId = choices[0]?.id || BLESSINGS[0]?.id || 'royal_rush';
    }
    const result = blessings.pick(targetId);
    hud.hideBlessings?.();
    if (result) {
      syncKingMountState(false);
      hud.update(0, null);
    }
    return result;
  }

  function triggerWhirlwindAction(force = false) {
    if (state.phase !== 'playing' && !force) return false;
    if (state.blessingPending && !force) return false;
    const triggered = king.triggerWhirlwind(force, horde, combatFx, blessings.getMods());
    if (triggered) {
      return true;
    }
    return false;
  }

  function triggerRallyAction(force = false) {
    if (state.phase !== 'playing' && !force) return false;
    if (state.blessingPending && !force) return false;
    return skills.triggerRally(force);
  }

  function triggerMeteorAction(force = false) {
    if (state.phase !== 'playing' && !force) return false;
    if (state.blessingPending && !force) return false;
    const fired = skills.triggerMeteors(horde, combatFx, {
      force,
      blessingMods: blessings.getMods(),
    });
    if (fired) {
      hud.update(0, null);
    }
    return fired;
  }

  // Reusable context passed to input.update each frame (zero per-frame allocations)
  const inputContext = {
    king,
    towers,
    combatFx,
    horde,
    camera,
    blessings,
    kegs,
    onPickBlessing: handlePickBlessing,
  };

  function startRun({ mode = selectedMode, wave = 1 } = {}) {
    const runMode = mode === 'endless' || mode === 'adbot' ? mode : 'campaign';
    const startWaveNum = runMode === 'endless' ? 1 : Math.max(1, Math.floor(Number(wave) || 1));

    selectedMode = runMode;
    runFinalized = false;
    peakCombo = 0;
    bossesKilledThisRun = 0;

    const mults = upgrades.getMultipliers();
    const startCoins = START_COINS + (mults.startGoldBonus || 0);
    const scaledKeepHp = Math.round((MAP.keep.maxHpByLevel[1] || 300) * (mults.keepHpMult || 1));
    const armorMult = mults.kingArmorMult || mults.kingHpMult || 1;
    const scaledKingHp = Math.round((KING_CFG.maxHp || 180) * armorMult);

    resetRunState(state, {
      mode: runMode,
      phase: 'playing',
      wave: startWaveNum,
      coins: startCoins,
      isFromHub,
    });

    applyMetaMultipliers();
    state.keepMaxHp = scaledKeepHp;
    state.keepHp = scaledKeepHp;
    state.kingMaxHp = scaledKingHp;
    state.kingHp = scaledKingHp;
    state.adBotMode = runMode === 'adbot' || input.isAdBot();
    state.demoMode = input.isDemo();

    if (runMode === 'adbot') {
      input.setMode('adbot');
    } else if (!input.isDemo()) {
      input.setMode('player');
    }

    blessings.reset();
    map.reset();
    props.reset?.();
    combatFx.reset();
    horde.reset();
    towers.reset();
    kegs.reset();
    king.reset();
    skills.reset();
    popups.clear();
    input.reset();
    waves.reset();

    // Ensure armor-scaled King HP persists after king.reset()
    state.kingMaxHp = scaledKingHp;
    state.kingHp = scaledKingHp;

    sceneCtrl.setWaveMood?.(startWaveNum, true);

    currentScreen = 'hud';
    hud.reset();
    hud.hideBlessings?.();
    hud.showScreen('hud');

    events.emit(EVENTS.GAME_START, {
      mode: state.mode,
      wave: startWaveNum,
      coins: state.coins,
    });

    waves.startWave(startWaveNum, { clearExisting: true });
    state.enemyCount = horde.getActiveCount();
    hud.update(0, input.getJoystickVisual());
  }

  function recordCurrentRunMeta() {
    const recorded = upgrades.recordRun({
      score: Math.max(0, Math.round(state.score || 0)),
      wave: Math.max(1, Math.floor(state.wave || 1)),
      coinsEarned: Math.max(0, Math.floor(state.totalCoinsEarned || 0)),
      kills: Math.max(0, Math.floor(state.kills || 0)),
      bestCombo: Math.max(0, Math.floor(peakCombo || 0)),
      bossesKilled: Math.max(0, Math.floor(bossesKilledThisRun || 0)),
    });

    // Mirror unified meta record safely to Telegram CloudStorage (preserving all 6 upgrades!)
    try {
      telegram.saveMeta(upgrades.data);
    } catch {
      // ignore cloud sync error
    }
    return recorded;
  }

  function finalizeRun(isVictory) {
    if (runFinalized) return;
    runFinalized = true;

    const won = Boolean(isVictory);
    state.phase = won ? 'victory' : 'gameover';
    state.blessingPending = false;
    state.blessingChoices = [];
    hud.hideBlessings?.();
    currentScreen = 'result';

    const recorded = recordCurrentRunMeta();
    state.bestScore = recorded?.bestScore ?? upgrades.data?.bestScore ?? state.bestScore;
    state.bestWave = recorded?.bestWave ?? upgrades.data?.bestWave ?? state.bestWave;
    hud.updateMenuStats();
  }

  function pauseGame() {
    if (state.phase !== 'playing') return;
    state.phase = 'paused';
    currentScreen = 'pause';
    hud.setJoystick(null);
    events.emit(EVENTS.GAME_PAUSE, { wave: state.wave });
  }

  function resumeGame() {
    if (state.phase !== 'paused') return;
    state.phase = 'playing';
    currentScreen = state.blessingPending ? 'blessings' : 'hud';
    lastFrameMs = 0;
    events.emit(EVENTS.GAME_RESUME, { wave: state.wave });
    if (state.blessingPending && Array.isArray(state.blessingChoices) && state.blessingChoices.length > 0) {
      hud.showBlessings?.(state.blessingChoices);
    }
  }

  function setupMenuShowcaseScene() {
    runFinalized = false;
    peakCombo = 0;
    bossesKilledThisRun = 0;
    state.phase = 'menu';
    state.mode = selectedMode;
    state.adBotMode = selectedMode === 'adbot';
    state.bossActive = false;
    state.bossHp = 0;
    state.bossMaxHp = 1;
    state.bossName = '';
    state.wave = 1;
    state.waveRestTimer = 0;
    state.fever = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.mounted = false;
    state.meteorActive = false;
    state.blessingPending = false;
    state.blessingChoices = [];

    const mults = applyMetaMultipliers();
    const scaledKeepHp = Math.round((MAP.keep.maxHpByLevel[1] || 300) * (mults.keepHpMult || 1));
    const armorMult = mults.kingArmorMult || mults.kingHpMult || 1;
    state.keepMaxHp = scaledKeepHp;
    state.keepHp = scaledKeepHp;
    state.kingMaxHp = Math.round((KING_CFG.maxHp || 180) * armorMult);
    state.kingHp = state.kingMaxHp;
    state.coins = START_COINS + (mults.startGoldBonus || 0);

    blessings.reset();
    map.reset();
    combatFx.reset();
    horde.reset();
    towers.reset();
    kegs.reset();
    king.reset();
    skills.reset();
    popups.clear();
    input.reset();
    waves.reset();

    sceneCtrl.setWaveMood?.(1, true);

    // Seed iconic living 3D red sea below the stairs so the menu backdrop is alive immediately!
    waves.seedMenuShowcase(65);
    state.enemyCount = horde.getActiveCount();
    menuShowcaseCooldown = 1.6;
  }

  function goToMenu() {
    // Bank partial gold if quitting mid-run so player progress isn't lost
    if (!runFinalized && state.phase !== 'menu' && (state.totalCoinsEarned || 0) > 0) {
      runFinalized = true;
      recordCurrentRunMeta();
    }

    setupMenuShowcaseScene();
    currentScreen = 'menu';
    hud.hideBlessings?.();
    hud.updateMenuStats();
    hud.showScreen('menu');
  }

  function returnToHub() {
    if (!runFinalized && state.phase !== 'menu' && (state.totalCoinsEarned || 0) > 0) {
      runFinalized = true;
      recordCurrentRunMeta();
    } else {
      upgrades.save();
      try {
        telegram.saveMeta(upgrades.data);
      } catch {
        // ignore
      }
    }
    if (hasWindow && window.location) {
      window.location.href = '../../index.html';
    }
  }

  function handleTelegramBack() {
    if (currentScreen === 'upgrades') {
      currentScreen = 'menu';
      hud.showScreen('menu');
      return;
    }
    if (state.phase === 'playing') {
      pauseGame();
      return;
    }
    returnToHub();
  }

  // 7) HUD & Callbacks Wiring
  const hud = createHud({
    state,
    events,
    telegram,
    upgrades,
    callbacks: {
      onModeChange: (mode) => {
        playUiClick();
        const normalized = mode === 'endless' || mode === 'adbot' ? mode : 'campaign';
        selectedMode = normalized;
        state.mode = normalized;
        state.adBotMode = normalized === 'adbot';
        input.setMode(normalized === 'adbot' ? 'adbot' : 'player');
      },
      onStart: (mode) => {
        playUiClick();
        startRun({ mode: mode || selectedMode, wave: 1 });
      },
      onEndless: () => {
        playUiClick();
        selectedMode = 'endless';
        startRun({ mode: 'endless', wave: 1 });
      },
      onPause: () => {
        playUiClick();
        pauseGame();
      },
      onResume: () => {
        playUiClick();
        resumeGame();
      },
      onRestart: () => {
        playUiClick();
        startRun({ mode: state.mode || selectedMode, wave: 1 });
      },
      onToMenu: () => {
        playUiClick();
        goToMenu();
      },
      onBackToHub: () => {
        playUiClick();
        returnToHub();
      },
      onToggleMute: () => {
        unlockAudioOnGesture();
        const muted = audio.toggleMute();
        state.muted = Boolean(muted);
        hud.setMutedUI(state.muted);
        telegram.haptic('selection');
      },
      onWhirlwind: () => {
        unlockAudioOnGesture();
        triggerWhirlwindAction(false);
      },
      onRally: () => {
        unlockAudioOnGesture();
        triggerRallyAction(false);
      },
      onMeteor: () => {
        unlockAudioOnGesture();
        triggerMeteorAction(false);
      },
      onPickBlessing: (id) => {
        unlockAudioOnGesture();
        handlePickBlessing(id);
      },
      onOpenUpgrades: () => {
        playUiClick();
        currentScreen = 'upgrades';
        hud.showScreen('upgrades');
      },
      onCloseUpgrades: () => {
        playUiClick();
        currentScreen = 'menu';
        hud.showScreen('menu');
      },
      onUpgradeBought: () => {
        unlockAudioOnGesture();
        audio.play?.('pad:upgraded');
        applyMetaMultipliers();
        try {
          telegram.saveMeta(upgrades.data);
        } catch {
          // ignore
        }
      },
      onShare: () => {
        playUiClick();
        telegram.shareScore(
          Math.max(0, Math.round(state.score || 0)),
          Math.max(1, Math.floor(state.wave || 1))
        );
      },
    },
  });

  // ---- EventBus Gameplay Wiring ----
  function bindEvent(eventName, handler) {
    const unsub = events.on(eventName, handler);
    if (typeof unsub === 'function') {
      cleanups.push(unsub);
    }
  }

  bindEvent('input:whirlwind', () => {
    triggerWhirlwindAction(false);
  });

  // Note: skills.js auto-subscribes to 'input:rally' and 'input:meteor', so no duplicate listener here!

  // horde.js sets killsApplied/scoreApplied on enemy:kill & boss:kill; only fallback if omitted
  bindEvent(EVENTS.ENEMY_KILL, (payload) => {
    if (state.phase !== 'playing') return;
    if (payload && !payload.killsApplied) {
      state.kills = (state.kills || 0) + 1;
    }
    if (payload && !payload.scoreApplied) {
      state.score = (state.score || 0) + (Number(payload.score) || 10);
    }
    bumpCombo(1);
    const isBomber = payload?.type === 'bomber';
    addFever(isBomber ? (FEVER_CFG?.gainPerBomber ?? 3.0) : (FEVER_CFG?.gainPerKill ?? 1.35));
  });

  bindEvent(EVENTS.BOMBER_EXPLODE, () => {
    if (state.phase !== 'playing') return;
    addFever(FEVER_CFG?.gainPerBomber ?? 3.0);
  });

  bindEvent(EVENTS.BOSS_KILL, () => {
    if (state.phase !== 'playing') return;
    bossesKilledThisRun += 1;
    bumpCombo(5);
    addFever(FEVER_CFG?.gainPerBossKill ?? 35);
  });

  bindEvent(EVENTS.PAD_UPGRADED, (payload) => {
    if (payload?.type === 'keep_upgrade' || (state.keepLevel || 1) >= 2) {
      syncKingMountState(true);
    }
  });

  bindEvent(EVENTS.WAVE_START, (payload) => {
    const w = Number(payload?.wave ?? state.wave) || 1;
    sceneCtrl.setWaveMood?.(w);
  });

  bindEvent(EVENTS.GAME_VICTORY, () => {
    if (runFinalized || state.phase === 'menu') return;
    finalizeRun(true);
  });

  bindEvent(EVENTS.GAME_OVER, () => {
    if (runFinalized || state.phase === 'menu' || state.phase === 'victory') return;
    finalizeRun(false);
  });

  // ---- Global Gesture & Desktop Hotkeys ----
  function onEl(el, eventName, handler, opts) {
    if (!el || typeof el.addEventListener !== 'function') return;
    el.addEventListener(eventName, handler, opts);
    cleanups.push(() => el.removeEventListener(eventName, handler, opts));
  }

  if (hasWindow) {
    const onFirstGesture = () => {
      if (!audioGestureUnlocked) {
        unlockAudioOnGesture();
      }
    };
    onEl(window, 'pointerdown', onFirstGesture, { passive: true });
    onEl(window, 'touchstart', onFirstGesture, { passive: true });
    onEl(window, 'keydown', onFirstGesture, { passive: true });

    onEl(window, 'keydown', (e) => {
      if (e.repeat) return;
      const code = e.code || '';
      if (code === 'Escape' || code === 'KeyP') {
        if (state.phase === 'playing' && !state.blessingPending) {
          pauseGame();
        } else if (state.phase === 'paused') {
          resumeGame();
        } else if (currentScreen === 'upgrades') {
          currentScreen = 'menu';
          hud.showScreen('menu');
        }
      }
    });
  }

  // Telegram native BackButton integration when launched from Unified Hub (?hub=1 / ?from=hub)
  if (isFromHub) {
    hud.setFromHub(true);
    try {
      telegram.setupBackButton(handleTelegramBack);
    } catch {
      // ignore BackButton errors on unsupported runtimes
    }
  } else {
    hud.setFromHub(false);
    try {
      telegram.hideBackButton();
    } catch {
      // ignore
    }
  }

  // ---- Fixed-Capped Simulation Step & Main Render Loop ----
  function stepSimulation(rawDt) {
    const dt = clamp(rawDt, 0, MAX_FRAME_DT);

    if (state.phase === 'paused') {
      sceneCtrl.update(0, state.kingX, state.kingZ, state.bossActive);
      hud.update(0, null);
      renderer.render(scene, camera);
      return;
    }

    if (state.phase === 'playing') {
      // Between-wave Roguelike Blessing modal pause: freeze combat, keep ?demo=1 auto-pick & gentle ambience alive!
      if (state.blessingPending) {
        input.update(dt, inputContext);
        map.update(dt);
        props.update(dt);
        sceneCtrl.update(dt, state.kingX, state.kingZ, state.bossActive);
        popups.update(dt);
        audio.update(dt);
        hud.update(dt, null);
        renderer.render(scene, camera);
        return;
      }

      state.time += dt;

      // Combo decay timer
      if ((state.comboTimer || 0) > 0) {
        state.comboTimer = Math.max(0, state.comboTimer - dt);
        if (state.comboTimer <= 0) {
          state.combo = 0;
        }
      }

      const bMods = blessings.getMods();

      // 1) Input (floating 1-finger joystick, WASD, or ?demo=1 / ?adbot=1 autopilot)
      const vec = input.update(dt, inputContext);
      king.setMoveInput(vec.dx, vec.dz, false);

      // 2) Waves & Spawning
      waves.update(dt);

      // 3) Citadel Map & Animated Decor Props
      map.update(dt);
      props.update(dt);

      // 4) Towers & Build Pads (archers, catapults, gold mine, oil trap, frost tower, barracks, keep)
      const kingPos = king.getPosition();
      towers.update(dt, kingPos, horde, combatFx, bMods);

      // 5) Royal King (Warhorse mount + Chain Lightning + Frost Whirlwind) & Barracks Knights
      const maxKnights = towers.getMaxKnights();
      king.update(dt, horde, combatFx, maxKnights, bMods);

      // 6) Active Royal Skills (Whirlwind, Rally auras, Fever Meteor Rain, Boss Loot Chests)
      const liveKingPos = king.getPosition();
      skills.update(dt, liveKingPos, horde, combatFx, towers, bMods);

      // 7) Explosive Valley Powder Kegs & Chain Detonations
      kegs.update(dt, liveKingPos, horde, combatFx);

      // 8) Crimson Sea Horde (incl. Bombers, Slow/Burn) & 4-Tier Giant Red Bosses
      const barricade = towers.getBarricade();
      const knights = king.getKnights();
      horde.update(dt, liveKingPos, barricade, knights, combatFx);

      // 9) Arrows, Boulders, Frost Orbs, Meteors, Flame Waves, Chain Lightning, Coins & Particles
      combatFx.update(dt, liveKingPos, horde);

      // Keep live enemyCount synced for HUD & QA telemetry
      state.enemyCount = horde.getActiveCount() + (horde.getBoss() ? 1 : 0);

      // 10) Camera, 2D Popups, Medieval War Drums & Dirty-Checked HUD
      sceneCtrl.update(dt, state.kingX, state.kingZ, state.bossActive);
      popups.update(dt);
      audio.update(dt);
      hud.update(dt, input.getJoystickVisual());
    } else if (state.phase === 'menu') {
      // Live animated 3D citadel showcase behind the menu!
      map.update(dt);
      props.update(dt);
      const idleKingPos = king.getPosition();
      king.setMoveInput(0, 0, false);
      king.update(dt, null, combatFx, 0);
      towers.update(dt, null, horde, combatFx);
      horde.update(dt, null, null, [], combatFx);
      combatFx.update(dt, null, horde);
      popups.update(dt);

      // Keep Keep healthy and red sea populated behind the menu
      state.keepHp = state.keepMaxHp;
      menuShowcaseCooldown -= dt;
      if (menuShowcaseCooldown <= 0) {
        menuShowcaseCooldown = 1.5;
        if (horde.getActiveCount() < 42) {
          waves.seedMenuShowcase(65);
        }
      }
      state.enemyCount = horde.getActiveCount();

      sceneCtrl.update(dt, idleKingPos.x * 0.4, 2.6, false);
      audio.update(dt);
      hud.update(dt, null);
    } else {
      // Victory / Game Over scenic idle
      map.update(dt);
      props.update(dt);
      combatFx.update(dt, null, horde);
      popups.update(dt);
      sceneCtrl.update(dt, state.kingX, state.kingZ, state.bossActive);
      audio.update(dt);
      hud.update(dt, null);
    }

    renderer.render(scene, camera);
  }

  function frameLoop(nowMs) {
    if (disposed) return;
    rafId = window.requestAnimationFrame(frameLoop);

    const ts = Number.isFinite(nowMs) ? nowMs : performance.now();
    if (lastFrameMs <= 0) {
      lastFrameMs = ts;
      stepSimulation(1 / 60);
      frameCount += 1;
      return;
    }

    const rawSec = Math.max(0, (ts - lastFrameMs) / 1000);
    lastFrameMs = ts;

    if (rawSec > 0.0005 && rawSec < 1.0) {
      const instFps = 1 / rawSec;
      smoothedFps = smoothedFps * 0.9 + instFps * 0.1;
      if (typeof sceneCtrl.updatePerformance === 'function') {
        sceneCtrl.updatePerformance(smoothedFps, rawSec);
      }
    }

    stepSimulation(Math.min(rawSec, MAX_FRAME_DT));
    frameCount += 1;
  }

  // ---- Deterministic QA & Debug Handle (window.__THRONE_RUSH__) ----
  function jumpToWave(waveNum = 1) {
    const w = Math.max(1, Math.floor(Number(waveNum) || 1));
    if (state.phase !== 'playing') {
      startRun({ mode: state.mode || selectedMode, wave: w });
      return waves.getWaveInfo();
    }
    hud.hideBlessings?.();
    const info = waves.startWave(w, { clearExisting: true });
    sceneCtrl.setWaveMood?.(w, true);
    state.enemyCount = horde.getActiveCount() + (horde.getBoss() ? 1 : 0);
    hud.update(0, null);
    return info;
  }

  function addCoins(amount = 25) {
    const delta = Math.max(0, Math.floor(Number(amount) || 0));
    if (delta <= 0) return state.coins;
    if (state.phase === 'playing' || state.phase === 'paused') {
      state.coins = (state.coins || 0) + delta;
      state.totalCoinsEarned = (state.totalCoinsEarned || 0) + delta;
      hud.update(0, null);
      return state.coins;
    }
    // On menu/upgrades screen, also credit permanent meta coins so upgrades modal can be tested!
    upgrades.data.coins = (upgrades.data.coins || 0) + delta;
    upgrades.save();
    try {
      telegram.saveMeta(upgrades.data);
    } catch {
      // ignore
    }
    state.coins = (state.coins || 0) + delta;
    hud.updateMenuStats();
    hud.renderUpgrades();
    return upgrades.data.coins;
  }

  function buildPad(padId) {
    if (!padId) return false;
    const res = towers.forceBuild(padId, combatFx);
    if (res && (padId === 'pad_keep_upgrade' || (state.keepLevel || 1) >= 2)) {
      syncKingMountState(true);
    }
    hud.update(0, null);
    return res || false;
  }

  function spawnBoss(waveNum) {
    if (state.phase !== 'playing') {
      startRun({ mode: state.mode || selectedMode, wave: Math.max(2, Number(waveNum) || 2) });
    }
    const targetWave = Math.max(2, Math.floor(Number(waveNum ?? state.wave) || 2));
    const bossObj = waves.spawnBossNow(targetWave);
    state.enemyCount = horde.getActiveCount() + (horde.getBoss() ? 1 : 0);
    hud.update(0, null);
    return bossObj;
  }

  function offerBlessings(count = 3) {
    if (state.phase !== 'playing') {
      startRun({ mode: state.mode || selectedMode, wave: state.wave || 1 });
    }
    const choices = blessings.rollChoices(count);
    hud.update(0, null);
    return choices;
  }

  function pickBlessing(id) {
    return handlePickBlessing(id);
  }

  function setFever(val = 100) {
    const maxFever = FEVER_CFG?.max ?? 100;
    const prev = Number.isFinite(state.fever) ? state.fever : 0;
    const next = clamp(Number(val), 0, maxFever);
    state.fever = next;
    if (prev < maxFever && next >= maxFever) {
      events.emit(EVENTS.FEVER_READY, { fever: next, max: maxFever });
    }
    hud.update(0, null);
    return state.fever;
  }

  function mountKing(mounted = true) {
    const flag = Boolean(mounted);
    state.mounted = flag;
    king.setMounted?.(flag, flag && state.phase === 'playing');
    hud.update(0, null);
    return Boolean(state.mounted);
  }

  function spawnKegs(waveNum) {
    const w = Math.max(1, Math.floor(Number(waveNum ?? state.wave) || 1));
    const spawned = kegs.spawnForWave(w);
    hud.update(0, null);
    return spawned;
  }

  function getStats() {
    const renderInfo = renderer?.info?.render;
    const pixelRatio =
      typeof renderer?.getPixelRatio === 'function'
        ? Number(renderer.getPixelRatio().toFixed(2))
        : 1;
    const perfTier =
      sceneCtrl.perfTier ||
      (hasWindow && window.__TR_PERF__?.tier) ||
      (sceneCtrl.isMobile ? 'mobile' : 'desktop');
    const activeBoss = horde.getBoss();

    return {
      phase: state.phase,
      mode: state.mode,
      wave: state.wave,
      maxWaves: state.maxWaves,
      coins: Math.floor(state.coins || 0),
      totalCoinsEarned: Math.floor(state.totalCoinsEarned || 0),
      score: Math.round(state.score || 0),
      kills: Math.floor(state.kills || 0),
      keepHp: Math.ceil(state.keepHp || 0),
      keepMaxHp: Math.ceil(state.keepMaxHp || 1),
      keepLevel: state.keepLevel || 1,
      kingHp: Math.ceil(state.kingHp || 0),
      kingMaxHp: Math.ceil(state.kingMaxHp || 1),
      kingX: Number((state.kingX || 0).toFixed(2)),
      kingZ: Number((state.kingZ || 0).toFixed(2)),
      mounted: Boolean(state.mounted),
      fever: Number((state.fever || 0).toFixed(1)),
      meteorActive: Boolean(state.meteorActive),
      combo: Math.floor(state.combo || 0),
      peakCombo: Math.floor(peakCombo || 0),
      blessingPending: Boolean(state.blessingPending),
      activeBlessings: Array.isArray(state.activeBlessings) ? state.activeBlessings.slice() : [],
      kegCount: kegs.getActiveKegs().length,
      bossActive: Boolean(state.bossActive || activeBoss),
      bossName: activeBoss?.ruName || activeBoss?.name || state.bossName || '',
      bossHp: Math.ceil(state.bossHp || 0),
      bossMaxHp: Math.ceil(state.bossMaxHp || 1),
      bossesKilled: Math.floor(bossesKilledThisRun || 0),
      enemyCount: horde.getActiveCount() + (activeBoss ? 1 : 0),
      builtCount: towers.getBuiltCount(),
      maxKnights: towers.getMaxKnights(),
      isDemo: input.isDemo(),
      isAdBot: input.isAdBot(),
      isFromHub,
      isTelegram: Boolean(telegram.isTelegram),
      muted: Boolean(state.muted),
      fps: Math.round(smoothedFps),
      calls: Number.isFinite(renderInfo?.calls) ? renderInfo.calls : 0,
      triangles: Number.isFinite(renderInfo?.triangles) ? renderInfo.triangles : 0,
      pixelRatio,
      perfTier,
      frameCount,
      bestScore: upgrades.data?.bestScore ?? state.bestScore ?? 0,
      bestWave: upgrades.data?.bestWave ?? state.bestWave ?? 1,
      bestCombo: upgrades.data?.bestCombo ?? 0,
      totalBossesKilled: upgrades.data?.totalBossesKilled ?? 0,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    if (rafId !== null && hasWindow && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }

    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      try {
        fn();
      } catch {
        // ignore cleanup error
      }
    }

    audio.dispose();
    hud.dispose();
    input.dispose();
    waves.dispose();
    popups.dispose();
    skills.dispose();
    kegs.dispose();
    king.dispose();
    towers.dispose();
    horde.dispose();
    combatFx.dispose();
    props.dispose();
    map.dispose();
    sceneCtrl.dispose();
    telegram.dispose();
    events.clear();
  }

  const modules = {
    scene: sceneCtrl,
    map,
    props,
    input,
    upgrades,
    blessings,
    king,
    towers,
    kegs,
    horde,
    combatFx,
    skills,
    popups,
    waves,
    audio,
    telegram,
    hud,
  };

  const api = {
    state,
    config: CONFIG,
    events,
    THREE,
    start: (mode, wave) => startRun({ mode: mode || selectedMode, wave: wave || 1 }),
    pause: pauseGame,
    resume: resumeGame,
    restart: () => startRun({ mode: state.mode || selectedMode, wave: 1 }),
    goToMenu,
    returnToHub,
    showScreen: (name) => {
      currentScreen = name;
      hud.showScreen(name);
    },
    setMode: (mode) => {
      const m = String(mode || 'player').toLowerCase();
      if (m === 'demo') {
        input.setMode('demo');
        state.demoMode = true;
        state.adBotMode = false;
      } else if (m === 'adbot') {
        selectedMode = 'adbot';
        state.mode = 'adbot';
        state.adBotMode = true;
        state.demoMode = false;
        input.setMode('adbot');
      } else {
        selectedMode = m === 'endless' ? 'endless' : 'campaign';
        state.mode = selectedMode;
        state.adBotMode = false;
        state.demoMode = false;
        input.setMode('player');
      }
      hud.setModeActive(state.mode);
    },
    jumpToWave,
    addCoins,
    buildPad,
    spawnBoss,
    offerBlessings,
    pickBlessing,
    setFever,
    triggerWhirlwind: () => triggerWhirlwindAction(true),
    triggerRally: () => triggerRallyAction(true),
    triggerMeteors: (force = false) => triggerMeteorAction(Boolean(force)),
    mountKing,
    spawnKegs,
    setWaveMood: (waveNum, immediate = true) => sceneCtrl.setWaveMood?.(waveNum, immediate),
    triggerVictory: () => {
      if (state.phase === 'menu') {
        startRun({ mode: selectedMode, wave: state.wave || state.maxWaves || WAVES.length });
      }
      events.emit(EVENTS.GAME_VICTORY, {
        wave: state.wave,
        score: state.score,
        coins: state.coins,
        kills: state.kills,
      });
    },
    triggerGameOver: () => {
      if (state.phase === 'menu') startRun({ mode: selectedMode, wave: state.wave || 1 });
      state.keepHp = 0;
      events.emit(EVENTS.GAME_OVER, { reason: 'debug' });
    },
    step: (dt = 1 / 60) => stepSimulation(dt),
    getStats,
    modules,
    dispose,
  };

  if (hasWindow) {
    window.__THRONE_RUSH__ = api;
  }

  // ---- Initial Mode & Auto-Start Resolution (?demo=1, ?adbot=1, ?wave=N, ?mode=..., ?hub=1) ----
  const autoStartDemo = urlFlags.demo || input.isDemo();
  const autoStartAdBot = !autoStartDemo && (urlFlags.adbot || input.isAdBot());

  if (autoStartDemo) {
    input.setMode('demo');
    selectedMode = urlFlags.mode === 'endless' ? 'endless' : 'campaign';
    startRun({ mode: selectedMode, wave: urlFlags.wave || 1 });
  } else if (autoStartAdBot) {
    input.setMode('adbot');
    selectedMode = 'adbot';
    startRun({ mode: 'adbot', wave: urlFlags.wave || 1 });
  } else {
    selectedMode = urlFlags.mode || 'campaign';
    state.mode = selectedMode;
    hud.setModeActive(selectedMode);
    setupMenuShowcaseScene();
    currentScreen = 'menu';
    hud.updateMenuStats();
    hud.showScreen('menu');
  }

  // Start fixed-capped requestAnimationFrame render loop
  if (!options.manualLoop && hasWindow && typeof window.requestAnimationFrame === 'function') {
    rafId = window.requestAnimationFrame(frameLoop);
  }

  return api;
}

// Safe browser auto-bootstrap (no-op when imported in headless Node syntax/export checks)
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const boot = () => {
    try {
      initGame();
    } catch (err) {
      console.error('[ThroneRush] Bootstrap failed:', err);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
}

export default initGame;
