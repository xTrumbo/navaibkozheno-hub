// Throne Rush («Война за трон») — Mobile-First Dirty-Checked HUD & Screens
// Brutal TG Minimal + Iconic Gold Coin Pill (zero layout thrash, headless-safe)
// Pure ES module (zero external dependencies)

const LIME = '#C6FF2E';
const GOLD = '#FFD23F';
const CRIMSON = '#FF2B55';
const WHITE = '#FAFCFF';
const ROYAL_BLUE = '#4DA3FF';

const WHIRLWIND_COOLDOWN_FALLBACK = 6.0;
const RALLY_COOLDOWN_FALLBACK = 15.0;
const TUTORIAL_AUTO_HIDE_SEC = 4.2;
const TUTORIAL_FADE_MS = 300;
const BANNER_DEFAULT_DURATION = 1.9;
const BANNER_FADE_SEC = 0.28;
const JOYSTICK_KNOB_MAX_PX = 30;

const COIN_OUTLINE_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="9.2" stroke-width="2.4"></circle>' +
  '<circle cx="12" cy="12" r="5.4" stroke-width="1.3" opacity="0.55"></circle>' +
  '<line x1="12" y1="8.2" x2="12" y2="15.8" stroke-width="2.2" stroke-linecap="round"></line>' +
  '</svg>';

const UPGRADE_ICON_SVGS = Object.freeze({
  sword:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M14.5 17.5L3 6V3h3l11.5 11.5"></path><path d="M13 19l6-6"></path><path d="M16 16l4 4"></path><path d="M19 21l2-2"></path></svg>',
  magnet:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M6 15V4h4v11a2 2 0 1 0 4 0V4h4v11a6 6 0 0 1-12 0z"></path><line x1="6" y1="8" x2="10" y2="8"></line><line x1="14" y1="8" x2="18" y2="8"></line></svg>',
  archers:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="8"></circle><circle cx="12" cy="12" r="3"></circle><line x1="12" y1="2" x2="12" y2="5"></line><line x1="12" y1="19" x2="12" y2="22"></line></svg>',
  keep:
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
    '<path d="M3 21h18v-2h-1V9h1V7h-3V3h-2v2h-2V3h-4v2H8V3H6v4H3v2h1v10H3v2zm7-4v-4h4v4h-4z"></path></svg>',
  start_gold:
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
    '<path d="M5 17L7 7l5 4 5-4 2 10H5zm1 2h12v2H6v-2z"></path></svg>',
});

const MODE_HINTS = Object.freeze({
  campaign: '[ 5 ВОЛН ОСАДЫ · ЗАЩИТИ РАТУШУ · СНЕСИ БОССА ]',
  endless: '[ БЕСКОНЕЧНАЯ ОСАДА · РЕКОРД ВОЛН И ЗОЛОТА ]',
  adbot: '[ РЕЖИМ ТОГО САМОГО БОТА ИЗ РЕКЛАМЫ ]',
});

const BUILDING_LABELS = Object.freeze({
  archer_tower: 'БАШНЯ ЛУЧНИКОВ',
  barricade: 'БАРРИКАДА',
  catapult: 'КАТАПУЛЬТА',
  barracks: 'КАЗАРМА',
  keep_upgrade: 'РАТУША',
  pad_left_stairs: 'БАШНЯ ЛУЧНИКОВ',
  pad_barricade: 'БАРРИКАДА',
  pad_catapult: 'КАТАПУЛЬТА',
  pad_barracks: 'КАЗАРМА',
  pad_keep: 'РАТУША',
  tower_right_stairs: 'БАШНЯ ЛУЧНИКОВ',
  tower_outpost: 'ПЕРЕДОВАЯ БАШНЯ',
});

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

function formatNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  const rounded = Math.round(num);
  const sign = rounded < 0 ? '-' : '';
  const digits = String(Math.abs(rounded));
  let out = '';
  for (let i = 0; i < digits.length; i += 1) {
    const rev = digits.length - i;
    if (i > 0 && rev % 3 === 0) out += '\u00A0';
    out += digits[i];
  }
  return sign + out;
}

function toCssColor(color, fallback = LIME) {
  if (typeof color === 'string' && color.trim()) return color.trim();
  if (typeof color === 'number' && Number.isFinite(color)) {
    const hex = Math.max(0, Math.min(0xffffff, Math.floor(color)))
      .toString(16)
      .padStart(6, '0');
    return `#${hex}`;
  }
  return fallback;
}

function toggleHidden(el, hidden) {
  if (!el || !el.classList) return;
  el.classList.toggle('hidden', Boolean(hidden));
}

function resolveBuildingLabel(payload) {
  if (!payload || typeof payload !== 'object') return 'ПОСТРОЙКА';
  if (typeof payload.ruName === 'string' && payload.ruName.trim()) {
    return payload.ruName.trim().toUpperCase();
  }
  if (typeof payload.label === 'string' && payload.label.trim()) {
    return payload.label.trim().toUpperCase();
  }
  if (typeof payload.name === 'string' && payload.name.trim()) {
    const key = payload.name.trim().toLowerCase();
    if (BUILDING_LABELS[key]) return BUILDING_LABELS[key];
    return payload.name.trim().toUpperCase();
  }
  const typeKey = payload.type || payload.padType || payload.padId || payload.id || '';
  if (BUILDING_LABELS[typeKey]) return BUILDING_LABELS[typeKey];
  return 'БАШНЯ';
}

export function createHud({ state, events, telegram, upgrades, callbacks = {} } = {}) {
  const dom = {
    hud: byId('hud'),
    screenMenu: byId('screen-menu'),
    screenPause: byId('screen-pause'),
    screenResult: byId('screen-result'),
    modalUpgrades: byId('modal-upgrades'),

    // Top HUD
    btnHubBack: byId('btn-hub-back'),
    hudKeepCard: byId('hud-keep-card'),
    hudWave: byId('hud-wave'),
    hudEnemyCount: byId('hud-enemy-count'),
    hudKeepFill: byId('hud-keep-fill'),
    hudKeepHp: byId('hud-keep-hp'),
    btnMute: byId('btn-mute'),
    btnPause: byId('btn-pause'),
    hudModeTag: byId('hud-mode-tag'),
    hudKingStatus: byId('hud-king-status'),
    hudCoinPill: byId('hud-coin-pill'),
    hudCoins: byId('hud-coins'),

    // Boss & Banner
    hudBossBar: byId('hud-boss-bar'),
    hudBossName: byId('hud-boss-name'),
    hudBossHpText: byId('hud-boss-hp-text'),
    hudBossFill: byId('hud-boss-fill'),
    hudBanner: byId('hud-banner'),

    // Joystick, Tutorial & Skills
    hudJoystick: byId('hud-joystick'),
    hudJoystickKnob: byId('hud-joystick-knob'),
    hudTutorial: byId('hud-tutorial'),
    btnWhirlwind: byId('btn-whirlwind'),
    whirlwindCdFill: byId('whirlwind-cd-fill'),
    whirlwindCdText: byId('whirlwind-cd-text'),
    btnRally: byId('btn-rally'),
    rallyCdFill: byId('rally-cd-fill'),
    rallyCdText: byId('rally-cd-text'),

    // Menu & Upgrades
    btnMenuHubBack: byId('btn-menu-hub-back'),
    menuPlayerName: byId('menu-player-name'),
    menuBestWave: byId('menu-best-wave'),
    menuBestScore: byId('menu-best-score'),
    menuModeHint: byId('menu-mode-hint'),
    modePills: queryAll('.mode-pill[data-mode]'),
    btnPlay: byId('btn-play'),
    btnUpgrades: byId('btn-upgrades'),
    upgradesBadgeDot: byId('upgrades-badge-dot'),
    upgradesCoins: byId('upgrades-coins'),
    upgradesList: byId('upgrades-list'),
    btnUpgradesClose: byId('btn-upgrades-close'),

    // Pause
    btnResume: byId('btn-resume'),
    btnRestart: byId('btn-restart'),
    btnToMenu: byId('btn-to-menu'),
    btnPauseHub: byId('btn-pause-hub'),

    // Result
    resultTitle: byId('result-title'),
    resultSubtitle: byId('result-subtitle'),
    resultStats: byId('result-stats'),
    btnRetry: byId('btn-retry'),
    btnEndless: byId('btn-endless'),
    btnShare: byId('btn-share'),
    btnResultMenu: byId('btn-result-menu'),
    btnResultHub: byId('btn-result-hub'),
  };

  const keepTrack = dom.hudKeepFill?.parentElement || null;

  // ---- Dirty-checked cached HUD values ----
  let lastWaveText = '';
  let lastEnemyCount = -1;
  let lastKeepPct = -1;
  let lastKeepTier = '';
  let keepHitTimer = 0;

  let lastCoins = -1;
  let coinPopTimer = 0;
  let coinPopCooldown = 0;

  let lastModeTagVisible = false;
  let lastModeTagText = '';
  let lastKingRespawnText = '';
  let lastMuted = null;
  let lastFromHub = null;

  // Whirlwind & Rally cached state
  let lastWhirlwindReady = null;
  let lastWhirlwindPct = -1;
  let lastWhirlwindText = '';
  let lastRallyState = '';
  let lastRallyPct = -1;
  let lastRallyText = '';
  let upgradesStore = upgrades || null;

  // Boss HUD cached state
  let bossVisible = false;
  let bossKilledFlag = false;
  let bossHideTimer = 0;
  let displayBossRatio = 1;
  let lastBossPct = -1;
  let lastBossName = '';
  let lastBossHpStr = '';

  // Banner cached state
  let bannerActive = false;
  let bannerTimer = 0;
  let bannerFallbackTimeout = null;

  // Tutorial hint state
  let tutorialVisible = true;
  let tutorialFading = false;
  let tutorialElapsed = 0;
  let tutorialFadeRemaining = 0;
  let tutorialStartX = 0;
  let tutorialStartZ = 0;
  let tutorialFallbackTimeout = null;

  // Joystick cached state
  let lastJoyVisible = false;
  let lastJoyBaseTransform = '';
  let lastJoyKnobTransform = '';

  // Share feedback timeout
  let shareResetTimeout = null;
  let shareOriginalText = '';

  const cleanups = [];

  function clearTimeoutSafe(id) {
    if (id !== null && id !== undefined) clearTimeout(id);
    return null;
  }

  function triggerCoinPop() {
    if (!dom.hudCoins || !dom.hudCoins.classList) return;
    if (coinPopCooldown > 0) return;
    coinPopCooldown = 0.14;
    coinPopTimer = 0.25;

    dom.hudCoins.classList.remove('pop');
    try {
      void dom.hudCoins.offsetWidth;
    } catch {
      // headless safe
    }
    dom.hudCoins.classList.add('pop');
  }

  // ---- From-Hub Return Buttons ----
  function setFromHub(enabled) {
    const isHub = Boolean(enabled);
    if (lastFromHub === isHub) return;
    lastFromHub = isHub;
    toggleHidden(dom.btnHubBack, !isHub);
    toggleHidden(dom.btnMenuHubBack, !isHub);
    toggleHidden(dom.btnPauseHub, !isHub);
    toggleHidden(dom.btnResultHub, !isHub);
  }

  // ---- Mute Sync ----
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

  // ---- Menu Hydration & Mode Selector ----
  function setModeActive(mode) {
    const activeMode = typeof mode === 'string' && mode ? mode : (state?.mode || 'campaign');
    for (let i = 0; i < dom.modePills.length; i += 1) {
      const pill = dom.modePills[i];
      const pillMode = pill.getAttribute ? pill.getAttribute('data-mode') : pill.dataset?.mode;
      const selected = pillMode === activeMode;
      if (pill.classList) {
        pill.classList.toggle('is-active', selected);
        pill.classList.toggle('active', selected);
      }
      if (typeof pill.setAttribute === 'function') {
        pill.setAttribute('aria-pressed', selected ? 'true' : 'false');
      }
    }
    if (dom.menuModeHint && MODE_HINTS[activeMode]) {
      dom.menuModeHint.textContent = MODE_HINTS[activeMode];
    }
  }

  function readMetaFallback() {
    if (telegram && typeof telegram.loadData === 'function') {
      try {
        const saved = telegram.loadData('meta_v1', null);
        if (saved && typeof saved === 'object') return saved;
      } catch {
        // fallback below
      }
    }
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage?.getItem('navaibkozheno_throne_rush:meta_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
      } catch {
        // ignore storage errors
      }
    }
    return null;
  }

  function updateMenuStats(metaOverride = null) {
    let user = null;
    try {
      user = telegram?.getUser?.() || null;
    } catch {
      user = null;
    }
    if (dom.menuPlayerName) {
      const first = typeof user?.firstName === 'string' ? user.firstName.trim() : '';
      const uname = typeof user?.username === 'string' ? user.username.replace(/^@+/, '').trim() : '';
      dom.menuPlayerName.textContent = (first && first !== 'Игрок')
        ? first
        : (uname ? `@${uname}` : 'Король');
    }

    const meta = metaOverride || readMetaFallback();
    const bestWave = Math.max(1, Math.floor(Number(meta?.bestWave ?? state?.bestWave ?? 1) || 1));
    const bestScore = Math.max(0, Math.floor(Number(meta?.bestScore ?? state?.bestScore ?? 0) || 0));

    if (dom.menuBestWave) {
      dom.menuBestWave.textContent = String(bestWave);
    }
    if (dom.menuBestScore) {
      dom.menuBestScore.textContent = formatNumber(bestScore);
    }

    setModeActive(state?.mode || 'campaign');
    setFromHub(Boolean(state?.isFromHub));
    updateUpgradesBadge();
  }

  function updateUpgradesBadge() {
    if (!dom.upgradesBadgeDot) return;
    if (!upgradesStore || typeof upgradesStore.getDefs !== 'function') {
      toggleHidden(dom.upgradesBadgeDot, true);
      return;
    }
    const defs = upgradesStore.getDefs() || [];
    const bank = Number(upgradesStore.data?.coins) || 0;
    let canBuyAny = false;
    for (let i = 0; i < defs.length; i += 1) {
      const cost = upgradesStore.getCost?.(defs[i].id);
      if (Number.isFinite(cost) && cost > 0 && bank >= cost) {
        canBuyAny = true;
        break;
      }
    }
    toggleHidden(dom.upgradesBadgeDot, !canBuyAny);
  }

  function renderUpgrades(overrideStore = null) {
    if (overrideStore) upgradesStore = overrideStore;
    const store = upgradesStore;
    const bank = Math.max(0, Math.floor(Number(store?.data?.coins ?? readMetaFallback()?.coins ?? 0) || 0));

    if (dom.upgradesCoins) {
      dom.upgradesCoins.textContent = formatNumber(bank);
    }
    updateUpgradesBadge();

    const listEl = dom.upgradesList;
    if (!listEl) return;
    listEl.innerHTML = '';

    const defs = typeof store?.getDefs === 'function' ? store.getDefs() : [];
    if (!Array.isArray(defs) || defs.length === 0) {
      const empty = createEl('div', 'upgrade-desc', 'Заработай золото в бою для прокачки Короля');
      if (empty) {
        empty.style.textAlign = 'center';
        empty.style.padding = '18px 8px';
        listEl.appendChild(empty);
      }
      return;
    }

    for (let i = 0; i < defs.length; i += 1) {
      const def = defs[i];
      if (!def) continue;
      const lvl = Math.max(0, Math.floor(Number(store.getLevel?.(def.id)) || 0));
      const maxLvl = Math.max(1, Math.floor(Number(def.maxLevel) || 5));
      const isMaxed = lvl >= maxLvl;
      const cost = isMaxed ? null : store.getCost?.(def.id);
      const canAfford = !isMaxed && Number.isFinite(cost) && cost > 0 && bank >= cost;

      const card = createEl('div', isMaxed ? 'upgrade-item is-maxed' : 'upgrade-item');
      if (!card) continue;

      const iconWrap = createEl('div', 'upgrade-icon');
      if (iconWrap) {
        const key = def.iconKey || def.id;
        iconWrap.innerHTML = UPGRADE_ICON_SVGS[key] || UPGRADE_ICON_SVGS.sword;
        card.appendChild(iconWrap);
      }

      const info = createEl('div', 'upgrade-info');
      if (info) {
        const head = createEl('div', 'upgrade-head');
        if (head) {
          head.appendChild(createEl('span', 'upgrade-name', def.ruName || def.name || def.id));
          head.appendChild(createEl('span', 'upgrade-level', isMaxed ? 'МАКС' : `Ур.${lvl}/${maxLvl}`));
          info.appendChild(head);
        }
        info.appendChild(createEl('div', 'upgrade-desc', def.desc || def.description || ''));

        const dots = createEl('div', 'upgrade-dots');
        if (dots) {
          for (let d = 0; d < maxLvl; d += 1) {
            dots.appendChild(createEl('span', d < lvl ? 'upgrade-dot filled' : 'upgrade-dot'));
          }
          info.appendChild(dots);
        }
        card.appendChild(info);
      }

      const btn = createEl('button', isMaxed ? 'btn-upgrade-buy is-maxed' : 'btn-upgrade-buy');
      if (btn) {
        btn.type = 'button';
        if (typeof btn.setAttribute === 'function') {
          btn.setAttribute('data-upgrade-id', String(def.id));
        }
        if (isMaxed) {
          btn.disabled = true;
          btn.textContent = 'МАКС';
        } else {
          btn.disabled = !canAfford;
          if (!canAfford && btn.classList) btn.classList.add('is-disabled');
          btn.innerHTML = `${COIN_OUTLINE_SVG}<span>${formatNumber(cost)}</span>`;
        }
        card.appendChild(btn);
      }

      listEl.appendChild(card);
    }
  }

  // ---- Screen Switching ----
  function showScreen(name) {
    const key = String(name || 'menu').toLowerCase();

    switch (key) {
      case 'menu':
        setJoystick(null);
        hideBannerImmediate();
        updateMenuStats();
        toggleHidden(dom.hud, true);
        toggleHidden(dom.modalUpgrades, true);
        toggleHidden(dom.screenPause, true);
        toggleHidden(dom.screenResult, true);
        toggleHidden(dom.screenMenu, false);
        break;

      case 'upgrades':
      case 'shop':
        renderUpgrades();
        toggleHidden(dom.screenPause, true);
        toggleHidden(dom.screenResult, true);
        toggleHidden(dom.modalUpgrades, false);
        break;

      case 'hud':
      case 'playing':
      case 'game':
        toggleHidden(dom.screenMenu, true);
        toggleHidden(dom.modalUpgrades, true);
        toggleHidden(dom.screenPause, true);
        toggleHidden(dom.screenResult, true);
        toggleHidden(dom.hud, false);
        setMutedUI(Boolean(state?.muted));
        setFromHub(Boolean(state?.isFromHub));
        break;

      case 'pause':
      case 'paused':
        setJoystick(null);
        toggleHidden(dom.screenMenu, true);
        toggleHidden(dom.modalUpgrades, true);
        toggleHidden(dom.screenResult, true);
        toggleHidden(dom.hud, false);
        toggleHidden(dom.screenPause, false);
        break;

      case 'result':
      case 'victory':
      case 'gameover':
        setJoystick(null);
        toggleHidden(dom.hud, true);
        toggleHidden(dom.screenMenu, true);
        toggleHidden(dom.modalUpgrades, true);
        toggleHidden(dom.screenPause, true);
        if (dom.screenResult && dom.screenResult.classList && (key === 'victory' || key === 'gameover')) {
          const isLose = key === 'gameover';
          dom.screenResult.classList.toggle('is-gameover', isLose);
          dom.screenResult.classList.toggle('gameover', isLose);
        }
        toggleHidden(dom.screenResult, false);
        break;

      case 'none':
        setJoystick(null);
        toggleHidden(dom.hud, true);
        toggleHidden(dom.screenMenu, true);
        toggleHidden(dom.modalUpgrades, true);
        toggleHidden(dom.screenPause, true);
        toggleHidden(dom.screenResult, true);
        break;

      default:
        break;
    }
  }

  // ---- Center Banner Announcements ----
  function hideBannerImmediate() {
    bannerActive = false;
    bannerTimer = 0;
    bannerFallbackTimeout = clearTimeoutSafe(bannerFallbackTimeout);
    if (dom.hudBanner) {
      if (dom.hudBanner.style) dom.hudBanner.style.opacity = '';
      toggleHidden(dom.hudBanner, true);
    }
  }

  function announce(text, accentColor = LIME, duration = BANNER_DEFAULT_DURATION) {
    if (!text) return;
    const msg = String(text).trim();
    if (!msg) return;

    const accent = toCssColor(accentColor, LIME);
    const dur = Number.isFinite(Number(duration)) && Number(duration) > 0.3
      ? Number(duration)
      : BANNER_DEFAULT_DURATION;

    bannerActive = true;
    bannerTimer = dur;
    bannerFallbackTimeout = clearTimeoutSafe(bannerFallbackTimeout);

    const el = dom.hudBanner;
    if (!el) return;

    el.textContent = msg;
    if (el.style) {
      if (typeof el.style.setProperty === 'function') {
        el.style.setProperty('--banner-accent', accent);
      }
      el.style.borderColor = accent;
      el.style.opacity = '1';
      el.style.animation = 'none';
    }
    toggleHidden(el, false);
    try {
      void el.offsetWidth;
    } catch {
      // headless safe
    }
    if (el.style) el.style.animation = '';

    if (state?.phase !== 'playing') {
      bannerFallbackTimeout = setTimeout(() => {
        hideBannerImmediate();
      }, Math.round(dur * 1000));
    }
  }

  // ---- Boss Health Bar ----
  function showBossBar(nameText, hp, maxHp) {
    bossVisible = true;
    bossKilledFlag = false;
    bossHideTimer = 0;

    const safeMax = Number.isFinite(Number(maxHp)) && Number(maxHp) > 0 ? Number(maxHp) : 1;
    const safeHp = clamp(Number.isFinite(Number(hp)) ? Number(hp) : safeMax, 0, safeMax);
    displayBossRatio = clamp(safeHp / safeMax, 0, 1);
    lastBossPct = -1;

    const bossLabel = (typeof nameText === 'string' && nameText.trim())
      ? nameText.trim().toUpperCase()
      : 'АЛЫЙ ТИТАН';
    if (dom.hudBossName && bossLabel !== lastBossName) {
      lastBossName = bossLabel;
      dom.hudBossName.textContent = bossLabel;
    }
    toggleHidden(dom.hudBossBar, false);
    applyBossBarFill(displayBossRatio, safeHp, safeMax);
  }

  function applyBossBarFill(ratio, hp, maxHp) {
    const pct = Math.round(clamp(ratio, 0, 1) * 1000) / 10;
    if (dom.hudBossFill && dom.hudBossFill.style && pct !== lastBossPct) {
      lastBossPct = pct;
      dom.hudBossFill.style.width = `${pct}%`;
    }
    if (dom.hudBossHpText) {
      const str = `${formatNumber(Math.ceil(Math.max(0, hp)))} / ${formatNumber(Math.ceil(Math.max(1, maxHp)))}`;
      if (str !== lastBossHpStr) {
        lastBossHpStr = str;
        dom.hudBossHpText.textContent = str;
      }
    }
  }

  function hideBossBarImmediate(clearKill = true) {
    bossVisible = false;
    if (clearKill) bossKilledFlag = false;
    bossHideTimer = 0;
    displayBossRatio = 1;
    lastBossPct = -1;
    lastBossName = '';
    lastBossHpStr = '';
    toggleHidden(dom.hudBossBar, true);
  }

  // ---- Virtual Joystick Indicator ----
  function setJoystick(joy) {
    const el = dom.hudJoystick;
    if (!el) return;

    const active = Boolean(joy && joy.active);
    if (!active) {
      if (lastJoyVisible) {
        lastJoyVisible = false;
        toggleHidden(el, true);
      }
      return;
    }

    if (!lastJoyVisible) {
      lastJoyVisible = true;
      toggleHidden(el, false);
    }

    const ox = Math.round(Number(joy.originX ?? joy.baseX ?? 0));
    const oy = Math.round(Number(joy.originY ?? joy.baseY ?? 0));
    const baseTf = `translate3d(${ox}px, ${oy}px, 0)`;
    if (el.style && baseTf !== lastJoyBaseTransform) {
      lastJoyBaseTransform = baseTf;
      el.style.transform = baseTf;
    }

    let kx = 0;
    let ky = 0;
    if (Number.isFinite(joy.dx) && Number.isFinite(joy.dy)) {
      const mag = Math.hypot(joy.dx, joy.dy);
      const norm = mag > 1 ? 1 / mag : 1;
      kx = Math.round(joy.dx * norm * JOYSTICK_KNOB_MAX_PX);
      ky = Math.round(joy.dy * norm * JOYSTICK_KNOB_MAX_PX);
    } else if (Number.isFinite(joy.currentX) && Number.isFinite(joy.currentY)) {
      const rawX = joy.currentX - ox;
      const rawY = joy.currentY - oy;
      const dist = Math.hypot(rawX, rawY);
      const scale = dist > JOYSTICK_KNOB_MAX_PX ? JOYSTICK_KNOB_MAX_PX / dist : 1;
      kx = Math.round(rawX * scale);
      ky = Math.round(rawY * scale);
    }

    const knobTf = `translate3d(${kx}px, ${ky}px, 0)`;
    if (dom.hudJoystickKnob && dom.hudJoystickKnob.style && knobTf !== lastJoyKnobTransform) {
      lastJoyKnobTransform = knobTf;
      dom.hudJoystickKnob.style.transform = knobTf;
    }
  }

  // ---- Tutorial Hint ----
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
    tutorialStartX = Number.isFinite(state?.kingX) ? state.kingX : 0;
    tutorialStartZ = Number.isFinite(state?.kingZ) ? state.kingZ : -2.2;

    const hideImmediate = Boolean(state?.adBotMode || state?.mode === 'adbot' || state?.demoMode);
    if (hideImmediate) {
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

  // ---- Dirty-Checked Per-Frame Sync Helpers ----
  function syncWaveAndKeep(force = false) {
    const wave = Math.max(1, Math.floor(Number(state?.wave) || 1));
    const maxWaves = Math.max(1, Math.floor(Number(state?.maxWaves) || 5));
    const mode = state?.mode || 'campaign';
    const isEndless = mode === 'endless';
    const isAdBot = Boolean(state?.adBotMode || mode === 'adbot');

    const waveText = isEndless ? `ВОЛНА ${wave} · ∞` : `ВОЛНА ${wave}/${maxWaves}`;
    if (force || waveText !== lastWaveText) {
      lastWaveText = waveText;
      if (dom.hudWave) dom.hudWave.textContent = waveText;
    }

    const enemies = Math.max(0, Math.floor(Number(state?.enemyCount) || 0));
    if (force || enemies !== lastEnemyCount) {
      lastEnemyCount = enemies;
      if (dom.hudEnemyCount) dom.hudEnemyCount.textContent = formatNumber(enemies);
    }

    const keepMax = Number.isFinite(state?.keepMaxHp) && state.keepMaxHp > 0 ? state.keepMaxHp : 100;
    const keepHp = clamp(Number.isFinite(state?.keepHp) ? state.keepHp : keepMax, 0, keepMax);
    const keepPct = Math.round((keepHp / keepMax) * 100);
    if (force || keepPct !== lastKeepPct) {
      lastKeepPct = keepPct;
      if (dom.hudKeepFill && dom.hudKeepFill.style) {
        dom.hudKeepFill.style.width = `${keepPct}%`;
      }
      if (keepTrack && typeof keepTrack.setAttribute === 'function') {
        keepTrack.setAttribute('aria-valuenow', String(keepPct));
      }
      if (dom.hudKeepHp) {
        dom.hudKeepHp.textContent = `${keepPct}%`;
      }

      const tier = keepPct <= 30 ? 'danger' : keepPct <= 60 ? 'warn' : 'ok';
      if (tier !== lastKeepTier && dom.hudKeepFill && dom.hudKeepFill.classList) {
        lastKeepTier = tier;
        dom.hudKeepFill.classList.toggle('is-danger', tier === 'danger');
        dom.hudKeepFill.classList.toggle('is-warn', tier === 'warn');
      }
    }

    const tagText = isAdBot ? 'БОТ' : isEndless ? 'ОСАДА ∞' : '';
    const showTag = tagText !== '';
    if (force || showTag !== lastModeTagVisible || tagText !== lastModeTagText) {
      lastModeTagVisible = showTag;
      lastModeTagText = tagText;
      if (dom.hudModeTag) {
        if (showTag) dom.hudModeTag.textContent = tagText;
        toggleHidden(dom.hudModeTag, !showTag);
      }
    }

    const respawnSec = Number(state?.kingRespawnTimer ?? state?.kingRespawn ?? 0);
    const respawnText = Number.isFinite(respawnSec) && respawnSec > 0.05
      ? `КОРОЛЬ ВЕРНЁТСЯ: ${respawnSec.toFixed(1)}с`
      : '';
    if (force || respawnText !== lastKingRespawnText) {
      lastKingRespawnText = respawnText;
      if (dom.hudKingStatus) {
        if (respawnText) dom.hudKingStatus.textContent = respawnText;
        toggleHidden(dom.hudKingStatus, !respawnText);
      }
    }
  }

  function syncCoins(force = false) {
    const coins = Math.max(0, Math.floor(Number(state?.coins) || 0));
    if (!force && coins === lastCoins) return;
    const grew = lastCoins >= 0 && coins > lastCoins;
    lastCoins = coins;
    if (dom.hudCoins) {
      dom.hudCoins.textContent = formatNumber(coins);
    }
    if (grew) {
      triggerCoinPop();
    }
  }

  function syncWhirlwind(force = false) {
    const cd = Math.max(0, Number(state?.whirlwindCd) || 0);
    const maxCd = Number.isFinite(state?.whirlwindMaxCd) && state.whirlwindMaxCd > 0
      ? state.whirlwindMaxCd
      : WHIRLWIND_COOLDOWN_FALLBACK;
    const ready = cd <= 0.02;

    if (force || ready !== lastWhirlwindReady) {
      lastWhirlwindReady = ready;
      if (dom.btnWhirlwind && dom.btnWhirlwind.classList) {
        dom.btnWhirlwind.classList.toggle('is-ready', ready);
        dom.btnWhirlwind.classList.toggle('is-cooldown', !ready);
        dom.btnWhirlwind.disabled = false;
      }
      toggleHidden(dom.whirlwindCdText, ready);
    }

    const fillPct = ready ? 0 : Math.round(clamp(1 - cd / maxCd, 0, 1) * 100);
    if (force || fillPct !== lastWhirlwindPct) {
      lastWhirlwindPct = fillPct;
      if (dom.whirlwindCdFill && dom.whirlwindCdFill.style) {
        dom.whirlwindCdFill.style.height = `${fillPct}%`;
      }
    }

    const cdLabel = ready ? '' : (cd >= 1 ? `${Math.ceil(cd)}` : cd.toFixed(1));
    if (force || cdLabel !== lastWhirlwindText) {
      lastWhirlwindText = cdLabel;
      if (dom.whirlwindCdText) {
        dom.whirlwindCdText.textContent = cdLabel;
      }
    }
  }

  function syncRally(force = false) {
    if (!dom.btnRally) return;
    const activeTimer = Math.max(0, Number(state?.rallyTimer ?? state?.rallyActiveTimer ?? 0) || 0);
    const isActive = activeTimer > 0.05 || Boolean(state?.rallyActive);
    const cd = Math.max(0, Number(state?.rallyCd) || 0);
    const maxCd = Number.isFinite(state?.rallyMaxCd) && state.rallyMaxCd > 0
      ? state.rallyMaxCd
      : RALLY_COOLDOWN_FALLBACK;
    const isReady = !isActive && cd <= 0.02;
    const modeKey = isActive ? 'active' : isReady ? 'ready' : 'cooldown';

    if (force || modeKey !== lastRallyState) {
      lastRallyState = modeKey;
      if (dom.btnRally.classList) {
        dom.btnRally.classList.toggle('is-active', isActive);
        dom.btnRally.classList.toggle('is-ready', isReady);
        dom.btnRally.classList.toggle('is-cooldown', modeKey === 'cooldown');
      }
      toggleHidden(dom.rallyCdText, modeKey !== 'cooldown');
    }

    const fillPct = modeKey === 'cooldown'
      ? Math.round(clamp(1 - cd / maxCd, 0, 1) * 100)
      : 0;
    if (force || fillPct !== lastRallyPct) {
      lastRallyPct = fillPct;
      if (dom.rallyCdFill && dom.rallyCdFill.style) {
        dom.rallyCdFill.style.height = `${fillPct}%`;
      }
    }

    const cdLabel = modeKey === 'cooldown' ? (cd >= 1 ? `${Math.ceil(cd)}` : cd.toFixed(1)) : '';
    if (force || cdLabel !== lastRallyText) {
      lastRallyText = cdLabel;
      if (dom.rallyCdText) dom.rallyCdText.textContent = cdLabel;
    }
  }

  function syncBossBar(dt) {
    const active = Boolean(state?.bossActive);

    if (bossKilledFlag) {
      if (bossVisible) {
        bossHideTimer -= dt;
        const alpha = 1 - Math.exp(-15 * Math.max(dt, 0.016));
        displayBossRatio += (0 - displayBossRatio) * alpha;
        applyBossBarFill(Math.max(0, displayBossRatio), 0, state?.bossMaxHp || 1);
        if (bossHideTimer <= 0) hideBossBarImmediate(false);
      }
      if (!active) bossKilledFlag = false;
      return;
    }

    if (active) {
      const maxHp = Number.isFinite(state?.bossMaxHp) && state.bossMaxHp > 0 ? state.bossMaxHp : 1;
      const hp = clamp(Number.isFinite(state?.bossHp) ? state.bossHp : 0, 0, maxHp);
      const targetRatio = clamp(hp / maxHp, 0, 1);
      const name = state?.bossName || lastBossName || 'АЛЫЙ ТИТАН';

      if (!bossVisible) {
        showBossBar(name, hp, maxHp);
      } else {
        if (dom.hudBossName && name && name.toUpperCase() !== lastBossName) {
          lastBossName = name.toUpperCase();
          dom.hudBossName.textContent = lastBossName;
        }
        if (dt > 0) {
          const alpha = 1 - Math.exp(-14 * dt);
          displayBossRatio += (targetRatio - displayBossRatio) * alpha;
          if (Math.abs(targetRatio - displayBossRatio) < 0.001) displayBossRatio = targetRatio;
        } else {
          displayBossRatio = targetRatio;
        }
        applyBossBarFill(displayBossRatio, hp, maxHp);
      }
      return;
    }

    if (bossVisible) {
      hideBossBarImmediate(true);
    }
  }

  // ---- Per-Frame Update ----
  function update(dt, joystickState) {
    const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;

    setMutedUI(Boolean(state?.muted));
    setFromHub(Boolean(state?.isFromHub));
    syncWaveAndKeep(false);
    syncCoins(false);
    syncWhirlwind(false);
    syncRally(false);
    syncBossBar(stepDt);

    if (joystickState !== undefined) {
      setJoystick(joystickState);
    }

    if (coinPopCooldown > 0) {
      coinPopCooldown = Math.max(0, coinPopCooldown - stepDt);
    }
    if (coinPopTimer > 0) {
      coinPopTimer -= stepDt;
      if (coinPopTimer <= 0) {
        coinPopTimer = 0;
        if (dom.hudCoins && dom.hudCoins.classList) {
          dom.hudCoins.classList.remove('pop');
        }
      }
    }

    if (keepHitTimer > 0) {
      keepHitTimer -= stepDt;
      if (keepHitTimer <= 0) {
        keepHitTimer = 0;
        if (dom.hudKeepCard && dom.hudKeepCard.classList) {
          dom.hudKeepCard.classList.remove('is-hit');
        }
      }
    }

    if (bannerActive && stepDt > 0) {
      bannerTimer -= stepDt;
      if (bannerTimer <= 0) {
        hideBannerImmediate();
      } else if (bannerTimer < BANNER_FADE_SEC && dom.hudBanner && dom.hudBanner.style) {
        const ratio = clamp(bannerTimer / BANNER_FADE_SEC, 0, 1);
        dom.hudBanner.style.opacity = String(Math.round(ratio * 100) / 100);
      }
    }

    if (state?.phase === 'playing') {
      if (tutorialVisible) {
        tutorialElapsed += stepDt;
        const dx = (Number(state?.kingX) || 0) - tutorialStartX;
        const dz = (Number(state?.kingZ) || 0) - tutorialStartZ;
        const moved = Math.hypot(dx, dz) > 0.7 || Boolean(joystickState && joystickState.active);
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

  // ---- Victory / Game Over Screen ----
  function showResult(isVictory, statsOverride = null) {
    const won = Boolean(isVictory);
    const wave = Math.max(1, Math.floor(Number(statsOverride?.wave ?? state?.wave) || 1));
    const kills = Math.max(0, Math.floor(Number(statsOverride?.kills ?? state?.kills) || 0));
    const earnedCoins = Math.max(
      0,
      Math.floor(Number(statsOverride?.totalCoinsEarned ?? state?.totalCoinsEarned ?? state?.coins) || 0)
    );
    const score = Math.max(0, Math.floor(Number(statsOverride?.score ?? state?.score) || 0));
    const mode = state?.mode || 'campaign';
    const isAdBot = Boolean(state?.adBotMode || mode === 'adbot');

    if (dom.screenResult && dom.screenResult.classList) {
      dom.screenResult.classList.toggle('is-gameover', !won);
      dom.screenResult.classList.toggle('gameover', !won);
    }

    if (dom.resultTitle) {
      dom.resultTitle.textContent = won ? 'ПОБЕДА!' : 'ТРОН ПАЛ';
    }

    if (dom.resultSubtitle) {
      if (won) {
        dom.resultSubtitle.textContent = 'Цитадель выстояла · Орда разгромлена!';
      } else if (isAdBot) {
        dom.resultSubtitle.textContent = 'Бот из рекламы снова всё слил';
      } else {
        dom.resultSubtitle.textContent = `Оборона держалась до волны ${wave}`;
      }
    }

    if (dom.resultStats) {
      dom.resultStats.innerHTML = '';
      const cards = [
        { label: 'ВОЛНА', value: String(wave), color: LIME },
        { label: 'ПОВЕРЖЕНО', value: formatNumber(kills), color: WHITE },
        { label: 'ЗОЛОТО', value: formatNumber(earnedCoins), color: GOLD },
        { label: 'СЧЁТ', value: formatNumber(score), color: ROYAL_BLUE },
      ];
      for (let i = 0; i < cards.length; i += 1) {
        const item = cards[i];
        const card = createEl('div', 'result-stat');
        if (!card) continue;
        const lbl = createEl('span', 'result-stat-label', item.label);
        const val = createEl('span', 'result-stat-value', item.value);
        if (val && val.style && item.color) val.style.color = item.color;
        if (lbl) card.appendChild(lbl);
        if (val) card.appendChild(val);
        dom.resultStats.appendChild(card);
      }
    }

    toggleHidden(dom.btnEndless, !(won && mode === 'campaign'));

    shareResetTimeout = clearTimeoutSafe(shareResetTimeout);
    if (dom.btnShare && shareOriginalText) {
      const span = dom.btnShare.querySelector?.('span');
      if (span) span.textContent = shareOriginalText;
    }

    hideBannerImmediate();
    hideBossBarImmediate(true);
    setFromHub(Boolean(state?.isFromHub));
    showScreen('result');
  }

  // ---- Reset HUD ----
  function reset() {
    lastWaveText = '';
    lastEnemyCount = -1;
    lastKeepPct = -1;
    lastKeepTier = '';
    keepHitTimer = 0;
    if (dom.hudKeepCard && dom.hudKeepCard.classList) {
      dom.hudKeepCard.classList.remove('is-hit');
    }

    lastCoins = -1;
    coinPopTimer = 0;
    coinPopCooldown = 0;
    if (dom.hudCoins && dom.hudCoins.classList) {
      dom.hudCoins.classList.remove('pop');
    }

    lastModeTagVisible = false;
    lastModeTagText = '';
    lastKingRespawnText = '';
    lastWhirlwindReady = null;
    lastWhirlwindPct = -1;
    lastWhirlwindText = '';
    lastRallyState = '';
    lastRallyPct = -1;
    lastRallyText = '';

    hideBannerImmediate();
    hideBossBarImmediate(true);
    setJoystick(null);
    showTutorialFresh();

    setMutedUI(Boolean(state?.muted));
    setFromHub(Boolean(state?.isFromHub));
    syncWaveAndKeep(true);
    syncCoins(true);
    syncWhirlwind(true);
    syncRally(true);
  }

  // ---- Interactive DOM Bindings ----
  function bindClick(el, fn, stopPointerProp = false) {
    if (!el || typeof el.addEventListener !== 'function') return;
    if (stopPointerProp) {
      const stop = (e) => {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      };
      el.addEventListener('pointerdown', stop);
      cleanups.push(() => el.removeEventListener('pointerdown', stop));
    }
    if (typeof fn === 'function') {
      el.addEventListener('click', fn);
      cleanups.push(() => el.removeEventListener('click', fn));
    }
  }

  // Mode selector pills
  for (let i = 0; i < dom.modePills.length; i += 1) {
    const pill = dom.modePills[i];
    bindClick(pill, () => {
      const mode = pill.getAttribute ? pill.getAttribute('data-mode') : 'campaign';
      if (state && mode) {
        state.mode = mode;
        state.adBotMode = mode === 'adbot';
      }
      setModeActive(mode);
      callbacks?.onModeChange?.(mode);
    });
  }

  // Menu & Modal buttons (invoke callbacks only when provided so game.js never double-binds)
  bindClick(dom.btnPlay, () => {
    const mode = state?.mode || 'campaign';
    if (typeof callbacks?.onStart === 'function') callbacks.onStart(mode);
    else if (typeof callbacks?.onPlay === 'function') callbacks.onPlay(mode);
  });

  bindClick(dom.btnMute, () => callbacks?.onToggleMute?.(), true);
  bindClick(dom.btnPause, () => callbacks?.onPause?.(), true);
  bindClick(dom.btnResume, () => callbacks?.onResume?.());
  bindClick(dom.btnRestart, () => callbacks?.onRestart?.());
  bindClick(dom.btnToMenu, () => callbacks?.onToMenu?.());
  bindClick(dom.btnRetry, () => callbacks?.onRestart?.());
  bindClick(dom.btnEndless, () => {
    if (typeof callbacks?.onEndless === 'function') callbacks.onEndless();
    else if (typeof callbacks?.onStart === 'function') callbacks.onStart('endless');
  });
  bindClick(dom.btnResultMenu, () => callbacks?.onToMenu?.());

  const handleBackToHub = () => {
    if (typeof callbacks?.onBackToHub === 'function') {
      callbacks.onBackToHub();
    }
  };
  bindClick(dom.btnHubBack, handleBackToHub, true);
  bindClick(dom.btnMenuHubBack, handleBackToHub);
  bindClick(dom.btnPauseHub, handleBackToHub);
  bindClick(dom.btnResultHub, handleBackToHub);

  bindClick(dom.btnShare, () => {
    if (typeof callbacks?.onShare === 'function') {
      callbacks.onShare();
    } else if (telegram && typeof telegram.shareScore === 'function') {
      telegram.shareScore(state?.score || 0, state?.wave || 1);
    }
  });

  // Whirlwind button: immediate pointerdown fire + stopPropagation so canvas joystick won't hijack
  if (dom.btnWhirlwind && typeof dom.btnWhirlwind.addEventListener === 'function') {
    let lastWhirlwindTapMs = -Infinity;
    const fireWhirlwind = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const now = Date.now();
      if (now - lastWhirlwindTapMs < 180) return;
      lastWhirlwindTapMs = now;
      callbacks?.onWhirlwind?.();
    };
    dom.btnWhirlwind.addEventListener('pointerdown', fireWhirlwind);
    dom.btnWhirlwind.addEventListener('click', fireWhirlwind);
    cleanups.push(() => {
      dom.btnWhirlwind.removeEventListener('pointerdown', fireWhirlwind);
      dom.btnWhirlwind.removeEventListener('click', fireWhirlwind);
    });
  }

  // Royal Rally («ЗА ТРОН!») button
  if (dom.btnRally && typeof dom.btnRally.addEventListener === 'function') {
    let lastRallyTapMs = -Infinity;
    const fireRally = (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const now = Date.now();
      if (now - lastRallyTapMs < 180) return;
      lastRallyTapMs = now;
      if (typeof callbacks?.onRally === 'function') {
        callbacks.onRally();
      } else {
        events?.emit?.('input:rally');
      }
    };
    dom.btnRally.addEventListener('pointerdown', fireRally);
    dom.btnRally.addEventListener('click', fireRally);
    cleanups.push(() => {
      dom.btnRally.removeEventListener('pointerdown', fireRally);
      dom.btnRally.removeEventListener('click', fireRally);
    });
  }

  // Upgrades modal trigger, close & delegated buy click
  bindClick(dom.btnUpgrades, () => {
    if (typeof callbacks?.onOpenUpgrades === 'function') {
      callbacks.onOpenUpgrades();
    } else {
      showScreen('upgrades');
    }
  });
  bindClick(dom.btnUpgradesClose, () => {
    if (typeof callbacks?.onCloseUpgrades === 'function') {
      callbacks.onCloseUpgrades();
    } else {
      toggleHidden(dom.modalUpgrades, true);
    }
  });
  if (dom.upgradesList && typeof dom.upgradesList.addEventListener === 'function') {
    const onUpgradeClick = (e) => {
      const target = e?.target;
      const btn = target && typeof target.closest === 'function'
        ? target.closest('.btn-upgrade-buy[data-upgrade-id]')
        : null;
      if (!btn || btn.disabled) return;
      const id = btn.getAttribute('data-upgrade-id');
      if (!id || !upgradesStore || typeof upgradesStore.buy !== 'function') return;
      const ok = upgradesStore.buy(id);
      if (ok) {
        try { telegram?.haptic?.('success'); } catch { /* ignore */ }
        renderUpgrades();
        updateMenuStats();
        callbacks?.onUpgradeBought?.(id);
      } else {
        try { telegram?.haptic?.('error'); } catch { /* ignore */ }
      }
    };
    dom.upgradesList.addEventListener('click', onUpgradeClick);
    cleanups.push(() => dom.upgradesList.removeEventListener('click', onUpgradeClick));
  }

  // ---- EventBus Subscriptions ----
  function bindEvent(eventName, handler) {
    if (!events || typeof events.on !== 'function') return;
    const unsub = events.on(eventName, handler);
    if (typeof unsub === 'function') {
      cleanups.push(unsub);
    } else if (typeof events.off === 'function') {
      cleanups.push(() => events.off(eventName, handler));
    }
  }

  bindEvent('game:start', () => {
    reset();
    showScreen('hud');
  });

  bindEvent('game:pause', () => {
    showScreen('pause');
  });

  bindEvent('game:resume', () => {
    showScreen('hud');
  });

  bindEvent('game:victory', (payload) => {
    showResult(true, payload);
  });

  bindEvent('game:over', (payload) => {
    showResult(false, payload);
  });

  bindEvent('wave:start', (payload) => {
    const wave = Math.max(1, Math.floor(Number(payload?.wave ?? state?.wave) || 1));
    const maxWaves = Math.max(1, Math.floor(Number(state?.maxWaves) || 5));
    const isFinal = state?.mode !== 'endless' && wave === maxWaves;
    const text = isFinal ? `ФИНАЛЬНАЯ ВОЛНА ${wave}!` : `ВОЛНА ${wave}!`;
    announce(text, isFinal ? GOLD : LIME, 1.85);
  });

  bindEvent('wave:clear', (payload) => {
    const wave = Math.max(1, Math.floor(Number(payload?.wave ?? state?.wave) || 1));
    const bonus = Number(payload?.bonusCoins ?? payload?.coins ?? 0);
    const text = bonus > 0 ? `ВОЛНА ${wave} ОТБИТА! +${formatNumber(bonus)}` : `ВОЛНА ${wave} ОТБИТА!`;
    announce(text, LIME, 1.75);
  });

  bindEvent('boss:spawn', (payload) => {
    const bossName = (typeof payload?.ruName === 'string' && payload.ruName.trim())
      || (typeof payload?.name === 'string' && payload.name.trim())
      || state?.bossName
      || 'АЛЫЙ ТИТАН';
    const maxHp = payload?.maxHp ?? state?.bossMaxHp ?? 1;
    const hp = payload?.hp ?? state?.bossHp ?? maxHp;
    showBossBar(bossName, hp, maxHp);
    announce(`${bossName.toUpperCase()}!`, CRIMSON, 2.2);
  });

  bindEvent('boss:kill', (payload) => {
    bossKilledFlag = true;
    bossHideTimer = 0.55;
    const text = (typeof payload?.text === 'string' && payload.text.trim())
      ? payload.text.trim().toUpperCase()
      : 'БОСС ПОВЕРЖЕН!';
    announce(text, GOLD, 2.1);
  });

  bindEvent('pad:built', (payload) => {
    const label = resolveBuildingLabel(payload);
    announce(`ПОСТРОЕНА: ${label}!`, LIME, 1.7);
  });

  bindEvent('pad:upgraded', (payload) => {
    const label = resolveBuildingLabel(payload);
    const lvl = Math.max(2, Math.floor(Number(payload?.level) || 2));
    announce(`${label} УР.${lvl}!`, GOLD, 1.7);
  });

  bindEvent('coin:collect', () => {
    syncCoins(false);
    triggerCoinPop();
  });

  bindEvent('keep:hit', () => {
    keepHitTimer = 0.25;
    if (dom.hudKeepCard && dom.hudKeepCard.classList) {
      dom.hudKeepCard.classList.add('is-hit');
    }
    syncWaveAndKeep(false);
  });

  bindEvent('king:whirlwind', () => {
    syncWhirlwind(true);
  });

  bindEvent('king:rally', () => {
    syncRally(true);
    announce('ЗА ТРОН! +45% ТЕМП БАШЕН!', GOLD, 1.8);
  });

  bindEvent('skills:rally', () => {
    syncRally(true);
    announce('ЗА ТРОН! +45% ТЕМП БАШЕН!', GOLD, 1.8);
  });

  bindEvent('meta:updated', () => {
    updateMenuStats();
    if (dom.modalUpgrades && dom.modalUpgrades.classList && !dom.modalUpgrades.classList.contains('hidden')) {
      renderUpgrades();
    }
  });

  bindEvent('telegram:shared', (payload) => {
    if (payload?.method === 'clipboard' && dom.btnShare) {
      const span = dom.btnShare.querySelector?.('span');
      if (span) {
        if (!shareOriginalText) shareOriginalText = span.textContent || 'ПОДЕЛИТЬСЯ';
        span.textContent = 'СКОПИРОВАНО!';
        shareResetTimeout = clearTimeoutSafe(shareResetTimeout);
        shareResetTimeout = setTimeout(() => {
          span.textContent = shareOriginalText;
          shareResetTimeout = null;
        }, 1800);
      }
    }
  });

  // Initial hydration
  updateMenuStats();
  setMutedUI(Boolean(state?.muted));

  function dispose() {
    bannerFallbackTimeout = clearTimeoutSafe(bannerFallbackTimeout);
    tutorialFallbackTimeout = clearTimeoutSafe(tutorialFallbackTimeout);
    shareResetTimeout = clearTimeoutSafe(shareResetTimeout);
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
    showResult,
    renderUpgrades,
    setUpgradesStore: (store) => { upgradesStore = store; updateUpgradesBadge(); },
    setJoystick,
    setModeActive,
    setMutedUI,
    setFromHub,
    updateMenuStats,
    hideTutorial,
    reset,
    dispose,
  };
}

export default createHud;
