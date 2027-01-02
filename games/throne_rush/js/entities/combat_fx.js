// Война за трон (Throne Rush v2) — Zero-GC SoA Elemental Combat Projectiles, Coins & VFX Pools
// Owns parabolic golden/fire arrows, catapult fiery boulders, frost orbs, 3D chain lightning,
// falling meteors + ground telegraphs, stair flame waves, magnetic 24K gold coins, spend streams,
// slash/shockwave rings, and 3D Lambert burst particles.
import * as THREE from '../../vendor/three.module.min.js';
import { COLORS, KING_CFG, MAP, TOWER_TIERS } from '../config.js';
import { EVENTS } from '../events.js';

const MAX_ARROWS = 280;
const MAX_BOULDERS = 16;
const MAX_COINS = 260;
const MAX_SPEND_COINS = 32;
const MAX_RINGS = 18;
const MAX_PARTICLES_MOBILE = 180;
const MAX_PARTICLES_DESKTOP = 340;
const MAX_FROST_ORBS = 12;
const MAX_METEORS = 8;
const MAX_FLAME_WAVES = 4;
const FLAME_TONGUES_PER_WAVE = 7;
const MAX_FLAME_TONGUES = MAX_FLAME_WAVES * FLAME_TONGUES_PER_WAVE; // 28
const MAX_LIGHTNING_CHAINS = 6;
const MAX_LIGHTNING_HOPS = 6;
const LIGHTNING_SUBDIVS = 4;
const LIGHTNING_STRANDS = 2;
const MAX_LIGHTNING_SEGS_PER_CHAIN = MAX_LIGHTNING_HOPS * LIGHTNING_SUBDIVS * LIGHTNING_STRANDS; // 48
const MAX_LIGHTNING_SEGS_TOTAL = MAX_LIGHTNING_CHAINS * MAX_LIGHTNING_SEGS_PER_CHAIN; // 288

const COIN_INACTIVE = 0;
const COIN_GROUND = 1;
const COIN_MAGNET = 2;

const METEOR_INACTIVE = 0;
const METEOR_TELEGRAPH = 1;
const METEOR_FALLING = 2;

const FLAG_BOSS = 1;
const FLAG_FIRE = 2;

const GRAVITY = -19.5;
const FORWARD_POS_Z = new THREE.Vector3(0, 0, 1);
const UP_Y = new THREE.Vector3(0, 1, 0);
const COLOR_WHITE = new THREE.Color(0xffffff);
const COLOR_DARK_FADE = new THREE.Color(0x2a1810);
const COLOR_TELEGRAPH_A = new THREE.Color(0xff2b1f);
const COLOR_TELEGRAPH_B = new THREE.Color(0xff9e1f);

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
 * rich linear-converted golden arrowhead at +0.58, luminous warm-cream tail tapering to -0.78.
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

  const tipCol = new THREE.Color(0xffa800);
  const headCol = new THREE.Color(0xffcf2e);
  const shaftCol = new THREE.Color(0xffeaa0);
  const tailCol = new THREE.Color(0xfff6d6);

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

  const cHot = new THREE.Color(0xff9a1a);
  const cMid = new THREE.Color(0xe64514);
  const cRock = new THREE.Color(0x4a261e);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 3) {
    const faceIdx = i / 3;
    const c = faceIdx % 3 === 0 ? cHot : faceIdx % 3 === 1 ? cMid : cRock;
    for (let k = 0; k < 3; k++) {
      const idx = (i + k) * 3;
      colors[idx] = c.r;
      colors[idx + 1] = c.g;
      colors[idx + 2] = c.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 20-triangle crystalline cyan frost sphere (Icosahedron detail 0) with glacial facets.
 */
function createFrostOrbGeometry() {
  const base = new THREE.IcosahedronGeometry(0.36, 0);
  const geo = base.index ? base.toNonIndexed() : base;
  if (base !== geo) base.dispose();

  const cCore = new THREE.Color(0xd2fbff);
  const cIce = new THREE.Color(0x4ce4ff);
  const cDeep = new THREE.Color(0x168cd8);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 3) {
    const faceIdx = i / 3;
    const c = faceIdx % 3 === 0 ? cCore : faceIdx % 3 === 1 ? cIce : cDeep;
    for (let k = 0; k < 3; k++) {
      const idx = (i + k) * 3;
      colors[idx] = c.r;
      colors[idx + 1] = c.g;
      colors[idx + 2] = c.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 28-triangle blazing meteor (20-tri giant molten core + 8-tri streaking comet tail along -Z;
 * orient along velocity +Z so blazing rock leads and fire tail trails behind!).
 */
function createMeteorGeometry() {
  const base = new THREE.IcosahedronGeometry(0.72, 0);
  const head = base.index ? base.toNonIndexed() : base;
  if (base !== head) base.dispose();

  const headPos = head.attributes.position.array;
  const headVertCount = headPos.length / 3; // 60 verts = 20 tris
  const tailTris = 8;
  const totalVerts = headVertCount + tailTris * 3; // 84 verts = 28 tris

  const verts = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  verts.set(headPos, 0);

  const cWhiteGold = new THREE.Color(0xffe875);
  const cFire = new THREE.Color(0xff5e14);
  const cChar = new THREE.Color(0x6e1f12);
  const cTailTip = new THREE.Color(0xd9260c);

  for (let i = 0; i < headVertCount; i += 3) {
    const f = i / 3;
    const c = f % 3 === 0 ? cWhiteGold : f % 3 === 1 ? cFire : cChar;
    for (let k = 0; k < 3; k++) {
      const ci = (i + k) * 3;
      colors[ci] = c.r;
      colors[ci + 1] = c.g;
      colors[ci + 2] = c.b;
    }
  }

  // 8-tri blazing comet tail (4 front wrap + 4 long rear streak trailing to z = -4.2)
  let vp = headPos.length;
  let cp = headPos.length;
  const pushTri = (ax, ay, az, ca, bx, by, bz, cb, cx, cy, cz, cc) => {
    verts[vp++] = ax; verts[vp++] = ay; verts[vp++] = az;
    verts[vp++] = bx; verts[vp++] = by; verts[vp++] = bz;
    verts[vp++] = cx; verts[vp++] = cy; verts[vp++] = cz;
    colors[cp++] = ca.r; colors[cp++] = ca.g; colors[cp++] = ca.b;
    colors[cp++] = cb.r; colors[cp++] = cb.g; colors[cp++] = cb.b;
    colors[cp++] = cc.r; colors[cp++] = cc.g; colors[cp++] = cc.b;
  };

  const rTail = 0.62;
  const zFront = 0.35;
  const zMid = -0.55;
  const zBack = -4.3;
  for (let i = 0; i < 4; i++) {
    const a0 = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const a1 = ((i + 1) / 4) * Math.PI * 2 + Math.PI / 4;
    const x0 = Math.cos(a0) * rTail;
    const y0 = Math.sin(a0) * rTail;
    const x1 = Math.cos(a1) * rTail;
    const y1 = Math.sin(a1) * rTail;
    pushTri(x0, y0, zMid, cFire, x1, y1, zMid, cFire, 0, 0, zFront, cWhiteGold);
    pushTri(x0, y0, zMid, cFire, 0, 0, zBack, cTailTip, x1, y1, zMid, cFire);
  }

  head.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 8-triangle leaping flame tongue spire (grounded at y=0, rising to y=1.8)
 * with bright golden base, orange body, and crimson tip for Oil Trap flame waves.
 */
function createFlameTongueGeometry() {
  const sides = 4;
  const r = 0.44;
  const yBot = 0.0;
  const yMid = 0.52;
  const yTop = 1.85;

  const verts = new Float32Array(sides * 2 * 9);
  const colors = new Float32Array(sides * 2 * 9);
  let vp = 0;
  let cp = 0;

  const cBase = new THREE.Color(0xffe055);
  const cMid = new THREE.Color(0xff6210);
  const cTip = new THREE.Color(0xd11b0c);

  const pushTri = (ax, ay, az, ca, bx, by, bz, cb, cx, cy, cz, cc) => {
    verts[vp++] = ax; verts[vp++] = ay; verts[vp++] = az;
    verts[vp++] = bx; verts[vp++] = by; verts[vp++] = bz;
    verts[vp++] = cx; verts[vp++] = cy; verts[vp++] = cz;
    colors[cp++] = ca.r; colors[cp++] = ca.g; colors[cp++] = ca.b;
    colors[cp++] = cb.r; colors[cp++] = cb.g; colors[cp++] = cb.b;
    colors[cp++] = cc.r; colors[cp++] = cc.g; colors[cp++] = cc.b;
  };

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = Math.cos(a0) * r;
    const z0 = Math.sin(a0) * r;
    const x1 = Math.cos(a1) * r;
    const z1 = Math.sin(a1) * r;

    // Upper spire (+Y tip) — CCW outward
    pushTri(x0, yMid, z0, cMid, 0, yTop, 0, cTip, x1, yMid, z1, cMid);
    // Lower base (y=0) — CCW outward
    pushTri(x0, yMid, z0, cMid, x1, yMid, z1, cMid, 0, yBot, 0, cBase);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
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

  // --- 5a. Slash / Shockwave Rings (20 tris, 18 pool) ---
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

  // --- 6. Crystalline Frost Orbs (20 tris, MeshBasicMaterial, 12 pool) ---
  const frostGeo = createFrostOrbGeometry();
  const frostMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    toneMapped: true,
  });
  const frostMesh = createInstancedLayer(frostGeo, frostMat, MAX_FROST_ORBS, 'CombatFx_FrostOrbs');

  // --- 7. Falling Meteors (28 tris, 8 pool) + Ground Telegraph Rings (24 tris, 8 pool) ---
  const meteorGeo = createMeteorGeometry();
  const meteorMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    toneMapped: true,
  });
  const meteorMesh = createInstancedLayer(meteorGeo, meteorMat, MAX_METEORS, 'CombatFx_Meteors');

  const meteorTargetGeo = new THREE.RingGeometry(0.74, 1.0, 12, 1);
  meteorTargetGeo.rotateX(-Math.PI / 2);
  const meteorTargetMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: true,
  });
  const meteorTargetMesh = createInstancedLayer(
    meteorTargetGeo,
    meteorTargetMat,
    MAX_METEORS,
    'CombatFx_MeteorTargets'
  );
  meteorTargetMesh.renderOrder = 2;

  // --- 8. Stair Oil-Trap Flame Waves (8 tris x 28 tongues, MeshBasicMaterial) ---
  const flameWaveGeo = createFlameTongueGeometry();
  const flameWaveMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0.90,
    depthWrite: false,
    toneMapped: true,
  });
  const flameWaveMesh = createInstancedLayer(
    flameWaveGeo,
    flameWaveMat,
    MAX_FLAME_TONGUES,
    'CombatFx_FlameWaves'
  );
  flameWaveMesh.renderOrder = 2;

  // --- 9. 3D Chain Lightning (reusable LineSegments buffer w/ AdditiveBlending, 0 tris!) ---
  const lightningPosArr = new Float32Array(MAX_LIGHTNING_SEGS_TOTAL * 2 * 3);
  const lightningColArr = new Float32Array(MAX_LIGHTNING_SEGS_TOTAL * 2 * 3);
  const lightningGeo = new THREE.BufferGeometry();
  const lightningPosAttr = new THREE.BufferAttribute(lightningPosArr, 3);
  const lightningColAttr = new THREE.BufferAttribute(lightningColArr, 3);
  lightningPosAttr.setUsage(THREE.DynamicDrawUsage);
  lightningColAttr.setUsage(THREE.DynamicDrawUsage);
  lightningGeo.setAttribute('position', lightningPosAttr);
  lightningGeo.setAttribute('color', lightningColAttr);
  lightningGeo.setDrawRange(0, 0);

  const lightningMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 1.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: true,
  });
  const lightningMesh = new THREE.LineSegments(lightningGeo, lightningMat);
  lightningMesh.name = 'CombatFx_Lightning';
  lightningMesh.visible = false;
  lightningMesh.frustumCulled = false;
  lightningMesh.castShadow = false;
  lightningMesh.receiveShadow = false;
  lightningMesh.renderOrder = 3;

  const instancedMeshes = [
    arrowMesh,
    boulderMesh,
    coinMesh,
    ringMesh,
    particleMesh,
    frostMesh,
    meteorMesh,
    meteorTargetMesh,
    flameWaveMesh,
  ];
  for (let i = 0; i < instancedMeshes.length; i++) {
    group.add(instancedMeshes[i]);
  }
  group.add(lightningMesh);

  // --- Zero-GC SoA Pool Storage ---
  // 1. Arrows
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
  const arrowBurnDps = new Float32Array(MAX_ARROWS);
  const arrowBurnDur = new Float32Array(MAX_ARROWS);
  const arrowEmberCd = new Float32Array(MAX_ARROWS);
  const arrowTargetIdx = new Int32Array(MAX_ARROWS);
  const arrowFlags = new Uint8Array(MAX_ARROWS);
  const arrowColor = new Uint32Array(MAX_ARROWS);
  let arrowCursor = 0;

  // 2. Boulders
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

  // 3. Ground & Magnet Coins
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
  const coinSparkCd = new Float32Array(MAX_COINS);
  let coinCursor = 0;

  // 4. Spend Coins (King -> Build Pad stream)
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

  // 5a. Slash / Shockwave Rings
  const ringActive = new Uint8Array(MAX_RINGS);
  const ringX = new Float32Array(MAX_RINGS);
  const ringY = new Float32Array(MAX_RINGS);
  const ringZ = new Float32Array(MAX_RINGS);
  const ringRadius = new Float32Array(MAX_RINGS);
  const ringAge = new Float32Array(MAX_RINGS);
  const ringDur = new Float32Array(MAX_RINGS);
  const ringColor = new Uint32Array(MAX_RINGS);
  let ringCursor = 0;

  // 5b. 3D Particles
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

  // 6. Frost Orbs
  const frostActive = new Uint8Array(MAX_FROST_ORBS);
  const frostSx = new Float32Array(MAX_FROST_ORBS);
  const frostSy = new Float32Array(MAX_FROST_ORBS);
  const frostSz = new Float32Array(MAX_FROST_ORBS);
  const frostTx = new Float32Array(MAX_FROST_ORBS);
  const frostTy = new Float32Array(MAX_FROST_ORBS);
  const frostTz = new Float32Array(MAX_FROST_ORBS);
  const frostT = new Float32Array(MAX_FROST_ORBS);
  const frostDur = new Float32Array(MAX_FROST_ORBS);
  const frostArc = new Float32Array(MAX_FROST_ORBS);
  const frostDmg = new Float32Array(MAX_FROST_ORBS);
  const frostSlowRad = new Float32Array(MAX_FROST_ORBS);
  const frostSlowFac = new Float32Array(MAX_FROST_ORBS);
  const frostSlowDur = new Float32Array(MAX_FROST_ORBS);
  const frostSparkCd = new Float32Array(MAX_FROST_ORBS);
  let frostCursor = 0;

  // 7. Meteors
  const meteorState = new Uint8Array(MAX_METEORS);
  const meteorSx = new Float32Array(MAX_METEORS);
  const meteorSy = new Float32Array(MAX_METEORS);
  const meteorSz = new Float32Array(MAX_METEORS);
  const meteorTx = new Float32Array(MAX_METEORS);
  const meteorTy = new Float32Array(MAX_METEORS);
  const meteorTz = new Float32Array(MAX_METEORS);
  const meteorDelay = new Float32Array(MAX_METEORS);
  const meteorAge = new Float32Array(MAX_METEORS);
  const meteorT = new Float32Array(MAX_METEORS);
  const meteorDur = new Float32Array(MAX_METEORS);
  const meteorDmg = new Float32Array(MAX_METEORS);
  const meteorRadius = new Float32Array(MAX_METEORS);
  const meteorEmberCd = new Float32Array(MAX_METEORS);
  let meteorCursor = 0;

  // 8. Stair Flame Waves
  const flameWaveActive = new Uint8Array(MAX_FLAME_WAVES);
  const flameWaveX = new Float32Array(MAX_FLAME_WAVES);
  const flameWaveY = new Float32Array(MAX_FLAME_WAVES);
  const flameWaveZ = new Float32Array(MAX_FLAME_WAVES);
  const flameWaveWidth = new Float32Array(MAX_FLAME_WAVES);
  const flameWaveAge = new Float32Array(MAX_FLAME_WAVES);
  const flameWaveDur = new Float32Array(MAX_FLAME_WAVES);
  const flameWaveSparkCd = new Float32Array(MAX_FLAME_WAVES);
  let flameWaveCursor = 0;

  // 9. 3D Lightning Chains (fixed-stride zero-GC point storage)
  const MAX_CHAIN_PTS = MAX_LIGHTNING_HOPS + 1;
  const chainActive = new Uint8Array(MAX_LIGHTNING_CHAINS);
  const chainAge = new Float32Array(MAX_LIGHTNING_CHAINS);
  const chainDur = new Float32Array(MAX_LIGHTNING_CHAINS);
  const chainPtCount = new Uint8Array(MAX_LIGHTNING_CHAINS);
  const chainColor = new Uint32Array(MAX_LIGHTNING_CHAINS);
  const chainSeed = new Float32Array(MAX_LIGHTNING_CHAINS);
  const chainPtsX = new Float32Array(MAX_LIGHTNING_CHAINS * MAX_CHAIN_PTS);
  const chainPtsY = new Float32Array(MAX_LIGHTNING_CHAINS * MAX_CHAIN_PTS);
  const chainPtsZ = new Float32Array(MAX_LIGHTNING_CHAINS * MAX_CHAIN_PTS);
  let chainCursor = 0;

  // Live telemetry counters
  let liveArrows = 0;
  let liveBoulders = 0;
  let liveCoins = 0;
  let liveSpendCoins = 0;
  let liveRings = 0;
  let liveParticles = 0;
  let liveFrostOrbs = 0;
  let liveMeteors = 0;
  let liveFlameTongues = 0;
  let liveLightningSegs = 0;
  let lastArrowEventTime = -1;
  let lastMagnetSparkTime = -1;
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
        : 1.0 + (state?.blessingMods && Number.isFinite(state.blessingMods.magnetBonus)
            ? state.blessingMods.magnetBonus
            : 0);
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

  // Deterministic lightweight hash for jagged lightning vertices (zero Math.random GC jitter)
  function hashJitter(seed) {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  }

  function spawnBurst(x, y, z, colorHex = 0xffd23f, count = 8, speed = 5.6) {
    const rawCount = Math.max(1, Math.floor(Number.isFinite(count) ? count : 8));
    const finalCount = isMobile ? Math.max(1, Math.round(rawCount * 0.6)) : rawCount;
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

    const isFire = Boolean(opts.isFire || opts.fire || opts.flaming || opts.fireArrows);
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

    const dmg = Number.isFinite(opts.damage)
      ? opts.damage
      : Number.isFinite(opts.dmg)
        ? opts.dmg
        : 14;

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
    arrowDmg[i] = dmg;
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
    arrowBurnDps[i] = Number.isFinite(opts.burnDps)
      ? opts.burnDps
      : isFire
        ? Math.max(8, Math.round(dmg * 0.45))
        : 0;
    arrowBurnDur[i] = Number.isFinite(opts.burnDuration)
      ? opts.burnDuration
      : isFire
        ? 3.0
        : 0;
    arrowEmberCd[i] = 0.08 + Math.random() * 0.06;
    arrowTargetIdx[i] = targetIdx;
    arrowFlags[i] = (isBoss ? FLAG_BOSS : 0) | (isFire ? FLAG_FIRE : 0);
    arrowColor[i] = normalizeColorHex(
      opts.color ?? opts.colorHex,
      isFire ? 0xff6b1a : 0xffe480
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

  /**
   * 1. Frost Tower crystalline orb: parabolic icy sphere -> AoE dmg + 55% slow + frost ring & shards.
   */
  function spawnFrostOrb(opts = {}) {
    if (!opts || typeof opts !== 'object') return -1;
    const targetObj = opts.target && typeof opts.target === 'object' ? opts.target : null;

    const sx = Number.isFinite(opts.fromX)
      ? opts.fromX
      : Number.isFinite(opts.fx)
        ? opts.fx
        : Number.isFinite(opts.x)
          ? opts.x
          : 10.2;
    const sz = Number.isFinite(opts.fromZ)
      ? opts.fromZ
      : Number.isFinite(opts.fz)
        ? opts.fz
        : Number.isFinite(opts.z)
          ? opts.z
          : -0.4;
    const sy = Number.isFinite(opts.fromY)
      ? opts.fromY
      : Number.isFinite(opts.fy)
        ? opts.fy
        : Number.isFinite(opts.y)
          ? opts.y
          : getGroundY(sx, sz) + 3.2;

    const tx = Number.isFinite(opts.targetX)
      ? opts.targetX
      : Number.isFinite(opts.tx)
        ? opts.tx
        : Number.isFinite(opts.toX)
          ? opts.toX
          : targetObj && Number.isFinite(targetObj.x)
            ? targetObj.x
            : 0;
    const tz = Number.isFinite(opts.targetZ)
      ? opts.targetZ
      : Number.isFinite(opts.tz)
        ? opts.tz
        : Number.isFinite(opts.toZ)
          ? opts.toZ
          : targetObj && Number.isFinite(targetObj.z)
            ? targetObj.z
            : 8;
    const ty = Number.isFinite(opts.targetY)
      ? opts.targetY
      : Number.isFinite(opts.ty)
        ? opts.ty
        : getGroundY(tx, tz) + 0.45;

    const i = allocSlot(frostActive, MAX_FROST_ORBS, frostCursor);
    frostCursor = (i + 1) % MAX_FROST_ORBS;

    const dist = Math.hypot(tx - sx, tz - sz);
    const speed = Number.isFinite(opts.speed) && opts.speed > 1 ? opts.speed : 21;
    const dur = Math.min(1.25, Math.max(0.20, dist / speed));
    const arc = Number.isFinite(opts.arc)
      ? opts.arc
      : Math.min(3.8, Math.max(1.2, dist * 0.19));

    frostActive[i] = 1;
    frostSx[i] = sx;
    frostSy[i] = sy;
    frostSz[i] = sz;
    frostTx[i] = tx;
    frostTy[i] = ty;
    frostTz[i] = tz;
    frostT[i] = 0;
    frostDur[i] = dur;
    frostArc[i] = arc;
    frostDmg[i] = Number.isFinite(opts.dmg)
      ? opts.dmg
      : Number.isFinite(opts.damage)
        ? opts.damage
        : 28;
    frostSlowRad[i] = Number.isFinite(opts.slowRadius)
      ? opts.slowRadius
      : Number.isFinite(opts.radius)
        ? opts.radius
        : 3.2;
    frostSlowFac[i] = Number.isFinite(opts.slowFactor)
      ? opts.slowFactor
      : Number.isFinite(opts.factor)
        ? opts.factor
        : 0.45; // 55% slow
    frostSlowDur[i] = Number.isFinite(opts.slowDuration)
      ? opts.slowDuration
      : Number.isFinite(opts.duration)
        ? opts.duration
        : 2.8;
    frostSparkCd[i] = 0.05;
    return i;
  }

  /**
   * 2. 3D Jagged Chain Lightning (reusable LineSegments buffer w/ AdditiveBlending, 0.22s fade).
   */
  function spawnLightningChain(points, colorHex = 0x5ce6ff) {
    if (!Array.isArray(points) || points.length < 2) return -1;

    const i = allocSlot(chainActive, MAX_LIGHTNING_CHAINS, chainCursor);
    chainCursor = (i + 1) % MAX_LIGHTNING_CHAINS;

    const count = Math.min(points.length, MAX_CHAIN_PTS);
    const baseOffset = i * MAX_CHAIN_PTS;
    const col = normalizeColorHex(colorHex, 0x5ce6ff);

    for (let k = 0; k < count; k++) {
      const pt = points[k];
      let px = 0;
      let py = NaN;
      let pz = 0;
      if (Array.isArray(pt)) {
        px = Number.isFinite(pt[0]) ? pt[0] : 0;
        if (pt.length >= 3) {
          py = Number.isFinite(pt[1]) ? pt[1] : NaN;
          pz = Number.isFinite(pt[2]) ? pt[2] : 0;
        } else {
          pz = Number.isFinite(pt[1]) ? pt[1] : 0;
        }
      } else if (pt && typeof pt === 'object') {
        px = Number.isFinite(pt.x) ? pt.x : 0;
        py = Number.isFinite(pt.y) ? pt.y : NaN;
        pz = Number.isFinite(pt.z) ? pt.z : 0;
      }
      if (!Number.isFinite(py)) {
        py = getGroundY(px, pz) + 0.95;
      }
      chainPtsX[baseOffset + k] = px;
      chainPtsY[baseOffset + k] = py;
      chainPtsZ[baseOffset + k] = pz;

      if (k > 0) {
        spawnBurst(px, py, pz, col, 2, 3.8);
      }
    }

    chainActive[i] = 1;
    chainAge[i] = 0;
    chainDur[i] = 0.22;
    chainPtCount[i] = count;
    chainColor[i] = col;
    chainSeed[i] = elapsed * 13.7 + i * 7.3 + Math.random() * 19.1;

    if (events) {
      events.emit(EVENTS.LIGHTNING_ARC || 'lightning:arc', {
        hops: count - 1,
        x: chainPtsX[baseOffset],
        z: chainPtsZ[baseOffset],
        color: col,
      });
    }
    return i;
  }

  /**
   * 3. Sky Meteor Strike: ground crimson telegraph ring (delay=0.35s) -> diagonal blazing comet
   *    descent -> massive horde.damageArea + double shockwave + fiery explosion + 'meteor:impact'.
   */
  function spawnMeteor(opts = {}) {
    if (!opts || typeof opts !== 'object') return -1;
    const tx = Number.isFinite(opts.targetX)
      ? opts.targetX
      : Number.isFinite(opts.tx)
        ? opts.tx
        : Number.isFinite(opts.x)
          ? opts.x
          : 0;
    const tz = Number.isFinite(opts.targetZ)
      ? opts.targetZ
      : Number.isFinite(opts.tz)
        ? opts.tz
        : Number.isFinite(opts.z)
          ? opts.z
          : 10;
    const ty = getGroundY(tx, tz) + 0.16;

    const i = allocSlot(meteorState, MAX_METEORS, meteorCursor);
    meteorCursor = (i + 1) % MAX_METEORS;

    const delay = Number.isFinite(opts.delay) && opts.delay >= 0 ? opts.delay : 0.35;
    const rad = Number.isFinite(opts.radius) && opts.radius > 0.5 ? opts.radius : 4.6;
    const dmg = Number.isFinite(opts.dmg)
      ? opts.dmg
      : Number.isFinite(opts.damage)
        ? opts.damage
        : 220;

    // Diagonal high-sky origin matching the isometric 3/4 view so descent streaks dramatically across screen
    meteorSx[i] = tx - 9.0 + (Math.random() - 0.5) * 2.2;
    meteorSy[i] = ty + 23.0;
    meteorSz[i] = tz - 8.0 + (Math.random() - 0.5) * 2.0;
    meteorTx[i] = tx;
    meteorTy[i] = ty;
    meteorTz[i] = tz;
    meteorDelay[i] = delay;
    meteorAge[i] = 0;
    meteorT[i] = 0;
    meteorDur[i] = 0.32;
    meteorDmg[i] = dmg;
    meteorRadius[i] = rad;
    meteorEmberCd[i] = 0.03;
    meteorState[i] = delay > 0 ? METEOR_TELEGRAPH : METEOR_FALLING;
    return i;
  }

  /**
   * 4. Stair Oil-Trap Flame Wave: roaring curtain of leaping orange-gold flame tongues across steps.
   */
  function spawnFlameWave(x = 0, y = 1.0, z = 3.6, width = 6.0) {
    let fx = x;
    let fy = y;
    let fz = z;
    let fw = width;
    if (x && typeof x === 'object') {
      fx = x.x ?? 0;
      fy = x.y ?? 1.0;
      fz = x.z ?? 3.6;
      fw = x.width ?? 6.0;
    }

    const i = allocSlot(flameWaveActive, MAX_FLAME_WAVES, flameWaveCursor);
    flameWaveCursor = (i + 1) % MAX_FLAME_WAVES;

    const wx = Number.isFinite(fx) ? fx : 0;
    const wz = Number.isFinite(fz) ? fz : 3.6;
    const wy = Number.isFinite(fy) ? fy : getGroundY(wx, wz);
    const w = Number.isFinite(fw) && fw > 0.5 ? fw : 6.0;

    flameWaveActive[i] = 1;
    flameWaveX[i] = wx;
    flameWaveY[i] = wy;
    flameWaveZ[i] = wz;
    flameWaveWidth[i] = w;
    flameWaveAge[i] = 0;
    flameWaveDur[i] = 0.95;
    flameWaveSparkCd[i] = 0.04;

    // Kick off immediate flame burst & golden glow across the staircase
    spawnSlashRing(wx, wy + 0.18, wz, w * 0.56, 0xff6b1a);
    spawnBurst(wx - w * 0.3, wy + 0.4, wz, 0xff6210, 5, 5.2);
    spawnBurst(wx + w * 0.3, wy + 0.4, wz, 0xffc820, 5, 5.2);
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
    coinSparkCd[slot] = 0.03;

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

    if (z <= MAP.plateau.maxZ) {
      if (x < MAP.plateau.minX + 0.5) { x = MAP.plateau.minX + 0.5; coinVx[i] *= -0.4; }
      else if (x > MAP.plateau.maxX - 0.5) { x = MAP.plateau.maxX - 0.5; coinVx[i] *= -0.4; }
    }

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
    spawnFrostOrb,
    spawnLightningChain,
    spawnMeteor,
    spawnFlameWave,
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

      // Flaming arrows ignite enemies around impact via horde.applyBurn
      if (isFire && typeof horde.applyBurn === 'function') {
        const burnRadius = Math.max(1.5, aoe);
        const burnDps = arrowBurnDps[i] > 0 ? arrowBurnDps[i] : Math.max(8, Math.round(dmg * 0.45));
        const burnDur = arrowBurnDur[i] > 0 ? arrowBurnDur[i] : 3.0;
        horde.applyBurn(tx, tz, burnRadius, burnDps, burnDur);
      }
    }

    spawnBurst(tx, ty + 0.15, tz, isFire ? 0xff6210 : 0xffdf55, isFire ? 5 : 3, 4.2);
  }

  function update(dt, kingPos, horde) {
    const step = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    elapsed += step;

    const liveBoss = horde && typeof horde.getBoss === 'function' ? horde.getBoss() : null;

    // --- 1. Update Arrows ---
    let aCount = 0;
    for (let i = 0; i < MAX_ARROWS; i++) {
      if (arrowActive[i] === 0) continue;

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

      const invDur = 1 / dur;
      const vx = (tx - sx) * invDur;
      const vy = (ty - sy + 4 * arc * (1 - 2 * nextT)) * invDur;
      const vz = (tz - sz) * invDur;

      const isFire = (arrowFlags[i] & FLAG_FIRE) !== 0;
      if (isFire) {
        arrowEmberCd[i] -= step;
        if (arrowEmberCd[i] <= 0) {
          arrowEmberCd[i] = isMobile ? 0.18 : 0.11;
          spawnBurst(x, y, z, 0xff6b1a, 1, 1.4);
        }
      }

      _pos.set(x, y, z);
      orientAlongPosZ(vx, vy, vz, _quat);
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
        spawnBurst(tx, gy + 0.55, tz, 0xffc820, 6, 6.2);
        continue;
      }

      boulderT[i] = nextT;
      const x = sx + (tx - sx) * nextT;
      const y = sy + (ty - sy) * nextT + 4 * arc * nextT * (1 - nextT);
      const z = sz + (tz - sz) * nextT;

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

    // --- 3. Update Frost Orbs ---
    let fCount = 0;
    for (let i = 0; i < MAX_FROST_ORBS; i++) {
      if (frostActive[i] === 0) continue;

      const dur = frostDur[i];
      const nextT = frostT[i] + step / dur;
      const sx = frostSx[i], sy = frostSy[i], sz = frostSz[i];
      const tx = frostTx[i], ty = frostTy[i], tz = frostTz[i];
      const arc = frostArc[i];

      if (nextT >= 1.0) {
        frostActive[i] = 0;
        const rad = frostSlowRad[i];
        const dmg = frostDmg[i];
        const fac = frostSlowFac[i];
        const sdur = frostSlowDur[i];
        const gy = getGroundY(tx, tz);

        if (horde) {
          if (typeof horde.damageArea === 'function') {
            horde.damageArea(tx, tz, rad, dmg, 1.8, api);
          }
          if (typeof horde.applySlow === 'function') {
            horde.applySlow(tx, tz, rad, fac, sdur);
          }
        }
        spawnSlashRing(tx, gy + 0.16, tz, rad * 1.04, 0x5be8ff);
        spawnBurst(tx, gy + 0.35, tz, 0x5be8ff, 10, 5.4);
        spawnBurst(tx, gy + 0.45, tz, 0xd8fbff, 4, 4.2);
        if (events) {
          events.emit(EVENTS.FROST_HIT || 'frost:hit', {
            x: tx,
            y: gy,
            z: tz,
            radius: rad,
            damage: dmg,
            slowDuration: sdur,
          });
        }
        continue;
      }

      frostT[i] = nextT;
      const x = sx + (tx - sx) * nextT;
      const y = sy + (ty - sy) * nextT + 4 * arc * nextT * (1 - nextT);
      const z = sz + (tz - sz) * nextT;

      frostSparkCd[i] -= step;
      if (frostSparkCd[i] <= 0) {
        frostSparkCd[i] = isMobile ? 0.11 : 0.06;
        spawnBurst(x, y, z, 0x5be8ff, 1, 1.5);
      }

      _pos.set(x, y, z);
      _euler.set(nextT * 7.5 + i, nextT * 10.5 + i * 2.1, nextT * 4.2);
      _quat.setFromEuler(_euler);
      const pulse = 1.0 + 0.15 * Math.sin(elapsed * 22 + i);
      _scale.set(pulse, pulse, pulse);
      _mat.compose(_pos, _quat, _scale);
      frostMesh.setMatrixAt(fCount, _mat);
      frostMesh.setColorAt(fCount, COLOR_WHITE);
      fCount++;
    }
    liveFrostOrbs = fCount;
    commitMesh(frostMesh, fCount);

    // --- 4. Update Meteors & Ground Target Rings ---
    let mCount = 0;
    let mtCount = 0;
    for (let i = 0; i < MAX_METEORS; i++) {
      const mst = meteorState[i];
      if (mst === METEOR_INACTIVE) continue;

      meteorAge[i] += step;
      const tx = meteorTx[i], ty = meteorTy[i], tz = meteorTz[i];
      const rad = meteorRadius[i];

      if (mst === METEOR_TELEGRAPH) {
        if (meteorAge[i] >= meteorDelay[i]) {
          meteorState[i] = METEOR_FALLING;
          meteorT[i] = 0;
        }
      } else {
        // METEOR_FALLING
        const nextT = meteorT[i] + step / meteorDur[i];
        if (nextT >= 1.0) {
          meteorState[i] = METEOR_INACTIVE;
          const dmg = meteorDmg[i];
          const gy = getGroundY(tx, tz);

          if (horde && typeof horde.damageArea === 'function') {
            horde.damageArea(tx, tz, rad, dmg, 9.5, api);
          }
          spawnSlashRing(tx, gy + 0.18, tz, rad * 1.15, 0xff5a14);
          spawnSlashRing(tx, gy + 0.22, tz, rad * 0.65, 0xffd23f);
          spawnBurst(tx, gy + 0.55, tz, 0xff5a14, 16, 9.2);
          spawnBurst(tx, gy + 0.65, tz, 0xffd23f, 8, 7.6);
          spawnBurst(tx, gy + 0.45, tz, 0x4a261e, 6, 6.4);
          if (events) {
            events.emit(EVENTS.METEOR_IMPACT || 'meteor:impact', {
              x: tx,
              y: gy,
              z: tz,
              radius: rad,
              damage: dmg,
            });
          }
          continue;
        }

        meteorT[i] = nextT;
        // Ease-in-quad acceleration so the meteor slams down like a rocket!
        const p = nextT * nextT * 0.35 + nextT * 0.65;
        const sx = meteorSx[i], sy = meteorSy[i], sz = meteorSz[i];
        const x = sx + (tx - sx) * p;
        const y = sy + (ty - sy) * p;
        const z = sz + (tz - sz) * p;

        meteorEmberCd[i] -= step;
        if (meteorEmberCd[i] <= 0) {
          meteorEmberCd[i] = isMobile ? 0.06 : 0.035;
          spawnBurst(x, y, z, 0xff7a1a, 2, 3.2);
        }

        _pos.set(x, y, z);
        orientAlongPosZ(tx - sx, ty - sy, tz - sz, _quat);
        const ms = 1.05 + nextT * 0.25;
        _scale.set(ms, ms, ms);
        _mat.compose(_pos, _quat, _scale);
        meteorMesh.setMatrixAt(mCount, _mat);
        meteorMesh.setColorAt(mCount, COLOR_WHITE);
        mCount++;
      }

      // Draw pulsing crimson-orange ground target ring during telegraph & descent
      const pulse = 0.5 + 0.5 * Math.sin(meteorAge[i] * 28 + i);
      const shrink = meteorState[i] === METEOR_FALLING ? 1.0 - meteorT[i] * 0.16 : 0.94 + pulse * 0.08;
      _pos.set(tx, ty, tz);
      _euler.set(0, meteorAge[i] * 3.8 + i, 0);
      _quat.setFromEuler(_euler);
      _scale.set(rad * shrink, 1, rad * shrink);
      _mat.compose(_pos, _quat, _scale);
      meteorTargetMesh.setMatrixAt(mtCount, _mat);

      _color.copy(COLOR_TELEGRAPH_A).lerp(COLOR_TELEGRAPH_B, pulse);
      meteorTargetMesh.setColorAt(mtCount, _color);
      mtCount++;
    }
    liveMeteors = mCount;
    commitMesh(meteorMesh, mCount);
    commitMesh(meteorTargetMesh, mtCount);

    // --- 5. Update Stair Oil-Trap Flame Waves ---
    let ftCount = 0;
    for (let i = 0; i < MAX_FLAME_WAVES; i++) {
      if (flameWaveActive[i] === 0) continue;

      flameWaveAge[i] += step;
      const t = flameWaveAge[i] / flameWaveDur[i];
      if (t >= 1.0) {
        flameWaveActive[i] = 0;
        continue;
      }

      const wx = flameWaveX[i];
      const wz = flameWaveZ[i];
      const width = flameWaveWidth[i];
      // Fast surge up (0..0.18), roaring sustain (0.18..0.68), smooth ember die-down (0.68..1.0)
      const env =
        t < 0.18
          ? t / 0.18
          : t < 0.68
            ? 1.0
            : Math.max(0.05, 1.0 - (t - 0.68) / 0.32);

      flameWaveSparkCd[i] -= step;
      if (flameWaveSparkCd[i] <= 0 && t < 0.78) {
        flameWaveSparkCd[i] = isMobile ? 0.14 : 0.08;
        const rx = wx + (Math.random() - 0.5) * width * 0.85;
        const rz = wz + (Math.random() - 0.5) * 1.1;
        spawnBurst(rx, getGroundY(rx, rz) + 0.6, rz, 0xff8a1a, 2, 4.2);
      }

      for (let k = 0; k < FLAME_TONGUES_PER_WAVE; k++) {
        const frac = (k / (FLAME_TONGUES_PER_WAVE - 1)) - 0.5; // -0.5 .. +0.5
        const tx = wx + frac * width * 0.92;
        const tz = wz + Math.sin(k * 2.1 + i) * 0.48;
        const ty = getGroundY(tx, tz) - 0.05;
        const dance = 0.82 + 0.36 * Math.sin(elapsed * 22 + k * 1.9 + i * 3.1);
        const hScale = env * dance * (1.15 - Math.abs(frac) * 0.35);
        const wScale = env * (0.95 + 0.18 * Math.cos(elapsed * 18 + k * 2.3));

        _pos.set(tx, ty, tz);
        _euler.set(
          Math.sin(elapsed * 16 + k) * 0.12,
          elapsed * 5.2 + k * 1.4,
          Math.cos(elapsed * 14 + k * 1.7) * 0.12
        );
        _quat.setFromEuler(_euler);
        _scale.set(wScale, Math.max(0.08, hScale), wScale);
        _mat.compose(_pos, _quat, _scale);
        flameWaveMesh.setMatrixAt(ftCount, _mat);
        flameWaveMesh.setColorAt(ftCount, COLOR_WHITE);
        ftCount++;
      }
    }
    liveFlameTongues = ftCount;
    commitMesh(flameWaveMesh, ftCount);

    // --- 6. Update 3D Chain Lightning (reusable LineSegments buffer) ---
    let segCount = 0;
    for (let i = 0; i < MAX_LIGHTNING_CHAINS; i++) {
      if (chainActive[i] === 0) continue;

      chainAge[i] += step;
      const t = chainAge[i] / chainDur[i];
      if (t >= 1.0) {
        chainActive[i] = 0;
        continue;
      }

      const ptCount = chainPtCount[i];
      const baseOffset = i * MAX_CHAIN_PTS;
      // Snappy crackle flicker as bolt decays over 0.22s
      const fade = (1 - t) * (0.78 + 0.22 * Math.sin(chainAge[i] * 95 + i));
      const stepPhase = Math.floor(chainAge[i] * 28); // micro-re-jagged every ~35ms
      _color.setHex(chainColor[i]);
      const crMain = Math.min(1, _color.r * 0.55 + 0.45) * fade;
      const cgMain = Math.min(1, _color.g * 0.55 + 0.45) * fade;
      const cbMain = Math.min(1, _color.b * 0.55 + 0.45) * fade;
      const crSub = _color.r * fade * 0.85;
      const cgSub = _color.g * fade * 0.85;
      const cbSub = _color.b * fade * 0.85;

      for (let h = 0; h < ptCount - 1; h++) {
        const ax = chainPtsX[baseOffset + h];
        const ay = chainPtsY[baseOffset + h];
        const az = chainPtsZ[baseOffset + h];
        const bx = chainPtsX[baseOffset + h + 1];
        const by = chainPtsY[baseOffset + h + 1];
        const bz = chainPtsZ[baseOffset + h + 1];

        const dx = bx - ax;
        const dy = by - ay;
        const dz = bz - az;
        const hLen = Math.hypot(dx, dz) || 1;
        // Perpendicular lateral vector in XZ plane for vivid jagged bolts
        const px = -dz / hLen;
        const pz = dx / hLen;

        for (let strand = 0; strand < LIGHTNING_STRANDS; strand++) {
          const isMain = strand === 0;
          const jitterAmp = isMain ? 0.42 : 0.62;
          const rC = isMain ? crMain : crSub;
          const gC = isMain ? cgMain : cgSub;
          const bC = isMain ? cbMain : cbSub;

          let prevX = ax;
          let prevY = ay;
          let prevZ = az;

          for (let s = 1; s <= LIGHTNING_SUBDIVS; s++) {
            const frac = s / LIGHTNING_SUBDIVS;
            let nx = ax + dx * frac;
            let ny = ay + dy * frac;
            let nz = az + dz * frac;

            if (s < LIGHTNING_SUBDIVS) {
              const sd = chainSeed[i] + h * 17.3 + strand * 31.1 + s * 5.7 + stepPhase * 3.1;
              const lat = hashJitter(sd) * jitterAmp;
              const vert = hashJitter(sd + 9.4) * 0.28 + 0.14;
              nx += px * lat;
              ny += vert;
              nz += pz * lat;
            }

            if (segCount < MAX_LIGHTNING_SEGS_TOTAL) {
              const vOff = segCount * 6;
              lightningPosArr[vOff] = prevX;
              lightningPosArr[vOff + 1] = prevY;
              lightningPosArr[vOff + 2] = prevZ;
              lightningPosArr[vOff + 3] = nx;
              lightningPosArr[vOff + 4] = ny;
              lightningPosArr[vOff + 5] = nz;

              lightningColArr[vOff] = rC;
              lightningColArr[vOff + 1] = gC;
              lightningColArr[vOff + 2] = bC;
              lightningColArr[vOff + 3] = rC;
              lightningColArr[vOff + 4] = gC;
              lightningColArr[vOff + 5] = bC;
              segCount++;
            }

            prevX = nx;
            prevY = ny;
            prevZ = nz;
          }
        }
      }
    }
    liveLightningSegs = segCount;
    lightningGeo.setDrawRange(0, segCount * 2);
    lightningMesh.visible = segCount > 0;
    if (segCount > 0) {
      lightningPosAttr.needsUpdate = true;
      lightningColAttr.needsUpdate = true;
    }

    // --- 7. Update Ground/Magnet Coins + Spend-Arc Coins (1 shared draw call) ---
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

        if (canMagnet && coinAge[i] >= 0.16) {
          const dx = kingX - coinX[i];
          const dz = kingZ - coinZ[i];
          if (dx * dx + dz * dz <= magnetRSq) {
            coinState[i] = COIN_MAGNET;
            coinPullTime[i] = 0;
            coinSparkCd[i] = 0.02;
          }
        }
      } else {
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

          // Shimmering golden sparkle trail while flying into King (globally rate-limited for 60fps)
          coinSparkCd[i] -= step;
          if (coinSparkCd[i] <= 0 && elapsed - lastMagnetSparkTime >= (isMobile ? 0.045 : 0.028)) {
            coinSparkCd[i] = isMobile ? 0.12 : 0.08;
            lastMagnetSparkTime = elapsed;
            spawnBurst(coinX[i], coinY[i], coinZ[i], 0xffc820, 1, 1.5);
          }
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

    for (let i = 0; i < MAX_SPEND_COINS; i++) {
      if (spendActive[i] === 0) continue;

      const nextT = spendT[i] + step / spendDur[i];
      if (nextT >= 1.0) {
        spendActive[i] = 0;
        spawnBurst(spendTx[i], spendTy[i] + 0.15, spendTz[i], 0xffc820, 2, 3.2);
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

    // --- 8. Update Slash & Shockwave Rings ---
    let rCount = 0;
    for (let i = 0; i < MAX_RINGS; i++) {
      if (ringActive[i] === 0) continue;

      ringAge[i] += step;
      const t = ringAge[i] / ringDur[i];
      if (t >= 1.0) {
        ringActive[i] = 0;
        continue;
      }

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

    // --- 9. Update 3D Burst Particles ---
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
    frostActive.fill(0);
    meteorState.fill(METEOR_INACTIVE);
    flameWaveActive.fill(0);
    chainActive.fill(0);

    arrowCursor = 0;
    boulderCursor = 0;
    coinCursor = 0;
    spendCursor = 0;
    ringCursor = 0;
    partCursor = 0;
    frostCursor = 0;
    meteorCursor = 0;
    flameWaveCursor = 0;
    chainCursor = 0;

    liveArrows = 0;
    liveBoulders = 0;
    liveCoins = 0;
    liveSpendCoins = 0;
    liveRings = 0;
    liveParticles = 0;
    liveFrostOrbs = 0;
    liveMeteors = 0;
    liveFlameTongues = 0;
    liveLightningSegs = 0;
    lastArrowEventTime = -1;
    lastMagnetSparkTime = -1;
    elapsed = 0;

    for (let i = 0; i < instancedMeshes.length; i++) {
      instancedMeshes[i].count = 0;
      instancedMeshes[i].visible = false;
    }
    lightningGeo.setDrawRange(0, 0);
    lightningMesh.visible = false;
  }

  function getStats() {
    return {
      isMobile,
      arrows: liveArrows,
      boulders: liveBoulders,
      frostOrbs: liveFrostOrbs,
      meteors: liveMeteors,
      flameTongues: liveFlameTongues,
      lightningSegments: liveLightningSegs,
      coins: liveCoins,
      spendCoins: liveSpendCoins,
      rings: liveRings,
      particles: liveParticles,
      drawCalls: instancedMeshes.length + 1,
      maxMobileTris:
        MAX_ARROWS * 6 +
        MAX_BOULDERS * 20 +
        (MAX_COINS + MAX_SPEND_COINS) * 12 +
        MAX_RINGS * 20 +
        MAX_PARTICLES_MOBILE * 4 +
        MAX_FROST_ORBS * 20 +
        MAX_METEORS * (28 + 24) +
        MAX_FLAME_TONGUES * 8,
    };
  }

  function dispose() {
    reset();
    if (group.parent) {
      group.parent.remove(group);
    }
    for (let i = 0; i < instancedMeshes.length; i++) {
      const m = instancedMeshes[i];
      if (m.geometry) m.geometry.dispose();
      if (m.material) m.material.dispose();
      if (typeof m.dispose === 'function') m.dispose();
    }
    lightningGeo.dispose();
    lightningMat.dispose();
  }

  return api;
}
