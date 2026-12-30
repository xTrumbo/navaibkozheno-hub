// Bridge Rush — Player Squad Entity Module
// High-performance InstancedMesh crowd (1..120 soldiers), dynamic golden-angle spiral,
// strict bridge clamping [-4.3, +4.3], weapon visuals, pop-in/recoil/blue-burst VFX,
// floating CanvasTexture count pill badge, and companion vehicles (mini-tank & cyber-drone).

import * as THREE from '../../vendor/three.module.min.js';

const MAX_UNITS = 120;
const BRIDGE_BOUND_X = 4.3;
const COMPANION_BOUND_X = 4.1;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~2.39996 rad
const BURST_POOL_SIZE = 96;
const MAX_BANK_RAD = (14 * Math.PI) / 180; // ±14° snappy banking Z-roll
const MUZZLE_DURATION = 0.048;

const WEAPON_IDS = [
  'pistol',
  'smg',
  'shotgun',
  'gold_minigun',
  'flamethrower',
  'plasma_laser',
  'rocket_launcher',
];

const WEAPON_MUZZLE_Z = {
  pistol: -0.60,
  smg: -0.74,
  shotgun: -0.88,
  gold_minigun: -1.00,
  flamethrower: -0.94,
  plasma_laser: -1.02,
  rocket_launcher: -1.06,
};

const DEFAULT_WEAPON_COLORS = {
  pistol: 0x23f0ff,
  smg: 0x4df7ff,
  shotgun: 0xffaf2d,
  gold_minigun: 0xffd23f,
  flamethrower: 0xff5a1f,
  plasma_laser: 0xff48b9,
  rocket_launcher: 0xff9f1c,
};

// ---------------------------------------------------------------------------
// Pure Three.js geometry merging helper (zero external addon imports)
// ---------------------------------------------------------------------------
function mergeColoredParts(parts, includeColors = true) {
  const prepared = [];
  let totalVerts = 0;

  const mat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scl = new THREE.Vector3();
  const col = new THREE.Color();

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const nonIndexed = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();

    pos.set(p.x || 0, p.y || 0, p.z || 0);
    euler.set(p.rx || 0, p.ry || 0, p.rz || 0, p.order || 'XYZ');
    quat.setFromEuler(euler);
    scl.set(
      p.sx !== undefined ? p.sx : 1,
      p.sy !== undefined ? p.sy : 1,
      p.sz !== undefined ? p.sz : 1
    );
    mat.compose(pos, quat, scl);
    nonIndexed.applyMatrix4(mat);

    const posAttr = nonIndexed.getAttribute('position');
    if (!nonIndexed.getAttribute('normal')) {
      nonIndexed.computeVertexNormals();
    }
    const normAttr = nonIndexed.getAttribute('normal');

    col.set(p.color !== undefined ? p.color : 0xffffff);

    prepared.push({
      posArr: posAttr.array,
      normArr: normAttr.array,
      count: posAttr.count,
      r: col.r,
      g: col.g,
      b: col.b,
    });
    totalVerts += posAttr.count;

    p.geo.dispose();
    nonIndexed.dispose();
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = includeColors ? new Float32Array(totalVerts * 3) : null;

  let offset = 0;
  for (let i = 0; i < prepared.length; i++) {
    const item = prepared[i];
    positions.set(item.posArr, offset * 3);
    normals.set(item.normArr, offset * 3);
    if (colors) {
      for (let v = 0; v < item.count; v++) {
        const idx = (offset + v) * 3;
        colors[idx] = item.r;
        colors[idx + 1] = item.g;
        colors[idx + 2] = item.b;
      }
    }
    offset += item.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (colors) {
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  merged.computeBoundingSphere();
  return merged;
}

// Beveled armor plate helper (extruded 2D polygon centered on Z=0)
function makeBeveledPlate(points, depth, bevelSize = 0.014, bevelThickness = 0.012) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 1,
    curveSegments: 1,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

// Contoured FAST tactical helmet dome (Lathe bottom->top so normals face outward)
function makeTacticalHelmetDome() {
  const profile = [
    new THREE.Vector2(0.242, 0.00),
    new THREE.Vector2(0.236, 0.07),
    new THREE.Vector2(0.208, 0.148),
    new THREE.Vector2(0.155, 0.210),
    new THREE.Vector2(0.082, 0.248),
    new THREE.Vector2(0.000, 0.262),
  ];
  return new THREE.LatheGeometry(profile, 12);
}

// ---------------------------------------------------------------------------
// Detailed Stylized Tactical Spec-Ops Soldier Geometries (zero primitive boxes!)
// ---------------------------------------------------------------------------
function buildSoldierGeometries() {
  // Grounded tactical spec-ops palette (rich cobalt + dark gunmetal + brushed steel)
  const cobalt = 0x1a5fd1;       // primary tactical cobalt armor
  const cobaltHi = 0x2d7be8;     // beveled ridge & upper armor highlight
  const cobaltDark = 0x124196;   // recessed armor layers & lower greaves
  const gunmetal = 0x1e2636;     // tactical undersuit, pouches, headset
  const charcoal = 0x141923;     // gaiter, gloves, belt, rubber soles
  const steel = 0x728199;        // buckles, clips, antenna whip, toe caps
  const visorDark = 0x0b1220;    // dark-tinted panoramic visor goggles
  const visorFrame = 0x283244;   // goggle bezel housing

  // Upper body pivoted at waist (0, 0, 0) -> world y = 0.45
  const bodyParts = [
    // --- Waist & Tactical Utility Belt ---
    // Tapered gunmetal pelvis/waist undersuit
    {
      geo: new THREE.CylinderGeometry(0.185, 0.168, 0.13, 10),
      y: 0.055,
      sx: 1.16,
      sz: 0.80,
      color: gunmetal,
    },
    // Wrapped charcoal tactical utility belt
    {
      geo: new THREE.CylinderGeometry(0.206, 0.202, 0.072, 12),
      y: 0.068,
      sx: 1.16,
      sz: 0.82,
      color: charcoal,
    },
    // Brushed steel front belt buckle
    {
      geo: makeBeveledPlate(
        [[-0.045, -0.032], [0.045, -0.032], [0.052, 0], [0.045, 0.032], [-0.045, 0.032], [-0.052, 0]],
        0.024,
        0.006,
        0.006
      ),
      y: 0.068,
      z: -0.168,
      color: steel,
    },
    // Left & right hip utility pouches (sculpted beveled pouch + flap + steel clasp)
    {
      geo: makeBeveledPlate([[-0.038, -0.055], [0.038, -0.055], [0.042, 0.048], [-0.042, 0.048]], 0.048, 0.008, 0.007),
      x: -0.235,
      y: 0.065,
      z: -0.01,
      ry: Math.PI / 2,
      color: gunmetal,
    },
    {
      geo: makeBeveledPlate([[-0.038, -0.055], [0.038, -0.055], [0.042, 0.048], [-0.042, 0.048]], 0.048, 0.008, 0.007),
      x: 0.235,
      y: 0.065,
      z: -0.01,
      ry: Math.PI / 2,
      color: gunmetal,
    },
    // Twin rear belt ammo/med pouches (clearly visible from chase camera)
    {
      geo: makeBeveledPlate([[-0.048, -0.05], [0.048, -0.05], [0.052, 0.048], [-0.052, 0.048]], 0.055, 0.008, 0.008),
      x: -0.105,
      y: 0.072,
      z: 0.165,
      color: charcoal,
    },
    {
      geo: makeBeveledPlate([[-0.048, -0.05], [0.048, -0.05], [0.052, 0.048], [-0.052, 0.048]], 0.055, 0.008, 0.008),
      x: 0.105,
      y: 0.072,
      z: 0.165,
      color: charcoal,
    },
    // Steel clasps on rear pouches
    { geo: new THREE.CylinderGeometry(0.012, 0.012, 0.016, 6), x: -0.105, y: 0.078, z: 0.20, rx: Math.PI / 2, color: steel },
    { geo: new THREE.CylinderGeometry(0.012, 0.012, 0.016, 6), x: 0.105, y: 0.078, z: 0.20, rx: Math.PI / 2, color: steel },

    // --- Tapered Armored Torso & Plate Carrier Vest ---
    // Athletic V-tapered dark gunmetal undersuit torso
    {
      geo: new THREE.CylinderGeometry(0.228, 0.172, 0.36, 10),
      y: 0.285,
      sx: 1.12,
      sz: 0.72,
      color: gunmetal,
    },
    // Sculpted beveled front armor plate carrier (hexagonal ballistic plate)
    {
      geo: makeBeveledPlate(
        [[-0.145, -0.155], [0.145, -0.155], [0.175, -0.03], [0.145, 0.125], [0.085, 0.165], [-0.085, 0.165], [-0.145, 0.125], [-0.175, -0.03]],
        0.052,
        0.014,
        0.012
      ),
      y: 0.295,
      z: -0.145,
      rx: -0.07,
      color: cobalt,
    },
    // Raised upper chest angled pectoral highlight plate
    {
      geo: makeBeveledPlate(
        [[-0.13, -0.048], [0.13, -0.048], [0.145, 0.03], [0.085, 0.068], [-0.085, 0.068], [-0.145, 0.03]],
        0.026,
        0.009,
        0.008
      ),
      y: 0.365,
      z: -0.172,
      rx: -0.12,
      color: cobaltHi,
    },
    // 3 compact front chest tactical mag pouches
    {
      geo: makeBeveledPlate([[-0.034, -0.048], [0.034, -0.048], [0.034, 0.048], [-0.034, 0.048]], 0.034, 0.006, 0.006),
      x: -0.088,
      y: 0.215,
      z: -0.175,
      color: charcoal,
    },
    {
      geo: makeBeveledPlate([[-0.034, -0.048], [0.034, -0.048], [0.034, 0.048], [-0.034, 0.048]], 0.034, 0.006, 0.006),
      x: 0.0,
      y: 0.215,
      z: -0.178,
      color: charcoal,
    },
    {
      geo: makeBeveledPlate([[-0.034, -0.048], [0.034, -0.048], [0.034, 0.048], [-0.034, 0.048]], 0.034, 0.006, 0.006),
      x: 0.088,
      y: 0.215,
      z: -0.175,
      color: charcoal,
    },
    // Sculpted rear ballistic back-plate carrier
    {
      geo: makeBeveledPlate(
        [[-0.145, -0.15], [0.145, -0.15], [0.172, -0.01], [0.145, 0.135], [-0.145, 0.135], [-0.172, -0.01]],
        0.048,
        0.014,
        0.012
      ),
      y: 0.30,
      z: 0.135,
      rx: 0.05,
      color: cobalt,
    },
    // Over-shoulder armored clavicle yoke straps (connecting front & rear carrier)
    {
      geo: new THREE.CylinderGeometry(0.038, 0.042, 0.22, 6),
      x: -0.145,
      y: 0.455,
      z: 0.0,
      rx: Math.PI / 2,
      rz: 0.16,
      color: cobaltHi,
    },
    {
      geo: new THREE.CylinderGeometry(0.038, 0.042, 0.22, 6),
      x: 0.145,
      y: 0.455,
      z: 0.0,
      rx: Math.PI / 2,
      rz: -0.16,
      color: cobaltHi,
    },
    // Ribbed side flank cummerbund plates
    {
      geo: makeBeveledPlate([[-0.08, -0.075], [0.08, -0.075], [0.095, 0.065], [-0.095, 0.065]], 0.028, 0.008, 0.007),
      x: -0.215,
      y: 0.255,
      ry: Math.PI / 2,
      color: cobaltDark,
    },
    {
      geo: makeBeveledPlate([[-0.08, -0.075], [0.08, -0.075], [0.095, 0.065], [-0.095, 0.065]], 0.028, 0.008, 0.007),
      x: 0.215,
      y: 0.255,
      ry: Math.PI / 2,
      color: cobaltDark,
    },

    // --- Angled Layered Shoulder Pauldrons (sloped outward-downward over shoulders) ---
    // Left upper angled cobalt pauldron + lower slate guard
    {
      geo: makeBeveledPlate(
        [[-0.105, -0.055], [0.105, -0.055], [0.12, 0.025], [0.075, 0.065], [-0.075, 0.065], [-0.12, 0.025]],
        0.045,
        0.012,
        0.010
      ),
      x: -0.268,
      y: 0.425,
      z: -0.005,
      ry: -Math.PI / 2,
      rz: -0.44,
      order: 'ZYX',
      color: cobalt,
    },
    {
      geo: makeBeveledPlate([[-0.085, -0.036], [0.085, -0.036], [0.098, 0.032], [-0.098, 0.032]], 0.034, 0.008, 0.008),
      x: -0.292,
      y: 0.365,
      z: -0.005,
      ry: -Math.PI / 2,
      rz: -0.22,
      order: 'ZYX',
      color: cobaltDark,
    },
    // Right upper angled cobalt pauldron + lower slate guard
    {
      geo: makeBeveledPlate(
        [[-0.105, -0.055], [0.105, -0.055], [0.12, 0.025], [0.075, 0.065], [-0.075, 0.065], [-0.12, 0.025]],
        0.045,
        0.012,
        0.010
      ),
      x: 0.268,
      y: 0.425,
      z: -0.005,
      ry: Math.PI / 2,
      rz: 0.44,
      order: 'ZYX',
      color: cobalt,
    },
    {
      geo: makeBeveledPlate([[-0.085, -0.036], [0.085, -0.036], [0.098, 0.032], [-0.098, 0.032]], 0.034, 0.008, 0.008),
      x: 0.292,
      y: 0.365,
      z: -0.005,
      ry: Math.PI / 2,
      rz: 0.22,
      order: 'ZYX',
      color: cobaltDark,
    },

    // --- Sculpted Tactical Backpack + Comm Antenna (star of rear chase-cam!) ---
    // Contoured main backpack housing
    {
      geo: makeBeveledPlate(
        [[-0.125, -0.11], [0.125, -0.11], [0.14, 0.065], [0.105, 0.125], [-0.105, 0.125], [-0.14, 0.065]],
        0.10,
        0.014,
        0.012
      ),
      y: 0.315,
      z: 0.21,
      color: gunmetal,
    },
    // Top beveled cobalt pack lid
    {
      geo: makeBeveledPlate([[-0.112, -0.042], [0.112, -0.042], [0.095, 0.045], [-0.095, 0.045]], 0.072, 0.011, 0.010),
      y: 0.402,
      z: 0.225,
      rx: -0.26,
      color: cobaltDark,
    },
    // Brushed steel backpack clasp straps
    { geo: new THREE.CylinderGeometry(0.014, 0.014, 0.12, 6), x: -0.065, y: 0.335, z: 0.268, color: steel },
    { geo: new THREE.CylinderGeometry(0.014, 0.014, 0.12, 6), x: 0.065, y: 0.335, z: 0.268, color: steel },
    // Lower rolled tactical gear pack strapped beneath backpack
    {
      geo: new THREE.CylinderGeometry(0.044, 0.044, 0.24, 8),
      y: 0.175,
      z: 0.23,
      rz: Math.PI / 2,
      color: charcoal,
    },
    // Side tactical canister / battery pod on right side of pack
    {
      geo: new THREE.CylinderGeometry(0.034, 0.034, 0.13, 8),
      x: 0.155,
      y: 0.285,
      z: 0.215,
      color: cobaltDark,
    },
    {
      geo: new THREE.CylinderGeometry(0.038, 0.038, 0.022, 8),
      x: 0.155,
      y: 0.352,
      z: 0.215,
      color: steel,
    },
    // Comm radio mount block + slender brushed-steel comm antenna whip
    {
      geo: makeBeveledPlate([[-0.032, -0.045], [0.032, -0.045], [0.032, 0.045], [-0.032, 0.045]], 0.042, 0.006, 0.006),
      x: -0.115,
      y: 0.435,
      z: 0.23,
      color: charcoal,
    },
    {
      geo: new THREE.CylinderGeometry(0.007, 0.014, 0.38, 6),
      x: -0.135,
      y: 0.64,
      z: 0.265,
      rx: 0.18,
      rz: 0.11,
      color: steel,
    },
    {
      geo: new THREE.OctahedronGeometry(0.016, 0),
      x: -0.155,
      y: 0.825,
      z: 0.30,
      color: charcoal,
    },

    // --- Neck Gaiter, Head, Panoramic Visor Goggles & Contoured FAST Helmet ---
    // Ribbed tactical neck gaiter
    { geo: new THREE.CylinderGeometry(0.116, 0.142, 0.105, 8), y: 0.505, color: charcoal },
    { geo: new THREE.CylinderGeometry(0.132, 0.136, 0.032, 8), y: 0.535, color: gunmetal },
    // Sculpted balaclava lower head & jaw
    {
      geo: new THREE.SphereGeometry(0.168, 10, 7),
      y: 0.635,
      z: -0.005,
      sx: 0.96,
      sy: 1.04,
      sz: 1.04,
      color: gunmetal,
    },
    // Dark charcoal lower mouth/jaw respirator guard
    {
      geo: new THREE.CylinderGeometry(0.145, 0.125, 0.095, 8, 1, false, -Math.PI * 0.38, Math.PI * 0.76),
      y: 0.585,
      z: -0.02,
      ry: Math.PI,
      color: charcoal,
    },
    // Curved dark-tinted panoramic visor goggles (wraps temple-to-temple across -Z face)
    {
      geo: new THREE.CylinderGeometry(0.192, 0.182, 0.098, 10, 1, false, -Math.PI * 0.43, Math.PI * 0.86),
      y: 0.652,
      z: -0.012,
      ry: Math.PI,
      color: visorDark,
    },
    // Upper & lower goggle housing frames
    {
      geo: new THREE.CylinderGeometry(0.20, 0.196, 0.022, 10, 1, false, -Math.PI * 0.45, Math.PI * 0.90),
      y: 0.704,
      z: -0.012,
      ry: Math.PI,
      color: visorFrame,
    },
    {
      geo: new THREE.CylinderGeometry(0.188, 0.182, 0.02, 10, 1, false, -Math.PI * 0.43, Math.PI * 0.86),
      y: 0.598,
      z: -0.012,
      ry: Math.PI,
      color: visorFrame,
    },

    // Contoured tactical FAST helmet dome (LatheGeometry, smooth normals)
    {
      geo: makeTacticalHelmetDome(),
      y: 0.665,
      z: 0.01,
      sx: 1.02,
      sy: 0.98,
      sz: 1.08,
      color: cobalt,
    },
    // Swept rear nape armor skirt (wraps back of skull cleanly)
    {
      geo: new THREE.CylinderGeometry(0.236, 0.248, 0.095, 10, 1, false, -Math.PI * 0.36, Math.PI * 0.72),
      y: 0.642,
      z: 0.022,
      color: cobaltDark,
    },
    // Contoured brow visor brim
    {
      geo: new THREE.CylinderGeometry(0.238, 0.252, 0.032, 10, 1, false, -Math.PI * 0.32, Math.PI * 0.64),
      y: 0.706,
      z: -0.015,
      ry: Math.PI,
      rx: -0.14,
      color: cobaltHi,
    },
    // Sculpted center top spine ridge crest running front-to-back
    {
      geo: makeBeveledPlate(
        [[-0.17, -0.024], [0.16, -0.024], [0.135, 0.034], [-0.125, 0.042]],
        0.068,
        0.01,
        0.01
      ),
      y: 0.905,
      z: 0.012,
      ry: Math.PI / 2,
      color: cobaltHi,
    },
    // Forehead NVG tactical shroud mount
    {
      geo: makeBeveledPlate([[-0.042, -0.034], [0.042, -0.034], [0.032, 0.038], [-0.032, 0.038]], 0.032, 0.007, 0.007),
      y: 0.758,
      z: -0.235,
      rx: -0.22,
      color: gunmetal,
    },
    // Side helmet ARC accessory rails (left & right)
    {
      geo: makeBeveledPlate([[-0.095, -0.016], [0.095, -0.016], [0.085, 0.02], [-0.085, 0.02]], 0.022, 0.005, 0.005),
      x: -0.228,
      y: 0.705,
      z: 0.015,
      ry: Math.PI / 2,
      color: gunmetal,
    },
    {
      geo: makeBeveledPlate([[-0.095, -0.016], [0.095, -0.016], [0.085, 0.02], [-0.085, 0.02]], 0.022, 0.005, 0.005),
      x: 0.228,
      y: 0.705,
      z: 0.015,
      ry: Math.PI / 2,
      color: gunmetal,
    },
    // Side comms headset ear-cups (cushions + beveled outer shells + steel struts + mic boom)
    { geo: new THREE.CylinderGeometry(0.084, 0.084, 0.026, 8), x: -0.212, y: 0.625, z: 0.018, rz: Math.PI / 2, color: charcoal },
    { geo: new THREE.CylinderGeometry(0.066, 0.078, 0.048, 8), x: -0.238, y: 0.625, z: 0.018, rz: Math.PI / 2, color: gunmetal },
    { geo: new THREE.CylinderGeometry(0.024, 0.024, 0.056, 6), x: -0.244, y: 0.625, z: 0.018, rz: Math.PI / 2, color: steel },
    { geo: new THREE.CylinderGeometry(0.084, 0.084, 0.026, 8), x: 0.212, y: 0.625, z: 0.018, rz: Math.PI / 2, color: charcoal },
    { geo: new THREE.CylinderGeometry(0.066, 0.078, 0.048, 8), x: 0.238, y: 0.625, z: 0.018, rz: -Math.PI / 2, color: gunmetal },
    { geo: new THREE.CylinderGeometry(0.024, 0.024, 0.056, 6), x: 0.244, y: 0.625, z: 0.018, rz: Math.PI / 2, color: steel },
    // Headset rail mounting forks
    { geo: new THREE.CylinderGeometry(0.011, 0.011, 0.085, 6), x: -0.238, y: 0.672, z: 0.018, color: steel },
    { geo: new THREE.CylinderGeometry(0.011, 0.011, 0.085, 6), x: 0.238, y: 0.672, z: 0.018, color: steel },
    // Left cheek comm mic boom
    {
      geo: new THREE.CylinderGeometry(0.010, 0.010, 0.16, 6),
      x: -0.175,
      y: 0.575,
      z: -0.095,
      rx: Math.PI / 2,
      rz: 0.48,
      color: charcoal,
    },
  ];
  const bodyGeo = mergeColoredParts(bodyParts);

  // Subtle tactical steel-cyan rim highlights (razor-thin accents, zero neon plastic!)
  const trimGeo = mergeColoredParts(
    [
      // Thin curved panoramic visor lower-rim cyan highlight
      {
        geo: new THREE.CylinderGeometry(0.194, 0.192, 0.015, 10, 1, false, -Math.PI * 0.40, Math.PI * 0.80),
        y: 0.626,
        z: -0.014,
        ry: Math.PI,
      },
      // Fine shoulder pauldron edge strips
      { geo: new THREE.CylinderGeometry(0.011, 0.011, 0.17, 5), x: -0.285, y: 0.435, z: -0.005, rx: Math.PI / 2 },
      { geo: new THREE.CylinderGeometry(0.011, 0.011, 0.17, 5), x: 0.285, y: 0.435, z: -0.005, rx: Math.PI / 2 },
      // Slim backpack tactical status chevron bar
      { geo: new THREE.CylinderGeometry(0.011, 0.011, 0.14, 5), y: 0.365, z: 0.268, rz: Math.PI / 2 },
      // Tiny chest tactical collar bar
      { geo: new THREE.CylinderGeometry(0.010, 0.010, 0.13, 5), y: 0.415, z: -0.184, rz: Math.PI / 2 },
      // Tiny radio status LED dot
      { geo: new THREE.OctahedronGeometry(0.016, 0), x: -0.115, y: 0.465, z: 0.256 },
    ],
    false
  );

  // Tapered armored leg pivoted at hip (0, 0, 0) extending down to sole at y = -0.46
  const legGeo = mergeColoredParts([
    // Tapered thigh in dark gunmetal undersuit
    { geo: new THREE.CylinderGeometry(0.094, 0.076, 0.205, 8), y: -0.105, sx: 1.02, sz: 1.08, color: gunmetal },
    // Sculpted cobalt tactical thigh armor panel
    {
      geo: makeBeveledPlate([[-0.048, -0.068], [0.048, -0.068], [0.056, 0.055], [-0.056, 0.055]], 0.028, 0.007, 0.006),
      y: -0.105,
      z: -0.068,
      color: cobaltDark,
    },
    // Articulated knee pad strap + beveled domed cobalt knee guard
    { geo: new THREE.CylinderGeometry(0.082, 0.080, 0.052, 8), y: -0.215, color: charcoal },
    {
      geo: new THREE.SphereGeometry(0.068, 7, 5),
      y: -0.215,
      z: -0.048,
      sx: 1.05,
      sy: 1.15,
      sz: 0.72,
      color: cobalt,
    },
    // Tapered armored shin greave
    { geo: new THREE.CylinderGeometry(0.075, 0.064, 0.145, 8), y: -0.298, color: cobaltDark },
    {
      geo: makeBeveledPlate([[-0.042, -0.062], [0.042, -0.062], [0.052, 0.055], [-0.052, 0.055]], 0.026, 0.007, 0.006),
      y: -0.298,
      z: -0.056,
      color: cobalt,
    },
    // Sculpted combat boot ankle collar
    { geo: new THREE.CylinderGeometry(0.072, 0.082, 0.085, 8), y: -0.39, color: charcoal },
    // Sculpted tapered boot vamp / toe-box
    {
      geo: new THREE.CylinderGeometry(0.056, 0.068, 0.175, 8),
      y: -0.402,
      z: -0.056,
      rx: Math.PI / 2,
      sx: 1.16,
      sz: 0.82,
      color: gunmetal,
    },
    // Reinforced steel toe-cap
    {
      geo: new THREE.SphereGeometry(0.056, 6, 5),
      y: -0.402,
      z: -0.132,
      sx: 1.12,
      sy: 0.76,
      sz: 0.85,
      color: steel,
    },
    // Thick lugged charcoal rubber sole (bottom sits cleanly at y = -0.456)
    {
      geo: new THREE.CylinderGeometry(0.078, 0.084, 0.032, 8),
      y: -0.440,
      z: -0.042,
      sx: 0.98,
      sz: 1.48,
      color: charcoal,
    },
  ]);

  // Armored right arm (trigger arm) pivoted at shoulder (0, 0, 0)
  const rightArmGeo = mergeColoredParts([
    // Tapered gunmetal bicep
    { geo: new THREE.CylinderGeometry(0.068, 0.058, 0.155, 7), y: -0.06, z: -0.03, rx: 0.42, color: gunmetal },
    // Cobalt armored bicep guard
    {
      geo: makeBeveledPlate([[-0.04, -0.048], [0.04, -0.048], [0.044, 0.044], [-0.044, 0.044]], 0.025, 0.006, 0.006),
      x: 0.048,
      y: -0.055,
      z: -0.025,
      ry: Math.PI / 2,
      color: cobalt,
    },
    // Articulated elbow cap
    { geo: new THREE.SphereGeometry(0.056, 6, 5), y: -0.115, z: -0.065, color: charcoal },
    // Armored forearm gauntlet extending cleanly to weapon grip
    {
      geo: new THREE.CylinderGeometry(0.060, 0.050, 0.22, 7),
      x: -0.022,
      y: -0.114,
      z: -0.18,
      rx: Math.PI / 2,
      rz: 0.19,
      color: cobaltDark,
    },
    // Forearm bracer ridge
    {
      geo: new THREE.CylinderGeometry(0.032, 0.028, 0.14, 6),
      x: 0.012,
      y: -0.114,
      z: -0.18,
      rx: Math.PI / 2,
      rz: 0.19,
      color: cobalt,
    },
    // Tactical charcoal glove + steel knuckle guard gripping handle
    { geo: new THREE.SphereGeometry(0.056, 6, 5), x: -0.045, y: -0.112, z: -0.295, sx: 0.95, sy: 0.95, sz: 1.15, color: charcoal },
    { geo: new THREE.CylinderGeometry(0.016, 0.016, 0.075, 5), x: -0.045, y: -0.09, z: -0.32, rz: Math.PI / 2, color: steel },
  ]);

  // Armored left arm (support arm) pivoted at shoulder (0, 0, 0)
  const leftArmGeo = mergeColoredParts([
    // Tapered gunmetal bicep
    { geo: new THREE.CylinderGeometry(0.068, 0.058, 0.155, 7), y: -0.06, z: -0.03, rx: 0.44, rz: 0.15, color: gunmetal },
    // Cobalt armored bicep guard
    {
      geo: makeBeveledPlate([[-0.04, -0.048], [0.04, -0.048], [0.044, 0.044], [-0.044, 0.044]], 0.025, 0.006, 0.006),
      x: -0.048,
      y: -0.055,
      z: -0.025,
      ry: Math.PI / 2,
      color: cobalt,
    },
    // Articulated elbow cap
    { geo: new THREE.SphereGeometry(0.056, 6, 5), x: 0.025, y: -0.118, z: -0.072, color: charcoal },
    // Armored forearm gauntlet reaching cleanly across to weapon foregrip
    {
      geo: new THREE.CylinderGeometry(0.060, 0.050, 0.30, 7),
      x: 0.155,
      y: -0.116,
      z: -0.194,
      rx: Math.PI / 2,
      rz: -0.78,
      color: cobaltDark,
    },
    // Tactical support glove cradling handguard
    { geo: new THREE.SphereGeometry(0.056, 6, 5), x: 0.285, y: -0.115, z: -0.315, sx: 1.05, sy: 0.92, sz: 1.12, color: charcoal },
    { geo: new THREE.CylinderGeometry(0.015, 0.015, 0.07, 5), x: 0.285, y: -0.138, z: -0.32, rz: Math.PI / 2, color: steel },
  ]);

  // Grounded contact shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.35, 14);
  shadowGeo.rotateX(-Math.PI / 2);

  // Compact crisp warm muzzle flash (0.55x scale so soldiers remain crystal clear!)
  const muzzleGeo = mergeColoredParts(
    [
      { geo: new THREE.OctahedronGeometry(0.105, 0), z: -0.09, sx: 0.95, sy: 0.95, sz: 2.15 },
      { geo: new THREE.OctahedronGeometry(0.065, 0), z: -0.04, sx: 2.5, sy: 0.45, sz: 0.45 },
      { geo: new THREE.OctahedronGeometry(0.065, 0), z: -0.04, sx: 0.45, sy: 2.5, sz: 0.45 },
    ],
    false
  );

  // Blue tactical armor fragment shard geometry for lost soldiers
  const shardGeo = new THREE.OctahedronGeometry(0.115, 0);

  return {
    bodyGeo,
    trimGeo,
    legGeo,
    rightArmGeo,
    leftArmGeo,
    shadowGeo,
    muzzleGeo,
    shardGeo,
  };
}

// ---------------------------------------------------------------------------
// 7 Refined Tactical Held Weapon Geometries (pivoted at grip, pointing -Z)
// ---------------------------------------------------------------------------
function buildWeaponGeometries() {
  const gunmetal = 0x2b303a;
  const darkSteel = 0x171b24;
  const brushedSteel = 0x7a8596;
  const cyanAccent = 0x1fbcd8;
  const magentaAccent = 0xd93898;
  const orangeTank = 0xd96318;
  const amber = 0xd99422;
  const satinGold = 0xd4a024;
  const deepGold = 0xa87816;
  const olive = 0x42573c;
  const crimsonTip = 0xc9223e;
  const gripWood = 0x5c341c;

  const map = {};

  // 1) Tactical Pistol (contoured grip + beveled slide + steel barrel + cyan iron sight)
  map.pistol = mergeColoredParts([
    { geo: new THREE.CylinderGeometry(0.036, 0.042, 0.14, 6), y: -0.06, z: 0.02, rx: 0.26, sz: 1.25, color: darkSteel },
    {
      geo: makeBeveledPlate([[-0.036, -0.036], [0.036, -0.036], [0.032, 0.044], [-0.032, 0.044]], 0.28, 0.008, 0.008),
      y: 0.035,
      z: -0.095,
      color: gunmetal,
    },
    { geo: new THREE.CylinderGeometry(0.022, 0.022, 0.10, 8), y: 0.042, z: -0.25, rx: Math.PI / 2, color: brushedSteel },
    { geo: new THREE.CapsuleGeometry(0.011, 0.16, 3, 6), y: 0.088, z: -0.10, rx: Math.PI / 2, color: cyanAccent },
  ]);

  // 2) Tactical SMG (vented cylindrical shroud + curved mag + folded stock + optic)
  map.smg = mergeColoredParts([
    { geo: new THREE.CylinderGeometry(0.036, 0.042, 0.14, 6), y: -0.06, z: 0.04, rx: 0.24, sz: 1.2, color: darkSteel },
    { geo: new THREE.CylinderGeometry(0.024, 0.028, 0.18, 6), y: 0.035, z: 0.14, rx: Math.PI / 2, color: darkSteel },
    {
      geo: makeBeveledPlate([[-0.046, -0.052], [0.046, -0.052], [0.040, 0.058], [-0.040, 0.058]], 0.34, 0.01, 0.01),
      y: 0.042,
      z: -0.09,
      color: gunmetal,
    },
    // Extended angled mag
    { geo: new THREE.CylinderGeometry(0.028, 0.026, 0.21, 6), y: -0.095, z: -0.16, rx: -0.24, sz: 1.4, color: darkSteel },
    // Vented barrel jacket + steel suppressor muzzle
    { geo: new THREE.CylinderGeometry(0.044, 0.044, 0.18, 8), y: 0.042, z: -0.34, rx: Math.PI / 2, color: darkSteel },
    { geo: new THREE.CylinderGeometry(0.026, 0.028, 0.12, 8), y: 0.042, z: -0.46, rx: Math.PI / 2, color: brushedSteel },
    // Compact holo sight w/ cyan lens rim
    { geo: new THREE.CylinderGeometry(0.034, 0.034, 0.09, 8), y: 0.122, z: -0.08, rx: Math.PI / 2, color: darkSteel },
    { geo: new THREE.CylinderGeometry(0.024, 0.024, 0.096, 8), y: 0.122, z: -0.08, rx: Math.PI / 2, color: cyanAccent },
  ]);

  // 3) Combat Shotgun (sculpted stock + twin barrels + ribbed pump + underbarrel shell tube)
  map.shotgun = mergeColoredParts([
    {
      geo: makeBeveledPlate([[-0.038, -0.045], [0.038, -0.045], [0.034, 0.048], [-0.034, 0.048]], 0.22, 0.01, 0.01),
      y: -0.01,
      z: 0.15,
      rx: -0.16,
      color: gripWood,
    },
    {
      geo: makeBeveledPlate([[-0.052, -0.056], [0.052, -0.056], [0.046, 0.062], [-0.046, 0.062]], 0.30, 0.01, 0.01),
      y: 0.04,
      z: -0.06,
      color: darkSteel,
    },
    // Twin steel barrels
    { geo: new THREE.CylinderGeometry(0.032, 0.034, 0.50, 8), x: -0.034, y: 0.078, z: -0.37, rx: Math.PI / 2, color: gunmetal },
    { geo: new THREE.CylinderGeometry(0.032, 0.034, 0.50, 8), x: 0.034, y: 0.078, z: -0.37, rx: Math.PI / 2, color: gunmetal },
    // Underbarrel tubular magazine
    { geo: new THREE.CylinderGeometry(0.028, 0.028, 0.44, 8), y: 0.015, z: -0.34, rx: Math.PI / 2, color: brushedSteel },
    // Ribbed tactical amber/wood pump foregrip
    { geo: new THREE.CylinderGeometry(0.055, 0.052, 0.22, 8), y: 0.012, z: -0.33, rx: Math.PI / 2, sx: 1.2, color: amber },
  ]);

  // 4) Satin Gold Minigun (6 satin-gold barrels + ribbed gunmetal cooling shroud + ammo drum)
  const minigunParts = [
    // Heavy sculpted motor housing
    {
      geo: new THREE.CylinderGeometry(0.115, 0.125, 0.28, 10),
      y: 0.02,
      z: 0.01,
      rx: Math.PI / 2,
      color: gunmetal,
    },
    // Gold rear receiver cap & brass ammo drum
    { geo: new THREE.CylinderGeometry(0.12, 0.12, 0.06, 10), y: 0.02, z: 0.14, rx: Math.PI / 2, color: deepGold },
    { geo: new THREE.CylinderGeometry(0.105, 0.105, 0.21, 10), y: -0.125, z: -0.04, rz: Math.PI / 2, color: satinGold },
    { geo: new THREE.CylinderGeometry(0.072, 0.072, 0.225, 10), y: -0.125, z: -0.04, rz: Math.PI / 2, color: darkSteel },
    // Top chainsaw carry bar
    { geo: new THREE.TorusGeometry(0.10, 0.018, 6, 12, Math.PI), y: 0.10, z: -0.02, ry: Math.PI / 2, color: darkSteel },
    // Ribbed cooling shroud collar & gold barrel clamp rings
    { geo: new THREE.CylinderGeometry(0.116, 0.116, 0.12, 10), y: 0.03, z: -0.22, rx: Math.PI / 2, color: darkSteel },
    { geo: new THREE.CylinderGeometry(0.114, 0.114, 0.048, 10), y: 0.03, z: -0.38, rx: Math.PI / 2, color: satinGold },
    { geo: new THREE.CylinderGeometry(0.122, 0.122, 0.056, 10), y: 0.03, z: -0.66, rx: Math.PI / 2, color: deepGold },
  ];
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2;
    minigunParts.push({
      geo: new THREE.CylinderGeometry(0.021, 0.021, 0.62, 6),
      x: Math.cos(a) * 0.068,
      y: 0.03 + Math.sin(a) * 0.068,
      z: -0.43,
      rx: Math.PI / 2,
      color: satinGold,
    });
  }
  map.gold_minigun = mergeColoredParts(minigunParts);

  // 5) Flamethrower (dark shroud + twin pressurized canisters + gauge + flared igniter nozzle)
  map.flamethrower = mergeColoredParts([
    {
      geo: makeBeveledPlate([[-0.062, -0.062], [0.062, -0.062], [0.056, 0.068], [-0.056, 0.068]], 0.38, 0.012, 0.01),
      y: 0.045,
      z: -0.08,
      color: gunmetal,
    },
    // Twin underslung orange fuel tanks
    { geo: new THREE.CapsuleGeometry(0.056, 0.24, 4, 8), x: -0.052, y: -0.095, z: -0.14, rx: Math.PI / 2, color: orangeTank },
    { geo: new THREE.CapsuleGeometry(0.056, 0.24, 4, 8), x: 0.052, y: -0.095, z: -0.14, rx: Math.PI / 2, color: orangeTank },
    // Brass pressure gauge dial
    { geo: new THREE.CylinderGeometry(0.032, 0.032, 0.025, 8), y: 0.132, z: -0.08, color: brushedSteel },
    // Wide vented shroud & flared nozzle bell
    { geo: new THREE.CylinderGeometry(0.056, 0.052, 0.34, 10), y: 0.045, z: -0.42, rx: Math.PI / 2, color: darkSteel },
    { geo: new THREE.CylinderGeometry(0.086, 0.062, 0.11, 10), y: 0.045, z: -0.62, rx: Math.PI / 2, color: amber },
  ]);

  // 6) Plasma Laser (dark carbon chamfered railgun + recessed cyan/magenta magnetic rails)
  map.plasma_laser = mergeColoredParts([
    {
      geo: makeBeveledPlate([[-0.06, -0.062], [0.06, -0.062], [0.05, 0.07], [-0.05, 0.07]], 0.38, 0.012, 0.01),
      y: 0.035,
      z: -0.04,
      color: darkSteel,
    },
    // Recessed glowing magenta plasma core
    { geo: new THREE.CylinderGeometry(0.036, 0.036, 0.56, 8), y: 0.042, z: -0.36, rx: Math.PI / 2, color: magentaAccent },
    // Twin dark carbon shrouds with subtle cyan accelerator rails
    {
      geo: makeBeveledPlate([[-0.068, -0.016], [0.068, -0.016], [0.056, 0.018], [-0.056, 0.018]], 0.64, 0.006, 0.006),
      y: 0.105,
      z: -0.38,
      color: gunmetal,
    },
    {
      geo: makeBeveledPlate([[-0.068, -0.018], [0.068, -0.018], [0.056, 0.016], [-0.056, 0.016]], 0.64, 0.006, 0.006),
      y: -0.022,
      z: -0.38,
      color: gunmetal,
    },
    { geo: new THREE.CapsuleGeometry(0.014, 0.56, 3, 6), y: 0.082, z: -0.38, rx: Math.PI / 2, color: cyanAccent },
    { geo: new THREE.CapsuleGeometry(0.014, 0.56, 3, 6), y: 0.002, z: -0.38, rx: Math.PI / 2, color: cyanAccent },
  ]);

  // 7) Rocket Launcher (ribbed olive-charcoal tube + flared exhaust + gold bands + optic + warhead)
  map.rocket_launcher = mergeColoredParts([
    { geo: new THREE.CylinderGeometry(0.108, 0.108, 0.88, 10), y: 0.11, z: -0.18, rx: Math.PI / 2, color: olive },
    { geo: new THREE.CylinderGeometry(0.155, 0.108, 0.18, 10), y: 0.11, z: 0.32, rx: Math.PI / 2, color: darkSteel },
    { geo: new THREE.CylinderGeometry(0.122, 0.122, 0.062, 10), y: 0.11, z: -0.10, rx: Math.PI / 2, color: satinGold },
    { geo: new THREE.CylinderGeometry(0.122, 0.122, 0.062, 10), y: 0.11, z: -0.52, rx: Math.PI / 2, color: satinGold },
    // Side target optic pod
    { geo: new THREE.CylinderGeometry(0.036, 0.036, 0.22, 8), x: 0.125, y: 0.16, z: -0.22, rx: Math.PI / 2, color: gunmetal },
    { geo: new THREE.CylinderGeometry(0.024, 0.024, 0.23, 8), x: 0.125, y: 0.16, z: -0.22, rx: Math.PI / 2, color: cyanAccent },
    // Protruding crimson warhead nose
    { geo: new THREE.ConeGeometry(0.098, 0.24, 10), y: 0.11, z: -0.71, rx: -Math.PI / 2, color: crimsonTip },
    { geo: new THREE.ConeGeometry(0.038, 0.08, 8), y: 0.11, z: -0.83, rx: -Math.PI / 2, color: brushedSteel },
  ]);

  return map;
}

// ---------------------------------------------------------------------------
// Fallback Companion Meshes (used if weapons.createCompanionMesh is absent)
// ---------------------------------------------------------------------------
function buildFallbackMiniTank() {
  const root = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1868e8,
    roughness: 0.35,
    metalness: 0.35,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x131d33,
    roughness: 0.65,
    metalness: 0.25,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x23f0ff,
    emissive: 0x23f0ff,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  // Left & right armored treads
  const treadGeo = new THREE.BoxGeometry(0.32, 0.34, 1.48);
  const leftTread = new THREE.Mesh(treadGeo, darkMat);
  leftTread.position.set(-0.52, 0.19, 0);
  leftTread.castShadow = true;
  root.add(leftTread);

  const rightTread = new THREE.Mesh(treadGeo, darkMat);
  rightTread.position.set(0.52, 0.19, 0);
  rightTread.castShadow = true;
  root.add(rightTread);

  // Armored body hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.38, 1.32), hullMat);
  hull.position.set(0, 0.42, 0);
  hull.castShadow = true;
  root.add(hull);

  // Glowing cyan chassis trim strips
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.06, 1.24), cyanMat);
  trim.position.set(0, 0.56, 0);
  root.add(trim);

  // Turret pivot
  const turret = new THREE.Group();
  turret.name = 'turret';
  turret.position.set(0, 0.72, 0.04);

  const turretCap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.32, 0.76), hullMat);
  turretCap.castShadow = true;
  turret.add(turretCap);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.10), cyanMat);
  visor.position.set(0, 0.06, -0.37);
  turret.add(visor);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.10, 1.02, 10),
    darkMat
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -0.78);
  turret.add(barrel);

  const muzzleRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.12, 10),
    cyanMat
  );
  muzzleRing.rotation.x = Math.PI / 2;
  muzzleRing.position.set(0, 0.02, -1.26);
  turret.add(muzzleRing);

  root.add(turret);
  root.userData.turret = turret;
  return root;
}

function buildFallbackBattleDrone() {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x161233,
    roughness: 0.25,
    metalness: 0.55,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x23f0ff,
    emissive: 0x23f0ff,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });
  const magentaMat = new THREE.MeshStandardMaterial({
    color: 0xff48b9,
    emissive: 0xff48b9,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });

  // Sleek central pod
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 1), bodyMat);
  core.scale.set(1.2, 0.65, 1.35);
  root.add(core);

  // Glowing magenta core eye
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), magentaMat);
  eye.position.set(0, -0.02, -0.40);
  root.add(eye);

  // Twin side arms + spinning cyan rotor halos
  const arms = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.07, 0.12), bodyMat);
  root.add(arms);

  const rotors = [];
  const ringGeo = new THREE.TorusGeometry(0.30, 0.035, 8, 18);
  ringGeo.rotateX(Math.PI / 2);
  const bladeGeo = new THREE.BoxGeometry(0.52, 0.02, 0.06);

  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(ringGeo, cyanMat);
    ring.position.set(side * 0.76, 0.05, 0);
    root.add(ring);

    const blade = new THREE.Mesh(bladeGeo, magentaMat);
    blade.position.set(side * 0.76, 0.07, 0);
    root.add(blade);
    rotors.push(blade);
  }

  // Underslung blaster barrel
  const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.48, 8), cyanMat);
  gun.rotation.x = Math.PI / 2;
  gun.position.set(0, -0.22, -0.28);
  root.add(gun);

  root.userData.rotors = rotors;
  return root;
}

// ---------------------------------------------------------------------------
// Floating Pill Count Badge (CanvasTexture Sprite — redraws ONLY on count change)
// ---------------------------------------------------------------------------
function createCountBadge() {
  const hasDom = typeof document !== 'undefined' && typeof document.createElement === 'function';
  const canvas = hasDom ? document.createElement('canvas') : null;
  let ctx = null;
  if (canvas) {
    canvas.width = 256;
    canvas.height = 112;
    ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  }

  const texture = canvas && ctx ? new THREE.CanvasTexture(canvas) : null;
  if (texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
  }

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });

  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.15, 0.94, 1);
  sprite.renderOrder = 25;

  let lastDrawnCount = -1;
  let redrawCount = 0;

  function drawRoundedRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function redraw(count) {
    if (count === lastDrawnCount) return;
    lastDrawnCount = count;
    redrawCount++;

    if (!ctx || !canvas || !texture) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (count <= 0) {
      texture.needsUpdate = true;
      return;
    }

    const padX = 16;
    const padY = 14;
    const w = canvas.width - padX * 2;
    const h = canvas.height - padY * 2;
    const r = h * 0.5;

    // Soft outer glow shadow
    ctx.save();
    ctx.shadowColor = 'rgba(35, 240, 255, 0.72)';
    ctx.shadowBlur = 16;

    // Rich cobalt-obsidian pill fill
    const bgGrad = ctx.createLinearGradient(0, padY, 0, padY + h);
    bgGrad.addColorStop(0, '#1D74FF');
    bgGrad.addColorStop(0.55, '#1144B8');
    bgGrad.addColorStop(1, '#0B1A4A');
    drawRoundedRect(ctx, padX, padY, w, h, r);
    ctx.fillStyle = bgGrad;
    ctx.fill();
    ctx.restore();

    // Subtle glossy top sheen
    ctx.save();
    drawRoundedRect(ctx, padX + 5, padY + 4, w - 10, h * 0.42, r * 0.65);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fill();
    ctx.restore();

    // Crisp electric cyan pill border
    drawRoundedRect(ctx, padX + 2, padY + 2, w - 4, h - 4, r - 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#23F0FF';
    ctx.stroke();

    // Vector blue-helmet soldier icon on the left (zero emoji font issues)
    const iconX = padX + 44;
    const iconY = padY + h * 0.52;
    ctx.save();
    // Shoulders
    ctx.fillStyle = '#23F0FF';
    ctx.beginPath();
    ctx.arc(iconX, iconY + 18, 17, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    // Helmet dome
    ctx.fillStyle = '#FCFCFF';
    ctx.beginPath();
    ctx.arc(iconX, iconY - 6, 12.5, 0, Math.PI * 2);
    ctx.fill();
    // Visor slash
    ctx.fillStyle = '#0B1A4A';
    ctx.fillRect(iconX - 8, iconY - 8, 16, 4.5);
    ctx.restore();

    // Crisp bold white count number
    const label = String(count);
    const fontSize = label.length >= 3 ? 48 : 54;
    ctx.font = `900 ${fontSize}px "Segoe UI", "Roboto", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const textX = padX + w * 0.60;
    const textY = padY + h * 0.53;

    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#08112E';
    ctx.strokeText(label, textX, textY);

    ctx.fillStyle = '#FCFCFF';
    ctx.fillText(label, textX, textY);

    texture.needsUpdate = true;
  }

  return {
    sprite,
    redraw,
    texture,
    material,
    getRedrawCount: () => redrawCount,
  };
}

// ---------------------------------------------------------------------------
// Sleek Thin Crisp Acid-Lime (#C6FF2E) Overdrive Tech Ring (opacity <= 0.42)
// ---------------------------------------------------------------------------
function createOverdriveRing(limeHex = 0xc6ff2e) {
  const root = new THREE.Group();
  root.name = 'squad-overdrive-ring';
  root.visible = false;

  const hasDom = typeof document !== 'undefined' && typeof document.createElement === 'function';
  let discTexture = null;
  let discGeo = null;

  if (hasDom) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (ctx) {
      const cx = 128;
      const cy = 128;
      ctx.clearRect(0, 0, 256, 256);

      // Zero filled glow wash — keep interior 100% transparent so asphalt & soldiers stay crisp!
      ctx.save();
      ctx.shadowColor = 'rgba(198, 255, 46, 0.55)';
      ctx.shadowBlur = 4;

      // Crisp thin outer segmented #C6FF2E tech ring
      ctx.strokeStyle = '#C6FF2E';
      ctx.lineWidth = 4;
      for (let i = 0; i < 4; i++) {
        const a0 = (i / 4) * Math.PI * 2 + 0.10;
        const a1 = a0 + Math.PI * 0.41;
        ctx.beginPath();
        ctx.arc(cx, cy, 114, a0, a1);
        ctx.stroke();
      }

      // Fine secondary inner dashed tactical ring
      ctx.strokeStyle = 'rgba(198, 255, 46, 0.72)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const a0 = (i / 12) * Math.PI * 2 + 0.06;
        const a1 = a0 + Math.PI * 2 * 0.042;
        ctx.beginPath();
        ctx.arc(cx, cy, 100, a0, a1);
        ctx.stroke();
      }

      // 4 sleek cardinal tech tick marks
      ctx.strokeStyle = '#DFFF80';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
        ctx.lineTo(cx + Math.cos(a) * 121, cy + Math.sin(a) * 121);
        ctx.stroke();
      }
      ctx.restore();

      discTexture = new THREE.CanvasTexture(canvas);
      discTexture.colorSpace = THREE.SRGBColorSpace;
      discTexture.minFilter = THREE.LinearFilter;
      discTexture.magFilter = THREE.LinearFilter;

      discGeo = new THREE.PlaneGeometry(2, 2);
      discGeo.rotateX(-Math.PI / 2);
    }
  }

  if (!discGeo) {
    discGeo = new THREE.RingGeometry(0.90, 0.96, 32);
    discGeo.rotateX(-Math.PI / 2);
  }

  const discMat = new THREE.MeshBasicMaterial({
    color: discTexture ? 0xffffff : limeHex,
    map: discTexture,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const discMesh = new THREE.Mesh(discGeo, discMat);
  discMesh.frustumCulled = false;
  discMesh.renderOrder = 4;
  root.add(discMesh);

  // Slender counter-rotating 3D tech arc accents (restrained opacity, zero washout)
  const arcParts = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    arcParts.push({
      geo: new THREE.TorusGeometry(0.96, 0.016, 6, 12, Math.PI * 0.22),
      y: 0.05,
      rx: Math.PI / 2,
      rz: a,
    });
  }
  const haloGeo = mergeColoredParts(arcParts, false);
  const haloMat = new THREE.MeshBasicMaterial({
    color: limeHex,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.frustumCulled = false;
  haloMesh.renderOrder = 5;
  root.add(haloMesh);

  return {
    root,
    discMesh,
    haloMesh,
    discMat,
    haloMat,
    dispose() {
      discGeo.dispose();
      haloGeo.dispose();
      discTexture?.dispose?.();
      discMat.dispose();
      haloMat.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Main Factory: createSquad
// ---------------------------------------------------------------------------
export function createSquad({ scene, state, events, config, weapons } = {}) {
  const group = new THREE.Group();
  group.name = 'player-squad';
  if (scene) {
    scene.add(group);
  }

  const geoms = buildSoldierGeometries();
  const weaponGeoms = buildWeaponGeometries();

  // Grounded tactical PBR materials (crisp armor shading, zero flat neon plastic)
  const vertexMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.46,
    metalness: 0.28,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x38d8f0,
    emissive: 0x16b8e0,
    emissiveIntensity: 0.42,
    roughness: 0.28,
    metalness: 0.32,
  });

  const weaponMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.65,
  });

  const goldWeaponMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: 0x6b4508,
    emissiveIntensity: 0.16,
    roughness: 0.24,
    metalness: 0.86,
  });

  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x050a14,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });

  // Compact warm amber-gold muzzle flash (no HDR white washout)
  const muzzleMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const shardMat = new THREE.MeshStandardMaterial({
    color: 0x1e74e0,
    emissive: 0x1680c8,
    emissiveIntensity: 0.45,
    roughness: 0.32,
    metalness: 0.25,
  });

  // Helper to build a non-culled InstancedMesh
  function makeInstanced(geometry, material, capacity, castShadow = false) {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = false;
    mesh.count = 0;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  }

  const shadowMesh = makeInstanced(geoms.shadowGeo, shadowMat, MAX_UNITS, false);
  const bodyMesh = makeInstanced(geoms.bodyGeo, vertexMat, MAX_UNITS, true);
  const trimMesh = makeInstanced(geoms.trimGeo, trimMat, MAX_UNITS, false);
  const leftLegMesh = makeInstanced(geoms.legGeo, vertexMat, MAX_UNITS, false);
  const rightLegMesh = makeInstanced(geoms.legGeo, vertexMat, MAX_UNITS, false);
  const leftArmMesh = makeInstanced(geoms.leftArmGeo, vertexMat, MAX_UNITS, false);
  const rightArmMesh = makeInstanced(geoms.rightArmGeo, vertexMat, MAX_UNITS, false);
  const muzzleMesh = makeInstanced(geoms.muzzleGeo, muzzleMat, MAX_UNITS, false);
  const burstMesh = makeInstanced(geoms.shardGeo, shardMat, BURST_POOL_SIZE, false);

  // One InstancedMesh per weapon type; only active weapon is visible (1 draw call!)
  const weaponMeshes = {};
  for (let i = 0; i < WEAPON_IDS.length; i++) {
    const id = WEAPON_IDS[i];
    const mat = id === 'gold_minigun' ? goldWeaponMat : weaponMat;
    weaponMeshes[id] = makeInstanced(weaponGeoms[id], mat, MAX_UNITS, false);
  }

  // Floating pill count badge
  const badge = createCountBadge();
  group.add(badge.sprite);

  // Glowing #C6FF2E acid-lime Overdrive energy ring under the squad
  const limeHex = config?.COLORS?.limeHex ?? 0xc6ff2e;
  const overdriveRing = createOverdriveRing(limeHex);
  group.add(overdriveRing.root);

  // Companion vehicles containers (lazy populated on demand)
  const tankHolder = new THREE.Group();
  tankHolder.name = 'companion-mini-tank';
  tankHolder.visible = false;
  group.add(tankHolder);

  const droneHolder = new THREE.Group();
  droneHolder.name = 'companion-battle-drone';
  droneHolder.visible = false;
  group.add(droneHolder);

  let tankBuilt = false;
  let droneBuilt = false;
  let tankMesh = null;
  let droneMesh = null;
  let tankActive = false;
  let droneActive = false;
  let tankPop = 0;
  let dronePop = 0;
  let tankRecoil = 0;
  let tankX = -2.2;
  let droneX = 2.0;
  let companionClock = 0;
  const tankPosRef = { x: -2.2, y: 0, z: 0.25 };
  const dronePosRef = { x: 2.0, y: 2.35, z: -0.35 };

  function ensureTankMesh() {
    if (tankBuilt) return;
    tankBuilt = true;
    try {
      if (weapons && typeof weapons.createCompanionMesh === 'function') {
        const external = weapons.createCompanionMesh('mini_tank');
        if (external && external.isObject3D) {
          tankMesh = external;
        }
      }
    } catch (err) {
      console.warn('[squad] weapons.createCompanionMesh("mini_tank") failed, using fallback:', err);
    }
    if (!tankMesh) {
      tankMesh = buildFallbackMiniTank();
    }
    tankHolder.add(tankMesh);
  }

  function ensureDroneMesh() {
    if (droneBuilt) return;
    droneBuilt = true;
    try {
      if (weapons && typeof weapons.createCompanionMesh === 'function') {
        const external = weapons.createCompanionMesh('battle_drone');
        if (external && external.isObject3D) {
          droneMesh = external;
        }
      }
    } catch (err) {
      console.warn('[squad] weapons.createCompanionMesh("battle_drone") failed, using fallback:', err);
    }
    if (!droneMesh) {
      droneMesh = buildFallbackBattleDrone();
    }
    droneHolder.add(droneMesh);
  }

  // -------------------------------------------------------------------------
  // Per-unit runtime state (pre-allocated — zero per-frame allocations)
  // -------------------------------------------------------------------------
  const units = new Array(MAX_UNITS);
  const unitPositionsPool = new Array(MAX_UNITS);
  const fireOriginsPool = new Array(MAX_UNITS);
  const unitPositionsView = [];
  const fireOriginsView = [];

  for (let i = 0; i < MAX_UNITS; i++) {
    units[i] = {
      x: 0,
      z: 0,
      targetX: 0,
      targetZ: 0,
      vx: 0,
      bank: 0,
      phaseOffset: (i * 1.6180339) % (Math.PI * 2),
      popTimer: 0, // > 0 while bouncing in
      popDelay: 0,
      recoil: 0, // 0..1 recoil kickback
      muzzleTimer: 0,
      muzzleRoll: 0,
    };
    unitPositionsPool[i] = { x: 0, y: 0.86, z: 0 };
    fireOriginsPool[i] = { x: 0, y: 0.88, z: -0.45 };
  }

  // Blue burst particle pool (when losing soldiers)
  const burstParticles = new Array(BURST_POOL_SIZE);
  let burstCursor = 0;
  let activeBurstCount = 0;

  for (let i = 0; i < BURST_POOL_SIZE; i++) {
    burstParticles[i] = {
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      vrx: 0,
      vry: 0,
      age: 0,
      life: 0.45,
      scale: 1,
    };
  }

  function spawnBlueBurst(worldX, worldZ, count = 6) {
    for (let k = 0; k < count; k++) {
      const p = burstParticles[burstCursor];
      burstCursor = (burstCursor + 1) % BURST_POOL_SIZE;

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.4 + Math.random() * 4.2;
      p.active = true;
      p.x = worldX + (Math.random() - 0.5) * 0.25;
      p.y = 0.45 + Math.random() * 0.7;
      p.z = worldZ + (Math.random() - 0.5) * 0.25;
      p.vx = Math.cos(angle) * speed;
      p.vy = 3.2 + Math.random() * 4.6;
      p.vz = Math.sin(angle) * speed;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.vrx = (Math.random() - 0.5) * 14;
      p.vry = (Math.random() - 0.5) * 14;
      p.age = 0;
      p.life = 0.34 + Math.random() * 0.24;
      p.scale = 0.8 + Math.random() * 0.85;
    }
  }

  // Reusable scratch transforms (zero GC pressure inside update loop)
  const dummyMatrix = new THREE.Matrix4();
  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyEuler = new THREE.Euler();
  const dummyScale = new THREE.Vector3();
  const trimNormalColor = new THREE.Color(0x38d8f0);
  const trimLimeColor = new THREE.Color(limeHex);
  const trimFrenzyColor = new THREE.Color(0xe0489e);
  const trimWorkColor = new THREE.Color();
  const muzzleAmberCore = new THREE.Color(0xffb84d);
  const overdriveGoldColor = new THREE.Color(0xd8e84a);
  const overdriveWorkColor = new THREE.Color();

  // Internal state
  let currentCount = 0;
  let currentWeaponId = 'pistol';
  let runClock = 0;
  let overdriveClock = 0;
  let overdriveAlpha = 0;
  let effectiveCenterX = 0;
  let prevCenterX = 0;
  let crowdRadiusX = 0;
  let crowdRadiusZ = 0;
  let currentBoundingRadius = 0;
  let unitScale = 1;
  let badgePulse = 0; // positive = join pop, negative = loss shake
  let recoilCursor = 0;
  let staggerTimer = 0;
  let fireGlowTimer = 0;

  // -------------------------------------------------------------------------
  // Golden-angle spiral layout with strict [-4.3, +4.3] bridge clamping
  // -------------------------------------------------------------------------
  function computeFormationTargets(snapImmediate = false) {
    const rawSquadX = Number.isFinite(state?.squadX) ? state.squadX : 0;
    const clampedInputX = THREE.MathUtils.clamp(rawSquadX, -BRIDGE_BOUND_X, BRIDGE_BOUND_X);

    if (currentCount <= 0) {
      effectiveCenterX = clampedInputX;
      crowdRadiusX = 0;
      crowdRadiusZ = 0;
      currentBoundingRadius = 0;
      unitPositionsView.length = 0;
      fireOriginsView.length = 0;
      return;
    }

    // Tighter spacing and slightly scaled-down soldiers as army swells toward 120
    const densityT = Math.min(1, Math.max(0, (currentCount - 6) / 114));
    const spacing = 0.56 - 0.205 * densityT;
    unitScale = currentCount <= 20 ? 1.0 : 1.0 - 0.17 * Math.min(1, (currentCount - 20) / 100);

    const aspectX = 0.88;
    const aspectZ = 1.08;

    const maxR = currentCount > 1 ? spacing * Math.sqrt(currentCount - 1) : 0;
    const naturalRadiusX = maxR * aspectX;
    const naturalRadiusZ = Math.min(3.9, maxR * aspectZ);

    // Keep formation neatly inside bridge without flattening soldiers into a single wall
    const maxSafeRadiusX = Math.min(naturalRadiusX, BRIDGE_BOUND_X - 0.25);
    const xCompress = naturalRadiusX > 0.001 ? Math.min(1, maxSafeRadiusX / naturalRadiusX) : 1;

    // Softly compress slightly when pressing against guardrails, then clamp formation center
    const edgePressure = Math.max(0, Math.abs(clampedInputX) + maxSafeRadiusX - BRIDGE_BOUND_X);
    const edgeSquash = edgePressure > 0 ? Math.max(0.82, 1 - edgePressure * 0.06) : 1;
    const appliedRadiusX = maxSafeRadiusX * edgeSquash;

    const centerLimit = Math.max(0, BRIDGE_BOUND_X - appliedRadiusX);
    effectiveCenterX = THREE.MathUtils.clamp(clampedInputX, -centerLimit, centerLimit);

    crowdRadiusX = appliedRadiusX;
    crowdRadiusZ = naturalRadiusZ;

    let maxDistSq = 0;

    for (let i = 0; i < currentCount; i++) {
      let localX = 0;
      let localZ = 0;
      if (i > 0) {
        const r = spacing * Math.sqrt(i);
        const theta = i * GOLDEN_ANGLE;
        localX = Math.cos(theta) * r * aspectX * xCompress * edgeSquash;
        localZ = Math.sin(theta) * r * aspectZ;
        // Clamp Z softly so trailing soldiers stay comfortably ahead of camera
        localZ = THREE.MathUtils.clamp(localZ, -3.9, 3.8);
      }

      const tx = THREE.MathUtils.clamp(effectiveCenterX + localX, -BRIDGE_BOUND_X, BRIDGE_BOUND_X);
      const tz = localZ;

      const u = units[i];
      u.targetX = tx;
      u.targetZ = tz;

      if (snapImmediate) {
        u.x = tx;
        u.z = tz;
        u.vx = 0;
        u.bank = 0;
      } else {
        u.x = THREE.MathUtils.clamp(u.x, -BRIDGE_BOUND_X, BRIDGE_BOUND_X);
      }

      const dx = u.x - effectiveCenterX;
      const distSq = dx * dx + u.z * u.z;
      if (distSq > maxDistSq) maxDistSq = distSq;

      // Keep views synchronously up to date (torso/gun height for firing & VFX)
      const posObj = unitPositionsPool[i];
      posObj.x = u.x;
      posObj.y = 0.86 * unitScale;
      posObj.z = u.z;

      const fireObj = fireOriginsPool[i];
      fireObj.x = THREE.MathUtils.clamp(u.x + 0.16 * unitScale, -BRIDGE_BOUND_X, BRIDGE_BOUND_X);
      fireObj.y = 0.88 * unitScale;
      fireObj.z = u.z - 0.42 * unitScale;
    }

    currentBoundingRadius = currentCount === 1
      ? 0.48
      : Math.min(3.85, Math.sqrt(maxDistSq) + 0.38 * unitScale);

    unitPositionsView.length = currentCount;
    fireOriginsView.length = currentCount;
    for (let i = 0; i < currentCount; i++) {
      unitPositionsView[i] = unitPositionsPool[i];
      fireOriginsView[i] = fireOriginsPool[i];
    }
  }

  // -------------------------------------------------------------------------
  // Weapon visual sync
  // -------------------------------------------------------------------------
  function syncActiveWeapon() {
    const requested = state?.weaponId;
    const nextId = requested && weaponMeshes[requested] ? requested : 'pistol';
    if (nextId !== currentWeaponId) {
      currentWeaponId = nextId;
    }

    for (let i = 0; i < WEAPON_IDS.length; i++) {
      const id = WEAPON_IDS[i];
      const mesh = weaponMeshes[id];
      const isActive = id === currentWeaponId && currentCount > 0;
      mesh.visible = isActive;
      mesh.count = isActive ? currentCount : 0;
    }

    const wColor =
      (state?.giantBulletsTimer > 0 ? 0xffa82b : null) ??
      config?.WEAPONS?.[currentWeaponId]?.color ??
      DEFAULT_WEAPON_COLORS[currentWeaponId] ??
      0xffb84d;
    // Blend toward crisp warm amber-gold core (avoids harsh neon-white bloom)
    muzzleMat.color.setHex(wColor).lerp(muzzleAmberCore, 0.72);
  }

  // -------------------------------------------------------------------------
  // Count management: setCount / addCount / multiplyCount
  // -------------------------------------------------------------------------
  function applyCount(rawCount, { silent = false, snap = false } = {}) {
    const parsed = Number.isFinite(rawCount) ? Math.round(rawCount) : 0;
    const nextCount = Math.max(0, Math.min(MAX_UNITS, parsed));
    const prevCount = currentCount;

    if (state) {
      state.squadCount = nextCount;
      if (nextCount > (state.peakSquad || 0)) {
        state.peakSquad = nextCount;
      }
    }

    if (nextCount === prevCount && !snap) {
      badge.redraw(nextCount);
      badge.sprite.visible = nextCount > 0;
      return currentCount;
    }

    // Handle losses -> spawn vibrant blue burst shards at lost soldiers' positions!
    if (nextCount < prevCount && !silent) {
      const lostCount = prevCount - nextCount;
      const burstEmitters = Math.min(lostCount, 14);
      const step = Math.max(1, Math.floor(lostCount / burstEmitters));
      const shardsPerUnit = lostCount > 8 ? 4 : 7;

      for (let i = nextCount; i < prevCount; i += step) {
        spawnBlueBurst(units[i].x, units[i].z, shardsPerUnit);
      }
      badgePulse = -1.0;
      staggerTimer = 0.16;
    }

    currentCount = nextCount;
    computeFormationTargets(snap);

    // Handle joins -> elastic pop-in bounce wave on newly arrived soldiers!
    if (nextCount > prevCount && !silent) {
      const added = nextCount - prevCount;
      const maxWaveDelay = Math.min(0.14, added * 0.006);
      for (let i = prevCount; i < nextCount; i++) {
        const u = units[i];
        const frac = added > 1 ? (i - prevCount) / (added - 1) : 0;
        // Start slightly nearer the squad center so they pop outward dynamically
        u.x = THREE.MathUtils.clamp(
          THREE.MathUtils.lerp(effectiveCenterX, u.targetX, 0.45),
          -BRIDGE_BOUND_X,
          BRIDGE_BOUND_X
        );
        u.z = u.targetZ * 0.45;
        u.popTimer = 1.0;
        u.popDelay = frac * maxWaveDelay;
        u.recoil = 0;
        u.muzzleTimer = 0;
        u.bank = 0;
      }
      badgePulse = added >= 8 ? 1.35 : 1.0;
    } else if (snap) {
      for (let i = 0; i < currentCount; i++) {
        units[i].popTimer = 0;
        units[i].popDelay = 0;
        units[i].recoil = 0;
        units[i].muzzleTimer = 0;
        units[i].bank = 0;
      }
    }

    // Update InstancedMesh counts & visibility
    const hasUnits = currentCount > 0;
    shadowMesh.count = currentCount;
    shadowMesh.visible = hasUnits;
    bodyMesh.count = currentCount;
    bodyMesh.visible = hasUnits;
    trimMesh.count = currentCount;
    trimMesh.visible = hasUnits;
    leftLegMesh.count = currentCount;
    leftLegMesh.visible = hasUnits;
    rightLegMesh.count = currentCount;
    rightLegMesh.visible = hasUnits;
    leftArmMesh.count = currentCount;
    leftArmMesh.visible = hasUnits;
    rightArmMesh.count = currentCount;
    rightArmMesh.visible = hasUnits;
    muzzleMesh.count = currentCount;
    muzzleMesh.visible = hasUnits;

    syncActiveWeapon();

    badge.redraw(currentCount);
    badge.sprite.visible = hasUnits;

    if (!silent && nextCount !== prevCount) {
      events?.emit?.('squad:change', {
        count: currentCount,
        prev: prevCount,
        delta: currentCount - prevCount,
        x: effectiveCenterX,
      });
    }

    return currentCount;
  }

  function setCount(n) {
    return applyCount(n, { silent: false, snap: false });
  }

  function addCount(delta) {
    const d = Number.isFinite(delta) ? Math.round(delta) : 0;
    return applyCount(currentCount + d, { silent: false, snap: false });
  }

  function multiplyCount(factor) {
    const f = Number.isFinite(factor) ? factor : 1;
    if (currentCount <= 0) return applyCount(0, { silent: false, snap: false });
    let next;
    if (f <= 0) {
      next = 0;
    } else if (f >= 1) {
      next = Math.round(currentCount * f);
    } else {
      // Division gate (e.g. ÷2): shrink aggressively but leave 1 if >= 1 unless floored to 0?
      // Math.max(1, Math.floor(...)) ensures ÷2 halves 10->5, 3->1, 2->1 without cheap instant-kill at 1
      next = Math.max(1, Math.floor(currentCount * f));
    }
    return applyCount(next, { silent: false, snap: false });
  }

  // -------------------------------------------------------------------------
  // Event hooks: recoil kick, weapon pickup pop, buff triggers
  // -------------------------------------------------------------------------
  function onShoot(payload) {
    if (currentCount <= 0) return;

    const src = payload?.source;
    if (src === 'tank' || src === 'mini_tank') {
      tankRecoil = 1.0;
      return;
    }
    if (src === 'drone' || src === 'battle_drone') {
      return;
    }

    const wDef = config?.WEAPONS?.[currentWeaponId];
    const baseRecoil = payload?.recoil ?? wDef?.recoil ?? 0.1;
    const isOverdrive = (state?.driveLevel || 0) >= 1 || (state?.frenzyTimer || 0) > 0;
    const recoilStrength = Math.min(1.28, 0.55 + baseRecoil * 3.1) * (isOverdrive ? 1.12 : 1.0);
    fireGlowTimer = 0.08;

    // Bolder weapon recoil kick across active soldiers with organic stagger
    for (let i = 0; i < currentCount; i++) {
      const u = units[i];
      u.recoil = Math.max(u.recoil, recoilStrength * (0.76 + Math.random() * 0.36));
    }

    // Light up a compact rotating wave of warm amber muzzle flashes (capped so 60+ units stay crystal clear)
    const flashCap = isOverdrive ? 18 : 14;
    const flashCount = currentCount <= 12 ? currentCount : Math.min(flashCap, Math.ceil(currentCount * 0.22));
    for (let k = 0; k < flashCount; k++) {
      const idx = (recoilCursor + k) % currentCount;
      const u = units[idx];
      u.muzzleTimer = MUZZLE_DURATION;
      u.muzzleRoll = Math.random() * Math.PI * 2;
    }
    recoilCursor = (recoilCursor + flashCount) % Math.max(1, currentCount);

    // Subtle tank recoil rhythm if tank is active and no separate tank shoot events fire
    if (tankActive && Math.random() < 0.25) {
      tankRecoil = Math.max(tankRecoil, 0.72);
    }
  }

  function onWeaponPickup() {
    syncActiveWeapon();
    // Celebratory mini-hop wave across squad so new weapon pickup feels awesome
    for (let i = 0; i < currentCount; i++) {
      units[i].popTimer = Math.max(units[i].popTimer, 0.55);
      units[i].popDelay = Math.min(0.08, i * 0.002);
    }
    badgePulse = Math.max(badgePulse, 0.85);
  }

  function onPlayerHit() {
    staggerTimer = Math.max(staggerTimer, 0.15);
  }

  const unsubShoot = events?.on?.('shoot', onShoot);
  const unsubWeapon = events?.on?.('weapon:pickup', onWeaponPickup);
  const unsubHit = events?.on?.('player:hit', onPlayerHit);

  // -------------------------------------------------------------------------
  // Companion vehicles update
  // -------------------------------------------------------------------------
  function updateCompanions(dt, isPlaying) {
    const wantTank = Boolean(state?.hasTank) && currentCount > 0;
    const wantDrone = Boolean(state?.hasDrone) && currentCount > 0;

    if (wantTank && !tankActive) {
      ensureTankMesh();
      tankActive = true;
      tankHolder.visible = true;
      tankPop = 1.0;
      tankX = THREE.MathUtils.clamp(effectiveCenterX - Math.max(1.5, crowdRadiusX + 0.75), -COMPANION_BOUND_X, COMPANION_BOUND_X);
    } else if (!wantTank && tankActive) {
      tankActive = false;
      tankHolder.visible = false;
      tankPop = 0;
    }

    if (wantDrone && !droneActive) {
      ensureDroneMesh();
      droneActive = true;
      droneHolder.visible = true;
      dronePop = 1.0;
      droneX = THREE.MathUtils.clamp(effectiveCenterX + Math.max(1.4, crowdRadiusX + 0.6), -COMPANION_BOUND_X, COMPANION_BOUND_X);
    } else if (!wantDrone && droneActive) {
      droneActive = false;
      droneHolder.visible = false;
      dronePop = 0;
    }

    if (isPlaying) {
      companionClock += dt;
    }

    if (tankActive) {
      // Ride on left flank; gracefully switch to right flank if pushed tight to left guardrail
      const flankOffset = Math.min(2.6, Math.max(1.45, crowdRadiusX + 0.85));
      const preferredLeft = effectiveCenterX - flankOffset;
      const targetTankX =
        preferredLeft < -COMPANION_BOUND_X + 0.15
          ? THREE.MathUtils.clamp(effectiveCenterX + flankOffset, -COMPANION_BOUND_X, COMPANION_BOUND_X)
          : THREE.MathUtils.clamp(preferredLeft, -COMPANION_BOUND_X, COMPANION_BOUND_X);

      const tankLerp = 1 - Math.exp(-8.5 * dt);
      const prevTX = tankX;
      tankX = THREE.MathUtils.clamp(tankX + (targetTankX - tankX) * tankLerp, -COMPANION_BOUND_X, COMPANION_BOUND_X);
      const tankVelX = dt > 0.0001 ? (tankX - prevTX) / dt : 0;

      if (tankPop > 0) tankPop = Math.max(0, tankPop - dt * 2.8);
      if (tankRecoil > 0) tankRecoil = Math.max(0, tankRecoil - dt * 5.5);

      const popScale = tankPop > 0 ? 1 + Math.sin(tankPop * Math.PI) * 0.32 - tankPop * 0.45 : 1;
      const rumbleY = isPlaying ? Math.abs(Math.sin(runClock * 1.8)) * 0.045 : 0;
      const tankZ = 0.25 + tankRecoil * 0.18;

      tankHolder.position.set(tankX, rumbleY, tankZ);
      tankHolder.rotation.set(tankRecoil * 0.09, 0, THREE.MathUtils.clamp(-tankVelX * 0.025, -0.14, 0.14));
      tankHolder.scale.setScalar(Math.max(0.01, popScale));

      // Share live companion position with weapons module so tank shells launch right from the barrel
      tankPosRef.x = tankX;
      tankPosRef.y = rumbleY;
      tankPosRef.z = tankZ;
      if (state) state.tankPos = tankPosRef;

      // Delegate custom animation if weapons.createCompanionMesh provides userData.animate
      if (typeof tankMesh?.userData?.animate === 'function') {
        tankMesh.userData.animate(dt, companionClock);
      } else {
        const turret = tankMesh?.userData?.turret || tankMesh?.getObjectByName?.('turret');
        if (turret) {
          turret.rotation.y = Math.sin(companionClock * 2.1) * 0.18;
        }
      }
    }

    if (droneActive) {
      const flankOffset = Math.min(2.6, Math.max(1.35, crowdRadiusX + 0.65));
      const preferredRight = effectiveCenterX + flankOffset;
      const targetDroneX =
        preferredRight > COMPANION_BOUND_X - 0.15
          ? THREE.MathUtils.clamp(effectiveCenterX - flankOffset, -COMPANION_BOUND_X, COMPANION_BOUND_X)
          : THREE.MathUtils.clamp(preferredRight, -COMPANION_BOUND_X, COMPANION_BOUND_X);

      const droneLerp = 1 - Math.exp(-7.0 * dt);
      const prevDX = droneX;
      droneX = THREE.MathUtils.clamp(droneX + (targetDroneX - droneX) * droneLerp, -COMPANION_BOUND_X, COMPANION_BOUND_X);
      const droneVelX = dt > 0.0001 ? (droneX - prevDX) / dt : 0;

      if (dronePop > 0) dronePop = Math.max(0, dronePop - dt * 2.8);
      const popScale = dronePop > 0 ? 1 + Math.sin(dronePop * Math.PI) * 0.35 - dronePop * 0.5 : 1;

      const hoverY = 2.35 + Math.sin(companionClock * 4.4) * 0.20;
      const hoverZ = -0.35 + Math.cos(companionClock * 3.1) * 0.26;

      droneHolder.position.set(droneX, hoverY, hoverZ);
      droneHolder.rotation.set(
        0.14 + Math.sin(companionClock * 3.4) * 0.05,
        Math.sin(companionClock * 2.2) * 0.12,
        THREE.MathUtils.clamp(-droneVelX * 0.055, -0.35, 0.35)
      );
      droneHolder.scale.setScalar(Math.max(0.01, popScale));

      // Share live companion position with weapons module so drone twin-bolts emit from the blasters
      dronePosRef.x = droneX;
      dronePosRef.y = hoverY;
      dronePosRef.z = hoverZ;
      if (state) state.dronePos = dronePosRef;

      if (typeof droneMesh?.userData?.animate === 'function') {
        droneMesh.userData.animate(dt, companionClock);
      } else {
        const rotors = droneMesh?.userData?.rotors;
        if (Array.isArray(rotors)) {
          for (let r = 0; r < rotors.length; r++) {
            rotors[r].rotation.y += dt * 24 * (r % 2 === 0 ? 1 : -1);
          }
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // Update blue burst shards (on soldier loss)
  // -------------------------------------------------------------------------
  function updateBurstShards(dt) {
    let anyActive = false;
    let writeIdx = 0;

    for (let i = 0; i < BURST_POOL_SIZE; i++) {
      const p = burstParticles[i];
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }

      anyActive = true;
      p.vy -= 17.5 * dt;
      p.vx *= 1 - Math.min(0.9, 1.8 * dt);
      p.vz *= 1 - Math.min(0.9, 1.8 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy = Math.abs(p.vy) * 0.35;
      }
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;

      const t = 1 - p.age / p.life;
      const s = p.scale * (0.25 + 0.85 * t);

      dummyPos.set(p.x, p.y, p.z);
      dummyEuler.set(p.rx, p.ry, 0);
      dummyQuat.setFromEuler(dummyEuler);
      dummyScale.setScalar(s);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      burstMesh.setMatrixAt(writeIdx, dummyMatrix);
      writeIdx++;
    }

    activeBurstCount = writeIdx;
    burstMesh.count = activeBurstCount;
    burstMesh.visible = anyActive;
    if (anyActive) {
      burstMesh.instanceMatrix.needsUpdate = true;
    }
  }

  // -------------------------------------------------------------------------
  // Per-frame update(dt)
  // -------------------------------------------------------------------------
  function update(rawDt) {
    const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.05) : 0.016;
    const phase = state?.phase || 'playing';
    const isPaused = phase === 'paused';

    // Sanitize & sync squadCount if mutated externally (NaN / <0 / >MAX_UNITS / non-integer)
    if (state) {
      const rawCount = state.squadCount;
      const sanitizedCount = Number.isFinite(rawCount)
        ? Math.max(0, Math.min(MAX_UNITS, Math.round(rawCount)))
        : 0;
      if (sanitizedCount !== currentCount || !Number.isFinite(rawCount) || rawCount !== sanitizedCount) {
        applyCount(sanitizedCount, { silent: false, snap: false });
      }
      if (state.squadX !== undefined && !Number.isFinite(state.squadX)) {
        state.squadX = 0;
      }
    }

    // Keep active weapon visual synced
    syncActiveWeapon();

    // Update burst shards even if squad reached 0
    if (!isPaused) {
      updateBurstShards(dt);
    }

    if (currentCount <= 0) {
      updateCompanions(dt, false);
      badge.sprite.visible = false;
      overdriveAlpha = 0;
      overdriveRing.root.visible = false;
      return;
    }

    // Advance sprint stride proportional to state.speed + Drive/Frenzy energy
    const defaultSpeed = config?.BRIDGE?.baseSpeed ?? 20.5;
    const currentSpeed = Number.isFinite(state?.speed) ? Math.max(0, state.speed) : defaultSpeed;
    const speedRatio = currentSpeed / 15.5;
    const driveLevel = Number.isFinite(state?.driveLevel) ? Math.max(0, Math.floor(state.driveLevel)) : 0;
    const isFrenzy = (state?.frenzyTimer || 0) > 0;
    const isOverdrive = driveLevel >= 1 || isFrenzy;

    const driveStrideBoost = driveLevel >= 2 ? 1.15 : (driveLevel >= 1 ? 1.08 : 1.0);
    const frenzyBoost = isFrenzy ? 1.32 : 1.0;
    let animRate = Math.min(34, 13.0 * speedRatio * driveStrideBoost * frenzyBoost);
    if (phase === 'menu') animRate = 8.4;
    else if (phase === 'victory') animRate = 11.2;
    else if (isPaused) animRate = 0;

    runClock += dt * animRate;
    if (!isPaused) {
      overdriveClock += dt;
      if (fireGlowTimer > 0) fireGlowTimer = Math.max(0, fireGlowTimer - dt);
    }

    // Restrained tactical armor trim highlight: subtle cyan -> acid-lime on Drive -> warm pulse on Frenzy
    if (isFrenzy) {
      const pulse = 0.5 + 0.5 * Math.sin(overdriveClock * 14);
      trimWorkColor.copy(trimLimeColor).lerp(trimFrenzyColor, 0.3 + 0.55 * pulse);
      trimMat.color.copy(trimWorkColor);
      trimMat.emissive.copy(trimWorkColor);
      trimMat.emissiveIntensity = 0.52 + 0.18 * pulse;
    } else if (driveLevel >= 1) {
      const pulse = 0.5 + 0.5 * Math.sin(overdriveClock * (driveLevel >= 2 ? 12 : 8));
      const mix = driveLevel >= 2 ? 0.6 + 0.3 * pulse : 0.38 + 0.35 * pulse;
      trimWorkColor.copy(trimNormalColor).lerp(trimLimeColor, mix);
      trimMat.color.copy(trimWorkColor);
      trimMat.emissive.copy(trimWorkColor);
      trimMat.emissiveIntensity = (driveLevel >= 2 ? 0.52 : 0.44) + 0.12 * pulse;
    } else {
      trimMat.color.copy(trimNormalColor);
      trimMat.emissive.copy(trimNormalColor);
      trimMat.emissiveIntensity = 0.42;
    }

    // Subtle satin-gold heat glint while firing minigun (realistic metal, no glowing yellow blob)
    goldWeaponMat.emissiveIntensity = fireGlowTimer > 0 ? 0.26 : 0.16;

    // Recompute dynamic formation target positions around state.squadX
    prevCenterX = effectiveCenterX;
    computeFormationTargets(false);

    const centerVelX = dt > 0.0001 ? (effectiveCenterX - prevCenterX) / dt : 0;
    const activeWeaponMesh = weaponMeshes[currentWeaponId];
    const muzzleOffsetZ = WEAPON_MUZZLE_Z[currentWeaponId] ?? -0.68;
    const giantFlashMult = state?.giantBulletsTimer > 0 ? 1.32 : 1.0;
    const overdriveFlashMult = isOverdrive ? 1.08 : 1.0;

    if (staggerTimer > 0 && !isPaused) {
      staggerTimer = Math.max(0, staggerTimer - dt);
    }
    const staggerJitter = staggerTimer > 0 ? Math.sin(staggerTimer * 75) * 0.08 : 0;

    const isVictory = phase === 'victory';
    const isPlaying = phase === 'playing';
    const strideAmp = THREE.MathUtils.clamp(
      0.78 + (speedRatio - 1) * 0.24 + (driveLevel >= 1 ? 0.08 : 0),
      0.74,
      1.06
    );
    const runBobAmp = THREE.MathUtils.clamp(0.085 + (speedRatio - 1) * 0.032, 0.08, 0.13);
    const forwardLean = isPlaying
      ? -THREE.MathUtils.clamp(0.11 + (speedRatio - 1) * 0.1 + (driveLevel >= 1 ? 0.045 : 0), 0.11, 0.24)
      : -0.04;

    let maxDistSq = 0;

    for (let i = 0; i < currentCount; i++) {
      const u = units[i];

      // Smooth organic crowd wave following (inner units snappy, outer units softly elastic)
      if (!isPaused) {
        const followRate = i === 0 ? 24 : Math.max(12, 20.5 - Math.sqrt(i) * 0.65);
        const alpha = 1 - Math.exp(-followRate * dt);
        const oldX = u.x;
        u.x = THREE.MathUtils.clamp(u.x + (u.targetX - u.x) * alpha, -BRIDGE_BOUND_X, BRIDGE_BOUND_X);
        u.z += (u.targetZ - u.z) * alpha;
        u.vx = dt > 0.0001 ? (u.x - oldX) / dt : 0;

        // Snappy ±14° banking Z-roll reacting to lateral dart velocity
        const rawBank = THREE.MathUtils.clamp(
          -(u.vx * 0.05 + centerVelX * 0.024),
          -MAX_BANK_RAD,
          MAX_BANK_RAD
        );
        const bankRate = Math.abs(rawBank) > Math.abs(u.bank) ? 24 : 15;
        const bankAlpha = 1 - Math.exp(-bankRate * dt);
        u.bank = THREE.MathUtils.clamp(u.bank + (rawBank - u.bank) * bankAlpha, -MAX_BANK_RAD, MAX_BANK_RAD);
      }

      // Pop-in bounce curve for newly joined units (+10 / ×2)
      let popScale = 1.0;
      let popHopY = 0;
      if (u.popTimer > 0) {
        if (!isPaused) {
          if (u.popDelay > 0) {
            u.popDelay = Math.max(0, u.popDelay - dt);
          } else {
            u.popTimer = Math.max(0, u.popTimer - dt * 3.1);
          }
        }
        const progress = 1 - u.popTimer; // 0 -> 1
        if (u.popDelay > 0) {
          popScale = 0.01;
        } else {
          // Overshoot spring: 0 -> 1.32 -> 0.96 -> 1.0
          popScale =
            progress < 0.55
              ? THREE.MathUtils.lerp(0.15, 1.32, progress / 0.55)
              : THREE.MathUtils.lerp(1.32, 1.0, (progress - 0.55) / 0.45);
          popHopY = Math.sin(progress * Math.PI) * 0.36;
        }
      }

      // Decay bolder firing recoil & bright muzzle flash
      if (!isPaused) {
        if (u.recoil > 0) u.recoil = Math.max(0, u.recoil - dt * 11.0);
        if (u.muzzleTimer > 0) u.muzzleTimer = Math.max(0, u.muzzleTimer - dt);
      }

      const s = unitScale * popScale;
      const runPhase = runClock + u.phaseOffset;
      const stride = isVictory ? Math.sin(runPhase) * 0.38 : Math.sin(runPhase) * strideAmp;
      const runBob = isVictory
        ? Math.abs(Math.sin(runPhase * 0.9)) * 0.34
        : Math.abs(Math.sin(runPhase)) * runBobAmp;

      const recoilZ = u.recoil * 0.19 * s;
      const recoilPitch = u.recoil * 0.21;
      const turnBank = u.bank;
      const turnYaw = -turnBank * 0.45;

      const wx = u.x + staggerJitter;
      const wz = u.z;
      const wy = popHopY;

      // Update exported world-space unit & muzzle positions
      const posObj = unitPositionsPool[i];
      posObj.x = u.x;
      posObj.y = (0.86 + runBob) * unitScale + wy;
      posObj.z = wz;

      const fireObj = fireOriginsPool[i];
      fireObj.x = THREE.MathUtils.clamp(u.x + 0.16 * unitScale, -BRIDGE_BOUND_X, BRIDGE_BOUND_X);
      fireObj.y = (0.88 + runBob) * unitScale + wy;
      fireObj.z = wz - 0.42 * unitScale;

      const dx = u.x - effectiveCenterX;
      const dSq = dx * dx + wz * wz;
      if (dSq > maxDistSq) maxDistSq = dSq;

      // 1) Ground contact shadow disc
      const shadowScale = s * Math.max(0.5, 1 - (wy + runBob) * 0.45);
      dummyPos.set(wx, 0.022, wz);
      dummyQuat.identity();
      dummyScale.set(shadowScale, 1, shadowScale);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      shadowMesh.setMatrixAt(i, dummyMatrix);

      // 2) Left & right animated running legs (pivoted at hip y = 0.456 * s)
      const hipY = wy + (0.456 + runBob) * s;
      dummyScale.setScalar(s);

      dummyPos.set(wx - 0.115 * s, hipY, wz);
      dummyEuler.set(stride, turnYaw * 0.35, turnBank * 0.45);
      dummyQuat.setFromEuler(dummyEuler);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      leftLegMesh.setMatrixAt(i, dummyMatrix);

      dummyPos.set(wx + 0.115 * s, hipY, wz);
      dummyEuler.set(-stride, turnYaw * 0.35, turnBank * 0.45);
      dummyQuat.setFromEuler(dummyEuler);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      rightLegMesh.setMatrixAt(i, dummyMatrix);

      // 3) Upper body (cobalt vest + backpack + cobalt helmet) & glowing cyan/lime trim
      dummyPos.set(wx, hipY, wz + recoilZ * 0.55);
      dummyEuler.set(forwardLean + recoilPitch * 0.62, Math.sin(runPhase) * 0.068 + turnYaw, turnBank);
      dummyQuat.setFromEuler(dummyEuler);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      bodyMesh.setMatrixAt(i, dummyMatrix);
      trimMesh.setMatrixAt(i, dummyMatrix);

      // 4) Arms holding weapon
      const shoulderY = hipY + 0.37 * s;
      const armPitch = isVictory ? 0.85 : recoilPitch * 0.95;

      dummyPos.set(wx + 0.25 * s, shoulderY, wz + recoilZ * 0.85);
      dummyEuler.set(armPitch, turnYaw * 0.75, turnBank);
      dummyQuat.setFromEuler(dummyEuler);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      rightArmMesh.setMatrixAt(i, dummyMatrix);

      dummyPos.set(wx - 0.25 * s, shoulderY, wz + recoilZ * 0.75);
      dummyEuler.set(armPitch, turnYaw * 0.75, turnBank);
      dummyQuat.setFromEuler(dummyEuler);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      leftArmMesh.setMatrixAt(i, dummyMatrix);

      // 5) Active held weapon (punchy recoil kick & ±14° bank follow)
      dummyPos.set(wx + 0.17 * s, hipY + 0.31 * s, wz - 0.26 * s + recoilZ * 1.15);
      dummyEuler.set(recoilPitch * 1.18, turnYaw * 0.65, turnBank * 0.92);
      dummyQuat.setFromEuler(dummyEuler);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      activeWeaponMesh.setMatrixAt(i, dummyMatrix);

      // 6) Compact warm amber-gold muzzle flash (0.55x size so sculpted soldiers stay sharp)
      if (u.muzzleTimer > 0 && isPlaying) {
        const flashFrac = u.muzzleTimer / MUZZLE_DURATION;
        const flashScale = s * giantFlashMult * overdriveFlashMult * (0.62 + flashFrac * 0.42);
        dummyPos.set(
          wx + 0.17 * s,
          hipY + 0.34 * s,
          wz + (muzzleOffsetZ - 0.04) * s + recoilZ
        );
        dummyEuler.set(0, 0, u.muzzleRoll);
        dummyQuat.setFromEuler(dummyEuler);
        dummyScale.setScalar(flashScale);
        dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      } else {
        dummyMatrix.makeScale(0, 0, 0);
      }
      muzzleMesh.setMatrixAt(i, dummyMatrix);
    }

    currentBoundingRadius = currentCount === 1
      ? 0.48
      : Math.min(3.85, Math.sqrt(maxDistSq) + 0.38 * unitScale);

    // Update sleek thin crisp #C6FF2E acid-lime Overdrive tech ring under squad (opacity <= 0.42)
    const wantRing = isOverdrive && isPlaying;
    if (!isPaused) {
      const targetAlpha = wantRing ? 1 : 0;
      const alphaRate = wantRing ? 8.5 : 5.5;
      overdriveAlpha += (targetAlpha - overdriveAlpha) * (1 - Math.exp(-alphaRate * dt));
      if (overdriveAlpha < 0.005 && !wantRing) overdriveAlpha = 0;
    }

    if (overdriveAlpha > 0.005) {
      const spinSpeed = isFrenzy ? 4.8 : (driveLevel >= 2 ? 4.2 : 2.6);
      const pulseAmp = isFrenzy || driveLevel >= 2 ? 0.035 : 0.02;
      const pulseWave = 1 + Math.sin(overdriveClock * (driveLevel >= 2 || isFrenzy ? 12 : 8)) * pulseAmp;

      const naturalRingRadius = Math.max(1.05, Math.min(3.65, currentBoundingRadius + 0.34));
      const bridgeRoom = Math.max(1.05, 4.65 - Math.abs(effectiveCenterX));
      const ringRadius = Math.min(naturalRingRadius, bridgeRoom) * (0.86 + 0.14 * overdriveAlpha) * pulseWave;

      overdriveRing.root.visible = true;
      overdriveRing.root.position.set(effectiveCenterX, 0.038, 0);
      overdriveRing.root.scale.set(ringRadius, 1, ringRadius);

      if (!isPaused) {
        overdriveRing.discMesh.rotation.y += dt * spinSpeed;
        overdriveRing.haloMesh.rotation.y -= dt * (spinSpeed * 0.72);
      }

      if (isFrenzy) {
        const shimmer = 0.5 + 0.5 * Math.sin(overdriveClock * 14);
        overdriveWorkColor.copy(trimLimeColor).lerp(overdriveGoldColor, 0.3 * shimmer);
        overdriveRing.haloMat.color.copy(overdriveWorkColor);
      } else {
        overdriveRing.haloMat.color.copy(trimLimeColor);
      }

      const discPeakOpacity = isFrenzy || driveLevel >= 2 ? 0.42 : 0.36;
      const haloPeakOpacity = isFrenzy || driveLevel >= 2 ? 0.38 : 0.32;
      overdriveRing.discMat.opacity = discPeakOpacity * overdriveAlpha;
      overdriveRing.haloMat.opacity = haloPeakOpacity * overdriveAlpha;
    } else {
      overdriveRing.root.visible = false;
    }

    // Upload updated instance transforms
    shadowMesh.instanceMatrix.needsUpdate = true;
    bodyMesh.instanceMatrix.needsUpdate = true;
    trimMesh.instanceMatrix.needsUpdate = true;
    leftLegMesh.instanceMatrix.needsUpdate = true;
    rightLegMesh.instanceMatrix.needsUpdate = true;
    leftArmMesh.instanceMatrix.needsUpdate = true;
    rightArmMesh.instanceMatrix.needsUpdate = true;
    activeWeaponMesh.instanceMatrix.needsUpdate = true;
    muzzleMesh.instanceMatrix.needsUpdate = true;

    // Update floating pill count badge position & pop/shake feedback
    if (!isPaused && badgePulse !== 0) {
      const decay = dt * 5.2;
      if (badgePulse > 0) badgePulse = Math.max(0, badgePulse - decay);
      else badgePulse = Math.min(0, badgePulse + decay);
    }

    const badgeHeight = 2.38 + Math.min(0.45, crowdRadiusZ * 0.12) + Math.sin(runClock * 0.35) * 0.08;
    const badgeShakeX = badgePulse < 0 ? Math.sin(badgePulse * 48) * 0.16 : 0;
    const badgeScaleMult =
      badgePulse > 0 ? 1 + badgePulse * 0.24 : 1 + badgePulse * 0.12;

    badge.sprite.position.set(
      THREE.MathUtils.clamp(effectiveCenterX + badgeShakeX, -3.9, 3.9),
      badgeHeight,
      -0.15
    );
    badge.sprite.scale.set(2.15 * badgeScaleMult, 0.94 * badgeScaleMult, 1);
    badge.sprite.visible = true;

    // Update optional companion mini-tank & battle drone
    updateCompanions(dt, isPlaying);
  }

  // -------------------------------------------------------------------------
  // Reset cleanly for new run
  // -------------------------------------------------------------------------
  function reset() {
    runClock = 0;
    companionClock = 0;
    overdriveClock = 0;
    overdriveAlpha = 0;
    overdriveRing.root.visible = false;
    badgePulse = 0;
    staggerTimer = 0;
    recoilCursor = 0;
    tankRecoil = 0;
    fireGlowTimer = 0;

    // Clear active burst shards
    for (let i = 0; i < BURST_POOL_SIZE; i++) {
      burstParticles[i].active = false;
    }
    activeBurstCount = 0;
    burstMesh.count = 0;
    burstMesh.visible = false;

    // Hide companions until state enables them again
    tankActive = false;
    droneActive = false;
    tankHolder.visible = false;
    droneHolder.visible = false;
    tankPop = 0;
    dronePop = 0;
    if (state) {
      state.tankPos = null;
      state.dronePos = null;
    }

    const initialCount = Number.isFinite(state?.squadCount) ? state.squadCount : 1;
    applyCount(initialCount, { silent: true, snap: true });

    // Perform an immediate pose write so initial frame renders cleanly
    update(0);
  }

  // Initialize from current state immediately on construction
  reset();

  return {
    group,
    update,
    reset,
    setCount,
    addCount,
    multiplyCount,
    getUnitPositions() {
      return unitPositionsView;
    },
    getFireOrigins() {
      return fireOriginsView;
    },
    getBoundingRadius() {
      return currentBoundingRadius;
    },
    dispose() {
      unsubShoot?.();
      unsubWeapon?.();
      unsubHit?.();
      if (scene) scene.remove(group);
      Object.values(geoms).forEach((g) => g.dispose?.());
      Object.values(weaponGeoms).forEach((g) => g.dispose?.());
      vertexMat.dispose();
      trimMat.dispose();
      weaponMat.dispose();
      goldWeaponMat.dispose();
      shadowMat.dispose();
      muzzleMat.dispose();
      shardMat.dispose();
      badge.texture?.dispose?.();
      badge.material.dispose();
      overdriveRing.dispose();
    },
  };
}

export default createSquad;
