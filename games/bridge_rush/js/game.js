// Bridge Rush — Core Integrator, Bootstrap, Fixed-Capped rAF Loop & QA Handle
// Owns ONLY js/game.js. Wires all 21 ES modules cleanly with zero uncaught errors.

import * as THREE from '../vendor/three.module.min.js';
import CONFIG, {
  BRIDGE,
  DRIVE_TIERS,
  COLORS,
  WEAPONS,
  WEAPON_ORDER,
  MEME_BUFFS,
  ENEMY_TYPES,
  BOSS_TYPES,
  UPGRADE_DEFS,
} from './config.js';
import { createGameState, resetRunState, MIN_SQUAD, MAX_SQUAD } from './state.js';
import { createEventBus, EVENTS } from './events.js';
import { createScene } from './scene.js';
import { createBridge } from './world/bridge.js';
import { createInput } from './input.js';
import { createSquad } from './entities/squad.js';
import { createWeapons } from './entities/weapons.js';
import { createProjectiles } from './entities/projectiles.js';
import { createGates } from './entities/gates.js';
import { createBarrels } from './entities/barrels.js';
import { createEnemies } from './entities/enemies.js';
import { createBoss } from './entities/boss.js';
import { createLevels } from './levels.js';
import { createVfx } from './vfx.js';
import { createCollision } from './collision.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { createTelegram } from './telegram.js';
import { createUpgrades } from './upgrades.js';
import { createDemoMode } from './demo_mode.js';

const MAX_FRAME_DT = 0.05; // Fixed cap (20fps floor) to prevent tunneling/explosions on tab switch
const COMBO_DURATION = 3.2; // Generous streak window so Drive / Turbo-Drive chains feel electric
const DRIVE_LERP_RATE = 8.5;
const BOSS_KILL_SLOWMO_SCALE = 0.35;
const BOSS_KILL_SLOWMO_SEC = 0.5;
const BARREL_SHATTER_HITSTOP_SEC = 0.03;
const SQUAD_X_SMOOTH_RATE = 28;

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

function queryAll(selector) {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') {
    return [];
  }
  try {
    return Array.from(document.querySelectorAll(selector));
  } catch {
    return [];
  }
}

function parseUrlParams(searchOverride) {
  let search = '';
  if (typeof searchOverride === 'string') {
    search = searchOverride;
  } else if (typeof window !== 'undefined' && window.location && typeof window.location.search === 'string') {
    search = window.location.search;
  }
  if (!search) return { level: null, mode: null, isFromHub: false };

  try {
    const params = new URLSearchParams(search);
    const rawLevel = Number(params.get('level'));
    const level = Number.isFinite(rawLevel) && rawLevel >= 1 ? Math.floor(rawLevel) : null;

    const rawMode = (params.get('mode') || '').trim().toLowerCase();
    let mode = null;
    if (rawMode === 'campaign' || rawMode === 'endless' || rawMode === 'adbot') {
      mode = rawMode;
    }

    const hubRaw = params.get('hub');
    const fromRaw = (params.get('from') || '').trim().toLowerCase();
    const hubTruthy =
      hubRaw !== null &&
      !['0', 'false', 'off', 'no', 'null', 'none'].includes(String(hubRaw).trim().toLowerCase());
    const isFromHub = hubTruthy || fromRaw === 'hub';

    return { level, mode, isFromHub };
  } catch {
    return { level: null, mode: null, isFromHub: false };
  }
}

export function initGame(options = {}) {
  const hasWindow = typeof window !== 'undefined';
  const hasDocument = typeof document !== 'undefined';

  // Ensure optional DOM containers resolve gracefully even if absent
  const gameContainer =
    options.containerEl ||
    byId('game-container') ||
    (hasDocument ? document.body : null);
  const vfxContainer =
    options.vfxContainerEl ||
    byId('vfx-layer') ||
    gameContainer;

  // 1) Core State & Event Bus
  const events = createEventBus();
  const state = createGameState();

  // 2) Telegram Mini App Bridge & Persistent Upgrades Meta Store
  const telegram = createTelegram({ events });
  try {
    telegram.init();
  } catch (err) {
    console.warn('[BridgeRush] telegram.init warning:', err);
  }

  const upgrades = createUpgrades({ telegram, config: CONFIG, events });
  state.coins = Number.isFinite(upgrades.data?.coins) ? upgrades.data.coins : 0;

  // 3) Procedural Web Audio (unlocked safely on first pointerdown/touchstart/keydown)
  const audio = createAudio({ state, events });

  // 4) Three.js Scene & Sunlit Suspension Bridge
  const sceneCtrl = createScene(gameContainer, events);
  const { renderer, scene, camera } = sceneCtrl;

  const bridge = createBridge({ scene, state });

  // 5) Entity Pools & Combat Systems
  const weapons = createWeapons({ config: CONFIG, state, events });
  const squad = createSquad({ scene, state, events, config: CONFIG, weapons });
  const projectiles = createProjectiles({ scene, state });
  const gates = createGates({ scene, state, events, config: CONFIG });
  const barrels = createBarrels({ scene, state, events, weapons, config: CONFIG });
  const enemies = createEnemies({ scene, state, events, config: CONFIG });
  const boss = createBoss({ scene, state, events, config: CONFIG });

  const levels = createLevels({
    state,
    events,
    gates,
    barrels,
    enemies,
    boss,
    config: CONFIG,
  });

  const vfx = createVfx({
    scene,
    camera,
    events,
    containerEl: vfxContainer,
    state,
  });

  const collision = createCollision({
    state,
    events,
    squad,
    projectiles,
    gates,
    barrels,
    enemies,
    boss,
  });

  // 6) Input & Demo / Ad-Bot Autopilot
  const input = createInput({
    domElement: gameContainer,
    state,
    config: CONFIG,
  });

  const demoMode = createDemoMode({
    state,
    gates,
    barrels,
    enemies,
    boss,
    config: CONFIG,
  });

  // 7) HUD & Screens
  const hud = createHud({
    state,
    events,
    upgrades,
    telegram,
  });

  // ---- Runtime Lifecycle Tracking ----
  const urlFlags = parseUrlParams(options.search);
  const isFromHub = Boolean(options.fromHub || urlFlags.isFromHub);

  let selectedMode = 'campaign';
  let currentScreen = 'menu';
  let runFinalized = false;
  let coinsBankedThisRun = 0;
  let slowMoTimer = 0;
  let slowMoScale = BOSS_KILL_SLOWMO_SCALE;
  let currentDriveSpeedMult = 1.0;
  let currentDriveFireRateMult = 1.0;
  let lastThemedLevel = 1;
  let disposed = false;
  let rafId = null;
  let lastFrameMs = 0;
  let smoothedFps = 60;
  let frameCount = 0;
  let audioUnlocked = false;
  const cleanups = [];

  // Reusable context passed to input.update each frame (zero per-frame allocations)
  const inputContext = {
    gates,
    barrels,
    enemies,
    boss,
    demoMode,
  };

  function syncThemeToLevel(levelNum) {
    const lvl = Math.max(1, Math.floor(Number(levelNum) || 1));
    lastThemedLevel = lvl;
    try {
      sceneCtrl.setTheme?.(lvl);
    } catch {
      // ignore optional theme error
    }
    try {
      bridge.setTheme?.(lvl);
    } catch {
      // ignore optional theme error
    }
  }

  function bankUnbankedCoins() {
    const currentRunCoins = Math.max(0, Math.floor(Number(state.runCoins) || 0));
    const delta = currentRunCoins - coinsBankedThisRun;
    if (delta > 0) {
      upgrades.addCoins(delta);
      coinsBankedThisRun = currentRunCoins;
    }
    if (Number.isFinite(upgrades.data?.coins)) {
      state.coins = upgrades.data.coins;
    }
  }

  function resolveDriveTier(comboValue) {
    const c = Number.isFinite(comboValue) ? comboValue : 0;
    const tiers = Array.isArray(DRIVE_TIERS) ? DRIVE_TIERS : [];
    for (let i = tiers.length - 1; i >= 0; i -= 1) {
      const tier = tiers[i];
      if (tier && c >= (tier.combo || 0)) {
        return { level: i + 1, tier };
      }
    }
    return { level: 0, tier: null };
  }

  function syncDriveFromCombo() {
    const { level: targetLevel, tier } = resolveDriveTier(state.combo);
    const prevLevel = Number.isFinite(state.driveLevel) ? Math.floor(state.driveLevel) : 0;
    if (targetLevel === prevLevel) return prevLevel;

    state.driveLevel = targetLevel;

    if (targetLevel > prevLevel) {
      events.emit(EVENTS.DRIVE_UP, {
        level: targetLevel,
        driveLevel: targetLevel,
        prevLevel,
        id: tier?.id || (targetLevel >= 2 ? 'turbo' : 'drive'),
        label: tier?.label || (targetLevel >= 2 ? 'ТУРБО-ДРАЙВ!' : 'ДРАЙВ!'),
        speedMult: tier?.speedMult || 1,
        fireRateMult: tier?.fireRateMult || 1,
        combo: state.combo || 0,
        tier,
      });
      telegram.haptic(targetLevel >= 2 ? 'heavy' : 'medium');
    } else {
      events.emit('drive:down', {
        level: targetLevel,
        driveLevel: targetLevel,
        prevLevel,
      });
    }

    return targetLevel;
  }

  function applyDriveMultipliers(simDt) {
    const tiers = Array.isArray(DRIVE_TIERS) ? DRIVE_TIERS : [];
    const lvl = Number.isFinite(state.driveLevel) ? clamp(Math.floor(state.driveLevel), 0, tiers.length) : 0;
    const activeTier = lvl > 0 ? tiers[lvl - 1] : null;
    const targetSpeedMult = activeTier && Number.isFinite(activeTier.speedMult) ? activeTier.speedMult : 1.0;
    const targetFireRateMult = activeTier && Number.isFinite(activeTier.fireRateMult) ? activeTier.fireRateMult : 1.0;

    const alpha = simDt > 0 ? 1 - Math.exp(-DRIVE_LERP_RATE * simDt) : 1;

    currentDriveSpeedMult += (targetSpeedMult - currentDriveSpeedMult) * alpha;
    if (Math.abs(targetSpeedMult - currentDriveSpeedMult) < 0.0005) {
      currentDriveSpeedMult = targetSpeedMult;
    }

    const baseSpeed =
      typeof levels.getBaseSpeed === 'function'
        ? levels.getBaseSpeed()
        : (Number.isFinite(state.baseSpeed) ? state.baseSpeed : BRIDGE.baseSpeed);
    state.speed = baseSpeed * currentDriveSpeedMult;

    const nextDriveFr = currentDriveFireRateMult + (targetFireRateMult - currentDriveFireRateMult) * alpha;
    const snappedDriveFr = Math.abs(targetFireRateMult - nextDriveFr) < 0.0005 ? targetFireRateMult : nextDriveFr;
    if (Math.abs(snappedDriveFr - currentDriveFireRateMult) > 1e-5 && currentDriveFireRateMult > 0) {
      const baseFr = Number.isFinite(state.fireRateMult) ? state.fireRateMult : 1.0;
      state.fireRateMult = Math.max(0.2, (baseFr / currentDriveFireRateMult) * snappedDriveFr);
      currentDriveFireRateMult = snappedDriveFr;
    }
  }

  function previewUpgradedSquadOnMenu() {
    const bonuses = upgrades.getBonuses();
    state.coins = Number.isFinite(upgrades.data?.coins) ? upgrades.data.coins : state.coins;
    state.weaponId = bonuses.startWeapon || 'pistol';
    state.squadCount = clamp(bonuses.startSquad || 1, MIN_SQUAD, MAX_SQUAD);
    state.peakSquad = state.squadCount;
    state.squadX = 0;
    state.hasTank = false;
    state.hasDrone = false;
    state.giantBulletsTimer = 0;
    state.frenzyTimer = 0;
    state.driveLevel = 0;
    state.bossActive = false;
    currentDriveSpeedMult = 1.0;
    currentDriveFireRateMult = 1.0;
    squad.setCount(state.squadCount);
  }

  function unlockAudioAndResumeMusic() {
    audio.unlock();
    audioUnlocked = true;
    if (state.phase === 'playing' && !state.muted) {
      audio.startMusic();
    }
  }

  function playUiClick() {
    unlockAudioAndResumeMusic();
    audio.play('click');
    telegram.haptic('selection');
  }

  function setMenuMode(mode, { syncDemo = true } = {}) {
    const normalized = mode === 'endless' || mode === 'adbot' ? mode : 'campaign';
    selectedMode = normalized;
    state.mode = normalized;
    state.adBotMode = normalized === 'adbot';
    input.setAdBotMode(normalized === 'adbot');

    if (syncDemo) {
      if (normalized === 'adbot') {
        demoMode.setMode('adbot');
      } else if (demoMode.getMode() === 'adbot') {
        demoMode.setMode('off');
      }
    }

    hud.setModeActive(normalized);
  }

  function clearAllWorldEntities() {
    projectiles.reset();
    gates.reset();
    barrels.reset();
    enemies.reset();
    boss.reset();
    collision.reset();
    vfx.reset();
    weapons.reset();
    sceneCtrl.reset();
  }

  function startRun({ mode = selectedMode, level = 1 } = {}) {
    const runMode = mode === 'endless' || mode === 'adbot' ? mode : 'campaign';
    const targetLevel = runMode === 'endless' ? 1 : Math.max(1, Math.floor(Number(level) || 1));

    selectedMode = runMode;
    runFinalized = false;
    coinsBankedThisRun = 0;
    slowMoTimer = 0;
    slowMoScale = BOSS_KILL_SLOWMO_SCALE;
    currentDriveSpeedMult = 1.0;
    currentDriveFireRateMult = 1.0;

    const bonuses = upgrades.getBonuses();
    resetRunState(state, {
      ...bonuses,
      coins: Number.isFinite(upgrades.data?.coins) ? upgrades.data.coins : bonuses.coins,
      mode: runMode,
      phase: 'playing',
      level: targetLevel,
      adBotMode: runMode === 'adbot' || demoMode.getMode() === 'adbot',
    });

    clearAllWorldEntities();
    bridge.reset();
    syncThemeToLevel(targetLevel);

    input.reset();
    input.setAdBotMode(state.adBotMode);
    demoMode.reset();

    squad.reset();
    squad.setCount(state.squadCount);

    levels.reset();
    levels.startLevel(targetLevel);

    currentScreen = 'hud';
    hud.reset();
    hud.showScreen('hud');

    events.emit(EVENTS.GAME_START, {
      mode: state.mode,
      level: state.level,
      squadCount: state.squadCount,
      weaponId: state.weaponId,
    });

    if (audioUnlocked && !state.muted) {
      audio.startMusic();
    }
  }

  function finishRun(isVictory) {
    if (runFinalized) return;
    runFinalized = true;
    slowMoTimer = 0;
    slowMoScale = BOSS_KILL_SLOWMO_SCALE;
    state.driveLevel = 0;
    currentDriveSpeedMult = 1.0;
    currentDriveFireRateMult = 1.0;

    const won = Boolean(isVictory);
    state.phase = won ? 'victory' : 'gameover';
    if (!won) {
      state.squadCount = 0;
    }

    bankUnbankedCoins();
    upgrades.recordRun({
      score: Math.max(0, Math.round(state.score || 0)),
      level: Math.max(1, Math.floor(state.level || 1)),
      kills: Math.max(0, Math.floor(state.kills || 0)),
    });

    if (won) {
      vfx.confetti(state.squadX, 2.4, -3.5, 90);
      telegram.haptic('success');
    }

    currentScreen = 'result';
    hud.showResult(won);
  }

  function pauseGame() {
    if (state.phase !== 'playing') return;
    state.phase = 'paused';
    currentScreen = 'pause';
    hud.showScreen('pause');
  }

  function resumeGame() {
    if (state.phase !== 'paused') return;
    state.phase = 'playing';
    currentScreen = 'hud';
    lastFrameMs = 0;
    hud.showScreen('hud');
    if (audioUnlocked && !state.muted) {
      audio.startMusic();
    }
  }

  function goToMenu() {
    if (!runFinalized && state.runCoins > coinsBankedThisRun) {
      bankUnbankedCoins();
    }
    runFinalized = false;
    slowMoTimer = 0;
    slowMoScale = BOSS_KILL_SLOWMO_SCALE;
    currentDriveSpeedMult = 1.0;
    currentDriveFireRateMult = 1.0;
    state.phase = 'menu';
    state.progress = 0;
    state.bossActive = false;
    state.bossHp = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.driveLevel = 0;
    state.speed = BRIDGE.baseSpeed;
    state.mode = selectedMode;
    state.adBotMode = selectedMode === 'adbot';

    clearAllWorldEntities();
    levels.reset();
    input.reset();
    bridge.reset();
    syncThemeToLevel(1);
    previewUpgradedSquadOnMenu();

    currentScreen = 'menu';
    hud.updateMenuStats();
    hud.showScreen('menu');
  }

  function openScreenModal(name) {
    currentScreen = name;
    hud.showScreen(name);
  }

  function returnToHub() {
    if (!runFinalized && state.runCoins > coinsBankedThisRun) {
      bankUnbankedCoins();
    }
    try {
      upgrades.save();
    } catch {
      // ignore storage save errors before redirect
    }
    if (hasWindow && window.location) {
      window.location.href = '../../index.html';
    }
  }

  function handleTelegramBack() {
    if (state.phase === 'menu' && (currentScreen === 'shop' || currentScreen === 'leaders')) {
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

  // ---- EventBus Gameplay Wiring (Zero Double-Counting!) ----
  function bindEvent(eventName, handler) {
    const unsub = events.on(eventName, handler);
    if (typeof unsub === 'function') {
      cleanups.push(unsub);
    }
  }

  // enemies.js emits enemy:kill WITHOUT mutating state.kills/score/coins/combo,
  // so game.js owns enemy kill scoring, combo, and Drive Overdrive progression cleanly in one place.
  bindEvent(EVENTS.ENEMY_KILL, (payload) => {
    if (state.phase !== 'playing') return;

    state.kills = (state.kills || 0) + 1;
    state.combo = (state.combo || 0) + 1;
    state.comboTimer = COMBO_DURATION;
    syncDriveFromCombo();

    const comboMult = 1 + Math.min(2.0, Math.floor(state.combo / 5) * 0.15);
    const baseScore = Number.isFinite(payload?.score) ? payload.score : 15;
    state.score = (state.score || 0) + Math.round(baseScore * comboMult);

    const coinMult = Number.isFinite(state.coinMult) ? state.coinMult : 1;
    const baseCoins = Number.isFinite(payload?.coins) ? payload.coins : 2;
    const gainedCoins = Math.max(0, Math.round(baseCoins * coinMult));
    if (gainedCoins > 0) {
      state.runCoins = (state.runCoins || 0) + gainedCoins;
      state.coins = (state.coins || 0) + gainedCoins;
    }
  });

  // barrels.js already updates state.runCoins/coins/score (coinsApplied: true).
  // Bump combo/Drive and trigger crisp 0.03s hit-stop punch on barrel shatter.
  bindEvent(EVENTS.BARREL_BREAK, (payload) => {
    if (state.phase !== 'playing') return;

    state.combo = (state.combo || 0) + 2;
    state.comboTimer = Math.max(state.comboTimer || 0, COMBO_DURATION + 0.35);
    syncDriveFromCombo();

    const hs = Number(payload?.hitStop);
    sceneCtrl.triggerHitStop(Number.isFinite(hs) && hs > 0 ? hs : BARREL_SHATTER_HITSTOP_SEC);

    if (payload && !payload.coinsApplied) {
      const gainedCoins = Math.max(0, Math.round(Number(payload.coins) || 0));
      if (gainedCoins > 0) {
        state.runCoins = (state.runCoins || 0) + gainedCoins;
        state.coins = (state.coins || 0) + gainedCoins;
      }
    }
  });

  // Boss Rage Phase escort summon -> spawns live runner wave on the bridge!
  bindEvent(EVENTS.BOSS_SUMMON, (payload) => {
    if (state.phase !== 'playing') return;
    if (payload && typeof enemies.spawnWave === 'function') {
      enemies.spawnWave(payload);
    }
  });

  // boss.js already updates state.kills/score/runCoins/coins on boss:kill.
  // Trigger dramatic 0.35x brief slow-mo (0.5s) & combo/Drive surge here.
  bindEvent(EVENTS.BOSS_KILL, (payload) => {
    if (state.phase !== 'playing') return;

    state.combo = (state.combo || 0) + 10;
    state.comboTimer = Math.max(state.comboTimer || 0, COMBO_DURATION + 0.8);
    syncDriveFromCombo();

    if (payload?.slowMo !== false) {
      const dur = Number(payload?.slowMoDuration);
      const scale = Number(payload?.slowMoScale);
      slowMoScale = Number.isFinite(scale) && scale > 0.1 && scale < 1 ? scale : BOSS_KILL_SLOWMO_SCALE;
      slowMoTimer = Number.isFinite(dur) && dur > 0 ? Math.min(dur, 1.0) : BOSS_KILL_SLOWMO_SEC;
    }
  });

  bindEvent(EVENTS.SQUAD_CHANGE, () => {
    if (Number.isFinite(state.squadCount) && state.squadCount > (state.peakSquad || 0)) {
      state.peakSquad = state.squadCount;
    }
  });

  bindEvent(EVENTS.LEVEL_COMPLETE, () => {
    if (state.mode === 'endless') return;
    if (state.phase !== 'playing' || runFinalized) return;
    finishRun(true);
  });

  bindEvent(EVENTS.GAME_OVER, () => {
    if (state.phase === 'menu' || state.phase === 'victory' || runFinalized) return;
    finishRun(false);
  });

  bindEvent('shop:buy', () => {
    if (audioUnlocked) {
      audio.play('buy');
    }
    if (state.phase === 'menu') {
      previewUpgradedSquadOnMenu();
    }
  });

  bindEvent('telegram:cloudLoad', () => {
    if (state.phase === 'menu') {
      previewUpgradedSquadOnMenu();
    }
  });

  // ---- DOM Button Bindings (100% Defensive — Zero Errors if Optional Hooks Absent) ----
  function onEl(el, eventName, handler, opts) {
    if (!el || typeof el.addEventListener !== 'function') return;
    el.addEventListener(eventName, handler, opts);
    cleanups.push(() => el.removeEventListener(eventName, handler, opts));
  }

  // First-gesture audio unlock (required by mobile WebView & browser autoplay policies)
  if (hasWindow && typeof window.addEventListener === 'function') {
    const onFirstGesture = () => {
      unlockAudioAndResumeMusic();
    };
    onEl(window, 'pointerdown', onFirstGesture, { passive: true });
    onEl(window, 'touchstart', onFirstGesture, { passive: true });
    onEl(window, 'keydown', onFirstGesture, { passive: true });
  }

  // Mode selector pills on Menu
  const modePills = queryAll('.mode-pill[data-mode]');
  for (let i = 0; i < modePills.length; i += 1) {
    const pill = modePills[i];
    onEl(pill, 'click', () => {
      playUiClick();
      const mode = pill.getAttribute ? pill.getAttribute('data-mode') : pill.dataset?.mode;
      if (mode) {
        setMenuMode(mode, { syncDemo: true });
      }
    });
  }

  // Primary Menu buttons
  onEl(byId('btn-play'), 'click', () => {
    playUiClick();
    startRun({ mode: selectedMode, level: 1 });
  });

  onEl(byId('btn-shop'), 'click', () => {
    playUiClick();
    openScreenModal('shop');
  });

  onEl(byId('btn-leaders'), 'click', () => {
    playUiClick();
    openScreenModal('leaders');
  });

  // Shop modal close (button + backdrop click)
  onEl(byId('btn-shop-close'), 'click', () => {
    playUiClick();
    currentScreen = 'menu';
    hud.showScreen('menu');
  });

  const screenShop = byId('screen-shop');
  onEl(screenShop, 'click', (e) => {
    if (e.target === screenShop) {
      playUiClick();
      currentScreen = 'menu';
      hud.showScreen('menu');
    }
  });

  // Leaders modal close (button + backdrop click)
  onEl(byId('btn-leaders-close'), 'click', () => {
    playUiClick();
    currentScreen = 'menu';
    hud.showScreen('menu');
  });

  const screenLeaders = byId('screen-leaders');
  onEl(screenLeaders, 'click', (e) => {
    if (e.target === screenLeaders) {
      playUiClick();
      currentScreen = 'menu';
      hud.showScreen('menu');
    }
  });

  // In-game HUD buttons
  onEl(byId('btn-mute'), 'click', () => {
    audioUnlocked = true;
    audio.unlock();
    const muted = audio.toggleMute();
    state.muted = Boolean(muted);
    hud.setMutedUI(state.muted);
    telegram.haptic('selection');
    if (!state.muted && state.phase === 'playing') {
      audio.startMusic();
    }
  });

  onEl(byId('btn-pause'), 'click', () => {
    playUiClick();
    pauseGame();
  });

  // Pause modal buttons
  onEl(byId('btn-resume'), 'click', () => {
    playUiClick();
    resumeGame();
  });

  onEl(byId('btn-restart'), 'click', () => {
    playUiClick();
    startRun({
      mode: state.mode,
      level: state.mode === 'endless' ? 1 : state.level,
    });
  });

  onEl(byId('btn-to-menu'), 'click', () => {
    playUiClick();
    goToMenu();
  });

  // Hub round-trip return buttons (?hub=1 / ?from=hub) + Telegram native BackButton
  const btnHubBack = byId('btn-hub-back');
  const btnPauseHub = byId('btn-pause-hub');
  if (isFromHub) {
    btnHubBack?.classList?.remove('hidden');
    btnPauseHub?.classList?.remove('hidden');
    onEl(btnHubBack, 'click', () => {
      playUiClick();
      returnToHub();
    });
    onEl(btnPauseHub, 'click', () => {
      playUiClick();
      returnToHub();
    });
    try {
      telegram.setupBackButton?.(handleTelegramBack);
    } catch {
      // ignore BackButton errors on unsupported runtimes
    }
  } else {
    try {
      telegram.hideBackButton?.();
    } catch {
      // ignore BackButton errors on unsupported runtimes
    }
  }

  // Result modal buttons
  onEl(byId('btn-next'), 'click', () => {
    playUiClick();
    const nextLevel = Math.max(1, Math.floor(state.level || 1)) + 1;
    startRun({ mode: state.mode, level: nextLevel });
  });

  onEl(byId('btn-retry'), 'click', () => {
    playUiClick();
    startRun({
      mode: state.mode,
      level: state.mode === 'endless' ? 1 : Math.max(1, Math.floor(state.level || 1)),
    });
  });

  onEl(byId('btn-share'), 'click', () => {
    playUiClick();
    telegram.shareScore(
      Math.max(0, Math.round(state.score || 0)),
      Math.max(1, Math.floor(state.level || 1))
    );
  });

  onEl(byId('btn-result-menu'), 'click', () => {
    playUiClick();
    goToMenu();
  });

  // Desktop Escape / P pause shortcut
  if (hasWindow) {
    onEl(window, 'keydown', (e) => {
      if (e.repeat) return;
      const code = e.code || '';
      if (code === 'Escape' || code === 'KeyP') {
        if (state.phase === 'playing') {
          pauseGame();
        } else if (state.phase === 'paused') {
          resumeGame();
        } else if (state.phase === 'menu' && (currentScreen === 'shop' || currentScreen === 'leaders')) {
          currentScreen = 'menu';
          hud.showScreen('menu');
        }
      }
    });
  }

  // ---- Fixed-Capped Simulation Step & Main Render Loop ----
  function stepSimulation(rawDt) {
    const dt = clamp(rawDt, 0, MAX_FRAME_DT);

    // Always advance kinetic camera banking, FOV drive warp, trauma shake, warm flash, and hit-stop with rawDt
    sceneCtrl.update(dt, state.squadX, state.bossActive, state.squadCount, state);

    if (state.phase === 'paused') {
      hud.update(0);
      renderer.render(scene, camera);
      return;
    }

    if (state.phase === 'playing') {
      // Crisp hit-stop freeze on barrel shatters & boss detonations while keeping shake/VFX alive
      if (sceneCtrl.isHitStopped()) {
        vfx.update(dt * 0.25);
        hud.update(dt);
        renderer.render(scene, camera);
        return;
      }

      // Apply boss-kill dramatic 0.35x slow-mo if active
      let simDt = dt;
      if (slowMoTimer > 0) {
        slowMoTimer = Math.max(0, slowMoTimer - dt);
        simDt = dt * slowMoScale;
      }

      // 1) Core run, buff, combo & Drive Overdrive timers
      state.time += simDt;
      if (state.giantBulletsTimer > 0) {
        state.giantBulletsTimer = Math.max(0, state.giantBulletsTimer - simDt);
      }
      if (state.frenzyTimer > 0) {
        state.frenzyTimer = Math.max(0, state.frenzyTimer - simDt);
      }
      if (state.comboTimer > 0) {
        state.comboTimer = Math.max(0, state.comboTimer - simDt);
        if (state.comboTimer <= 0) {
          state.combo = 0;
        }
      }
      syncDriveFromCombo();

      // 2) Demo / Ad-Bot autopilot + responsive 1-finger/keyboard steering
      demoMode.update(simDt);
      const targetX = input.update(simDt, inputContext);
      const clampX = BRIDGE.clampX ?? 4.0;
      const steerAlpha = 1 - Math.exp(-SQUAD_X_SMOOTH_RATE * simDt);
      state.squadX = clamp(
        state.squadX + (targetX - state.squadX) * steerAlpha,
        -clampX,
        clampX
      );

      // 3) Level director, Drive speed/fire-rate modulation & dynamic Endless theme transitions
      levels.update(simDt);
      applyDriveMultipliers(simDt);
      if (state.level !== lastThemedLevel) {
        syncThemeToLevel(state.level);
      }

      // 4) World & Squad update
      bridge.update(simDt);
      squad.update(simDt);

      // 5) Auto-fire volley generation & pooled projectile spawning
      if (state.squadCount > 0) {
        const fireOrigins = squad.getFireOrigins();
        const origins = fireOrigins && fireOrigins.length > 0
          ? fireOrigins
          : squad.getUnitPositions();
        const shots = weapons.getFiringPattern(origins, simDt);
        if (shots && shots.length > 0) {
          for (let i = 0; i < shots.length; i += 1) {
            projectiles.spawn(shots[i]);
          }
        }
      }

      // 6) Advance projectiles, gates, barrels, enemies, boss
      projectiles.update(simDt);
      gates.update(simDt);
      barrels.update(simDt);
      enemies.update(simDt);
      boss.update(simDt);

      // 7) Fast O(N) collision detection & resolution
      collision.update(simDt);

      if (state.squadCount > state.peakSquad) {
        state.peakSquad = state.squadCount;
      }

      // 8) 3D VFX + 2D projected popups + HUD
      vfx.update(simDt);
      hud.update(dt);
    } else {
      // Live sunlit animated 3D bridge behind Menu / Victory / Game Over!
      bridge.update(dt);
      squad.update(dt);
      projectiles.update(dt);
      boss.update(dt);
      vfx.update(dt);
      hud.update(dt);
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

  // ---- Deterministic Debug & QA Handle (window.__BRIDGE_RUSH__) ----
  function jumpToLevel(levelNum = 1, opts = {}) {
    const lvl = Math.max(1, Math.floor(Number(levelNum) || 1));
    const keepSquad = Boolean(opts?.keepSquad);
    const prevSquad = state.squadCount;
    const prevWeapon = state.weaponId;
    const mode = opts?.mode || (state.mode === 'endless' ? 'endless' : 'campaign');

    startRun({ mode, level: lvl });

    if (keepSquad && prevSquad > 0) {
      const clamped = clamp(prevSquad, MIN_SQUAD, MAX_SQUAD);
      state.squadCount = clamped;
      state.peakSquad = Math.max(state.peakSquad, clamped);
      squad.setCount(clamped);
    }
    if (keepSquad && prevWeapon && WEAPONS[prevWeapon]) {
      state.weaponId = prevWeapon;
    }
    hud.update(0);
    return levels.getLevelInfo();
  }

  function triggerBoss(levelNum, opts = {}) {
    const lvl = Math.max(1, Math.floor(Number(levelNum ?? state.level) || 1));

    if (state.phase !== 'playing') {
      startRun({ mode: state.mode || selectedMode, level: lvl });
    } else if (lvl !== state.level) {
      state.level = lvl;
      syncThemeToLevel(lvl);
    }

    // Clear mid-bridge clutter so boss arena reads cleanly
    gates.reset();
    barrels.reset();
    enemies.reset();

    let spawned;
    if (opts && (Number.isFinite(opts.hp) || Number.isFinite(opts.spawnZ) || Number.isFinite(opts.arenaZ))) {
      state.progress = 1;
      spawned = boss.spawnBoss(lvl, opts);
    } else {
      spawned = levels.triggerBossNow();
      if (!spawned) {
        state.progress = 1;
        spawned = boss.spawnBoss(lvl, opts);
      }
    }

    hud.update(0);
    return spawned;
  }

  function setWeapon(weaponId) {
    const id = typeof weaponId === 'string' ? weaponId.trim() : '';
    const def = WEAPONS[id];
    if (!def) {
      return { ok: false, weaponId: state.weaponId, available: WEAPON_ORDER.slice() };
    }
    state.weaponId = id;
    events.emit(EVENTS.WEAPON_PICKUP, {
      weaponId: id,
      id,
      name: def.ruName || def.name,
      ruName: def.ruName || def.name,
      tier: def.tier,
      color: def.color,
      x: state.squadX,
      y: 1.5,
      z: 0,
    });
    hud.update(0);
    return { ok: true, weaponId: id, weapon: def };
  }

  function setSquad(count) {
    const raw = Math.round(Number(count));
    if (!Number.isFinite(raw)) return state.squadCount;
    const clamped = clamp(raw, 0, MAX_SQUAD);
    state.squadCount = clamped;
    if (clamped > state.peakSquad) {
      state.peakSquad = clamped;
    }
    squad.setCount(clamped);
    events.emit(EVENTS.SQUAD_CHANGE, {
      count: clamped,
      delta: 0,
      source: 'debug',
      x: state.squadX,
      y: 1.2,
      z: 0,
    });
    if (clamped <= 0 && state.phase === 'playing') {
      events.emit(EVENTS.GAME_OVER, { reason: 'debug_zero_squad' });
    }
    hud.update(0);
    return state.squadCount;
  }

  function triggerBuff(buffId) {
    const def = MEME_BUFFS[buffId];
    if (!def) return false;

    if (buffId === 'giant_bullets') {
      state.giantBulletsTimer = Math.max(state.giantBulletsTimer || 0, def.duration || 10);
    } else if (buffId === 'frenzy_x3') {
      state.frenzyTimer = Math.max(state.frenzyTimer || 0, def.duration || 8);
    } else if (buffId === 'mini_tank') {
      state.hasTank = true;
    } else if (buffId === 'battle_drone') {
      state.hasDrone = true;
    }

    events.emit(EVENTS.BUFF_TRIGGER, {
      buffId,
      id: buffId,
      type: buffId,
      name: def.ruName || def.name,
      ruName: def.ruName || def.name,
      duration: def.duration || 0,
      color: def.color,
      x: state.squadX,
      y: 1.6,
      z: 0,
    });
    hud.update(0);
    return true;
  }

  function setCombo(comboValue) {
    const val = Math.max(0, Math.floor(Number(comboValue) || 0));
    state.combo = val;
    state.comboTimer = val > 0 ? COMBO_DURATION : 0;
    syncDriveFromCombo();
    applyDriveMultipliers(0);
    hud.update(0);
    return { combo: state.combo, driveLevel: state.driveLevel };
  }

  function getStats() {
    const activeBoss = boss.getActive();
    const renderInfo = renderer?.info?.render;
    const pixelRatio =
      typeof renderer?.getPixelRatio === 'function'
        ? Number(renderer.getPixelRatio().toFixed(2))
        : 1;
    const perfTier =
      sceneCtrl.perfTier ||
      (hasWindow && window.__BR_PERF__?.tier) ||
      (sceneCtrl.isMobile ? 'mobile' : 'desktop');

    return {
      phase: state.phase,
      mode: state.mode,
      level: state.level,
      progress: Number((state.progress || 0).toFixed(4)),
      score: Math.round(state.score || 0),
      coins: Math.floor(state.coins || 0),
      runCoins: Math.floor(state.runCoins || 0),
      kills: Math.floor(state.kills || 0),
      squadCount: Math.floor(state.squadCount || 0),
      peakSquad: Math.floor(state.peakSquad || 1),
      squadX: Number((state.squadX || 0).toFixed(3)),
      weaponId: state.weaponId,
      damageMult: Number((state.damageMult || 1).toFixed(3)),
      fireRateMult: Number((state.fireRateMult || 1).toFixed(3)),
      coinMult: Number((state.coinMult || 1).toFixed(3)),
      combo: state.combo || 0,
      driveLevel: Math.floor(state.driveLevel || 0),
      giantBulletsTimer: Number((state.giantBulletsTimer || 0).toFixed(2)),
      frenzyTimer: Number((state.frenzyTimer || 0).toFixed(2)),
      hasTank: Boolean(state.hasTank),
      hasDrone: Boolean(state.hasDrone),
      bossActive: Boolean(state.bossActive),
      bossHp: Math.ceil(state.bossHp || 0),
      bossMaxHp: Math.ceil(state.bossMaxHp || 1),
      bossName: activeBoss?.ruName || state.bossName || '',
      bossRage: Boolean(state.bossRage),
      time: Number((state.time || 0).toFixed(2)),
      speed: Number((state.speed || BRIDGE.baseSpeed).toFixed(2)),
      muted: Boolean(state.muted),
      adBotMode: Boolean(state.adBotMode),
      demoMode: demoMode.getMode(),
      activeProjectiles: projectiles.getActive().length,
      activeGates: gates.getActive().length,
      activeBarrels: barrels.getActive().length,
      activeEnemies: enemies.getActive().length,
      fps: Math.round(smoothedFps),
      calls: Number.isFinite(renderInfo?.calls) ? renderInfo.calls : 0,
      triangles: Number.isFinite(renderInfo?.triangles) ? renderInfo.triangles : 0,
      pixelRatio,
      perfTier,
      frameCount,
      isTelegram: Boolean(telegram.isTelegram),
      isFromHub,
      bestScore: upgrades.data?.bestScore ?? 0,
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

    audio.stopMusic();
    audio.dispose();
    hud.dispose();
    input.dispose();
    collision.dispose();
    levels.dispose();
    vfx.dispose();
    boss.dispose();
    enemies.dispose();
    barrels.dispose();
    gates.dispose();
    projectiles.dispose();
    squad.dispose();
    weapons.dispose();
    bridge.dispose();
    sceneCtrl.dispose();
    telegram.dispose();
    events.clear();
  }

  // Merge cleanly onto window.__BRIDGE_RUSH__ (preserving demo_mode.js helpers without clobbering)
  const api = {
    state,
    config: CONFIG,
    events,
    THREE,
    start: (mode, level) => startRun({ mode: mode || selectedMode, level: level || 1 }),
    pause: pauseGame,
    resume: resumeGame,
    goToMenu,
    returnToHub,
    isFromHub,
    showScreen: (name) => openScreenModal(name),
    setMode: (mode) => setMenuMode(mode, { syncDemo: true }),
    jumpToLevel,
    triggerBoss,
    setWeapon,
    setSquad,
    setCombo,
    triggerBuff,
    triggerVictory: () => {
      if (state.phase === 'menu') {
        startRun({ mode: selectedMode, level: state.level || 1 });
      }
      runFinalized = false;
      finishRun(true);
    },
    triggerGameOver: () => {
      if (state.phase === 'menu') {
        startRun({ mode: selectedMode, level: state.level || 1 });
      }
      runFinalized = false;
      finishRun(false);
    },
    addCoins: (amount) => {
      const added = upgrades.addCoins(amount);
      state.coins = upgrades.data.coins;
      hud.updateMenuStats();
      return added;
    },
    step: (dt = 1 / 60) => stepSimulation(dt),
    getStats,
    demo: demoMode,
    setDemoMode: (m) => {
      const res = demoMode.setMode(m);
      input.setAdBotMode(res === 'adbot' || state.adBotMode);
      return res;
    },
    getDemoMode: () => demoMode.getMode(),
    toggleDemo: () => {
      const res = demoMode.toggleDemo();
      input.setAdBotMode(res === 'adbot' || state.adBotMode);
      return res;
    },
    toggleAdBot: () => {
      const res = demoMode.toggleAdBot();
      input.setAdBotMode(res === 'adbot' || state.adBotMode);
      return res;
    },
    modules: {
      scene: sceneCtrl,
      bridge,
      input,
      squad,
      weapons,
      projectiles,
      gates,
      barrels,
      enemies,
      boss,
      levels,
      vfx,
      collision,
      audio,
      hud,
      telegram,
      upgrades,
      demoMode,
    },
    dispose,
  };

  if (hasWindow) {
    const existing =
      window.__BRIDGE_RUSH__ && typeof window.__BRIDGE_RUSH__ === 'object'
        ? window.__BRIDGE_RUSH__
        : {};
    window.__BRIDGE_RUSH__ = Object.assign(existing, api);
  }

  // ---- Initial Mode & URL Flag Resolution (?demo=1, ?adbot=1, ?level=N, ?mode=..., ?hub=1) ----
  const autoDemo = demoMode.shouldAutoStart();
  const activeDemoMode = demoMode.getMode();

  if (autoDemo) {
    const bootMode = activeDemoMode === 'adbot' ? 'adbot' : (urlFlags.mode || 'campaign');
    const bootLevel = urlFlags.level || 1;
    setMenuMode(bootMode, { syncDemo: false });
    startRun({ mode: bootMode, level: bootLevel });
  } else {
    if (urlFlags.mode) {
      setMenuMode(urlFlags.mode, { syncDemo: true });
    } else {
      setMenuMode('campaign', { syncDemo: false });
    }
    syncThemeToLevel(1);
    previewUpgradedSquadOnMenu();
    hud.updateMenuStats();
    hud.showScreen('menu');
  }

  // Start fixed-capped requestAnimationFrame render loop
  if (!options.manualLoop && hasWindow && typeof window.requestAnimationFrame === 'function') {
    rafId = window.requestAnimationFrame(frameLoop);
  }

  return api;
}

// Auto-bootstrap cleanly in browser environments (safe no-op if imported in headless Node checks)
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const boot = () => {
    try {
      initGame();
    } catch (err) {
      console.error('[BridgeRush] Bootstrap failed:', err);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
}

export default initGame;
