// Война за трон (Throne Rush) — Royal Active Skills & Boss Loot Chests
// Owns:
//   1) Королевский Вихрь (triggerWhirlwind): expanding 4.8u golden 3D blade-ring + AoE damage/knockback + camera jolt
//   2) Боевой Рог «ЗА ТРОН!» (triggerRally): 5s golden tower auras + +45% archer fire-rate boost (getFireRateBoost)
//   3) Лут-сундуки с золотом (spawnLootChest): boss drop chests that burst into a 25-coin golden fountain on pickup
// Strict mobile 60 FPS budget: 0 shadow flags, <= 400 tris worst-case across all simultaneous effects, zero per-frame GC.

import * as THREE from '../../vendor/three.module.min.js';
import { KING_CFG, MAP, PADS, TOWER_TIERS, COLORS } from '../config.js';
import { EVENTS } from '../events.js';

const WHIRLWIND_DURATION = 0.45;
const WHIRLWIND_RADIUS = KING_CFG.whirlwindRadius || 4.8;
const WHIRLWIND_COOLDOWN = KING_CFG.whirlwindCooldown || 6.0;
const WHIRLWIND_DAMAGE = KING_CFG.whirlwindDamage || 120;
const WHIRLWIND_KNOCKBACK = KING_CFG.whirlwindKnockback || 8.5;

const RALLY_DURATION = 5.0;
const RALLY_COOLDOWN = 14.0;
const RALLY_FIRE_RATE_BOOST = 1.45; // +45% tower firing speed
const RALLY_RING_DURATION = 0.65;

const MAX_AURA_INSTANCES = 6;
const MAX_CHESTS = 2;
const CHEST_PICKUP_RADIUS = 2.35;
const CHEST_COIN_FOUNTAIN = 25;
const CHEST_OPEN_DURATION = 0.38;

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

function fallbackGroundY(x, z) {
  const plateau = MAP.plateau;
  const stairs = MAP.stairs;
  const ledge = MAP.outpostLedge;

  if (z <= plateau.maxZ) return plateau.y;
  if (z <= stairs.maxZ && x >= stairs.minX - 0.3 && x <= stairs.maxX + 0.3) {
    const t = clamp((z - stairs.minZ) / Math.max(0.001, stairs.maxZ - stairs.minZ), 0, 1);
    return stairs.topY + (stairs.bottomY - stairs.topY) * t;
  }
  if (
    ledge &&
    Math.abs(x - ledge.x) <= ledge.width * 0.52 &&
    Math.abs(z - ledge.z) <= ledge.depth * 0.52
  ) {
    return ledge.y;
  }
  return MAP.valley ? MAP.valley.y : 0;
}

/**
 * Pure Three.js non-indexed vertex-colored geometry merger (0 external addons).
 */
function mergeColoredParts(parts) {
  const chunks = [];
  let totalVerts = 0;

  const mat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scl = new THREE.Vector3();
  const col = new THREE.Color();

  for (let i = 0; i < parts.length; i += 1) {
    const p = parts[i];
    const src = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();

    pos.set(p.x || 0, p.y || 0, p.z || 0);
    euler.set(p.rx || 0, p.ry || 0, p.rz || 0);
    quat.setFromEuler(euler);
    scl.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
    mat.compose(pos, quat, scl);
    src.applyMatrix4(mat);

    if (!src.getAttribute('normal')) src.computeVertexNormals();
    const posArr = src.getAttribute('position').array;
    const normArr = src.getAttribute('normal').array;
    const count = posArr.length / 3;

    col.setHex(p.color ?? 0xffffff);
    chunks.push({ posArr, normArr, count, r: col.r, g: col.g, b: col.b });
    totalVerts += count;

    p.geo.dispose();
    src.dispose();
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    const c = chunks[i];
    positions.set(c.posArr, offset * 3);
    normals.set(c.normArr, offset * 3);
    for (let v = 0; v < c.count; v += 1) {
      const idx = (offset + v) * 3;
      colors[idx] = c.r;
      colors[idx + 1] = c.g;
      colors[idx + 2] = c.b;
    }
    offset += c.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Builds the 36-tri golden Rally tower aura geometry (top halo ring + open glowing band).
 */
function buildRallyAuraGeometry() {
  const ring = new THREE.RingGeometry(1.32, 1.92, 10, 1);
  ring.rotateX(-Math.PI / 2);
  const band = new THREE.CylinderGeometry(1.52, 1.84, 0.92, 8, 1, true);
  return mergeColoredParts([
    { geo: ring, y: 0.46, color: 0xffe478 },
    { geo: band, y: 0.0, color: 0xffc830 },
  ]);
}

/**
 * Builds the 36-tri stylized medieval treasure chest base (oak body + gold trim + front clasp).
 */
function buildChestBaseGeometry() {
  return mergeColoredParts([
    { geo: new THREE.BoxGeometry(1.08, 0.56, 0.74), y: 0.28, color: 0x8b4f24 },
    { geo: new THREE.BoxGeometry(1.14, 0.11, 0.80), y: 0.54, color: 0xffd23f },
    { geo: new THREE.BoxGeometry(0.22, 0.24, 0.09), y: 0.44, z: 0.39, color: 0xffe678 },
  ]);
}

/**
 * Builds the 12-tri hinged treasure chest lid pivoted cleanly along its rear hinge edge (z = -0.37).
 */
function buildChestLidGeometry() {
  const lid = new THREE.BoxGeometry(1.14, 0.24, 0.78);
  lid.translate(0, 0.12, 0.39);
  return lid;
}

export function createRoyalSkills({ scene, state, events, map, towers } = {}) {
  const group = new THREE.Group();
  group.name = 'RoyalSkillsGroup';
  if (scene) {
    scene.add(group);
  }

  // Reusable scratch transforms (zero per-frame allocations)
  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyEuler = new THREE.Euler();
  const dummyScale = new THREE.Vector3();
  const dummyMatrix = new THREE.Matrix4();

  // ---- 1) Royal Whirlwind 3D Golden Blade-Ring (56 tris total, 0 shadow flags) ----
  const whirlwindGroup = new THREE.Group();
  whirlwindGroup.name = 'WhirlwindBladeRing';
  whirlwindGroup.visible = false;

  const wwOuterGeo = new THREE.RingGeometry(0.55, 1.0, 16, 1);
  wwOuterGeo.rotateX(-Math.PI / 2);
  const wwOuterMat = new THREE.MeshBasicMaterial({
    color: COLORS.crownGold || 0xffd23f,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wwOuterMesh = new THREE.Mesh(wwOuterGeo, wwOuterMat);
  wwOuterMesh.castShadow = false;
  wwOuterMesh.receiveShadow = false;
  whirlwindGroup.add(wwOuterMesh);

  const wwArcGeo = new THREE.RingGeometry(0.76, 1.04, 12, 1, 0, Math.PI * 1.4);
  wwArcGeo.rotateX(-Math.PI / 2);
  const wwArcMat = new THREE.MeshBasicMaterial({
    color: 0xfff7cc,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wwArcMesh = new THREE.Mesh(wwArcGeo, wwArcMat);
  wwArcMesh.position.y = 0.06;
  wwArcMesh.castShadow = false;
  wwArcMesh.receiveShadow = false;
  whirlwindGroup.add(wwArcMesh);

  group.add(whirlwindGroup);

  // ---- 2) War Horn Rally («ЗА ТРОН!») Tower Auras (1 InstancedMesh, 36 tris/tower, 0 shadows) ----
  const rallyAuraGeo = buildRallyAuraGeometry();
  const rallyAuraMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rallyAurasMesh = new THREE.InstancedMesh(rallyAuraGeo, rallyAuraMat, MAX_AURA_INSTANCES);
  rallyAurasMesh.name = 'RallyTowerAuras';
  rallyAurasMesh.count = 0;
  rallyAurasMesh.visible = false;
  rallyAurasMesh.frustumCulled = false;
  rallyAurasMesh.castShadow = false;
  rallyAurasMesh.receiveShadow = false;
  rallyAurasMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(rallyAurasMesh);

  // Brief expanding golden battle-horn pulse ring around King when Rally fires (24 tris)
  const rallyRingGeo = new THREE.RingGeometry(0.62, 1.0, 12, 1);
  rallyRingGeo.rotateX(-Math.PI / 2);
  const rallyRingMat = new THREE.MeshBasicMaterial({
    color: COLORS.padLime || 0xc6ff2e,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rallyKingRing = new THREE.Mesh(rallyRingGeo, rallyRingMat);
  rallyKingRing.name = 'RallyKingPulse';
  rallyKingRing.visible = false;
  rallyKingRing.castShadow = false;
  rallyKingRing.receiveShadow = false;
  group.add(rallyKingRing);

  // ---- 3) Boss Golden Loot Chests Pool (MAX_CHESTS = 2, 68 tris/chest, 0 shadow flags) ----
  const chestBaseGeo = buildChestBaseGeometry();
  const chestBaseMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const chestLidGeo = buildChestLidGeometry();
  const chestLidMat = new THREE.MeshLambertMaterial({ color: 0xb66a2c });
  const chestBeaconGeo = new THREE.RingGeometry(0.85, 1.24, 10, 1);
  chestBeaconGeo.rotateX(-Math.PI / 2);
  const chestBeaconMat = new THREE.MeshBasicMaterial({
    color: COLORS.coinGold || 0xffd23f,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const chestPool = [];
  for (let i = 0; i < MAX_CHESTS; i += 1) {
    const root = new THREE.Group();
    root.name = `LootChest_${i}`;
    root.visible = false;

    const bodyPivot = new THREE.Group();
    const baseMesh = new THREE.Mesh(chestBaseGeo, chestBaseMat);
    baseMesh.castShadow = false;
    baseMesh.receiveShadow = false;
    bodyPivot.add(baseMesh);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.56, -0.37);
    const lidMesh = new THREE.Mesh(chestLidGeo, chestLidMat);
    lidMesh.castShadow = false;
    lidMesh.receiveShadow = false;
    lidPivot.add(lidMesh);
    bodyPivot.add(lidPivot);
    root.add(bodyPivot);

    const beaconMesh = new THREE.Mesh(chestBeaconGeo, chestBeaconMat);
    beaconMesh.position.y = 0.08;
    beaconMesh.castShadow = false;
    beaconMesh.receiveShadow = false;
    root.add(beaconMesh);

    group.add(root);

    chestPool.push({
      id: i,
      active: false,
      opening: false,
      x: 0,
      y: 0,
      z: 0,
      groundY: 0,
      vy: 0,
      goldAmount: CHEST_COIN_FOUNTAIN,
      age: 0,
      openAge: 0,
      spawnedAt: -99,
      root,
      bodyPivot,
      lidPivot,
      beaconMesh,
    });
  }

  // ---- Runtime State ----
  let elapsed = 0;
  let whirlwindAnim = 0;
  let whirlwindCd = 0;
  let whirlwindX = 0;
  let whirlwindY = 2.0;
  let whirlwindZ = 0;
  let lastExternalWhirlwindAt = -99;

  let rallyTimer = 0;
  let rallyCd = 0;
  let rallyRingAnim = 0;
  let rallyRingX = 0;
  let rallyRingY = 2.0;
  let rallyRingZ = 0;

  let lastKingPos = { x: MAP.kingStart.x, y: MAP.kingStart.y, z: MAP.kingStart.z };
  let lastHordeRef = null;
  let lastFxRef = null;

  // Track which tower pads are currently built so Rally lights golden auras over all active towers
  const TOWER_AURA_TYPES = new Set(['archer_tower', 'catapult', 'barracks']);
  const builtTowerIds = new Set();

  function initBuiltTowers() {
    builtTowerIds.clear();
    for (let i = 0; i < PADS.length; i += 1) {
      const p = PADS[i];
      if (p.builtOnStart && TOWER_AURA_TYPES.has(p.type)) {
        builtTowerIds.add(p.id);
      }
    }
  }
  initBuiltTowers();

  function sampleGroundY(x, z) {
    if (map && typeof map.getGroundY === 'function') {
      const y = map.getGroundY(x, z);
      if (Number.isFinite(y)) return y;
    }
    return fallbackGroundY(x, z);
  }

  function clampReachablePos(x, z) {
    if (map && typeof map.clampKingPos === 'function') {
      const p = map.clampKingPos(x, z);
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) {
        return { x: p.x, y: Number.isFinite(p.y) ? p.y : sampleGroundY(p.x, p.z), z: p.z };
      }
    }
    const cx = clamp(Number.isFinite(x) ? x : 0, -12.0, 12.0);
    const cz = clamp(Number.isFinite(z) ? z : 8.0, -12.0, 19.5);
    return { x: cx, y: sampleGroundY(cx, cz), z: cz };
  }

  function computeWhirlwindDamage() {
    const keepLv = Math.max(1, Math.min(3, Math.floor(state?.keepLevel || 1)));
    const keepMult =
      keepLv === 3
        ? TOWER_TIERS.keep_upgrade?.[2]?.kingDamageMult || 1.75
        : keepLv === 2
          ? TOWER_TIERS.keep_upgrade?.[1]?.kingDamageMult || 1.35
          : 1.0;
    const swordMult = Number.isFinite(state?.swordDamageMult)
      ? state.swordDamageMult
      : Number.isFinite(state?.swordMult)
        ? state.swordMult
        : 1.0;
    return Math.round(WHIRLWIND_DAMAGE * keepMult * Math.max(0.5, swordMult));
  }

  function syncRallyState() {
    if (!state) return;
    state.rallyTimer = rallyTimer;
    state.rallyActive = rallyTimer > 0;
    state.rallyCd = rallyCd;
    state.rallyMaxCd = RALLY_COOLDOWN;
    state.rallyFireRateBoost = rallyTimer > 0 ? RALLY_FIRE_RATE_BOOST : 1.0;
  }

  function startWhirlwindVisual(x, y, z) {
    whirlwindX = x;
    whirlwindY = y;
    whirlwindZ = z;
    whirlwindAnim = WHIRLWIND_DURATION;
    whirlwindGroup.visible = true;
    whirlwindGroup.position.set(x, y + 0.52, z);
    whirlwindGroup.scale.setScalar(0.65);
    wwOuterMat.opacity = 0.88;
    wwArcMat.opacity = 0.95;
  }

  // ---- Public API: 1) Royal Whirlwind ----
  function triggerWhirlwind(kingPos, horde, combatFx, opts = null) {
    const force = Boolean(opts && opts.force);
    const pos = kingPos || lastKingPos;
    const kx = Number.isFinite(pos?.x) ? pos.x : Number.isFinite(state?.kingX) ? state.kingX : 0;
    const kz = Number.isFinite(pos?.z) ? pos.z : Number.isFinite(state?.kingZ) ? state.kingZ : 0;
    const ky = Number.isFinite(pos?.y) ? pos.y : sampleGroundY(kx, kz);

    // If king.js already fired 'king:whirlwind' moments ago, visual is already running — avoid double AoE damage
    if (!force && elapsed - lastExternalWhirlwindAt < 0.09) {
      return true;
    }

    if (!force && whirlwindCd > 0) return false;
    if (!force && state && state.phase && state.phase !== 'playing') return false;
    if (!force && pos && pos.alive === false) return false;

    whirlwindCd = WHIRLWIND_COOLDOWN;
    if (state) {
      state.whirlwindCd = whirlwindCd;
      state.whirlwindMaxCd = WHIRLWIND_COOLDOWN;
    }

    startWhirlwindVisual(kx, ky, kz);

    const activeHorde = horde || lastHordeRef;
    const activeFx = combatFx || lastFxRef;
    const dmg = computeWhirlwindDamage();

    if (activeHorde && typeof activeHorde.damageArea === 'function') {
      activeHorde.damageArea(kx, kz, WHIRLWIND_RADIUS, dmg, WHIRLWIND_KNOCKBACK, activeFx);
    }

    if (activeFx) {
      activeFx.spawnSlashRing?.(kx, ky + 0.25, kz, WHIRLWIND_RADIUS, COLORS.crownGold || 0xffd23f);
      activeFx.spawnBurst?.(kx, ky + 0.65, kz, COLORS.crownGold || 0xffd23f, 14, 7.6);
    }

    // Emitting EVENTS.KING_WHIRLWIND drives scene.js camera jolt, audio.js steel cyclone & vfx_popups 'ВИХРЬ!'
    events?.emit(EVENTS.KING_WHIRLWIND, {
      x: kx,
      y: ky,
      z: kz,
      radius: WHIRLWIND_RADIUS,
      damage: dmg,
      fromSkills: true,
    });

    return true;
  }

  // ---- Public API: 2) War Horn Rally («ЗА ТРОН!») ----
  function triggerRally(force = false) {
    if (!force && rallyCd > 0) return false;
    if (!force && state && state.phase && state.phase !== 'playing') return false;

    rallyTimer = RALLY_DURATION;
    rallyCd = RALLY_COOLDOWN;
    syncRallyState();

    rallyRingX = Number.isFinite(lastKingPos?.x)
      ? lastKingPos.x
      : Number.isFinite(state?.kingX)
        ? state.kingX
        : 0;
    rallyRingZ = Number.isFinite(lastKingPos?.z)
      ? lastKingPos.z
      : Number.isFinite(state?.kingZ)
        ? state.kingZ
        : MAP.kingStart.z;
    rallyRingY = Number.isFinite(lastKingPos?.y)
      ? lastKingPos.y
      : sampleGroundY(rallyRingX, rallyRingZ);

    rallyRingAnim = RALLY_RING_DURATION;
    rallyKingRing.visible = true;
    rallyKingRing.position.set(rallyRingX, rallyRingY + 0.35, rallyRingZ);
    rallyKingRing.scale.setScalar(0.7);
    rallyRingMat.opacity = 0.9;

    if (lastFxRef) {
      lastFxRef.spawnSlashRing?.(
        rallyRingX,
        rallyRingY + 0.25,
        rallyRingZ,
        5.4,
        COLORS.padLime || 0xc6ff2e
      );
      lastFxRef.spawnBurst?.(
        rallyRingX,
        rallyRingY + 1.1,
        rallyRingZ,
        COLORS.crownGold || 0xffd23f,
        12,
        6.2
      );
    }

    // Immediate first frame tower aura placement so visual appears on same tick
    updateRallyAuras(0, null);

    events?.emit('king:rally', {
      x: rallyRingX,
      y: rallyRingY,
      z: rallyRingZ,
      duration: RALLY_DURATION,
      boost: RALLY_FIRE_RATE_BOOST,
      text: 'ЗА ТРОН!',
    });

    return true;
  }

  function getFireRateBoost() {
    return rallyTimer > 0 ? RALLY_FIRE_RATE_BOOST : 1.0;
  }

  function getRallyState() {
    return {
      active: rallyTimer > 0,
      timer: rallyTimer,
      duration: RALLY_DURATION,
      cooldown: rallyCd,
      maxCooldown: RALLY_COOLDOWN,
      boost: getFireRateBoost(),
    };
  }

  // ---- Public API: 3) Boss Golden Loot Chests ----
  function spawnLootChest(x, z, goldAmount = CHEST_COIN_FOUNTAIN) {
    const pos = clampReachablePos(x, z);
    const amount = Math.max(1, Math.round(Number.isFinite(goldAmount) ? goldAmount : CHEST_COIN_FOUNTAIN));

    // Deduplicate simultaneous spawns at the exact same spot (e.g. if both boss:kill listener & game.js call it)
    for (let i = 0; i < chestPool.length; i += 1) {
      const c = chestPool[i];
      if (
        c.active &&
        !c.opening &&
        elapsed - c.spawnedAt < 0.2 &&
        Math.hypot(c.x - pos.x, c.z - pos.z) < 1.2
      ) {
        return c;
      }
    }

    // Acquire free slot, or recycle oldest chest safely (crediting its gold so 0 gold is lost)
    let slot = null;
    for (let i = 0; i < chestPool.length; i += 1) {
      if (!chestPool[i].active) {
        slot = chestPool[i];
        break;
      }
    }
    if (!slot) {
      slot = chestPool[0];
      for (let i = 1; i < chestPool.length; i += 1) {
        if (chestPool[i].age > slot.age) slot = chestPool[i];
      }
      if (!slot.opening && state) {
        state.coins = (state.coins || 0) + slot.goldAmount;
        state.totalCoinsEarned = (state.totalCoinsEarned || 0) + slot.goldAmount;
      }
    }

    slot.active = true;
    slot.opening = false;
    slot.x = pos.x;
    slot.z = pos.z;
    slot.groundY = pos.y;
    slot.y = pos.y + 0.55;
    slot.vy = 7.4;
    slot.goldAmount = amount;
    slot.age = 0;
    slot.openAge = 0;
    slot.spawnedAt = elapsed;

    slot.root.visible = true;
    slot.root.position.set(slot.x, slot.groundY, slot.z);
    slot.bodyPivot.position.set(0, 0.55, 0);
    slot.bodyPivot.rotation.set(0, 0.35, 0);
    slot.bodyPivot.scale.setScalar(1);
    slot.lidPivot.rotation.x = 0;
    slot.beaconMesh.visible = true;
    slot.beaconMesh.scale.setScalar(1);

    if (lastFxRef) {
      lastFxRef.spawnBurst?.(slot.x, slot.groundY + 0.6, slot.z, COLORS.coinGold || 0xffd23f, 10, 5.4);
    }

    return slot;
  }

  function openChest(chest, combatFx) {
    if (!chest || !chest.active || chest.opening) return;
    chest.opening = true;
    chest.openAge = 0;
    chest.beaconMesh.visible = false;

    const fx = combatFx || lastFxRef;
    const totalGold = chest.goldAmount;
    const coinPieces = CHEST_COIN_FOUNTAIN; // Always erupts in a juicy 25-coin golden fountain!

    if (fx && typeof fx.spawnCoin === 'function') {
      const baseVal = Math.max(1, Math.floor(totalGold / coinPieces));
      let remainder = Math.max(0, totalGold - baseVal * coinPieces);

      for (let i = 0; i < coinPieces; i += 1) {
        const angle = (i / coinPieces) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const spread = 0.45 + Math.random() * 1.35;
        const cx = chest.x + Math.cos(angle) * spread;
        const cz = chest.z + Math.sin(angle) * spread;
        const cy = chest.groundY + 0.85 + Math.random() * 0.65;
        const val = baseVal + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder -= 1;
        fx.spawnCoin(cx, cy, cz, val);
      }
      fx.spawnSlashRing?.(chest.x, chest.groundY + 0.22, chest.z, 3.2, COLORS.coinGold || 0xffd23f);
      fx.spawnBurst?.(chest.x, chest.groundY + 0.85, chest.z, COLORS.coinGold || 0xffd23f, 16, 7.8);
    } else if (state) {
      state.coins = (state.coins || 0) + totalGold;
      state.totalCoinsEarned = (state.totalCoinsEarned || 0) + totalGold;
      events?.emit(EVENTS.COIN_COLLECT, {
        value: totalGold,
        x: chest.x,
        y: chest.groundY + 0.8,
        z: chest.z,
      });
    }

    events?.emit('chest:open', {
      x: chest.x,
      y: chest.groundY + 0.9,
      z: chest.z,
      gold: totalGold,
      amount: totalGold,
      value: totalGold,
      coins: coinPieces,
    });
  }

  function getActiveChests() {
    const out = [];
    for (let i = 0; i < chestPool.length; i += 1) {
      const c = chestPool[i];
      if (c.active && !c.opening) {
        out.push({ x: c.x, y: c.groundY, z: c.z, goldAmount: c.goldAmount });
      }
    }
    return out;
  }

  // ---- Tower Auras Helper ----
  function updateRallyAuras(dt, towersRef) {
    if (rallyTimer <= 0) {
      rallyAurasMesh.count = 0;
      rallyAurasMesh.visible = false;
      return;
    }

    const activeTowers = towersRef || towers;
    let writeIdx = 0;
    const pulse = 1.0 + Math.sin(elapsed * 8.5) * 0.08;
    const spin = elapsed * 2.1;

    if (activeTowers && typeof activeTowers.getPads === 'function') {
      const pads = activeTowers.getPads();
      for (let i = 0; i < pads.length && writeIdx < MAX_AURA_INSTANCES; i += 1) {
        const p = pads[i];
        if (!p || !TOWER_AURA_TYPES.has(p.type) || !(p.level >= 1 || p.built)) continue;
        const heightOffset = p.type === 'archer_tower' ? 3.25 : 2.35;
        dummyPos.set(p.x, (Number.isFinite(p.y) ? p.y : sampleGroundY(p.x, p.z)) + heightOffset, p.z);
        dummyEuler.set(0, spin + writeIdx * 0.7, 0);
        dummyQuat.setFromEuler(dummyEuler);
        dummyScale.set(pulse, 0.95 + Math.sin(elapsed * 6.5 + writeIdx) * 0.12, pulse);
        dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
        rallyAurasMesh.setMatrixAt(writeIdx, dummyMatrix);
        writeIdx += 1;
      }
    } else {
      for (let i = 0; i < PADS.length && writeIdx < MAX_AURA_INSTANCES; i += 1) {
        const p = PADS[i];
        if (!builtTowerIds.has(p.id)) continue;
        const heightOffset = p.type === 'archer_tower' ? 3.25 : 2.35;
        dummyPos.set(p.x, p.y + heightOffset, p.z);
        dummyEuler.set(0, spin + writeIdx * 0.7, 0);
        dummyQuat.setFromEuler(dummyEuler);
        dummyScale.set(pulse, 0.95 + Math.sin(elapsed * 6.5 + writeIdx) * 0.12, pulse);
        dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
        rallyAurasMesh.setMatrixAt(writeIdx, dummyMatrix);
        writeIdx += 1;
      }
    }

    rallyAurasMesh.count = writeIdx;
    rallyAurasMesh.visible = writeIdx > 0;
    if (writeIdx > 0) {
      // Fade cleanly during final 0.5s of Rally buff
      rallyAuraMat.opacity = rallyTimer < 0.5 ? (rallyTimer / 0.5) * 0.65 : 0.55 + Math.sin(elapsed * 9) * 0.1;
      rallyAurasMesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ---- Per-Frame Update ----
  function update(dt, kingPos, horde, combatFx, towersRef = null) {
    if (state && state.phase === 'paused') return;
    const stepDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    if (stepDt <= 0) return;

    elapsed += stepDt;
    if (kingPos && Number.isFinite(kingPos.x) && Number.isFinite(kingPos.z)) {
      lastKingPos = kingPos;
    }
    if (horde) lastHordeRef = horde;
    if (combatFx) lastFxRef = combatFx;

    // 1) Cooldowns & active buff timers
    if (whirlwindCd > 0) {
      whirlwindCd = Math.max(0, whirlwindCd - stepDt);
    }
    if (rallyCd > 0) {
      rallyCd = Math.max(0, rallyCd - stepDt);
    }
    if (rallyTimer > 0) {
      rallyTimer = Math.max(0, rallyTimer - stepDt);
    }
    syncRallyState();

    // 2) Animate Whirlwind 3D golden blade-ring expanding to 4.8 units
    if (whirlwindAnim > 0) {
      whirlwindAnim = Math.max(0, whirlwindAnim - stepDt);
      const t = 1 - whirlwindAnim / WHIRLWIND_DURATION; // 0 -> 1
      const easeOut = 1 - (1 - t) * (1 - t) * (1 - t);
      const radius = 0.65 + (WHIRLWIND_RADIUS - 0.65) * easeOut;

      // Follow king briefly during initial spin impulse
      if (t < 0.35 && kingPos && Number.isFinite(kingPos.x) && Number.isFinite(kingPos.z)) {
        whirlwindX = kingPos.x;
        whirlwindZ = kingPos.z;
        whirlwindY = Number.isFinite(kingPos.y) ? kingPos.y : sampleGroundY(whirlwindX, whirlwindZ);
      }

      whirlwindGroup.position.set(whirlwindX, whirlwindY + 0.52 + t * 0.2, whirlwindZ);
      whirlwindGroup.scale.set(radius, 1, radius);
      whirlwindGroup.rotation.y += stepDt * 18.0;
      wwArcMesh.rotation.y += stepDt * 10.0;

      const fade = t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;
      wwOuterMat.opacity = clamp(fade * 0.85, 0, 1);
      wwArcMat.opacity = clamp(fade * 0.95, 0, 1);

      if (whirlwindAnim <= 0) {
        whirlwindGroup.visible = false;
      }
    }

    // 3) Animate Rally golden tower auras + King war-horn pulse ring
    updateRallyAuras(stepDt, towersRef);

    if (rallyRingAnim > 0) {
      rallyRingAnim = Math.max(0, rallyRingAnim - stepDt);
      const t = 1 - rallyRingAnim / RALLY_RING_DURATION;
      const r = 0.7 + 7.5 * (1 - (1 - t) * (1 - t));
      rallyKingRing.position.set(rallyRingX, rallyRingY + 0.35 + t * 0.3, rallyRingZ);
      rallyKingRing.scale.set(r, 1, r);
      rallyRingMat.opacity = (1 - t) * 0.85;
      if (rallyRingAnim <= 0) {
        rallyKingRing.visible = false;
      }
    }

    // 4) Update Boss Golden Loot Chests (bounce, bob, King pickup -> 25-coin fountain)
    const kx = Number.isFinite(kingPos?.x) ? kingPos.x : lastKingPos.x;
    const kz = Number.isFinite(kingPos?.z) ? kingPos.z : lastKingPos.z;
    const canPickup = !kingPos || kingPos.alive !== false;

    for (let i = 0; i < chestPool.length; i += 1) {
      const c = chestPool[i];
      if (!c.active) continue;
      c.age += stepDt;

      if (c.opening) {
        c.openAge += stepDt;
        const t = clamp(c.openAge / CHEST_OPEN_DURATION, 0, 1);
        c.lidPivot.rotation.x = -1.55 * Math.min(1, t * 2.2);
        const popScale = t < 0.35 ? 1 + t * 0.65 : Math.max(0.01, (1 - (t - 0.35) / 0.65) * 1.22);
        c.bodyPivot.scale.setScalar(popScale);
        c.bodyPivot.position.y = t * 0.65;
        if (c.openAge >= CHEST_OPEN_DURATION) {
          c.active = false;
          c.opening = false;
          c.root.visible = false;
        }
        continue;
      }

      // Initial landing bounce physics
      if (c.y > c.groundY || c.vy > 0) {
        c.vy -= 22.0 * stepDt;
        c.y += c.vy * stepDt;
        if (c.y <= c.groundY) {
          c.y = c.groundY;
          c.vy = Math.abs(c.vy) > 2.0 ? Math.abs(c.vy) * 0.35 : 0;
        }
      }

      const localH = Math.max(0, c.y - c.groundY);
      const bob = c.vy === 0 && localH < 0.02 ? Math.abs(Math.sin(c.age * 4.5)) * 0.14 : 0;
      c.bodyPivot.position.y = localH + bob;
      c.bodyPivot.rotation.y += stepDt * 1.35;

      const beaconPulse = 0.92 + Math.sin(c.age * 6.5) * 0.16;
      c.beaconMesh.scale.setScalar(beaconPulse);

      // Pickup detection by King
      if (canPickup && c.age > 0.18) {
        const dx = kx - c.x;
        const dz = kz - c.z;
        if (dx * dx + dz * dz <= CHEST_PICKUP_RADIUS * CHEST_PICKUP_RADIUS) {
          openChest(c, combatFx);
        }
      }
    }
  }

  // ---- Event Subscriptions ----
  const unsubscribers = [];
  function subscribe(evt, fn) {
    if (!events || typeof events.on !== 'function') return;
    const unsub = events.on(evt, fn);
    if (typeof unsub === 'function') {
      unsubscribers.push(unsub);
    } else if (typeof events.off === 'function') {
      unsubscribers.push(() => events.off(evt, fn));
    }
  }

  subscribe(EVENTS.PAD_BUILT, (payload) => {
    if (payload && payload.id && TOWER_AURA_TYPES.has(payload.type)) {
      builtTowerIds.add(payload.id);
    }
  });

  subscribe(EVENTS.PAD_UPGRADED, (payload) => {
    if (payload && payload.id && TOWER_AURA_TYPES.has(payload.type)) {
      builtTowerIds.add(payload.id);
    }
  });

  // Sync visual blade-ring cleanly if king.js triggers whirlwind directly
  subscribe(EVENTS.KING_WHIRLWIND, (payload) => {
    if (payload && payload.fromSkills) return;
    lastExternalWhirlwindAt = elapsed;
    const x = Number.isFinite(payload?.x) ? payload.x : lastKingPos.x;
    const z = Number.isFinite(payload?.z) ? payload.z : lastKingPos.z;
    const y = Number.isFinite(payload?.y) ? payload.y : sampleGroundY(x, z);
    whirlwindCd = WHIRLWIND_COOLDOWN;
    startWhirlwindVisual(x, y, z);
  });

  // Auto-spawn a golden Boss Loot Chest whenever a Boss is slain!
  subscribe(EVENTS.BOSS_KILL, (payload) => {
    const bx = Number.isFinite(payload?.x) ? payload.x : 0;
    const bz = Number.isFinite(payload?.z) ? payload.z : 8.0;
    const gold = Number.isFinite(payload?.chestGold) ? payload.chestGold : CHEST_COIN_FOUNTAIN;
    spawnLootChest(bx, bz, gold);
  });

  // Wire Q key / HUD Rally input event
  subscribe('input:rally', () => {
    triggerRally(false);
  });

  function reset() {
    elapsed = 0;
    whirlwindAnim = 0;
    whirlwindCd = 0;
    lastExternalWhirlwindAt = -99;
    whirlwindGroup.visible = false;

    rallyTimer = 0;
    rallyCd = 0;
    rallyRingAnim = 0;
    rallyAurasMesh.count = 0;
    rallyAurasMesh.visible = false;
    rallyKingRing.visible = false;

    lastKingPos = { x: MAP.kingStart.x, y: MAP.kingStart.y, z: MAP.kingStart.z };
    initBuiltTowers();
    syncRallyState();

    for (let i = 0; i < chestPool.length; i += 1) {
      const c = chestPool[i];
      c.active = false;
      c.opening = false;
      c.age = 0;
      c.openAge = 0;
      c.spawnedAt = -99;
      c.root.visible = false;
    }
  }

  function dispose() {
    for (let i = 0; i < unsubscribers.length; i += 1) {
      try {
        unsubscribers[i]();
      } catch (_) {
        // ignore cleanup errors
      }
    }
    unsubscribers.length = 0;

    if (group.parent) {
      group.parent.remove(group);
    }

    wwOuterGeo.dispose();
    wwOuterMat.dispose();
    wwArcGeo.dispose();
    wwArcMat.dispose();
    rallyAuraGeo.dispose();
    rallyAuraMat.dispose();
    rallyRingGeo.dispose();
    rallyRingMat.dispose();
    chestBaseGeo.dispose();
    chestBaseMat.dispose();
    chestLidGeo.dispose();
    chestLidMat.dispose();
    chestBeaconGeo.dispose();
    chestBeaconMat.dispose();
  }

  reset();

  return {
    triggerWhirlwind,
    triggerRally,
    spawnLootChest,
    getFireRateBoost,
    update,
    reset,
    dispose,
    getRallyState,
    getActiveChests,
    group,
  };
}

export default createRoyalSkills;
