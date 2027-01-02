// Throne Rush v2 («Война за трон») — 4-Tier Sculpted Low-Poly Boss Rigs & Animation
// Mobile-first 60 FPS: strictly <= 660 tris per tier, MeshLambertMaterial / MeshBasicMaterial, 0 shadow flags!
// Features: pulsing fiery chest coreMesh, multi-layered crimson-gold pauldrons & crown-helms,
// 3-layer blazing cleaver swords (white-hot core + fiery crimson edge + outer flame aura + 183° slashArc),
// and sharp animated crimson ground telegraphRing + filling windup ring + molten impactCracks!
import * as THREE from '../../vendor/three.module.min.js';

const TIER_META = {
  1: {
    tier: 1,
    id: 'crimson_ogre',
    name: 'Crimson Cleaver Ogre',
    ruName: 'АЛЫЙ ОГР-ТЕСАК',
    defaultScale: 2.8,
    dualBlade: false,
    telegraphColor: 0xff2030,
    crackCoreColor: 0xff5a18,
    coreColor: 0xff6218,
    coreEmissive: 0xff480c,
    bladeEmissive: 0xffccd0,
    bladeAuraColor: 0xff4518,
    eyeColor: 0xffdc55,
  },
  2: {
    tier: 2,
    id: 'iron_warlord',
    name: 'Iron Siege Ram',
    ruName: 'ЖЕЛЕЗНЫЙ ТАРАН',
    defaultScale: 3.0,
    dualBlade: false,
    telegraphColor: 0xff3b14,
    crackCoreColor: 0xff7b1c,
    coreColor: 0xff7a18,
    coreEmissive: 0xff5208,
    bladeEmissive: 0xffc09c,
    bladeAuraColor: 0xff5e14,
    eyeColor: 0xff941a,
  },
  3: {
    tier: 3,
    id: 'blood_titan',
    name: 'Crimson Executioner',
    ruName: 'БАГРОВЫЙ ПАЛАЧ',
    defaultScale: 3.15,
    dualBlade: false,
    telegraphColor: 0xff1638,
    crackCoreColor: 0xff3858,
    coreColor: 0xff3248,
    coreEmissive: 0xff1c36,
    bladeEmissive: 0xffe0e8,
    bladeAuraColor: 0xff2448,
    eyeColor: 0xfff2a6,
  },
  4: {
    tier: 4,
    id: 'horde_overlord',
    name: 'Colossal Horde Emperor',
    ruName: 'КОЛОССАЛЬНЫЙ ИМПЕРАТОР ОРДЫ',
    defaultScale: 3.4,
    dualBlade: true,
    telegraphColor: 0xff1e2a,
    crackCoreColor: 0xff9218,
    coreColor: 0xffa624,
    coreEmissive: 0xff6412,
    bladeEmissive: 0xffe8b8,
    bladeAuraColor: 0xff6a14,
    eyeColor: 0xffffff,
  },
};

const ID_TO_TIER = {
  crimson_ogre: 1,
  iron_warlord: 2,
  iron_ram: 2,
  blood_titan: 3,
  crimson_executioner: 3,
  horde_overlord: 4,
  horde_emperor: 4,
  colossal_emperor: 4,
};

const _tmpMat4 = new THREE.Matrix4();
const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpScale = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _enrageCoreColor = new THREE.Color(0xfff2a8);

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function resolveTier(tierInput) {
  if (typeof tierInput === 'string') {
    const key = tierInput.trim().toLowerCase();
    if (ID_TO_TIER[key]) return ID_TO_TIER[key];
    const parsed = Number(key);
    if (Number.isFinite(parsed)) return clamp(Math.round(parsed), 1, 4);
    return 1;
  }
  if (Number.isFinite(tierInput)) {
    return clamp(Math.round(tierInput), 1, 4);
  }
  return 1;
}

/**
 * Merges primitive descriptors into a single vertex-colored non-indexed BufferGeometry
 * and disposes every source geometry cleanly after baking transforms.
 */
function mergeColoredParts(parts) {
  const converted = [];
  let totalVerts = 0;

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const src = p.geom.index ? p.geom.toNonIndexed() : p.geom.clone();
    p.geom.dispose();

    _tmpEuler.set(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ');
    _tmpQuat.setFromEuler(_tmpEuler);
    _tmpPos.set(p.tx || 0, p.ty || 0, p.tz || 0);
    _tmpScale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
    _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
    src.applyMatrix4(_tmpMat4);

    if (!src.attributes.normal) src.computeVertexNormals();

    const count = src.attributes.position.count;
    totalVerts += count;
    converted.push({ geom: src, color: p.color ?? 0xffffff, count });
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  let vOffset = 0;
  for (let i = 0; i < converted.length; i++) {
    const { geom, color, count } = converted[i];
    positions.set(geom.attributes.position.array, vOffset * 3);
    normals.set(geom.attributes.normal.array, vOffset * 3);

    _tmpColor.setHex(color);
    for (let v = 0; v < count; v++) {
      const ci = (vOffset + v) * 3;
      colors[ci] = _tmpColor.r;
      colors[ci + 1] = _tmpColor.g;
      colors[ci + 2] = _tmpColor.b;
    }
    vOffset += count;
    geom.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return merged;
}

function makeNoShadowMesh(geom, mat, name = '') {
  const m = new THREE.Mesh(geom, mat);
  if (name) m.name = name;
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

function countGeometryTris(geom) {
  if (!geom || !geom.attributes || !geom.attributes.position) return 0;
  return geom.index
    ? Math.round(geom.index.count / 3)
    : Math.round(geom.attributes.position.count / 3);
}

/**
 * Faceted pulsing fiery chest reactor core (16 tris: central magma crystal + golden inner diamond).
 */
function buildChestCoreGeom(coreHex) {
  return mergeColoredParts([
    { geom: new THREE.OctahedronGeometry(0.165, 0), color: coreHex, sx: 1.0, sy: 1.15, sz: 0.72 },
    { geom: new THREE.OctahedronGeometry(0.105, 0), color: 0xfff4d0, tz: 0.06, sx: 0.9, sy: 1.0, sz: 0.6 },
  ]);
}

/**
 * Long 183° glowing 3-stop cleave slash arc (32 tris: vivid crimson inner trail -> orange mid -> pure white edge!).
 */
function buildSlashArcGeom(innerR, outerR, spanRad, innerHex, midHex, outerHex) {
  const raw = new THREE.RingGeometry(innerR, outerR, 16, 1, -spanRad * 0.5, spanRad);
  raw.rotateX(-Math.PI / 2);
  const geom = raw.toNonIndexed();
  raw.dispose();

  const pos = geom.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const cIn = new THREE.Color(innerHex);
  const cMid = new THREE.Color(midHex);
  const cOut = new THREE.Color(outerHex);
  const cMix = new THREE.Color();
  const invSpan = 1 / Math.max(0.001, outerR - innerR);

  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    const t = clamp((r - innerR) * invSpan, 0, 1);
    if (t < 0.52) {
      cMix.copy(cIn).lerp(cMid, t / 0.52);
    } else {
      cMix.copy(cMid).lerp(cOut, (t - 0.52) / 0.48);
    }
    cols[i * 3] = cMix.r;
    cols[i * 3 + 1] = cMix.g;
    cols[i * 3 + 2] = cMix.b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return geom;
}

/**
 * Crisp outer crimson telegraph ring (32 tris).
 */
function buildTelegraphRingGeom(innerR, outerR) {
  const geom = new THREE.RingGeometry(innerR, outerR, 16, 1);
  geom.rotateX(-Math.PI / 2);
  return geom;
}

/**
 * Inner expanding windup pulse ring (28 tris) showing exact impact timing!
 */
function buildTelegraphInnerGeom(innerR, outerR) {
  const geom = new THREE.RingGeometry(innerR, outerR, 14, 1);
  geom.rotateX(-Math.PI / 2);
  return geom;
}

/**
 * Jagged radial molten ground impact cracks under the boss (24 tris: 6 angled zigzag fissure rays!).
 * Vertex colors transition from blazing molten orange-red near center to dark fractured obsidian tips!
 */
function buildImpactCracksGeom(maxRadius, moltenHex) {
  const rays = 6;
  const trisPerRay = 4;
  const totalVerts = rays * trisPerRay * 3;
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  const cCore = new THREE.Color(0xfff0b8);
  const cMid = new THREE.Color(moltenHex);
  const cTip = new THREE.Color(0x2c090e);

  let vi = 0;
  function pushTri(a, b, c, ca, cb, cc) {
    const pts = [a, b, c];
    const cols = [ca, cb, cc];
    for (let k = 0; k < 3; k++) {
      const o = vi * 3;
      positions[o] = pts[k][0];
      positions[o + 1] = 0;
      positions[o + 2] = pts[k][1];
      normals[o] = 0;
      normals[o + 1] = 1;
      normals[o + 2] = 0;
      colors[o] = cols[k].r;
      colors[o + 1] = cols[k].g;
      colors[o + 2] = cols[k].b;
      vi++;
    }
  }

  for (let i = 0; i < rays; i++) {
    const baseAngle = (i / rays) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.1);
    const len = maxRadius * (i % 2 === 0 ? 1.0 : 0.84);
    const r0 = 0.24;
    const r1 = len * 0.56;
    const r2 = len;

    const a0 = baseAngle;
    const a1 = baseAngle + (i % 2 === 0 ? 0.16 : -0.16);
    const a2 = baseAngle + (i % 2 === 0 ? -0.06 : 0.08);

    const w0 = 0.11;
    const w1 = 0.085;
    const p0L = [Math.cos(a0) * r0 - Math.sin(a0) * w0, Math.sin(a0) * r0 + Math.cos(a0) * w0];
    const p0R = [Math.cos(a0) * r0 + Math.sin(a0) * w0, Math.sin(a0) * r0 - Math.cos(a0) * w0];
    const p1L = [Math.cos(a1) * r1 - Math.sin(a1) * w1, Math.sin(a1) * r1 + Math.cos(a1) * w1];
    const p1R = [Math.cos(a1) * r1 + Math.sin(a1) * w1, Math.sin(a1) * r1 - Math.cos(a1) * w1];
    const pTip = [Math.cos(a2) * r2, Math.sin(a2) * r2];

    // Secondary forked crack branch off the mid-elbow!
    const bAngle = a1 + (i % 2 === 0 ? -0.52 : 0.52);
    const bLen = len * 0.42;
    const pBranch = [
      Math.cos(a1) * r1 + Math.cos(bAngle) * bLen,
      Math.sin(a1) * r1 + Math.sin(bAngle) * bLen,
    ];

    // Segment 1 (inner molten fissure quad = 2 tris)
    pushTri(p0L, p1L, p1R, cCore, cMid, cMid);
    pushTri(p0L, p1R, p0R, cCore, cMid, cCore);
    // Segment 2 (tapered main fissure tip = 1 tri)
    pushTri(p1L, pTip, p1R, cMid, cTip, cMid);
    // Segment 3 (jagged side branch = 1 tri)
    pushTri(p1L, p1R, pBranch, cMid, cMid, cTip);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geom;
}

function buildContactShadowGeom(radius) {
  const geom = new THREE.CircleGeometry(radius, 10);
  geom.rotateX(-Math.PI / 2);
  return geom;
}

/**
 * Builds a 3-layer blazing cleaver sword:
 *  - Solid 2-tone core+edge geometry (pure blazing white inner core + fiery orange-crimson outer blade + wicked hook tip)
 *  - Outer translucent additive flame aura sheath (bladeAuraGeom) so the blade genuinely glows!
 */
function buildThreeLayerCleaver(length = 1.62, spineHex = 0xff241c, edgeHex = 0xff6e18) {
  const halfLen = length * 0.5;
  const zMid = 0.42 + halfLen;
  const zTip = 0.42 + length + 0.14;

  const bladeGeom = mergeColoredParts([
    // Layer 2: Fiery orange-crimson wide notched cleaver blade body (12 tris)
    { geom: new THREE.BoxGeometry(0.11, 0.34, length), color: spineHex, ty: -0.54, tz: zMid },
    // Layer 1: Razor-bright pure white-hot central core + cutting edge (12+12 = 24 tris)
    { geom: new THREE.BoxGeometry(0.135, 0.12, length * 0.94), color: 0xffffff, ty: -0.54, tz: zMid },
    { geom: new THREE.BoxGeometry(0.085, 0.15, length + 0.10), color: 0xfff8f4, ty: -0.71, tz: zMid + 0.05 },
    // Wicked flaring glowing cleaver hook tip (6 tris)
    {
      geom: new THREE.ConeGeometry(0.26, 0.54, 4),
      color: 0xffffff,
      sx: 0.28,
      sy: 1.0,
      sz: 1.32,
      rx: Math.PI / 2 + 0.14,
      ty: -0.64,
      tz: zTip,
    },
  ]);

  // Layer 3: Sleek translucent outer flame aura sheath wrapping the blade (16 tris)
  const auraGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.24, 0.52, length + 0.16), color: edgeHex, ty: -0.58, tz: zMid + 0.04 },
    {
      geom: new THREE.ConeGeometry(0.34, 0.62, 4, 1, true),
      color: 0xffd27a,
      sx: 0.36,
      rx: Math.PI / 2 + 0.14,
      ty: -0.64,
      tz: zTip + 0.10,
    },
  ]);

  return { bladeGeom, auraGeom };
}

// ============================================================================
// TIER 1: АЛЫЙ ОГР-ТЕСАК (Crimson Cleaver Ogre — Multi-Layered Pauldrons & Crown-Helm!)
// ============================================================================
function buildTier1Geoms() {
  const RED_MAIN = 0xd41620;
  const RED_DARK = 0x8a0c16;
  const BELT_BLACK = 0x1a1b22;
  const STEEL = 0x4b5364;
  const STEEL_LIGHT = 0x9aa4b6;
  const GOLD = 0xffd23f;
  const HORN_BASE = 0xd8cbb6;
  const HORN_TIP = 0xf7f1e6;

  // 1) Broad Crimson Armored Torso + Recessed Core Bezel + Multi-Layer Crimson-Gold Pauldrons (150 tris)
  const bodyGeom = mergeColoredParts([
    // Broad muscular crimson chest & recessed iron core socket (12+12+12)
    { geom: new THREE.BoxGeometry(0.94, 0.74, 0.58), color: RED_MAIN, ty: 0.55 },
    { geom: new THREE.BoxGeometry(0.76, 0.48, 0.22), color: RED_DARK, ty: 0.60, tz: 0.26 },
    { geom: new THREE.BoxGeometry(0.36, 0.36, 0.12), color: BELT_BLACK, ty: 0.58, tz: 0.34 },
    // Iconic thick jet-black belt + royal golden buckle + armored crimson war-tasset (12+12+12)
    { geom: new THREE.BoxGeometry(0.88, 0.18, 0.58), color: BELT_BLACK, ty: 0.16 },
    { geom: new THREE.BoxGeometry(0.26, 0.20, 0.12), color: GOLD, ty: 0.16, tz: 0.29 },
    { geom: new THREE.BoxGeometry(0.46, 0.28, 0.12), color: RED_MAIN, ty: -0.02, tz: 0.25 },
    // Multi-layered crimson-gold shoulder pauldrons (lower iron plate + upper crimson + gold crest + twin spikes!)
    { geom: new THREE.BoxGeometry(0.40, 0.32, 0.54), color: STEEL, tx: -0.60, ty: 0.76, rz: 0.18 },
    { geom: new THREE.BoxGeometry(0.40, 0.32, 0.54), color: STEEL, tx: 0.60, ty: 0.76, rz: -0.18 },
    { geom: new THREE.BoxGeometry(0.36, 0.22, 0.50), color: RED_MAIN, tx: -0.64, ty: 0.92, rz: 0.28 },
    { geom: new THREE.BoxGeometry(0.36, 0.22, 0.50), color: RED_MAIN, tx: 0.64, ty: 0.92, rz: -0.28 },
    { geom: new THREE.BoxGeometry(0.38, 0.08, 0.54), color: GOLD, tx: -0.66, ty: 1.03, rz: 0.28 },
    { geom: new THREE.BoxGeometry(0.38, 0.08, 0.54), color: GOLD, tx: 0.66, ty: 1.03, rz: -0.28 },
    { geom: new THREE.ConeGeometry(0.08, 0.28, 4, 1, true), color: GOLD, tx: -0.78, ty: 1.14, rz: 0.44 },
    { geom: new THREE.ConeGeometry(0.08, 0.28, 4, 1, true), color: GOLD, tx: 0.78, ty: 1.14, rz: -0.44 },
  ]);

  // 2) Horned Crown-Siege Helmet w/ Golden Brow Band + Curved Twin Ivory Horns (76 tris)
  const headGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.46, 0.42, 0.44), color: RED_MAIN, ty: 0.04 },
    { geom: new THREE.BoxGeometry(0.52, 0.24, 0.50), color: STEEL, ty: 0.20, tz: 0.02 },
    // Gilded crown-band + 3 jagged gold crown brow spikes (12 + 4*3 = 24)
    { geom: new THREE.BoxGeometry(0.56, 0.10, 0.54), color: GOLD, ty: 0.30, tz: 0.02 },
    { geom: new THREE.ConeGeometry(0.065, 0.22, 4, 1, true), color: GOLD, tx: 0, ty: 0.44, tz: 0.20 },
    { geom: new THREE.ConeGeometry(0.055, 0.17, 4, 1, true), color: GOLD, tx: -0.16, ty: 0.41, tz: 0.18, rz: 0.18 },
    { geom: new THREE.ConeGeometry(0.055, 0.17, 4, 1, true), color: GOLD, tx: 0.16, ty: 0.41, tz: 0.18, rz: -0.18 },
    // Curved segmented twin horns (4*4 = 16)
    { geom: new THREE.ConeGeometry(0.09, 0.34, 4, 1, true), color: HORN_BASE, tx: -0.34, ty: 0.24, tz: 0.04, rz: 0.96 },
    { geom: new THREE.ConeGeometry(0.065, 0.32, 4, 1, true), color: HORN_TIP, tx: -0.48, ty: 0.44, tz: 0.10, rx: 0.34, rz: 0.26 },
    { geom: new THREE.ConeGeometry(0.09, 0.34, 4, 1, true), color: HORN_BASE, tx: 0.34, ty: 0.24, tz: 0.04, rz: -0.96 },
    { geom: new THREE.ConeGeometry(0.065, 0.32, 4, 1, true), color: HORN_TIP, tx: 0.48, ty: 0.44, tz: 0.10, rx: 0.34, rz: -0.26 },
    // Armored iron chin guard (12)
    { geom: new THREE.BoxGeometry(0.36, 0.14, 0.14), color: STEEL, ty: -0.10, tz: 0.22 },
  ]);
  const eyeGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.14, 0.075, 0.06), color: 0xffdc55, tx: -0.11, ty: 0.06, tz: 0.25, rz: -0.15 },
    { geom: new THREE.BoxGeometry(0.14, 0.075, 0.06), color: 0xffdc55, tx: 0.11, ty: 0.06, tz: 0.25, rz: 0.15 },
  ]);

  // 3) Armored Stomping Legs (26 tris x 2 = 52 tris)
  const legGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.17, 0.14, 0.54, 5, 1, true), color: RED_DARK, ty: -0.27 },
    { geom: new THREE.ConeGeometry(0.08, 0.12, 4, 1, true), color: GOLD, rx: Math.PI / 2, ty: -0.28, tz: 0.15 },
    { geom: new THREE.BoxGeometry(0.28, 0.18, 0.38), color: BELT_BLACK, ty: -0.55, tz: 0.06 },
  ]);

  // 4) Left Crusher Gauntlet Arm (34 tris)
  const leftArmGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.15, 0.13, 0.46, 5, 1, true), color: RED_MAIN, ty: -0.23 },
    { geom: new THREE.BoxGeometry(0.25, 0.28, 0.25), color: STEEL, ty: -0.52 },
    { geom: new THREE.BoxGeometry(0.28, 0.10, 0.12), color: GOLD, ty: -0.64, tz: 0.10 },
  ]);

  // 5) Right Arm + Heavy Gilded Cleaver Crossguard (46 tris)
  const rightArmGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.15, 0.13, 0.46, 5, 1, true), color: RED_MAIN, ty: -0.23 },
    { geom: new THREE.BoxGeometry(0.25, 0.28, 0.25), color: STEEL, ty: -0.52 },
    { geom: new THREE.BoxGeometry(0.10, 0.10, 0.48), color: BELT_BLACK, ty: -0.58, tz: 0.12 },
    { geom: new THREE.BoxGeometry(0.42, 0.15, 0.14), color: GOLD, ty: -0.58, tz: 0.36 },
  ]);

  // 6) Three-Layer Blazing Cleaver Sword (42 + 16 = 58 tris)
  const { bladeGeom: rightBladeGeom, auraGeom: rightAuraGeom } = buildThreeLayerCleaver(1.62, 0xff2230, 0xff5a18);

  return {
    bodyGeom,
    headGeom,
    eyeGeom,
    legGeom,
    leftArmGeom,
    rightArmGeom,
    leftBladeGeom: null,
    leftAuraGeom: null,
    rightBladeGeom,
    rightAuraGeom,
    coreGeom: buildChestCoreGeom(0xff6218),
    slashGeom: buildSlashArcGeom(1.08, 2.55, 3.05, 0xff1e2e, 0xff6e18, 0xffffff),
    telegraphGeom: buildTelegraphRingGeom(1.12, 1.40),
    telegraphInnerGeom: buildTelegraphInnerGeom(0.18, 1.06),
    cracksGeom: buildImpactCracksGeom(1.55, 0xff5a18),
    shadowGeom: buildContactShadowGeom(0.94),
  };
}

// ============================================================================
// TIER 2: ЖЕЛЕЗНЫЙ ТАРАН (Iron Siege Ram — Multi-Layered Fortress Pauldrons, Bull-Horned Crown-Helm & Blazing Mauler!)
// ============================================================================
function buildTier2Geoms() {
  const IRON_DARK = 0x343b48;
  const IRON_LIGHT = 0x6f7b90;
  const CRIMSON = 0xa81024;
  const BELT_BLACK = 0x181a20;
  const GOLD = 0xe8a428;
  const STEEL_BRIGHT = 0xc2cde0;

  // 1) Ironclad Fortress Torso + Core Socket + Multi-Layered Crimson-Gold Siege Pauldrons (154 tris)
  const bodyGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(1.02, 0.78, 0.62), color: IRON_DARK, ty: 0.56 },
    { geom: new THREE.BoxGeometry(0.84, 0.54, 0.24), color: CRIMSON, ty: 0.60, tz: 0.28 },
    { geom: new THREE.BoxGeometry(0.38, 0.36, 0.12), color: BELT_BLACK, ty: 0.58, tz: 0.36 },
    { geom: new THREE.BoxGeometry(0.94, 0.18, 0.60), color: BELT_BLACK, ty: 0.15 },
    { geom: new THREE.BoxGeometry(0.30, 0.20, 0.12), color: GOLD, ty: 0.15, tz: 0.31 },
    { geom: new THREE.BoxGeometry(0.56, 0.28, 0.14), color: IRON_DARK, ty: -0.02, tz: 0.26 },
    // Multi-layered bolted siege pauldrons (iron base + crimson mid + gold crown plate + forward ram-spikes)
    { geom: new THREE.BoxGeometry(0.46, 0.36, 0.58), color: IRON_LIGHT, tx: -0.66, ty: 0.78, rz: 0.14 },
    { geom: new THREE.BoxGeometry(0.46, 0.36, 0.58), color: IRON_LIGHT, tx: 0.66, ty: 0.78, rz: -0.14 },
    { geom: new THREE.BoxGeometry(0.42, 0.20, 0.54), color: CRIMSON, tx: -0.70, ty: 0.96, rz: 0.22 },
    { geom: new THREE.BoxGeometry(0.42, 0.20, 0.54), color: CRIMSON, tx: 0.70, ty: 0.96, rz: -0.22 },
    { geom: new THREE.BoxGeometry(0.44, 0.09, 0.58), color: GOLD, tx: -0.72, ty: 1.07, rz: 0.22 },
    { geom: new THREE.BoxGeometry(0.44, 0.09, 0.58), color: GOLD, tx: 0.72, ty: 1.07, rz: -0.22 },
    { geom: new THREE.ConeGeometry(0.09, 0.32, 4, 1, true), color: GOLD, tx: -0.78, ty: 0.92, tz: 0.36, rx: Math.PI / 2 },
    { geom: new THREE.ConeGeometry(0.09, 0.32, 4, 1, true), color: GOLD, tx: 0.78, ty: 0.92, tz: 0.36, rx: Math.PI / 2 },
  ]);

  // 2) Bull-Horned Iron Crown-Helm (72 tris)
  const headGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.52, 0.46, 0.50), color: IRON_DARK, ty: 0.08 },
    { geom: new THREE.BoxGeometry(0.58, 0.16, 0.56), color: GOLD, ty: 0.29, tz: 0.04 },
    { geom: new THREE.BoxGeometry(0.14, 0.36, 0.14), color: GOLD, ty: 0.06, tz: 0.26 },
    // Crown turret battlements on top of siege helm (4*3 = 12)
    { geom: new THREE.ConeGeometry(0.07, 0.22, 4, 1, true), color: GOLD, tx: 0, ty: 0.46, tz: 0.16 },
    { geom: new THREE.ConeGeometry(0.06, 0.18, 4, 1, true), color: CRIMSON, tx: -0.18, ty: 0.44, tz: 0.16 },
    { geom: new THREE.ConeGeometry(0.06, 0.18, 4, 1, true), color: CRIMSON, tx: 0.18, ty: 0.44, tz: 0.16 },
    // Forward-swept bull battering-ram horns (4*4 = 16)
    { geom: new THREE.ConeGeometry(0.095, 0.34, 4, 1, true), color: IRON_LIGHT, tx: -0.36, ty: 0.22, tz: 0.06, rz: 1.15 },
    { geom: new THREE.ConeGeometry(0.075, 0.36, 4, 1, true), color: STEEL_BRIGHT, tx: -0.46, ty: 0.24, tz: 0.28, rx: 1.25, rz: 0.25 },
    { geom: new THREE.ConeGeometry(0.095, 0.34, 4, 1, true), color: IRON_LIGHT, tx: 0.36, ty: 0.22, tz: 0.06, rz: -1.15 },
    { geom: new THREE.ConeGeometry(0.075, 0.36, 4, 1, true), color: STEEL_BRIGHT, tx: 0.46, ty: 0.24, tz: 0.28, rx: 1.25, rz: -0.25 },
  ]);
  const eyeGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.40, 0.085, 0.06), color: 0xff941a, ty: 0.11, tz: 0.28 },
  ]);

  // 3) Heavy Iron Siege Pillar Legs (26 tris x 2 = 52 tris)
  const legGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.19, 0.16, 0.54, 5, 1, true), color: IRON_DARK, ty: -0.27 },
    { geom: new THREE.ConeGeometry(0.09, 0.14, 4, 1, true), color: GOLD, rx: Math.PI / 2, ty: -0.28, tz: 0.17 },
    { geom: new THREE.BoxGeometry(0.32, 0.19, 0.42), color: BELT_BLACK, ty: -0.55, tz: 0.06 },
  ]);

  // 4) Left Arm + Gilded Iron Battering Ram-Shield (40 tris)
  const leftArmGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.16, 0.14, 0.46, 5, 1, true), color: CRIMSON, ty: -0.23 },
    { geom: new THREE.BoxGeometry(0.24, 0.26, 0.24), color: IRON_DARK, ty: -0.52 },
    { geom: new THREE.BoxGeometry(0.48, 0.60, 0.14), color: IRON_LIGHT, tx: -0.10, ty: -0.50, tz: 0.22, ry: -0.22 },
    { geom: new THREE.ConeGeometry(0.12, 0.32, 4), color: GOLD, tx: -0.14, ty: -0.50, tz: 0.40, rx: Math.PI / 2 },
  ]);

  // 5) Right Arm + Reinforced Siege Shaft (46 tris)
  const rightArmGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.16, 0.14, 0.46, 5, 1, true), color: CRIMSON, ty: -0.23 },
    { geom: new THREE.BoxGeometry(0.25, 0.28, 0.25), color: IRON_DARK, ty: -0.52 },
    { geom: new THREE.BoxGeometry(0.12, 0.12, 1.48), color: BELT_BLACK, ty: -0.58, tz: 0.62 },
    { geom: new THREE.BoxGeometry(0.36, 0.22, 0.24), color: GOLD, ty: -0.58, tz: 1.34 },
  ]);

  // 6) Three-Layer Blazing Siege Ram-Cleaver Axe (42 + 16 = 58 tris)
  const rightBladeGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.14, 0.56, 0.92), color: 0xff3b14, ty: -0.60, tz: 1.64 },
    { geom: new THREE.BoxGeometry(0.165, 0.22, 0.86), color: 0xffffff, ty: -0.60, tz: 1.66 },
    { geom: new THREE.BoxGeometry(0.10, 0.68, 0.26), color: 0xfff4ea, ty: -0.62, tz: 2.12 },
    { geom: new THREE.ConeGeometry(0.18, 0.48, 4), color: 0xffffff, sx: 0.4, ty: -0.98, tz: 1.92, rx: 2.2 },
  ]);
  const rightAuraGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.26, 0.78, 1.12), color: 0xff5e14, ty: -0.60, tz: 1.78 },
    { geom: new THREE.ConeGeometry(0.24, 0.56, 4, 1, true), color: 0xffcc70, sx: 0.48, ty: -1.04, tz: 1.96, rx: 2.2 },
  ]);

  return {
    bodyGeom,
    headGeom,
    eyeGeom,
    legGeom,
    leftArmGeom,
    rightArmGeom,
    leftBladeGeom: null,
    leftAuraGeom: null,
    rightBladeGeom,
    rightAuraGeom,
    coreGeom: buildChestCoreGeom(0xff7a18),
    slashGeom: buildSlashArcGeom(1.12, 2.68, 3.12, 0xff3b14, 0xff9220, 0xfff8ee),
    telegraphGeom: buildTelegraphRingGeom(1.16, 1.46),
    telegraphInnerGeom: buildTelegraphInnerGeom(0.20, 1.10),
    cracksGeom: buildImpactCracksGeom(1.64, 0xff7b1c),
    shadowGeom: buildContactShadowGeom(0.98),
  };
}

// ============================================================================
// TIER 3: БАГРОВЫЙ ПАЛАЧ (Crimson Executioner — Gilded Spiked Crown-Greathelm & Great-Cleaver!)
// ============================================================================
function buildTier3Geoms() {
  const BLOOD_RED = 0xa80c20;
  const SCARLET = 0xe0182e;
  const OBSIDIAN = 0x1c1e28;
  const STEEL = 0x677286;
  const GOLD = 0xffcb38;

  // 1) Broad Executioner Cuirass + Core Socket + High Layered Crimson-Gold Pauldrons + Cloak (162 tris)
  const bodyGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.96, 0.78, 0.58), color: OBSIDIAN, ty: 0.56 },
    { geom: new THREE.BoxGeometry(0.82, 0.56, 0.24), color: BLOOD_RED, ty: 0.60, tz: 0.26 },
    { geom: new THREE.BoxGeometry(0.36, 0.36, 0.12), color: OBSIDIAN, ty: 0.58, tz: 0.35 },
    { geom: new THREE.BoxGeometry(0.90, 0.17, 0.58), color: OBSIDIAN, ty: 0.15 },
    { geom: new THREE.BoxGeometry(0.44, 0.38, 0.12), color: SCARLET, ty: -0.06, tz: 0.27 },
    // Swept multi-layer crimson-gold executioner pauldrons
    { geom: new THREE.BoxGeometry(0.44, 0.38, 0.54), color: OBSIDIAN, tx: -0.64, ty: 0.80, rz: 0.30 },
    { geom: new THREE.BoxGeometry(0.44, 0.38, 0.54), color: OBSIDIAN, tx: 0.64, ty: 0.80, rz: -0.30 },
    { geom: new THREE.BoxGeometry(0.40, 0.24, 0.52), color: SCARLET, tx: -0.68, ty: 0.98, rz: 0.38 },
    { geom: new THREE.BoxGeometry(0.40, 0.24, 0.52), color: SCARLET, tx: 0.68, ty: 0.98, rz: -0.38 },
    { geom: new THREE.BoxGeometry(0.42, 0.08, 0.56), color: GOLD, tx: -0.72, ty: 1.10, rz: 0.38 },
    { geom: new THREE.BoxGeometry(0.42, 0.08, 0.56), color: GOLD, tx: 0.72, ty: 1.10, rz: -0.38 },
    { geom: new THREE.ConeGeometry(0.10, 0.44, 4, 1, true), color: GOLD, tx: -0.82, ty: 1.26, rz: 0.48 },
    { geom: new THREE.ConeGeometry(0.10, 0.44, 4, 1, true), color: GOLD, tx: 0.82, ty: 1.26, rz: -0.48 },
    // Flowing crimson back cloak w/ gold trim band (12+12)
    { geom: new THREE.BoxGeometry(0.80, 0.88, 0.10), color: BLOOD_RED, ty: 0.44, tz: -0.35, rx: 0.14 },
  ]);

  // 2) Executioner's Gilded Crown-Greathelm w/ Swept Demon Horns (68 tris)
  const headGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.46, 0.50, 0.46), color: OBSIDIAN, ty: 0.10 },
    { geom: new THREE.BoxGeometry(0.38, 0.34, 0.14), color: SCARLET, ty: 0.04, tz: 0.22 },
    { geom: new THREE.BoxGeometry(0.52, 0.12, 0.52), color: GOLD, ty: 0.34 },
    // Tall central golden crown-blade crest + flanking crown spikes (12 + 4*2 = 20)
    { geom: new THREE.BoxGeometry(0.10, 0.36, 0.58), color: GOLD, ty: 0.46, tz: -0.02 },
    { geom: new THREE.ConeGeometry(0.06, 0.24, 4, 1, true), color: GOLD, tx: -0.18, ty: 0.48, tz: 0.16, rz: 0.20 },
    { geom: new THREE.ConeGeometry(0.06, 0.24, 4, 1, true), color: GOLD, tx: 0.18, ty: 0.48, tz: 0.16, rz: -0.20 },
    // Swept jagged demon horns (4*4 = 16)
    { geom: new THREE.ConeGeometry(0.09, 0.38, 4, 1, true), color: STEEL, tx: -0.32, ty: 0.30, tz: 0.0, rz: 0.82, rx: -0.24 },
    { geom: new THREE.ConeGeometry(0.065, 0.38, 4, 1, true), color: GOLD, tx: -0.48, ty: 0.56, tz: -0.06, rz: 0.22, rx: -0.34 },
    { geom: new THREE.ConeGeometry(0.09, 0.38, 4, 1, true), color: STEEL, tx: 0.32, ty: 0.30, tz: 0.0, rz: -0.82, rx: -0.24 },
    { geom: new THREE.ConeGeometry(0.065, 0.38, 4, 1, true), color: GOLD, tx: 0.48, ty: 0.56, tz: -0.06, rz: -0.22, rx: -0.34 },
  ]);
  const eyeGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.15, 0.075, 0.06), color: 0xfff2a6, tx: -0.11, ty: 0.14, tz: 0.28, rz: -0.22 },
    { geom: new THREE.BoxGeometry(0.15, 0.075, 0.06), color: 0xfff2a6, tx: 0.11, ty: 0.14, tz: 0.28, rz: 0.22 },
  ]);

  // 3) Armored Greave Legs (26 tris x 2 = 52 tris)
  const legGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.17, 0.14, 0.54, 5, 1, true), color: OBSIDIAN, ty: -0.27 },
    { geom: new THREE.ConeGeometry(0.08, 0.14, 4, 1, true), color: GOLD, rx: Math.PI / 2, ty: -0.26, tz: 0.16 },
    { geom: new THREE.BoxGeometry(0.28, 0.18, 0.40), color: BLOOD_RED, ty: -0.55, tz: 0.06 },
  ]);

  // 4) Left Clawed Executioner Arm w/ Forearm Bracer Blade (38 tris)
  const leftArmGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.15, 0.13, 0.46, 5, 1, true), color: BLOOD_RED, ty: -0.23 },
    { geom: new THREE.BoxGeometry(0.24, 0.30, 0.26), color: OBSIDIAN, ty: -0.52 },
    { geom: new THREE.ConeGeometry(0.11, 0.54, 4), color: STEEL, sx: 0.35, tx: -0.14, ty: -0.54, tz: 0.36, rx: Math.PI / 2 },
  ]);

  // 5) Right Arm + Gilded Executioner Crossguard (46 tris)
  const rightArmGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.15, 0.13, 0.46, 5, 1, true), color: BLOOD_RED, ty: -0.23 },
    { geom: new THREE.BoxGeometry(0.25, 0.30, 0.25), color: OBSIDIAN, ty: -0.52 },
    { geom: new THREE.BoxGeometry(0.10, 0.10, 0.54), color: OBSIDIAN, ty: -0.58, tz: 0.12 },
    { geom: new THREE.BoxGeometry(0.48, 0.16, 0.16), color: GOLD, ty: -0.58, tz: 0.40 },
  ]);

  // 6) Three-Layer Colossal Executioner Great-Cleaver (42 + 16 = 58 tris)
  const { bladeGeom: rightBladeGeom, auraGeom: rightAuraGeom } = buildThreeLayerCleaver(1.86, 0xe01432, 0xff284e);

  return {
    bodyGeom,
    headGeom,
    eyeGeom,
    legGeom,
    leftArmGeom,
    rightArmGeom,
    leftBladeGeom: null,
    leftAuraGeom: null,
    rightBladeGeom,
    rightAuraGeom,
    coreGeom: buildChestCoreGeom(0xff3248),
    slashGeom: buildSlashArcGeom(1.16, 2.78, 3.16, 0xd91438, 0xff4562, 0xffffff),
    telegraphGeom: buildTelegraphRingGeom(1.20, 1.50),
    telegraphInnerGeom: buildTelegraphInnerGeom(0.20, 1.14),
    cracksGeom: buildImpactCracksGeom(1.70, 0xff3858),
    shadowGeom: buildContactShadowGeom(1.00),
  };
}

// ============================================================================
// TIER 4: КОЛОССАЛЬНЫЙ ИМПЕРАТОР ОРДЫ (5-Spike Golden Crown-Horns, Layered Crimson-Gold Pauldrons & DUAL 3-Layer Flaming Blades!)
// ============================================================================
function buildTier4Geoms() {
  const ROYAL_CRIMSON = 0xe00e1e;
  const DEEP_CRIMSON = 0x7a0816;
  const OBSIDIAN = 0x1b1d26;
  const GOLD = 0xffd23f;
  const GOLD_DARK = 0xd69618;

  // 1) Towering Emperor Armored Torso + Core Socket + Multi-Layered Crimson-Gold Emperor Pauldrons + Royal Cape (142 tris)
  const bodyGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(1.04, 0.80, 0.60), color: ROYAL_CRIMSON, ty: 0.58 },
    { geom: new THREE.BoxGeometry(0.86, 0.56, 0.24), color: OBSIDIAN, ty: 0.62, tz: 0.28 },
    { geom: new THREE.BoxGeometry(0.38, 0.38, 0.12), color: OBSIDIAN, ty: 0.60, tz: 0.36 },
    { geom: new THREE.BoxGeometry(0.96, 0.18, 0.60), color: OBSIDIAN, ty: 0.15 },
    { geom: new THREE.BoxGeometry(0.34, 0.22, 0.12), color: GOLD, ty: 0.15, tz: 0.31 },
    // Multi-layered crimson-gold emperor pauldrons + towering gilded spikes
    { geom: new THREE.BoxGeometry(0.48, 0.36, 0.58), color: OBSIDIAN, tx: -0.68, ty: 0.82, rz: 0.24 },
    { geom: new THREE.BoxGeometry(0.48, 0.36, 0.58), color: OBSIDIAN, tx: 0.68, ty: 0.82, rz: -0.24 },
    { geom: new THREE.BoxGeometry(0.44, 0.20, 0.54), color: ROYAL_CRIMSON, tx: -0.72, ty: 1.00, rz: 0.34 },
    { geom: new THREE.BoxGeometry(0.44, 0.20, 0.54), color: ROYAL_CRIMSON, tx: 0.72, ty: 1.00, rz: -0.34 },
    { geom: new THREE.BoxGeometry(0.46, 0.09, 0.58), color: GOLD, tx: -0.76, ty: 1.11, rz: 0.34 },
    { geom: new THREE.BoxGeometry(0.46, 0.09, 0.58), color: GOLD, tx: 0.76, ty: 1.11, rz: -0.34 },
    { geom: new THREE.ConeGeometry(0.11, 0.48, 4, 1, true), color: GOLD, tx: -0.88, ty: 1.28, rz: 0.46 },
    { geom: new THREE.ConeGeometry(0.11, 0.48, 4, 1, true), color: GOLD, tx: 0.88, ty: 1.28, rz: -0.46 },
    // Flowing royal crimson emperor cape (12)
    { geom: new THREE.BoxGeometry(0.90, 0.96, 0.10), color: DEEP_CRIMSON, ty: 0.46, tz: -0.36, rx: 0.18 },
  ]);

  // 2) Emperor Helm with 5-Spike Golden Crown-Horns (68 tris)
  const headGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.48, 0.46, 0.48), color: OBSIDIAN, ty: 0.08 },
    { geom: new THREE.BoxGeometry(0.56, 0.14, 0.56), color: GOLD, ty: 0.32 },
    // 5-Point Royal Golden War-Crown Spikes (4*5 = 20 tris)
    { geom: new THREE.ConeGeometry(0.08, 0.34, 4, 1, true), color: GOLD, tx: 0.0, ty: 0.52, tz: 0.22, rx: 0.12 },
    { geom: new THREE.ConeGeometry(0.065, 0.26, 4, 1, true), color: GOLD_DARK, tx: -0.17, ty: 0.48, tz: 0.19, rz: 0.18 },
    { geom: new THREE.ConeGeometry(0.065, 0.26, 4, 1, true), color: GOLD_DARK, tx: 0.17, ty: 0.48, tz: 0.19, rz: -0.18 },
    { geom: new THREE.ConeGeometry(0.06, 0.22, 4, 1, true), color: GOLD_DARK, tx: -0.25, ty: 0.45, tz: -0.02, rz: 0.26 },
    { geom: new THREE.ConeGeometry(0.06, 0.22, 4, 1, true), color: GOLD_DARK, tx: 0.25, ty: 0.45, tz: -0.02, rz: -0.26 },
    // Giant Sweeping Gold-Tipped Emperor Horns (4*4 = 16)
    { geom: new THREE.ConeGeometry(0.10, 0.42, 4, 1, true), color: OBSIDIAN, tx: -0.36, ty: 0.28, tz: 0.02, rz: 0.94 },
    { geom: new THREE.ConeGeometry(0.08, 0.46, 4, 1, true), color: GOLD, tx: -0.58, ty: 0.58, tz: 0.10, rx: 0.28, rz: 0.24 },
    { geom: new THREE.ConeGeometry(0.10, 0.42, 4, 1, true), color: OBSIDIAN, tx: 0.36, ty: 0.28, tz: 0.02, rz: -0.94 },
    { geom: new THREE.ConeGeometry(0.08, 0.46, 4, 1, true), color: GOLD, tx: 0.58, ty: 0.58, tz: 0.10, rx: 0.28, rz: -0.24 },
    { geom: new THREE.BoxGeometry(0.42, 0.18, 0.16), color: ROYAL_CRIMSON, ty: -0.06, tz: 0.22 },
  ]);
  const eyeGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.15, 0.08, 0.06), color: 0xffffff, tx: -0.11, ty: 0.12, tz: 0.26, rz: -0.18 },
    { geom: new THREE.BoxGeometry(0.15, 0.08, 0.06), color: 0xffffff, tx: 0.11, ty: 0.12, tz: 0.26, rz: 0.18 },
  ]);

  // 3) Colossal Gilded Emperor Legs (26 tris x 2 = 52 tris)
  const legGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.18, 0.15, 0.54, 5, 1, true), color: DEEP_CRIMSON, ty: -0.27 },
    { geom: new THREE.ConeGeometry(0.09, 0.14, 4, 1, true), color: GOLD, rx: Math.PI / 2, ty: -0.26, tz: 0.17 },
    { geom: new THREE.BoxGeometry(0.30, 0.19, 0.42), color: OBSIDIAN, ty: -0.55, tz: 0.06 },
  ]);

  // 4) Dual Armed Emperor Gauntlets w/ Golden Crossguards (46 tris x 2 = 92 tris)
  const makeDualArmGeom = () =>
    mergeColoredParts([
      { geom: new THREE.CylinderGeometry(0.15, 0.13, 0.46, 5, 1, true), color: ROYAL_CRIMSON, ty: -0.23 },
      { geom: new THREE.BoxGeometry(0.25, 0.28, 0.25), color: OBSIDIAN, ty: -0.52 },
      { geom: new THREE.BoxGeometry(0.10, 0.10, 0.48), color: OBSIDIAN, ty: -0.58, tz: 0.12 },
      { geom: new THREE.BoxGeometry(0.44, 0.15, 0.14), color: GOLD, ty: -0.58, tz: 0.36 },
    ]);
  const leftArmGeom = makeDualArmGeom();
  const rightArmGeom = makeDualArmGeom();

  // 5) TWO 3-Layer Flaming Emperor Cleaver Blades (58 tris x 2 = 116 tris)
  const leftBlade = buildThreeLayerCleaver(1.66, 0xff2418, 0xff7a18);
  const rightBlade = buildThreeLayerCleaver(1.66, 0xff2418, 0xff7a18);

  return {
    bodyGeom,
    headGeom,
    eyeGeom,
    legGeom,
    leftArmGeom,
    rightArmGeom,
    leftBladeGeom: leftBlade.bladeGeom,
    leftAuraGeom: leftBlade.auraGeom,
    rightBladeGeom: rightBlade.bladeGeom,
    rightAuraGeom: rightBlade.auraGeom,
    coreGeom: buildChestCoreGeom(0xffa624),
    slashGeom: buildSlashArcGeom(1.20, 2.92, 3.24, 0xff2418, 0xff9820, 0xfffce8),
    telegraphGeom: buildTelegraphRingGeom(1.24, 1.58),
    telegraphInnerGeom: buildTelegraphInnerGeom(0.22, 1.18),
    cracksGeom: buildImpactCracksGeom(1.80, 0xff9218),
    shadowGeom: buildContactShadowGeom(1.06),
  };
}

// ============================================================================
// PUBLIC API: buildBossRig(tier)
// ============================================================================
export function buildBossRig(tier = 1) {
  const t = resolveTier(tier);
  const meta = TIER_META[t];

  let parts;
  if (t === 1) parts = buildTier1Geoms();
  else if (t === 2) parts = buildTier2Geoms();
  else if (t === 3) parts = buildTier3Geoms();
  else parts = buildTier4Geoms();

  // Mobile-first materials: MeshLambertMaterial for lit armor/core/blades, MeshBasicMaterial for glows/telegraphs!
  const armorMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(0x280408),
    emissiveIntensity: 0.18,
  });

  // Pulsing fiery chest core material (shines fiercely in Rage < 50% HP!)
  const coreMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(meta.coreEmissive),
    emissiveIntensity: 0.95,
  });

  // Bright blazing 2-tone core+edge cleaver blade material
  const bladeMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(meta.bladeEmissive),
    emissiveIntensity: 0.78,
  });

  // Layer 3 translucent outer flame sheath around the cleaver(s)
  const bladeAuraMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const eyeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
  });

  const slashMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const telegraphMat = new THREE.MeshBasicMaterial({
    color: meta.telegraphColor,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const telegraphInnerMat = new THREE.MeshBasicMaterial({
    color: meta.telegraphColor,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const cracksMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x160a08,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });

  const root = new THREE.Group();
  root.name = `BossRig_Tier${t}_${meta.id}`;

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.64, 0);

  const bodyMesh = makeNoShadowMesh(parts.bodyGeom, armorMat, 'BossBody');
  torsoPivot.add(bodyMesh);

  // Pulsing fiery chest core socketed cleanly at chest front (+Z)
  const coreMesh = makeNoShadowMesh(parts.coreGeom, coreMat, 'BossChestCore');
  coreMesh.position.set(0, 0.59, t >= 2 ? 0.39 : 0.37);
  torsoPivot.add(coreMesh);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.12, 0.04);
  const headMesh = makeNoShadowMesh(parts.headGeom, armorMat, 'BossHead');
  const eyeMesh = makeNoShadowMesh(parts.eyeGeom, eyeMat, 'BossEyes');
  headPivot.add(headMesh, eyeMesh);
  torsoPivot.add(headPivot);

  const armSpreadX = t === 4 ? 0.66 : t >= 2 ? 0.62 : 0.58;
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-armSpreadX, 0.76, 0);
  const leftArmMesh = makeNoShadowMesh(parts.leftArmGeom, armorMat, 'BossLeftArm');
  leftArmPivot.add(leftArmMesh);
  let leftBladeMesh = null;
  let leftBladeAuraMesh = null;
  if (parts.leftBladeGeom) {
    leftBladeMesh = makeNoShadowMesh(parts.leftBladeGeom, bladeMat, 'BossLeftBlade');
    leftArmPivot.add(leftBladeMesh);
  }
  if (parts.leftAuraGeom) {
    leftBladeAuraMesh = makeNoShadowMesh(parts.leftAuraGeom, bladeAuraMat, 'BossLeftBladeAura');
    leftArmPivot.add(leftBladeAuraMesh);
  }
  torsoPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(armSpreadX, 0.76, 0);
  const rightArmMesh = makeNoShadowMesh(parts.rightArmGeom, armorMat, 'BossRightArm');
  const rightBladeMesh = makeNoShadowMesh(parts.rightBladeGeom, bladeMat, 'BossRightBlade');
  const rightBladeAuraMesh = makeNoShadowMesh(parts.rightAuraGeom, bladeAuraMat, 'BossRightBladeAura');
  rightArmPivot.add(rightArmMesh, rightBladeMesh, rightBladeAuraMesh);
  torsoPivot.add(rightArmPivot);

  const legSpreadX = t >= 2 ? 0.27 : 0.24;
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-legSpreadX, 0.64, 0);
  leftLegPivot.add(makeNoShadowMesh(parts.legGeom, armorMat, 'BossLeftLeg'));

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(legSpreadX, 0.64, 0);
  rightLegPivot.add(makeNoShadowMesh(parts.legGeom, armorMat, 'BossRightLeg'));

  const slashArc = makeNoShadowMesh(parts.slashGeom, slashMat, 'BossSlashArc');
  slashArc.position.set(0, 0.78, 0.24);
  slashArc.visible = false;

  const telegraphRing = makeNoShadowMesh(parts.telegraphGeom, telegraphMat, 'BossTelegraphRing');
  telegraphRing.position.set(0, 0.056, 0);
  telegraphRing.visible = true;

  const telegraphInner = makeNoShadowMesh(parts.telegraphInnerGeom, telegraphInnerMat, 'BossTelegraphInner');
  telegraphInner.position.set(0, 0.052, 0);
  telegraphInner.visible = false;

  const impactCracks = makeNoShadowMesh(parts.cracksGeom, cracksMat, 'BossImpactCracks');
  impactCracks.position.set(0, 0.048, 0);
  impactCracks.visible = true;

  const shadowMesh = makeNoShadowMesh(parts.shadowGeom, shadowMat, 'BossShadow');
  shadowMesh.position.set(0, 0.03, 0);

  root.add(
    shadowMesh,
    impactCracks,
    telegraphInner,
    telegraphRing,
    leftLegPivot,
    rightLegPivot,
    torsoPivot,
    slashArc
  );

  const geoms = [
    parts.bodyGeom,
    parts.coreGeom,
    parts.headGeom,
    parts.eyeGeom,
    parts.legGeom,
    parts.leftArmGeom,
    parts.rightArmGeom,
    parts.rightBladeGeom,
    parts.rightAuraGeom,
    parts.slashGeom,
    parts.telegraphGeom,
    parts.telegraphInnerGeom,
    parts.cracksGeom,
    parts.shadowGeom,
  ];
  if (parts.leftBladeGeom) geoms.push(parts.leftBladeGeom);
  if (parts.leftAuraGeom) geoms.push(parts.leftAuraGeom);

  // Exact rendered triangle total across every mesh in root
  let triCount = 0;
  root.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      triCount += countGeometryTris(obj.geometry);
    }
  });

  const mats = [
    armorMat,
    coreMat,
    bladeMat,
    bladeAuraMat,
    eyeMat,
    slashMat,
    telegraphMat,
    telegraphInnerMat,
    cracksMat,
    shadowMat,
  ];

  const rig = {
    tier: t,
    id: meta.id,
    name: meta.name,
    ruName: meta.ruName,
    defaultScale: meta.defaultScale,
    dualBlade: meta.dualBlade,
    triCount,
    root,
    torsoPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    coreMesh,
    bladeMesh: rightBladeMesh,
    rightBladeMesh,
    rightBladeAuraMesh,
    leftBladeMesh,
    leftBladeAuraMesh,
    slashArc,
    slashMesh: slashArc, // alias for horde.js compatibility
    telegraphRing,
    telegraphInner,
    impactCracks,
    shadowMesh,
    armorMat,
    coreMat,
    bladeMat,
    bladeAuraMat,
    eyeMat,
    slashMat,
    telegraphMat,
    telegraphInnerMat,
    cracksMat,
    shadowMat,
    geoms,
    mats,
    baseTorsoY: 0.64,
    baseArmorEmissive: new THREE.Color(0x280408),
    baseCoreEmissive: new THREE.Color(meta.coreEmissive),
    baseBladeEmissive: new THREE.Color(meta.bladeEmissive),
    hitFlash: 0,
    _animTime: 0,
    dispose() {
      disposeBossRig(rig);
    },
  };

  return rig;
}

// ============================================================================
// PUBLIC API: animateBossRig(rig, dt, walkPhase, swingProgress, isEnraged)
// Zero per-frame allocations! Drives heavy stomping stride, pulsing fiery chest core,
// 3-layer blazing blade flare, sweeping 183° slashArc, crisp filling telegraphRing,
// and molten ground impactCracks flash on strike!
// ============================================================================
export function animateBossRig(rig, dt = 0.016, walkPhase = 0, swingProgress = 0, isEnraged = false) {
  if (!rig || !rig.root) return;

  const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.05) : 0.016;
  const wp = Number.isFinite(walkPhase) ? walkPhase : 0;
  const sp = Number.isFinite(swingProgress) ? clamp(swingProgress, 0, 1) : 0;
  const enraged = Boolean(isEnraged);

  rig._animTime = (rig._animTime || 0) + safeDt;
  const t = rig._animTime;

  // 1) Heavy stomping walk stride & torso swagger
  const strideSin = Math.sin(wp);
  const strideCos = Math.cos(wp);
  const legAmp = enraged ? 0.52 : 0.42;
  rig.leftLegPivot.rotation.x = strideSin * legAmp;
  rig.rightLegPivot.rotation.x = -strideSin * legAmp;

  const stompBob = Math.abs(strideSin) * (enraged ? 0.11 : 0.08);
  rig.torsoPivot.position.y = (rig.baseTorsoY ?? 0.64) + stompBob;
  rig.torsoPivot.rotation.z = strideSin * (enraged ? 0.095 : 0.068);

  rig.headPivot.rotation.x = enraged ? 0.08 + Math.sin(t * 14) * 0.04 : 0.03;
  rig.headPivot.rotation.z = enraged ? Math.sin(t * 18) * 0.07 : strideSin * -0.04;

  // 2) Cleaver attack choreography (windup -> blazing 183° cleave slash + ground cracks -> recovery)
  let bladeBoost = 0;
  let windupRatio = 0;
  let crackFlash = 0;

  if (sp > 0.001 && sp < 0.999) {
    if (sp < 0.35) {
      // Windup: coil torso & raise blazing cleaver overhead + expanding inner telegraph ring!
      const w = sp / 0.35;
      const easeW = 1 - (1 - w) * (1 - w);
      rig.torsoPivot.rotation.y = lerp(strideCos * 0.06, -0.40, easeW);
      rig.torsoPivot.rotation.x = lerp(0.04, -0.17, easeW);

      rig.rightArmPivot.rotation.x = lerp(0, -2.20, easeW);
      rig.rightArmPivot.rotation.y = lerp(0, -0.54, easeW);
      rig.rightArmPivot.rotation.z = lerp(0, -0.24, easeW);

      if (rig.dualBlade) {
        rig.leftArmPivot.rotation.x = lerp(0, -1.94, easeW);
        rig.leftArmPivot.rotation.y = lerp(0, 0.50, easeW);
        rig.leftArmPivot.rotation.z = lerp(0, 0.22, easeW);
      } else {
        rig.leftArmPivot.rotation.x = lerp(0, 0.44, easeW);
        rig.leftArmPivot.rotation.y = lerp(0, 0.22, easeW);
        rig.leftArmPivot.rotation.z = 0;
      }

      rig.slashArc.visible = false;
      rig.slashMat.opacity = 0;
      bladeBoost = easeW * 0.42;
      windupRatio = easeW;
    } else if (sp < 0.72) {
      // Blazing Strike: whip cleaver down & across + flash 183° slashArc + molten impactCracks!
      const s = (sp - 0.35) / 0.37;
      const snapS = s * s * (3 - 2 * s);
      rig.torsoPivot.rotation.y = lerp(-0.40, 0.48, snapS);
      rig.torsoPivot.rotation.x = Math.sin(s * Math.PI) * 0.24;

      rig.rightArmPivot.rotation.x = lerp(-2.20, 0.90, snapS);
      rig.rightArmPivot.rotation.y = lerp(-0.54, 0.94, snapS);
      rig.rightArmPivot.rotation.z = lerp(-0.24, 0.32, snapS);

      if (rig.dualBlade) {
        rig.leftArmPivot.rotation.x = lerp(-1.94, 0.94, snapS);
        rig.leftArmPivot.rotation.y = lerp(0.50, -0.90, snapS);
        rig.leftArmPivot.rotation.z = lerp(0.22, -0.28, snapS);
      } else {
        rig.leftArmPivot.rotation.x = lerp(0.44, -0.60, snapS);
        rig.leftArmPivot.rotation.y = lerp(0.22, -0.24, snapS);
        rig.leftArmPivot.rotation.z = 0;
      }

      const arcFade = Math.sin(s * Math.PI);
      rig.slashArc.visible = arcFade > 0.04;
      rig.slashArc.rotation.y = lerp(-0.78, 0.74, snapS);
      rig.slashArc.scale.setScalar(0.84 + snapS * 0.36);
      rig.slashMat.opacity = arcFade * 0.95;
      bladeBoost = 0.55 * arcFade;
      crackFlash = clamp(1.15 - s * 0.9, 0, 1);
    } else {
      // Follow-through & recovery
      const r = (sp - 0.72) / 0.28;
      rig.torsoPivot.rotation.y = lerp(0.48, strideCos * 0.06, r);
      rig.torsoPivot.rotation.x = lerp(0.08, 0.04, r);

      rig.rightArmPivot.rotation.x = lerp(0.90, -0.22, r);
      rig.rightArmPivot.rotation.y = lerp(0.94, 0.08, r);
      rig.rightArmPivot.rotation.z = lerp(0.32, 0, r);

      if (rig.dualBlade) {
        rig.leftArmPivot.rotation.x = lerp(0.94, -0.22, r);
        rig.leftArmPivot.rotation.y = lerp(-0.90, -0.08, r);
        rig.leftArmPivot.rotation.z = lerp(-0.28, 0, r);
      } else {
        rig.leftArmPivot.rotation.x = lerp(-0.60, 0, r);
        rig.leftArmPivot.rotation.y = lerp(-0.24, 0, r);
        rig.leftArmPivot.rotation.z = 0;
      }

      const tail = clamp(1 - r * 1.7, 0, 1);
      rig.slashArc.visible = tail > 0.03;
      rig.slashMat.opacity = tail * 0.38;
      crackFlash = (1 - r) * 0.45;
    }
  } else {
    // Marching battle stance
    rig.torsoPivot.rotation.y = strideCos * 0.07;
    rig.torsoPivot.rotation.x = enraged ? 0.10 : 0.05;

    rig.rightArmPivot.rotation.x = -0.26 - strideSin * 0.24;
    rig.rightArmPivot.rotation.y = 0.10;
    rig.rightArmPivot.rotation.z = -0.06;

    if (rig.dualBlade) {
      rig.leftArmPivot.rotation.x = -0.26 + strideSin * 0.24;
      rig.leftArmPivot.rotation.y = -0.10;
      rig.leftArmPivot.rotation.z = 0.06;
    } else {
      rig.leftArmPivot.rotation.x = strideSin * 0.32;
      rig.leftArmPivot.rotation.y = 0;
      rig.leftArmPivot.rotation.z = 0.06;
    }

    rig.slashArc.visible = false;
    rig.slashMat.opacity = 0;
  }

  // 3) Pulsing Fiery Chest Core (coreMesh — rotates & blazes fiercely when isEnraged < 50% HP!)
  if (rig.coreMesh && rig.coreMat) {
    const corePulse = 0.5 + 0.5 * Math.sin(t * (enraged ? 15.0 : 5.8));
    rig.coreMesh.rotation.z += safeDt * (enraged ? 4.8 : 1.6);
    const coreScale = (enraged ? 1.14 : 0.96) + corePulse * (enraged ? 0.22 : 0.10) + bladeBoost * 0.22;
    rig.coreMesh.scale.setScalar(coreScale);

    if (enraged) {
      rig.coreMat.emissive.copy(rig.baseCoreEmissive).lerp(_enrageCoreColor, 0.35 + corePulse * 0.45);
      rig.coreMat.emissiveIntensity = 1.35 + corePulse * 0.55 + bladeBoost * 0.4;
    } else {
      rig.coreMat.emissive.copy(rig.baseCoreEmissive);
      rig.coreMat.emissiveIntensity = 0.85 + corePulse * 0.35 + bladeBoost * 0.45;
    }
  }

  // 4) Sharp Animated Crimson Telegraph Ring + Inner Windup Fill + Molten Impact Cracks
  const ringPulse = 0.5 + 0.5 * Math.sin(t * (enraged ? 12.0 : 5.6));
  if (rig.telegraphRing && rig.telegraphMat) {
    rig.telegraphRing.visible = true;
    rig.telegraphRing.rotation.y = t * (enraged ? 1.6 : 0.7);
    if (windupRatio > 0.02) {
      rig.telegraphRing.scale.setScalar(1.04 + windupRatio * 0.30);
      rig.telegraphMat.opacity = 0.50 + windupRatio * 0.42;
    } else if (crackFlash > 0.02) {
      rig.telegraphRing.scale.setScalar(1.24 + (1 - crackFlash) * 0.16);
      rig.telegraphMat.opacity = 0.35 + crackFlash * 0.48;
    } else if (enraged) {
      rig.telegraphRing.scale.setScalar(1.08 + ringPulse * 0.14);
      rig.telegraphMat.opacity = 0.42 + ringPulse * 0.32;
    } else {
      rig.telegraphRing.scale.setScalar(0.98 + ringPulse * 0.08);
      rig.telegraphMat.opacity = 0.26 + ringPulse * 0.16;
    }
  }

  if (rig.telegraphInner && rig.telegraphInnerMat) {
    if (windupRatio > 0.02) {
      rig.telegraphInner.visible = true;
      rig.telegraphInner.scale.setScalar(0.24 + windupRatio * 0.88);
      rig.telegraphInnerMat.opacity = 0.18 + windupRatio * 0.46;
    } else {
      rig.telegraphInner.visible = false;
      rig.telegraphInnerMat.opacity = 0;
    }
  }

  if (rig.impactCracks && rig.cracksMat) {
    if (crackFlash > 0.02) {
      rig.impactCracks.visible = true;
      rig.impactCracks.scale.setScalar(0.86 + (1 - crackFlash) * 0.42);
      rig.cracksMat.opacity = 0.32 + crackFlash * 0.64;
    } else if (enraged) {
      rig.impactCracks.visible = true;
      rig.impactCracks.scale.setScalar(0.96 + ringPulse * 0.12);
      rig.cracksMat.opacity = 0.34 + ringPulse * 0.28;
    } else {
      rig.impactCracks.visible = true;
      rig.impactCracks.scale.setScalar(0.88 + ringPulse * 0.06);
      rig.cracksMat.opacity = 0.16 + ringPulse * 0.10;
    }
  }

  // 5) Armor & 3-Layer Blazing Blade Emissive + Flame Aura Sheath
  if (rig.hitFlash > 0) {
    rig.hitFlash = Math.max(0, rig.hitFlash - safeDt);
  }
  const flashFactor = rig.hitFlash > 0 ? clamp(rig.hitFlash / 0.06, 0, 1) : 0;

  if (flashFactor > 0.01) {
    // Restrained warm red-amber pulse (<= 0.48) so dark crimson/obsidian/gold armor stays crisp under archer fire!
    rig.armorMat.emissive.setHex(0xff7a50);
    rig.armorMat.emissiveIntensity = 0.18 + flashFactor * 0.30;
  } else if (enraged) {
    const rPulse = 0.5 + 0.5 * Math.sin(t * 13);
    rig.armorMat.emissive.setHex(0x6e0812);
    rig.armorMat.emissiveIntensity = 0.26 + rPulse * 0.26;
  } else {
    rig.armorMat.emissive.copy(rig.baseArmorEmissive);
    rig.armorMat.emissiveIntensity = 0.18;
  }

  const bladeIdlePulse = 0.5 + 0.5 * Math.sin(t * (enraged ? 15 : 6.5));
  rig.bladeMat.emissive.copy(rig.baseBladeEmissive);
  rig.bladeMat.emissiveIntensity =
    (enraged ? 0.96 : 0.78) + bladeIdlePulse * 0.18 + bladeBoost;

  if (rig.bladeAuraMat) {
    rig.bladeAuraMat.opacity = clamp(
      (enraged ? 0.44 : 0.30) + bladeIdlePulse * 0.12 + bladeBoost * 0.55,
      0.2,
      0.82
    );
  }
}

export function disposeBossRig(rig) {
  if (!rig) return;
  if (rig.root && rig.root.parent) {
    rig.root.parent.remove(rig.root);
  }
  if (Array.isArray(rig.geoms)) {
    const seenG = new Set();
    for (let i = 0; i < rig.geoms.length; i++) {
      const g = rig.geoms[i];
      if (g && !seenG.has(g)) {
        seenG.add(g);
        g.dispose();
      }
    }
  }
  if (Array.isArray(rig.mats)) {
    const seenM = new Set();
    for (let i = 0; i < rig.mats.length; i++) {
      const m = rig.mats[i];
      if (m && !seenM.has(m)) {
        seenM.add(m);
        m.dispose();
      }
    }
  }
}

export default { buildBossRig, animateBossRig, disposeBossRig };
