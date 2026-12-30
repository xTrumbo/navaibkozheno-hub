// Bridge Rush — High-Adrenaline Choreographed Campaign (Levels 1–5) & Infinite Escalating Endless Mode Director
// Tuned for blistering BRIDGE.baseSpeed = 20.5 + DRIVE_TIERS (2.4–3.1s nonstop dopamine cadence!)

import {
  BRIDGE as DEFAULT_BRIDGE,
  WEAPONS as DEFAULT_WEAPONS,
  WEAPON_ORDER as DEFAULT_WEAPON_ORDER,
  MEME_BUFFS as DEFAULT_MEME_BUFFS,
  BOSS_TYPES as DEFAULT_BOSS_TYPES,
} from './config.js';

const ICONIC_WEAPON_LADDER = [
  'pistol',
  'smg',
  'shotgun',
  'gold_minigun',
  'flamethrower',
  'plasma_laser',
  'rocket_launcher',
];

export const LEVEL_DEFS = Object.freeze([
  {
    level: 1,
    name: 'Мост из рекламы',
    duration: 36,
    speed: 20.5,
    enemyHpMult: 1.0,
    barrelScale: 1.0,
    bossBaselineHp: 9000,
    bossFloorHp: 5600,
    bossCapHp: 260000,
    bossTargetSec: 10.2,
  },
  {
    level: 2,
    name: 'Огненный прорыв',
    duration: 38,
    speed: 21.3,
    enemyHpMult: 1.18,
    barrelScale: 1.05,
    bossBaselineHp: 22000,
    bossFloorHp: 12500,
    bossCapHp: 360000,
    bossTargetSec: 10.5,
  },
  {
    level: 3,
    name: 'Кибер-штурм',
    duration: 40,
    speed: 22.1,
    enemyHpMult: 1.36,
    barrelScale: 1.14,
    bossBaselineHp: 32000,
    bossFloorHp: 18000,
    bossCapHp: 480000,
    bossTargetSec: 10.8,
  },
  {
    level: 4,
    name: 'Ракетный хаос',
    duration: 41,
    speed: 22.9,
    enemyHpMult: 1.58,
    barrelScale: 1.24,
    bossBaselineHp: 42000,
    bossFloorHp: 24000,
    bossCapHp: 600000,
    bossTargetSec: 11.0,
  },
  {
    level: 5,
    name: 'Финал на мосту',
    duration: 42,
    speed: 23.7,
    enemyHpMult: 1.82,
    barrelScale: 1.34,
    bossBaselineHp: 54000,
    bossFloorHp: 30000,
    bossCapHp: 750000,
    bossTargetSec: 11.2,
  },
]);

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function getLevelMeta(levelNum) {
  const lvl = Math.max(1, Math.floor(Number(levelNum) || 1));
  if (lvl <= LEVEL_DEFS.length) {
    return LEVEL_DEFS[lvl - 1];
  }
  const extra = lvl - LEVEL_DEFS.length;
  const last = LEVEL_DEFS[LEVEL_DEFS.length - 1];
  return {
    level: lvl,
    name: `Сектор ${lvl}`,
    duration: 38,
    speed: Math.min(26.5, last.speed + extra * 0.65),
    enemyHpMult: Number((last.enemyHpMult * Math.pow(1.24, extra)).toFixed(2)),
    barrelScale: Number((last.barrelScale * Math.pow(1.2, extra)).toFixed(2)),
    bossBaselineHp: Math.round(last.bossBaselineHp * Math.pow(1.36, extra)),
    bossFloorHp: Math.round(last.bossFloorHp * Math.pow(1.32, extra)),
    bossCapHp: Math.round(last.bossCapHp * Math.pow(1.42, extra)),
    bossTargetSec: Math.min(12.6, last.bossTargetSec + extra * 0.2),
  };
}

/**
 * Estimates sustained baseline player DPS (excluding temporary Frenzy/Giant Bullets bursts
 * so popping meme buffs feels explosively rewarding).
 */
function estimatePlayerDps(state, weaponsCfg, buffsCfg, minAssumedSquad = 1, multCapOpts = null) {
  const weaponId = state?.weaponId || 'pistol';
  const weapon = weaponsCfg[weaponId] || weaponsCfg.pistol || DEFAULT_WEAPONS.pistol;
  const rawSquad = Number.isFinite(state?.squadCount) ? Math.floor(state.squadCount) : 1;
  const squad = Math.max(minAssumedSquad, rawSquad);
  const rawDmgMult = Math.max(0.25, Number.isFinite(state?.damageMult) ? state.damageMult : 1);
  const rawRateMult = Math.max(0.25, Number.isFinite(state?.fireRateMult) ? state.fireRateMult : 1);
  const dmgMult = multCapOpts ? Math.min(multCapOpts.maxDmg, rawDmgMult) : rawDmgMult;
  const rateMult = multCapOpts ? Math.min(multCapOpts.maxRate, rawRateMult) : rawRateMult;
  const pellets = Math.max(1, weapon.pellets || 1);

  let hitEfficiency = 1.0;
  if (weapon.id === 'shotgun') hitEfficiency = 0.78;
  else if (weapon.id === 'flamethrower') hitEfficiency = 0.86;
  else if (weapon.id === 'plasma_laser') hitEfficiency = 1.14;
  else if (weapon.id === 'rocket_launcher') hitEfficiency = 1.24;

  let dps = squad * (weapon.damage || 10) * pellets * (weapon.fireRate || 3.5) * dmgMult * rateMult * hitEfficiency;

  if (state?.hasTank) {
    const tankDef = buffsCfg.mini_tank || DEFAULT_MEME_BUFFS.mini_tank;
    const tankScale = 1 + Math.min(2.5, squad * 0.035);
    dps += (tankDef.damage || 45) * (tankDef.fireRate || 1.4) * dmgMult * tankScale;
  }
  if (state?.hasDrone) {
    const droneDef = buffsCfg.battle_drone || DEFAULT_MEME_BUFFS.battle_drone;
    const droneScale = 1 + Math.min(2.2, squad * 0.025);
    dps += (droneDef.damage || 14) * 2 * (droneDef.fireRate || 6.0) * dmgMult * droneScale;
  }

  return Math.max(35, dps);
}

/**
 * Computes mathematically balanced barrel HP for high-speed 20.5–29 u/s travel:
 * - Preserves iconic mobile-ad numbers (140, 271, 540, 780) when in the fun breakable band!
 * - Tighter breakability ceiling (1.35s of DPS) so barrels remain 100% breakable even at Turbo-Drive speed!
 */
function computeScaledBarrelHp(baseHp, state, weaponsCfg, buffsCfg, scaleMult = 1.0, options = {}) {
  const minSquad = Number.isFinite(options.minAssumedSquad) ? options.minAssumedSquad : 1;
  const dps = estimatePlayerDps(state, weaponsCfg, buffsCfg, minSquad);
  const targetBase = Math.max(35, Math.round(baseHp * scaleMult));
  const maxBreakSec = Number.isFinite(options.maxBreakSec) ? options.maxBreakSec : 1.35;
  const minMeatySec = Number.isFinite(options.minMeatySec) ? options.minMeatySec : 0.26;

  const maxBreakableHp = Math.max(45, Math.round(dps * maxBreakSec));
  const minMeatyHp = Math.round(dps * minMeatySec);

  if (targetBase <= maxBreakableHp && targetBase >= minMeatyHp * 0.55) {
    return targetBase;
  }

  if (targetBase > maxBreakableHp) {
    return Math.max(45, Math.round(targetBase * 0.22 + maxBreakableHp * 0.78));
  }

  return Math.min(maxBreakableHp, Math.round(targetBase * 0.55 + minMeatyHp * 0.45));
}

/**
 * Computes boss HP calibrated strictly for an intense 8–13s climax fight at 20.5+ speed + Drive Overdrive.
 */
function computeBalancedBossHp(meta, state, weaponsCfg, buffsCfg, bossTypesCfg, isEndless = false) {
  const lvl = Math.max(1, meta.level || 1);
  // Campaign: cap shop-upgrade multipliers so permanent upgrades reward faster kills.
  // Endless Wave >= 2: scale cap per wave so stacked in-run +УРОН/+СКОРОСТЬ gates keep Sector Bosses 8–13s!
  const multCapOpts = isEndless
    ? { maxDmg: 1.5 + (lvl - 1) * 0.6, maxRate: 1.45 + (lvl - 1) * 0.5 }
    : { maxDmg: 1.5, maxRate: 1.45 };

  const rawDps = estimatePlayerDps(state, weaponsCfg, buffsCfg, 1, multCapOpts);
  // Account for aggressive 10–15.5 u/s boss strafing, 0.75s double-lane barrage dodging,
  // 50% Rage escort clearing (~72% fire uptime), and transient Drive fire-rate expiring ~3s into the boss fight!
  const driveDiscount = state?.driveLevel >= 2 ? 0.88 : state?.driveLevel === 1 ? 0.93 : 1.0;
  const effectiveBossDps = rawDps * 0.76 * driveDiscount;
  const targetDpsHp = effectiveBossDps * (meta.bossTargetSec || 10.4);

  const fallbackBase =
    lvl === 1
      ? (bossTypesCfg.crimson_mech?.baseHp || 6500) * 1.7
      : lvl === 2
        ? (bossTypesCfg.saw_juggernaut?.baseHp || 12500) * 1.9
        : (bossTypesCfg.cyber_dragon?.baseHp || 21000) * 1.7;

  const baselineHp = meta.bossBaselineHp || fallbackBase;
  const floorHp = meta.bossFloorHp || Math.round(baselineHp * 0.55);
  const capHp = isEndless
    ? Math.round(280000 * Math.pow(1.5, lvl - 1))
    : meta.bossCapHp || Math.round(baselineHp * 14);

  const blended = Math.round(baselineHp * 0.18 + targetDpsHp * 0.82);
  return clamp(blended, floorHp, capHp);
}

/**
 * Prevents a weapon barrel from downgrading a player who already holds an equal or higher tier weapon.
 */
function resolveProgressiveWeapon(desiredId, state, weaponOrder, weaponsCfg, avoidTimedFrenzy = false) {
  const order = Array.isArray(weaponOrder) && weaponOrder.length > 0 ? weaponOrder : ICONIC_WEAPON_LADDER;
  const currentId = state?.weaponId || 'pistol';
  const currentIdx = order.indexOf(currentId);
  const desiredIdx = order.indexOf(desiredId);

  if (desiredIdx === -1) {
    return { rewardType: 'weapon', rewardWeaponId: order[Math.min(order.length - 1, Math.max(1, currentIdx + 1))] };
  }

  if (desiredIdx > currentIdx) {
    return { rewardType: 'weapon', rewardWeaponId: desiredId };
  }

  const nextIdx = currentIdx + 1;
  if (nextIdx < order.length && weaponsCfg[order[nextIdx]]) {
    return { rewardType: 'weapon', rewardWeaponId: order[nextIdx] };
  }

  if (!state?.hasTank) {
    return { rewardType: 'buff', rewardBuffId: 'mini_tank', style: 'crate' };
  }
  if (!state?.hasDrone) {
    return { rewardType: 'buff', rewardBuffId: 'battle_drone', style: 'crate' };
  }
  if (avoidTimedFrenzy) {
    return { rewardType: 'squad', squadBonus: 8, style: 'crate' };
  }
  return {
    rewardType: 'buff',
    rewardBuffId: 'frenzy_x3',
    style: 'crate',
  };
}

/**
 * Avoids offering duplicate permanent companions once owned, and prevents timed burst buffs
 * (frenzy_x3 / giant_bullets) from leaking into Boss entrance on late beats.
 */
function resolveSmartMemeBuff(desiredBuffId, state, siblingBuffId = null, allowTimedBuffs = true) {
  const hasTank = Boolean(state?.hasTank);
  const hasDrone = Boolean(state?.hasDrone);

  const isUsable = (id) => {
    if (id === siblingBuffId) return false;
    if (id === 'mini_tank' && hasTank) return false;
    if (id === 'battle_drone' && hasDrone) return false;
    if (!allowTimedBuffs && (id === 'frenzy_x3' || id === 'giant_bullets')) return false;
    return true;
  };

  if (isUsable(desiredBuffId)) return desiredBuffId;

  const priorities = allowTimedBuffs
    ? ['mini_tank', 'battle_drone', 'frenzy_x3', 'giant_bullets']
    : ['mini_tank', 'battle_drone'];
  for (let i = 0; i < priorities.length; i++) {
    if (isUsable(priorities[i])) return priorities[i];
  }
  return allowTimedBuffs
    ? (desiredBuffId === 'giant_bullets' ? 'frenzy_x3' : 'giant_bullets')
    : null;
}

export function createLevels({ state, events, gates, barrels, enemies, boss, config } = {}) {
  const bridgeCfg = { ...DEFAULT_BRIDGE, ...(config?.BRIDGE || {}) };
  const weaponsCfg = { ...DEFAULT_WEAPONS, ...(config?.WEAPONS || {}) };
  const weaponOrder = config?.WEAPON_ORDER || DEFAULT_WEAPON_ORDER || ICONIC_WEAPON_LADDER;
  const buffsCfg = { ...DEFAULT_MEME_BUFFS, ...(config?.MEME_BUFFS || {}) };
  const bossTypesCfg = { ...DEFAULT_BOSS_TYPES, ...(config?.BOSS_TYPES || {}) };

  const laneX = Array.isArray(bridgeCfg.laneX) && bridgeCfg.laneX.length >= 2
    ? bridgeCfg.laneX
    : [-2.4, 2.4];
  const LEFT = laneX[0];
  const RIGHT = laneX[1];
  const SPAWN_Z = Number.isFinite(bridgeCfg.spawnZ) ? bridgeCfg.spawnZ : -105;

  let currentLevel = 1;
  let currentMeta = getLevelMeta(1);
  let totalDuration = currentMeta.duration;
  let elapsed = 0;
  let timeline = [];
  let cursor = 0;
  let started = false;

  let bossSpawned = false;
  let bossDefeated = false;
  let endlessWave = 1;
  let endlessTransitionTimer = 0;
  let disposed = false;

  const unsubBossKill = events?.on?.('boss:kill', () => {
    if (!started || !bossSpawned) return;
    bossDefeated = true;
    if (state?.mode === 'endless') {
      endlessTransitionTimer = 1.95;
    }
  });

  // ---------------------------------------------------------------------------
  // Spawn Execution Helpers
  // ---------------------------------------------------------------------------
  function execGatePair(evt) {
    if (!gates || typeof gates.spawnGatePair !== 'function') return;

    // At 20.5+ speed, gates arrive in <=5.1s; 10s timed buffs expire <=15.1s after spawn.
    const allowTimedBuffs = (evt.t ?? elapsed) <= totalDuration - 16.0;

    const prepareSide = (sideOpts, otherBuffId, fallbackStat) => {
      if (!sideOpts) return null;
      const copy = { ...sideOpts };
      if (copy.type === 'meme') {
        const smartId = resolveSmartMemeBuff(copy.buffId, state, otherBuffId, allowTimedBuffs);
        if (smartId) {
          copy.buffId = smartId;
        } else {
          return { type: 'stat', stat: fallbackStat, value: 0.2, shootable: false };
        }
      }
      return copy;
    };

    const left = prepareSide(evt.left, null, 'damage');
    const right = prepareSide(evt.right, left?.type === 'meme' ? left.buffId : null, 'fireRate');
    const z = Number.isFinite(evt.z) ? evt.z : SPAWN_Z;

    if (left && right) {
      gates.spawnGatePair(left, right, z);
    } else if (left && typeof gates.spawnGate === 'function') {
      gates.spawnGate({ ...left, x: Number.isFinite(left.x) ? left.x : LEFT, z });
    } else if (right && typeof gates.spawnGate === 'function') {
      gates.spawnGate({ ...right, x: Number.isFinite(right.x) ? right.x : RIGHT, z });
    }
  }

  function execBarrel(evt) {
    if (!barrels || typeof barrels.spawnBarrel !== 'function') return;

    const lane = evt.lane === 'left' ? LEFT : evt.lane === 'right' ? RIGHT : Number.isFinite(evt.x) ? evt.x : RIGHT;
    const z = Number.isFinite(evt.z) ? evt.z : SPAWN_Z;
    const scaleMult = Number.isFinite(evt.scaleMult) ? evt.scaleMult : currentMeta.barrelScale || 1.0;
    const avoidTimedFrenzy = (evt.t ?? elapsed) > totalDuration - 16.0;

    let rewardType = evt.rewardType || (evt.weaponId ? 'weapon' : evt.buffId ? 'buff' : evt.squadBonus ? 'squad' : 'weapon');
    let rewardWeaponId = evt.weaponId || evt.rewardWeaponId || null;
    let rewardBuffId = evt.buffId || evt.rewardBuffId || null;
    let squadBonus = evt.squadBonus;
    let style = evt.style || (rewardType === 'weapon' ? 'tires' : rewardType === 'buff' ? 'crate' : 'barrel');

    if (rewardType === 'weapon' && rewardWeaponId) {
      const resolved = resolveProgressiveWeapon(rewardWeaponId, state, weaponOrder, weaponsCfg, avoidTimedFrenzy);
      rewardType = resolved.rewardType;
      rewardWeaponId = resolved.rewardWeaponId || null;
      rewardBuffId = resolved.rewardBuffId || null;
      if (Number.isFinite(resolved.squadBonus)) squadBonus = resolved.squadBonus;
      if (resolved.style) style = resolved.style;
    } else if (rewardType === 'buff' && rewardBuffId) {
      const smartId = resolveSmartMemeBuff(rewardBuffId, state, null, !avoidTimedFrenzy);
      if (smartId) {
        rewardBuffId = smartId;
      } else {
        rewardType = 'squad';
        rewardBuffId = null;
        squadBonus = 8;
        style = 'crate';
      }
    }

    const hp = computeScaledBarrelHp(
      evt.hp || 200,
      state,
      weaponsCfg,
      buffsCfg,
      scaleMult,
      {
        maxBreakSec: evt.maxBreakSec,
        minMeatySec: evt.minMeatySec,
        minAssumedSquad: evt.minAssumedSquad,
      }
    );

    const opts = {
      x: lane,
      z,
      hp,
      style,
      rewardType,
    };
    if (rewardWeaponId) opts.rewardWeaponId = rewardWeaponId;
    if (rewardBuffId) opts.rewardBuffId = rewardBuffId;
    if (Number.isFinite(squadBonus)) opts.squadBonus = squadBonus;
    if (Number.isFinite(evt.coins)) opts.coins = evt.coins;

    barrels.spawnBarrel(opts);
  }

  function execEnemyWave(evt) {
    if (!enemies || typeof enemies.spawnWave !== 'function') return;

    const x =
      evt.lane === 'left'
        ? LEFT
        : evt.lane === 'right'
          ? RIGHT
          : evt.lane === 'center'
            ? 0
            : Number.isFinite(evt.x)
              ? evt.x
              : 0;

    const waveOpts = {
      x,
      z: Number.isFinite(evt.z) ? evt.z : SPAWN_Z,
      formation: evt.formation || 'cluster',
      hpMult: Number.isFinite(evt.hpMult) ? evt.hpMult : currentMeta.enemyHpMult || 1.0,
    };

    if (Array.isArray(evt.mix) && evt.mix.length > 0) {
      waveOpts.mix = evt.mix;
    } else {
      waveOpts.type = evt.enemyType || 'runner';
      waveOpts.count = evt.count || 10;
    }

    if (Number.isFinite(evt.hp)) waveOpts.hp = evt.hp;
    if (Number.isFinite(evt.spreadX)) waveOpts.spreadX = evt.spreadX;
    if (Number.isFinite(evt.spreadZ)) waveOpts.spreadZ = evt.spreadZ;
    if (Number.isFinite(evt.speedMult)) waveOpts.speedMult = evt.speedMult;

    enemies.spawnWave(waveOpts);
  }

  function execEvent(evt) {
    if (!evt) return;
    if (evt.kind === 'gatePair') {
      execGatePair(evt);
    } else if (evt.kind === 'barrel') {
      execBarrel(evt);
    } else if (evt.kind === 'wave') {
      execEnemyWave(evt);
    } else if (evt.kind === 'popup') {
      events?.emit?.('popup', {
        x: evt.x ?? 0,
        y: evt.y ?? 3.6,
        z: evt.z ?? -14,
        text: evt.text,
        color: evt.color || '#C6FF2E',
        scale: evt.scale || 1.25,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // High-Adrenaline 2.4–3.1s Cadence Timelines for Campaign Levels 1–5
  // Physics at speed=20.5..23.7 (up to 29.4 in Turbo-Drive):
  // - Opening Gate #1 at z=-56..-64 arrives at t≈2.70–2.73s (100% before first runners!).
  // - Opening Vanguard at z=-94..-102 arrives at t≈3.2–3.5s (after Gate #1, zero instant deaths!).
  // - Opening Barrel #1 at z=-104 arrives at t≈4.4–5.1s (immediately visible & 100% breakable!).
  // - Enemy packs arrive every 2.5–2.9s (<3.2s combo decay!) so players chain ДРАЙВ & ТУРБО-ДРАЙВ!
  // ---------------------------------------------------------------------------
  function buildLevel1Timeline() {
    // 36s @ 20.5 u/s: Pistol -> SMG (140) -> Shotgun (271) -> Gold Minigun (780) + Squad Crate (540) -> Crimson Mech!
    return [
      // === IMMEDIATE OPENING (t = 0) ===
      {
        t: 0,
        kind: 'gatePair',
        z: -56,
        left: { type: 'add', value: 4, shootable: true, step: 0.95, maxValue: 12 },
        right: { type: 'add', value: -8, shootable: true, step: 2.1, maxValue: 16 },
      },
      {
        t: 0,
        kind: 'wave',
        lane: 'right',
        z: -94,
        enemyType: 'runner',
        count: 2,
        hp: 14,
        spreadX: 0.9,
        spreadZ: 1.4,
      },
      {
        t: 0,
        kind: 'barrel',
        lane: 'right',
        z: -104,
        hp: 140,
        weaponId: 'smg',
        style: 'tires',
        scaleMult: 1.0,
        minAssumedSquad: 5,
        maxBreakSec: 1.75,
      },
      {
        t: 0.7,
        kind: 'wave',
        lane: 'left',
        enemyType: 'runner',
        count: 4,
        hp: 18,
        spreadX: 1.5,
      },

      // === BEAT 2 (t = 2.6s): Iconic Fake-Ad Dilemma (-12 vs ×2!) ===
      {
        t: 2.6,
        kind: 'gatePair',
        left: { type: 'add', value: -12, shootable: true, step: 1.65, maxValue: 20 },
        right: { type: 'mult', value: 2, shootable: false },
      },
      {
        t: 3.3,
        kind: 'wave',
        lane: 'right',
        mix: [{ type: 'runner', count: 8 }, { type: 'fast', count: 2 }],
        spreadX: 1.65,
      },

      // === BEAT 3 (t = 5.4s): ICONIC 271 STACKED TIRES -> SHOTGUN! ===
      {
        t: 5.4,
        kind: 'barrel',
        lane: 'left',
        hp: 271,
        weaponId: 'shotgun',
        style: 'tires',
        scaleMult: 1.0,
      },
      {
        t: 6.0,
        kind: 'wave',
        lane: 'right',
        mix: [{ type: 'runner', count: 10 }, { type: 'fast', count: 3 }],
        spreadX: 1.65,
      },

      // === BEAT 4 (t = 8.2s): Red -14 Flip vs +СКОРОСТЬ + Bomber Chain! ===
      {
        t: 8.2,
        kind: 'gatePair',
        left: { type: 'add', value: -14, shootable: true, step: 1.2, maxValue: 20 },
        right: { type: 'stat', stat: 'fireRate', value: 0.2, shootable: false },
      },
      {
        t: 8.8,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [{ type: 'runner', count: 13 }, { type: 'bomber', count: 2 }],
      },

      // === BEAT 5 (t = 11.1s): GOLDEN MEME GATE #1 (×3 FRENZY vs GIANT BULLETS — mid-stage chaos!) ===
      {
        t: 11.1,
        kind: 'gatePair',
        left: { type: 'meme', buffId: 'frenzy_x3' },
        right: { type: 'meme', buffId: 'giant_bullets' },
      },
      {
        t: 11.7,
        kind: 'wave',
        lane: 'left',
        mix: [{ type: 'runner', count: 12 }, { type: 'fast', count: 4 }, { type: 'bomber', count: 2 }],
        spreadX: 1.7,
      },

      // === BEAT 6 (t = 14.0s): ICONIC 780 STACKED TIRES -> GOLDEN MINIGUN! ===
      {
        t: 14.0,
        kind: 'barrel',
        lane: 'right',
        hp: 780,
        weaponId: 'gold_minigun',
        style: 'tires',
        scaleMult: 1.0,
      },
      {
        t: 14.6,
        kind: 'wave',
        lane: 'left',
        mix: [{ type: 'runner', count: 14 }, { type: 'bomber', count: 2 }, { type: 'heavy', count: 1 }],
        spreadX: 1.7,
      },

      // === BEAT 7 (t = 16.9s): Red ÷2 Shootable Flip vs Red -12 ===
      {
        t: 16.9,
        kind: 'gatePair',
        left: { type: 'mult', value: -2, shootable: true },
        right: { type: 'add', value: -12, shootable: true, step: 0.9, maxValue: 20 },
      },
      {
        t: 17.5,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [
          { type: 'runner', count: 18 },
          { type: 'fast', count: 4 },
          { type: 'bomber', count: 2 },
          { type: 'heavy', count: 1 },
        ],
      },

      // === BEAT 8 (t = 19.9s): Stat vs Squad Choice ===
      {
        t: 19.9,
        kind: 'gatePair',
        left: { type: 'stat', stat: 'damage', value: 0.22, shootable: false },
        right: { type: 'add', value: 8, shootable: true, step: 0.7, maxValue: 18 },
      },
      {
        t: 20.5,
        kind: 'wave',
        lane: 'right',
        mix: [{ type: 'runner', count: 15 }, { type: 'fast', count: 4 }, { type: 'bomber', count: 2 }],
        spreadX: 1.75,
      },

      // === BEAT 9 (t = 22.8s): Iconic 540 Armored Squad Crate (+8 Soldiers!) ===
      {
        t: 22.8,
        kind: 'barrel',
        lane: 'left',
        hp: 540,
        rewardType: 'squad',
        squadBonus: 8,
        style: 'crate',
        scaleMult: 1.0,
      },
      {
        t: 23.4,
        kind: 'wave',
        lane: 'right',
        mix: [
          { type: 'runner', count: 16 },
          { type: 'fast', count: 4 },
          { type: 'bomber', count: 2 },
          { type: 'heavy', count: 1 },
        ],
        spreadX: 1.75,
      },

      // === BEAT 10 (t = 25.8s): GOLDEN MEME GATE #2 (BATTLE DRONE vs MINI-TANK!) ===
      {
        t: 25.8,
        kind: 'gatePair',
        left: { type: 'meme', buffId: 'battle_drone' },
        right: { type: 'meme', buffId: 'mini_tank' },
      },
      {
        t: 26.5,
        kind: 'wave',
        lane: 'center',
        formation: 'grid',
        mix: [
          { type: 'runner', count: 18 },
          { type: 'bomber', count: 3 },
          { type: 'heavy', count: 1 },
        ],
      },

      // === BEAT 11 (t = 28.8s): Final Pre-Boss Boost (arrives ~33.4s) ===
      {
        t: 28.8,
        kind: 'gatePair',
        left: { type: 'stat', stat: 'damage', value: 0.22, shootable: false },
        right: { type: 'add', value: 10, shootable: true, step: 0.65, maxValue: 20 },
      },
      {
        t: 29.4,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [
          { type: 'runner', count: 18 },
          { type: 'fast', count: 4 },
          { type: 'bomber', count: 2 },
          { type: 'heavy', count: 1 },
        ],
      },
      {
        t: 31.8,
        kind: 'wave',
        lane: 'center',
        formation: 'wedge',
        mix: [
          { type: 'runner', count: 14 },
          { type: 'bomber', count: 2 },
        ],
      },
    ];
  }

  function buildLevel2Timeline() {
    // 38s @ 21.3 u/s: SMG (140) -> Shotgun (271) -> Gold Minigun (540) -> Flamethrower (780) -> Saw Juggernaut!
    return [
      // Immediate opening
      {
        t: 0,
        kind: 'gatePair',
        z: -58,
        left: { type: 'add', value: 5, shootable: true, step: 0.95, maxValue: 14 },
        right: { type: 'add', value: -8, shootable: true, step: 2.15, maxValue: 18 },
      },
      {
        t: 0,
        kind: 'wave',
        lane: 'right',
        z: -96,
        enemyType: 'runner',
        count: 3,
        hp: 15,
        spreadX: 1.0,
      },
      {
        t: 0,
        kind: 'barrel',
        lane: 'right',
        z: -104,
        hp: 140,
        weaponId: 'smg',
        style: 'tires',
        scaleMult: 1.0,
        minAssumedSquad: 6,
        maxBreakSec: 1.75,
      },
      {
        t: 0.7,
        kind: 'wave',
        lane: 'left',
        hpMult: 1.0,
        mix: [{ type: 'runner', count: 4 }, { type: 'fast', count: 1 }],
        spreadX: 1.55,
      },

      // Beat 2 (t = 2.6s): -12 vs ×2
      {
        t: 2.6,
        kind: 'gatePair',
        left: { type: 'add', value: -12, shootable: true, step: 1.55, maxValue: 20 },
        right: { type: 'mult', value: 2, shootable: false },
      },
      {
        t: 3.2,
        kind: 'wave',
        lane: 'center',
        mix: [{ type: 'runner', count: 10 }, { type: 'bomber', count: 2 }],
      },

      // Beat 3 (t = 5.4s): Iconic 271 Shotgun Tires
      {
        t: 5.4,
        kind: 'barrel',
        lane: 'left',
        hp: 271,
        weaponId: 'shotgun',
        style: 'tires',
        scaleMult: 1.0,
      },
      {
        t: 6.0,
        kind: 'wave',
        lane: 'right',
        mix: [{ type: 'runner', count: 11 }, { type: 'fast', count: 4 }],
        spreadX: 1.7,
      },

      // Beat 4 (t = 8.2s): Golden Meme Gate #1 (×3 FRENZY vs ×2!)
      {
        t: 8.2,
        kind: 'gatePair',
        left: { type: 'meme', buffId: 'frenzy_x3' },
        right: { type: 'mult', value: 2, shootable: false },
      },
      {
        t: 8.8,
        kind: 'wave',
        lane: 'center',
        formation: 'grid',
        mix: [{ type: 'runner', count: 14 }, { type: 'bomber', count: 2 }, { type: 'heavy', count: 1 }],
      },

      // Beat 5 (t = 11.1s): Iconic 540 Tires -> GOLDEN MINIGUN!
      {
        t: 11.1,
        kind: 'barrel',
        lane: 'right',
        hp: 540,
        weaponId: 'gold_minigun',
        style: 'tires',
        scaleMult: 1.0,
      },
      {
        t: 11.7,
        kind: 'wave',
        lane: 'left',
        mix: [{ type: 'runner', count: 14 }, { type: 'fast', count: 4 }, { type: 'heavy', count: 1 }],
        spreadX: 1.7,
      },

      // Beat 6 (t = 14.0s): Moving Red -16 vs +УРОН
      {
        t: 14.0,
        kind: 'gatePair',
        left: { type: 'add', value: -16, shootable: true, step: 1.05, maxValue: 22, moveAmp: 0.55, moveSpeed: 1.5 },
        right: { type: 'stat', stat: 'damage', value: 0.22, shootable: false },
      },
      {
        t: 14.7,
        kind: 'wave',
        lane: 'center',
        mix: [{ type: 'runner', count: 17 }, { type: 'fast', count: 5 }, { type: 'bomber', count: 3 }],
      },

      // Beat 7 (t = 17.1s): GIANT BULLETS vs +СКОРОСТЬ (mid-stage!)
      {
        t: 17.1,
        kind: 'gatePair',
        left: { type: 'meme', buffId: 'giant_bullets' },
        right: { type: 'stat', stat: 'fireRate', value: 0.22, shootable: false },
      },
      {
        t: 17.8,
        kind: 'wave',
        lane: 'left',
        mix: [{ type: 'runner', count: 15 }, { type: 'bomber', count: 2 }, { type: 'heavy', count: 2 }],
        spreadX: 1.75,
      },

      // Beat 8 (t = 20.0s): Iconic 780 Tires -> FLAMETHROWER!
      {
        t: 20.0,
        kind: 'barrel',
        lane: 'right',
        hp: 780,
        weaponId: 'flamethrower',
        style: 'tires',
        scaleMult: 1.05,
      },
      {
        t: 20.6,
        kind: 'wave',
        lane: 'left',
        mix: [{ type: 'runner', count: 16 }, { type: 'fast', count: 4 }, { type: 'heavy', count: 2 }],
        spreadX: 1.75,
      },

      // Beat 9 (t = 23.0s): Red ÷2 Shootable Flip vs Red -14
      {
        t: 23.0,
        kind: 'gatePair',
        left: { type: 'mult', value: -2, shootable: true },
        right: { type: 'add', value: -14, shootable: true, step: 0.85, maxValue: 22 },
      },
      {
        t: 23.6,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [
          { type: 'runner', count: 20 },
          { type: 'fast', count: 5 },
          { type: 'bomber', count: 3 },
          { type: 'heavy', count: 2 },
        ],
      },

      // Beat 10 (t = 26.2s): Golden Meme Gate #2 (MINI-TANK vs BATTLE DRONE!)
      {
        t: 26.2,
        kind: 'gatePair',
        left: { type: 'meme', buffId: 'mini_tank' },
        right: { type: 'meme', buffId: 'battle_drone' },
      },
      {
        t: 26.9,
        kind: 'wave',
        lane: 'center',
        mix: [{ type: 'runner', count: 18 }, { type: 'bomber', count: 3 }, { type: 'heavy', count: 2 }],
      },

      // Beat 11 (t = 29.4s): Armored Squad Crate + Swarm
      {
        t: 29.4,
        kind: 'barrel',
        lane: 'left',
        hp: 640,
        rewardType: 'squad',
        squadBonus: 10,
        style: 'crate',
        scaleMult: 1.05,
      },
      {
        t: 30.0,
        kind: 'wave',
        lane: 'right',
        mix: [{ type: 'runner', count: 16 }, { type: 'fast', count: 5 }, { type: 'heavy', count: 2 }],
        spreadX: 1.75,
      },

      // Beat 12 (t = 32.0s): Final Pre-Boss Power Choice (arrives ~36.4s)
      {
        t: 32.0,
        kind: 'gatePair',
        left: { type: 'mult', value: 2, shootable: false },
        right: { type: 'add', value: 14, shootable: true, step: 0.7, maxValue: 24 },
      },
      {
        t: 33.4,
        kind: 'wave',
        lane: 'center',
        formation: 'wedge',
        mix: [{ type: 'runner', count: 16 }, { type: 'bomber', count: 3 }, { type: 'heavy', count: 2 }],
      },
    ];
  }

  function buildLevel3Timeline() {
    // 40s @ 22.1 u/s: Shotgun (210) -> Gold Minigun (540) -> Flamethrower (780) -> Plasma Laser (940) -> Cyber Dragon!
    return [
      // Immediate opening
      {
        t: 0,
        kind: 'gatePair',
        z: -60,
        left: { type: 'add', value: 6, shootable: true, step: 0.95, maxValue: 15 },
        right: { type: 'add', value: -9, shootable: true, step: 2.3, maxValue: 20 },
      },
      {
        t: 0,
        kind: 'wave',
        lane: 'right',
        z: -98,
        enemyType: 'runner',
        count: 3,
        hp: 16,
        spreadX: 1.1,
      },
      {
        t: 0.4,
        kind: 'barrel',
        lane: 'right',
        z: -105,
        hp: 190,
        weaponId: 'shotgun',
        style: 'tires',
        scaleMult: 1.0,
        minAssumedSquad: 7,
        maxBreakSec: 1.6,
      },
      {
        t: 0.7,
        kind: 'wave',
        lane: 'left',
        hpMult: 1.0,
        mix: [{ type: 'runner', count: 4 }, { type: 'fast', count: 2 }],
        spreadX: 1.55,
      },

      // Beat 2 (t = 2.7s): -14 vs ×2
      {
        t: 2.7,
        kind: 'gatePair',
        left: { type: 'add', value: -14, shootable: true, step: 1.4, maxValue: 22 },
        right: { type: 'mult', value: 2, shootable: false },
      },
      {
        t: 3.3,
        kind: 'wave',
        lane: 'center',
        hpMult: 1.12,
        mix: [{ type: 'runner', count: 10 }, { type: 'bomber', count: 2 }],
      },

      // Beat 3 (t = 5.6s): Iconic 540 Tires -> GOLDEN MINIGUN!
      {
        t: 5.6,
        kind: 'barrel',
        lane: 'left',
        hp: 540,
        weaponId: 'gold_minigun',
        style: 'tires',
        scaleMult: 1.0,
      },
      {
        t: 6.2,
        kind: 'wave',
        lane: 'right',
        mix: [{ type: 'runner', count: 13 }, { type: 'bomber', count: 2 }, { type: 'heavy', count: 1 }],
        spreadX: 1.7,
      },

      // Beat 4 (t = 8.5s): Golden Mid-Stage Spike (×3 FRENZY vs GIANT BULLETS!)
      {
        t: 8.5,
        kind: 'gatePair',
        left: { type: 'meme', buffId: 'frenzy_x3' },
        right: { type: 'meme', buffId: 'giant_bullets' },
      },
      {
        t: 9.1,
        kind: 'wave',
        lane: 'center',
        formation: 'grid',
        mix: [
          { type: 'runner', count: 17 },
          { type: 'fast', count: 5 },
          { type: 'bomber', count: 2 },
          { type: 'heavy', count: 2 },
        ],
      },

      // Beat 5 (t = 11.6s): Iconic 780 Tires -> FLAMETHROWER!
      {
        t: 11.6,
        kind: 'barrel',
        lane: 'right',
        hp: 780,
        weaponId: 'flamethrower',
        style: 'tires',
        scaleMult: 1.05,
      },
      {
        t: 12.2,
        kind: 'wave',
        lane: 'left',
        mix: [{ type: 'runner', count: 14 }, { type: 'heavy', count: 2 }, { type: 'bomber', count: 2 }],
        spreadX: 1.75,
      },

      // Beat 6 (t = 14.6s): Moving Dual Red Dilemma (÷2 vs -18)
      {
        t: 14.6,
        kind: 'gatePair',
        left: { type: 'mult', value: -2, shootable: true, moveAmp: 0.45, moveSpeed: 1.6 },
        right: { type: 'add', value: -18, shootable: true, step: 0.95, maxValue: 26 },
      },
      {
        t: 15.2,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [
          { type: 'runner', count: 20 },
          { type: 'fast', count: 6 },
          { type: 'bomber', count: 3 },
          { type: 'heavy', count: 2 },
        ],
      },

      // Beat 7 (t = 17.8s): High-Tier Tires -> PLASMA LASER!
      {
        t: 17.8,
        kind: 'barrel',
        lane: 'left',
        hp: 940,
        weaponId: 'plasma_laser',
        style: 'tires',
        scaleMult: 1.1,
      },
      {
        t: 18.4,
        kind: 'wave',
        lane: 'right',
        formation: 'line',
        mix: [{ type: 'heavy', count: 3 }, { type: 'runner', count: 14 }, { type: 'bomber', count: 2 }],
        spreadX: 1.8,
      },

      // Beat 8 (t = 21.0s): Stat Boost vs Squad Surge
      {
        t: 21.0,
        kind: 'gatePair',
        left: { type: 'stat', stat: 'fireRate', value: 0.24, shootable: false },
        right: { type: 'add', value: -14, shootable: true, step: 0.9, maxValue: 24 },
      },
      {
        t: 21.7,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [
          { type: 'runner', count: 22 },
          { type: 'fast', count: 6 },
          { type: 'bomber', count: 3 },
          { type: 'heavy', count: 2 },
        ],
      },

      // Beat 9 (t = 24.4s): Armored Squad Crate
      {
        t: 24.4,
        kind: 'barrel',
        lane: 'right',
        hp: 720,
        rewardType: 'squad',
        squadBonus: 10,
        style: 'crate',
        scaleMult: 1.1,
      },
      {
        t: 25.0,
        kind: 'wave',
        lane: 'left',
        mix: [{ type: 'runner', count: 18 }, { type: 'bomber', count: 3 }, { type: 'heavy', count: 2 }],
        spreadX: 1.75,
      },

      // Beat 10 (t = 27.6s): Golden Meme Gate #2 (BATTLE DRONE vs MINI-TANK!)
      {
        t: 27.6,
        kind: 'gatePair',
        left: { type: 'meme', buffId: 'battle_drone' },
        right: { type: 'meme', buffId: 'mini_tank' },
      },
      {
        t: 28.3,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [
          { type: 'runner', count: 22 },
          { type: 'fast', count: 6 },
          { type: 'bomber', count: 3 },
          { type: 'heavy', count: 3 },
        ],
      },

      // Beat 11 (t = 31.2s): Stat Upgrade + Swarm
      {
        t: 31.2,
        kind: 'gatePair',
        left: { type: 'stat', stat: 'damage', value: 0.25, shootable: false },
        right: { type: 'add', value: 12, shootable: true, step: 0.75, maxValue: 22 },
      },
      {
        t: 31.9,
        kind: 'wave',
        lane: 'center',
        mix: [{ type: 'runner', count: 20 }, { type: 'bomber', count: 3 }, { type: 'heavy', count: 2 }],
      },

      // Beat 12 (t = 34.2s): Pre-Boss Multiplier + Final Wedge (arrives ~38.4s)
      {
        t: 34.2,
        kind: 'gatePair',
        left: { type: 'mult', value: 2, shootable: false },
        right: { type: 'add', value: 16, shootable: true, step: 0.75, maxValue: 26 },
      },
      {
        t: 35.6,
        kind: 'wave',
        lane: 'center',
        formation: 'wedge',
        mix: [{ type: 'runner', count: 18 }, { type: 'bomber', count: 3 }, { type: 'heavy', count: 3 }],
      },
    ];
  }

  function buildLevel4Timeline() {
    // 41s @ 22.9 u/s: Shotgun (240) -> Gold Minigun (540) -> Dual Flame/Plasma -> Rocket Launcher (1150)!
    return [
      // Immediate opening
      {
        t: 0,
        kind: 'gatePair',
        z: -62,
        left: { type: 'add', value: 6, shootable: true, step: 0.95, maxValue: 16 },
        right: { type: 'add', value: -9, shootable: true, step: 2.35, maxValue: 20 },
      },
      {
        t: 0,
        kind: 'wave',
        lane: 'right',
        z: -100,
        enemyType: 'runner',
        count: 3,
        hp: 16,
        spreadX: 1.1,
      },
      {
        t: 0.6,
        kind: 'barrel',
        lane: 'right',
        z: -105,
        hp: 200,
        weaponId: 'shotgun',
        style: 'tires',
        scaleMult: 1.0,
        minAssumedSquad: 7,
        maxBreakSec: 1.6,
      },
      {
        t: 0.7,
        kind: 'wave',
        lane: 'left',
        hpMult: 1.05,
        mix: [{ type: 'runner', count: 5 }, { type: 'fast', count: 1 }],
        spreadX: 1.6,
      },

      // Beat 2 (t = 2.7s): -15 vs ×2
      {
        t: 2.7,
        kind: 'gatePair',
        left: { type: 'add', value: -15, shootable: true, step: 1.35, maxValue: 24 },
        right: { type: 'mult', value: 2, shootable: false },
      },
      {
        t: 3.3,
        kind: 'wave',
        lane: 'center',
        hpMult: 1.18,
        mix: [{ type: 'runner', count: 10 }, { type: 'bomber', count: 2 }],
      },

      // Beat 3 (t = 5.6s): Iconic 540 Tires -> GOLDEN MINIGUN!
      {
        t: 5.6,
        kind: 'barrel',
        lane: 'left',
        hp: 540,
        weaponId: 'gold_minigun',
        style: 'tires',
        scaleMult: 1.05,
      },
      {
        t: 6.2,
        kind: 'wave',
        lane: 'right',
        mix: [{ type: 'runner', count: 14 }, { type: 'bomber', count: 3 }, { type: 'heavy', count: 1 }],
        spreadX: 1.75,
      },

      // Beat 4 (t = 8.6s): Golden Meme Gate #1 (×3 FRENZY vs GIANT BULLETS)
      {
        t: 8.6,
        kind: 'gatePair',
        left: { type: 'meme', buffId: 'frenzy_x3' },
        right: { type: 'meme', buffId: 'giant_bullets' },
      },
      {
        t: 9.2,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [
          { type: 'runner', count: 19 },
          { type: 'fast', count: 6 },
          { type: 'bomber', count: 3 },
          { type: 'heavy', count: 2 },
        ],
      },

      // Beat 5 (t = 11.8s): Dual Weapon Barrel Dilemma (Flamethrower Left vs Plasma Laser Right!)
      {
        t: 11.8,
        kind: 'barrel',
        lane: 'left',
        hp: 780,
        weaponId: 'flamethrower',
        style: 'tires',
        scaleMult: 1.08,
      },
      {
        t: 11.8,
        kind: 'barrel',
        lane: 'right',
        hp: 860,
        weaponId: 'plasma_laser',
        style: 'tires',
        scaleMult: 1.08,
      },
      {
        t: 13.0,
        kind: 'wave',
        lane: 'center',
        formation: 'grid',
        mix: [{ type: 'runner', count: 20 }, { type: 'heavy', count: 3 }, { type: 'bomber', count: 2 }],
      },

      // Beat 6 (t = 15.2s): Moving Dilemma (-18 vs +СКОРОСТЬ)
      {
        t: 15.2,
        kind: 'gatePair',
        left: { type: 'add', value: -18, shootable: true, step: 0.95, maxValue: 26, moveAmp: 0.65, moveSpeed: 1.65 },
        right: { type: 'stat', stat: 'fireRate', value: 0.24, shootable: false },
      },
      {
        t: 15.9,
        kind: 'wave',
        lane: 'left',
        mix: [{ type: 'runner', count: 16 }, { type: 'fast', count: 6 }, { type: 'heavy', count: 2 }],
        spreadX: 1.75,
      },

      // Beat 7 (t = 18.6s): ULTIMATE TIRES BARREL -> ROCKET LAUNCHER!
      {
        t: 18.6,
        kind: 'barrel',
        lane: 'right',
        hp: 1150,
        weaponId: 'rocket_launcher',
        style: 'tires',
        scaleMult: 1.12,
      },
      {
        t: 19.2,
        kind: 'wave',
        lane: 'left',
        mix: [{ type: 'runner', count: 18 }, { type: 'bomber', count: 4 }, { type: 'heavy', count: 2 }],
        spreadX: 1.8,
      },

      // Beat 8 (t = 21.8s): Red ÷2 Shootable Flip vs +УРОН
      {
        t: 21.8,
        kind: 'gatePair',
        left: { type: 'mult', value: -2, shootable: true },
        right: { type: 'stat', stat: 'damage', value: 0.26, shootable: false },
      },
      {
        t: 22.5,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [
          { type: 'runner', count: 24 },
          { type: 'fast', count: 6 },
          { type: 'bomber', count: 4 },
          { type: 'heavy', count: 3 },
        ],
      },

      // Beat 9 (t = 25.2s): Armored Squad Crate
      {
        t: 25.2,
        kind: 'barrel',
        lane: 'left',
        hp: 820,
        rewardType: 'squad',
        squadBonus: 12,
        style: 'crate',
        scaleMult: 1.1,
      },
      {
        t: 25.8,
        kind: 'wave',
        lane: 'right',
        mix: [{ type: 'runner', count: 20 }, { type: 'bomber', count: 3 }, { type: 'heavy', count: 3 }],
        spreadX: 1.8,
      },

      // Beat 10 (t = 28.6s): Golden Meme Gate #2 (BATTLE DRONE vs MINI-TANK!)
      {
        t: 28.6,
        kind: 'gatePair',
        left: { type: 'meme', buffId: 'battle_drone' },
        right: { type: 'meme', buffId: 'mini_tank' },
      },
      {
        t: 29.3,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [
          { type: 'runner', count: 24 },
          { type: 'fast', count: 6 },
          { type: 'bomber', count: 4 },
          { type: 'heavy', count: 3 },
        ],
      },

      // Beat 11 (t = 32.0s): Moving Red -16 vs +СКОРОСТЬ
      {
        t: 32.0,
        kind: 'gatePair',
        left: { type: 'add', value: -16, shootable: true, step: 0.85, maxValue: 26, moveAmp: 0.55, moveSpeed: 1.7 },
        right: { type: 'stat', stat: 'fireRate', value: 0.22, shootable: false },
      },
      {
        t: 32.7,
        kind: 'wave',
        lane: 'center',
        mix: [{ type: 'runner', count: 22 }, { type: 'bomber', count: 3 }, { type: 'heavy', count: 3 }],
      },

      // Beat 12 (t = 35.2s): Final Pre-Boss Multiplier + Wedge (arrives ~39.3s)
      {
        t: 35.2,
        kind: 'gatePair',
        left: { type: 'mult', value: 2, shootable: false },
        right: { type: 'add', value: 18, shootable: true, step: 0.75, maxValue: 28 },
      },
      {
        t: 36.6,
        kind: 'wave',
        lane: 'center',
        formation: 'wedge',
        mix: [{ type: 'runner', count: 20 }, { type: 'bomber', count: 4 }, { type: 'heavy', count: 3 }],
      },
    ];
  }

  function buildLevel5Timeline() {
    // 42s @ 23.7 u/s: Grand Finale Gauntlet! Full Arsenal + Nonstop Swarms -> Cyber Dragon MK-3!
    return [
      // Immediate opening
      {
        t: 0,
        kind: 'gatePair',
        z: -64,
        left: { type: 'add', value: 7, shootable: true, step: 1.0, maxValue: 18 },
        right: { type: 'add', value: -8, shootable: true, step: 2.45, maxValue: 22 },
      },
      {
        t: 0,
        kind: 'wave',
        lane: 'right',
        z: -102,
        enemyType: 'runner',
        count: 3,
        hp: 16,
        spreadX: 1.1,
      },
      {
        t: 0.8,
        kind: 'barrel',
        lane: 'right',
        z: -105,
        hp: 200,
        weaponId: 'shotgun',
        style: 'tires',
        scaleMult: 1.0,
        minAssumedSquad: 7,
        maxBreakSec: 1.6,
      },
      {
        t: 0.7,
        kind: 'wave',
        lane: 'left',
        hpMult: 1.05,
        mix: [{ type: 'runner', count: 5 }, { type: 'fast', count: 2 }],
        spreadX: 1.6,
      },

      // Beat 2 (t = 2.7s): -16 vs ×2
      {
        t: 2.7,
        kind: 'gatePair',
        left: { type: 'add', value: -16, shootable: true, step: 1.35, maxValue: 24 },
        right: { type: 'mult', value: 2, shootable: false },
      },
      {
        t: 3.3,
        kind: 'wave',
        lane: 'left',
        hpMult: 1.35,
        mix: [{ type: 'runner', count: 11 }, { type: 'bomber', count: 2 }],
        spreadX: 1.7,
      },

      // Beat 3 (t = 5.6s): Iconic 540 Tires -> GOLDEN MINIGUN!
      {
        t: 5.6,
        kind: 'barrel',
        lane: 'left',
        hp: 540,
        weaponId: 'gold_minigun',
        style: 'tires',
        scaleMult: 1.05,
      },
      {
        t: 6.2,
        kind: 'wave',
        lane: 'right',
        mix: [{ type: 'runner', count: 16 }, { type: 'bomber', count: 3 }, { type: 'heavy', count: 2 }],
        spreadX: 1.75,
      },

      // Beat 4 (t = 8.6s): Golden Mid-Stage Spike (×3 FRENZY vs GIANT BULLETS)
      {
        t: 8.6,
        kind: 'gatePair',
        left: { type: 'meme', buffId: 'frenzy_x3' },
        right: { type: 'meme', buffId: 'giant_bullets' },
      },
      {
        t: 9.2,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [
          { type: 'runner', count: 22 },
          { type: 'fast', count: 6 },
          { type: 'bomber', count: 3 },
          { type: 'heavy', count: 3 },
        ],
      },

      // Beat 5 (t = 11.7s): Iconic 780 Tires -> FLAMETHROWER!
      {
        t: 11.7,
        kind: 'barrel',
        lane: 'right',
        hp: 780,
        weaponId: 'flamethrower',
        style: 'tires',
        scaleMult: 1.1,
      },
      {
        t: 12.3,
        kind: 'wave',
        lane: 'left',
        mix: [{ type: 'runner', count: 18 }, { type: 'heavy', count: 3 }, { type: 'bomber', count: 2 }],
        spreadX: 1.8,
      },

      // Beat 6 (t = 14.8s): Moving Dual Red Dilemma (÷2 vs -20)
      {
        t: 14.8,
        kind: 'gatePair',
        left: { type: 'mult', value: -2, shootable: true, moveAmp: 0.55, moveSpeed: 1.75 },
        right: { type: 'add', value: -20, shootable: true, step: 0.95, maxValue: 28 },
      },
      {
        t: 15.4,
        kind: 'wave',
        lane: 'center',
        formation: 'grid',
        mix: [
          { type: 'runner', count: 24 },
          { type: 'fast', count: 6 },
          { type: 'bomber', count: 4 },
          { type: 'heavy', count: 3 },
        ],
      },

      // Beat 7 (t = 18.0s): Plasma Laser Tires!
      {
        t: 18.0,
        kind: 'barrel',
        lane: 'left',
        hp: 1050,
        weaponId: 'plasma_laser',
        style: 'tires',
        scaleMult: 1.15,
      },
      {
        t: 18.6,
        kind: 'wave',
        lane: 'right',
        mix: [{ type: 'runner', count: 20 }, { type: 'heavy', count: 3 }, { type: 'bomber', count: 3 }],
        spreadX: 1.8,
      },

      // Beat 8 (t = 21.4s): Stat Overdrive vs Squad Push
      {
        t: 21.4,
        kind: 'gatePair',
        left: { type: 'stat', stat: 'damage', value: 0.28, shootable: false },
        right: { type: 'stat', stat: 'fireRate', value: 0.26, shootable: false },
      },
      {
        t: 22.1,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [
          { type: 'runner', count: 26 },
          { type: 'fast', count: 6 },
          { type: 'bomber', count: 4 },
          { type: 'heavy', count: 3 },
        ],
      },

      // Beat 9 (t = 24.8s): LEGENDARY ROCKET LAUNCHER TIRES!
      {
        t: 24.8,
        kind: 'barrel',
        lane: 'right',
        hp: 1350,
        weaponId: 'rocket_launcher',
        style: 'tires',
        scaleMult: 1.18,
      },
      {
        t: 25.4,
        kind: 'wave',
        lane: 'left',
        mix: [{ type: 'runner', count: 20 }, { type: 'bomber', count: 4 }, { type: 'heavy', count: 3 }],
        spreadX: 1.85,
      },

      // Beat 10 (t = 28.4s): Golden Meme Gate #2 (BATTLE DRONE vs MINI-TANK!)
      {
        t: 28.4,
        kind: 'gatePair',
        left: { type: 'meme', buffId: 'battle_drone' },
        right: { type: 'meme', buffId: 'mini_tank' },
      },
      {
        t: 29.1,
        kind: 'wave',
        lane: 'center',
        formation: 'cluster',
        mix: [
          { type: 'runner', count: 26 },
          { type: 'fast', count: 6 },
          { type: 'bomber', count: 4 },
          { type: 'heavy', count: 4 },
        ],
      },

      // Beat 11 (t = 32.0s): Armored Squad Supply Crate
      {
        t: 32.0,
        kind: 'barrel',
        lane: 'left',
        hp: 920,
        rewardType: 'squad',
        squadBonus: 12,
        style: 'crate',
        scaleMult: 1.15,
      },
      {
        t: 32.7,
        kind: 'wave',
        lane: 'right',
        mix: [{ type: 'runner', count: 20 }, { type: 'bomber', count: 4 }, { type: 'heavy', count: 3 }],
        spreadX: 1.85,
      },

      // Beat 12 (t = 36.2s): Final Pre-Boss Overdrive (arrives ~40.2s)
      {
        t: 36.2,
        kind: 'gatePair',
        left: { type: 'mult', value: 2, shootable: false },
        right: { type: 'add', value: 20, shootable: true, step: 0.75, maxValue: 30 },
      },
      {
        t: 37.6,
        kind: 'wave',
        lane: 'center',
        formation: 'wedge',
        mix: [{ type: 'runner', count: 22 }, { type: 'bomber', count: 4 }, { type: 'heavy', count: 4 }],
      },
    ];
  }

  // ---------------------------------------------------------------------------
  // Infinite Escalating Endless Mode (36s Blistering Cycles @ 2.5–3.0s Cadence!)
  // ---------------------------------------------------------------------------
  function buildEndlessWaveTimeline(waveNum) {
    const w = Math.max(1, Math.floor(waveNum));
    const isOpeningWave = w === 1;
    const hpMult = Number((1.0 + (w - 1) * 0.34).toFixed(2));
    const barrelScale = Number((1.0 + (w - 1) * 0.26).toFixed(2));
    const moveAmp = w >= 2 ? Math.min(0.95, 0.45 + (w - 2) * 0.14) : 0;
    const moveSpeed = Math.min(2.3, 1.45 + (w - 1) * 0.15);

    const eventsList = [];
    const flipSide = w % 2 === 0;
    const sideA = flipSide ? 'right' : 'left';
    const sideB = flipSide ? 'left' : 'right';

    const startWeaponIdx = Math.min(3, w);
    const weaponA = ICONIC_WEAPON_LADDER[Math.min(ICONIC_WEAPON_LADDER.length - 1, startWeaponIdx)];
    const weaponB = ICONIC_WEAPON_LADDER[Math.min(ICONIC_WEAPON_LADDER.length - 1, startWeaponIdx + 1)];
    const weaponC = ICONIC_WEAPON_LADDER[Math.min(ICONIC_WEAPON_LADDER.length - 1, startWeaponIdx + 2)];

    const memeA = w % 2 === 1 ? 'frenzy_x3' : 'giant_bullets';
    const memeB = w % 2 === 1 ? 'battle_drone' : 'mini_tank';
    const memeC = w % 2 === 1 ? 'mini_tank' : 'battle_drone';

    // === IMMEDIATE OPENING (t = 0) ===
    if (isOpeningWave) {
      eventsList.push(
        {
          t: 0,
          kind: 'gatePair',
          z: -56,
          left: { type: 'add', value: 4, shootable: true, step: 0.95, maxValue: 12 },
          right: { type: 'add', value: -8, shootable: true, step: 2.1, maxValue: 18 },
        },
        {
          t: 0,
          kind: 'wave',
          lane: 'right',
          z: -94,
          enemyType: 'runner',
          count: 2,
          hp: 14,
          spreadX: 0.9,
        },
        {
          t: 0,
          kind: 'barrel',
          lane: 'right',
          z: -104,
          hp: 140,
          weaponId: 'smg',
          style: 'tires',
          scaleMult: 1.0,
          minAssumedSquad: 5,
          maxBreakSec: 1.75,
        },
        {
          t: 0.7,
          kind: 'wave',
          lane: 'left',
          enemyType: 'runner',
          count: 4,
          hp: 18,
          spreadX: 1.5,
        }
      );
    } else {
      eventsList.push(
        {
          t: 0,
          kind: 'popup',
          text: `ВОЛНА ${w}!`,
          color: '#C6FF2E',
          scale: 1.35,
          y: 3.8,
          z: -14,
        },
        {
          t: 0,
          kind: 'gatePair',
          z: -62,
          left: { type: 'add', value: -(12 + Math.min(12, w * 2)), shootable: true, step: 1.05, maxValue: 24 },
          right: { type: 'stat', stat: w % 2 === 0 ? 'damage' : 'fireRate', value: 0.22, shootable: false },
        },
        {
          t: 0,
          kind: 'wave',
          lane: sideA,
          z: -94,
          hpMult,
          mix: [
            { type: 'runner', count: Math.min(18, 9 + w * 2) },
            { type: 'fast', count: Math.min(6, 2 + w) },
            { type: 'bomber', count: Math.min(3, 1 + Math.floor(w / 2)) },
          ],
          spreadX: 1.75,
        },
        {
          t: 0.3,
          kind: 'barrel',
          lane: sideB,
          z: -104,
          hp: 540,
          weaponId: weaponA,
          style: 'tires',
          scaleMult: barrelScale,
        }
      );
    }

    // === BEAT 2 (t = 2.7s): Classic Fake-Ad Dilemma (-N vs ×2) ===
    const negVal2 = -(12 + Math.min(10, (w - 1) * 2));
    eventsList.push(
      {
        t: 2.7,
        kind: 'gatePair',
        left: { type: 'add', value: negVal2, shootable: true, step: 1.4, maxValue: 22, moveAmp: moveAmp * 0.6, moveSpeed },
        right: { type: 'mult', value: 2, shootable: false },
      },
      {
        t: 3.3,
        kind: 'wave',
        lane: 'center',
        hpMult,
        formation: 'cluster',
        mix: [
          { type: 'runner', count: Math.min(20, 10 + w * 2) },
          { type: 'fast', count: Math.min(5, 1 + w) },
          { type: 'bomber', count: Math.min(3, 1 + Math.floor(w / 2)) },
          ...(w >= 2 ? [{ type: 'heavy', count: Math.min(3, w - 1) }] : []),
        ],
      }
    );

    // === BEAT 3 (t = 5.6s): Iconic 271/540 Weapon Barrel #2 ===
    eventsList.push(
      {
        t: 5.6,
        kind: 'barrel',
        lane: sideA,
        hp: isOpeningWave ? 271 : 540,
        weaponId: weaponB,
        style: 'tires',
        scaleMult: isOpeningWave ? 1.0 : barrelScale,
      },
      {
        t: 6.2,
        kind: 'wave',
        lane: sideB,
        hpMult,
        mix: [
          { type: 'runner', count: Math.min(18, 10 + w * 2) },
          { type: 'fast', count: Math.min(6, 2 + w) },
          { type: 'heavy', count: Math.min(3, Math.max(1, Math.floor(w * 0.8))) },
        ],
        spreadX: 1.7,
      }
    );

    // === BEAT 4 (t = 8.5s): Shootable Red vs Stat ===
    eventsList.push(
      {
        t: 8.5,
        kind: 'gatePair',
        left: { type: 'add', value: -(14 + Math.min(10, w * 2)), shootable: true, step: 1.05, maxValue: 24, moveAmp, moveSpeed },
        right: { type: 'stat', stat: w % 2 === 1 ? 'fireRate' : 'damage', value: 0.22, shootable: false },
      },
      {
        t: 9.1,
        kind: 'wave',
        lane: 'center',
        hpMult,
        formation: w % 2 === 0 ? 'grid' : 'cluster',
        mix: [
          { type: 'runner', count: Math.min(22, 13 + w * 2) },
          { type: 'bomber', count: Math.min(4, 2 + Math.floor(w / 2)) },
          { type: 'heavy', count: Math.min(4, 1 + Math.floor(w / 2)) },
        ],
      }
    );

    // === BEAT 5 (t = 11.4s): GOLDEN MEME GATE #1 (Mid-Stage Timed Burst!) ===
    eventsList.push(
      {
        t: 11.4,
        kind: 'gatePair',
        left: { type: 'meme', buffId: memeA },
        right: { type: 'mult', value: 2, shootable: false },
      },
      {
        t: 12.1,
        kind: 'wave',
        lane: sideA,
        hpMult,
        mix: [
          { type: 'runner', count: Math.min(20, 12 + w * 2) },
          { type: 'fast', count: Math.min(7, 3 + w) },
          { type: 'bomber', count: 2 },
        ],
        spreadX: 1.75,
      }
    );

    // === BEAT 6 (t = 14.4s): Iconic 780 Weapon Barrel #3 ===
    eventsList.push(
      {
        t: 14.4,
        kind: 'barrel',
        lane: sideB,
        hp: 780,
        weaponId: weaponC,
        style: 'tires',
        scaleMult: isOpeningWave ? 1.0 : barrelScale,
      },
      {
        t: 15.0,
        kind: 'wave',
        lane: sideA,
        hpMult,
        mix: [
          { type: 'runner', count: Math.min(20, 12 + w * 2) },
          { type: 'heavy', count: Math.min(4, 1 + Math.floor(w * 0.8)) },
          { type: 'bomber', count: 2 },
        ],
        spreadX: 1.75,
      }
    );

    // === BEAT 7 (t = 17.4s): Dual Red High-Stakes Dilemma ===
    eventsList.push(
      {
        t: 17.4,
        kind: 'gatePair',
        left: { type: 'mult', value: -2, shootable: true, moveAmp: moveAmp * 0.7, moveSpeed },
        right: { type: 'add', value: -(14 + Math.min(12, w * 2)), shootable: true, step: 0.85, maxValue: 26 },
      },
      {
        t: 18.0,
        kind: 'wave',
        lane: 'center',
        hpMult,
        formation: 'cluster',
        mix: [
          { type: 'runner', count: Math.min(26, 17 + w * 2) },
          { type: 'fast', count: Math.min(7, 4 + w) },
          { type: 'bomber', count: Math.min(4, 2 + Math.floor(w / 2)) },
          { type: 'heavy', count: Math.min(4, 1 + Math.floor(w * 0.8)) },
        ],
      }
    );

    // === BEAT 8 (t = 20.4s): Squad / Stat Surge ===
    eventsList.push(
      {
        t: 20.4,
        kind: 'gatePair',
        left: { type: 'stat', stat: 'damage', value: 0.22, shootable: false },
        right: { type: 'add', value: 10, shootable: true, step: 0.7, maxValue: 22 },
      },
      {
        t: 21.0,
        kind: 'wave',
        lane: sideB,
        hpMult,
        mix: [
          { type: 'runner', count: Math.min(22, 14 + w * 2) },
          { type: 'fast', count: Math.min(6, 3 + w) },
          { type: 'bomber', count: 3 },
        ],
        spreadX: 1.75,
      }
    );

    // === BEAT 9 (t = 23.4s): Armored Supply Crate (+10 Soldiers) ===
    eventsList.push(
      {
        t: 23.4,
        kind: 'barrel',
        lane: sideA,
        hp: 620,
        rewardType: 'squad',
        squadBonus: 10,
        style: 'crate',
        scaleMult: barrelScale,
      },
      {
        t: 24.0,
        kind: 'wave',
        lane: sideB,
        hpMult,
        mix: [
          { type: 'runner', count: Math.min(22, 14 + w * 2) },
          { type: 'heavy', count: Math.min(4, 1 + Math.floor(w * 0.8)) },
          { type: 'bomber', count: 3 },
        ],
        spreadX: 1.75,
      }
    );

    // === BEAT 10 (t = 26.4s): GOLDEN MEME GATE #2 (Permanent Companions!) ===
    eventsList.push(
      {
        t: 26.4,
        kind: 'gatePair',
        left: { type: 'meme', buffId: memeB },
        right: { type: 'meme', buffId: memeC },
      },
      {
        t: 27.1,
        kind: 'wave',
        lane: 'center',
        hpMult,
        formation: 'cluster',
        mix: [
          { type: 'runner', count: Math.min(24, 16 + w * 2) },
          { type: 'fast', count: Math.min(6, 3 + w) },
          { type: 'bomber', count: 3 },
          { type: 'heavy', count: Math.min(4, 1 + Math.floor(w * 0.8)) },
        ],
      }
    );

    // === BEAT 11 (t = 29.8s): Pre-Boss Boost + Final Swarm (clears cleanly before Boss at 36s!) ===
    eventsList.push(
      {
        t: 29.8,
        kind: 'gatePair',
        left: { type: 'stat', stat: 'damage', value: 0.22, shootable: false },
        right: { type: 'add', value: 12, shootable: true, step: 0.7, maxValue: 24 },
      },
      {
        t: 30.5,
        kind: 'wave',
        lane: 'center',
        hpMult,
        formation: 'wedge',
        mix: [
          { type: 'runner', count: Math.min(22, 14 + w * 2) },
          { type: 'bomber', count: Math.min(4, 2 + Math.floor(w / 2)) },
          { type: 'heavy', count: Math.min(4, 1 + Math.floor(w * 0.8)) },
        ],
      },
      {
        t: 32.2,
        kind: 'wave',
        lane: 'center',
        hpMult,
        formation: 'cluster',
        mix: [
          { type: 'runner', count: Math.min(18, 12 + w) },
          { type: 'bomber', count: 2 },
        ],
      }
    );

    return eventsList;
  }

  function buildTimelineForLevel(levelNum, isEndless) {
    if (isEndless) {
      return buildEndlessWaveTimeline(levelNum);
    }
    const lvl = Math.max(1, Math.floor(levelNum));
    if (lvl === 1) return buildLevel1Timeline();
    if (lvl === 2) return buildLevel2Timeline();
    if (lvl === 3) return buildLevel3Timeline();
    if (lvl === 4) return buildLevel4Timeline();
    if (lvl === 5) return buildLevel5Timeline();
    return buildEndlessWaveTimeline(lvl);
  }

  function flushDueEvents() {
    while (cursor < timeline.length && timeline[cursor].t <= elapsed) {
      execEvent(timeline[cursor]);
      cursor++;
    }
  }

  function spawnStageBoss() {
    if (bossSpawned) return null;
    bossSpawned = true;
    bossDefeated = false;

    if (state) {
      state.progress = 1;
    }

    const isEndless = state?.mode === 'endless';
    const bossLevel = isEndless ? endlessWave : currentLevel;
    const bossMeta = isEndless ? getLevelMeta(endlessWave) : currentMeta;
    const hp = computeBalancedBossHp(bossMeta, state, weaponsCfg, buffsCfg, bossTypesCfg, isEndless);

    if (boss && typeof boss.spawnBoss === 'function') {
      return boss.spawnBoss(bossLevel, { hp });
    }
    return null;
  }

  function startEndlessCycle(waveNum, clearExisting) {
    endlessWave = Math.max(1, Math.floor(waveNum));
    currentLevel = endlessWave;
    const baseSpd = Math.min(26.5, (bridgeCfg.baseSpeed || 20.5) + (endlessWave - 1) * 0.75);
    currentMeta = {
      ...getLevelMeta(endlessWave),
      duration: 36,
      speed: baseSpd,
    };
    totalDuration = currentMeta.duration;
    elapsed = 0;
    cursor = 0;
    bossSpawned = false;
    bossDefeated = false;
    endlessTransitionTimer = 0;
    started = true;

    if (clearExisting) {
      gates?.reset?.();
      barrels?.reset?.();
      enemies?.reset?.();
      boss?.reset?.();
    }

    if (state) {
      state.level = endlessWave;
      state.progress = 0;
      state.baseSpeed = currentMeta.speed;
      state.speed = currentMeta.speed;
      if (clearExisting) {
        state.bossActive = false;
      }
    }

    timeline = buildTimelineForLevel(endlessWave, true).sort((a, b) => a.t - b.t);
    flushDueEvents();
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------
  function startLevel(levelNum = 1) {
    const lvl = Math.max(1, Math.floor(Number(levelNum) || state?.level || 1));

    if (state?.mode === 'endless') {
      startEndlessCycle(lvl, true);
      return getLevelInfo();
    }

    currentLevel = lvl;
    currentMeta = getLevelMeta(lvl);
    totalDuration = currentMeta.duration;
    elapsed = 0;
    cursor = 0;
    bossSpawned = false;
    bossDefeated = false;
    endlessWave = lvl;
    endlessTransitionTimer = 0;
    started = true;

    gates?.reset?.();
    barrels?.reset?.();
    enemies?.reset?.();
    boss?.reset?.();

    if (state) {
      state.level = currentLevel;
      state.progress = 0;
      state.baseSpeed = currentMeta.speed;
      state.speed = currentMeta.speed;
      state.bossActive = false;
    }

    timeline = buildTimelineForLevel(currentLevel, false).sort((a, b) => a.t - b.t);
    flushDueEvents();
    return getLevelInfo();
  }

  function update(dt) {
    if (disposed || !started) return;
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (state && state.phase !== undefined && state.phase !== 'playing') return;

    const stepDt = Math.min(dt, 0.1);

    if (bossSpawned) {
      if (state?.mode === 'endless') {
        const activeBossNow = boss?.getActive?.();
        if (!bossDefeated && !activeBossNow && !state.bossActive) {
          bossDefeated = true;
          endlessTransitionTimer = Math.max(endlessTransitionTimer, 0.5);
        }
        if (bossDefeated) {
          endlessTransitionTimer -= stepDt;
          if (endlessTransitionTimer <= 0 && !boss?.getActive?.() && !state.bossActive) {
            startEndlessCycle(endlessWave + 1, false);
          }
        }
      }
      return;
    }

    elapsed += stepDt;

    if (state) {
      state.progress = clamp(elapsed / Math.max(1, totalDuration), 0, 1);
    }

    flushDueEvents();

    if (elapsed >= totalDuration) {
      spawnStageBoss();
    }
  }

  function reset() {
    elapsed = 0;
    cursor = 0;
    timeline = [];
    bossSpawned = false;
    bossDefeated = false;
    endlessWave = 1;
    endlessTransitionTimer = 0;
    started = false;
    currentLevel = 1;
    currentMeta = getLevelMeta(1);
    totalDuration = currentMeta.duration;

    if (state) {
      state.progress = 0;
      state.bossActive = false;
    }
  }

  function getTotalDuration() {
    return totalDuration;
  }

  function getBaseSpeed() {
    return currentMeta.speed;
  }

  function triggerBossNow() {
    const targetLevel = Math.max(1, Math.floor(state?.level || currentLevel || 1));
    currentLevel = targetLevel;
    endlessWave = targetLevel;
    currentMeta = getLevelMeta(currentLevel);
    totalDuration = state?.mode === 'endless' ? 36 : currentMeta.duration;
    started = true;
    elapsed = totalDuration;
    cursor = timeline.length;
    bossSpawned = false;
    return spawnStageBoss();
  }

  function getLevelInfo() {
    return {
      level: currentLevel,
      name: currentMeta.name,
      duration: totalDuration,
      speed: currentMeta.speed,
      elapsed,
      progress: clamp(elapsed / Math.max(1, totalDuration), 0, 1),
      bossSpawned,
      isEndless: state?.mode === 'endless',
      endlessWave,
    };
  }

  function getEndlessWave() {
    return endlessWave;
  }

  function dispose() {
    disposed = true;
    if (typeof unsubBossKill === 'function') {
      unsubBossKill();
    }
    reset();
  }

  return {
    startLevel,
    update,
    reset,
    getTotalDuration,
    getBaseSpeed,
    triggerBossNow,
    getLevelInfo,
    getEndlessWave,
    dispose,
  };
}

export default createLevels;
