// Bridge Rush — Ultra-Light Mobile-First InstancedMesh Projectile Pool
// Owns low-poly bullets/tracers, fireballs/flames, neon plasma lances, and 3D rockets (100% MeshBasicMaterial).
import * as THREE from '../../vendor/three.module.min.js';

const MAX_PROJECTILES_DESKTOP = 350;
const MAX_PROJECTILES_MOBILE = 180;
const DESPAWN_Z_MIN = -118;
const DESPAWN_Z_MAX = 20;
const DESPAWN_X_MAX = 16;

function detectMobilePerf() {
  if (typeof window === 'undefined') return false;
  if (window.__BR_PERF__ && typeof window.__BR_PERF__.isMobile === 'boolean') {
    return window.__BR_PERF__.isMobile;
  }
  try {
    const params = new URLSearchParams(window.location?.search || '');
    const q = (params.get('quality') || '').toLowerCase();
    if (q === 'mobile') return true;
    if (q === 'desktop') return false;
  } catch {
    // Ignore URL parse errors in restricted environments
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

const GIANT_SCALE_MULT = 2.4;
const GIANT_RADIUS_MULT = 2.15;
const GIANT_DAMAGE_MULT = 1.5;
const GIANT_AOE_MULT = 1.35;

const TYPE_BULLET = 'bullet';
const TYPE_FLAME = 'flame';
const TYPE_PLASMA = 'plasma';
const TYPE_ROCKET = 'rocket';

const DEFAULT_COLORS = {
  [TYPE_BULLET]: 0xf5a623,
  [TYPE_FLAME]: 0xff5a1f,
  [TYPE_PLASMA]: 0x18c8e8,
  [TYPE_ROCKET]: 0xe06024,
};

const DEFAULT_SPEEDS = {
  [TYPE_BULLET]: 74,
  [TYPE_FLAME]: 42,
  [TYPE_PLASMA]: 105,
  [TYPE_ROCKET]: 54,
};

const DEFAULT_LIFE = {
  [TYPE_BULLET]: 2.4,
  [TYPE_FLAME]: 0.95,
  [TYPE_PLASMA]: 1.8,
  [TYPE_ROCKET]: 3.2,
};

const DEFAULT_RADIUS = {
  [TYPE_BULLET]: 0.24,
  [TYPE_FLAME]: 0.52,
  [TYPE_PLASMA]: 0.30,
  [TYPE_ROCKET]: 0.42,
};

const DEFAULT_PIERCE = {
  [TYPE_BULLET]: 1,
  [TYPE_FLAME]: 2,
  [TYPE_PLASMA]: 4,
  [TYPE_ROCKET]: 1,
};

const DEFAULT_AOE = {
  [TYPE_BULLET]: 0,
  [TYPE_FLAME]: 1.3,
  [TYPE_PLASMA]: 0,
  [TYPE_ROCKET]: 3.2,
};

const FORWARD_NEG_Z = new THREE.Vector3(0, 0, -1);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const COLOR_WHITE = new THREE.Color(0xffffff);
const COLOR_CORE_TINT = new THREE.Color(0xf0f6ff);
const COLOR_CYAN = new THREE.Color(0x18c8e8);
const COLOR_GOLD_HOT = new THREE.Color(0xf5a623);
const COLOR_LIME_DRIVE = new THREE.Color(0xa6db24);
const COLOR_FLAME_START = new THREE.Color(0xffd26a);
const COLOR_FLAME_MID = new THREE.Color(0xff5a1f);
const COLOR_FLAME_END = new THREE.Color(0xb81a14);
const COLOR_EXHAUST_HOT = new THREE.Color(0xffd470);
const COLOR_EXHAUST_ORANGE = new THREE.Color(0xff5a1f);
const COLOR_SMOKE_WARM = new THREE.Color(0x7c6a5c);
const COLOR_SMOKE_LIGHT = new THREE.Color(0xb89676);

function normalizeType(desc) {
  const raw = (desc && (desc.type || desc.kind || desc.weaponId)) || '';
  const key = String(raw).toLowerCase();

  if (
    key === 'rocket' ||
    key === 'rocket_launcher' ||
    key === 'missile' ||
    key === 'shell' ||
    key === 'tank' ||
    key === 'mini_tank'
  ) {
    return TYPE_ROCKET;
  }
  if (
    key === 'plasma' ||
    key === 'plasma_laser' ||
    key === 'laser' ||
    key === 'beam' ||
    key === 'railgun'
  ) {
    return TYPE_PLASMA;
  }
  if (
    key === 'flame' ||
    key === 'flamethrower' ||
    key === 'fire' ||
    key === 'fireball'
  ) {
    return TYPE_FLAME;
  }
  if (
    key === 'bullet' ||
    key === 'tracer' ||
    key === 'pistol' ||
    key === 'smg' ||
    key === 'shotgun' ||
    key === 'gold_minigun' ||
    key === 'minigun' ||
    key === 'drone' ||
    key === 'battle_drone'
  ) {
    return TYPE_BULLET;
  }

  // Fallback inference from weaponId if desc.type was custom/empty
  if (desc && desc.weaponId) {
    const wid = String(desc.weaponId).toLowerCase();
    if (wid.includes('rocket') || wid.includes('tank')) return TYPE_ROCKET;
    if (wid.includes('plasma') || wid.includes('laser')) return TYPE_PLASMA;
    if (wid.includes('flame') || wid.includes('fire')) return TYPE_FLAME;
  }

  if (desc) {
    if (Number(desc.aoe) >= 2.2) return TYPE_ROCKET;
    if (Number(desc.pierce) >= 3) return TYPE_PLASMA;
    if (Number(desc.aoe) > 0) return TYPE_FLAME;
  }

  return TYPE_BULLET;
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
    if (Number.isFinite(parsed)) {
      return parsed & 0xffffff;
    }
  }
  return fallback;
}

/**
 * Builds an exact zero-degenerate-triangle bipyramid (pointed front nose at zFront,
 * polygonal ring of `sides` vertices at zMid, tapered tail at zBack) with outward CCW normals.
 * Triangle count = sides * 2 (e.g. 6 sides -> 12 tris, 4 sides -> 8 tris).
 */
function createBiPyramidGeometry(sides, radius, zFront, zMid, zBack) {
  const verts = new Float32Array(sides * 2 * 9);
  let ptr = 0;
  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    verts[ptr++] = ax; verts[ptr++] = ay; verts[ptr++] = az;
    verts[ptr++] = bx; verts[ptr++] = by; verts[ptr++] = bz;
    verts[ptr++] = cx; verts[ptr++] = cy; verts[ptr++] = cz;
  };

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = Math.cos(a0) * radius;
    const y0 = Math.sin(a0) * radius;
    const x1 = Math.cos(a1) * radius;
    const y1 = Math.sin(a1) * radius;

    // Front cone: (A, F, B) -> outward + forward normal
    pushTri(x0, y0, zMid, 0, 0, zFront, x1, y1, zMid);
    // Back cone: (A, B, K) -> outward + backward normal
    pushTri(x0, y0, zMid, x1, y1, zMid, 0, 0, zBack);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an ultra-light 12-triangle sculpted 3D rocket (pointed warhead + fuselage + 4 swept delta fins)
 * with baked vertex-color contrast so MeshBasicMaterial stays rich and 3D at 0 lighting cost.
 */
function createRocketBodyGeometry() {
  const sides = 4;
  const r = 0.20;
  const zFront = -0.84;
  const zMid = -0.22;
  const zBack = 0.62;

  // 4 nosecone tris + 4 fuselage tris + 4 swept delta tail fins = 12 tris total
  const triCount = 12;
  const verts = new Float32Array(triCount * 9);
  const colors = new Float32Array(triCount * 9);
  let vPtr = 0;
  let cPtr = 0;

  const pushTri = (
    ax, ay, az, ar, ag, ab,
    bx, by, bz, br, bg, bb,
    cx, cy, cz, cr, cg, cb
  ) => {
    verts[vPtr++] = ax; verts[vPtr++] = ay; verts[vPtr++] = az;
    verts[vPtr++] = bx; verts[vPtr++] = by; verts[vPtr++] = bz;
    verts[vPtr++] = cx; verts[vPtr++] = cy; verts[vPtr++] = cz;
    colors[cPtr++] = ar; colors[cPtr++] = ag; colors[cPtr++] = ab;
    colors[cPtr++] = br; colors[cPtr++] = bg; colors[cPtr++] = bb;
    colors[cPtr++] = cr; colors[cPtr++] = cg; colors[cPtr++] = cb;
  };

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2 + Math.PI / 4;
    const a1 = ((i + 1) / sides) * Math.PI * 2 + Math.PI / 4;
    const x0 = Math.cos(a0) * r;
    const y0 = Math.sin(a0) * r;
    const x1 = Math.cos(a1) * r;
    const y1 = Math.sin(a1) * r;

    // Subtle baked top-to-bottom shading so 4-sided fuselage reads crisp without PBR lights
    const shade = 0.72 + 0.24 * Math.max(-1, Math.min(1, (y0 + y1) / (2 * r)));

    // Warhead nosecone (brighter tip)
    pushTri(
      x0, y0, zMid, shade, shade * 0.96, shade * 0.92,
      0, 0, zFront, 1.0, 0.98, 0.92,
      x1, y1, zMid, shade, shade * 0.96, shade * 0.92
    );
    // Tapered body to nozzle (darker aft taper)
    const aft = shade * 0.78;
    pushTri(
      x0, y0, zMid, shade, shade * 0.94, shade * 0.90,
      x1, y1, zMid, shade, shade * 0.94, shade * 0.90,
      0, 0, zBack, aft * 0.75, aft * 0.72, aft * 0.72
    );
  }

  // 4 swept delta tail fins (dark gunmetal contrast, DoubleSide)
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    pushTri(
      cosA * 0.14, sinA * 0.14, 0.04, 0.34, 0.36, 0.42,
      cosA * 0.06, sinA * 0.06, 0.54, 0.28, 0.30, 0.36,
      cosA * 0.40, sinA * 0.40, 0.62, 0.46, 0.48, 0.54
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Slim 8-triangle aerodynamic bullet tracer halo (<= 12 tris):
 * pointed head at -Z, diamond collar around core, long vanishing needle tail toward +Z.
 */
function createBulletTracerGeometry() {
  return createBiPyramidGeometry(4, 0.132, -0.72, -0.24, 1.62);
}

/**
 * Sleek 8-triangle neon plasma lance sheath (<= 12 tris) pointed toward -Z.
 */
function createPlasmaHaloGeometry() {
  return createBiPyramidGeometry(4, 0.215, -1.84, -0.32, 1.86);
}

/**
 * Lightweight 8-triangle rocket smoke wake trailing behind the nozzle toward +Z.
 */
function createRocketSmokeGeometry() {
  return createBiPyramidGeometry(4, 0.27, 0.66, 1.56, 2.92);
}

function createInstancedLayer(geometry, material, maxCount, name) {
  const mesh = new THREE.InstancedMesh(geometry, material, maxCount);
  mesh.name = name;
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;

  // Pre-allocate instanceColor on frame 0 so Three.js compiles USE_INSTANCING_COLOR immediately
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

export function createProjectiles({ scene, state } = {}) {
  const isMobile = detectMobilePerf();
  const maxPool = isMobile ? MAX_PROJECTILES_MOBILE : MAX_PROJECTILES_DESKTOP;

  const group = new THREE.Group();
  group.name = 'ProjectilesGroup';
  if (scene) {
    scene.add(group);
  }

  // --- 1. Standard Kinetic Bullets / Tracers (12 tris core + 8 tris halo = 20 tris total) ---
  const bulletCoreGeo = createBiPyramidGeometry(6, 0.062, -0.56, -0.18, 0.46);
  const bulletCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: true,
  });
  const bulletCoreMesh = createInstancedLayer(
    bulletCoreGeo,
    bulletCoreMat,
    maxPool,
    'Projectiles_BulletCore'
  );

  const bulletTracerGeo = createBulletTracerGeometry();
  const bulletTracerMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.55,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.BackSide,
    toneMapped: true,
  });
  const bulletTracerMesh = createInstancedLayer(
    bulletTracerGeo,
    bulletTracerMat,
    maxPool,
    'Projectiles_BulletTracer'
  );

  // --- 2. Grounded Fiery Fireballs / Flame Blooms (12 tris core + 8 tris aura = 20 tris total) ---
  const flameCoreGeo = createBiPyramidGeometry(6, 0.28, -0.30, 0.0, 0.30);
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: true,
  });
  const flameCoreMesh = createInstancedLayer(
    flameCoreGeo,
    flameCoreMat,
    maxPool,
    'Projectiles_FlameCore'
  );

  const flameAuraGeo = new THREE.OctahedronGeometry(0.47, 0);
  const flameAuraMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.52,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.BackSide,
    toneMapped: true,
  });
  const flameAuraMesh = createInstancedLayer(
    flameAuraGeo,
    flameAuraMat,
    maxPool,
    'Projectiles_FlameAura'
  );

  // --- 3. Razor-Sharp Neon Plasma Lances (8 tris core + 8 tris sheath = 16 tris total) ---
  const plasmaCoreGeo = createBiPyramidGeometry(4, 0.082, -1.44, 0.0, 1.44);
  const plasmaCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: true,
  });
  const plasmaCoreMesh = createInstancedLayer(
    plasmaCoreGeo,
    plasmaCoreMat,
    maxPool,
    'Projectiles_PlasmaCore'
  );

  const plasmaHaloGeo = createPlasmaHaloGeometry();
  const plasmaHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.55,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.BackSide,
    toneMapped: true,
  });
  const plasmaHaloMesh = createInstancedLayer(
    plasmaHaloGeo,
    plasmaHaloMat,
    maxPool,
    'Projectiles_PlasmaHalo'
  );

  // --- 4. Sculpted 3D Rockets (12 tris body + 4 tris jet + 8 tris smoke = 24 tris total) ---
  const rocketBodyGeo = createRocketBodyGeometry();
  rocketBodyGeo.scale(1.12, 1.12, 1.12);
  const rocketBodyMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: THREE.DoubleSide,
    toneMapped: true,
  });
  const rocketBodyMesh = createInstancedLayer(
    rocketBodyGeo,
    rocketBodyMat,
    maxPool,
    'Projectiles_RocketBody'
  );

  const rocketExhaustGeo = new THREE.ConeGeometry(0.18, 1.35, 4, 1, true);
  // Cone tip is +Y; rotateX(+PI/2) puts tip at +Z (trailing behind nozzle) and open base at nozzle
  rocketExhaustGeo.rotateX(Math.PI / 2);
  rocketExhaustGeo.translate(0, 0, 1.24);
  const rocketExhaustMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
    blending: THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: true,
  });
  const rocketExhaustMesh = createInstancedLayer(
    rocketExhaustGeo,
    rocketExhaustMat,
    maxPool,
    'Projectiles_RocketExhaust'
  );
  rocketExhaustMesh.renderOrder = 2;

  const rocketSmokeGeo = createRocketSmokeGeometry();
  const rocketSmokeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.36,
    blending: THREE.NormalBlending,
    depthWrite: false,
    toneMapped: true,
  });
  const rocketSmokeMesh = createInstancedLayer(
    rocketSmokeGeo,
    rocketSmokeMat,
    maxPool,
    'Projectiles_RocketSmoke'
  );
  rocketSmokeMesh.renderOrder = 1;

  const allMeshes = [
    bulletCoreMesh,
    bulletTracerMesh,
    flameCoreMesh,
    flameAuraMesh,
    plasmaCoreMesh,
    plasmaHaloMesh,
    rocketBodyMesh,
    rocketExhaustMesh,
    rocketSmokeMesh,
  ];
  for (let i = 0; i < allMeshes.length; i++) {
    group.add(allMeshes[i]);
  }

  // --- Pre-allocated Projectile Pool (zero runtime allocations) ---
  const pool = new Array(maxPool);
  const freeStack = new Array(maxPool);
  const activeList = [];
  // Reusable snapshot returned by getActive() so callers can safely call deactivate(p) mid-loop
  const viewList = [];
  let viewDirty = false;
  // Carries un-dealt damage if a still-in-combat shot is ever evicted under mobile pool saturation
  let overflowDamageBank = 0;
  let spawnSeq = 0;

  for (let i = 0; i < maxPool; i++) {
    const proj = {
      id: i,
      active: false,
      x: 0,
      y: 1.0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: -72,
      damage: 10,
      radius: 0.24,
      pierce: 1,
      aoe: 0,
      color: DEFAULT_COLORS[TYPE_BULLET],
      type: TYPE_BULLET,
      weaponId: 'pistol',
      hitIds: new Set(),
      life: 0,
      maxLife: 2.4,
      age: 0,
      scale: 1,
      giant: false,
      knockback: 0.55,
      // internal fields
      _baseDamage: 10,
      _baseRadius: 0.24,
      _baseScale: 1,
      _baseAoe: 0,
      _haloColorHex: DEFAULT_COLORS[TYPE_BULLET],
      _spawnSeq: 0,
      _activeIdx: -1,
    };
    pool[i] = proj;
    freeStack[maxPool - 1 - i] = proj;
  }

  // Pre-allocated scratch math objects (zero per-frame GC)
  const _pos = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _scale = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _rollQuat = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _mat = new THREE.Matrix4();
  const _colorA = new THREE.Color();
  const _colorB = new THREE.Color();

  function boostSaturatedHalo(hex, outColor) {
    // Operate directly on sRGB channels so Three.js r170 linear ColorManagement never shifts hues
    const r = (hex >> 16) & 0xff;
    const g = (hex >> 8) & 0xff;
    const b = hex & 0xff;

    if (b >= 200 && g >= 180 && r <= 120) {
      // Bright pastel cyan/aqua (pistol/smg) -> crisp deep cyan #18C8E8
      outColor.setHex(0x18c8e8);
    } else if (r >= 220 && g >= 150 && b <= 100) {
      // Bright yellow/gold (minigun/shotgun/rocket) -> rich warm gold #F5A623
      outColor.setHex(0xf5a623);
    } else if (r >= 220 && g >= 60 && g < 150 && b <= 80) {
      // Fiery orange-red (flamethrower) -> deep orange-red #FF5A1F
      outColor.setHex(0xff5a1f);
    } else if (r >= 210 && b >= 140 && g <= 110) {
      // Hot magenta (plasma/drone) -> deep neon magenta #E02892
      outColor.setHex(0xe02892);
    } else {
      // Any other custom color: modestly deepen to avoid white washout
      outColor.setHex(hex).multiplyScalar(0.82);
    }
    return outColor;
  }

  function applyGiantBuff(p, alreadyHasDamageBonus) {
    if (p.giant) return;
    p.giant = true;
    p.scale = p._baseScale * GIANT_SCALE_MULT;
    p.radius = p._baseRadius * GIANT_RADIUS_MULT;
    if (!alreadyHasDamageBonus) {
      p.damage = p._baseDamage * GIANT_DAMAGE_MULT;
    }
    if (p._baseAoe > 0) {
      p.aoe = p._baseAoe * GIANT_AOE_MULT;
    }
  }

  function removeFromActive(p) {
    const idx = p._activeIdx;
    if (idx < 0 || idx >= activeList.length) return;
    const lastIdx = activeList.length - 1;
    if (idx !== lastIdx) {
      const moved = activeList[lastIdx];
      activeList[idx] = moved;
      moved._activeIdx = idx;
    }
    activeList.pop();
    p._activeIdx = -1;
    p.active = false;
    p.life = 0;
    freeStack.push(p);
    viewDirty = true;
  }

  function acquireSlot() {
    if (freeStack.length > 0) {
      return freeStack.pop();
    }
    // Pool saturated: prefer recycling farthest bullet past active combat (z < -42),
    // else true oldest active slot (highest age, breaking ties by lowest monotonic _spawnSeq).
    let victim = activeList[0];
    let farVictim = null;
    for (let i = 0; i < activeList.length; i++) {
      const c = activeList[i];
      if (c.z < -42) {
        if (!farVictim || c.z < farVictim.z) {
          farVictim = c;
        }
      }
      if (c.age > victim.age || (c.age === victim.age && c._spawnSeq < victim._spawnSeq)) {
        victim = c;
      }
    }
    const chosen = farVictim || victim;
    // Preserve total DPS if a fresh un-hit combat-zone shot had to be evicted early on mobile
    if (!farVictim && chosen.hitIds.size === 0 && chosen.damage > 0) {
      overflowDamageBank = Math.min(overflowDamageBank + chosen.damage, chosen.damage * 40);
    }
    removeFromActive(chosen);
    return freeStack.pop();
  }

  function spawn(desc = {}) {
    const p = acquireSlot();
    const type = normalizeType(desc);
    const baseScale =
      Number.isFinite(desc.scale) && desc.scale > 0
        ? desc.scale
        : Number.isFinite(desc.bulletScale) && desc.bulletScale > 0
          ? desc.bulletScale
          : 1.0;

    const defaultSpeed = DEFAULT_SPEEDS[type];
    const vz = Number.isFinite(desc.vz)
      ? desc.vz
      : Number.isFinite(desc.speed)
        ? -Math.abs(desc.speed)
        : -defaultSpeed;
    const vx = Number.isFinite(desc.vx) ? desc.vx : 0;
    const vy = Number.isFinite(desc.vy) ? desc.vy : 0;

    let baseDamage = Number.isFinite(desc.damage) ? desc.damage : 10;
    if (overflowDamageBank > 0 && baseDamage > 0) {
      const bonus = Math.min(overflowDamageBank, baseDamage * 2);
      baseDamage += bonus;
      overflowDamageBank -= bonus;
    }
    const baseRadius =
      Number.isFinite(desc.radius) && desc.radius > 0
        ? desc.radius
        : DEFAULT_RADIUS[type] * Math.max(0.7, Math.min(1.85, baseScale));
    const baseAoe = Number.isFinite(desc.aoe) ? desc.aoe : DEFAULT_AOE[type];
    const pierce = Number.isFinite(desc.pierce) ? desc.pierce : DEFAULT_PIERCE[type];
    const life =
      Number.isFinite(desc.life) && desc.life > 0
        ? desc.life
        : Number.isFinite(desc.maxLife) && desc.maxLife > 0
          ? desc.maxLife
          : DEFAULT_LIFE[type];

    p.active = true;
    p.x = Number.isFinite(desc.x) ? desc.x : state && Number.isFinite(state.squadX) ? state.squadX : 0;
    p.y = Number.isFinite(desc.y) ? desc.y : 1.05;
    p.z = Number.isFinite(desc.z) ? desc.z : -0.7;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.damage = baseDamage;
    p.radius = baseRadius;
    p.pierce = pierce;
    p.aoe = baseAoe;
    p.color = normalizeColorHex(desc.color, DEFAULT_COLORS[type]);
    p._haloColorHex = boostSaturatedHalo(p.color, _colorA).getHex();
    p.type = type;
    p.weaponId = desc.weaponId || (state && state.weaponId) || type;
    p.hitIds.clear();
    p.life = life;
    p.maxLife = life;
    p.age = 0;
    p.scale = baseScale;
    p.giant = false;
    p.knockback = Number.isFinite(desc.knockback)
      ? desc.knockback
      : type === TYPE_ROCKET
        ? 2.2
        : type === TYPE_PLASMA
          ? 0.9
          : 0.55;

    p._baseDamage = baseDamage;
    p._baseRadius = baseRadius;
    p._baseScale = baseScale;
    p._baseAoe = baseAoe;
    p._spawnSeq = ++spawnSeq;

    const isGiantActive = Boolean((state && state.giantBulletsTimer > 0) || desc.giant);
    if (isGiantActive) {
      applyGiantBuff(p, Boolean(desc.giantBonusApplied));
    }

    p._activeIdx = activeList.length;
    activeList.push(p);
    viewDirty = true;
    return p;
  }

  function deactivate(p) {
    if (!p || !p.active || p._activeIdx < 0) return;
    removeFromActive(p);
  }

  function getActive() {
    if (viewDirty) {
      const len = activeList.length;
      viewList.length = len;
      for (let i = 0; i < len; i++) {
        viewList[i] = activeList[i];
      }
      viewDirty = false;
    }
    return viewList;
  }

  function orientAlongVelocity(vx, vy, vz, outQuat) {
    const lenSq = vx * vx + vy * vy + vz * vz;
    if (lenSq < 1e-8) {
      outQuat.identity();
      return;
    }
    const invLen = 1 / Math.sqrt(lenSq);
    _dir.set(vx * invLen, vy * invLen, vz * invLen);
    // Avoid degenerate antiparallel vector (+Z vs -Z)
    if (_dir.z > 0.9999) {
      outQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.PI);
    } else {
      outQuat.setFromUnitVectors(FORWARD_NEG_Z, _dir);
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

  function update(dt) {
    const step = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    const giantActive = Boolean(state && state.giantBulletsTimer > 0);
    const driveLevel = state && Number.isFinite(state.driveLevel) ? state.driveLevel : 0;
    const frenzyActive = Boolean(state && state.frenzyTimer > 0);
    const overdrive = frenzyActive ? 2 : driveLevel;
    const driveLengthBoost = overdrive >= 2 ? 1.24 : overdrive === 1 ? 1.12 : 1.0;

    let bulletCount = 0;
    let flameCount = 0;
    let plasmaCount = 0;
    let rocketCount = 0;

    for (let i = activeList.length - 1; i >= 0; i--) {
      const p = activeList[i];
      if (!p.active) {
        removeFromActive(p);
        continue;
      }

      p.x += p.vx * step;
      p.y += p.vy * step;
      p.z += p.vz * step;
      p.age += step;
      p.life -= step;

      if (
        p.life <= 0 ||
        p.z < DESPAWN_Z_MIN ||
        p.z > DESPAWN_Z_MAX ||
        Math.abs(p.x) > DESPAWN_X_MAX
      ) {
        removeFromActive(p);
        continue;
      }

      if (giantActive && !p.giant) {
        applyGiantBuff(p, false);
      }

      // Snappy explosive muzzle pop-in right out of the barrel
      const popIn = p.age < 0.045 ? 0.62 + (p.age / 0.045) * 0.38 : 1.0;
      const s = p.scale * popIn;
      _pos.set(p.x, p.y, p.z);

      if (p.type === TYPE_BULLET) {
        orientAlongVelocity(p.vx, p.vy, p.vz, _quat);
        const speedStretch =
          Math.min(1.65, Math.max(0.95, Math.abs(p.vz) / 60)) * driveLengthBoost;

        // Crisp tinted bright core bolt (never blown-out blinding white)
        _scale.set(s * 0.94, s * 0.94, s * speedStretch);
        _mat.compose(_pos, _quat, _scale);
        bulletCoreMesh.setMatrixAt(bulletCount, _mat);

        _colorA.setHex(p._haloColorHex);
        if (p.giant) {
          _colorA.lerp(COLOR_GOLD_HOT, 0.45);
        } else if (overdrive >= 2 && (p.id & 3) === 0) {
          _colorA.lerp(COLOR_LIME_DRIVE, 0.22);
        }
        _colorB.copy(_colorA).lerp(COLOR_CORE_TINT, 0.38);
        bulletCoreMesh.setColorAt(bulletCount, _colorB);

        // Slim saturated tracer halo sheath & razor tail (~30% slimmer, 0.55 opacity)
        const haloPulse = 1.0 + 0.05 * Math.sin(p.age * 42 + p.id);
        _scale.set(s * 1.02 * haloPulse, s * 1.02 * haloPulse, s * speedStretch * 1.06);
        _mat.compose(_pos, _quat, _scale);
        bulletTracerMesh.setMatrixAt(bulletCount, _mat);
        bulletTracerMesh.setColorAt(bulletCount, _colorA);

        bulletCount++;
      } else if (p.type === TYPE_FLAME) {
        const t = Math.min(1, Math.max(0, p.age / (p.maxLife || 1)));
        // Controlled fiery bloom expansion with subtle upward thermal billow
        const grow = 0.60 + t * 1.15;
        const fade = t > 0.75 ? Math.max(0.16, 1 - (t - 0.75) / 0.25) : 1.0;
        const driveBoost = overdrive >= 1 ? 1.08 : 1.0;
        const fs = s * grow * fade * driveBoost;
        const flicker = 1.0 + 0.14 * Math.sin(p.age * 36 + p.id * 2.3);

        _pos.y = p.y + Math.min(0.38, p.age * 0.45);
        _euler.set(
          p.age * 8.5 + p.id * 1.3,
          p.age * 10.6 + p.id * 2.1,
          p.age * 6.4 + p.id * 0.7
        );
        _quat.setFromEuler(_euler);
        _scale.set(fs * flicker, fs * 0.92, fs * (2.0 - flicker * 0.85));
        _mat.compose(_pos, _quat, _scale);
        flameCoreMesh.setMatrixAt(flameCount, _mat);

        // Warm amber-gold -> rich orange-red #FF5A1F -> deep crimson ember
        if (t < 0.30) {
          _colorA.copy(COLOR_FLAME_START).lerp(COLOR_FLAME_MID, t / 0.30);
        } else {
          _colorA.copy(COLOR_FLAME_MID).lerp(COLOR_FLAME_END, (t - 0.30) / 0.70);
        }
        flameCoreMesh.setColorAt(flameCount, _colorA);

        // Outer fiery aura
        const auraScale = fs * (1.24 + 0.14 * Math.sin(p.age * 30 + p.id));
        _scale.set(auraScale, auraScale * 0.94, auraScale);
        _mat.compose(_pos, _quat, _scale);
        flameAuraMesh.setMatrixAt(flameCount, _mat);

        _colorB.setHex(p._haloColorHex).lerp(COLOR_FLAME_END, t * 0.75);
        flameAuraMesh.setColorAt(flameCount, _colorB);

        flameCount++;
      } else if (p.type === TYPE_PLASMA) {
        orientAlongVelocity(p.vx, p.vy, p.vz, _quat);
        const pulse = 1.0 + 0.14 * Math.sin(p.age * 52 + p.id * 1.9);
        const lanceThick = overdrive >= 1 ? 1.08 : 1.0;

        // Surgical cyan piercing lance core (never hides boss behind glare)
        _scale.set(s * pulse * lanceThick, s * pulse * lanceThick, s * 1.05 * driveLengthBoost);
        _mat.compose(_pos, _quat, _scale);
        plasmaCoreMesh.setMatrixAt(plasmaCount, _mat);

        _colorA.copy(COLOR_CYAN).lerp(COLOR_CORE_TINT, 0.40);
        plasmaCoreMesh.setColorAt(plasmaCount, _colorA);

        // Slim neon plasma sheath (0.55 opacity, deep cyan/magenta)
        _scale.set(
          s * pulse * 1.12 * lanceThick,
          s * pulse * 1.12 * lanceThick,
          s * 1.10 * driveLengthBoost
        );
        _mat.compose(_pos, _quat, _scale);
        plasmaHaloMesh.setMatrixAt(plasmaCount, _mat);

        _colorB.setHex(p._haloColorHex).lerp(COLOR_CYAN, 0.28);
        plasmaHaloMesh.setColorAt(plasmaCount, _colorB);

        plasmaCount++;
      } else {
        // TYPE_ROCKET
        orientAlongVelocity(p.vx, p.vy, p.vz, _quat);
        _rollQuat.setFromAxisAngle(AXIS_Z, p.age * 8.5 + p.id * 1.1);
        _quat.multiply(_rollQuat);

        _scale.set(s, s, s);
        _mat.compose(_pos, _quat, _scale);
        rocketBodyMesh.setMatrixAt(rocketCount, _mat);

        _colorA.setHex(p._haloColorHex);
        rocketBodyMesh.setColorAt(rocketCount, _colorA);

        // Crisp flickering orange-gold fire exhaust jet
        const flicker = 0.85 + 0.50 * Math.abs(Math.sin(p.age * 58 + p.id * 3.1));
        const jetDrive = overdrive >= 1 ? 1.16 : 1.0;
        _scale.set(
          s * (0.94 + 0.18 * flicker),
          s * (0.94 + 0.18 * flicker),
          s * flicker * jetDrive
        );
        _mat.compose(_pos, _quat, _scale);
        rocketExhaustMesh.setMatrixAt(rocketCount, _mat);

        _colorB.copy(COLOR_EXHAUST_ORANGE).lerp(COLOR_EXHAUST_HOT, Math.min(0.65, flicker * 0.45));
        rocketExhaustMesh.setColorAt(rocketCount, _colorB);

        // Restrained warm backlit smoke wake trailing behind fire jet
        const smokePulse = 0.92 + 0.20 * Math.sin(p.age * 26 + p.id * 1.7);
        const smokeStretch = (0.92 + Math.min(0.38, p.age * 2.0)) * jetDrive;
        _scale.set(s * smokePulse, s * smokePulse, s * smokeStretch);
        _mat.compose(_pos, _quat, _scale);
        rocketSmokeMesh.setMatrixAt(rocketCount, _mat);

        _colorA
          .copy(COLOR_SMOKE_WARM)
          .lerp(COLOR_SMOKE_LIGHT, 0.28 + 0.25 * Math.abs(Math.cos(p.age * 30 + p.id)));
        rocketSmokeMesh.setColorAt(rocketCount, _colorA);

        rocketCount++;
      }
    }

    commitMesh(bulletCoreMesh, bulletCount);
    commitMesh(bulletTracerMesh, bulletCount);
    commitMesh(flameCoreMesh, flameCount);
    commitMesh(flameAuraMesh, flameCount);
    commitMesh(plasmaCoreMesh, plasmaCount);
    commitMesh(plasmaHaloMesh, plasmaCount);
    commitMesh(rocketBodyMesh, rocketCount);
    commitMesh(rocketExhaustMesh, rocketCount);
    commitMesh(rocketSmokeMesh, rocketCount);
  }

  function reset() {
    while (activeList.length > 0) {
      const p = activeList.pop();
      p.active = false;
      p.life = 0;
      p.hitIds.clear();
      p._activeIdx = -1;
      freeStack.push(p);
    }
    viewList.length = 0;
    viewDirty = false;
    overflowDamageBank = 0;
    spawnSeq = 0;

    for (let i = 0; i < allMeshes.length; i++) {
      allMeshes[i].count = 0;
      allMeshes[i].visible = false;
    }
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

  return {
    spawn,
    update,
    getActive,
    deactivate,
    reset,
    getCount: () => activeList.length,
    maxPool,
    isMobile,
    group,
    dispose,
  };
}
