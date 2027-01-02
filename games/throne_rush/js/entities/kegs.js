// Война за трон (Throne Rush v2) — Explosive Powder Kegs
// High-impact red powder kegs with yellow danger stripes, sizzling animated fuses,
// tactical valley placement, King/projectile/bomber triggers, and 0.15s chain detonations.
// Mobile 60 FPS Budget: <= 624 tris worst-case (<= 650 tris), 0 shadow flags, zero per-frame GC.

import * as THREE from '../../vendor/three.module.min.js';
import { CONFIG, KEG_CFG, MAP, WAVES } from '../config.js';
import { EVENTS } from '../events.js';

const MAX_KEGS = 4;
const SPARKS_PER_KEG = 4;
const MAX_SPARKS = MAX_KEGS * SPARKS_PER_KEG;
const MAX_FLASHES = 4;

// Keg slot states
const KEG_INACTIVE = 0;
const KEG_ARMED = 1;
const KEG_PRIMED = 2; // Lit by chain detonation, counting down 0.15s before BOOM

// Default gameplay balance constants (honors CONFIG.KEG_CFG overrides if provided)
const DEFAULT_BLAST_RADIUS = 5.2;
const DEFAULT_BLAST_DAMAGE = 160;
const DEFAULT_BLAST_KNOCKBACK = 10.0;
const DEFAULT_CHAIN_DELAY = 0.15;
const DEFAULT_KING_TRIGGER_RADIUS = 2.8;
const DEFAULT_KEG_HIT_RADIUS = 0.72;
const DEFAULT_COIN_MIN = 4;
const DEFAULT_COIN_MAX = 6;
const POP_DURATION = 0.30;
const FLASH_DURATION = 0.28;

// Outpost clearance box (tower_outpost sits at (7.6, 0.6, 12.0), half-extent ~2.35)
const OUTPOST_X = MAP?.outpostLedge?.x ?? 7.6;
const OUTPOST_Z = MAP?.outpostLedge?.z ?? 12.0;
const OUTPOST_CLEAR_R = 4.0;

// Curated tactical wave formations in the lower valley & foot of central stairs
// Guaranteed clear of tower_outpost (7.6, 12.0) and aligned with the red horde's main approach!
const WAVE_FORMATIONS = Object.freeze([
  // Wave 1 (2 kegs: left flank & right approach)
  [
    { x: -4.8, z: 10.5 },
    { x: 3.0, z: 13.5 },
  ],
  // Wave 2 (3 kegs: iconic strategic triangle from contract)
  [
    { x: -4.8, z: 10.5 },
    { x: 3.2, z: 13.5 },
    { x: -1.5, z: 17.5 },
  ],
  // Wave 3 (3 kegs: left-center chain pair + deep approach keg)
  [
    { x: -3.9, z: 10.6 },
    { x: 0.7, z: 12.4 },
    { x: -2.0, z: 17.6 },
  ],
  // Wave 4 (3 kegs: stair-foot ambush + mid-valley chain pair)
  [
    { x: -4.9, z: 10.2 },
    { x: 2.8, z: 13.4 },
    { x: -0.9, z: 16.8 },
  ],
  // Wave 5 (3 kegs: wide cross-valley killbox)
  [
    { x: -5.2, z: 11.4 },
    { x: -0.8, z: 13.0 },
    { x: 2.6, z: 16.6 },
  ],
  // Wave 6 (3 kegs: tight staircase throat + flanker trap)
  [
    { x: -4.4, z: 9.8 },
    { x: 2.4, z: 11.8 },
    { x: -1.8, z: 16.4 },
  ],
  // Wave 7+ (3 kegs: triple chain-capable crescent for Emperor & Bombers!)
  [
    { x: -4.8, z: 10.6 },
    { x: -0.4, z: 13.2 },
    { x: 2.8, z: 16.8 },
  ],
]);

const COLOR_WHITE = new THREE.Color(0xffffff);
const COLOR_PRIMED_HOT = new THREE.Color(2.4, 1.55, 0.55);
const COLOR_RING_IDLE = new THREE.Color(0xff4a1c);
const COLOR_RING_PRIMED = new THREE.Color(0xffe14d);
const COLOR_SPARK_YELLOW = new THREE.Color(0xfff078);
const COLOR_SPARK_ORANGE = new THREE.Color(0xff5e14);
const COLOR_FLASH_CORE = new THREE.Color(0xffd84a);
const COLOR_FLASH_OUTER = new THREE.Color(0xff4210);

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/**
 * Merges an array of { geo, matrix?, color } into ONE non-indexed vertex-colored BufferGeometry.
 * Keeps draw calls minimal (1 InstancedMesh for all keg bodies) with crisp flat-shaded bevels.
 */
function mergeColoredParts(parts) {
  const prepared = [];
  let totalVerts = 0;

  for (let i = 0; i < parts.length; i += 1) {
    const p = parts[i];
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    if (p.matrix) {
      g.applyMatrix4(p.matrix);
    }
    g.computeVertexNormals();
    totalVerts += g.attributes.position.count;
    prepared.push({ g, color: new THREE.Color(p.color) });
  }

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const colArr = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (let i = 0; i < prepared.length; i += 1) {
    const { g, color } = prepared[i];
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const count = pos.count;

    for (let v = 0; v < count; v += 1) {
      const dst = (offset + v) * 3;
      posArr[dst] = pos.getX(v);
      posArr[dst + 1] = pos.getY(v);
      posArr[dst + 2] = pos.getZ(v);

      normArr[dst] = norm.getX(v);
      normArr[dst + 1] = norm.getY(v);
      normArr[dst + 2] = norm.getZ(v);

      colArr[dst] = color.r;
      colArr[dst + 1] = color.g;
      colArr[dst + 2] = color.b;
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

function makeTransform(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
}

/**
 * Builds an iconic stylized low-poly Powder Keg (EXACTLY 112 triangles):
 * - 8-sided bulging fire-red barrel body (40 tris: lower + upper bulge + wooden top lid)
 * - 2 dark forged-iron outer hoops (32 tris)
 * - 1 bold bright yellow hazard stripe band around belly (16 tris)
 * - 4 angled charcoal-black warning hazard chevrons around the yellow band (8 tris)
 * - 2-segment curved smoldering rope fuse sticking out of top (16 tris)
 */
function buildKegGeometry() {
  const parts = [];
  const segs = 8;

  // 1) Lower barrel stave cone (y: 0.00 -> 0.56, bulging r: 0.44 -> 0.56) = 16 tris
  const lowerBody = new THREE.CylinderGeometry(0.56, 0.44, 0.56, segs, 1, true);
  parts.push({ geo: lowerBody, matrix: makeTransform(0, 0.28, 0), color: 0xd91c26 });

  // 2) Upper barrel stave cone (y: 0.56 -> 1.12, tapering r: 0.56 -> 0.45) = 16 tris
  const upperBody = new THREE.CylinderGeometry(0.45, 0.56, 0.56, segs, 1, true);
  parts.push({ geo: upperBody, matrix: makeTransform(0, 0.84, 0), color: 0xeb242f });

  // 3) Top charred wood lid disc (y: 1.11, r: 0.45) = 8 tris
  const topLid = new THREE.CircleGeometry(0.45, segs);
  parts.push({
    geo: topLid,
    matrix: makeTransform(0, 1.115, 0, -Math.PI / 2, 0, 0),
    color: 0x5c3624,
  });

  // 4) Bottom & Top dark forged-iron hoops (16 + 16 = 32 tris)
  const botHoop = new THREE.CylinderGeometry(0.485, 0.465, 0.12, segs, 1, true);
  parts.push({ geo: botHoop, matrix: makeTransform(0, 0.13, 0), color: 0x262b36 });

  const topHoop = new THREE.CylinderGeometry(0.475, 0.495, 0.12, segs, 1, true);
  parts.push({ geo: topHoop, matrix: makeTransform(0, 1.00, 0), color: 0x262b36 });

  // 5) Wide bright yellow-gold hazard stripe wrapping the belly (16 tris)
  const hazardBand = new THREE.CylinderGeometry(0.565, 0.565, 0.30, segs, 1, true);
  parts.push({ geo: hazardBand, matrix: makeTransform(0, 0.56, 0), color: 0xffe033 });

  // 6) 4 diagonal dark-charcoal danger stripes stamped onto the yellow band (4 * 2 = 8 tris)
  const stripeQuad = new THREE.PlaneGeometry(0.11, 0.28);
  const stripeR = 0.578;
  for (let i = 0; i < 4; i += 1) {
    const ang = (i * Math.PI) / 2 + Math.PI / 8;
    const sx = Math.sin(ang) * stripeR;
    const sz = Math.cos(ang) * stripeR;
    parts.push({
      geo: stripeQuad,
      matrix: makeTransform(sx, 0.56, sz, 0, ang, 0.44),
      color: 0x1a1d24,
    });
  }

  // 7) Curved 2-segment smoldering rope fuse sticking out the top lid (8 + 8 = 16 tris)
  const fuseSeg1 = new THREE.CylinderGeometry(0.045, 0.058, 0.26, 4, 1, true);
  parts.push({
    geo: fuseSeg1,
    matrix: makeTransform(0.03, 1.23, 0, 0, 0, -0.22),
    color: 0xd9b882,
  });

  const fuseSeg2 = new THREE.CylinderGeometry(0.036, 0.046, 0.24, 4, 1, true);
  parts.push({
    geo: fuseSeg2,
    matrix: makeTransform(0.14, 1.41, 0, 0, 0, -0.78),
    color: 0x45352b,
  });

  const merged = mergeColoredParts(parts);

  // Clean up temporary part geometries
  lowerBody.dispose();
  upperBody.dispose();
  topLid.dispose();
  botHoop.dispose();
  topHoop.dispose();
  hazardBand.dispose();
  stripeQuad.dispose();
  fuseSeg1.dispose();
  fuseSeg2.dispose();

  return merged;
}

function createInstancedMesh(geometry, material, maxCount, name) {
  const mesh = new THREE.InstancedMesh(geometry, material, maxCount);
  mesh.name = name;
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  // Strictly ZERO shadow flags for locked 60 FPS on mobile
  mesh.castShadow = false;
  mesh.receiveShadow = false;

  for (let i = 0; i < maxCount; i += 1) {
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

export function createKegs({ scene, state, events, map } = {}) {
  const group = new THREE.Group();
  group.name = 'PowderKegsGroup';
  if (scene) {
    scene.add(group);
  }

  // --- Shared Instanced Visuals (<= 624 tris worst-case, 0 shadow flags, 4 tiny draw calls) ---
  // 1) Keg bodies: 112 tris * 4 = 448 tris max
  const kegGeo = buildKegGeometry();
  const kegMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: true,
  });
  const kegMesh = createInstancedMesh(kegGeo, kegMat, MAX_KEGS, 'Kegs_Bodies');

  // 2) Sizzling fuse sparks: 4 tris * 16 = 64 tris max
  const sparkGeo = new THREE.TetrahedronGeometry(0.125, 0);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });
  const sparkMesh = createInstancedMesh(sparkGeo, sparkMat, MAX_SPARKS, 'Kegs_FuseSparks');

  // 3) Subtle ground danger rings: 20 tris * 4 = 80 tris max
  const ringGeo = new THREE.RingGeometry(0.76, 1.02, 10);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const ringMesh = createInstancedMesh(ringGeo, ringMat, MAX_KEGS, 'Kegs_DangerRings');

  // 4) Brief explosive fireball core flashes: 8 tris * 4 = 32 tris max
  const flashGeo = new THREE.OctahedronGeometry(1.0, 0);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    toneMapped: false,
  });
  const flashMesh = createInstancedMesh(flashGeo, flashMat, MAX_FLASHES, 'Kegs_BlastFlashes');

  group.add(kegMesh, sparkMesh, ringMesh, flashMesh);

  // --- Pre-allocated Keg & Blast Flash Pools (zero runtime allocations) ---
  let nextKegId = 1;
  const kegs = new Array(MAX_KEGS);
  const activeViewPool = new Array(MAX_KEGS);
  const activeView = [];

  for (let i = 0; i < MAX_KEGS; i += 1) {
    kegs[i] = {
      id: 0,
      status: KEG_INACTIVE,
      x: 0,
      y: 0,
      z: 12,
      yaw: 0,
      phase: i * 1.73,
      popTimer: 0,
      chainTimer: 0,
      chainDepth: 0,
    };
    activeViewPool[i] = {
      id: 0,
      x: 0,
      y: 0,
      z: 0,
      radius: DEFAULT_KEG_HIT_RADIUS,
      blastRadius: DEFAULT_BLAST_RADIUS,
      primed: false,
      active: true,
    };
  }

  const flashes = new Array(MAX_FLASHES);
  let flashCursor = 0;
  for (let i = 0; i < MAX_FLASHES; i += 1) {
    flashes[i] = {
      active: false,
      x: 0,
      y: 0,
      z: 0,
      age: 0,
      duration: FLASH_DURATION,
      maxScale: 2.8,
    };
  }

  // Cached latest references for event-driven triggers (king cleave, catapult boom, bomber explode)
  let lastHordeRef = null;
  let lastFxRef = null;
  let elapsed = 0;
  let disposed = false;

  // Pre-allocated scratch math objects (zero GC per frame)
  const _pos = new THREE.Vector3();
  const _scale = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _mat = new THREE.Matrix4();
  const _col = new THREE.Color();

  // --- Config & Blessing Helpers ---
  function getKegCfg() {
    return (CONFIG && CONFIG.KEG_CFG) || KEG_CFG || {};
  }

  function getChainDelay(cfg) {
    if (Number.isFinite(cfg.chainDelaySec) && cfg.chainDelaySec >= 0) return cfg.chainDelaySec;
    if (Number.isFinite(cfg.chainDelay) && cfg.chainDelay >= 0) return cfg.chainDelay;
    return DEFAULT_CHAIN_DELAY;
  }

  function getKingTriggerRadius(cfg) {
    if (Number.isFinite(cfg.triggerRadius) && cfg.triggerRadius > 0) return cfg.triggerRadius;
    if (Number.isFinite(cfg.kingTriggerRadius) && cfg.kingTriggerRadius > 0) return cfg.kingTriggerRadius;
    return DEFAULT_KING_TRIGGER_RADIUS;
  }

  function getBlastMult() {
    if (state) {
      if (Number.isFinite(state.blastRadiusMult) && state.blastRadiusMult > 0) {
        return state.blastRadiusMult;
      }
      if (
        state.blessingMods &&
        Number.isFinite(state.blessingMods.blastRadiusMult) &&
        state.blessingMods.blastRadiusMult > 0
      ) {
        return state.blessingMods.blastRadiusMult;
      }
      if (Array.isArray(state.activeBlessings) && state.activeBlessings.length > 0) {
        let stacks = 0;
        for (let i = 0; i < state.activeBlessings.length; i += 1) {
          const item = state.activeBlessings[i];
          const id = typeof item === 'string' ? item : item && item.id;
          if (id === 'mega_boulders') stacks += 1;
        }
        if (stacks > 0) return 1 + 0.45 * stacks;
      }
    }
    return 1.0;
  }

  function getGroundY(x, z) {
    if (map && typeof map.getGroundY === 'function') {
      const y = map.getGroundY(x, z);
      if (Number.isFinite(y)) return y;
    }
    if (z <= 1.0) return 2.0;
    if (z < 6.2) return 2.0 * (1 - (z - 1.0) / 5.2);
    return 0.0;
  }

  /**
   * Ensures every keg spawns cleanly inside the lower valley and strictly clear of tower_outpost.
   */
  function sanitizeSpawnSpot(rawX, rawZ) {
    let x = clamp(Number.isFinite(rawX) ? rawX : 0, -11.5, 5.2);
    let z = clamp(Number.isFinite(rawZ) ? rawZ : 12.5, 8.2, 21.0);

    const dx = x - OUTPOST_X;
    const dz = z - OUTPOST_Z;
    const dist = Math.hypot(dx, dz);
    if (dist < OUTPOST_CLEAR_R) {
      if (dist > 0.01) {
        x = OUTPOST_X + (dx / dist) * OUTPOST_CLEAR_R;
        z = OUTPOST_Z + (dz / dist) * OUTPOST_CLEAR_R;
      } else {
        x = OUTPOST_X - OUTPOST_CLEAR_R;
      }
      x = clamp(x, -11.5, 5.0);
      z = clamp(z, 8.2, 21.0);
    }

    return { x, y: getGroundY(x, z), z };
  }

  function spawnBlastFlash(x, y, z, blastRadius) {
    const f = flashes[flashCursor];
    flashCursor = (flashCursor + 1) % MAX_FLASHES;
    f.active = true;
    f.x = x;
    f.y = y + 0.65;
    f.z = z;
    f.age = 0;
    f.duration = FLASH_DURATION;
    f.maxScale = clamp(blastRadius * 0.56, 2.2, 4.4);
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

  function syncVisuals() {
    let kCount = 0;
    let sCount = 0;
    let rCount = 0;

    for (let i = 0; i < MAX_KEGS; i += 1) {
      const k = kegs[i];
      if (k.status === KEG_INACTIVE) continue;

      const isPrimed = k.status === KEG_PRIMED;
      const cfg = getKegCfg();
      const chainDelay = Math.max(0.01, getChainDelay(cfg));

      // Elastic pop-in bounce when spawned at wave start
      let scaleXZ = 1.0;
      let scaleY = 1.0;
      if (k.popTimer > 0) {
        const p = 1 - k.popTimer / POP_DURATION;
        const bounce = p < 0.6
          ? 0.2 + (p / 0.6) * 0.98
          : 1.18 - ((p - 0.6) / 0.4) * 0.18;
        scaleXZ = bounce;
        scaleY = bounce;
      }

      // Subtle breathing pulse when armed; rapid swelling + shake when chain-primed!
      let jitterX = 0;
      let jitterZ = 0;
      if (isPrimed) {
        const primeFrac = 1 - clamp(k.chainTimer / chainDelay, 0, 1);
        const swell = 1.0 + primeFrac * 0.36 + Math.sin(elapsed * 70 + i) * 0.06;
        scaleXZ *= swell;
        scaleY *= 1.0 + primeFrac * 0.22;
        jitterX = Math.sin(elapsed * 95 + i * 3) * 0.09;
        jitterZ = Math.cos(elapsed * 88 + i * 5) * 0.09;
      } else {
        const idlePulse = 1.0 + Math.sin(elapsed * 4.2 + k.phase) * 0.028;
        scaleXZ *= idlePulse;
        scaleY *= 2.0 - idlePulse;
      }

      // 1) Keg body instance
      _pos.set(k.x + jitterX, k.y, k.z + jitterZ);
      _euler.set(0, k.yaw, 0);
      _quat.setFromEuler(_euler);
      _scale.set(scaleXZ, scaleY, scaleXZ);
      _mat.compose(_pos, _quat, _scale);
      kegMesh.setMatrixAt(kCount, _mat);

      if (isPrimed) {
        const flash = 0.55 + 0.45 * Math.sin(elapsed * 55);
        _col.copy(COLOR_WHITE).lerp(COLOR_PRIMED_HOT, 0.55 + flash * 0.45);
        kegMesh.setColorAt(kCount, _col);
      } else {
        kegMesh.setColorAt(kCount, COLOR_WHITE);
      }
      kCount += 1;

      // 2) Sizzling fuse tip sparks (4 tiny tetrahedrons dancing above the curved fuse tip)
      const cosY = Math.cos(k.yaw);
      const sinY = Math.sin(k.yaw);
      const tipLocalX = 0.24 * scaleXZ;
      const tipX = k.x + jitterX + tipLocalX * cosY;
      const tipY = k.y + 1.50 * scaleY;
      const tipZ = k.z + jitterZ - tipLocalX * sinY;

      for (let s = 0; s < SPARKS_PER_KEG; s += 1) {
        const cycle = (elapsed * (isPrimed ? 7.5 : 3.8) + k.phase + s * 0.25) % 1;
        const ang = s * 1.57 + elapsed * 9.5 + k.phase;
        const spread = (isPrimed ? 0.42 : 0.24) * cycle;
        const sx = tipX + Math.cos(ang) * spread;
        const sy = tipY + cycle * (isPrimed ? 0.72 : 0.42) - cycle * cycle * 0.22;
        const sz = tipZ + Math.sin(ang) * spread;
        const spScale = (isPrimed ? 1.45 : 0.95) * (1 - cycle * 0.75);

        _pos.set(sx, sy, sz);
        _euler.set(elapsed * 14 + s, elapsed * 11 + i, s * 1.2);
        _quat.setFromEuler(_euler);
        _scale.setScalar(Math.max(0.05, spScale));
        _mat.compose(_pos, _quat, _scale);
        sparkMesh.setMatrixAt(sCount, _mat);

        _col.copy(COLOR_SPARK_YELLOW).lerp(COLOR_SPARK_ORANGE, cycle);
        sparkMesh.setColorAt(sCount, _col);
        sCount += 1;
      }

      // 3) Ground danger highlight ring
      const ringPulse = isPrimed
        ? 1.15 + 0.35 * Math.sin(elapsed * 45)
        : 0.94 + 0.10 * Math.sin(elapsed * 4.5 + k.phase);
      _pos.set(k.x, k.y + 0.06, k.z);
      _euler.set(0, elapsed * (isPrimed ? 3.5 : 0.9) + k.phase, 0);
      _quat.setFromEuler(_euler);
      _scale.set(ringPulse, 1, ringPulse);
      _mat.compose(_pos, _quat, _scale);
      ringMesh.setMatrixAt(rCount, _mat);
      ringMesh.setColorAt(rCount, isPrimed ? COLOR_RING_PRIMED : COLOR_RING_IDLE);
      rCount += 1;
    }

    // 4) Brief expanding explosion fireball cores
    let fCount = 0;
    for (let i = 0; i < MAX_FLASHES; i += 1) {
      const f = flashes[i];
      if (!f.active) continue;
      const t = clamp(f.age / f.duration, 0, 1);
      const easeOut = 1 - (1 - t) * (1 - t);
      const s = (0.35 + easeOut * f.maxScale) * (t > 0.65 ? Math.max(0.05, 1 - (t - 0.65) / 0.35) : 1);

      _pos.set(f.x, f.y + easeOut * 0.65, f.z);
      _euler.set(t * 5.2 + i, t * 7.4 + i * 1.9, t * 4.1);
      _quat.setFromEuler(_euler);
      _scale.set(s, s * 0.85, s);
      _mat.compose(_pos, _quat, _scale);
      flashMesh.setMatrixAt(fCount, _mat);

      _col.copy(COLOR_FLASH_CORE).lerp(COLOR_FLASH_OUTER, t);
      flashMesh.setColorAt(fCount, _col);
      fCount += 1;
    }

    commitMesh(kegMesh, kCount);
    commitMesh(sparkMesh, sCount);
    commitMesh(ringMesh, rCount);
    commitMesh(flashMesh, fCount);
  }

  // --- Core Detonation & Chain Reaction ---
  function detonateKeg(keg, horde, combatFx, isChain = false) {
    if (!keg || keg.status === KEG_INACTIVE) return false;

    const kx = keg.x;
    const ky = keg.y;
    const kz = keg.z;
    const kegId = keg.id;
    const depth = keg.chainDepth;

    // Deactivate BEFORE callbacks/events so re-entrant events (e.g. bomber:explode) never loop!
    keg.status = KEG_INACTIVE;
    keg.chainTimer = 0;

    const cfg = getKegCfg();
    const baseRadius = Number.isFinite(cfg.blastRadius) ? cfg.blastRadius : DEFAULT_BLAST_RADIUS;
    const blastMult = getBlastMult();
    const radius = baseRadius * blastMult;
    const damage = Number.isFinite(cfg.damage) ? cfg.damage : DEFAULT_BLAST_DAMAGE;
    const knockback = Number.isFinite(cfg.knockback) ? cfg.knockback : DEFAULT_BLAST_KNOCKBACK;
    const chainDelay = getChainDelay(cfg);

    const activeHorde = horde || lastHordeRef;
    const activeFx = combatFx || lastFxRef;

    // 1) Massive AoE blast against red horde (and boss if in blast!)
    const killsBefore = state && Number.isFinite(state.kills) ? state.kills : 0;
    let hits = 0;
    if (activeHorde && typeof activeHorde.damageArea === 'function') {
      hits = activeHorde.damageArea(kx, kz, radius, damage, knockback, activeFx) || 0;
    }
    const killsAfter = state && Number.isFinite(state.kills) ? state.kills : killsBefore;
    const kills = Math.max(0, killsAfter - killsBefore) || (Number.isFinite(hits) ? hits : 0);

    // 2) Fiery shockwave rings + 22 explosion particles + brief 3D fireball puff
    spawnBlastFlash(kx, ky, kz, radius);
    if (activeFx) {
      if (typeof activeFx.spawnSlashRing === 'function') {
        activeFx.spawnSlashRing(kx, ky + 0.22, kz, radius, 0xff5414);
        activeFx.spawnSlashRing(kx, ky + 0.34, kz, radius * 0.62, 0xffd23f);
      }
      if (typeof activeFx.spawnBurst === 'function') {
        activeFx.spawnBurst(kx, ky + 0.62, kz, 0xff4514, 14, 9.4);
        activeFx.spawnBurst(kx, ky + 0.78, kz, 0xffd23f, 8, 7.6);
      }
    }

    // 3) Fountain of 4-6 live golden coins for the player to vacuum!
    const coinMin = Number.isFinite(cfg.coinMin) ? cfg.coinMin : DEFAULT_COIN_MIN;
    const coinMax = Number.isFinite(cfg.coinMax) ? cfg.coinMax : DEFAULT_COIN_MAX;
    const coinCount = coinMin + Math.floor(Math.random() * Math.max(1, coinMax - coinMin + 1));
    if (activeFx && typeof activeFx.spawnCoin === 'function') {
      for (let c = 0; c < coinCount; c += 1) {
        const ang = (c / coinCount) * Math.PI * 2 + Math.random() * 0.5;
        const dist = 0.35 + Math.random() * 0.45;
        activeFx.spawnCoin(
          kx + Math.cos(ang) * dist,
          ky + 0.65,
          kz + Math.sin(ang) * dist,
          1
        );
      }
    }

    // 4) Trigger 0.15s delayed chain detonation on neighboring armed kegs!
    const chainRange = radius + 0.9;
    const chainRangeSq = chainRange * chainRange;
    for (let i = 0; i < MAX_KEGS; i += 1) {
      const other = kegs[i];
      if (other.status !== KEG_ARMED) continue;
      const dx = other.x - kx;
      const dz = other.z - kz;
      if (dx * dx + dz * dz <= chainRangeSq) {
        other.status = KEG_PRIMED;
        other.chainTimer = chainDelay;
        other.chainDepth = depth + 1;
      }
    }

    // 5) Emit 'keg:explode' for camera shake, explosion SFX & "ПОДРЫВ!" popup
    if (events && typeof events.emit === 'function') {
      const evName = (EVENTS && EVENTS.KEG_EXPLODE) || 'keg:explode';
      events.emit(evName, {
        id: kegId,
        x: kx,
        y: ky + 0.6,
        z: kz,
        radius,
        damage,
        hits,
        kills,
        coins: coinCount,
        isChain: Boolean(isChain),
        chainDepth: depth,
      });
    }

    return true;
  }

  function primeKegsNear(x, z, r = 4.2, delay = DEFAULT_CHAIN_DELAY) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
    const rad = Math.max(0.5, Number.isFinite(r) ? r : 4.2) + DEFAULT_KEG_HIT_RADIUS;
    const radSq = rad * rad;
    let primed = 0;
    for (let i = 0; i < MAX_KEGS; i += 1) {
      const k = kegs[i];
      if (k.status !== KEG_ARMED) continue;
      const dx = k.x - x;
      const dz = k.z - z;
      if (dx * dx + dz * dz <= radSq) {
        k.status = KEG_PRIMED;
        k.chainTimer = Math.max(0.01, Number.isFinite(delay) ? delay : DEFAULT_CHAIN_DELAY);
        k.chainDepth = 1;
        primed += 1;
      }
    }
    return primed;
  }

  // --- Public API ---

  /**
   * Spawns 2-3 powder kegs in strategic lower-valley & stair-foot choke points for the wave.
   */
  function spawnForWave(waveNum = 1) {
    const w = Math.max(1, Math.floor(Number(waveNum) || 1));

    // Clear previous wave's unexploded kegs cleanly so count stays 2-3 (strict <= 650 tris)
    for (let i = 0; i < MAX_KEGS; i += 1) {
      kegs[i].status = KEG_INACTIVE;
      kegs[i].chainTimer = 0;
      kegs[i].chainDepth = 0;
    }

    const cfg = getKegCfg();
    const waveDef = Array.isArray(WAVES) && WAVES[w - 1] ? WAVES[w - 1] : null;
    const minKegs = Number.isFinite(cfg.minPerWave) ? cfg.minPerWave : 2;
    const maxKegs = Number.isFinite(cfg.maxPerWave) ? cfg.maxPerWave : 3;
    const targetCount = clamp(
      Number.isFinite(waveDef?.kegCount) ? waveDef.kegCount : (w <= 2 ? minKegs : maxKegs),
      1,
      MAX_KEGS
    );

    let spots = null;
    if (Array.isArray(cfg.spawnSpots) && cfg.spawnSpots.length >= 2) {
      const poolSpots = cfg.spawnSpots;
      // Curated tactical subsets over KEG_CFG.spawnSpots:
      // Wave 1-2: front stair flanks (0,1); Wave 3+: includes juicy chain-reaction pairs (2,4) & (0,3)!
      const patterns = [
        [0, 1],
        [0, 1, 2],
        [0, 2, 4],
        [0, 1, 3],
        [1, 2, 4],
        [0, 3, 2],
        [0, 2, 4],
      ];
      const pat = patterns[(w - 1) % patterns.length];
      spots = [];
      for (let i = 0; i < pat.length && spots.length < targetCount; i += 1) {
        const spot = poolSpots[pat[i] % poolSpots.length];
        if (spot) spots.push(spot);
      }
      for (let i = 0; i < poolSpots.length && spots.length < targetCount; i += 1) {
        if (!spots.includes(poolSpots[i])) spots.push(poolSpots[i]);
      }
    } else {
      const idx = w <= WAVE_FORMATIONS.length
        ? w - 1
        : 1 + ((w - 2) % (WAVE_FORMATIONS.length - 1));
      spots = WAVE_FORMATIONS[idx].slice(0, targetCount);
    }

    const count = Math.min(MAX_KEGS, spots.length);
    for (let i = 0; i < count; i += 1) {
      const raw = spots[i];
      const pos = sanitizeSpawnSpot(raw.x, raw.z);
      const k = kegs[i];
      k.id = nextKegId++;
      k.status = KEG_ARMED;
      k.x = pos.x;
      k.y = pos.y;
      k.z = pos.z;
      k.yaw = ((w * 1.1 + i * 2.15) % (Math.PI * 2));
      k.phase = i * 2.09 + w * 0.7;
      k.popTimer = POP_DURATION;
      k.chainTimer = 0;
      k.chainDepth = 0;
    }

    syncVisuals();
    return getActiveKegs();
  }

  /**
   * Checks whether an arrow, boulder, meteor, or slash at (x, z) within radius r hits any live keg.
   * Detonates hit keg(s) immediately and returns true if any keg was detonated.
   */
  function hitKegNear(x, z, r = 1.6, combatFx, horde) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const fx = combatFx || lastFxRef;
    const hd = horde || lastHordeRef;
    const hitR = Math.max(0.2, Number.isFinite(r) ? r : 1.6) + DEFAULT_KEG_HIT_RADIUS;
    const hitRSq = hitR * hitR;

    let exploded = false;
    for (let i = 0; i < MAX_KEGS; i += 1) {
      const k = kegs[i];
      if (k.status === KEG_INACTIVE) continue;
      const dx = k.x - x;
      const dz = k.z - z;
      if (dx * dx + dz * dz <= hitRSq) {
        if (detonateKeg(k, hd, fx, false)) {
          exploded = true;
        }
      }
    }

    if (exploded) {
      syncVisuals();
    }
    return exploded;
  }

  /**
   * Zero-GC live snapshot of armed/primed kegs (used by input.js ?demo=1 AI & combat checks).
   */
  function getActiveKegs() {
    const cfg = getKegCfg();
    const baseRadius = Number.isFinite(cfg.blastRadius) ? cfg.blastRadius : DEFAULT_BLAST_RADIUS;
    const effBlastRadius = baseRadius * getBlastMult();

    let count = 0;
    for (let i = 0; i < MAX_KEGS; i += 1) {
      const k = kegs[i];
      if (k.status === KEG_INACTIVE) continue;
      const v = activeViewPool[count];
      v.id = k.id;
      v.x = k.x;
      v.y = k.y;
      v.z = k.z;
      v.radius = DEFAULT_KEG_HIT_RADIUS;
      v.blastRadius = effBlastRadius;
      v.primed = k.status === KEG_PRIMED;
      v.active = true;
      activeView[count] = v;
      count += 1;
    }
    activeView.length = count;
    return activeView;
  }

  function update(rawDt, kingPos, horde, combatFx) {
    if (disposed) return;
    if (horde) lastHordeRef = horde;
    if (combatFx) lastFxRef = combatFx;

    if (state && state.phase === 'paused') return;

    const dt = Number.isFinite(rawDt) ? clamp(rawDt, 0, 0.06) : 0.016;
    if (dt <= 0) {
      syncVisuals();
      return;
    }

    elapsed += dt;

    // 1) Tick brief 3D explosion fireball flashes
    for (let i = 0; i < MAX_FLASHES; i += 1) {
      const f = flashes[i];
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.duration) {
        f.active = false;
      }
    }

    const isPlaying = !state || !state.phase || state.phase === 'playing';
    const cfg = getKegCfg();
    const kingTriggerR = getKingTriggerRadius(cfg);
    const kingTriggerRSq = kingTriggerR * kingTriggerR;

    const kingAlive = Boolean(
      isPlaying &&
        kingPos &&
        Number.isFinite(kingPos.x) &&
        Number.isFinite(kingPos.z) &&
        !(state && state.kingRespawnTimer > 0) &&
        !(state && Number.isFinite(state.kingHp) && state.kingHp <= 0)
    );

    // 2) Update keg pop-in, chain timers & King strike/proximity trigger (r = 2.8)
    for (let i = 0; i < MAX_KEGS; i += 1) {
      const k = kegs[i];
      if (k.status === KEG_INACTIVE) continue;

      if (k.popTimer > 0) {
        k.popTimer = Math.max(0, k.popTimer - dt);
      }

      if (k.status === KEG_PRIMED) {
        k.chainTimer -= dt;
        if (k.chainTimer <= 0) {
          detonateKeg(k, horde || lastHordeRef, combatFx || lastFxRef, true);
        }
        continue;
      }

      if (kingAlive && k.status === KEG_ARMED) {
        const dx = kingPos.x - k.x;
        const dz = kingPos.z - k.z;
        if (dx * dx + dz * dz <= kingTriggerRSq) {
          const ky = Number.isFinite(kingPos.y) ? kingPos.y : getGroundY(kingPos.x, kingPos.z);
          if (Math.abs(ky - k.y) <= 2.4) {
            detonateKeg(k, horde || lastHordeRef, combatFx || lastFxRef, false);
          }
        }
      }
    }

    // 3) Pack & upload GPU instance matrices (zero alloc)
    syncVisuals();
  }

  // --- EventBus Auto-Subscriptions (chain triggers from King, Boulders, Meteors & Bombers) ---
  const unsubs = [];
  function bind(evName, fn) {
    if (!events || typeof events.on !== 'function' || !evName) return;
    const u = events.on(evName, fn);
    if (typeof u === 'function') unsubs.push(u);
  }

  bind((EVENTS && EVENTS.KING_CLEAVE) || 'king:cleave', (p) => {
    if (!p || (state && state.phase !== 'playing')) return;
    hitKegNear(p.x, p.z, Number.isFinite(p.radius) ? p.radius : 3.2, lastFxRef, lastHordeRef);
  });

  bind((EVENTS && EVENTS.KING_WHIRLWIND) || 'king:whirlwind', (p) => {
    if (!p || (state && state.phase !== 'playing')) return;
    hitKegNear(p.x, p.z, Number.isFinite(p.radius) ? p.radius : 4.8, lastFxRef, lastHordeRef);
  });

  bind((EVENTS && EVENTS.CATAPULT_BOOM) || 'catapult:boom', (p) => {
    if (!p || (state && state.phase !== 'playing')) return;
    hitKegNear(p.x, p.z, Number.isFinite(p.radius) ? p.radius : 3.8, lastFxRef, lastHordeRef);
  });

  bind((EVENTS && EVENTS.METEOR_IMPACT) || 'meteor:impact', (p) => {
    if (!p || (state && state.phase !== 'playing')) return;
    hitKegNear(p.x, p.z, Number.isFinite(p.radius) ? p.radius : 4.6, lastFxRef, lastHordeRef);
  });

  bind((EVENTS && EVENTS.BOMBER_EXPLODE) || 'bomber:explode', (p) => {
    if (!p || (state && state.phase !== 'playing')) return;
    const cfg = getKegCfg();
    primeKegsNear(p.x, p.z, Number.isFinite(p.radius) ? p.radius : 4.2, getChainDelay(cfg));
  });

  bind((EVENTS && EVENTS.TRAP_IGNITE) || 'trap:ignite', (p) => {
    if (!p || (state && state.phase !== 'playing')) return;
    const cfg = getKegCfg();
    primeKegsNear(p.x, p.z, Number.isFinite(p.radius) ? p.radius : 3.6, getChainDelay(cfg));
  });

  function reset() {
    for (let i = 0; i < MAX_KEGS; i += 1) {
      kegs[i].status = KEG_INACTIVE;
      kegs[i].popTimer = 0;
      kegs[i].chainTimer = 0;
      kegs[i].chainDepth = 0;
    }
    for (let i = 0; i < MAX_FLASHES; i += 1) {
      flashes[i].active = false;
      flashes[i].age = 0;
    }
    activeView.length = 0;
    elapsed = 0;
    flashCursor = 0;

    kegMesh.count = 0;
    kegMesh.visible = false;
    sparkMesh.count = 0;
    sparkMesh.visible = false;
    ringMesh.count = 0;
    ringMesh.visible = false;
    flashMesh.count = 0;
    flashMesh.visible = false;
  }

  function getStats() {
    let activeCount = 0;
    let primedCount = 0;
    for (let i = 0; i < MAX_KEGS; i += 1) {
      if (kegs[i].status === KEG_ARMED) activeCount += 1;
      else if (kegs[i].status === KEG_PRIMED) {
        activeCount += 1;
        primedCount += 1;
      }
    }
    const kegTris = kegGeo.attributes.position.count / 3;
    const sparkTris = sparkGeo.index ? sparkGeo.index.count / 3 : sparkGeo.attributes.position.count / 3;
    const ringTris = ringGeo.index ? ringGeo.index.count / 3 : ringGeo.attributes.position.count / 3;
    const flashTris = flashGeo.index ? flashGeo.index.count / 3 : flashGeo.attributes.position.count / 3;

    return {
      activeCount,
      primedCount,
      maxKegs: MAX_KEGS,
      drawCalls: activeCount > 0 ? 3 : 0,
      trisPerKeg: kegTris,
      liveTris: Math.round(activeCount * (kegTris + SPARKS_PER_KEG * sparkTris + ringTris)),
      maxWorstCaseTris: Math.round(
        MAX_KEGS * (kegTris + SPARKS_PER_KEG * sparkTris + ringTris) + MAX_FLASHES * flashTris
      ),
      shadowCasters: 0,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    reset();
    for (let i = 0; i < unsubs.length; i += 1) {
      try {
        unsubs[i]();
      } catch {
        // ignore
      }
    }
    unsubs.length = 0;

    if (scene && group.parent === scene) {
      scene.remove(group);
    }
    kegGeo.dispose();
    kegMat.dispose();
    sparkGeo.dispose();
    sparkMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    flashGeo.dispose();
    flashMat.dispose();
  }

  return {
    spawnForWave,
    hitKegNear,
    getActiveKegs,
    update,
    reset,
    dispose,
    getStats,
    group,
  };
}

export default createKegs;
