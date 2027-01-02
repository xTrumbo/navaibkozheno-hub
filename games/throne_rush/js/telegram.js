// Throne Rush — Telegram Mini App Bridge, BackButton, Cooldown Haptics & Hub-Synced Persistence
// Owns ONLY games/throne_rush/js/telegram.js. Zero external runtime dependencies.

export const META_STORAGE_KEY = 'navaibkozheno_throne_rush:meta_v1';
export const DEFAULT_SHARE_URL = 'https://t.me/navaibkozheno_bot/app?startapp=throne_rush';
export const DEFAULT_CHANNEL_URL = 'https://t.me/navaibkozheno';

const THEME_BG_COLOR = '#0A0A0D';

const IMPACT_TYPES = new Set(['light', 'medium', 'heavy', 'rigid', 'soft']);
const NOTIFICATION_TYPES = new Set(['success', 'warning', 'error']);

const HAPTIC_COOLDOWNS_MS = Object.freeze({
  light: 90,
  medium: 110,
  heavy: 140,
  rigid: 110,
  soft: 90,
  selection: 75,
  success: 180,
  warning: 180,
  error: 180,
});

const DEFAULT_UPGRADES = Object.freeze({
  sword: 0,
  magnet: 0,
  archers: 0,
  keep: 0,
  start_gold: 0,
  armor: 0,
});

const DEFAULT_META = Object.freeze({
  version: 1,
  coins: 0,
  bestScore: 0,
  bestWave: 1,
  bestLevel: 1,
  bestCombo: 0,
  totalKills: 0,
  totalBossesKilled: 0,
  runsPlayed: 0,
  upgrades: DEFAULT_UPGRADES,
  updatedAt: 0,
});

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function sanitizeInt(val, fallback = 0, min = 0) {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return n < min ? min : n;
}

function formatRuNumber(value) {
  const n = sanitizeInt(value, 0, 0);
  const digits = String(n);
  let out = '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ' ';
    out += digits[i];
  }
  return out;
}

function getWebApp() {
  if (typeof window === 'undefined') return null;
  const wa = window.Telegram && window.Telegram.WebApp;
  return wa && typeof wa === 'object' ? wa : null;
}

function parseVersion(str) {
  if (typeof str !== 'string') return [0, 0];
  const parts = str.split('.').map((p) => parseInt(p, 10) || 0);
  return [parts[0] || 0, parts[1] || 0];
}

function compareVersion(a, b) {
  const [aMaj, aMin] = parseVersion(a);
  const [bMaj, bMin] = parseVersion(b);
  if (aMaj !== bMaj) return aMaj - bMaj;
  return aMin - bMin;
}

function detectIsTelegram(wa) {
  if (!wa) return false;
  if (typeof wa.initData === 'string' && wa.initData.length > 0) return true;
  if (wa.initDataUnsafe && wa.initDataUnsafe.user && wa.initDataUnsafe.user.id !== undefined) {
    return true;
  }
  if (typeof wa.platform === 'string' && wa.platform && wa.platform !== 'unknown') {
    return true;
  }
  return false;
}

function supportsVersion(wa, minVersion) {
  if (!wa) return false;
  // Guard desktop telegram-web-app.js stub (platform === 'unknown', version === '6.0')
  if (wa.platform === 'unknown' && !wa.initData && !wa.initDataUnsafe?.user) {
    return false;
  }
  if (typeof wa.isVersionAtLeast === 'function') {
    try {
      return Boolean(wa.isVersionAtLeast(minVersion));
    } catch {
      return false;
    }
  }
  if (typeof wa.version === 'string' && wa.version) {
    return compareVersion(wa.version, minVersion) >= 0;
  }
  return detectIsTelegram(wa);
}

function getLocalStorageSafe() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore private-mode / sandboxed storage errors
  }
  return null;
}

function sanitizeMeta(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const wave = Math.max(
    1,
    sanitizeInt(src.bestWave, 1, 1),
    sanitizeInt(src.bestLevel, 1, 1)
  );
  const srcUpgrades =
    src.upgrades && typeof src.upgrades === 'object' && !Array.isArray(src.upgrades)
      ? src.upgrades
      : {};
  const upgrades = { ...DEFAULT_UPGRADES };
  for (const k of Object.keys(srcUpgrades)) {
    upgrades[k] = sanitizeInt(srcUpgrades[k], 0, 0);
  }
  return {
    version: 1,
    coins: sanitizeInt(src.coins, 0, 0),
    bestScore: sanitizeInt(src.bestScore, 0, 0),
    bestWave: wave,
    bestLevel: wave, // Kept in sync so Unified Hub readGameStats displays accurate wave!
    bestCombo: sanitizeInt(src.bestCombo, 0, 0),
    totalKills: sanitizeInt(src.totalKills, 0, 0),
    totalBossesKilled: sanitizeInt(src.totalBossesKilled, 0, 0),
    runsPlayed: sanitizeInt(src.runsPlayed, 0, 0),
    upgrades,
    updatedAt: sanitizeInt(src.updatedAt, Date.now(), 0),
  };
}

function mergeMeta(a, b) {
  const sa = sanitizeMeta(a);
  const sb = sanitizeMeta(b);
  const wave = Math.max(sa.bestWave, sb.bestWave);
  const mergedUpgrades = { ...DEFAULT_UPGRADES };
  const keys = new Set([
    ...Object.keys(DEFAULT_UPGRADES),
    ...Object.keys(sa.upgrades || {}),
    ...Object.keys(sb.upgrades || {}),
  ]);
  for (const k of keys) {
    mergedUpgrades[k] = Math.max(
      sanitizeInt(sa.upgrades?.[k], 0, 0),
      sanitizeInt(sb.upgrades?.[k], 0, 0)
    );
  }
  return {
    version: 1,
    coins: Math.max(sa.coins, sb.coins),
    bestScore: Math.max(sa.bestScore, sb.bestScore),
    bestWave: wave,
    bestLevel: wave,
    bestCombo: Math.max(sa.bestCombo, sb.bestCombo),
    totalKills: Math.max(sa.totalKills, sb.totalKills),
    totalBossesKilled: Math.max(sa.totalBossesKilled, sb.totalBossesKilled),
    runsPlayed: Math.max(sa.runsPlayed, sb.runsPlayed),
    upgrades: mergedUpgrades,
    updatedAt: Math.max(sa.updatedAt, sb.updatedAt, Date.now()),
  };
}

function normalizeStorageKey(key) {
  if (!key || key === META_STORAGE_KEY || key === 'meta' || key === 'meta_v1') {
    return META_STORAGE_KEY;
  }
  const str = String(key);
  return str.startsWith('navaibkozheno_throne_rush:')
    ? str
    : `navaibkozheno_throne_rush:${str}`;
}

export function createTelegram({
  events = null,
  shareUrl = null,
  channelUrl = DEFAULT_CHANNEL_URL,
} = {}) {
  const memoryStore = new Map();
  const lastHapticAt = new Map();
  const unsubscribers = [];
  let webAppEventsBound = false;
  let activeBackHandler = null;
  let cloudHydrated = false;
  let disposed = false;

  function resolveShareUrl() {
    if (typeof shareUrl === 'string' && shareUrl.trim()) return shareUrl.trim();
    if (
      typeof window !== 'undefined' &&
      typeof window.__NAVAIBKOZHENO_THRONE_SHARE_URL__ === 'string' &&
      window.__NAVAIBKOZHENO_THRONE_SHARE_URL__.trim()
    ) {
      return window.__NAVAIBKOZHENO_THRONE_SHARE_URL__.trim();
    }
    return DEFAULT_SHARE_URL;
  }

  // ---- Safe-area CSS variables ----
  function applySafeAreaCssVars(wa) {
    if (typeof document === 'undefined' || !document.documentElement?.style) return;
    const rootStyle = document.documentElement.style;
    const safe = (wa && wa.safeAreaInset) || {};
    const content = (wa && wa.contentSafeAreaInset) || {};

    const top = Math.max(0, Number(safe.top) || 0);
    const bottom = Math.max(0, Number(safe.bottom) || 0);
    const left = Math.max(0, Number(safe.left) || 0);
    const right = Math.max(0, Number(safe.right) || 0);

    const cTop = Math.max(0, Number(content.top) || 0);
    const cBottom = Math.max(0, Number(content.bottom) || 0);
    const cLeft = Math.max(0, Number(content.left) || 0);
    const cRight = Math.max(0, Number(content.right) || 0);

    rootStyle.setProperty('--tg-safe-area-inset-top', `${top}px`);
    rootStyle.setProperty('--tg-safe-area-inset-bottom', `${bottom}px`);
    rootStyle.setProperty('--tg-safe-area-inset-left', `${left}px`);
    rootStyle.setProperty('--tg-safe-area-inset-right', `${right}px`);

    rootStyle.setProperty('--tg-content-safe-area-inset-top', `${cTop}px`);
    rootStyle.setProperty('--tg-content-safe-area-inset-bottom', `${cBottom}px`);
    rootStyle.setProperty('--tg-content-safe-area-inset-left', `${cLeft}px`);
    rootStyle.setProperty('--tg-content-safe-area-inset-right', `${cRight}px`);

    rootStyle.setProperty('--safe-top', `${top + cTop}px`);
    rootStyle.setProperty('--safe-bottom', `${bottom + cBottom}px`);
    rootStyle.setProperty('--safe-left', `${left + cLeft}px`);
    rootStyle.setProperty('--safe-right', `${right + cRight}px`);

    if (wa && Number.isFinite(wa.viewportStableHeight) && wa.viewportStableHeight > 0) {
      rootStyle.setProperty('--tg-viewport-stable-height', `${Math.round(wa.viewportStableHeight)}px`);
    }
  }

  function handleViewportOrSafeAreaChange() {
    applySafeAreaCssVars(getWebApp());
  }

  // ---- Init ----
  function init() {
    const wa = getWebApp();
    if (!wa) return false;

    try {
      wa.ready?.();
    } catch {
      // ignore
    }
    try {
      wa.expand?.();
    } catch {
      // ignore
    }

    if (supportsVersion(wa, '7.7') && typeof wa.disableVerticalSwipes === 'function') {
      try {
        wa.disableVerticalSwipes();
      } catch {
        // ignore
      }
    }

    if (supportsVersion(wa, '6.1') && typeof wa.setHeaderColor === 'function') {
      try {
        wa.setHeaderColor(THEME_BG_COLOR);
      } catch {
        try {
          wa.setHeaderColor('bg_color');
        } catch {
          // ignore
        }
      }
    }

    if (supportsVersion(wa, '6.1') && typeof wa.setBackgroundColor === 'function') {
      try {
        wa.setBackgroundColor(THEME_BG_COLOR);
      } catch {
        // ignore
      }
    }

    if (supportsVersion(wa, '7.10') && typeof wa.setBottomBarColor === 'function') {
      try {
        wa.setBottomBarColor(THEME_BG_COLOR);
      } catch {
        // ignore
      }
    }

    applySafeAreaCssVars(wa);

    if (!webAppEventsBound && typeof wa.onEvent === 'function' && detectIsTelegram(wa)) {
      try {
        wa.onEvent('safeAreaChanged', handleViewportOrSafeAreaChange);
        wa.onEvent('contentSafeAreaChanged', handleViewportOrSafeAreaChange);
        wa.onEvent('viewportChanged', handleViewportOrSafeAreaChange);
        webAppEventsBound = true;
      } catch {
        // ignore
      }
    }

    hydrateFromCloudStorage(wa);
    return true;
  }

  // ---- User ----
  function getUser() {
    const wa = getWebApp();
    const u = wa?.initDataUnsafe?.user;
    if (u && typeof u === 'object' && (u.id !== undefined || u.first_name || u.username)) {
      return {
        id: u.id !== undefined ? String(u.id) : 'tg_user',
        firstName: typeof u.first_name === 'string' && u.first_name.trim() ? u.first_name.trim() : 'Король',
        username: typeof u.username === 'string' ? u.username.replace(/^@+/, '').trim() : '',
        photoUrl: typeof u.photo_url === 'string' ? u.photo_url : null,
      };
    }
    return {
      id: 'local',
      firstName: 'Король',
      username: 'navaibkozheno_fan',
      photoUrl: null,
    };
  }

  // ---- HapticFeedback with per-type cooldowns ----
  function haptic(type = 'light', { force = false, cooldownMs = null } = {}) {
    const wa = getWebApp();
    if (!wa || !supportsVersion(wa, '6.1')) return false;
    const hf = wa.HapticFeedback;
    if (!hf) return false;

    const kind = String(type || 'light').toLowerCase();
    const cd = Number.isFinite(cooldownMs)
      ? Math.max(0, cooldownMs)
      : (HAPTIC_COOLDOWNS_MS[kind] ?? 100);

    const now = nowMs();
    if (!force && cd > 0) {
      const prev = lastHapticAt.get(kind) ?? -Infinity;
      if (now - prev < cd) return false;
    }
    lastHapticAt.set(kind, now);

    try {
      if (kind === 'selection' && typeof hf.selectionChanged === 'function') {
        hf.selectionChanged();
        return true;
      }
      if (IMPACT_TYPES.has(kind) && typeof hf.impactOccurred === 'function') {
        hf.impactOccurred(kind);
        return true;
      }
      if (NOTIFICATION_TYPES.has(kind) && typeof hf.notificationOccurred === 'function') {
        hf.notificationOccurred(kind);
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  // ---- BackButton ----
  function hideBackButton() {
    const wa = getWebApp();
    const bb = wa?.BackButton;
    if (!bb || !supportsVersion(wa, '6.1')) {
      activeBackHandler = null;
      return false;
    }

    if (activeBackHandler && typeof bb.offClick === 'function') {
      try {
        bb.offClick(activeBackHandler);
      } catch {
        // ignore
      }
    }
    activeBackHandler = null;

    if (typeof bb.hide === 'function') {
      try {
        bb.hide();
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  function setupBackButton(onBack) {
    const wa = getWebApp();
    const bb = wa?.BackButton;
    if (!bb || !supportsVersion(wa, '6.1')) return false;

    if (activeBackHandler && typeof bb.offClick === 'function') {
      try {
        bb.offClick(activeBackHandler);
      } catch {
        // ignore
      }
      activeBackHandler = null;
    }

    const wrapped = () => {
      haptic('selection', { force: true });
      if (typeof onBack === 'function') {
        try {
          onBack();
        } catch (err) {
          console.error('[ThroneRush/Telegram] BackButton handler error:', err);
        }
      } else if (typeof window !== 'undefined' && window.location) {
        window.location.href = '../../index.html';
      }
    };

    try {
      if (typeof bb.onClick === 'function') {
        bb.onClick(wrapped);
        activeBackHandler = wrapped;
      }
      if (typeof bb.show === 'function') {
        bb.show();
      }
      return true;
    } catch {
      activeBackHandler = null;
      return false;
    }
  }

  // ---- Persistence (localStorage + optional CloudStorage mirror) ----
  function mirrorToCloud(storageKey, serialized) {
    const wa = getWebApp();
    if (!wa || !supportsVersion(wa, '6.9') || !wa.CloudStorage) return;
    if (typeof wa.CloudStorage.setItem !== 'function') return;
    // Telegram CloudStorage value limit is 4096 bytes UTF-8
    if (serialized.length > 3900) return;

    const cloudKey = `tr_${storageKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(-48)}`;
    try {
      wa.CloudStorage.setItem(cloudKey, serialized, () => {});
    } catch {
      // ignore cloud storage failure
    }
  }

  function hydrateFromCloudStorage(wa) {
    if (cloudHydrated || !wa || !supportsVersion(wa, '6.9') || !wa.CloudStorage) return;
    if (typeof wa.CloudStorage.getItem !== 'function') return;
    cloudHydrated = true;

    const cloudKey = `tr_${META_STORAGE_KEY.replace(/[^a-zA-Z0-9_-]/g, '_').slice(-48)}`;
    try {
      wa.CloudStorage.getItem(cloudKey, (err, raw) => {
        if (err || !raw || typeof raw !== 'string') return;
        try {
          const parsed = JSON.parse(raw);
          const local = loadMeta();
          const merged = mergeMeta(local, parsed);
          saveMeta(merged, { skipCloud: true });
          events?.emit?.('telegram:cloudLoad', { key: META_STORAGE_KEY, data: merged });
        } catch {
          // ignore malformed cloud payload
        }
      });
    } catch {
      // ignore
    }
  }

  function saveData(key, obj, { skipCloud = false } = {}) {
    const fullKey = normalizeStorageKey(key);
    let serialized;
    try {
      serialized = JSON.stringify(obj);
    } catch {
      return false;
    }

    memoryStore.set(fullKey, serialized);

    const ls = getLocalStorageSafe();
    if (ls) {
      try {
        ls.setItem(fullKey, serialized);
      } catch {
        // ignore quota errors
      }
    }

    if (!skipCloud) {
      mirrorToCloud(fullKey, serialized);
    }
    return true;
  }

  function loadData(key, fallback = null) {
    const fullKey = normalizeStorageKey(key);
    let raw = null;

    const ls = getLocalStorageSafe();
    if (ls) {
      try {
        raw = ls.getItem(fullKey);
      } catch {
        raw = null;
      }
    }
    if (raw === null && memoryStore.has(fullKey)) {
      raw = memoryStore.get(fullKey);
    }
    if (!raw || typeof raw !== 'string') return fallback;

    try {
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function loadMeta() {
    const raw = loadData(META_STORAGE_KEY, null);
    return sanitizeMeta(raw || DEFAULT_META);
  }

  function saveMeta(metaPatch, { skipCloud = false } = {}) {
    const next = sanitizeMeta({
      ...loadMeta(),
      ...(metaPatch && typeof metaPatch === 'object' ? metaPatch : {}),
      updatedAt: Date.now(),
    });
    saveData(META_STORAGE_KEY, next, { skipCloud });
    return next;
  }

  function recordRun({ coins = 0, score = 0, wave = 1, kills = 0, bestCombo = 0, bossesKilled = 0 } = {}) {
    const prev = loadMeta();
    const safeScore = sanitizeInt(score, 0, 0);
    const safeWave = Math.max(1, sanitizeInt(wave, 1, 1));
    const safeCoins = sanitizeInt(coins, 0, 0);
    const safeKills = sanitizeInt(kills, 0, 0);
    const safeCombo = sanitizeInt(bestCombo, 0, 0);
    const safeBosses = sanitizeInt(bossesKilled, 0, 0);

    const nextWave = Math.max(prev.bestWave, safeWave);
    const next = sanitizeMeta({
      ...prev,
      coins: Math.max(prev.coins, safeCoins),
      bestScore: Math.max(prev.bestScore, safeScore),
      bestWave: nextWave,
      bestLevel: nextWave,
      bestCombo: Math.max(prev.bestCombo || 0, safeCombo),
      totalKills: prev.totalKills + safeKills,
      totalBossesKilled: (prev.totalBossesKilled || 0) + safeBosses,
      runsPlayed: prev.runsPlayed + 1,
      updatedAt: Date.now(),
    });

    saveData(META_STORAGE_KEY, next);
    return next;
  }

  // ---- Share Score & Open Channel ----
  function copyTextFallback(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        navigator.clipboard.writeText(text).catch(() => {});
        return true;
      } catch {
        // fall through
      }
    }
    if (typeof document !== 'undefined' && document.body && typeof document.createElement === 'function') {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        ta.style.pointerEvents = 'none';
        document.body.appendChild(ta);
        ta.select();
        const ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
        document.body.removeChild(ta);
        return Boolean(ok);
      } catch {
        return false;
      }
    }
    return false;
  }

  function shareScore(score = 0, wave = 1) {
    const safeScore = sanitizeInt(score, 0, 0);
    const safeWave = Math.max(1, sanitizeInt(wave, 1, 1));
    const targetUrl = resolveShareUrl();
    const text =
      `Я дошёл до волны ${safeWave} и набрал ${formatRuNumber(safeScore)} очков ` +
      `в 3D-игре «Война за трон» от @navaibkozheno! Попробуй удержать цитадель!`;
    const tgShareLink =
      `https://t.me/share/url?url=${encodeURIComponent(targetUrl)}&text=${encodeURIComponent(text)}`;

    const wa = getWebApp();
    if (detectIsTelegram(wa) && typeof wa.openTelegramLink === 'function') {
      try {
        wa.openTelegramLink(tgShareLink);
        haptic('success', { force: true });
        events?.emit?.('telegram:shared', { method: 'telegram', text, url: tgShareLink });
        return { ok: true, method: 'telegram', text, url: tgShareLink };
      } catch {
        // fall through to clipboard
      }
    }

    const copied = copyTextFallback(`${text}\n${targetUrl}`);
    events?.emit?.('telegram:shared', { method: 'clipboard', ok: copied, text, url: tgShareLink });
    return { ok: copied, method: 'clipboard', text, url: tgShareLink };
  }

  function openChannel() {
    const url = channelUrl || DEFAULT_CHANNEL_URL;
    const wa = getWebApp();
    if (detectIsTelegram(wa) && typeof wa.openTelegramLink === 'function') {
      try {
        wa.openTelegramLink(url);
        return true;
      } catch {
        // fall through
      }
    }
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      try {
        window.open(url, '_blank', 'noopener,noreferrer');
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  // ---- Auto-wire EventBus Haptics ----
  function bindEvent(name, handler) {
    if (!events || typeof events.on !== 'function') return;
    const unsub = events.on(name, handler);
    if (typeof unsub === 'function') {
      unsubscribers.push(unsub);
    } else if (typeof events.off === 'function') {
      unsubscribers.push(() => events.off(name, handler));
    }
  }

  bindEvent('coin:collect', () => haptic('light', { cooldownMs: 140 }));
  bindEvent('pad:coin_in', () => haptic('selection', { cooldownMs: 85 }));
  bindEvent('pad:built', () => haptic('success', { cooldownMs: 180 }));
  bindEvent('pad:upgraded', () => haptic('success', { cooldownMs: 180 }));
  bindEvent('king:whirlwind', () => haptic('heavy', { cooldownMs: 250 }));
  bindEvent('king:mount', () => haptic('success', { force: true }));
  bindEvent('blessing:pick', () => haptic('success', { cooldownMs: 180 }));
  bindEvent('fever:ready', () => haptic('medium', { cooldownMs: 300 }));
  bindEvent('skill:meteor', () => haptic('heavy', { force: true }));
  bindEvent('meteor:impact', () => haptic('heavy', { cooldownMs: 180 }));
  bindEvent('keg:explode', () => haptic('heavy', { cooldownMs: 160 }));
  bindEvent('bomber:explode', () => haptic('medium', { cooldownMs: 160 }));
  bindEvent('trap:ignite', () => haptic('light', { cooldownMs: 250 }));
  bindEvent('boss:spawn', () => haptic('heavy', { cooldownMs: 300 }));
  bindEvent('boss:kill', () => haptic('success', { force: true }));
  bindEvent('keep:hit', () => haptic('medium', { cooldownMs: 220 }));
  bindEvent('game:victory', () => haptic('success', { force: true }));
  bindEvent('game:over', () => haptic('error', { force: true }));

  function dispose() {
    if (disposed) return;
    disposed = true;
    hideBackButton();

    while (unsubscribers.length > 0) {
      const fn = unsubscribers.pop();
      try {
        fn();
      } catch {
        // ignore
      }
    }

    const wa = getWebApp();
    if (webAppEventsBound && wa && typeof wa.offEvent === 'function') {
      try {
        wa.offEvent('safeAreaChanged', handleViewportOrSafeAreaChange);
        wa.offEvent('contentSafeAreaChanged', handleViewportOrSafeAreaChange);
        wa.offEvent('viewportChanged', handleViewportOrSafeAreaChange);
      } catch {
        // ignore
      }
      webAppEventsBound = false;
    }
  }

  return {
    get isTelegram() {
      return detectIsTelegram(getWebApp());
    },
    META_STORAGE_KEY,
    getUser,
    haptic,
    saveData,
    loadData,
    loadMeta,
    saveMeta,
    recordRun,
    shareScore,
    openChannel,
    setupBackButton,
    hideBackButton,
    init,
    dispose,
  };
}

export default createTelegram;
