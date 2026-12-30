// Bridge Rush — In-Game HUD, Announcements, Upgrade Shop & Telegram Leaderboard
// Brutal TG Minimal aesthetic (#0A0A0D matte black, #FAFCFF white, #C6FF2E acid lime)
// with gameplay semantic accents (#12D8FF squad blue, #FF2B55 crimson boss, #FFB82B gold).
// Pure ES module — defensively guards every DOM lookup so headless/partial DOM never crashes.

import { COLORS, WEAPONS, MEME_BUFFS, BOSS_TYPES, DRIVE_TIERS } from './config.js';

const LIME = COLORS.lime || '#C6FF2E';
const LIME_INK = COLORS.darkText || '#0A0C10';
const WHITE = COLORS.white || '#FAFCFF';
const SQUAD_BLUE = '#12D8FF';
const CRIMSON = '#FF2B55';
const GOLD = '#FFB82B';
const MAGENTA = COLORS.magenta || '#FF48B9';
const FLAME_ORANGE = '#FF5A1F';

const DRIVE_TIER_1 = DRIVE_TIERS?.[0] || { combo: 15, id: 'drive', label: 'ДРАЙВ!' };
const DRIVE_TIER_2 = DRIVE_TIERS?.[1] || { combo: 35, id: 'turbo', label: 'ТУРБО-ДРАЙВ!' };
const FRENZY_BASE_DURATION = MEME_BUFFS?.frenzy_x3?.duration || 8;
const DRIVE_FLASH_DURATION_SEC = 0.36;
const COMBO_POP_DURATION_SEC = 0.27;

const TUTORIAL_AUTO_HIDE_SEC = 3.5;
const TUTORIAL_FADE_MS = 340;
const TUTORIAL_MOVE_THRESHOLD_X = 0.35;
const TUTORIAL_POINTER_DRAG_PX = 14;
const BANNER_DEFAULT_DURATION = 1.9;
const BANNER_FADE_SEC = 0.28;

const MODE_HINTS = Object.freeze({
  campaign: '[ ПЕРЕВЕРНИ ВОРОТА · РАЗБЕЙ ШИНЫ · СНЕСИ БОССА ]',
  endless: '[ БЕСКОНЕЧНЫЕ ВОЛНЫ · РЕКОРД В ТОП ТГ ]',
  adbot: '[ РЕЖИМ ТОГО САМОГО БОТА ИЗ РЕКЛАМЫ ]',
});

const WEAPON_ACCENTS = Object.freeze({
  pistol: LIME,
  smg: SQUAD_BLUE,
  shotgun: GOLD,
  gold_minigun: GOLD,
  flamethrower: FLAME_ORANGE,
  plasma_laser: MAGENTA,
  rocket_launcher: FLAME_ORANGE,
});

const BUFF_ANNOUNCEMENTS = Object.freeze({
  giant_bullets: { text: 'ГИГАНТ ПУЛИ!', color: GOLD },
  mini_tank: { text: 'МИНИ-ТАНК В БОЮ!', color: SQUAD_BLUE },
  battle_drone: { text: 'БОЕВОЙ ДРОН!', color: LIME },
  frenzy_x3: { text: 'РЕЖИМ БЕЗУМИЯ!', color: LIME },
});

const COIN_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" aria-hidden="true" style="flex-shrink:0">' +
  '<circle cx="12" cy="12" r="9.2" stroke-width="2.4"></circle>' +
  '<circle cx="12" cy="12" r="5.4" stroke-width="1.3" opacity="0.55"></circle>' +
  '<line x1="12" y1="8.2" x2="12" y2="15.8" stroke-width="2.2" stroke-linecap="round"></line>' +
  '</svg>';

const FLAME_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true" style="flex-shrink:0">' +
  '<path d="M13.5 2.2c.4 2.8-1.1 4.8-2.6 6.3-1.2 1.2-2.2 2.4-2.2 4.3 0 1.8 1.4 3.2 3.3 3.2 2.2 0 3.7-1.8 3.7-4.1 0-1.2-.4-2.5-1.1-3.6 2.9 1.4 4.9 4.5 4.9 7.8 0 4.2-3.3 7.4-7.5 7.4s-7.5-3.2-7.5-7.4c0-3.7 2.2-6.7 4.7-9.2 1.6-1.6 3.2-3.1 4.3-4.7z"></path>' +
  '</svg>';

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

function createEl(tag, className, text) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function toCssColor(color, fallback = LIME) {
  if (typeof color === 'string') {
    const trimmed = color.trim();
    if (trimmed) return trimmed;
  }
  if (typeof color === 'number' && Number.isFinite(color)) {
    const hex = Math.max(0, Math.min(0xffffff, Math.floor(color)))
      .toString(16)
      .padStart(6, '0');
    return `#${hex}`;
  }
  return fallback;
}

function formatNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  const rounded = Math.round(num);
  const sign = rounded < 0 ? '-' : '';
  const digits = String(Math.abs(rounded));
  let out = '';
  for (let i = 0; i < digits.length; i += 1) {
    const revIdx = digits.length - i;
    if (i > 0 && revIdx % 3 === 0) {
      out += '\u00A0';
    }
    out += digits[i];
  }
  return sign + out;
}

function toggleHidden(el, hidden) {
  if (!el || !el.classList) return;
  el.classList.toggle('hidden', Boolean(hidden));
}

function resolveWeaponName(weaponId) {
  const id = typeof weaponId === 'string' ? weaponId : 'pistol';
  const def = WEAPONS[id];
  if (def && def.ruName) return def.ruName;
  if (def && def.name) return def.name.toUpperCase();
  return 'ПИСТОЛЕТ';
}

function resolveWeaponAccent(weaponId, explicitColor) {
  if (explicitColor) return toCssColor(explicitColor, LIME);
  if (weaponId && WEAPON_ACCENTS[weaponId]) return WEAPON_ACCENTS[weaponId];
  const def = WEAPONS[weaponId];
  if (def && def.color !== undefined) return toCssColor(def.color, LIME);
  return LIME;
}

function resolveBossName(payload, state) {
  if (payload) {
    if (typeof payload.ruName === 'string' && payload.ruName.trim()) return payload.ruName.trim();
    if (typeof payload.name === 'string' && payload.name.trim()) return payload.name.trim();
    if (payload.type && BOSS_TYPES[payload.type]?.ruName) return BOSS_TYPES[payload.type].ruName;
    if (payload.boss?.ruName) return payload.boss.ruName;
  }
  if (state && typeof state.bossName === 'string' && state.bossName.trim()) {
    return state.bossName.trim();
  }
  const lvl = Number(state?.level) || 1;
  if (lvl === 1) return BOSS_TYPES.crimson_mech.ruName;
  if (lvl === 2) return BOSS_TYPES.saw_juggernaut.ruName;
  return BOSS_TYPES.cyber_dragon.ruName;
}

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export function createHud({ state, events, upgrades, telegram } = {}) {
  // ---- Defensively bound DOM references ----
  const dom = {
    appShell: byId('app-shell'),
    fxSpeedlines: byId('fx-speedlines'),
    fxDriveFlash: byId('fx-drive-flash'),
    gameContainer: byId('game-container'),
    hud: byId('hud'),
    screenMenu: byId('screen-menu'),
    screenShop: byId('screen-shop'),
    screenLeaders: byId('screen-leaders'),
    screenPause: byId('screen-pause'),
    screenResult: byId('screen-result'),

    // Menu
    playerName: byId('player-name'),
    menuCoins: byId('menu-coins'),
    menuBest: byId('menu-best'),
    menuModeHint: byId('menu-mode-hint'),
    modePills: queryAll('.mode-pill[data-mode]'),

    // In-game HUD
    hudLevel: byId('hud-level'),
    hudModeTag: byId('hud-mode-tag'),
    hudProgressFill: byId('hud-progress-fill'),
    btnMute: byId('btn-mute'),
    btnPause: byId('btn-pause'),
    hudSquad: byId('hud-squad'),
    hudCoins: byId('hud-coins'),
    hudWeapon: byId('hud-weapon'),
    hudCombo: byId('hud-combo'),
    hudDrivePill: byId('hud-drive-pill'),
    hudDriveLabel: byId('hud-drive-label'),
    hudDriveFill: byId('hud-drive-fill'),
    hudBossBar: byId('hud-boss-bar'),
    hudBossName: byId('hud-boss-name'),
    hudBossHpText: byId('hud-boss-hp-text'),
    hudBossFill: byId('hud-boss-fill'),
    hudBanner: byId('hud-banner'),
    hudTutorial: byId('hud-tutorial'),

    // Shop
    shopCoins: byId('shop-coins'),
    shopList: byId('shop-list'),

    // Leaderboard
    leadersList: byId('leaders-list'),

    // Result
    resultBadge: byId('result-badge'),
    resultTitle: byId('result-title'),
    resultSubtitle: byId('result-subtitle'),
    resultStats: byId('result-stats'),
    btnNext: byId('btn-next'),
    btnRetry: byId('btn-retry'),
    btnShare: byId('btn-share'),
  };

  const hudProgressTrack = dom.hudProgressFill?.parentElement || null;
  const hudWeaponPill = dom.hudWeapon?.closest?.('.hud-pill--weapon') || dom.hudWeapon?.parentElement || null;
  const hudSquadPill = dom.hudSquad?.closest?.('.hud-pill--squad') || dom.hudSquad?.parentElement || null;

  // ---- Internal animated HUD state (dirty-checked to avoid layout thrash) ----
  let currentScreen = 'menu';
  let displayProgress = 0;
  let lastProgressPct = -1;
  let lastLevelText = '';
  let lastModeTagText = null;
  let lastModeTagVisible = false;

  let lastSquadCount = -1;
  let squadFlashTimer = 0;
  let squadFlashColor = '';

  let lastCoins = -1;
  let lastWeaponId = '';
  let lastCombo = -1;
  let lastComboVisible = false;
  let comboPopTimer = 0;
  let lastMuted = null;

  // Drive / Speedlines / Edge Flash tracking
  let lastDriveLevel = 0;
  let lastFrenzyActive = false;
  let lastDrivePillVisible = false;
  let lastDriveLabel = '';
  let displayDriveRatio = 0;
  let lastDriveFillPct = -1;
  let driveFlashTimer = 0;
  let driveFlashFallbackTimeout = null;

  // Boss HUD tracking
  let bossVisible = false;
  let bossKilledThisEncounter = false;
  let bossBarHideTimer = 0;
  let displayBossRatio = 1;
  let lastBossPct = -1;
  let lastBossName = '';
  let lastBossHpStr = '';
  let lastBossRage = false;

  // Center banner announcement
  let bannerTimer = 0;
  let bannerDuration = BANNER_DEFAULT_DURATION;
  let bannerActive = false;
  let bannerFallbackTimeout = null;

  // Tutorial hint
  let tutorialVisible = true;
  let tutorialFading = false;
  let tutorialElapsed = 0;
  let tutorialFadeRemaining = 0;
  let tutorialStartX = 0;
  let tutorialFallbackTimeout = null;
  let pointerDownX = null;

  // Pop animation rate-limit timestamps
  const lastPopAt = new Map();

  // Share button feedback timer
  let shareResetTimeout = null;
  let shareOriginalText = '';

  // Subscriptions & DOM listener cleanup
  const cleanups = [];

  function triggerPop(el, key, minIntervalMs = 110) {
    if (!el || !el.classList) return;
    const t = nowMs();
    const prev = lastPopAt.get(key) ?? -Infinity;
    if (t - prev < minIntervalMs) return;
    lastPopAt.set(key, t);

    el.classList.remove('pop');
    try {
      // Trigger reflow so repeated pops restart cleanly in browser
      void el.offsetWidth;
    } catch {
      // ignore in headless mock DOM
    }
    el.classList.add('pop');
  }

  function clearTimeoutSafe(id) {
    if (id !== null && id !== undefined) {
      clearTimeout(id);
    }
    return null;
  }

  // ---- Menu & Mode helpers ----
  function getPlayerDisplayName() {
    let user = null;
    try {
      user = telegram?.getUser?.() || null;
    } catch {
      user = null;
    }
    const first = typeof user?.firstName === 'string' ? user.firstName.trim() : '';
    const uname = typeof user?.username === 'string' ? user.username.replace(/^@+/, '').trim() : '';
    if (first && first !== 'Игрок') return first;
    if (uname && uname !== 'navaibkozheno_fan') return `@${uname}`;
    return first || 'Игрок';
  }

  function setModeActive(mode) {
    const activeMode = typeof mode === 'string' && mode ? mode : (state?.mode || 'campaign');
    if (dom.modePills.length > 0) {
      for (let i = 0; i < dom.modePills.length; i += 1) {
        const pill = dom.modePills[i];
        const pillMode = pill.getAttribute ? pill.getAttribute('data-mode') : pill.dataset?.mode;
        const isSelected = pillMode === activeMode;
        if (pill.classList) {
          pill.classList.toggle('is-active', isSelected);
          pill.classList.toggle('active', isSelected);
        }
        if (typeof pill.setAttribute === 'function') {
          pill.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        }
      }
    }
    if (dom.menuModeHint && MODE_HINTS[activeMode]) {
      dom.menuModeHint.textContent = MODE_HINTS[activeMode];
    }
  }

  function updateMenuStats() {
    if (dom.playerName) {
      dom.playerName.textContent = getPlayerDisplayName();
    }

    const totalCoins = Number.isFinite(upgrades?.data?.coins)
      ? upgrades.data.coins
      : (Number.isFinite(state?.coins) ? state.coins : 0);
    if (dom.menuCoins) {
      dom.menuCoins.textContent = formatNumber(Math.max(0, totalCoins));
    }

    const bestScore = Number.isFinite(upgrades?.data?.bestScore)
      ? upgrades.data.bestScore
      : 0;
    if (dom.menuBest) {
      dom.menuBest.textContent = formatNumber(Math.max(0, bestScore));
    }

    if (dom.shopCoins) {
      dom.shopCoins.textContent = formatNumber(Math.max(0, totalCoins));
    }

    setModeActive(state?.mode || 'campaign');
  }

  function setMutedUI(muted) {
    const isMuted = Boolean(muted);
    if (lastMuted === isMuted) return;
    lastMuted = isMuted;
    if (dom.btnMute && dom.btnMute.classList) {
      dom.btnMute.classList.toggle('is-muted', isMuted);
      dom.btnMute.classList.toggle('muted', isMuted);
      if (typeof dom.btnMute.setAttribute === 'function') {
        dom.btnMute.setAttribute('aria-pressed', isMuted ? 'true' : 'false');
      }
    }
  }

  // ---- Screen management ----
  function showScreen(name) {
    const key = String(name || 'menu').toLowerCase();
    currentScreen = key;

    const hideAllModals = () => {
      toggleHidden(dom.screenShop, true);
      toggleHidden(dom.screenLeaders, true);
      toggleHidden(dom.screenPause, true);
      toggleHidden(dom.screenResult, true);
    };

    switch (key) {
      case 'menu':
        clearDriveVisuals();
        updateMenuStats();
        toggleHidden(dom.hud, true);
        hideAllModals();
        toggleHidden(dom.screenMenu, false);
        break;

      case 'hud':
      case 'playing':
      case 'game':
        toggleHidden(dom.screenMenu, true);
        hideAllModals();
        toggleHidden(dom.hud, false);
        setMutedUI(Boolean(state?.muted));
        break;

      case 'shop':
        renderShop();
        toggleHidden(dom.screenLeaders, true);
        toggleHidden(dom.screenPause, true);
        toggleHidden(dom.screenResult, true);
        toggleHidden(dom.screenShop, false);
        break;

      case 'leaders':
      case 'leaderboard':
        renderLeaderboard();
        toggleHidden(dom.screenShop, true);
        toggleHidden(dom.screenPause, true);
        toggleHidden(dom.screenResult, true);
        toggleHidden(dom.screenLeaders, false);
        break;

      case 'pause':
      case 'paused':
        clearDriveVisuals();
        toggleHidden(dom.screenMenu, true);
        toggleHidden(dom.screenShop, true);
        toggleHidden(dom.screenLeaders, true);
        toggleHidden(dom.screenResult, true);
        toggleHidden(dom.hud, false);
        toggleHidden(dom.screenPause, false);
        break;

      case 'result':
      case 'victory':
      case 'gameover':
        clearDriveVisuals();
        toggleHidden(dom.hud, true);
        toggleHidden(dom.screenMenu, true);
        toggleHidden(dom.screenShop, true);
        toggleHidden(dom.screenLeaders, true);
        toggleHidden(dom.screenPause, true);
        if (dom.screenResult && dom.screenResult.classList && (key === 'victory' || key === 'gameover')) {
          const isLose = key === 'gameover';
          dom.screenResult.classList.toggle('is-gameover', isLose);
          dom.screenResult.classList.toggle('gameover', isLose);
        }
        toggleHidden(dom.screenResult, false);
        break;

      case 'none':
        clearDriveVisuals();
        toggleHidden(dom.hud, true);
        toggleHidden(dom.screenMenu, true);
        hideAllModals();
        break;

      default:
        // Unknown screen name: degrade safely without hiding everything
        break;
    }
  }

  // ---- Center announcements ----
  function hideBannerImmediate() {
    bannerActive = false;
    bannerTimer = 0;
    bannerFallbackTimeout = clearTimeoutSafe(bannerFallbackTimeout);
    if (dom.hudBanner) {
      if (dom.hudBanner.style) {
        dom.hudBanner.style.opacity = '';
        dom.hudBanner.style.transform = '';
      }
      toggleHidden(dom.hudBanner, true);
    }
  }

  function announce(text, accentColor = LIME, duration = BANNER_DEFAULT_DURATION) {
    if (!text) return;
    const message = String(text).trim();
    if (!message) return;

    const accent = toCssColor(accentColor, LIME);
    const dur = Number.isFinite(Number(duration)) && Number(duration) > 0.3
      ? Number(duration)
      : BANNER_DEFAULT_DURATION;

    bannerDuration = dur;
    bannerTimer = dur;
    bannerActive = true;
    bannerFallbackTimeout = clearTimeoutSafe(bannerFallbackTimeout);

    const el = dom.hudBanner;
    if (!el) return;

    el.textContent = message;
    if (el.style) {
      if (typeof el.style.setProperty === 'function') {
        el.style.setProperty('--banner-accent', accent);
      }
      el.style.opacity = '1';
      el.style.borderColor = accent;
      el.style.animation = 'none';
    }
    toggleHidden(el, false);
    try {
      void el.offsetWidth;
    } catch {
      // headless DOM safe
    }
    if (el.style) {
      el.style.animation = '';
    }

    // Fallback dismiss if game loop isn't actively calling update(dt) (e.g. pause/menu)
    if (state?.phase !== 'playing') {
      bannerFallbackTimeout = setTimeout(() => {
        hideBannerImmediate();
      }, Math.round(dur * 1000));
    }
  }

  // ---- Boss bar controls ----
  function showBossBar(nameText, hp, maxHp, isRage = false) {
    bossVisible = true;
    bossKilledThisEncounter = false;
    bossBarHideTimer = 0;

    const safeMax = Number.isFinite(Number(maxHp)) && Number(maxHp) > 0 ? Number(maxHp) : 1;
    const safeHp = clamp(Number.isFinite(Number(hp)) ? Number(hp) : safeMax, 0, safeMax);
    const ratio = clamp(safeHp / safeMax, 0, 1);

    displayBossRatio = ratio;
    lastBossPct = -1;
    lastBossRage = Boolean(isRage);

    if (dom.hudBossName && nameText) {
      lastBossName = nameText;
      dom.hudBossName.textContent = nameText;
    }
    if (dom.hudBossBar && dom.hudBossBar.classList) {
      dom.hudBossBar.classList.toggle('rage', lastBossRage);
      toggleHidden(dom.hudBossBar, false);
    }
    applyBossBarFill(ratio, safeHp, safeMax);
  }

  function applyBossBarFill(ratio, hp, maxHp) {
    const pct = Math.round(clamp(ratio, 0, 1) * 1000) / 10;
    if (dom.hudBossFill && dom.hudBossFill.style && pct !== lastBossPct) {
      lastBossPct = pct;
      dom.hudBossFill.style.width = `${pct}%`;
    }
    if (dom.hudBossHpText) {
      const hpStr = `${formatNumber(Math.ceil(Math.max(0, hp)))} / ${formatNumber(Math.ceil(Math.max(1, maxHp)))}`;
      if (hpStr !== lastBossHpStr) {
        lastBossHpStr = hpStr;
        dom.hudBossHpText.textContent = hpStr;
      }
    }
  }

  function hideBossBarImmediate(clearKillFlag = true) {
    bossVisible = false;
    if (clearKillFlag) {
      bossKilledThisEncounter = false;
    }
    bossBarHideTimer = 0;
    displayBossRatio = 1;
    lastBossPct = -1;
    lastBossHpStr = '';
    lastBossName = '';
    lastBossRage = false;
    if (dom.hudBossBar && dom.hudBossBar.classList) {
      dom.hudBossBar.classList.remove('rage');
      toggleHidden(dom.hudBossBar, true);
    }
  }

  // ---- Tutorial hint controls ----
  function hideTutorial(immediate = false) {
    if (!tutorialVisible && !tutorialFading) return;

    tutorialFallbackTimeout = clearTimeoutSafe(tutorialFallbackTimeout);

    if (immediate) {
      tutorialVisible = false;
      tutorialFading = false;
      tutorialFadeRemaining = 0;
      if (dom.hudTutorial && dom.hudTutorial.classList) {
        dom.hudTutorial.classList.remove('fade-out');
        toggleHidden(dom.hudTutorial, true);
      }
      return;
    }

    if (tutorialFading) return;
    tutorialVisible = false;
    tutorialFading = true;
    tutorialFadeRemaining = TUTORIAL_FADE_MS / 1000;

    if (dom.hudTutorial && dom.hudTutorial.classList) {
      dom.hudTutorial.classList.add('fade-out');
    }

    tutorialFallbackTimeout = setTimeout(() => {
      tutorialFading = false;
      tutorialFadeRemaining = 0;
      tutorialFallbackTimeout = null;
      if (dom.hudTutorial && dom.hudTutorial.classList) {
        dom.hudTutorial.classList.remove('fade-out');
        toggleHidden(dom.hudTutorial, true);
      }
    }, TUTORIAL_FADE_MS);
  }

  function showTutorialFresh() {
    tutorialFallbackTimeout = clearTimeoutSafe(tutorialFallbackTimeout);
    tutorialElapsed = 0;
    tutorialStartX = Number.isFinite(state?.squadX) ? state.squadX : 0;
    pointerDownX = null;

    const isAdBot = Boolean(state?.adBotMode || state?.mode === 'adbot');
    if (isAdBot) {
      tutorialVisible = false;
      tutorialFading = false;
      tutorialFadeRemaining = 0;
      if (dom.hudTutorial && dom.hudTutorial.classList) {
        dom.hudTutorial.classList.remove('fade-out');
        toggleHidden(dom.hudTutorial, true);
      }
      return;
    }

    tutorialVisible = true;
    tutorialFading = false;
    tutorialFadeRemaining = 0;
    if (dom.hudTutorial && dom.hudTutorial.classList) {
      dom.hudTutorial.classList.remove('fade-out');
      toggleHidden(dom.hudTutorial, false);
    }
  }

  // ---- HUD live update pieces ----
  function syncSquadCounter(force = false) {
    const count = Math.max(0, Math.round(Number(state?.squadCount) || 0));
    if (!force && count === lastSquadCount) return;

    const prev = lastSquadCount;
    lastSquadCount = count;

    if (dom.hudSquad) {
      dom.hudSquad.textContent = formatNumber(count);
      if (prev >= 0 && count !== prev) {
        triggerPop(dom.hudSquad, 'squad', 85);
        squadFlashTimer = 0.28;
        squadFlashColor = count > prev ? LIME : CRIMSON;
        if (dom.hudSquad.style) {
          dom.hudSquad.style.color = squadFlashColor;
        }
        if (hudSquadPill && hudSquadPill.style) {
          hudSquadPill.style.borderColor = count > prev
            ? 'rgba(198, 255, 46, 0.78)'
            : 'rgba(255, 43, 85, 0.85)';
        }
      }
    }
  }

  function syncCoinsCounter(force = false) {
    const total = Number.isFinite(state?.coins) ? state.coins : 0;
    const run = Number.isFinite(state?.runCoins) ? state.runCoins : 0;
    const shown = Math.max(0, Math.floor(total > 0 ? total : run));

    if (!force && shown === lastCoins) return;
    const increased = lastCoins >= 0 && shown > lastCoins;
    lastCoins = shown;

    if (dom.hudCoins) {
      dom.hudCoins.textContent = formatNumber(shown);
      if (increased) {
        triggerPop(dom.hudCoins, 'coins', 180);
      }
    }
  }

  function syncWeaponBadge(force = false, overrideColor = null, explicitWeaponId = null) {
    const rawId = explicitWeaponId || state?.weaponId;
    const weaponId = typeof rawId === 'string' && rawId ? rawId : 'pistol';
    if (!force && weaponId === lastWeaponId && !overrideColor) return;

    const changed = lastWeaponId !== '' && weaponId !== lastWeaponId;
    lastWeaponId = weaponId;

    const ruName = resolveWeaponName(weaponId);
    const accent = resolveWeaponAccent(weaponId, overrideColor);

    if (dom.hudWeapon) {
      dom.hudWeapon.textContent = ruName;
      if (changed || explicitWeaponId) {
        triggerPop(dom.hudWeapon, 'weapon', 90);
      }
    }
    if (hudWeaponPill && hudWeaponPill.style) {
      hudWeaponPill.style.borderColor = accent;
      const iconSvg = hudWeaponPill.querySelector?.('.hud-pill-icon');
      if (iconSvg && iconSvg.style) {
        iconSvg.style.color = accent;
      }
    }
  }

  // ---- Drive / Speedlines / Edge-Flash controls ----
  function setDriveFlashActive(active) {
    if (dom.appShell && dom.appShell.classList) {
      dom.appShell.classList.toggle('drive-flash', active);
    }
    if (dom.fxDriveFlash && dom.fxDriveFlash.classList) {
      dom.fxDriveFlash.classList.toggle('active', active);
      dom.fxDriveFlash.classList.toggle('flash', active);
    }
  }

  function triggerDriveFlash() {
    if (driveFlashTimer > DRIVE_FLASH_DURATION_SEC - 0.08) return;

    driveFlashFallbackTimeout = clearTimeoutSafe(driveFlashFallbackTimeout);
    driveFlashTimer = DRIVE_FLASH_DURATION_SEC;

    setDriveFlashActive(false);
    try {
      if (dom.fxDriveFlash) void dom.fxDriveFlash.offsetWidth;
      else if (dom.appShell) void dom.appShell.offsetWidth;
    } catch {
      // headless DOM safe
    }
    setDriveFlashActive(true);

    if (state?.phase !== 'playing') {
      driveFlashFallbackTimeout = setTimeout(() => {
        driveFlashTimer = 0;
        driveFlashFallbackTimeout = null;
        setDriveFlashActive(false);
      }, Math.round(DRIVE_FLASH_DURATION_SEC * 1000));
    }
  }

  function clearDriveVisuals() {
    driveFlashFallbackTimeout = clearTimeoutSafe(driveFlashFallbackTimeout);
    driveFlashTimer = 0;
    lastDriveLevel = 0;
    lastFrenzyActive = false;
    lastDrivePillVisible = false;
    lastDriveLabel = '';
    displayDriveRatio = 0;
    lastDriveFillPct = -1;
    comboPopTimer = 0;

    setDriveFlashActive(false);
    for (const el of [dom.appShell, dom.fxSpeedlines]) {
      if (el && el.classList) {
        el.classList.remove('drive-1', 'drive-2', 'frenzy-active');
      }
    }
    if (dom.hudDrivePill && dom.hudDrivePill.classList) {
      dom.hudDrivePill.classList.remove('is-turbo', 'is-frenzy', 'drive-2', 'frenzy-active');
      toggleHidden(dom.hudDrivePill, true);
    }
    if (dom.hudDriveFill && dom.hudDriveFill.style) {
      dom.hudDriveFill.style.width = '0%';
    }
    if (dom.hudCombo && dom.hudCombo.classList) {
      dom.hudCombo.classList.remove('combo-pop');
    }
  }

  function triggerComboBounce() {
    if (!dom.hudCombo || !dom.hudCombo.classList) return;
    if (comboPopTimer > COMBO_POP_DURATION_SEC - 0.09) return;

    dom.hudCombo.classList.remove('combo-pop');
    try {
      void dom.hudCombo.offsetWidth;
    } catch {
      // headless DOM safe
    }
    dom.hudCombo.classList.add('combo-pop');
    comboPopTimer = COMBO_POP_DURATION_SEC;
  }

  function syncDriveVisuals(dt, force = false) {
    const isPlaying = state?.phase === 'playing';
    const combo = Math.max(0, Math.floor(Number(state?.combo) || 0));
    const comboTimer = state?.comboTimer;
    const comboAlive = !Number.isFinite(comboTimer) || comboTimer > 0;
    const frenzyTimer = isPlaying && Number.isFinite(state?.frenzyTimer) ? Math.max(0, state.frenzyTimer) : 0;
    const frenzyActive = frenzyTimer > 0;

    let driveLevel = 0;
    if (isPlaying) {
      if (Number.isFinite(state?.driveLevel)) {
        driveLevel = clamp(Math.floor(state.driveLevel), 0, 2);
      } else if (comboAlive) {
        if (combo >= DRIVE_TIER_2.combo) driveLevel = 2;
        else if (combo >= DRIVE_TIER_1.combo) driveLevel = 1;
      }
    }

    const upgradedDrive = !force && isPlaying && driveLevel > lastDriveLevel;

    // Update speedlines & shell state classes only when state changes
    if (force || driveLevel !== lastDriveLevel || frenzyActive !== lastFrenzyActive) {
      lastDriveLevel = driveLevel;
      lastFrenzyActive = frenzyActive;

      const isDrive1 = driveLevel === 1;
      const isDrive2 = driveLevel >= 2;
      for (const el of [dom.appShell, dom.fxSpeedlines]) {
        if (el && el.classList) {
          el.classList.toggle('drive-1', isDrive1);
          el.classList.toggle('drive-2', isDrive2);
          el.classList.toggle('frenzy-active', frenzyActive);
        }
      }

      if (upgradedDrive) {
        triggerDriveFlash();
        triggerPop(dom.hudDrivePill, 'drive-pill', 140);
      }
    }

    // Drive / Overdrive Pill & Meter
    const showPill = isPlaying && (frenzyActive || driveLevel >= 1);
    if (!showPill) {
      if (lastDrivePillVisible || force) {
        lastDrivePillVisible = false;
        lastDriveLabel = '';
        displayDriveRatio = 0;
        lastDriveFillPct = -1;
        if (dom.hudDrivePill && dom.hudDrivePill.classList) {
          dom.hudDrivePill.classList.remove('is-turbo', 'is-frenzy', 'drive-2', 'frenzy-active');
          toggleHidden(dom.hudDrivePill, true);
        }
        if (dom.hudDriveFill && dom.hudDriveFill.style) {
          dom.hudDriveFill.style.width = '0%';
        }
      }
      return;
    }

    let labelText = `ДРАЙВ ×${DRIVE_TIER_1.combo}!`;
    let targetRatio = 1;
    let isTurbo = false;

    if (frenzyActive) {
      labelText = '×3 БЕЗУМИЕ!';
      targetRatio = clamp(frenzyTimer / FRENZY_BASE_DURATION, 0.06, 1);
    } else if (driveLevel >= 2) {
      labelText = DRIVE_TIER_2.label || 'ТУРБО-ДРАЙВ!';
      targetRatio = 1;
      isTurbo = true;
    } else {
      labelText = `ДРАЙВ ×${DRIVE_TIER_1.combo}!`;
      const span = Math.max(1, (DRIVE_TIER_2.combo || 35) - (DRIVE_TIER_1.combo || 15));
      const progressToTurbo = clamp((combo - (DRIVE_TIER_1.combo || 15)) / span, 0, 1);
      targetRatio = 0.2 + 0.8 * progressToTurbo;
    }

    if (dom.hudDrivePill && dom.hudDrivePill.classList) {
      dom.hudDrivePill.classList.toggle('is-frenzy', frenzyActive);
      dom.hudDrivePill.classList.toggle('frenzy-active', frenzyActive);
      dom.hudDrivePill.classList.toggle('is-turbo', isTurbo && !frenzyActive);
      dom.hudDrivePill.classList.toggle('drive-2', isTurbo && !frenzyActive);
      if (!lastDrivePillVisible || force) {
        lastDrivePillVisible = true;
        toggleHidden(dom.hudDrivePill, false);
      }
    }

    if (dom.hudDriveLabel && (force || labelText !== lastDriveLabel)) {
      lastDriveLabel = labelText;
      dom.hudDriveLabel.textContent = labelText;
    }

    if (force || dt <= 0) {
      displayDriveRatio = targetRatio;
    } else {
      const alpha = 1 - Math.exp(-12 * dt);
      displayDriveRatio += (targetRatio - displayDriveRatio) * alpha;
      if (Math.abs(targetRatio - displayDriveRatio) < 0.002) {
        displayDriveRatio = targetRatio;
      }
    }

    const fillPct = Math.round(clamp(displayDriveRatio, 0, 1) * 1000) / 10;
    if (dom.hudDriveFill && dom.hudDriveFill.style && (force || fillPct !== lastDriveFillPct)) {
      lastDriveFillPct = fillPct;
      dom.hudDriveFill.style.width = `${fillPct}%`;
    }
  }

  function syncComboBadge(force = false) {
    const combo = Math.max(0, Math.floor(Number(state?.combo) || 0));
    const timer = state?.comboTimer;
    const timerExpired = Number.isFinite(timer) && timer <= 0 && state?.phase === 'playing';
    const shouldShow = combo >= 2 && !timerExpired;

    if (!shouldShow) {
      if (lastComboVisible || force) {
        lastComboVisible = false;
        lastCombo = combo;
        comboPopTimer = 0;
        if (dom.hudCombo && dom.hudCombo.classList) {
          dom.hudCombo.classList.remove('combo-pop');
        }
        toggleHidden(dom.hudCombo, true);
      }
      return;
    }

    if (!force && lastComboVisible && combo === lastCombo) return;

    const increased = combo > lastCombo;
    lastComboVisible = true;
    lastCombo = combo;

    if (dom.hudCombo) {
      let tierSuffix = 'COMBO';
      let pulseMs = 520;
      let bg = LIME;
      let ink = LIME_INK;
      let shadow = '0 3px 0 #9AD114, 0 0 20px rgba(198, 255, 46, 0.55)';

      if (combo >= 50) {
        tierSuffix = 'ЛЕГЕНДА!';
        pulseMs = 240;
        bg = GOLD;
        ink = LIME_INK;
        shadow = '0 3px 0 #CC8400, 0 0 28px rgba(255, 184, 43, 0.78)';
      } else if (combo >= (DRIVE_TIER_2.combo || 35)) {
        tierSuffix = 'ТУРБО!';
        pulseMs = 280;
        bg = LIME;
        ink = LIME_INK;
        shadow = '0 3px 0 #9AD114, 0 0 30px rgba(18, 216, 255, 0.65)';
      } else if (combo >= (DRIVE_TIER_1.combo || 15)) {
        tierSuffix = 'ОГОНЬ!';
        pulseMs = 350;
        shadow = '0 3px 0 #9AD114, 0 0 26px rgba(198, 255, 46, 0.72)';
      }

      // Static SVG + numeric/constant text only (zero user-input XSS surface)
      dom.hudCombo.innerHTML =
        `<span style="display:inline-flex;align-items:center;gap:5px">${FLAME_SVG}` +
        `<span>×${combo} ${tierSuffix}</span></span>`;

      if (dom.hudCombo.style) {
        dom.hudCombo.style.background = bg;
        dom.hudCombo.style.color = ink;
        dom.hudCombo.style.boxShadow = shadow;
        dom.hudCombo.style.animationDuration = `${pulseMs}ms`;
      }

      toggleHidden(dom.hudCombo, false);
      if (increased) {
        triggerComboBounce();
      }
    }
  }

  function syncLevelAndMode(force = false) {
    const level = Math.max(1, Math.floor(Number(state?.level) || 1));
    const mode = state?.mode || 'campaign';
    const isAdBot = Boolean(state?.adBotMode || mode === 'adbot');
    const isEndless = mode === 'endless';
    const isBoss = Boolean(state?.bossActive);

    let levelText = `ВОЛНА ${level}`;
    if (isBoss) {
      levelText = `БОСС · ВОЛНА ${level}`;
    } else if (isEndless) {
      levelText = `ВОЛНА ${level} · ∞`;
    }

    if (force || levelText !== lastLevelText) {
      lastLevelText = levelText;
      if (dom.hudLevel) {
        dom.hudLevel.textContent = levelText;
      }
    }

    let tagText = '';
    let showTag = false;
    if (isAdBot) {
      tagText = 'БОТ';
      showTag = true;
    } else if (isEndless) {
      tagText = 'БЕСК.';
      showTag = true;
    } else if (state?.frenzyTimer > 0) {
      tagText = '×3 БЕЗУМИЕ';
      showTag = true;
    } else if (state?.giantBulletsTimer > 0) {
      tagText = 'ГИГАНТ';
      showTag = true;
    }

    if (force || showTag !== lastModeTagVisible || tagText !== lastModeTagText) {
      lastModeTagVisible = showTag;
      lastModeTagText = tagText;
      if (dom.hudModeTag) {
        if (showTag) {
          dom.hudModeTag.textContent = tagText;
        }
        toggleHidden(dom.hudModeTag, !showTag);
      }
    }
  }

  function syncProgressBar(dt, force = false) {
    const target = state?.bossActive ? 1 : clamp(Number(state?.progress) || 0, 0, 1);

    if (force || dt <= 0) {
      displayProgress = target;
    } else {
      const alpha = 1 - Math.exp(-10 * dt);
      displayProgress += (target - displayProgress) * alpha;
      if (Math.abs(target - displayProgress) < 0.001) {
        displayProgress = target;
      }
    }

    const pct = Math.round(clamp(displayProgress, 0, 1) * 1000) / 10;
    if (force || pct !== lastProgressPct) {
      lastProgressPct = pct;
      if (dom.hudProgressFill && dom.hudProgressFill.style) {
        dom.hudProgressFill.style.width = `${pct}%`;
      }
      if (hudProgressTrack && typeof hudProgressTrack.setAttribute === 'function') {
        hudProgressTrack.setAttribute('aria-valuenow', String(Math.round(pct)));
      }
    }
  }

  function syncBossBar(dt) {
    const isBossActive = Boolean(state?.bossActive);

    if (bossKilledThisEncounter) {
      if (bossVisible) {
        bossBarHideTimer -= dt;
        const alpha = 1 - Math.exp(-16 * Math.max(dt, 0.016));
        displayBossRatio += (0 - displayBossRatio) * alpha;
        applyBossBarFill(Math.max(0, displayBossRatio), 0, state?.bossMaxHp || 1);
        if (bossBarHideTimer <= 0) {
          hideBossBarImmediate(false);
        }
      }
      if (!isBossActive) {
        bossKilledThisEncounter = false;
      }
      return;
    }

    if (isBossActive) {
      const maxHp = Number.isFinite(state?.bossMaxHp) && state.bossMaxHp > 0 ? state.bossMaxHp : 1;
      const hp = clamp(Number.isFinite(state?.bossHp) ? state.bossHp : 0, 0, maxHp);
      const targetRatio = clamp(hp / maxHp, 0, 1);
      const name = resolveBossName(null, state);
      const isRage = Boolean(state?.bossRage) || (targetRatio > 0 && targetRatio <= 0.5 && lastBossRage);

      if (!bossVisible) {
        showBossBar(name, hp, maxHp, isRage);
      } else {
        bossBarHideTimer = 0;
        if (dom.hudBossName && name && name !== lastBossName) {
          lastBossName = name;
          dom.hudBossName.textContent = name;
        }
        if (dom.hudBossBar && dom.hudBossBar.classList && isRage !== lastBossRage) {
          lastBossRage = isRage;
          dom.hudBossBar.classList.toggle('rage', isRage);
        }
        if (dt > 0) {
          const alpha = 1 - Math.exp(-14 * dt);
          displayBossRatio += (targetRatio - displayBossRatio) * alpha;
          if (Math.abs(targetRatio - displayBossRatio) < 0.001) {
            displayBossRatio = targetRatio;
          }
        } else {
          displayBossRatio = targetRatio;
        }
        applyBossBarFill(displayBossRatio, hp, maxHp);
      }
      return;
    }

    // Boss just died or deactivated: smoothly drain & hide
    if (bossVisible) {
      if (bossBarHideTimer > 0) {
        bossBarHideTimer -= dt;
        const alpha = 1 - Math.exp(-16 * Math.max(dt, 0.016));
        displayBossRatio += (0 - displayBossRatio) * alpha;
        applyBossBarFill(Math.max(0, displayBossRatio), 0, state?.bossMaxHp || 1);
        if (bossBarHideTimer <= 0) {
          hideBossBarImmediate();
        }
      } else {
        hideBossBarImmediate();
      }
    }
  }

  // ---- Main per-frame update(dt) ----
  function update(dt) {
    const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;

    setMutedUI(Boolean(state?.muted));
    syncLevelAndMode(false);
    syncProgressBar(stepDt, false);
    syncSquadCounter(false);
    syncCoinsCounter(false);
    syncWeaponBadge(false);
    syncComboBadge(false);
    syncDriveVisuals(stepDt, false);
    syncBossBar(stepDt);

    // Clear one-shot combo bounce class so continuous pulse resumes cleanly
    if (comboPopTimer > 0 && stepDt > 0) {
      comboPopTimer -= stepDt;
      if (comboPopTimer <= 0) {
        comboPopTimer = 0;
        if (dom.hudCombo && dom.hudCombo.classList) {
          dom.hudCombo.classList.remove('combo-pop');
        }
      }
    }

    // Clear one-shot drive:up edge flash once animation finishes
    if (driveFlashTimer > 0 && stepDt > 0) {
      driveFlashTimer -= stepDt;
      if (driveFlashTimer <= 0) {
        driveFlashTimer = 0;
        driveFlashFallbackTimeout = clearTimeoutSafe(driveFlashFallbackTimeout);
        setDriveFlashActive(false);
      }
    }

    // Squad gain/loss color flash cooldown
    if (squadFlashTimer > 0) {
      squadFlashTimer -= stepDt;
      if (squadFlashTimer <= 0) {
        squadFlashTimer = 0;
        squadFlashColor = '';
        if (dom.hudSquad && dom.hudSquad.style) {
          dom.hudSquad.style.color = '';
        }
        if (hudSquadPill && hudSquadPill.style) {
          hudSquadPill.style.borderColor = '';
        }
      }
    }

    // Center announcement timer & smooth fade-out
    if (bannerActive && stepDt > 0) {
      bannerTimer -= stepDt;
      if (bannerTimer <= 0) {
        hideBannerImmediate();
      } else if (bannerTimer < BANNER_FADE_SEC && dom.hudBanner && dom.hudBanner.style) {
        const fadeRatio = clamp(bannerTimer / BANNER_FADE_SEC, 0, 1);
        dom.hudBanner.style.opacity = String(Math.round(fadeRatio * 100) / 100);
      }
    }

    // Tutorial auto-hide: on player horizontal move OR after 3.5s of gameplay
    if (state?.phase === 'playing') {
      if (tutorialVisible) {
        tutorialElapsed += stepDt;
        const curX = Number.isFinite(state?.squadX) ? state.squadX : 0;
        const moved = Math.abs(curX - tutorialStartX) > TUTORIAL_MOVE_THRESHOLD_X;
        if (moved || tutorialElapsed >= TUTORIAL_AUTO_HIDE_SEC) {
          hideTutorial(false);
        }
      } else if (tutorialFading) {
        tutorialFadeRemaining -= stepDt;
        if (tutorialFadeRemaining <= 0) {
          tutorialFading = false;
          tutorialFadeRemaining = 0;
          tutorialFallbackTimeout = clearTimeoutSafe(tutorialFallbackTimeout);
          if (dom.hudTutorial && dom.hudTutorial.classList) {
            dom.hudTutorial.classList.remove('fade-out');
            toggleHidden(dom.hudTutorial, true);
          }
        }
      }
    }
  }

  // ---- Upgrade Shop Renderer ----
  function renderShop() {
    const coins = Number.isFinite(upgrades?.data?.coins)
      ? upgrades.data.coins
      : (Number.isFinite(state?.coins) ? state.coins : 0);

    if (dom.shopCoins) {
      dom.shopCoins.textContent = formatNumber(Math.max(0, coins));
    }

    const listEl = dom.shopList;
    if (!listEl) return;

    const items = typeof upgrades?.getUpgradeList === 'function'
      ? upgrades.getUpgradeList()
      : [];

    listEl.innerHTML = '';

    if (!Array.isArray(items) || items.length === 0) {
      const empty = createEl('div', 'shop-item-desc', 'Улучшения скоро появятся');
      if (empty) {
        empty.style.textAlign = 'center';
        empty.style.padding = '20px 8px';
        listEl.appendChild(empty);
      }
      return;
    }

    const frag = typeof document !== 'undefined' && document.createDocumentFragment
      ? document.createDocumentFragment()
      : null;

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item) continue;

      const isMaxed = Boolean(item.isMaxed || item.maxed || item.level >= item.maxLevel);
      const affordable = !isMaxed && Boolean(item.canAfford ?? item.affordable);

      const card = createEl('div', isMaxed ? 'shop-item is-maxed' : 'shop-item');
      if (!card) continue;

      const info = createEl('div', 'shop-item-info');

      // Title row with current -> next value tag
      const titleRow = createEl('div', 'shop-item-title');
      if (titleRow) {
        titleRow.style.display = 'flex';
        titleRow.style.alignItems = 'center';
        titleRow.style.gap = '7px';
        titleRow.style.flexWrap = 'wrap';

        const nameSpan = createEl('span', '', item.ruName || item.name || item.id);
        if (nameSpan) titleRow.appendChild(nameSpan);

        const valueText = isMaxed
          ? (item.currentLabel || 'МАКС')
          : (item.currentLabel && item.nextLabel
            ? `${item.currentLabel} → ${item.nextLabel}`
            : `Ур. ${item.level}/${item.maxLevel}`);

        const valBadge = createEl('span', '', valueText);
        if (valBadge) {
          valBadge.style.fontFamily = 'var(--font-mono, monospace)';
          valBadge.style.fontSize = '10.5px';
          valBadge.style.fontWeight = '800';
          valBadge.style.padding = '2px 6px';
          valBadge.style.borderRadius = '5px';
          valBadge.style.background = isMaxed
            ? 'rgba(198, 255, 46, 0.16)'
            : 'rgba(255, 255, 255, 0.06)';
          valBadge.style.color = isMaxed ? LIME : '#C8D0DE';
          titleRow.appendChild(valBadge);
        }
        info.appendChild(titleRow);
      }

      const desc = createEl('div', 'shop-item-desc', item.desc || item.description || '');
      if (desc) info.appendChild(desc);

      // Level progress dots
      const dotsWrap = createEl('div', 'shop-dots shop-item-dots');
      const maxLvl = Math.max(1, Math.min(20, Math.floor(Number(item.maxLevel) || 1)));
      const curLvl = clamp(Math.floor(Number(item.level) || 0), 0, maxLvl);
      if (dotsWrap) {
        for (let d = 0; d < maxLvl; d += 1) {
          const dot = createEl('span', d < curLvl ? 'shop-dot filled' : 'shop-dot');
          if (dot) dotsWrap.appendChild(dot);
        }
        info.appendChild(dotsWrap);
      }

      // Buy button
      const buyBtn = createEl('button', isMaxed ? 'shop-buy-btn is-maxed' : 'shop-buy-btn');
      if (buyBtn) {
        buyBtn.type = 'button';
        if (typeof buyBtn.setAttribute === 'function') {
          buyBtn.setAttribute('data-upgrade-id', String(item.id));
        }

        if (isMaxed) {
          buyBtn.disabled = true;
          buyBtn.textContent = 'МАКС';
        } else {
          buyBtn.disabled = !affordable;
          if (!affordable && buyBtn.classList) {
            buyBtn.classList.add('disabled');
          }
          // Static coin SVG + safe formatted numeric cost
          buyBtn.innerHTML =
            `<span style="display:inline-flex;align-items:center;justify-content:center;gap:5px">` +
            `${COIN_SVG}<span>${formatNumber(item.cost)}</span></span>`;
        }
      }

      card.appendChild(info);
      if (buyBtn) card.appendChild(buyBtn);

      if (frag) frag.appendChild(card);
      else listEl.appendChild(card);
    }

    if (frag) listEl.appendChild(frag);
  }

  // ---- Telegram Channel Leaderboard Renderer ----
  function renderLeaderboard() {
    const listEl = dom.leadersList;
    if (!listEl) return;

    const rows = typeof upgrades?.getLeaderboard === 'function'
      ? upgrades.getLeaderboard()
      : [];

    listEl.innerHTML = '';

    if (!Array.isArray(rows) || rows.length === 0) {
      const empty = createEl('div', 'leader-meta', 'Таблица лидеров пока пуста');
      if (empty) {
        empty.style.textAlign = 'center';
        empty.style.padding = '20px 8px';
        listEl.appendChild(empty);
      }
      return;
    }

    const frag = typeof document !== 'undefined' && document.createDocumentFragment
      ? document.createDocumentFragment()
      : null;

    let currentPlayerRow = null;

    for (let i = 0; i < rows.length; i += 1) {
      const entry = rows[i];
      if (!entry) continue;

      const rank = Number.isFinite(entry.rank) ? entry.rank : (i + 1);
      const isMe = Boolean(entry.isPlayer || entry.isCurrentUser || entry.isSelf);

      const classes = ['leader-row'];
      if (rank >= 1 && rank <= 3) classes.push(`rank-${rank}`);
      if (isMe) classes.push('is-me', 'is-current', 'current-player');

      const row = createEl('div', classes.join(' '));
      if (!row) continue;

      const rankEl = createEl('div', 'leader-rank', String(rank));
      const infoEl = createEl('div', 'leader-info');

      const nameLine = createEl('div', 'leader-name');
      if (nameLine) {
        nameLine.style.display = 'flex';
        nameLine.style.alignItems = 'center';
        nameLine.style.gap = '6px';

        const nameText = createEl('span', '', entry.name || 'Игрок');
        if (nameText) {
          nameText.style.overflow = 'hidden';
          nameText.style.textOverflow = 'ellipsis';
          nameText.style.whiteSpace = 'nowrap';
          nameLine.appendChild(nameText);
        }

        const badgeLabel = isMe ? 'ВЫ' : (typeof entry.badge === 'string' ? entry.badge.trim() : '');
        if (badgeLabel) {
          const badgeEl = createEl('span', '', badgeLabel);
          if (badgeEl) {
            badgeEl.style.fontFamily = 'var(--font-mono, monospace)';
            badgeEl.style.fontSize = '9.5px';
            badgeEl.style.fontWeight = '900';
            badgeEl.style.padding = '1px 5px';
            badgeEl.style.borderRadius = '4px';
            badgeEl.style.flexShrink = '0';
            if (isMe) {
              badgeEl.style.background = LIME;
              badgeEl.style.color = LIME_INK;
            } else {
              badgeEl.style.background = 'rgba(255, 255, 255, 0.08)';
              badgeEl.style.color = '#A5AFBE';
            }
            nameLine.appendChild(badgeEl);
          }
        }
        infoEl.appendChild(nameLine);
      }

      const handle = typeof entry.username === 'string' && entry.username.trim()
        ? entry.username.trim()
        : (typeof entry.handle === 'string' ? entry.handle.trim() : '');
      const lvl = Math.max(1, Math.floor(Number(entry.level) || 1));
      const metaParts = [];
      if (handle) metaParts.push(handle);
      metaParts.push(`Волна ${lvl}`);

      const metaEl = createEl('div', 'leader-meta', metaParts.join(' · '));
      if (metaEl) infoEl.appendChild(metaEl);

      const scoreEl = createEl('div', 'leader-score', formatNumber(entry.score || 0));

      if (rankEl) row.appendChild(rankEl);
      if (infoEl) row.appendChild(infoEl);
      if (scoreEl) row.appendChild(scoreEl);

      if (isMe) currentPlayerRow = row;

      if (frag) frag.appendChild(row);
      else listEl.appendChild(row);
    }

    if (frag) listEl.appendChild(frag);

    if (currentPlayerRow && typeof currentPlayerRow.scrollIntoView === 'function') {
      try {
        currentPlayerRow.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } catch {
        // ignore in environments without smooth scroll support
      }
    }
  }

  // ---- Victory / Game Over Result Screen ----
  function showResult(isVictory) {
    const won = Boolean(isVictory);
    const level = Math.max(1, Math.floor(Number(state?.level) || 1));
    const score = Math.max(0, Math.floor(Number(state?.score) || 0));
    const runCoins = Math.max(0, Math.floor(Number(state?.runCoins) || 0));
    const kills = Math.max(0, Math.floor(Number(state?.kills) || 0));
    const peakSquad = Math.max(
      1,
      Math.floor(Number(state?.peakSquad) || 1),
      Math.floor(Number(state?.squadCount) || 0)
    );
    const bestScore = Number.isFinite(upgrades?.data?.bestScore) ? upgrades.data.bestScore : 0;
    const isNewRecord = score > 0 && score >= bestScore;
    const mode = state?.mode || 'campaign';
    const isAdBot = Boolean(state?.adBotMode || mode === 'adbot');

    if (dom.screenResult && dom.screenResult.classList) {
      dom.screenResult.classList.toggle('is-gameover', !won);
      dom.screenResult.classList.toggle('gameover', !won);
    }

    if (dom.resultTitle) {
      dom.resultTitle.textContent = won ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ';
    }

    if (dom.resultSubtitle) {
      if (won) {
        if (isNewRecord) {
          dom.resultSubtitle.textContent = `Волна ${level} зачищена · Новый рекорд!`;
        } else {
          dom.resultSubtitle.textContent = `Волна ${level} зачищена · Босс повержен!`;
        }
      } else if (isAdBot) {
        dom.resultSubtitle.textContent = 'Бот из рекламы снова всё слил';
      } else if (isNewRecord) {
        dom.resultSubtitle.textContent = `Волна ${level} · Новый рекорд!`;
      } else {
        dom.resultSubtitle.textContent = `Волна ${level} · Прокачай отряд и попробуй снова`;
      }
    }

    // 4 crisp stat cards inside 2-column #result-stats grid
    if (dom.resultStats) {
      dom.resultStats.innerHTML = '';
      const stats = [
        { label: isNewRecord ? 'ОЧКИ · РЕКОРД' : 'ОЧКИ', value: formatNumber(score), color: isNewRecord ? LIME : WHITE },
        { label: 'МОНЕТЫ', value: `+${formatNumber(runCoins)}`, color: GOLD },
        { label: 'ПОВЕРЖЕНО', value: formatNumber(kills), color: WHITE },
        { label: 'МАКС ОТРЯД', value: formatNumber(peakSquad), color: SQUAD_BLUE },
      ];

      for (let i = 0; i < stats.length; i += 1) {
        const s = stats[i];
        const card = createEl('div', 'result-stat');
        if (!card) continue;
        const lbl = createEl('span', 'result-stat-label', s.label);
        const val = createEl('span', 'result-stat-value', s.value);
        if (val && val.style && s.color) {
          val.style.color = s.color;
        }
        if (lbl) card.appendChild(lbl);
        if (val) card.appendChild(val);
        dom.resultStats.appendChild(card);
      }
    }

    // Show #btn-next on Victory in campaign (and adbot); hide on Game Over or Endless
    const showNext = won && mode !== 'endless';
    toggleHidden(dom.btnNext, !showNext);
    if (showNext && dom.btnNext) {
      const labelSpan = dom.btnNext.querySelector?.('span:not(.btn-sheen)');
      if (labelSpan) {
        labelSpan.textContent = level >= 5 ? `ВОЛНА ${level + 1}` : 'СЛЕДУЮЩАЯ ВОЛНА';
      }
    }

    // Reset share button text if previously changed to "СКОПИРОВАНО!"
    shareResetTimeout = clearTimeoutSafe(shareResetTimeout);
    if (dom.btnShare && shareOriginalText) {
      const span = dom.btnShare.querySelector?.('span');
      if (span) span.textContent = shareOriginalText;
    }

    hideBannerImmediate();
    hideBossBarImmediate();
    updateMenuStats();
    showScreen('result');
  }

  // ---- Reset HUD for fresh run ----
  function reset() {
    displayProgress = 0;
    lastProgressPct = -1;
    lastLevelText = '';
    lastModeTagText = null;
    lastModeTagVisible = false;

    lastSquadCount = -1;
    squadFlashTimer = 0;
    squadFlashColor = '';
    if (dom.hudSquad && dom.hudSquad.style) {
      dom.hudSquad.style.color = '';
    }
    if (hudSquadPill && hudSquadPill.style) {
      hudSquadPill.style.borderColor = '';
    }

    lastCoins = -1;
    lastWeaponId = '';
    lastCombo = -1;
    lastComboVisible = false;

    clearDriveVisuals();
    hideBannerImmediate();
    hideBossBarImmediate();
    showTutorialFresh();

    setMutedUI(Boolean(state?.muted));
    syncLevelAndMode(true);
    syncProgressBar(0, true);
    syncSquadCounter(true);
    syncCoinsCounter(true);
    syncWeaponBadge(true);
    syncComboBadge(true);
    syncDriveVisuals(0, true);
    updateMenuStats();
  }

  // ---- Shop click delegation ----
  if (dom.shopList && typeof dom.shopList.addEventListener === 'function') {
    const onShopClick = (e) => {
      const target = e?.target;
      const btn = target && typeof target.closest === 'function'
        ? target.closest('.shop-buy-btn[data-upgrade-id]')
        : null;
      if (!btn || btn.disabled) return;

      const id = btn.getAttribute('data-upgrade-id');
      if (!id || typeof upgrades?.buy !== 'function') return;

      const ok = upgrades.buy(id);
      if (ok) {
        if (state && Number.isFinite(upgrades?.data?.coins)) {
          state.coins = upgrades.data.coins;
        }
        renderShop();
        updateMenuStats();
        triggerPop(dom.shopCoins, 'shop-coins', 80);
        events?.emit?.('shop:buy', {
          id,
          coins: upgrades?.data?.coins ?? 0,
        });
      } else {
        try {
          telegram?.haptic?.('error');
        } catch {
          // ignore haptic errors
        }
      }
    };
    dom.shopList.addEventListener('click', onShopClick);
    cleanups.push(() => dom.shopList.removeEventListener('click', onShopClick));
  }

  // ---- Instant tutorial dismissal on first steering input ----
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    const onKeyDown = (e) => {
      if (!tutorialVisible || state?.phase !== 'playing') return;
      const code = e?.code || '';
      const key = e?.key || '';
      if (
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'KeyA' ||
        code === 'KeyD' ||
        key === 'ArrowLeft' ||
        key === 'ArrowRight' ||
        key === 'a' ||
        key === 'd' ||
        key === 'A' ||
        key === 'D' ||
        key === 'ф' ||
        key === 'в'
      ) {
        hideTutorial(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, { passive: true });
    cleanups.push(() => window.removeEventListener('keydown', onKeyDown));
  }

  const dragTarget = dom.gameContainer || (typeof window !== 'undefined' ? window : null);
  if (dragTarget && typeof dragTarget.addEventListener === 'function') {
    const onPointerDown = (e) => {
      if (!tutorialVisible || state?.phase !== 'playing') return;
      pointerDownX = Number.isFinite(e?.clientX) ? e.clientX : null;
    };
    const onPointerMove = (e) => {
      if (!tutorialVisible || state?.phase !== 'playing' || pointerDownX === null) return;
      if (Number.isFinite(e?.clientX) && Math.abs(e.clientX - pointerDownX) >= TUTORIAL_POINTER_DRAG_PX) {
        pointerDownX = null;
        hideTutorial(false);
      }
    };
    const onPointerUp = () => {
      pointerDownX = null;
    };

    dragTarget.addEventListener('pointerdown', onPointerDown, { passive: true });
    dragTarget.addEventListener('pointermove', onPointerMove, { passive: true });
    dragTarget.addEventListener('pointerup', onPointerUp, { passive: true });
    dragTarget.addEventListener('pointercancel', onPointerUp, { passive: true });
    cleanups.push(() => {
      dragTarget.removeEventListener('pointerdown', onPointerDown);
      dragTarget.removeEventListener('pointermove', onPointerMove);
      dragTarget.removeEventListener('pointerup', onPointerUp);
      dragTarget.removeEventListener('pointercancel', onPointerUp);
    });
  }

  // ---- EventBus subscriptions ----
  function bindEvent(eventName, handler) {
    if (!events || typeof events.on !== 'function') return;
    const unsub = events.on(eventName, handler);
    if (typeof unsub === 'function') {
      cleanups.push(unsub);
    } else if (typeof events.off === 'function') {
      cleanups.push(() => events.off(eventName, handler));
    }
  }

  bindEvent('weapon:pickup', (payload) => {
    const weaponId = payload?.weaponId || payload?.id || state?.weaponId || 'pistol';
    const ruName = (typeof payload?.ruName === 'string' && payload.ruName.trim())
      || (typeof payload?.name === 'string' && payload.name.trim())
      || resolveWeaponName(weaponId);
    const accent = resolveWeaponAccent(weaponId, payload?.color);

    syncWeaponBadge(true, accent, weaponId);
    if (dom.hudWeapon) {
      dom.hudWeapon.textContent = ruName.toUpperCase();
    }
    announce(`${ruName.toUpperCase()}!`, accent, 2.0);
  });

  bindEvent('buff:trigger', (payload) => {
    const buffId = payload?.buffId || payload?.id || payload?.type || '';
    const preset = BUFF_ANNOUNCEMENTS[buffId];
    if (preset) {
      announce(preset.text, preset.color, 1.9);
      return;
    }
    const def = MEME_BUFFS[buffId];
    const label = (typeof payload?.ruName === 'string' && payload.ruName.trim())
      || (typeof payload?.name === 'string' && payload.name.trim())
      || def?.ruName
      || 'СУПЕР-БАФФ';
    const color = payload?.color ?? def?.color ?? LIME;
    const text = label.endsWith('!') ? label.toUpperCase() : `${label.toUpperCase()}!`;
    announce(text, toCssColor(color, LIME), 1.9);
  });

  bindEvent('boss:spawn', (payload) => {
    const bossName = resolveBossName(payload, state);
    const maxHp = payload?.maxHp ?? state?.bossMaxHp ?? 1;
    const hp = payload?.hp ?? state?.bossHp ?? maxHp;
    showBossBar(bossName, hp, maxHp, false);
    announce('МЕГА-БОСС!', CRIMSON, 2.1);
  });

  bindEvent('boss:phase', (payload) => {
    lastBossRage = true;
    if (dom.hudBossBar && dom.hudBossBar.classList) {
      dom.hudBossBar.classList.add('rage');
    }
    const text = (typeof payload?.text === 'string' && payload.text.trim())
      ? payload.text.trim().toUpperCase()
      : 'ЯРОСТЬ БОССА!';
    announce(text, CRIMSON, 1.9);
  });

  bindEvent('boss:kill', (payload) => {
    bossKilledThisEncounter = true;
    bossBarHideTimer = 0.55;
    if (dom.hudBossBar && dom.hudBossBar.classList) {
      dom.hudBossBar.classList.remove('rage');
    }
    const text = (typeof payload?.text === 'string' && payload.text.trim())
      ? payload.text.trim().toUpperCase()
      : 'БОСС ПОВЕРЖЕН!';
    announce(text, LIME, 2.1);
  });

  bindEvent('level:complete', (payload) => {
    const lvl = Math.max(1, Math.floor(Number(payload?.level ?? state?.level) || 1));
    announce(`ВОЛНА ${lvl} ПРОЙДЕНА!`, LIME, 2.0);
  });

  bindEvent('squad:change', () => {
    syncSquadCounter(false);
  });

  bindEvent('drive:up', (payload) => {
    triggerDriveFlash();
    syncDriveVisuals(0, false);
    triggerPop(dom.hudDrivePill, 'drive-pill', 100);

    const lvl = Number.isFinite(payload?.level)
      ? payload.level
      : (Number.isFinite(payload?.driveLevel) ? payload.driveLevel : (state?.driveLevel || 1));
    const tierDef = lvl >= 2 ? DRIVE_TIER_2 : DRIVE_TIER_1;
    const label = (typeof payload?.label === 'string' && payload.label.trim())
      ? payload.label.trim().toUpperCase()
      : (tierDef.label || (lvl >= 2 ? 'ТУРБО-ДРАЙВ!' : 'ДРАЙВ!'));
    const accent = lvl >= 2 ? SQUAD_BLUE : LIME;

    // Avoid clobbering a freshly shown boss/weapon banner
    if (!bannerActive || bannerTimer < 0.75) {
      announce(label, accent, 1.45);
    }
  });

  bindEvent('game:start', () => {
    reset();
  });

  bindEvent('telegram:cloudLoad', () => {
    updateMenuStats();
    if (currentScreen === 'shop') {
      renderShop();
    } else if (currentScreen === 'leaders' || currentScreen === 'leaderboard') {
      renderLeaderboard();
    }
  });

  bindEvent('telegram:shared', (payload) => {
    if (payload?.method === 'clipboard' && dom.btnShare) {
      const span = dom.btnShare.querySelector?.('span');
      if (span) {
        if (!shareOriginalText) shareOriginalText = span.textContent || 'ПОДЕЛИТЬСЯ В ТГ';
        span.textContent = 'СКОПИРОВАНО В БУФЕР!';
        shareResetTimeout = clearTimeoutSafe(shareResetTimeout);
        shareResetTimeout = setTimeout(() => {
          span.textContent = shareOriginalText;
          shareResetTimeout = null;
        }, 1800);
      }
    }
  });

  // ---- Initial menu hydration ----
  updateMenuStats();
  setMutedUI(Boolean(state?.muted));

  function dispose() {
    bannerFallbackTimeout = clearTimeoutSafe(bannerFallbackTimeout);
    tutorialFallbackTimeout = clearTimeoutSafe(tutorialFallbackTimeout);
    shareResetTimeout = clearTimeoutSafe(shareResetTimeout);
    clearDriveVisuals();
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      try {
        fn();
      } catch {
        // ignore cleanup errors
      }
    }
  }

  return {
    showScreen,
    update,
    announce,
    renderShop,
    renderLeaderboard,
    showResult,
    hideTutorial,
    reset,
    updateMenuStats,
    setModeActive,
    setMutedUI,
    dispose,
  };
}

export default createHud;
