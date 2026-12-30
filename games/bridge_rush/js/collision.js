// Bridge Rush — Fast O(N) Collision Detection & Resolution
// Handles:
// 1) Projectiles vs enemies (Z-binned), barrels, shootable gates, and active boss (pierce + AoE splash + swept Z)
// 2) Player squad vs gates at z ≈ 0 (strict pairId mutual exclusion, +N / -N / ×N / ÷N / stat / meme buffs)
// 3) Player squad vs unbroken barrels at z ≈ 0 (2-5 squad loss, screen shake, non-reward shatter)
// 4) Player squad vs enemies at z ≈ 0 (1 soldier per runner/fast, 3 per bomber/heavy, enemy pop burst)
// 5) Boss lane hazards vs squadX (lane beams + thrown orbs via boss.getActiveHazards())

import { MEME_BUFFS } from './config.js';

const EMPTY_ARRAY = Object.freeze([]);

// Z spatial hash for enemies (zero runtime allocations in steady state)
const Z_BIN_MIN = -124;
const Z_BIN_MAX = 16;
const Z_BIN_COUNT = 32;
const Z_BIN_SPAN = Z_BIN_MAX - Z_BIN_MIN;
const Z_BIN_INV_SIZE = Z_BIN_COUNT / Z_BIN_SPAN;

// Collision tuning constants
const GATE_FRONT_HALF_DEPTH = 0.44;
const GATE_TRIGGER_Z_MIN = -0.95;
const GATE_TRIGGER_Z_MAX = 1.15;

const BARREL_SQUAD_Z_MIN = -1.15;
const BARREL_SQUAD_Z_MAX = 1.35;

const ROCKET_SHAKE_COOLDOWN = 0.09;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function zToBin(z) {
  const idx = ((z - Z_BIN_MIN) * Z_BIN_INV_SIZE) | 0;
  return idx < 0 ? 0 : idx >= Z_BIN_COUNT ? Z_BIN_COUNT - 1 : idx;
}

function interpXAtZ(px, vx, travelDt, zStart, zEnd, targetZ) {
  if (vx === 0 || travelDt <= 0) return px;
  const dz = zEnd - zStart;
  if (dz > -1e-5 && dz < 1e-5) return px;
  const t = clamp((targetZ - zStart) / dz, 0, 1);
  return px - vx * travelDt * (1 - t);
}

export function createCollision({
  state,
  events,
  squad,
  projectiles,
  gates,
  barrels,
  enemies,
  boss,
} = {}) {
  // Pre-allocated scratch buffers (zero GC per frame)
  const shootableGates = [];
  const activeBarrelsBuf = [];
  const gateCandidates = [];
  const gatePairBest = new Map();

  // Linked-list Z-bin arrays for O(1) enemy spatial lookup
  const binHeads = new Int16Array(Z_BIN_COUNT);
  let enemyNext = new Int16Array(256);

  // Deduplication & run lifecycle guards
  const localTriggeredPairIds = new Set();
  const consumedHazardIds = new Set();
  let gameOverSent = false;
  let lastSeenTime = -1;
  let rocketShakeTimer = 0;

  // Sync with external game:over emissions (e.g. boss breach) so game:over never fires twice
  const unsubGameOver = events?.on?.('game:over', () => {
    gameOverSent = true;
  });
  const unsubGameStart = events?.on?.('game:start', () => {
    reset();
  });

  function reset() {
    localTriggeredPairIds.clear();
    consumedHazardIds.clear();
    gameOverSent = false;
    rocketShakeTimer = 0;
    lastSeenTime = -1;
  }

  function ensureEnemyCapacity(count) {
    if (count > enemyNext.length) {
      let cap = enemyNext.length;
      while (cap < count) cap *= 2;
      enemyNext = new Int16Array(cap);
    }
  }

  function checkGameOver(reason) {
    if (!state) return false;
    const count = Number.isFinite(state.squadCount) ? state.squadCount : 0;
    if (count > 0) return false;

    state.squadCount = 0;
    if (state.phase === 'playing') {
      state.phase = 'gameover';
    }
    if (!gameOverSent) {
      gameOverSent = true;
      events?.emit?.('game:over', {
        reason: reason || 'squad_wiped',
        level: state.level || 1,
        score: state.score || 0,
        coins: state.runCoins || 0,
        kills: state.kills || 0,
      });
    }
    return true;
  }

  function applySquadDelta(delta, source, posX, posZ) {
    if (!Number.isFinite(delta) || delta === 0) {
      return Number.isFinite(state?.squadCount) ? state.squadCount : 0;
    }
    const rounded = Math.round(delta);
    if (rounded === 0) {
      return Number.isFinite(state?.squadCount) ? state.squadCount : 0;
    }

    if (squad && typeof squad.addCount === 'function') {
      return squad.addCount(rounded);
    }

    const prev = Number.isFinite(state?.squadCount) ? state.squadCount : 0;
    const next = clamp(prev + rounded, 0, 120);
    if (state) {
      state.squadCount = next;
      if (next > (state.peakSquad || 0)) {
        state.peakSquad = next;
      }
    }
    if (next !== prev) {
      events?.emit?.('squad:change', {
        count: next,
        prev,
        delta: next - prev,
        source: source || 'collision',
        x: posX ?? (state?.squadX || 0),
        y: 1.0,
        z: posZ ?? 0,
      });
    }
    return next;
  }

  function applySquadMultiply(factor, op, divisor) {
    const effFactor =
      op === '/' && Number.isFinite(divisor) && divisor > 0
        ? 1 / divisor
        : Number.isFinite(factor)
          ? factor
          : 1;

    if (squad && typeof squad.multiplyCount === 'function') {
      return squad.multiplyCount(effFactor);
    }

    const prev = Number.isFinite(state?.squadCount) ? state.squadCount : 1;
    let next;
    if (effFactor <= 0) {
      next = 0;
    } else if (effFactor >= 1) {
      next = clamp(Math.round(prev * effFactor), 0, 120);
    } else {
      next = Math.max(1, Math.floor(prev * effFactor));
    }

    if (state) {
      state.squadCount = next;
      if (next > (state.peakSquad || 0)) {
        state.peakSquad = next;
      }
    }
    if (next !== prev) {
      events?.emit?.('squad:change', {
        count: next,
        prev,
        delta: next - prev,
        source: 'gate',
        x: state?.squadX || 0,
      });
    }
    return next;
  }

  function getHitSet(p) {
    if (p.hitIds && typeof p.hitIds.has === 'function') {
      return p.hitIds;
    }
    const set = new Set();
    p.hitIds = set;
    return set;
  }

  function damageBoss(bossObj, dmg, hitX, hitY, hitZ) {
    if (!bossObj || bossObj.alive === false || bossObj.active === false) return;
    if (boss && typeof boss.hitBoss === 'function') {
      boss.hitBoss(dmg, { x: hitX, y: hitY, z: hitZ });
      return;
    }
    // Fallback for lightweight mocks without boss.hitBoss()
    bossObj.hp = Math.max(0, (bossObj.hp || 0) - dmg);
    if (state) {
      state.bossHp = Math.ceil(bossObj.hp);
    }
    events?.emit?.('boss:hit', {
      boss: bossObj,
      id: bossObj.id ?? 0,
      damage: dmg,
      hp: bossObj.hp,
      maxHp: bossObj.maxHp || 1,
      x: hitX,
      y: hitY,
      z: hitZ,
    });
    if (bossObj.hp <= 0) {
      bossObj.alive = false;
      bossObj.active = false;
      events?.emit?.('boss:kill', {
        boss: bossObj,
        id: bossObj.id ?? 0,
        x: bossObj.x || 0,
        y: 2.5,
        z: bossObj.z || -20,
      });
    }
  }

  function applyAoeSplash(
    cx,
    cz,
    aoeRadius,
    baseDamage,
    knockback,
    projType,
    excludeObj,
    hitSet,
    activeEnemies,
    hasEnemies,
    bossObj
  ) {
    const isRocket = projType === 'rocket' || aoeRadius >= 2.2;
    const splashMult = isRocket ? 0.72 : 0.45;
    const splashBaseDmg = baseDamage * splashMult;
    const splashKb = knockback * (isRocket ? 0.75 : 0.3);

    // 1) Splash nearby enemies via Z-bins
    if (hasEnemies) {
      const bLo = zToBin(cz - aoeRadius - 1.0);
      const bHi = zToBin(cz + aoeRadius + 1.0);

      for (let bin = bLo; bin <= bHi; bin++) {
        let idx = binHeads[bin];
        while (idx !== -1) {
          const e = activeEnemies[idx];
          idx = enemyNext[idx];

          if (!e || !e.active || e === excludeObj) continue;
          const eKey = `e:${e.id}`;
          if (!isRocket && hitSet.has(eKey)) continue;

          const eRad = Number.isFinite(e.radius) ? e.radius : 0.48;
          const maxDist = aoeRadius + eRad;
          const dz = e.z - cz;
          if (dz < -maxDist || dz > maxDist) continue;
          const dx = e.x - cx;
          if (dx < -maxDist || dx > maxDist) continue;

          const distSq = dx * dx + dz * dz;
          if (distSq > maxDist * maxDist) continue;

          const dist = Math.sqrt(distSq);
          const falloff = 1 - 0.42 * (dist / Math.max(0.1, maxDist));
          if (!isRocket) hitSet.add(eKey);
          enemies?.hitEnemy?.(e, splashBaseDmg * falloff, splashKb * falloff);
        }
      }
    }

    // 2) Rocket blast splashes nearby barrels & boss
    if (isRocket) {
      for (let i = 0; i < activeBarrelsBuf.length; i++) {
        const b = activeBarrelsBuf[i];
        if (!b || !b.active || b.broken || b === excludeObj) continue;
        const bRad = Number.isFinite(b.radius) ? b.radius : 1.25;
        const maxDist = aoeRadius + bRad;
        const dz = b.z - cz;
        if (dz < -maxDist || dz > maxDist) continue;
        const dx = b.x - cx;
        if (dx < -maxDist || dx > maxDist) continue;
        const distSq = dx * dx + dz * dz;
        if (distSq > maxDist * maxDist) continue;

        const falloff = 1 - 0.4 * (Math.sqrt(distSq) / Math.max(0.1, maxDist));
        barrels?.hitBarrel?.(b, splashBaseDmg * 0.65 * falloff);
      }

      if (bossObj && bossObj !== excludeObj && bossObj.alive !== false && bossObj.active !== false) {
        const bossRad = Number.isFinite(bossObj.radius) ? bossObj.radius : 2.2;
        const maxDist = aoeRadius + bossRad;
        const dz = bossObj.z - cz;
        if (dz >= -maxDist && dz <= maxDist) {
          const dx = bossObj.x - cx;
          if (dx >= -maxDist && dx <= maxDist && dx * dx + dz * dz <= maxDist * maxDist) {
            damageBoss(bossObj, splashBaseDmg * 0.55, cx, 2.0, cz);
          }
        }
      }

      if (rocketShakeTimer <= 0) {
        rocketShakeTimer = ROCKET_SHAKE_COOLDOWN;
        events?.emit?.('shake', { amount: 0.2, intensity: 0.2 });
      }
    }
  }

  function applyGateEffect(gate, result) {
    const data = result || gate;
    const type = data.type || gate.type || 'add';
    const gx = Number.isFinite(data.x) ? data.x : gate.x || 0;
    const gz = Number.isFinite(data.z) ? data.z : gate.z || 0;

    if (type === 'add') {
      const val = Number.isFinite(data.value) ? Math.round(data.value) : 0;
      if (val !== 0) {
        applySquadDelta(val, 'gate', gx, gz);
      }
      if (val < 0) {
        const loss = Math.abs(val);
        events?.emit?.('player:hit', {
          source: 'gate',
          damage: loss,
          x: state?.squadX || gx,
          y: 1.0,
          z: 0,
        });
        events?.emit?.('shake', { amount: 0.28, intensity: 0.28 });
        checkGameOver('gate');
      }
      return;
    }

    if (type === 'mult') {
      const op = data.op || gate.op;
      const factor = Number.isFinite(data.factor)
        ? data.factor
        : Number.isFinite(data.value)
          ? data.value
          : 1;
      const divisor = Number.isFinite(data.divisor) ? data.divisor : 1;
      const isNegative = op === '/' || factor < 1;

      applySquadMultiply(factor, op, divisor);

      if (isNegative) {
        events?.emit?.('player:hit', {
          source: 'gate',
          damage: 1,
          x: state?.squadX || gx,
          y: 1.0,
          z: 0,
        });
        events?.emit?.('shake', { amount: 0.34, intensity: 0.34 });
        checkGameOver('gate');
      }
      return;
    }

    if (type === 'stat') {
      const statKey = data.stat || gate.stat || 'fireRate';
      const val = Number.isFinite(data.value) ? data.value : 0.2;
      if (state) {
        if (statKey === 'damage') {
          state.damageMult = clamp((state.damageMult || 1) + val, 0.35, 8.0);
        } else {
          state.fireRateMult = clamp((state.fireRateMult || 1) + val, 0.35, 6.0);
        }
      }
      const fallbackText =
        statKey === 'damage'
          ? val >= 0
            ? '+УРОН!'
            : '-УРОН'
          : val >= 0
            ? '+СКОРОСТЬ!'
            : '-СКОРОСТЬ';
      events?.emit?.('popup', {
        x: gx,
        y: 2.0,
        z: 0,
        text: data.label || fallbackText,
        color: val >= 0 ? '#23F0FF' : '#FF2B55',
        scale: 1.25,
      });
      return;
    }

    if (type === 'meme' || type === 'buff') {
      const buffId = data.buffId || data.buff || gate.buffId || 'giant_bullets';
      const buffDef = MEME_BUFFS?.[buffId] || {};
      const duration = Number.isFinite(buffDef.duration) ? buffDef.duration : 0;

      if (state) {
        if (buffId === 'giant_bullets') {
          state.giantBulletsTimer = Math.max(state.giantBulletsTimer || 0, duration || 10);
        } else if (buffId === 'frenzy_x3') {
          state.frenzyTimer = Math.max(state.frenzyTimer || 0, duration || 8);
        } else if (buffId === 'mini_tank') {
          state.hasTank = true;
        } else if (buffId === 'battle_drone') {
          state.hasDrone = true;
        }
      }

      events?.emit?.('buff:trigger', {
        buffId,
        id: buffId,
        type: buffId,
        name: buffDef.ruName || data.label || buffId,
        ruName: buffDef.ruName || data.label || buffId,
        label: data.label || buffDef.label || buffId,
        duration,
        color: buffDef.color || data.color || 0xffb82b,
        x: gx,
        y: 2.0,
        z: 0,
        source: 'gate',
      });
      events?.emit?.('shake', { amount: 0.24, intensity: 0.24 });
    }
  }

  function popEnemyOnSquad(enemy) {
    if (!enemy || !enemy.active) return;
    if (enemies && typeof enemies.killEnemy === 'function') {
      enemies.killEnemy(enemy, { byExplosion: false, suppressExplosion: true });
      return;
    }
    if (enemies && typeof enemies.removeEnemy === 'function') {
      enemies.removeEnemy(enemy);
    } else {
      enemy.active = false;
      enemy.alive = false;
    }
    events?.emit?.('enemy:kill', {
      enemy,
      id: enemy.id,
      type: enemy.type,
      x: enemy.x,
      y: 0.8 * (enemy.scale || 1),
      z: enemy.z,
      color: enemy.isBomber ? 0xffaa1c : enemy.color || 0xff2a3b,
      coins: 0,
      score: 0,
      isBomber: Boolean(enemy.isBomber || enemy.type === 'bomber'),
      byExplosion: false,
    });
  }

  function update(dt) {
    if (state && state.phase && state.phase !== 'playing') {
      return;
    }

    // Auto-reset per-run guards when a fresh run starts even if collision.reset() wasn't called
    const nowTime = Number.isFinite(state?.time) ? state.time : -1;
    if (nowTime >= 0 && lastSeenTime >= 0 && nowTime + 0.05 < lastSeenTime) {
      localTriggeredPairIds.clear();
      consumedHazardIds.clear();
      gameOverSent = false;
    }
    if (nowTime >= 0) {
      lastSeenTime = nowTime;
    }
    if (state && state.squadCount > 0 && state.phase === 'playing') {
      gameOverSent = false;
    }

    const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.06) : 0.016;
    if (rocketShakeTimer > 0) {
      rocketShakeTimer = Math.max(0, rocketShakeTimer - stepDt);
    }

    const activeProjs = projectiles?.getActive?.() || EMPTY_ARRAY;
    const activeGates = gates?.getActive?.() || EMPTY_ARRAY;
    const rawBarrels = barrels?.getActive?.() || EMPTY_ARRAY;
    const activeEnemies = enemies?.getActive?.() || EMPTY_ARRAY;
    const rawBoss = boss?.getActive?.() || null;
    const bossObj = Array.isArray(rawBoss) ? rawBoss[0] || null : rawBoss;
    const bossAlive = Boolean(bossObj && bossObj.alive !== false && bossObj.active !== false);

    // -----------------------------------------------------------------------
    // Pre-pass: Build lightweight Z-windows & enemy Z-bins once per frame O(N)
    // -----------------------------------------------------------------------
    shootableGates.length = 0;
    let gateMinZ = Infinity;
    let gateMaxZ = -Infinity;
    for (let i = 0; i < activeGates.length; i++) {
      const g = activeGates[i];
      if (!g || !g.active || g.triggered || !g.shootable) continue;
      shootableGates.push(g);
      if (g.z < gateMinZ) gateMinZ = g.z;
      if (g.z > gateMaxZ) gateMaxZ = g.z;
    }
    const hasShootableGates = shootableGates.length > 0;

    activeBarrelsBuf.length = 0;
    let barrelMinZ = Infinity;
    let barrelMaxZ = -Infinity;
    for (let i = 0; i < rawBarrels.length; i++) {
      const b = rawBarrels[i];
      if (!b || !b.active || b.broken) continue;
      activeBarrelsBuf.push(b);
      if (b.z < barrelMinZ) barrelMinZ = b.z;
      if (b.z > barrelMaxZ) barrelMaxZ = b.z;
    }
    const hasBarrels = activeBarrelsBuf.length > 0;

    const enemyLen = activeEnemies.length;
    let hasEnemies = false;
    let enemyMinZ = Infinity;
    let enemyMaxZ = -Infinity;
    if (enemyLen > 0) {
      binHeads.fill(-1);
      ensureEnemyCapacity(enemyLen);
      for (let i = 0; i < enemyLen; i++) {
        const e = activeEnemies[i];
        if (!e || !e.active) continue;
        hasEnemies = true;
        if (e.z < enemyMinZ) enemyMinZ = e.z;
        if (e.z > enemyMaxZ) enemyMaxZ = e.z;
        const bin = zToBin(e.z);
        enemyNext[i] = binHeads[bin];
        binHeads[bin] = i;
      }
    }

    const bossHalfX = bossAlive
      ? Number.isFinite(bossObj.halfWidth)
        ? bossObj.halfWidth
        : Number.isFinite(bossObj.radius)
          ? bossObj.radius
          : 2.2
      : 0;
    const bossHalfZ = bossAlive
      ? Number.isFinite(bossObj.radius)
        ? bossObj.radius
        : 2.2
      : 0;

    // -----------------------------------------------------------------------
    // 1) Active Projectiles vs Enemies, Barrels, Shootable Gates, and Boss
    // -----------------------------------------------------------------------
    for (let i = 0; i < activeProjs.length; i++) {
      const p = activeProjs[i];
      if (!p || !p.active) continue;

      const pRad = Number.isFinite(p.radius) && p.radius > 0 ? p.radius : 0.24;
      const pPierce = Math.max(1, Number.isFinite(p.pierce) ? Math.round(p.pierce) : 1);
      const pAoe = Number.isFinite(p.aoe) && p.aoe > 0 ? p.aoe : 0;
      const pDmg = Number.isFinite(p.damage) ? p.damage : 10;
      const pKb = Number.isFinite(p.knockback) ? p.knockback : 0.55;
      const vx = Number.isFinite(p.vx) ? p.vx : 0;
      const vz = Number.isFinite(p.vz) ? p.vz : -72;

      // Swept Z-window prevents fast bullets/lasers from tunneling at 20-30fps
      const travelDt = Number.isFinite(p.age) && p.age > 0 ? Math.min(stepDt, p.age) : stepDt;
      const zEnd = p.z;
      const zStart = p.z - vz * travelDt;
      const zMin = zEnd < zStart ? zEnd : zStart;
      const zMax = zEnd > zStart ? zEnd : zStart;

      const hitSet = getHitSet(p);

      // 1A) Projectiles vs Enemies (O(1) Z-bin lookup)
      if (hasEnemies && zMax >= enemyMinZ - pRad - 1.0 && zMin <= enemyMaxZ + pRad + 1.0) {
        const binLo = zToBin(zMin - pRad - 0.85);
        const binHi = zToBin(zMax + pRad + 0.85);

        for (let bin = binLo; bin <= binHi && p.active; bin++) {
          let eIdx = binHeads[bin];
          while (eIdx !== -1 && p.active) {
            const e = activeEnemies[eIdx];
            eIdx = enemyNext[eIdx];

            if (!e || !e.active) continue;
            const eRad = Number.isFinite(e.radius) ? e.radius : 0.48;
            const hitDist = eRad + pRad;

            // Z-window cull before X-distance check
            if (e.z + hitDist < zMin || e.z - hitDist > zMax) continue;

            const px = interpXAtZ(p.x, vx, travelDt, zStart, zEnd, e.z);
            const dx = px - e.x;
            if (dx < -hitDist || dx > hitDist) continue;

            const cz = e.z < zMin ? zMin : e.z > zMax ? zMax : e.z;
            const dz = cz - e.z;
            if (dx * dx + dz * dz > hitDist * hitDist) continue;

            const hitKey = `e:${e.id}`;
            if (hitSet.has(hitKey)) continue;

            hitSet.add(hitKey);
            enemies?.hitEnemy?.(e, pDmg, pKb);

            if (pAoe > 0) {
              applyAoeSplash(
                e.x,
                e.z,
                pAoe,
                pDmg,
                pKb,
                p.type,
                e,
                hitSet,
                activeEnemies,
                hasEnemies,
                bossAlive ? bossObj : null
              );
            }

            if (hitSet.size >= pPierce) {
              projectiles?.deactivate?.(p);
              break;
            }
          }
        }
      }
      if (!p.active) continue;

      // 1B) Projectiles vs Barrels
      if (hasBarrels && zMax >= barrelMinZ - pRad - 1.5 && zMin <= barrelMaxZ + pRad + 1.5) {
        for (let bIdx = 0; bIdx < activeBarrelsBuf.length; bIdx++) {
          const b = activeBarrelsBuf[bIdx];
          if (!b || !b.active || b.broken) continue;

          const bHalfZ = Number.isFinite(b.halfDepth) ? b.halfDepth : (b.radius || 1.25) * 0.86;
          if (b.z + bHalfZ < zMin - pRad || b.z - bHalfZ > zMax + pRad) continue;

          const bHalfX = Number.isFinite(b.halfWidth) ? b.halfWidth : (b.radius || 1.25) * 0.92;
          const px = interpXAtZ(p.x, vx, travelDt, zStart, zEnd, b.z);
          if (Math.abs(px - b.x) > bHalfX + pRad) continue;

          const hitKey = `b:${b.id}`;
          if (hitSet.has(hitKey)) continue;

          hitSet.add(hitKey);
          barrels?.hitBarrel?.(b, pDmg);

          if (pAoe > 0) {
            applyAoeSplash(
              b.x,
              b.z,
              pAoe,
              pDmg,
              pKb,
              p.type,
              b,
              hitSet,
              activeEnemies,
              hasEnemies,
              bossAlive ? bossObj : null
            );
          }

          if (hitSet.size >= pPierce) {
            projectiles?.deactivate?.(p);
            break;
          }
        }
      }
      if (!p.active) continue;

      // 1C) Projectiles vs Shootable Gates (hits gate front face)
      if (hasShootableGates && zMax >= gateMinZ - pRad - 0.5 && zMin <= gateMaxZ + pRad + 0.5) {
        for (let gIdx = 0; gIdx < shootableGates.length; gIdx++) {
          const g = shootableGates[gIdx];
          if (!g || !g.active || g.triggered || !g.shootable) continue;

          if (g.z + GATE_FRONT_HALF_DEPTH < zMin - pRad || g.z - GATE_FRONT_HALF_DEPTH > zMax + pRad) {
            continue;
          }

          const gHalfW = Number.isFinite(g.halfWidth) ? g.halfWidth : (g.width || 4.3) * 0.5;
          const px = interpXAtZ(p.x, vx, travelDt, zStart, zEnd, g.z);
          if (Math.abs(px - g.x) > gHalfW + pRad) continue;

          const hitKey = `g:${g.id}`;
          if (hitSet.has(hitKey)) continue;

          hitSet.add(hitKey);
          gates?.hitGate?.(g, pDmg);

          if (pAoe > 0) {
            applyAoeSplash(
              px,
              g.z,
              pAoe,
              pDmg,
              pKb,
              p.type,
              null,
              hitSet,
              activeEnemies,
              hasEnemies,
              bossAlive ? bossObj : null
            );
          }

          if (hitSet.size >= pPierce) {
            projectiles?.deactivate?.(p);
            break;
          }
        }
      }
      if (!p.active) continue;

      // 1D) Projectiles vs Active Boss
      if (bossAlive && bossObj.alive !== false && bossObj.active !== false) {
        if (bossObj.z + bossHalfZ >= zMin - pRad && bossObj.z - bossHalfZ <= zMax + pRad) {
          const px = interpXAtZ(p.x, vx, travelDt, zStart, zEnd, bossObj.z);
          if (Math.abs(px - bossObj.x) <= bossHalfX + pRad) {
            const hitKey = `boss:${bossObj.id ?? 0}`;
            if (!hitSet.has(hitKey)) {
              hitSet.add(hitKey);
              damageBoss(bossObj, pDmg, px, Number.isFinite(p.y) ? p.y : 2.4, bossObj.z + bossHalfZ * 0.6);

              if (pAoe > 0) {
                applyAoeSplash(
                  px,
                  bossObj.z,
                  pAoe,
                  pDmg,
                  pKb,
                  p.type,
                  bossObj,
                  hitSet,
                  activeEnemies,
                  hasEnemies,
                  bossObj
                );
              }

              projectiles?.deactivate?.(p);
            }
          }
        }
      }
    }

    // -----------------------------------------------------------------------
    // 2) Player Squad vs Gates at z ≈ 0 (once per pairId, closest lane wins)
    // -----------------------------------------------------------------------
    const squadX = Number.isFinite(state?.squadX) ? state.squadX : 0;
    const rawSquadRad = squad?.getBoundingRadius?.();
    const squadRad = Number.isFinite(rawSquadRad) && rawSquadRad > 0 ? rawSquadRad : 0.55;
    const gateSquadPadX = clamp(squadRad * 0.45, 0.25, 0.65);

    gateCandidates.length = 0;
    gatePairBest.clear();

    for (let i = 0; i < activeGates.length; i++) {
      const g = activeGates[i];
      if (!g || !g.active || g.triggered) continue;
      if (g.z < GATE_TRIGGER_Z_MIN || g.z > GATE_TRIGGER_Z_MAX) continue;

      const gHalfW = Number.isFinite(g.halfWidth) ? g.halfWidth : (g.width || 4.3) * 0.5;
      const dx = Math.abs(squadX - g.x);
      if (dx > gHalfW + gateSquadPadX) continue;

      const pairId = g.pairId;
      if (pairId !== null && pairId !== undefined) {
        if (localTriggeredPairIds.has(pairId)) continue;
        const prevBest = gatePairBest.get(pairId);
        if (!prevBest || dx < prevBest.dx) {
          gatePairBest.set(pairId, { gate: g, dx });
        }
      } else {
        gateCandidates.push(g);
      }
    }

    gatePairBest.forEach((entry) => {
      gateCandidates.push(entry.gate);
    });

    for (let i = 0; i < gateCandidates.length; i++) {
      const g = gateCandidates[i];
      if (!g.active || g.triggered) continue;

      const pairId = g.pairId;
      if (pairId !== null && pairId !== undefined) {
        if (localTriggeredPairIds.has(pairId)) continue;
        localTriggeredPairIds.add(pairId);
      }

      const result = gates?.triggerGate ? gates.triggerGate(g) : g;
      if (!result) continue;

      if (!gates?.triggerGate) {
        g.active = false;
        g.triggered = true;
      }

      applyGateEffect(g, result);
      if (state && state.phase !== 'playing') return;
    }

    // -----------------------------------------------------------------------
    // 3) Player Squad vs Unbroken Barrels at z ≈ 0
    // -----------------------------------------------------------------------
    if (hasBarrels) {
      const barrelSquadPadX = clamp(squadRad * 0.62, 0.45, 1.35);

      for (let i = 0; i < activeBarrelsBuf.length; i++) {
        const b = activeBarrelsBuf[i];
        if (!b || !b.active || b.broken || b.collided) continue;
        if (b.z < BARREL_SQUAD_Z_MIN || b.z > BARREL_SQUAD_Z_MAX) continue;

        const bRad = Number.isFinite(b.radius) ? b.radius : 1.25;
        if (Math.abs(squadX - b.x) > bRad + barrelSquadPadX) continue;

        const loss = Number.isFinite(b.squadDamage)
          ? clamp(Math.round(b.squadDamage), 2, 5)
          : clamp(Math.round(2 + (b.maxHp || 200) / 320), 2, 5);

        if (barrels && typeof barrels.destroyBarrel === 'function') {
          barrels.destroyBarrel(b, {
            grantReward: false,
            crashed: true,
            fromSquadCollision: true,
          });
        } else {
          b.active = false;
          b.broken = true;
          b.collided = true;
        }

        applySquadDelta(-loss, 'barrel_crash', b.x, 0);

        events?.emit?.('player:hit', {
          source: 'barrel',
          damage: loss,
          x: b.x,
          y: 1.0,
          z: 0,
        });
        events?.emit?.('shake', { amount: 0.48, intensity: 0.48 });
        events?.emit?.('popup', {
          x: b.x,
          y: 1.65,
          z: 0,
          text: `-${loss}`,
          color: '#FF2B55',
          scale: 1.25,
        });

        if (checkGameOver('barrel_crash')) return;
      }
    }

    // -----------------------------------------------------------------------
    // 4) Player Squad vs Enemies at z ≈ 0 (Z-binned)
    // -----------------------------------------------------------------------
    if (hasEnemies) {
      const crowdHalfX = clamp(squadRad * 0.88, 0.55, 3.8);
      const crowdHalfZ = clamp(squadRad * 0.72, 0.65, 2.5);
      const squadZMin = -crowdHalfZ;
      const squadZMax = Math.min(1.65, crowdHalfZ * 0.78 + 0.35);

      const binLo = zToBin(squadZMin - 1.0);
      const binHi = zToBin(squadZMax + 1.0);

      let totalEnemyLoss = 0;
      let hitSumX = 0;
      let hitCount = 0;
      let anyBomber = false;
      const currentSquad = Number.isFinite(state?.squadCount) ? state.squadCount : 1;

      for (let bin = binLo; bin <= binHi; bin++) {
        let eIdx = binHeads[bin];
        while (eIdx !== -1) {
          const e = activeEnemies[eIdx];
          eIdx = enemyNext[eIdx];

          if (!e || !e.active) continue;
          const eRad = Number.isFinite(e.radius) ? e.radius : 0.48;

          // Z-window cull first
          if (e.z < squadZMin - eRad || e.z > squadZMax + eRad) continue;

          // X-distance check
          const dx = e.x - squadX;
          const maxX = crowdHalfX + eRad;
          if (dx < -maxX || dx > maxX) continue;

          // Elliptical crowd footprint check
          const maxZ = crowdHalfZ + eRad;
          const nx = dx / maxX;
          const nz = e.z / maxZ;
          if (nx * nx + nz * nz > 1.0) continue;

          const isBomber = Boolean(e.isBomber || e.type === 'bomber');
          const loss = isBomber
            ? 3
            : Number.isFinite(e.squadDamage) && e.squadDamage > 0
              ? Math.round(e.squadDamage)
              : 1;

          popEnemyOnSquad(e);

          totalEnemyLoss += loss;
          hitSumX += e.x;
          hitCount++;
          if (isBomber) anyBomber = true;

          // Stop absorbing more enemies once the squad is already wiped out this frame
          if (currentSquad - totalEnemyLoss <= 0) {
            break;
          }
        }
        if (currentSquad - totalEnemyLoss <= 0) {
          break;
        }
      }

      if (totalEnemyLoss > 0) {
        const hitX = hitCount > 0 ? hitSumX / hitCount : squadX;
        applySquadDelta(-totalEnemyLoss, anyBomber ? 'bomber' : 'enemy', hitX, 0);

        events?.emit?.('player:hit', {
          source: anyBomber ? 'bomber' : 'enemy',
          damage: totalEnemyLoss,
          x: hitX,
          y: 1.0,
          z: 0,
        });
        events?.emit?.('shake', {
          amount: anyBomber ? 0.45 : Math.min(0.34, 0.14 + totalEnemyLoss * 0.045),
          intensity: anyBomber ? 0.45 : Math.min(0.34, 0.14 + totalEnemyLoss * 0.045),
        });
        events?.emit?.('popup', {
          x: hitX,
          y: 1.65,
          z: 0,
          text: `-${totalEnemyLoss}`,
          color: '#FF2B55',
          scale: anyBomber ? 1.35 : 1.12,
        });

        if (checkGameOver(anyBomber ? 'bomber' : 'enemy_collision')) return;
      }
    }

    // -----------------------------------------------------------------------
    // 5) Boss Lane Hazards vs squadX
    // -----------------------------------------------------------------------
    if (boss && typeof boss.getActiveHazards === 'function') {
      const hazards = boss.getActiveHazards();
      if (hazards && hazards.length > 0) {
        const hazardSquadPadX = clamp(squadRad * 0.25, 0.35, 0.65);

        for (let i = 0; i < hazards.length; i++) {
          const h = hazards[i];
          if (!h || h.active === false || h.damaging === false || h.hitPlayer || h.consumed) {
            continue;
          }
          if (h.id !== undefined && consumedHazardIds.has(h.id)) continue;

          // Z-window check: lane beams span [zMin, zMax]; thrown orbs travel along h.z
          const isBeam = h.type === 'lane_beam' || h.type === 'beam' || h.type === 'laser';
          if (isBeam) {
            const zMinH = Number.isFinite(h.zMin) ? h.zMin : -30;
            const zMaxH = Number.isFinite(h.zMax) ? h.zMax : 4.5;
            if (zMaxH < -1.0 || zMinH > 1.0) continue;
          } else if (Number.isFinite(h.z)) {
            const orbRad = Number.isFinite(h.radius) ? Math.min(h.radius, 1.4) : 1.0;
            if (h.z < -1.2 - orbRad || h.z > 1.2 + orbRad) continue;
          }

          // X-distance check against squadX
          const hHalfW = Number.isFinite(h.halfWidth)
            ? h.halfWidth
            : Number.isFinite(h.width)
              ? h.width * 0.5
              : Number.isFinite(h.radius)
                ? h.radius
                : 1.3;

          if (Math.abs(squadX - h.x) > hHalfW + hazardSquadPadX) continue;

          // Consume hazard so it never hits more than once
          if (h.id !== undefined) consumedHazardIds.add(h.id);
          if (typeof h.consume === 'function') {
            h.consume();
          } else {
            h.hitPlayer = true;
            h.consumed = true;
          }

          const loss = Number.isFinite(h.damage) && h.damage > 0 ? Math.round(h.damage) : 5;
          applySquadDelta(-loss, 'boss_hazard', squadX, 0);

          events?.emit?.('player:hit', {
            source: 'boss_hazard',
            hazardType: h.type || 'hazard',
            damage: loss,
            x: squadX,
            y: 1.1,
            z: 0,
          });
          events?.emit?.('shake', { amount: 0.52, intensity: 0.52 });
          events?.emit?.('popup', {
            x: squadX,
            y: 2.0,
            z: 0,
            text: `-${loss}`,
            color: '#FF2B55',
            scale: 1.35,
          });

          if (checkGameOver('boss_hazard')) return;
        }
      }
    }

    // Final safety check in case squad hit 0 externally
    checkGameOver('squad_wiped');
  }

  function dispose() {
    unsubGameOver?.();
    unsubGameStart?.();
    reset();
  }

  return {
    update,
    reset,
    dispose,
  };
}

export default createCollision;
