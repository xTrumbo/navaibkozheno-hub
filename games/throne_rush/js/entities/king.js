// Война за трон (Throne Rush) — 3D Royal Hero King, 1-Finger Virtual Joystick / WASD,
// Auto-Combat (Golden Cleave, Royal Bolt, 360° Whirlwind), 3.5s Keep Respawn & Barracks Knights.

import * as THREE from '../../vendor/three.module.min.js';
import { COLORS, KING_CFG, MAP, PADS_BY_ID, TOWER_TIERS } from '../config.js';

const MAX_KNIGHTS = 14;
const JOYSTICK_MAX_RADIUS = 56; // px
const JOYSTICK_DEADZONE = 6; // px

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
// 3D King Model Builder (<= 320 tris total! Local forward = +Z, right = -X)
// ---------------------------------------------------------------------------
function buildKingRig(isMobile) {
  const kingBlue = COLORS.kingBlue || 0x1d6ff2;
  const blueHi = 0x4ca6ff;
  const blueDark = 0x1148b8;
  const navy = 0x18243e;
  const gold = COLORS.crownGold || 0xffd23f;
  const skin = 0xf5c49e;
  const beard = 0x6e482b;
  const steel = 0xeaf3ff;
  const crimsonCap = 0xb81f2d;

  const root = new THREE.Group();
  root.name = 'king-hero';

  // Flat dark contact shadow disc (10 tris)
  const shadowGeo = new THREE.CircleGeometry(0.68, 10);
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

  // Articulated character container (rotates with facing & whirlwind spin)
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const kingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.30,
  });

  const capeMat = new THREE.MeshLambertMaterial({
    color: blueDark,
  });

  // 1) Legs (2 x 12 = 24 tris), pivoted at hip y = 0.54
  const legGeo = mergeColoredParts([
    { geo: new THREE.BoxGeometry(0.19, 0.54, 0.21), y: -0.27, color: navy },
  ]);
  const leftLeg = new THREE.Mesh(legGeo, kingMat);
  leftLeg.position.set(0.17, 0.54, 0);
  leftLeg.castShadow = !isMobile;
  bodyRoot.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, kingMat);
  rightLeg.position.set(-0.17, 0.54, 0);
  rightLeg.castShadow = !isMobile;
  bodyRoot.add(rightLeg);

  // 2) Upper Torso + Pauldrons + Head + Beard + 5-Point Golden Crown (132 tris)
  const torsoParts = [
    // Tapered royal blue armored chest (12 tris)
    { geo: new THREE.CylinderGeometry(0.32, 0.24, 0.56, 6, 1, true), y: 0.28, sx: 1.12, sz: 0.78, color: kingBlue },
    // Golden royal waist belt (12 tris)
    { geo: new THREE.CylinderGeometry(0.275, 0.275, 0.11, 6, 1, true), y: 0.06, sx: 1.12, sz: 0.80, color: gold },
    // Left & right chunky royal shoulder pauldrons (24 tris)
    { geo: new THREE.BoxGeometry(0.22, 0.18, 0.28), x: 0.37, y: 0.48, rz: -0.28, color: blueHi },
    { geo: new THREE.BoxGeometry(0.22, 0.18, 0.28), x: -0.37, y: 0.48, rz: 0.28, color: blueHi },
    // Stylized King head & neat royal beard (36 tris)
    { geo: new THREE.CylinderGeometry(0.22, 0.20, 0.28, 6), y: 0.72, color: skin },
    { geo: new THREE.BoxGeometry(0.24, 0.14, 0.12), y: 0.65, z: 0.17, color: beard },
    // Iconic bright golden crown band + velvet cap + 5 pointed golden spikes (48 tris)
    { geo: new THREE.CylinderGeometry(0.265, 0.235, 0.14, 6, 1, true), y: 0.89, color: gold },
    { geo: new THREE.CircleGeometry(0.23, 6), y: 0.94, rx: -Math.PI / 2, color: crimsonCap },
  ];
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2 + Math.PI / 10;
    torsoParts.push({
      geo: new THREE.ConeGeometry(0.068, 0.21, 3),
      x: Math.sin(a) * 0.225,
      y: 1.045,
      z: Math.cos(a) * 0.225,
      ry: a,
      color: gold,
    });
  }
  const torsoGeo = mergeColoredParts(torsoParts);
  const torsoMesh = new THREE.Mesh(torsoGeo, kingMat);
  torsoMesh.position.y = 0.54;
  torsoMesh.castShadow = !isMobile;
  bodyRoot.add(torsoMesh);

  // 3) Animated Flowing Royal Blue Cape (12 tris), pivoted at back shoulders (z = -0.22)
  const capeGeo = new THREE.BoxGeometry(0.56, 0.74, 0.065);
  capeGeo.translate(0, -0.35, 0);
  const capeMesh = new THREE.Mesh(capeGeo, capeMat);
  capeMesh.position.set(0, 1.04, -0.22);
  capeMesh.rotation.x = 0.24;
  capeMesh.castShadow = !isMobile;
  bodyRoot.add(capeMesh);

  // 4) Sword Arm + Gleaming Royal Broadsword (44 tris), pivoted at right shoulder (-0.39, 0.98, 0.04)
  const swordPivot = new THREE.Group();
  swordPivot.position.set(-0.39, 0.98, 0.04);
  const swordGeo = mergeColoredParts([
    // Armored right arm (12 tris)
    { geo: new THREE.BoxGeometry(0.15, 0.34, 0.16), y: -0.15, z: 0.08, rx: -0.55, color: kingBlue },
    // Golden crossguard & hilt (12 tris)
    { geo: new THREE.BoxGeometry(0.32, 0.075, 0.085), x: -0.02, y: -0.22, z: 0.34, color: gold },
    // Gleaming silver-steel broadsword blade (12 tris)
    { geo: new THREE.BoxGeometry(0.115, 0.05, 0.94), x: -0.02, y: -0.22, z: 0.84, color: steel },
    // Pointed broadsword tip (8 tris)
    { geo: new THREE.ConeGeometry(0.072, 0.22, 4), x: -0.02, y: -0.22, z: 1.42, rx: Math.PI / 2, color: steel },
  ]);
  const swordMesh = new THREE.Mesh(swordGeo, kingMat);
  swordMesh.castShadow = !isMobile;
  swordPivot.add(swordMesh);
  bodyRoot.add(swordPivot);

  // 5) Shield Arm + Round Royal Shield (44 tris), pivoted at left shoulder (+0.39, 0.96, 0.08)
  const shieldPivot = new THREE.Group();
  shieldPivot.position.set(0.39, 0.96, 0.08);
  const shieldGeo = mergeColoredParts([
    // Armored left arm (12 tris)
    { geo: new THREE.BoxGeometry(0.15, 0.30, 0.16), y: -0.14, z: 0.08, rx: -0.45, color: kingBlue },
    // Round royal shield (6-sided disc = 24 tris)
    { geo: new THREE.CylinderGeometry(0.34, 0.34, 0.068, 6), x: 0.11, y: -0.18, z: 0.26, rx: Math.PI / 2, color: blueDark },
    // Bright golden central shield boss (8 tris)
    { geo: new THREE.ConeGeometry(0.12, 0.08, 4), x: 0.11, y: -0.18, z: 0.33, rx: Math.PI / 2, color: gold },
  ]);
  const shieldMesh = new THREE.Mesh(shieldGeo, kingMat);
  shieldMesh.castShadow = !isMobile;
  shieldPivot.add(shieldMesh);
  bodyRoot.add(shieldPivot);

  // 6) Golden Cleave / Whirlwind Slash Ribbon (24 tris, hidden when idle!)
  const slashGeo = new THREE.RingGeometry(1.15, 2.95, 12, 1, -1.15, 2.3);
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

  // 7) Micro world HP / Respawn bar (4 tris total, hidden at full HP!)
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 2.05, 0);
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
    capeGeo.dispose();
    swordGeo.dispose();
    shieldGeo.dispose();
    slashGeo.dispose();
    slashMat.dispose();
    hpBgGeo.dispose();
    hpBgMat.dispose();
    hpFillGeo.dispose();
    hpFillMat.dispose();
    kingMat.dispose();
    capeMat.dispose();
  };

  return {
    root,
    bodyRoot,
    leftLeg,
    rightLeg,
    torsoMesh,
    capeMesh,
    swordPivot,
    shieldPivot,
    slashMesh,
    slashMat,
    hpBarGroup,
    hpFillMesh,
    hpFillMat,
    kingMat,
    capeMat,
    dispose,
  };
}

// ---------------------------------------------------------------------------
// Friendly Blue Knight Single-Draw-Call Geometry (~66 tris/knight!)
// ---------------------------------------------------------------------------
function buildKnightGeometry() {
  const knightBlue = COLORS.archerBlue || 0x2278ff;
  const blueHi = 0x58b0ff;
  const blueDark = 0x1148b8;
  const navy = 0x18243e;
  const gold = COLORS.crownGold || 0xffd23f;
  const steel = 0xeaf3ff;

  return mergeColoredParts([
    // Boot & stance base (12 tris)
    { geo: new THREE.BoxGeometry(0.34, 0.14, 0.28), y: 0.07, color: navy },
    // Tapered blue armored knight body (5-seg open cylinder = 10 tris)
    { geo: new THREE.CylinderGeometry(0.21, 0.25, 0.62, 5, 1, true), y: 0.44, color: knightBlue },
    // Faceted knight helmet dome (8 tris)
    { geo: new THREE.OctahedronGeometry(0.20, 0), y: 0.90, color: blueHi },
    // Golden helmet crest plume (12 tris)
    { geo: new THREE.BoxGeometry(0.08, 0.12, 0.26), y: 1.08, z: -0.02, color: gold },
    // Left royal kite shield (12 tris)
    { geo: new THREE.BoxGeometry(0.07, 0.42, 0.32), x: 0.28, y: 0.50, z: 0.10, ry: 0.35, color: blueDark },
    // Right gleaming silver sword (12 tris)
    { geo: new THREE.BoxGeometry(0.065, 0.64, 0.075), x: -0.28, y: 0.68, z: 0.18, rx: 0.42, color: steel },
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
    // Only cross plateau edge through central stairs!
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

  // Push smoothly out of Keep footprint (-5.5, -7.5, r=2.8)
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

  const rig = buildKingRig(isMobile);
  group.add(rig.root);

  // Single-draw-call InstancedMesh for up to 14 Barracks Knights (~66 tris each)
  const knightGeo = buildKnightGeometry();
  const knightMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
  });
  const knightsMesh = new THREE.InstancedMesh(knightGeo, knightMat, MAX_KNIGHTS);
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
  let facingYaw = 0; // local +Z faces toward stairs/horde (+Z)!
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
  let targetPos = null; // { x, z } for autopilot / click-to-move

  // Pre-allocated public position snapshot
  const posSnapshot = {
    x: kingX,
    y: kingY,
    z: kingZ,
    radius: KING_CFG.radius,
    alive: true,
    respawning: false,
    facingYaw: 0,
  };

  // Scratch vectors & matrices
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

  // -------------------------------------------------------------------------
  // Barracks Knights Pool (max 14 friendly blue swordsmen)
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
        // right = cross(forward, up) = (-fz, +fx)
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
  // Target Normalization (defensive against horde.js return shapes)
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

  // -------------------------------------------------------------------------
  // Whirlwind 360° Special Attack
  // -------------------------------------------------------------------------
  function triggerWhirlwind(force = false, hordeRef = null, combatFxRef = null) {
    if (respawnTimer > 0) return false;
    if (!force && whirlwindCd > 0) return false;
    if (!force && state && state.phase && state.phase !== 'playing') return false;

    whirlwindCd = KING_CFG.whirlwindCooldown;
    if (state) state.whirlwindCd = whirlwindCd;
    whirlwindAnim = 0.48;
    cleaveAnim = 0;

    const dmg = Math.round(KING_CFG.whirlwindDamage * getKeepDamageMult());
    const radius = KING_CFG.whirlwindRadius;
    const knock = KING_CFG.whirlwindKnockback;

    const activeHorde = hordeRef || lastHordeRef;
    const activeFx = combatFxRef || lastFxRef;

    if (activeHorde && typeof activeHorde.damageArea === 'function') {
      activeHorde.damageArea(kingX, kingZ, radius, dmg, knock, activeFx);
    }

    activeFx?.spawnSlashRing?.(kingX, kingY + 0.65, kingZ, radius, COLORS.crownGold || 0xffd23f);
    activeFx?.spawnBurst?.(kingX, kingY + 0.72, kingZ, COLORS.crownGold || 0xffd23f, isMobile ? 10 : 18);
    events?.emit?.('king:whirlwind', { x: kingX, y: kingY, z: kingZ, radius, damage: dmg });
    return true;
  }

  let lastHordeRef = null;
  let lastFxRef = null;

  // -------------------------------------------------------------------------
  // Damage & Keep Retreat-Respawn Handling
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
    // Avoid double-applying if horde already subtracted state.kingHp before emitting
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

  // Allow horde.js damageKing() to call kingPos.takeDamage(dmg) directly!
  posSnapshot.takeDamage = applyKingDamage;

  const unsubKingHit = events?.on?.('king:hit', onKingHit);

  // -------------------------------------------------------------------------
  // 1-Finger Virtual Joystick (Canvas) + WASD / Arrow / Space / E Input
  // -------------------------------------------------------------------------
  const hasDom = typeof window !== 'undefined' && typeof document !== 'undefined';
  const inputTargetEl = hasDom ? (domElement || document.getElementById('game-container') || null) : null;

  function isInteractiveTarget(el) {
    if (!el || typeof el.closest !== 'function') return false;
    return Boolean(el.closest('button, a, input, select, textarea, .modal, .screen-menu, .screen-pause, .screen-result, .hud-btn, #btn-whirlwind'));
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

    // Manual touch cancels autopilot target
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
  // Update Friendly Barracks Knights (InstancedMesh, up to 14 units)
  // -------------------------------------------------------------------------
  function updateKnights(dt, horde, combatFx, rawBarracksCount) {
    const targetMax = Math.max(0, Math.min(MAX_KNIGHTS, Math.floor(Number(rawBarracksCount) || 0)));
    const tierStats = getBarracksTierStats(targetMax);

    let aliveCount = 0;
    for (let i = 0; i < MAX_KNIGHTS; i++) {
      const k = knightsPool[i];
      if (k.active) {
        if (k.hp <= 0) {
          k.active = false;
          k.alive = false;
          k.respawnWait = tierStats.respawnSec || 4.5;
          combatFx?.spawnBurst?.(k.x, k.y + 0.5, k.z, COLORS.archerBlue || 0x2278ff, isMobile ? 4 : 7);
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
          k.maxHp = tierStats.knightHp || 85;
          k.hp = k.maxHp;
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

    // Update each alive knight's movement, interception, melee & InstancedMesh matrix
    aliveKnightsView.length = 0;
    let instanceIdx = 0;

    for (let i = 0; i < MAX_KNIGHTS; i++) {
      const k = knightsPool[i];
      if (!k.active) continue;

      if (k.attackCd > 0) k.attackCd = Math.max(0, k.attackCd - dt);
      if (k.lungeAnim > 0) k.lungeAnim = Math.max(0, k.lungeAnim - dt * 5.0);
      if (k.popAnim > 0) k.popAnim = Math.max(0, k.popAnim - dt * 3.4);

      // Keep tier maxHp upgraded smoothly
      if (tierStats.knightHp > k.maxHp) {
        const diff = tierStats.knightHp - k.maxHp;
        k.maxHp = tierStats.knightHp;
        k.hp += diff;
      }

      // Intercept nearby enemies climbing stairs/plateau; otherwise hold rally wall at stairs top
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
            const kDmg = tierStats.knightDamage || 18;
            const len = Math.hypot(adx, adz) || 1;
            if (target.isBoss && typeof horde?.damageBoss === 'function') {
              horde.damageBoss(kDmg, combatFx);
            } else if (target.idx >= 0 && typeof horde?.damageUnit === 'function') {
              horde.damageUnit(target.idx, kDmg, (adx / len) * 2.4, (adz / len) * 2.4, combatFx);
            } else if (typeof horde?.damageArea === 'function') {
              horde.damageArea(target.x, target.z, 1.3, kDmg, 2.2, combatFx);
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
          // Face down stairs ready for oncoming red wave
          k.yaw = 0;
        }
      }

      // Light peer separation between knights so the blue shield wall looks crisp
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
      const lungePitch = Math.sin(k.lungeAnim * Math.PI) * 0.38;

      dummyPos.set(k.x, k.y + hop, k.z);
      dummyEuler.set(lungePitch, k.yaw, moving ? Math.sin(k.runPhase) * 0.09 : 0);
      dummyQuat.setFromEuler(dummyEuler);
      dummyScale.setScalar(Math.max(0.1, popScale));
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
  // Per-frame update(dt, horde, combatFx, barracksCount)
  // -------------------------------------------------------------------------
  function update(rawDt, horde, combatFx, barracksCount = 0) {
    const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.05) : 0.016;
    lastHordeRef = horde || lastHordeRef;
    lastFxRef = combatFx || lastFxRef;
    skipNextKingHitEvent = false;

    const phase = state?.phase || 'playing';
    const isPaused = phase === 'paused';

    // Sync external HP reductions (if horde mutated state.kingHp directly)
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
        // Healed externally (e.g., Keep upgrade!)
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
    if (cleaveAnim > 0) cleaveAnim = Math.max(0, cleaveAnim - dt * 3.8);
    if (whirlwindAnim > 0) whirlwindAnim = Math.max(0, whirlwindAnim - dt);
    if (boltAnim > 0) boltAnim = Math.max(0, boltAnim - dt * 5.0);
    if (hitFlashTimer > 0) hitFlashTimer = Math.max(0, hitFlashTimer - dt);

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
        const step = Math.min(rDist, 12.0 * dt);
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
      // Passive HP regen out of combat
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
        const speed = KING_CFG.speed * (whirlwindAnim > 0 ? 1.15 : 1.0);
        const nextPos = clampNavPos(kingX + moveX * speed * dt, kingZ + moveZ * speed * dt);
        kingX = nextPos.x;
        kingZ = nextPos.z;
        runPhase += dt * (11.5 + moveSpeedNorm * 5.5);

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

      // --- King Auto-Combat (Melee Golden Cleave <= 3.2, Royal Bolt 3.2..8.0, Auto-Whirlwind) ---
      const dmgMult = getKeepDamageMult();
      const nearestMelee = findNearestEnemyOrBoss(horde, kingX, kingZ, KING_CFG.cleaveRange);

      if (nearestMelee) {
        // Face enemy slightly when swinging while stationary
        if (moveSpeedNorm < 0.25 && whirlwindAnim <= 0) {
          const tYaw = Math.atan2(nearestMelee.x - kingX, nearestMelee.z - kingZ);
          let diff = tYaw - facingYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          facingYaw += diff * (1 - Math.exp(-14 * dt));
        }

        // Auto-trigger 360° Royal Whirlwind when ready and engaging enemies in melee!
        if (whirlwindCd <= 0) {
          triggerWhirlwind(false, horde, combatFx);
        } else if (cleaveCd <= 0 && whirlwindAnim <= 0) {
          const keepLv = state?.keepLevel || 1;
          const rallyRate = (state?.rallyTimer || 0) > 0 ? 0.78 : 1.0;
          cleaveCd = KING_CFG.cleaveCooldown * (keepLv >= 3 ? 0.82 : keepLv >= 2 ? 0.90 : 1.0) * rallyRate;
          cleaveAnim = 1.0;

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
        }
      } else if (boltCd <= 0 && whirlwindAnim <= 0) {
        const nearestRanged = findNearestEnemyOrBoss(horde, kingX, kingZ, KING_CFG.boltRange);
        if (nearestRanged && nearestRanged.dist > KING_CFG.cleaveRange * 0.85) {
          boltCd = KING_CFG.boltCooldown;
          boltAnim = 1.0;
          const boltDmg = Math.round(KING_CFG.boltDamage * dmgMult);
          const fromY = kingY + 1.15;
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
      // Menu / Victory gentle idle breathing
      runPhase += dt * 3.2;
      moveSpeedNorm = 0;
      kingY = sampleGroundY(kingX, kingZ);
    }

    // --- Animate 3D King Rig ---
    const isMoving = moveSpeedNorm > 0.05;
    const stride = isMoving ? Math.sin(runPhase) * 0.72 * moveSpeedNorm : 0;
    const bob = isMoving ? Math.abs(Math.sin(runPhase)) * 0.12 * moveSpeedNorm : Math.sin(runPhase) * 0.025;

    rig.root.position.set(kingX, kingY, kingZ);

    // Rapid 720° spin during Whirlwind!
    const spinOffset = whirlwindAnim > 0 ? (1 - whirlwindAnim / 0.48) * Math.PI * 4 : 0;
    rig.bodyRoot.position.y = bob;
    rig.bodyRoot.rotation.y = facingYaw + spinOffset;

    rig.leftLeg.rotation.x = stride;
    rig.rightLeg.rotation.x = -stride;

    // Flowing royal cape flutters dynamically with speed & Whirlwind
    rig.capeMesh.rotation.x =
      whirlwindAnim > 0
        ? 0.92
        : 0.22 + moveSpeedNorm * 0.42 + Math.sin(runPhase * 1.4) * (0.06 + moveSpeedNorm * 0.08);

    // Dramatic broadsword swing on Cleave / horizontal hold on Whirlwind / forward aim on Bolt
    if (whirlwindAnim > 0) {
      rig.swordPivot.rotation.set(0.05, 1.35, -1.25);
      rig.shieldPivot.rotation.set(0.15, -0.45, 0.35);
      rig.slashMesh.visible = true;
      rig.slashMesh.scale.setScalar(1.58);
      rig.slashMesh.rotation.y = spinOffset * 1.4;
      rig.slashMat.opacity = Math.min(0.85, (whirlwindAnim / 0.48) * 0.95);
    } else if (cleaveAnim > 0) {
      const swingT = 1 - cleaveAnim; // 0 -> 1
      rig.swordPivot.rotation.set(-0.22, THREE.MathUtils.lerp(-1.45, 1.55, swingT), -0.55);
      rig.shieldPivot.rotation.set(0.25, -0.35, 0.12);
      rig.slashMesh.visible = true;
      rig.slashMesh.scale.setScalar(1.06);
      rig.slashMesh.rotation.y = THREE.MathUtils.lerp(-1.1, 1.1, swingT);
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

    // Micro world HP bar (visible only when injured or recovering!)
    const showHpBar = respawnTimer > 0 || (kingHp < kingMaxHp - 0.5 && phase === 'playing');
    rig.hpBarGroup.visible = showHpBar;
    if (showHpBar) {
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
    posSnapshot.facingYaw = facingYaw;

    // Update friendly Barracks Knights
    if (phase === 'playing') {
      updateKnights(dt, horde, combatFx, barracksCount);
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

    kingMaxHp = KING_CFG.maxHp;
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
    }

    posSnapshot.x = kingX;
    posSnapshot.y = kingY;
    posSnapshot.z = kingZ;
    posSnapshot.alive = true;
    posSnapshot.respawning = false;
    posSnapshot.facingYaw = 0;

    rig.root.position.set(kingX, kingY, kingZ);
    rig.bodyRoot.position.y = 0;
    rig.bodyRoot.rotation.set(0, 0, 0);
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
    knightGeo.dispose();
    knightMat.dispose();
  }

  // Initialize cleanly at starting Keep courtyard position
  reset();

  return {
    group,
    update,
    setMoveInput,
    setTargetPos,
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
