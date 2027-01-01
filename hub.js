// НАВАЙБКОЖЕНО — Unified Telegram Mini App Hub Controller (Games + Minecraft Mods)
// Brutal TG Minimal (#0A0A0D / #14151A / #FAFCFF / #C6FF2E + #22E58B)
// Pure ES module (zero external dependencies)

export const VOTES_STORAGE_KEY = 'navaibkozheno_hub_votes_v1';
export const MOD_VOTES_STORAGE_KEY = 'navaibkozheno_hub_mod_votes_v1';
export const CONSUMED_START_PARAM_KEY = 'navaibkozheno_hub_consumed_start_param';
const THEME_BG_COLOR = '#0A0A0D';
const DEFAULT_CHANNEL_URL = 'https://t.me/navaibkozheno';
const FORWARDED_QUERY_KEYS = ['demo', 'adbot', 'level', 'mode'];

const DEFAULT_MOD_INSTALL_STEPS = [
  'Java (Forge / Fabric): скачай .jar и перенеси файл в папку .minecraft/mods',
  'Bedrock (телефон / ПК): открой скачанный .mcaddon — Minecraft импортирует мод сам',
  'Включи аддон в настройках мира и запускай игру!',
];

const PLAY_SVG =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<polygon points="7,4.8 20,12 7,19.2"></polygon>' +
  '</svg>';

const DOWNLOAD_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M12 3v12"></path>' +
  '<polyline points="7 11 12 16 17 11"></polyline>' +
  '<path d="M5 20h14"></path>' +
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

function sanitizeDownloadUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^(https?:\/\/|\.\/|\.\.\/|\/)/i.test(trimmed)) {
    return trimmed;
  }
  return '';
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

function isInHubSectionParam(param) {
  const lower = String(param || '').trim().toLowerCase();
  return lower === 'mods' || lower === 'games' || lower.startsWith('mod_');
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
    const fromMod = (params.get('mod') || '').trim();
    if (fromMod) {
      const normalizedMod = /^mod_/i.test(fromMod) ? fromMod : `mod_${fromMod}`;
      return { param: normalizedMod, source: 'url' };
    }
    const fromTab = (params.get('tab') || '').trim().toLowerCase();
    if (fromTab === 'mods' || fromTab === 'games') {
      return { param: fromTab, source: 'url' };
    }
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
    filtersNav: byId('hub-filters'),
    filterLabelLive: byId('filter-label-live'),
    gamesList: byId('hub-games-list'),
    suggestKicker: byId('suggest-kicker'),
    suggestTitle: byId('suggest-title'),
    suggestDesc: byId('suggest-desc'),
    btnSuggestIdea: byId('btn-suggest-idea'),
    btnSuggestLabel: byId('btn-suggest-label'),
    deeplinkLabel: byId('deeplink-label'),
    deeplinkCode: byId('hub-deeplink-code'),
    btnCopyDeeplink: byId('btn-copy-deeplink'),
    installModal: byId('hub-install-modal'),
    installTitle: byId('hub-install-title'),
    installMeta: byId('hub-install-meta'),
    installSteps: byId('hub-install-steps'),
    installDownload: byId('hub-install-download'),
    installClose: byId('hub-install-close'),
    installOk: byId('hub-install-ok'),
    sectionTabs: queryAll('.section-tab[data-section]'),
    sectionCounts: queryAll('[data-section-count]'),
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
      tagline: 'Игры и моды по идеям подписчиков',
    },
    games: [],
  };

  let modsCatalog = {
    schemaVersion: 1,
    mods: [],
  };

  let currentSection = 'games'; // 'games' | 'mods'
  let currentFilter = 'all'; // 'all' | 'live' | 'voting'
  let highlightedModId = '';
  let highlightTimer = null;
  let activeModalMod = null;
  let ready = false;
  let toastTimer = null;
  let webAppEventsBound = false;
  const votedSet = new Set();
  const modVotedSet = new Set();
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

  function openExternalLink(url) {
    const safeUrl = sanitizeDownloadUrl(url);
    if (!safeUrl) return false;
    const wa = getWebApp();
    if (detectIsTelegram(wa) && wa) {
      try {
        if (/^https:\/\/t\.me\//i.test(safeUrl) && typeof wa.openTelegramLink === 'function') {
          wa.openTelegramLink(safeUrl);
          return true;
        }
        if (/^https?:\/\//i.test(safeUrl) && typeof wa.openLink === 'function') {
          wa.openLink(safeUrl);
          return true;
        }
      } catch {
        // fallback below
      }
    }

    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      try {
        window.open(safeUrl, '_blank', 'noopener,noreferrer');
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  function openChannel(customUrl) {
    const url = (typeof customUrl === 'string' && customUrl.trim())
      || (typeof catalog?.channel?.url === 'string' && catalog.channel.url.trim())
      || DEFAULT_CHANNEL_URL;

    haptic('selection');
    return openExternalLink(url);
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

  // ---- Votes Persistence (Separate for Games & Mods) ----
  function loadVoteSet(storageKey, targetSet) {
    targetSet.clear();
    const ls = getLocalStorage();
    if (!ls) return;
    try {
      const raw = ls.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed)
        ? parsed
        : (Array.isArray(parsed?.votedIds) ? parsed.votedIds : []);
      for (let i = 0; i < list.length; i += 1) {
        if (typeof list[i] === 'string' && list[i].trim()) {
          targetSet.add(list[i].trim());
        }
      }
    } catch {
      // ignore corrupted vote storage
    }
  }

  function saveVoteSet(storageKey, sourceSet) {
    const ls = getLocalStorage();
    if (!ls) return false;
    try {
      ls.setItem(
        storageKey,
        JSON.stringify({
          version: 1,
          votedIds: Array.from(sourceSet),
          updatedAt: Date.now(),
        })
      );
      return true;
    } catch {
      return false;
    }
  }

  function loadAllVotes() {
    loadVoteSet(VOTES_STORAGE_KEY, votedSet);
    loadVoteSet(MOD_VOTES_STORAGE_KEY, modVotedSet);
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
    saveVoteSet(VOTES_STORAGE_KEY, votedSet);

    const count = sanitizeInt(game.baseVotes, 0) + (voted ? 1 : 0);
    renderCatalog();
    showToast(voted ? `Голос за «${game.title}» учтён!` : 'Голос снят');
    return { voted, count };
  }

  function toggleModVote(modId) {
    if (typeof modId !== 'string' || !modId.trim()) return { voted: false, count: 0 };
    const id = modId.trim();
    const mod = modsCatalog.mods.find((m) => m && m.id === id);
    if (!mod) return { voted: false, count: 0 };

    let voted = false;
    if (modVotedSet.has(id)) {
      modVotedSet.delete(id);
      voted = false;
      haptic('light');
    } else {
      modVotedSet.add(id);
      voted = true;
      haptic('success');
    }
    saveVoteSet(MOD_VOTES_STORAGE_KEY, modVotedSet);

    const count = sanitizeInt(mod.baseVotes, 0) + (voted ? 1 : 0);
    renderCatalog();
    showToast(voted ? `Голос за мод «${mod.title}» учтён!` : 'Голос снят');
    return { voted, count };
  }

  // ---- Suggestion Card & Deep-Link Bar Copy per Section ----
  function updateSectionCopy() {
    const isMods = currentSection === 'mods';
    const handle = catalog?.channel?.handle || '@navaibkozheno';

    if (dom.filterLabelLive) {
      dom.filterLabelLive.textContent = isMods ? 'Скачать' : 'Играть';
    }
    if (dom.filtersNav && typeof dom.filtersNav.setAttribute === 'function') {
      dom.filtersNav.setAttribute(
        'aria-label',
        isMods ? 'Фильтр модов Minecraft' : 'Фильтр каталога игр'
      );
    }
    if (dom.gamesList && typeof dom.gamesList.setAttribute === 'function') {
      dom.gamesList.setAttribute(
        'aria-labelledby',
        isMods ? 'tab-section-mods' : 'tab-section-games'
      );
    }
    if (dom.shell && typeof dom.shell.setAttribute === 'function') {
      dom.shell.setAttribute('data-section', currentSection);
    }

    if (dom.suggestKicker) {
      dom.suggestKicker.textContent = isMods
        ? '[ ИДЕЯ ПОДПИСЧИКА → МОД MINECRAFT ]'
        : '[ ИДЕЯ ПОДПИСЧИКА → НОВЫЙ ВЫПУСК ]';
    }
    if (dom.suggestTitle) {
      dom.suggestTitle.textContent = isMods
        ? 'ЗАКАЖИ СВОЙ МОД MINECRAFT'
        : 'ПРИДУМАЙ СЛЕДУЮЩУЮ ИГРУ';
    }
    if (dom.suggestDesc) {
      dom.suggestDesc.textContent = '';
      if (isMods) {
        dom.suggestDesc.appendChild(document.createTextNode('Напиши идею мода в комментариях канала '));
        const strong = createEl('strong', '', handle);
        if (strong) dom.suggestDesc.appendChild(strong);
        dom.suggestDesc.appendChild(
          document.createTextNode(' — соберём под Java / Bedrock и выложим прямо в этот хаб!')
        );
      } else {
        dom.suggestDesc.appendChild(document.createTextNode('Напиши свою идею в комментариях канала '));
        const strong = createEl('strong', '', handle);
        if (strong) dom.suggestDesc.appendChild(strong);
        dom.suggestDesc.appendChild(
          document.createTextNode(' — лучшую соберём в следующем ролике и добавим прямо в этот хаб!')
        );
      }
    }
    if (dom.btnSuggestLabel) {
      dom.btnSuggestLabel.textContent = isMods
        ? 'Предложить мод в ТГ →'
        : 'Предложить свою игру в ТГ →';
    }
    if (dom.deeplinkLabel) {
      dom.deeplinkLabel.textContent = isMods
        ? 'Прямая ссылка на моды:'
        : 'Прямая ссылка на #1:';
    }

    const firstLiveGame = catalog.games.find((g) => g && g.status === 'live');
    const targetParam = isMods ? 'mods' : (firstLiveGame ? firstLiveGame.id : 'bridge_rush');
    if (dom.deeplinkCode) {
      dom.deeplinkCode.textContent = `?startapp=${targetParam}`;
      dom.deeplinkCode.title = buildShareableDeepLink(targetParam);
    }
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

    let modsLiveCount = 0;
    let modsVotingCount = 0;
    for (let i = 0; i < modsCatalog.mods.length; i += 1) {
      const mod = modsCatalog.mods[i];
      if (!mod) continue;
      if (mod.status === 'live') modsLiveCount += 1;
      else modsVotingCount += 1;
    }
    const modsTotalCount = modsCatalog.mods.length;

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
      if (modsTotalCount > 0) {
        const modsPart = `${modsTotalCount} ${pluralizeRu(modsTotalCount, 'мод', 'мода', 'модов')}`;
        dom.gamesCount.textContent = `${livePart} · ${modsPart}`;
      } else if (votingCount > 0) {
        const votePart = `${votingCount} ${pluralizeRu(votingCount, 'идея', 'идеи', 'идей')}`;
        dom.gamesCount.textContent = `${livePart} · ${votePart}`;
      } else {
        dom.gamesCount.textContent = livePart;
      }
    }

    const sectionCountMap = {
      games: catalog.games.length,
      mods: modsTotalCount,
    };
    for (let i = 0; i < dom.sectionCounts.length; i += 1) {
      const badge = dom.sectionCounts[i];
      const key = badge.getAttribute ? badge.getAttribute('data-section-count') : '';
      if (key && Object.prototype.hasOwnProperty.call(sectionCountMap, key)) {
        badge.textContent = String(sectionCountMap[key]);
      }
    }

    const activeCountMap = currentSection === 'mods'
      ? { all: modsTotalCount, live: modsLiveCount, voting: modsVotingCount }
      : { all: catalog.games.length, live: liveCount, voting: votingCount };

    for (let i = 0; i < dom.filterCounts.length; i += 1) {
      const badge = dom.filterCounts[i];
      const key = badge.getAttribute ? badge.getAttribute('data-filter-count') : '';
      if (key && Object.prototype.hasOwnProperty.call(activeCountMap, key)) {
        badge.textContent = String(activeCountMap[key]);
      }
    }

    updateSectionCopy();

    return {
      totalCoins,
      bestScore,
      liveCount,
      votingCount,
      modsCount: modsTotalCount,
      modsLiveCount,
      modsVotingCount,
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

    if (lower === 'mods' || lower === 'games') {
      return {
        param,
        source,
        consumed,
        kind: 'section',
        section: lower,
        game: null,
        mod: null,
        isLive: false,
        targetUrl: '',
      };
    }

    if (lower.startsWith('mod_')) {
      const modIdLower = lower.slice(4);
      const matchedMod = modsCatalog.mods.find(
        (m) => m && typeof m.id === 'string' && m.id.toLowerCase() === modIdLower
      );
      return {
        param,
        source,
        consumed,
        kind: 'mod',
        section: 'mods',
        game: null,
        mod: matchedMod || null,
        isLive: Boolean(matchedMod && matchedMod.status === 'live' && sanitizeDownloadUrl(matchedMod.downloadUrl)),
        targetUrl: '',
      };
    }

    const matched = catalog.games.find(
      (g) => g && typeof g.id === 'string' && g.id.toLowerCase() === lower
    );
    if (!matched) {
      return {
        param,
        source,
        consumed,
        kind: 'unknown',
        section: currentSection,
        game: null,
        mod: null,
        isLive: false,
        targetUrl: '',
      };
    }

    const isLive = matched.status === 'live' && typeof matched.path === 'string' && matched.path.trim() !== '';
    const targetUrl = isLive ? buildGameUrl(matched) : '';
    return {
      param,
      source,
      consumed,
      kind: 'game',
      section: 'games',
      game: matched,
      mod: null,
      isLive,
      targetUrl,
    };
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

  function downloadMod(modOrId) {
    const mod = typeof modOrId === 'string'
      ? modsCatalog.mods.find((m) => m && m.id === modOrId)
      : modOrId;
    if (!mod || mod.status !== 'live') return false;
    const safeUrl = sanitizeDownloadUrl(mod.downloadUrl);
    if (!safeUrl) return false;

    haptic('medium');
    showToast(`Открываем загрузку «${mod.title}»…`);
    return openExternalLink(safeUrl);
  }

  function buildShareableDeepLink(startParam) {
    const cleanParam = String(startParam || '').trim();
    const rawBotAppUrl = typeof catalog?.channel?.botAppUrl === 'string'
      ? catalog.channel.botAppUrl.trim()
      : '';
    if (rawBotAppUrl) {
      const base = rawBotAppUrl.replace(/\/+$/, '');
      if (!cleanParam) return base;
      const sep = base.includes('?') ? '&' : '?';
      return `${base}${sep}startapp=${encodeURIComponent(cleanParam)}`;
    }
    if (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null') {
      const base = `${window.location.origin}${window.location.pathname || '/'}`;
      return cleanParam ? `${base}?startapp=${encodeURIComponent(cleanParam)}` : base;
    }
    return cleanParam ? `?startapp=${encodeURIComponent(cleanParam)}` : '';
  }

  function shareDeepLink(startParam, shareText, fallbackLabel) {
    haptic('selection');
    const url = buildShareableDeepLink(startParam);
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
      showToast(ok ? `Ссылка на «${fallbackLabel}» скопирована!` : `Ссылка: ${url}`);
    });
  }

  function handleShareGame(game) {
    if (!game) return;
    const handle = catalog?.channel?.handle || '@navaibkozheno';
    shareDeepLink(
      game.id,
      `Зацени «${game.title}» прямо в Telegram от ${handle}!`,
      game.title
    );
  }

  function handleShareMod(mod) {
    if (!mod) return;
    const handle = catalog?.channel?.handle || '@navaibkozheno';
    shareDeepLink(
      `mod_${mod.id}`,
      `Зацени Minecraft-мод «${mod.title}» от ${handle}!`,
      mod.title
    );
  }

  // ---- Mod Install Guide Modal ----
  function appendModMetaChips(container, mod) {
    if (!container || !mod) return;
    if (typeof mod.edition === 'string' && mod.edition.trim()) {
      const chip = createEl('span', 'mod-chip mod-chip--edition', mod.edition.trim());
      if (chip) container.appendChild(chip);
    }
    if (typeof mod.mcVersion === 'string' && mod.mcVersion.trim()) {
      const chip = createEl('span', 'mod-chip mod-chip--version', `MC ${mod.mcVersion.trim()}`);
      if (chip) container.appendChild(chip);
    }
    if (typeof mod.loader === 'string' && mod.loader.trim()) {
      const chip = createEl('span', 'mod-chip mod-chip--loader', mod.loader.trim());
      if (chip) container.appendChild(chip);
    }
    if (typeof mod.fileSize === 'string' && mod.fileSize.trim()) {
      const chip = createEl('span', 'mod-chip mod-chip--size', mod.fileSize.trim());
      if (chip) container.appendChild(chip);
    }
  }

  function openInstallModal(modOrId) {
    const mod = typeof modOrId === 'string'
      ? modsCatalog.mods.find((m) => m && m.id === modOrId)
      : modOrId;
    if (!mod || !dom.installModal) return false;

    activeModalMod = mod;
    haptic('selection');

    if (dom.installTitle) {
      dom.installTitle.textContent = mod.title || 'КАК УСТАНОВИТЬ МОД';
    }

    if (dom.installMeta) {
      dom.installMeta.innerHTML = '';
      appendModMetaChips(dom.installMeta, mod);
    }

    if (dom.installSteps) {
      dom.installSteps.innerHTML = '';
      const steps = Array.isArray(mod.installSteps) && mod.installSteps.length > 0
        ? mod.installSteps
        : DEFAULT_MOD_INSTALL_STEPS;
      for (let i = 0; i < steps.length; i += 1) {
        const text = String(steps[i] || '').trim();
        if (!text) continue;
        const li = createEl('li', '', text);
        if (li) dom.installSteps.appendChild(li);
      }
    }

    if (dom.installDownload) {
      const safeUrl = mod.status === 'live' ? sanitizeDownloadUrl(mod.downloadUrl) : '';
      if (safeUrl) {
        dom.installDownload.href = safeUrl;
        dom.installDownload.setAttribute('data-download-mod', String(mod.id));
        toggleHidden(dom.installDownload, false);
      } else {
        dom.installDownload.href = '#';
        dom.installDownload.removeAttribute('data-download-mod');
        toggleHidden(dom.installDownload, true);
      }
    }

    toggleHidden(dom.installModal, false);
    return true;
  }

  function closeInstallModal() {
    activeModalMod = null;
    if (dom.installModal) {
      toggleHidden(dom.installModal, true);
    }
  }

  // ---- Focus / Highlight Specific Mod Card ----
  function focusModCard(modId) {
    if (!modId) return;
    highlightedModId = modId;
    renderCatalog();

    if (highlightTimer !== null) {
      clearTimeout(highlightTimer);
    }
    highlightTimer = setTimeout(() => {
      highlightedModId = '';
      if (dom.gamesList && typeof dom.gamesList.querySelectorAll === 'function') {
        const highlighted = dom.gamesList.querySelectorAll('.is-highlighted');
        for (let i = 0; i < highlighted.length; i += 1) {
          highlighted[i].classList.remove('is-highlighted');
        }
      }
      highlightTimer = null;
    }, 2600);

    if (dom.gamesList && typeof dom.gamesList.querySelector === 'function') {
      const cards = dom.gamesList.querySelectorAll('[data-mod-id]');
      for (let i = 0; i < cards.length; i += 1) {
        if (cards[i].getAttribute('data-mod-id') === modId) {
          if (typeof cards[i].scrollIntoView === 'function') {
            try {
              cards[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
            } catch {
              cards[i].scrollIntoView();
            }
          }
          break;
        }
      }
    }
  }

  // ---- Section & Filter State ----
  function setSection(nextSection, { resetFilter = true } = {}) {
    const normalized = nextSection === 'mods' ? 'mods' : 'games';
    currentSection = normalized;

    for (let i = 0; i < dom.sectionTabs.length; i += 1) {
      const tab = dom.sectionTabs[i];
      const val = tab.getAttribute ? tab.getAttribute('data-section') : '';
      const active = val === normalized;
      if (tab.classList) {
        tab.classList.toggle('is-active', active);
        tab.classList.toggle('active', active);
      }
      if (typeof tab.setAttribute === 'function') {
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
      }
    }

    refreshStats();
    setFilter(resetFilter ? 'all' : currentFilter);
  }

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

    renderCatalog();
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

  // ---- Safe XSS-Free Minecraft Mod Card Rendering ----
  function createModCard(mod) {
    const safeDownload = sanitizeDownloadUrl(mod.downloadUrl);
    const isLive = mod.status === 'live' && Boolean(safeDownload);
    const isVoted = !isLive && modVotedSet.has(mod.id);
    const isHighlighted = highlightedModId !== '' && highlightedModId === mod.id;

    const cardClasses = [
      'game-card',
      'game-card--mod',
      'mod-card',
      isLive ? 'game-card--live' : 'game-card--voting',
    ];
    if (isVoted) cardClasses.push('is-voted');
    if (isHighlighted) cardClasses.push('is-highlighted');

    const card = createEl('article', cardClasses.join(' '));
    if (!card) return null;
    if (typeof card.setAttribute === 'function') {
      card.setAttribute('data-mod-id', String(mod.id || ''));
    }

    // 16:9 Media Cover + Badges
    const media = createEl('div', 'game-card__media');
    if (media) {
      if (typeof mod.cover === 'string' && mod.cover.trim()) {
        const img = createEl('img', 'game-card__cover');
        if (img) {
          img.src = mod.cover.trim();
          img.alt = String(mod.title || 'Мод Minecraft');
          img.loading = 'lazy';
          img.decoding = 'async';
          media.appendChild(img);
        }
      }

      if (typeof mod.badge === 'string' && mod.badge.trim()) {
        const badge = createEl(
          'span',
          `game-card__badge ${isLive ? 'game-card__badge--live' : 'game-card__badge--voting'}`,
          mod.badge.trim()
        );
        if (badge) media.appendChild(badge);
      }

      if (isLive) {
        const rec = createEl('div', 'game-card__record');
        if (rec) {
          const dot = createEl('span', 'game-card__record-dot');
          if (dot) rec.appendChild(dot);
          const label = mod.fileSize ? `ГОТОВ · ${mod.fileSize}` : 'ДОСТУПЕН ДЛЯ СКАЧИВАНИЯ';
          rec.appendChild(createEl('span', '', label));
          media.appendChild(rec);
        }
      }

      card.appendChild(media);
    }

    // Card Body
    const body = createEl('div', 'game-card__body');
    if (body) {
      const titleEl = createEl('h2', 'game-card__title', mod.title || mod.id);
      if (titleEl) body.appendChild(titleEl);

      if (typeof mod.subtitle === 'string' && mod.subtitle.trim()) {
        const subEl = createEl('p', 'game-card__subtitle', mod.subtitle.trim());
        if (subEl) body.appendChild(subEl);
      }

      // Minecraft Edition / Version / Loader / FileSize Meta Row
      const metaRow = createEl('div', 'mod-meta-row');
      if (metaRow) {
        appendModMetaChips(metaRow, mod);
        if (metaRow.children.length > 0) body.appendChild(metaRow);
      }

      // @requester Quote Chip
      const hasRequester = typeof mod.requestBy === 'string' && mod.requestBy.trim() !== '';
      const hasQuote = typeof mod.requestQuote === 'string' && mod.requestQuote.trim() !== '';
      if (hasRequester || hasQuote) {
        const quoteBox = createEl('div', 'game-card__quote');
        if (quoteBox) {
          if (hasRequester) {
            const reqEl = createEl('span', 'game-card__requester', `Идея: ${mod.requestBy.trim()}`);
            if (reqEl) quoteBox.appendChild(reqEl);
          }
          if (hasQuote) {
            const txtEl = createEl('span', 'game-card__quote-text', `«${mod.requestQuote.trim()}»`);
            if (txtEl) quoteBox.appendChild(txtEl);
          }
          body.appendChild(quoteBox);
        }
      }

      // Tags
      if (Array.isArray(mod.tags) && mod.tags.length > 0) {
        const tagsRow = createEl('div', 'game-card__tags');
        if (tagsRow) {
          for (let t = 0; t < mod.tags.length; t += 1) {
            const tagText = String(mod.tags[t] || '').trim();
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
          const dlLink = createEl('a', 'btn-mod-download');
          if (dlLink) {
            dlLink.href = safeDownload;
            dlLink.target = '_blank';
            dlLink.rel = 'noopener noreferrer';
            if (typeof dlLink.setAttribute === 'function') {
              dlLink.setAttribute('data-download-mod', String(mod.id));
            }
            dlLink.innerHTML = DOWNLOAD_SVG;
            const labelSpan = createEl('span', '', 'СКАЧАТЬ МОД');
            if (labelSpan) dlLink.appendChild(labelSpan);
            actions.appendChild(dlLink);
          }

          const guideBtn = createEl('button', 'btn-mod-guide', 'КАК УСТАНОВИТЬ');
          if (guideBtn) {
            guideBtn.type = 'button';
            if (typeof guideBtn.setAttribute === 'function') {
              guideBtn.setAttribute('data-guide-mod', String(mod.id));
            }
            actions.appendChild(guideBtn);
          }

          const shareBtn = createEl('button', 'btn-hub-share');
          if (shareBtn) {
            shareBtn.type = 'button';
            if (typeof shareBtn.setAttribute === 'function') {
              shareBtn.setAttribute('data-share-mod', String(mod.id));
              shareBtn.setAttribute('aria-label', `Поделиться модом ${mod.title || ''}`);
            }
            shareBtn.innerHTML = SHARE_SVG;
            actions.appendChild(shareBtn);
          }
        } else {
          const totalVotes = sanitizeInt(mod.baseVotes, 0) + (isVoted ? 1 : 0);
          const voteBtn = createEl('button', isVoted ? 'btn-hub-vote is-voted' : 'btn-hub-vote');
          if (voteBtn) {
            voteBtn.type = 'button';
            if (typeof voteBtn.setAttribute === 'function') {
              voteBtn.setAttribute('data-vote-mod', String(mod.id));
              voteBtn.setAttribute('aria-pressed', isVoted ? 'true' : 'false');
            }

            const leftWrap = createEl('span', 'btn-hub-vote__left');
            if (leftWrap) {
              const arrow = createEl('span', 'vote-arrow', '▲');
              const label = createEl('span', '', isVoted ? 'ГОЛОС УЧТЁН' : 'ХОЧУ ЭТОТ МОД');
              if (arrow) leftWrap.appendChild(arrow);
              if (label) leftWrap.appendChild(label);
              voteBtn.appendChild(leftWrap);
            }

            const countBadge = createEl('span', 'vote-count', formatNumber(totalVotes));
            if (countBadge) voteBtn.appendChild(countBadge);
            actions.appendChild(voteBtn);
          }

          const shareBtn = createEl('button', 'btn-hub-share');
          if (shareBtn) {
            shareBtn.type = 'button';
            if (typeof shareBtn.setAttribute === 'function') {
              shareBtn.setAttribute('data-share-mod', String(mod.id));
              shareBtn.setAttribute('aria-label', `Поделиться модом ${mod.title || ''}`);
            }
            shareBtn.innerHTML = SHARE_SVG;
            actions.appendChild(shareBtn);
          }
        }
        body.appendChild(actions);
      }

      card.appendChild(body);
    }

    return card;
  }

  function createEmptyModsDownloadCard() {
    const card = createEl('div', 'hub-empty-card');
    if (!card) return null;

    const title = createEl('h3', 'hub-empty-title', 'ПЕРВЫЙ МОД УЖЕ СОБИРАЕТСЯ');
    const desc = createEl(
      'p',
      'hub-empty-desc',
      'Первый мод уже собирается — проголосуй за идею или предложи свой мод в @navaibkozheno!'
    );
    const actions = createEl('div', 'hub-empty-actions');

    if (actions) {
      const btnAll = createEl('button', 'btn-hub-play', 'Все моды');
      if (btnAll) {
        btnAll.type = 'button';
        btnAll.setAttribute('data-action', 'show-all-mods');
        actions.appendChild(btnAll);
      }

      const btnSuggest = createEl('button', 'btn-mod-guide', 'Предложить мод в ТГ');
      if (btnSuggest) {
        btnSuggest.type = 'button';
        btnSuggest.setAttribute('data-action', 'suggest-mod');
        actions.appendChild(btnSuggest);
      }
    }

    if (title) card.appendChild(title);
    if (desc) card.appendChild(desc);
    if (actions) card.appendChild(actions);
    return card;
  }

  function renderCatalog() {
    const listEl = dom.gamesList;
    if (!listEl) return;

    const isMods = currentSection === 'mods';
    const sourceItems = isMods ? modsCatalog.mods : catalog.games;

    const filtered = sourceItems.filter((item) => {
      if (!item) return false;
      if (currentFilter === 'live') return item.status === 'live';
      if (currentFilter === 'voting') return item.status !== 'live';
      return true;
    });

    listEl.innerHTML = '';

    if (filtered.length === 0) {
      if (isMods && currentFilter === 'live') {
        const emptyCard = createEmptyModsDownloadCard();
        if (emptyCard) listEl.appendChild(emptyCard);
        return;
      }
      const empty = createEl(
        'div',
        'hub-empty',
        isMods
          ? 'Моды в этой категории скоро появятся!'
          : (currentFilter === 'live'
            ? 'Скоро здесь появятся новые игры!'
            : 'Игры в этой категории пока отсутствуют')
      );
      if (empty) listEl.appendChild(empty);
      return;
    }

    const frag = typeof document !== 'undefined' && document.createDocumentFragment
      ? document.createDocumentFragment()
      : null;

    for (let i = 0; i < filtered.length; i += 1) {
      const card = isMods ? createModCard(filtered[i]) : createGameCard(filtered[i]);
      if (!card) continue;
      if (frag) frag.appendChild(card);
      else listEl.appendChild(card);
    }

    if (frag) listEl.appendChild(frag);
  }

  function renderCatalogError(errMsg) {
    if (!dom.gamesList) return;
    dom.gamesList.innerHTML = '';
    const box = createEl('div', 'hub-error', errMsg || 'Не удалось загрузить каталог');
    if (box) dom.gamesList.appendChild(box);
  }

  // ---- Event Wiring ----
  function wireDomEvents() {
    for (let i = 0; i < dom.sectionTabs.length; i += 1) {
      const tab = dom.sectionTabs[i];
      if (!tab || typeof tab.addEventListener !== 'function') continue;
      const onClick = () => {
        const next = tab.getAttribute ? tab.getAttribute('data-section') : 'games';
        if (next === currentSection) return;
        haptic('selection');
        setSection(next || 'games', { resetFilter: true });
      };
      tab.addEventListener('click', onClick);
      cleanups.push(() => tab.removeEventListener('click', onClick));
    }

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

        const shareGameBtn = target.closest('[data-share-game]');
        if (shareGameBtn) {
          const gameId = shareGameBtn.getAttribute('data-share-game');
          const game = catalog.games.find((g) => g && g.id === gameId);
          if (game) handleShareGame(game);
          return;
        }

        const voteGameBtn = target.closest('[data-vote-game]');
        if (voteGameBtn) {
          const gameId = voteGameBtn.getAttribute('data-vote-game');
          if (gameId) toggleVote(gameId);
          return;
        }

        const dlModLink = target.closest('[data-download-mod]');
        if (dlModLink) {
          const modId = dlModLink.getAttribute('data-download-mod');
          if (modId) {
            if (typeof e.preventDefault === 'function') e.preventDefault();
            downloadMod(modId);
          }
          return;
        }

        const guideModBtn = target.closest('[data-guide-mod]');
        if (guideModBtn) {
          const modId = guideModBtn.getAttribute('data-guide-mod');
          if (modId) openInstallModal(modId);
          return;
        }

        const shareModBtn = target.closest('[data-share-mod]');
        if (shareModBtn) {
          const modId = shareModBtn.getAttribute('data-share-mod');
          const mod = modsCatalog.mods.find((m) => m && m.id === modId);
          if (mod) handleShareMod(mod);
          return;
        }

        const voteModBtn = target.closest('[data-vote-mod]');
        if (voteModBtn) {
          const modId = voteModBtn.getAttribute('data-vote-mod');
          if (modId) toggleModVote(modId);
          return;
        }

        const actionBtn = target.closest('[data-action]');
        if (actionBtn) {
          const action = actionBtn.getAttribute('data-action');
          if (action === 'show-all-mods') {
            haptic('selection');
            setFilter('all');
          } else if (action === 'suggest-mod') {
            openChannel();
          }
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
        const param = currentSection === 'mods' ? 'mods' : (firstLive ? firstLive.id : 'bridge_rush');
        const link = buildShareableDeepLink(param);
        copyTextToClipboard(link).then((ok) => {
          showToast(ok ? 'Прямая ссылка скопирована!' : `Ссылка: ${link}`);
        });
      };
      dom.btnCopyDeeplink.addEventListener('click', onCopy);
      cleanups.push(() => dom.btnCopyDeeplink.removeEventListener('click', onCopy));
    }

    // Install Guide Modal Controls
    if (dom.installClose && typeof dom.installClose.addEventListener === 'function') {
      dom.installClose.addEventListener('click', closeInstallModal);
      cleanups.push(() => dom.installClose.removeEventListener('click', closeInstallModal));
    }
    if (dom.installOk && typeof dom.installOk.addEventListener === 'function') {
      dom.installOk.addEventListener('click', closeInstallModal);
      cleanups.push(() => dom.installOk.removeEventListener('click', closeInstallModal));
    }
    if (dom.installDownload && typeof dom.installDownload.addEventListener === 'function') {
      const onModalDownload = (e) => {
        if (activeModalMod) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          downloadMod(activeModalMod);
        }
      };
      dom.installDownload.addEventListener('click', onModalDownload);
      cleanups.push(() => dom.installDownload.removeEventListener('click', onModalDownload));
    }
    if (dom.installModal && typeof dom.installModal.addEventListener === 'function') {
      const onBackdropClick = (e) => {
        if (e && e.target === dom.installModal) {
          closeInstallModal();
        }
      };
      dom.installModal.addEventListener('click', onBackdropClick);
      cleanups.push(() => dom.installModal.removeEventListener('click', onBackdropClick));
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onResume = () => {
        if (!ready) return;
        hideRedirectSplash();
        loadAllVotes();
        refreshStats();
        renderCatalog();
      };
      const onKeyDown = (e) => {
        if (e && e.key === 'Escape' && dom.installModal && !dom.installModal.classList.contains('hidden')) {
          closeInstallModal();
        }
      };
      window.addEventListener('pageshow', onResume);
      window.addEventListener('focus', onResume);
      window.addEventListener('storage', onResume);
      window.addEventListener('keydown', onKeyDown);
      cleanups.push(() => {
        window.removeEventListener('pageshow', onResume);
        window.removeEventListener('focus', onResume);
        window.removeEventListener('storage', onResume);
        window.removeEventListener('keydown', onKeyDown);
      });
    }

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      const onVis = () => {
        if (ready && document.visibilityState === 'visible') {
          hideRedirectSplash();
          loadAllVotes();
          refreshStats();
          renderCatalog();
        }
      };
      document.addEventListener('visibilitychange', onVis);
      cleanups.push(() => document.removeEventListener('visibilitychange', onVis));
    }
  }

  // ---- Catalog Loading & Boot Sequence ----
  async function loadGamesCatalog() {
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

  async function loadModsCatalog() {
    if (options.modsCatalog && typeof options.modsCatalog === 'object') {
      return options.modsCatalog;
    }
    if (options.catalog && !options.modsUrl && !options.fetch) {
      return { schemaVersion: 1, mods: [] };
    }
    const fetchFn = options.fetch || (typeof fetch === 'function' ? fetch : null);
    if (!fetchFn) {
      return { schemaVersion: 1, mods: [] };
    }
    const url = options.modsUrl || './mods.json';
    try {
      const resp = await fetchFn(url, { cache: 'no-store' });
      if (!resp || !resp.ok) {
        return { schemaVersion: 1, mods: [] };
      }
      return await resp.json();
    } catch {
      return { schemaVersion: 1, mods: [] };
    }
  }

  function applyCatalogs(rawGames, rawMods) {
    if (rawGames && typeof rawGames === 'object') {
      if (rawGames.channel && typeof rawGames.channel === 'object') {
        catalog.channel = { ...catalog.channel, ...rawGames.channel };
      }
      if (Array.isArray(rawGames.games)) {
        catalog.games = rawGames.games.filter((g) => g && typeof g === 'object' && typeof g.id === 'string');
      }
      if (Number.isFinite(rawGames.schemaVersion)) {
        catalog.schemaVersion = rawGames.schemaVersion;
      }
    }

    if (rawMods && typeof rawMods === 'object') {
      if (Array.isArray(rawMods.mods)) {
        modsCatalog.mods = rawMods.mods.filter((m) => m && typeof m === 'object' && typeof m.id === 'string');
      }
      if (Number.isFinite(rawMods.schemaVersion)) {
        modsCatalog.schemaVersion = rawMods.schemaVersion;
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
    if (highlightTimer !== null) {
      clearTimeout(highlightTimer);
      highlightTimer = null;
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
  loadAllVotes();
  wireDomEvents();

  // Only show full-screen redirect splash when an unconsumed game deep-link will leave the Hub
  const initialDeepLinkInfo = extractDeepLinkInfo();
  if (
    !options.disableAutoRedirect &&
    shouldAutoRedirect(initialDeepLinkInfo) &&
    !isInHubSectionParam(initialDeepLinkInfo.param)
  ) {
    showRedirectSplash('');
  }

  const readyPromise = Promise.all([loadGamesCatalog(), loadModsCatalog()])
    .then(([rawGames, rawMods]) => {
      applyCatalogs(rawGames, rawMods);
      refreshStats();
      ready = true;

      let initialSection = 'games';
      let initialFocusModId = '';

      if (!options.disableAutoRedirect) {
        const info = extractDeepLinkInfo();
        if (shouldAutoRedirect(info)) {
          const route = resolveDeepLink(info.param);
          if (route && route.kind === 'section') {
            if (info.source === 'telegram') {
              markStartParamConsumed(info.param);
            }
            initialSection = route.section;
            hideRedirectSplash();
          } else if (route && route.kind === 'mod') {
            if (info.source === 'telegram') {
              markStartParamConsumed(info.param);
            }
            initialSection = 'mods';
            hideRedirectSplash();
            if (route.mod) {
              initialFocusModId = route.mod.id;
            } else {
              showToast('Мод не найден — посмотри каталог ниже!');
            }
          } else if (route && route.kind === 'game' && route.isLive && route.targetUrl) {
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
          } else {
            hideRedirectSplash();
            if (route && route.game && !route.isLive) {
              if (info.source === 'telegram') {
                markStartParamConsumed(info.param);
              }
              showToast(`«${route.game.title}» скоро выйдет — голосуй ниже!`);
            }
          }
        } else {
          hideRedirectSplash();
        }
      } else {
        hideRedirectSplash();
      }

      setSection(initialSection, { resetFilter: true });
      if (initialFocusModId) {
        focusModCard(initialFocusModId);
      }
      return api;
    })
    .catch((err) => {
      hideRedirectSplash();
      ready = true;
      renderCatalogError('Не удалось загрузить каталог. Обнови страницу.');
      if (typeof console !== 'undefined' && console.error) {
        console.error('[Hub] Failed to load catalog:', err);
      }
      return api;
    });

  const api = {
    version: 2,
    get ready() {
      return ready;
    },
    readyPromise,
    get isTelegram() {
      return detectIsTelegram(getWebApp());
    },
    getCatalog: () => catalog,
    getGames: () => catalog.games.slice(),
    getModsCatalog: () => modsCatalog,
    getMods: () => modsCatalog.mods.slice(),
    getSection: () => currentSection,
    setSection,
    getFilter: () => currentFilter,
    setFilter,
    getStats: () => refreshStats(),
    refreshStats,
    getVotes: () => Array.from(votedSet),
    toggleVote,
    getModVotes: () => Array.from(modVotedSet),
    toggleModVote,
    openInstallModal,
    closeInstallModal,
    downloadMod,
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
