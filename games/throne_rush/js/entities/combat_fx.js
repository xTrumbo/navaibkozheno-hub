// Война за трон (Throne Rush) — Zero-GC SoA Combat Projectiles, Coins & VFX Pools
// Owns parabolic archer/king arrows, catapult fiery boulders, magnetic gold coins,
// build-pad spend coin streams, slash/shockwave rings, and 3D Lambert burst particles.
import * as THREE from '../../vendor/three.module.min.js';
import { COLORS, KING_CFG, MAP, TOWER_TIERS } from '../config.js';
import { EVENTS } from '../events.js';

const MAX_ARROWS = 280;
const MAX_BOULDERS = 16;
const MAX_COINS = 260;
const MAX_SPEND_COINS = 32;
const MAX_RINGS = 12;
const MAX_PARTICLES_MOBILE = 180;
const MAX_PARTICLES_DESKTOP = 340;

const COIN_INACTIVE = 0;
const COIN_GROUND = 1;
const COIN_MAGNET = 2;

const FLAG_BOSS = 1;
const FLAG_FIRE = 2;

const GRAVITY = -19.5;
const FORWARD_POS_Z = new THREE.Vector3(0, 0, 1);
const UP_Y = new THREE.Vector3(0, 1, 0);
const COLOR_WHITE = new THREE.Color(0xffffff);
const COLOR_DARK_FADE = new THREE.Color(0x2a1810);

function detectMobilePerf() {
  if (typeof window === 'undefined') return false;
  if (window.__TR_PERF__ && typeof window.__TR_PERF__.isMobile === 'boolean') {
    return window.__TR_PERF__.isMobile;
  }
  if (window.__BR_PERF__ && typeof window.__BR_PERF__.isMobile === 'boolean') {
    return window.__BR_PERF__.isMobile;
  }
  try {
    const params = new URLSearchParams(window.location?.search || '');
    const q = (params.get('quality') || '').toLowerCase();
    if (q === 'mobile') return true;
    if (q === 'desktop') return false;
  } catch {
    // Ignore URL errors in restricted runtimes
  }
  const tgPlatform = window.Telegram?.WebApp?.platform;
  if (tgPlatform === 'android' || tgPlatform === 'ios') return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  if (
    typeof navigator !== 'undefined' &&
    navigator.maxTouchPoints > 0 &&
    Math.min(window.innerWidth || 9999, window.innerHeight || 9999) <= 900
  ) {
    return true;
  }
  return false;
}

function normalizeColorHex(color, fallback) {
  if (typeof color === 'number' && Number.isFinite(color)) {
    return color & 0xffffff;
  }
  if (color && typeof color === 'object' && typeof color.getHex === 'function') {
    return color.getHex();
  }
  if (typeof color === 'string') {
    const cleaned = color.trim().replace(/^#/, '').replace(/^0x/i, '');
    const parsed = parseInt(cleaned, 16);
    if (Number.isFinite(parsed)) return parsed & 0xffffff;
  }
  return fallback;
}

function fallbackGroundY(x, z) {
  if (z <= MAP.plateau.maxZ) return MAP.plateau.y;
  if (z >= MAP.stairs.maxZ) {
    const ledge = MAP.outpostLedge;
    if (
      Math.abs(x - ledge.x) <= ledge.width * 0.5 &&
      Math.abs(z - ledge.z) <= ledge.depth * 0.5
    ) {
      return ledge.y;
    }
    return MAP.valley.y;
  }
  if (x >= MAP.stairs.minX && x <= MAP.stairs.maxX) {
    const t = (z - MAP.stairs.minZ) / (MAP.stairs.maxZ - MAP.stairs.minZ);
    return MAP.stairs.topY * (1 - t) + MAP.stairs.bottomY * t;
  }
  return MAP.valley.y;
}

/**
 * 6-triangle sleek dart arrow pointing along +Z:
 * sharp golden arrowhead at +0.58, slender luminous light-cream tail tapering to -0.78.
 */
function createArrowGeometry() {
  const sides = 3;
  const r = 0.088;
  const zTip = 0.58;
  const zMid = 0.18;
  const zTail = -0.78;

  const verts = new Float32Array(sides * 2 * 9);
  const colors = new Float32Array(sides * 2 * 9);
  let vp = 0;
  let cp = 0;

  const pushTri = (
    ax, ay, az, ar, ag, ab,
    bx, by, bz, br, bg, bb,
    cx, cy, cz, cr, cg, cb
  ) => {
    verts[vp++] = ax; verts[vp++] = ay; verts[vp++] = az;
    verts[vp++] = bx; verts[vp++] = by; verts[vp++] = bz;
    verts[vp++] = cx; verts[vp++] = cy; verts[vp++] = cz;
    colors[cp++] = ar; colors[cp++] = ag; colors[cp++] = ab;
    colors[cp++] = br; colors[cp++] = bg; colors[cp++] = bb;
    colors[cp++] = cr; colors[cp++] = cg; colors[cp++] = cb;
  };

  const tipCol = new THREE.Color(0xffa800);
  const headCol = new THREE.Color(0xffcf2e);
  const shaftCol = new THREE.Color(0xffeaa0);
  const tailCol = new THREE.Color(0xfff6d6);

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = Math.cos(a0) * r;
    const y0 = Math.sin(a0) * r;
    const x1 = Math.cos(a1) * r;
    const y1 = Math.sin(a1) * r;

    // Front golden arrowhead (+Z tip) — CCW outward normal: (A, B, Tip)
    pushTri(
      x0, y0, zMid, headCol.r, headCol.g, headCol.b,
      x1, y1, zMid, headCol.r, headCol.g, headCol.b,
      0, 0, zTip, tipCol.r, tipCol.g, tipCol.b
    );
    // Warm sunlit golden-cream trailing shaft (-Z tail) — CCW outward normal: (A, Tail, B)
    pushTri(
      x0, y0, zMid, shaftCol.r, shaftCol.g, shaftCol.b,
      0, 0, zTail, tailCol.r, tailCol.g, tailCol.b,
      x1, y1, zMid, shaftCol.r, shaftCol.g, shaftCol.b
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 20-triangle fiery catapult boulder (Icosahedron detail 0) with baked molten lava & dark rock facets.
 */
function createBoulderGeometry() {
  const base = new THREE.IcosahedronGeometry(0.48, 0);
  const geo = base.index ? base.toNonIndexed() : base;
  if (base !== geo) base.dispose();

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 3) {
    // Alternate dark charred basalt and blazing molten magma faces
    const faceIdx = i / 3;
    const hot = faceIdx % 3 === 0 ? 1.0 : faceIdx % 3 === 1 ? 0.62 : 0.30;
    const r = hot > 0.8 ? 1.0 : hot > 0.5 ? 0.95 : 0.44;
    const g = hot > 0.8 ? 0.64 : hot > 0.5 ? 0.32 : 0.18;
    const b = hot > 0.8 ? 0.14 : hot > 0.5 ? 0.08 : 0.12;
    for (let k = 0; k < 3; k++) {
      const idx = (i + k) * 3;
      colors[idx] = r;
      colors[idx + 1] = g;
      colors[idx + 2] = b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 12-triangle upright beveled hexagonal golden coin (spins around +Y axis)
 * with rich linear-converted 24K gold center (#FFC820) and deep warm amber rim (#D88A00 / #B86B00)
 * so coins read as saturated pure gold over warm sandy stone under ACESFilmicToneMapping.
 */
function createCoinGeometry() {
  const sides = 6;
  const r = 0.33;
  const halfThick = 0.105;

  const verts = new Float32Array(sides * 2 * 9);
  const colors = new Float32Array(sides * 2 * 9);
  let vp = 0;
  let cp = 0;

  // Convert sRGB hex -> Three.js linear RGB so ACESFilmic renders saturated pure gold (not pale cream)
  const rimBright = new THREE.Color(0xd88a00);
  const rimDeep = new THREE.Color(0xb86b00);
  const rimBackBright = new THREE.Color(0xc47a00);
  const rimBackDeep = new THREE.Color(0xa15a00);
  const centerFront = new THREE.Color(0xffc820);
  const centerBack = new THREE.Color(0xf0b010);

  const pushTri = (
    ax, ay, az, ar, ag, ab,
    bx, by, bz, br, bg, bb,
    cx, cy, cz, cr, cg, cb
  ) => {
    verts[vp++] = ax; verts[vp++] = ay; verts[vp++] = az;
    verts[vp++] = bx; verts[vp++] = by; verts[vp++] = bz;
    verts[vp++] = cx; verts[vp++] = cy; verts[vp++] = cz;
    colors[cp++] = ar; colors[cp++] = ag; colors[cp++] = ab;
    colors[cp++] = br; colors[cp++] = bg; colors[cp++] = bb;
    colors[cp++] = cr; colors[cp++] = cg; colors[cp++] = cb;
  };

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = Math.cos(a0) * r;
    const y0 = Math.sin(a0) * r;
    const x1 = Math.cos(a1) * r;
    const y1 = Math.sin(a1) * r;

    // Alternating rich amber/gold rim facets create crisp spinning 24K glint
    const bright = (i & 1) === 0;
    const rf = bright ? rimBright : rimDeep;
    const rb = bright ? rimBackBright : rimBackDeep;

    // +Z coin face (CCW outward)
    pushTri(
      x0, y0, 0, rf.r, rf.g, rf.b,
      x1, y1, 0, rf.r, rf.g, rf.b,
      0, 0, halfThick, centerFront.r, centerFront.g, centerFront.b
    );
    // -Z coin face (CCW outward)
    pushTri(
      x0, y0, 0, rb.r, rb.g, rb.b,
      0, 0, -halfThick, centerBack.r, centerBack.g, centerBack.b,
      x1, y1, 0, rb.r, rb.g, rb.b
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createInstancedLayer(geometry, material, maxCount, name) {
  const mesh = new THREE.InstancedMesh(geometry, material, maxCount);
  mesh.name = name;
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;

  for (let i = 0; i < maxCount; i++) {
    mesh.setColorAt(i, COLOR_WHITE);
  }
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  if (mesh.instanceColor) {
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.needsUpdate = true;
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

export function createCombatFx({ scene, state, events, map } = {}) {
  const isMobile = detectMobilePerf();
  const maxParticles = isMobile ? MAX_PARTICLES_MOBILE : MAX_PARTICLES_DESKTOP;

  const group = new THREE.Group();
  group.name = 'ThroneCombatFxGroup';
  if (scene) {
    scene.add(group);
  }

  // --- 1. Parabolic Arrows (6 tris, MeshBasicMaterial, 280 pool) ---
  const arrowGeo = createArrowGeometry();
  const arrowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    toneMapped: true,
  });
  const arrowMesh = createInstancedLayer(arrowGeo, arrowMat, MAX_ARROWS, 'CombatFx_Arrows');

  // --- 2. Catapult Fiery Boulders (20 tris, MeshBasicMaterial, 16 pool) ---
  const boulderGeo = createBoulderGeometry();
  const boulderMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    toneMapped: true,
  });
  const boulderMesh = createInstancedLayer(
    boulderGeo,
    boulderMat,
    MAX_BOULDERS,
    'CombatFx_Boulders'
  );

  // --- 3 & 4. Golden Ground/Magnet Coins (260) + Spend Coins (32) sharing 1 draw call (12 tris) ---
  const coinGeo = createCoinGeometry();
  const coinMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    toneMapped: true,
  });
  const coinMesh = createInstancedLayer(
    coinGeo,
    coinMat,
    MAX_COINS + MAX_SPEND_COINS,
    'CombatFx_Coins'
  );

  // --- 5a. Slash / Shockwave Rings (20 tris, 12 pool) ---
  const ringGeo = new THREE.RingGeometry(0.68, 1.0, 10, 1);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: true,
  });
  const ringMesh = createInstancedLayer(ringGeo, ringMat, MAX_RINGS, 'CombatFx_SlashRings');
  ringMesh.renderOrder = 2;

  // --- 5b. 3D Burst Particles (4 tris Tetrahedron, MeshLambertMaterial, 180 mobile / 340 desktop) ---
  const particleGeo = new THREE.TetrahedronGeometry(0.18, 0);
  const particleMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    toneMapped: true,
  });
  const particleMesh = createInstancedLayer(
    particleGeo,
    particleMat,
    maxParticles,
    'CombatFx_Particles'
  );

  const allMeshes = [arrowMesh, boulderMesh, coinMesh, ringMesh, particleMesh];
  for (let i = 0; i < allMeshes.length; i++) {
    group.add(allMeshes[i]);
  }

  // --- Zero-GC SoA Pool Storage ---
  // Arrows
  const arrowActive = new Uint8Array(MAX_ARROWS);
  const arrowSx = new Float32Array(MAX_ARROWS);
  const arrowSy = new Float32Array(MAX_ARROWS);
  const arrowSz = new Float32Array(MAX_ARROWS);
  const arrowTx = new Float32Array(MAX_ARROWS);
  const arrowTy = new Float32Array(MAX_ARROWS);
  const arrowTz = new Float32Array(MAX_ARROWS);
  const arrowT = new Float32Array(MAX_ARROWS);
  const arrowDur = new Float32Array(MAX_ARROWS);
  const arrowArc = new Float32Array(MAX_ARROWS);
  const arrowDmg = new Float32Array(MAX_ARROWS);
  const arrowAoe = new Float32Array(MAX_ARROWS);
  const arrowKnock = new Float32Array(MAX_ARROWS);
  const arrowTargetIdx = new Int32Array(MAX_ARROWS);
  const arrowFlags = new Uint8Array(MAX_ARROWS);
  const arrowColor = new Uint32Array(MAX_ARROWS);
  let arrowCursor = 0;

  // Boulders
  const boulderActive = new Uint8Array(MAX_BOULDERS);
  const boulderSx = new Float32Array(MAX_BOULDERS);
  const boulderSy = new Float32Array(MAX_BOULDERS);
  const boulderSz = new Float32Array(MAX_BOULDERS);
  const boulderTx = new Float32Array(MAX_BOULDERS);
  const boulderTy = new Float32Array(MAX_BOULDERS);
  const boulderTz = new Float32Array(MAX_BOULDERS);
  const boulderT = new Float32Array(MAX_BOULDERS);
  const boulderDur = new Float32Array(MAX_BOULDERS);
  const boulderArc = new Float32Array(MAX_BOULDERS);
  const boulderRadius = new Float32Array(MAX_BOULDERS);
  const boulderDmg = new Float32Array(MAX_BOULDERS);
  const boulderKnock = new Float32Array(MAX_BOULDERS);
  const boulderEmberCd = new Float32Array(MAX_BOULDERS);
  const boulderColor = new Uint32Array(MAX_BOULDERS);
  let boulderCursor = 0;

  // Ground & Magnet Coins
  const coinState = new Uint8Array(MAX_COINS);
  const coinX = new Float32Array(MAX_COINS);
  const coinY = new Float32Array(MAX_COINS);
  const coinZ = new Float32Array(MAX_COINS);
  const coinVx = new Float32Array(MAX_COINS);
  const coinVy = new Float32Array(MAX_COINS);
  const coinVz = new Float32Array(MAX_COINS);
  const coinVal = new Int32Array(MAX_COINS);
  const coinAge = new Float32Array(MAX_COINS);
  const coinSpin = new Float32Array(MAX_COINS);
  const coinPullTime = new Float32Array(MAX_COINS);
  let coinCursor = 0;

  // Spend Coins (King -> Build Pad stream)
  const spendActive = new Uint8Array(MAX_SPEND_COINS);
  const spendSx = new Float32Array(MAX_SPEND_COINS);
  const spendSy = new Float32Array(MAX_SPEND_COINS);
  const spendSz = new Float32Array(MAX_SPEND_COINS);
  const spendTx = new Float32Array(MAX_SPEND_COINS);
  const spendTy = new Float32Array(MAX_SPEND_COINS);
  const spendTz = new Float32Array(MAX_SPEND_COINS);
  const spendT = new Float32Array(MAX_SPEND_COINS);
  const spendDur = new Float32Array(MAX_SPEND_COINS);
  const spendArc = new Float32Array(MAX_SPEND_COINS);
  let spendCursor = 0;

  // Slash / Shockwave Rings
  const ringActive = new Uint8Array(MAX_RINGS);
  const ringX = new Float32Array(MAX_RINGS);
  const ringY = new Float32Array(MAX_RINGS);
  const ringZ = new Float32Array(MAX_RINGS);
  const ringRadius = new Float32Array(MAX_RINGS);
  const ringAge = new Float32Array(MAX_RINGS);
  const ringDur = new Float32Array(MAX_RINGS);
  const ringColor = new Uint32Array(MAX_RINGS);
  let ringCursor = 0;

  // 3D Particles
  const partActive = new Uint8Array(maxParticles);
  const partX = new Float32Array(maxParticles);
  const partY = new Float32Array(maxParticles);
  const partZ = new Float32Array(maxParticles);
  const partVx = new Float32Array(maxParticles);
  const partVy = new Float32Array(maxParticles);
  const partVz = new Float32Array(maxParticles);
  const partAge = new Float32Array(maxParticles);
  const partLife = new Float32Array(maxParticles);
  const partScale = new Float32Array(maxParticles);
  const partColor = new Uint32Array(maxParticles);
  let partCursor = 0;

  // Live telemetry counters
  let liveArrows = 0;
  let liveBoulders = 0;
  let liveCoins = 0;
  let liveSpendCoins = 0;
  let liveRings = 0;
  let liveParticles = 0;
  let lastArrowEventTime = -1;
  let elapsed = 0;

  // Scratch math objects (zero per-frame GC)
  const _pos = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _scale = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _mat = new THREE.Matrix4();
  const _color = new THREE.Color();

  function getGroundY(x, z) {
    if (map && typeof map.getGroundY === 'function') {
      const y = map.getGroundY(x, z);
      if (Number.isFinite(y)) return y;
    }
    return fallbackGroundY(x, z);
  }

  function getMagnetRadius() {
    const base = KING_CFG.magnetRadius || 4.6;
    const lv = state && Number.isFinite(state.keepLevel) ? Math.floor(state.keepLevel) : 1;
    let r = base;
    if (lv >= 3) r += TOWER_TIERS.keep_upgrade?.[2]?.magnetBonus ?? 2.8;
    else if (lv === 2) r += TOWER_TIERS.keep_upgrade?.[1]?.magnetBonus ?? 1.4;
    const mult =
      state && Number.isFinite(state.magnetMult) && state.magnetMult > 0
        ? state.magnetMult
        : 1.0;
    return r * mult;
  }

  function orientAlongPosZ(vx, vy, vz, outQuat) {
    const lenSq = vx * vx + vy * vy + vz * vz;
    if (lenSq < 1e-8) {
      outQuat.identity();
      return;
    }
    const inv = 1 / Math.sqrt(lenSq);
    _dir.set(vx * inv, vy * inv, vz * inv);
    if (_dir.z < -0.9999) {
      outQuat.setFromAxisAngle(UP_Y, Math.PI);
    } else {
      outQuat.setFromUnitVectors(FORWARD_POS_Z, _dir);
    }
  }

  function commitMesh(mesh, count) {
    mesh.count = count;
    mesh.visible = count > 0;
    if (count > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    }
  }

  function allocSlot(activeArr, maxLen, cursorVal) {
    for (let k = 0; k < maxLen; k++) {
      const idx = (cursorVal + k) % maxLen;
      if (activeArr[idx] === 0) {
        return idx;
      }
    }
    return cursorVal % maxLen;
  }

  function spawnBurst(x, y, z, colorHex = 0xffd23f, count = 8, speed = 5.6) {
    const rawCount = Math.max(1, Math.floor(Number.isFinite(count) ? count : 8));
    const finalCount = isMobile ? Math.max(2, Math.round(rawCount * 0.6)) : rawCount;
    const col = normalizeColorHex(colorHex, 0xffd23f);
    const sx = Number.isFinite(x) ? x : 0;
    const sy = Number.isFinite(y) ? y : getGroundY(sx, Number.isFinite(z) ? z : 0) + 0.4;
    const sz = Number.isFinite(z) ? z : 0;
    const baseSpd = Number.isFinite(speed) && speed > 0 ? speed : 5.6;

    for (let n = 0; n < finalCount; n++) {
      const i = allocSlot(partActive, maxParticles, partCursor);
      partCursor = (i + 1) % maxParticles;

      const ang = Math.random() * Math.PI * 2;
      const spd = baseSpd * (0.45 + Math.random() * 0.85);
      partActive[i] = 1;
      partX[i] = sx + (Math.random() - 0.5) * 0.25;
      partY[i] = sy + Math.random() * 0.18;
      partZ[i] = sz + (Math.random() - 0.5) * 0.25;
      partVx[i] = Math.cos(ang) * spd;
      partVy[i] = baseSpd * (0.55 + Math.random() * 0.95);
      partVz[i] = Math.sin(ang) * spd;
      partAge[i] = 0;
      partLife[i] = 0.26 + Math.random() * 0.28;
      partScale[i] = 0.72 + Math.random() * 0.75;
      partColor[i] = col;
    }
  }

  function spawnSlashRing(x, y, z, radius = 3.2, colorHex = 0xffd23f) {
    const i = allocSlot(ringActive, MAX_RINGS, ringCursor);
    ringCursor = (i + 1) % MAX_RINGS;

    const rx = Number.isFinite(x) ? x : 0;
    const rz = Number.isFinite(z) ? z : 0;
    const ry = Number.isFinite(y) ? y : getGroundY(rx, rz) + 0.18;
    const rad = Number.isFinite(radius) && radius > 0.2 ? radius : 3.2;

    ringActive[i] = 1;
    ringX[i] = rx;
    ringY[i] = ry;
    ringZ[i] = rz;
    ringRadius[i] = rad;
    ringAge[i] = 0;
    ringDur[i] = 0.34;
    ringColor[i] = normalizeColorHex(colorHex, COLORS.crownGold);
  }

  function spawnArrow(opts = {}) {
    if (!opts || typeof opts !== 'object') return -1;
    const targetObj = opts.target && typeof opts.target === 'object' ? opts.target : null;

    const sx = Number.isFinite(opts.x)
      ? opts.x
      : Number.isFinite(opts.fx)
        ? opts.fx
        : Number.isFinite(opts.fromX)
          ? opts.fromX
          : Number.isFinite(opts.startX)
            ? opts.startX
            : 0;
    const sz = Number.isFinite(opts.z)
      ? opts.z
      : Number.isFinite(opts.fz)
        ? opts.fz
        : Number.isFinite(opts.fromZ)
          ? opts.fromZ
          : Number.isFinite(opts.startZ)
            ? opts.startZ
            : 0;
    const sy = Number.isFinite(opts.y)
      ? opts.y
      : Number.isFinite(opts.fy)
        ? opts.fy
        : Number.isFinite(opts.fromY)
          ? opts.fromY
          : Number.isFinite(opts.startY)
            ? opts.startY
            : getGroundY(sx, sz) + 1.4;

    const tx = Number.isFinite(opts.tx)
      ? opts.tx
      : Number.isFinite(opts.toX)
        ? opts.toX
        : Number.isFinite(opts.targetX)
          ? opts.targetX
          : targetObj && Number.isFinite(targetObj.x)
            ? targetObj.x
            : sx;
    const tz = Number.isFinite(opts.tz)
      ? opts.tz
      : Number.isFinite(opts.toZ)
        ? opts.toZ
        : Number.isFinite(opts.targetZ)
          ? opts.targetZ
          : targetObj && Number.isFinite(targetObj.z)
            ? targetObj.z
            : sz + 8;
    const ty = Number.isFinite(opts.ty)
      ? opts.ty
      : Number.isFinite(opts.toY)
        ? opts.toY
        : Number.isFinite(opts.targetY)
          ? opts.targetY
          : targetObj && Number.isFinite(targetObj.y)
            ? targetObj.y
            : getGroundY(tx, tz) + 0.65;

    const i = allocSlot(arrowActive, MAX_ARROWS, arrowCursor);
    arrowCursor = (i + 1) % MAX_ARROWS;

    const dx = tx - sx;
    const dz = tz - sz;
    const dist = Math.hypot(dx, dz);
    const speed = Number.isFinite(opts.speed) && opts.speed > 1 ? opts.speed : 28;
    const dur = Math.min(1.25, Math.max(0.11, dist / speed));
    const arc = Number.isFinite(opts.arc)
      ? opts.arc
      : Number.isFinite(opts.arcHeight)
        ? opts.arcHeight
        : Math.min(4.2, Math.max(0.85, dist * 0.21));

    const isFire = Boolean(opts.fire || opts.flaming || opts.fireArrows);
    const isBoss = Boolean(
      opts.isBoss ||
        opts.targetBoss ||
        (targetObj && (targetObj.isBoss || targetObj.type === 'boss'))
    );
    const targetIdx = Number.isInteger(opts.targetIdx)
      ? opts.targetIdx
      : Number.isInteger(opts.idx)
        ? opts.idx
        : targetObj && Number.isInteger(targetObj.idx)
          ? targetObj.idx
          : targetObj && Number.isInteger(targetObj.index)
            ? targetObj.index
            : -1;

    arrowActive[i] = 1;
    arrowSx[i] = sx;
    arrowSy[i] = sy;
    arrowSz[i] = sz;
    arrowTx[i] = tx;
    arrowTy[i] = ty;
    arrowTz[i] = tz;
    arrowT[i] = 0;
    arrowDur[i] = dur;
    arrowArc[i] = arc;
    arrowDmg[i] = Number.isFinite(opts.damage)
      ? opts.damage
      : Number.isFinite(opts.dmg)
        ? opts.dmg
        : 14;
    arrowAoe[i] = Number.isFinite(opts.aoe)
      ? opts.aoe
      : Number.isFinite(opts.splashRadius)
        ? opts.splashRadius
        : 0;
    arrowKnock[i] = Number.isFinite(opts.knock)
      ? opts.knock
      : Number.isFinite(opts.knockback)
        ? opts.knockback
        : 1.4;
    arrowTargetIdx[i] = targetIdx;
    arrowFlags[i] = (isBoss ? FLAG_BOSS : 0) | (isFire ? FLAG_FIRE : 0);
    arrowColor[i] = normalizeColorHex(
      opts.color ?? opts.colorHex,
      isFire ? 0xff7722 : 0xffe480
    );

    if (!opts.silent && events && elapsed - lastArrowEventTime >= 0.05) {
      lastArrowEventTime = elapsed;
      events.emit(EVENTS.ARROW_FIRE, { x: sx, y: sy, z: sz, fire: isFire });
    }
    return i;
  }

  function spawnBoulder(opts = {}) {
    if (!opts || typeof opts !== 'object') return -1;
    const targetObj = opts.target && typeof opts.target === 'object' ? opts.target : null;

    const sx = Number.isFinite(opts.x)
      ? opts.x
      : Number.isFinite(opts.fx)
        ? opts.fx
        : Number.isFinite(opts.fromX)
          ? opts.fromX
          : Number.isFinite(opts.startX)
            ? opts.startX
            : -9.4;
    const sz = Number.isFinite(opts.z)
      ? opts.z
      : Number.isFinite(opts.fz)
        ? opts.fz
        : Number.isFinite(opts.fromZ)
          ? opts.fromZ
          : Number.isFinite(opts.startZ)
            ? opts.startZ
            : -4.6;
    const sy = Number.isFinite(opts.y)
      ? opts.y
      : Number.isFinite(opts.fy)
        ? opts.fy
        : Number.isFinite(opts.fromY)
          ? opts.fromY
          : Number.isFinite(opts.startY)
            ? opts.startY
            : getGroundY(sx, sz) + 2.2;

    const tx = Number.isFinite(opts.tx)
      ? opts.tx
      : Number.isFinite(opts.toX)
        ? opts.toX
        : Number.isFinite(opts.targetX)
          ? opts.targetX
          : targetObj && Number.isFinite(targetObj.x)
            ? targetObj.x
            : 0;
    const tz = Number.isFinite(opts.tz)
      ? opts.tz
      : Number.isFinite(opts.toZ)
        ? opts.toZ
        : Number.isFinite(opts.targetZ)
          ? opts.targetZ
          : targetObj && Number.isFinite(targetObj.z)
            ? targetObj.z
            : 10;
    const ty = Number.isFinite(opts.ty)
      ? opts.ty
      : Number.isFinite(opts.toY)
        ? opts.toY
        : Number.isFinite(opts.targetY)
          ? opts.targetY
          : getGroundY(tx, tz) + 0.25;

    const i = allocSlot(boulderActive, MAX_BOULDERS, boulderCursor);
    boulderCursor = (i + 1) % MAX_BOULDERS;

    const dist = Math.hypot(tx - sx, tz - sz);
    const speed = Number.isFinite(opts.speed) && opts.speed > 1 ? opts.speed : 18;
    const dur = Number.isFinite(opts.duration) && opts.duration > 0.1
      ? opts.duration
      : Math.min(1.5, Math.max(0.55, dist / speed));
    const arc = Number.isFinite(opts.arc)
      ? opts.arc
      : Number.isFinite(opts.arcHeight)
        ? opts.arcHeight
        : Math.min(11.0, Math.max(5.5, dist * 0.42));

    boulderActive[i] = 1;
    boulderSx[i] = sx;
    boulderSy[i] = sy;
    boulderSz[i] = sz;
    boulderTx[i] = tx;
    boulderTy[i] = ty;
    boulderTz[i] = tz;
    boulderT[i] = 0;
    boulderDur[i] = dur;
    boulderArc[i] = arc;
    boulderRadius[i] = Number.isFinite(opts.radius)
      ? opts.radius
      : Number.isFinite(opts.aoe)
        ? opts.aoe
        : Number.isFinite(opts.aoeRadius)
          ? opts.aoeRadius
          : 3.8;
    boulderDmg[i] = Number.isFinite(opts.damage)
      ? opts.damage
      : Number.isFinite(opts.dmg)
        ? opts.dmg
        : 78;
    boulderKnock[i] = Number.isFinite(opts.knock)
      ? opts.knock
      : Number.isFinite(opts.knockback)
        ? opts.knockback
        : 6.5;
    boulderEmberCd[i] = 0.04;
    boulderColor[i] = normalizeColorHex(opts.color ?? opts.colorHex, 0xff7a2e);

    return i;
  }

  function spawnCoin(x, y, z, val = 1) {
    let cx = x;
    let cy = y;
    let cz = z;
    let cVal = val;
    if (x && typeof x === 'object') {
      cx = x.x;
      cy = x.y;
      cz = x.z;
      cVal = x.val ?? x.value ?? 1;
    }

    const sx = Number.isFinite(cx) ? cx : 0;
    const sz = Number.isFinite(cz) ? cz : 8;
    const sy = Number.isFinite(cy) ? cy : getGroundY(sx, sz) + 0.5;
    const value = Math.max(1, Math.round(Number.isFinite(cVal) ? cVal : 1));

    // Find free slot; if 260-coin pool is saturated, merge evicted coin's value so 0 gold is ever lost!
    let slot = -1;
    for (let k = 0; k < MAX_COINS; k++) {
      const idx = (coinCursor + k) % MAX_COINS;
      if (coinState[idx] === COIN_INACTIVE) {
        slot = idx;
        break;
      }
    }

    let mergedBonus = 0;
    if (slot < 0) {
      // Pick oldest resting ground coin (never evict a coin mid-magnet flight if avoidable)
      let oldestIdx = 0;
      let oldestAge = -1;
      for (let i = 0; i < MAX_COINS; i++) {
        if (coinState[i] === COIN_GROUND && coinAge[i] > oldestAge) {
          oldestAge = coinAge[i];
          oldestIdx = i;
        }
      }
      slot = oldestIdx;
      mergedBonus = coinVal[slot] > 0 ? coinVal[slot] : 0;
    }

    coinCursor = (slot + 1) % MAX_COINS;
    const ang = Math.random() * Math.PI * 2;
    const spd = 1.6 + Math.random() * 2.1;

    coinState[slot] = COIN_GROUND;
    coinX[slot] = sx;
    coinY[slot] = Math.max(sy, getGroundY(sx, sz) + 0.35);
    coinZ[slot] = sz;
    coinVx[slot] = Math.cos(ang) * spd;
    coinVy[slot] = 4.6 + Math.random() * 2.4;
    coinVz[slot] = Math.sin(ang) * spd;
    coinVal[slot] = value + mergedBonus;
    coinAge[slot] = 0;
    coinSpin[slot] = Math.random() * Math.PI * 2;
    coinPullTime[slot] = 0;

    if (events) {
      events.emit(EVENTS.COIN_SPAWN, { x: sx, y: sy, z: sz, value });
    }
    return slot;
  }

  function spawnSpendCoin(fx, fy, fz, tx, ty, tz) {
    let sx = fx, sy = fy, sz = fz, ex = tx, ey = ty, ez = tz;
    if (fx && typeof fx === 'object') {
      sx = fx.fx ?? fx.fromX ?? fx.x ?? 0;
      sy = fx.fy ?? fx.fromY ?? fx.y ?? 2.8;
      sz = fx.fz ?? fx.fromZ ?? fx.z ?? 0;
      ex = fx.tx ?? fx.toX ?? 0;
      ey = fx.ty ?? fx.toY ?? 2.2;
      ez = fx.tz ?? fx.toZ ?? 0;
    }

    const i = allocSlot(spendActive, MAX_SPEND_COINS, spendCursor);
    spendCursor = (i + 1) % MAX_SPEND_COINS;

    const aX = Number.isFinite(sx) ? sx : 0;
    const aZ = Number.isFinite(sz) ? sz : 0;
    const aY = Number.isFinite(sy) ? sy : getGroundY(aX, aZ) + 1.2;
    const bX = Number.isFinite(ex) ? ex : 0;
    const bZ = Number.isFinite(ez) ? ez : 0;
    const bY = Number.isFinite(ey) ? ey : getGroundY(bX, bZ) + 0.4;

    spendActive[i] = 1;
    spendSx[i] = aX;
    spendSy[i] = aY;
    spendSz[i] = aZ;
    spendTx[i] = bX;
    spendTy[i] = bY;
    spendTz[i] = bZ;
    spendT[i] = 0;
    spendDur[i] = 0.26;
    spendArc[i] = 2.0 + Math.random() * 0.6;
    return i;
  }

  function clampCoinToArena(i) {
    let x = coinX[i];
    let z = coinZ[i];
    if (x < -17.5) { x = -17.5; coinVx[i] *= -0.4; }
    else if (x > 17.5) { x = 17.5; coinVx[i] *= -0.4; }
    if (z < -13.0) { z = -13.0; coinVz[i] *= -0.4; }
    else if (z > 24.8) { z = 24.8; coinVz[i] *= -0.4; }

    // Keep plateau coins within plateau X bounds so they don't float over cliff ledges
    if (z <= MAP.plateau.maxZ) {
      if (x < MAP.plateau.minX + 0.5) { x = MAP.plateau.minX + 0.5; coinVx[i] *= -0.4; }
      else if (x > MAP.plateau.maxX - 0.5) { x = MAP.plateau.maxX - 0.5; coinVx[i] *= -0.4; }
    }

    // Push out of Keep footprint so coins stay collectible
    const kdx = x - MAP.keep.x;
    const kdz = z - MAP.keep.z;
    const keepR = MAP.keep.radius + 0.4;
    const kDistSq = kdx * kdx + kdz * kdz;
    if (kDistSq < keepR * keepR && kDistSq > 1e-6) {
      const kDist = Math.sqrt(kDistSq);
      x = MAP.keep.x + (kdx / kDist) * keepR;
      z = MAP.keep.z + (kdz / kDist) * keepR;
    }

    coinX[i] = x;
    coinZ[i] = z;
  }

  function getNearestCoin(x, z, maxR = 28) {
    let bestIdx = -1;
    let bestDistSq = maxR * maxR;
    for (let i = 0; i < MAX_COINS; i++) {
      if (coinState[i] !== COIN_GROUND) continue;
      const dx = coinX[i] - x;
      const dz = coinZ[i] - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) return null;
    return {
      idx: bestIdx,
      x: coinX[bestIdx],
      y: coinY[bestIdx],
      z: coinZ[bestIdx],
      val: coinVal[bestIdx],
      dist: Math.sqrt(bestDistSq),
    };
  }

  const api = {
    spawnArrow,
    spawnBoulder,
    spawnCoin,
    spawnSpendCoin,
    spawnSlashRing,
    spawnBurst,
    update,
    reset,
    dispose,
    getNearestCoin,
    getStats,
    group,
  };

  function resolveArrowHit(i, horde) {
    const tx = arrowTx[i];
    const ty = arrowTy[i];
    const tz = arrowTz[i];
    const dmg = arrowDmg[i];
    const aoe = arrowAoe[i];
    const knock = arrowKnock[i];
    const flags = arrowFlags[i];
    const isBoss = (flags & FLAG_BOSS) !== 0;
    const isFire = (flags & FLAG_FIRE) !== 0;

    if (horde) {
      const dx = tx - arrowSx[i];
      const dz = tz - arrowSz[i];
      const len = Math.hypot(dx, dz) || 1;
      const kx = (dx / len) * knock;
      const kz = (dz / len) * knock;

      if (aoe > 0 && typeof horde.damageArea === 'function') {
        horde.damageArea(tx, tz, aoe, dmg, knock, api);
      } else if (isBoss && typeof horde.damageBoss === 'function') {
        horde.damageBoss(dmg, api);
      } else {
        let hit = false;
        const tIdx = arrowTargetIdx[i];
        if (tIdx >= 0 && typeof horde.damageUnit === 'function') {
          hit = Boolean(horde.damageUnit(tIdx, dmg, kx, kz, api));
        }
        // If targeted unit died mid-flight or index was omitted, catch nearest enemy in impact zone
        if (!hit && typeof horde.getNearestTarget === 'function') {
          const near = horde.getNearestTarget(tx, tz, 1.9);
          if (near) {
            if (near.isBoss && typeof horde.damageBoss === 'function') {
              horde.damageBoss(dmg, api);
            } else if (Number.isInteger(near.idx) && typeof horde.damageUnit === 'function') {
              horde.damageUnit(near.idx, dmg, kx, kz, api);
            }
          }
        }
      }
    }

    spawnBurst(tx, ty + 0.15, tz, isFire ? 0xff6a1a : 0xffdf55, isFire ? 5 : 3, 4.2);
  }

  function update(dt, kingPos, horde) {
    const step = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    elapsed += step;

    const liveBoss = horde && typeof horde.getBoss === 'function' ? horde.getBoss() : null;

    // --- 1. Update Arrows ---
    let aCount = 0;
    for (let i = 0; i < MAX_ARROWS; i++) {
      if (arrowActive[i] === 0) continue;

      // Gently home boss-targeted arrows onto live boss center
      if ((arrowFlags[i] & FLAG_BOSS) !== 0 && liveBoss && liveBoss.alive !== false && liveBoss.hp > 0) {
        if (Number.isFinite(liveBoss.x)) arrowTx[i] = liveBoss.x;
        if (Number.isFinite(liveBoss.z)) arrowTz[i] = liveBoss.z;
        if (Number.isFinite(liveBoss.y)) arrowTy[i] = liveBoss.y + 1.5;
      }

      const dur = arrowDur[i];
      const nextT = arrowT[i] + step / dur;
      if (nextT >= 1.0) {
        arrowActive[i] = 0;
        resolveArrowHit(i, horde);
        continue;
      }

      arrowT[i] = nextT;
      const sx = arrowSx[i], sy = arrowSy[i], sz = arrowSz[i];
      const tx = arrowTx[i], ty = arrowTy[i], tz = arrowTz[i];
      const arc = arrowArc[i];

      const x = sx + (tx - sx) * nextT;
      const y = sy + (ty - sy) * nextT + 4 * arc * nextT * (1 - nextT);
      const z = sz + (tz - sz) * nextT;

      // Exact parabolic tangent for crisp nose-dive alignment
      const invDur = 1 / dur;
      const vx = (tx - sx) * invDur;
      const vy = (ty - sy + 4 * arc * (1 - 2 * nextT)) * invDur;
      const vz = (tz - sz) * invDur;

      _pos.set(x, y, z);
      orientAlongPosZ(vx, vy, vz, _quat);
      const isFire = (arrowFlags[i] & FLAG_FIRE) !== 0;
      _scale.set(isFire ? 1.25 : 1.0, isFire ? 1.25 : 1.0, isFire ? 1.2 : 1.0);
      _mat.compose(_pos, _quat, _scale);
      arrowMesh.setMatrixAt(aCount, _mat);

      _color.setHex(arrowColor[i]);
      arrowMesh.setColorAt(aCount, _color);
      aCount++;
    }
    liveArrows = aCount;
    commitMesh(arrowMesh, aCount);

    // --- 2. Update Catapult Fiery Boulders ---
    let bCount = 0;
    for (let i = 0; i < MAX_BOULDERS; i++) {
      if (boulderActive[i] === 0) continue;

      const dur = boulderDur[i];
      const nextT = boulderT[i] + step / dur;
      const sx = boulderSx[i], sy = boulderSy[i], sz = boulderSz[i];
      const tx = boulderTx[i], ty = boulderTy[i], tz = boulderTz[i];
      const arc = boulderArc[i];

      if (nextT >= 1.0) {
        boulderActive[i] = 0;
        const rad = boulderRadius[i];
        const dmg = boulderDmg[i];
        const knock = boulderKnock[i];
        const gy = getGroundY(tx, tz);

        if (horde && typeof horde.damageArea === 'function') {
          horde.damageArea(tx, tz, rad, dmg, knock, api);
        }
        if (events) {
          events.emit(EVENTS.CATAPULT_BOOM, { x: tx, y: gy, z: tz, radius: rad, damage: dmg });
        }
        spawnSlashRing(tx, gy + 0.16, tz, rad * 1.05, 0xff6a1a);
        spawnBurst(tx, gy + 0.45, tz, 0xff5a1a, 14, 7.6);
        spawnBurst(tx, gy + 0.55, tz, 0xffd23f, 6, 6.2);
        continue;
      }

      boulderT[i] = nextT;
      const x = sx + (tx - sx) * nextT;
      const y = sy + (ty - sy) * nextT + 4 * arc * nextT * (1 - nextT);
      const z = sz + (tz - sz) * nextT;

      // Shed trailing fire embers along the high ballistic arc
      boulderEmberCd[i] -= step;
      if (boulderEmberCd[i] <= 0) {
        boulderEmberCd[i] = isMobile ? 0.11 : 0.06;
        spawnBurst(x, y, z, 0xff7722, 1, 1.8);
      }

      _pos.set(x, y, z);
      _euler.set(nextT * 9.5 + i, nextT * 7.2 + i * 1.7, nextT * 5.8);
      _quat.setFromEuler(_euler);
      const s = 1.05 + 0.12 * Math.sin(nextT * Math.PI);
      _scale.set(s, s, s);
      _mat.compose(_pos, _quat, _scale);
      boulderMesh.setMatrixAt(bCount, _mat);

      _color.setHex(boulderColor[i]);
      boulderMesh.setColorAt(bCount, _color);
      bCount++;
    }
    liveBoulders = bCount;
    commitMesh(boulderMesh, bCount);

    // --- 3 & 4. Update Ground/Magnet Coins + Spend-Arc Coins (1 shared draw call) ---
    const canMagnet = Boolean(
      kingPos &&
        Number.isFinite(kingPos.x) &&
        Number.isFinite(kingPos.z) &&
        (!state || (state.phase !== 'gameover' && state.phase !== 'paused')) &&
        !(state && state.kingRespawnTimer > 0)
    );
    const kingX = canMagnet ? kingPos.x : 0;
    const kingZ = canMagnet ? kingPos.z : 0;
    const kingY = canMagnet
      ? (Number.isFinite(kingPos.y) ? kingPos.y : getGroundY(kingX, kingZ)) + 1.05
      : 0;
    const magnetR = getMagnetRadius();
    const magnetRSq = magnetR * magnetR;

    let cCount = 0;
    let gCoins = 0;
    let sCoins = 0;

    for (let i = 0; i < MAX_COINS; i++) {
      const st = coinState[i];
      if (st === COIN_INACTIVE) continue;

      coinAge[i] += step;
      coinSpin[i] += (st === COIN_MAGNET ? 12.5 : 3.4) * step;

      if (st === COIN_GROUND) {
        // Hop & ground bounce physics
        const gy = getGroundY(coinX[i], coinZ[i]) + 0.28;
        if (coinY[i] > gy || coinVy[i] > 0) {
          coinVy[i] += GRAVITY * step;
          coinX[i] += coinVx[i] * step;
          coinY[i] += coinVy[i] * step;
          coinZ[i] += coinVz[i] * step;
          clampCoinToArena(i);

          const landY = getGroundY(coinX[i], coinZ[i]) + 0.28;
          if (coinY[i] <= landY) {
            coinY[i] = landY;
            if (Math.abs(coinVy[i]) > 1.8) {
              coinVy[i] = -coinVy[i] * 0.34;
              coinVx[i] *= 0.55;
              coinVz[i] *= 0.55;
            } else {
              coinVy[i] = 0;
              coinVx[i] = 0;
              coinVz[i] = 0;
            }
          }
        } else {
          coinY[i] = gy;
        }

        // Trigger smooth magnet pull when King approaches
        if (canMagnet && coinAge[i] >= 0.16) {
          const dx = kingX - coinX[i];
          const dz = kingZ - coinZ[i];
          if (dx * dx + dz * dz <= magnetRSq) {
            coinState[i] = COIN_MAGNET;
            coinPullTime[i] = 0;
          }
        }
      } else {
        // COIN_MAGNET: accelerate smoothly in a crisp rising arc straight into the King!
        if (!canMagnet) {
          coinState[i] = COIN_GROUND;
          coinVy[i] = 0;
        } else {
          coinPullTime[i] += step;
          const dx = kingX - coinX[i];
          const dy = kingY - coinY[i];
          const dz = kingZ - coinZ[i];
          const distSq = dx * dx + dy * dy + dz * dz;
          const pullSpd = Math.min(34, 15 + coinPullTime[i] * 48);
          const moveStep = pullSpd * step;

          if (distSq <= Math.max(0.49, moveStep * moveStep)) {
            const val = coinVal[i];
            coinState[i] = COIN_INACTIVE;
            if (state) {
              state.coins = (state.coins || 0) + val;
              state.totalCoinsEarned = (state.totalCoinsEarned || 0) + val;
            }
            if (events) {
              events.emit(EVENTS.COIN_COLLECT, {
                value: val,
                x: kingX,
                y: kingY,
                z: kingZ,
                total: state ? state.coins : val,
              });
            }
            continue;
          }

          const dist = Math.sqrt(distSq);
          const arcLift = Math.max(0, 1 - coinPullTime[i] * 3.5) * 3.2 * step;
          coinX[i] += (dx / dist) * moveStep;
          coinY[i] += (dy / dist) * moveStep + arcLift;
          coinZ[i] += (dz / dist) * moveStep;
        }
      }

      const hover = coinState[i] === COIN_GROUND && coinVy[i] === 0
        ? Math.sin(elapsed * 4.2 + i * 1.1) * 0.06
        : 0;
      const pop = coinAge[i] < 0.12 ? 0.4 + (coinAge[i] / 0.12) * 0.6 : 1.0;
      const valBoost = coinVal[i] > 1 ? 1.18 : 1.0;
      const s = pop * valBoost;

      _pos.set(coinX[i], coinY[i] + hover, coinZ[i]);
      _euler.set(0, coinSpin[i], 0);
      _quat.setFromEuler(_euler);
      _scale.set(s, s, s);
      _mat.compose(_pos, _quat, _scale);
      coinMesh.setMatrixAt(cCount, _mat);
      coinMesh.setColorAt(cCount, COLOR_WHITE);
      cCount++;
      gCoins++;
    }

    // Spend coins (King -> Build Pad juicy stream)
    for (let i = 0; i < MAX_SPEND_COINS; i++) {
      if (spendActive[i] === 0) continue;

      const nextT = spendT[i] + step / spendDur[i];
      if (nextT >= 1.0) {
        spendActive[i] = 0;
        spawnBurst(spendTx[i], spendTy[i] + 0.15, spendTz[i], COLORS.crownGold, 2, 3.2);
        continue;
      }

      spendT[i] = nextT;
      const x = spendSx[i] + (spendTx[i] - spendSx[i]) * nextT;
      const y =
        spendSy[i] + (spendTy[i] - spendSy[i]) * nextT + 4 * spendArc[i] * nextT * (1 - nextT);
      const z = spendSz[i] + (spendTz[i] - spendSz[i]) * nextT;
      const s = 0.95 + 0.25 * Math.sin(nextT * Math.PI);

      _pos.set(x, y, z);
      _euler.set(0, nextT * 14 + i, 0);
      _quat.setFromEuler(_euler);
      _scale.set(s, s, s);
      _mat.compose(_pos, _quat, _scale);
      coinMesh.setMatrixAt(cCount, _mat);
      coinMesh.setColorAt(cCount, COLOR_WHITE);
      cCount++;
      sCoins++;
    }
    liveCoins = gCoins;
    liveSpendCoins = sCoins;
    commitMesh(coinMesh, cCount);

    // --- 5a. Update Slash & Shockwave Rings ---
    let rCount = 0;
    for (let i = 0; i < MAX_RINGS; i++) {
      if (ringActive[i] === 0) continue;

      ringAge[i] += step;
      const t = ringAge[i] / ringDur[i];
      if (t >= 1.0) {
        ringActive[i] = 0;
        continue;
      }

      // Fast ease-out expansion + crisp tail snap
      const easeOut = 1 - (1 - t) * (1 - t);
      const rad = ringRadius[i] * (0.24 + easeOut * 0.86);
      const thinFade = t > 0.72 ? Math.max(0.1, 1 - (t - 0.72) / 0.28) : 1.0;

      _pos.set(ringX[i], ringY[i], ringZ[i]);
      _euler.set(0, t * 4.5 + i * 0.8, 0);
      _quat.setFromEuler(_euler);
      _scale.set(rad, 1, rad);
      _mat.compose(_pos, _quat, _scale);
      ringMesh.setMatrixAt(rCount, _mat);

      _color.setHex(ringColor[i]).lerp(COLOR_DARK_FADE, (1 - thinFade) * 0.55);
      ringMesh.setColorAt(rCount, _color);
      rCount++;
    }
    liveRings = rCount;
    commitMesh(ringMesh, rCount);

    // --- 5b. Update 3D Burst Particles ---
    let pCount = 0;
    for (let i = 0; i < maxParticles; i++) {
      if (partActive[i] === 0) continue;

      partAge[i] += step;
      const t = partAge[i] / partLife[i];
      if (t >= 1.0) {
        partActive[i] = 0;
        continue;
      }

      partVy[i] += GRAVITY * step;
      partX[i] += partVx[i] * step;
      partY[i] += partVy[i] * step;
      partZ[i] += partVz[i] * step;

      const gy = getGroundY(partX[i], partZ[i]) + 0.08;
      if (partY[i] < gy) {
        partY[i] = gy;
        partVy[i] = -partVy[i] * 0.32;
        partVx[i] *= 0.65;
        partVz[i] *= 0.65;
      }

      const s = partScale[i] * (1 - t * t);
      _pos.set(partX[i], partY[i], partZ[i]);
      _euler.set(partAge[i] * 11 + i, partAge[i] * 9 + i * 1.7, partAge[i] * 7);
      _quat.setFromEuler(_euler);
      _scale.set(s, s, s);
      _mat.compose(_pos, _quat, _scale);
      particleMesh.setMatrixAt(pCount, _mat);

      _color.setHex(partColor[i]);
      particleMesh.setColorAt(pCount, _color);
      pCount++;
    }
    liveParticles = pCount;
    commitMesh(particleMesh, pCount);
  }

  function reset() {
    arrowActive.fill(0);
    boulderActive.fill(0);
    coinState.fill(COIN_INACTIVE);
    spendActive.fill(0);
    ringActive.fill(0);
    partActive.fill(0);

    arrowCursor = 0;
    boulderCursor = 0;
    coinCursor = 0;
    spendCursor = 0;
    ringCursor = 0;
    partCursor = 0;

    liveArrows = 0;
    liveBoulders = 0;
    liveCoins = 0;
    liveSpendCoins = 0;
    liveRings = 0;
    liveParticles = 0;
    lastArrowEventTime = -1;
    elapsed = 0;

    for (let i = 0; i < allMeshes.length; i++) {
      allMeshes[i].count = 0;
      allMeshes[i].visible = false;
    }
  }

  function getStats() {
    return {
      isMobile,
      arrows: liveArrows,
      boulders: liveBoulders,
      coins: liveCoins,
      spendCoins: liveSpendCoins,
      rings: liveRings,
      particles: liveParticles,
      drawCalls: allMeshes.length,
      maxMobileTris:
        MAX_ARROWS * 6 +
        MAX_BOULDERS * 20 +
        (MAX_COINS + MAX_SPEND_COINS) * 12 +
        MAX_RINGS * 20 +
        MAX_PARTICLES_MOBILE * 4,
    };
  }

  function dispose() {
    reset();
    if (group.parent) {
      group.parent.remove(group);
    }
    for (let i = 0; i < allMeshes.length; i++) {
      const m = allMeshes[i];
      if (m.geometry) m.geometry.dispose();
      if (m.material) m.material.dispose();
      if (typeof m.dispose === 'function') m.dispose();
    }
  }

  return api;
}
