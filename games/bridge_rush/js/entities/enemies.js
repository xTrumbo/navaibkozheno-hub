// Bridge Rush — Sculpted High-Performance Instanced Armored Raider Enemies
// 4 bespoke multi-part vertex-colored 3D classes (runner, fast, heavy, bomber)
// Capacity: 240 live + 96 tumbling ragdolls (0.28s) at 60fps on mobile.

import * as THREE from '../../vendor/three.module.min.js';

const MAX_ENEMIES = 240;
const MAX_RAGDOLLS = 96;
const MAX_RENDER_INSTANCES = MAX_ENEMIES + MAX_RAGDOLLS;
const MAX_RUNNERS = MAX_RENDER_INSTANCES;
const MAX_FAST = 140;
const MAX_HEAVIES = 64;
const MAX_RENDER_HEAVIES = MAX_HEAVIES + 24;
const MAX_BOMBERS = 80;
const MAX_RENDER_BOMBERS = MAX_BOMBERS + 24;
const MAX_BLASTS = 14;
const RAGDOLL_DURATION = 0.28;
const RAGDOLL_GRAVITY = 28.0;

const DEFAULT_BRIDGE = {
  width: 10,
  laneX: [-2.4, 2.4],
  clampX: 4.0,
  spawnZ: -105,
  despawnZ: 12,
  baseSpeed: 20.5,
};

const DEFAULT_ENEMY_TYPES = {
  runner: {
    id: 'runner',
    name: 'Runner',
    ruName: 'Бегун',
    hp: 22,
    speed: 6.5,
    radius: 0.48,
    scale: 1.0,
    color: 0xff2a3b,
    accentColor: 0xff707d,
    squadDamage: 1,
    coins: 2,
    score: 15,
    aoeRadius: 0,
    aoeDamage: 0,
  },
  fast: {
    id: 'fast',
    name: 'Sprinter',
    ruName: 'Спринтер',
    hp: 16,
    speed: 10.5,
    radius: 0.44,
    scale: 0.9,
    color: 0xff6229,
    accentColor: 0xffb82b,
    squadDamage: 1,
    coins: 3,
    score: 25,
    aoeRadius: 0,
    aoeDamage: 0,
  },
  heavy: {
    id: 'heavy',
    name: 'Heavy',
    ruName: 'Бронебой',
    hp: 115,
    speed: 4.2,
    radius: 0.78,
    scale: 1.48,
    color: 0x9e112b,
    accentColor: 0xff4866,
    squadDamage: 3,
    coins: 8,
    score: 65,
    aoeRadius: 0,
    aoeDamage: 0,
  },
  bomber: {
    id: 'bomber',
    name: 'Bomber',
    ruName: 'Подрывник',
    hp: 32,
    speed: 7.4,
    radius: 0.56,
    scale: 1.12,
    color: 0xff9f1c,
    accentColor: 0xff2a3b,
    squadDamage: 3,
    coins: 5,
    score: 45,
    aoeRadius: 3.4,
    aoeDamage: 65,
  },
};

// Grounded high-contrast tactical raider palette (rich dark crimson + gunmetal + steel)
const PAL = {
  crimsonMain: 0x9e1928,
  crimsonDark: 0x6b0f1b,
  crimsonHigh: 0xc22738,
  gunmetal: 0x22252e,
  gunmetalLight: 0x3b4150,
  steel: 0x6e788a,
  steelBright: 0xa4b0c4,
  scoutRust: 0xb83c18,
  scoutDark: 0x7d230e,
  scoutTrim: 0xdc721e,
  cautionYellow: 0xd89c22,
  cautionDark: 0x16181f,
  strapDark: 0x1a1c24,
  bombIron: 0x262932,
  viewportGlass: 0x223344,
};

function toLinearRGB(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

// Per-type behavioral & subtle tint tuning (sculpted colors live in vertex colors!)
const TYPE_STYLE = {
  runner: {
    bodyTint: [1.0, 1.0, 1.0],
    limbTint: [1.0, 1.0, 1.0],
    visorRGB: [1.65, 0.42, 0.16],
    visorScaleX: 1.0,
    visorScaleY: 0.85,
    visorOffY: 0.015,
    visorOffZ: 0.215,
    leanPitch: 0.27,
    widthScale: 1.0,
    strideAmp: 1.04,
    strideRate: 2.65,
    bobAmp: 0.145,
    homingSpeed: 4.7,
    knockbackResist: 0.0,
    weaveAmp: 0,
    weaveFreq: 0,
    hasShield: false,
    hasHpBar: false,
    hasBomberCore: false,
  },
  fast: {
    bodyTint: [1.0, 1.0, 1.0],
    limbTint: [1.14, 0.86, 0.72],
    visorRGB: [1.85, 1.15, 0.16],
    visorScaleX: 1.0,
    visorScaleY: 1.0,
    visorOffY: 0.01,
    visorOffZ: 0.21,
    leanPitch: 0.46,
    widthScale: 0.86,
    strideAmp: 1.2,
    strideRate: 2.8,
    bobAmp: 0.16,
    homingSpeed: 5.9,
    knockbackResist: 0.0,
    weaveAmp: 1.35,
    weaveFreq: 4.5,
    hasShield: false,
    hasHpBar: false,
    hasBomberCore: false,
  },
  heavy: {
    bodyTint: [1.0, 1.0, 1.0],
    limbTint: [0.84, 0.84, 0.88],
    visorRGB: [1.75, 0.24, 0.28],
    visorScaleX: 1.12,
    visorScaleY: 0.78,
    visorOffY: 0.015,
    visorOffZ: 0.245,
    leanPitch: 0.11,
    widthScale: 1.2,
    strideAmp: 0.56,
    strideRate: 1.85,
    bobAmp: 0.075,
    homingSpeed: 3.1,
    knockbackResist: 0.68,
    weaveAmp: 0,
    weaveFreq: 0,
    hasShield: true,
    hasHpBar: true,
    hasBomberCore: false,
  },
  bomber: {
    bodyTint: [1.0, 1.0, 1.0],
    limbTint: [0.95, 0.9, 0.86],
    visorRGB: [1.85, 0.95, 0.18],
    visorScaleX: 0.94,
    visorScaleY: 1.05,
    visorOffY: 0.01,
    visorOffZ: 0.215,
    leanPitch: 0.24,
    widthScale: 1.06,
    strideAmp: 1.0,
    strideRate: 2.55,
    bobAmp: 0.145,
    homingSpeed: 5.1,
    knockbackResist: 0.12,
    weaveAmp: 0.38,
    weaveFreq: 3.3,
    hasShield: false,
    hasHpBar: false,
    hasBomberCore: true,
  },
};

// Direct column-major YXZ transform writer into InstancedMesh Float32Array (zero temporary objects)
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

function writeScaleTranslateMatrix(arr, idx, px, py, pz, scx, scy, scz) {
  const o = idx << 4;
  arr[o] = scx;
  arr[o + 1] = 0;
  arr[o + 2] = 0;
  arr[o + 3] = 0;
  arr[o + 4] = 0;
  arr[o + 5] = scy;
  arr[o + 6] = 0;
  arr[o + 7] = 0;
  arr[o + 8] = 0;
  arr[o + 9] = 0;
  arr[o + 10] = scz;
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

/**
 * Merges multi-part geometries with baked per-part linear vertex colors
 * (position + normal + color) into a single zero-overhead BufferGeometry.
 */
function mergeColoredGeometries(parts) {
  const prepared = [];
  let totalVertices = 0;
  const tmpColor = new THREE.Color();

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const src = part.geom;
    const g = src.index ? src.toNonIndexed() : src.clone();

    if (part.sx !== undefined || part.sy !== undefined || part.sz !== undefined) {
      g.scale(part.sx ?? 1, part.sy ?? 1, part.sz ?? 1);
    }
    if (part.rx) g.rotateX(part.rx);
    if (part.ry) g.rotateY(part.ry);
    if (part.rz) g.rotateZ(part.rz);
    if (part.tx || part.ty || part.tz) {
      g.translate(part.tx || 0, part.ty || 0, part.tz || 0);
    }
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }

    const vCount = g.attributes.position.count;
    totalVertices += vCount;
    tmpColor.setHex(part.color !== undefined ? part.color : 0xffffff);
    prepared.push({
      geom: g,
      r: tmpColor.r,
      g: tmpColor.g,
      b: tmpColor.b,
    });
    src.dispose();
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const colors = new Float32Array(totalVertices * 3);
  let offset = 0;

  for (let i = 0; i < prepared.length; i++) {
    const item = prepared[i];
    const posArr = item.geom.attributes.position.array;
    const normArr = item.geom.attributes.normal.array;
    positions.set(posArr, offset);
    normals.set(normArr, offset);
    for (let j = 0; j < posArr.length; j += 3) {
      colors[offset + j] = item.r;
      colors[offset + j + 1] = item.g;
      colors[offset + j + 2] = item.b;
    }
    offset += posArr.length;
    item.geom.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

function buildFastArmGeometry(sideSign) {
  // Lean scout-assassin arm with swept metallic forearm blade!
  const bladeX = sideSign * 0.065;
  return mergeColoredGeometries([
    { geom: new THREE.SphereGeometry(0.082, 7, 6), color: PAL.gunmetal, ty: -0.02 },
    { geom: new THREE.CylinderGeometry(0.072, 0.058, 0.22, 6), color: PAL.gunmetal, ty: -0.13 },
    { geom: new THREE.CylinderGeometry(0.065, 0.065, 0.055, 6), color: PAL.gunmetalLight, ty: -0.23, tz: -0.01 },
    { geom: new THREE.CylinderGeometry(0.066, 0.078, 0.20, 6), color: PAL.scoutRust, ty: -0.33, tz: 0.01 },
    { geom: new THREE.BoxGeometry(0.11, 0.05, 0.13), color: PAL.gunmetalLight, ty: -0.41, tz: 0.015 },
    { geom: new THREE.DodecahedronGeometry(0.072, 0), color: PAL.cautionDark, ty: -0.46, tz: 0.02 },
    // Swept metallic forearm assassin blade mounted along outer forearm
    { geom: new THREE.BoxGeometry(0.05, 0.16, 0.09), color: PAL.gunmetalLight, tx: bladeX * 0.7, ty: -0.33, tz: -0.02 },
    {
      geom: new THREE.ConeGeometry(0.062, 0.50, 4),
      color: PAL.steelBright,
      sx: 0.34,
      sy: 1.0,
      sz: 1.35,
      rx: Math.PI + 0.16,
      tx: bladeX,
      ty: -0.44,
      tz: -0.06,
    },
    {
      geom: new THREE.BoxGeometry(0.022, 0.28, 0.045),
      color: PAL.scoutTrim,
      rx: 0.16,
      tx: bladeX,
      ty: -0.35,
      tz: -0.02,
    },
  ]);
}

function buildEnemyGeometries() {
  // 1) Shared tapered combat legs + knee pads + greaves + steel-toed boots (hip y=0 -> -0.56)
  const legGeom = mergeColoredGeometries([
    { geom: new THREE.CylinderGeometry(0.112, 0.086, 0.26, 7), color: PAL.gunmetal, ty: -0.13 },
    { geom: new THREE.BoxGeometry(0.14, 0.16, 0.06), color: PAL.crimsonDark, ty: -0.13, tz: 0.075 },
    { geom: new THREE.CylinderGeometry(0.082, 0.072, 0.07, 6), color: PAL.steel, rx: Math.PI / 2, ty: -0.255, tz: 0.085 },
    { geom: new THREE.CylinderGeometry(0.092, 0.074, 0.22, 7), color: PAL.crimsonMain, ty: -0.37, tz: 0.008 },
    { geom: new THREE.BoxGeometry(0.068, 0.19, 0.048), color: PAL.crimsonHigh, ty: -0.365, tz: 0.085 },
    { geom: new THREE.BoxGeometry(0.175, 0.105, 0.23), color: PAL.gunmetal, ty: -0.495, tz: 0.04 },
    { geom: new THREE.CylinderGeometry(0.058, 0.09, 0.09, 6), color: PAL.gunmetalLight, rx: Math.PI / 2, ty: -0.505, tz: 0.145 },
    { geom: new THREE.BoxGeometry(0.19, 0.042, 0.28), color: PAL.cautionDark, ty: -0.54, tz: 0.052 },
  ]);

  // 2) Sculpted armored raider arm + gauntlet (runner, heavy, bomber)
  const raiderArmGeom = mergeColoredGeometries([
    { geom: new THREE.SphereGeometry(0.095, 7, 6), color: PAL.gunmetal, ty: -0.02 },
    { geom: new THREE.CylinderGeometry(0.082, 0.07, 0.20, 7), color: PAL.gunmetal, ty: -0.125 },
    { geom: new THREE.CylinderGeometry(0.076, 0.076, 0.06, 6), color: PAL.gunmetalLight, ty: -0.225, tz: -0.015 },
    { geom: new THREE.CylinderGeometry(0.084, 0.096, 0.19, 7), color: PAL.crimsonMain, ty: -0.33, tz: 0.01 },
    { geom: new THREE.BoxGeometry(0.155, 0.058, 0.165), color: PAL.steel, ty: -0.405, tz: 0.02 },
    { geom: new THREE.DodecahedronGeometry(0.084, 0), color: PAL.cautionDark, ty: -0.455, tz: 0.02 },
  ]);

  // 3) Fast scout-assassin forearm-blade arms (mirrored left/right)
  const fastLeftArmGeom = buildFastArmGeometry(-1);
  const fastRightArmGeom = buildFastArmGeometry(1);

  // 4) RUNNER: Sculpted armored chest rib-plates + spiked pauldrons + tactical belt
  const runnerTorsoGeom = mergeColoredGeometries([
    // Tapered dark charcoal undersuit
    { geom: new THREE.CylinderGeometry(0.24, 0.19, 0.56, 7), color: PAL.gunmetal, ty: 0.29 },
    // 3 tiered angled crimson chest rib-plates
    { geom: new THREE.BoxGeometry(0.46, 0.14, 0.11), color: PAL.crimsonHigh, rx: 0.18, ty: 0.45, tz: 0.145 },
    { geom: new THREE.BoxGeometry(0.40, 0.11, 0.11), color: PAL.crimsonMain, rx: 0.14, ty: 0.335, tz: 0.155 },
    { geom: new THREE.BoxGeometry(0.34, 0.095, 0.10), color: PAL.crimsonDark, rx: 0.10, ty: 0.23, tz: 0.145 },
    // Steel center sternum bar + collar
    { geom: new THREE.BoxGeometry(0.085, 0.31, 0.065), color: PAL.steel, rx: 0.13, ty: 0.35, tz: 0.19 },
    { geom: new THREE.CylinderGeometry(0.165, 0.21, 0.09, 8), color: PAL.gunmetalLight, ty: 0.56 },
    // Back armor plate + steel spine ridge
    { geom: new THREE.BoxGeometry(0.34, 0.34, 0.11), color: PAL.crimsonDark, ty: 0.35, tz: -0.15 },
    { geom: new THREE.BoxGeometry(0.09, 0.36, 0.08), color: PAL.steel, ty: 0.35, tz: -0.185 },
    // Angled spiked shoulder pauldrons (L & R)
    { geom: new THREE.CylinderGeometry(0.125, 0.155, 0.19, 6), color: PAL.crimsonMain, rz: 0.38, tx: -0.315, ty: 0.49 },
    { geom: new THREE.CylinderGeometry(0.125, 0.155, 0.19, 6), color: PAL.crimsonMain, rz: -0.38, tx: 0.315, ty: 0.49 },
    { geom: new THREE.BoxGeometry(0.18, 0.055, 0.25), color: PAL.gunmetalLight, rz: 0.38, tx: -0.32, ty: 0.41 },
    { geom: new THREE.BoxGeometry(0.18, 0.055, 0.25), color: PAL.gunmetalLight, rz: -0.38, tx: 0.32, ty: 0.41 },
    { geom: new THREE.ConeGeometry(0.042, 0.15, 5), color: PAL.steel, rz: 0.45, tx: -0.36, ty: 0.60 },
    { geom: new THREE.ConeGeometry(0.042, 0.15, 5), color: PAL.steel, rz: -0.45, tx: 0.36, ty: 0.60 },
    // Tactical waist belt + buckle + side hip plates
    { geom: new THREE.CylinderGeometry(0.225, 0.22, 0.11, 8), color: PAL.cautionDark, ty: 0.05 },
    { geom: new THREE.BoxGeometry(0.12, 0.095, 0.07), color: PAL.steel, ty: 0.05, tz: 0.21 },
    { geom: new THREE.BoxGeometry(0.07, 0.14, 0.20), color: PAL.crimsonDark, tx: -0.23, ty: 0.04 },
    { geom: new THREE.BoxGeometry(0.07, 0.14, 0.20), color: PAL.crimsonDark, tx: 0.23, ty: 0.04 },
  ]);

  // 5) RUNNER: Angled spiked raider helmet + cheek guards + charcoal respirator
  const runnerHeadGeom = mergeColoredGeometries([
    { geom: new THREE.DodecahedronGeometry(0.235, 1), color: PAL.crimsonMain, sx: 1.0, sy: 1.04, sz: 1.12 },
    { geom: new THREE.BoxGeometry(0.42, 0.085, 0.28), color: PAL.crimsonHigh, rx: 0.22, ty: 0.095, tz: 0.09 },
    { geom: new THREE.BoxGeometry(0.10, 0.16, 0.24), color: PAL.crimsonDark, ry: 0.18, tx: -0.20, ty: -0.04, tz: 0.05 },
    { geom: new THREE.BoxGeometry(0.10, 0.16, 0.24), color: PAL.crimsonDark, ry: -0.18, tx: 0.20, ty: -0.04, tz: 0.05 },
    { geom: new THREE.CylinderGeometry(0.15, 0.11, 0.14, 6), color: PAL.gunmetal, ty: -0.115, tz: 0.11 },
    { geom: new THREE.BoxGeometry(0.12, 0.065, 0.06), color: PAL.steel, ty: -0.12, tz: 0.22 },
    { geom: new THREE.BoxGeometry(0.36, 0.15, 0.12), color: PAL.gunmetal, ty: -0.07, tz: -0.19 },
    // 3 swept-back raider crest spikes
    { geom: new THREE.ConeGeometry(0.044, 0.19, 5), color: PAL.steel, rx: -0.35, ty: 0.26, tz: 0.07 },
    { geom: new THREE.ConeGeometry(0.046, 0.21, 5), color: PAL.steelBright, rx: -0.52, ty: 0.25, tz: -0.05 },
    { geom: new THREE.ConeGeometry(0.04, 0.17, 5), color: PAL.steel, rx: -0.72, ty: 0.20, tz: -0.16 },
  ]);

  // 6) FAST: Sleek crouched scout-assassin torso with chevron aero-plates & dorsal fins
  const fastTorsoGeom = mergeColoredGeometries([
    { geom: new THREE.CylinderGeometry(0.205, 0.145, 0.56, 7), color: PAL.gunmetal, ty: 0.28 },
    // Sleek angled V-chevron breastplates
    { geom: new THREE.BoxGeometry(0.21, 0.27, 0.09), color: PAL.scoutRust, rx: 0.22, ry: 0.34, tx: -0.11, ty: 0.38, tz: 0.125 },
    { geom: new THREE.BoxGeometry(0.21, 0.27, 0.09), color: PAL.scoutRust, rx: 0.22, ry: -0.34, tx: 0.11, ty: 0.38, tz: 0.125 },
    { geom: new THREE.BoxGeometry(0.07, 0.30, 0.08), color: PAL.scoutTrim, rx: 0.20, ty: 0.37, tz: 0.16 },
    { geom: new THREE.CylinderGeometry(0.14, 0.18, 0.08, 7), color: PAL.gunmetalLight, ty: 0.56 },
    // Swept aerodynamic shoulder fins
    { geom: new THREE.BoxGeometry(0.15, 0.05, 0.30), color: PAL.scoutRust, rx: -0.36, rz: 0.35, tx: -0.26, ty: 0.50, tz: -0.03 },
    { geom: new THREE.BoxGeometry(0.15, 0.05, 0.30), color: PAL.scoutRust, rx: -0.36, rz: -0.35, tx: 0.26, ty: 0.50, tz: -0.03 },
    // Twin swept dorsal aero-fins on upper back
    { geom: new THREE.BoxGeometry(0.045, 0.24, 0.18), color: PAL.gunmetalLight, rx: -0.52, tx: -0.09, ty: 0.44, tz: -0.17 },
    { geom: new THREE.BoxGeometry(0.045, 0.24, 0.18), color: PAL.gunmetalLight, rx: -0.52, tx: 0.09, ty: 0.44, tz: -0.17 },
    { geom: new THREE.BoxGeometry(0.025, 0.20, 0.05), color: PAL.scoutTrim, rx: -0.52, tx: -0.09, ty: 0.46, tz: -0.23 },
    { geom: new THREE.BoxGeometry(0.025, 0.20, 0.05), color: PAL.scoutTrim, rx: -0.52, tx: 0.09, ty: 0.46, tz: -0.23 },
    // Slim stealth waist belt
    { geom: new THREE.CylinderGeometry(0.175, 0.165, 0.095, 7), color: PAL.cautionDark, ty: 0.05 },
    { geom: new THREE.BoxGeometry(0.09, 0.075, 0.06), color: PAL.steel, ty: 0.05, tz: 0.17 },
  ]);

  // 7) FAST: Swept aerodynamic finned scout helm
  const fastHeadGeom = mergeColoredGeometries([
    // Elongated swept aerodynamic predator shell
    { geom: new THREE.ConeGeometry(0.21, 0.48, 6), color: PAL.scoutRust, rx: -Math.PI / 2 - 0.16, ty: 0.03, tz: -0.03 },
    { geom: new THREE.SphereGeometry(0.195, 8, 7), color: PAL.scoutDark, sx: 0.94, sy: 0.96, sz: 1.08, ty: -0.01, tz: 0.02 },
    // Dark stealth faceplate mask
    { geom: new THREE.CylinderGeometry(0.15, 0.095, 0.18, 6), color: PAL.gunmetal, rx: 0.12, ty: -0.055, tz: 0.13 },
    // Central swept aero-fin
    { geom: new THREE.BoxGeometry(0.038, 0.145, 0.36), color: PAL.gunmetalLight, rx: -0.34, ty: 0.18, tz: -0.08 },
    { geom: new THREE.BoxGeometry(0.024, 0.05, 0.32), color: PAL.scoutTrim, rx: -0.34, ty: 0.24, tz: -0.10 },
    // Twin swept ear blades
    { geom: new THREE.BoxGeometry(0.035, 0.08, 0.26), color: PAL.steel, rx: -0.25, ry: -0.2, tx: -0.19, ty: 0.02, tz: -0.06 },
    { geom: new THREE.BoxGeometry(0.035, 0.08, 0.26), color: PAL.steel, rx: -0.25, ry: 0.2, tx: 0.19, ty: 0.02, tz: -0.06 },
  ]);

  // Fast dual glowing amber optic lenses (dedicated unlit mesh)
  const fastOpticsGeom = mergeColoredGeometries([
    { geom: new THREE.BoxGeometry(0.10, 0.055, 0.08), color: 0xffffff, rz: -0.22, tx: -0.085, ty: 0.015, tz: 0.20 },
    { geom: new THREE.BoxGeometry(0.10, 0.055, 0.08), color: 0xffffff, rz: 0.22, tx: 0.085, ty: 0.015, tz: 0.20 },
  ]);

  // 8) HEAVY: Massive broad-shouldered exo-juggernaut with layered bolted shoulder armor
  const heavyTorsoGeom = mergeColoredGeometries([
    // Broad octagonal exo-chassis core
    { geom: new THREE.CylinderGeometry(0.34, 0.26, 0.62, 8), color: PAL.gunmetal, ty: 0.31 },
    // Sloped layered dark-crimson breastplate + upper glacis
    { geom: new THREE.BoxGeometry(0.56, 0.35, 0.16), color: PAL.crimsonDark, rx: 0.12, ty: 0.37, tz: 0.18 },
    { geom: new THREE.BoxGeometry(0.46, 0.15, 0.14), color: PAL.crimsonMain, rx: 0.28, ty: 0.50, tz: 0.16 },
    // Recessed steel chest grille + frame rails + 4 armor bolts
    { geom: new THREE.BoxGeometry(0.24, 0.13, 0.05), color: PAL.gunmetalLight, ty: 0.33, tz: 0.26 },
    { geom: new THREE.BoxGeometry(0.06, 0.34, 0.08), color: PAL.gunmetalLight, tx: -0.24, ty: 0.37, tz: 0.24 },
    { geom: new THREE.BoxGeometry(0.06, 0.34, 0.08), color: PAL.gunmetalLight, tx: 0.24, ty: 0.37, tz: 0.24 },
    { geom: new THREE.CylinderGeometry(0.025, 0.025, 0.04, 6), color: PAL.steelBright, rx: Math.PI / 2, tx: -0.21, ty: 0.48, tz: 0.27 },
    { geom: new THREE.CylinderGeometry(0.025, 0.025, 0.04, 6), color: PAL.steelBright, rx: Math.PI / 2, tx: 0.21, ty: 0.48, tz: 0.27 },
    { geom: new THREE.CylinderGeometry(0.025, 0.025, 0.04, 6), color: PAL.steelBright, rx: Math.PI / 2, tx: -0.21, ty: 0.26, tz: 0.27 },
    { geom: new THREE.CylinderGeometry(0.025, 0.025, 0.04, 6), color: PAL.steelBright, rx: Math.PI / 2, tx: 0.21, ty: 0.26, tz: 0.27 },
    // Thick armored neck gorget collar
    { geom: new THREE.CylinderGeometry(0.24, 0.29, 0.13, 8), color: PAL.gunmetalLight, ty: 0.59, tz: 0.02 },
    // Massive layered bolted shoulder armor (left & right!)
    { geom: new THREE.CylinderGeometry(0.175, 0.205, 0.23, 8), color: PAL.crimsonDark, rz: 0.28, tx: -0.41, ty: 0.47 },
    { geom: new THREE.CylinderGeometry(0.175, 0.205, 0.23, 8), color: PAL.crimsonDark, rz: -0.28, tx: 0.41, ty: 0.47 },
    { geom: new THREE.BoxGeometry(0.22, 0.15, 0.34), color: PAL.crimsonMain, rz: 0.34, tx: -0.42, ty: 0.56 },
    { geom: new THREE.BoxGeometry(0.22, 0.15, 0.34), color: PAL.crimsonMain, rz: -0.34, tx: 0.42, ty: 0.56 },
    { geom: new THREE.BoxGeometry(0.06, 0.07, 0.32), color: PAL.cautionYellow, rz: 0.34, tx: -0.50, ty: 0.51 },
    { geom: new THREE.BoxGeometry(0.06, 0.07, 0.32), color: PAL.cautionYellow, rz: -0.34, tx: 0.50, ty: 0.51 },
    { geom: new THREE.CylinderGeometry(0.028, 0.028, 0.05, 6), color: PAL.steelBright, rz: 0.34, tx: -0.43, ty: 0.64, tz: 0.09 },
    { geom: new THREE.CylinderGeometry(0.028, 0.028, 0.05, 6), color: PAL.steelBright, rz: 0.34, tx: -0.43, ty: 0.64, tz: -0.09 },
    { geom: new THREE.CylinderGeometry(0.028, 0.028, 0.05, 6), color: PAL.steelBright, rz: -0.34, tx: 0.43, ty: 0.64, tz: 0.09 },
    { geom: new THREE.CylinderGeometry(0.028, 0.028, 0.05, 6), color: PAL.steelBright, rz: -0.34, tx: 0.43, ty: 0.64, tz: -0.09 },
    // Rear exo-power-pack + twin exhaust vents
    { geom: new THREE.BoxGeometry(0.46, 0.42, 0.22), color: PAL.gunmetal, ty: 0.38, tz: -0.22 },
    { geom: new THREE.CylinderGeometry(0.06, 0.075, 0.18, 7), color: PAL.steel, tx: -0.15, ty: 0.61, tz: -0.22 },
    { geom: new THREE.CylinderGeometry(0.06, 0.075, 0.18, 7), color: PAL.steel, tx: 0.15, ty: 0.61, tz: -0.22 },
    // Heavy waist belt + armored tassets
    { geom: new THREE.CylinderGeometry(0.285, 0.27, 0.13, 8), color: PAL.cautionDark, ty: 0.05 },
    { geom: new THREE.BoxGeometry(0.20, 0.16, 0.12), color: PAL.crimsonDark, ty: 0.03, tz: 0.24 },
  ]);

  // 9) HEAVY: Domed armored riot juggernaut helm with bolted brow & blast jaw
  const heavyHeadGeom = mergeColoredGeometries([
    { geom: new THREE.SphereGeometry(0.255, 12, 8), color: PAL.crimsonDark, sx: 1.06, sy: 0.96, sz: 1.08 },
    { geom: new THREE.CylinderGeometry(0.275, 0.28, 0.095, 10), color: PAL.gunmetalLight, ty: 0.085, tz: 0.03 },
    { geom: new THREE.CylinderGeometry(0.024, 0.024, 0.04, 6), color: PAL.steelBright, rx: Math.PI / 2, tx: -0.14, ty: 0.09, tz: 0.28 },
    { geom: new THREE.CylinderGeometry(0.024, 0.024, 0.04, 6), color: PAL.steelBright, rx: Math.PI / 2, tx: 0, ty: 0.09, tz: 0.295 },
    { geom: new THREE.CylinderGeometry(0.024, 0.024, 0.04, 6), color: PAL.steelBright, rx: Math.PI / 2, tx: 0.14, ty: 0.09, tz: 0.28 },
    { geom: new THREE.CylinderGeometry(0.235, 0.195, 0.15, 8), color: PAL.gunmetal, ty: -0.105, tz: 0.06 },
    { geom: new THREE.CylinderGeometry(0.075, 0.075, 0.08, 7), color: PAL.steel, rz: Math.PI / 2, tx: -0.26, ty: -0.02 },
    { geom: new THREE.CylinderGeometry(0.075, 0.075, 0.08, 7), color: PAL.steel, rz: Math.PI / 2, tx: 0.26, ty: -0.02 },
  ]);

  // 10) HEAVY: Detailed beveled armored riot shield with reinforced frame, viewport slit & caution-stripe trim!
  const shieldParts = [
    // Main bunker chassis
    { geom: new THREE.BoxGeometry(0.84, 1.16, 0.10), color: PAL.gunmetal },
    // Beveled top & bottom sloped armor aprons
    { geom: new THREE.BoxGeometry(0.76, 0.17, 0.10), color: PAL.gunmetalLight, rx: -0.32, ty: 0.63, tz: -0.02 },
    { geom: new THREE.BoxGeometry(0.76, 0.17, 0.10), color: PAL.gunmetalLight, rx: 0.32, ty: -0.63, tz: -0.02 },
    // Raised armored crimson front plates
    { geom: new THREE.BoxGeometry(0.68, 0.22, 0.055), color: PAL.crimsonMain, ty: 0.42, tz: 0.06 },
    { geom: new THREE.BoxGeometry(0.68, 0.46, 0.055), color: PAL.crimsonDark, ty: -0.14, tz: 0.06 },
    // Reinforced vertical steel frame rails (L & R) + horizontal cross-struts
    { geom: new THREE.BoxGeometry(0.10, 1.20, 0.15), color: PAL.steel, tx: -0.40 },
    { geom: new THREE.BoxGeometry(0.10, 1.20, 0.15), color: PAL.steel, tx: 0.40 },
    { geom: new THREE.BoxGeometry(0.88, 0.075, 0.14), color: PAL.steel, ty: 0.31, tz: 0.02 },
    { geom: new THREE.BoxGeometry(0.88, 0.075, 0.14), color: PAL.steel, ty: 0.12, tz: 0.02 },
    // Recessed viewport slit + tinted ballistic glass
    { geom: new THREE.BoxGeometry(0.54, 0.13, 0.07), color: PAL.cautionDark, ty: 0.215, tz: 0.055 },
    { geom: new THREE.BoxGeometry(0.48, 0.075, 0.04), color: PAL.viewportGlass, ty: 0.215, tz: 0.08 },
    // Central vertical reinforcement rib (lower face)
    { geom: new THREE.BoxGeometry(0.10, 0.46, 0.08), color: PAL.gunmetalLight, ty: -0.14, tz: 0.08 },
    // Steel frame bolts (4 corners)
    { geom: new THREE.CylinderGeometry(0.026, 0.026, 0.04, 6), color: PAL.steelBright, rx: Math.PI / 2, tx: -0.40, ty: 0.48, tz: 0.08 },
    { geom: new THREE.CylinderGeometry(0.026, 0.026, 0.04, 6), color: PAL.steelBright, rx: Math.PI / 2, tx: 0.40, ty: 0.48, tz: 0.08 },
    { geom: new THREE.CylinderGeometry(0.026, 0.026, 0.04, 6), color: PAL.steelBright, rx: Math.PI / 2, tx: -0.40, ty: -0.48, tz: 0.08 },
    { geom: new THREE.CylinderGeometry(0.026, 0.026, 0.04, 6), color: PAL.steelBright, rx: Math.PI / 2, tx: 0.40, ty: -0.48, tz: 0.08 },
    // Lower dark caution-stripe backing band
    { geom: new THREE.BoxGeometry(0.74, 0.14, 0.065), color: PAL.cautionDark, ty: -0.46, tz: 0.06 },
  ];
  // 5 angled yellow caution-stripe chevrons along bottom shield trim
  for (let s = -2; s <= 2; s++) {
    shieldParts.push({
      geom: new THREE.BoxGeometry(0.075, 0.135, 0.03),
      color: PAL.cautionYellow,
      rz: -0.35,
      tx: s * 0.15,
      ty: -0.46,
      tz: 0.088,
    });
  }
  const shieldGeom = mergeColoredGeometries(shieldParts);

  // 11) BOMBER: Hunched demolition trooper with dark crossed chest straps & pouches
  const bomberTorsoGeom = mergeColoredGeometries([
    { geom: new THREE.CylinderGeometry(0.24, 0.21, 0.54, 7), color: PAL.crimsonMain, ty: 0.28 },
    { geom: new THREE.BoxGeometry(0.42, 0.34, 0.28), color: PAL.crimsonDark, ty: 0.30 },
    // Dark crossed X-harness chest straps (front & back)
    { geom: new THREE.BoxGeometry(0.47, 0.08, 0.34), color: PAL.strapDark, rz: 0.62, ty: 0.32, tz: 0.01 },
    { geom: new THREE.BoxGeometry(0.47, 0.08, 0.34), color: PAL.strapDark, rz: -0.62, ty: 0.32, tz: 0.01 },
    // Center harness buckle + hazard clasp
    { geom: new THREE.BoxGeometry(0.12, 0.12, 0.075), color: PAL.steel, ty: 0.32, tz: 0.165 },
    { geom: new THREE.BoxGeometry(0.065, 0.065, 0.05), color: PAL.cautionYellow, ty: 0.32, tz: 0.195 },
    // Blast collar & armored demolition shoulder caps
    { geom: new THREE.CylinderGeometry(0.18, 0.23, 0.10, 8), color: PAL.strapDark, ty: 0.55 },
    { geom: new THREE.CylinderGeometry(0.12, 0.145, 0.16, 7), color: PAL.gunmetalLight, rz: 0.32, tx: -0.30, ty: 0.47 },
    { geom: new THREE.CylinderGeometry(0.12, 0.145, 0.16, 7), color: PAL.gunmetalLight, rz: -0.32, tx: 0.30, ty: 0.47 },
    { geom: new THREE.BoxGeometry(0.14, 0.045, 0.20), color: PAL.cautionYellow, rz: 0.32, tx: -0.32, ty: 0.49 },
    { geom: new THREE.BoxGeometry(0.14, 0.045, 0.20), color: PAL.cautionYellow, rz: -0.32, tx: 0.32, ty: 0.49 },
    // Waist demolition belt + 3 belt canister pouches
    { geom: new THREE.CylinderGeometry(0.24, 0.23, 0.11, 8), color: PAL.strapDark, ty: 0.05 },
    { geom: new THREE.CylinderGeometry(0.045, 0.045, 0.12, 6), color: PAL.gunmetalLight, tx: -0.15, ty: 0.05, tz: 0.20 },
    { geom: new THREE.CylinderGeometry(0.045, 0.045, 0.12, 6), color: PAL.gunmetalLight, tx: 0.0, ty: 0.05, tz: 0.22 },
    { geom: new THREE.CylinderGeometry(0.045, 0.045, 0.12, 6), color: PAL.gunmetalLight, tx: 0.15, ty: 0.05, tz: 0.20 },
  ]);

  // 12) BOMBER: Demolition blast helmet with twin cheek respirator filters
  const bomberHeadGeom = mergeColoredGeometries([
    { geom: new THREE.SphereGeometry(0.225, 10, 8), color: PAL.gunmetal, sx: 1.0, sy: 1.02, sz: 1.06 },
    { geom: new THREE.BoxGeometry(0.38, 0.11, 0.24), color: PAL.crimsonMain, rx: 0.16, ty: 0.09, tz: 0.09 },
    { geom: new THREE.BoxGeometry(0.34, 0.045, 0.22), color: PAL.cautionYellow, rx: 0.16, ty: 0.145, tz: 0.06 },
    // Twin cheek respirator canisters
    { geom: new THREE.CylinderGeometry(0.062, 0.068, 0.10, 7), color: PAL.gunmetalLight, rx: 0.35, rz: 0.3, tx: -0.14, ty: -0.10, tz: 0.16 },
    { geom: new THREE.CylinderGeometry(0.062, 0.068, 0.10, 7), color: PAL.gunmetalLight, rx: 0.35, rz: -0.3, tx: 0.14, ty: -0.10, tz: 0.16 },
    { geom: new THREE.CylinderGeometry(0.052, 0.052, 0.03, 7), color: PAL.cautionYellow, rx: 0.35, rz: 0.3, tx: -0.155, ty: -0.115, tz: 0.205 },
    { geom: new THREE.CylinderGeometry(0.052, 0.052, 0.03, 7), color: PAL.cautionYellow, rx: 0.35, rz: -0.3, tx: 0.155, ty: -0.115, tz: 0.205 },
  ]);

  // 13) BOMBER: Faceted spiked demolition bomb sphere with hazard band (casing) + pulsing ember core
  const bombShellParts = [
    { geom: new THREE.IcosahedronGeometry(0.31, 1), color: PAL.bombIron },
    // Equatorial dark hazard ring
    { geom: new THREE.CylinderGeometry(0.33, 0.33, 0.095, 12), color: PAL.cautionDark },
    // Top steel detonator collar
    { geom: new THREE.CylinderGeometry(0.105, 0.145, 0.11, 8), color: PAL.steel, ty: 0.31 },
    { geom: new THREE.CylinderGeometry(0.12, 0.12, 0.035, 8), color: PAL.crimsonMain, ty: 0.365 },
  ];
  // 6 alternating yellow hazard blocks around the bomb's equatorial band
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    bombShellParts.push({
      geom: new THREE.BoxGeometry(0.115, 0.09, 0.045),
      color: PAL.cautionYellow,
      ry: -a + Math.PI / 2,
      tx: Math.cos(a) * 0.328,
      ty: 0,
      tz: Math.sin(a) * 0.328,
    });
  }
  // 8 faceted naval-mine steel spikes (4 upper, 4 lower)
  const spikeDirs = [
    [1, 0.72, 1], [-1, 0.72, 1], [1, 0.72, -1], [-1, 0.72, -1],
    [1, -0.72, 1], [-1, -0.72, 1], [1, -0.72, -1], [-1, -0.72, -1],
  ];
  const upVec = new THREE.Vector3(0, 1, 0);
  const dirVec = new THREE.Vector3();
  const qTmp = new THREE.Quaternion();
  const eTmp = new THREE.Euler();
  for (let i = 0; i < spikeDirs.length; i++) {
    const [dx, dy, dz] = spikeDirs[i];
    dirVec.set(dx, dy, dz).normalize();
    qTmp.setFromUnitVectors(upVec, dirVec);
    eTmp.setFromQuaternion(qTmp, 'XYZ');
    bombShellParts.push({
      geom: new THREE.ConeGeometry(0.058, 0.17, 5),
      color: PAL.steel,
      rx: eTmp.x,
      ry: eTmp.y,
      rz: eTmp.z,
      tx: dirVec.x * 0.34,
      ty: dirVec.y * 0.34,
      tz: dirVec.z * 0.34,
    });
  }
  const bomberShellGeom = mergeColoredGeometries(bombShellParts);

  // Pulsing ember core ports + top fuse glow (unlit controlled ember glow)
  const bomberEmberGeom = mergeColoredGeometries([
    { geom: new THREE.OctahedronGeometry(0.11, 0), color: 0xffffff, ty: 0.415 },
    { geom: new THREE.OctahedronGeometry(0.085, 0), color: 0xffffff, tx: 0.315 },
    { geom: new THREE.OctahedronGeometry(0.085, 0), color: 0xffffff, tx: -0.315 },
    { geom: new THREE.OctahedronGeometry(0.085, 0), color: 0xffffff, tz: 0.315 },
    { geom: new THREE.OctahedronGeometry(0.085, 0), color: 0xffffff, tz: -0.315 },
    { geom: new THREE.OctahedronGeometry(0.085, 0), color: 0xffffff, ty: -0.315 },
  ]);

  // Narrow tactical slit visor (runner / heavy / bomber)
  const visorGeom = new THREE.BoxGeometry(0.30, 0.068, 0.08);

  // Ground contact shadow blob
  const shadowGeom = new THREE.CircleGeometry(0.46, 10);
  shadowGeom.rotateX(-Math.PI / 2);

  // Heavy floating mini HP bar (background centered; fill anchored at left edge x=0..1.40)
  const hpBgGeom = new THREE.PlaneGeometry(1.52, 0.22);
  const hpFillGeom = new THREE.PlaneGeometry(1.40, 0.13);
  hpFillGeom.translate(0.70, 0, 0.01);

  return {
    legGeom,
    raiderArmGeom,
    fastLeftArmGeom,
    fastRightArmGeom,
    runnerTorsoGeom,
    runnerHeadGeom,
    fastTorsoGeom,
    fastHeadGeom,
    fastOpticsGeom,
    heavyTorsoGeom,
    heavyHeadGeom,
    shieldGeom,
    bomberTorsoGeom,
    bomberHeadGeom,
    bomberShellGeom,
    bomberEmberGeom,
    visorGeom,
    shadowGeom,
    hpBgGeom,
    hpFillGeom,
  };
}

function initInstancedMesh(geom, mat, maxCount, castShadow = false) {
  const mesh = new THREE.InstancedMesh(geom, mat, maxCount);
  mesh.frustumCulled = false;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // Prime instanceColor buffer upfront so shaders compile once with USE_INSTANCING_COLOR
  const initMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const initCol = new THREE.Color(0xffffff);
  for (let i = 0; i < maxCount; i++) {
    mesh.setMatrixAt(i, initMat);
    mesh.setColorAt(i, initCol);
  }
  if (mesh.instanceColor) {
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.needsUpdate = true;
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.count = 0;
  return mesh;
}

export function createEnemies({ scene, state, events, config } = {}) {
  const bridgeCfg = { ...DEFAULT_BRIDGE, ...(config?.BRIDGE || {}) };
  const enemyDefs = {
    runner: { ...DEFAULT_ENEMY_TYPES.runner, ...(config?.ENEMY_TYPES?.runner || {}) },
    fast: { ...DEFAULT_ENEMY_TYPES.fast, ...(config?.ENEMY_TYPES?.fast || {}) },
    heavy: { ...DEFAULT_ENEMY_TYPES.heavy, ...(config?.ENEMY_TYPES?.heavy || {}) },
    bomber: { ...DEFAULT_ENEMY_TYPES.bomber, ...(config?.ENEMY_TYPES?.bomber || {}) },
  };

  // Clamp enemies inside the bridge deck guardrails so none ever float over the ocean
  const halfBridge = (bridgeCfg.width || 10) * 0.5;
  const maxBridgeX = Math.max(bridgeCfg.clampX || 4.0, halfBridge - 0.65);

  const group = new THREE.Group();
  group.name = 'bridge-rush-enemies';

  const geoms = buildEnemyGeometries();

  // Sculpted vertex-colored metallic-tactical materials (rich contrast under 0.86 exposure)
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.34,
  });
  const helmMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.42,
  });
  const limbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.50,
    metalness: 0.28,
  });
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.56,
  });
  const bombShellMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.38,
    metalness: 0.60,
  });
  const visorMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const fastOpticsMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  const bomberEmberMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x070b14,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const hpBgMat = new THREE.MeshBasicMaterial({
    color: 0x0a0a0d,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const hpFillMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Shared legs & contact shadow
  const shadowMesh = initInstancedMesh(geoms.shadowGeom, shadowMat, MAX_RENDER_INSTANCES, false);
  const leftLegMesh = initInstancedMesh(geoms.legGeom, limbMat, MAX_RENDER_INSTANCES, false);
  const rightLegMesh = initInstancedMesh(geoms.legGeom, limbMat, MAX_RENDER_INSTANCES, false);

  // Arms: armored raider gauntlets + fast assassin forearm blades
  const raiderLeftArmMesh = initInstancedMesh(geoms.raiderArmGeom, limbMat, MAX_RENDER_INSTANCES, false);
  const raiderRightArmMesh = initInstancedMesh(geoms.raiderArmGeom, limbMat, MAX_RENDER_INSTANCES, false);
  const fastLeftArmMesh = initInstancedMesh(geoms.fastLeftArmGeom, limbMat, MAX_FAST, false);
  const fastRightArmMesh = initInstancedMesh(geoms.fastRightArmGeom, limbMat, MAX_FAST, false);

  // 4 bespoke sculpted class torsos & helmets (0 GPU draw calls for absent classes!)
  const runnerTorsoMesh = initInstancedMesh(geoms.runnerTorsoGeom, armorMat, MAX_RUNNERS, true);
  const runnerHeadMesh = initInstancedMesh(geoms.runnerHeadGeom, helmMat, MAX_RUNNERS, false);
  const fastTorsoMesh = initInstancedMesh(geoms.fastTorsoGeom, armorMat, MAX_FAST, true);
  const fastHeadMesh = initInstancedMesh(geoms.fastHeadGeom, helmMat, MAX_FAST, false);
  const heavyTorsoMesh = initInstancedMesh(geoms.heavyTorsoGeom, armorMat, MAX_RENDER_HEAVIES, true);
  const heavyHeadMesh = initInstancedMesh(geoms.heavyHeadGeom, helmMat, MAX_RENDER_HEAVIES, false);
  const bomberTorsoMesh = initInstancedMesh(geoms.bomberTorsoGeom, armorMat, MAX_RENDER_BOMBERS, true);
  const bomberHeadMesh = initInstancedMesh(geoms.bomberHeadGeom, helmMat, MAX_RENDER_BOMBERS, false);

  // Glowing narrow slit visor + fast dual amber optics
  const visorMesh = initInstancedMesh(geoms.visorGeom, visorMat, MAX_RENDER_INSTANCES, false);
  const fastOpticsMesh = initInstancedMesh(geoms.fastOpticsGeom, fastOpticsMat, MAX_FAST, false);

  // Class signature props: Heavy riot shield, Heavy HP bar, Bomber spiked bomb + ember core
  const shieldMesh = initInstancedMesh(geoms.shieldGeom, shieldMat, MAX_RENDER_HEAVIES, true);
  const hpBgMesh = initInstancedMesh(geoms.hpBgGeom, hpBgMat, MAX_HEAVIES, false);
  const hpFillMesh = initInstancedMesh(geoms.hpFillGeom, hpFillMat, MAX_HEAVIES, false);
  const bomberShellMesh = initInstancedMesh(geoms.bomberShellGeom, bombShellMat, MAX_BOMBERS, true);
  const bomberEmberMesh = initInstancedMesh(geoms.bomberEmberGeom, bomberEmberMat, MAX_BOMBERS, false);

  group.add(
    shadowMesh,
    leftLegMesh,
    rightLegMesh,
    raiderLeftArmMesh,
    raiderRightArmMesh,
    fastLeftArmMesh,
    fastRightArmMesh,
    runnerTorsoMesh,
    runnerHeadMesh,
    fastTorsoMesh,
    fastHeadMesh,
    heavyTorsoMesh,
    heavyHeadMesh,
    bomberTorsoMesh,
    bomberHeadMesh,
    visorMesh,
    fastOpticsMesh,
    shieldMesh,
    bomberShellMesh,
    bomberEmberMesh,
    hpBgMesh,
    hpFillMesh
  );

  // Pooled 3D explosion flash spheres/rings for bomber AoE detonations (restrained warm fiery amber)
  const blastGeom = new THREE.SphereGeometry(1, 14, 10);
  const blastRingGeom = new THREE.RingGeometry(0.72, 1.0, 22);
  blastRingGeom.rotateX(-Math.PI / 2);
  const blasts = [];
  for (let i = 0; i < MAX_BLASTS; i++) {
    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0xe66814,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf5a623,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sphere = new THREE.Mesh(blastGeom, sphereMat);
    const ring = new THREE.Mesh(blastRingGeom, ringMat);
    sphere.visible = false;
    ring.visible = false;
    group.add(sphere, ring);
    blasts.push({
      active: false,
      x: 0,
      y: 0.7,
      z: 0,
      maxRadius: 3.4,
      age: 0,
      duration: 0.28,
      sphere,
      ring,
      sphereMat,
      ringMat,
    });
  }

  if (scene) {
    scene.add(group);
  }

  // Pre-allocated live enemy object pool (zero per-frame heap allocations)
  const pool = new Array(MAX_ENEMIES);
  for (let i = 0; i < MAX_ENEMIES; i++) {
    pool[i] = {
      poolIndex: i,
      id: 0,
      active: false,
      alive: false,
      dead: true,
      type: 'runner',
      x: 0,
      y: 0,
      z: -105,
      vx: 0,
      vz: 0,
      kbVx: 0,
      kbVz: 0,
      hp: 22,
      maxHp: 22,
      speed: 6.5,
      radius: 0.48,
      scale: 1.0,
      squadDamage: 1,
      damage: 1,
      coins: 2,
      score: 15,
      color: 0xff2a3b,
      accentColor: 0xff707d,
      aoeRadius: 0,
      aoeDamage: 0,
      isBomber: false,
      hasShield: false,
      hasHpBar: false,
      knockbackResist: 0,
      animPhase: 0,
      weavePhase: 0,
      weaveAmp: 0,
      weaveFreq: 0,
      homeOffset: 0,
      hitFlash: 0,
      hitSquash: 0,
      hitTilt: 0,
      spawnPop: 0,
      bankAngle: 0,
      yawAngle: 0,
    };
  }

  // Pre-allocated dying/ragdoll visual pool (rendered in same InstancedMeshes: 0 extra draw calls, 0 collisions)
  const ragdollPool = new Array(MAX_RAGDOLLS);
  for (let i = 0; i < MAX_RAGDOLLS; i++) {
    ragdollPool[i] = {
      active: false,
      type: 'runner',
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      spinX: 0,
      spinY: 0,
      spinZ: 0,
      scale: 1,
      widthScale: 1,
      hasShield: false,
      isBomber: false,
      shieldX: 0,
      shieldY: 0,
      shieldZ: 0,
      shieldVx: 0,
      shieldVy: 0,
      shieldVz: 0,
      shieldRx: 0,
      shieldRy: 0,
      shieldRz: 0,
      age: 0,
      duration: RAGDOLL_DURATION,
      seed: 0,
    };
  }
  let nextRagdollIdx = 0;
  let activeRagdollCount = 0;

  // Double-buffered active list so calling getActive() never mutates an array currently being iterated
  const activeBufA = [];
  const activeBufB = [];
  let activeBuf = activeBufA;
  let dirtyActive = false;
  let activeCount = 0;
  let nextEnemyId = 1;
  let elapsed = 0;

  // Iterative queue for chain-detonating bombers (avoids deep recursion)
  const blastQueue = [];

  // Precomputed linear RGB constants for HP bars
  const hpFull = toLinearRGB(0xd92642);
  const hpMid = toLinearRGB(0xe68a19);
  const hpLow = toLinearRGB(0xebc62d);

  // Direct Float32Array references to GPU instance buffers
  const shadowMatArr = shadowMesh.instanceMatrix.array;
  const leftLegMatArr = leftLegMesh.instanceMatrix.array;
  const leftLegColArr = leftLegMesh.instanceColor.array;
  const rightLegMatArr = rightLegMesh.instanceMatrix.array;
  const rightLegColArr = rightLegMesh.instanceColor.array;

  const raiderLeftArmMatArr = raiderLeftArmMesh.instanceMatrix.array;
  const raiderLeftArmColArr = raiderLeftArmMesh.instanceColor.array;
  const raiderRightArmMatArr = raiderRightArmMesh.instanceMatrix.array;
  const raiderRightArmColArr = raiderRightArmMesh.instanceColor.array;
  const fastLeftArmMatArr = fastLeftArmMesh.instanceMatrix.array;
  const fastLeftArmColArr = fastLeftArmMesh.instanceColor.array;
  const fastRightArmMatArr = fastRightArmMesh.instanceMatrix.array;
  const fastRightArmColArr = fastRightArmMesh.instanceColor.array;

  const runnerTorsoMatArr = runnerTorsoMesh.instanceMatrix.array;
  const runnerTorsoColArr = runnerTorsoMesh.instanceColor.array;
  const runnerHeadMatArr = runnerHeadMesh.instanceMatrix.array;
  const runnerHeadColArr = runnerHeadMesh.instanceColor.array;

  const fastTorsoMatArr = fastTorsoMesh.instanceMatrix.array;
  const fastTorsoColArr = fastTorsoMesh.instanceColor.array;
  const fastHeadMatArr = fastHeadMesh.instanceMatrix.array;
  const fastHeadColArr = fastHeadMesh.instanceColor.array;
  const fastOpticsMatArr = fastOpticsMesh.instanceMatrix.array;
  const fastOpticsColArr = fastOpticsMesh.instanceColor.array;

  const heavyTorsoMatArr = heavyTorsoMesh.instanceMatrix.array;
  const heavyTorsoColArr = heavyTorsoMesh.instanceColor.array;
  const heavyHeadMatArr = heavyHeadMesh.instanceMatrix.array;
  const heavyHeadColArr = heavyHeadMesh.instanceColor.array;

  const bomberTorsoMatArr = bomberTorsoMesh.instanceMatrix.array;
  const bomberTorsoColArr = bomberTorsoMesh.instanceColor.array;
  const bomberHeadMatArr = bomberHeadMesh.instanceMatrix.array;
  const bomberHeadColArr = bomberHeadMesh.instanceColor.array;

  const visorMatArr = visorMesh.instanceMatrix.array;
  const visorColArr = visorMesh.instanceColor.array;
  const shieldMatArr = shieldMesh.instanceMatrix.array;
  const shieldColArr = shieldMesh.instanceColor.array;
  const hpBgMatArr = hpBgMesh.instanceMatrix.array;
  const hpFillMatArr = hpFillMesh.instanceMatrix.array;
  const hpFillColArr = hpFillMesh.instanceColor.array;
  const bomberShellMatArr = bomberShellMesh.instanceMatrix.array;
  const bomberShellColArr = bomberShellMesh.instanceColor.array;
  const bomberEmberMatArr = bomberEmberMesh.instanceMatrix.array;
  const bomberEmberColArr = bomberEmberMesh.instanceColor.array;

  // Scratch list of enemies close to squad for cheap bounded separation
  const nearIndices = new Int16Array(MAX_ENEMIES);

  function clampX(x, radius = 0.48) {
    const limit = Math.max(1.0, maxBridgeX - Math.max(0, radius - 0.35));
    return x < -limit ? -limit : x > limit ? limit : x;
  }

  function resolveLaneX(opts) {
    if (Number.isFinite(opts.x)) return opts.x;
    if (Number.isFinite(opts.centerX)) return opts.centerX;
    if (Number.isFinite(opts.laneX)) return opts.laneX;
    const laneLeft = bridgeCfg.laneX?.[0] ?? -2.4;
    const laneRight = bridgeCfg.laneX?.[1] ?? 2.4;
    if (opts.lane === 'left' || opts.lane === -1) return laneLeft;
    if (opts.lane === 'right' || opts.lane === 1) return laneRight;
    if (opts.lane === 'center' || opts.lane === 0) return 0;
    return 0;
  }

  function rebuildActiveList() {
    const nextBuf = activeBuf === activeBufA ? activeBufB : activeBufA;
    nextBuf.length = 0;
    for (let i = 0; i < MAX_ENEMIES; i++) {
      const e = pool[i];
      if (e.active) {
        nextBuf.push(e);
      } else if (e.alive || !e.dead) {
        e.alive = false;
        e.dead = true;
      }
    }
    activeBuf = nextBuf;
    activeCount = nextBuf.length;
    dirtyActive = false;
    return activeBuf;
  }

  function acquireSlot() {
    for (let i = 0; i < MAX_ENEMIES; i++) {
      if (!pool[i].active) return pool[i];
    }
    return null;
  }

  function spawnBlastVisual(x, z, maxRadius) {
    let slot = null;
    for (let i = 0; i < MAX_BLASTS; i++) {
      if (!blasts[i].active) {
        slot = blasts[i];
        break;
      }
    }
    if (!slot) slot = blasts[0];
    slot.active = true;
    slot.x = x;
    slot.y = 0.75;
    slot.z = z;
    slot.maxRadius = maxRadius;
    slot.age = 0;
    slot.duration = 0.28;
    slot.sphere.visible = true;
    slot.ring.visible = true;
    slot.sphere.position.set(x, 0.75, z);
    slot.ring.position.set(x, 0.08, z);
    slot.sphere.scale.setScalar(0.25);
    slot.ring.scale.setScalar(0.35);
    slot.sphereMat.opacity = 0.46;
    slot.ringMat.opacity = 0.48;
  }

  function spawnSingle(opts = {}) {
    const slot = acquireSlot();
    if (!slot) return null;

    const rawType = opts.type || opts.enemyType || 'runner';
    const type = Object.prototype.hasOwnProperty.call(enemyDefs, rawType) ? rawType : 'runner';
    const def = enemyDefs[type];
    const style = TYPE_STYLE[type] || TYPE_STYLE.runner;

    const hpMult = Number.isFinite(opts.hpMult)
      ? opts.hpMult
      : Number.isFinite(opts.hpScale)
        ? opts.hpScale
        : 1;
    const speedMult = Number.isFinite(opts.speedMult) ? opts.speedMult : 1;

    const baseHp = Number.isFinite(opts.hp) && opts.hp > 0 ? opts.hp : def.hp * Math.max(0.1, hpMult);
    const maxHp = Math.max(1, Math.round(baseHp));
    const speed = Number.isFinite(opts.speed) && opts.speed > 0
      ? opts.speed
      : def.speed * Math.max(0.25, speedMult);
    const scale = Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : def.scale;
    const radius = Number.isFinite(opts.radius) && opts.radius > 0
      ? opts.radius
      : def.radius * (scale / def.scale);

    const squadDamage = Number.isFinite(opts.squadDamage)
      ? opts.squadDamage
      : Number.isFinite(opts.damage)
        ? opts.damage
        : def.squadDamage;

    const spawnX = clampX(resolveLaneX(opts), radius);
    const spawnZ = Number.isFinite(opts.z)
      ? opts.z
      : Number.isFinite(opts.startZ)
        ? opts.startZ
        : bridgeCfg.spawnZ;

    slot.id = nextEnemyId++;
    slot.active = true;
    slot.alive = true;
    slot.dead = false;
    slot.type = type;
    slot.x = spawnX;
    slot.y = 0;
    slot.z = spawnZ;
    slot.vx = 0;
    slot.vz = 0;
    slot.kbVx = 0;
    slot.kbVz = 0;
    slot.hp = maxHp;
    slot.maxHp = maxHp;
    slot.speed = speed;
    slot.radius = radius;
    slot.scale = scale;
    slot.squadDamage = squadDamage;
    slot.damage = squadDamage;
    slot.coins = Number.isFinite(opts.coins) ? opts.coins : def.coins;
    slot.score = Number.isFinite(opts.score) ? opts.score : def.score;
    slot.color = Number.isFinite(opts.color) ? opts.color : def.color;
    slot.accentColor = Number.isFinite(opts.accentColor) ? opts.accentColor : def.accentColor;
    slot.aoeRadius = Number.isFinite(opts.aoeRadius) ? opts.aoeRadius : def.aoeRadius || 0;
    slot.aoeDamage = Number.isFinite(opts.aoeDamage)
      ? opts.aoeDamage
      : (def.aoeDamage || 0) * Math.max(0.5, hpMult * 0.85 + 0.15);
    slot.isBomber = type === 'bomber';
    slot.hasShield = style.hasShield;
    slot.hasHpBar = opts.showHpBar !== undefined ? Boolean(opts.showHpBar) : (style.hasHpBar || maxHp >= 90);
    slot.knockbackResist = style.knockbackResist;

    slot.animPhase = Math.random() * Math.PI * 2;
    slot.weavePhase = Math.random() * Math.PI * 2;
    slot.weaveAmp = Number.isFinite(opts.weaveAmp) ? opts.weaveAmp : style.weaveAmp;
    slot.weaveFreq = Number.isFinite(opts.weaveFreq) ? opts.weaveFreq : style.weaveFreq;
    slot.homeOffset = (Math.random() - 0.5) * 1.1;

    slot.hitFlash = 0;
    slot.hitSquash = 0;
    slot.hitTilt = 0;
    slot.spawnPop = 0.18;
    slot.bankAngle = 0;
    slot.yawAngle = 0;

    dirtyActive = true;
    return slot;
  }

  function buildTypeList(opts) {
    const mix = opts.mix || opts.composition || opts.types;
    if (Array.isArray(mix) && mix.length > 0) {
      const list = [];
      for (let i = 0; i < mix.length; i++) {
        const item = mix[i];
        if (typeof item === 'string') {
          list.push(item);
        } else if (item && typeof item === 'object') {
          const t = item.type || item.enemyType || 'runner';
          const n = Math.max(0, Math.floor(item.count || 1));
          for (let k = 0; k < n; k++) list.push(t);
        }
      }
      if (list.length > 0) return list;
    }

    const type = opts.type || opts.enemyType || 'runner';
    const rawCount = Number.isFinite(opts.count) ? Math.floor(opts.count) : 12;
    const count = Math.max(1, Math.min(MAX_ENEMIES, rawCount));
    const list = new Array(count);
    for (let i = 0; i < count; i++) list[i] = type;
    return list;
  }

  function spawnWave(opts = {}) {
    const types = buildTypeList(opts);
    const count = types.length;
    const centerX = resolveLaneX(opts);
    const startZ = Number.isFinite(opts.z)
      ? opts.z
      : Number.isFinite(opts.startZ)
        ? opts.startZ
        : bridgeCfg.spawnZ;

    const isCentered = Math.abs(centerX) < 0.75;
    const defaultSpreadX = isCentered
      ? (count >= 16 ? 3.5 : 2.6)
      : 1.95;
    const spreadX = Number.isFinite(opts.spreadX)
      ? opts.spreadX
      : Number.isFinite(opts.width)
        ? opts.width * 0.5
        : defaultSpreadX;

    const defaultSpreadZ = Math.min(11.5, Math.max(1.8, 1.4 + count * 0.24));
    const spreadZ = Number.isFinite(opts.spreadZ)
      ? opts.spreadZ
      : Number.isFinite(opts.depth)
        ? opts.depth
        : Number.isFinite(opts.length)
          ? opts.length
          : defaultSpreadZ;

    const formation = opts.formation || 'cluster';
    const spawned = [];

    const cols = Math.max(2, Math.min(7, Math.round(Math.sqrt(count * 1.35))));
    const rows = Math.max(1, Math.ceil(count / cols));

    for (let i = 0; i < count; i++) {
      const t = types[i];
      let ox = 0;
      let oz = 0;

      if (formation === 'line') {
        const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
        ox = frac * spreadX * 2;
        oz = (Math.random() - 0.5) * 0.5;
      } else if (formation === 'wedge' || formation === 'v') {
        const rank = Math.floor((i + 1) / 2);
        const side = i === 0 ? 0 : (i % 2 === 1 ? -1 : 1);
        ox = side * Math.min(spreadX, rank * 0.82) + (Math.random() - 0.5) * 0.25;
        oz = -rank * 0.85 + (Math.random() - 0.5) * 0.25;
      } else if (formation === 'grid') {
        const row = Math.floor(i / cols);
        const col = i % cols;
        const rowCount = row === rows - 1 ? count - row * cols : cols;
        const u = rowCount > 1 ? col / (rowCount - 1) - 0.5 : 0;
        const v = rows > 1 ? row / (rows - 1) : 0;
        ox = u * spreadX * 1.85 + (Math.random() - 0.5) * 0.25;
        oz = -v * spreadZ + (Math.random() - 0.5) * 0.25;
      } else {
        const row = Math.floor(i / cols);
        const col = i % cols;
        const rowCount = row === rows - 1 ? count - row * cols : cols;
        const u = rowCount > 1 ? col / (rowCount - 1) - 0.5 : 0;
        const v = rows > 1 ? row / (rows - 1) : 0;
        const stagger = (row % 2 === 1 ? 0.22 : -0.22) * (spreadX / Math.max(2, cols));
        const edgePinch = rows > 2 ? 0.82 + 0.18 * Math.sin(v * Math.PI) : 1.0;
        ox = (u * spreadX * 1.9 + stagger) * edgePinch + (Math.random() - 0.5) * 0.42;
        oz = -v * spreadZ + (Math.random() - 0.5) * 0.58;
      }

      if (t === 'heavy' && count > 4 && formation === 'cluster') {
        oz *= 0.45;
      }

      const enemy = spawnSingle({
        ...opts,
        type: t,
        x: centerX + ox,
        z: startZ + oz,
      });
      if (enemy) {
        spawned.push(enemy);
      } else {
        break;
      }
    }

    rebuildActiveList();
    return spawned;
  }

  function processBlastQueue() {
    while (blastQueue.length > 0) {
      const origin = blastQueue.shift();
      const bx = origin.x;
      const bz = origin.z;
      const radius = origin.aoeRadius > 0 ? origin.aoeRadius : 3.4;
      const dmg = origin.aoeDamage > 0 ? origin.aoeDamage : 65;

      spawnBlastVisual(bx, bz, radius);
      events?.emit('shake', 0.42);

      for (let i = 0; i < MAX_ENEMIES; i++) {
        const other = pool[i];
        if (!other.active) continue;
        const dx = other.x - bx;
        const dz = other.z - bz;
        const hitDist = radius + other.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq > hitDist * hitDist) continue;

        const dist = Math.sqrt(distSq);
        const falloff = 1 - Math.min(0.45, (dist / Math.max(0.1, hitDist)) * 0.45);
        const applied = dmg * falloff;

        const inv = dist > 0.01 ? 1 / dist : 0;
        const push = (1 - other.knockbackResist) * 9.5 * falloff;
        other.kbVx += dx * inv * push;
        other.kbVz += (dz * inv - 0.55) * push;
        other.hitFlash = 0.10;
        other.hitSquash = 0.28;
        other.hitTilt = 0.34;
        other.hp -= applied;

        if (other.hp <= 0) {
          killEnemyInternal(other, { byExplosion: true, deferBlasts: true });
        } else {
          events?.emit('enemy:hit', {
            enemy: other,
            id: other.id,
            type: other.type,
            x: other.x,
            y: 0.85 * other.scale,
            z: other.z,
            damage: applied,
            hp: other.hp,
            maxHp: other.maxHp,
            byExplosion: true,
          });
        }
      }
    }
  }

  function spawnRagdoll(enemy, opts = {}) {
    const r = ragdollPool[nextRagdollIdx];
    nextRagdollIdx = (nextRagdollIdx + 1) % MAX_RAGDOLLS;

    const style = TYPE_STYLE[enemy.type] || TYPE_STYLE.runner;
    const isHeavy = enemy.type === 'heavy';
    const heavyFactor = isHeavy ? 0.85 : 1.0;
    const byExplosion = Boolean(opts.byExplosion);
    const kb = Number.isFinite(opts.knockback) ? Math.max(0, opts.knockback) : 0;
    const blastBonus = byExplosion ? 3.8 : Math.min(3.4, kb * 0.9);

    const sideDir =
      byExplosion && Number.isFinite(enemy.kbVx) && Math.abs(enemy.kbVx) > 0.25
        ? Math.sign(enemy.kbVx)
        : Math.random() < 0.5
          ? -1
          : 1;

    // Visceral backward + upward launch: vz in [-18, -10], vy in [+5, +9]
    const rawVz = (10.6 + Math.random() * 6.4 + blastBonus) * heavyFactor;
    const rawVy = (5.4 + Math.random() * 3.1 + (byExplosion ? 1.1 : 0)) * (isHeavy ? 0.88 : 1.0);

    r.active = true;
    r.type = enemy.type;
    r.x = enemy.x;
    r.y = 0.56 * enemy.scale;
    r.z = enemy.z;
    r.vx = sideDir * (1.8 + Math.random() * 4.4) + (enemy.kbVx || 0) * (byExplosion ? 0.48 : 0.32);
    r.vy = Math.min(9.0, Math.max(5.0, rawVy));
    r.vz = -Math.min(18.0, Math.max(10.0, rawVz));

    r.rx = style.leanPitch;
    r.ry = enemy.yawAngle || 0;
    r.rz = enemy.bankAngle || 0;
    r.spinX = -(12.0 + Math.random() * 8.5) * heavyFactor;
    r.spinY = (Math.random() - 0.5) * 14.0;
    r.spinZ = sideDir * (6.5 + Math.random() * 8.5) * heavyFactor;

    r.scale = enemy.scale;
    r.widthScale = style.widthScale;
    r.hasShield = Boolean(enemy.hasShield);
    r.isBomber = Boolean(enemy.isBomber);

    if (r.hasShield) {
      r.shieldX = enemy.x - 0.28 * enemy.scale;
      r.shieldY = r.y + 0.34 * enemy.scale;
      r.shieldZ = enemy.z + 0.42 * enemy.scale;
      r.shieldVx = r.vx - 3.4 - Math.random() * 2.0;
      r.shieldVy = r.vy + 1.5;
      r.shieldVz = r.vz * 0.84;
      r.shieldRx = 0.1;
      r.shieldRy = r.ry + 0.2;
      r.shieldRz = 0;
    }

    r.age = 0;
    r.duration = RAGDOLL_DURATION;
    r.seed = Math.random() * Math.PI * 2;
  }

  function killEnemyInternal(enemy, opts = {}) {
    if (!enemy || !enemy.active) return false;
    enemy.active = false;
    enemy.alive = false;
    enemy.dead = true;
    enemy.hp = 0;
    dirtyActive = true;

    const byExplosion = Boolean(opts.byExplosion);
    const silent = Boolean(opts.silent);

    if (!silent) {
      spawnRagdoll(enemy, opts);
      events?.emit('enemy:kill', {
        enemy,
        id: enemy.id,
        type: enemy.type,
        x: enemy.x,
        y: 0.8 * enemy.scale,
        z: enemy.z,
        color: enemy.isBomber ? 0xe68a19 : enemy.color,
        coins: enemy.coins,
        score: enemy.score,
        isBomber: enemy.isBomber,
        byExplosion,
      });
    }

    if (enemy.isBomber && !opts.suppressExplosion) {
      blastQueue.push({
        x: enemy.x,
        z: enemy.z,
        aoeRadius: enemy.aoeRadius,
        aoeDamage: enemy.aoeDamage,
      });
      if (!opts.deferBlasts) {
        processBlastQueue();
      }
    }

    return true;
  }

  function hitEnemy(enemy, damage = 0, knockback) {
    if (!enemy || !enemy.active) return false;

    const dmg = Number.isFinite(damage) && damage > 0 ? damage : 0;
    const kb = knockback === undefined
      ? 1.2
      : (Number.isFinite(knockback) ? Math.max(0, knockback) : 0);

    enemy.hp -= dmg;
    enemy.hitFlash = 0.08;
    enemy.hitSquash = 0.22;
    enemy.hitTilt = Math.min(0.45, enemy.hitTilt + 0.18 + kb * 0.05);

    if (kb > 0) {
      const resist = enemy.knockbackResist || 0;
      const impulse = kb * 4.4 * (1 - resist);
      enemy.kbVz = Math.max(-24, enemy.kbVz - impulse);
    }

    if (enemy.hp <= 0) {
      return killEnemyInternal(enemy, { byExplosion: false, knockback: kb });
    }

    events?.emit('enemy:hit', {
      enemy,
      id: enemy.id,
      type: enemy.type,
      x: enemy.x,
      y: 0.85 * enemy.scale,
      z: enemy.z,
      damage: dmg,
      hp: enemy.hp,
      maxHp: enemy.maxHp,
    });

    return false;
  }

  function killEnemy(enemy, opts = {}) {
    return killEnemyInternal(enemy, opts);
  }

  function removeEnemy(enemy) {
    if (!enemy || !enemy.active) return;
    enemy.active = false;
    enemy.alive = false;
    enemy.dead = true;
    dirtyActive = true;
  }

  function getActive() {
    if (dirtyActive) {
      return rebuildActiveList();
    }
    return activeBuf;
  }

  function getCount() {
    if (dirtyActive) rebuildActiveList();
    return activeCount;
  }

  function getRagdollCount() {
    return activeRagdollCount;
  }

  function updateBlasts(dt) {
    for (let i = 0; i < MAX_BLASTS; i++) {
      const b = blasts[i];
      if (!b.active) continue;
      b.age += dt;
      const t = b.age / b.duration;
      if (t >= 1) {
        b.active = false;
        b.sphere.visible = false;
        b.ring.visible = false;
        continue;
      }
      const easeOut = 1 - (1 - t) * (1 - t);
      const r = 0.25 + b.maxRadius * easeOut;
      b.sphere.scale.set(r * 0.68, r * 0.52, r * 0.68);
      b.ring.scale.setScalar(r);
      const fade = 1 - t;
      b.sphereMat.opacity = 0.44 * fade * fade;
      b.ringMat.opacity = 0.46 * fade;
    }
  }

  function update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const step = Math.min(dt, 0.05);
    elapsed += step;

    updateBlasts(step);

    const bridgeSpeed = Math.max(0, Number.isFinite(state?.speed) ? state.speed : bridgeCfg.baseSpeed);
    const squadX = Number.isFinite(state?.squadX) ? state.squadX : 0;
    const despawnZ = Number.isFinite(bridgeCfg.despawnZ) ? bridgeCfg.despawnZ : 12;
    const kbDecay = Math.exp(-12 * step);

    let nearCount = 0;
    let needsRebuild = dirtyActive;

    // 1) Simulation pass: forward charge, fast weaving, soft homing (z > -18), knockback, despawn
    for (let i = 0; i < MAX_ENEMIES; i++) {
      const e = pool[i];
      if (!e.active) {
        if (e.alive || !e.dead) {
          e.alive = false;
          e.dead = true;
          needsRebuild = true;
        }
        continue;
      }

      const style = TYPE_STYLE[e.type] || TYPE_STYLE.runner;

      const forwardSpeed = bridgeSpeed + e.speed + e.kbVz;
      e.vz = forwardSpeed;
      e.z += forwardSpeed * step;

      if (e.z > despawnZ) {
        e.active = false;
        e.alive = false;
        e.dead = true;
        needsRebuild = true;
        continue;
      }

      let lateralVel = e.kbVx;

      if (e.weaveAmp > 0) {
        e.weavePhase += e.weaveFreq * step;
        const closeDamp = e.z > -8 ? Math.max(0.25, (-e.z) / 8) : 1.0;
        lateralVel += Math.cos(e.weavePhase) * e.weaveAmp * e.weaveFreq * 0.42 * closeDamp;
      }

      // Soft homing toward state.squadX once within z > -18
      if (e.z > -18 && e.z < 1.8) {
        const ramp = Math.min(1, Math.max(0, (e.z + 18) / 13));
        const targetX = clampX(squadX + e.homeOffset * (1 - ramp * 0.55), e.radius);
        const dx = targetX - e.x;
        const maxSteer = style.homingSpeed * (0.35 + 0.65 * ramp);
        const desiredVx = dx * 2.8;
        const clampedSteer = Math.max(-maxSteer, Math.min(maxSteer, desiredVx));
        lateralVel += clampedSteer;
        nearIndices[nearCount++] = i;
      }

      e.vx = lateralVel;
      e.x = clampX(e.x + lateralVel * step, e.radius);

      e.kbVx *= kbDecay;
      e.kbVz *= kbDecay;
      if (Math.abs(e.kbVx) < 0.02) e.kbVx = 0;
      if (Math.abs(e.kbVz) < 0.02) e.kbVz = 0;

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - step);
      if (e.hitSquash > 0) e.hitSquash = Math.max(0, e.hitSquash - step * 2.2);
      if (e.hitTilt > 0) e.hitTilt = Math.max(0, e.hitTilt - step * 3.0);
      if (e.spawnPop > 0) e.spawnPop = Math.max(0, e.spawnPop - step);

      const targetBank = Math.max(-0.34, Math.min(0.34, -lateralVel * 0.048));
      const targetYaw = Math.max(-0.48, Math.min(0.48, Math.atan2(lateralVel, Math.max(6, e.speed))));
      const blend = 1 - Math.exp(-10 * step);
      e.bankAngle += (targetBank - e.bankAngle) * blend;
      e.yawAngle += (targetYaw - e.yawAngle) * blend;

      const cadenceBoost = 0.88 + Math.min(0.55, bridgeSpeed / 36);
      e.animPhase += step * Math.max(4, e.speed) * style.strideRate * cadenceBoost;
    }

    // 2) Lightweight bounded crowd separation only in the homing funnel
    const maxSep = Math.min(nearCount, 48);
    for (let a = 0; a < maxSep; a++) {
      const ea = pool[nearIndices[a]];
      if (!ea.active) continue;
      for (let b = a + 1; b < maxSep; b++) {
        const eb = pool[nearIndices[b]];
        if (!eb.active) continue;
        const dx = eb.x - ea.x;
        const dz = eb.z - ea.z;
        const minDist = (ea.radius + eb.radius) * 0.88;
        const distSq = dx * dx + dz * dz;
        if (distSq > 0.0001 && distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          const push = (minDist - dist) * 0.35;
          const nx = dx / dist;
          ea.x = clampX(ea.x - nx * push, ea.radius);
          eb.x = clampX(eb.x + nx * push, eb.radius);
        }
      }
    }

    if (needsRebuild) {
      rebuildActiveList();
    }

    // 3) Render pass: pack live enemies into sculpted per-class & shared InstancedMeshes
    let sharedIdx = 0;
    let raiderArmIdx = 0;
    let fastIdx = 0;
    let runnerIdx = 0;
    let heavyIdx = 0;
    let shieldIdx = 0;
    let hpIdx = 0;
    let bomberIdx = 0;
    let bomberPropIdx = 0;
    let visorIdx = 0;

    for (let i = 0; i < activeBuf.length; i++) {
      const e = activeBuf[i];
      if (!e.active || sharedIdx >= MAX_RENDER_INSTANCES) continue;

      const type = e.type;
      const style = TYPE_STYLE[type] || TYPE_STYLE.runner;
      const isFlashing = e.hitFlash > 0;
      const popScale = e.spawnPop > 0 ? 1 - (e.spawnPop / 0.18) * 0.35 : 1.0;
      const squash = e.hitSquash;
      const sBase = e.scale * popScale;
      const sx = sBase * style.widthScale * (1 + squash * 0.30);
      const sy = sBase * (1 - squash * 0.22);
      const sz = sBase * (1 + squash * 0.20);

      const strideSin = Math.sin(e.animPhase);
      const strideCos = Math.cos(e.animPhase);
      const bob = Math.abs(strideSin) * style.bobAmp * sBase;
      const crouchDrop = type === 'fast' ? 0.06 * sy : 0;
      const hipY = 0.56 * sy - crouchDrop + bob;

      const lungeZ = type === 'runner' || type === 'fast' ? Math.abs(strideCos) * 0.09 * sBase : 0;
      const drawZ = e.z + lungeZ;

      const lean = style.leanPitch + (type === 'runner' ? Math.abs(strideSin) * 0.05 : 0) - e.hitTilt;
      const yaw = e.yawAngle;
      const roll = e.bankAngle + strideCos * 0.055;

      const sinYaw = Math.sin(yaw);
      const cosYaw = Math.cos(yaw);
      const sinLean = Math.sin(lean);
      const cosLean = Math.cos(lean);

      // Contact Shadow on asphalt deck
      const shadowScale = sBase * (1.0 - Math.min(0.18, bob * 0.5));
      writeScaleTranslateMatrix(shadowMatArr, sharedIdx, e.x, 0.03, drawZ, shadowScale * style.widthScale, 1, shadowScale);

      // Legs (shared tapered armored combat legs with per-class tint)
      const legAngle = strideSin * style.strideAmp;
      const hipOffset = 0.15 * sx;
      const hipDx = hipOffset * cosYaw;
      const hipDz = -hipOffset * sinYaw;

      writeYXZMatrix(leftLegMatArr, sharedIdx, e.x - hipDx, hipY, drawZ - hipDz, legAngle, sinYaw, cosYaw, 0, sx, sy, sz);
      writeYXZMatrix(rightLegMatArr, sharedIdx, e.x + hipDx, hipY, drawZ + hipDz, -legAngle, sinYaw, cosYaw, 0, sx, sy, sz);

      if (isFlashing) {
        writeRGB(leftLegColArr, sharedIdx, 2.7, 2.7, 2.7);
        writeRGB(rightLegColArr, sharedIdx, 2.7, 2.7, 2.7);
      } else {
        const lt = style.limbTint;
        writeRGB(leftLegColArr, sharedIdx, lt[0], lt[1], lt[2]);
        writeRGB(rightLegColArr, sharedIdx, lt[0], lt[1], lt[2]);
      }
      sharedIdx++;

      // Head spine anchor
      const headLocalY = (type === 'heavy' ? 0.80 : type === 'fast' ? 0.75 : 0.78) * sy;
      const headFwd = headLocalY * sinLean;
      const headX = e.x + headFwd * sinYaw;
      const headY = hipY + headLocalY * cosLean;
      const headZ = drawZ + headFwd * cosYaw;
      const headS = sBase * (1 + squash * 0.18);
      const headPitch = lean * 0.45;
      const headRoll = roll * 0.6;

      // Shoulders anchor
      const shLocalY = (type === 'heavy' ? 0.52 : 0.50) * sy;
      const shFwd = shLocalY * sinLean;
      const shCenterX = e.x + shFwd * sinYaw;
      const shCenterY = hipY + shLocalY * cosLean;
      const shCenterZ = drawZ + shFwd * cosYaw;
      const shSpan = (type === 'heavy' ? 0.41 : type === 'fast' ? 0.28 : 0.35) * sx;
      const shDx = shSpan * cosYaw;
      const shDz = -shSpan * sinYaw;

      // Tint color (1,1,1 = pure sculpted vertex colors; crisp bright flash on hit!)
      let bodyR = style.bodyTint[0];
      let bodyG = style.bodyTint[1];
      let bodyB = style.bodyTint[2];
      if (isFlashing) {
        bodyR = 2.7;
        bodyG = 2.7;
        bodyB = 2.7;
      } else if (type === 'bomber') {
        // Subtle warm ember shimmer on demolition harness without washing out charcoal straps
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 16 + e.animPhase * 0.45);
        bodyR = 1.0 + pulse * 0.32;
        bodyG = 0.96 + pulse * 0.16;
        bodyB = 0.92;
      }

      // Per-class sculpted Torso, Helmet, Optics, and Arms
      if (type === 'fast') {
        if (fastIdx < MAX_FAST) {
          writeYXZMatrix(fastTorsoMatArr, fastIdx, e.x, hipY, drawZ, lean, sinYaw, cosYaw, roll, sx, sy, sz);
          writeRGB(fastTorsoColArr, fastIdx, bodyR, bodyG, bodyB);

          writeYXZMatrix(fastHeadMatArr, fastIdx, headX, headY, headZ, headPitch, sinYaw, cosYaw, headRoll, headS, sy, headS);
          writeRGB(fastHeadColArr, fastIdx, bodyR, bodyG, bodyB);

          // Copy head matrix straight to dual amber optics
          const mOff = fastIdx << 4;
          for (let k = 0; k < 16; k++) fastOpticsMatArr[mOff + k] = fastHeadMatArr[mOff + k];
          if (isFlashing) {
            writeRGB(fastOpticsColArr, fastIdx, 2.5, 2.5, 2.5);
          } else {
            writeRGB(fastOpticsColArr, fastIdx, style.visorRGB[0], style.visorRGB[1], style.visorRGB[2]);
          }

          // Swept assassin forearm-blade arms
          const leftArmPitch = 0.78 + strideSin * 0.48;
          const rightArmPitch = 0.78 - strideSin * 0.48;
          writeYXZMatrix(fastLeftArmMatArr, fastIdx, shCenterX - shDx, shCenterY, shCenterZ - shDz, leftArmPitch, sinYaw, cosYaw, 0.22, sx, sy, sz);
          writeYXZMatrix(fastRightArmMatArr, fastIdx, shCenterX + shDx, shCenterY, shCenterZ + shDz, rightArmPitch, sinYaw, cosYaw, -0.22, sx, sy, sz);
          writeRGB(fastLeftArmColArr, fastIdx, bodyR, bodyG, bodyB);
          writeRGB(fastRightArmColArr, fastIdx, bodyR, bodyG, bodyB);

          fastIdx++;
        }
      } else {
        // Torso & Helmet by class (runner / heavy / bomber)
        if (type === 'heavy') {
          if (heavyIdx < MAX_RENDER_HEAVIES) {
            writeYXZMatrix(heavyTorsoMatArr, heavyIdx, e.x, hipY, drawZ, lean, sinYaw, cosYaw, roll, sx, sy, sz);
            writeRGB(heavyTorsoColArr, heavyIdx, bodyR, bodyG, bodyB);
            writeYXZMatrix(heavyHeadMatArr, heavyIdx, headX, headY, headZ, headPitch, sinYaw, cosYaw, headRoll, headS, sy, headS);
            writeRGB(heavyHeadColArr, heavyIdx, bodyR, bodyG, bodyB);
            heavyIdx++;
          }
        } else if (type === 'bomber') {
          if (bomberIdx < MAX_RENDER_BOMBERS) {
            writeYXZMatrix(bomberTorsoMatArr, bomberIdx, e.x, hipY, drawZ, lean, sinYaw, cosYaw, roll, sx, sy, sz);
            writeRGB(bomberTorsoColArr, bomberIdx, bodyR, bodyG, bodyB);
            writeYXZMatrix(bomberHeadMatArr, bomberIdx, headX, headY, headZ, headPitch, sinYaw, cosYaw, headRoll, headS, sy, headS);
            writeRGB(bomberHeadColArr, bomberIdx, bodyR, bodyG, bodyB);
            bomberIdx++;
          }
        } else {
          if (runnerIdx < MAX_RUNNERS) {
            writeYXZMatrix(runnerTorsoMatArr, runnerIdx, e.x, hipY, drawZ, lean, sinYaw, cosYaw, roll, sx, sy, sz);
            writeRGB(runnerTorsoColArr, runnerIdx, bodyR, bodyG, bodyB);
            writeYXZMatrix(runnerHeadMatArr, runnerIdx, headX, headY, headZ, headPitch, sinYaw, cosYaw, headRoll, headS, sy, headS);
            writeRGB(runnerHeadColArr, runnerIdx, bodyR, bodyG, bodyB);
            runnerIdx++;
          }
        }

        // Narrow glowing visor slit positioned cleanly on helmet front
        if (visorIdx < MAX_RENDER_INSTANCES) {
          const vFwd = style.visorOffZ * headS;
          const vx = headX + vFwd * sinYaw;
          const vy = headY + style.visorOffY * sy - vFwd * Math.sin(headPitch);
          const vz = headZ + vFwd * cosYaw * Math.cos(headPitch);
          writeYXZMatrix(
            visorMatArr,
            visorIdx,
            vx,
            vy,
            vz,
            headPitch,
            sinYaw,
            cosYaw,
            headRoll,
            headS * style.visorScaleX,
            sy * style.visorScaleY,
            headS
          );
          if (isFlashing) {
            writeRGB(visorColArr, visorIdx, 2.5, 2.5, 2.5);
          } else {
            writeRGB(visorColArr, visorIdx, style.visorRGB[0], style.visorRGB[1], style.visorRGB[2]);
          }
          visorIdx++;
        }

        // Raider armored arms
        if (raiderArmIdx < MAX_RENDER_INSTANCES) {
          let leftArmPitch = -legAngle * 0.9 - 0.18;
          let rightArmPitch = legAngle * 0.9 - 0.18;
          let armRollL = 0.08;
          let armRollR = -0.08;

          if (e.isBomber) {
            const jiggle = strideSin * 0.14;
            leftArmPitch = -2.68 + jiggle;
            rightArmPitch = -2.68 - jiggle;
            armRollL = -0.22;
            armRollR = 0.22;
          } else if (e.hasShield) {
            leftArmPitch = -1.15 + strideSin * 0.12;
            rightArmPitch = legAngle * 0.75 - 0.12;
          }

          writeYXZMatrix(raiderLeftArmMatArr, raiderArmIdx, shCenterX - shDx, shCenterY, shCenterZ - shDz, leftArmPitch, sinYaw, cosYaw, armRollL, sx, sy, sz);
          writeYXZMatrix(raiderRightArmMatArr, raiderArmIdx, shCenterX + shDx, shCenterY, shCenterZ + shDz, rightArmPitch, sinYaw, cosYaw, armRollR, sx, sy, sz);
          if (isFlashing) {
            writeRGB(raiderLeftArmColArr, raiderArmIdx, 2.7, 2.7, 2.7);
            writeRGB(raiderRightArmColArr, raiderArmIdx, 2.7, 2.7, 2.7);
          } else {
            const lt = style.limbTint;
            writeRGB(raiderLeftArmColArr, raiderArmIdx, lt[0], lt[1], lt[2]);
            writeRGB(raiderRightArmColArr, raiderArmIdx, lt[0], lt[1], lt[2]);
          }
          raiderArmIdx++;
        }
      }

      // Heavy detailed beveled armored riot shield
      if (e.hasShield && shieldIdx < MAX_RENDER_HEAVIES) {
        const shieldFwd = 0.50 * sBase;
        const shieldSide = -0.32 * sx;
        const shieldX = e.x + shieldFwd * sinYaw + shieldSide * cosYaw;
        const shieldY = hipY + 0.34 * sy;
        const shieldZ = drawZ + shieldFwd * cosYaw - shieldSide * sinYaw;
        const shieldYaw = yaw + 0.18;

        writeYXZMatrix(
          shieldMatArr,
          shieldIdx,
          shieldX,
          shieldY,
          shieldZ,
          0.08 - e.hitTilt * 0.6,
          Math.sin(shieldYaw),
          Math.cos(shieldYaw),
          roll * 0.5,
          sBase,
          sy,
          sBase
        );
        if (isFlashing) {
          writeRGB(shieldColArr, shieldIdx, 2.6, 2.6, 2.6);
        } else {
          writeRGB(shieldColArr, shieldIdx, 1.0, 1.0, 1.0);
        }
        shieldIdx++;
      }

      // Mini floating HP bar for Heavy brutes (and any elite with hasHpBar)
      if (e.hasHpBar && hpIdx < MAX_HEAVIES) {
        const ratio = Math.max(0.02, Math.min(1, e.hp / Math.max(1, e.maxHp)));
        const barY = headY + 0.54 * sBase;
        const barScale = Math.max(0.85, sBase * 0.72);

        writeYXZMatrix(hpBgMatArr, hpIdx, e.x, barY, drawZ, -0.42, 0, 1, 0, barScale, barScale, 1);
        writeYXZMatrix(hpFillMatArr, hpIdx, e.x - 0.70 * barScale, barY, drawZ + 0.015, -0.42, 0, 1, 0, barScale * ratio, barScale, 1);

        if (isFlashing) {
          writeRGB(hpFillColArr, hpIdx, 2.5, 2.5, 2.5);
        } else if (ratio > 0.5) {
          const t = (ratio - 0.5) * 2;
          writeRGB(
            hpFillColArr,
            hpIdx,
            hpMid[0] + (hpFull[0] - hpMid[0]) * t,
            hpMid[1] + (hpFull[1] - hpMid[1]) * t,
            hpMid[2] + (hpFull[2] - hpMid[2]) * t
          );
        } else {
          const t = ratio * 2;
          writeRGB(
            hpFillColArr,
            hpIdx,
            hpLow[0] + (hpMid[0] - hpLow[0]) * t,
            hpLow[1] + (hpMid[1] - hpLow[1]) * t,
            hpLow[2] + (hpMid[2] - hpLow[2]) * t
          );
        }
        hpIdx++;
      }

      // Bomber faceted spiked demolition bomb sphere + pulsing ember core overhead
      if (e.isBomber && bomberPropIdx < MAX_BOMBERS) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 16 + e.animPhase * 0.6);
        const bombScale = sBase * (1.02 + pulse * 0.14);
        const bombY = headY + 0.46 * sBase + Math.abs(strideSin) * 0.07;
        const bombYaw = elapsed * 3.4 + e.id;
        const bombPitch = Math.sin(elapsed * 2.5 + e.id) * 0.25;
        const sinBY = Math.sin(bombYaw);
        const cosBY = Math.cos(bombYaw);

        writeYXZMatrix(
          bomberShellMatArr,
          bomberPropIdx,
          headX,
          bombY,
          headZ + 0.06 * sBase,
          bombPitch,
          sinBY,
          cosBY,
          0,
          bombScale,
          bombScale,
          bombScale
        );
        // Copy bomb transform to recessed pulsing ember core ports
        const bOff = bomberPropIdx << 4;
        for (let k = 0; k < 16; k++) bomberEmberMatArr[bOff + k] = bomberShellMatArr[bOff + k];

        if (isFlashing) {
          writeRGB(bomberShellColArr, bomberPropIdx, 2.6, 2.6, 2.6);
          writeRGB(bomberEmberColArr, bomberPropIdx, 2.6, 2.6, 2.6);
        } else {
          writeRGB(bomberShellColArr, bomberPropIdx, 1.0 + pulse * 0.16, 1.0 + pulse * 0.08, 1.0);
          // Controlled smoldering magma -> amber ember glow (rich & clear, no whiteout glare)
          writeRGB(
            bomberEmberColArr,
            bomberPropIdx,
            1.35 + (2.30 - 1.35) * pulse,
            0.34 + (1.38 - 0.34) * pulse,
            0.04 + (0.20 - 0.04) * pulse
          );
        }
        bomberPropIdx++;
      }
    }

    // 4) Dying/ragdoll knockback tumble pass (shared InstancedMeshes: 0 extra draw calls, 0 collisions)
    let liveRagdolls = 0;
    for (let i = 0; i < MAX_RAGDOLLS; i++) {
      const r = ragdollPool[i];
      if (!r.active) continue;

      r.age += step;
      if (r.age >= r.duration) {
        r.active = false;
        continue;
      }

      r.vy -= RAGDOLL_GRAVITY * step;
      r.x += r.vx * step;
      r.y += r.vy * step;
      r.z += r.vz * step;

      const floorY = 0.28 * r.scale;
      if (r.y < floorY) {
        r.y = floorY;
        if (r.vy < 0) r.vy = -r.vy * 0.36;
      }

      r.rx += r.spinX * step;
      r.ry += r.spinY * step;
      r.rz += r.spinZ * step;

      if (r.hasShield) {
        r.shieldVy -= RAGDOLL_GRAVITY * step;
        r.shieldX += r.shieldVx * step;
        r.shieldY = Math.max(0.25, r.shieldY + r.shieldVy * step);
        r.shieldZ += r.shieldVz * step;
        r.shieldRx += r.spinX * 1.15 * step;
        r.shieldRy += r.spinY * 1.3 * step;
        r.shieldRz += r.spinZ * 1.2 * step;
      }

      liveRagdolls++;
      if (sharedIdx >= MAX_RENDER_INSTANCES) continue;

      const type = r.type;
      const style = TYPE_STYLE[type] || TYPE_STYLE.runner;
      const t = r.age / r.duration;
      const isLaunchFlash = r.age < 0.06;

      let popScale = 1.0;
      let burstOut = 0;
      let popHotMix = 0;
      if (t > 0.72) {
        const pt = (t - 0.72) / 0.28;
        popScale = pt < 0.24 ? 1.0 + pt * 0.65 : Math.max(0.01, (1 - (pt - 0.24) / 0.76) * 1.15);
        burstOut = pt * pt * 0.82 * r.scale;
        popHotMix = pt;
      }

      const sBase = r.scale * popScale;
      const sx = sBase * r.widthScale;
      const sy = sBase;
      const sz = sBase;

      const sinRy = Math.sin(r.ry);
      const cosRy = Math.cos(r.ry);
      const sinRx = Math.sin(r.rx);
      const cosRx = Math.cos(r.rx);

      const colR = isLaunchFlash ? 2.6 : 1.0 + popHotMix * 1.1;
      const colG = isLaunchFlash ? 2.6 : 1.0 + popHotMix * 0.35;
      const colB = isLaunchFlash ? 2.6 : 1.0 + popHotMix * 0.15;

      // Ground shadow shrinks with airborne height + pop scale
      const altFade = Math.max(0.2, 1.0 - (r.y - 0.3) * 0.22);
      const shS = sBase * altFade;
      writeScaleTranslateMatrix(shadowMatArr, sharedIdx, r.x, 0.03, r.z, shS * r.widthScale, 1, shS);

      // Flailing splayed legs
      const flail = Math.sin(r.age * 34 + r.seed) * 0.65;
      const hipSpan = 0.17 * sx + burstOut * 0.65;
      const hDx = hipSpan * cosRy;
      const hDz = -hipSpan * sinRy;

      writeYXZMatrix(leftLegMatArr, sharedIdx, r.x - hDx, r.y - burstOut * 0.35, r.z - hDz, r.rx + 0.9 + flail, sinRy, cosRy, r.rz + 0.45, sx, sy, sz);
      writeYXZMatrix(rightLegMatArr, sharedIdx, r.x + hDx, r.y - burstOut * 0.35, r.z + hDz, r.rx - 0.9 - flail, sinRy, cosRy, r.rz - 0.45, sx, sy, sz);
      writeRGB(leftLegColArr, sharedIdx, colR, colG, colB);
      writeRGB(rightLegColArr, sharedIdx, colR, colG, colB);
      sharedIdx++;

      // Head along tumbling spine
      const headDist = 0.74 * sy + burstOut * 0.9;
      const hFwd = headDist * sinRx;
      const hUp = headDist * cosRx;
      const hx = r.x + hFwd * sinRy;
      const hy = r.y + hUp + burstOut * 0.55;
      const hz = r.z + hFwd * cosRy;

      // Shoulders along tumbling spine
      const shDist = 0.48 * sy + burstOut * 0.45;
      const sFwd = shDist * sinRx;
      const sUp = shDist * cosRx;
      const scx = r.x + sFwd * sinRy;
      const scy = r.y + sUp;
      const scz = r.z + sFwd * cosRy;
      const armSpan = 0.38 * sx + burstOut * 0.95;
      const aDx = armSpan * cosRy;
      const aDz = -armSpan * sinRy;

      // Per-class tumbling torso, helmet & arms
      if (type === 'fast') {
        if (fastIdx < MAX_FAST) {
          writeYXZMatrix(fastTorsoMatArr, fastIdx, r.x, r.y, r.z, r.rx, sinRy, cosRy, r.rz, sx, sy, sz);
          writeRGB(fastTorsoColArr, fastIdx, colR, colG, colB);
          writeYXZMatrix(fastHeadMatArr, fastIdx, hx, hy, hz, r.rx * 1.12, sinRy, cosRy, r.rz * 1.15, sBase, sy, sBase);
          writeRGB(fastHeadColArr, fastIdx, colR, colG, colB);
          const mOff = fastIdx << 4;
          for (let k = 0; k < 16; k++) fastOpticsMatArr[mOff + k] = fastHeadMatArr[mOff + k];
          writeRGB(fastOpticsColArr, fastIdx, style.visorRGB[0], style.visorRGB[1], style.visorRGB[2]);

          writeYXZMatrix(fastLeftArmMatArr, fastIdx, scx - aDx, scy, scz - aDz, r.rx - 1.7 + flail, sinRy, cosRy, r.rz + 0.75, sx, sy, sz);
          writeYXZMatrix(fastRightArmMatArr, fastIdx, scx + aDx, scy, scz + aDz, r.rx - 1.7 - flail, sinRy, cosRy, r.rz - 0.75, sx, sy, sz);
          writeRGB(fastLeftArmColArr, fastIdx, colR, colG, colB);
          writeRGB(fastRightArmColArr, fastIdx, colR, colG, colB);
          fastIdx++;
        }
      } else {
        if (type === 'heavy') {
          if (heavyIdx < MAX_RENDER_HEAVIES) {
            writeYXZMatrix(heavyTorsoMatArr, heavyIdx, r.x, r.y, r.z, r.rx, sinRy, cosRy, r.rz, sx, sy, sz);
            writeRGB(heavyTorsoColArr, heavyIdx, colR, colG, colB);
            writeYXZMatrix(heavyHeadMatArr, heavyIdx, hx, hy, hz, r.rx * 1.12, sinRy, cosRy, r.rz * 1.15, sBase, sy, sBase);
            writeRGB(heavyHeadColArr, heavyIdx, colR, colG, colB);
            heavyIdx++;
          }
        } else if (type === 'bomber') {
          if (bomberIdx < MAX_RENDER_BOMBERS) {
            writeYXZMatrix(bomberTorsoMatArr, bomberIdx, r.x, r.y, r.z, r.rx, sinRy, cosRy, r.rz, sx, sy, sz);
            writeRGB(bomberTorsoColArr, bomberIdx, colR, colG, colB);
            writeYXZMatrix(bomberHeadMatArr, bomberIdx, hx, hy, hz, r.rx * 1.12, sinRy, cosRy, r.rz * 1.15, sBase, sy, sBase);
            writeRGB(bomberHeadColArr, bomberIdx, colR, colG, colB);
            bomberIdx++;
          }
        } else if (runnerIdx < MAX_RUNNERS) {
          writeYXZMatrix(runnerTorsoMatArr, runnerIdx, r.x, r.y, r.z, r.rx, sinRy, cosRy, r.rz, sx, sy, sz);
          writeRGB(runnerTorsoColArr, runnerIdx, colR, colG, colB);
          writeYXZMatrix(runnerHeadMatArr, runnerIdx, hx, hy, hz, r.rx * 1.12, sinRy, cosRy, r.rz * 1.15, sBase, sy, sBase);
          writeRGB(runnerHeadColArr, runnerIdx, colR, colG, colB);
          runnerIdx++;
        }

        if (raiderArmIdx < MAX_RENDER_INSTANCES) {
          writeYXZMatrix(raiderLeftArmMatArr, raiderArmIdx, scx - aDx, scy, scz - aDz, r.rx - 1.85 + flail, sinRy, cosRy, r.rz + 0.75, sx, sy, sz);
          writeYXZMatrix(raiderRightArmMatArr, raiderArmIdx, scx + aDx, scy, scz + aDz, r.rx - 1.85 - flail, sinRy, cosRy, r.rz - 0.75, sx, sy, sz);
          writeRGB(raiderLeftArmColArr, raiderArmIdx, colR, colG, colB);
          writeRGB(raiderRightArmColArr, raiderArmIdx, colR, colG, colB);
          raiderArmIdx++;
        }
      }

      // Heavy's detached tumbling riot shield
      if (r.hasShield && shieldIdx < MAX_RENDER_HEAVIES) {
        writeYXZMatrix(
          shieldMatArr,
          shieldIdx,
          r.shieldX,
          r.shieldY,
          r.shieldZ,
          r.shieldRx,
          Math.sin(r.shieldRy),
          Math.cos(r.shieldRy),
          r.shieldRz,
          sBase,
          sy,
          sBase
        );
        writeRGB(shieldColArr, shieldIdx, colR, colG, colB);
        shieldIdx++;
      }
    }
    activeRagdollCount = liveRagdolls;

    // 5) Update GPU instance counts & dirty flags (meshes with count===0 incur 0 GPU draw calls!)
    shadowMesh.count = sharedIdx;
    leftLegMesh.count = sharedIdx;
    rightLegMesh.count = sharedIdx;
    raiderLeftArmMesh.count = raiderArmIdx;
    raiderRightArmMesh.count = raiderArmIdx;
    fastLeftArmMesh.count = fastIdx;
    fastRightArmMesh.count = fastIdx;
    runnerTorsoMesh.count = runnerIdx;
    runnerHeadMesh.count = runnerIdx;
    fastTorsoMesh.count = fastIdx;
    fastHeadMesh.count = fastIdx;
    fastOpticsMesh.count = fastIdx;
    heavyTorsoMesh.count = heavyIdx;
    heavyHeadMesh.count = heavyIdx;
    bomberTorsoMesh.count = bomberIdx;
    bomberHeadMesh.count = bomberIdx;
    visorMesh.count = visorIdx;
    shieldMesh.count = shieldIdx;
    hpBgMesh.count = hpIdx;
    hpFillMesh.count = hpIdx;
    bomberShellMesh.count = bomberPropIdx;
    bomberEmberMesh.count = bomberPropIdx;

    if (sharedIdx > 0) {
      shadowMesh.instanceMatrix.needsUpdate = true;
      leftLegMesh.instanceMatrix.needsUpdate = true;
      rightLegMesh.instanceMatrix.needsUpdate = true;
      if (leftLegMesh.instanceColor) leftLegMesh.instanceColor.needsUpdate = true;
      if (rightLegMesh.instanceColor) rightLegMesh.instanceColor.needsUpdate = true;
    }

    if (raiderArmIdx > 0) {
      raiderLeftArmMesh.instanceMatrix.needsUpdate = true;
      raiderRightArmMesh.instanceMatrix.needsUpdate = true;
      if (raiderLeftArmMesh.instanceColor) raiderLeftArmMesh.instanceColor.needsUpdate = true;
      if (raiderRightArmMesh.instanceColor) raiderRightArmMesh.instanceColor.needsUpdate = true;
    }

    if (runnerIdx > 0) {
      runnerTorsoMesh.instanceMatrix.needsUpdate = true;
      runnerHeadMesh.instanceMatrix.needsUpdate = true;
      if (runnerTorsoMesh.instanceColor) runnerTorsoMesh.instanceColor.needsUpdate = true;
      if (runnerHeadMesh.instanceColor) runnerHeadMesh.instanceColor.needsUpdate = true;
    }

    if (fastIdx > 0) {
      fastTorsoMesh.instanceMatrix.needsUpdate = true;
      fastHeadMesh.instanceMatrix.needsUpdate = true;
      fastOpticsMesh.instanceMatrix.needsUpdate = true;
      fastLeftArmMesh.instanceMatrix.needsUpdate = true;
      fastRightArmMesh.instanceMatrix.needsUpdate = true;
      if (fastTorsoMesh.instanceColor) fastTorsoMesh.instanceColor.needsUpdate = true;
      if (fastHeadMesh.instanceColor) fastHeadMesh.instanceColor.needsUpdate = true;
      if (fastOpticsMesh.instanceColor) fastOpticsMesh.instanceColor.needsUpdate = true;
      if (fastLeftArmMesh.instanceColor) fastLeftArmMesh.instanceColor.needsUpdate = true;
      if (fastRightArmMesh.instanceColor) fastRightArmMesh.instanceColor.needsUpdate = true;
    }

    if (heavyIdx > 0) {
      heavyTorsoMesh.instanceMatrix.needsUpdate = true;
      heavyHeadMesh.instanceMatrix.needsUpdate = true;
      if (heavyTorsoMesh.instanceColor) heavyTorsoMesh.instanceColor.needsUpdate = true;
      if (heavyHeadMesh.instanceColor) heavyHeadMesh.instanceColor.needsUpdate = true;
    }

    if (bomberIdx > 0) {
      bomberTorsoMesh.instanceMatrix.needsUpdate = true;
      bomberHeadMesh.instanceMatrix.needsUpdate = true;
      if (bomberTorsoMesh.instanceColor) bomberTorsoMesh.instanceColor.needsUpdate = true;
      if (bomberHeadMesh.instanceColor) bomberHeadMesh.instanceColor.needsUpdate = true;
    }

    if (visorIdx > 0) {
      visorMesh.instanceMatrix.needsUpdate = true;
      if (visorMesh.instanceColor) visorMesh.instanceColor.needsUpdate = true;
    }

    if (shieldIdx > 0) {
      shieldMesh.instanceMatrix.needsUpdate = true;
      if (shieldMesh.instanceColor) shieldMesh.instanceColor.needsUpdate = true;
    }

    if (hpIdx > 0) {
      hpBgMesh.instanceMatrix.needsUpdate = true;
      hpFillMesh.instanceMatrix.needsUpdate = true;
      if (hpFillMesh.instanceColor) hpFillMesh.instanceColor.needsUpdate = true;
    }

    if (bomberPropIdx > 0) {
      bomberShellMesh.instanceMatrix.needsUpdate = true;
      bomberEmberMesh.instanceMatrix.needsUpdate = true;
      if (bomberShellMesh.instanceColor) bomberShellMesh.instanceColor.needsUpdate = true;
      if (bomberEmberMesh.instanceColor) bomberEmberMesh.instanceColor.needsUpdate = true;
    }
  }

  function reset() {
    for (let i = 0; i < MAX_ENEMIES; i++) {
      const e = pool[i];
      e.active = false;
      e.alive = false;
      e.dead = true;
      e.hitFlash = 0;
      e.hitSquash = 0;
      e.hitTilt = 0;
      e.kbVx = 0;
      e.kbVz = 0;
    }
    for (let i = 0; i < MAX_RAGDOLLS; i++) {
      ragdollPool[i].active = false;
      ragdollPool[i].age = 0;
    }
    nextRagdollIdx = 0;
    activeRagdollCount = 0;
    for (let i = 0; i < MAX_BLASTS; i++) {
      blasts[i].active = false;
      blasts[i].sphere.visible = false;
      blasts[i].ring.visible = false;
    }
    blastQueue.length = 0;
    activeBufA.length = 0;
    activeBufB.length = 0;
    activeCount = 0;
    dirtyActive = false;

    shadowMesh.count = 0;
    leftLegMesh.count = 0;
    rightLegMesh.count = 0;
    raiderLeftArmMesh.count = 0;
    raiderRightArmMesh.count = 0;
    fastLeftArmMesh.count = 0;
    fastRightArmMesh.count = 0;
    runnerTorsoMesh.count = 0;
    runnerHeadMesh.count = 0;
    fastTorsoMesh.count = 0;
    fastHeadMesh.count = 0;
    fastOpticsMesh.count = 0;
    heavyTorsoMesh.count = 0;
    heavyHeadMesh.count = 0;
    bomberTorsoMesh.count = 0;
    bomberHeadMesh.count = 0;
    visorMesh.count = 0;
    shieldMesh.count = 0;
    hpBgMesh.count = 0;
    hpFillMesh.count = 0;
    bomberShellMesh.count = 0;
    bomberEmberMesh.count = 0;
  }

  function dispose() {
    reset();
    if (scene) {
      scene.remove(group);
    }
    Object.values(geoms).forEach((g) => g.dispose());
    blastGeom.dispose();
    blastRingGeom.dispose();
    armorMat.dispose();
    helmMat.dispose();
    limbMat.dispose();
    shieldMat.dispose();
    bombShellMat.dispose();
    visorMat.dispose();
    fastOpticsMat.dispose();
    bomberEmberMat.dispose();
    shadowMat.dispose();
    hpBgMat.dispose();
    hpFillMat.dispose();
    for (let i = 0; i < MAX_BLASTS; i++) {
      blasts[i].sphereMat.dispose();
      blasts[i].ringMat.dispose();
    }
  }

  return {
    group,
    spawnWave,
    spawnSingle,
    update,
    getActive,
    hitEnemy,
    killEnemy,
    removeEnemy,
    getCount,
    getRagdollCount,
    reset,
    dispose,
  };
}

export default createEnemies;
