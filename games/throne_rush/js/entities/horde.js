// Война за трон (Throne Rush v2) — Blazing Crimson Sea Horde (InstancedMesh, 1 DC, 63 tris/unit <= 64)
// + 4th Class: Goblin Bomber w/ Overhead Pulsing Powder Kegs (<=24 max, 16 tris/keg) & Chain Blast
// + Zero-GC Elemental Statuses (applySlow icy cyan #5BE8FF, applyBurn fiery orange DoT)
// + 4-Tier Sculpted Bosses via boss_visuals.js (Wave 7 Colossal Emperor summons 4 Bombers every 7s!)
// Mobile-first 60 FPS: O(N) zero-GC spatial hash grid, 360 mobile / 480 desktop capacity, 0 mobile shadows.

import * as THREE from '../../vendor/three.module.min.js';
import { BOSS_TYPES, COLORS, ENEMY_TYPES, MAP, PADS_BY_ID, WAVES } from '../config.js';
import { animateBossRig, buildBossRig, disposeBossRig } from './boss_visuals.js';

const MOBILE_MAX_UNITS = 360;
const DESKTOP_MAX_UNITS = 480;
const MAX_BOMBER_KEGS = 24;

// Spatial hash grid covering the full arena (x: [-20, 20], z: [-16, 30], cellSize = 1.8)
const GRID_MIN_X = -20.0;
const GRID_MIN_Z = -16.0;
const CELL_SIZE = 1.8;
const INV_CELL = 1.0 / CELL_SIZE;
const GRID_COLS = 23; // ceil(40 / 1.8)
const GRID_ROWS = 26; // ceil(46 / 1.8)
const GRID_CELLS = GRID_COLS * GRID_ROWS;

const DEATH_POP_DURATION = 0.18;
const BOSS_DEATH_DURATION = 0.55;
const EMPEROR_SUMMON_INTERVAL = 7.0;
const EMPEROR_SUMMON_COUNT = 4;

const FALLBACK_BOMBER_DEF = {
  id: 'bomber',
  name: 'Goblin Bomber',
  ruName: 'Гоблин-Подрывник',
  hp: 36,
  speed: 4.15,
  radius: 0.46,
  scale: 1.05,
  color: 0xff8c1a,
  accentColor: 0xffd23f,
  damage: 85,
  attackRate: 1.0,
  coinDrop: 2,
  coinChance: 1.0,
  score: 28,
  blastRadius: 4.2,
  blastDamage: 120,
};

const TYPE_TO_CODE = { raider: 0, sprinter: 1, brute: 2, bomber: 3 };
const CODE_TO_TYPE = ['raider', 'sprinter', 'brute', 'bomber'];

// Linear RGB tint multipliers per class (baked vertex colors are fiery scarlet #E61E1E / #FF2E24 + thin steel rim)
const CLASS_TINT = [
  [1.08, 1.02, 0.98], // 0: raider — blazing fiery scarlet sea!
  [1.24, 1.18, 0.74], // 1: sprinter — hot scarlet-orange runner
  [0.84, 0.68, 0.72], // 2: brute — rich deep royal crimson armored giant (never dark muddy black!)
  [1.34, 1.50, 0.52], // 3: bomber — unmistakable bright orange-gold goblin demolitionist!
];

function detectMobilePerf() {
  if (typeof window === 'undefined') return false;
  if (window.__TR_PERF__ && typeof window.__TR_PERF__.isMobile === 'boolean') {
    return window.__TR_PERF__.isMobile;
  }
  if (window.__BR_PERF__ && typeof window.__BR_PERF__.isMobile === 'boolean') {
    return window.__BR_PERF__.isMobile;
  }
  try {
    const q = new URLSearchParams(window.location?.search || '').get('quality');
    if (q === 'mobile') return true;
    if (q === 'desktop') return false;
  } catch (_) {}
  const tgPlat = window.Telegram?.WebApp?.platform;
  if (tgPlat === 'android' || tgPlat === 'ios') return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  const touch = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  return touch > 0 && Math.min(window.innerWidth || 9999, window.innerHeight || 9999) <= 900;
}

/**
 * Merges multi-part geometries with baked per-part linear vertex colors
 * (position + normal + color) into a single non-indexed BufferGeometry.
 */
function mergeColoredGeometries(parts) {
  const prepared = [];
  let totalVerts = 0;
  const tmpColor = new THREE.Color();

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const src = p.geom;
    const g = src.index ? src.toNonIndexed() : src.clone();

    if (p.sx !== undefined || p.sy !== undefined || p.sz !== undefined) {
      g.scale(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
    }
    if (p.rx) g.rotateX(p.rx);
    if (p.ry) g.rotateY(p.ry);
    if (p.rz) g.rotateZ(p.rz);
    if (p.tx || p.ty || p.tz) {
      g.translate(p.tx || 0, p.ty || 0, p.tz || 0);
    }
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }

    totalVerts += g.attributes.position.count;
    tmpColor.setHex(p.color !== undefined ? p.color : 0xffffff);
    prepared.push({ geom: g, r: tmpColor.r, g: tmpColor.g, b: tmpColor.b });
    src.dispose();
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  let off = 0;

  for (let i = 0; i < prepared.length; i++) {
    const item = prepared[i];
    const pArr = item.geom.attributes.position.array;
    const nArr = item.geom.attributes.normal.array;
    positions.set(pArr, off);
    normals.set(nArr, off);
    for (let j = 0; j < pArr.length; j += 3) {
      colors[off + j] = item.r;
      colors[off + j + 1] = item.g;
      colors[off + j + 2] = item.b;
    }
    off += pArr.length;
    item.geom.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Single-draw-call Fiery Scarlet Raider unit geometry: EXACTLY 63 triangles (<= 64 tris!).
 * Top hood/helmet/shoulders painted vivid scarlet #FF2E24 / #E61E1E (so 360-480 units read as
 * a blazing crimson sea from the 45-deg overhead isometric camera!) with thin steel helmet rim,
 * bright pale eyes, crimson buckler shield, and glinting steel war-axe blade.
 */
function buildHordeUnitGeometry() {
  return mergeColoredGeometries([
    // Tapered fiery scarlet cloak/tunic body (10 tris)
    { geom: new THREE.CylinderGeometry(0.20, 0.31, 0.68, 5, 1, true), color: 0xe61e1e, ty: 0.34 },
    // Bright crimson armored shoulder mantle — vivid from top-down camera! (12 tris)
    { geom: new THREE.BoxGeometry(0.58, 0.15, 0.30), color: 0xff2e24, ty: 0.65 },
    // Vivid scarlet hooded war-helmet dome (8 tris)
    { geom: new THREE.OctahedronGeometry(0.21, 0), color: 0xff2e24, sx: 1.08, sy: 1.08, sz: 1.08, ty: 0.89 },
    // Pointed fiery-crimson hood crest peak (5 tris)
    { geom: new THREE.ConeGeometry(0.21, 0.23, 5, 1, true), color: 0xe61e1e, ty: 1.03 },
    // Thin brushed-steel helmet brow rim band (10 tris)
    { geom: new THREE.CylinderGeometry(0.208, 0.214, 0.042, 5, 1, true), color: 0xd6dfec, ty: 0.83 },
    // Bright pale-gold glowing eyes (2+2 = 4 tris)
    { geom: new THREE.PlaneGeometry(0.075, 0.05), color: 0xfff6cc, tx: -0.068, ty: 0.81, tz: 0.195 },
    { geom: new THREE.PlaneGeometry(0.075, 0.05), color: 0xfff6cc, tx: 0.068, ty: 0.81, tz: 0.195 },
    // Left crimson-faced diamond buckler shield (8 tris)
    {
      geom: new THREE.OctahedronGeometry(0.20, 0),
      color: 0xc81c22,
      sx: 0.24,
      sy: 0.96,
      sz: 0.82,
      tx: -0.32,
      ty: 0.48,
      tz: 0.10,
    },
    // Right glinting brushed-steel war-axe blade (6 tris)
    {
      geom: new THREE.ConeGeometry(0.11, 0.46, 3),
      color: 0xdce4f0,
      sx: 0.38,
      sy: 1.0,
      sz: 1.15,
      rx: 0.42,
      tx: 0.34,
      ty: 0.56,
      tz: 0.16,
    },
  ]);
}

/**
 * Overhead pulsing powder keg geometry for Goblin Bombers: EXACTLY 16 triangles!
 * Red gunpowder barrel (12 tris) + bright yellow-gold burning fuse cone (4 tris).
 */
function buildBomberKegGeometry() {
  return mergeColoredGeometries([
    // 6-sided open-ended red gunpowder barrel (12 tris)
    { geom: new THREE.CylinderGeometry(0.23, 0.21, 0.44, 6, 1, true), color: 0xd92618, ty: 0.0 },
    // Glowing golden-yellow fuse flame cap on top (4 tris)
    { geom: new THREE.ConeGeometry(0.15, 0.18, 4, 1, true), color: 0xffe84d, ty: 0.29 },
  ]);
}

// Fast zero-alloc column-major YXZ transform writer
function writeYXZMatrix(arr, idx, px, py, pz, rx, syYaw, cyYaw, rz, scx, scy, scz) {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cz = rz === 0 ? 1 : Math.cos(rz);
  const sz = rz === 0 ? 0 : Math.sin(rz);

  const o = idx << 4;
  arr[o] = (cyYaw * cz + syYaw * sx * sz) * scx;
  arr[o + 1] = (cx * sz) * scx;
  arr[o + 2] = (-syYaw * cz + cyYaw * sx * sz) * scx;
  arr[o + 3] = 0;

  arr[o + 4] = (-cyYaw * sz + syYaw * sx * cz) * scy;
  arr[o + 5] = (cx * cz) * scy;
  arr[o + 6] = (syYaw * sz + cyYaw * sx * cz) * scy;
  arr[o + 7] = 0;

  arr[o + 8] = (syYaw * cx) * scz;
  arr[o + 9] = (-sx) * scz;
  arr[o + 10] = (cyYaw * cx) * scz;
  arr[o + 11] = 0;

  arr[o + 12] = px;
  arr[o + 13] = py;
  arr[o + 14] = pz;
  arr[o + 15] = 1;
}

function writeRGB(arr, idx, r, g, b) {
  const o = idx * 3;
  arr[o] = r;
  arr[o + 1] = g;
  arr[o + 2] = b;
}

function fallbackGroundY(x, z) {
  if (z <= MAP.stairs.minZ) return MAP.plateau.y;
  if (z >= MAP.stairs.maxZ) {
    const dx = x - MAP.outpostLedge.x;
    const dz = z - MAP.outpostLedge.z;
    if (Math.abs(dx) <= MAP.outpostLedge.width * 0.5 && Math.abs(dz) <= MAP.outpostLedge.depth * 0.5) {
      return MAP.outpostLedge.y;
    }
    return MAP.valley.y;
  }
  if (x >= MAP.stairs.minX - 0.3 && x <= MAP.stairs.maxX + 0.3) {
    const t = (z - MAP.stairs.minZ) / (MAP.stairs.maxZ - MAP.stairs.minZ);
    return MAP.stairs.topY * (1 - t);
  }
  return MAP.valley.y;
}

export function createHorde({ scene, state, events, map } = {}) {
  const isMobile = detectMobilePerf();
  const MAX_UNITS = isMobile ? MOBILE_MAX_UNITS : DESKTOP_MAX_UNITS;
  const allowCastShadow = !isMobile;

  const group = new THREE.Group();
  group.name = 'throne-rush-horde';

  // 1) Single-draw-call Fiery Crimson Sea InstancedMesh (63 tris/unit <= 64, MeshLambertMaterial, 0 mobile shadows)
  const unitGeom = buildHordeUnitGeometry();
  const unitMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(0x3a0505),
    emissiveIntensity: 0.22,
  });
  const hordeMesh = new THREE.InstancedMesh(unitGeom, unitMat, MAX_UNITS);
  hordeMesh.name = 'Horde_CrimsonSea';
  hordeMesh.frustumCulled = false;
  hordeMesh.castShadow = allowCastShadow;
  hordeMesh.receiveShadow = false;
  hordeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const whiteCol = new THREE.Color(0xffffff);
  for (let i = 0; i < MAX_UNITS; i++) {
    hordeMesh.setMatrixAt(i, zeroMat);
    hordeMesh.setColorAt(i, whiteCol);
  }
  hordeMesh.instanceMatrix.needsUpdate = true;
  if (hordeMesh.instanceColor) {
    hordeMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    hordeMesh.instanceColor.needsUpdate = true;
  }
  hordeMesh.count = 0;
  group.add(hordeMesh);

  // 2) Tiny dedicated InstancedMesh for Goblin Bomber overhead pulsing powder kegs (max 24, 16 tris/keg, 0 DC when empty)
  const kegGeom = buildBomberKegGeometry();
  const kegMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
  });
  const bomberKegMesh = new THREE.InstancedMesh(kegGeom, kegMat, MAX_BOMBER_KEGS);
  bomberKegMesh.name = 'Horde_BomberKegs';
  bomberKegMesh.frustumCulled = false;
  bomberKegMesh.castShadow = false;
  bomberKegMesh.receiveShadow = false;
  bomberKegMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < MAX_BOMBER_KEGS; i++) {
    bomberKegMesh.setMatrixAt(i, zeroMat);
    bomberKegMesh.setColorAt(i, whiteCol);
  }
  bomberKegMesh.instanceMatrix.needsUpdate = true;
  if (bomberKegMesh.instanceColor) {
    bomberKegMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    bomberKegMesh.instanceColor.needsUpdate = true;
  }
  bomberKegMesh.count = 0;
  group.add(bomberKegMesh);

  // 3) 4-Tier Sculpted Boss Rig Cache (lazy-built via boss_visuals.js; strictly 1 visible at a time)
  const bossRigCache = new Map();
  let activeBossRig = null;

  function acquireBossRig(tierOrId) {
    const key = tierOrId || 1;
    let rig = bossRigCache.get(key);
    if (!rig) {
      rig = buildBossRig(key);
      rig.root.visible = false;
      group.add(rig.root);
      bossRigCache.set(key, rig);
    }
    if (activeBossRig && activeBossRig !== rig) {
      activeBossRig.root.visible = false;
      if (activeBossRig.slashArc) activeBossRig.slashArc.visible = false;
    }
    activeBossRig = rig;
    return rig;
  }

  function hideAllBossRigs() {
    for (const rig of bossRigCache.values()) {
      rig.root.visible = false;
      if (rig.slashArc) rig.slashArc.visible = false;
    }
  }

  if (scene) {
    scene.add(group);
  }

  // SoA pre-allocated unit buffers (zero GC per frame)
  const uAlive = new Uint8Array(MAX_UNITS);
  const uDying = new Uint8Array(MAX_UNITS);
  const uType = new Uint8Array(MAX_UNITS);
  const uFlank = new Uint8Array(MAX_UNITS);
  const uX = new Float32Array(MAX_UNITS);
  const uY = new Float32Array(MAX_UNITS);
  const uZ = new Float32Array(MAX_UNITS);
  const uVx = new Float32Array(MAX_UNITS);
  const uVz = new Float32Array(MAX_UNITS);
  const uKbX = new Float32Array(MAX_UNITS);
  const uKbZ = new Float32Array(MAX_UNITS);
  const uHp = new Float32Array(MAX_UNITS);
  const uMaxHp = new Float32Array(MAX_UNITS);
  const uSpeed = new Float32Array(MAX_UNITS);
  const uRadius = new Float32Array(MAX_UNITS);
  const uScale = new Float32Array(MAX_UNITS);
  const uDamage = new Float32Array(MAX_UNITS);
  const uAttackRate = new Float32Array(MAX_UNITS);
  const uAttackCd = new Float32Array(MAX_UNITS);
  const uCoinDrop = new Uint8Array(MAX_UNITS);
  const uCoinChance = new Float32Array(MAX_UNITS);
  const uScore = new Uint16Array(MAX_UNITS);
  const uHitFlash = new Float32Array(MAX_UNITS);
  const uAnimPhase = new Float32Array(MAX_UNITS);
  const uDieAge = new Float32Array(MAX_UNITS);
  const uYaw = new Float32Array(MAX_UNITS);
  const uLaneOff = new Float32Array(MAX_UNITS);

  // Zero-GC Elemental Status SoA arrays (Frost slow & Fire burn)
  const uSlowTimer = new Float32Array(MAX_UNITS);
  const uSlowFactor = new Float32Array(MAX_UNITS);
  const uBurnTimer = new Float32Array(MAX_UNITS);
  const uBurnDps = new Float32Array(MAX_UNITS);
  uSlowFactor.fill(1.0);

  // O(N) zero-GC Spatial Hash Grid
  const cellHead = new Int16Array(GRID_CELLS);
  const cellCount = new Uint8Array(GRID_CELLS);
  const unitNext = new Int16Array(MAX_UNITS);
  cellHead.fill(-1);
  unitNext.fill(-1);

  const hordeMatArr = hordeMesh.instanceMatrix.array;
  const hordeColArr = hordeMesh.instanceColor.array;
  const kegMatArr = bomberKegMesh.instanceMatrix.array;
  const kegColArr = bomberKegMesh.instanceColor.array;

  // Iterative queue for chain-detonating Goblin Bombers (prevents unbounded recursion)
  const bomberBlastQueue = [];
  let processingBomberQueue = false;

  let activeUnits = 0;
  let spawnCursor = 0;
  let elapsed = 0;

  // Boss runtime state (supports all 4 tiers + elemental statuses + Wave 7 Emperor Bomber summons!)
  const boss = {
    alive: false,
    dying: false,
    tier: 1,
    id: 'crimson_ogre',
    name: BOSS_TYPES.crimson_ogre.ruName,
    wave: 2,
    x: 0,
    y: 0,
    z: 20,
    vx: 0,
    vz: 0,
    yaw: Math.PI,
    hp: 0,
    maxHp: 1,
    speed: 2.05,
    radius: 1.65,
    scale: 2.8,
    damage: 34,
    cleaveRadius: 3.4,
    attackInterval: 2.2,
    attackCd: 0.6,
    swingTimer: 0,
    swingDuration: 0.68,
    swingHitApplied: false,
    swingTargetKind: null,
    hitFlash: 0,
    hitFlashCd: 0,
    slowTimer: 0,
    slowFactor: 1.0,
    burnTimer: 0,
    burnDps: 0,
    summonsBombers: false,
    summonInterval: EMPEROR_SUMMON_INTERVAL,
    summonCount: EMPEROR_SUMMON_COUNT,
    summonTimer: 4.0,
    animPhase: 0,
    dieAge: 0,
    coinDrop: 28,
    score: 450,
  };

  // Reusable public boss snapshot object (zero GC on getBoss() queries)
  const bossSnapshot = {
    alive: false,
    active: false,
    isBoss: true,
    tier: 1,
    id: '',
    name: '',
    wave: 1,
    x: 0,
    y: 0,
    z: 0,
    hp: 0,
    maxHp: 1,
    radius: 1.65,
  };

  // Arena key points from config contract
  const keepX = MAP.keep.x;
  const keepZ = MAP.keep.z;
  const keepRadius = MAP.keep.radius;
  const stairsMinX = MAP.stairs.minX;
  const stairsMaxX = MAP.stairs.maxX;
  const stairsTopZ = MAP.stairs.minZ;
  const stairsBotZ = MAP.stairs.maxZ;
  const outpostX = MAP.outpostLedge.x;
  const outpostZ = MAP.outpostLedge.z;
  const outpostRadius = 2.45;
  const rightTower = PADS_BY_ID.tower_right_stairs || { x: 6.2, z: 0.2 };
  const leftTower = PADS_BY_ID.pad_left_stairs || { x: -6.2, z: 0.2 };
  const frostTowerPad = PADS_BY_ID.pad_frost_tower || { x: 10.2, z: -0.4 };
  const goldMinePad = PADS_BY_ID.pad_gold_mine || { x: 4.2, z: -9.8 };
  const plateauObstacles = [rightTower, leftTower, frostTowerPad, goldMinePad];

  function getEnemyDef(type) {
    if (type === 'bomber') {
      return ENEMY_TYPES.bomber ? { ...FALLBACK_BOMBER_DEF, ...ENEMY_TYPES.bomber } : FALLBACK_BOMBER_DEF;
    }
    return Object.prototype.hasOwnProperty.call(ENEMY_TYPES, type) ? ENEMY_TYPES[type] : ENEMY_TYPES.raider;
  }

  function getBlastRadiusMult() {
    const direct = state?.blastRadiusMult ?? state?.blessingMods?.blastRadiusMult;
    if (Number.isFinite(direct) && direct > 0.2) return direct;
    if (Array.isArray(state?.activeBlessings) && state.activeBlessings.length > 0) {
      let stacks = 0;
      for (let i = 0; i < state.activeBlessings.length; i++) {
        const entry = state.activeBlessings[i];
        const id = typeof entry === 'string' ? entry : entry?.id;
        if (id === 'mega_boulders') stacks++;
      }
      if (stacks > 0) return 1 + stacks * 0.45;
    }
    return 1.0;
  }

  function getGoldBonusMult() {
    const direct = state?.goldBonus ?? state?.blessingMods?.goldBonus;
    if (Number.isFinite(direct) && direct > 0) return 1 + direct;
    if (Array.isArray(state?.activeBlessings) && state.activeBlessings.length > 0) {
      let stacks = 0;
      for (let i = 0; i < state.activeBlessings.length; i++) {
        const entry = state.activeBlessings[i];
        const id = typeof entry === 'string' ? entry : entry?.id;
        if (id === 'gold_magnet') stacks++;
      }
      if (stacks > 0) return 1 + stacks * 0.25;
    }
    return 1.0;
  }

  function getGroundY(x, z) {
    if (map && typeof map.getGroundY === 'function') {
      const y = map.getGroundY(x, z);
      if (Number.isFinite(y)) return y;
    }
    return fallbackGroundY(x, z);
  }

  function syncEnemyCount() {
    const total = activeUnits + (boss.alive ? 1 : 0);
    if (state) state.enemyCount = total;
    return total;
  }

  function gridCol(x) {
    const c = Math.floor((x - GRID_MIN_X) * INV_CELL);
    return c < 0 ? 0 : c >= GRID_COLS ? GRID_COLS - 1 : c;
  }

  function gridRow(z) {
    const r = Math.floor((z - GRID_MIN_Z) * INV_CELL);
    return r < 0 ? 0 : r >= GRID_ROWS ? GRID_ROWS - 1 : r;
  }

  function rebuildGrid() {
    cellHead.fill(-1);
    cellCount.fill(0);
    for (let i = 0; i < MAX_UNITS; i++) {
      if (!uAlive[i]) continue;
      const cell = gridRow(uZ[i]) * GRID_COLS + gridCol(uX[i]);
      unitNext[i] = cellHead[cell];
      cellHead[cell] = i;
      if (cellCount[cell] < 255) cellCount[cell]++;
    }
  }

  function acquireSlot() {
    for (let n = 0; n < MAX_UNITS; n++) {
      const idx = (spawnCursor + n) % MAX_UNITS;
      if (!uAlive[idx] && !uDying[idx]) {
        spawnCursor = (idx + 1) % MAX_UNITS;
        return idx;
      }
    }
    // If saturated only due to brief 0.18s death pops, reclaim a dying slot immediately
    for (let n = 0; n < MAX_UNITS; n++) {
      const idx = (spawnCursor + n) % MAX_UNITS;
      if (!uAlive[idx]) {
        spawnCursor = (idx + 1) % MAX_UNITS;
        return idx;
      }
    }
    return -1;
  }

  function spawnUnit(type = 'raider', x, z, hpScale = 1) {
    const idx = acquireSlot();
    if (idx < 0) return false;

    const validType = Object.prototype.hasOwnProperty.call(TYPE_TO_CODE, type) ? type : 'raider';
    const def = getEnemyDef(validType);
    const scaleMult = Number.isFinite(hpScale) && hpScale > 0 ? hpScale : 1;

    const sx = Number.isFinite(x)
      ? x
      : MAP.spawnZone.minX + Math.random() * (MAP.spawnZone.maxX - MAP.spawnZone.minX);
    const sz = Number.isFinite(z)
      ? z
      : MAP.spawnZone.minZ + Math.random() * (MAP.spawnZone.maxZ - MAP.spawnZone.minZ);
    const clampedX = Math.max(MAP.valley.minX + 0.5, Math.min(MAP.valley.maxX - 0.5, sx));
    const clampedZ = Math.max(MAP.plateau.minZ + 0.8, Math.min(MAP.valley.maxZ - 0.4, sz));

    const hp = Math.max(1, Math.round(def.hp * scaleMult));

    uAlive[idx] = 1;
    uDying[idx] = 0;
    uType[idx] = TYPE_TO_CODE[validType] ?? 0;
    uFlank[idx] = validType !== 'bomber' && clampedZ > 11.0 && clampedX > 2.0 && Math.random() < 0.26 ? 1 : 0;
    uX[idx] = clampedX;
    uZ[idx] = clampedZ;
    uY[idx] = getGroundY(clampedX, clampedZ);
    uVx[idx] = 0;
    uVz[idx] = -def.speed;
    uKbX[idx] = 0;
    uKbZ[idx] = 0;
    uHp[idx] = hp;
    uMaxHp[idx] = hp;
    uSpeed[idx] = def.speed * (0.92 + Math.random() * 0.16);
    uRadius[idx] = def.radius;
    uScale[idx] = def.scale * (0.95 + Math.random() * 0.10);
    uDamage[idx] = def.damage;
    uAttackRate[idx] = def.attackRate || 1.1;
    uAttackCd[idx] = Math.random() * 0.25;
    uCoinDrop[idx] = def.coinDrop || 1;
    uCoinChance[idx] = def.coinChance ?? 0.85;
    uScore[idx] = def.score || 10;
    uHitFlash[idx] = 0;
    uAnimPhase[idx] = Math.random() * Math.PI * 2;
    uDieAge[idx] = 0;
    uYaw[idx] = Math.PI;
    uLaneOff[idx] = (Math.random() - 0.5) * 4.8;
    uSlowTimer[idx] = 0;
    uSlowFactor[idx] = 1.0;
    uBurnTimer[idx] = 0;
    uBurnDps[idx] = 0;

    activeUnits++;
    const cell = gridRow(clampedZ) * GRID_COLS + gridCol(clampedX);
    unitNext[idx] = cellHead[cell];
    cellHead[cell] = idx;
    if (cellCount[cell] < 255) cellCount[cell]++;

    syncEnemyCount();
    return idx;
  }

  function resolveBossConfig(waveNum) {
    if (typeof waveNum === 'string' && BOSS_TYPES[waveNum]) {
      return { def: BOSS_TYPES[waveNum], hpMult: 1, wave: BOSS_TYPES[waveNum].wave || 2 };
    }
    const w = Number.isFinite(waveNum) && waveNum >= 1 ? Math.floor(waveNum) : (state?.wave || 2);
    const waveDef = WAVES[w - 1];
    if (waveDef && waveDef.bossId && BOSS_TYPES[waveDef.bossId]) {
      return { def: BOSS_TYPES[waveDef.bossId], hpMult: 1, wave: w };
    }
    // 7-wave campaign mapping: Wave 2 -> Tier 1, Wave 3-4 -> Tier 2, Wave 5-6 -> Tier 3, Wave 7+ -> Tier 4 Emperor
    if (w <= 2) {
      return { def: BOSS_TYPES.crimson_ogre, hpMult: w === 1 ? 0.72 : 1, wave: w };
    }
    if (w <= 4) {
      return { def: BOSS_TYPES.iron_warlord, hpMult: 1, wave: w };
    }
    if (w <= 6) {
      return { def: BOSS_TYPES.blood_titan, hpMult: 1, wave: w };
    }
    if (w === 7) {
      return { def: BOSS_TYPES.horde_overlord, hpMult: 1, wave: w };
    }
    const extra = w - Math.max(5, WAVES.length);
    return {
      def: BOSS_TYPES.horde_overlord,
      hpMult: 1 + Math.max(1, extra) * 0.35,
      wave: w,
      nameSuffix: ` УР.${w}`,
    };
  }

  function spawnBoss(waveNum = 2, x, z) {
    const { def, hpMult, wave, nameSuffix } = resolveBossConfig(waveNum);
    const bx = Number.isFinite(x) ? x : (Math.random() - 0.5) * 4.0;
    const bz = Number.isFinite(z) ? z : 19.8;
    const by = getGroundY(bx, bz);
    const maxHp = Math.max(100, Math.round(def.hp * hpMult));

    const rig = acquireBossRig(def.id);

    boss.alive = true;
    boss.dying = false;
    boss.tier = rig.tier;
    boss.id = def.id;
    boss.name = `${def.ruName}${nameSuffix || ''}`;
    boss.wave = wave;
    boss.x = bx;
    boss.y = by;
    boss.z = bz;
    boss.vx = 0;
    boss.vz = -def.speed;
    boss.yaw = Math.PI;
    boss.hp = maxHp;
    boss.maxHp = maxHp;
    boss.speed = def.speed;
    boss.radius = def.radius;
    boss.scale = def.scale || rig.defaultScale;
    boss.damage = Math.round(def.damage * (1 + Math.max(0, wave - 7) * 0.12));
    boss.cleaveRadius = def.cleaveRadius;
    boss.attackInterval = def.attackInterval;
    boss.attackCd = 0.7;
    boss.swingTimer = 0;
    boss.swingDuration = 0.68;
    boss.swingHitApplied = false;
    boss.swingTargetKind = null;
    boss.hitFlash = 0;
    boss.hitFlashCd = 0;
    boss.slowTimer = 0;
    boss.slowFactor = 1.0;
    boss.burnTimer = 0;
    boss.burnDps = 0;
    // Wave 7+ Colossal Horde Emperor summons 4 Goblin Bombers after 4.0s, then every 7.0s!
    boss.summonsBombers = Boolean(def.summonsBombers || rig.tier >= 4);
    boss.summonInterval = Number.isFinite(def.summonInterval) && def.summonInterval > 0
      ? def.summonInterval
      : EMPEROR_SUMMON_INTERVAL;
    boss.summonCount = Number.isFinite(def.summonCount) && def.summonCount > 0
      ? Math.floor(def.summonCount)
      : EMPEROR_SUMMON_COUNT;
    boss.summonTimer = 4.0;
    boss.animPhase = 0;
    boss.dieAge = 0;
    boss.coinDrop = def.coinDrop || 30;
    boss.score = def.score || 500;

    rig.hitFlash = 0;
    if (rig.armorMat) rig.armorMat.color.setRGB(1.0, 1.0, 1.0);
    rig.root.visible = true;
    rig.root.position.set(bx, by, bz);
    rig.root.rotation.set(0, boss.yaw, 0);
    rig.root.scale.setScalar(boss.scale);
    if (rig.slashArc) rig.slashArc.visible = false;
    if (rig.telegraphRing) rig.telegraphRing.visible = true;
    if (rig.telegraphInner) rig.telegraphInner.visible = false;
    if (rig.impactCracks) rig.impactCracks.visible = true;
    animateBossRig(rig, 0.016, 0, 0, false);

    if (state) {
      state.bossActive = true;
      state.bossName = boss.name;
      state.bossHp = maxHp;
      state.bossMaxHp = maxHp;
    }
    syncEnemyCount();

    events?.emit('boss:spawn', {
      id: boss.id,
      tier: boss.tier,
      name: boss.name,
      wave: boss.wave,
      hp: maxHp,
      maxHp,
      x: bx,
      y: by,
      z: bz,
    });

    return getBoss();
  }

  function dropCoinsForUnit(ux, uy, uz, count, chance, combatFx) {
    const goldMult = getGoldBonusMult();
    const effChance = Math.min(1, chance * goldMult);
    if (effChance < 1 && Math.random() > effChance) return 0;
    const bonusExtra = goldMult > 1.05 && Math.random() < (goldMult - 1) ? 1 : 0;
    const totalCount = count + bonusExtra;
    let dropped = 0;
    for (let c = 0; c < totalCount; c++) {
      const ox = (Math.random() - 0.5) * 0.7;
      const oz = (Math.random() - 0.5) * 0.7;
      if (combatFx && typeof combatFx.spawnCoin === 'function') {
        combatFx.spawnCoin(ux + ox, uy + 0.35, uz + oz, 1);
      } else {
        events?.emit('coin:spawn', { x: ux + ox, y: uy + 0.35, z: uz + oz, val: 1 });
      }
      dropped++;
    }
    return dropped;
  }

  function processBomberQueue(combatFx) {
    if (processingBomberQueue) return;
    processingBomberQueue = true;
    try {
      const bomberDef = getEnemyDef('bomber');
      const blastMult = getBlastRadiusMult();
      while (bomberBlastQueue.length > 0) {
        const blast = bomberBlastQueue.shift();
        const bx = blast.x;
        const by = blast.y;
        const bz = blast.z;
        const r = (bomberDef.blastRadius || 4.2) * blastMult;
        const dmg = bomberDef.blastDamage || 120;

        // Visual fiery chain-explosion ring & particles
        if (combatFx && typeof combatFx.spawnSlashRing === 'function') {
          combatFx.spawnSlashRing(bx, by + 0.38, bz, r, 0xff6a1a);
        }
        if (combatFx && typeof combatFx.spawnBurst === 'function') {
          combatFx.spawnBurst(bx, by + 0.55, bz, 0xff7b1c, 14);
          combatFx.spawnBurst(bx, by + 0.55, bz, 0xffd23f, 8);
        }

        // Blast neighboring enemies (clears 8-12 surrounding raiders + chains into adjacent bombers!)
        const hits = damageArea(bx, bz, r, dmg, 9.5, combatFx);
        // Lightly scorch survivors on blast rim
        applyBurn(bx, bz, r * 1.05, 16, 2.2);

        events?.emit('bomber:explode', {
          x: bx,
          y: by + 0.5,
          z: bz,
          radius: r,
          damage: dmg,
          hits,
          fromBarricade: Boolean(blast.fromBarricade),
        });
      }
    } finally {
      processingBomberQueue = false;
    }
  }

  function killUnit(idx, combatFx, opts = {}) {
    if (!uAlive[idx]) return false;
    uAlive[idx] = 0;
    uDying[idx] = 1;
    uDieAge[idx] = 0;
    uHp[idx] = 0;
    uSlowTimer[idx] = 0;
    uBurnTimer[idx] = 0;
    activeUnits = Math.max(0, activeUnits - 1);

    const ux = uX[idx];
    const uy = uY[idx];
    const uz = uZ[idx];
    const typeCode = uType[idx];
    const typeName = CODE_TO_TYPE[typeCode] || 'raider';
    const scoreVal = uScore[idx];
    const isBomber = typeCode === 3;

    if (state) {
      state.kills = (state.kills || 0) + 1;
      state.score = (state.score || 0) + scoreVal;
    }
    syncEnemyCount();

    const dropped = dropCoinsForUnit(ux, uy, uz, uCoinDrop[idx], uCoinChance[idx], combatFx);
    if (combatFx && typeof combatFx.spawnBurst === 'function') {
      combatFx.spawnBurst(ux, uy + 0.48, uz, isBomber ? 0xff8c1a : COLORS.enemyRed, isBomber ? 8 : 4);
    }

    events?.emit('enemy:kill', {
      idx,
      type: typeName,
      x: ux,
      y: uy + 0.45,
      z: uz,
      coins: dropped,
      score: scoreVal,
      isBoss: false,
      isBomber,
      killsApplied: true,
      scoreApplied: true,
    });

    // Goblin Bomber detonates on death, blowing up nearby enemies in a chain reaction!
    if (isBomber && !opts.suppressBlast) {
      bomberBlastQueue.push({
        x: ux,
        y: uy,
        z: uz,
        fromBarricade: Boolean(opts.fromBarricade),
      });
      processBomberQueue(combatFx);
    }

    return true;
  }

  function damageUnit(idx, dmg, kx = 0, kz = 0, combatFx) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_UNITS || !uAlive[idx]) return false;
    const applied = Number.isFinite(dmg) && dmg > 0 ? dmg : 0;
    if (applied <= 0) return false;

    uHp[idx] -= applied;
    uHitFlash[idx] = 0.075;

    const resist = uType[idx] === 2 ? 0.55 : 0.0; // brutes resist knockback
    if (Number.isFinite(kx) && kx !== 0) {
      uKbX[idx] = Math.max(-14, Math.min(14, uKbX[idx] + kx * (1 - resist)));
    }
    if (Number.isFinite(kz) && kz !== 0) {
      uKbZ[idx] = Math.max(-14, Math.min(14, uKbZ[idx] + kz * (1 - resist)));
    }

    if (uHp[idx] <= 0) {
      killUnit(idx, combatFx);
    }
    // Return true whenever a living unit was hit (prevents arrow impact fallback double-hit in combat_fx.js)
    return true;
  }

  function damageBoss(dmg, combatFx, opts) {
    if (!boss.alive) return false;
    const applied = Number.isFinite(dmg) && dmg > 0 ? dmg : 0;
    if (applied <= 0) return false;

    boss.hp -= applied;
    if (!opts?.suppressFlash && boss.hitFlashCd <= 0) {
      boss.hitFlash = 0.06;
      boss.hitFlashCd = 0.22;
      if (activeBossRig) {
        activeBossRig.hitFlash = 0.06;
      }
    }

    if (boss.hp <= 0) {
      boss.hp = 0;
      boss.alive = false;
      boss.dying = true;
      boss.dieAge = 0;
      boss.slowTimer = 0;
      boss.burnTimer = 0;

      if (state) {
        state.bossActive = false;
        state.bossHp = 0;
        state.kills = (state.kills || 0) + 1;
        state.score = (state.score || 0) + boss.score;
      }
      syncEnemyCount();

      // Celebratory golden fountain of 25–40 coins!
      const coinCount = Math.max(25, Math.min(40, boss.coinDrop));
      for (let c = 0; c < coinCount; c++) {
        const angle = (c / coinCount) * Math.PI * 2 + Math.random() * 0.35;
        const dist = 0.6 + Math.random() * 2.6;
        const cx = boss.x + Math.cos(angle) * dist;
        const cz = boss.z + Math.sin(angle) * dist;
        const cy = getGroundY(cx, cz) + 0.5 + Math.random() * 0.8;
        if (combatFx && typeof combatFx.spawnCoin === 'function') {
          combatFx.spawnCoin(cx, cy, cz, 1);
        } else {
          events?.emit('coin:spawn', { x: cx, y: cy, z: cz, val: 1 });
        }
      }

      if (combatFx && typeof combatFx.spawnBurst === 'function') {
        combatFx.spawnBurst(boss.x, boss.y + 1.6, boss.z, COLORS.bossCrimson, 18);
        combatFx.spawnBurst(boss.x, boss.y + 1.4, boss.z, COLORS.coinGold, 12);
      }
      if (combatFx && typeof combatFx.spawnSlashRing === 'function') {
        combatFx.spawnSlashRing(boss.x, boss.y + 0.4, boss.z, boss.cleaveRadius * 1.25, COLORS.coinGold);
      }

      events?.emit('boss:kill', {
        id: boss.id,
        tier: boss.tier,
        name: boss.name,
        wave: boss.wave,
        x: boss.x,
        y: boss.y + 1.4,
        z: boss.z,
        coins: coinCount,
        score: boss.score,
        killsApplied: true,
        scoreApplied: true,
      });
      return true;
    }

    if (state) {
      state.bossHp = Math.ceil(boss.hp);
    }
    events?.emit('boss:hit', {
      id: boss.id,
      tier: boss.tier,
      name: boss.name,
      hp: Math.ceil(boss.hp),
      maxHp: boss.maxHp,
      damage: applied,
      x: boss.x,
      y: boss.y + 1.4,
      z: boss.z,
    });
    return false;
  }

  function damageArea(x, z, radius, dmg, knock = 0, combatFx) {
    const r = Number.isFinite(radius) && radius > 0 ? radius : 2.5;
    const baseDmg = Number.isFinite(dmg) && dmg > 0 ? dmg : 0;
    if (baseDmg <= 0) return 0;

    let hits = 0;
    const padR = r + 0.8;
    const cMin = gridCol(x - padR);
    const cMax = gridCol(x + padR);
    const rMin = gridRow(z - padR);
    const rMax = gridRow(z + padR);

    for (let row = rMin; row <= rMax; row++) {
      const rowOff = row * GRID_COLS;
      for (let col = cMin; col <= cMax; col++) {
        let idx = cellHead[rowOff + col];
        while (idx !== -1) {
          const next = unitNext[idx];
          if (uAlive[idx]) {
            const dx = uX[idx] - x;
            const dz = uZ[idx] - z;
            const maxD = r + uRadius[idx];
            const dSq = dx * dx + dz * dz;
            if (dSq <= maxD * maxD) {
              const dist = Math.sqrt(dSq);
              const falloff = 1 - Math.min(0.35, (dist / Math.max(0.1, maxD)) * 0.35);
              let kx = 0;
              let kz = 0;
              if (knock > 0) {
                if (dist > 0.01) {
                  const push = (knock * falloff) / dist;
                  kx = dx * push;
                  kz = dz * push;
                } else {
                  kz = knock * 0.7;
                }
              }
              damageUnit(idx, baseDmg * falloff, kx, kz, combatFx);
              hits++;
            }
          }
          idx = next;
        }
      }
    }

    // Also hit Giant Boss if caught in AoE blast (Catapult boulder / King Whirlwind / Meteors / Kegs!)
    if (boss.alive) {
      const dx = boss.x - x;
      const dz = boss.z - z;
      const maxD = r + boss.radius;
      if (dx * dx + dz * dz <= maxD * maxD) {
        damageBoss(baseDmg, combatFx);
        hits++;
      }
    }

    return hits;
  }

  /**
   * Normalizes slow factor safely: supports both "slow-by 0.55" (55% reduction -> 0.45x speed)
   * and "speed multiplier 0.45" while keeping enemies visibly slowed in [0.30..0.75].
   */
  function normalizeSlowSpeedMult(factor) {
    if (!Number.isFinite(factor) || factor <= 0) return 0.45;
    // Standard v2 contract: Frost Tower slows by 55% (factor = 0.55 -> speedMult = 0.45) or factor = 0.45
    const mult = factor > 0.5 ? 1 - factor : factor;
    return Math.max(0.28, Math.min(0.82, mult));
  }

  function applySlowUnit(idx, factor = 0.55, duration = 2.5) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_UNITS || !uAlive[idx]) return false;
    const dur = Number.isFinite(duration) && duration > 0 ? duration : 2.5;
    const mult = normalizeSlowSpeedMult(factor);
    uSlowTimer[idx] = Math.max(uSlowTimer[idx], dur);
    uSlowFactor[idx] = uSlowTimer[idx] > 0 ? Math.min(uSlowFactor[idx], mult) : mult;
    return true;
  }

  function applySlow(x, z, radius = 3.2, factor = 0.55, duration = 2.5) {
    const r = Number.isFinite(radius) && radius > 0 ? radius : 3.2;
    const dur = Number.isFinite(duration) && duration > 0 ? duration : 2.5;
    const mult = normalizeSlowSpeedMult(factor);

    let count = 0;
    const padR = r + 0.8;
    const cMin = gridCol(x - padR);
    const cMax = gridCol(x + padR);
    const rMin = gridRow(z - padR);
    const rMax = gridRow(z + padR);

    for (let row = rMin; row <= rMax; row++) {
      const rowOff = row * GRID_COLS;
      for (let col = cMin; col <= cMax; col++) {
        let idx = cellHead[rowOff + col];
        while (idx !== -1) {
          if (uAlive[idx]) {
            const dx = uX[idx] - x;
            const dz = uZ[idx] - z;
            const maxD = r + uRadius[idx];
            if (dx * dx + dz * dz <= maxD * maxD) {
              uSlowTimer[idx] = Math.max(uSlowTimer[idx], dur);
              uSlowFactor[idx] = Math.min(uSlowFactor[idx], mult);
              count++;
            }
          }
          idx = unitNext[idx];
        }
      }
    }

    // Also gently chill active Boss (capped at 30% slow so bosses stay menacing!)
    if (boss.alive) {
      const dx = boss.x - x;
      const dz = boss.z - z;
      const maxD = r + boss.radius;
      if (dx * dx + dz * dz <= maxD * maxD) {
        boss.slowTimer = Math.max(boss.slowTimer, dur * 0.75);
        boss.slowFactor = Math.min(boss.slowFactor, Math.max(0.7, mult));
        count++;
      }
    }

    return count;
  }

  function applyBurnUnit(idx, dps = 18, duration = 3.0) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_UNITS || !uAlive[idx]) return false;
    const dur = Number.isFinite(duration) && duration > 0 ? duration : 3.0;
    const rate = Number.isFinite(dps) && dps > 0 ? dps : 18;
    uBurnTimer[idx] = Math.max(uBurnTimer[idx], dur);
    uBurnDps[idx] = Math.max(uBurnDps[idx], rate);
    return true;
  }

  function applyBurn(x, z, radius = 3.0, dps = 18, duration = 3.0) {
    const r = Number.isFinite(radius) && radius > 0 ? radius : 3.0;
    const dur = Number.isFinite(duration) && duration > 0 ? duration : 3.0;
    const rate = Number.isFinite(dps) && dps > 0 ? dps : 18;

    let count = 0;
    const padR = r + 0.8;
    const cMin = gridCol(x - padR);
    const cMax = gridCol(x + padR);
    const rMin = gridRow(z - padR);
    const rMax = gridRow(z + padR);

    for (let row = rMin; row <= rMax; row++) {
      const rowOff = row * GRID_COLS;
      for (let col = cMin; col <= cMax; col++) {
        let idx = cellHead[rowOff + col];
        while (idx !== -1) {
          if (uAlive[idx]) {
            const dx = uX[idx] - x;
            const dz = uZ[idx] - z;
            const maxD = r + uRadius[idx];
            if (dx * dx + dz * dz <= maxD * maxD) {
              uBurnTimer[idx] = Math.max(uBurnTimer[idx], dur);
              uBurnDps[idx] = Math.max(uBurnDps[idx], rate);
              count++;
            }
          }
          idx = unitNext[idx];
        }
      }
    }

    if (boss.alive) {
      const dx = boss.x - x;
      const dz = boss.z - z;
      const maxD = r + boss.radius;
      if (dx * dx + dz * dz <= maxD * maxD) {
        boss.burnTimer = Math.max(boss.burnTimer, dur);
        boss.burnDps = Math.max(boss.burnDps, rate);
        count++;
      }
    }

    return count;
  }

  function getUnitsInRadius(x, z, radius = 6.0, maxCount = 6) {
    const r = Number.isFinite(radius) && radius > 0 ? radius : 6.0;
    const cap = Math.max(1, Math.min(32, Math.floor(maxCount || 6)));
    const found = [];
    const padR = r + 0.8;
    const cMin = gridCol(x - padR);
    const cMax = gridCol(x + padR);
    const rMin = gridRow(z - padR);
    const rMax = gridRow(z + padR);

    for (let row = rMin; row <= rMax; row++) {
      const rowOff = row * GRID_COLS;
      for (let col = cMin; col <= cMax; col++) {
        let idx = cellHead[rowOff + col];
        while (idx !== -1) {
          if (uAlive[idx]) {
            const dx = uX[idx] - x;
            const dz = uZ[idx] - z;
            const dSq = dx * dx + dz * dz;
            const maxD = r + uRadius[idx];
            if (dSq <= maxD * maxD) {
              found.push({
                isBoss: false,
                idx,
                type: CODE_TO_TYPE[uType[idx]] || 'raider',
                x: uX[idx],
                y: uY[idx] + 0.55,
                z: uZ[idx],
                distSq: dSq,
              });
            }
          }
          idx = unitNext[idx];
        }
      }
    }

    if (boss.alive) {
      const dx = boss.x - x;
      const dz = boss.z - z;
      const dSq = dx * dx + dz * dz;
      const maxD = r + boss.radius;
      if (dSq <= maxD * maxD) {
        found.push({
          isBoss: true,
          idx: -1,
          type: boss.id,
          x: boss.x,
          y: boss.y + 1.35,
          z: boss.z,
          distSq: dSq,
        });
      }
    }

    found.sort((a, b) => a.distSq - b.distSq);
    if (found.length > cap) found.length = cap;
    return found;
  }

  function getNearestTarget(x, z, maxR = 24) {
    const rLimit = Number.isFinite(maxR) && maxR > 0 ? maxR : 24;
    let bestDistSq = rLimit * rLimit;
    let bestIdx = -1;
    let bestIsBoss = false;

    const cMin = gridCol(x - rLimit);
    const cMax = gridCol(x + rLimit);
    const rMin = gridRow(z - rLimit);
    const rMax = gridRow(z + rLimit);

    for (let row = rMin; row <= rMax; row++) {
      const rowOff = row * GRID_COLS;
      for (let col = cMin; col <= cMax; col++) {
        let idx = cellHead[rowOff + col];
        while (idx !== -1) {
          if (uAlive[idx]) {
            const dx = uX[idx] - x;
            const dz = uZ[idx] - z;
            const dSq = dx * dx + dz * dz;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestIdx = idx;
            }
          }
          idx = unitNext[idx];
        }
      }
    }

    if (boss.alive) {
      const dx = boss.x - x;
      const dz = boss.z - z;
      const effDist = Math.max(0, Math.hypot(dx, dz) - boss.radius * 0.65);
      const effSq = effDist * effDist;
      if (effSq < bestDistSq) {
        bestDistSq = effSq;
        bestIsBoss = true;
      }
    }

    if (bestIsBoss) {
      return {
        isBoss: true,
        idx: -1,
        type: boss.id,
        x: boss.x,
        y: boss.y + 1.35,
        z: boss.z,
        hp: boss.hp,
        radius: boss.radius,
        dist: Math.sqrt(bestDistSq),
      };
    }

    if (bestIdx >= 0) {
      return {
        isBoss: false,
        idx: bestIdx,
        type: CODE_TO_TYPE[uType[bestIdx]] || 'raider',
        x: uX[bestIdx],
        y: uY[bestIdx] + 0.55,
        z: uZ[bestIdx],
        hp: uHp[bestIdx],
        radius: uRadius[bestIdx],
        dist: Math.sqrt(bestDistSq),
      };
    }

    return null;
  }

  function getDensestCluster(x, z, maxR = 28) {
    const rLimit = Number.isFinite(maxR) && maxR > 0 ? maxR : 28;
    const rLimitSq = rLimit * rLimit;
    const cMin = gridCol(x - rLimit);
    const cMax = gridCol(x + rLimit);
    const rMin = gridRow(z - rLimit);
    const rMax = gridRow(z + rLimit);

    let bestScore = 0;
    let bestRow = -1;
    let bestCol = -1;

    for (let row = rMin; row <= rMax; row++) {
      const cellCenterZ = GRID_MIN_Z + (row + 0.5) * CELL_SIZE;
      for (let col = cMin; col <= cMax; col++) {
        const own = cellCount[row * GRID_COLS + col];
        if (own === 0) continue;

        const cellCenterX = GRID_MIN_X + (col + 0.5) * CELL_SIZE;
        const dx = cellCenterX - x;
        const dz = cellCenterZ - z;
        if (dx * dx + dz * dz > rLimitSq) continue;

        let score = own * 1.4;
        const nr0 = row > 0 ? row - 1 : 0;
        const nr1 = row < GRID_ROWS - 1 ? row + 1 : GRID_ROWS - 1;
        const nc0 = col > 0 ? col - 1 : 0;
        const nc1 = col < GRID_COLS - 1 ? col + 1 : GRID_COLS - 1;
        for (let nr = nr0; nr <= nr1; nr++) {
          const off = nr * GRID_COLS;
          for (let nc = nc0; nc <= nc1; nc++) {
            score += cellCount[off + nc];
          }
        }
        if (cellCenterZ < 8.5) score *= 1.18;

        if (score > bestScore) {
          bestScore = score;
          bestRow = row;
          bestCol = col;
        }
      }
    }

    if (boss.alive) {
      const bdx = boss.x - x;
      const bdz = boss.z - z;
      if (bdx * bdx + bdz * bdz <= rLimitSq && bestScore < 6) {
        return {
          x: boss.x,
          y: boss.y,
          z: boss.z,
          count: 6,
          hasBoss: true,
        };
      }
    }

    if (bestRow < 0) return null;

    let sumX = 0;
    let sumZ = 0;
    let cnt = 0;
    const nr0 = bestRow > 0 ? bestRow - 1 : 0;
    const nr1 = bestRow < GRID_ROWS - 1 ? bestRow + 1 : GRID_ROWS - 1;
    const nc0 = bestCol > 0 ? bestCol - 1 : 0;
    const nc1 = bestCol < GRID_COLS - 1 ? bestCol + 1 : GRID_COLS - 1;
    for (let nr = nr0; nr <= nr1; nr++) {
      const off = nr * GRID_COLS;
      for (let nc = nc0; nc <= nc1; nc++) {
        let idx = cellHead[off + nc];
        while (idx !== -1) {
          if (uAlive[idx]) {
            sumX += uX[idx];
            sumZ += uZ[idx];
            cnt++;
          }
          idx = unitNext[idx];
        }
      }
    }

    if (cnt === 0) return null;
    const cx = sumX / cnt;
    const cz = sumZ / cnt;
    const hasBoss = boss.alive && Math.hypot(boss.x - cx, boss.z - cz) <= 4.2;
    return {
      x: cx,
      y: getGroundY(cx, cz),
      z: cz,
      count: cnt,
      hasBoss,
    };
  }

  function getBoss() {
    if (!boss.alive) return null;
    bossSnapshot.alive = true;
    bossSnapshot.active = true;
    bossSnapshot.tier = boss.tier;
    bossSnapshot.id = boss.id;
    bossSnapshot.name = boss.name;
    bossSnapshot.wave = boss.wave;
    bossSnapshot.x = boss.x;
    bossSnapshot.y = boss.y;
    bossSnapshot.z = boss.z;
    bossSnapshot.hp = boss.hp;
    bossSnapshot.maxHp = boss.maxHp;
    bossSnapshot.radius = boss.radius;
    return bossSnapshot;
  }

  function getActiveCount() {
    return activeUnits + (boss.alive ? 1 : 0);
  }

  function getCountNear(x, z, radius = 4.8) {
    const r = Number.isFinite(radius) && radius > 0 ? radius : 4.8;
    const padR = r + 0.8;
    const cMin = gridCol(x - padR);
    const cMax = gridCol(x + padR);
    const rMin = gridRow(z - padR);
    const rMax = gridRow(z + padR);
    let count = 0;

    for (let row = rMin; row <= rMax; row++) {
      const rowOff = row * GRID_COLS;
      for (let col = cMin; col <= cMax; col++) {
        let idx = cellHead[rowOff + col];
        while (idx !== -1) {
          if (uAlive[idx]) {
            const dx = uX[idx] - x;
            const dz = uZ[idx] - z;
            const maxD = r + uRadius[idx];
            if (dx * dx + dz * dz <= maxD * maxD) {
              count++;
            }
          }
          idx = unitNext[idx];
        }
      }
    }

    if (boss.alive) {
      const dx = boss.x - x;
      const dz = boss.z - z;
      const maxD = r + boss.radius;
      if (dx * dx + dz * dz <= maxD * maxD) {
        count++;
      }
    }

    return count;
  }

  function getBombers() {
    const out = [];
    for (let i = 0; i < MAX_UNITS; i++) {
      if (uAlive[i] && uType[i] === 3) {
        out.push({
          idx: i,
          type: 'bomber',
          x: uX[i],
          y: uY[i],
          z: uZ[i],
          hp: uHp[i],
          radius: uRadius[i],
        });
      }
    }
    return out;
  }

  function damageBarricade(barricade, dmg, combatFx) {
    if (!barricade) return;
    if (typeof barricade.damage === 'function') {
      barricade.damage(dmg, combatFx);
    } else if (typeof barricade.takeDamage === 'function') {
      barricade.takeDamage(dmg, combatFx);
    } else if (Number.isFinite(barricade.hp)) {
      barricade.hp = Math.max(0, barricade.hp - dmg);
      if (barricade.hp <= 0) {
        if ('alive' in barricade) barricade.alive = false;
        if ('active' in barricade) barricade.active = false;
      }
    }
  }

  function damageKnight(knight, dmg) {
    if (!knight) return;
    if (typeof knight.damage === 'function') {
      knight.damage(dmg);
    } else if (typeof knight.takeDamage === 'function') {
      knight.takeDamage(dmg);
    } else if (Number.isFinite(knight.hp)) {
      knight.hp = Math.max(0, knight.hp - dmg);
      if (knight.hp <= 0) {
        if ('alive' in knight) knight.alive = false;
        if ('active' in knight) knight.active = false;
      }
    }
  }

  function damageKeep(dmg, x, z, fromBoss) {
    if (!state || state.keepHp <= 0) return;
    state.keepHp = Math.max(0, state.keepHp - dmg);
    map?.flashKeepHit?.();
    events?.emit('keep:hit', {
      damage: dmg,
      hp: state.keepHp,
      maxHp: state.keepMaxHp,
      x,
      z,
      fromBoss: Boolean(fromBoss),
    });
    if (state.keepHp <= 0 && state.phase === 'playing') {
      state.phase = 'gameover';
      events?.emit('game:over', {
        wave: state.wave,
        score: state.score,
        kills: state.kills,
      });
    }
  }

  function damageKing(dmg, x, z, fromBoss, kingPos) {
    if (!state || state.kingHp <= 0 || (state.kingRespawnTimer || 0) > 0) return;
    if (kingPos && typeof kingPos.takeDamage === 'function') {
      kingPos.takeDamage(dmg);
    } else {
      state.kingHp = Math.max(0, state.kingHp - dmg);
    }
    events?.emit('king:hit', {
      damage: dmg,
      hp: state.kingHp,
      maxHp: state.kingMaxHp,
      x,
      z,
      fromBoss: Boolean(fromBoss),
      alreadyApplied: true,
    });
  }

  function computeFlowTarget(x, z, laneOff, isFlanker) {
    if (z > stairsBotZ + 0.35) {
      if (isFlanker && z > outpostZ - 1.2) {
        return { gx: outpostX - 2.2, gz: outpostZ - 2.4 };
      }
      const entryX = Math.max(stairsMinX + 0.55, Math.min(stairsMaxX - 0.55, laneOff * 0.85));
      return { gx: entryX, gz: stairsBotZ - 0.5 };
    }

    if (z > stairsTopZ - 0.25) {
      const stairX = Math.max(stairsMinX + 0.5, Math.min(stairsMaxX - 0.5, laneOff * 0.65));
      return { gx: stairX, gz: stairsTopZ - 1.2 };
    }

    return { gx: keepX, gz: keepZ };
  }

  function applyArenaConstraints(x, z, radius, isBoss) {
    let nx = x;
    let nz = z;

    // 1) Push cleanly around the forward outpost rock ledge at (7.6, 12.0)
    const odx = nx - outpostX;
    const odz = nz - outpostZ;
    const oMin = outpostRadius + radius * 0.65;
    const oSq = odx * odx + odz * odz;
    if (oSq < oMin * oMin && oSq > 0.0001) {
      const od = Math.sqrt(oSq);
      const push = oMin - od;
      nx += (odx / od) * push;
      nz += (odz / od) * push;
    }

    // 2) Cliff wall / parapet separation between lower valley and upper plateau
    if (nz >= stairsTopZ && nz <= stairsBotZ + 0.3) {
      const insideStairBand = nx >= stairsMinX - 0.55 && nx <= stairsMaxX + 0.55;
      if (insideStairBand) {
        const minSX = stairsMinX + Math.min(0.95, radius * 0.65);
        const maxSX = stairsMaxX - Math.min(0.95, radius * 0.65);
        if (nx < minSX) nx = minSX;
        if (nx > maxSX) nx = maxSX;
      } else {
        nz = Math.max(nz, stairsBotZ + 0.35);
      }
    } else if (nz < stairsTopZ) {
      nx = Math.max(MAP.plateau.minX + radius, Math.min(MAP.plateau.maxX - radius, nx));
      nz = Math.max(MAP.plateau.minZ + radius, nz);

      if (!isBoss) {
        for (let t = 0; t < plateauObstacles.length; t++) {
          const obs = plateauObstacles[t];
          const tdx = nx - obs.x;
          const tdz = nz - obs.z;
          const tMin = (t < 2 ? 1.9 : 1.55) + radius;
          const tSq = tdx * tdx + tdz * tdz;
          if (tSq < tMin * tMin && tSq > 0.0001) {
            const td = Math.sqrt(tSq);
            nx += (tdx / td) * (tMin - td);
            nz += (tdz / td) * (tMin - td);
          }
        }
      }
    } else {
      nx = Math.max(MAP.valley.minX + radius, Math.min(MAP.valley.maxX - radius, nx));
      nz = Math.min(MAP.valley.maxZ - radius, nz);
    }

    // 3) Keep solid hull collision
    const kdx = nx - keepX;
    const kdz = nz - keepZ;
    const kMin = keepRadius + radius * 0.85;
    const kSq = kdx * kdx + kdz * kdz;
    if (kSq < kMin * kMin && kSq > 0.0001) {
      const kd = Math.sqrt(kSq);
      nx = keepX + (kdx / kd) * kMin;
      nz = keepZ + (kdz / kd) * kMin;
    }

    return { x: nx, z: nz };
  }

  function applyBossCleaveImpact(kind, barricade, knights, kingPos, kingAlive, combatFx) {
    if (kind === 'barricade' && barricade) {
      damageBarricade(barricade, boss.damage, combatFx);
    } else if (kind === 'keep') {
      damageKeep(boss.damage, boss.x, boss.z, true);
    }
    if (Array.isArray(knights)) {
      const crSq = boss.cleaveRadius * boss.cleaveRadius;
      for (let k = 0; k < knights.length; k++) {
        const kn = knights[k];
        if (!kn || !(kn.alive ?? kn.active ?? (kn.hp > 0)) || kn.hp <= 0) continue;
        if ((kn.x - boss.x) ** 2 + (kn.z - boss.z) ** 2 <= crSq) {
          damageKnight(kn, boss.damage);
        }
      }
    }
    if (kingAlive && Math.hypot(kingPos.x - boss.x, kingPos.z - boss.z) <= boss.cleaveRadius) {
      damageKing(boss.damage, boss.x, boss.z, true, kingPos);
    }
    if (combatFx && typeof combatFx.spawnSlashRing === 'function') {
      combatFx.spawnSlashRing(boss.x, boss.y + 0.65, boss.z, boss.cleaveRadius, 0xff454f);
    }
  }

  function updateBoss(dt, kingPos, barricade, knights, combatFx) {
    const rig = activeBossRig;
    if (!rig) return;

    if (boss.dying) {
      boss.dieAge += dt;
      const t = boss.dieAge / BOSS_DEATH_DURATION;
      if (t >= 1) {
        boss.dying = false;
        rig.root.visible = false;
        return;
      }
      rig.root.visible = true;
      const fall = t * t;
      rig.root.position.set(boss.x, boss.y + Math.sin(t * Math.PI) * 0.9, boss.z + fall * 1.6);
      rig.root.rotation.set(-fall * 1.55, boss.yaw + t * 1.4, fall * 0.45);
      const shrink = t > 0.65 ? Math.max(0.01, (1 - (t - 0.65) / 0.35)) : 1.0;
      rig.root.scale.setScalar(boss.scale * shrink);
      if (rig.slashArc) rig.slashArc.visible = false;
      if (rig.telegraphRing) rig.telegraphRing.visible = false;
      if (rig.telegraphInner) rig.telegraphInner.visible = false;
      if (rig.impactCracks) rig.impactCracks.visible = false;
      return;
    }

    if (!boss.alive) {
      rig.root.visible = false;
      return;
    }

    rig.root.visible = true;

    // Elemental status ticks on Boss (Frost slow & Fire burn DoT!)
    if (boss.slowTimer > 0) {
      boss.slowTimer = Math.max(0, boss.slowTimer - dt);
      if (boss.slowTimer <= 0) boss.slowFactor = 1.0;
    }
    if (boss.burnTimer > 0) {
      boss.burnTimer = Math.max(0, boss.burnTimer - dt);
      if (boss.burnDps > 0) {
        damageBoss(boss.burnDps * dt, combatFx, { suppressFlash: true });
        if (!boss.alive) return;
      }
      if (boss.burnTimer <= 0) boss.burnDps = 0;
    }

    const isEnraged = boss.hp <= boss.maxHp * 0.5;
    const bossSlowMult = boss.slowTimer > 0 ? boss.slowFactor : 1.0;
    boss.attackCd = Math.max(0, boss.attackCd - dt * (isEnraged ? 1.22 : 1.0) * bossSlowMult);
    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
    if (boss.hitFlashCd > 0) boss.hitFlashCd = Math.max(0, boss.hitFlashCd - dt);

    // Wave 7+ Colossal Horde Emperor (Tier 4): summons 4 Goblin Bombers every 7 seconds!
    if (boss.summonsBombers && (!state || state.phase === 'playing')) {
      boss.summonTimer -= dt;
      if (boss.summonTimer <= 0) {
        boss.summonTimer = boss.summonInterval;
        const hpScale = WAVES[Math.min(WAVES.length - 1, Math.max(0, (boss.wave || 7) - 1))]?.hpScale || 1.4;
        const sCount = boss.summonCount || EMPEROR_SUMMON_COUNT;
        for (let s = 0; s < sCount; s++) {
          const angle = ((s / sCount) - 0.375) * Math.PI * 1.4;
          const sx = boss.x + Math.sin(angle) * (2.4 + (s & 1) * 0.9);
          const sz = Math.min(MAP.valley.maxZ - 1.0, boss.z + 1.2 + Math.abs(Math.cos(angle)) * 1.2);
          spawnUnit('bomber', sx, sz, hpScale);
        }
        if (combatFx && typeof combatFx.spawnBurst === 'function') {
          combatFx.spawnBurst(boss.x, boss.y + 1.2, boss.z, 0xff8c1a, 12);
        }
      }
    }

    const hasBarricade = Boolean(
      barricade && (barricade.alive ?? barricade.active ?? (barricade.hp > 0)) && barricade.hp > 0
    );
    const barZ = hasBarricade ? (barricade.z ?? 1.1) : -999;

    const kingAlive = Boolean(
      kingPos &&
      Number.isFinite(kingPos.x) &&
      Number.isFinite(kingPos.z) &&
      (!state || (state.kingHp > 0 && (state.kingRespawnTimer || 0) <= 0))
    );

    let combatTarget = null;
    let targetX = keepX;
    let targetZ = keepZ;

    if (hasBarricade && boss.z <= barZ + 2.2 && boss.z >= barZ - 0.5 && Math.abs(boss.x) <= 3.6) {
      combatTarget = { kind: 'barricade', x: 0, z: barZ };
    }

    if (!combatTarget && Array.isArray(knights) && knights.length > 0) {
      let bestKSq = (boss.cleaveRadius + 1.2) * (boss.cleaveRadius + 1.2);
      for (let k = 0; k < knights.length; k++) {
        const kn = knights[k];
        if (!kn || !(kn.alive ?? kn.active ?? (kn.hp > 0)) || kn.hp <= 0) continue;
        const dSq = (kn.x - boss.x) ** 2 + (kn.z - boss.z) ** 2;
        if (dSq < bestKSq) {
          bestKSq = dSq;
          combatTarget = { kind: 'knight', ref: kn, x: kn.x, z: kn.z };
        }
      }
    }

    if (!combatTarget && kingAlive) {
      const kd = Math.hypot(kingPos.x - boss.x, kingPos.z - boss.z);
      if (kd <= boss.cleaveRadius + 1.0) {
        combatTarget = { kind: 'king', x: kingPos.x, z: kingPos.z };
      } else if (kd <= 6.2 && boss.z <= 8.0) {
        targetX = kingPos.x;
        targetZ = kingPos.z;
      }
    }

    if (!combatTarget) {
      const distKeep = Math.hypot(keepX - boss.x, keepZ - boss.z);
      if (distKeep <= keepRadius + boss.radius + 1.2) {
        combatTarget = { kind: 'keep', x: keepX, z: keepZ };
      }
    }

    if (combatTarget) {
      boss.yaw = Math.atan2(combatTarget.x - boss.x, combatTarget.z - boss.z);
      if (boss.attackCd <= 0 && boss.swingTimer <= 0) {
        boss.attackCd = boss.attackInterval;
        boss.swingTimer = boss.swingDuration;
        boss.swingHitApplied = false;
        boss.swingTargetKind = combatTarget.kind;
      }
    } else if (boss.swingTimer <= 0) {
      const flow = computeFlowTarget(boss.x, boss.z, 0, false);
      const gx = targetX !== keepX || targetZ !== keepZ ? targetX : flow.gx;
      const gz = targetX !== keepX || targetZ !== keepZ ? targetZ : flow.gz;
      const dx = gx - boss.x;
      const dz = gz - boss.z;
      const d = Math.hypot(dx, dz) || 1;
      const nx = dx / d;
      const nz = dz / d;
      const moveSpeed = boss.speed * (isEnraged ? 1.15 : 1.0) * bossSlowMult;

      let nextX = boss.x + nx * moveSpeed * dt;
      let nextZ = boss.z + nz * moveSpeed * dt;
      if (hasBarricade && nextZ < barZ + 1.55 && boss.z >= barZ - 0.5 && Math.abs(nextX) <= 3.5) {
        nextZ = barZ + 1.55;
      }
      const clamped = applyArenaConstraints(nextX, nextZ, boss.radius, true);
      boss.x = clamped.x;
      boss.z = clamped.z;
      boss.y = getGroundY(boss.x, boss.z);

      const targetYaw = Math.atan2(nx, nz);
      let diff = targetYaw - boss.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      boss.yaw += diff * Math.min(1, dt * 6.5);
      boss.animPhase += dt * moveSpeed * 2.4;
    }

    let swingProgress = 0;
    if (boss.swingTimer > 0) {
      boss.swingTimer = Math.max(0, boss.swingTimer - dt);
      swingProgress = 1 - boss.swingTimer / boss.swingDuration;
      if (!boss.swingHitApplied && swingProgress >= 0.38) {
        boss.swingHitApplied = true;
        applyBossCleaveImpact(
          boss.swingTargetKind || (combatTarget ? combatTarget.kind : null),
          hasBarricade ? barricade : null,
          knights,
          kingPos,
          kingAlive,
          combatFx
        );
      }
    }

    rig.root.position.set(boss.x, boss.y, boss.z);
    rig.root.rotation.set(0, boss.yaw, 0);
    rig.root.scale.setScalar(boss.scale);

    animateBossRig(rig, dt, combatTarget ? 0 : boss.animPhase, swingProgress, isEnraged);

    // Subtle frosty cyan / fiery burn tint on Boss armor when affected by elemental towers!
    if (rig.armorMat) {
      if (boss.slowTimer > 0) {
        rig.armorMat.color.setRGB(0.68, 1.12, 1.28);
      } else if (boss.burnTimer > 0) {
        const bFlicker = 0.5 + 0.5 * Math.sin(elapsed * 16);
        rig.armorMat.color.setRGB(1.12 + bFlicker * 0.16, 0.90 + bFlicker * 0.10, 0.76);
      } else {
        rig.armorMat.color.setRGB(1.0, 1.0, 1.0);
      }
    }
  }

  function update(dt, kingPos, barricade, knights, combatFx) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const step = Math.min(dt, 0.05);
    elapsed += step;

    // 1) Rebuild O(N) spatial hash grid for fast separation & target queries
    rebuildGrid();

    const hasBarricade = Boolean(
      barricade && (barricade.alive ?? barricade.active ?? (barricade.hp > 0)) && barricade.hp > 0
    );
    const barZ = hasBarricade ? (barricade.z ?? 1.1) : -999;
    const barSpikes = hasBarricade && Number.isFinite(barricade.spikesDamage) ? barricade.spikesDamage : 0;

    const kingAlive = Boolean(
      kingPos &&
      Number.isFinite(kingPos.x) &&
      Number.isFinite(kingPos.z) &&
      (!state || (state.kingHp > 0 && (state.kingRespawnTimer || 0) <= 0))
    );
    const kxPos = kingAlive ? kingPos.x : 9999;
    const kzPos = kingAlive ? kingPos.z : 9999;
    const hasKnights = Array.isArray(knights) && knights.length > 0;
    const kbDecay = Math.exp(-9.5 * step);

    // 2) Update Giant Boss (including Wave 7 Emperor Bomber summons!)
    updateBoss(step, kingPos, barricade, knights, combatFx);

    // 3) Simulate & pack all live + dying units into the SINGLE InstancedMesh (+ overhead bomber kegs!)
    let instCount = 0;
    let kegCount = 0;

    for (let i = 0; i < MAX_UNITS; i++) {
      // Dying micro-pop animation (0.18s hop + spin + shrink; 0 collision interference!)
      if (uDying[i]) {
        uDieAge[i] += step;
        const t = uDieAge[i] / DEATH_POP_DURATION;
        if (t >= 1) {
          uDying[i] = 0;
          continue;
        }
        uX[i] += uKbX[i] * step;
        uZ[i] += uKbZ[i] * step;
        const hopY = uY[i] + Math.sin(t * Math.PI) * 0.92;
        const popS = t < 0.28 ? (1 + t * 0.65) : Math.max(0.01, (1 - (t - 0.28) / 0.72) * 1.18);
        const s = uScale[i] * popS;
        const syY = Math.sin(uYaw[i] + t * 7.5);
        const cyY = Math.cos(uYaw[i] + t * 7.5);
        writeYXZMatrix(hordeMatArr, instCount, uX[i], hopY, uZ[i], -t * 2.4, syY, cyY, t * 2.2, s, s, s);
        if (t < 0.35) {
          writeRGB(hordeColArr, instCount, 2.5, 2.5, 2.5);
        } else {
          const tint = CLASS_TINT[uType[i]] || CLASS_TINT[0];
          writeRGB(hordeColArr, instCount, tint[0] * 1.35, tint[1] * 0.85, tint[2] * 0.7);
        }
        instCount++;
        continue;
      }

      if (!uAlive[i]) continue;

      // Elemental status ticks (Frost slow & Fire burn DoT!)
      let slowMult = 1.0;
      if (uSlowTimer[i] > 0) {
        uSlowTimer[i] = Math.max(0, uSlowTimer[i] - step);
        slowMult = uSlowTimer[i] > 0 ? uSlowFactor[i] : 1.0;
        if (uSlowTimer[i] <= 0) uSlowFactor[i] = 1.0;
      }
      if (uBurnTimer[i] > 0) {
        uBurnTimer[i] = Math.max(0, uBurnTimer[i] - step);
        if (uBurnDps[i] > 0) {
          uHp[i] -= uBurnDps[i] * step;
          if (uHp[i] <= 0) {
            killUnit(i, combatFx);
            continue;
          }
        }
        if (uBurnTimer[i] <= 0) uBurnDps[i] = 0;
      }

      let ux = uX[i];
      let uz = uZ[i];
      const rad = uRadius[i];
      const spd = uSpeed[i] * slowMult;
      const isBomber = uType[i] === 3;

      if (uHitFlash[i] > 0) uHitFlash[i] = Math.max(0, uHitFlash[i] - step);
      if (uAttackCd[i] > 0) uAttackCd[i] = Math.max(0, uAttackCd[i] - step * slowMult);

      if (uFlank[i] && (uz < outpostZ - 1.2 || ux < outpostX - 2.6)) {
        uFlank[i] = 0;
      }

      let attacking = false;
      let attackFaceX = ux;
      let attackFaceZ = uz - 1;
      let moveTargetX = 0;
      let moveTargetZ = 0;
      let hasCustomTarget = false;

      // A) Barricade blocking top of stairs (z ≈ 1.1)
      if (hasBarricade && uz <= barZ + 1.08 && uz >= barZ - 0.4 && Math.abs(ux) <= 3.25) {
        if (isBomber) {
          // Goblin Bomber suicides into the Barricade, blasting both the Barricade and nearby raiders!
          const bomberDef = getEnemyDef('bomber');
          const barDmg = Number.isFinite(bomberDef.barricadeDamage) ? bomberDef.barricadeDamage : Math.max(65, uDamage[i]);
          damageBarricade(barricade, barDmg, combatFx);
          killUnit(i, combatFx, { fromBarricade: true });
          continue;
        }
        attacking = true;
        attackFaceX = ux;
        attackFaceZ = barZ;
        if (uAttackCd[i] <= 0) {
          uAttackCd[i] = 1.0 / Math.max(0.25, uAttackRate[i]);
          damageBarricade(barricade, uDamage[i], combatFx);
          if (barSpikes > 0) {
            damageUnit(i, barSpikes, 0, 2.2, combatFx);
            if (!uAlive[i]) continue;
          }
        }
      }

      // B) Nearby friendly Blue Knights
      if (!attacking && hasKnights && uz < 7.5) {
        let bestKn = null;
        let bestKnSq = 12.25;
        for (let k = 0; k < knights.length; k++) {
          const kn = knights[k];
          if (!kn || !(kn.alive ?? kn.active ?? (kn.hp > 0)) || kn.hp <= 0) continue;
          const dSq = (kn.x - ux) ** 2 + (kn.z - uz) ** 2;
          if (dSq < bestKnSq) {
            bestKnSq = dSq;
            bestKn = kn;
          }
        }
        if (bestKn) {
          const engageDist = rad + (bestKn.radius || 0.5) + 0.35;
          if (bestKnSq <= engageDist * engageDist) {
            attacking = true;
            attackFaceX = bestKn.x;
            attackFaceZ = bestKn.z;
            if (uAttackCd[i] <= 0) {
              uAttackCd[i] = 1.0 / Math.max(0.25, uAttackRate[i]);
              damageKnight(bestKn, uDamage[i]);
            }
          } else {
            moveTargetX = bestKn.x;
            moveTargetZ = bestKn.z;
            hasCustomTarget = true;
          }
        }
      }

      // C) Nearby King
      if (!attacking && kingAlive) {
        const kdx = kxPos - ux;
        const kdz = kzPos - uz;
        const kSq = kdx * kdx + kdz * kdz;
        const engageKing = rad + 0.85;
        if (kSq <= engageKing * engageKing) {
          attacking = true;
          attackFaceX = kxPos;
          attackFaceZ = kzPos;
          if (uAttackCd[i] <= 0) {
            uAttackCd[i] = 1.0 / Math.max(0.25, uAttackRate[i]);
            damageKing(isBomber ? 24 : uDamage[i], ux, uz, false, kingPos);
          }
        } else if (!hasCustomTarget && kSq <= 13.7 && Math.abs(uY[i] - (kingPos.y ?? 2.0)) < 1.35) {
          moveTargetX = kxPos;
          moveTargetZ = kzPos;
          hasCustomTarget = true;
        }
      }

      // D) Citadel / Keep at (-5.5, -7.5)
      if (!attacking && uz < stairsTopZ) {
        const kdx = keepX - ux;
        const kdz = keepZ - uz;
        const hitKeepR = keepRadius + rad + 0.45;
        if (kdx * kdx + kdz * kdz <= hitKeepR * hitKeepR) {
          if (isBomber) {
            damageKeep(45, ux, uz, false);
            killUnit(i, combatFx);
            continue;
          }
          attacking = true;
          attackFaceX = keepX;
          attackFaceZ = keepZ;
          if (uAttackCd[i] <= 0) {
            uAttackCd[i] = 1.0 / Math.max(0.25, uAttackRate[i]);
            damageKeep(uDamage[i], ux, uz, false);
          }
        }
      }

      let vx = uKbX[i];
      let vz = uKbZ[i];

      if (!attacking) {
        let gx;
        let gz;
        if (hasCustomTarget) {
          gx = moveTargetX;
          gz = moveTargetZ;
        } else {
          const flow = computeFlowTarget(ux, uz, uLaneOff[i], uFlank[i] === 1);
          gx = flow.gx;
          gz = flow.gz;
        }
        const dx = gx - ux;
        const dz = gz - uz;
        const d = Math.hypot(dx, dz) || 1;
        vx += (dx / d) * spd;
        vz += (dz / d) * spd;
      }

      // O(N) Spatial Hash Grid Separation (bounded 10 checks/unit)
      const col = gridCol(ux);
      const row = gridRow(uz);
      const r0 = row > 0 ? row - 1 : 0;
      const r1 = row < GRID_ROWS - 1 ? row + 1 : GRID_ROWS - 1;
      const c0 = col > 0 ? col - 1 : 0;
      const c1 = col < GRID_COLS - 1 ? col + 1 : GRID_COLS - 1;
      let sepX = 0;
      let sepZ = 0;
      let checks = 0;

      for (let nr = r0; nr <= r1 && checks < 10; nr++) {
        const off = nr * GRID_COLS;
        for (let nc = c0; nc <= c1 && checks < 10; nc++) {
          let j = cellHead[off + nc];
          while (j !== -1 && checks < 10) {
            if (j !== i && uAlive[j]) {
              const sdx = ux - uX[j];
              const sdz = uz - uZ[j];
              const minD = (rad + uRadius[j]) * 0.94;
              const dSq = sdx * sdx + sdz * sdz;
              if (dSq < minD * minD) {
                checks++;
                if (dSq > 0.0001) {
                  const d = Math.sqrt(dSq);
                  const push = (minD - d) * 3.8;
                  sepX += (sdx / d) * push;
                  sepZ += (sdz / d) * push;
                } else {
                  sepX += ((i & 1) ? 0.6 : -0.6);
                }
              }
            }
            j = unitNext[j];
          }
        }
      }

      vx += sepX;
      vz += sepZ;

      let nextX = ux + vx * step;
      let nextZ = uz + vz * step;

      if (hasBarricade && nextZ < barZ + 0.72 && uz >= barZ - 0.35 && Math.abs(nextX) <= 3.25) {
        nextZ = barZ + 0.72;
      }

      const constrained = applyArenaConstraints(nextX, nextZ, rad, false);
      ux = constrained.x;
      uz = constrained.z;
      const uy = getGroundY(ux, uz);

      uX[i] = ux;
      uY[i] = uy;
      uZ[i] = uz;
      uVx[i] = vx;
      uVz[i] = vz;

      uKbX[i] *= kbDecay;
      uKbZ[i] *= kbDecay;
      if (Math.abs(uKbX[i]) < 0.03) uKbX[i] = 0;
      if (Math.abs(uKbZ[i]) < 0.03) uKbZ[i] = 0;

      const faceDx = attacking ? attackFaceX - ux : vx;
      const faceDz = attacking ? attackFaceZ - uz : vz;
      if (faceDx * faceDx + faceDz * faceDz > 0.04) {
        const desiredYaw = Math.atan2(faceDx, faceDz);
        let diff = desiredYaw - uYaw[i];
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        uYaw[i] += diff * Math.min(1, step * 10);
      }

      uAnimPhase[i] += step * (attacking ? 11.5 * slowMult : spd * 3.1);
      const stride = Math.sin(uAnimPhase[i]);
      const hop = attacking ? 0.03 : Math.abs(stride) * 0.11 * uScale[i];
      const lean = attacking
        ? 0.24 + Math.max(0, stride) * 0.22
        : (uType[i] === 1 ? 0.28 : 0.15);
      const roll = attacking ? 0 : Math.cos(uAnimPhase[i]) * 0.12;

      const s = uScale[i];
      const sx = uType[i] === 2 ? s * 1.14 : uType[i] === 1 ? s * 0.88 : s;
      const sy = s * (uHitFlash[i] > 0 ? 0.88 : 1.0);
      const sz = s;

      const syY = Math.sin(uYaw[i]);
      const cyY = Math.cos(uYaw[i]);
      writeYXZMatrix(hordeMatArr, instCount, ux, uy + hop, uz, lean, syY, cyY, roll, sx, sy, sz);

      // Instance color priority: hit-flash > icy frost cyan (#5BE8FF) > fiery burn flicker > class tint
      if (uHitFlash[i] > 0) {
        writeRGB(hordeColArr, instCount, 2.5, 2.5, 2.5);
      } else if (uSlowTimer[i] > 0) {
        // Frosty cyan tint (#5BE8FF) unmistakable in the red sea!
        writeRGB(hordeColArr, instCount, 0.42, 1.52, 1.82);
      } else if (uBurnTimer[i] > 0) {
        const flicker = 0.5 + 0.5 * Math.sin(elapsed * 18 + uAnimPhase[i]);
        writeRGB(hordeColArr, instCount, 1.55 + flicker * 0.65, 0.88 + flicker * 0.55, 0.18);
      } else {
        const tint = CLASS_TINT[uType[i]] || CLASS_TINT[0];
        writeRGB(hordeColArr, instCount, tint[0], tint[1], tint[2]);
      }

      instCount++;

      // Overhead pulsing powder keg for live Goblin Bombers (max 24, 16 tris each)
      if (isBomber && kegCount < MAX_BOMBER_KEGS) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 14 + uAnimPhase[i] * 0.6);
        const kegS = s * (0.98 + pulse * 0.22);
        const kegY = uy + hop + 1.24 * s;
        const kegYaw = elapsed * 2.8 + i;
        writeYXZMatrix(
          kegMatArr,
          kegCount,
          ux,
          kegY,
          uz,
          0.12 * stride,
          Math.sin(kegYaw),
          Math.cos(kegYaw),
          0.1 * Math.cos(uAnimPhase[i]),
          kegS,
          kegS,
          kegS
        );
        writeRGB(kegColArr, kegCount, 1.15 + pulse * 0.75, 0.95 + pulse * 0.65, 0.85 + pulse * 0.35);
        kegCount++;
      }
    }

    hordeMesh.count = instCount;
    if (instCount > 0) {
      hordeMesh.instanceMatrix.needsUpdate = true;
      if (hordeMesh.instanceColor) hordeMesh.instanceColor.needsUpdate = true;
    }

    bomberKegMesh.count = kegCount;
    if (kegCount > 0) {
      bomberKegMesh.instanceMatrix.needsUpdate = true;
      if (bomberKegMesh.instanceColor) bomberKegMesh.instanceColor.needsUpdate = true;
    }

    syncEnemyCount();
  }

  function reset() {
    uAlive.fill(0);
    uDying.fill(0);
    uKbX.fill(0);
    uKbZ.fill(0);
    uHitFlash.fill(0);
    uSlowTimer.fill(0);
    uSlowFactor.fill(1.0);
    uBurnTimer.fill(0);
    uBurnDps.fill(0);
    bomberBlastQueue.length = 0;
    cellHead.fill(-1);
    cellCount.fill(0);
    unitNext.fill(-1);
    activeUnits = 0;
    spawnCursor = 0;
    hordeMesh.count = 0;
    bomberKegMesh.count = 0;

    boss.alive = false;
    boss.dying = false;
    boss.hp = 0;
    boss.swingTimer = 0;
    boss.swingHitApplied = false;
    boss.swingTargetKind = null;
    boss.hitFlash = 0;
    boss.hitFlashCd = 0;
    boss.slowTimer = 0;
    boss.slowFactor = 1.0;
    boss.burnTimer = 0;
    boss.burnDps = 0;
    boss.summonTimer = 4.0;
    hideAllBossRigs();

    if (state) {
      state.bossActive = false;
      state.bossHp = 0;
      state.enemyCount = 0;
    }
  }

  function dispose() {
    reset();
    if (scene) {
      scene.remove(group);
    }
    unitGeom.dispose();
    unitMat.dispose();
    kegGeom.dispose();
    kegMat.dispose();
    for (const rig of bossRigCache.values()) {
      disposeBossRig(rig);
    }
    bossRigCache.clear();
    activeBossRig = null;
  }

  return {
    group,
    isMobile,
    maxUnits: MAX_UNITS,
    spawnUnit,
    spawnBoss,
    damageUnit,
    damageArea,
    damageBoss,
    applySlow,
    applySlowUnit,
    applyBurn,
    applyBurnUnit,
    getUnitsInRadius,
    getTargetsInRadius: getUnitsInRadius,
    getCountNear,
    getBombers,
    getNearestTarget,
    getDensestCluster,
    getBoss,
    getActiveCount,
    update,
    reset,
    dispose,
  };
}

export default createHorde;
