import * as THREE from '../../vendor/three.module.min.js';

/**
 * Isometric 3D Citadel Arena for "Война за трон" (Throne Rush).
 *
 * World Coordinate Contract:
 *  - Upper Courtyard Plateau : x in [-13.5, 13.5], z in [-14.0, 1.0], y = 2.0
 *    (plus two fortified bastion shelves under (-6.2, 0.2) & (6.2, 0.2) pads)
 *  - Central Stone Staircase : x in [-3.2, 3.2], z in [1.0, 6.2], y: 2.0 -> 0.0 (8 steps)
 *  - Lower Valley            : x in [-22, 22], z in [6.2, 32], y = 0.0
 *  - Outpost Raised Platform : (7.6, 0.6, 12.0) supporting tower_outpost
 *  - Citadel Keep / Town Hall: (-5.5, 2.0, -7.5), collision radius 2.8
 *
 * Mobile-First 60 FPS Budget:
 *  - <= 4,500 triangles across the entire arena (including Lv3 Keep).
 *  - 100% lightweight MeshLambertMaterial / MeshBasicMaterial (zero heavy PBR).
 *  - Zero shadow casters / receivers on mobile (`window.__TR_PERF__?.isMobile`).
 */

const PLATEAU_Y = 2.0;
const STAIR_Z_TOP = 1.0;
const STAIR_Z_BOT = 6.2;
const STAIR_HALF_W = 3.2;

const KEEP_X = -5.5;
const KEEP_Z = -7.5;
const KEEP_RADIUS = 2.8;
const KEEP_KING_CLEARANCE = 3.25; // Keep radius (2.8) + King body radius (~0.45)

const OUTPOST_X = 7.6;
const OUTPOST_Z = 12.0;
const OUTPOST_Y = 0.6;
const OUTPOST_HALF = 2.35;

function detectIsMobile() {
  if (typeof window !== 'undefined' && window.__TR_PERF__) {
    return Boolean(window.__TR_PERF__.isMobile);
  }
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location?.search || '');
    const q = (params.get('quality') || '').toLowerCase();
    if (q === 'mobile') return true;
    if (q === 'desktop') return false;
  } catch {
    // ignore URL parsing errors
  }
  const tgPlat = window.Telegram?.WebApp?.platform;
  if (tgPlat === 'android' || tgPlat === 'ios') return true;
  const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  const minDim = Math.min(window.innerWidth || 9999, window.innerHeight || 9999);
  return touch && minDim <= 900;
}

/** Deterministic PRNG for procedural stone tile & canyon detail. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Warm sandy-beige courtyard sandstone tile CanvasTexture (#E7CFAF / #D6B892)
 * with fine recessed mortar seams and subtle sunlit tile tonal variation.
 */
function createCourtyardTexture(anisotropy) {
  const S = 512;
  const canvas = makeCanvas(S, S);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(4109);

  // Base warm mortar bed
  ctx.fillStyle = '#B89772';
  ctx.fillRect(0, 0, S, S);

  const cols = 8;
  const rows = 8;
  const tileW = S / cols;
  const tileH = S / rows;
  const gap = 3;

  const palette = ['#E7CFAF', '#E4C9A7', '#DFC29D', '#D6B892', '#EAD4B7'];

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (tileW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * tileW + offset;
      const y = r * tileH;
      const fill = palette[Math.floor(rng() * palette.length)];

      // Main stone slab
      ctx.fillStyle = fill;
      ctx.fillRect(x + gap * 0.5, y + gap * 0.5, tileW - gap, tileH - gap);

      // Subtle sunlit upper-left bevel & soft lower-right edge shade
      ctx.fillStyle = 'rgba(255, 248, 232, 0.28)';
      ctx.fillRect(x + gap * 0.5, y + gap * 0.5, tileW - gap, 2);
      ctx.fillRect(x + gap * 0.5, y + gap * 0.5, 2, tileH - gap);

      ctx.fillStyle = 'rgba(130, 96, 62, 0.16)';
      ctx.fillRect(x + gap * 0.5, y + tileH - gap * 0.5 - 2, tileW - gap, 2);
    }
  }

  // Fine warm sandstone speckle
  for (let i = 0; i < 2400; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const sz = 1 + rng() * 1.8;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 248, 235, 0.12)' : 'rgba(128, 92, 58, 0.10)';
    ctx.fillRect(x, y, sz, sz);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 2.0);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Sun-baked sandy lower valley CanvasTexture with a lighter weathered stone
 * siege approach road funneling straight toward the central staircase.
 */
function createValleyTexture(anisotropy) {
  const W = 512;
  const H = 512;
  const canvas = makeCanvas(W, H);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(8217);

  // Warm sandy-ochre valley floor
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.0, '#D7BA92');
  bg.addColorStop(0.45, '#CFAF86');
  bg.addColorStop(1.0, '#BE9B71');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle canyon-edge earth darkening left & right
  const leftShade = ctx.createLinearGradient(0, 0, W * 0.20, 0);
  leftShade.addColorStop(0, 'rgba(110, 82, 60, 0.32)');
  leftShade.addColorStop(1, 'rgba(110, 82, 60, 0)');
  ctx.fillStyle = leftShade;
  ctx.fillRect(0, 0, W * 0.20, H);

  const rightShade = ctx.createLinearGradient(W, 0, W * 0.80, 0);
  rightShade.addColorStop(0, 'rgba(110, 82, 60, 0.32)');
  rightShade.addColorStop(1, 'rgba(110, 82, 60, 0)');
  ctx.fillStyle = rightShade;
  ctx.fillRect(W * 0.80, 0, W * 0.20, H);

  // Scattered sandy pebbles & patches
  for (let i = 0; i < 2800; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const sz = 1.2 + rng() * 2.8;
    ctx.fillStyle = rng() > 0.45 ? 'rgba(118, 86, 58, 0.14)' : 'rgba(245, 232, 206, 0.14)';
    ctx.fillRect(x, y, sz, sz);
  }

  // Central weathered flagstone siege approach road (x in [-3.4, +3.4] inside [-22, +22] -> u in [0.42..0.58])
  const roadX0 = W * 0.415;
  const roadW = W * 0.17;
  ctx.fillStyle = '#B7946C';
  ctx.fillRect(roadX0 - 4, 0, roadW + 8, H);

  const stoneRows = 22;
  const stoneH = H / stoneRows;
  const stonePalette = ['#E3CBA9', '#DEC39E', '#D7B992', '#E8D3B4'];
  for (let r = 0; r < stoneRows; r++) {
    const y = r * stoneH;
    const count = r % 2 === 0 ? 3 : 4;
    const sw = roadW / count;
    for (let c = 0; c < count; c++) {
      ctx.fillStyle = stonePalette[Math.floor(rng() * stonePalette.length)];
      ctx.fillRect(roadX0 + c * sw + 2, y + 2, sw - 4, stoneH - 4);
      ctx.fillStyle = 'rgba(255, 248, 234, 0.22)';
      ctx.fillRect(roadX0 + c * sw + 2, y + 2, sw - 4, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Creates a box transform Matrix4. */
function boxMatrix(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const pos = new THREE.Vector3(x, y, z);
  const euler = new THREE.Euler(rx, ry, rz);
  const quat = new THREE.Quaternion().setFromEuler(euler);
  const scale = new THREE.Vector3(sx, sy, sz);
  return new THREE.Matrix4().compose(pos, quat, scale);
}

/**
 * Merges multiple { geo, matrix, color } parts into ONE vertex-colored BufferGeometry
 * (1 draw call on mobile WebGL with exact transformed normals and zero external utils!).
 */
function mergeColoredParts(parts) {
  const clones = [];
  let totalVerts = 0;

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    g.applyMatrix4(p.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    totalVerts += g.attributes.position.count;
    clones.push({ g, color: new THREE.Color(p.color) });
  }

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const colArr = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (let i = 0; i < clones.length; i++) {
    const { g, color } = clones[i];
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const count = pos.count;

    for (let v = 0; v < count; v++) {
      const idx = (offset + v) * 3;
      posArr[idx] = pos.getX(v);
      posArr[idx + 1] = pos.getY(v);
      posArr[idx + 2] = pos.getZ(v);

      normArr[idx] = norm.getX(v);
      normArr[idx + 1] = norm.getY(v);
      normArr[idx + 2] = norm.getZ(v);

      colArr[idx] = color.r;
      colArr[idx + 1] = color.g;
      colArr[idx + 2] = color.b;
    }
    offset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  merged.computeBoundingSphere();
  return merged;
}

/** Builds an InstancedMesh from [{ matrix, color? }] descriptors cleanly. */
function buildInstanced(geo, mat, items, { castShadow = false, receiveShadow = false } = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  mesh.frustumCulled = false;

  const c = new THREE.Color();
  for (let i = 0; i < items.length; i++) {
    mesh.setMatrixAt(i, items[i].matrix);
    if (items[i].color !== undefined) {
      c.setHex(items[i].color);
      mesh.setColorAt(i, c);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

/**
 * Computes exact ground height y(x, z) across plateau, bastions, stairs,
 * raised outpost platform, and lower valley.
 */
export function getGroundY(x, z) {
  const nx = Number.isFinite(x) ? x : 0;
  const nz = Number.isFinite(z) ? z : 0;

  // Upper courtyard plateau (x in [-13.8, 13.8], z <= 1.0)
  if (nz <= STAIR_Z_TOP && Math.abs(nx) <= 13.8) {
    return PLATEAU_Y;
  }

  // Central stone staircase smooth slope (x in [-3.35, 3.35], z in (1.0, 6.2))
  if (nz > STAIR_Z_TOP && nz < STAIR_Z_BOT && Math.abs(nx) <= STAIR_HALF_W + 0.15) {
    const t = (nz - STAIR_Z_TOP) / (STAIR_Z_BOT - STAIR_Z_TOP);
    return PLATEAU_Y * (1.0 - t);
  }

  // Fortified bastion shelves directly under pad_left_stairs (-6.2, 0.2) & tower_right_stairs (6.2, 0.2)
  if (nz > STAIR_Z_TOP && nz <= 2.25 && (Math.abs(nx - 6.2) <= 2.15 || Math.abs(nx + 6.2) <= 2.15)) {
    return PLATEAU_Y;
  }

  // Raised outpost platform around (7.6, 12.0) for tower_outpost
  const dxOut = Math.abs(nx - OUTPOST_X);
  const dzOut = Math.abs(nz - OUTPOST_Z);
  const maxOut = Math.max(dxOut, dzOut);
  if (maxOut <= OUTPOST_HALF) {
    return OUTPOST_Y;
  }
  if (maxOut < OUTPOST_HALF + 0.45) {
    const blend = 1.0 - (maxOut - OUTPOST_HALF) / 0.45;
    return OUTPOST_Y * blend;
  }

  // Lower valley floor
  return 0.0;
}

/**
 * Clamps King movement strictly to playable courtyard, central staircase, and
 * lower valley while smoothly sliding around cliffs, parapets, Keep, and outpost dais.
 */
export function clampKingPos(x, z) {
  let cx = Number.isFinite(x) ? x : 0;
  let cz = Number.isFinite(z) ? z : -2.2;

  // Global world outer envelope
  cz = Math.max(-13.0, Math.min(24.8, cz));

  if (cz <= 1.15) {
    // Upper courtyard plateau
    cx = Math.max(-12.5, Math.min(12.5, cx));
    // Stay behind front parapet outside the staircase opening
    if (Math.abs(cx) > STAIR_HALF_W - 0.45 && cz > 0.85) {
      cz = 0.85;
    }
  } else if (cz < STAIR_Z_BOT) {
    // Transition cliff / staircase band (z in (1.15, 6.2))
    if (Math.abs(cx) <= STAIR_HALF_W + 0.15) {
      // Inside staircase corridor — keep cleanly between limestone balustrades
      cx = Math.max(-(STAIR_HALF_W - 0.45), Math.min(STAIR_HALF_W - 0.45, cx));
    } else if (cz < 3.45) {
      // Pushed against upper parapet from courtyard -> keep safely on plateau
      cx = Math.max(-12.5, Math.min(12.5, cx));
      cz = 0.85;
    } else {
      // Pushed against cliff retaining wall from valley -> keep safely in valley
      cx = Math.max(-17.4, Math.min(17.4, cx));
      cz = STAIR_Z_BOT;
    }
  } else {
    // Lower valley
    cx = Math.max(-17.4, Math.min(17.4, cx));
  }

  // Push King smoothly outside Citadel Keep collision circle (-5.5, -7.5, r=2.8)
  const kdx = cx - KEEP_X;
  const kdz = cz - KEEP_Z;
  const kDistSq = kdx * kdx + kdz * kdz;
  if (kDistSq < KEEP_KING_CLEARANCE * KEEP_KING_CLEARANCE) {
    const dist = Math.sqrt(kDistSq);
    if (dist > 1e-4) {
      cx = KEEP_X + (kdx / dist) * KEEP_KING_CLEARANCE;
      cz = KEEP_Z + (kdz / dist) * KEEP_KING_CLEARANCE;
    } else {
      cz = KEEP_Z + KEEP_KING_CLEARANCE;
    }
  }

  // Keep King from standing inside solid tower_outpost plinth (still within upgrade reach <= 2.2)
  const odx = cx - OUTPOST_X;
  const odz = cz - OUTPOST_Z;
  const oDistSq = odx * odx + odz * odz;
  const outpostClear = 1.65;
  if (oDistSq < outpostClear * outpostClear) {
    const dist = Math.sqrt(oDistSq);
    if (dist > 1e-4) {
      cx = OUTPOST_X + (odx / dist) * outpostClear;
      cz = OUTPOST_Z + (odz / dist) * outpostClear;
    } else {
      cx = OUTPOST_X - outpostClear;
    }
  }

  return { x: cx, y: getGroundY(cx, cz), z: cz };
}

export function createMap({ scene, state } = {}) {
  const isMobile = detectIsMobile();
  const allowCast = !isMobile;
  const allowRecv = !isMobile;
  const texAniso = isMobile ? 2 : 4;

  const group = new THREE.Group();
  group.name = 'ThroneRushArena';

  // --- Disposable trackers ---
  const geometries = [];
  const materials = [];
  const textures = [];

  const trackGeo = (g) => { geometries.push(g); return g; };
  const trackMat = (m) => { materials.push(m); return m; };
  const trackTex = (t) => { if (t) textures.push(t); return t; };

  // --- Shared low-poly primitives ---
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl6Geo = trackGeo(new THREE.CylinderGeometry(1, 1, 1, 6));
  const unitCone6Geo = trackGeo(new THREE.ConeGeometry(1, 1, 6));

  // --- Procedural warm sandstone textures ---
  const courtyardTex = trackTex(createCourtyardTexture(texAniso));
  const valleyTex = trackTex(createValleyTexture(texAniso));

  // --- Lightweight Lambert & Basic Materials (zero heavy PBR!) ---
  const courtyardMat = trackMat(new THREE.MeshLambertMaterial({
    color: courtyardTex ? 0xffffff : 0xe7cfaf,
    map: courtyardTex || null,
  }));
  const valleyMat = trackMat(new THREE.MeshLambertMaterial({
    color: valleyTex ? 0xffffff : 0xd4b58d,
    map: valleyTex || null,
  }));
  const stoneWarmMat = trackMat(new THREE.MeshLambertMaterial({
    color: 0xffffff, // Tinted per-instance via setColorAt
  }));
  const stairWhiteMat = trackMat(new THREE.MeshLambertMaterial({
    color: 0xffffff, // Tinted per-instance (#F4EDE2 treads / #E6DBCA walls)
  }));
  const cliffMat = trackMat(new THREE.MeshLambertMaterial({
    color: 0xffffff, // Tinted per-instance terracotta shades (#8A6D5B..#6F5648)
    flatShading: true,
  }));
  const treeWoodMat = trackMat(new THREE.MeshLambertMaterial({
    color: 0x624634,
  }));
  const treeFoliageMat = trackMat(new THREE.MeshLambertMaterial({
    color: 0xffffff,
    flatShading: true,
  }));
  const shadowStripMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0x3b2c1e,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  }));

  // =========================================================================
  // 1. UPPER PLATEAU COURTYARD (x: -13.5..13.5, z: -14..1, y = 2.0)
  // =========================================================================
  const plateauW = 27.2;
  const plateauD = 15.2;
  const plateauFloorGeo = trackGeo(new THREE.PlaneGeometry(plateauW, plateauD));
  const plateauFloor = new THREE.Mesh(plateauFloorGeo, courtyardMat);
  plateauFloor.rotation.x = -Math.PI / 2;
  plateauFloor.position.set(0, PLATEAU_Y, -6.5); // z in [-14.1, +1.1]
  plateauFloor.receiveShadow = allowRecv;
  plateauFloor.castShadow = false;
  plateauFloor.name = 'CourtyardPlateauFloor';
  group.add(plateauFloor);

  // Solid sandstone plinth block beneath upper plateau (y = 0..2.0)
  const plateauBodyGeo = trackGeo(new THREE.BoxGeometry(plateauW, PLATEAU_Y, plateauD));
  const plateauBodyMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xc29c72 }));
  const plateauBody = new THREE.Mesh(plateauBodyGeo, plateauBodyMat);
  plateauBody.position.set(0, PLATEAU_Y * 0.5 - 0.02, -6.5);
  plateauBody.receiveShadow = allowRecv;
  plateauBody.castShadow = false;
  group.add(plateauBody);

  // =========================================================================
  // 2. LOWER VALLEY FLOOR (x: -22..22, z: 6.2..32, y = 0.0)
  // =========================================================================
  // Extend slightly back beneath the front cliff (z from 0.0 to 33.0) so zero seams ever show
  const valleyGeo = trackGeo(new THREE.PlaneGeometry(46.0, 34.0));
  const valleyFloor = new THREE.Mesh(valleyGeo, valleyMat);
  valleyFloor.rotation.x = -Math.PI / 2;
  valleyFloor.position.set(0, 0.0, 16.5); // z in [-0.5, +33.5]
  valleyFloor.receiveShadow = allowRecv;
  valleyFloor.castShadow = false;
  valleyFloor.name = 'LowerValleyFloor';
  group.add(valleyFloor);

  // =========================================================================
  // 3. GOLDEN-OCHRE PARAPET WALLS, BASTION LEDGES, OUTPOST DAIS & RETAINING WALLS
  // =========================================================================
  const stoneItems = [];
  const C_PARAPET = 0xd9b37a; // Golden-ochre wall body
  const C_MERLON = 0xe8c790;  // Sunlit ochre battlements
  const C_WALL_DARK = 0xb58d60; // Lower retaining cliff masonry
  const C_PLAT_TOP = 0xe4caa5; // Warm sandstone shelf top

  const addParapetRunX = (x0, x1, z, baseY = PLATEAU_Y) => {
    const len = Math.abs(x1 - x0);
    if (len < 0.2) return;
    const cx = (x0 + x1) * 0.5;
    // Main parapet breastwork wall
    stoneItems.push({ matrix: boxMatrix(cx, baseY + 0.42, z, len, 0.84, 0.62), color: C_PARAPET });
    // Continuous coping lip
    stoneItems.push({ matrix: boxMatrix(cx, baseY + 0.88, z, len + 0.06, 0.14, 0.72), color: C_MERLON });
    // Crenellated merlons spaced every 1.45 units
    const count = Math.max(1, Math.floor(len / 1.45));
    const step = len / count;
    for (let i = 0; i < count; i++) {
      const mx = x0 + (i + 0.5) * step;
      stoneItems.push({ matrix: boxMatrix(mx, baseY + 1.15, z, Math.min(0.76, step * 0.55), 0.42, 0.66), color: C_MERLON });
    }
  };

  const addParapetRunZ = (x, z0, z1, baseY = PLATEAU_Y) => {
    const len = Math.abs(z1 - z0);
    if (len < 0.2) return;
    const cz = (z0 + z1) * 0.5;
    stoneItems.push({ matrix: boxMatrix(x, baseY + 0.42, cz, 0.62, 0.84, len), color: C_PARAPET });
    stoneItems.push({ matrix: boxMatrix(x, baseY + 0.88, cz, 0.72, 0.14, len + 0.06), color: C_MERLON });
    const count = Math.max(1, Math.floor(len / 1.55));
    const step = len / count;
    for (let i = 0; i < count; i++) {
      const mz = z0 + (i + 0.5) * step;
      stoneItems.push({ matrix: boxMatrix(x, baseY + 1.15, mz, 0.66, 0.42, Math.min(0.78, step * 0.54)), color: C_MERLON });
    }
  };

  // Fortified bastion shelves directly supporting pad_left_stairs (-6.2, 0.2) & tower_right_stairs (6.2, 0.2)
  for (const bx of [-6.2, 6.2]) {
    // Solid stone bastion foundation from valley y=0 to plateau y=2.0
    stoneItems.push({ matrix: boxMatrix(bx, PLATEAU_Y * 0.5 - 0.01, 1.35, 4.2, PLATEAU_Y, 1.75), color: C_WALL_DARK });
    // Flush top sandstone cap at y=2.0
    stoneItems.push({ matrix: boxMatrix(bx, PLATEAU_Y - 0.06, 1.35, 4.3, 0.12, 1.82), color: C_PLAT_TOP });
    // Decorative corner stone buttress piers at outer corners
    stoneItems.push({ matrix: boxMatrix(bx - 1.95, 1.0, 2.15, 0.58, 2.05, 0.52), color: C_PARAPET });
    stoneItems.push({ matrix: boxMatrix(bx + 1.95, 1.0, 2.15, 0.58, 2.05, 0.52), color: C_PARAPET });
  }

  // Front plateau crenellated parapet segments (leaves x in [-3.2, +3.2] open for stairs AND bastion pads clear!)
  addParapetRunX(-13.4, -8.35, 1.18);
  addParapetRunX(-4.05, -3.45, 1.18);
  addParapetRunX(3.45, 4.05, 1.18);
  addParapetRunX(8.35, 13.4, 1.18);

  // Left & Right courtyard perimeter parapet walls
  addParapetRunZ(-13.45, -13.6, 1.25);
  addParapetRunZ(13.45, -13.6, 1.25);

  // Subtle decorative back retaining curb along z = -13.85 (in front of rear canyon cliffs)
  stoneItems.push({ matrix: boxMatrix(0, PLATEAU_Y + 0.34, -13.9, 27.0, 0.68, 0.56), color: C_PARAPET });

  // Lower retaining masonry ribs along front cliff face (visual depth between plateau & valley)
  for (const rx of [-11.5, -8.8, 8.8, 11.5]) {
    stoneItems.push({ matrix: boxMatrix(rx, 0.95, 1.38, 0.68, 1.95, 0.58), color: C_WALL_DARK });
  }

  // Raised Outpost Stone Dais at (7.6, 0.6, 12.0) supporting tower_outpost
  stoneItems.push({ matrix: boxMatrix(OUTPOST_X, 0.22, OUTPOST_Z, 5.4, 0.44, 5.4), color: C_WALL_DARK });
  stoneItems.push({ matrix: boxMatrix(OUTPOST_X, 0.52, OUTPOST_Z, 4.75, 0.16, 4.75), color: C_PLAT_TOP });
  // Corner plinth stones on outpost dais
  for (const ox of [-2.15, 2.15]) {
    for (const oz of [-2.15, 2.15]) {
      stoneItems.push({ matrix: boxMatrix(OUTPOST_X + ox, 0.36, OUTPOST_Z + oz, 0.62, 0.58, 0.62), color: C_PARAPET });
    }
  }

  // Low weathered roadside curb stones along the valley siege road (x = ±3.85)
  for (let i = 0; i < 6; i++) {
    const rz = 8.4 + i * 3.4;
    stoneItems.push({ matrix: boxMatrix(-3.95, 0.11, rz, 0.48, 0.22, 1.35), color: C_PARAPET });
    if (Math.abs(rz - OUTPOST_Z) > 3.2) {
      stoneItems.push({ matrix: boxMatrix(3.95, 0.11, rz, 0.48, 0.22, 1.35), color: C_PARAPET });
    }
  }

  const stoneStructureMesh = buildInstanced(unitBoxGeo, stoneWarmMat, stoneItems, {
    castShadow: allowCast,
    receiveShadow: allowRecv,
  });
  stoneStructureMesh.name = 'ParapetAndStonework';
  group.add(stoneStructureMesh);

  // =========================================================================
  // 4. WIDE WHITE STONE STAIRCASE (x: -3.2..3.2, z: 1.0..6.2, 8 STEPS)
  // =========================================================================
  const stairItems = [];
  const shadowItems = [];
  const STEP_COUNT = 8;
  const STAIR_LEN = STAIR_Z_BOT - STAIR_Z_TOP; // 5.2
  const STEP_DEPTH = STAIR_LEN / STEP_COUNT;   // 0.65
  const STEP_RISE = PLATEAU_Y / STEP_COUNT;    // 0.25
  const STAIR_W = STAIR_HALF_W * 2;            // 6.4

  const C_STEP_WHITE = 0xf4ede2;
  const C_STEP_WARM = 0xe8dfd0;
  const C_BALUSTRADE = 0xe5dac7;
  const C_FINIAL = 0xd9b37a;

  for (let s = 0; s < STEP_COUNT; s++) {
    const stepTopY = PLATEAU_Y - s * STEP_RISE;
    const zFront = STAIR_Z_TOP + (s + 1) * STEP_DEPTH;
    const zCenter = STAIR_Z_TOP + (s + 0.5) * STEP_DEPTH;

    // Solid stepped block from y=0 up to stepTopY (no floating gaps underneath!)
    stairItems.push({
      matrix: boxMatrix(0, stepTopY * 0.5, zCenter, STAIR_W, stepTopY, STEP_DEPTH + 0.04),
      color: s % 2 === 0 ? C_STEP_WHITE : C_STEP_WARM,
    });

    // Subtle baked step shadow strip along base of riser (makes all 8 steps pop cleanly on mobile!)
    if (s < STEP_COUNT - 1) {
      const nextTopY = PLATEAU_Y - (s + 1) * STEP_RISE;
      shadowItems.push({
        matrix: boxMatrix(0, nextTopY + 0.012, zFront + 0.09, STAIR_W - 0.08, 0.01, 0.16),
      });
    } else {
      // Soft shadow where bottom step meets valley floor
      shadowItems.push({
        matrix: boxMatrix(0, 0.014, STAIR_Z_BOT + 0.16, STAIR_W + 0.2, 0.01, 0.30),
      });
    }
  }

  // Flanking sloped white limestone balustrades + top/bottom newel pillars
  const stairSlopeAngle = Math.atan2(PLATEAU_Y, STAIR_LEN);
  const stairSlopeLen = Math.hypot(PLATEAU_Y, STAIR_LEN) + 0.3;
  for (const side of [-1, 1]) {
    const bx = side * (STAIR_HALF_W + 0.28);
    // Solid sloped side stringer wall
    stairItems.push({
      matrix: boxMatrix(bx, PLATEAU_Y * 0.5 + 0.15, (STAIR_Z_TOP + STAIR_Z_BOT) * 0.5, 0.56, 1.35, stairSlopeLen, stairSlopeAngle, 0, 0),
      color: C_BALUSTRADE,
    });
    // Top newel pillar at z=1.0
    stairItems.push({ matrix: boxMatrix(bx, PLATEAU_Y + 0.45, STAIR_Z_TOP + 0.05, 0.78, 1.3, 0.78), color: C_STEP_WHITE });
    stairItems.push({ matrix: boxMatrix(bx, PLATEAU_Y + 1.18, STAIR_Z_TOP + 0.05, 0.88, 0.18, 0.88), color: C_FINIAL });
    // Bottom newel pillar at z=6.2
    stairItems.push({ matrix: boxMatrix(bx, 0.65, STAIR_Z_BOT + 0.10, 0.82, 1.3, 0.82), color: C_STEP_WHITE });
    stairItems.push({ matrix: boxMatrix(bx, 1.38, STAIR_Z_BOT + 0.10, 0.92, 0.18, 0.92), color: C_FINIAL });
  }

  // Soft baked ground contact shadow along front cliff wall & outpost dais
  shadowItems.push({ matrix: boxMatrix(-8.6, 0.014, 2.35, 10.6, 0.01, 1.15) });
  shadowItems.push({ matrix: boxMatrix(8.6, 0.014, 2.35, 10.6, 0.01, 1.15) });
  shadowItems.push({ matrix: boxMatrix(OUTPOST_X, 0.014, OUTPOST_Z, 5.9, 0.01, 5.9) });
  shadowItems.push({ matrix: boxMatrix(KEEP_X, PLATEAU_Y + 0.016, KEEP_Z, 5.9, 0.01, 5.6) });

  const staircaseMesh = buildInstanced(unitBoxGeo, stairWhiteMat, stairItems, {
    castShadow: allowCast,
    receiveShadow: allowRecv,
  });
  staircaseMesh.name = 'CentralStoneStaircase';
  group.add(staircaseMesh);

  const shadowStripsMesh = buildInstanced(unitBoxGeo, shadowStripMat, shadowItems);
  shadowStripsMesh.name = 'BakedContactShadows';
  group.add(shadowStripsMesh);

  // =========================================================================
  // 5. STEPPED TERRACOTTA-BROWN CANYON CLIFFS (#8A6D5B / #6F5648)
  // =========================================================================
  const cliffItems = [];
  const C_CLIFF_LIGHT = 0x9b7c67;
  const C_CLIFF_MID = 0x8a6d5b;
  const C_CLIFF_DARK = 0x6f5648;
  const C_CLIFF_DEEP = 0x5d473b;

  // Helper to stack a sculpted 2-tier mesa block
  const addMesa = (x, z, w, d, h, baseY = 0, yaw = 0) => {
    cliffItems.push({
      matrix: boxMatrix(x, baseY + h * 0.5, z, w, h, d, 0, yaw, 0),
      color: h > 4.2 ? C_CLIFF_DARK : C_CLIFF_MID,
    });
    // Sunlit stepped top cap
    cliffItems.push({
      matrix: boxMatrix(x, baseY + h + 0.45, z, w * 0.78, 0.95, d * 0.76, 0, yaw * 0.6, 0),
      color: C_CLIFF_LIGHT,
    });
  };

  // Upper rear terracotta canyon backdrop (z in [-14.5..-21])
  addMesa(-13.8, -16.8, 7.6, 6.4, 5.6, 0, 0.06);
  addMesa(-6.8, -17.4, 8.2, 6.8, 6.4, 0, -0.04);
  addMesa(0.8, -17.6, 8.6, 6.4, 5.8, 0, 0.03);
  addMesa(8.2, -17.0, 8.2, 6.6, 6.2, 0, -0.05);
  addMesa(14.6, -16.2, 7.4, 6.4, 5.4, 0, 0.08);

  // Left canyon wall stepping down along courtyard & lower valley flank
  addMesa(-16.6, -10.4, 6.2, 7.4, 4.8, 0, -0.06);
  addMesa(-16.8, -3.2, 6.4, 7.8, 4.4, 0, 0.05);
  addMesa(-16.6, 3.6, 6.2, 6.8, 3.4, 0, -0.04);
  addMesa(-20.6, 10.6, 5.8, 9.2, 2.8, 0, 0.04);
  addMesa(-21.2, 19.8, 6.2, 10.4, 2.4, 0, -0.05);
  addMesa(-21.0, 28.6, 6.6, 8.8, 2.1, 0, 0.07);

  // Right canyon wall stepping down along courtyard & lower valley flank
  addMesa(16.6, -10.4, 6.2, 7.4, 4.9, 0, 0.05);
  addMesa(16.8, -3.2, 6.4, 7.8, 4.3, 0, -0.06);
  addMesa(16.6, 3.6, 6.2, 6.8, 3.3, 0, 0.04);
  addMesa(20.6, 10.8, 5.8, 9.4, 2.7, 0, -0.05);
  addMesa(21.2, 20.0, 6.2, 10.2, 2.3, 0, 0.06);
  addMesa(21.0, 28.6, 6.6, 8.8, 2.0, 0, -0.04);

  // Natural terraced rock outcrops tucked into the front plateau cliff cheeks
  cliffItems.push({ matrix: boxMatrix(-12.2, 0.72, 2.35, 3.4, 1.44, 2.1, 0, 0.14, 0), color: C_CLIFF_MID });
  cliffItems.push({ matrix: boxMatrix(12.2, 0.72, 2.35, 3.4, 1.44, 2.1, 0, -0.14, 0), color: C_CLIFF_MID });
  cliffItems.push({ matrix: boxMatrix(-16.2, 0.9, 7.2, 3.8, 1.8, 3.6, 0, 0.22, 0), color: C_CLIFF_DEEP });
  cliffItems.push({ matrix: boxMatrix(16.2, 0.9, 7.2, 3.8, 1.8, 3.6, 0, -0.22, 0), color: C_CLIFF_DEEP });

  const cliffsMesh = buildInstanced(unitBoxGeo, cliffMat, cliffItems, {
    castShadow: allowCast,
    receiveShadow: allowRecv,
  });
  cliffsMesh.name = 'TerracottaCanyonCliffs';
  group.add(cliffsMesh);

  // =========================================================================
  // 6. STYLIZED LOW-POLY MEDITERRANEAN TREES ALONG OUTER CLIFFS (2 Draw Calls)
  // =========================================================================
  const trunkItems = [];
  const foliageItems = [];
  const treeSpecs = [
    [-11.8, -14.8, 5.8, 1.05],
    [-2.4, -15.2, 6.0, 1.15],
    [5.6, -15.0, 6.2, 1.0],
    [12.4, -14.6, 5.5, 1.1],
    [-15.2, -7.8, 4.9, 0.95],
    [-15.4, 0.2, 4.4, 0.90],
    [15.2, -8.0, 5.0, 1.0],
    [15.4, 0.4, 4.3, 0.92],
    [-19.2, 8.2, 2.9, 0.95],
    [-19.6, 16.5, 2.5, 1.05],
    [19.2, 8.5, 2.8, 0.90],
    [19.6, 17.2, 2.4, 1.0],
  ];
  const foliageColors = [0x4c7c4a, 0x3e6b40, 0x5c8b52];

  for (let i = 0; i < treeSpecs.length; i++) {
    const [tx, tz, baseY, sc] = treeSpecs[i];
    trunkItems.push({ matrix: boxMatrix(tx, baseY + 0.45 * sc, tz, 0.26 * sc, 0.9 * sc, 0.26 * sc) });
    const col = foliageColors[i % foliageColors.length];
    foliageItems.push({ matrix: boxMatrix(tx, baseY + 1.35 * sc, tz, 0.95 * sc, 1.55 * sc, 0.95 * sc), color: col });
    foliageItems.push({ matrix: boxMatrix(tx, baseY + 2.25 * sc, tz, 0.68 * sc, 1.25 * sc, 0.68 * sc), color: 0x5e8e55 });
  }

  const trunksMesh = buildInstanced(unitBoxGeo, treeWoodMat, trunkItems, { castShadow: allowCast });
  const foliageMesh = buildInstanced(unitCone6Geo, treeFoliageMat, foliageItems, { castShadow: allowCast });
  trunksMesh.name = 'CanyonTreeTrunks';
  foliageMesh.name = 'CanyonTreeFoliage';
  group.add(trunksMesh);
  group.add(foliageMesh);

  // =========================================================================
  // 7. CITADEL KEEP / TOWN HALL AT (-5.5, 2.0, -7.5) — MERGED LOW-DC GEOMETRY
  // =========================================================================
  const keepGroup = new THREE.Group();
  keepGroup.name = 'CitadelKeep';
  keepGroup.position.set(KEEP_X, PLATEAU_Y, KEEP_Z);
  group.add(keepGroup);

  const C_KEEP_STONE = 0xefe3ce;
  const C_KEEP_PLINTH = 0x9b8672;
  const C_KEEP_ROOF = 0x9e683b;   // Warm cozy pitched timber roof
  const C_KEEP_TIMBER = 0x624028;
  const C_KEEP_GOLD = 0xffd23f;   // Golden crown & dome
  const C_KEEP_BANNER = 0x1d6ff2; // Royal blue citadel banners

  // Shared vertex-colored Keep Lambert material (flashes crimson on flashKeepHit!)
  const keepBodyMat = trackMat(new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
  }));
  const keepBannerMat = trackMat(new THREE.MeshLambertMaterial({
    color: C_KEEP_BANNER,
  }));
  const keepWindowMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xffe494,
  }));

  const keepFlashMats = [keepBodyMat, keepBannerMat];
  const keepFlashBaseEmissive = keepFlashMats.map((m) => m.emissive.clone());

  // --- Level 1 Base Citadel Hall (1 single merged draw call!) ---
  const lv1Parts = [];
  const pushPart = (arr, geo, color, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    arr.push({ geo, color, matrix: boxMatrix(x, y, z, sx, sy, sz, rx, ry, rz) });
  };

  // Stone plinth foundation + main limestone walls
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_PLINTH, 0, 0.32, 0, 4.9, 0.64, 4.5);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_STONE, 0, 1.78, 0, 4.4, 2.35, 3.9);

  // Corner timber framing pillars & upper beam
  for (const cx of [-2.18, 2.18]) {
    for (const cz of [-1.92, 1.92]) {
      pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, cx, 1.78, cz, 0.24, 2.42, 0.24);
    }
  }
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, 0, 2.92, 0, 4.65, 0.22, 4.15);

  // Cozy 2-slope pitched timber roof (~32 deg) + ridge beam + stone chimney
  const roofPitch = 0.56;
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_ROOF, 0, 3.68, -1.08, 5.1, 0.24, 2.65, -roofPitch, 0, 0);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_ROOF, 0, 3.68, 1.08, 5.1, 0.24, 2.65, roofPitch, 0, 0);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, 0, 4.38, 0, 5.25, 0.26, 0.28);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_PLINTH, 1.55, 4.25, -0.95, 0.68, 1.45, 0.68);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_STONE, 1.55, 5.02, -0.95, 0.82, 0.16, 0.82);

  // Stepped front/back gable stone infill
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_STONE, 0, 3.35, 0, 4.36, 0.72, 3.25);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_STONE, 0, 3.85, 0, 4.32, 0.52, 1.95);

  // Arched front double door (+Z facing courtyard)
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_PLINTH, 0, 1.15, 1.98, 1.55, 1.72, 0.22);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, 0, 1.08, 2.06, 1.15, 1.48, 0.14);

  // Front timber balcony
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, 0, 2.18, 2.28, 2.65, 0.16, 0.72);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, 0, 2.52, 2.58, 2.65, 0.36, 0.12);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, -1.26, 2.52, 2.28, 0.12, 0.36, 0.68);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, 1.26, 2.52, 2.28, 0.12, 0.36, 0.68);

  // Gold banner rods
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_GOLD, -1.52, 2.90, 2.05, 0.62, 0.10, 0.10);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_GOLD, 1.52, 2.90, 2.05, 0.62, 0.10, 0.10);

  // Iconic Sculpted 3D Golden Crown Emblem on front facade!
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_GOLD, 0, 3.17, 2.08, 1.28, 0.28, 0.22);
  pushPart(lv1Parts, unitCone6Geo, C_KEEP_GOLD, -0.45, 3.53, 2.08, 0.22, 0.52, 0.18);
  pushPart(lv1Parts, unitCone6Geo, C_KEEP_GOLD, 0.0, 3.61, 2.08, 0.26, 0.68, 0.20);
  pushPart(lv1Parts, unitCone6Geo, C_KEEP_GOLD, 0.45, 3.53, 2.08, 0.22, 0.52, 0.18);

  const keepLv1Geo = trackGeo(mergeColoredParts(lv1Parts));
  const keepLv1Mesh = new THREE.Mesh(keepLv1Geo, keepBodyMat);
  keepLv1Mesh.castShadow = allowCast;
  keepLv1Mesh.receiveShadow = allowRecv;
  keepLv1Mesh.name = 'KeepLevel1Hall';
  keepGroup.add(keepLv1Mesh);

  // Glowing warm citadel windows (1 instanced draw call)
  const keepWindowsMesh = buildInstanced(unitBoxGeo, keepWindowMat, [
    { matrix: boxMatrix(-1.45, 2.05, 1.97, 0.55, 0.68, 0.08) },
    { matrix: boxMatrix(1.45, 2.05, 1.97, 0.55, 0.68, 0.08) },
    { matrix: boxMatrix(2.22, 2.05, 0.0, 0.08, 0.72, 0.85) },
    { matrix: boxMatrix(-2.22, 2.05, 0.0, 0.08, 0.72, 0.85) },
  ]);
  keepGroup.add(keepWindowsMesh);

  // Twin fluttering royal-blue entrance banners (2 lightweight pivots for gentle breeze)
  const banners = [];
  for (const bx of [-1.52, 1.52]) {
    const bPivot = new THREE.Group();
    bPivot.position.set(bx, 2.86, 2.05);
    const cloth = new THREE.Mesh(unitBoxGeo, keepBannerMat);
    cloth.position.set(0, -0.58, 0.02);
    cloth.scale.set(0.48, 1.15, 0.06);
    cloth.castShadow = allowCast;
    bPivot.add(cloth);
    keepGroup.add(bPivot);
    banners.push(bPivot);
  }

  // --- Level 2 Upgrade Wing: 4 Flanking Stone Watch-Turrets + Blue Pennants (1 merged DC!) ---
  const keepLv2Group = new THREE.Group();
  keepLv2Group.name = 'KeepLevel2Turrets';
  keepLv2Group.visible = false;
  keepGroup.add(keepLv2Group);

  const lv2Parts = [];
  const lv2Turrets = [
    [-2.42, -1.55, 4.4],
    [2.42, -1.55, 4.4],
    [-2.35, 1.45, 3.55],
    [2.35, 1.45, 3.55],
  ];
  for (let i = 0; i < lv2Turrets.length; i++) {
    const [tx, tz, h] = lv2Turrets[i];
    pushPart(lv2Parts, unitCyl6Geo, C_KEEP_STONE, tx, h * 0.5, tz, 0.72, h, 0.72);
    pushPart(lv2Parts, unitCyl6Geo, C_KEEP_GOLD, tx, h + 0.06, tz, 0.80, 0.16, 0.80);
    pushPart(lv2Parts, unitCone6Geo, C_KEEP_ROOF, tx, h + 0.88, tz, 0.92, 1.55, 0.92);
    pushPart(lv2Parts, unitBoxGeo, C_KEEP_GOLD, tx, h + 1.82, tz, 0.08, 0.55, 0.08);
    pushPart(lv2Parts, unitBoxGeo, C_KEEP_BANNER, tx + 0.24, h + 1.95, tz, 0.46, 0.24, 0.05);
  }
  // Golden balcony balustrade trim
  pushPart(lv2Parts, unitBoxGeo, C_KEEP_GOLD, 0, 2.72, 2.60, 2.72, 0.12, 0.14);

  const keepLv2Geo = trackGeo(mergeColoredParts(lv2Parts));
  const keepLv2Mesh = new THREE.Mesh(keepLv2Geo, keepBodyMat);
  keepLv2Mesh.castShadow = allowCast;
  keepLv2Mesh.receiveShadow = allowRecv;
  keepLv2Group.add(keepLv2Mesh);

  // --- Level 3 Upgrade Spire: Grand Belfry + Gleaming Golden Dome (1 merged DC!) ---
  const keepLv3Group = new THREE.Group();
  keepLv3Group.name = 'KeepLevel3GoldenDome';
  keepLv3Group.visible = false;
  keepGroup.add(keepLv3Group);

  const domeGeo = trackGeo(new THREE.SphereGeometry(1.18, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58));
  const lv3Parts = [];
  pushPart(lv3Parts, unitCyl6Geo, C_KEEP_STONE, 0, 4.95, 0, 1.25, 1.75, 1.25);
  pushPart(lv3Parts, unitCyl6Geo, C_KEEP_GOLD, 0, 5.82, 0, 1.36, 0.20, 1.36);
  pushPart(lv3Parts, domeGeo, C_KEEP_GOLD, 0, 5.88, 0, 1, 1, 1);
  pushPart(lv3Parts, unitCone6Geo, C_KEEP_GOLD, 0, 7.38, 0, 0.26, 0.85, 0.26);
  pushPart(lv3Parts, unitBoxGeo, C_KEEP_BANNER, 0.42, 7.42, 0, 0.78, 0.34, 0.06);

  const keepLv3Geo = trackGeo(mergeColoredParts(lv3Parts));
  const keepLv3Mesh = new THREE.Mesh(keepLv3Geo, keepBodyMat);
  keepLv3Mesh.castShadow = allowCast;
  keepLv3Mesh.receiveShadow = allowRecv;
  keepLv3Group.add(keepLv3Mesh);

  // Add arena to scene
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  // =========================================================================
  // 8. ANIMATION STATE, KEEP UPGRADES & HIT FLASH
  // =========================================================================
  let keepLevel = 1;
  let elapsed = 0;
  let hitFlashTimer = 0;
  let isHitFlashing = false;
  let upgradePopTimer = 0;
  let lastObservedKeepLevel = state && Number.isFinite(state.keepLevel) ? state.keepLevel : 1;

  const FLASH_DURATION = 0.24;
  const POP_DURATION = 0.42;
  const HIT_RED = new THREE.Color(0xff2626);

  function setKeepLevel(lv = 1) {
    const clamped = Math.max(1, Math.min(3, Math.floor(Number(lv) || 1)));
    const leveledUp = clamped > keepLevel;
    keepLevel = clamped;
    lastObservedKeepLevel = clamped;

    keepLv2Group.visible = clamped >= 2;
    keepLv3Group.visible = clamped >= 3;

    if (leveledUp) {
      upgradePopTimer = POP_DURATION;
    } else {
      upgradePopTimer = 0;
      keepGroup.scale.set(1, 1, 1);
    }
  }

  function flashKeepHit() {
    hitFlashTimer = FLASH_DURATION;
    isHitFlashing = true;
  }

  function update(dt) {
    const safeDt = Math.min(Math.max(Number(dt) || 0, 0), 0.1);
    if (safeDt <= 0) return;

    elapsed += safeDt;

    // Auto-sync keepLevel if state.keepLevel advances externally
    if (state && Number.isFinite(state.keepLevel) && state.keepLevel !== lastObservedKeepLevel) {
      setKeepLevel(state.keepLevel);
    }

    // Subtle banner & royal crown shimmer breeze
    for (let i = 0; i < banners.length; i++) {
      const b = banners[i];
      if (i < 2) {
        b.rotation.x = 0.06 + Math.sin(elapsed * 2.8 + i * 1.4) * 0.07;
      } else {
        b.rotation.y = Math.sin(elapsed * 3.6 + i * 1.1) * 0.18;
      }
    }

    // Elastic spring pop-in on Keep upgrade
    if (upgradePopTimer > 0) {
      upgradePopTimer = Math.max(0, upgradePopTimer - safeDt);
      const p = 1.0 - upgradePopTimer / POP_DURATION;
      const overshoot = Math.sin(p * Math.PI * 2.5) * (1.0 - p) * 0.18;
      const sxz = 1.0 + overshoot;
      const sy = 1.0 - overshoot * 0.75 + Math.sin(p * Math.PI) * 0.10;
      keepGroup.scale.set(sxz, sy, sxz);
    } else if (keepGroup.scale.x !== 1 || keepGroup.scale.y !== 1) {
      keepGroup.scale.set(1, 1, 1);
    }

    // Red flash + damped horizontal shake on Keep hit
    if (hitFlashTimer > 0) {
      hitFlashTimer = Math.max(0, hitFlashTimer - safeDt);
      const t = hitFlashTimer / FLASH_DURATION; // 1 -> 0
      const intensity = t * 0.78;
      for (let i = 0; i < keepFlashMats.length; i++) {
        keepFlashMats[i].emissive.copy(keepFlashBaseEmissive[i]).lerp(HIT_RED, t);
        keepFlashMats[i].emissiveIntensity = intensity;
      }
      const shakeAmp = t * 0.22;
      keepGroup.position.set(
        KEEP_X + Math.sin(elapsed * 78.0) * shakeAmp,
        PLATEAU_Y,
        KEEP_Z + Math.cos(elapsed * 64.0) * shakeAmp * 0.7
      );
      if (hitFlashTimer <= 0) {
        isHitFlashing = false;
        keepGroup.position.set(KEEP_X, PLATEAU_Y, KEEP_Z);
        for (let i = 0; i < keepFlashMats.length; i++) {
          keepFlashMats[i].emissive.copy(keepFlashBaseEmissive[i]);
          keepFlashMats[i].emissiveIntensity = 1.0;
        }
      }
    } else if (isHitFlashing) {
      isHitFlashing = false;
      keepGroup.position.set(KEEP_X, PLATEAU_Y, KEEP_Z);
      for (let i = 0; i < keepFlashMats.length; i++) {
        keepFlashMats[i].emissive.copy(keepFlashBaseEmissive[i]);
        keepFlashMats[i].emissiveIntensity = 1.0;
      }
    }
  }

  function reset() {
    elapsed = 0;
    hitFlashTimer = 0;
    isHitFlashing = false;
    upgradePopTimer = 0;
    keepGroup.position.set(KEEP_X, PLATEAU_Y, KEEP_Z);
    keepGroup.scale.set(1, 1, 1);
    for (let i = 0; i < keepFlashMats.length; i++) {
      keepFlashMats[i].emissive.copy(keepFlashBaseEmissive[i]);
      keepFlashMats[i].emissiveIntensity = 1.0;
    }
    const startLv = state && Number.isFinite(state.keepLevel) ? state.keepLevel : 1;
    keepLevel = 1;
    setKeepLevel(startLv);
  }

  function dispose() {
    if (scene && group.parent === scene) {
      scene.remove(group);
    }
    for (let i = 0; i < geometries.length; i++) geometries[i].dispose();
    for (let i = 0; i < materials.length; i++) materials[i].dispose();
    for (let i = 0; i < textures.length; i++) textures[i].dispose();
  }

  // Sync initial keep level
  setKeepLevel(lastObservedKeepLevel);

  return {
    group,
    getGroundY,
    clampKingPos,
    setKeepLevel,
    flashKeepHit,
    update,
    reset,
    dispose,
  };
}
