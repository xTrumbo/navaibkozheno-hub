// НАВАЙБКОЖЕНО — Unified Telegram Mini App Game Hub Controller
// Brutal TG Minimal (#0A0A0D / #14151A / #FAFCFF / #C6FF2E)
// Pure ES module (zero external dependencies)

export const VOTES_STORAGE_KEY = 'navaibkozheno_hub_votes_v1';
export const CONSUMED_START_PARAM_KEY = 'navaibkozheno_hub_consumed_start_param';
const THEME_BG_COLOR = '#0A0A0D';
const DEFAULT_CHANNEL_URL = 'https://t.me/navaibkozheno';
const FORWARDED_QUERY_KEYS = ['demo', 'adbot', 'level', 'mode'];

const PLAY_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<polygon points="7,4.8 20,12 7,19.2"></polygon>' +
  '</svg>';

const SHARE_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="18" cy="5" r="3"></circle>' +
  '<circle cx="6" cy="12" r="3"></circle>' +
  '<circle cx="18" cy="19" r="3"></circle>' +
  '<line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>' +
  '<line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>' +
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

function sanitizeInt(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.floor(num));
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
    if (i > 0 && rev % 3 === 0) {
      out += '\u00A0';
    }
    out += digits[i];
  }
  return sign + out;
}

function pluralizeRu(n, one, few, many) {
  const abs = Math.abs(Math.floor(Number(n) || 0)) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
}

function toggleHidden(el, hidden) {
  if (!el || !el.classList) return;
  el.classList.toggle('hidden', Boolean(hidden));
}

// ==================== SAFE TELEGRAM WEBAPP HELPERS ====================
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
  return (
    typeof wa.ready === 'function' ||
    typeof wa.expand === 'function' ||
    Boolean(wa.HapticFeedback) ||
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

function getLocalStorage() {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

function getSessionStorage() {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage || null;
  } catch {
    return null;
  }
}

const memoryConsumedStartParams = new Set();

function isStartParamConsumed(param) {
  if (!param) return false;
  const ss = getSessionStorage();
  if (ss && typeof ss.getItem === 'function') {
    try {
      return ss.getItem(CONSUMED_START_PARAM_KEY) === param;
    } catch {
      // fall through to memory fallback
    }
  }
  return memoryConsumedStartParams.has(param);
}

function markStartParamConsumed(param) {
  if (!param) return;
  const ss = getSessionStorage();
  if (ss && typeof ss.setItem === 'function') {
    try {
      ss.setItem(CONSUMED_START_PARAM_KEY, param);
      return;
    } catch {
      // fall through to memory fallback
    }
  }
  memoryConsumedStartParams.add(param);
}

function copyTextToClipboard(text) {
  const str = String(text || '');
  if (!str) return Promise.resolve(false);

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      return navigator.clipboard
        .writeText(str)
        .then(() => true)
        .catch(() => copyViaTextarea(str));
    } catch {
      return Promise.resolve(copyViaTextarea(str));
    }
  }
  return Promise.resolve(copyViaTextarea(str));
}

function copyViaTextarea(text) {
  if (typeof document === 'undefined' || !document.body) return false;
  let area = null;
  try {
    area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-9999px';
    area.style.left = '-9999px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    area.setSelectionRange(0, text.length);
    return typeof document.execCommand === 'function'
      ? Boolean(document.execCommand('copy'))
      : false;
  } catch {
    return false;
  } finally {
    if (area && area.parentNode) {
      try {
        area.parentNode.removeChild(area);
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

// ==================== PURE URL & STATS HELPERS ====================
export function extractDeepLinkInfo(searchString, webApp) {
  const query = typeof searchString === 'string'
    ? searchString
    : (typeof window !== 'undefined' ? window.location?.search || '' : '');

  let suppressTelegramStartParam = false;
  try {
    const params = new URLSearchParams(query);
    const fromGame = (params.get('game') || '').trim();
    if (fromGame) return { param: fromGame, source: 'url' };
    const fromStartApp = (params.get('startapp') || '').trim();
    if (fromStartApp) return { param: fromStartApp, source: 'url' };
    const fromTgParam = (params.get('tgWebAppStartParam') || '').trim();
    if (fromTgParam) return { param: fromTgParam, source: 'url' };

    const fromVal = (params.get('from') || '').trim().toLowerCase();
    const catalogVal = (params.get('catalog') || '').trim().toLowerCase();
    if (fromVal === 'game' || catalogVal === '1' || catalogVal === 'true') {
      suppressTelegramStartParam = true;
    }
  } catch {
    // ignore malformed search string
  }

  if (suppressTelegramStartParam) {
    return { param: '', source: 'suppressed' };
  }

  const wa = webApp !== undefined ? webApp : getWebApp();
  const startParam = wa?.initDataUnsafe?.start_param;
  if (typeof startParam === 'string' && startParam.trim()) {
    return { param: startParam.trim(), source: 'telegram' };
  }
  return { param: '', source: 'none' };
}

export function extractDeepLinkParam(searchString, webApp) {
  return extractDeepLinkInfo(searchString, webApp).param;
}

export function buildGameUrl(game, searchString = undefined) {
  if (!game || typeof game.path !== 'string' || !game.path.trim()) return '';
  const rawPath = game.path.trim();

  const [basePart, existingQuery = ''] = rawPath.split('?');
  const params = new URLSearchParams(existingQuery);
  if (!params.has('hub')) {
    params.set('hub', '1');
  }

  const srcSearch = typeof searchString === 'string'
    ? searchString
    : (typeof window !== 'undefined' ? window.location?.search || '' : '');

  if (srcSearch) {
    try {
      const incoming = new URLSearchParams(srcSearch);
      for (let i = 0; i < FORWARDED_QUERY_KEYS.length; i += 1) {
        const key = FORWARDED_QUERY_KEYS[i];
        const val = incoming.get(key);
        if (val !== null && val.trim() !== '') {
          params.set(key, val.trim());
        }
      }
    } catch {
      // ignore malformed incoming query
    }
  }

  const qs = params.toString();
  return qs ? `${basePart}?${qs}` : basePart;
}

export function readGameStats(game, storage = null) {
  const empty = {
    coins: 0,
    bestScore: 0,
    bestLevel: 1,
    totalKills: 0,
    runsPlayed: 0,
    hasProgress: false,
  };
  if (!game || typeof game.statsKey !== 'string' || !game.statsKey.trim()) {
    return empty;
  }

  const ls = storage || getLocalStorage();
  if (!ls || typeof ls.getItem !== 'function') return empty;

  let raw = null;
  try {
    raw = ls.getItem(game.statsKey);
  } catch {
    return empty;
  }
  if (!raw || typeof raw !== 'string') return empty;

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return empty;
    const coins = sanitizeInt(parsed.coins, 0);
    const bestScore = sanitizeInt(parsed.bestScore, 0);
    const bestLevel = Math.max(1, sanitizeInt(parsed.bestLevel, 1));
    const totalKills = sanitizeInt(parsed.totalKills, 0);
    const runsPlayed = sanitizeInt(parsed.runsPlayed, 0);
    const hasProgress = bestScore > 0 || runsPlayed > 0 || coins > 0 || bestLevel > 1;
    return { coins, bestScore, bestLevel, totalKills, runsPlayed, hasProgress };
  } catch {
    return empty;
  }
}

// ==================== HUB CONTROLLER ====================
export function initHub(options = {}) {
  const dom = {
    shell: byId('hub-shell'),
    scroll: byId('hub-scroll'),
    redirectOverlay: byId('hub-redirect-overlay'),
    redirectTitle: byId('hub-redirect-title'),
    toast: byId('hub-toast'),
    tagline: byId('hub-tagline'),
    playerName: byId('hub-player-name'),
    gamesCount: byId('hub-games-count'),
    totalCoins: byId('hub-total-coins'),
    bestScore: byId('hub-best-score'),
    gamesList: byId('hub-games-list'),
    btnSuggestIdea: byId('btn-suggest-idea'),
    deeplinkCode: byId('hub-deeplink-code'),
    btnCopyDeeplink: byId('btn-copy-deeplink'),
    filterPills: queryAll('.filter-pill[data-filter]'),
    filterCounts: queryAll('[data-filter-count]'),
  };

  let catalog = {
    schemaVersion: 1,
    channel: {
      name: 'НАВАЙБКОЖЕНО',
      handle: '@navaibkozheno',
      url: DEFAULT_CHANNEL_URL,
      botAppUrl: '',
      tagline: 'Игровой хаб канала',
    },
    games: [],
  };

  let currentFilter = 'all';
  let ready = false;
  let toastTimer = null;
  let webAppEventsBound = false;
  const votedSet = new Set();
  const statsByGame = new Map();
  const cleanups = [];

  // ---- Telegram WebApp Integration ----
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
    style.setProperty('--safe-top', `${totalTop}px`);
    style.setProperty('--safe-bottom', `${totalBottom}px`);
    style.setProperty('--safe-left', `${totalLeft}px`);
    style.setProperty('--safe-right', `${totalRight}px`);

    if (document.documentElement.classList) {
      document.documentElement.classList.toggle('is-telegram', detectIsTelegram(wa));
    }
  }

  const onViewportOrSafeArea = () => applySafeAreaCss(getWebApp());

  function initTelegram() {
    const wa = getWebApp();
    applySafeAreaCss(wa);
    if (!wa) return false;

    try { wa.ready?.(); } catch { /* ignore */ }
    try { wa.expand?.(); } catch { /* ignore */ }

    try {
      if (typeof wa.disableVerticalSwipes === 'function' && supportsVersion(wa, '7.7')) {
        wa.disableVerticalSwipes();
      }
    } catch { /* ignore */ }

    try {
      if (typeof wa.setHeaderColor === 'function' && supportsVersion(wa, '6.1')) {
        try {
          wa.setHeaderColor(THEME_BG_COLOR);
        } catch {
          wa.setHeaderColor('bg_color');
        }
      }
    } catch { /* ignore */ }

    try {
      if (typeof wa.setBackgroundColor === 'function' && supportsVersion(wa, '6.1')) {
        wa.setBackgroundColor(THEME_BG_COLOR);
      }
    } catch { /* ignore */ }

    try {
      if (typeof wa.setBottomBarColor === 'function' && supportsVersion(wa, '7.10')) {
        wa.setBottomBarColor(THEME_BG_COLOR);
      }
    } catch { /* ignore */ }

    try {
      if (wa.BackButton && typeof wa.BackButton.hide === 'function' && supportsVersion(wa, '6.1')) {
        wa.BackButton.hide();
      }
    } catch { /* ignore */ }

    if (!webAppEventsBound && typeof wa.onEvent === 'function') {
      webAppEventsBound = true;
      try {
        wa.onEvent('safeAreaChanged', onViewportOrSafeArea);
        wa.onEvent('contentSafeAreaChanged', onViewportOrSafeArea);
        wa.onEvent('viewportChanged', onViewportOrSafeArea);
      } catch { /* ignore */ }
    }

    return detectIsTelegram(wa);
  }

  function haptic(type = 'selection') {
    const wa = getWebApp();
    if (!wa || !wa.HapticFeedback || !supportsVersion(wa, '6.1')) return false;
    const hf = wa.HapticFeedback;
    const kind = String(type || 'selection').toLowerCase();
    try {
      if (kind === 'selection' && typeof hf.selectionChanged === 'function') {
        hf.selectionChanged();
        return true;
      }
      if ((kind === 'light' || kind === 'medium' || kind === 'heavy' || kind === 'rigid' || kind === 'soft') &&
          typeof hf.impactOccurred === 'function') {
        hf.impactOccurred(kind);
        return true;
      }
      if ((kind === 'success' || kind === 'error' || kind === 'warning') &&
          typeof hf.notificationOccurred === 'function') {
        hf.notificationOccurred(kind);
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  function getUser() {
    const wa = getWebApp();
    const raw = wa?.initDataUnsafe?.user;
    if (raw && typeof raw === 'object' && (raw.id != null || raw.first_name || raw.firstName || raw.username)) {
      const firstName = String(raw.first_name || raw.firstName || '').trim() || 'Игрок';
      const username = String(raw.username || '').replace(/^@+/, '').trim();
      return {
        id: raw.id != null ? raw.id : 'tg_user',
        firstName,
        username,
        photoUrl: raw.photo_url || raw.photoUrl || null,
      };
    }
    return {
      id: 'local',
      firstName: 'Игрок',
      username: '',
      photoUrl: null,
    };
  }

  function openChannel(customUrl) {
    const url = (typeof customUrl === 'string' && customUrl.trim())
      || (typeof catalog?.channel?.url === 'string' && catalog.channel.url.trim())
      || DEFAULT_CHANNEL_URL;

    haptic('selection');
    const wa = getWebApp();
    if (detectIsTelegram(wa) && wa) {
      try {
        if (/^https:\/\/t\.me\//i.test(url) && typeof wa.openTelegramLink === 'function') {
          wa.openTelegramLink(url);
          return true;
        }
        if (typeof wa.openLink === 'function') {
          wa.openLink(url);
          return true;
        }
      } catch {
        // fallback below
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

  // ---- Toast Notifications ----
  function showToast(message, durationMs = 2100) {
    if (!message || !dom.toast) return;
    dom.toast.textContent = String(message);
    toggleHidden(dom.toast, false);
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
    }
    toastTimer = setTimeout(() => {
      toggleHidden(dom.toast, true);
      toastTimer = null;
    }, Math.max(600, Number(durationMs) || 2100));
  }

  // ---- Votes Persistence ----
  function loadVotes() {
    votedSet.clear();
    const ls = getLocalStorage();
    if (!ls) return;
    try {
      const raw = ls.getItem(VOTES_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed)
        ? parsed
        : (Array.isArray(parsed?.votedIds) ? parsed.votedIds : []);
      for (let i = 0; i < list.length; i += 1) {
        if (typeof list[i] === 'string' && list[i].trim()) {
          votedSet.add(list[i].trim());
        }
      }
    } catch {
      // ignore corrupted vote storage
    }
  }

  function saveVotes() {
    const ls = getLocalStorage();
    if (!ls) return false;
    try {
      ls.setItem(
        VOTES_STORAGE_KEY,
        JSON.stringify({
          version: 1,
          votedIds: Array.from(votedSet),
          updatedAt: Date.now(),
        })
      );
      return true;
    } catch {
      return false;
    }
  }

  function toggleVote(gameId) {
    if (typeof gameId !== 'string' || !gameId.trim()) return { voted: false, count: 0 };
    const id = gameId.trim();
    const game = catalog.games.find((g) => g && g.id === id);
    if (!game) return { voted: false, count: 0 };

    let voted = false;
    if (votedSet.has(id)) {
      votedSet.delete(id);
      voted = false;
      haptic('light');
    } else {
      votedSet.add(id);
      voted = true;
      haptic('success');
    }
    saveVotes();

    const count = sanitizeInt(game.baseVotes, 0) + (voted ? 1 : 0);
    renderGames();
    showToast(voted ? `Голос за «${game.title}» учтён!` : 'Голос снят');
    return { voted, count };
  }

  // ---- Live Stats Sync ----
  function refreshStats() {
    statsByGame.clear();
    let totalCoins = 0;
    let bestScore = 0;
    let liveCount = 0;
    let votingCount = 0;

    for (let i = 0; i < catalog.games.length; i += 1) {
      const game = catalog.games[i];
      if (!game) continue;
      if (game.status === 'live') {
        liveCount += 1;
        const st = readGameStats(game);
        statsByGame.set(game.id, st);
        totalCoins += st.coins;
        if (st.bestScore > bestScore) {
          bestScore = st.bestScore;
        }
      } else {
        votingCount += 1;
      }
    }

    const user = getUser();
    if (dom.playerName) {
      dom.playerName.textContent = user.firstName || (user.username ? `@${user.username}` : 'Игрок');
    }

    if (dom.totalCoins) {
      dom.totalCoins.textContent = formatNumber(totalCoins);
    }
    if (dom.bestScore) {
      dom.bestScore.textContent = formatNumber(bestScore);
    }
    if (dom.gamesCount) {
      const livePart = `${liveCount} ${pluralizeRu(liveCount, 'игра', 'игры', 'игр')}`;
      const votePart = `${votingCount} ${pluralizeRu(votingCount, 'идея', 'идеи', 'идей')}`;
      dom.gamesCount.textContent = votingCount > 0 ? `${livePart} · ${votePart}` : livePart;
    }

    const countMap = {
      all: catalog.games.length,
      live: liveCount,
      voting: votingCount,
    };
    for (let i = 0; i < dom.filterCounts.length; i += 1) {
      const badge = dom.filterCounts[i];
      const key = badge.getAttribute ? badge.getAttribute('data-filter-count') : '';
      if (key && Object.prototype.hasOwnProperty.call(countMap, key)) {
        badge.textContent = String(countMap[key]);
      }
    }

    const firstLive = catalog.games.find((g) => g && g.status === 'live');
    if (dom.deeplinkCode && firstLive) {
      dom.deeplinkCode.textContent = `?startapp=${firstLive.id}`;
      dom.deeplinkCode.title = buildShareableDeepLink(firstLive.id);
    }

    return {
      totalCoins,
      bestScore,
      liveCount,
      votingCount,
      byGame: Object.fromEntries(statsByGame.entries()),
    };
  }

  // ---- Deep-Link Router & Navigation ----
  function shouldAutoRedirect(info) {
    if (!info || !info.param) return false;
    if (info.source === 'url') return true;
    if (info.source === 'telegram') {
      return !isStartParamConsumed(info.param);
    }
    return false;
  }

  function resolveDeepLink(overrideParam) {
    let param = '';
    let source = 'override';
    if (typeof overrideParam === 'string' && overrideParam.trim()) {
      param = overrideParam.trim();
    } else {
      const info = extractDeepLinkInfo();
      param = info.param;
      source = info.source;
    }

    if (!param) return null;

    const consumed = source === 'telegram' && isStartParamConsumed(param);
    const lower = param.toLowerCase();
    const matched = catalog.games.find(
      (g) => g && typeof g.id === 'string' && g.id.toLowerCase() === lower
    );
    if (!matched) {
      return { param, source, consumed, game: null, isLive: false, targetUrl: '' };
    }

    const isLive = matched.status === 'live' && typeof matched.path === 'string' && matched.path.trim() !== '';
    const targetUrl = isLive ? buildGameUrl(matched) : '';
    return { param, source, consumed, game: matched, isLive, targetUrl };
  }

  function showRedirectSplash(title) {
    if (dom.redirectTitle) {
      dom.redirectTitle.textContent = title ? `ЗАПУСКАЕМ ${String(title).toUpperCase()}…` : 'ЗАПУСКАЕМ ИГРУ…';
    }
    toggleHidden(dom.redirectOverlay, false);
  }

  function hideRedirectSplash() {
    toggleHidden(dom.redirectOverlay, true);
  }

  function navigateToUrl(url, replace = false) {
    if (!url || typeof window === 'undefined' || !window.location) return false;
    try {
      if (replace && typeof window.location.replace === 'function') {
        window.location.replace(url);
      } else {
        window.location.href = url;
      }
      return true;
    } catch {
      return false;
    }
  }

  function openGame(gameId, { replace = false } = {}) {
    const game = catalog.games.find((g) => g && g.id === gameId);
    if (!game || game.status !== 'live') return false;
    const url = buildGameUrl(game);
    if (!url) return false;

    haptic('medium');
    showRedirectSplash(game.title);
    return navigateToUrl(url, replace);
  }

  function buildShareableDeepLink(gameId) {
    const cleanId = String(gameId || '').trim();
    const rawBotAppUrl = typeof catalog?.channel?.botAppUrl === 'string'
      ? catalog.channel.botAppUrl.trim()
      : '';
    if (rawBotAppUrl) {
      const base = rawBotAppUrl.replace(/\/+$/, '');
      if (!cleanId) return base;
      const sep = base.includes('?') ? '&' : '?';
      return `${base}${sep}startapp=${encodeURIComponent(cleanId)}`;
    }
    if (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null') {
      const base = `${window.location.origin}${window.location.pathname || '/'}`;
      return cleanId ? `${base}?startapp=${encodeURIComponent(cleanId)}` : base;
    }
    return cleanId ? `?startapp=${encodeURIComponent(cleanId)}` : '';
  }

  function handleShareGame(game) {
    if (!game) return;
    haptic('selection');
    const url = buildShareableDeepLink(game.id);
    const shareText = `Зацени «${game.title}» прямо в Telegram от @navaibkozheno!`;
    const wa = getWebApp();

    if (detectIsTelegram(wa) && typeof wa.openTelegramLink === 'function' && /^https?:\/\//i.test(url)) {
      try {
        const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(shareText)}`;
        wa.openTelegramLink(tgUrl);
        return;
      } catch {
        // fallback to clipboard
      }
    }

    copyTextToClipboard(url).then((ok) => {
      showToast(ok ? `Ссылка на «${game.title}» скопирована!` : `Ссылка: ?startapp=${game.id}`);
    });
  }

  // ---- Filter State ----
  function setFilter(nextFilter) {
    const normalized = nextFilter === 'live' || nextFilter === 'voting' ? nextFilter : 'all';
    currentFilter = normalized;

    for (let i = 0; i < dom.filterPills.length; i += 1) {
      const pill = dom.filterPills[i];
      const val = pill.getAttribute ? pill.getAttribute('data-filter') : '';
      const active = val === normalized;
      if (pill.classList) {
        pill.classList.toggle('is-active', active);
        pill.classList.toggle('active', active);
      }
      if (typeof pill.setAttribute === 'function') {
        pill.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }

    renderGames();
  }

  // ---- Safe XSS-Free Game Card Rendering ----
  function createGameCard(game) {
    const isLive = game.status === 'live';
    const isVoted = !isLive && votedSet.has(game.id);

    const cardClasses = ['game-card', isLive ? 'game-card--live' : 'game-card--voting'];
    if (isVoted) cardClasses.push('is-voted');

    const card = createEl('article', cardClasses.join(' '));
    if (!card) return null;
    if (typeof card.setAttribute === 'function') {
      card.setAttribute('data-game-id', String(game.id || ''));
    }

    // 16:9 Media Cover + Badges
    const media = createEl('div', 'game-card__media');
    if (media) {
      if (typeof game.cover === 'string' && game.cover.trim()) {
        const img = createEl('img', 'game-card__cover');
        if (img) {
          img.src = game.cover.trim();
          img.alt = String(game.title || 'Игра');
          img.loading = 'lazy';
          img.decoding = 'async';
          media.appendChild(img);
        }
      }

      if (typeof game.badge === 'string' && game.badge.trim()) {
        const badge = createEl(
          'span',
          `game-card__badge ${isLive ? 'game-card__badge--live' : 'game-card__badge--voting'}`,
          game.badge.trim()
        );
        if (badge) media.appendChild(badge);
      }

      // Live personal record pill overlaid bottom-left on live games
      if (isLive) {
        const st = statsByGame.get(game.id) || readGameStats(game);
        const rec = createEl('div', 'game-card__record');
        if (rec) {
          const dot = createEl('span', 'game-card__record-dot');
          if (dot) rec.appendChild(dot);

          if (st.hasProgress) {
            rec.appendChild(createEl('span', '', 'Рекорд'));
            rec.appendChild(createEl('span', 'record-val', formatNumber(st.bestScore)));
            rec.appendChild(createEl('span', '', `· Волна ${st.bestLevel}`));
          } else {
            rec.appendChild(createEl('span', '', 'ДОСТУПНО СЕЙЧАС'));
          }
          media.appendChild(rec);
        }
      }

      card.appendChild(media);
    }

    // Card Body
    const body = createEl('div', 'game-card__body');
    if (body) {
      const titleEl = createEl('h2', 'game-card__title', game.title || game.id);
      if (titleEl) body.appendChild(titleEl);

      if (typeof game.subtitle === 'string' && game.subtitle.trim()) {
        const subEl = createEl('p', 'game-card__subtitle', game.subtitle.trim());
        if (subEl) body.appendChild(subEl);
      }

      // @requester Quote Chip
      const hasRequester = typeof game.requestBy === 'string' && game.requestBy.trim() !== '';
      const hasQuote = typeof game.requestQuote === 'string' && game.requestQuote.trim() !== '';
      if (hasRequester || hasQuote) {
        const quoteBox = createEl('div', 'game-card__quote');
        if (quoteBox) {
          if (hasRequester) {
            const reqEl = createEl('span', 'game-card__requester', `Идея: ${game.requestBy.trim()}`);
            if (reqEl) quoteBox.appendChild(reqEl);
          }
          if (hasQuote) {
            const txtEl = createEl('span', 'game-card__quote-text', `«${game.requestQuote.trim()}»`);
            if (txtEl) quoteBox.appendChild(txtEl);
          }
          body.appendChild(quoteBox);
        }
      }

      // Tags
      if (Array.isArray(game.tags) && game.tags.length > 0) {
        const tagsRow = createEl('div', 'game-card__tags');
        if (tagsRow) {
          for (let t = 0; t < game.tags.length; t += 1) {
            const tagText = String(game.tags[t] || '').trim();
            if (!tagText) continue;
            const tagEl = createEl('span', 'game-tag', tagText);
            if (tagEl) tagsRow.appendChild(tagEl);
          }
          if (tagsRow.children.length > 0) body.appendChild(tagsRow);
        }
      }

      // Actions Row
      const actions = createEl('div', 'game-card__actions');
      if (actions) {
        if (isLive) {
          const targetUrl = buildGameUrl(game);
          const playLink = createEl('a', 'btn-hub-play');
          if (playLink) {
            playLink.href = targetUrl;
            if (typeof playLink.setAttribute === 'function') {
              playLink.setAttribute('data-play-game', String(game.id));
            }
            // Static play SVG + safe textContent span
            playLink.innerHTML = PLAY_SVG;
            const labelSpan = createEl('span', '', 'ИГРАТЬ');
            if (labelSpan) playLink.appendChild(labelSpan);
            actions.appendChild(playLink);
          }

          const shareBtn = createEl('button', 'btn-hub-share');
          if (shareBtn) {
            shareBtn.type = 'button';
            if (typeof shareBtn.setAttribute === 'function') {
              shareBtn.setAttribute('data-share-game', String(game.id));
              shareBtn.setAttribute('aria-label', `Поделиться игрой ${game.title || ''}`);
            }
            shareBtn.innerHTML = SHARE_SVG;
            actions.appendChild(shareBtn);
          }
        } else {
          const totalVotes = sanitizeInt(game.baseVotes, 0) + (isVoted ? 1 : 0);
          const voteBtn = createEl('button', isVoted ? 'btn-hub-vote is-voted' : 'btn-hub-vote');
          if (voteBtn) {
            voteBtn.type = 'button';
            if (typeof voteBtn.setAttribute === 'function') {
              voteBtn.setAttribute('data-vote-game', String(game.id));
              voteBtn.setAttribute('aria-pressed', isVoted ? 'true' : 'false');
            }

            const leftWrap = createEl('span', 'btn-hub-vote__left');
            if (leftWrap) {
              const arrow = createEl('span', 'vote-arrow', '▲');
              const label = createEl('span', '', isVoted ? 'ГОЛОС УЧТЁН' : 'ХОЧУ ЭТУ ИГРУ');
              if (arrow) leftWrap.appendChild(arrow);
              if (label) leftWrap.appendChild(label);
              voteBtn.appendChild(leftWrap);
            }

            const countBadge = createEl('span', 'vote-count', formatNumber(totalVotes));
            if (countBadge) voteBtn.appendChild(countBadge);
            actions.appendChild(voteBtn);
          }
        }
        body.appendChild(actions);
      }

      card.appendChild(body);
    }

    return card;
  }

  function renderGames() {
    const listEl = dom.gamesList;
    if (!listEl) return;

    const filtered = catalog.games.filter((game) => {
      if (!game) return false;
      if (currentFilter === 'live') return game.status === 'live';
      if (currentFilter === 'voting') return game.status !== 'live';
      return true;
    });

    listEl.innerHTML = '';

    if (filtered.length === 0) {
      const empty = createEl(
        'div',
        'hub-empty',
        currentFilter === 'live'
          ? 'Скоро здесь появятся новые игры!'
          : 'Игры в этой категории пока отсутствуют'
      );
      if (empty) listEl.appendChild(empty);
      return;
    }

    const frag = typeof document !== 'undefined' && document.createDocumentFragment
      ? document.createDocumentFragment()
      : null;

    for (let i = 0; i < filtered.length; i += 1) {
      const card = createGameCard(filtered[i]);
      if (!card) continue;
      if (frag) frag.appendChild(card);
      else listEl.appendChild(card);
    }

    if (frag) listEl.appendChild(frag);
  }

  function renderCatalogError(errMsg) {
    if (!dom.gamesList) return;
    dom.gamesList.innerHTML = '';
    const box = createEl('div', 'hub-error', errMsg || 'Не удалось загрузить каталог игр');
    if (box) dom.gamesList.appendChild(box);
  }

  // ---- Event Wiring ----
  function wireDomEvents() {
    for (let i = 0; i < dom.filterPills.length; i += 1) {
      const pill = dom.filterPills[i];
      if (!pill || typeof pill.addEventListener !== 'function') continue;
      const onClick = () => {
        const next = pill.getAttribute ? pill.getAttribute('data-filter') : 'all';
        haptic('selection');
        setFilter(next || 'all');
      };
      pill.addEventListener('click', onClick);
      cleanups.push(() => pill.removeEventListener('click', onClick));
    }

    if (dom.gamesList && typeof dom.gamesList.addEventListener === 'function') {
      const onListClick = (e) => {
        const target = e?.target;
        if (!target || typeof target.closest !== 'function') return;

        const playLink = target.closest('[data-play-game]');
        if (playLink) {
          const gameId = playLink.getAttribute('data-play-game');
          if (gameId) {
            if (typeof e.preventDefault === 'function') e.preventDefault();
            openGame(gameId, { replace: false });
          }
          return;
        }

        const shareBtn = target.closest('[data-share-game]');
        if (shareBtn) {
          const gameId = shareBtn.getAttribute('data-share-game');
          const game = catalog.games.find((g) => g && g.id === gameId);
          if (game) handleShareGame(game);
          return;
        }

        const voteBtn = target.closest('[data-vote-game]');
        if (voteBtn) {
          const gameId = voteBtn.getAttribute('data-vote-game');
          if (gameId) toggleVote(gameId);
        }
      };
      dom.gamesList.addEventListener('click', onListClick);
      cleanups.push(() => dom.gamesList.removeEventListener('click', onListClick));
    }

    if (dom.btnSuggestIdea && typeof dom.btnSuggestIdea.addEventListener === 'function') {
      const onSuggest = () => openChannel();
      dom.btnSuggestIdea.addEventListener('click', onSuggest);
      cleanups.push(() => dom.btnSuggestIdea.removeEventListener('click', onSuggest));
    }

    if (dom.btnCopyDeeplink && typeof dom.btnCopyDeeplink.addEventListener === 'function') {
      const onCopy = () => {
        haptic('success');
        const firstLive = catalog.games.find((g) => g && g.status === 'live');
        const link = buildShareableDeepLink(firstLive ? firstLive.id : 'bridge_rush');
        copyTextToClipboard(link).then((ok) => {
          showToast(ok ? 'Прямая ссылка скопирована!' : `Ссылка: ${link}`);
        });
      };
      dom.btnCopyDeeplink.addEventListener('click', onCopy);
      cleanups.push(() => dom.btnCopyDeeplink.removeEventListener('click', onCopy));
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onResume = () => {
        if (!ready) return;
        hideRedirectSplash();
        loadVotes();
        refreshStats();
        renderGames();
      };
      window.addEventListener('pageshow', onResume);
      window.addEventListener('focus', onResume);
      window.addEventListener('storage', onResume);
      cleanups.push(() => {
        window.removeEventListener('pageshow', onResume);
        window.removeEventListener('focus', onResume);
        window.removeEventListener('storage', onResume);
      });
    }

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      const onVis = () => {
        if (ready && document.visibilityState === 'visible') {
          hideRedirectSplash();
          loadVotes();
          refreshStats();
          renderGames();
        }
      };
      document.addEventListener('visibilitychange', onVis);
      cleanups.push(() => document.removeEventListener('visibilitychange', onVis));
    }
  }

  // ---- Catalog Loading & Boot Sequence ----
  async function loadCatalog() {
    if (options.catalog && typeof options.catalog === 'object') {
      return options.catalog;
    }
    const fetchFn = options.fetch || (typeof fetch === 'function' ? fetch : null);
    if (!fetchFn) {
      throw new Error('Fetch API unavailable');
    }
    const url = options.catalogUrl || './games.json';
    const resp = await fetchFn(url, { cache: 'no-store' });
    if (!resp || !resp.ok) {
      throw new Error(`HTTP ${resp ? resp.status : 'error'} loading ${url}`);
    }
    return resp.json();
  }

  function applyCatalog(raw) {
    if (raw && typeof raw === 'object') {
      if (raw.channel && typeof raw.channel === 'object') {
        catalog.channel = { ...catalog.channel, ...raw.channel };
      }
      if (Array.isArray(raw.games)) {
        catalog.games = raw.games.filter((g) => g && typeof g === 'object' && typeof g.id === 'string');
      }
      if (Number.isFinite(raw.schemaVersion)) {
        catalog.schemaVersion = raw.schemaVersion;
      }
    }

    if (dom.tagline && catalog.channel?.tagline) {
      const textSpan = dom.tagline.querySelector?.('span:not(.subtitle-dot)');
      if (textSpan) {
        textSpan.textContent = catalog.channel.tagline;
      }
    }
  }

  function dispose() {
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      try { fn(); } catch { /* ignore */ }
    }
    const wa = getWebApp();
    if (webAppEventsBound && wa && typeof wa.offEvent === 'function') {
      try {
        wa.offEvent('safeAreaChanged', onViewportOrSafeArea);
        wa.offEvent('contentSafeAreaChanged', onViewportOrSafeArea);
        wa.offEvent('viewportChanged', onViewportOrSafeArea);
      } catch { /* ignore */ }
      webAppEventsBound = false;
    }
  }

  // ---- Execute Boot ----
  initTelegram();
  loadVotes();
  wireDomEvents();

  // If an unconsumed deep-link param is present on load, display splash immediately to prevent Hub flash
  const initialDeepLinkInfo = extractDeepLinkInfo();
  if (!options.disableAutoRedirect && shouldAutoRedirect(initialDeepLinkInfo)) {
    showRedirectSplash('');
  }

  const readyPromise = loadCatalog()
    .then((raw) => {
      applyCatalog(raw);
      refreshStats();
      ready = true;

      // Instant Deep-Link Router (prevents Telegram sessionStorage start_param redirect loops)
      if (!options.disableAutoRedirect) {
        const info = extractDeepLinkInfo();
        if (shouldAutoRedirect(info)) {
          const route = resolveDeepLink(info.param);
          if (route && route.isLive && route.targetUrl) {
            if (info.source === 'telegram') {
              markStartParamConsumed(info.param);
            } else {
              const waStart = getWebApp()?.initDataUnsafe?.start_param;
              if (typeof waStart === 'string' && waStart.trim()) {
                markStartParamConsumed(waStart.trim());
              }
            }
            showRedirectSplash(route.game.title);
            navigateToUrl(route.targetUrl, true);
            return api;
          }
          hideRedirectSplash();
          if (route && route.game && !route.isLive) {
            if (info.source === 'telegram') {
              markStartParamConsumed(info.param);
            }
            showToast(`«${route.game.title}» скоро выйдет — голосуй ниже!`);
          }
        } else {
          hideRedirectSplash();
        }
      } else {
        hideRedirectSplash();
      }

      setFilter('all');
      return api;
    })
    .catch((err) => {
      hideRedirectSplash();
      ready = true;
      renderCatalogError('Не удалось загрузить список игр. Обнови страницу.');
      if (typeof console !== 'undefined' && console.error) {
        console.error('[Hub] Failed to load games.json:', err);
      }
      return api;
    });

  const api = {
    version: 1,
    get ready() {
      return ready;
    },
    readyPromise,
    get isTelegram() {
      return detectIsTelegram(getWebApp());
    },
    getCatalog: () => catalog,
    getGames: () => catalog.games.slice(),
    getFilter: () => currentFilter,
    setFilter,
    getStats: () => refreshStats(),
    refreshStats,
    getVotes: () => Array.from(votedSet),
    toggleVote,
    resolveDeepLink,
    buildGameUrl: (gameOrId, extraSearch) => {
      const g = typeof gameOrId === 'string'
        ? catalog.games.find((item) => item && item.id === gameOrId)
        : gameOrId;
      return buildGameUrl(g, extraSearch);
    },
    buildShareableDeepLink,
    openGame,
    openChannel,
    showToast,
    getUser,
    haptic,
    dispose,
  };

  if (typeof window !== 'undefined') {
    window.__NAVAIBKOZHENO_HUB__ = api;
  }

  return api;
}

// Auto-bootstrap in browser
if (
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  !window.__NAVAIBKOZHENO_HUB_NO_AUTOBOOT__
) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initHub(), { once: true });
  } else {
    initHub();
  }
}

export default initHub;
