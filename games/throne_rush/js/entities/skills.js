// Война за трон (Throne Rush v2) — Royal Active Skills & Boss Loot Chests
// Owns:
//   1) Королевский Вихрь (triggerWhirlwind): 4.8u blade-ring + AoE/knockback + Frost Whirlwind slow + Chain Lightning
//   2) Боевой Рог «ЗА ТРОН!» (triggerRally): 5s golden tower auras over ALL towers (incl. Frost Tower & Gold Mine) + +45% fire rate
//   3) Метеорный Дождь «МЕТЕОРЫ!» (triggerMeteors): available at state.fever >= 100 -> 5 staggered meteors (0.26s) w/ 0.35s target rings, 220 AoE dmg, gold fountain
//   4) Лут-сундуки с золотом (spawnLootChest): boss drop chests w/ soft skyward golden light pillar -> 25-coin fountain on pickup
// Strict mobile 60 FPS budget: 0 shadow flags, <= 650 tris worst-case across all simultaneous effects, zero per-frame GC.

import * as THREE from '../../vendor/three.module.min.js';
import { KING_CFG, MAP, PADS, TOWER_TIERS, COLORS, FEVER_CFG } from '../config.js';
import { EVENTS } from '../events.js';

const WHIRLWIND_DURATION = 0.45;
const WHIRLWIND_RADIUS = KING_CFG.whirlwindRadius || 4.8;
const WHIRLWIND_COOLDOWN = KING_CFG.whirlwindCooldown || 6.0;
const WHIRLWIND_DAMAGE = KING_CFG.whirlwindDamage || 120;
const WHIRLWIND_KNOCKBACK = KING_CFG.whirlwindKnockback || 8.5;
const WHIRLWIND_FROST_FACTOR = 0.45; // 55% slow (0.45 speed mult; matches config.TOWER_TIERS.frost_tower)
const WHIRLWIND_FROST_DURATION = 2.5;
const WHIRLWIND_LIGHTNING_TARGETS = 5;
const WHIRLWIND_LIGHTNING_RANGE = 8.8;
const WHIRLWIND_LIGHTNING_BASE_DMG = 38;

const RALLY_DURATION = 5.0;
const RALLY_COOLDOWN = 14.0;
const RALLY_FIRE_RATE_BOOST = 1.45; // +45% tower firing speed
const RALLY_RING_DURATION = 0.65;

const METEOR_FEVER_COST = FEVER_CFG?.max ?? 100;
const METEOR_COUNT = FEVER_CFG?.meteorCount ?? 5;
const METEOR_INTERVAL = FEVER_CFG?.meteorIntervalSec ?? 0.26;
const METEOR_TELEGRAPH_DELAY = FEVER_CFG?.meteorDelaySec ?? 0.35;
const METEOR_FLIGHT_SEC = 0.32; // matches combat_fx.js meteorDur
const METEOR_BASE_RADIUS = FEVER_CFG?.meteorRadius ?? 4.6;
const METEOR_DAMAGE = FEVER_CFG?.meteorDamage ?? 220;
const METEOR_KNOCKBACK = 11.0;
const METEOR_BONUS_COINS = FEVER_CFG?.meteorCoins ?? 3;

const MAX_AURA_INSTANCES = 8;
const MAX_CHESTS = 2;
const CHEST_PICKUP_RADIUS = 2.35;
const CHEST_COIN_FOUNTAIN = 25;
const CHEST_OPEN_DURATION = 0.38;

// Fallback meteor volley spots if valley is temporarily sparse
const METEOR_FALLBACK_SPOTS = [
  { x: 0.0, z: 8.2 },
  { x: -4.2, z: 11.4 },
  { x: 4.2, z: 11.2 },
  { x: -2.0, z: 14.8 },
  { x: 2.2, z: 15.2 },
];

// Quadrant anchors to spread densest-cluster searches across the battlefield
const METEOR_PROBE_ANCHORS = [
  { x: 0.0, z: 9.0, r: 22.0 },
  { x: -6.0, z: 11.5, r: 14.0 },
  { x: 6.0, z: 11.5, r: 14.0 },
  { x: 0.0, z: 4.2, r: 11.0 },
  { x: 0.0, z: 16.5, r: 16.0 },
];

const TOWER_AURA_TYPES = new Set([
  'archer_tower',
  'catapult',
  'barracks',
  'frost_tower',
  'gold_mine',
]);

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
 * Builds the 32-tri golden Rally tower aura geometry (top 8-seg halo ring + open glowing band).
 */
function buildRallyAuraGeometry() {
  const ring = new THREE.RingGeometry(1.32, 1.92, 8, 1);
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

export function createRoyalSkills({ scene, state, events, map, towers, blessings } = {}) {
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

  // ---- 1) Royal Whirlwind 3D Blade-Ring (56 tris total, 0 shadow flags) ----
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

  // ---- 2) War Horn Rally («ЗА ТРОН!») Tower Auras (1 InstancedMesh, 32 tris/tower, 0 shadows) ----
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

  // ---- 3) Meteor Rain Ground Target Reticles (1 InstancedMesh, 5 slots * 20 tris = 100 tris) ----
  const meteorReticleGeo = new THREE.RingGeometry(0.76, 1.0, 10, 1);
  meteorReticleGeo.rotateX(-Math.PI / 2);
  const meteorReticleMat = new THREE.MeshBasicMaterial({
    color: 0xff4c1e,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const meteorReticlesMesh = new THREE.InstancedMesh(
    meteorReticleGeo,
    meteorReticleMat,
    METEOR_COUNT
  );
  meteorReticlesMesh.name = 'MeteorTargetReticles';
  meteorReticlesMesh.count = 0;
  meteorReticlesMesh.visible = false;
  meteorReticlesMesh.frustumCulled = false;
  meteorReticlesMesh.castShadow = false;
  meteorReticlesMesh.receiveShadow = false;
  meteorReticlesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(meteorReticlesMesh);

  // Pre-allocated Meteor barrage slot pool (zero per-frame GC)
  const meteorSlots = [];
  for (let i = 0; i < METEOR_COUNT; i += 1) {
    meteorSlots.push({
      active: false,
      launched: false,
      delegatedFx: false,
      launchWait: 0,
      telegraphTimer: 0,
      impactTimer: 0,
      x: 0,
      y: 0,
      z: 0,
      radius: METEOR_BASE_RADIUS,
      damage: METEOR_DAMAGE,
      slotIndex: i,
    });
  }

  // ---- 4) Boss Golden Loot Chests Pool (MAX_CHESTS = 2, 84 tris/chest w/ golden light beam, 0 shadows) ----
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
  // Soft upward golden trophy beam (16 tris, additive translucent pillar so boss chest shines clearly!)
  const chestBeamGeo = new THREE.CylinderGeometry(0.40, 0.90, 6.2, 8, 1, true);
  chestBeamGeo.translate(0, 3.1, 0);
  const chestBeamMat = new THREE.MeshBasicMaterial({
    color: 0xffdf66,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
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

    const beamMesh = new THREE.Mesh(chestBeamGeo, chestBeamMat);
    beamMesh.position.y = 0.1;
    beamMesh.castShadow = false;
    beamMesh.receiveShadow = false;
    root.add(beamMesh);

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
      beamMesh,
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

  let meteorBarrageActive = false;
  const meteorPickedSpots = [];

  let lastKingPos = { x: MAP.kingStart.x, y: MAP.kingStart.y, z: MAP.kingStart.z };
  let lastHordeRef = null;
  let lastFxRef = null;
  let lastBlessingModsRef = null;

  // Track which tower pads are currently built so Rally lights golden auras over all active towers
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

  function resolveBlessingMods(explicitMods = null) {
    const src =
      explicitMods ||
      (blessings && typeof blessings.getMods === 'function' ? blessings.getMods() : null) ||
      state?.blessingMods ||
      lastBlessingModsRef ||
      null;

    if (src && typeof src === 'object') {
      const lightningLevel = Math.max(0, Math.floor(Number(src.lightningLevel) || 0));
      return {
        frostWhirlwind: Boolean(src.frostWhirlwind),
        frostDuration:
          Number.isFinite(src.frostWhirlwindDuration) && src.frostWhirlwindDuration > 0
            ? src.frostWhirlwindDuration
            : WHIRLWIND_FROST_DURATION,
        lightningLevel,
        lightningTargets:
          Number.isFinite(src.lightningTargets) && src.lightningTargets > 0
            ? Math.floor(src.lightningTargets)
            : lightningLevel > 0
              ? WHIRLWIND_LIGHTNING_TARGETS + (lightningLevel - 1) * 2
              : 0,
        blastRadiusMult:
          Number.isFinite(src.blastRadiusMult) && src.blastRadiusMult > 0
            ? src.blastRadiusMult
            : 1.0,
        goldBonus: Number.isFinite(src.goldBonus) ? src.goldBonus : 0,
      };
    }

    // Fallback: derive directly from state.activeBlessings array if present
    let frostLevel = 0;
    let lightningLevel = 0;
    let megaCount = 0;
    let goldBonus = 0;
    const list = Array.isArray(state?.activeBlessings) ? state.activeBlessings : [];
    for (let i = 0; i < list.length; i += 1) {
      const id = typeof list[i] === 'string' ? list[i] : list[i]?.id;
      if (id === 'frost_whirlwind') frostLevel += 1;
      else if (id === 'chain_lightning') lightningLevel += 1;
      else if (id === 'mega_boulders') megaCount += 1;
      else if (id === 'gold_magnet') goldBonus += 0.25;
    }

    return {
      frostWhirlwind: frostLevel > 0,
      frostDuration: frostLevel > 0 ? WHIRLWIND_FROST_DURATION + (frostLevel - 1) * 0.75 : 0,
      lightningLevel,
      lightningTargets:
        lightningLevel > 0 ? WHIRLWIND_LIGHTNING_TARGETS + (lightningLevel - 1) * 2 : 0,
      blastRadiusMult: 1 + megaCount * 0.45,
      goldBonus,
    };
  }

  function computeKingDamageScale() {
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
    return keepMult * Math.max(0.5, swordMult);
  }

  function computeWhirlwindDamage() {
    return Math.round(WHIRLWIND_DAMAGE * computeKingDamageScale());
  }

  function syncRallyState() {
    if (!state) return;
    state.rallyTimer = rallyTimer;
    state.rallyActive = rallyTimer > 0;
    state.rallyCd = rallyCd;
    state.rallyMaxCd = RALLY_COOLDOWN;
    state.rallyFireRateBoost = rallyTimer > 0 ? RALLY_FIRE_RATE_BOOST : 1.0;
  }

  function startWhirlwindVisual(x, y, z, isFrost = false) {
    whirlwindX = x;
    whirlwindY = y;
    whirlwindZ = z;
    whirlwindAnim = WHIRLWIND_DURATION;
    whirlwindGroup.visible = true;
    whirlwindGroup.position.set(x, y + 0.52, z);
    whirlwindGroup.scale.setScalar(0.65);

    if (isFrost) {
      wwOuterMat.color.setHex(0x5be8ff);
      wwArcMat.color.setHex(0xe8fbff);
    } else {
      wwOuterMat.color.setHex(COLORS.crownGold || 0xffd23f);
      wwArcMat.color.setHex(0xfff7cc);
    }
    wwOuterMat.opacity = 0.88;
    wwArcMat.opacity = 0.95;
  }

  /**
   * Collects up to `maxCount` distinct live enemy/boss targets within `range` around (cx, cz)
   * using horde's public query API (works across both v1 & v2 horde.js!).
   */
  function collectLightningTargets(horde, cx, cz, range, maxCount) {
    if (!horde) return [];
    const results = [];
    const seenIdx = new Set();

    // Fast path if horde exposes a multi-target query
    const multiFn = horde.getUnitsInRadius || horde.getTargetsInRadius;
    if (typeof multiFn === 'function') {
      const found = multiFn.call(horde, cx, cz, range, maxCount);
      if (Array.isArray(found)) {
        for (let i = 0; i < found.length && results.length < maxCount; i += 1) {
          const t = found[i];
          if (!t) continue;
          if (t.isBoss) {
            results.push(t);
          } else if (Number.isInteger(t.idx) && !seenIdx.has(t.idx)) {
            seenIdx.add(t.idx);
            results.push(t);
          }
        }
      }
    }

    // Include live Boss if within range and not already listed
    if (results.length < maxCount && typeof horde.getBoss === 'function') {
      const b = horde.getBoss();
      if (b && b.alive && Math.hypot(b.x - cx, b.z - cz) <= range + 1.5) {
        if (!results.some((r) => r.isBoss)) {
          results.push({ x: b.x, y: b.y ?? sampleGroundY(b.x, b.z), z: b.z, isBoss: true });
        }
      }
    }

    // Radial probe sampling via horde.getNearestTarget for distinct chain hops
    if (results.length < maxCount && typeof horde.getNearestTarget === 'function') {
      const probeOffsets = [
        [0, 0],
        [3.2, 0],
        [-3.2, 0],
        [0, 3.2],
        [0, -3.2],
        [2.6, 2.6],
        [-2.6, 2.6],
        [2.6, -2.6],
        [-2.6, -2.6],
      ];
      for (let i = 0; i < probeOffsets.length && results.length < maxCount; i += 1) {
        const px = cx + probeOffsets[i][0];
        const pz = cz + probeOffsets[i][1];
        const hit = horde.getNearestTarget(px, pz, range * 0.72);
        if (!hit) continue;
        if (Math.hypot(hit.x - cx, hit.z - cz) > range + 1.0) continue;
        if (hit.isBoss) {
          if (!results.some((r) => r.isBoss)) results.push(hit);
        } else if (Number.isInteger(hit.idx) && !seenIdx.has(hit.idx)) {
          seenIdx.add(hit.idx);
          results.push(hit);
        }
      }
    }

    return results;
  }

  /**
   * Applies v2 Whirlwind blessing bonuses (Frost slow + icy ring; Chain Lightning across 5 targets).
   */
  function applyWhirlwindBlessingBonuses(kx, ky, kz, horde, combatFx, mods) {
    if (!mods) return;

    // A) Frost Whirlwind: freeze/slow surrounding enemies for 2.5s+ + icy ring & bursts
    if (mods.frostWhirlwind) {
      const freezeDur = mods.frostDuration || WHIRLWIND_FROST_DURATION;
      if (horde && typeof horde.applySlow === 'function') {
        horde.applySlow(kx, kz, WHIRLWIND_RADIUS, WHIRLWIND_FROST_FACTOR, freezeDur);
      }
      if (combatFx) {
        combatFx.spawnSlashRing?.(kx, ky + 0.28, kz, WHIRLWIND_RADIUS, 0x5be8ff);
        combatFx.spawnBurst?.(kx, ky + 0.65, kz, 0x5be8ff, 14, 7.2);
      }
      events?.emit(EVENTS.FROST_HIT || 'frost:hit', {
        x: kx,
        y: ky,
        z: kz,
        radius: WHIRLWIND_RADIUS,
        duration: freezeDur,
        source: 'whirlwind',
      });
    }

    // B) Chain Lightning: arcs across 5+ enemies around King!
    if (mods.lightningLevel > 0 && horde) {
      const maxHops = mods.lightningTargets || WHIRLWIND_LIGHTNING_TARGETS;
      const targets = collectLightningTargets(
        horde,
        kx,
        kz,
        WHIRLWIND_LIGHTNING_RANGE,
        maxHops
      );
      if (targets.length > 0) {
        const chainDmg = Math.round(
          WHIRLWIND_LIGHTNING_BASE_DMG * mods.lightningLevel * computeKingDamageScale()
        );
        const points = [{ x: kx, y: ky + 1.05, z: kz }];

        for (let i = 0; i < targets.length; i += 1) {
          const t = targets[i];
          const ty = Number.isFinite(t.y) ? t.y : sampleGroundY(t.x, t.z);
          points.push({ x: t.x, y: ty + 0.95, z: t.z });

          if (t.isBoss) {
            horde.damageBoss?.(chainDmg, combatFx);
          } else if (Number.isInteger(t.idx)) {
            const dx = t.x - kx;
            const dz = t.z - kz;
            const len = Math.hypot(dx, dz) || 1;
            horde.damageUnit?.(t.idx, chainDmg, (dx / len) * 2.2, (dz / len) * 2.2, combatFx);
          }
        }

        if (combatFx && typeof combatFx.spawnLightningChain === 'function') {
          combatFx.spawnLightningChain(points, 0x5ce6ff);
        } else {
          events?.emit(EVENTS.LIGHTNING_ARC || 'lightning:arc', {
            x: kx,
            y: ky + 1.0,
            z: kz,
            hops: targets.length,
            damage: chainDmg,
            points,
            source: 'whirlwind',
          });
        }
      }
    }
  }

  // ---- Public API: 1) Royal Whirlwind ----
  function triggerWhirlwind(kingPos, horde, combatFx, opts = null) {
    const force = Boolean(opts && opts.force);
    const pos = kingPos || lastKingPos;
    const kx = Number.isFinite(pos?.x) ? pos.x : Number.isFinite(state?.kingX) ? state.kingX : 0;
    const kz = Number.isFinite(pos?.z) ? pos.z : Number.isFinite(state?.kingZ) ? state.kingZ : 0;
    const ky = Number.isFinite(pos?.y) ? pos.y : sampleGroundY(kx, kz);

    // If king.js already fired 'king:whirlwind' moments ago, visual & blessings already ran — avoid double AoE damage
    if (!force && elapsed - lastExternalWhirlwindAt < 0.09) {
      return true;
    }

    if (!force && whirlwindCd > 0) return false;
    if (!force && state && state.phase && state.phase !== 'playing') return false;
    if (!force && pos && pos.alive === false) return false;

    const mods = resolveBlessingMods(opts?.blessingMods);

    whirlwindCd = WHIRLWIND_COOLDOWN;
    if (state) {
      state.whirlwindCd = whirlwindCd;
      state.whirlwindMaxCd = WHIRLWIND_COOLDOWN;
    }

    startWhirlwindVisual(kx, ky, kz, mods.frostWhirlwind);

    const activeHorde = horde || lastHordeRef;
    const activeFx = combatFx || lastFxRef;
    const dmg = computeWhirlwindDamage();

    if (activeHorde && typeof activeHorde.damageArea === 'function') {
      activeHorde.damageArea(kx, kz, WHIRLWIND_RADIUS, dmg, WHIRLWIND_KNOCKBACK, activeFx);
    }

    if (activeFx) {
      const ringColor = mods.frostWhirlwind ? 0x5be8ff : COLORS.crownGold || 0xffd23f;
      activeFx.spawnSlashRing?.(kx, ky + 0.25, kz, WHIRLWIND_RADIUS, ringColor);
      activeFx.spawnBurst?.(kx, ky + 0.65, kz, ringColor, 14, 7.6);
    }

    // Apply v2 Frost Whirlwind & Chain Lightning blessing bonuses
    applyWhirlwindBlessingBonuses(kx, ky, kz, activeHorde, activeFx, mods);

    // Emitting EVENTS.KING_WHIRLWIND drives scene.js camera jolt, audio.js steel cyclone & vfx_popups 'ВИХРЬ!'
    events?.emit(EVENTS.KING_WHIRLWIND, {
      x: kx,
      y: ky,
      z: kz,
      radius: WHIRLWIND_RADIUS,
      damage: dmg,
      frost: mods.frostWhirlwind,
      lightningLevel: mods.lightningLevel,
      fromSkills: true,
      blessingsApplied: true,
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

    // Immediate first-frame tower aura placement so visual appears on same tick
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

  // ---- Public API: 3) Meteor Rain «МЕТЕОРЫ!» (state.fever >= 100) ----
  function pickLiveMeteorTarget(slotIndex, horde) {
    // Meteor #0 prioritizes live Boss immediately!
    if (slotIndex === 0 && horde && typeof horde.getBoss === 'function') {
      const b = horde.getBoss();
      if (b && b.alive && Number.isFinite(b.x) && Number.isFinite(b.z)) {
        return { x: b.x, z: b.z };
      }
    }

    // Query densest cluster from rotated probe anchors so the 5 meteors blanket multiple dense clumps
    if (horde && typeof horde.getDensestCluster === 'function') {
      for (let attempt = 0; attempt < METEOR_PROBE_ANCHORS.length; attempt += 1) {
        const anchor = METEOR_PROBE_ANCHORS[(slotIndex + attempt) % METEOR_PROBE_ANCHORS.length];
        const cluster = horde.getDensestCluster(anchor.x, anchor.z, anchor.r);
        if (!cluster || !Number.isFinite(cluster.x) || !Number.isFinite(cluster.z)) continue;

        let tooClose = false;
        for (let j = 0; j < meteorPickedSpots.length; j += 1) {
          if (Math.hypot(cluster.x - meteorPickedSpots[j].x, cluster.z - meteorPickedSpots[j].z) < 2.8) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose || attempt === METEOR_PROBE_ANCHORS.length - 1) {
          return {
            x: clamp(cluster.x, -15.5, 15.5),
            z: clamp(cluster.z, -10.0, 22.5),
          };
        }
      }
    }

    // Also re-check Boss on meteor #2 if valley was sparse
    if (slotIndex === 2 && horde && typeof horde.getBoss === 'function') {
      const b = horde.getBoss();
      if (b && b.alive && Number.isFinite(b.x) && Number.isFinite(b.z)) {
        return { x: b.x, z: b.z };
      }
    }

    // Fallback dramatic siege spread along stairs & lower valley
    const fb = METEOR_FALLBACK_SPOTS[slotIndex % METEOR_FALLBACK_SPOTS.length];
    return { x: fb.x, z: fb.z };
  }

  function spawnMeteorGoldFountain(x, groundY, z, combatFx) {
    const fx = combatFx || lastFxRef;
    const count = METEOR_BONUS_COINS;
    if (fx && typeof fx.spawnCoin === 'function') {
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const r = 0.5 + Math.random() * 1.1;
        fx.spawnCoin(x + Math.cos(a) * r, groundY + 0.75 + Math.random() * 0.4, z + Math.sin(a) * r, 1);
      }
    } else if (state) {
      state.coins = (state.coins || 0) + count;
      state.totalCoinsEarned = (state.totalCoinsEarned || 0) + count;
    }
  }

  function launchMeteorSlot(slot, horde, combatFx) {
    const target = pickLiveMeteorTarget(slot.slotIndex, horde);
    slot.x = target.x;
    slot.z = target.z;
    slot.y = sampleGroundY(slot.x, slot.z);
    slot.launched = true;
    slot.telegraphTimer = METEOR_TELEGRAPH_DELAY;
    meteorPickedSpots.push({ x: slot.x, z: slot.z });

    if (combatFx && typeof combatFx.spawnMeteor === 'function') {
      slot.delegatedFx = true;
      slot.impactTimer = METEOR_TELEGRAPH_DELAY + METEOR_FLIGHT_SEC;
      combatFx.spawnMeteor({
        targetX: slot.x,
        targetZ: slot.z,
        dmg: slot.damage,
        damage: slot.damage,
        radius: slot.radius,
        knock: METEOR_KNOCKBACK,
        delay: METEOR_TELEGRAPH_DELAY,
      });
    } else {
      slot.delegatedFx = false;
      slot.impactTimer = METEOR_TELEGRAPH_DELAY;
    }
  }

  function triggerMeteors(horde, combatFx, opts = null) {
    const force = Boolean(opts && opts.force);
    const fever = Number.isFinite(state?.fever) ? state.fever : 0;

    if (!force && fever < METEOR_FEVER_COST) return false;
    if (!force && meteorBarrageActive) return false;
    if (!force && state && state.phase && state.phase !== 'playing') return false;

    const mods = resolveBlessingMods(opts?.blessingMods);
    const blastRadius = METEOR_BASE_RADIUS * mods.blastRadiusMult;
    const activeHorde = horde || lastHordeRef;
    const activeFx = combatFx || lastFxRef;

    if (state) {
      state.fever = 0;
      state.meteorActive = true;
    }

    meteorBarrageActive = true;
    meteorPickedSpots.length = 0;

    for (let i = 0; i < METEOR_COUNT; i += 1) {
      const s = meteorSlots[i];
      s.active = true;
      s.launched = false;
      s.delegatedFx = false;
      s.launchWait = i * METEOR_INTERVAL;
      s.telegraphTimer = METEOR_TELEGRAPH_DELAY;
      s.radius = blastRadius;
      s.damage = METEOR_DAMAGE;
    }

    // Launch Meteor #0 immediately on trigger for instant visceral feedback!
    launchMeteorSlot(meteorSlots[0], activeHorde, activeFx);
    updateMeteorReticles();

    const kx = Number.isFinite(lastKingPos?.x) ? lastKingPos.x : state?.kingX ?? 0;
    const kz = Number.isFinite(lastKingPos?.z) ? lastKingPos.z : state?.kingZ ?? 0;
    const ky = Number.isFinite(lastKingPos?.y) ? lastKingPos.y : sampleGroundY(kx, kz);

    events?.emit(EVENTS.SKILL_METEOR || 'skill:meteor', {
      count: METEOR_COUNT,
      radius: blastRadius,
      damage: METEOR_DAMAGE,
      x: kx,
      y: ky,
      z: kz,
      text: 'МЕТЕОРЫ!',
    });

    return true;
  }

  function updateMeteorReticles() {
    let writeIdx = 0;
    for (let i = 0; i < METEOR_COUNT; i += 1) {
      const s = meteorSlots[i];
      if (!s.active || !s.launched || s.telegraphTimer <= 0) continue;

      const t = 1 - s.telegraphTimer / METEOR_TELEGRAPH_DELAY; // 0 -> 1
      // Crisp locking reticle scales dynamically toward blast radius as meteor descends
      const pulse = (0.72 + 0.30 * t) * s.radius * (0.95 + Math.sin(elapsed * 26 + i) * 0.06);
      dummyPos.set(s.x, s.y + 0.16, s.z);
      dummyEuler.set(0, elapsed * 4.2 + i * 1.1, 0);
      dummyQuat.setFromEuler(dummyEuler);
      dummyScale.set(pulse, 1, pulse);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      meteorReticlesMesh.setMatrixAt(writeIdx, dummyMatrix);
      writeIdx += 1;
    }

    meteorReticlesMesh.count = writeIdx;
    meteorReticlesMesh.visible = writeIdx > 0;
    if (writeIdx > 0) {
      meteorReticlesMesh.instanceMatrix.needsUpdate = true;
    }
  }

  function getMeteorState() {
    const fever = Number.isFinite(state?.fever) ? state.fever : 0;
    return {
      active: meteorBarrageActive,
      ready: fever >= METEOR_FEVER_COST && !meteorBarrageActive,
      fever,
      maxFever: METEOR_FEVER_COST,
    };
  }

  // ---- Public API: 4) Boss Golden Loot Chests (with skyward golden light beam) ----
  function spawnLootChest(x, z, goldAmount = CHEST_COIN_FOUNTAIN) {
    const pos = clampReachablePos(x, z);
    const amount = Math.max(
      1,
      Math.round(Number.isFinite(goldAmount) ? goldAmount : CHEST_COIN_FOUNTAIN)
    );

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
    slot.beamMesh.visible = true;
    slot.beamMesh.scale.set(1, 1, 1);

    if (lastFxRef) {
      lastFxRef.spawnBurst?.(
        slot.x,
        slot.groundY + 0.6,
        slot.z,
        COLORS.coinGold || 0xffd23f,
        10,
        5.4
      );
    }

    return slot;
  }

  function openChest(chest, combatFx) {
    if (!chest || !chest.active || chest.opening) return;
    chest.opening = true;
    chest.openAge = 0;
    chest.beaconMesh.visible = false;
    chest.beamMesh.visible = false;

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

  // ---- Tower Auras Helper (covers Archers, Catapult, Barracks, Frost Tower & Gold Mine!) ----
  function getAuraHeightOffset(type) {
    if (type === 'frost_tower') return 3.45;
    if (type === 'archer_tower') return 3.25;
    if (type === 'barracks') return 2.45;
    return 2.35; // catapult, gold_mine
  }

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
        const heightOffset = getAuraHeightOffset(p.type);
        dummyPos.set(
          p.x,
          (Number.isFinite(p.y) ? p.y : sampleGroundY(p.x, p.z)) + heightOffset,
          p.z
        );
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
        const heightOffset = getAuraHeightOffset(p.type);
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
      rallyAuraMat.opacity =
        rallyTimer < 0.5 ? (rallyTimer / 0.5) * 0.65 : 0.55 + Math.sin(elapsed * 9) * 0.1;
      rallyAurasMesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ---- Per-Frame Update ----
  function update(dt, kingPos, horde, combatFx, towersRef = null, blessingMods = null) {
    if (state && state.phase === 'paused') return;
    const stepDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    if (stepDt <= 0) return;

    elapsed += stepDt;
    if (kingPos && Number.isFinite(kingPos.x) && Number.isFinite(kingPos.z)) {
      lastKingPos = kingPos;
    }
    if (horde) lastHordeRef = horde;
    if (combatFx) lastFxRef = combatFx;
    if (blessingMods) lastBlessingModsRef = blessingMods;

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

    // 2) Animate Whirlwind 3D blade-ring expanding to 4.8 units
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

    // 4) Update Meteor Rain Barrage (5 staggered meteors @ 0.26s, 0.35s ground telegraph -> impact + gold fountain)
    if (meteorBarrageActive) {
      let anyActive = false;
      const activeHorde = horde || lastHordeRef;
      const activeFx = combatFx || lastFxRef;

      for (let i = 0; i < METEOR_COUNT; i += 1) {
        const s = meteorSlots[i];
        if (!s.active) continue;

        if (!s.launched) {
          s.launchWait -= stepDt;
          if (s.launchWait <= 0) {
            launchMeteorSlot(s, activeHorde, activeFx);
          }
          anyActive = true;
          continue;
        }

        if (s.telegraphTimer > 0) {
          s.telegraphTimer = Math.max(0, s.telegraphTimer - stepDt);
        }
        s.impactTimer -= stepDt;
        if (s.impactTimer <= 0) {
          s.active = false;
          // Drop bonus gold fountain right when the meteor slams into the ground!
          spawnMeteorGoldFountain(s.x, s.y, s.z, activeFx);

          // If combatFx.spawnMeteor wasn't available, resolve AoE explosion, VFX & meteor:impact directly here
          if (!s.delegatedFx) {
            if (activeHorde && typeof activeHorde.damageArea === 'function') {
              activeHorde.damageArea(s.x, s.z, s.radius, s.damage, METEOR_KNOCKBACK, activeFx);
            }
            if (activeFx) {
              activeFx.spawnSlashRing?.(s.x, s.y + 0.24, s.z, s.radius, 0xff5a1f);
              activeFx.spawnBurst?.(s.x, s.y + 0.7, s.z, 0xff8022, 18, 9.2);
            }
            events?.emit(EVENTS.METEOR_IMPACT || 'meteor:impact', {
              x: s.x,
              y: s.y,
              z: s.z,
              radius: s.radius,
              damage: s.damage,
            });
          }
        } else {
          anyActive = true;
        }
      }

      updateMeteorReticles();
      if (!anyActive) {
        meteorBarrageActive = false;
        if (state) state.meteorActive = false;
      }
    }

    // 5) Update Boss Golden Loot Chests (bounce, bob, skyward light beam, King pickup -> 25-coin fountain)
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
        const popScale =
          t < 0.35 ? 1 + t * 0.65 : Math.max(0.01, (1 - (t - 0.35) / 0.65) * 1.22);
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

      // Gentle upward golden light pillar shimmer
      const beamScaleXZ = 0.92 + Math.sin(c.age * 4.2 + i) * 0.10;
      c.beamMesh.scale.set(beamScaleXZ, 0.96 + Math.sin(c.age * 3.1) * 0.08, beamScaleXZ);
      c.beamMesh.rotation.y += stepDt * 0.7;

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

  // Sync visual blade-ring & v2 Frost/Lightning blessings cleanly if king.js triggers whirlwind directly
  subscribe(EVENTS.KING_WHIRLWIND, (payload) => {
    if (payload && payload.fromSkills) return;
    lastExternalWhirlwindAt = elapsed;
    const x = Number.isFinite(payload?.x) ? payload.x : lastKingPos.x;
    const z = Number.isFinite(payload?.z) ? payload.z : lastKingPos.z;
    const y = Number.isFinite(payload?.y) ? payload.y : sampleGroundY(x, z);
    const mods = resolveBlessingMods(payload?.blessingMods);
    whirlwindCd = WHIRLWIND_COOLDOWN;
    startWhirlwindVisual(x, y, z, mods.frostWhirlwind);

    if (!payload?.blessingsApplied && (mods.frostWhirlwind || mods.lightningLevel > 0)) {
      applyWhirlwindBlessingBonuses(x, y, z, lastHordeRef, lastFxRef, mods);
    }
  });

  // Auto-spawn a golden Boss Loot Chest whenever a Boss is slain!
  subscribe(EVENTS.BOSS_KILL, (payload) => {
    const bx = Number.isFinite(payload?.x) ? payload.x : 0;
    const bz = Number.isFinite(payload?.z) ? payload.z : 8.0;
    const gold = Number.isFinite(payload?.chestGold) ? payload.chestGold : CHEST_COIN_FOUNTAIN;
    spawnLootChest(bx, bz, gold);
  });

  // Wire Q key / HUD Rally & R key / HUD Meteor input events
  subscribe('input:rally', () => {
    triggerRally(false);
  });

  subscribe('input:meteor', () => {
    triggerMeteors(lastHordeRef, lastFxRef);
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

    meteorBarrageActive = false;
    meteorPickedSpots.length = 0;
    meteorReticlesMesh.count = 0;
    meteorReticlesMesh.visible = false;
    for (let i = 0; i < METEOR_COUNT; i += 1) {
      meteorSlots[i].active = false;
      meteorSlots[i].launched = false;
      meteorSlots[i].delegatedFx = false;
      meteorSlots[i].launchWait = 0;
      meteorSlots[i].telegraphTimer = 0;
    }
    if (state) state.meteorActive = false;

    lastKingPos = { x: MAP.kingStart.x, y: MAP.kingStart.y, z: MAP.kingStart.z };
    lastBlessingModsRef = null;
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
    meteorReticleGeo.dispose();
    meteorReticleMat.dispose();
    chestBaseGeo.dispose();
    chestBaseMat.dispose();
    chestLidGeo.dispose();
    chestLidMat.dispose();
    chestBeaconGeo.dispose();
    chestBeaconMat.dispose();
    chestBeamGeo.dispose();
    chestBeamMat.dispose();
  }

  reset();

  return {
    triggerWhirlwind,
    triggerRally,
    triggerMeteors,
    spawnLootChest,
    getFireRateBoost,
    update,
    reset,
    dispose,
    getRallyState,
    getMeteorState,
    getActiveChests,
    group,
  };
}

export default createRoyalSkills;
