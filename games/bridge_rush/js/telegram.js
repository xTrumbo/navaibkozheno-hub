// Bridge Rush — Telegram Mini App Bridge
// Graceful wrapper around window.Telegram?.WebApp with desktop/browser fallbacks.
// Pure ES module (zero external dependencies).

const THEME_BG_COLOR = '#0A0A0D'; // Brutal TG Minimal matte black
const STORAGE_PREFIX = 'navaibkozheno_bridge_rush:';
const CLOUD_PREFIX = 'br_';
const CLOUD_MAX_VALUE_BYTES = 4096;
const DEFAULT_CHANNEL_URL = 'https://t.me/navaibkozheno';
const DEFAULT_SHARE_URL = 'https://t.me/navaibkozheno_bot/app?startapp=bridge_rush';

const FALLBACK_USER = Object.freeze({
  id: 'local',
  firstName: 'Игрок',
  username: 'navaibkozheno_fan',
  photoUrl: null,
});

// Per-type cooldowns (ms) prevent native haptic congestion on rapid bursts
// while allowing distinct haptic cues (e.g. player:hit -> game:over) to fire cleanly.
const HAPTIC_COOLDOWNS_MS = Object.freeze({
  selection: 40,
  light: 55,
  medium: 75,
  heavy: 100,
  rigid: 75,
  soft: 55,
  success: 120,
  error: 120,
  warning: 120,
});

const IMPACT_TYPES = new Set(['light', 'medium', 'heavy', 'rigid', 'soft']);
const NOTIFICATION_TYPES = new Set(['success', 'error', 'warning']);

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function utf8ByteLength(str) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdfff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

function getWebApp() {
  if (typeof window === 'undefined') return null;
  const tg = window.Telegram;
  if (!tg || typeof tg !== 'object') return null;
  const wa = tg.WebApp;
  return wa && typeof wa === 'object' ? wa : null;
}

function detectIsTelegram(wa) {
  if (!wa) return false;
  if (typeof wa.initData === 'string' && wa.initData.length > 0) return true;
  if (wa.initDataUnsafe && wa.initDataUnsafe.user && wa.initDataUnsafe.user.id != null) {
    return true;
  }
  if (typeof wa.platform === 'string') {
    return wa.platform !== '' && wa.platform !== 'unknown';
  }
  // Support lightweight unit-test mocks that provide WebApp APIs without a platform string
  return (
    typeof wa.ready === 'function' ||
    typeof wa.expand === 'function' ||
    Boolean(wa.HapticFeedback) ||
    Boolean(wa.CloudStorage) ||
    Boolean(wa.BackButton)
  );
}

function supportsVersion(wa, minVersion) {
  if (!wa) return false;
  if (typeof wa.isVersionAtLeast === 'function') {
    try {
      return Boolean(wa.isVersionAtLeast(minVersion));
    } catch {
      return false;
    }
  }
  return true;
}

function canUseHaptics(wa) {
  return Boolean(wa && wa.HapticFeedback && supportsVersion(wa, '6.1'));
}

function canUseBackButton(wa) {
  return Boolean(wa && wa.BackButton && supportsVersion(wa, '6.1'));
}

function canUseCloudStorage(wa) {
  return Boolean(
    wa &&
      wa.CloudStorage &&
      typeof wa.CloudStorage.setItem === 'function' &&
      supportsVersion(wa, '6.9')
  );
}

function toCloudKey(key) {
  const safe = String(key).replace(/[^A-Za-z0-9_-]/g, '_');
  return `${CLOUD_PREFIX}${safe}`.slice(0, 128);
}

function getLocalStorage() {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

function copyViaTextarea(text) {
  if (typeof document === 'undefined' || !document.body) return false;
  let textarea = null;
  try {
    textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return typeof document.execCommand === 'function'
      ? Boolean(document.execCommand('copy'))
      : false;
  } catch {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      try {
        textarea.parentNode.removeChild(textarea);
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

export function createTelegram({
  events = null,
  channelUrl = DEFAULT_CHANNEL_URL,
  shareUrl = null,
  storagePrefix = STORAGE_PREFIX,
} = {}) {
  const memoryStore = new Map();
  const dirtyKeys = new Set();
  const cloudHydratedKeys = new Set();
  const lastHapticAt = new Map();
  const unsubscribers = [];

  let webAppEventsBound = false;
  let lastPlayerHitAt = Number.NEGATIVE_INFINITY;
  let backButtonHandler = null;
  let backButtonInstance = null;

  function applySafeAreaCss(wa) {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const style = document.documentElement.style;
    if (!style || typeof style.setProperty !== 'function') return;

    const safe = (wa && wa.safeAreaInset) || {};
    const content = (wa && wa.contentSafeAreaInset) || {};

    const safeTop = Math.max(0, Number(safe.top) || 0);
    const safeBottom = Math.max(0, Number(safe.bottom) || 0);
    const safeLeft = Math.max(0, Number(safe.left) || 0);
    const safeRight = Math.max(0, Number(safe.right) || 0);

    const contentTop = Math.max(0, Number(content.top) || 0);
    const contentBottom = Math.max(0, Number(content.bottom) || 0);
    const contentLeft = Math.max(0, Number(content.left) || 0);
    const contentRight = Math.max(0, Number(content.right) || 0);

    const totalTop = safeTop + contentTop;
    const totalBottom = safeBottom + contentBottom;
    const totalLeft = safeLeft + contentLeft;
    const totalRight = safeRight + contentRight;

    style.setProperty('--tg-safe-area-inset-top', `${safeTop}px`);
    style.setProperty('--tg-safe-area-inset-bottom', `${safeBottom}px`);
    style.setProperty('--tg-safe-area-inset-left', `${safeLeft}px`);
    style.setProperty('--tg-safe-area-inset-right', `${safeRight}px`);

    style.setProperty('--tg-content-safe-area-inset-top', `${contentTop}px`);
    style.setProperty('--tg-content-safe-area-inset-bottom', `${contentBottom}px`);
    style.setProperty('--tg-content-safe-area-inset-left', `${contentLeft}px`);
    style.setProperty('--tg-content-safe-area-inset-right', `${contentRight}px`);

    style.setProperty('--tg-safe-area-top', `${totalTop}px`);
    style.setProperty('--tg-safe-area-bottom', `${totalBottom}px`);
    style.setProperty('--tg-safe-area-left', `${totalLeft}px`);
    style.setProperty('--tg-safe-area-right', `${totalRight}px`);

    style.setProperty('--safe-top', `${totalTop}px`);
    style.setProperty('--safe-bottom', `${totalBottom}px`);
    style.setProperty('--safe-left', `${totalLeft}px`);
    style.setProperty('--safe-right', `${totalRight}px`);

    const vpHeight = Number(wa && wa.viewportHeight);
    if (Number.isFinite(vpHeight) && vpHeight > 0) {
      style.setProperty('--tg-viewport-height', `${vpHeight}px`);
    }
    const vpStable = Number(wa && wa.viewportStableHeight);
    if (Number.isFinite(vpStable) && vpStable > 0) {
      style.setProperty('--tg-viewport-stable-height', `${vpStable}px`);
    }

    if (document.documentElement.classList) {
      document.documentElement.classList.toggle('is-telegram', detectIsTelegram(wa));
    }
  }

  const handleViewportOrSafeAreaChange = () => {
    applySafeAreaCss(getWebApp());
  };

  function init() {
    const wa = getWebApp();
    applySafeAreaCss(wa);

    if (!wa) {
      return false;
    }

    try {
      if (typeof wa.ready === 'function') {
        wa.ready();
      }
    } catch {
      // ignore WebApp errors
    }

    try {
      if (typeof wa.expand === 'function') {
        wa.expand();
      }
    } catch {
      // ignore WebApp errors
    }

    try {
      if (typeof wa.disableVerticalSwipes === 'function' && supportsVersion(wa, '7.7')) {
        wa.disableVerticalSwipes();
      }
    } catch {
      // ignore unsupported vertical swipe lock
    }

    try {
      if (typeof wa.setHeaderColor === 'function' && supportsVersion(wa, '6.1')) {
        try {
          wa.setHeaderColor(THEME_BG_COLOR);
        } catch {
          // Bot API 6.1–6.8 only accepted 'bg_color' | 'secondary_bg_color'
          wa.setHeaderColor('bg_color');
        }
      }
    } catch {
      // ignore header color errors
    }

    try {
      if (typeof wa.setBackgroundColor === 'function' && supportsVersion(wa, '6.1')) {
        wa.setBackgroundColor(THEME_BG_COLOR);
      }
    } catch {
      // ignore background color errors
    }

    try {
      if (typeof wa.setBottomBarColor === 'function' && supportsVersion(wa, '7.10')) {
        wa.setBottomBarColor(THEME_BG_COLOR);
      }
    } catch {
      // ignore bottom bar color errors
    }

    if (!webAppEventsBound && typeof wa.onEvent === 'function') {
      webAppEventsBound = true;
      try {
        wa.onEvent('safeAreaChanged', handleViewportOrSafeAreaChange);
        wa.onEvent('contentSafeAreaChanged', handleViewportOrSafeAreaChange);
        wa.onEvent('viewportChanged', handleViewportOrSafeAreaChange);
      } catch {
        // ignore event registration issues
      }
    }

    return detectIsTelegram(wa);
  }

  function getUser() {
    const wa = getWebApp();
    const rawUser = wa && wa.initDataUnsafe && wa.initDataUnsafe.user;

    if (
      rawUser &&
      typeof rawUser === 'object' &&
      (rawUser.id != null || rawUser.first_name || rawUser.firstName || rawUser.username)
    ) {
      const firstName =
        String(rawUser.first_name || rawUser.firstName || '').trim() || FALLBACK_USER.firstName;
      const username = String(rawUser.username || '')
        .replace(/^@+/, '')
        .trim();
      const photoUrl = rawUser.photo_url || rawUser.photoUrl || null;

      return {
        id: rawUser.id != null ? rawUser.id : 'tg_user',
        firstName,
        username,
        photoUrl,
      };
    }

    return {
      id: FALLBACK_USER.id,
      firstName: FALLBACK_USER.firstName,
      username: FALLBACK_USER.username,
      photoUrl: FALLBACK_USER.photoUrl,
    };
  }

  function haptic(type = 'light', options = {}) {
    const normalized = String(type || 'light').toLowerCase();
    const isImpact = IMPACT_TYPES.has(normalized);
    const isNotification = NOTIFICATION_TYPES.has(normalized);
    const isSelection = normalized === 'selection';

    if (!isImpact && !isNotification && !isSelection) {
      return false;
    }

    const wa = getWebApp();
    if (!canUseHaptics(wa)) {
      return false;
    }

    const now = nowMs();
    const force = Boolean(options && options.force);
    const cooldown = HAPTIC_COOLDOWNS_MS[normalized] ?? 60;
    const prev = lastHapticAt.has(normalized)
      ? lastHapticAt.get(normalized)
      : Number.NEGATIVE_INFINITY;

    if (!force && now - prev < cooldown) {
      return false;
    }

    const hf = wa.HapticFeedback;
    try {
      if (isImpact && typeof hf.impactOccurred === 'function') {
        hf.impactOccurred(normalized);
        lastHapticAt.set(normalized, now);
        return true;
      }
      if (isNotification && typeof hf.notificationOccurred === 'function') {
        hf.notificationOccurred(normalized);
        lastHapticAt.set(normalized, now);
        return true;
      }
      if (isSelection && typeof hf.selectionChanged === 'function') {
        hf.selectionChanged();
        lastHapticAt.set(normalized, now);
        return true;
      }
    } catch {
      return false;
    }

    return false;
  }

  function saveData(key, obj) {
    if (key == null || String(key).trim() === '') return false;

    const cleanKey = String(key);
    const localKey = `${storagePrefix}${cleanKey}`;
    const cloudKey = toCloudKey(cleanKey);

    let serialized;
    try {
      serialized = JSON.stringify(obj === undefined ? null : obj);
    } catch {
      return false;
    }

    if (typeof serialized !== 'string') return false;

    dirtyKeys.add(cloudKey);
    memoryStore.set(localKey, serialized);

    const ls = getLocalStorage();
    if (ls) {
      try {
        ls.setItem(localKey, serialized);
      } catch {
        // QuotaExceededError or private-mode restriction; memoryStore still holds value
      }
    }

    const wa = getWebApp();
    if (canUseCloudStorage(wa) && utf8ByteLength(serialized) <= CLOUD_MAX_VALUE_BYTES) {
      try {
        wa.CloudStorage.setItem(cloudKey, serialized, () => {
          // Async cloud mirror; ignore callback errors so gameplay never stalls
        });
      } catch {
        // ignore CloudStorage failure
      }
    }

    return true;
  }

  function loadData(key, fallback = null) {
    if (key == null || String(key).trim() === '') return fallback;

    const cleanKey = String(key);
    const localKey = `${storagePrefix}${cleanKey}`;
    const cloudKey = toCloudKey(cleanKey);

    let raw = null;
    const ls = getLocalStorage();
    if (ls) {
      try {
        raw = ls.getItem(localKey);
      } catch {
        raw = null;
      }
    }

    if (raw == null && memoryStore.has(localKey)) {
      raw = memoryStore.get(localKey);
    }

    if (typeof raw === 'string' && raw.length > 0) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed !== undefined) {
          memoryStore.set(localKey, raw);
          return parsed;
        }
      } catch {
        // Corrupted JSON falls back cleanly
      }
    }

    // If nothing exists locally yet, asynchronously hydrate from Telegram CloudStorage once
    const wa = getWebApp();
    if (
      canUseCloudStorage(wa) &&
      typeof wa.CloudStorage.getItem === 'function' &&
      !cloudHydratedKeys.has(cloudKey)
    ) {
      cloudHydratedKeys.add(cloudKey);
      try {
        wa.CloudStorage.getItem(cloudKey, (err, value) => {
          if (err || typeof value !== 'string' || value.length === 0) return;
          if (dirtyKeys.has(cloudKey)) return;
          try {
            const parsed = JSON.parse(value);
            if (parsed === undefined) return;
            memoryStore.set(localKey, value);
            const storage = getLocalStorage();
            if (storage) {
              try {
                storage.setItem(localKey, value);
              } catch {
                // ignore storage write failures
              }
            }
            if (events && typeof events.emit === 'function') {
              events.emit('telegram:cloudLoad', { key: cleanKey, data: parsed });
            }
          } catch {
            // ignore invalid cloud payload
          }
        });
      } catch {
        // ignore CloudStorage read errors
      }
    }

    return fallback;
  }

  function resolveChannelUrl(overrideUrl) {
    if (typeof overrideUrl === 'string' && overrideUrl.trim()) {
      return overrideUrl.trim();
    }
    if (
      typeof window !== 'undefined' &&
      typeof window.__NAVAIBKOZHENO_CHANNEL_URL__ === 'string' &&
      window.__NAVAIBKOZHENO_CHANNEL_URL__.trim()
    ) {
      return window.__NAVAIBKOZHENO_CHANNEL_URL__.trim();
    }
    return channelUrl || DEFAULT_CHANNEL_URL;
  }

  function resolveShareUrl() {
    if (typeof shareUrl === 'string' && shareUrl.trim()) {
      return shareUrl.trim();
    }
    if (
      typeof window !== 'undefined' &&
      typeof window.__NAVAIBKOZHENO_SHARE_URL__ === 'string' &&
      window.__NAVAIBKOZHENO_SHARE_URL__.trim()
    ) {
      return window.__NAVAIBKOZHENO_SHARE_URL__.trim();
    }
    return DEFAULT_SHARE_URL;
  }

  function shareScore(score = 0, level = 1) {
    const parsedLevel = Number(level);
    const safeLevel = Number.isFinite(parsedLevel) ? Math.max(1, Math.floor(parsedLevel)) : 1;
    const parsedScore = Number(score);
    const safeScore = Number.isFinite(parsedScore) ? Math.max(0, Math.floor(parsedScore)) : 0;
    const text = `Я дошёл до волны ${safeLevel} и набрал ${safeScore} очков в игре из рекламы от @navaibkozheno! Попробуй побить!`;
    const targetUrl = resolveShareUrl();
    const tgShareLink = `https://t.me/share/url?url=${encodeURIComponent(
      targetUrl
    )}&text=${encodeURIComponent(text)}`;

    const wa = getWebApp();
    if (detectIsTelegram(wa) && typeof wa.openTelegramLink === 'function') {
      try {
        wa.openTelegramLink(tgShareLink);
        haptic('selection');
        if (events && typeof events.emit === 'function') {
          events.emit('telegram:shared', { method: 'telegram', text, url: tgShareLink });
        }
        return { ok: true, method: 'telegram', text, url: tgShareLink };
      } catch {
        // Fall through to clipboard fallback if openTelegramLink fails
      }
    }

    const clipboardText = `${text}\n${targetUrl}`;
    let copied = false;

    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      try {
        const writeResult = navigator.clipboard.writeText(clipboardText);
        copied = true;
        if (writeResult && typeof writeResult.catch === 'function') {
          writeResult.catch(() => {
            copyViaTextarea(clipboardText);
          });
        }
      } catch {
        copied = copyViaTextarea(clipboardText);
      }
    } else {
      copied = copyViaTextarea(clipboardText);
    }

    if (events && typeof events.emit === 'function') {
      events.emit('telegram:shared', { method: 'clipboard', text, url: tgShareLink, copied });
    }

    return { ok: copied, method: 'clipboard', text, url: tgShareLink };
  }

  function openChannel(customUrl) {
    const url = resolveChannelUrl(customUrl);
    const wa = getWebApp();
    const inTg = detectIsTelegram(wa);

    if (inTg && wa) {
      try {
        if (/^https:\/\/t\.me\//i.test(url) && typeof wa.openTelegramLink === 'function') {
          wa.openTelegramLink(url);
          haptic('selection');
          return true;
        }
        if (typeof wa.openLink === 'function') {
          wa.openLink(url);
          haptic('selection');
          return true;
        }
      } catch {
        // Fall back to window.open below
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

  function detachBackButtonClick(bb) {
    if (!backButtonHandler) return;
    const target = bb || backButtonInstance;
    if (target && typeof target.offClick === 'function') {
      try {
        target.offClick(backButtonHandler);
      } catch {
        // ignore BackButton offClick errors
      }
    }
    backButtonHandler = null;
    backButtonInstance = null;
  }

  function setupBackButton(onBack) {
    if (typeof onBack !== 'function') {
      hideBackButton();
      return false;
    }

    const wa = getWebApp();
    if (!canUseBackButton(wa)) {
      detachBackButtonClick(null);
      return false;
    }

    const bb = wa.BackButton;
    detachBackButtonClick(bb);

    backButtonHandler = () => {
      haptic('selection');
      try {
        onBack();
      } catch (err) {
        console.error('[Telegram] BackButton handler error:', err);
      }
    };
    backButtonInstance = bb;

    try {
      if (typeof bb.onClick === 'function') {
        bb.onClick(backButtonHandler);
      }
      if (typeof bb.show === 'function') {
        bb.show();
      }
      return true;
    } catch {
      detachBackButtonClick(bb);
      return false;
    }
  }

  function hideBackButton() {
    const wa = getWebApp();
    const usable = canUseBackButton(wa);
    const bb = usable ? wa.BackButton : null;

    detachBackButtonClick(bb);

    if (!bb) {
      return false;
    }

    try {
      if (typeof bb.hide === 'function') {
        bb.hide();
      }
      return true;
    } catch {
      return false;
    }
  }

  function wireEventHaptics() {
    if (!events || typeof events.on !== 'function') return;

    const bind = (eventName, handler) => {
      const off = events.on(eventName, handler);
      if (typeof off === 'function') {
        unsubscribers.push(off);
      } else if (typeof events.off === 'function') {
        unsubscribers.push(() => events.off(eventName, handler));
      }
    };

    bind('gate:flip', () => haptic('medium'));
    bind('barrel:break', () => haptic('heavy'));
    bind('weapon:pickup', () => haptic('success'));
    bind('boss:kill', () => haptic('success', { force: true }));
    bind('player:hit', () => {
      const now = nowMs();
      if (now - lastPlayerHitAt < 120) return;
      if (haptic('light')) {
        lastPlayerHitAt = now;
      }
    });
    bind('game:over', () => haptic('error', { force: true }));
  }

  function dispose() {
    while (unsubscribers.length > 0) {
      const unsub = unsubscribers.pop();
      try {
        unsub();
      } catch {
        // ignore unsubscribe errors
      }
    }
    hideBackButton();
    const wa = getWebApp();
    if (webAppEventsBound && wa && typeof wa.offEvent === 'function') {
      try {
        wa.offEvent('safeAreaChanged', handleViewportOrSafeAreaChange);
        wa.offEvent('contentSafeAreaChanged', handleViewportOrSafeAreaChange);
        wa.offEvent('viewportChanged', handleViewportOrSafeAreaChange);
      } catch {
        // ignore offEvent errors
      }
      webAppEventsBound = false;
    }
  }

  wireEventHaptics();

  return {
    get isTelegram() {
      return detectIsTelegram(getWebApp());
    },
    getUser,
    haptic,
    saveData,
    loadData,
    shareScore,
    openChannel,
    setupBackButton,
    hideBackButton,
    init,
    dispose,
  };
}
