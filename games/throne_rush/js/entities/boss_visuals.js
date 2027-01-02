// Throne Rush («Война за трон») — 4-Tier Low-Poly Sculpted Boss Rigs & Animation
// Mobile-first 60 FPS: strictly <= 520 tris per rig, MeshLambertMaterial / MeshBasicMaterial, 0 shadow flags!
import * as THREE from '../../vendor/three.module.min.js';

const TIER_META = {
  1: {
    tier: 1,
    id: 'crimson_ogre',
    name: 'Crimson Cleaver Ogre',
    ruName: 'АЛЫЙ ОГР-ТЕСАК',
    defaultScale: 2.8,
    dualBlade: false,
    telegraphColor: 0xff2430,
    bladeEmissive: 0xffd2d6,
    eyeColor: 0xffd84d,
  },
  2: {
    tier: 2,
    id: 'iron_warlord',
    name: 'Iron Siege Ram',
    ruName: 'ЖЕЛЕЗНЫЙ ТАРАН',
    defaultScale: 3.0,
    dualBlade: false,
    telegraphColor: 0xff4518,
    bladeEmissive: 0xffb89a,
    eyeColor: 0xff8c1a,
  },
  3: {
    tier: 3,
    id: 'blood_titan',
    name: 'Crimson Executioner',
    ruName: 'БАГРОВЫЙ ПАЛАЧ',
    defaultScale: 3.15,
    dualBlade: false,
    telegraphColor: 0xff1838,
    bladeEmissive: 0xffe4e8,
    eyeColor: 0xfff0a0,
  },
  4: {
    tier: 4,
    id: 'horde_overlord',
    name: 'Colossal Horde Overlord',
    ruName: 'КОЛОССАЛЬНЫЙ ВОЖДЬ ОРДЫ',
    defaultScale: 3.4,
    dualBlade: true,
    telegraphColor: 0xff2030,
    bladeEmissive: 0xffe6b8,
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
};

const _tmpMat4 = new THREE.Matrix4();
const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpScale = new THREE.Vector3();
const _tmpColor = new THREE.Color();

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
 * Merges an array of primitive descriptors into a single vertex-colored non-indexed BufferGeometry.
 * Disposes every source geometry cleanly after baking transforms.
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
    const pArr = geom.attributes.position.array;
    const nArr = geom.attributes.normal.array;
    positions.set(pArr, vOffset * 3);
    normals.set(nArr, vOffset * 3);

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
  return geom.index ? Math.round(geom.index.count / 3) : Math.round(geom.attributes.position.count / 3);
}

/**
 * Builds the glowing semi-circular cleave slash arc (24 tris) with radial white-to-crimson gradient.
 */
function buildSlashArcGeom(innerR, outerR, spanRad, innerHex, outerHex) {
  const raw = new THREE.RingGeometry(innerR, outerR, 12, 1, -spanRad * 0.5, spanRad);
  raw.rotateX(-Math.PI / 2);
  const geom = raw.toNonIndexed();
  raw.dispose();

  const pos = geom.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const cIn = new THREE.Color(innerHex);
  const cOut = new THREE.Color(outerHex);
  const cMix = new THREE.Color();
  const invSpan = 1 / Math.max(0.001, outerR - innerR);

  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    const t = clamp((r - innerR) * invSpan, 0, 1);
    cMix.copy(cIn).lerp(cOut, t);
    cols[i * 3] = cMix.r;
    cols[i * 3 + 1] = cMix.g;
    cols[i * 3 + 2] = cMix.b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return geom;
}

/**
 * Builds the ground strike telegraph ring (32 tris) placed cleanly at y = 0.055 under the boss.
 */
function buildTelegraphRingGeom(innerR, outerR) {
  const geom = new THREE.RingGeometry(innerR, outerR, 16, 1);
  geom.rotateX(-Math.PI / 2);
  return geom;
}

function buildContactShadowGeom(radius) {
  const geom = new THREE.CircleGeometry(radius, 10);
  geom.rotateX(-Math.PI / 2);
  return geom;
}

// ============================================================================
// TIER 1: АЛЫЙ ОГР-ТЕСАК (Crimson Cleaver Ogre — faithful to reference!)
// ============================================================================
function buildTier1Geoms() {
  const RED_MAIN = 0xc9141c;
  const RED_DARK = 0x8f0d16;
  const BELT_BLACK = 0x1a1b20;
  const STEEL = 0x525a6a;
  const STEEL_LIGHT = 0x9aa4b4;
  const GOLD = 0xffd23f;
  const HORN_BASE = 0xd6cbb8;
  const HORN_TIP = 0xf4eee2;

  // 1) Broad Crimson Armored Ogre Torso + Black Belt + Spiked Steel Pauldrons (102 tris)
  const bodyGeom = mergeColoredParts([
    // Broad muscular crimson chest & hunched upper torso (12+12)
    { geom: new THREE.BoxGeometry(0.92, 0.72, 0.56), color: RED_MAIN, ty: 0.54 },
    { geom: new THREE.BoxGeometry(0.74, 0.44, 0.24), color: RED_DARK, ty: 0.62, tz: 0.26 },
    // Lower abdomen + iconic thick jet-black belt + golden buckle (12+12+12)
    { geom: new THREE.BoxGeometry(0.78, 0.22, 0.50), color: RED_DARK, ty: 0.14 },
    { geom: new THREE.BoxGeometry(0.86, 0.17, 0.56), color: BELT_BLACK, ty: 0.16 },
    { geom: new THREE.BoxGeometry(0.24, 0.19, 0.10), color: GOLD, ty: 0.16, tz: 0.27 },
    // Heavy spiked steel shoulder pauldrons (12*2 + 4*4 = 40 -> trimmed to 12*2 + 4*2 = 32)
    { geom: new THREE.BoxGeometry(0.38, 0.34, 0.52), color: STEEL, tx: -0.60, ty: 0.80, rz: 0.22 },
    { geom: new THREE.BoxGeometry(0.38, 0.34, 0.52), color: STEEL, tx: 0.60, ty: 0.80, rz: -0.22 },
    { geom: new THREE.ConeGeometry(0.085, 0.26, 4, 1, true), color: STEEL_LIGHT, tx: -0.74, ty: 1.00, rz: 0.42 },
    { geom: new THREE.ConeGeometry(0.085, 0.26, 4, 1, true), color: STEEL_LIGHT, tx: 0.74, ty: 1.00, rz: -0.42 },
    // Crimson armored battle tasset flap in front of belt (10)
    { geom: new THREE.BoxGeometry(0.46, 0.26, 0.12), color: RED_MAIN, ty: -0.02, tz: 0.24 },
  ]);

  // 2) Horned Siege Helmet with Curved Twin Ivory Horns (52 tris)
  const headGeom = mergeColoredParts([
    // Ogre crimson jaw/head core + iron siege helmet brow (12+12)
    { geom: new THREE.BoxGeometry(0.46, 0.42, 0.44), color: RED_MAIN, ty: 0.04 },
    { geom: new THREE.BoxGeometry(0.52, 0.26, 0.50), color: STEEL, ty: 0.20, tz: 0.02 },
    { geom: new THREE.BoxGeometry(0.14, 0.16, 0.52), color: RED_DARK, ty: 0.34, tz: 0.02 },
    // Curved segmented twin horns (4*4 = 16 tris)
    { geom: new THREE.ConeGeometry(0.09, 0.32, 4, 1, true), color: HORN_BASE, tx: -0.32, ty: 0.24, tz: 0.04, rz: 0.96 },
    { geom: new THREE.ConeGeometry(0.065, 0.30, 4, 1, true), color: HORN_TIP, tx: -0.46, ty: 0.42, tz: 0.10, rx: 0.34, rz: 0.26 },
    { geom: new THREE.ConeGeometry(0.09, 0.32, 4, 1, true), color: HORN_BASE, tx: 0.32, ty: 0.24, tz: 0.04, rz: -0.96 },
    { geom: new THREE.ConeGeometry(0.065, 0.30, 4, 1, true), color: HORN_TIP, tx: 0.46, ty: 0.42, tz: 0.10, rx: 0.34, rz: -0.26 },
  ]);
  const eyeGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.14, 0.07, 0.06), color: 0xffd84d, tx: -0.11, ty: 0.04, tz: 0.24, rz: -0.14 },
    { geom: new THREE.BoxGeometry(0.14, 0.07, 0.06), color: 0xffd84d, tx: 0.11, ty: 0.04, tz: 0.24, rz: 0.14 },
  ]);

  // 3) Armored Stomping Legs (26 tris x 2 = 52 tris)
  const legGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.17, 0.14, 0.54, 5, 1, true), color: RED_DARK, ty: -0.27 },
    { geom: new THREE.ConeGeometry(0.08, 0.12, 4, 1, true), color: STEEL_LIGHT, rx: Math.PI / 2, ty: -0.28, tz: 0.15 },
    { geom: new THREE.BoxGeometry(0.28, 0.18, 0.38), color: BELT_BLACK, ty: -0.55, tz: 0.06 },
  ]);

  // 4) Left Crusher Gauntlet Arm (34 tris)
  const leftArmGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.15, 0.13, 0.46, 5, 1, true), color: RED_MAIN, ty: -0.23 },
    { geom: new THREE.BoxGeometry(0.25, 0.28, 0.25), color: STEEL, ty: -0.52 },
    { geom: new THREE.BoxGeometry(0.28, 0.10, 0.12), color: STEEL_LIGHT, ty: -0.64, tz: 0.10 },
  ]);

  // 5) Right Arm + Heavy Cleaver Hilt & Broad Crossguard (46 tris)
  const rightArmGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.15, 0.13, 0.46, 5, 1, true), color: RED_MAIN, ty: -0.23 },
    { geom: new THREE.BoxGeometry(0.25, 0.28, 0.25), color: STEEL, ty: -0.52 },
    { geom: new THREE.BoxGeometry(0.10, 0.10, 0.48), color: BELT_BLACK, ty: -0.58, tz: 0.12 },
    { geom: new THREE.BoxGeometry(0.38, 0.15, 0.14), color: STEEL_LIGHT, ty: -0.58, tz: 0.36 },
  ]);

  // 6) GIANT Blazing White-Crimson Cleaver Sword (32 tris)
  const rightBladeGeom = mergeColoredParts([
    // Vivid glowing crimson inner cleaver spine (12)
    { geom: new THREE.BoxGeometry(0.10, 0.32, 1.56), color: 0xff2234, ty: -0.54, tz: 1.18 },
    // Pure blazing white-hot razor edge along cutting face (12)
    { geom: new THREE.BoxGeometry(0.08, 0.17, 1.68), color: 0xffffff, ty: -0.70, tz: 1.24 },
    // Wicked flaring white-crimson cleaver hook tip (8)
    {
      geom: new THREE.ConeGeometry(0.26, 0.56, 4),
      color: 0xfff4f4,
      sx: 0.28,
      sy: 1.0,
      sz: 1.38,
      rx: Math.PI / 2 + 0.14,
      ty: -0.64,
      tz: 2.12,
    },
  ]);

  return {
    bodyGeom,
    headGeom,
    eyeGeom,
    legGeom,
    leftArmGeom,
    rightArmGeom,
    leftBladeGeom: null,
    rightBladeGeom,
    slashGeom: buildSlashArcGeom(1.15, 2.38, 2.55, 0xff2234, 0xffffff),
    telegraphGeom: buildTelegraphRingGeom(1.08, 1.38),
    shadowGeom: buildContactShadowGeom(0.92),
  };
}

// ============================================================================
// TIER 2: ЖЕЛЕЗНЫЙ ТАРАН (Iron Siege Ram — Bull-Horned Ironclad + Ram-Shield & Mauler)
// ============================================================================
function buildTier2Geoms() {
  const IRON_DARK = 0x383f4d;
  const IRON_LIGHT = 0x6f7a8e;
  const CRIMSON = 0x9e0f24;
  const BELT_BLACK = 0x181a20;
  const BRONZE = 0xc98426;
  const STEEL_BRIGHT = 0xb8c3d4;

  // 1) Bulky Ironclad Fortress Torso + Bolted Ram-Pauldrons (106 tris)
  const bodyGeom = mergeColoredParts([
    // Broad ironclad siege chest + crimson sloped breastplate (12+12)
    { geom: new THREE.BoxGeometry(1.02, 0.76, 0.62), color: IRON_DARK, ty: 0.56 },
    { geom: new THREE.BoxGeometry(0.84, 0.52, 0.24), color: CRIMSON, ty: 0.62, tz: 0.28 },
    // Heavy steel chest cross-band + black iron waist belt + bronze plate (12+12+12)
    { geom: new THREE.BoxGeometry(0.90, 0.12, 0.28), color: IRON_LIGHT, ty: 0.64, tz: 0.29 },
    { geom: new THREE.BoxGeometry(0.94, 0.18, 0.60), color: BELT_BLACK, ty: 0.15 },
    { geom: new THREE.BoxGeometry(0.30, 0.20, 0.12), color: BRONZE, ty: 0.15, tz: 0.30 },
    // Massive boxy bolted siege pauldrons + bronze ram-spikes (12*2 + 4*2 = 32)
    { geom: new THREE.BoxGeometry(0.46, 0.42, 0.58), color: IRON_LIGHT, tx: -0.66, ty: 0.84, rz: 0.15 },
    { geom: new THREE.BoxGeometry(0.46, 0.42, 0.58), color: IRON_LIGHT, tx: 0.66, ty: 0.84, rz: -0.15 },
    { geom: new THREE.ConeGeometry(0.09, 0.30, 4, 1, true), color: BRONZE, tx: -0.78, ty: 0.90, tz: 0.34, rx: Math.PI / 2 },
    { geom: new THREE.ConeGeometry(0.09, 0.30, 4, 1, true), color: BRONZE, tx: 0.78, ty: 0.90, tz: 0.34, rx: Math.PI / 2 },
    // Heavy ironclad armored front skirt (12)
    { geom: new THREE.BoxGeometry(0.56, 0.28, 0.16), color: IRON_DARK, ty: -0.02, tz: 0.26 },
  ]);

  // 2) Bull-Horned Iron Siege Helmet (52 tris)
  const headGeom = mergeColoredParts([
    // Enclosed heavy iron dome helmet + sloped visor brow + bronze nose guard (12+12+12)
    { geom: new THREE.BoxGeometry(0.52, 0.46, 0.50), color: IRON_DARK, ty: 0.08 },
    { geom: new THREE.BoxGeometry(0.58, 0.18, 0.56), color: IRON_LIGHT, ty: 0.28, tz: 0.04 },
    { geom: new THREE.BoxGeometry(0.14, 0.36, 0.14), color: BRONZE, ty: 0.06, tz: 0.26 },
    // Forward-swept iron battering-ram bull horns (4*4 = 16 tris)
    { geom: new THREE.ConeGeometry(0.095, 0.34, 4, 1, true), color: IRON_LIGHT, tx: -0.34, ty: 0.22, tz: 0.06, rz: 1.15 },
    { geom: new THREE.ConeGeometry(0.075, 0.34, 4, 1, true), color: STEEL_BRIGHT, tx: -0.44, ty: 0.24, tz: 0.26, rx: 1.25, rz: 0.25 },
    { geom: new THREE.ConeGeometry(0.095, 0.34, 4, 1, true), color: IRON_LIGHT, tx: 0.34, ty: 0.22, tz: 0.06, rz: -1.15 },
    { geom: new THREE.ConeGeometry(0.075, 0.34, 4, 1, true), color: STEEL_BRIGHT, tx: 0.44, ty: 0.24, tz: 0.26, rx: 1.25, rz: -0.25 },
  ]);
  const eyeGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.38, 0.08, 0.06), color: 0xff8c1a, ty: 0.10, tz: 0.27 },
  ]);

  // 3) Heavy Iron Siege Pillar Legs (26 tris x 2 = 52 tris)
  const legGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.19, 0.16, 0.54, 5, 1, true), color: IRON_DARK, ty: -0.27 },
    { geom: new THREE.ConeGeometry(0.09, 0.14, 4, 1, true), color: BRONZE, rx: Math.PI / 2, ty: -0.28, tz: 0.17 },
    { geom: new THREE.BoxGeometry(0.32, 0.19, 0.42), color: BELT_BLACK, ty: -0.55, tz: 0.06 },
  ]);

  // 4) Left Arm + Spiked Iron Battering Ram-Shield (40 tris)
  const leftArmGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.16, 0.14, 0.46, 5, 1, true), color: CRIMSON, ty: -0.23 },
    { geom: new THREE.BoxGeometry(0.24, 0.26, 0.24), color: IRON_DARK, ty: -0.52 },
    // Heavy forward iron ram-shield + central ram spike (12+6)
    { geom: new THREE.BoxGeometry(0.46, 0.58, 0.14), color: IRON_LIGHT, tx: -0.10, ty: -0.50, tz: 0.22, ry: -0.22 },
    { geom: new THREE.ConeGeometry(0.12, 0.30, 4), color: BRONZE, tx: -0.14, ty: -0.50, tz: 0.40, rx: Math.PI / 2 },
  ]);

  // 5) Right Arm + Heavy Iron War-Shaft (46 tris)
  const rightArmGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.16, 0.14, 0.46, 5, 1, true), color: CRIMSON, ty: -0.23 },
    { geom: new THREE.BoxGeometry(0.25, 0.28, 0.25), color: IRON_DARK, ty: -0.52 },
    { geom: new THREE.BoxGeometry(0.12, 0.12, 1.52), color: BELT_BLACK, ty: -0.58, tz: 0.64 },
    { geom: new THREE.BoxGeometry(0.34, 0.22, 0.24), color: BRONZE, ty: -0.58, tz: 1.38 },
  ]);

  // 6) Giant Flanged Blazing Siege Ram-Axe Head (40 tris)
  const rightBladeGeom = mergeColoredParts([
    // Heavy fiery-crimson cleaving axe body (12)
    { geom: new THREE.BoxGeometry(0.14, 0.56, 0.88), color: 0xff3b1f, ty: -0.60, tz: 1.62 },
    // Blazing white-hot front ram-axe edge (12)
    { geom: new THREE.BoxGeometry(0.10, 0.64, 0.26), color: 0xfff0e6, ty: -0.62, tz: 2.08 },
    // Upper & lower axe spikes (8+8)
    { geom: new THREE.ConeGeometry(0.18, 0.48, 4), color: 0xffffff, sx: 0.4, ty: -0.98, tz: 1.88, rx: 2.2 },
    { geom: new THREE.ConeGeometry(0.16, 0.44, 4), color: 0xffb89a, sx: 0.4, ty: -0.22, tz: 1.82, rx: 0.85 },
  ]);

  return {
    bodyGeom,
    headGeom,
    eyeGeom,
    legGeom,
    leftArmGeom,
    rightArmGeom,
    leftBladeGeom: null,
    rightBladeGeom,
    slashGeom: buildSlashArcGeom(1.18, 2.48, 2.6, 0xff4518, 0xfff0e0),
    telegraphGeom: buildTelegraphRingGeom(1.12, 1.44),
    shadowGeom: buildContactShadowGeom(0.96),
  };
}

// ============================================================================
// TIER 3: БАГРОВЫЙ ПАЛАЧ (Crimson Executioner — Crested Demon Helm & Great-Cleaver)
// ============================================================================
function buildTier3Geoms() {
  const BLOOD_RED = 0x9e0b1e;
  const SCARLET = 0xd9182b;
  const OBSIDIAN = 0x1d1f29;
  const STEEL = 0x626b7c;
  const GOLD = 0xe8b530;

  // 1) Broad Executioner Obsidian-Crimson Cuirass + Barbed High Pauldrons (106 tris)
  const bodyGeom = mergeColoredParts([
    // Muscular obsidian & scarlet ribbed armor chest (12+12)
    { geom: new THREE.BoxGeometry(0.96, 0.78, 0.56), color: OBSIDIAN, ty: 0.56 },
    { geom: new THREE.BoxGeometry(0.80, 0.56, 0.24), color: BLOOD_RED, ty: 0.60, tz: 0.26 },
    // Gilded chest X-rib + black executioner belt + crimson tabard (12+12+12)
    { geom: new THREE.BoxGeometry(0.70, 0.12, 0.10), color: GOLD, ty: 0.76, tz: 0.36 },
    { geom: new THREE.BoxGeometry(0.88, 0.17, 0.56), color: OBSIDIAN, ty: 0.15 },
    { geom: new THREE.BoxGeometry(0.42, 0.38, 0.12), color: SCARLET, ty: -0.06, tz: 0.26 },
    // Swept barbed high executioner pauldrons (12*2 + 4*2 = 32)
    { geom: new THREE.BoxGeometry(0.44, 0.42, 0.54), color: BLOOD_RED, tx: -0.64, ty: 0.88, rz: 0.36 },
    { geom: new THREE.BoxGeometry(0.44, 0.42, 0.54), color: BLOOD_RED, tx: 0.64, ty: 0.88, rz: -0.36 },
    { geom: new THREE.ConeGeometry(0.10, 0.42, 4, 1, true), color: STEEL, tx: -0.78, ty: 1.18, rz: 0.48 },
    { geom: new THREE.ConeGeometry(0.10, 0.42, 4, 1, true), color: STEEL, tx: 0.78, ty: 1.18, rz: -0.48 },
    // Back crimson cloak drape (14 -> 12)
    { geom: new THREE.BoxGeometry(0.78, 0.86, 0.10), color: BLOOD_RED, ty: 0.44, tz: -0.34, rx: 0.14 },
  ]);

  // 2) Executioner's Crested Horned Greathelm (56 tris)
  const headGeom = mergeColoredParts([
    // Tall angular obsidian greathelm + scarlet face-mask ridge + tall central blade crest (12+12+12)
    { geom: new THREE.BoxGeometry(0.46, 0.52, 0.46), color: OBSIDIAN, ty: 0.10 },
    { geom: new THREE.BoxGeometry(0.38, 0.34, 0.14), color: SCARLET, ty: 0.04, tz: 0.22 },
    { geom: new THREE.BoxGeometry(0.10, 0.34, 0.58), color: GOLD, ty: 0.42, tz: -0.02 },
    // Swept jagged demon horns (4*4 = 16 + 4 back spike = 20)
    { geom: new THREE.ConeGeometry(0.085, 0.36, 4, 1, true), color: STEEL, tx: -0.30, ty: 0.30, tz: 0.0, rz: 0.82, rx: -0.25 },
    { geom: new THREE.ConeGeometry(0.06, 0.36, 4, 1, true), color: GOLD, tx: -0.46, ty: 0.54, tz: -0.06, rz: 0.22, rx: -0.35 },
    { geom: new THREE.ConeGeometry(0.085, 0.36, 4, 1, true), color: STEEL, tx: 0.30, ty: 0.30, tz: 0.0, rz: -0.82, rx: -0.25 },
    { geom: new THREE.ConeGeometry(0.06, 0.36, 4, 1, true), color: GOLD, tx: 0.46, ty: 0.54, tz: -0.06, rz: -0.22, rx: -0.35 },
  ]);
  const eyeGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.15, 0.075, 0.06), color: 0xfff0a0, tx: -0.11, ty: 0.14, tz: 0.28, rz: -0.22 },
    { geom: new THREE.BoxGeometry(0.15, 0.075, 0.06), color: 0xfff0a0, tx: 0.11, ty: 0.14, tz: 0.28, rz: 0.22 },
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
    // Forearm executioner spike-blade (12)
    { geom: new THREE.ConeGeometry(0.11, 0.52, 4), color: STEEL, sx: 0.35, tx: -0.14, ty: -0.54, tz: 0.34, rx: Math.PI / 2 },
  ]);

  // 5) Right Arm + Gilded Executioner Crossguard (46 tris)
  const rightArmGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.15, 0.13, 0.46, 5, 1, true), color: BLOOD_RED, ty: -0.23 },
    { geom: new THREE.BoxGeometry(0.25, 0.30, 0.25), color: OBSIDIAN, ty: -0.52 },
    { geom: new THREE.BoxGeometry(0.10, 0.10, 0.54), color: OBSIDIAN, ty: -0.58, tz: 0.12 },
    { geom: new THREE.BoxGeometry(0.46, 0.16, 0.16), color: GOLD, ty: -0.58, tz: 0.40 },
  ]);

  // 6) Colossal Notched White-Crimson Executioner Greatsword (36 tris)
  const rightBladeGeom = mergeColoredParts([
    // Extra-long blood-red blazing spine (12)
    { geom: new THREE.BoxGeometry(0.10, 0.36, 1.82), color: 0xe6142e, ty: -0.54, tz: 1.32 },
    // Pure white blazing broad cutting edge (12)
    { geom: new THREE.BoxGeometry(0.08, 0.18, 1.92), color: 0xffffff, ty: -0.74, tz: 1.38 },
    // Swept angled executioner tip + back hook (6+6)
    { geom: new THREE.ConeGeometry(0.28, 0.58, 4), color: 0xffffff, sx: 0.26, rx: Math.PI / 2 + 0.18, ty: -0.66, tz: 2.38 },
    { geom: new THREE.ConeGeometry(0.14, 0.34, 4), color: 0xff4258, sx: 0.32, rx: -0.85, ty: -0.34, tz: 2.02 },
  ]);

  return {
    bodyGeom,
    headGeom,
    eyeGeom,
    legGeom,
    leftArmGeom,
    rightArmGeom,
    leftBladeGeom: null,
    rightBladeGeom,
    slashGeom: buildSlashArcGeom(1.22, 2.62, 2.7, 0xe6142e, 0xffffff),
    telegraphGeom: buildTelegraphRingGeom(1.16, 1.48),
    shadowGeom: buildContactShadowGeom(0.98),
  };
}

// ============================================================================
// TIER 4: КОЛОССАЛЬНЫЙ ВОЖДЬ ОРДЫ (Colossal Horde Overlord — Golden Crown-Horns & DUAL Flaming Blades!)
// ============================================================================
function buildTier4Geoms() {
  const ROYAL_CRIMSON = 0xd90b1c;
  const DEEP_CRIMSON = 0x7c0816;
  const OBSIDIAN = 0x1b1d26;
  const GOLD = 0xffd23f;
  const GOLD_DARK = 0xd4961a;

  // 1) Colossal Warlord Armored Torso + Gilded Pauldrons + Royal Cape (102 tris)
  const bodyGeom = mergeColoredParts([
    // Towering armored crimson-obsidian chest (12+12)
    { geom: new THREE.BoxGeometry(1.04, 0.80, 0.60), color: ROYAL_CRIMSON, ty: 0.58 },
    { geom: new THREE.BoxGeometry(0.86, 0.56, 0.24), color: OBSIDIAN, ty: 0.62, tz: 0.28 },
    // Golden warlord sternum sigil + black belt w/ royal gold buckle (12+12+12)
    { geom: new THREE.BoxGeometry(0.22, 0.42, 0.12), color: GOLD, ty: 0.64, tz: 0.38 },
    { geom: new THREE.BoxGeometry(0.96, 0.18, 0.60), color: OBSIDIAN, ty: 0.15 },
    { geom: new THREE.BoxGeometry(0.32, 0.22, 0.12), color: GOLD, ty: 0.15, tz: 0.30 },
    // Colossal gilded spiked pauldrons (12*2 + 4*2 = 32)
    { geom: new THREE.BoxGeometry(0.48, 0.44, 0.58), color: OBSIDIAN, tx: -0.68, ty: 0.90, rz: 0.30 },
    { geom: new THREE.BoxGeometry(0.48, 0.44, 0.58), color: OBSIDIAN, tx: 0.68, ty: 0.90, rz: -0.30 },
    { geom: new THREE.ConeGeometry(0.11, 0.46, 4, 1, true), color: GOLD, tx: -0.84, ty: 1.20, rz: 0.44 },
    { geom: new THREE.ConeGeometry(0.11, 0.46, 4, 1, true), color: GOLD, tx: 0.84, ty: 1.20, rz: -0.44 },
    // Flowing royal crimson cape (10 -> 12)
    { geom: new THREE.BoxGeometry(0.88, 0.94, 0.10), color: DEEP_CRIMSON, ty: 0.46, tz: -0.36, rx: 0.18 },
  ]);

  // 2) Warlord Helmet with GOLDEN CROWN-HORNS (64 tris)
  const headGeom = mergeColoredParts([
    // Dark obsidian crowned warlord skull helm + golden crown band (12+12)
    { geom: new THREE.BoxGeometry(0.48, 0.46, 0.48), color: OBSIDIAN, ty: 0.08 },
    { geom: new THREE.BoxGeometry(0.54, 0.14, 0.54), color: GOLD, ty: 0.32 },
    // 3 Jagged Golden Crown Spikes along brow (4*3 = 12 tris)
    { geom: new THREE.ConeGeometry(0.08, 0.30, 4, 1, true), color: GOLD, tx: 0.0, ty: 0.50, tz: 0.20, rx: 0.14 },
    { geom: new THREE.ConeGeometry(0.07, 0.24, 4, 1, true), color: GOLD_DARK, tx: -0.18, ty: 0.46, tz: 0.18, rz: 0.20 },
    { geom: new THREE.ConeGeometry(0.07, 0.24, 4, 1, true), color: GOLD_DARK, tx: 0.18, ty: 0.46, tz: 0.18, rz: -0.20 },
    // Massive Sweeping Golden-Tipped Overlord Horns (4*4 = 16 tris)
    { geom: new THREE.ConeGeometry(0.10, 0.40, 4, 1, true), color: OBSIDIAN, tx: -0.36, ty: 0.28, tz: 0.02, rz: 0.94 },
    { geom: new THREE.ConeGeometry(0.08, 0.44, 4, 1, true), color: GOLD, tx: -0.56, ty: 0.56, tz: 0.10, rx: 0.28, rz: 0.24 },
    { geom: new THREE.ConeGeometry(0.10, 0.40, 4, 1, true), color: OBSIDIAN, tx: 0.36, ty: 0.28, tz: 0.02, rz: -0.94 },
    { geom: new THREE.ConeGeometry(0.08, 0.44, 4, 1, true), color: GOLD, tx: 0.56, ty: 0.56, tz: 0.10, rx: 0.28, rz: -0.24 },
    // Crimson armored jaw plate (12)
    { geom: new THREE.BoxGeometry(0.42, 0.18, 0.18), color: ROYAL_CRIMSON, ty: -0.06, tz: 0.22 },
  ]);
  const eyeGeom = mergeColoredParts([
    { geom: new THREE.BoxGeometry(0.15, 0.08, 0.06), color: 0xffffff, tx: -0.11, ty: 0.12, tz: 0.26, rz: -0.18 },
    { geom: new THREE.BoxGeometry(0.15, 0.08, 0.06), color: 0xffffff, tx: 0.11, ty: 0.12, tz: 0.26, rz: 0.18 },
  ]);

  // 3) Colossal Gilded Warlord Legs (26 tris x 2 = 52 tris)
  const legGeom = mergeColoredParts([
    { geom: new THREE.CylinderGeometry(0.18, 0.15, 0.54, 5, 1, true), color: DEEP_CRIMSON, ty: -0.27 },
    { geom: new THREE.ConeGeometry(0.09, 0.14, 4, 1, true), color: GOLD, rx: Math.PI / 2, ty: -0.26, tz: 0.17 },
    { geom: new THREE.BoxGeometry(0.30, 0.19, 0.42), color: OBSIDIAN, ty: -0.55, tz: 0.06 },
  ]);

  // 4) Dual Armed Gauntlets w/ Golden Crossguards (46 tris each -> 92 tris total)
  const makeDualArmGeom = () =>
    mergeColoredParts([
      { geom: new THREE.CylinderGeometry(0.15, 0.13, 0.46, 5, 1, true), color: ROYAL_CRIMSON, ty: -0.23 },
      { geom: new THREE.BoxGeometry(0.25, 0.28, 0.25), color: OBSIDIAN, ty: -0.52 },
      { geom: new THREE.BoxGeometry(0.10, 0.10, 0.48), color: OBSIDIAN, ty: -0.58, tz: 0.12 },
      { geom: new THREE.BoxGeometry(0.42, 0.15, 0.14), color: GOLD, ty: -0.58, tz: 0.36 },
    ]);
  const leftArmGeom = makeDualArmGeom();
  const rightArmGeom = makeDualArmGeom();

  // 5) TWO Flaming White-Gold-Crimson Overlord Cleaver Blades (30 tris x 2 = 60 tris)
  const makeFlamingBladeGeom = () =>
    mergeColoredParts([
      { geom: new THREE.BoxGeometry(0.10, 0.32, 1.62), color: 0xff281c, ty: -0.54, tz: 1.20 },
      { geom: new THREE.BoxGeometry(0.08, 0.17, 1.72), color: 0xfff8dc, ty: -0.70, tz: 1.26 },
      { geom: new THREE.ConeGeometry(0.24, 0.52, 4), color: 0xffffff, sx: 0.28, rx: Math.PI / 2 + 0.15, ty: -0.64, tz: 2.16 },
    ]);
  const leftBladeGeom = makeFlamingBladeGeom();
  const rightBladeGeom = makeFlamingBladeGeom();

  return {
    bodyGeom,
    headGeom,
    eyeGeom,
    legGeom,
    leftArmGeom,
    rightArmGeom,
    leftBladeGeom,
    rightBladeGeom,
    slashGeom: buildSlashArcGeom(1.25, 2.75, 2.9, 0xff4218, 0xfff8dc),
    telegraphGeom: buildTelegraphRingGeom(1.22, 1.56),
    shadowGeom: buildContactShadowGeom(1.04),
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

  // Mobile-first materials: MeshLambertMaterial for lit armor/blades, MeshBasicMaterial for eyes/slash/telegraph!
  const armorMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(0x280408),
    emissiveIntensity: 0.18,
  });

  // Bright blazing white-crimson cleaver blade material (reads vividly against sunlit sand & red sea!)
  const bladeMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(meta.bladeEmissive),
    emissiveIntensity: 0.72,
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
    opacity: 0.34,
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
  if (parts.leftBladeGeom) {
    leftBladeMesh = makeNoShadowMesh(parts.leftBladeGeom, bladeMat, 'BossLeftBlade');
    leftArmPivot.add(leftBladeMesh);
  }
  torsoPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(armSpreadX, 0.76, 0);
  const rightArmMesh = makeNoShadowMesh(parts.rightArmGeom, armorMat, 'BossRightArm');
  const rightBladeMesh = makeNoShadowMesh(parts.rightBladeGeom, bladeMat, 'BossRightBlade');
  rightArmPivot.add(rightArmMesh, rightBladeMesh);
  torsoPivot.add(rightArmPivot);

  const legSpreadX = t >= 2 ? 0.27 : 0.24;
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-legSpreadX, 0.64, 0);
  leftLegPivot.add(makeNoShadowMesh(parts.legGeom, armorMat, 'BossLeftLeg'));

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(legSpreadX, 0.64, 0);
  rightLegPivot.add(makeNoShadowMesh(parts.legGeom, armorMat, 'BossRightLeg'));

  const slashArc = makeNoShadowMesh(parts.slashGeom, slashMat, 'BossSlashArc');
  slashArc.position.set(0, 0.78, 0.22);
  slashArc.visible = false;

  const telegraphRing = makeNoShadowMesh(parts.telegraphGeom, telegraphMat, 'BossTelegraphRing');
  telegraphRing.position.set(0, 0.055, 0);
  telegraphRing.visible = true;

  const shadowMesh = makeNoShadowMesh(parts.shadowGeom, shadowMat, 'BossShadow');
  shadowMesh.position.set(0, 0.03, 0);

  root.add(shadowMesh, telegraphRing, leftLegPivot, rightLegPivot, torsoPivot, slashArc);

  const geoms = [
    parts.bodyGeom,
    parts.headGeom,
    parts.eyeGeom,
    parts.legGeom,
    parts.leftArmGeom,
    parts.rightArmGeom,
    parts.rightBladeGeom,
    parts.slashGeom,
    parts.telegraphGeom,
    parts.shadowGeom,
  ];
  if (parts.leftBladeGeom) geoms.push(parts.leftBladeGeom);

  // Exact rendered triangle total (counting both leg instances)
  let triCount = 0;
  root.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      triCount += countGeometryTris(obj.geometry);
    }
  });

  const mats = [armorMat, bladeMat, eyeMat, slashMat, telegraphMat, shadowMat];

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
    bladeMesh: rightBladeMesh,
    rightBladeMesh,
    leftBladeMesh,
    slashArc,
    slashMesh: slashArc, // alias for seamless horde.js compatibility
    telegraphRing,
    shadowMesh,
    armorMat,
    bladeMat,
    eyeMat,
    slashMat,
    telegraphMat,
    shadowMat,
    geoms,
    mats,
    baseTorsoY: 0.64,
    baseArmorEmissive: new THREE.Color(0x280408),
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
// Zero per-frame allocations! Smooth stomp walk, windup/cleave slashArc flash,
// pulsing telegraphRing, and enraged crimson overdrive!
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
  const legAmp = enraged ? 0.50 : 0.42;
  rig.leftLegPivot.rotation.x = strideSin * legAmp;
  rig.rightLegPivot.rotation.x = -strideSin * legAmp;

  const stompBob = Math.abs(strideSin) * (enraged ? 0.11 : 0.08);
  rig.torsoPivot.position.y = (rig.baseTorsoY ?? 0.64) + stompBob;
  rig.torsoPivot.rotation.z = strideSin * (enraged ? 0.095 : 0.068);

  // Subtle menacing head tracking / enraged tremor
  rig.headPivot.rotation.x = enraged ? 0.08 + Math.sin(t * 14) * 0.04 : 0.03;
  rig.headPivot.rotation.z = enraged ? Math.sin(t * 18) * 0.07 : strideSin * -0.04;

  // 2) Cleaver attack choreography (windup -> blazing cleave slash -> recovery)
  let bladeBoost = 0;
  let telegraphIntensity = 0;

  if (sp > 0.001 && sp < 0.999) {
    if (sp < 0.35) {
      // Windup: coil torso & lift giant blazing cleaver high overhead + bright telegraph!
      const w = sp / 0.35;
      const easeW = 1 - (1 - w) * (1 - w);
      rig.torsoPivot.rotation.y = lerp(strideCos * 0.06, -0.38, easeW);
      rig.torsoPivot.rotation.x = lerp(0.04, -0.16, easeW);

      rig.rightArmPivot.rotation.x = lerp(0, -2.18, easeW);
      rig.rightArmPivot.rotation.y = lerp(0, -0.52, easeW);
      rig.rightArmPivot.rotation.z = lerp(0, -0.24, easeW);

      if (rig.dualBlade) {
        rig.leftArmPivot.rotation.x = lerp(0, -1.92, easeW);
        rig.leftArmPivot.rotation.y = lerp(0, 0.48, easeW);
        rig.leftArmPivot.rotation.z = lerp(0, 0.22, easeW);
      } else {
        rig.leftArmPivot.rotation.x = lerp(0, 0.42, easeW);
        rig.leftArmPivot.rotation.y = lerp(0, 0.22, easeW);
        rig.leftArmPivot.rotation.z = 0;
      }

      rig.slashArc.visible = false;
      rig.slashMat.opacity = 0;
      bladeBoost = easeW * 0.38;
      telegraphIntensity = 0.45 + easeW * 0.55;
    } else if (sp < 0.72) {
      // Blazing Strike: whip cleaver down & across + flash glowing white-crimson slashArc!
      const s = (sp - 0.35) / 0.37;
      const snapS = s * s * (3 - 2 * s);
      rig.torsoPivot.rotation.y = lerp(-0.38, 0.46, snapS);
      rig.torsoPivot.rotation.x = Math.sin(s * Math.PI) * 0.22;

      rig.rightArmPivot.rotation.x = lerp(-2.18, 0.88, snapS);
      rig.rightArmPivot.rotation.y = lerp(-0.52, 0.92, snapS);
      rig.rightArmPivot.rotation.z = lerp(-0.24, 0.32, snapS);

      if (rig.dualBlade) {
        rig.leftArmPivot.rotation.x = lerp(-1.92, 0.92, snapS);
        rig.leftArmPivot.rotation.y = lerp(0.48, -0.88, snapS);
        rig.leftArmPivot.rotation.z = lerp(0.22, -0.28, snapS);
      } else {
        rig.leftArmPivot.rotation.x = lerp(0.42, -0.58, snapS);
        rig.leftArmPivot.rotation.y = lerp(0.22, -0.24, snapS);
        rig.leftArmPivot.rotation.z = 0;
      }

      // Flash wide glowing slashArc across the cleave front!
      const arcFade = Math.sin(s * Math.PI);
      rig.slashArc.visible = arcFade > 0.04;
      rig.slashArc.rotation.y = lerp(-0.72, 0.68, snapS);
      rig.slashArc.scale.setScalar(0.84 + snapS * 0.34);
      rig.slashMat.opacity = arcFade * 0.94;
      bladeBoost = 0.48 * arcFade;
      telegraphIntensity = (1 - s) * 0.65;
    } else {
      // Follow-through & recovery to battle stance
      const r = (sp - 0.72) / 0.28;
      rig.torsoPivot.rotation.y = lerp(0.46, strideCos * 0.06, r);
      rig.torsoPivot.rotation.x = lerp(0.08, 0.04, r);

      rig.rightArmPivot.rotation.x = lerp(0.88, -0.22, r);
      rig.rightArmPivot.rotation.y = lerp(0.92, 0.08, r);
      rig.rightArmPivot.rotation.z = lerp(0.32, 0, r);

      if (rig.dualBlade) {
        rig.leftArmPivot.rotation.x = lerp(0.92, -0.22, r);
        rig.leftArmPivot.rotation.y = lerp(-0.88, -0.08, r);
        rig.leftArmPivot.rotation.z = lerp(-0.28, 0, r);
      } else {
        rig.leftArmPivot.rotation.x = lerp(-0.58, 0, r);
        rig.leftArmPivot.rotation.y = lerp(-0.24, 0, r);
        rig.leftArmPivot.rotation.z = 0;
      }

      const tail = clamp(1 - r * 1.8, 0, 1);
      rig.slashArc.visible = tail > 0.03;
      rig.slashMat.opacity = tail * 0.35;
      telegraphIntensity = 0;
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

  // 3) Ground Telegraph Ring pulsing (alerts player to boss cleave radius!)
  if (rig.telegraphRing && rig.telegraphMat) {
    const idlePulse = 0.5 + 0.5 * Math.sin(t * (enraged ? 11.5 : 5.2));
    if (telegraphIntensity > 0.02) {
      rig.telegraphRing.visible = true;
      rig.telegraphRing.scale.setScalar(1.0 + telegraphIntensity * 0.38);
      rig.telegraphMat.opacity = 0.36 + telegraphIntensity * 0.48;
    } else if (enraged) {
      rig.telegraphRing.visible = true;
      rig.telegraphRing.scale.setScalar(1.08 + idlePulse * 0.16);
      rig.telegraphMat.opacity = 0.34 + idlePulse * 0.34;
    } else {
      rig.telegraphRing.visible = true;
      rig.telegraphRing.scale.setScalar(0.96 + idlePulse * 0.08);
      rig.telegraphMat.opacity = 0.20 + idlePulse * 0.14;
    }
  }

  // 4) Armor & Blazing Blade emissive (supports optional rig.hitFlash & isEnraged crimson overdrive)
  if (rig.hitFlash > 0) {
    rig.hitFlash = Math.max(0, rig.hitFlash - safeDt);
  }
  const flashFactor = rig.hitFlash > 0 ? clamp(rig.hitFlash / 0.09, 0, 1) : 0;

  if (flashFactor > 0.01) {
    rig.armorMat.emissive.setHex(0xffe0d0);
    rig.armorMat.emissiveIntensity = 0.2 + flashFactor * 0.65;
  } else if (enraged) {
    const rPulse = 0.5 + 0.5 * Math.sin(t * 13);
    rig.armorMat.emissive.setHex(0x6e0812);
    rig.armorMat.emissiveIntensity = 0.30 + rPulse * 0.34;
  } else {
    rig.armorMat.emissive.copy(rig.baseArmorEmissive);
    rig.armorMat.emissiveIntensity = 0.18;
  }

  const bladeIdlePulse = 0.5 + 0.5 * Math.sin(t * (enraged ? 14 : 6));
  rig.bladeMat.emissive.copy(rig.baseBladeEmissive);
  rig.bladeMat.emissiveIntensity =
    (enraged ? 0.90 : 0.72) + bladeIdlePulse * 0.16 + bladeBoost;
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
