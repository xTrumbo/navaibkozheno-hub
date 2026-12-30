// Bridge Rush — Persistent Meta-Progression, Upgrades & Telegram Channel Leaderboard
// Pure ES module (zero external dependencies)

export const STORAGE_KEY = 'bridge_rush_meta_v1';

const UPGRADE_ORDER = [
  'start_squad',
  'damage',
  'fire_rate',
  'coin_mult',
  'start_weapon',
];

const DEFAULT_UPGRADE_DEFS = {
  start_squad: {
    id: 'start_squad',
    name: 'Start Squad',
    ruName: 'Стартовый отряд',
    desc: '+1 боец на старте за уровень',
    icon: '👥',
    maxLevel: 10,
    baseCost: 40,
    costGrowth: 1.55,
    perLevel: 1,
  },
  damage: {
    id: 'damage',
    name: 'Bullet Damage',
    ruName: 'Урон пуль',
    desc: '+12% к урону за уровень',
    icon: '💥',
    maxLevel: 10,
    baseCost: 50,
    costGrowth: 1.6,
    perLevel: 0.12,
  },
  fire_rate: {
    id: 'fire_rate',
    name: 'Fire Rate',
    ruName: 'Скорострельность',
    desc: '+10% к темпу стрельбы за уровень',
    icon: '⚡',
    maxLevel: 8,
    baseCost: 60,
    costGrowth: 1.65,
    perLevel: 0.1,
  },
  coin_mult: {
    id: 'coin_mult',
    name: 'Coin Magnet',
    ruName: 'Магнит монет',
    desc: '+20% монет за уровень',
    icon: '🪙',
    maxLevel: 6,
    baseCost: 75,
    costGrowth: 1.7,
    perLevel: 0.2,
  },
  start_weapon: {
    id: 'start_weapon',
    name: 'Start Weapon',
    ruName: 'Стартовая пушка',
    desc: 'Ур.1: Автомат SMG • Ур.2: Дробовик',
    icon: '🔫',
    maxLevel: 2,
    baseCost: 220,
    costGrowth: 2.5,
    perLevel: 1,
    weaponsByLevel: ['pistol', 'smg', 'shotgun'],
  },
};

const WEAPON_LABELS_RU = {
  pistol: 'Пистолет',
  smg: 'SMG',
  shotgun: 'Дробовик',
};

const SEEDED_CHANNEL_RIVALS = [
  { id: 'rival_vibe_king', name: 'Макс (Вайб)', username: '@vibe_king', score: 48500, level: 5, badge: 'ТОП' },
  { id: 'rival_maks_tg', name: 'Макс ТГ', username: '@maks_tg', score: 34200, level: 5, badge: 'ИДЕЯ' },
  { id: 'rival_artem_gd', name: 'Артём', username: '@artem_gd', score: 26800, level: 4, badge: '' },
  { id: 'rival_kirill_dev', name: 'Кирилл', username: '@kirill_dev', score: 19400, level: 4, badge: '' },
  { id: 'rival_vibe_cat', name: 'Вайб Кот', username: '@vibe_cat', score: 14100, level: 3, badge: '' },
  { id: 'rival_danya_09', name: 'Даня', username: '@danya_09', score: 9600, level: 3, badge: '' },
  { id: 'rival_lena_play', name: 'Лена', username: '@lena_play', score: 6200, level: 2, badge: '' },
  { id: 'rival_timur_gg', name: 'Тимур', username: '@timur_gg', score: 3800, level: 2, badge: '' },
  { id: 'rival_sanya_rush', name: 'Саня', username: '@sanya_rush', score: 1950, level: 1, badge: '' },
  { id: 'rival_ad_bot', name: 'Бот из рекламы', username: '@bot_iz_reklamy', score: 420, level: 1, badge: 'БОТ' },
];

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeInt(value, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  const floored = Math.floor(num);
  if (floored < min) return min;
  if (floored > max) return max;
  return floored;
}

function round3(value) {
  return Math.round(value * 1000) / 1000;
}

function pluralizeRu(n, one, few, many) {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last > 1 && last < 5) return few;
  if (last === 1) return one;
  return many;
}

function formatSquadLabel(totalSquad) {
  return `${totalSquad} ${pluralizeRu(totalSquad, 'боец', 'бойца', 'бойцов')}`;
}

function formatHandle(username) {
  if (typeof username !== 'string') return '';
  const trimmed = username.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}

function normalizeUpgradeDefs(config) {
  const rawDefs = config?.UPGRADE_DEFS;
  const overridesById = {};

  if (Array.isArray(rawDefs)) {
    for (const item of rawDefs) {
      if (isPlainObject(item) && typeof item.id === 'string') {
        overridesById[item.id] = item;
      }
    }
  } else if (isPlainObject(rawDefs)) {
    for (const [key, item] of Object.entries(rawDefs)) {
      if (isPlainObject(item)) {
        overridesById[item.id || key] = item;
      }
    }
  }

  const defs = {};
  for (const id of UPGRADE_ORDER) {
    const base = DEFAULT_UPGRADE_DEFS[id];
    const ext = overridesById[id] || {};
    const maxLevel = sanitizeInt(ext.maxLevel, base.maxLevel, 1, 100);
    const baseCost = Number.isFinite(Number(ext.baseCost)) && Number(ext.baseCost) > 0
      ? Number(ext.baseCost)
      : base.baseCost;
    const growthCandidate = ext.costGrowth ?? ext.costMult;
    const costGrowth = Number.isFinite(Number(growthCandidate)) && Number(growthCandidate) >= 1
      ? Number(growthCandidate)
      : base.costGrowth;
    const perLevel = Number.isFinite(Number(ext.perLevel)) && Number(ext.perLevel) > 0
      ? Number(ext.perLevel)
      : base.perLevel;

    defs[id] = {
      ...base,
      id,
      name: typeof ext.name === 'string' && ext.name.trim() ? ext.name : base.name,
      ruName: typeof ext.ruName === 'string' && ext.ruName.trim() ? ext.ruName : base.ruName,
      desc: typeof ext.desc === 'string' && ext.desc.trim()
        ? ext.desc
        : (typeof ext.description === 'string' && ext.description.trim() ? ext.description : base.desc),
      icon: typeof ext.icon === 'string' && ext.icon.trim() ? ext.icon : base.icon,
      maxLevel,
      baseCost,
      costGrowth,
      costs: Array.isArray(ext.costs) ? ext.costs : base.costs,
      perLevel,
      weaponsByLevel: Array.isArray(ext.weaponsByLevel) && ext.weaponsByLevel.length > 0
        ? ext.weaponsByLevel
        : base.weaponsByLevel,
    };
  }
  return defs;
}

function computeUpgradeCost(def, level) {
  if (!def || level >= def.maxLevel) return null;
  const safeLevel = sanitizeInt(level, 0, 0, def.maxLevel - 1);

  if (Array.isArray(def.costs) && Number.isFinite(Number(def.costs[safeLevel]))) {
    return Math.max(1, Math.round(Number(def.costs[safeLevel])));
  }

  if (safeLevel === 0) {
    return Math.max(1, Math.round(def.baseCost));
  }

  const raw = def.baseCost * Math.pow(def.costGrowth, safeLevel);
  if (!Number.isFinite(raw) || raw <= 0) return Math.max(1, Math.round(def.baseCost));

  let rounded;
  if (raw < 100) {
    rounded = Math.round(raw / 5) * 5;
  } else if (raw < 1000) {
    rounded = Math.round(raw / 10) * 10;
  } else {
    rounded = Math.round(raw / 25) * 25;
  }
  return Math.max(1, rounded);
}

function getWeaponLabel(weaponId, config) {
  if (WEAPON_LABELS_RU[weaponId]) return WEAPON_LABELS_RU[weaponId];
  const cfgWeapon = config?.WEAPONS?.[weaponId];
  if (cfgWeapon?.ruName) return cfgWeapon.ruName;
  if (cfgWeapon?.name) return cfgWeapon.name;
  return String(weaponId || 'Пистолет');
}

function formatUpgradeValue(def, level, config) {
  switch (def.id) {
    case 'start_squad':
      return formatSquadLabel(1 + level * def.perLevel);
    case 'damage':
      return `+${Math.round(level * def.perLevel * 100)}%`;
    case 'fire_rate':
      return `+${Math.round(level * def.perLevel * 100)}%`;
    case 'coin_mult':
      return `+${Math.round(level * def.perLevel * 100)}%`;
    case 'start_weapon': {
      const list = def.weaponsByLevel || ['pistol', 'smg', 'shotgun'];
      const weaponId = list[Math.min(level, list.length - 1)] || 'pistol';
      return getWeaponLabel(weaponId, config);
    }
    default:
      return `${level}/${def.maxLevel}`;
  }
}

function readLocalStorage(key) {
  try {
    if (typeof globalThis === 'undefined' || !globalThis.localStorage) return null;
    const raw = globalThis.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocalStorage(key, obj) {
  try {
    if (typeof globalThis === 'undefined' || !globalThis.localStorage) return false;
    globalThis.localStorage.setItem(key, JSON.stringify(obj));
    return true;
  } catch {
    return false;
  }
}

export function createUpgrades({ telegram, config, events } = {}) {
  const defs = normalizeUpgradeDefs(config);

  const data = {
    version: 1,
    coins: 0,
    totalCoinsEarned: 0,
    bestScore: 0,
    bestLevel: 1,
    totalKills: 0,
    runsPlayed: 0,
    upgrades: {
      start_squad: 0,
      damage: 0,
      fire_rate: 0,
      coin_mult: 0,
      start_weapon: 0,
    },
    updatedAt: 0,
  };

  function applySavedData(saved, { mergeBestOnly = false } = {}) {
    if (!isPlainObject(saved)) return;

    const loadedCoins = sanitizeInt(saved.coins, 0, 0);
    const loadedTotalCoins = sanitizeInt(saved.totalCoinsEarned, loadedCoins, 0);
    const loadedBestScore = sanitizeInt(saved.bestScore, 0, 0);
    const loadedBestLevel = sanitizeInt(saved.bestLevel, 1, 1);
    const loadedTotalKills = sanitizeInt(saved.totalKills, 0, 0);
    const loadedRuns = sanitizeInt(saved.runsPlayed, 0, 0);
    const loadedUpdatedAt = sanitizeInt(saved.updatedAt, 0, 0);

    if (mergeBestOnly) {
      if (loadedUpdatedAt > data.updatedAt && data.runsPlayed === 0 && data.coins === 0) {
        data.coins = loadedCoins;
      } else {
        data.coins = Math.max(data.coins, loadedCoins);
      }
      data.totalCoinsEarned = Math.max(data.totalCoinsEarned, loadedTotalCoins);
      data.bestScore = Math.max(data.bestScore, loadedBestScore);
      data.bestLevel = Math.max(data.bestLevel, loadedBestLevel);
      data.totalKills = Math.max(data.totalKills, loadedTotalKills);
      data.runsPlayed = Math.max(data.runsPlayed, loadedRuns);
      data.updatedAt = Math.max(data.updatedAt, loadedUpdatedAt);
    } else {
      data.coins = loadedCoins;
      data.totalCoinsEarned = Math.max(loadedCoins, loadedTotalCoins);
      data.bestScore = loadedBestScore;
      data.bestLevel = loadedBestLevel;
      data.totalKills = loadedTotalKills;
      data.runsPlayed = loadedRuns;
      data.updatedAt = loadedUpdatedAt;
    }

    const rawUpgrades = isPlainObject(saved.upgrades) ? saved.upgrades : {};
    for (const id of UPGRADE_ORDER) {
      const def = defs[id];
      const lvl = sanitizeInt(rawUpgrades[id], 0, 0, def.maxLevel);
      data.upgrades[id] = mergeBestOnly ? Math.max(data.upgrades[id], lvl) : lvl;
    }
  }

  function loadInitial() {
    let usedTelegramLoader = false;

    if (telegram && typeof telegram.loadData === 'function') {
      try {
        usedTelegramLoader = true;
        const result = telegram.loadData(STORAGE_KEY, null);
        if (result && typeof result.then === 'function') {
          const localFallback = readLocalStorage(STORAGE_KEY);
          if (localFallback) applySavedData(localFallback);
          result
            .then((remote) => {
              if (isPlainObject(remote)) {
                applySavedData(remote, { mergeBestOnly: true });
              }
            })
            .catch(() => {});
          return;
        }
        if (isPlainObject(result)) {
          applySavedData(result);
        }
        return;
      } catch {
        usedTelegramLoader = false;
      }
    }

    if (!usedTelegramLoader) {
      const localSaved = readLocalStorage(STORAGE_KEY);
      if (localSaved) applySavedData(localSaved);
    }
  }

  function buildSnapshot() {
    const cleanUpgrades = {};
    for (const id of UPGRADE_ORDER) {
      cleanUpgrades[id] = sanitizeInt(data.upgrades[id], 0, 0, defs[id].maxLevel);
    }
    data.coins = sanitizeInt(data.coins, 0, 0);
    data.totalCoinsEarned = Math.max(data.coins, sanitizeInt(data.totalCoinsEarned, 0, 0));
    data.bestScore = sanitizeInt(data.bestScore, 0, 0);
    data.bestLevel = sanitizeInt(data.bestLevel, 1, 1);
    data.totalKills = sanitizeInt(data.totalKills, 0, 0);
    data.runsPlayed = sanitizeInt(data.runsPlayed, 0, 0);
    data.upgrades.start_squad = cleanUpgrades.start_squad;
    data.upgrades.damage = cleanUpgrades.damage;
    data.upgrades.fire_rate = cleanUpgrades.fire_rate;
    data.upgrades.coin_mult = cleanUpgrades.coin_mult;
    data.upgrades.start_weapon = cleanUpgrades.start_weapon;

    return {
      version: 1,
      coins: data.coins,
      totalCoinsEarned: data.totalCoinsEarned,
      bestScore: data.bestScore,
      bestLevel: data.bestLevel,
      totalKills: data.totalKills,
      runsPlayed: data.runsPlayed,
      upgrades: cleanUpgrades,
      updatedAt: data.updatedAt,
    };
  }

  function save() {
    data.updatedAt = Date.now();
    const snapshot = buildSnapshot();
    let saved = false;

    if (telegram && typeof telegram.saveData === 'function') {
      try {
        const result = telegram.saveData(STORAGE_KEY, snapshot);
        saved = result !== false;
      } catch {
        saved = false;
      }
    }

    if (!saved) {
      saved = writeLocalStorage(STORAGE_KEY, snapshot);
    }

    return saved;
  }

  function getLevel(id) {
    const def = defs[id];
    if (!def) return 0;
    return sanitizeInt(data.upgrades[id], 0, 0, def.maxLevel);
  }

  function getBonuses() {
    const squadLvl = getLevel('start_squad');
    const dmgLvl = getLevel('damage');
    const rateLvl = getLevel('fire_rate');
    const coinLvl = getLevel('coin_mult');
    const weaponLvl = getLevel('start_weapon');

    const extraSquad = squadLvl * defs.start_squad.perLevel;
    const damageBonus = round3(dmgLvl * defs.damage.perLevel);
    const fireRateBonus = round3(rateLvl * defs.fire_rate.perLevel);
    const coinBonus = round3(coinLvl * defs.coin_mult.perLevel);

    const weaponsByLevel = defs.start_weapon.weaponsByLevel || ['pistol', 'smg', 'shotgun'];
    const startWeapon = weaponsByLevel[Math.min(weaponLvl, weaponsByLevel.length - 1)] || 'pistol';

    return {
      startSquad: 1 + extraSquad,
      extraSquad,
      startSquadBonus: extraSquad,
      damageMult: round3(1 + damageBonus),
      damageBonus,
      fireRateMult: round3(1 + fireRateBonus),
      fireRateBonus,
      coinMult: round3(1 + coinBonus),
      coinBonus,
      startWeapon,
      weaponId: startWeapon,
      coins: sanitizeInt(data.coins, 0, 0),
    };
  }

  function canAfford(id) {
    const def = defs[id];
    if (!def) return false;
    const level = getLevel(id);
    if (level >= def.maxLevel) return false;
    const cost = computeUpgradeCost(def, level);
    if (cost === null || !Number.isFinite(cost) || cost <= 0) return false;
    const coins = sanitizeInt(data.coins, 0, 0);
    return coins >= cost;
  }

  function getUpgradeList() {
    const coins = sanitizeInt(data.coins, 0, 0);

    return UPGRADE_ORDER.map((id) => {
      const def = defs[id];
      const level = getLevel(id);
      const isMaxed = level >= def.maxLevel;
      const cost = isMaxed ? null : computeUpgradeCost(def, level);
      const affordable = !isMaxed && cost !== null && coins >= cost;
      const currentLabel = formatUpgradeValue(def, level, config);
      const nextLabel = isMaxed ? 'МАКС' : formatUpgradeValue(def, level + 1, config);

      return {
        id: def.id,
        name: def.ruName,
        ruName: def.ruName,
        enName: def.name,
        icon: def.icon,
        desc: def.desc,
        description: def.desc,
        level,
        maxLevel: def.maxLevel,
        isMaxed,
        maxed: isMaxed,
        cost,
        canAfford: affordable,
        affordable,
        currentLabel,
        nextLabel,
        valueText: currentLabel,
        nextValueText: nextLabel,
        progress: def.maxLevel > 0 ? round3(level / def.maxLevel) : 1,
      };
    });
  }

  function buy(id) {
    const def = defs[id];
    if (!def) return false;
    const level = getLevel(id);
    if (level >= def.maxLevel) return false;

    const cost = computeUpgradeCost(def, level);
    const coins = sanitizeInt(data.coins, 0, 0);
    if (cost === null || !Number.isFinite(cost) || cost <= 0 || coins < cost) {
      return false;
    }

    data.coins = Math.max(0, coins - cost);
    data.upgrades[id] = Math.min(def.maxLevel, level + 1);
    save();

    try {
      telegram?.haptic?.('success');
    } catch {
      // ignore haptic errors outside Telegram
    }

    return true;
  }

  function addCoins(n, { applyMultiplier = false } = {}) {
    const raw = Number(n);
    if (!Number.isFinite(raw) || raw <= 0) {
      data.coins = sanitizeInt(data.coins, 0, 0);
      return data.coins;
    }

    const mult = applyMultiplier ? getBonuses().coinMult : 1;
    const amount = Math.round(raw * mult);
    if (!Number.isFinite(amount) || amount <= 0) {
      data.coins = sanitizeInt(data.coins, 0, 0);
      return data.coins;
    }

    const current = sanitizeInt(data.coins, 0, 0);
    const nextCoins = Math.min(Number.MAX_SAFE_INTEGER, current + amount);
    data.coins = nextCoins;
    data.totalCoinsEarned = Math.min(
      Number.MAX_SAFE_INTEGER,
      sanitizeInt(data.totalCoinsEarned, 0, 0) + amount
    );
    save();
    return data.coins;
  }

  function getLeaderboard() {
    let user = null;
    try {
      user = telegram?.getUser?.() || null;
    } catch {
      user = null;
    }

    const hasRealUser = Boolean(
      user && user.id !== undefined && user.id !== null && user.id !== 'local'
    );
    const firstName =
      typeof user?.firstName === 'string' && user.firstName.trim()
        ? user.firstName.trim()
        : 'Игрок';
    const playerHandle = formatHandle(user?.username) || (hasRealUser ? '' : '@navaibkozheno_fan');
    const normalizedPlayerHandle = playerHandle.toLowerCase();

    const playerEntry = {
      id: String(user?.id ?? 'local_player'),
      rank: 0,
      name: firstName,
      username: playerHandle,
      handle: playerHandle,
      score: sanitizeInt(data.bestScore, 0, 0),
      level: sanitizeInt(data.bestLevel, 1, 1),
      isPlayer: true,
      isCurrentUser: true,
      isSelf: true,
      badge: 'ВЫ',
    };

    const entries = [playerEntry];

    for (const rival of SEEDED_CHANNEL_RIVALS) {
      if (normalizedPlayerHandle && rival.username.toLowerCase() === normalizedPlayerHandle) {
        continue;
      }
      entries.push({
        id: rival.id,
        rank: 0,
        name: rival.name,
        username: rival.username,
        handle: rival.username,
        score: rival.score,
        level: rival.level,
        isPlayer: false,
        isCurrentUser: false,
        isSelf: false,
        badge: rival.badge,
      });
    }

    entries.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
      if (b.level !== a.level) return b.level - a.level;
      return a.name.localeCompare(b.name, 'ru');
    });

    for (let i = 0; i < entries.length; i += 1) {
      entries[i].rank = i + 1;
    }

    return entries;
  }

  function recordRun(run = {}) {
    const safeRun = isPlainObject(run) ? run : {};
    const score = sanitizeInt(safeRun.score, 0, 0);
    const level = sanitizeInt(safeRun.level, 1, 1);
    const kills = sanitizeInt(safeRun.kills, 0, 0);

    const prevBest = sanitizeInt(data.bestScore, 0, 0);
    const isNewBest = score > prevBest;

    data.bestScore = Math.max(prevBest, score);
    data.bestLevel = Math.max(sanitizeInt(data.bestLevel, 1, 1), level);
    data.totalKills = Math.min(
      Number.MAX_SAFE_INTEGER,
      sanitizeInt(data.totalKills, 0, 0) + kills
    );
    data.runsPlayed = Math.min(
      Number.MAX_SAFE_INTEGER,
      sanitizeInt(data.runsPlayed, 0, 0) + 1
    );

    save();

    const board = getLeaderboard();
    const me = board.find((entry) => entry.isPlayer);

    return {
      isNewBest,
      bestScore: data.bestScore,
      bestLevel: data.bestLevel,
      totalKills: data.totalKills,
      runsPlayed: data.runsPlayed,
      rank: me ? me.rank : board.length,
    };
  }

  if (events && typeof events.on === 'function') {
    try {
      events.on('telegram:cloudLoad', (payload) => {
        if (payload && payload.key === STORAGE_KEY && isPlainObject(payload.data)) {
          applySavedData(payload.data, { mergeBestOnly: true });
        }
      });
    } catch {
      // ignore optional event bus errors
    }
  }

  loadInitial();

  return {
    data,
    getBonuses,
    getUpgradeList,
    canAfford,
    buy,
    addCoins,
    recordRun,
    getLeaderboard,
    save,
  };
}

export default createUpgrades;
