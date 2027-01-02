// Война за трон (Throne Rush v2) — Expressive 3D Hero King, White Armored Warhorse,
// 1-Finger Virtual Joystick / WASD, Auto-Combat (Golden Cleave, Chain Lightning,
// Royal Bolt, 360° Frost/Golden Whirlwind), 3.5s Keep Respawn & Champion Barracks Knights.

import * as THREE from '../../vendor/three.module.min.js';
import { COLORS, KING_CFG, MAP, PADS_BY_ID, TOWER_TIERS } from '../config.js';

const MAX_KNIGHTS = 14;
const JOYSTICK_MAX_RADIUS = 56; // px
const JOYSTICK_DEADZONE = 6; // px
const WARHORSE_SPEED_MULT = 1.35; // +35% speed when mounted!

// Default isometric camera XZ basis matching scene.js offset (+5.5, +25.0, +22.0)
// forward = normalize(-5.5, -22.0), right = normalize(+22.0, -5.5)
const DEFAULT_CAM_FWD_X = -5.5 / Math.hypot(5.5, 22.0);
const DEFAULT_CAM_FWD_Z = -22.0 / Math.hypot(5.5, 22.0);
const DEFAULT_CAM_RIGHT_X = 22.0 / Math.hypot(5.5, 22.0);
const DEFAULT_CAM_RIGHT_Z = -5.5 / Math.hypot(5.5, 22.0);

function detectMobilePerf() {
  const g = typeof globalThis !== 'undefined' ? globalThis : {};
  const win = g.window;
  if (win && win.__TR_PERF__ && typeof win.__TR_PERF__.isMobile === 'boolean') {
    return win.__TR_PERF__.isMobile;
  }
  try {
    const search = win?.location?.search || '';
    if (search) {
      const q = new URLSearchParams(search).get('quality');
      if (q === 'mobile') return true;
      if (q === 'desktop') return false;
    }
  } catch (_) {
    // ignore
  }
  try {
    const tgPlat = (win?.Telegram?.WebApp?.platform || '').toLowerCase();
    if (tgPlat === 'android' || tgPlat === 'ios') return true;
  } catch (_) {
    // ignore
  }
  try {
    const nav = g.navigator;
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(nav?.userAgent || '')) return true;
    if (
      (nav?.maxTouchPoints || 0) > 0 &&
      win &&
      Math.min(win.innerWidth || 9999, win.innerHeight || 9999) <= 900
    ) {
      return true;
    }
  } catch (_) {
    // ignore
  }
  return false;
}

// ---------------------------------------------------------------------------
// Pure Three.js vertex-colored geometry merger (zero external addons)
// ---------------------------------------------------------------------------
function mergeColoredParts(parts) {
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
    euler.set(p.rx || 0, p.ry || 0, p.rz || 0);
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
  const colors = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (let i = 0; i < prepared.length; i++) {
    const item = prepared[i];
    positions.set(item.posArr, offset * 3);
    normals.set(item.normArr, offset * 3);
    for (let v = 0; v < item.count; v++) {
      const idx = (offset + v) * 3;
      colors[idx] = item.r;
      colors[idx + 1] = item.g;
      colors[idx + 2] = item.b;
    }
    offset += item.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

// ---------------------------------------------------------------------------
// Expressive 3D Hero King + White Armored Warhorse Rig
// Budget: <= 520 tris on foot / <= 780 tris mounted, 0 shadow flags on mobile!
// Local forward = +Z, right = -X, left = +X
// ---------------------------------------------------------------------------
function buildKingAndHorseRig(isMobile) {
  const kingBlue = COLORS.kingBlue || 0x1d6ff2;
  const blueHi = 0x4ca8ff;
  const blueDark = 0x1145b0;
  const navy = 0x18233c;
  const gold = COLORS.crownGold || 0xffd23f;
  const goldDeep = 0xd99c18;
  const skin = 0xf5c299;
  const beardGold = 0xd89d2b;
  const eyeDark = 0x16121a;
  const steel = 0xf0f6ff;
  const crimsonVelvet = 0xc41628;
  const sapphire = 0x26d4ff;

  // Warhorse colors
  const horseWhite = 0xf6f4ee;
  const horseMane = 0xe4dccb;
  const hoofDark = 0x242026;

  const root = new THREE.Group();
  root.name = 'king-hero';

  // Flat dark contact shadow disc (12 tris — scales into horse oval when mounted!)
  const shadowGeo = new THREE.CircleGeometry(0.72, 12);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x1a120b,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.03;
  shadowMesh.castShadow = false;
  shadowMesh.receiveShadow = false;
  root.add(shadowMesh);

  // Rotating hero/mount container
  const mountRoot = new THREE.Group();
  root.add(mountRoot);

  const kingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.32,
  });

  const capeMat = new THREE.MeshLambertMaterial({
    color: blueDark,
  });

  // =========================================================================
  // 1. EXPRESSIVE HERO KING RIG (~462 idle / ~486 max tris <= 520!)
  // =========================================================================
  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'king-body';
  mountRoot.add(bodyRoot);

  // Articulated legs + sculpted boots (2 x 22 = 44 tris), pivoted at hip y = 0.54
  const legGeo = mergeColoredParts([
    // Tapered armored leg greave (5-seg open cylinder = 10 tris)
    { geo: new THREE.CylinderGeometry(0.11, 0.085, 0.38, 5, 1, true), y: -0.20, color: navy },
    // Sculpted royal armored boot (12 tris)
    { geo: new THREE.BoxGeometry(0.185, 0.16, 0.28), y: -0.46, z: 0.04, color: blueDark },
  ]);
  const leftLeg = new THREE.Mesh(legGeo, kingMat);
  leftLeg.position.set(0.17, 0.54, 0);
  leftLeg.castShadow = !isMobile;
  bodyRoot.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, kingMat);
  rightLeg.position.set(-0.17, 0.54, 0);
  rightLeg.castShadow = !isMobile;
  bodyRoot.add(rightLeg);

  // Expressive Hero Torso + Golden Pauldrons + Rounded Head + Golden Beard & Eyes + 5-Point Crown w/ Red Velvet
  const torsoParts = [
    // V-tapered royal blue breastplate (7-seg open cylinder = 14 tris)
    { geo: new THREE.CylinderGeometry(0.35, 0.25, 0.56, 7, 1, true), y: 0.28, sx: 1.12, sz: 0.80, color: kingBlue },
    // Embossed bright royal chest armor crest (12 tris)
    { geo: new THREE.BoxGeometry(0.36, 0.30, 0.12), y: 0.33, z: 0.22, rx: -0.08, color: blueHi },
    // Golden royal waist belt & emblem buckle (24 tris)
    { geo: new THREE.CylinderGeometry(0.28, 0.28, 0.11, 6, 1, true), y: 0.06, sx: 1.12, sz: 0.82, color: gold },
    { geo: new THREE.BoxGeometry(0.16, 0.14, 0.08), y: 0.06, z: 0.24, color: goldDeep },
    // Layered Golden Shoulder Pauldrons (left & right = 40 tris!)
    { geo: new THREE.OctahedronGeometry(0.185, 0), x: 0.39, y: 0.52, z: 0.0, sx: 1.15, sy: 0.78, sz: 1.2, color: gold },
    { geo: new THREE.BoxGeometry(0.19, 0.14, 0.26), x: 0.38, y: 0.43, z: 0.0, rz: -0.26, color: kingBlue },
    { geo: new THREE.OctahedronGeometry(0.185, 0), x: -0.39, y: 0.52, z: 0.0, sx: 1.15, sy: 0.78, sz: 1.2, color: gold },
    { geo: new THREE.BoxGeometry(0.19, 0.14, 0.26), x: -0.38, y: 0.43, z: 0.0, rz: 0.26, color: kingBlue },
    // Rounded expressive Hero Head (7x5 sphere = 56 tris!)
    { geo: new THREE.SphereGeometry(0.235, 7, 5), y: 0.76, z: 0.01, sx: 1.0, sy: 1.04, sz: 1.02, color: skin },
    // Expressive dark eyes & bold golden brow ridge (28 tris)
    { geo: new THREE.OctahedronGeometry(0.032, 0), x: 0.088, y: 0.79, z: 0.215, color: eyeDark },
    { geo: new THREE.OctahedronGeometry(0.032, 0), x: -0.088, y: 0.79, z: 0.215, color: eyeDark },
    { geo: new THREE.BoxGeometry(0.26, 0.045, 0.06), y: 0.84, z: 0.215, color: beardGold },
    // Sculpted heroic Golden Beard & handlebar Mustache (22 tris)
    { geo: new THREE.ConeGeometry(0.195, 0.24, 5), y: 0.58, z: 0.135, rx: Math.PI - 0.18, color: beardGold },
    { geo: new THREE.BoxGeometry(0.32, 0.075, 0.085), y: 0.695, z: 0.215, color: gold },
    // Volumetric 5-Point Golden Crown w/ plush Crimson Velvet Cushion & Sapphire Gem (82 tris!)
    { geo: new THREE.CylinderGeometry(0.285, 0.245, 0.145, 7, 1, true), y: 0.96, z: 0.0, color: gold },
    {
      geo: new THREE.SphereGeometry(0.235, 6, 3, 0, Math.PI * 2, 0, Math.PI * 0.55),
      y: 0.985,
      z: 0.0,
      color: crimsonVelvet,
    },
    { geo: new THREE.OctahedronGeometry(0.046, 0), y: 0.965, z: 0.275, color: sapphire },
  ];
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2 + Math.PI / 10;
    torsoParts.push({
      geo: new THREE.ConeGeometry(0.072, 0.22, 3),
      x: Math.sin(a) * 0.24,
      y: 1.12,
      z: Math.cos(a) * 0.24,
      ry: a,
      color: gold,
    });
  }
  const torsoGeo = mergeColoredParts(torsoParts);
  const torsoMesh = new THREE.Mesh(torsoGeo, kingMat);
  torsoMesh.position.y = 0.54;
  torsoMesh.castShadow = !isMobile;
  bodyRoot.add(torsoMesh);

  // Multi-Segment Flowing Royal Blue Cape (2 articulated panels = 24 tris!)
  const capeUpperGeo = new THREE.BoxGeometry(0.60, 0.40, 0.06);
  capeUpperGeo.translate(0, -0.19, 0);
  const capeUpper = new THREE.Mesh(capeUpperGeo, capeMat);
  capeUpper.position.set(0, 1.06, -0.24);
  capeUpper.rotation.x = 0.26;
  capeUpper.castShadow = !isMobile;
  bodyRoot.add(capeUpper);

  const capeLowerGeo = new THREE.BoxGeometry(0.70, 0.42, 0.055);
  capeLowerGeo.translate(0, -0.20, 0);
  const capeLower = new THREE.Mesh(capeLowerGeo, capeMat);
  capeLower.position.set(0, -0.38, 0);
  capeLower.rotation.x = 0.14;
  capeLower.castShadow = !isMobile;
  capeUpper.add(capeLower);

  // Sword Arm + Gleaming Wide Royal Broadsword (48 tris), pivoted at right shoulder (-0.40, 0.98, 0.04)
  const swordPivot = new THREE.Group();
  swordPivot.position.set(-0.40, 0.98, 0.04);
  const swordGeo = mergeColoredParts([
    // Armored right arm + gauntlet (12 tris)
    { geo: new THREE.BoxGeometry(0.155, 0.34, 0.165), y: -0.15, z: 0.08, rx: -0.55, color: kingBlue },
    // Ornate golden crossguard & pommel gem (20 tris)
    { geo: new THREE.BoxGeometry(0.36, 0.08, 0.09), x: -0.02, y: -0.22, z: 0.34, color: gold },
    { geo: new THREE.OctahedronGeometry(0.065, 0), x: -0.02, y: -0.22, z: 0.14, color: goldDeep },
    // Gleaming wide diamond-beveled steel blade (4-seg open cylinder = 8 tris!)
    {
      geo: new THREE.CylinderGeometry(0.085, 0.105, 0.98, 4, 1, true),
      x: -0.02,
      y: -0.22,
      z: 0.86,
      rx: Math.PI / 2,
      sx: 1.4,
      sz: 0.55,
      color: steel,
    },
    // Pointed gleaming broadsword tip (8 tris)
    { geo: new THREE.ConeGeometry(0.09, 0.28, 4), x: -0.02, y: -0.22, z: 1.48, rx: Math.PI / 2, sx: 1.35, sz: 0.55, color: steel },
  ]);
  const swordMesh = new THREE.Mesh(swordGeo, kingMat);
  swordMesh.castShadow = !isMobile;
  swordPivot.add(swordMesh);
  bodyRoot.add(swordPivot);

  // Shield Arm + Relief Royal Shield with Golden Crest (56 tris), pivoted at left shoulder (+0.40, 0.96, 0.08)
  const shieldPivot = new THREE.Group();
  shieldPivot.position.set(0.40, 0.96, 0.08);
  const shieldGeo = mergeColoredParts([
    // Armored left arm (12 tris)
    { geo: new THREE.BoxGeometry(0.155, 0.30, 0.165), y: -0.14, z: 0.08, rx: -0.45, color: kingBlue },
    // Relief hexagonal royal shield face (24 tris)
    { geo: new THREE.CylinderGeometry(0.36, 0.34, 0.075, 6), x: 0.12, y: -0.18, z: 0.26, rx: Math.PI / 2, color: blueDark },
    // Raised golden outer shield rim (12 tris)
    { geo: new THREE.CylinderGeometry(0.385, 0.385, 0.048, 6, 1, true), x: 0.12, y: -0.18, z: 0.275, rx: Math.PI / 2, color: gold },
    // Raised golden heraldic central crest emblem (8 tris)
    { geo: new THREE.OctahedronGeometry(0.135, 0), x: 0.12, y: -0.18, z: 0.325, sx: 1.0, sy: 1.15, sz: 0.45, color: gold },
  ]);
  const shieldMesh = new THREE.Mesh(shieldGeo, kingMat);
  shieldMesh.castShadow = !isMobile;
  shieldPivot.add(shieldMesh);
  bodyRoot.add(shieldPivot);

  // Translucent Golden Swing Trail / Whirlwind Arc (20 tris, hidden when idle!)
  const slashGeo = new THREE.RingGeometry(1.15, 3.05, 10, 1, -1.25, 2.5);
  slashGeo.rotateX(-Math.PI / 2);
  const slashMat = new THREE.MeshBasicMaterial({
    color: gold,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const slashMesh = new THREE.Mesh(slashGeo, slashMat);
  slashMesh.position.y = 0.72;
  slashMesh.visible = false;
  slashMesh.renderOrder = 6;
  bodyRoot.add(slashMesh);

  // =========================================================================
  // 2. WHITE ARMORED ROYAL WARHORSE RIG (~242 tris, hidden until mounted!)
  // =========================================================================
  const horseGroup = new THREE.Group();
  horseGroup.name = 'king-warhorse';
  horseGroup.visible = false;
  mountRoot.add(horseGroup);

  const horseBodyGeo = mergeColoredParts([
    // Pearl-white muscular barrel torso (24 tris)
    { geo: new THREE.CylinderGeometry(0.40, 0.37, 1.34, 6), y: 0.96, z: 0.02, rx: Math.PI / 2, color: horseWhite },
    // Royal-blue draped barding skirt wrapping flanks & chest (12 tris)
    { geo: new THREE.BoxGeometry(0.88, 0.46, 1.18), y: 0.82, z: 0.02, color: kingBlue },
    // Gleaming golden barding lower trim band (12 tris)
    { geo: new THREE.BoxGeometry(0.92, 0.085, 1.22), y: 0.60, z: 0.02, color: gold },
    // Crimson & gold war saddle + high golden backrest cantle (24 tris)
    { geo: new THREE.BoxGeometry(0.64, 0.14, 0.58), y: 1.32, z: -0.04, color: crimsonVelvet },
    { geo: new THREE.BoxGeometry(0.62, 0.24, 0.12), y: 1.44, z: -0.28, color: gold },
    // Proud arched white neck (5-seg open = 10 tris)
    { geo: new THREE.CylinderGeometry(0.19, 0.30, 0.72, 5, 1, true), y: 1.40, z: 0.62, rx: 0.54, color: horseWhite },
    // Swept cream-white mane crest (12 tris)
    { geo: new THREE.BoxGeometry(0.10, 0.58, 0.18), y: 1.44, z: 0.46, rx: 0.54, color: horseMane },
    // Tapered sculpted noble white head & muzzle (20 tris)
    { geo: new THREE.CylinderGeometry(0.105, 0.205, 0.56, 5), y: 1.66, z: 0.92, rx: 2.08, color: horseWhite },
    // Gleaming golden forehead chanfron armor plate & bridle (12 tris)
    { geo: new THREE.BoxGeometry(0.17, 0.065, 0.36), y: 1.76, z: 0.94, rx: 0.52, color: gold },
    // Twin pointed white horse ears (12 tris)
    { geo: new THREE.ConeGeometry(0.052, 0.16, 3), x: 0.11, y: 1.90, z: 0.74, rx: 0.22, color: horseWhite },
    { geo: new THREE.ConeGeometry(0.052, 0.16, 3), x: -0.11, y: 1.90, z: 0.74, rx: 0.22, color: horseWhite },
    // Expressive dark horse eyes (16 tris)
    { geo: new THREE.OctahedronGeometry(0.036, 0), x: 0.16, y: 1.72, z: 0.88, color: eyeDark },
    { geo: new THREE.OctahedronGeometry(0.036, 0), x: -0.16, y: 1.72, z: 0.88, color: eyeDark },
  ]);
  const horseBodyMesh = new THREE.Mesh(horseBodyGeo, kingMat);
  horseBodyMesh.castShadow = !isMobile;
  horseGroup.add(horseBodyMesh);

  // 4 Articulated Galloping Horse Legs (4 x 20 = 80 tris), pivoted at y = 0.68 -> hooves flush at y = 0!
  const horseLegGeo = mergeColoredParts([
    { geo: new THREE.CylinderGeometry(0.105, 0.072, 0.54, 4, 1, true), y: -0.27, color: horseWhite },
    { geo: new THREE.BoxGeometry(0.135, 0.16, 0.16), y: -0.60, color: hoofDark },
  ]);
  const horseLegs = [];
  const legOffsets = [
    [0.26, 0.68, 0.48],  // front-left
    [-0.26, 0.68, 0.48], // front-right
    [0.26, 0.68, -0.46], // back-left
    [-0.26, 0.68, -0.46], // back-right
  ];
  for (let i = 0; i < 4; i++) {
    const leg = new THREE.Mesh(horseLegGeo, kingMat);
    leg.position.set(legOffsets[i][0], legOffsets[i][1], legOffsets[i][2]);
    leg.castShadow = !isMobile;
    horseGroup.add(leg);
    horseLegs.push(leg);
  }

  // Animated Flowing White Horse Tail (8 tris)
  const horseTailGeo = mergeColoredParts([
    { geo: new THREE.ConeGeometry(0.13, 0.64, 4), y: -0.28, z: -0.14, rx: -2.55, color: horseMane },
  ]);
  const horseTail = new THREE.Mesh(horseTailGeo, kingMat);
  horseTail.position.set(0, 1.06, -0.66);
  horseTail.castShadow = !isMobile;
  horseGroup.add(horseTail);

  // =========================================================================
  // 3. MICRO WORLD HP / RESPAWN BAR (4 tris, hidden at full HP!)
  // =========================================================================
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 2.15, 0);
  hpBarGroup.visible = false;
  const hpBgGeo = new THREE.PlaneGeometry(1.25, 0.16);
  const hpBgMat = new THREE.MeshBasicMaterial({ color: 0x0a0c10, side: THREE.DoubleSide, depthTest: false });
  const hpBgMesh = new THREE.Mesh(hpBgGeo, hpBgMat);
  hpBgMesh.renderOrder = 20;
  hpBarGroup.add(hpBgMesh);

  const hpFillGeo = new THREE.PlaneGeometry(1.17, 0.10);
  hpFillGeo.translate(0.585, 0, 0);
  const hpFillMat = new THREE.MeshBasicMaterial({ color: 0x22e58b, side: THREE.DoubleSide, depthTest: false });
  const hpFillMesh = new THREE.Mesh(hpFillGeo, hpFillMat);
  hpFillMesh.position.set(-0.585, 0, 0.01);
  hpFillMesh.renderOrder = 21;
  hpBarGroup.add(hpFillMesh);
  root.add(hpBarGroup);

  const dispose = () => {
    shadowGeo.dispose();
    shadowMat.dispose();
    legGeo.dispose();
    torsoGeo.dispose();
    capeUpperGeo.dispose();
    capeLowerGeo.dispose();
    swordGeo.dispose();
    shieldGeo.dispose();
    slashGeo.dispose();
    slashMat.dispose();
    horseBodyGeo.dispose();
    horseLegGeo.dispose();
    horseTailGeo.dispose();
    hpBgGeo.dispose();
    hpBgMat.dispose();
    hpFillGeo.dispose();
    hpFillMat.dispose();
    kingMat.dispose();
    capeMat.dispose();
  };

  return {
    root,
    mountRoot,
    bodyRoot,
    shadowMesh,
    leftLeg,
    rightLeg,
    torsoMesh,
    capeUpper,
    capeLower,
    swordPivot,
    shieldPivot,
    slashMesh,
    slashMat,
    horseGroup,
    horseLegs,
    horseTail,
    hpBarGroup,
    hpFillMesh,
    hpFillMat,
    kingMat,
    capeMat,
    dispose,
  };
}

// ---------------------------------------------------------------------------
// Friendly Barracks Blue Knights (~82 tris/knight — Blue Shield OR Champion Gold Shield!)
// ---------------------------------------------------------------------------
function buildKnightGeometry(isChampion = false) {
  const knightBlue = COLORS.archerBlue || 0x2278ff;
  const blueHi = 0x58b0ff;
  const blueDark = 0x1148b8;
  const navy = 0x18243e;
  const gold = COLORS.crownGold || 0xffd23f;
  const goldBright = 0xfff0a8;
  const crimsonPlume = 0xe8222b;
  const steel = 0xf0f6ff;

  return mergeColoredParts([
    // Boot & stance base (12 tris)
    { geo: new THREE.BoxGeometry(0.34, 0.14, 0.28), y: 0.07, color: navy },
    // Tapered blue armored knight body (5-seg open cylinder = 10 tris)
    { geo: new THREE.CylinderGeometry(0.22, 0.25, 0.62, 5, 1, true), y: 0.44, color: knightBlue },
    // Armored shoulder yoke (blue regular / gleaming gold Champion!) (12 tris)
    { geo: new THREE.BoxGeometry(0.54, 0.13, 0.24), y: 0.72, color: isChampion ? gold : knightBlue },
    // Faceted steel-blue knight helmet dome (8 tris)
    { geo: new THREE.OctahedronGeometry(0.21, 0), y: 0.92, color: blueHi },
    // Sweeping helmet plume crest (gold regular / crimson-gold Champion!) (8 tris)
    {
      geo: new THREE.ConeGeometry(0.08, 0.28, 4),
      y: 1.13,
      z: -0.08,
      rx: -0.58,
      color: isChampion ? crimsonPlume : gold,
    },
    // Sculpted kite shield (royal blue regular -> GLEAMING GOLD on champion_knights!) (12 + 8 = 20 tris)
    {
      geo: new THREE.BoxGeometry(0.075, 0.44, 0.34),
      x: 0.29,
      y: 0.50,
      z: 0.11,
      ry: 0.34,
      color: isChampion ? gold : blueDark,
    },
    {
      geo: new THREE.OctahedronGeometry(0.08, 0),
      x: 0.33,
      y: 0.50,
      z: 0.13,
      sx: 0.45,
      sy: 1.0,
      sz: 1.0,
      color: isChampion ? goldBright : gold,
    },
    // Gleaming steel sword (12 tris)
    { geo: new THREE.BoxGeometry(0.065, 0.66, 0.08), x: -0.29, y: 0.68, z: 0.18, rx: 0.42, color: steel },
  ]);
}

// ---------------------------------------------------------------------------
// Fallback Map Ground Height & Navigable Clamp (matches MAP contract 1:1)
// ---------------------------------------------------------------------------
function fallbackGroundY(x, z) {
  const { plateau, stairs, outpostLedge } = MAP;
  if (z <= plateau.maxZ) return plateau.y;
  if (z < stairs.maxZ && x >= stairs.minX - 0.5 && x <= stairs.maxX + 0.5) {
    const t = THREE.MathUtils.clamp((z - stairs.minZ) / (stairs.maxZ - stairs.minZ), 0, 1);
    return THREE.MathUtils.lerp(stairs.topY, stairs.bottomY, t);
  }
  if (
    Math.abs(x - outpostLedge.x) <= outpostLedge.width * 0.5 &&
    Math.abs(z - outpostLedge.z) <= outpostLedge.depth * 0.5
  ) {
    return outpostLedge.y;
  }
  return 0.0;
}

function fallbackClampPos(x, z) {
  const { plateau, stairs, valley, keep } = MAP;
  let cx = Number.isFinite(x) ? x : MAP.kingStart.x;
  let cz = Number.isFinite(z) ? z : MAP.kingStart.z;

  cz = THREE.MathUtils.clamp(cz, plateau.minZ + 0.8, valley.maxZ - 1.5);

  if (cz <= plateau.maxZ) {
    cx = THREE.MathUtils.clamp(cx, plateau.minX + 0.8, plateau.maxX - 0.8);
  } else if (cz < stairs.maxZ) {
    if (cx < stairs.minX + 0.4 || cx > stairs.maxX - 0.4) {
      if (cz < (stairs.minZ + stairs.maxZ) * 0.5) {
        cz = plateau.maxZ;
        cx = THREE.MathUtils.clamp(cx, plateau.minX + 0.8, plateau.maxX - 0.8);
      } else {
        cz = stairs.maxZ;
        cx = THREE.MathUtils.clamp(cx, valley.minX + 1.0, valley.maxX - 1.0);
      }
    }
  } else {
    cx = THREE.MathUtils.clamp(cx, valley.minX + 1.0, valley.maxX - 1.0);
  }

  const dx = cx - keep.x;
  const dz = cz - keep.z;
  const minDist = keep.radius + KING_CFG.radius;
  const distSq = dx * dx + dz * dz;
  if (distSq < minDist * minDist) {
    const dist = Math.sqrt(distSq) || 0.001;
    cx = keep.x + (dx / dist) * minDist;
    cz = keep.z + (dz / dist) * minDist;
  }

  return { x: cx, z: cz };
}

// ---------------------------------------------------------------------------
// Main Factory: createKing({ scene, state, events, map })
// ---------------------------------------------------------------------------
export function createKing({ scene, state, events, map, domElement, camera } = {}) {
  const isMobile = detectMobilePerf();

  const group = new THREE.Group();
  group.name = 'king-and-knights';
  if (scene) {
    scene.add(group);
  }

  const rig = buildKingAndHorseRig(isMobile);
  group.add(rig.root);

  // Single-draw-call InstancedMesh for up to 14 Barracks Knights (~82 tris/knight)
  // Swaps geometry cleanly to Golden Shields when champion_knights blessing is active!
  const knightRegularGeo = buildKnightGeometry(false);
  const knightChampionGeo = buildKnightGeometry(true);
  const knightMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
  });
  const knightsMesh = new THREE.InstancedMesh(knightRegularGeo, knightMat, MAX_KNIGHTS);
  knightsMesh.name = 'barracks-knights';
  knightsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  knightsMesh.frustumCulled = false;
  knightsMesh.castShadow = !isMobile;
  knightsMesh.receiveShadow = false;
  knightsMesh.count = 0;
  knightsMesh.visible = false;
  group.add(knightsMesh);

  // -------------------------------------------------------------------------
  // Runtime State (pre-allocated — zero per-frame heap churn)
  // -------------------------------------------------------------------------
  let kingX = MAP.kingStart.x;
  let kingZ = MAP.kingStart.z;
  let kingY = MAP.kingStart.y;
  let facingYaw = 0;
  let runPhase = 0;
  let moveSpeedNorm = 0;

  let kingHp = KING_CFG.maxHp;
  let kingMaxHp = KING_CFG.maxHp;
  let lastKnownStateHp = KING_CFG.maxHp;
  let skipNextKingHitEvent = false;
  let outOfCombatTimer = 0;
  let respawnTimer = 0;
  let hitFlashTimer = 0;

  let cleaveCd = 0;
  let boltCd = 0;
  let whirlwindCd = 0;
  let cleaveAnim = 0;
  let whirlwindAnim = 0;
  let boltAnim = 0;
  let cleaveCounter = 0;

  // Mounted Warhorse state
  let isMounted = false;
  let mountPopAnim = 0;
  let trampleCd = 0;
  let hoofSparkTimer = 0;
  let mountEventSeen = false;
  let championVisualActive = false;

  // Input state (1-finger virtual joystick + WASD/Arrows + external setMoveInput/setTargetPos)
  const keys = { up: false, down: false, left: false, right: false };
  const joy = {
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    dx: 0,
    dy: 0,
    dz: 0,
    normX: 0,
    normY: 0,
    strength: 0,
  };
  let extMoveActive = false;
  let extMoveX = 0;
  let extMoveZ = 0;
  let extScreenAligned = false;
  let targetPos = null;

  // Pre-allocated public position snapshot
  const posSnapshot = {
    x: kingX,
    y: kingY,
    z: kingZ,
    radius: KING_CFG.radius,
    alive: true,
    respawning: false,
    mounted: false,
    facingYaw: 0,
    takeDamage: null,
  };

  // Reusable scratch transforms & colors
  const dummyMat = new THREE.Matrix4();
  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyEuler = new THREE.Euler();
  const dummyScale = new THREE.Vector3();
  const camDirScratch = new THREE.Vector3();
  const normalKingColor = new THREE.Color(0xffffff);
  const hitKingColor = new THREE.Color(0xff7272);
  const respawnKingColor = new THREE.Color(0x88ccff);
  const hpGreen = new THREE.Color(0x22e58b);
  const hpGold = new THREE.Color(0xffd23f);
  const hpRed = new THREE.Color(0xff3b3b);
  const goldSlashColor = new THREE.Color(COLORS.crownGold || 0xffd23f);
  const frostSlashColor = new THREE.Color(0x5be8ff);

  // Reusable scratch arrays for Chain Lightning hops (zero GC!)
  const lightningPoints = [];
  const lightningHitIds = new Set();

  // -------------------------------------------------------------------------
  // Barracks Knights Pool (max 14 friendly blue/champion swordsmen)
  // -------------------------------------------------------------------------
  const barracksPad = PADS_BY_ID.pad_barracks || { x: 9.4, y: 2.0, z: -5.2 };
  const knightsPool = new Array(MAX_KNIGHTS);
  const aliveKnightsView = [];
  let knightSpawnTimer = 0;

  for (let i = 0; i < MAX_KNIGHTS; i++) {
    const slotCol = i % 7;
    const slotRow = Math.floor(i / 7);
    const rallyX = -2.4 + (slotCol / 6) * 4.8;
    const rallyZ = 0.75 + slotRow * 1.15;

    const k = {
      id: i,
      active: false,
      alive: false,
      x: barracksPad.x,
      y: barracksPad.y,
      z: barracksPad.z,
      hp: 85,
      maxHp: 85,
      radius: 0.48,
      yaw: 0,
      attackCd: 0,
      lungeAnim: 0,
      popAnim: 0,
      runPhase: i * 1.37,
      rallyX,
      rallyZ,
      respawnWait: 0,
      takeDamage(dmg) {
        if (!k.active || !Number.isFinite(dmg) || dmg <= 0) return;
        k.hp = Math.max(0, k.hp - dmg);
      },
    };
    knightsPool[i] = k;
  }

  function getBarracksTierStats(maxCount) {
    if (maxCount >= 14) return TOWER_TIERS.barracks[3];
    if (maxCount >= 10) return TOWER_TIERS.barracks[2];
    return TOWER_TIERS.barracks[1];
  }

  function resolveBlessingMods(passedMods) {
    const m = passedMods || state?.blessingMods || null;
    const list = Array.isArray(state?.activeBlessings) ? state.activeBlessings : [];

    let listLightning = 0;
    let mountedBlessing = Boolean(m?.mounted);
    let frostWhirlwind = Boolean(m?.frostWhirlwind);
    let championCount = 0;

    for (let i = 0; i < list.length; i++) {
      const id = list[i];
      if (id === 'chain_lightning') listLightning++;
      else if (id === 'warhorse') mountedBlessing = true;
      else if (id === 'frost_whirlwind') frostWhirlwind = true;
      else if (id === 'champion_knights') championCount++;
    }

    const lightningLevel = Math.max(
      Number.isFinite(m?.lightningLevel) ? m.lightningLevel : 0,
      listLightning
    );
    const lightningTargets = Math.max(
      Number.isFinite(m?.lightningTargets) ? m.lightningTargets : 0,
      lightningLevel > 0 ? 5 + (lightningLevel - 1) * 2 : 0
    );
    const frostDuration = Math.max(
      Number.isFinite(m?.frostWhirlwindDuration) && m.frostWhirlwindDuration > 0 ? m.frostWhirlwindDuration : 0,
      frostWhirlwind ? 2.5 : 0
    );
    const listHpMult = championCount > 0 ? 1 + 0.6 * championCount : 1.0;
    const listDmgMult = championCount > 0 ? 1 + 0.4 * championCount : 1.0;
    const knightHpMult = Math.max(Number.isFinite(m?.knightHpMult) ? m.knightHpMult : 1.0, listHpMult);
    const knightDmgMult = Math.max(Number.isFinite(m?.knightDmgMult) ? m.knightDmgMult : 1.0, listDmgMult);
    const hasChampion = Boolean(m?.championKnights) || championCount > 0 || knightHpMult > 1.05 || knightDmgMult > 1.05;

    return {
      lightningLevel,
      lightningTargets,
      mountedBlessing,
      frostWhirlwind,
      frostDuration,
      knightHpMult,
      knightDmgMult,
      hasChampion,
    };
  }

  function getKeepDamageMult() {
    const lv = state?.keepLevel || 1;
    let keepMult = 1.0;
    if (lv >= 3) keepMult = TOWER_TIERS.keep_upgrade[2]?.kingDamageMult || 1.75;
    else if (lv >= 2) keepMult = TOWER_TIERS.keep_upgrade[1]?.kingDamageMult || 1.35;
    const swordUpgrade =
      Number.isFinite(state?.swordDamageMult) && state.swordDamageMult > 0
        ? state.swordDamageMult
        : Number.isFinite(state?.swordMult) && state.swordMult > 0
          ? state.swordMult
          : Number.isFinite(state?.kingDamageMult) && state.kingDamageMult > 0
            ? state.kingDamageMult
            : 1.0;
    return keepMult * swordUpgrade;
  }

  function syncMaxHpWithArmor() {
    const armorMult =
      Number.isFinite(state?.kingArmorMult) && state.kingArmorMult > 0
        ? state.kingArmorMult
        : Number.isFinite(state?.kingHpMult) && state.kingHpMult > 0
          ? state.kingHpMult
          : 1.0;
    const desiredMax = Math.round(KING_CFG.maxHp * armorMult);
    if (desiredMax !== kingMaxHp) {
      const ratio = kingMaxHp > 0 ? kingHp / kingMaxHp : 1;
      kingMaxHp = desiredMax;
      if (respawnTimer <= 0) {
        kingHp = Math.min(kingMaxHp, Math.max(1, Math.round(kingMaxHp * ratio)));
      }
      if (state) {
        state.kingMaxHp = kingMaxHp;
        state.kingHp = kingHp;
      }
      lastKnownStateHp = kingHp;
    }
  }

  function sampleGroundY(x, z) {
    if (map && typeof map.getGroundY === 'function') {
      const y = map.getGroundY(x, z);
      if (Number.isFinite(y)) return y;
    }
    return fallbackGroundY(x, z);
  }

  function clampNavPos(x, z) {
    if (map && typeof map.clampKingPos === 'function') {
      const res = map.clampKingPos(x, z);
      if (res && Number.isFinite(res.x) && Number.isFinite(res.z)) {
        return res;
      }
    }
    return fallbackClampPos(x, z);
  }

  function getCameraBasisXZ() {
    if (camera && typeof camera.getWorldDirection === 'function') {
      camera.getWorldDirection(camDirScratch);
      const len = Math.hypot(camDirScratch.x, camDirScratch.z);
      if (len > 0.001) {
        const fx = camDirScratch.x / len;
        const fz = camDirScratch.z / len;
        return { fx, fz, rx: -fz, rz: fx };
      }
    }
    return {
      fx: DEFAULT_CAM_FWD_X,
      fz: DEFAULT_CAM_FWD_Z,
      rx: DEFAULT_CAM_RIGHT_X,
      rz: DEFAULT_CAM_RIGHT_Z,
    };
  }

  // -------------------------------------------------------------------------
  // Target Normalization & Chain Lightning Multi-Hop (up to 5 enemies!)
  // -------------------------------------------------------------------------
  function findNearestEnemyOrBoss(horde, fromX, fromZ, maxRange) {
    let best = null;
    let bestDistSq = maxRange * maxRange;

    if (horde && typeof horde.getNearestTarget === 'function') {
      const t = horde.getNearestTarget(fromX, fromZ, maxRange);
      if (t && Number.isFinite(t.x) && Number.isFinite(t.z)) {
        const dx = t.x - fromX;
        const dz = t.z - fromZ;
        const dSq = dx * dx + dz * dz;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          best = {
            x: t.x,
            y: Number.isFinite(t.y) ? t.y : sampleGroundY(t.x, t.z),
            z: t.z,
            idx: t.idx ?? t.index ?? -1,
            isBoss: Boolean(t.isBoss || t.type === 'boss'),
            dist: Math.sqrt(dSq),
          };
        }
      }
    }

    if (horde && typeof horde.getBoss === 'function') {
      const boss = horde.getBoss();
      if (boss && boss.active && (boss.hp === undefined || boss.hp > 0) && Number.isFinite(boss.x) && Number.isFinite(boss.z)) {
        const dx = boss.x - fromX;
        const dz = boss.z - fromZ;
        const bossRadius = Number.isFinite(boss.radius) ? boss.radius : 1.5;
        const edgeDist = Math.max(0, Math.hypot(dx, dz) - bossRadius * 0.65);
        if (edgeDist * edgeDist < bestDistSq) {
          bestDistSq = edgeDist * edgeDist;
          best = {
            x: boss.x,
            y: Number.isFinite(boss.y) ? boss.y : sampleGroundY(boss.x, boss.z),
            z: boss.z,
            idx: -1,
            isBoss: true,
            dist: edgeDist,
          };
        }
      }
    }

    return best;
  }

  function fireChainLightning(horde, combatFx, lightningLevel, dmgMult, maxTargets = 5) {
    if (!horde || lightningLevel <= 0) return 0;

    lightningPoints.length = 0;
    lightningHitIds.clear();

    const startY = kingY + (isMounted ? 1.85 : 1.08);
    lightningPoints.push({ x: kingX, y: startY, z: kingZ });

    const maxHops = Math.max(5, Math.min(9, maxTargets || 5));
    const hopDmg = Math.round((34 + 14 * Math.max(0, lightningLevel - 1)) * dmgMult);
    let curX = kingX;
    let curZ = kingZ;
    let hits = 0;

    // Sample up to 5 chaining hops across the red horde!
    const probeOffsets = [
      [0, 0],
      [2.1, 1.4],
      [-2.1, 1.4],
      [0.0, 2.7],
      [2.6, -0.6],
      [-2.6, -0.6],
      [0.0, -2.2],
    ];

    for (let hop = 0; hop < maxHops; hop++) {
      let chosen = null;
      const searchR = hop === 0 ? 7.4 : 5.4;

      for (let p = 0; p < probeOffsets.length; p++) {
        const px = curX + probeOffsets[p][0];
        const pz = curZ + probeOffsets[p][1];
        const cand = findNearestEnemyOrBoss(horde, px, pz, searchR);
        if (!cand) continue;
        const key = cand.isBoss ? 'boss' : cand.idx >= 0 ? `u_${cand.idx}` : `${Math.round(cand.x * 2)}_${Math.round(cand.z * 2)}`;
        if (lightningHitIds.has(key)) continue;
        lightningHitIds.add(key);
        chosen = cand;
        break;
      }

      if (!chosen) break;

      const ty = Number.isFinite(chosen.y) ? chosen.y : sampleGroundY(chosen.x, chosen.z) + 0.65;
      lightningPoints.push({ x: chosen.x, y: ty, z: chosen.z });

      if (chosen.isBoss && typeof horde.damageBoss === 'function') {
        horde.damageBoss(hopDmg, combatFx);
      } else if (chosen.idx >= 0 && typeof horde.damageUnit === 'function') {
        const dx = chosen.x - curX;
        const dz = chosen.z - curZ;
        const len = Math.hypot(dx, dz) || 1;
        horde.damageUnit(chosen.idx, hopDmg, (dx / len) * 2.5, (dz / len) * 2.5, combatFx);
      } else if (typeof horde.damageArea === 'function') {
        horde.damageArea(chosen.x, chosen.z, 1.35, hopDmg, 2.4, combatFx);
      }

      curX = chosen.x;
      curZ = chosen.z;
      hits++;
    }

    if (lightningPoints.length >= 2) {
      if (combatFx && typeof combatFx.spawnLightningChain === 'function') {
        // combat_fx.spawnLightningChain emits 'lightning:arc' itself — avoid double emit!
        combatFx.spawnLightningChain(lightningPoints, 0x5ce6ff);
      } else {
        events?.emit?.('lightning:arc', {
          x: kingX,
          y: startY,
          z: kingZ,
          hops: lightningPoints.length - 1,
          damage: hopDmg,
        });
      }
    }

    return hits;
  }

  // -------------------------------------------------------------------------
  // Mounted Warhorse Activation (Keep Lv2+ OR 'warhorse' Blessing!)
  // -------------------------------------------------------------------------
  function setMounted(enabled, emitEvent = false) {
    const next = Boolean(enabled);
    if (next === isMounted) return;
    isMounted = next;
    rig.horseGroup.visible = isMounted;
    posSnapshot.mounted = isMounted;

    if (isMounted) {
      mountPopAnim = 1.0;
      if (state) state.mounted = true;
      lastFxRef?.spawnBurst?.(kingX, kingY + 0.6, kingZ, COLORS.crownGold || 0xffd23f, isMobile ? 10 : 18);
      if (emitEvent && !mountEventSeen) {
        mountEventSeen = true;
        events?.emit?.('king:mount', { x: kingX, y: kingY, z: kingZ });
      }
    } else {
      mountPopAnim = 0;
      rig.horseGroup.scale.setScalar(1);
      if (state) state.mounted = false;
    }
  }

  function onKingMountEvent() {
    mountEventSeen = true;
    setMounted(true, false);
  }

  // -------------------------------------------------------------------------
  // Whirlwind 360° Special Attack (with Frost Whirlwind & Chain Lightning support!)
  // -------------------------------------------------------------------------
  function triggerWhirlwind(force = false, hordeRef = null, combatFxRef = null, blessingModsRef = null) {
    if (respawnTimer > 0) return false;
    if (!force && whirlwindCd > 0) return false;
    if (!force && state && state.phase && state.phase !== 'playing') return false;

    whirlwindCd = KING_CFG.whirlwindCooldown;
    if (state) state.whirlwindCd = whirlwindCd;
    whirlwindAnim = 0.48;
    cleaveAnim = 0;

    const mods = resolveBlessingMods(blessingModsRef);
    const dmgMult = getKeepDamageMult();
    const dmg = Math.round(KING_CFG.whirlwindDamage * dmgMult);
    const radius = KING_CFG.whirlwindRadius;
    const knock = KING_CFG.whirlwindKnockback;

    const activeHorde = hordeRef || lastHordeRef;
    const activeFx = combatFxRef || lastFxRef;

    if (activeHorde && typeof activeHorde.damageArea === 'function') {
      activeHorde.damageArea(kingX, kingZ, radius, dmg, knock, activeFx);
    }

    if (mods.frostWhirlwind) {
      const slowDur = mods.frostDuration || 2.5;
      activeHorde?.applySlow?.(kingX, kingZ, radius * 1.1, 0.45, slowDur);
      activeFx?.spawnSlashRing?.(kingX, kingY + 0.55, kingZ, radius * 1.05, 0x5be8ff);
      events?.emit?.('frost:hit', { x: kingX, y: kingY, z: kingZ, radius, duration: slowDur, source: 'whirlwind' });
    }

    if (mods.lightningLevel > 0 && activeHorde) {
      fireChainLightning(activeHorde, activeFx, mods.lightningLevel, dmgMult, mods.lightningTargets || 5);
    }

    activeFx?.spawnSlashRing?.(kingX, kingY + 0.65, kingZ, radius, COLORS.crownGold || 0xffd23f);
    activeFx?.spawnBurst?.(
      kingX,
      kingY + 0.72,
      kingZ,
      mods.frostWhirlwind ? 0x5be8ff : (COLORS.crownGold || 0xffd23f),
      isMobile ? 10 : 18
    );
    events?.emit?.('king:whirlwind', {
      x: kingX,
      y: kingY,
      z: kingZ,
      radius,
      damage: dmg,
      frost: mods.frostWhirlwind,
      lightningLevel: mods.lightningLevel,
      blessingsApplied: true,
    });
    return true;
  }

  let lastHordeRef = null;
  let lastFxRef = null;

  // -------------------------------------------------------------------------
  // Damage & Keep Retreat-Respawn Handling (zero double-damage with horde.js)
  // -------------------------------------------------------------------------
  function applyKingDamage(dmg) {
    if (respawnTimer > 0 || !Number.isFinite(dmg) || dmg <= 0) return;
    kingHp = Math.max(0, kingHp - dmg);
    outOfCombatTimer = 0;
    hitFlashTimer = 0.16;
    skipNextKingHitEvent = true;
    if (state) {
      state.kingHp = kingHp;
    }
    lastKnownStateHp = kingHp;

    if (kingHp <= 0) {
      startRetreatRespawn();
    }
  }

  function startRetreatRespawn() {
    respawnTimer = KING_CFG.respawnSec;
    kingHp = 0;
    whirlwindAnim = 0;
    cleaveAnim = 0;
    if (state) {
      state.kingHp = 0;
      state.kingRespawnTimer = respawnTimer;
    }
    lastKnownStateHp = 0;
    lastFxRef?.spawnBurst?.(kingX, kingY + 0.8, kingZ, COLORS.kingBlue || 0x1d6ff2, isMobile ? 8 : 14);
  }

  function onKingHit(payload) {
    if (skipNextKingHitEvent) {
      skipNextKingHitEvent = false;
      return;
    }
    if (respawnTimer > 0) return;
    hitFlashTimer = 0.16;
    outOfCombatTimer = 0;
    const dmg = payload?.damage ?? payload?.amount ?? 0;
    if (state && Number.isFinite(state.kingHp) && state.kingHp < lastKnownStateHp) {
      kingHp = Math.max(0, state.kingHp);
      lastKnownStateHp = kingHp;
      if (kingHp <= 0) startRetreatRespawn();
    } else if (payload && Number.isFinite(payload.hp)) {
      kingHp = Math.max(0, payload.hp);
      if (state) state.kingHp = kingHp;
      lastKnownStateHp = kingHp;
      if (kingHp <= 0) startRetreatRespawn();
    } else if (dmg > 0 && !payload?.alreadyApplied) {
      applyKingDamage(dmg);
      skipNextKingHitEvent = false;
    }
  }

  function onExternalWhirlwind(payload) {
    if (!payload || !payload.fromSkills || respawnTimer > 0) return;
    whirlwindAnim = 0.48;
    cleaveAnim = 0;
    whirlwindCd = KING_CFG.whirlwindCooldown;
    if (state) state.whirlwindCd = whirlwindCd;
  }

  posSnapshot.takeDamage = applyKingDamage;

  const unsubKingHit = events?.on?.('king:hit', onKingHit);
  const unsubKingMount = events?.on?.('king:mount', onKingMountEvent);
  const unsubKingWhirlwind = events?.on?.('king:whirlwind', onExternalWhirlwind);

  // -------------------------------------------------------------------------
  // 1-Finger Virtual Joystick (Canvas) + WASD / Arrow / Space / E Input
  // -------------------------------------------------------------------------
  const hasDom = typeof window !== 'undefined' && typeof document !== 'undefined';
  const inputTargetEl = hasDom ? (domElement || document.getElementById('game-container') || null) : null;

  function isInteractiveTarget(el) {
    if (!el || typeof el.closest !== 'function') return false;
    return Boolean(
      el.closest('button, a, input, select, textarea, .modal, .screen-menu, .screen-pause, .screen-result, .hud-btn, #btn-whirlwind, #btn-rally, #btn-meteor, #modal-blessings')
    );
  }

  function clearJoystick() {
    joy.active = false;
    joy.pointerId = null;
    joy.dx = 0;
    joy.dy = 0;
    joy.dz = 0;
    joy.normX = 0;
    joy.normY = 0;
    joy.strength = 0;
  }

  function onPointerDown(e) {
    if (state && state.phase !== 'playing') return;
    if (e.button !== undefined && e.button !== 0) return;
    if (isInteractiveTarget(e.target)) return;
    if (joy.active && joy.pointerId !== e.pointerId) return;

    joy.active = true;
    joy.pointerId = e.pointerId ?? 'mouse';
    joy.originX = e.clientX;
    joy.originY = e.clientY;
    joy.currentX = e.clientX;
    joy.currentY = e.clientY;
    joy.dx = 0;
    joy.dy = 0;
    joy.dz = 0;
    joy.normX = 0;
    joy.normY = 0;
    joy.strength = 0;

    targetPos = null;
    extMoveActive = false;
  }

  function onPointerMove(e) {
    if (!joy.active) return;
    if (joy.pointerId !== (e.pointerId ?? 'mouse')) return;

    const rawDx = e.clientX - joy.originX;
    const rawDy = e.clientY - joy.originY;
    const dist = Math.hypot(rawDx, rawDy);

    const clampedDist = Math.min(dist, JOYSTICK_MAX_RADIUS);
    const angle = dist > 0.001 ? Math.atan2(rawDy, rawDx) : 0;

    joy.currentX = joy.originX + Math.cos(angle) * clampedDist;
    joy.currentY = joy.originY + Math.sin(angle) * clampedDist;

    if (dist <= JOYSTICK_DEADZONE) {
      joy.dx = 0;
      joy.dy = 0;
      joy.dz = 0;
      joy.normX = 0;
      joy.normY = 0;
      joy.strength = 0;
    } else {
      const mag = Math.min(1, (dist - JOYSTICK_DEADZONE) / (JOYSTICK_MAX_RADIUS - JOYSTICK_DEADZONE));
      joy.normX = Math.cos(angle) * mag;
      joy.normY = Math.sin(angle) * mag;
      joy.dx = joy.normX;
      joy.dy = joy.normY;
      joy.dz = joy.normY;
      joy.strength = mag;
    }
  }

  function onPointerUp(e) {
    if (!joy.active) return;
    if (e.pointerId !== undefined && joy.pointerId !== e.pointerId) return;
    clearJoystick();
  }

  function onKeyDown(e) {
    const code = e.code || e.key;
    if (code === 'KeyW' || code === 'ArrowUp' || code === 'w' || code === 'W') {
      keys.up = true;
      targetPos = null;
    } else if (code === 'KeyS' || code === 'ArrowDown' || code === 's' || code === 'S') {
      keys.down = true;
      targetPos = null;
    } else if (code === 'KeyA' || code === 'ArrowLeft' || code === 'a' || code === 'A') {
      keys.left = true;
      targetPos = null;
    } else if (code === 'KeyD' || code === 'ArrowRight' || code === 'd' || code === 'D') {
      keys.right = true;
      targetPos = null;
    } else if (code === 'Space' || code === 'KeyE' || code === ' ') {
      if (state && state.phase === 'playing') {
        if (code === 'Space' && typeof e.preventDefault === 'function') e.preventDefault();
        triggerWhirlwind(false);
      }
    }
  }

  function onKeyUp(e) {
    const code = e.code || e.key;
    if (code === 'KeyW' || code === 'ArrowUp' || code === 'w' || code === 'W') keys.up = false;
    else if (code === 'KeyS' || code === 'ArrowDown' || code === 's' || code === 'S') keys.down = false;
    else if (code === 'KeyA' || code === 'ArrowLeft' || code === 'a' || code === 'A') keys.left = false;
    else if (code === 'KeyD' || code === 'ArrowRight' || code === 'd' || code === 'D') keys.right = false;
  }

  function onBlur() {
    keys.up = keys.down = keys.left = keys.right = false;
    clearJoystick();
  }

  if (hasDom) {
    if (inputTargetEl) {
      inputTargetEl.addEventListener('pointerdown', onPointerDown, { passive: true });
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
  }

  // -------------------------------------------------------------------------
  // Update Friendly Barracks Knights (Blue Shield -> Golden Shield Champions!)
  // -------------------------------------------------------------------------
  function updateKnights(dt, horde, combatFx, rawBarracksCount, mods) {
    const targetMax = Math.max(0, Math.min(MAX_KNIGHTS, Math.floor(Number(rawBarracksCount) || 0)));
    const tierStats = getBarracksTierStats(targetMax);
    const hpMult = mods.knightHpMult || 1.0;
    const dmgMult = mods.knightDmgMult || 1.0;

    // Swap knight shield geometry cleanly to Golden Shields on champion_knights blessing (0 extra DC!)
    if (mods.hasChampion !== championVisualActive) {
      championVisualActive = mods.hasChampion;
      knightsMesh.geometry = championVisualActive ? knightChampionGeo : knightRegularGeo;
    }

    const scaledMaxHp = Math.round((tierStats.knightHp || 85) * hpMult);
    const scaledDamage = Math.round((tierStats.knightDamage || 18) * dmgMult);

    let aliveCount = 0;
    for (let i = 0; i < MAX_KNIGHTS; i++) {
      const k = knightsPool[i];
      if (k.active) {
        if (k.hp <= 0) {
          k.active = false;
          k.alive = false;
          k.respawnWait = tierStats.respawnSec || 4.5;
          combatFx?.spawnBurst?.(
            k.x,
            k.y + 0.5,
            k.z,
            championVisualActive ? (COLORS.crownGold || 0xffd23f) : (COLORS.archerBlue || 0x2278ff),
            isMobile ? 4 : 7
          );
        } else {
          aliveCount++;
        }
      } else if (k.respawnWait > 0) {
        k.respawnWait = Math.max(0, k.respawnWait - dt);
      }
    }

    // Spawn new knights from Barracks up to targetMax
    if (knightSpawnTimer > 0) knightSpawnTimer = Math.max(0, knightSpawnTimer - dt);
    if (aliveCount < targetMax && knightSpawnTimer <= 0) {
      for (let i = 0; i < targetMax; i++) {
        const k = knightsPool[i];
        if (!k.active && k.respawnWait <= 0) {
          k.active = true;
          k.alive = true;
          k.maxHp = scaledMaxHp;
          k.hp = scaledMaxHp;
          k.x = barracksPad.x + (Math.random() - 0.5) * 1.4;
          k.z = barracksPad.z + 1.2 + (Math.random() - 0.5) * 0.8;
          k.y = sampleGroundY(k.x, k.z);
          k.yaw = 0;
          k.attackCd = 0.2;
          k.lungeAnim = 0;
          k.popAnim = 1.0;
          knightSpawnTimer = 0.75;
          aliveCount++;
          break;
        }
      }
    }

    aliveKnightsView.length = 0;
    let instanceIdx = 0;

    for (let i = 0; i < MAX_KNIGHTS; i++) {
      const k = knightsPool[i];
      if (!k.active) continue;

      if (k.attackCd > 0) k.attackCd = Math.max(0, k.attackCd - dt);
      if (k.lungeAnim > 0) k.lungeAnim = Math.max(0, k.lungeAnim - dt * 5.0);
      if (k.popAnim > 0) k.popAnim = Math.max(0, k.popAnim - dt * 3.4);

      if (scaledMaxHp > k.maxHp) {
        const diff = scaledMaxHp - k.maxHp;
        k.maxHp = scaledMaxHp;
        k.hp += diff;
      }

      const target = findNearestEnemyOrBoss(horde, k.x, k.z, 8.2);
      let goalX = k.rallyX;
      let goalZ = k.rallyZ;
      let attacking = false;

      if (target && target.z <= 11.5) {
        goalX = target.x;
        goalZ = target.z;
        if (target.dist <= 1.45) {
          attacking = true;
          const adx = target.x - k.x;
          const adz = target.z - k.z;
          if (adx * adx + adz * adz > 0.001) {
            k.yaw = Math.atan2(adx, adz);
          }
          if (k.attackCd <= 0) {
            const rallyActive = (state?.rallyTimer || 0) > 0;
            k.attackCd = rallyActive ? 0.54 : 0.72;
            k.lungeAnim = 1.0;
            const len = Math.hypot(adx, adz) || 1;
            if (target.isBoss && typeof horde?.damageBoss === 'function') {
              horde.damageBoss(scaledDamage, combatFx);
            } else if (target.idx >= 0 && typeof horde?.damageUnit === 'function') {
              horde.damageUnit(target.idx, scaledDamage, (adx / len) * 2.4, (adz / len) * 2.4, combatFx);
            } else if (typeof horde?.damageArea === 'function') {
              horde.damageArea(target.x, target.z, 1.3, scaledDamage, 2.2, combatFx);
            }
          }
        }
      }

      let moving = false;
      if (!attacking) {
        const dx = goalX - k.x;
        const dz = goalZ - k.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          moving = true;
          const rallyBoost = (state?.rallyTimer || 0) > 0 ? 1.22 : 1.0;
          const step = Math.min(dist, 6.2 * rallyBoost * dt);
          const nx = k.x + (dx / dist) * step;
          const nz = k.z + (dz / dist) * step;
          const clamped = clampNavPos(nx, nz);
          k.x = clamped.x;
          k.z = clamped.z;
          k.yaw = Math.atan2(dx, dz);
        } else {
          k.yaw = 0;
        }
      }

      // Peer separation so blue/champion shield wall holds cleanly
      for (let j = 0; j < aliveKnightsView.length; j++) {
        const other = aliveKnightsView[j];
        const sx = k.x - other.x;
        const sz = k.z - other.z;
        const d2 = sx * sx + sz * sz;
        if (d2 > 0.0001 && d2 < 0.78 * 0.78) {
          const d = Math.sqrt(d2);
          const push = (0.78 - d) * 0.35;
          k.x += (sx / d) * push;
          k.z += (sz / d) * push;
        }
      }

      k.y = sampleGroundY(k.x, k.z);
      if (moving) k.runPhase += dt * 13.5;

      const hop = moving ? Math.abs(Math.sin(k.runPhase)) * 0.14 : 0;
      const popScale = k.popAnim > 0 ? 1 + Math.sin(k.popAnim * Math.PI) * 0.35 - k.popAnim * 0.5 : 1.0;
      const champScale = championVisualActive ? 1.08 : 1.0;
      const lungePitch = Math.sin(k.lungeAnim * Math.PI) * 0.38;

      dummyPos.set(k.x, k.y + hop, k.z);
      dummyEuler.set(lungePitch, k.yaw, moving ? Math.sin(k.runPhase) * 0.09 : 0);
      dummyQuat.setFromEuler(dummyEuler);
      dummyScale.setScalar(Math.max(0.1, popScale * champScale));
      dummyMat.compose(dummyPos, dummyQuat, dummyScale);
      knightsMesh.setMatrixAt(instanceIdx, dummyMat);

      aliveKnightsView.push(k);
      instanceIdx++;
    }

    knightsMesh.count = instanceIdx;
    knightsMesh.visible = instanceIdx > 0;
    if (instanceIdx > 0) {
      knightsMesh.instanceMatrix.needsUpdate = true;
    }
  }

  // -------------------------------------------------------------------------
  // Per-frame update(dt, horde, combatFx, barracksCount, blessingMods?)
  // -------------------------------------------------------------------------
  function update(rawDt, horde, combatFx, barracksCount = 0, blessingMods = null) {
    const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.05) : 0.016;
    lastHordeRef = horde || lastHordeRef;
    lastFxRef = combatFx || lastFxRef;
    skipNextKingHitEvent = false;

    const phase = state?.phase || 'playing';
    const isPaused = phase === 'paused';
    const mods = resolveBlessingMods(blessingMods);

    // Sync armor upgrade max HP & Warhorse mount state (Keep Lv2+ OR 'warhorse' blessing!)
    syncMaxHpWithArmor();
    const shouldMount = Boolean(state?.mounted) || mods.mountedBlessing || (state?.keepLevel || 1) >= 2;
    if (shouldMount && !isMounted) {
      setMounted(true, phase === 'playing');
    } else if (!shouldMount && isMounted) {
      setMounted(false, false);
    }

    // Sync external HP changes
    if (state && Number.isFinite(state.kingHp) && respawnTimer <= 0) {
      if (state.kingHp < lastKnownStateHp) {
        kingHp = Math.max(0, state.kingHp);
        hitFlashTimer = 0.16;
        outOfCombatTimer = 0;
        lastKnownStateHp = kingHp;
        if (kingHp <= 0) {
          startRetreatRespawn();
        }
      } else if (state.kingHp > lastKnownStateHp) {
        kingMaxHp = Number.isFinite(state.kingMaxHp) ? state.kingMaxHp : kingMaxHp;
        kingHp = Math.min(kingMaxHp, state.kingHp);
        lastKnownStateHp = kingHp;
      }
    }

    if (isPaused) return;

    // Cooldowns & animation timers
    if (cleaveCd > 0) cleaveCd = Math.max(0, cleaveCd - dt);
    if (boltCd > 0) boltCd = Math.max(0, boltCd - dt);
    if (whirlwindCd > 0) whirlwindCd = Math.max(0, whirlwindCd - dt);
    if (trampleCd > 0) trampleCd = Math.max(0, trampleCd - dt);
    if (hoofSparkTimer > 0) hoofSparkTimer = Math.max(0, hoofSparkTimer - dt);
    if (cleaveAnim > 0) cleaveAnim = Math.max(0, cleaveAnim - dt * 3.8);
    if (whirlwindAnim > 0) whirlwindAnim = Math.max(0, whirlwindAnim - dt);
    if (boltAnim > 0) boltAnim = Math.max(0, boltAnim - dt * 5.0);
    if (hitFlashTimer > 0) hitFlashTimer = Math.max(0, hitFlashTimer - dt);
    if (mountPopAnim > 0) mountPopAnim = Math.max(0, mountPopAnim - dt * 2.8);

    if (state) {
      state.whirlwindCd = whirlwindCd;
      state.whirlwindMaxCd = KING_CFG.whirlwindCooldown;
    }

    // --- Retreat & 3.5s Respawn at Keep ---
    if (respawnTimer > 0) {
      respawnTimer = Math.max(0, respawnTimer - dt);
      const keepRallyX = MAP.keep.x + 2.4;
      const keepRallyZ = MAP.keep.z + 2.8;
      const rdx = keepRallyX - kingX;
      const rdz = keepRallyZ - kingZ;
      const rDist = Math.hypot(rdx, rdz);
      if (rDist > 0.25) {
        const step = Math.min(rDist, 12.5 * dt);
        kingX += (rdx / rDist) * step;
        kingZ += (rdz / rDist) * step;
        facingYaw = Math.atan2(rdx, rdz);
        runPhase += dt * 16;
        moveSpeedNorm = 1;
      } else {
        moveSpeedNorm = 0;
      }
      kingY = sampleGroundY(kingX, kingZ);

      const recoveryFrac = 1 - respawnTimer / KING_CFG.respawnSec;
      kingHp = Math.round(kingMaxHp * recoveryFrac);
      if (respawnTimer <= 0) {
        kingHp = kingMaxHp;
        combatFx?.spawnBurst?.(kingX, kingY + 0.9, kingZ, COLORS.crownGold || 0xffd23f, isMobile ? 8 : 14);
      }

      if (state) {
        state.kingHp = kingHp;
        state.kingX = kingX;
        state.kingZ = kingZ;
        state.kingRespawnTimer = respawnTimer;
      }
      lastKnownStateHp = kingHp;
    } else if (phase === 'playing') {
      outOfCombatTimer += dt;
      if (outOfCombatTimer >= 2.5 && kingHp < kingMaxHp) {
        kingHp = Math.min(kingMaxHp, kingHp + KING_CFG.regenPerSec * dt);
        if (state) state.kingHp = kingHp;
        lastKnownStateHp = kingHp;
      }

      // --- Combine Movement Input (Joystick / WASD / setMoveInput / setTargetPos) ---
      let moveX = 0;
      let moveZ = 0;

      const keyScreenX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const keyScreenY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);

      if (joy.active && joy.strength > 0) {
        const b = getCameraBasisXZ();
        moveX = b.rx * joy.normX - b.fx * joy.normY;
        moveZ = b.rz * joy.normX - b.fz * joy.normY;
      } else if (keyScreenX !== 0 || keyScreenY !== 0) {
        const b = getCameraBasisXZ();
        const kLen = Math.hypot(keyScreenX, keyScreenY) || 1;
        const nx = keyScreenX / kLen;
        const ny = keyScreenY / kLen;
        moveX = b.rx * nx - b.fx * ny;
        moveZ = b.rz * nx - b.fz * ny;
      } else if (extMoveActive) {
        if (extScreenAligned) {
          const b = getCameraBasisXZ();
          moveX = b.rx * extMoveX - b.fx * extMoveZ;
          moveZ = b.rz * extMoveX - b.fz * extMoveZ;
        } else {
          moveX = extMoveX;
          moveZ = extMoveZ;
        }
      } else if (targetPos) {
        const tdx = targetPos.x - kingX;
        const tdz = targetPos.z - kingZ;
        const tDist = Math.hypot(tdx, tdz);
        if (tDist <= 0.32) {
          targetPos = null;
        } else {
          moveX = tdx / tDist;
          moveZ = tdz / tDist;
        }
      }

      const mag = Math.hypot(moveX, moveZ);
      if (mag > 1) {
        moveX /= mag;
        moveZ /= mag;
      }
      moveSpeedNorm = Math.min(1, mag);

      if (moveSpeedNorm > 0.01) {
        const mountSpeedMult = isMounted ? WARHORSE_SPEED_MULT : 1.0;
        const speed = KING_CFG.speed * mountSpeedMult * (whirlwindAnim > 0 ? 1.15 : 1.0);
        const nextPos = clampNavPos(kingX + moveX * speed * dt, kingZ + moveZ * speed * dt);
        kingX = nextPos.x;
        kingZ = nextPos.z;
        runPhase += dt * ((isMounted ? 13.5 : 11.5) + moveSpeedNorm * 5.8);

        const targetYaw = Math.atan2(moveX, moveZ);
        let diff = targetYaw - facingYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        facingYaw += diff * (1 - Math.exp(-16 * dt));
      }

      kingY = sampleGroundY(kingX, kingZ);

      if (state) {
        state.kingX = kingX;
        state.kingZ = kingZ;
        state.kingRespawnTimer = 0;
      }

      const dmgMult = getKeepDamageMult();

      // --- Mounted Warhorse Trample Charge & Golden Hoof Sparks! ---
      if (isMounted && moveSpeedNorm > 0.35) {
        if (hoofSparkTimer <= 0) {
          hoofSparkTimer = 0.28;
          const backX = kingX - Math.sin(facingYaw) * 0.55;
          const backZ = kingZ - Math.cos(facingYaw) * 0.55;
          combatFx?.spawnBurst?.(backX, kingY + 0.14, backZ, COLORS.crownGold || 0xffd23f, isMobile ? 2 : 3, 3.2);
        }

        if (trampleCd <= 0 && horde && typeof horde.damageArea === 'function') {
          const frontX = kingX + Math.sin(facingYaw) * 0.72;
          const frontZ = kingZ + Math.cos(facingYaw) * 0.72;
          const tramplable = findNearestEnemyOrBoss(horde, frontX, frontZ, 1.95);
          if (tramplable) {
            trampleCd = 0.24;
            const trampleDmg = Math.round(32 * dmgMult);
            horde.damageArea(frontX, frontZ, 1.95, trampleDmg, 7.2, combatFx);
            combatFx?.spawnBurst?.(frontX, kingY + 0.25, frontZ, COLORS.crownGold || 0xffd23f, isMobile ? 5 : 8, 5.2);
          }
        }
      }

      // --- King Auto-Combat (Melee Golden Cleave + Chain Lightning, Royal Bolt, Whirlwind) ---
      const nearestMelee = findNearestEnemyOrBoss(horde, kingX, kingZ, KING_CFG.cleaveRange);

      if (nearestMelee) {
        if (moveSpeedNorm < 0.25 && whirlwindAnim <= 0) {
          const tYaw = Math.atan2(nearestMelee.x - kingX, nearestMelee.z - kingZ);
          let diff = tYaw - facingYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          facingYaw += diff * (1 - Math.exp(-14 * dt));
        }

        if (whirlwindCd <= 0) {
          triggerWhirlwind(false, horde, combatFx, mods);
        } else if (cleaveCd <= 0 && whirlwindAnim <= 0) {
          const keepLv = state?.keepLevel || 1;
          const rallyRate = (state?.rallyTimer || 0) > 0 ? 0.78 : 1.0;
          cleaveCd = KING_CFG.cleaveCooldown * (keepLv >= 3 ? 0.82 : keepLv >= 2 ? 0.90 : 1.0) * rallyRate;
          cleaveAnim = 1.0;
          cleaveCounter++;

          const dirX = Math.sin(facingYaw);
          const dirZ = Math.cos(facingYaw);
          const cleaveDmg = Math.round(KING_CFG.cleaveDamage * dmgMult);
          const hitX = kingX + dirX * 0.65;
          const hitZ = kingZ + dirZ * 0.65;

          if (horde && typeof horde.damageArea === 'function') {
            horde.damageArea(hitX, hitZ, KING_CFG.cleaveRange, cleaveDmg, KING_CFG.cleaveKnockback, combatFx);
          }

          combatFx?.spawnSlashRing?.(kingX, kingY + 0.62, kingZ, KING_CFG.cleaveRange, COLORS.crownGold || 0xffd23f);
          events?.emit?.('king:cleave', { x: kingX, y: kingY, z: kingZ, damage: cleaveDmg });

          // Chain Lightning Blessing: every 2nd cleave unleashes lightning arc across up to 5+ enemies!
          if (mods.lightningLevel > 0 && cleaveCounter % 2 === 0) {
            fireChainLightning(horde, combatFx, mods.lightningLevel, dmgMult, mods.lightningTargets || 5);
          }
        }
      } else if (boltCd <= 0 && whirlwindAnim <= 0) {
        const nearestRanged = findNearestEnemyOrBoss(horde, kingX, kingZ, KING_CFG.boltRange);
        if (nearestRanged && nearestRanged.dist > KING_CFG.cleaveRange * 0.85) {
          boltCd = KING_CFG.boltCooldown;
          boltAnim = 1.0;
          const boltDmg = Math.round(KING_CFG.boltDamage * dmgMult);
          const fromY = kingY + (isMounted ? 1.85 : 1.15);
          const toY = nearestRanged.y + 0.65;

          if (combatFx && typeof combatFx.spawnArrow === 'function') {
            combatFx.spawnArrow({
              fromX: kingX,
              fromY,
              fromZ: kingZ,
              x: kingX,
              y: fromY,
              z: kingZ,
              tx: nearestRanged.x,
              ty: toY,
              tz: nearestRanged.z,
              toX: nearestRanged.x,
              toY,
              toZ: nearestRanged.z,
              targetX: nearestRanged.x,
              targetY: toY,
              targetZ: nearestRanged.z,
              targetIdx: nearestRanged.idx,
              isBoss: nearestRanged.isBoss,
              damage: boltDmg,
              speed: KING_CFG.boltSpeed,
              arc: 0.9,
              color: COLORS.crownGold || 0xffd23f,
              source: 'king',
            });
          } else {
            events?.emit?.('arrow:fire', { source: 'king', x: kingX, z: kingZ });
          }
        }
      }
    } else {
      // Menu / Victory gentle royal idle breathing
      runPhase += dt * 3.2;
      moveSpeedNorm = 0;
      kingY = sampleGroundY(kingX, kingZ);
    }

    // --- Animate 3D King & White Armored Warhorse ---
    const isMoving = moveSpeedNorm > 0.05;
    const stride = isMoving ? Math.sin(runPhase) * 0.72 * moveSpeedNorm : 0;
    const spinOffset = whirlwindAnim > 0 ? (1 - whirlwindAnim / 0.48) * Math.PI * 4 : 0;

    rig.root.position.set(kingX, kingY, kingZ);
    rig.mountRoot.rotation.y = facingYaw + (isMounted ? 0 : spinOffset);

    if (isMounted) {
      // Bouncy Warhorse Gallop Animation!
      const gallop = isMoving ? Math.sin(runPhase) * moveSpeedNorm : Math.sin(runPhase * 0.5) * 0.08;
      const gallopBounce = isMoving ? Math.abs(Math.sin(runPhase)) * 0.16 * moveSpeedNorm : Math.sin(runPhase) * 0.02;
      const popS = mountPopAnim > 0 ? 1 + Math.sin(mountPopAnim * Math.PI) * 0.28 - mountPopAnim * 0.45 : 1.0;

      rig.horseGroup.visible = true;
      rig.horseGroup.scale.setScalar(Math.max(0.1, popS));
      rig.horseGroup.position.y = gallopBounce;
      rig.horseGroup.rotation.x = isMoving ? Math.cos(runPhase) * 0.09 * moveSpeedNorm : 0;

      // Paired front/hind galloping legs
      const frontSwing = isMoving ? Math.sin(runPhase) * 0.68 * moveSpeedNorm : 0;
      const hindSwing = isMoving ? -Math.sin(runPhase + 0.55) * 0.68 * moveSpeedNorm : 0;
      rig.horseLegs[0].rotation.x = frontSwing;
      rig.horseLegs[1].rotation.x = frontSwing * 0.85 + (isMoving ? 0.14 : 0);
      rig.horseLegs[2].rotation.x = hindSwing;
      rig.horseLegs[3].rotation.x = hindSwing * 0.85 - (isMoving ? 0.14 : 0);

      rig.horseTail.rotation.x = isMoving ? -0.35 + Math.sin(runPhase * 1.6) * 0.22 : Math.sin(runPhase) * 0.08;

      // Seat Hero King proudly in the saddle (spins cleanly on Whirlwind!)
      rig.bodyRoot.position.y = 0.84 + gallopBounce * 1.1;
      rig.bodyRoot.rotation.y = spinOffset;
      rig.leftLeg.position.set(0.35, 0.54, 0.04);
      rig.leftLeg.rotation.set(-0.34, 0, -0.34);
      rig.rightLeg.position.set(-0.35, 0.54, 0.04);
      rig.rightLeg.rotation.set(-0.34, 0, 0.34);

      // Oval warhorse contact shadow
      rig.shadowMesh.scale.set(1.18, 1, 1.56);
    } else {
      rig.horseGroup.visible = false;
      const bob = isMoving ? Math.abs(Math.sin(runPhase)) * 0.12 * moveSpeedNorm : Math.sin(runPhase) * 0.025;
      rig.bodyRoot.position.y = bob;
      rig.bodyRoot.rotation.y = 0;

      rig.leftLeg.position.set(0.17, 0.54, 0);
      rig.leftLeg.rotation.set(stride, 0, 0);
      rig.rightLeg.position.set(-0.17, 0.54, 0);
      rig.rightLeg.rotation.set(-stride, 0, 0);

      rig.shadowMesh.scale.set(1, 1, 1);
    }

    // Multi-segment royal cape ripples smoothly with speed & gallop!
    const capeBase = isMounted ? 0.44 : 0.24;
    const capeWave = Math.sin(runPhase * 1.45) * (0.07 + moveSpeedNorm * 0.10);
    rig.capeUpper.rotation.x = whirlwindAnim > 0 ? 0.92 : capeBase + moveSpeedNorm * 0.38 + capeWave;
    rig.capeLower.rotation.x =
      whirlwindAnim > 0 ? 0.42 : 0.12 + moveSpeedNorm * 0.26 + Math.sin(runPhase * 1.45 - 0.9) * (0.08 + moveSpeedNorm * 0.12);

    // Dramatic broadsword swing on Cleave / horizontal hold on Whirlwind / forward aim on Bolt
    if (whirlwindAnim > 0) {
      rig.swordPivot.rotation.set(0.05, 1.35, -1.25);
      rig.shieldPivot.rotation.set(0.15, -0.45, 0.35);
      rig.slashMesh.visible = true;
      rig.slashMesh.scale.setScalar(1.58);
      rig.slashMesh.rotation.y = spinOffset * 1.4;
      rig.slashMat.color.copy(mods.frostWhirlwind ? frostSlashColor : goldSlashColor);
      rig.slashMat.opacity = Math.min(0.85, (whirlwindAnim / 0.48) * 0.95);
    } else if (cleaveAnim > 0) {
      const swingT = 1 - cleaveAnim;
      rig.swordPivot.rotation.set(-0.22, THREE.MathUtils.lerp(-1.45, 1.55, swingT), -0.55);
      rig.shieldPivot.rotation.set(0.25, -0.35, 0.12);
      rig.slashMesh.visible = true;
      rig.slashMesh.scale.setScalar(1.08);
      rig.slashMesh.rotation.y = THREE.MathUtils.lerp(-1.15, 1.15, swingT);
      rig.slashMat.color.copy(goldSlashColor);
      rig.slashMat.opacity = cleaveAnim * 0.78;
    } else if (boltAnim > 0) {
      rig.swordPivot.rotation.set(-0.55 * boltAnim, 0.25 * boltAnim, 0);
      rig.shieldPivot.rotation.set(0, 0, 0);
      rig.slashMesh.visible = false;
    } else {
      rig.swordPivot.rotation.set(stride * 0.22, 0.12, -0.14);
      rig.shieldPivot.rotation.set(-stride * 0.22, -0.10, 0.12);
      rig.slashMesh.visible = false;
    }

    // Visual hit-flash / respawn recovery tint
    if (respawnTimer > 0) {
      rig.kingMat.color.copy(respawnKingColor);
      rig.kingMat.transparent = true;
      rig.kingMat.opacity = 0.58 + 0.18 * Math.sin(respawnTimer * 14);
      rig.capeMat.transparent = true;
      rig.capeMat.opacity = rig.kingMat.opacity;
    } else {
      rig.kingMat.transparent = false;
      rig.kingMat.opacity = 1;
      rig.capeMat.transparent = false;
      rig.capeMat.opacity = 1;
      rig.kingMat.color.copy(hitFlashTimer > 0 ? hitKingColor : normalKingColor);
    }

    // Micro world HP bar (lifts cleanly when mounted, hidden at full HP!)
    const showHpBar = respawnTimer > 0 || (kingHp < kingMaxHp - 0.5 && phase === 'playing');
    rig.hpBarGroup.visible = showHpBar;
    if (showHpBar) {
      rig.hpBarGroup.position.y = isMounted ? 2.98 : 2.15;
      const frac = THREE.MathUtils.clamp(kingHp / Math.max(1, kingMaxHp), 0.01, 1);
      rig.hpFillMesh.scale.x = frac;
      rig.hpFillMat.color.copy(respawnTimer > 0 ? hpGold : frac > 0.45 ? hpGreen : hpRed);
      if (camera) {
        rig.hpBarGroup.quaternion.copy(camera.quaternion);
      } else {
        rig.hpBarGroup.rotation.set(-0.78, 0.46, 0);
      }
    }

    // Update public position snapshot
    posSnapshot.x = kingX;
    posSnapshot.y = kingY;
    posSnapshot.z = kingZ;
    posSnapshot.alive = respawnTimer <= 0;
    posSnapshot.respawning = respawnTimer > 0;
    posSnapshot.mounted = isMounted;
    posSnapshot.facingYaw = facingYaw;

    // Update friendly Barracks Knights
    if (phase === 'playing') {
      updateKnights(dt, horde, combatFx, barracksCount, mods);
    }
  }

  // -------------------------------------------------------------------------
  // Public Control & Query API
  // -------------------------------------------------------------------------
  function setMoveInput(dx, dz, screenAligned = false) {
    const x = Number.isFinite(dx) ? dx : 0;
    const z = Number.isFinite(dz) ? dz : 0;
    extMoveX = x;
    extMoveZ = z;
    extScreenAligned = Boolean(screenAligned);
    extMoveActive = Math.hypot(x, z) > 0.001;
    if (extMoveActive) {
      targetPos = null;
    }
  }

  function setTargetPos(x, z) {
    if (x === null || x === undefined || !Number.isFinite(x) || !Number.isFinite(z)) {
      targetPos = null;
      return;
    }
    const clamped = clampNavPos(x, z);
    targetPos = { x: clamped.x, z: clamped.z };
    extMoveActive = false;
  }

  function getPosition() {
    return posSnapshot;
  }

  function getKnights() {
    return aliveKnightsView;
  }

  function getJoystickState() {
    return joy;
  }

  function reset() {
    kingX = MAP.kingStart.x;
    kingZ = MAP.kingStart.z;
    kingY = sampleGroundY(kingX, kingZ);
    facingYaw = 0;
    runPhase = 0;
    moveSpeedNorm = 0;

    const armorMult =
      Number.isFinite(state?.kingArmorMult) && state.kingArmorMult > 0
        ? state.kingArmorMult
        : Number.isFinite(state?.kingHpMult) && state.kingHpMult > 0
          ? state.kingHpMult
          : 1.0;
    kingMaxHp = Math.round(KING_CFG.maxHp * armorMult);
    kingHp = kingMaxHp;
    lastKnownStateHp = kingHp;
    skipNextKingHitEvent = false;
    outOfCombatTimer = 0;
    respawnTimer = 0;
    hitFlashTimer = 0;

    cleaveCd = 0;
    boltCd = 0;
    whirlwindCd = 0;
    cleaveAnim = 0;
    whirlwindAnim = 0;
    boltAnim = 0;
    cleaveCounter = 0;

    isMounted = false;
    mountPopAnim = 0;
    trampleCd = 0;
    hoofSparkTimer = 0;
    mountEventSeen = false;
    championVisualActive = false;
    knightsMesh.geometry = knightRegularGeo;
    rig.horseGroup.visible = false;
    rig.horseGroup.scale.setScalar(1);

    extMoveActive = false;
    extMoveX = 0;
    extMoveZ = 0;
    targetPos = null;
    onBlur();

    for (let i = 0; i < MAX_KNIGHTS; i++) {
      const k = knightsPool[i];
      k.active = false;
      k.alive = false;
      k.hp = 85;
      k.maxHp = 85;
      k.respawnWait = 0;
      k.attackCd = 0;
      k.lungeAnim = 0;
      k.popAnim = 0;
    }
    aliveKnightsView.length = 0;
    knightsMesh.count = 0;
    knightsMesh.visible = false;
    knightSpawnTimer = 0;

    if (state) {
      state.kingX = kingX;
      state.kingZ = kingZ;
      state.kingHp = kingHp;
      state.kingMaxHp = kingMaxHp;
      state.kingRespawnTimer = 0;
      state.whirlwindCd = 0;
      state.mounted = false;
    }

    posSnapshot.x = kingX;
    posSnapshot.y = kingY;
    posSnapshot.z = kingZ;
    posSnapshot.alive = true;
    posSnapshot.respawning = false;
    posSnapshot.mounted = false;
    posSnapshot.facingYaw = 0;

    rig.root.position.set(kingX, kingY, kingZ);
    rig.mountRoot.rotation.set(0, 0, 0);
    rig.bodyRoot.position.y = 0;
    rig.bodyRoot.rotation.set(0, 0, 0);
    rig.shadowMesh.scale.set(1, 1, 1);
    rig.slashMesh.visible = false;
    rig.hpBarGroup.visible = false;
    rig.kingMat.transparent = false;
    rig.kingMat.opacity = 1;
    rig.kingMat.color.copy(normalKingColor);
    rig.capeMat.transparent = false;
    rig.capeMat.opacity = 1;
  }

  function dispose() {
    unsubKingHit?.();
    unsubKingMount?.();
    unsubKingWhirlwind?.();
    if (hasDom) {
      if (inputTargetEl) {
        inputTargetEl.removeEventListener('pointerdown', onPointerDown);
      }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    }
    if (scene) scene.remove(group);
    rig.dispose();
    knightRegularGeo.dispose();
    knightChampionGeo.dispose();
    knightMat.dispose();
  }

  reset();

  return {
    group,
    update,
    setMoveInput,
    setTargetPos,
    setMounted,
    triggerWhirlwind,
    getPosition,
    getKnights,
    getJoystickState,
    takeDamage: applyKingDamage,
    reset,
    dispose,
  };
}

export default createKing;
