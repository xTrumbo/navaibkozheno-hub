// Война за трон (Throne Rush) — Persistent Meta-Progression & Hub-Synced Upgrades
// Pure ES module (zero external dependencies beyond ./config.js)

import { START_COINS, STORAGE_KEY } from './config.js';

export { STORAGE_KEY };

const UPGRADES_BACKUP_KEY = 'navaibkozheno_throne_rush:upgrades_v1';

const UPGRADE_ORDER = Object.freeze([
  'sword',
  'magnet',
  'archers',
  'keep',
  'start_gold',
  'armor',
]);

export const UPGRADE_DEFS = Object.freeze([
  Object.freeze({
    id: 'sword',
    name: 'Королевский клинок',
    ruName: 'Королевский клинок',
    desc: '+20% к урону меча и Вихря за уровень',
    description: '+20% к урону меча и Вихря за уровень',
    shortEffect: '+20% урона',
    icon: '⚔',
    iconKey: 'sword',
    maxLevel: 5,
    perLevel: 0.2,
    costs: Object.freeze([60, 110, 185, 290, 440]),
  }),
  Object.freeze({
    id: 'magnet',
    name: 'Магнит золота',
    ruName: 'Магнит золота',
    desc: '+18% к радиусу притяжения монет за уровень',
    description: '+18% к радиусу притяжения монет за уровень',
    shortEffect: '+18% радиуса',
    icon: '🧲',
    iconKey: 'magnet',
    maxLevel: 5,
    perLevel: 0.18,
    costs: Object.freeze([50, 95, 160, 250, 380]),
  }),
  Object.freeze({
    id: 'archers',
    name: 'Меткие лучники',
    ruName: 'Меткие лучники',
    desc: '+15% к скорострельности всех башен за уровень',
    description: '+15% к скорострельности всех башен за уровень',
    shortEffect: '+15% темпа башен',
    icon: '🏹',
    iconKey: 'archers',
    maxLevel: 5,
    perLevel: 0.15,
    costs: Object.freeze([75, 135, 225, 350, 520]),
  }),
  Object.freeze({
    id: 'keep',
    name: 'Каменные стены',
    ruName: 'Каменные стены',
    desc: '+25% к HP Ратуши и Баррикады за уровень',
    description: '+25% к HP Ратуши и Баррикады за уровень',
    shortEffect: '+25% HP стен',
    icon: '🏰',
    iconKey: 'keep',
    maxLevel: 5,
    perLevel: 0.25,
    costs: Object.freeze([65, 120, 200, 315, 470]),
  }),
  Object.freeze({
    id: 'start_gold',
    name: 'Казна Короля',
    ruName: 'Казна Короля',
    desc: '+5 стартовых монет в начале каждого боя',
    description: '+5 стартовых монет в начале каждого боя',
    shortEffect: '+5 монет на старте',
    icon: '👑',
    iconKey: 'start_gold',
    maxLevel: 4,
    perLevel: 5,
    costs: Object.freeze([90, 175, 310, 500]),
  }),
  Object.freeze({
    id: 'armor',
    name: 'Броня Короля',
    ruName: 'Броня Короля',
    desc: '+25% к HP Короля и +25% набора Ярости Метеоров',
    description: '+25% к HP Короля и +25% набора Ярости Метеоров',
    shortEffect: '+25% HP и Ярости',
    icon: '🛡',
    iconKey: 'armor',
    maxLevel: 5,
    perLevel: 0.25,
    costs: Object.freeze([70, 130, 215, 335, 500]),
  }),
]);

const DEFS_BY_ID = Object.freeze(
  Object.fromEntries(UPGRADE_DEFS.map((def) => [def.id, def]))
);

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

function getLocalStorageSafe() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore sandboxed / private storage errors
  }
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // ignore
  }
  return null;
}

function readJsonStorage(key) {
  const ls = getLocalStorageSafe();
  if (!ls || typeof ls.getItem !== 'function') return null;
  try {
    const raw = ls.getItem(key);
    if (!raw || typeof raw !== 'string') return null;
    const parsed = JSON.parse(raw);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeJsonStorage(key, obj) {
  const ls = getLocalStorageSafe();
  if (!ls || typeof ls.setItem !== 'function') return false;
  try {
    ls.setItem(key, JSON.stringify(obj));
    return true;
  } catch {
    return false;
  }
}

function formatUpgradeValue(def, level) {
  if (def.id === 'start_gold') {
    const bonus = level * def.perLevel;
    return `+${bonus} (${START_COINS + bonus} 🪙)`;
  }
  return `+${Math.round(level * def.perLevel * 100)}%`;
}

export function createUpgrades({ state = null, events = null } = {}) {
  const data = {
    version: 1,
    coins: 0,
    bestScore: 0,
    bestWave: 1,
    bestLevel: 1,
    bestCombo: 0,
    totalKills: 0,
    totalBossesKilled: 0,
    runsPlayed: 0,
    upgrades: {
      sword: 0,
      magnet: 0,
      archers: 0,
      keep: 0,
      start_gold: 0,
      armor: 0,
    },
    updatedAt: 0,
  };

  let pendingBossKills = 0;
  let pendingBestCombo = 0;

  function syncStateMeta() {
    if (!state || typeof state !== 'object') return;
    if ('bestScore' in state) {
      state.bestScore = sanitizeInt(data.bestScore, 0, 0);
    }
    if ('bestWave' in state) {
      state.bestWave = sanitizeInt(data.bestWave, 1, 1);
    }
    if ('bestCombo' in state) {
      state.bestCombo = sanitizeInt(data.bestCombo, 0, 0);
    }
  }

  function applyRawData(rawMeta, rawBackup = null, { mergeBestOnly = false } = {}) {
    const meta = isPlainObject(rawMeta) ? rawMeta : {};
    const backup = isPlainObject(rawBackup) ? rawBackup : {};

    const loadedCoins = sanitizeInt(meta.coins, 0, 0);
    const loadedBestScore = sanitizeInt(meta.bestScore, 0, 0);
    const loadedWave = Math.max(
      1,
      sanitizeInt(meta.bestWave, 1, 1),
      sanitizeInt(meta.bestLevel, 1, 1)
    );
    const loadedBestCombo = sanitizeInt(meta.bestCombo, 0, 0);
    const loadedKills = sanitizeInt(meta.totalKills, 0, 0);
    const loadedBosses = sanitizeInt(meta.totalBossesKilled, 0, 0);
    const loadedRuns = sanitizeInt(meta.runsPlayed, 0, 0);
    const loadedUpdatedAt = sanitizeInt(meta.updatedAt, 0, 0);

    if (mergeBestOnly) {
      data.coins = Math.max(sanitizeInt(data.coins, 0, 0), loadedCoins);
      data.bestScore = Math.max(sanitizeInt(data.bestScore, 0, 0), loadedBestScore);
      const mergedWave = Math.max(sanitizeInt(data.bestWave, 1, 1), loadedWave);
      data.bestWave = mergedWave;
      data.bestLevel = mergedWave;
      data.bestCombo = Math.max(sanitizeInt(data.bestCombo, 0, 0), loadedBestCombo);
      data.totalKills = Math.max(sanitizeInt(data.totalKills, 0, 0), loadedKills);
      data.totalBossesKilled = Math.max(sanitizeInt(data.totalBossesKilled, 0, 0), loadedBosses);
      data.runsPlayed = Math.max(sanitizeInt(data.runsPlayed, 0, 0), loadedRuns);
      data.updatedAt = Math.max(sanitizeInt(data.updatedAt, 0, 0), loadedUpdatedAt);
    } else {
      data.coins = loadedCoins;
      data.bestScore = loadedBestScore;
      data.bestWave = loadedWave;
      data.bestLevel = loadedWave;
      data.bestCombo = loadedBestCombo;
      data.totalKills = loadedKills;
      data.totalBossesKilled = loadedBosses;
      data.runsPlayed = loadedRuns;
      data.updatedAt = loadedUpdatedAt;
    }

    const metaUpgrades = isPlainObject(meta.upgrades) ? meta.upgrades : null;
    const backupUpgrades = isPlainObject(backup.upgrades) ? backup.upgrades : null;

    for (let i = 0; i < UPGRADE_ORDER.length; i += 1) {
      const id = UPGRADE_ORDER[i];
      const def = DEFS_BY_ID[id];
      const fromMeta = metaUpgrades ? sanitizeInt(metaUpgrades[id], 0, 0, def.maxLevel) : 0;
      const fromBackup = backupUpgrades ? sanitizeInt(backupUpgrades[id], 0, 0, def.maxLevel) : 0;
      const resolved = metaUpgrades ? Math.max(fromMeta, fromBackup) : fromBackup;
      data.upgrades[id] = mergeBestOnly
        ? Math.max(sanitizeInt(data.upgrades[id], 0, 0, def.maxLevel), resolved)
        : resolved;
    }

    syncStateMeta();
  }

  function buildSnapshot() {
    const cleanUpgrades = {};
    for (let i = 0; i < UPGRADE_ORDER.length; i += 1) {
      const id = UPGRADE_ORDER[i];
      const def = DEFS_BY_ID[id];
      const lvl = sanitizeInt(data.upgrades[id], 0, 0, def.maxLevel);
      data.upgrades[id] = lvl;
      cleanUpgrades[id] = lvl;
    }

    const wave = Math.max(
      1,
      sanitizeInt(data.bestWave, 1, 1),
      sanitizeInt(data.bestLevel, 1, 1)
    );
    data.coins = sanitizeInt(data.coins, 0, 0);
    data.bestScore = sanitizeInt(data.bestScore, 0, 0);
    data.bestWave = wave;
    data.bestLevel = wave;
    data.bestCombo = sanitizeInt(data.bestCombo, 0, 0);
    data.totalKills = sanitizeInt(data.totalKills, 0, 0);
    data.totalBossesKilled = sanitizeInt(data.totalBossesKilled, 0, 0);
    data.runsPlayed = sanitizeInt(data.runsPlayed, 0, 0);
    data.updatedAt = sanitizeInt(data.updatedAt, Date.now(), 0);

    return {
      version: 1,
      coins: data.coins,
      bestScore: data.bestScore,
      bestWave: data.bestWave,
      bestLevel: data.bestLevel, // 100% synced for Unified Hub readGameStats()
      bestCombo: data.bestCombo,
      totalKills: data.totalKills,
      totalBossesKilled: data.totalBossesKilled,
      runsPlayed: data.runsPlayed,
      upgrades: cleanUpgrades,
      updatedAt: data.updatedAt,
    };
  }

  function load() {
    const rawMeta = readJsonStorage(STORAGE_KEY);
    const rawBackup = readJsonStorage(UPGRADES_BACKUP_KEY);
    if (rawMeta || rawBackup) {
      applyRawData(rawMeta, rawBackup, { mergeBestOnly: false });
    } else {
      syncStateMeta();
    }
    return data;
  }

  function save() {
    // Preserve cumulative/best counters if telegram.js saved them independently
    const existing = readJsonStorage(STORAGE_KEY);
    if (existing) {
      data.bestCombo = Math.max(
        sanitizeInt(data.bestCombo, 0, 0),
        sanitizeInt(existing.bestCombo, 0, 0)
      );
      data.totalKills = Math.max(
        sanitizeInt(data.totalKills, 0, 0),
        sanitizeInt(existing.totalKills, 0, 0)
      );
      data.totalBossesKilled = Math.max(
        sanitizeInt(data.totalBossesKilled, 0, 0),
        sanitizeInt(existing.totalBossesKilled, 0, 0)
      );
      data.runsPlayed = Math.max(
        sanitizeInt(data.runsPlayed, 0, 0),
        sanitizeInt(existing.runsPlayed, 0, 0)
      );
    }

    data.updatedAt = Date.now();
    const snapshot = buildSnapshot();
    const okPrimary = writeJsonStorage(STORAGE_KEY, snapshot);
    writeJsonStorage(UPGRADES_BACKUP_KEY, {
      version: 1,
      upgrades: snapshot.upgrades,
      updatedAt: snapshot.updatedAt,
    });
    syncStateMeta();
    return okPrimary;
  }

  function getLevel(id) {
    const def = DEFS_BY_ID[id];
    if (!def) return 0;
    return sanitizeInt(data.upgrades[id], 0, 0, def.maxLevel);
  }

  function getCost(id) {
    const def = DEFS_BY_ID[id];
    if (!def) return null;
    const level = getLevel(id);
    if (level >= def.maxLevel) return null;
    const cost = def.costs[level];
    return Number.isFinite(cost) && cost > 0 ? Math.round(cost) : null;
  }

  function getDefs() {
    const coins = sanitizeInt(data.coins, 0, 0);
    return UPGRADE_DEFS.map((def) => {
      const level = getLevel(def.id);
      const isMaxed = level >= def.maxLevel;
      const cost = isMaxed ? null : getCost(def.id);
      const canAfford = !isMaxed && cost !== null && coins >= cost;
      return {
        id: def.id,
        name: def.name,
        ruName: def.ruName,
        desc: def.desc,
        description: def.description,
        shortEffect: def.shortEffect,
        icon: def.icon,
        iconKey: def.iconKey,
        maxLevel: def.maxLevel,
        perLevel: def.perLevel,
        costs: Array.from(def.costs),
        level,
        cost,
        isMaxed,
        canAfford,
        currentLabel: formatUpgradeValue(def, level),
        nextLabel: isMaxed ? 'МАКС' : formatUpgradeValue(def, level + 1),
      };
    });
  }

  function getMultipliers() {
    const swordLvl = getLevel('sword');
    const magnetLvl = getLevel('magnet');
    const archersLvl = getLevel('archers');
    const keepLvl = getLevel('keep');
    const startGoldLvl = getLevel('start_gold');
    const armorLvl = getLevel('armor');

    const swordDamageMult = round3(1 + swordLvl * DEFS_BY_ID.sword.perLevel);
    const magnetRadiusMult = round3(1 + magnetLvl * DEFS_BY_ID.magnet.perLevel);
    const towerFireRateMult = round3(1 + archersLvl * DEFS_BY_ID.archers.perLevel);
    const keepHpMult = round3(1 + keepLvl * DEFS_BY_ID.keep.perLevel);
    const startGoldBonus = startGoldLvl * DEFS_BY_ID.start_gold.perLevel;
    const armorBonus = armorLvl * DEFS_BY_ID.armor.perLevel;
    const kingHpMult = round3(1 + armorBonus);
    const feverGainMult = round3(1 + armorBonus);

    return {
      swordDamageMult,
      magnetRadiusMult,
      towerFireRateMult,
      keepHpMult,
      barricadeHpMult: keepHpMult,
      startGoldBonus,
      startCoins: START_COINS + startGoldBonus,
      kingHpMult,
      feverGainMult,
      // Ergonomic short aliases
      swordMult: swordDamageMult,
      magnetMult: magnetRadiusMult,
      archersMult: towerFireRateMult,
      archerFireRateMult: towerFireRateMult,
      keepMult: keepHpMult,
      startGold: startGoldBonus,
      kingArmorMult: kingHpMult,
      armorMult: kingHpMult,
      feverMult: feverGainMult,
    };
  }

  function buy(id) {
    const def = DEFS_BY_ID[id];
    if (!def) return false;

    const level = getLevel(id);
    if (level >= def.maxLevel) return false;

    const cost = getCost(id);
    const coins = sanitizeInt(data.coins, 0, 0);
    if (cost === null || !Number.isFinite(cost) || cost <= 0 || coins < cost) {
      return false;
    }

    data.coins = Math.max(0, coins - cost);
    data.upgrades[id] = Math.min(def.maxLevel, level + 1);
    save();

    if (events && typeof events.emit === 'function') {
      events.emit('upgrade:bought', {
        id,
        level: data.upgrades[id],
        cost,
        coins: data.coins,
        multipliers: getMultipliers(),
      });
    }

    return true;
  }

  function recordRun(run = {}) {
    const safe = isPlainObject(run) ? run : {};
    const score = sanitizeInt(safe.score, 0, 0);
    const wave = sanitizeInt(safe.wave, 1, 1);
    const coinsEarned = sanitizeInt(safe.coinsEarned, 0, 0);
    const kills = sanitizeInt(safe.kills, 0, 0);

    const hasExplicitBosses = safe.bossesKilled !== undefined || safe.bossKills !== undefined;
    const bossesKilled = hasExplicitBosses
      ? sanitizeInt(safe.bossesKilled ?? safe.bossKills, 0, 0)
      : sanitizeInt(pendingBossKills, 0, 0);

    const runCombo = Math.max(
      sanitizeInt(safe.bestCombo ?? safe.maxCombo ?? safe.combo, 0, 0),
      sanitizeInt(pendingBestCombo, 0, 0),
      sanitizeInt(state?.combo, 0, 0)
    );

    const prevBestScore = sanitizeInt(data.bestScore, 0, 0);
    const isNewBest = score > prevBestScore;
    const nextWave = Math.max(
      sanitizeInt(data.bestWave, 1, 1),
      sanitizeInt(data.bestLevel, 1, 1),
      wave
    );

    data.coins = Math.min(
      Number.MAX_SAFE_INTEGER,
      sanitizeInt(data.coins, 0, 0) + coinsEarned
    );
    data.bestScore = Math.max(prevBestScore, score);
    data.bestWave = nextWave;
    data.bestLevel = nextWave;
    data.bestCombo = Math.max(sanitizeInt(data.bestCombo, 0, 0), runCombo);
    data.totalKills = Math.min(
      Number.MAX_SAFE_INTEGER,
      sanitizeInt(data.totalKills, 0, 0) + kills
    );
    data.totalBossesKilled = Math.min(
      Number.MAX_SAFE_INTEGER,
      sanitizeInt(data.totalBossesKilled, 0, 0) + bossesKilled
    );
    data.runsPlayed = Math.min(
      Number.MAX_SAFE_INTEGER,
      sanitizeInt(data.runsPlayed, 0, 0) + 1
    );

    pendingBossKills = 0;
    pendingBestCombo = 0;

    save();

    const summary = {
      isNewBest,
      coins: data.coins,
      coinsEarned,
      bestScore: data.bestScore,
      bestWave: data.bestWave,
      bestLevel: data.bestLevel,
      bestCombo: data.bestCombo,
      totalKills: data.totalKills,
      totalBossesKilled: data.totalBossesKilled,
      runsPlayed: data.runsPlayed,
    };

    if (events && typeof events.emit === 'function') {
      events.emit('meta:updated', summary);
    }

    return summary;
  }

  if (events && typeof events.on === 'function') {
    try {
      events.on('game:start', () => {
        pendingBossKills = 0;
        pendingBestCombo = 0;
      });
      events.on('boss:kill', () => {
        pendingBossKills += 1;
      });
      events.on('enemy:kill', (payload) => {
        const combo = sanitizeInt(payload?.combo ?? state?.combo, 0, 0);
        if (combo > pendingBestCombo) pendingBestCombo = combo;
      });
      events.on('telegram:cloudLoad', (payload) => {
        if (payload && payload.key === STORAGE_KEY && isPlainObject(payload.data)) {
          applyRawData(payload.data, null, { mergeBestOnly: true });
          save();
        }
      });
    } catch {
      // ignore optional event bus errors
    }
  }

  load();

  return {
    data,
    getDefs,
    getLevel,
    getCost,
    getMultipliers,
    buy,
    recordRun,
    save,
    load,
  };
}

export default createUpgrades;
