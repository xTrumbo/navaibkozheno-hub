// Война за трон (Throne Rush v2) — Roguelike «ДАР КОРОЛЯ» Blessings System
// Pure ES module; zero external runtime dependencies beyond sibling config defaults.

import CONFIG from './config.js';

const DEFAULT_BLESSINGS = [
  {
    id: 'chain_lightning',
    iconKey: 'lightning',
    icon: '⚡',
    name: 'Chain Lightning',
    title: 'ЦЕПНАЯ МОЛНИЯ',
    ruName: 'ЦЕПНАЯ МОЛНИЯ',
    desc: 'Клив Короля бьёт молнией по 5 врагам',
    stackDesc: (lv) => `Молния бьёт сильнее и прыгает по ${5 + (lv - 1) * 2} врагам`,
    tag: 'РЕДКИЙ',
    rarity: 'rare',
    color: '#23F0FF',
    colorHex: 0x23f0ff,
    stackable: true,
    maxStacks: 3,
  },
  {
    id: 'fire_arrows',
    iconKey: 'fire',
    icon: '🔥',
    name: 'Fire Arrows',
    title: 'ОГНЕННЫЕ СТРЕЛЫ',
    ruName: 'ОГНЕННЫЕ СТРЕЛЫ',
    desc: 'Все лучники поджигают врагов на 3 сек',
    stackDesc: (lv) => `Огненные стрелы жгут сильнее (+${(lv - 1) * 45}% урона огнём)`,
    tag: 'РЕДКИЙ',
    rarity: 'rare',
    color: '#FF6B2B',
    colorHex: 0xff6b2b,
    stackable: true,
    maxStacks: 3,
  },
  {
    id: 'gold_magnet',
    iconKey: 'magnet',
    icon: '🧲',
    name: 'Gold Magnet',
    title: 'МАГНИТ-ВИХРЬ',
    ruName: 'МАГНИТ-ВИХРЬ',
    desc: 'Радиус сбора +55% и +25% золота с врагов',
    stackDesc: (lv) => `Радиус сбора +${lv * 55}% и +${lv * 25}% золота с врагов`,
    tag: 'ЭПИЧЕСКИЙ',
    rarity: 'epic',
    color: '#FFD23F',
    colorHex: 0xffd23f,
    stackable: true,
    maxStacks: 3,
  },
  {
    id: 'warhorse',
    iconKey: 'horse',
    icon: '🐴',
    name: 'Warhorse',
    title: 'БОЕВОЙ КОНЬ',
    ruName: 'БОЕВОЙ КОНЬ',
    desc: 'Король верхом: скорость +35% и таран толпы!',
    stackDesc: () => 'Король верхом: скорость +35% и таран толпы!',
    tag: 'ЛЕГЕНДАРНЫЙ',
    rarity: 'legendary',
    color: '#C6FF2E',
    colorHex: 0xc6ff2e,
    stackable: false,
    maxStacks: 1,
  },
  {
    id: 'mega_boulders',
    iconKey: 'blast',
    icon: '💥',
    name: 'Mega Boulders',
    title: 'МЕГА-ВАЛУНЫ',
    ruName: 'МЕГА-ВАЛУНЫ',
    desc: 'Радиус взрывов катапульты, бочек и подрывников +45%',
    stackDesc: (lv) => `Радиус всех взрывов +${lv * 45}%`,
    tag: 'ЭПИЧЕСКИЙ',
    rarity: 'epic',
    color: '#FF7B2E',
    colorHex: 0xff7b2e,
    stackable: true,
    maxStacks: 3,
  },
  {
    id: 'champion_knights',
    iconKey: 'shield',
    icon: '🛡️',
    name: 'Champion Knights',
    title: 'РЫЦАРИ-ЧЕМПИОНЫ',
    ruName: 'РЫЦАРИ-ЧЕМПИОНЫ',
    desc: '+60% HP, +40% урона и золотые щиты рыцарям',
    stackDesc: (lv) => `Рыцарям +${lv * 60}% HP и +${lv * 40}% урона`,
    tag: 'ЭПИЧЕСКИЙ',
    rarity: 'epic',
    color: '#3B9BFF',
    colorHex: 0x3b9bff,
    stackable: true,
    maxStacks: 3,
  },
  {
    id: 'frost_whirlwind',
    iconKey: 'frost',
    icon: '❄️',
    name: 'Frost Whirlwind',
    title: 'ЛЕДЯНОЙ ВИХРЬ',
    ruName: 'ЛЕДЯНОЙ ВИХРЬ',
    desc: 'Вихрь Короля замораживает орду вокруг на 2.5 сек',
    stackDesc: (lv) => `Вихрь Короля замораживает на ${(2.5 + (lv - 1) * 0.75).toFixed(2).replace(/\.00$/, '')} сек`,
    tag: 'РЕДКИЙ',
    rarity: 'rare',
    color: '#5BE8FF',
    colorHex: 0x5be8ff,
    stackable: true,
    maxStacks: 3,
  },
  {
    id: 'royal_rush',
    iconKey: 'crown',
    icon: '👑',
    name: 'Royal Rush',
    title: 'ЗОЛОТАЯ ЛИХОРАДКА',
    ruName: 'ЗОЛОТАЯ ЛИХОРАДКА',
    desc: 'Мгновенно +50 🪙 и лечение Ратуши на +35%',
    stackDesc: () => 'Мгновенно +50 🪙 и лечение Ратуши на +35%',
    tag: 'МГНОВЕННЫЙ',
    rarity: 'gold',
    color: '#FFD23F',
    colorHex: 0xffd23f,
    stackable: true,
    maxStacks: Infinity,
  },
];

function resolveCatalog() {
  const cfgSource = CONFIG?.BLESSINGS;
  const cfgById = Object.create(null);

  if (Array.isArray(cfgSource)) {
    for (let i = 0; i < cfgSource.length; i += 1) {
      const item = cfgSource[i];
      if (item && typeof item.id === 'string') {
        cfgById[item.id] = item;
      }
    }
  } else if (cfgSource && typeof cfgSource === 'object') {
    const keys = Object.keys(cfgSource);
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      const item = cfgSource[k];
      if (item && typeof item === 'object') {
        cfgById[item.id || k] = item;
      }
    }
  }

  return Object.freeze(
    DEFAULT_BLESSINGS.map((base) => {
      const ext = cfgById[base.id];
      const merged = ext ? { ...base, ...ext, id: base.id } : { ...base };
      const title = merged.title || merged.ruName || base.title;
      const desc = merged.desc || merged.description || base.desc;
      return Object.freeze({
        ...merged,
        title,
        ruName: merged.ruName || title,
        desc,
        description: desc,
        tag: merged.tag || merged.rarityLabel || base.tag,
        rarityLabel: merged.rarityLabel || merged.tag || base.tag,
        iconKey: merged.iconKey || base.iconKey,
        icon: merged.icon || base.icon,
        color: merged.color || base.color,
        colorHex: Number.isFinite(merged.colorHex) ? merged.colorHex : base.colorHex,
        stackable: merged.stackable !== undefined ? Boolean(merged.stackable) : base.stackable,
        maxStacks: Number.isFinite(merged.maxStacks) || merged.maxStacks === Infinity
          ? merged.maxStacks
          : base.maxStacks,
        stackDesc: typeof base.stackDesc === 'function' ? base.stackDesc : null,
      });
    })
  );
}

export const BLESSINGS = resolveCatalog();
export const BLESSINGS_BY_ID = Object.freeze(
  Object.fromEntries(BLESSINGS.map((card) => [card.id, card]))
);

const ROYAL_RUSH_COINS = 50;
const ROYAL_RUSH_HEAL_FRAC = 0.35;

function round2(n) {
  return Math.round(n * 100) / 100;
}

function createEmptyMods() {
  return {
    lightningLevel: 0,
    lightningTargets: 0,
    fireArrows: false,
    fireArrowsLevel: 0,
    magnetBonus: 0,
    goldBonus: 0,
    mounted: false,
    blastRadiusMult: 1.0,
    knightHpMult: 1.0,
    knightDmgMult: 1.0,
    championKnights: false,
    frostWhirlwind: false,
    frostWhirlwindLevel: 0,
    frostWhirlwindDuration: 0,
    royalRushCount: 0,
  };
}

export function createBlessings({ state, events, map } = {}) {
  const counts = Object.create(null);
  const mods = createEmptyMods();
  let currentChoices = [];
  let pickHistory = [];

  function initCounts() {
    for (let i = 0; i < BLESSINGS.length; i += 1) {
      counts[BLESSINGS[i].id] = 0;
    }
  }

  function recomputeMods() {
    const lightningLv = counts.chain_lightning || 0;
    const fireLv = counts.fire_arrows || 0;
    const magnetLv = counts.gold_magnet || 0;
    const horseLv = counts.warhorse || 0;
    const blastLv = counts.mega_boulders || 0;
    const knightLv = counts.champion_knights || 0;
    const frostLv = counts.frost_whirlwind || 0;
    const rushLv = counts.royal_rush || 0;

    const cfgLightning = BLESSINGS_BY_ID.chain_lightning || {};
    const cfgMagnet = BLESSINGS_BY_ID.gold_magnet || {};
    const cfgBlast = BLESSINGS_BY_ID.mega_boulders || {};
    const cfgKnights = BLESSINGS_BY_ID.champion_knights || {};
    const cfgFrost = BLESSINGS_BY_ID.frost_whirlwind || {};

    const baseTargets = Number.isFinite(cfgLightning.targets) ? cfgLightning.targets : 5;
    const magnetStep = Number.isFinite(cfgMagnet.magnetBonus) ? cfgMagnet.magnetBonus : 0.55;
    const goldStep = Number.isFinite(cfgMagnet.goldBonus) ? cfgMagnet.goldBonus : 0.25;
    const blastStep = Number.isFinite(cfgBlast.blastRadiusBonus) ? cfgBlast.blastRadiusBonus : 0.45;
    const knightHpStep = Number.isFinite(cfgKnights.knightHpBonus) ? cfgKnights.knightHpBonus : 0.6;
    const knightDmgStep = Number.isFinite(cfgKnights.knightDmgBonus) ? cfgKnights.knightDmgBonus : 0.4;
    const baseFreeze = Number.isFinite(cfgFrost.freezeDuration) ? cfgFrost.freezeDuration : 2.5;

    mods.lightningLevel = lightningLv;
    mods.lightningTargets = lightningLv > 0 ? baseTargets + (lightningLv - 1) * 2 : 0;
    mods.fireArrows = fireLv > 0;
    mods.fireArrowsLevel = fireLv;
    mods.magnetBonus = round2(magnetLv * magnetStep);
    mods.goldBonus = round2(magnetLv * goldStep);
    mods.mounted = horseLv > 0;
    mods.blastRadiusMult = round2(1.0 + blastLv * blastStep);
    mods.knightHpMult = round2(1.0 + knightLv * knightHpStep);
    mods.knightDmgMult = round2(1.0 + knightLv * knightDmgStep);
    mods.championKnights = knightLv > 0;
    mods.frostWhirlwind = frostLv > 0;
    mods.frostWhirlwindLevel = frostLv;
    mods.frostWhirlwindDuration = frostLv > 0 ? round2(baseFreeze + (frostLv - 1) * 0.75) : 0;
    mods.royalRushCount = rushLv;

    if (state) {
      state.blessingMods = { ...mods };
      if (mods.mounted) {
        state.mounted = true;
      }
    }
  }

  function formatChoiceCard(card) {
    const currentLevel = counts[card.id] || 0;
    const nextLevel = currentLevel + 1;
    const isStack = currentLevel > 0 && card.id !== 'royal_rush';
    const desc =
      isStack && typeof card.stackDesc === 'function'
        ? card.stackDesc(nextLevel)
        : card.desc;
    const tag = isStack ? `УР. ${nextLevel}` : card.tag;

    return {
      id: card.id,
      iconKey: card.iconKey,
      icon: card.icon,
      name: card.name,
      title: card.title,
      ruName: card.ruName,
      desc,
      description: desc,
      tag,
      rarityLabel: tag,
      rarity: card.rarity,
      color: card.color,
      colorHex: card.colorHex,
      stackable: card.stackable,
      maxStacks: card.maxStacks,
      level: currentLevel,
      currentLevel,
      nextLevel,
      isStack,
    };
  }

  function isEligibleForRoll(card, relaxed = false) {
    const owned = counts[card.id] || 0;

    // Warhorse NEVER appears again once picked (or if King is already riding a warhorse!)
    if (card.id === 'warhorse') {
      if (owned > 0 || Boolean(state?.mounted) || (Number.isFinite(state?.keepLevel) && state.keepLevel >= 2)) {
        return false;
      }
      return true;
    }

    // Royal Rush is ALWAYS useful in every wave and deep Endless runs
    if (card.id === 'royal_rush') {
      return true;
    }

    if (!relaxed && owned >= card.maxStacks) {
      return false;
    }
    return true;
  }

  function weightedPickOne(pool, rngFn) {
    let totalWeight = 0;
    const weights = new Array(pool.length);
    for (let i = 0; i < pool.length; i += 1) {
      const card = pool[i];
      const owned = counts[card.id] || 0;
      // Gently favor fresh unpicked blessings and Warhorse early, while keeping stacking lively
      let w = owned === 0 ? 1.65 : 0.78;
      if (card.id === 'warhorse' && owned === 0) {
        w = 1.9;
      } else if (card.id === 'royal_rush') {
        const keepHpRatio =
          state && Number.isFinite(state.keepHp) && Number.isFinite(state.keepMaxHp) && state.keepMaxHp > 0
            ? state.keepHp / state.keepMaxHp
            : 1;
        w = keepHpRatio < 0.65 ? 1.85 : owned === 0 ? 1.15 : 0.85;
      }
      weights[i] = w;
      totalWeight += w;
    }

    let r = rngFn() * totalWeight;
    for (let i = 0; i < pool.length; i += 1) {
      r -= weights[i];
      if (r <= 0) return i;
    }
    return pool.length - 1;
  }

  /**
   * Selects `count` (default 3) distinct random blessings respecting ownership rules:
   * - Never duplicates a card in the same roll
   * - Never offers `warhorse` twice (or when already mounted)
   * - Always keeps `royal_rush` eligible
   */
  function rollChoices(count = 3, opts = {}) {
    const desired = Math.max(1, Math.min(BLESSINGS.length, Math.floor(Number(count) || 3)));
    const rngFn = typeof opts?.rng === 'function' ? opts.rng : Math.random;

    const pool = [];
    for (let i = 0; i < BLESSINGS.length; i += 1) {
      if (isEligibleForRoll(BLESSINGS[i], false)) {
        pool.push(BLESSINGS[i]);
      }
    }

    // Fallback for ultra-deep Endless runs where most stackable cards hit maxStacks
    if (pool.length < desired) {
      for (let i = 0; i < BLESSINGS.length; i += 1) {
        const c = BLESSINGS[i];
        if (!pool.includes(c) && isEligibleForRoll(c, true)) {
          pool.push(c);
        }
      }
    }

    const picked = [];
    const available = pool.slice();
    const limit = Math.min(desired, available.length);
    for (let k = 0; k < limit; k += 1) {
      const idx = weightedPickOne(available, rngFn);
      const chosen = available.splice(idx, 1)[0];
      picked.push(formatChoiceCard(chosen));
    }

    currentChoices = picked;

    if (state) {
      state.blessingChoices = picked;
      state.blessingPending = picked.length > 0;
    }

    if (!opts?.silent) {
      events?.emit?.('blessing:offer', {
        choices: picked,
        wave: state?.wave || 1,
      });
    }

    return picked;
  }

  /**
   * Applies the chosen blessing by ID, updates mods/state, and emits events.
   * Returns a result summary object (or null if id is invalid / disallowed).
   */
  function pick(id) {
    const key = typeof id === 'string' ? id.trim() : id?.id;
    const card = key ? BLESSINGS_BY_ID[key] : null;
    if (!card) return null;

    // Prevent picking Warhorse twice
    if (card.id === 'warhorse' && (counts.warhorse || 0) >= 1) {
      return null;
    }

    counts[card.id] = (counts[card.id] || 0) + 1;
    const newLevel = counts[card.id];
    pickHistory.push(card.id);

    const wasMounted = Boolean(state?.mounted);
    recomputeMods();

    let coinsAdded = 0;
    let keepHealed = 0;

    if (card.id === 'royal_rush') {
      coinsAdded = Number.isFinite(card.bonusCoins) ? card.bonusCoins : ROYAL_RUSH_COINS;
      const healFrac = Number.isFinite(card.keepHealPct) ? card.keepHealPct : ROYAL_RUSH_HEAL_FRAC;
      if (state) {
        const curCoins = Number.isFinite(state.coins) ? state.coins : 0;
        state.coins = Math.max(0, curCoins + coinsAdded);
        if (Number.isFinite(state.totalCoinsEarned)) {
          state.totalCoinsEarned += coinsAdded;
        }
        const maxHp =
          Number.isFinite(state.keepMaxHp) && state.keepMaxHp > 0
            ? state.keepMaxHp
            : CONFIG?.MAP?.keep?.maxHpByLevel?.[state.keepLevel || 1] || 300;
        const healAmt = Math.round(maxHp * healFrac);
        const curHp = Number.isFinite(state.keepHp) ? state.keepHp : maxHp;
        const nextHp = Math.min(maxHp, Math.max(0, curHp) + healAmt);
        keepHealed = Math.max(0, Math.round(nextHp - curHp));
        state.keepHp = nextHp;
      }
      if (map && typeof map.healKeep === 'function') {
        try {
          map.healKeep(keepHealed);
        } catch {
          // optional visual hook
        }
      }
    }

    const posX = Number.isFinite(state?.kingX) ? state.kingX : 0;
    const posZ = Number.isFinite(state?.kingZ) ? state.kingZ : -2.0;
    const posY =
      map && typeof map.getGroundY === 'function'
        ? map.getGroundY(posX, posZ)
        : 2.0;

    if (state) {
      if (!Array.isArray(state.activeBlessings)) {
        state.activeBlessings = [];
      }
      state.activeBlessings.push(card.id);
      state.blessingPending = false;
      state.blessingChoices = [];
    }
    currentChoices = [];

    if (card.id === 'warhorse') {
      if (state) {
        state.mounted = true;
      }
      if (!wasMounted) {
        events?.emit?.('king:mount', {
          source: 'blessing',
          blessingId: 'warhorse',
          x: posX,
          y: posY,
          z: posZ,
        });
      }
    }

    const result = {
      id: card.id,
      blessingId: card.id,
      blessing: {
        id: card.id,
        iconKey: card.iconKey,
        icon: card.icon,
        name: card.name,
        title: card.title,
        ruName: card.ruName,
        desc: newLevel > 1 && typeof card.stackDesc === 'function' ? card.stackDesc(newLevel) : card.desc,
        description: newLevel > 1 && typeof card.stackDesc === 'function' ? card.stackDesc(newLevel) : card.desc,
        tag: newLevel > 1 && card.id !== 'royal_rush' ? `УР. ${newLevel}` : card.tag,
        rarity: card.rarity,
        color: card.color,
        colorHex: card.colorHex,
        level: newLevel,
      },
      title: card.title,
      ruName: card.ruName,
      icon: card.icon,
      iconKey: card.iconKey,
      color: card.color,
      level: newLevel,
      coinsAdded,
      keepHealed,
      mods: getMods(),
      x: posX,
      y: posY,
      z: posZ,
    };

    events?.emit?.('blessing:pick', result);
    return result;
  }

  function getMods() {
    return { ...mods };
  }

  function getChoices() {
    return currentChoices.slice();
  }

  function getActive() {
    return pickHistory.slice();
  }

  function getCount(id) {
    return counts[id] || 0;
  }

  function has(id) {
    return (counts[id] || 0) > 0;
  }

  function getById(id) {
    return BLESSINGS_BY_ID[id] || null;
  }

  function getAll() {
    return BLESSINGS;
  }

  function reset() {
    initCounts();
    pickHistory = [];
    currentChoices = [];
    recomputeMods();
    if (state) {
      state.activeBlessings = [];
      state.blessingPending = false;
      state.blessingChoices = [];
      state.mounted = false;
    }
  }

  initCounts();
  recomputeMods();

  return {
    BLESSINGS,
    rollChoices,
    pick,
    getMods,
    getChoices,
    getActive,
    getCount,
    has,
    getById,
    getAll,
    reset,
    get mounted() {
      return Boolean(mods.mounted);
    },
  };
}

export default createBlessings;
