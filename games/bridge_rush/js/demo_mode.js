// Bridge Rush — Demo Autopilot (?demo=1) & Fake-Ad Comedy Bot (?adbot=1)
// Owns ONLY js/demo_mode.js. Zero external imports; safely duck-types all entity pools.

const DEFAULT_CLAMP_X = 4.0;
const DEFAULT_SPEED = 15.5;
const DEFAULT_LANE_X = [-2.4, 2.4];

const FALLBACK_WEAPONS = {
  pistol: { tier: 1, damage: 10, fireRate: 3.5, pellets: 1 },
  smg: { tier: 2, damage: 9, fireRate: 7.0, pellets: 1 },
  shotgun: { tier: 3, damage: 11, fireRate: 2.2, pellets: 5 },
  gold_minigun: { tier: 4, damage: 12, fireRate: 13.0, pellets: 1 },
  flamethrower: { tier: 5, damage: 8, fireRate: 14.0, pellets: 2 },
  plasma_laser: { tier: 6, damage: 26, fireRate: 5.5, pellets: 1 },
  rocket_launcher: { tier: 7, damage: 55, fireRate: 1.8, pellets: 1 },
};

const SAMPLE_COUNT = 25;

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return 0;
  return v < min ? min : v > max ? max : v;
}

function isTruthyParam(val) {
  if (val === null || val === undefined) return false;
  const s = String(val).trim().toLowerCase();
  if (s === '') return true; // e.g. ?demo
  return !['0', 'false', 'off', 'no', 'null', 'none'].includes(s);
}

function normalizeModeValue(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'boolean') return val ? 'demo' : 'off';
  if (typeof val !== 'string') return null;
  const s = val.trim().toLowerCase();
  if (s === 'demo' || s === 'pro' || s === 'showcase' || s === '1' || s === 'true') return 'demo';
  if (s === 'adbot' || s === 'ad' || s === 'bot' || s === 'fakead' || s === 'dumb') return 'adbot';
  if (s === 'off' || s === 'none' || s === 'manual' || s === '0' || s === 'false') return 'off';
  if (s === 'auto' || s === 'reset') return null;
  return null;
}

function parseUrlMode(searchOverride) {
  let search = '';
  if (typeof searchOverride === 'string') {
    search = searchOverride;
  } else if (typeof window !== 'undefined' && window.location && typeof window.location.search === 'string') {
    search = window.location.search;
  }
  if (!search) return null;

  let params;
  try {
    params = new URLSearchParams(search);
  } catch {
    return null;
  }

  const adbotRaw = params.get('adbot');
  const demoRaw = params.get('demo');
  const modeRaw = params.get('mode');

  if (adbotRaw !== null && isTruthyParam(adbotRaw)) {
    return 'adbot';
  }
  if (demoRaw !== null) {
    const lower = String(demoRaw).trim().toLowerCase();
    if (lower === 'adbot' || lower === 'fakead' || lower === 'bot') return 'adbot';
    if (isTruthyParam(demoRaw)) return 'demo';
  }
  if (modeRaw !== null) {
    const normalized = normalizeModeValue(modeRaw);
    if (normalized === 'demo' || normalized === 'adbot') return normalized;
  }
  return null;
}

function getEntityX(e) {
  if (!e || typeof e !== 'object') return 0;
  if (Number.isFinite(e.x)) return e.x;
  if (Number.isFinite(e.posX)) return e.posX;
  if (e.position && Number.isFinite(e.position.x)) return e.position.x;
  if (e.mesh?.position && Number.isFinite(e.mesh.position.x)) return e.mesh.position.x;
  if (e.group?.position && Number.isFinite(e.group.position.x)) return e.group.position.x;
  if (Number.isFinite(e.laneX)) return e.laneX;
  if (Number.isFinite(e.centerX)) return e.centerX;
  return 0;
}

function getEntityZ(e) {
  if (!e || typeof e !== 'object') return 0;
  if (Number.isFinite(e.z)) return e.z;
  if (Number.isFinite(e.posZ)) return e.posZ;
  if (e.position && Number.isFinite(e.position.z)) return e.position.z;
  if (e.mesh?.position && Number.isFinite(e.mesh.position.z)) return e.mesh.position.z;
  if (e.group?.position && Number.isFinite(e.group.position.z)) return e.group.position.z;
  return 0;
}

function isEntityAlive(e) {
  if (!e || typeof e !== 'object') return false;
  if (e.active === false || e.alive === false) return false;
  if (e.triggered === true || e.consumed === true || e.collided === true) return false;
  if (e.broken === true || e.destroyed === true || e.dead === true) return false;
  return true;
}

function safeCallList(pool, methodName = 'getActive') {
  if (!pool) return [];
  try {
    const res = typeof pool[methodName] === 'function' ? pool[methodName]() : pool;
    if (Array.isArray(res)) return res;
    if (res && typeof res === 'object') return [res];
  } catch {
    // Defensive: ignore malformed pool implementations
  }
  return [];
}

function getWeaponInfo(weaponId, config) {
  const table = config?.WEAPONS || FALLBACK_WEAPONS;
  return table[weaponId] || FALLBACK_WEAPONS[weaponId] || FALLBACK_WEAPONS.pistol;
}

function estimateCombatStats(state, config) {
  const squadCount = Math.max(1, Number.isFinite(state?.squadCount) ? state.squadCount : 1);
  const weapon = getWeaponInfo(state?.weaponId || 'pistol', config);
  const damage = Number.isFinite(weapon.damage) ? weapon.damage : 10;
  const fireRate = Number.isFinite(weapon.fireRate) ? weapon.fireRate : 3.5;
  const pellets = Number.isFinite(weapon.pellets) ? weapon.pellets : 1;
  const tier = Number.isFinite(weapon.tier) ? weapon.tier : 1;

  const damageMult = Number.isFinite(state?.damageMult) ? Math.max(0.1, state.damageMult) : 1;
  const fireRateMult = Number.isFinite(state?.fireRateMult) ? Math.max(0.1, state.fireRateMult) : 1;
  const frenzyMult = (state?.frenzyTimer || 0) > 0 ? 2.2 : 1;
  const giantMult = (state?.giantBulletsTimer || 0) > 0 ? 1.5 : 1;

  // Slightly conservative hit-efficiency factor to account for spread and movement
  const squadDps =
    damage * pellets * fireRate * damageMult * fireRateMult * frenzyMult * giantMult * squadCount * 0.82;
  const companionDps = (state?.hasTank ? 63 : 0) + (state?.hasDrone ? 84 : 0);
  const totalDps = squadDps + companionDps;

  // Estimated gate counter increments per second when aimed squarely at a shootable gate.
  // Calibrated to gates.js hitGate(): gain = gate._step (1.5) * clamp(dmg / 10, 0.7, 2.5) per bullet hit.
  const perBulletDmg = damage * damageMult * giantMult * (frenzyMult > 1 ? 1.35 : 1);
  const dmgNorm = clamp(perBulletDmg / 10, 0.7, 2.5);
  const effectiveShooters = Math.min(squadCount, 24);
  const gateFlipRate = Math.max(
    3.5,
    effectiveShooters * fireRate * Math.min(pellets, 4) * fireRateMult * frenzyMult * (1.38 * dmgNorm)
  );

  return {
    squadCount,
    weaponTier: tier,
    dps: totalDps,
    gateFlipRate,
  };
}

function normalizeGate(g) {
  if (!isEntityAlive(g)) return null;
  const x = getEntityX(g);
  const z = getEntityZ(g);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;

  const rawType = String(g.type || g.kind || 'add').toLowerCase();
  const rawLabel = String(g.label || g.text || g.title || '');
  const numericVal = Number.isFinite(g.value)
    ? g.value
    : Number.isFinite(g.amount)
      ? g.amount
      : Number.isFinite(g.delta)
        ? g.delta
        : Number.isFinite(g.factor)
          ? g.factor
          : 0;

  let kind = rawType;
  let value = numericVal;
  let isDivide = false;

  if (
    rawType === 'div' ||
    rawType === 'divide' ||
    g.op === 'div' ||
    g.op === '/' ||
    g.isDivide === true ||
    rawLabel.includes('÷') ||
    rawLabel.includes('/')
  ) {
    kind = 'mult';
    isDivide = true;
    value = numericVal > 1 ? 1 / numericVal : numericVal < 0 ? 1 / Math.abs(numericVal) : 0.5;
  } else if (rawType === 'mult' || rawType === 'multiply') {
    kind = 'mult';
    if (numericVal < 0) {
      isDivide = true;
      value = 1 / Math.max(2, Math.abs(numericVal));
    } else if (numericVal > 0 && numericVal < 1) {
      isDivide = true;
      value = numericVal;
    } else {
      value = numericVal >= 1 ? numericVal : 2;
    }
  } else if (rawType === 'sub' || rawType === 'subtract') {
    kind = 'add';
    value = -Math.abs(numericVal);
  } else if (rawType === 'meme' || rawType === 'buff' || rawType === 'special' || g.buffId || g.memeId) {
    kind = 'meme';
  } else if (rawType === 'stat' || rawType === 'upgrade') {
    kind = 'stat';
  } else {
    kind = 'add';
  }

  const shootable =
    g.shootable !== undefined
      ? Boolean(g.shootable)
      : g.canShoot !== undefined
        ? Boolean(g.canShoot)
        : kind === 'add';

  const halfWidth = Number.isFinite(g.halfWidth)
    ? g.halfWidth
    : Number.isFinite(g.width)
      ? g.width * 0.5
      : 2.15;

  const isHarmful =
    (kind === 'add' && value < 0) ||
    (kind === 'mult' && (isDivide || value < 1)) ||
    (kind === 'stat' && value < 0);

  return {
    raw: g,
    key: g.id ?? g.uid ?? g,
    pairId: g.pairId ?? g.pair ?? null,
    x,
    z,
    kind,
    value,
    isDivide,
    isHarmful,
    shootable,
    halfWidth,
    buffId: g.buffId || g.memeId || g.reward || null,
  };
}

function estimateGateSquadValue(gate, squadCount) {
  if (gate.kind === 'meme') {
    return 35 + squadCount * 0.9; // Huge showcase & combat multiplier
  }
  if (gate.kind === 'stat') {
    if (gate.isHarmful) return -25;
    return 20 + squadCount * 0.55;
  }
  if (gate.kind === 'mult') {
    if (gate.isDivide || gate.value < 1) {
      const keepRatio = gate.value > 0 && gate.value < 1 ? gate.value : 0.5;
      return -Math.max(4, squadCount * (1 - keepRatio));
    }
    return squadCount * Math.max(1, gate.value - 1);
  }
  // 'add'
  return gate.value;
}

function normalizeBarrel(b, config) {
  if (!isEntityAlive(b)) return null;
  const hp = Number.isFinite(b.hp) ? b.hp : Number.isFinite(b.health) ? b.health : 0;
  if (hp <= 0) return null;

  const x = getEntityX(b);
  const z = getEntityZ(b);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;

  const maxHp = Number.isFinite(b.maxHp)
    ? Math.max(hp, b.maxHp)
    : Number.isFinite(b.maxHealth)
      ? Math.max(hp, b.maxHealth)
      : Number.isFinite(b.initialHp)
        ? Math.max(hp, b.initialHp)
        : Math.max(hp, 100);

  const radius = Number.isFinite(b.radius)
    ? b.radius
    : Number.isFinite(b.width)
      ? b.width * 0.5
      : 1.15;

  const rewardWeaponId =
    b.rewardWeaponId ||
    b.weaponId ||
    b.rewardWeapon ||
    b.reward?.weaponId ||
    (b.rewardType === 'weapon' ? b.rewardValue : null) ||
    null;

  const rewardBuffId =
    b.rewardBuffId ||
    b.rewardBuff ||
    b.buffId ||
    b.reward?.buffId ||
    (b.rewardType === 'buff' ? b.rewardValue : null) ||
    null;

  const weaponInfo = rewardWeaponId ? getWeaponInfo(rewardWeaponId, config) : null;
  const rewardTier = weaponInfo && Number.isFinite(weaponInfo.tier) ? weaponInfo.tier : 0;

  return {
    raw: b,
    key: b.id ?? b.uid ?? b,
    x,
    z,
    hp,
    maxHp,
    radius,
    rewardWeaponId,
    rewardBuffId,
    rewardTier,
  };
}

function normalizeEnemy(e) {
  if (!isEntityAlive(e)) return null;
  const hp = Number.isFinite(e.hp) ? e.hp : Number.isFinite(e.health) ? e.health : 20;
  if (hp <= 0) return null;
  const x = getEntityX(e);
  const z = getEntityZ(e);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const type = String(e.type || e.kind || 'runner').toLowerCase();
  const radius = Number.isFinite(e.radius) ? e.radius : type === 'heavy' ? 0.78 : 0.5;
  const squadDamage = Number.isFinite(e.squadDamage)
    ? e.squadDamage
    : type === 'heavy' || type === 'bomber'
      ? 3
      : 1;

  return { x, z, hp, type, radius, squadDamage };
}

function extractBossAndHazards(boss, state) {
  const list = safeCallList(boss, 'getActive').filter((b) => {
    if (!b || typeof b !== 'object') return false;
    if (b.active === false || b.alive === false || b.dead === true) return false;
    if (Number.isFinite(b.hp) && b.hp <= 0) return false;
    return true;
  });

  const activeBossRaw = list.length > 0 ? list[0] : null;
  let activeBoss = null;
  if (activeBossRaw) {
    activeBoss = {
      raw: activeBossRaw,
      x: getEntityX(activeBossRaw),
      z: getEntityZ(activeBossRaw),
      hp: Number.isFinite(activeBossRaw.hp) ? activeBossRaw.hp : state?.bossHp || 1000,
      maxHp: Number.isFinite(activeBossRaw.maxHp) ? activeBossRaw.maxHp : state?.bossMaxHp || 1000,
      radius: Number.isFinite(activeBossRaw.radius) ? activeBossRaw.radius : 2.1,
    };
  }

  const rawHazards = [];
  // Prefer boss.getAllHazards() so pro autopilot dodges red telegraphs BEFORE they fire!
  if (boss && typeof boss.getAllHazards === 'function') {
    try {
      const hs = boss.getAllHazards();
      if (Array.isArray(hs)) rawHazards.push(...hs);
      else if (hs && typeof hs === 'object') rawHazards.push(hs);
    } catch {
      // Ignore error
    }
  } else if (boss && typeof boss.getActiveHazards === 'function') {
    try {
      const hs = boss.getActiveHazards();
      if (Array.isArray(hs)) rawHazards.push(...hs);
      else if (hs && typeof hs === 'object') rawHazards.push(hs);
    } catch {
      // Ignore error
    }
  }
  if (activeBossRaw) {
    if (Array.isArray(activeBossRaw.hazards)) rawHazards.push(...activeBossRaw.hazards);
    if (Array.isArray(activeBossRaw.activeHazards)) rawHazards.push(...activeBossRaw.activeHazards);
    if (activeBossRaw.hazard && typeof activeBossRaw.hazard === 'object') rawHazards.push(activeBossRaw.hazard);
    if (activeBossRaw.activeHazard && typeof activeBossRaw.activeHazard === 'object') {
      rawHazards.push(activeBossRaw.activeHazard);
    }
    if (activeBossRaw.telegraph && typeof activeBossRaw.telegraph === 'object') {
      rawHazards.push(activeBossRaw.telegraph);
    }
  }

  const seenObj = new Set();
  const seenIds = new Set();
  const hazards = [];
  for (const h of rawHazards) {
    if (!h || typeof h !== 'object' || seenObj.has(h)) continue;
    seenObj.add(h);
    if (h.id !== undefined && h.id !== null) {
      if (seenIds.has(h.id)) continue;
      seenIds.add(h.id);
    }
    if (h.consumed === true || h.expired === true || h.hitPlayer === true) continue;
    const isTelegraph = h.isTelegraph === true || h.state === 'telegraph' || h.phase === 'telegraph';
    const isLive = h.active === true || h.damaging === true || h.state === 'active' || h.phase === 'active';
    if (!isTelegraph && !isLive && h.active === false) continue;
    if (h.state === 'idle' || h.state === 'inactive' || h.state === 'done') continue;

    let x;
    let halfWidth;
    if (Number.isFinite(h.minX) && Number.isFinite(h.maxX)) {
      x = (h.minX + h.maxX) * 0.5;
      halfWidth = Math.abs(h.maxX - h.minX) * 0.5;
    } else {
      x = getEntityX(h);
      halfWidth = Number.isFinite(h.halfWidth)
        ? h.halfWidth
        : Number.isFinite(h.width)
          ? h.width * 0.5
          : Number.isFinite(h.radius)
            ? h.radius
            : 1.8;
    }
    if (!Number.isFinite(x) || !Number.isFinite(halfWidth)) continue;
    hazards.push({ x, halfWidth: Math.max(0.6, halfWidth), isTelegraph, raw: h });
  }

  return { activeBoss, hazards };
}

export function createDemoMode({ state, gates, barrels, enemies, boss, config } = {}) {
  const urlMode = parseUrlMode(config?.search);
  let overrideMode = null; // null | 'demo' | 'adbot' | 'off'
  let lastManualMode =
    state?.mode === 'endless' ? 'endless' : 'campaign';

  const getClampX = () => {
    const c = config?.BRIDGE?.clampX;
    return Number.isFinite(c) && c > 0 ? c : DEFAULT_CLAMP_X;
  };

  const getSpeed = () => {
    if (Number.isFinite(state?.speed) && state.speed > 1) return state.speed;
    if (Number.isFinite(config?.BRIDGE?.baseSpeed) && config.BRIDGE.baseSpeed > 1) {
      return config.BRIDGE.baseSpeed;
    }
    return DEFAULT_SPEED;
  };

  const getLaneX = () => {
    const lanes = config?.BRIDGE?.laneX;
    if (Array.isArray(lanes) && lanes.length >= 2 && Number.isFinite(lanes[0]) && Number.isFinite(lanes[1])) {
      return lanes;
    }
    return DEFAULT_LANE_X;
  };

  // Internal autopilot state
  let elapsed = 0;
  let lastStateTime = Number.isFinite(state?.time) ? state.time : 0;
  let steerX = clamp(Number.isFinite(state?.squadX) ? state.squadX : 0, -getClampX(), getClampX());
  let steerVel = 0;
  let desiredTargetX = steerX;
  let lastChosenX = steerX;
  let currentIntent = 'idle';
  let updatedThisStep = false;
  let lastUpdateDt = 0.016;

  // Comedy Ad-Bot tracking state
  const abandonedBarrels = new Map(); // barrelKey -> expiryElapsed
  let adSwerveTimer = 0;
  let adSwerveX = 2.4;
  let adSwerveReason = '';
  let adPanicSeed = 0;

  function resolveWindowHandleMode() {
    if (typeof window === 'undefined') return null;
    const handle = window.__BRIDGE_RUSH__;
    if (!handle || typeof handle !== 'object') return null;

    if (typeof handle.demoMode === 'string' || typeof handle.demoMode === 'boolean') {
      const m = normalizeModeValue(handle.demoMode);
      if (m) return m;
    }
    if (typeof handle.autopilot === 'string' || typeof handle.autopilot === 'boolean') {
      const m = normalizeModeValue(handle.autopilot);
      if (m) return m;
    }
    if (handle.adBotMode === true) {
      return 'adbot';
    }
    return null;
  }

  function getMode() {
    // 1. Explicit programmatic override (via setMode / toggleDemo / toggleAdBot)
    if (overrideMode !== null) return overrideMode;

    // 2. Direct primitive flags on window.__BRIDGE_RUSH__
    const winMode = resolveWindowHandleMode();
    if (winMode !== null) return winMode;

    // 3. Live game state mode flags
    if (state) {
      if (state.mode === 'adbot' || state.adBotMode === true) return 'adbot';
      if (state.mode === 'demo' || state.demoMode === true) return 'demo';
    }

    // 4. URL query parameters (?demo=1 / ?adbot=1)
    if (urlMode === 'demo' || urlMode === 'adbot') return urlMode;

    return 'off';
  }

  function isActive() {
    return getMode() !== 'off';
  }

  function setMode(mode) {
    if (state && (state.mode === 'campaign' || state.mode === 'endless')) {
      lastManualMode = state.mode;
    }

    if (mode === null || mode === undefined || mode === 'auto' || mode === 'reset') {
      overrideMode = null;
    } else {
      const parsed = normalizeModeValue(mode);
      if (parsed === 'off') {
        // Clear state flags first so input.js Priority 2 (state.mode === 'adbot') never keeps firing
        if (state) {
          state.adBotMode = false;
          if ('demoMode' in state || state.demoMode) {
            state.demoMode = false;
          }
          if (state.mode === 'adbot' || state.mode === 'demo') {
            state.mode = lastManualMode;
          }
        }
        // Only hold overrideMode = 'off' when needed to suppress a URL param or window flag;
        // otherwise clear to null so later UI mode selection (e.g. state.mode = 'adbot') works cleanly.
        const hasExternalForce = urlMode !== null || resolveWindowHandleMode() !== null;
        overrideMode = hasExternalForce ? 'off' : null;
      } else if (parsed === 'demo' || parsed === 'adbot') {
        overrideMode = parsed;
        if (state) {
          if (parsed === 'adbot') {
            state.adBotMode = true;
          } else {
            state.adBotMode = false;
            if (state.mode === 'adbot') {
              state.mode = lastManualMode;
            }
          }
        }
      }
    }

    return getMode();
  }

  function toggleDemo() {
    return setMode(getMode() === 'demo' ? 'off' : 'demo');
  }

  function toggleAdBot() {
    return setMode(getMode() === 'adbot' ? 'off' : 'adbot');
  }

  function reset() {
    elapsed = 0;
    lastStateTime = Number.isFinite(state?.time) ? state.time : 0;
    const clampX = getClampX();
    steerX = clamp(Number.isFinite(state?.squadX) ? state.squadX : 0, -clampX, clampX);
    steerVel = 0;
    desiredTargetX = steerX;
    lastChosenX = steerX;
    currentIntent = 'idle';
    updatedThisStep = false;
    abandonedBarrels.clear();
    adSwerveTimer = 0;
    adSwerveReason = '';
    adPanicSeed = 0;
  }

  function attachWindowHelpers(api) {
    if (typeof window === 'undefined') return;
    const handle = window.__BRIDGE_RUSH__;
    if (!handle || typeof handle !== 'object') return;
    try {
      if (typeof handle.setDemoMode !== 'function') handle.setDemoMode = api.setMode;
      if (typeof handle.getDemoMode !== 'function') handle.getDemoMode = api.getMode;
      if (typeof handle.toggleDemo !== 'function') handle.toggleDemo = api.toggleDemo;
      if (typeof handle.toggleAdBot !== 'function') handle.toggleAdBot = api.toggleAdBot;
      if (!handle.demo) handle.demo = api;
    } catch {
      // Ignore if window.__BRIDGE_RUSH__ is frozen/read-only
    }
  }

  // Gather & normalize all active world entities once per think tick
  function collectSnapshot(contextOverride = null) {
    const gatesSrc = gates || contextOverride?.gates;
    const barrelsSrc = barrels || contextOverride?.barrels;
    const enemiesSrc = enemies || contextOverride?.enemies;
    const bossSrc = boss || contextOverride?.boss;

    const rawGates = safeCallList(gatesSrc, 'getActive');
    const activeGates = [];
    for (let i = 0; i < rawGates.length; i++) {
      const g = normalizeGate(rawGates[i]);
      if (g && g.z <= 1.2 && g.z >= -95) activeGates.push(g);
    }

    const rawBarrels = safeCallList(barrelsSrc, 'getActive');
    const activeBarrels = [];
    for (let i = 0; i < rawBarrels.length; i++) {
      const b = normalizeBarrel(rawBarrels[i], config);
      if (b && b.z <= 1.2 && b.z >= -92) activeBarrels.push(b);
    }

    const rawEnemies = safeCallList(enemiesSrc, 'getActive');
    const activeEnemies = [];
    for (let i = 0; i < rawEnemies.length; i++) {
      const e = normalizeEnemy(rawEnemies[i]);
      if (e && e.z <= 1.5 && e.z >= -78) activeEnemies.push(e);
    }

    const { activeBoss, hazards } = extractBossAndHazards(bossSrc, state);

    return {
      gates: activeGates,
      barrels: activeBarrels,
      enemies: activeEnemies,
      boss: activeBoss,
      hazards,
    };
  }

  // =========================================================================
  // BRAIN 1: ?demo=1 — CINEMATIC PRO SHOWCASE AUTOPILOT
  // =========================================================================
  function computeProShowcaseTarget(snap, clampX, speed) {
    const combat = estimateCombatStats(state, config);
    const crowdMargin = Math.min(1.15, 0.45 + Math.sqrt(combat.squadCount) * 0.085);

    // Group gates by pairId or close Z so binary choices compare accurately
    const gatePairs = new Map();
    for (const g of snap.gates) {
      const pairKey = g.pairId !== null ? `id:${g.pairId}` : `z:${Math.round(g.z / 3)}`;
      if (!gatePairs.has(pairKey)) gatePairs.set(pairKey, []);
      gatePairs.get(pairKey).push(g);
    }

    let bestX = lastChosenX;
    let bestScore = -Infinity;
    let bestReason = 'cruise';

    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const t = i / (SAMPLE_COUNT - 1);
      const x = -clampX + t * (2 * clampX);
      let score = 0;
      let topLabel = 'cruise';
      let topContrib = 0;

      const addObjective = (val, label) => {
        score += val;
        if (val > topContrib) {
          topContrib = val;
          topLabel = label;
        }
      };

      // Subtle center poise + smooth cinematic sway when nothing urgent is ahead
      const idleSway = Math.sin(elapsed * 1.15) * 0.65;
      score -= Math.abs(x - idleSway) * 3.2;

      // Continuity / anti-jitter hysteresis for silky 9:16 TikTok camera motion
      const distFromLast = Math.abs(x - lastChosenX);
      score += Math.max(0, 38 - distFromLast * 14);

      // -----------------------------------------------------------------
      // 1. BOSS LANE HAZARDS (Absolute top survival priority!)
      // -----------------------------------------------------------------
      for (const h of snap.hazards) {
        const dangerHalf = h.halfWidth + crowdMargin;
        const dx = Math.abs(x - h.x);
        if (dx < dangerHalf) {
          const depth = 1 - dx / dangerHalf;
          score -= 3200 + depth * 900;
        } else if (dx < dangerHalf + 0.65) {
          // Slight safety buffer outside danger strip
          score -= (1 - (dx - dangerHalf) / 0.65) * 260;
        }
      }

      // -----------------------------------------------------------------
      // 2. BOSS TARGETING & CONTACT AVOIDANCE
      // -----------------------------------------------------------------
      if (snap.boss) {
        const b = snap.boss;
        const dx = Math.abs(x - b.x);
        if (b.z > -7.5) {
          // Boss dangerously close: sidestep away from contact zone while still angling fire
          if (dx < b.radius + 1.0) {
            score -= 1600 * (1 - dx / (b.radius + 1.0));
          }
        } else {
          // Pour continuous Golden Minigun / Plasma / Rocket fire straight into the boss!
          const aimRadius = Math.max(1.4, b.radius * 0.95);
          const align = Math.exp(-(dx * dx) / (2 * aimRadius * aimRadius * 0.55));
          addObjective(align * 540, 'boss:focus');
        }
      }

      // -----------------------------------------------------------------
      // 3. WEAPON / BONUS BARRELS (Focus-fire until broken; sidestep if unbreakable!)
      // -----------------------------------------------------------------
      for (const b of snap.barrels) {
        const dx = Math.abs(x - b.x);
        const timeToImpact = Math.max(0.05, (-b.z - 1.4) / speed);
        const killableDamage = combat.dps * timeToImpact * 1.2;
        const canBreak = b.hp <= killableDamage;
        const almostDead = b.hp <= Math.max(35, b.maxHp * 0.35);

        // If barrel is right in front of us and won't break before collision -> dodge cleanly!
        if (b.z > -6.5 && !canBreak && b.hp > combat.dps * Math.max(0.05, -b.z / speed) * 0.85) {
          const avoidRadius = b.radius + 1.15;
          if (dx < avoidRadius) {
            score -= 1450 * (1 - dx / avoidRadius);
          }
          continue;
        }

        // Determine showcase reward priority (Golden Minigun & tier upgrades = HUGE priority!)
        let rewardPriority = 260;
        if (b.rewardWeaponId === 'gold_minigun') {
          rewardPriority = 1150;
        } else if (b.rewardTier > combat.weaponTier) {
          rewardPriority = 820 + (b.rewardTier - combat.weaponTier) * 140;
        } else if (b.rewardWeaponId) {
          rewardPriority = 480;
        } else if (b.rewardBuffId) {
          rewardPriority = 760;
        }

        // Commit bonus once we've started damaging a barrel so we finish breaking it!
        const damageProgress = clamp(1 - b.hp / Math.max(1, b.maxHp), 0, 1);
        const commitBonus = damageProgress > 0.05 ? 240 + damageProgress * 420 : 0;

        // Distance weight: engage as soon as it's in firing range, peak at mid-close range
        const distFactor = b.z > -65 ? clamp(1.3 - Math.abs(b.z + 24) / 62, 0.45, 1.35) : 0.35;
        const feasibilityFactor = canBreak || almostDead ? 1.0 : b.z < -22 ? 0.65 : 0.15;

        const focusSigma = Math.max(0.85, b.radius * 0.85);
        const align = Math.exp(-(dx * dx) / (2 * focusSigma * focusSigma));
        addObjective(
          align * (rewardPriority + commitBonus) * distFactor * feasibilityFactor,
          b.rewardWeaponId ? `barrel:${b.rewardWeaponId}` : 'barrel:focus'
        );
      }

      // -----------------------------------------------------------------
      // 4. GATES (Flip shootable red gates blue, grab ×2 & meme buffs, dodge red traps!)
      // -----------------------------------------------------------------
      for (const g of snap.gates) {
        const dx = Math.abs(x - g.x);
        const inGateLane = dx <= g.halfWidth * 0.88;
        const timeToGate = Math.max(0.05, (-g.z - 1.2) / speed);
        const projectedGain = g.shootable ? combat.gateFlipRate * timeToGate : 0;
        const projectedValue = g.kind === 'add' ? g.value + projectedGain : g.value;

        // Check sibling gate in the same pair so we know if ×2 / meme beats flipping a red gate
        const pairKey = g.pairId !== null ? `id:${g.pairId}` : `z:${Math.round(g.z / 3)}`;
        const siblings = gatePairs.get(pairKey) || [g];
        let bestSiblingGain = -Infinity;
        for (const s of siblings) {
          if (s === g) continue;
          const sg = estimateGateSquadValue(s, combat.squadCount);
          if (sg > bestSiblingGain) bestSiblingGain = sg;
        }

        // Case A: Gate is CURRENTLY HARMFUL (red -N or ÷2)
        if (g.isHarmful) {
          const siblingIsHarmfulOrNone = bestSiblingGain <= 0;
          const canFlipToGood =
            g.shootable &&
            g.kind === 'add' &&
            g.z < -6.5 &&
            (projectedValue >= 0 || siblingIsHarmfulOrNone) &&
            (siblingIsHarmfulOrNone || projectedValue >= bestSiblingGain * 0.65);

          if (canFlipToGood) {
            // Shootable red gate! Aim at center to watch it flip -15 -> 0 -> +15 BLUE!
            const align = Math.exp(-(dx * dx) / (2 * 1.15 * 1.15));
            const flipBonus = g.value > -6 ? 240 : 120; // Extra excitement right before the flip!
            const rangeWeight = clamp(1.15 - Math.abs(g.z + 28) / 58, 0.35, 1.2);
            const valueBonus = Math.max(0, projectedValue) * 16 + Math.max(0, g.value + 20) * 6;
            addObjective(align * (520 + flipBonus + valueBonus) * rangeWeight, 'gate:flip_red');
          } else if (g.z > -16.5) {
            // Imminent red trap we cannot (or shouldn't) flip -> STRONG repulsion!
            const urgency = clamp((16.5 + g.z) / 14.5, 0.25, 1.8);
            const avoidSpan = g.halfWidth + 0.45;
            if (dx < avoidSpan) {
              score -= 1550 * urgency * (1 - (dx / avoidSpan) * 0.45);
            }
          }
          continue;
        }

        // Case B: POSITIVE / MULTIPLIER / STAT / MEME-BUFF GATE
        const squadGain = estimateGateSquadValue(g, combat.squadCount);
        let baseWeight = 220 + clamp(squadGain, 1, 90) * 14;
        if (g.kind === 'meme') {
          baseWeight = 1120; // Golden Vibe-Gradient meme buffs = pure TikTok magic!
        } else if (g.kind === 'mult' && g.value >= 2) {
          baseWeight = 780 + Math.min(combat.squadCount * 18, 650) * (g.value - 1);
        } else if (g.kind === 'stat') {
          baseWeight = 640;
        }

        // As the gate nears z = 0, strongly commit to stepping cleanly inside its lane
        if (g.z > -24) {
          const urgency = clamp(0.45 + (24 + g.z) / 14, 0.45, 2.2);
          const laneScore = inGateLane
            ? 1.0 - (dx / Math.max(0.5, g.halfWidth)) * 0.18
            : Math.exp(-(dx * dx) / (2 * (g.halfWidth * 0.9) * (g.halfWidth * 0.9))) * 0.45;
          addObjective(
            laneScore * baseWeight * urgency,
            g.kind === 'meme' ? 'gate:meme' : g.kind === 'mult' ? 'gate:mult' : 'gate:positive'
          );
        } else if (g.shootable && g.kind === 'add') {
          // Far positive shootable gate: pump it even higher!
          const align = Math.exp(-(dx * dx) / (2 * 1.25 * 1.25));
          addObjective(align * (320 + g.value * 8) * 0.65, 'gate:pump');
        } else {
          // Gently pre-align toward distant ×2 / meme gates if nothing else demands fire
          const align = Math.exp(-(dx * dx) / (2 * 1.8 * 1.8));
          addObjective(align * baseWeight * 0.28, 'gate:prealign');
        }
      }

      // -----------------------------------------------------------------
      // 5. ENEMY WAVES (Aim at bomber/dense clusters, kite close threats cleanly!)
      // -----------------------------------------------------------------
      let enemyFireValue = 0;
      let enemyDanger = 0;
      for (const e of snap.enemies) {
        const dx = Math.abs(x - e.x);

        // Close-range collision avoidance (clean kiting!)
        if (e.z > -10.5) {
          const proximity = clamp((10.5 + e.z) / 10.5, 0.1, 1.5);
          const dodgeRadius = e.radius + 1.05;
          if (dx < dodgeRadius) {
            const threat = e.type === 'bomber' ? 3.0 : e.type === 'heavy' ? 2.4 : 1.0;
            enemyDanger += (1 - dx / dodgeRadius) * 460 * proximity * threat;
          }
        }

        // Mid-range firing line value (mow down runners & snipe bombers for AoE chain blasts!)
        if (e.z <= -4.5 && e.z >= -68) {
          const distW = clamp(1.25 - Math.abs(e.z + 20) / 56, 0.2, 1.25);
          const typeW = e.type === 'bomber' ? 2.6 : e.type === 'heavy' ? 1.8 : e.type === 'fast' ? 1.35 : 1.0;
          const fireAlign = Math.exp(-(dx * dx) / (2 * 1.35 * 1.35));
          enemyFireValue += fireAlign * 62 * distW * typeW;
        }
      }

      score -= Math.min(enemyDanger, 2400);
      addObjective(Math.min(enemyFireValue, 720), 'enemies:mow');

      if (score > bestScore) {
        bestScore = score;
        bestX = x;
        bestReason = topLabel;
      }
    }

    currentIntent = bestReason;
    return clamp(bestX, -clampX, clampX);
  }

  // =========================================================================
  // BRAIN 2: ?adbot=1 — HILARIOUS FAKE-AD STUPID BOT
  // =========================================================================
  function computeAdBotTarget(snap, clampX, speed) {
    const combat = estimateCombatStats(state, config);
    const lanes = getLaneX();
    const leftLane = lanes[0];
    const rightLane = lanes[1];

    // Prune expired abandoned barrel entries
    for (const [k, exp] of abandonedBarrels.entries()) {
      if (elapsed > exp) abandonedBarrels.delete(k);
    }

    // -------------------------------------------------------------------
    // GAG #1: THE 12-HP BARREL TEASE & DRAMATIC SWERVE AWAY!
    // -------------------------------------------------------------------
    // Check if any visible barrel just hit the comedy tease threshold (~12 HP)
    let shootableTeaseBarrel = null;
    let closestAbandonedBarrel = null;
    for (const b of snap.barrels) {
      if (b.z > 0.5 || b.z < -82) continue;
      // Target ~12 HP (slightly adaptive for very small/huge barrels)
      const teaseThreshold = b.maxHp >= 50 ? 16 : Math.max(4, Math.min(12, Math.round(b.maxHp * 0.35)));

      if (b.z <= -2.0 && b.hp <= teaseThreshold) {
        // Trigger hilarious swerve away if not already abandoning this barrel!
        if (!abandonedBarrels.has(b.key)) {
          abandonedBarrels.set(b.key, elapsed + 6.5);
          const oppositeSide = b.x >= 0 ? -1 : 1;
          adSwerveX = clamp(oppositeSide * Math.min(clampX - 0.55, 2.85), -clampX, clampX);
          adSwerveTimer = 1.45;
          adSwerveReason = 'adbot:swerve_at_12hp';
        }
      }

      if (abandonedBarrels.has(b.key)) {
        if (b.z >= -45 && b.z <= 1.0 && (!closestAbandonedBarrel || b.z > closestAbandonedBarrel.z)) {
          closestAbandonedBarrel = b;
        }
      } else if (b.z <= -2.0 && b.hp > teaseThreshold) {
        // Pick the closest active barrel above ~12 HP to eagerly shoot down toward 12 HP!
        if (!shootableTeaseBarrel || b.z > shootableTeaseBarrel.z) {
          shootableTeaseBarrel = b;
        }
      }
    }

    const closestBarrelZ = Math.max(
      shootableTeaseBarrel ? shootableTeaseBarrel.z : -Infinity,
      closestAbandonedBarrel ? closestAbandonedBarrel.z : -Infinity
    );

    // -------------------------------------------------------------------
    // GAG #2: DRIVE INTO RED GATES WHEN A BLUE ×2 / POSITIVE GATE IS WIDE OPEN!
    // (Z-order aware: distant gates never preempt closer barrels or 12-HP swerves!)
    // -------------------------------------------------------------------
    let nearestBadGate = null;
    let nearestGoodSibling = null;
    let nearestWorstPositive = null;

    const upcomingGates = snap.gates
      .filter((g) => g.z <= -0.3 && g.z >= -48)
      .sort((a, b) => b.z - a.z); // closest (largest z) first

    for (const g of upcomingGates) {
      if (g.isHarmful) {
        nearestBadGate = g;
        // Look for an open positive/×2 sibling near the same Z
        nearestGoodSibling = upcomingGates.find(
          (other) =>
            other !== g &&
            !other.isHarmful &&
            ((g.pairId !== null && other.pairId === g.pairId) || Math.abs(other.z - g.z) < 4.5)
        );
        break;
      }
    }

    let badGateWouldFlipBlue = false;
    if (nearestBadGate) {
      const timeToGate = Math.max(0.05, (-nearestBadGate.z - 1.0) / speed);
      const possibleGainIfShot = nearestBadGate.shootable ? combat.gateFlipRate * timeToGate : 0;
      badGateWouldFlipBlue =
        nearestBadGate.shootable &&
        nearestBadGate.kind === 'add' &&
        nearestBadGate.value + possibleGainIfShot > -2;

      const hasCloserBarrel = closestBarrelZ > -Infinity && nearestBadGate.z < closestBarrelZ - 1.5;
      const gateCommitRange = closestBarrelZ > -Infinity ? -24 : -28;
      const canPreemptForRedGate = !hasCloserBarrel || nearestBadGate.z >= -11.5;

      if (
        canPreemptForRedGate &&
        nearestBadGate.z >= gateCommitRange &&
        (!badGateWouldFlipBlue || nearestBadGate.z >= -10.5)
      ) {
        // COMMIT STRAIGHT INTO THE RED GATE! (Even if a blue ×2 is wide open!)
        currentIntent = nearestGoodSibling ? 'adbot:betray_x2_for_red' : 'adbot:hug_red_gate';
        const wiggle = Math.sin(elapsed * 9.5) * 0.25;
        return clamp(nearestBadGate.x + wiggle, -clampX, clampX);
      }
    }

    // If an active "swerve away at 12 HP" gag is running, hold the dramatic dodge!
    if (adSwerveTimer > 0) {
      currentIntent = adSwerveReason || 'adbot:swerve_at_12hp';
      const panicWiggle = Math.sin(elapsed * 14.0) * 0.45;
      return clamp(adSwerveX + panicWiggle, -clampX, clampX);
    }

    // Also actively stay AWAY from any already-abandoned (~12 HP) barrel still on screen!
    if (closestAbandonedBarrel) {
      currentIntent = 'adbot:abandon_12hp_barrel';
      const oppositeSide = closestAbandonedBarrel.x >= 0 ? -1 : 1;
      const panicWiggle = Math.sin(elapsed * 12.5) * 0.4;
      return clamp(oppositeSide * Math.min(clampX - 0.6, 2.8) + panicWiggle, -clampX, clampX);
    }

    // Shoot juicy weapon barrel down toward ~12 HP (to set up Gag #1!)
    if (shootableTeaseBarrel) {
      currentIntent = 'adbot:shoot_barrel_to_12hp';
      const jitter = Math.sin(elapsed * 7.2) * 0.22;
      return clamp(shootableTeaseBarrel.x + jitter, -clampX, clampX);
    }

    // Distant shootable red gate with no closer barrel: tease on the blue ×2 side first
    // so bullets don't accidentally flip the red gate blue before the last-second betrayal!
    if (nearestBadGate && badGateWouldFlipBlue && nearestGoodSibling && nearestBadGate.z >= -44) {
      currentIntent = 'adbot:tease_blue_before_betrayal';
      const wiggle = Math.sin(elapsed * 6.0) * 0.3;
      return clamp(nearestGoodSibling.x + wiggle, -clampX, clampX);
    }

    // If two positive gates are approaching (e.g. +5 vs ×2), intentionally take the WORSE one!
    if (upcomingGates.length >= 2) {
      const frontZ = upcomingGates[0].z;
      const frontPair = upcomingGates.filter((g) => Math.abs(g.z - frontZ) < 4.5 && !g.isHarmful);
      if (frontPair.length >= 2) {
        frontPair.sort(
          (a, b) => estimateGateSquadValue(a, combat.squadCount) - estimateGateSquadValue(b, combat.squadCount)
        );
        nearestWorstPositive = frontPair[0];
        if (nearestWorstPositive.z >= -22) {
          currentIntent = 'adbot:pick_worse_gate';
          return clamp(nearestWorstPositive.x, -clampX, clampX);
        }
      }
    }

    // -------------------------------------------------------------------
    // GAG #3: PANICKED INDECISIVE WIGGLING VS ENEMIES & BOSS
    // -------------------------------------------------------------------
    if (snap.boss) {
      currentIntent = 'adbot:boss_panic';
      // Dramatically panic left-right and frequently whiff shots beside the boss!
      const whiffSide = Math.sin(elapsed * 2.6) >= 0 ? 1 : -1;
      const badAimX = snap.boss.x + whiffSide * 2.45 + Math.sin(elapsed * 11.0) * 0.55;
      return clamp(badAimX, -clampX, clampX);
    }

    if (snap.enemies.length > 0) {
      // Find average enemy X and awkwardly miss to the empty side / wiggle indecisively
      let sumX = 0;
      let count = 0;
      for (const e of snap.enemies) {
        if (e.z >= -45 && e.z <= -3) {
          sumX += e.x;
          count++;
        }
      }
      if (count > 0) {
        const avgX = sumX / count;
        currentIntent = 'adbot:indecisive_spray';
        // Oscillate across lanes so it barely grazes the enemy pack
        const swing = Math.sin(elapsed * 4.4 + adPanicSeed) * 2.1;
        return clamp(-avgX * 0.45 + swing, -clampX, clampX);
      }
    }

    // Default fake-ad indecisive left-right thumb panic between lanes
    currentIntent = 'adbot:idle_panic';
    const laneCenter = (leftLane + rightLane) * 0.5;
    const laneSpan = Math.max(2.0, Math.abs(rightLane - leftLane) * 0.55);
    return clamp(laneCenter + Math.sin(elapsed * 3.8) * laneSpan, -clampX, clampX);
  }

  function stepTimersAndThink(safeDt, contextOverride = null) {
    if (state && (state.mode === 'campaign' || state.mode === 'endless')) {
      lastManualMode = state.mode;
    }

    // Detect run restart so comedy memory resets cleanly between retries
    const stateTime = Number.isFinite(state?.time) ? state.time : null;
    if (stateTime !== null && stateTime + 0.25 < lastStateTime) {
      abandonedBarrels.clear();
      adSwerveTimer = 0;
      adSwerveReason = '';
      elapsed = 0;
    }
    if (stateTime !== null) {
      lastStateTime = stateTime;
    }

    elapsed += safeDt;
    if (adSwerveTimer > 0) {
      adSwerveTimer = Math.max(0, adSwerveTimer - safeDt);
    }

    const mode = getMode();
    const clampX = getClampX();

    if (mode === 'off') {
      const currX = clamp(Number.isFinite(state?.squadX) ? state.squadX : steerX, -clampX, clampX);
      steerX = currX;
      desiredTargetX = currX;
      lastChosenX = currX;
      steerVel = 0;
      currentIntent = 'manual';
      return;
    }

    // Keep internal steerX softly anchored if state.squadX was teleported (e.g., on level reset)
    if (Number.isFinite(state?.squadX) && Math.abs(state.squadX - steerX) > 2.2 && elapsed < 0.2) {
      steerX = clamp(state.squadX, -clampX, clampX);
      lastChosenX = steerX;
    }

    const snap = collectSnapshot(contextOverride);
    const speed = getSpeed();

    if (mode === 'adbot') {
      desiredTargetX = computeAdBotTarget(snap, clampX, speed);
    } else {
      desiredTargetX = computeProShowcaseTarget(snap, clampX, speed);
    }
    lastChosenX = desiredTargetX;
  }

  function advanceSteering(moveDt) {
    const mode = getMode();
    const clampX = getClampX();
    if (mode === 'off') {
      return clamp(Number.isFinite(state?.squadX) ? state.squadX : 0, -clampX, clampX);
    }

    // Critically damped smooth spring-like motion with realistic thumb speed cap:
    // - Pro showcase ('demo'): silky-smooth, snappy enough to dodge boss hazards cleanly
    // - Fake-ad bot ('adbot'): twitchy, sudden comedic swerves!
    const stiffness = mode === 'adbot' ? 16.0 : 10.5;
    const maxSpeed = mode === 'adbot' ? 15.5 : 12.0;

    const delta = desiredTargetX - steerX;
    const targetVel = clamp(delta * stiffness, -maxSpeed, maxSpeed);
    const blend = 1 - Math.exp(-14 * moveDt);
    steerVel += (targetVel - steerVel) * blend;

    const step = steerVel * moveDt;
    if (Math.abs(step) >= Math.abs(delta) && Math.abs(delta) < 0.08) {
      steerX = desiredTargetX;
      steerVel = 0;
    } else {
      steerX = clamp(steerX + step, -clampX, clampX);
    }

    return steerX;
  }

  const api = {
    isActive,
    getMode,
    setMode,
    toggleDemo,
    toggleAdBot,
    shouldAutoStart() {
      return urlMode === 'demo' || urlMode === 'adbot';
    },
    reset,
    update(dt) {
      attachWindowHelpers(api);
      const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0.016;
      stepTimersAndThink(safeDt);
      updatedThisStep = true;
      lastUpdateDt = safeDt;
    },
    computeSteerX(dt, contextOverride = null) {
      attachWindowHelpers(api);
      if (!isActive()) {
        const clampX = getClampX();
        return clamp(Number.isFinite(state?.squadX) ? state.squadX : 0, -clampX, clampX);
      }

      const hasExplicitDt = Number.isFinite(dt) && dt > 0;
      const safeDt = hasExplicitDt ? Math.min(dt, 0.1) : lastUpdateDt || 0.016;

      if (!updatedThisStep) {
        stepTimersAndThink(safeDt, contextOverride);
      }
      updatedThisStep = false;

      // If caller passed dt === 0 explicitly right after update(dt), step with lastUpdateDt
      const moveDt = hasExplicitDt ? Math.min(dt, 0.1) : lastUpdateDt || 0.016;
      return advanceSteering(moveDt);
    },
    getDebugState() {
      return {
        mode: getMode(),
        active: isActive(),
        urlMode,
        overrideMode,
        steerX,
        desiredTargetX,
        intent: currentIntent,
        abandonedBarrelCount: abandonedBarrels.size,
      };
    },
  };

  attachWindowHelpers(api);
  return api;
}

export default createDemoMode;
