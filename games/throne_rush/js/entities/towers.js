// Throne Rush v2 — Upgraded 3D Towers, 3 New Buildings (Gold Mine / Oil Trap / Frost Tower),
// Clean High-Contrast Build Pads, Shared Instanced Blue Archers & Blessings Support
import * as THREE from '../../vendor/three.module.min.js';
import * as CFG from '../config.js';

const MAX_ARCHERS = 36; // Up to 4 archer towers x 9 archers (3x3 grid) in 1 InstancedMesh
const ARCHER_GRID_SPACING = 0.84;
const ARCHER_DECK_Y = 1.56;
const POUR_RATE_PER_SEC = 18;
const PAD_CANVAS_SIZE = 256;
const STAIR_SLOPE_RAD = Math.atan2(2.0, 5.2); // ~0.367 rad matching white 8-step stairs

const DEFAULT_PADS = [
  {
    id: 'tower_right_stairs',
    type: 'archer_tower',
    x: 6.2,
    y: 2.0,
    z: 0.2,
    upgradeOffset: [0, -2.5],
    builtOnStart: true,
    cost: 0,
    costs: [0, 35, 65],
    maxLevel: 3,
    label: 'БАШНЯ',
  },
  {
    id: 'tower_outpost',
    type: 'archer_tower',
    x: 7.6,
    y: 0.6,
    z: 12.0,
    upgradeOffset: [-2.4, -1.6],
    builtOnStart: true,
    cost: 0,
    costs: [0, 40, 70],
    maxLevel: 3,
    label: 'АВАНПОСТ',
  },
  {
    id: 'pad_left_stairs',
    type: 'archer_tower',
    x: -6.2,
    y: 2.0,
    z: 0.2,
    upgradeOffset: [0, -2.5],
    builtOnStart: false,
    cost: 25,
    costs: [25, 40, 70],
    maxLevel: 3,
    label: 'БАШНЯ',
  },
  {
    id: 'pad_gold_mine',
    type: 'gold_mine',
    x: 4.2,
    y: 2.0,
    z: -9.8,
    upgradeOffset: [0, 2.4],
    builtOnStart: false,
    cost: 30,
    costs: [30, 50, 80],
    maxLevel: 3,
    label: 'ШАХТА',
  },
  {
    id: 'pad_barricade',
    type: 'barricade',
    x: 0.0,
    y: 2.0,
    z: 1.1,
    upgradeOffset: [0, -1.85],
    builtOnStart: false,
    cost: 35,
    costs: [35, 50, 80],
    maxLevel: 3,
    label: 'ВОРОТА',
  },
  {
    id: 'pad_oil_trap',
    type: 'oil_trap',
    x: 0.0,
    y: 1.0,
    z: 3.6,
    upgradeOffset: [0, 0],
    builtOnStart: false,
    cost: 40,
    costs: [40, 60, 90],
    maxLevel: 3,
    label: 'ЛОВУШКА',
  },
  {
    id: 'pad_catapult',
    type: 'catapult',
    x: -9.4,
    y: 2.0,
    z: -4.6,
    upgradeOffset: [2.3, 1.2],
    builtOnStart: false,
    cost: 45,
    costs: [45, 65, 95],
    maxLevel: 3,
    label: 'КАТАПУЛЬТА',
  },
  {
    id: 'pad_frost_tower',
    type: 'frost_tower',
    x: 10.2,
    y: 2.0,
    z: -0.4,
    upgradeOffset: [-1.4, -2.2],
    builtOnStart: false,
    cost: 50,
    costs: [50, 75, 110],
    maxLevel: 3,
    label: 'ЛЁД',
  },
  {
    id: 'pad_barracks',
    type: 'barracks',
    x: 9.4,
    y: 2.0,
    z: -5.2,
    upgradeOffset: [-2.5, 0.4],
    builtOnStart: false,
    cost: 55,
    costs: [55, 75, 105],
    maxLevel: 3,
    label: 'КАЗАРМА',
  },
  {
    id: 'pad_keep',
    type: 'keep_upgrade',
    x: -5.5,
    y: 2.0,
    z: -3.2,
    upgradeOffset: [0, 0],
    builtOnStart: false,
    cost: 60,
    costs: [60, 95],
    maxLevel: 2,
    label: 'РАТУША',
  },
];

const DEFAULT_ARCHER_STATS = [
  null,
  { range: 19.5, fireInterval: 1.48, damage: 14, arrowSpeed: 28, multi: 1, color: 0xffd23f, flaming: false },
  { range: 21.5, fireInterval: 1.24, damage: 22, arrowSpeed: 31, multi: 1, color: 0xffe266, flaming: false },
  { range: 23.5, fireInterval: 0.95, damage: 32, arrowSpeed: 34, multi: 3, color: 0xff7a1f, flaming: true },
];

const DEFAULT_CATAPULT_STATS = [
  null,
  { range: 26.5, cooldown: 2.63, damage: 78, aoeRadius: 3.8, boulderSpeed: 18, shots: 1 },
  { range: 28.5, cooldown: 2.08, damage: 118, aoeRadius: 4.3, boulderSpeed: 20, shots: 1 },
  { range: 30.5, cooldown: 1.61, damage: 175, aoeRadius: 4.9, boulderSpeed: 22, shots: 2 },
];

const DEFAULT_GOLD_MINE_STATS = [
  null,
  { interval: 3.0, coinsPerDrop: 4 },
  { interval: 3.0, coinsPerDrop: 8 },
  { interval: 3.0, coinsPerDrop: 14 },
];

const DEFAULT_OIL_TRAP_STATS = [
  null,
  { cooldown: 5.5, damage: 45, burnDps: 14, burnDuration: 3.0, radius: 3.4 },
  { cooldown: 4.2, damage: 80, burnDps: 22, burnDuration: 3.2, radius: 3.7 },
  { cooldown: 3.2, damage: 130, burnDps: 32, burnDuration: 3.5, radius: 4.0 },
];

const DEFAULT_FROST_STATS = [
  null,
  { range: 20.0, cooldown: 2.2, damage: 28, slowRadius: 3.2, slowFactor: 0.45, slowDuration: 3.0 },
  { range: 22.0, cooldown: 1.75, damage: 44, slowRadius: 3.7, slowFactor: 0.45, slowDuration: 3.6 },
  { range: 24.5, cooldown: 1.35, damage: 68, slowRadius: 4.2, slowFactor: 0.45, slowDuration: 4.2 },
];

const DEFAULT_BARRICADE_HP = [0, 350, 600, 950];
const DEFAULT_BARRACKS_KNIGHTS = [0, 6, 10, 14];

const TYPE_LABEL_RU = Object.freeze({
  archer_tower: 'БАШНЯ',
  gold_mine: 'ШАХТА',
  barricade: 'ВОРОТА',
  oil_trap: 'ЛОВУШКА',
  catapult: 'КАТАПУЛЬТА',
  frost_tower: 'ЛЁД',
  barracks: 'КАЗАРМА',
  keep_upgrade: 'РАТУША',
});

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function isMobileRuntime() {
  if (typeof window === 'undefined') return false;
  if (window.__TR_PERF__ && typeof window.__TR_PERF__.isMobile === 'boolean') {
    return window.__TR_PERF__.isMobile;
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}

// --- Low-Poly Vertex-Colored Merged Geometry Builder (Zero External Dependencies) ---

function mergeColoredParts(parts) {
  const prepared = [];
  let totalVerts = 0;
  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const posVec = new THREE.Vector3();
  const scaleVec = new THREE.Vector3();
  const col = new THREE.Color();

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    posVec.set(p.x || 0, p.y || 0, p.z || 0);
    euler.set(p.rx || 0, p.ry || 0, p.rz || 0);
    quat.setFromEuler(euler);
    scaleVec.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
    mat.compose(posVec, quat, scaleVec);
    g.applyMatrix4(mat);
    g.computeVertexNormals();
    const count = g.attributes.position.count;
    totalVerts += count;
    prepared.push({ geo: g, count, hex: p.color });
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (let i = 0; i < prepared.length; i++) {
    const { geo, count, hex } = prepared[i];
    positions.set(geo.attributes.position.array, offset);
    normals.set(geo.attributes.normal.array, offset);
    col.setHex(hex);
    for (let v = 0; v < count; v++) {
      const idx = offset + v * 3;
      colors[idx] = col.r;
      colors[idx + 1] = col.g;
      colors[idx + 2] = col.b;
    }
    offset += count * 3;
    geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

// Upgraded Blue Archer (~72 tris/archer): bright cobalt hood (#1E7BFF), warm face, curved wooden bow & quiver!
function buildBlueArcherGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);

  // 1) Bright cobalt tunic torso (12 tris)
  parts.push({ geo: box, x: 0, y: 0.32, z: 0, sx: 0.34, sy: 0.56, sz: 0.23, color: 0x1e7bff });
  // 2) Warm stylized face/head (12 tris)
  parts.push({ geo: box, x: 0, y: 0.74, z: 0.03, sx: 0.22, sy: 0.22, sz: 0.21, color: 0xf6c99b });
  // 3) Sculpted bright cobalt archer hood/cowl framing the head (12 tris)
  parts.push({ geo: box, x: 0, y: 0.81, z: -0.04, rx: -0.22, sx: 0.27, sy: 0.24, sz: 0.24, color: 0x1e7bff });
  // 4) Back leather quiver tilted across shoulders (12 tris)
  parts.push({ geo: box, x: -0.09, y: 0.52, z: -0.15, rz: 0.28, sx: 0.1, sy: 0.38, sz: 0.1, color: 0x6b4020 });
  // 5-6) Curved wooden recurve bow held forward (+Z facing) — upper & lower angled limbs (24 tris)
  parts.push(
    { geo: box, x: 0.14, y: 0.63, z: 0.22, rx: -0.42, sx: 0.055, sy: 0.28, sz: 0.06, color: 0x7d4e28 },
    { geo: box, x: 0.14, y: 0.39, z: 0.22, rx: 0.42, sx: 0.055, sy: 0.28, sz: 0.06, color: 0x7d4e28 }
  );

  const merged = mergeColoredParts(parts);
  box.dispose();
  return merged;
}

// 12 tris golden helmet crest snapped onto Lv2/Lv3 archers
function buildGoldHelmetGeometry() {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const merged = mergeColoredParts([
    { geo: box, x: 0, y: 0.96, z: 0.01, ry: Math.PI / 4, sx: 0.22, sy: 0.12, sz: 0.22, color: 0xffd23f },
  ]);
  box.dispose();
  return merged;
}

// Upgraded Archer Tower (~324 tris): beveled corner columns, planked wood deck, royal blue tapestries w/ gold trim!
function buildArcherTowerGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);

  const STONE_BASE = 0xb59772;
  const STONE_WALL = 0xe7d2b3;
  const STONE_COL = 0xd9be98;
  const STONE_TRIM = 0xcfb289;
  const STONE_CAP = 0xf3e4cd;
  const WOOD_DECK = 0x8d613b;
  const WOOD_PLANK = 0x744d2d;
  const ROYAL_BLUE = 0x1a68e8;
  const ROYAL_GOLD = 0xffd23f;

  // Grounding stone skirt + main masonry keep body
  parts.push({ geo: box, x: 0, y: -0.15, z: 0, sx: 3.7, sy: 0.7, sz: 3.7, color: STONE_BASE });
  parts.push({ geo: box, x: 0, y: 0.85, z: 0, sx: 3.38, sy: 1.4, sz: 3.38, color: STONE_WALL });
  // Mid masonry cornice ring
  parts.push({ geo: box, x: 0, y: 1.46, z: 0, sx: 3.6, sy: 0.18, sz: 3.6, color: STONE_TRIM });

  // 4 chamfered/beveled diagonal corner stone columns (45 deg rotated pilasters!)
  const colPos = 1.62;
  const corners = [
    [-colPos, -colPos],
    [colPos, -colPos],
    [-colPos, colPos],
    [colPos, colPos],
  ];
  for (let i = 0; i < corners.length; i++) {
    parts.push({
      geo: box,
      x: corners[i][0],
      y: 0.72,
      z: corners[i][1],
      ry: Math.PI / 4,
      sx: 0.52,
      sy: 1.62,
      sz: 0.52,
      color: STONE_COL,
    });
  }

  // Timber deck floor inside parapet + plank accents
  parts.push(
    { geo: box, x: 0, y: 1.55, z: 0, sx: 3.04, sy: 0.08, sz: 3.04, color: WOOD_DECK },
    { geo: box, x: 0, y: 1.595, z: -0.55, sx: 2.94, sy: 0.03, sz: 0.14, color: WOOD_PLANK },
    { geo: box, x: 0, y: 1.595, z: 0.55, sx: 2.94, sy: 0.03, sz: 0.14, color: WOOD_PLANK }
  );

  // Hanging royal blue tapestries with gold border trim on front (+Z) and sides (+X, -X)!
  parts.push(
    // Front (+Z) tapestry
    { geo: box, x: 0, y: 0.88, z: 1.72, sx: 1.06, sy: 1.08, sz: 0.06, color: ROYAL_GOLD },
    { geo: box, x: 0, y: 0.9, z: 1.74, sx: 0.86, sy: 0.94, sz: 0.06, color: ROYAL_BLUE },
    // Left (-X) tapestry
    { geo: box, x: -1.72, y: 0.88, z: 0, sx: 0.06, sy: 1.08, sz: 1.06, color: ROYAL_GOLD },
    { geo: box, x: -1.74, y: 0.9, z: 0, sx: 0.06, sy: 0.94, sz: 0.86, color: ROYAL_BLUE },
    // Right (+X) tapestry
    { geo: box, x: 1.72, y: 0.88, z: 0, sx: 0.06, sy: 1.08, sz: 1.06, color: ROYAL_GOLD },
    { geo: box, x: 1.74, y: 0.9, z: 0, sx: 0.06, sy: 0.94, sz: 0.86, color: ROYAL_BLUE }
  );

  // Crenellated stone parapet battlements (4 corners + 8 side merlons)
  const edge = 1.56;
  const merlonY = 1.74;
  const merlonH = 0.38;
  for (let i = 0; i < corners.length; i++) {
    const cx = corners[i][0] > 0 ? edge : -edge;
    const cz = corners[i][1] > 0 ? edge : -edge;
    parts.push({ geo: box, x: cx, y: merlonY, z: cz, sx: 0.56, sy: merlonH, sz: 0.56, color: STONE_CAP });
  }
  const midOffsets = [-0.52, 0.52];
  for (let i = 0; i < midOffsets.length; i++) {
    const o = midOffsets[i];
    parts.push(
      { geo: box, x: o, y: merlonY, z: edge, sx: 0.52, sy: merlonH, sz: 0.34, color: STONE_CAP },
      { geo: box, x: o, y: merlonY, z: -edge, sx: 0.52, sy: merlonH, sz: 0.34, color: STONE_CAP },
      { geo: box, x: edge, y: merlonY, z: o, sx: 0.34, sy: merlonH, sz: 0.52, color: STONE_CAP },
      { geo: box, x: -edge, y: merlonY, z: o, sx: 0.34, sy: merlonH, sz: 0.52, color: STONE_CAP }
    );
  }
  // Flagpole on rear-right corner
  parts.push({ geo: box, x: 1.56, y: 2.58, z: -1.56, sx: 0.1, sy: 1.76, sz: 0.1, color: 0x6c4828 });

  const merged = mergeColoredParts(parts);
  box.dispose();
  return merged;
}

// Lv2 golden crown cornice + armored shields (~60 tris)
function buildTowerLv2TrimGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const GOLD = 0xebb836;
  parts.push(
    { geo: box, x: 0, y: 1.5, z: 0, sx: 3.68, sy: 0.1, sz: 3.68, color: GOLD },
    { geo: box, x: 0, y: 1.05, z: 1.78, sx: 0.34, sy: 0.34, sz: 0.06, color: GOLD },
    { geo: box, x: -1.78, y: 1.05, z: 0, sx: 0.06, sy: 0.34, sz: 0.34, color: GOLD },
    { geo: box, x: 1.78, y: 1.05, z: 0, sx: 0.06, sy: 0.34, sz: 0.34, color: GOLD }
  );
  const merged = mergeColoredParts(parts);
  box.dispose();
  return merged;
}

// Lv3 front fire braziers + gold finial (~60 tris)
function buildTowerLv3BrazierGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const oct = new THREE.OctahedronGeometry(0.23, 0);
  const IRON = 0x343a44;
  const FLAME = 0xff7b22;

  parts.push(
    { geo: box, x: -1.56, y: 2.04, z: 1.56, sx: 0.36, sy: 0.24, sz: 0.36, color: IRON },
    { geo: box, x: 1.56, y: 2.04, z: 1.56, sx: 0.36, sy: 0.24, sz: 0.36, color: IRON },
    { geo: oct, x: -1.56, y: 2.3, z: 1.56, sx: 0.9, sy: 1.25, sz: 0.9, color: FLAME },
    { geo: oct, x: 1.56, y: 2.3, z: 1.56, sx: 0.9, sy: 1.25, sz: 0.9, color: FLAME },
    { geo: oct, x: 1.56, y: 3.55, z: -1.56, sx: 0.72, sy: 0.95, sz: 0.72, color: 0xffd23f }
  );
  const merged = mergeColoredParts(parts);
  box.dispose();
  oct.dispose();
  return merged;
}

// NEW BUILDING 1: Gold Mine / Royal Mint Forge (~192 tris static + ~60 tris spinning gold wheel!)
function buildGoldMineBaseGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const roof = new THREE.CylinderGeometry(0.02, 1.0, 1, 4);

  const STONE_BASE = 0xb99c78;
  const STONE_ARCH = 0xdfcaa9;
  const ROCK_DARK = 0x765d4c;
  const TUNNEL = 0x201815;
  const TIMBER = 0x7c4f2b;
  const ROOF_COPPER = 0xa86432;
  const IRON = 0x3b424e;
  const GOLD_BRIGHT = 0xffd23f;
  const GOLD_DEEP = 0xe8a414;

  // Stone mint foundation + rocky mountain-portal backing
  parts.push(
    { geo: box, x: 0, y: 0.16, z: 0, sx: 3.4, sy: 0.34, sz: 3.2, color: STONE_BASE },
    { geo: box, x: 0, y: 1.08, z: -0.45, sx: 2.9, sy: 1.6, sz: 1.95, color: ROCK_DARK },
    // Carved sandstone forge arch + recessed dark mine shaft facing +Z (courtyard)
    { geo: box, x: 0, y: 1.02, z: 0.52, sx: 2.25, sy: 1.48, sz: 0.42, color: STONE_ARCH },
    { geo: box, x: 0, y: 0.88, z: 0.68, sx: 1.24, sy: 1.15, sz: 0.24, color: TUNNEL },
    // Heavy oak mine portal beams
    { geo: box, x: -0.7, y: 0.92, z: 0.72, sx: 0.2, sy: 1.22, sz: 0.24, color: TIMBER },
    { geo: box, x: 0.7, y: 0.92, z: 0.72, sx: 0.2, sy: 1.22, sz: 0.24, color: TIMBER },
    { geo: box, x: 0, y: 1.56, z: 0.72, sx: 1.68, sy: 0.22, sz: 0.28, color: TIMBER },
    // Pitched warm copper-wood roof
    { geo: roof, x: 0, y: 2.24, z: -0.2, ry: Math.PI / 4, sx: 2.28, sy: 0.96, sz: 2.05, color: ROOF_COPPER },
    // Royal Blacksmith Anvil right in front-left
    { geo: box, x: -0.95, y: 0.52, z: 1.12, sx: 0.56, sy: 0.36, sz: 0.36, color: IRON },
    { geo: box, x: -0.95, y: 0.76, z: 1.12, sx: 0.74, sy: 0.14, sz: 0.38, color: IRON },
    // Gleaming stacked gold bullion ingots right in front-right!
    { geo: box, x: 0.88, y: 0.44, z: 1.1, ry: 0.18, sx: 0.52, sy: 0.22, sz: 0.32, color: GOLD_DEEP },
    { geo: box, x: 1.15, y: 0.44, z: 0.88, ry: -0.22, sx: 0.48, sy: 0.22, sz: 0.3, color: GOLD_BRIGHT },
    { geo: box, x: 0.98, y: 0.65, z: 1.0, ry: 0.08, sx: 0.44, sy: 0.2, sz: 0.28, color: GOLD_BRIGHT }
  );

  const merged = mergeColoredParts(parts);
  box.dispose();
  roof.dispose();
  return merged;
}

// Spinning golden mint gear/wheel mounted on the side of the Gold Mine (~60 tris)
function buildGoldWheelGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const GOLD = 0xffd23f;
  const BRONZE = 0xd69312;
  // Cross spokes + octagonal rim segments
  parts.push(
    { geo: box, x: 0, y: 0, z: 0, sx: 0.22, sy: 1.24, sz: 0.16, color: GOLD },
    { geo: box, x: 0, y: 0, z: 0, sx: 0.22, sy: 0.16, sz: 1.24, color: GOLD },
    { geo: box, x: 0, y: 0, z: 0, rx: Math.PI / 4, sx: 0.18, sy: 1.2, sz: 0.14, color: BRONZE },
    { geo: box, x: 0, y: 0, z: 0, rx: -Math.PI / 4, sx: 0.18, sy: 1.2, sz: 0.14, color: BRONZE },
    { geo: box, x: 0, y: 0, z: 0, sx: 0.32, sy: 0.34, sz: 0.34, color: 0xffe97d }
  );
  const merged = mergeColoredParts(parts);
  box.dispose();
  return merged;
}

// Lv2/Lv3 extra gleaming gold bullion crest for Gold Mine (~36 tris)
function buildGoldMineUpgradeGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  parts.push(
    { geo: box, x: 0, y: 2.78, z: -0.2, ry: Math.PI / 4, sx: 0.44, sy: 0.42, sz: 0.44, color: 0xffd23f },
    { geo: box, x: -0.32, y: 0.44, z: 1.28, ry: 0.3, sx: 0.42, sy: 0.2, sz: 0.26, color: 0xffd23f },
    { geo: box, x: 0.34, y: 0.44, z: 1.32, ry: -0.24, sx: 0.42, sy: 0.2, sz: 0.26, color: 0xf2b01e }
  );
  const merged = mergeColoredParts(parts);
  box.dispose();
  return merged;
}

// NEW BUILDING 2: Staircase Fire Oil Trap — Forged iron grate flush on stairs + 2 copper oil bowls!
function buildOilTrapGrateGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const IRON = 0x363c46;
  const IRON_DARK = 0x242830;
  const EMBER = 0xd94812;

  // Recessed warm glowing ember pan under the iron grate
  parts.push({ geo: box, x: 0, y: 0.03, z: 0, sx: 5.3, sy: 0.05, sz: 1.78, color: EMBER });
  // Heavy outer forged iron perimeter frame
  parts.push(
    { geo: box, x: 0, y: 0.08, z: -0.92, sx: 5.56, sy: 0.1, sz: 0.18, color: IRON_DARK },
    { geo: box, x: 0, y: 0.08, z: 0.92, sx: 5.56, sy: 0.1, sz: 0.18, color: IRON_DARK },
    { geo: box, x: -2.72, y: 0.08, z: 0, sx: 0.2, sy: 0.1, sz: 1.98, color: IRON_DARK },
    { geo: box, x: 2.72, y: 0.08, z: 0, sx: 0.2, sy: 0.1, sz: 1.98, color: IRON_DARK }
  );
  // 7 forged iron grate bars spanning across the steps
  for (let i = -3; i <= 3; i++) {
    parts.push({ geo: box, x: i * 0.74, y: 0.09, z: 0, sx: 0.12, sy: 0.09, sz: 1.76, color: IRON });
  }
  const merged = mergeColoredParts(parts);
  box.dispose();
  return merged;
}

// 2 flanking copper oil bowls on the stair balustrades (~96 tris)
function buildOilTrapBowlsGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cyl = new THREE.CylinderGeometry(0.42, 0.24, 0.42, 6);
  const flame = new THREE.OctahedronGeometry(0.2, 0);

  const COPPER = 0xc96f36;
  const COPPER_RIM = 0xe89b54;
  const OIL = 0x261710;
  const FLAME = 0xff7a18;

  const sides = [-2.98, 2.98];
  for (let i = 0; i < sides.length; i++) {
    const sx = sides[i];
    parts.push(
      { geo: box, x: sx, y: 0.36, z: 0, sx: 0.48, sy: 0.74, sz: 0.48, color: 0x3b404a },
      { geo: cyl, x: sx, y: 0.88, z: 0, sx: 1, sy: 1, sz: 1, color: COPPER },
      { geo: box, x: sx, y: 1.09, z: 0, sx: 0.64, sy: 0.06, sz: 0.64, color: COPPER_RIM },
      { geo: box, x: sx, y: 1.11, z: 0, sx: 0.44, sy: 0.05, sz: 0.44, color: OIL },
      { geo: flame, x: sx, y: 1.32, z: 0, sx: 0.85, sy: 1.3, sz: 0.85, color: FLAME }
    );
  }
  const merged = mergeColoredParts(parts);
  box.dispose();
  cyl.dispose();
  flame.dispose();
  return merged;
}

// Animated 3D fire wall rising across the staircase on Oil Trap ignition (~72 tris)
function buildOilFlameWallGeometry() {
  const parts = [];
  const oct = new THREE.OctahedronGeometry(0.48, 0);
  for (let i = 0; i < 6; i++) {
    const fx = -2.25 + i * 0.9;
    const fz = (i % 2 === 0 ? -0.25 : 0.25);
    const col = i % 2 === 0 ? 0xff7a18 : 0xffbe2e;
    parts.push({ geo: oct, x: fx, y: 0.85, z: fz, sx: 0.9, sy: 1.85, sz: 0.75, color: col });
  }
  const merged = mergeColoredParts(parts);
  oct.dispose();
  return merged;
}

// NEW BUILDING 3: Frost Tower — White alabaster stone spire + floating spinning cyan ice crystal!
function buildFrostTowerBaseGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const oct = new THREE.CylinderGeometry(0.82, 1.05, 1, 6);

  const MARBLE_BASE = 0xc5d2e3;
  const MARBLE_LIGHT = 0xeff3fa;
  const MARBLE_MID = 0xdbe3f0;
  const ICE_TRIM = 0x4ddcff;
  const ICE_DEEP = 0x1ea8e8;

  // Grounding marble plinth + 6-sided alabaster tower shaft
  parts.push(
    { geo: box, x: 0, y: -0.05, z: 0, sx: 3.15, sy: 0.65, sz: 3.15, color: MARBLE_BASE },
    { geo: oct, x: 0, y: 1.25, z: 0, sx: 1.28, sy: 2.05, sz: 1.28, color: MARBLE_LIGHT },
    // Cyan ice energy collar band
    { geo: oct, x: 0, y: 2.15, z: 0, sx: 1.18, sy: 0.22, sz: 1.18, color: ICE_TRIM },
    // 4 tapered marble corner buttresses
    { geo: box, x: -1.16, y: 1.1, z: -1.16, ry: Math.PI / 4, sx: 0.44, sy: 2.0, sz: 0.44, color: MARBLE_MID },
    { geo: box, x: 1.16, y: 1.1, z: -1.16, ry: Math.PI / 4, sx: 0.44, sy: 2.0, sz: 0.44, color: MARBLE_MID },
    { geo: box, x: -1.16, y: 1.1, z: 1.16, ry: Math.PI / 4, sx: 0.44, sy: 2.0, sz: 0.44, color: MARBLE_MID },
    { geo: box, x: 1.16, y: 1.1, z: 1.16, ry: Math.PI / 4, sx: 0.44, sy: 2.0, sz: 0.44, color: MARBLE_MID },
    // 4 ornate top cradle prongs framing the floating ice crystal
    { geo: box, x: -0.78, y: 2.66, z: 0, rz: -0.26, sx: 0.22, sy: 0.85, sz: 0.24, color: MARBLE_LIGHT },
    { geo: box, x: 0.78, y: 2.66, z: 0, rz: 0.26, sx: 0.22, sy: 0.85, sz: 0.24, color: MARBLE_LIGHT },
    { geo: box, x: 0, y: 2.66, z: -0.78, rx: 0.26, sx: 0.24, sy: 0.85, sz: 0.22, color: MARBLE_LIGHT },
    { geo: box, x: 0, y: 2.66, z: 0.78, rx: -0.26, sx: 0.24, sy: 0.85, sz: 0.22, color: MARBLE_LIGHT },
    // Recessed frost core pedestal
    { geo: box, x: 0, y: 2.34, z: 0, sx: 0.9, sy: 0.16, sz: 0.9, color: ICE_DEEP }
  );

  const merged = mergeColoredParts(parts);
  box.dispose();
  oct.dispose();
  return merged;
}

// Floating rotating cyan ice crystal + twin orbiting mini shards (~32 tris)
function buildFrostCrystalGeometry() {
  const parts = [];
  const oct = new THREE.OctahedronGeometry(0.54, 0);
  parts.push(
    { geo: oct, x: 0, y: 0, z: 0, sx: 0.78, sy: 1.55, sz: 0.78, color: 0x62eeff },
    { geo: oct, x: 0.82, y: -0.15, z: 0, rz: 0.3, sx: 0.26, sy: 0.52, sz: 0.26, color: 0xb6f7ff },
    { geo: oct, x: -0.82, y: 0.15, z: 0, rz: -0.3, sx: 0.26, sy: 0.52, sz: 0.26, color: 0xb6f7ff }
  );
  const merged = mergeColoredParts(parts);
  oct.dispose();
  return merged;
}

// Spiked timber & iron barricade spanning x in [-3.1, +3.1] at z=1.1 (~216 tris)
function buildBarricadeGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const spike = new THREE.ConeGeometry(0.11, 0.72, 4);

  const WOOD_MAIN = 0x7d4f2c;
  const WOOD_DARK = 0x5c381d;
  const IRON = 0x3a414d;
  const STONE_PIER = 0xd6ba94;
  const SPIKE_TIP = 0xc5ccd6;

  parts.push(
    { geo: box, x: -2.98, y: 0.72, z: 0, sx: 0.56, sy: 1.48, sz: 0.74, color: STONE_PIER },
    { geo: box, x: 2.98, y: 0.72, z: 0, sx: 0.56, sy: 1.48, sz: 0.74, color: STONE_PIER },
    { geo: box, x: 0, y: 0.62, z: 0, sx: 5.56, sy: 1.18, sz: 0.34, color: WOOD_MAIN },
    { geo: box, x: 0, y: 0.36, z: 0, sx: 5.66, sy: 0.16, sz: 0.44, color: IRON },
    { geo: box, x: 0, y: 0.94, z: 0, sx: 5.66, sy: 0.16, sz: 0.44, color: IRON },
    { geo: box, x: 0, y: 0.64, z: 0, sx: 0.24, sy: 1.24, sz: 0.46, color: WOOD_DARK },
    { geo: box, x: -1.45, y: 0.64, z: 0, sx: 0.2, sy: 1.24, sz: 0.42, color: WOOD_DARK },
    { geo: box, x: 1.45, y: 0.64, z: 0, sx: 0.2, sy: 1.24, sz: 0.42, color: WOOD_DARK }
  );
  for (let i = 0; i < 8; i++) {
    const sx = -2.35 + i * (4.7 / 7);
    parts.push({
      geo: spike,
      x: sx,
      y: 0.78,
      z: 0.42,
      rx: 1.15,
      sx: 1,
      sy: 1,
      sz: 1,
      color: i % 2 === 0 ? SPIKE_TIP : WOOD_DARK,
    });
  }

  const merged = mergeColoredParts(parts);
  box.dispose();
  spike.dispose();
  return merged;
}

// Broken low barricade rubble stubs shown when barricade HP reaches 0 (~48 tris)
function buildBarricadeRubbleGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  parts.push(
    { geo: box, x: -2.98, y: 0.34, z: 0, sx: 0.56, sy: 0.68, sz: 0.74, color: 0xc5a882 },
    { geo: box, x: 2.98, y: 0.34, z: 0, sx: 0.56, sy: 0.68, sz: 0.74, color: 0xc5a882 },
    { geo: box, x: -1.1, y: 0.14, z: 0.1, ry: 0.24, sx: 1.4, sy: 0.24, sz: 0.36, color: 0x623b1e },
    { geo: box, x: 1.0, y: 0.13, z: -0.08, ry: -0.32, sx: 1.5, sy: 0.22, sz: 0.34, color: 0x57341a }
  );
  const merged = mergeColoredParts(parts);
  box.dispose();
  return merged;
}

// Catapult stone base platform (~24 tris)
function buildCatapultBaseGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  parts.push(
    { geo: box, x: 0, y: 0.2, z: 0, sx: 3.3, sy: 0.44, sz: 3.3, color: 0xc9ae89 },
    { geo: box, x: 0, y: 0.46, z: 0, sx: 2.96, sy: 0.12, sz: 2.96, color: 0xe4ceae }
  );
  const merged = mergeColoredParts(parts);
  box.dispose();
  return merged;
}

// Rotating catapult timber carriage + 4 wheels (~156 tris)
function buildCatapultTurretGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const wheel = new THREE.CylinderGeometry(0.42, 0.42, 0.16, 8);
  const OAK = 0x7c4e2a;
  const OAK_DARK = 0x59361b;
  const IRON = 0x3b424f;

  parts.push(
    { geo: box, x: -0.68, y: 0.44, z: 0, sx: 0.22, sy: 0.26, sz: 2.05, color: OAK },
    { geo: box, x: 0.68, y: 0.44, z: 0, sx: 0.22, sy: 0.26, sz: 2.05, color: OAK },
    { geo: box, x: 0, y: 0.44, z: -0.78, sx: 1.56, sy: 0.24, sz: 0.26, color: OAK_DARK },
    { geo: box, x: 0, y: 0.44, z: 0.78, sx: 1.56, sy: 0.24, sz: 0.26, color: OAK_DARK },
    { geo: box, x: -0.68, y: 1.12, z: 0.24, sx: 0.2, sy: 1.28, sz: 0.24, color: OAK },
    { geo: box, x: 0.68, y: 1.12, z: 0.24, sx: 0.2, sy: 1.28, sz: 0.24, color: OAK },
    { geo: box, x: 0, y: 1.66, z: 0.24, sx: 1.64, sy: 0.24, sz: 0.28, color: IRON }
  );
  const wheelPos = [
    [-0.86, 0.38, -0.68],
    [0.86, 0.38, -0.68],
    [-0.86, 0.38, 0.68],
    [0.86, 0.38, 0.68],
  ];
  for (let i = 0; i < wheelPos.length; i++) {
    parts.push({
      geo: wheel,
      x: wheelPos[i][0],
      y: wheelPos[i][1],
      z: wheelPos[i][2],
      rz: Math.PI / 2,
      sx: 1,
      sy: 1,
      sz: 1,
      color: OAK_DARK,
    });
  }

  const merged = mergeColoredParts(parts);
  box.dispose();
  wheel.dispose();
  return merged;
}

// Catapult throwing arm & cup (~24 tris)
function buildCatapultArmGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  parts.push(
    { geo: box, x: 0, y: 0.85, z: -0.1, rx: -0.25, sx: 0.18, sy: 1.85, sz: 0.18, color: 0x8b5830 },
    { geo: box, x: 0, y: 1.72, z: -0.38, sx: 0.54, sy: 0.24, sz: 0.54, color: 0x3f4654 }
  );
  const merged = mergeColoredParts(parts);
  box.dispose();
  return merged;
}

// Medieval Knight Barracks with pitched cobalt-blue shingle roof & golden ridge (~180 tris)
function buildBarracksGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const roofPrism = new THREE.CylinderGeometry(0.01, 1.0, 1, 4);

  const STONE_FOUND = 0xc5a882;
  const WALL = 0xebdac0;
  const TIMBER = 0x6f4727;
  const ROOF_BLUE = 0x1d62d8;
  const ROOF_GOLD = 0xffd23f;
  const DOOR = 0x2c221b;

  parts.push(
    { geo: box, x: 0, y: 0.18, z: 0, sx: 3.55, sy: 0.4, sz: 3.55, color: STONE_FOUND },
    { geo: box, x: 0, y: 1.08, z: 0, sx: 3.1, sy: 1.45, sz: 2.95, color: WALL },
    { geo: box, x: -1.5, y: 1.08, z: 1.42, sx: 0.22, sy: 1.48, sz: 0.22, color: TIMBER },
    { geo: box, x: 1.5, y: 1.08, z: 1.42, sx: 0.22, sy: 1.48, sz: 0.22, color: TIMBER },
    { geo: box, x: -1.5, y: 1.08, z: -1.42, sx: 0.22, sy: 1.48, sz: 0.22, color: TIMBER },
    { geo: box, x: 1.5, y: 1.08, z: -1.42, sx: 0.22, sy: 1.48, sz: 0.22, color: TIMBER },
    { geo: box, x: -1.56, y: 0.82, z: 0.1, sx: 0.14, sy: 0.96, sz: 0.88, color: DOOR },
    { geo: box, x: -1.62, y: 1.48, z: 0.1, sx: 0.1, sy: 0.38, sz: 0.34, color: ROOF_BLUE },
    { geo: roofPrism, x: 0, y: 2.42, z: 0, ry: Math.PI / 4, sx: 2.48, sy: 1.32, sz: 2.38, color: ROOF_BLUE },
    { geo: box, x: 0, y: 3.14, z: 0, sx: 0.26, sy: 0.28, sz: 0.26, color: ROOF_GOLD },
    { geo: box, x: -1.42, y: 2.55, z: 1.38, sx: 0.1, sy: 1.65, sz: 0.1, color: TIMBER }
  );

  const merged = mergeColoredParts(parts);
  box.dispose();
  roofPrism.dispose();
  return merged;
}

// Royal blue pennant flag (~24 tris)
function buildBannerFlagGeometry() {
  const parts = [];
  const box = new THREE.BoxGeometry(1, 1, 1);
  parts.push(
    { geo: box, x: 0.38, y: 0, z: 0, sx: 0.76, sy: 0.48, sz: 0.05, color: 0x1d6ff2 },
    { geo: box, x: 0.38, y: 0, z: 0, sx: 0.78, sy: 0.12, sz: 0.065, color: 0xffd23f }
  );
  const merged = mergeColoredParts(parts);
  box.dispose();
  return merged;
}

// --- Ultra-Clean High-Contrast Pad CanvasTexture (Bold Cost + Vector Building Icon, Zero Clutter!) ---

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawCrownCoinIcon(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#FFC820';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#B87000';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.fillStyle = '#F5B014';
  ctx.fill();

  const s = r * 0.46;
  ctx.beginPath();
  ctx.moveTo(-s, s * 0.52);
  ctx.lineTo(-s, -s * 0.34);
  ctx.lineTo(-s * 0.4, s * 0.06);
  ctx.lineTo(0, -s * 0.62);
  ctx.lineTo(s * 0.4, s * 0.06);
  ctx.lineTo(s, -s * 0.34);
  ctx.lineTo(s, s * 0.52);
  ctx.closePath();
  ctx.fillStyle = '#FFF6C2';
  ctx.fill();
  ctx.restore();
}

function drawPadTypeIcon(ctx, type, cx, cy, r, accent) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (type === 'archer_tower') {
    // Crisp battlements tower icon
    ctx.fillStyle = accent;
    ctx.fillRect(-r * 0.72, -r * 0.15, r * 1.44, r * 0.9);
    ctx.fillRect(-r * 0.78, -r * 0.65, r * 0.42, r * 0.52);
    ctx.fillRect(-r * 0.21, -r * 0.65, r * 0.42, r * 0.52);
    ctx.fillRect(r * 0.36, -r * 0.65, r * 0.42, r * 0.52);
  } else if (type === 'gold_mine') {
    // Stacked gleaming gold bars
    ctx.fillStyle = '#FFD23F';
    ctx.strokeStyle = '#9C5E00';
    ctx.lineWidth = 3;
    const drawBar = (bx, by) => {
      ctx.beginPath();
      ctx.moveTo(bx - r * 0.44, by + r * 0.22);
      ctx.lineTo(bx - r * 0.3, by - r * 0.22);
      ctx.lineTo(bx + r * 0.3, by - r * 0.22);
      ctx.lineTo(bx + r * 0.44, by + r * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    drawBar(-r * 0.38, r * 0.24);
    drawBar(r * 0.38, r * 0.24);
    drawBar(0, -r * 0.22);
  } else if (type === 'oil_trap') {
    // Bright stylized flame drop
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.88);
    ctx.quadraticCurveTo(r * 0.78, -r * 0.05, r * 0.52, r * 0.54);
    ctx.quadraticCurveTo(0, r * 0.92, -r * 0.52, r * 0.54);
    ctx.quadraticCurveTo(-r * 0.78, -r * 0.05, 0, -r * 0.88);
    ctx.closePath();
    ctx.fillStyle = '#FF7A18';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.28);
    ctx.quadraticCurveTo(r * 0.34, r * 0.16, 0, r * 0.56);
    ctx.quadraticCurveTo(-r * 0.34, r * 0.16, 0, -r * 0.28);
    ctx.closePath();
    ctx.fillStyle = '#FFE45E';
    ctx.fill();
  } else if (type === 'frost_tower') {
    // Crisp cyan ice crystal diamond
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.9);
    ctx.lineTo(r * 0.62, 0);
    ctx.lineTo(0, r * 0.9);
    ctx.lineTo(-r * 0.62, 0);
    ctx.closePath();
    ctx.fillStyle = '#5BE8FF';
    ctx.fill();
    ctx.strokeStyle = '#E0FAFF';
    ctx.lineWidth = 4;
    ctx.stroke();
  } else if (type === 'barricade') {
    // Fortified shield/gate
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r * 0.58);
    ctx.lineTo(r * 0.72, -r * 0.58);
    ctx.lineTo(r * 0.62, r * 0.22);
    ctx.lineTo(0, r * 0.82);
    ctx.lineTo(-r * 0.62, r * 0.22);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
  } else if (type === 'catapult') {
    // Fiery boulder arc
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = '#FF6E1A';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FFD23F';
    ctx.stroke();
  } else if (type === 'barracks') {
    // Crossed sword silhouette
    ctx.strokeStyle = accent;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-r * 0.58, r * 0.58);
    ctx.lineTo(r * 0.58, -r * 0.58);
    ctx.moveTo(-r * 0.58, -r * 0.58);
    ctx.lineTo(r * 0.58, r * 0.58);
    ctx.stroke();
  } else {
    // Keep crown
    ctx.beginPath();
    ctx.moveTo(-r * 0.76, r * 0.45);
    ctx.lineTo(-r * 0.76, -r * 0.35);
    ctx.lineTo(-r * 0.28, r * 0.05);
    ctx.lineTo(0, -r * 0.68);
    ctx.lineTo(r * 0.28, r * 0.05);
    ctx.lineTo(r * 0.76, -r * 0.35);
    ctx.lineTo(r * 0.76, r * 0.45);
    ctx.closePath();
    ctx.fillStyle = '#FFD23F';
    ctx.fill();
  }
  ctx.restore();
}

function drawPadTexture(pad, affordable) {
  const ctx = pad._padCtx;
  if (!ctx) return;
  const s = PAD_CANVAS_SIZE;
  ctx.clearRect(0, 0, s, s);

  const isUpgrade = pad.level >= 1;
  const padInset = 12;
  const boxSize = s - padInset * 2;
  const progress = pad.cost > 0 ? clamp(pad.paid / pad.cost, 0, 1) : 0;

  ctx.save();
  // 1) Crisp high-contrast dark obsidian plate (ultra-readable on sunlit sand!)
  drawRoundedRect(ctx, padInset, padInset, boxSize, boxSize, 26);
  ctx.fillStyle = affordable ? 'rgba(12, 16, 22, 0.88)' : 'rgba(16, 15, 18, 0.76)';
  ctx.fill();

  const borderColor = affordable
    ? '#C6FF2E'
    : pad.type === 'frost_tower'
      ? '#5BE8FF'
      : pad.type === 'oil_trap'
        ? '#FF8A2B'
        : isUpgrade
          ? '#FFD23F'
          : '#FFF3D4';
  ctx.lineWidth = affordable ? 12 : 8;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  // 2) Top visual indicator: clean vector icon (or bold ▲ УР.N on upgrades) — zero clutter!
  const fontFam = '"Arial Black", "Segoe UI", system-ui, sans-serif';
  if (isUpgrade) {
    const upTag = `▲ УР.${pad.type === 'keep_upgrade' ? pad.level + 2 : pad.level + 1}`;
    ctx.font = `900 32px ${fontFam}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#090B10';
    ctx.strokeText(upTag, s * 0.5, 62);
    ctx.fillStyle = affordable ? '#C6FF2E' : '#FFD23F';
    ctx.fillText(upTag, s * 0.5, 62);
  } else {
    drawPadTypeIcon(ctx, pad.type, s * 0.5, 64, 28, affordable ? '#C6FF2E' : '#70B8FF');
  }

  // 3) HUGE ultra-crisp bold white cost number + rich gold crown-coin
  const numText = String(Math.max(0, Math.ceil(pad.remaining)));
  ctx.font = `900 94px ${fontFam}`;
  const numW = ctx.measureText(numText).width;
  const coinR = 28;
  const gap = 10;
  const totalW = numW + gap + coinR * 2;
  const startX = (s - totalW) * 0.5;
  const centerY = 158;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 15;
  ctx.strokeStyle = '#080A0F';
  ctx.strokeText(numText, startX, centerY);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(numText, startX, centerY);

  drawCrownCoinIcon(ctx, startX + numW + gap + coinR, centerY - 2, coinR);

  // 4) Clean progress bar along bottom edge only when coins are pouring in
  if (progress > 0.001) {
    const barW = boxSize - 34;
    const barH = 14;
    const barX = padInset + 17;
    const barY = s - padInset - 26;
    drawRoundedRect(ctx, barX, barY, barW, barH, 7);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fill();
    drawRoundedRect(ctx, barX, barY, Math.max(12, barW * progress), barH, 7);
    ctx.fillStyle = '#FFC820';
    ctx.fill();
  }

  ctx.restore();
  if (pad._padTex) {
    pad._padTex.needsUpdate = true;
  }
}

function readPadDefsFromConfig() {
  const raw = CFG.PADS || CFG.default?.PADS;
  const cfgList = raw ? (Array.isArray(raw) ? raw : Object.values(raw)) : [];
  const fallbackById = new Map(DEFAULT_PADS.map((p) => [p.id, p]));
  const seen = new Set();
  const merged = [];

  for (let i = 0; i < cfgList.length; i++) {
    const item = cfgList[i];
    if (!item || !item.id) continue;
    seen.add(item.id);
    const fb = fallbackById.get(item.id) || {};
    const type = item.type || fb.type || 'archer_tower';
    const baseCost = Number.isFinite(item.cost) ? item.cost : (fb.cost ?? 25);
    const builtOnStart = item.builtOnStart !== undefined ? Boolean(item.builtOnStart) : Boolean(fb.builtOnStart);
    const maxLevel = Number.isFinite(item.maxLevel)
      ? item.maxLevel
      : fb.maxLevel ?? (type === 'keep_upgrade' ? 2 : 3);

    let costs;
    if (Array.isArray(item.costs) && item.costs.length >= maxLevel) {
      costs = item.costs.slice();
    } else if (Array.isArray(item.upgradeCosts) && item.upgradeCosts.length >= maxLevel) {
      costs = item.upgradeCosts.slice();
    } else if (Array.isArray(item.upgradeCosts)) {
      costs = [builtOnStart ? 0 : baseCost, ...item.upgradeCosts];
    } else if (fb.costs) {
      costs = fb.costs.slice();
    } else {
      costs = [builtOnStart ? 0 : baseCost, Math.round(baseCost * 1.55) + 10, Math.round(baseCost * 2.4) + 20];
    }

    merged.push({
      id: item.id,
      type,
      x: Number.isFinite(item.x) ? item.x : (fb.x ?? 0),
      y: Number.isFinite(item.y) ? item.y : (fb.y ?? 2.0),
      z: Number.isFinite(item.z) ? item.z : (fb.z ?? 0),
      upgradeOffset: item.upgradeOffset || fb.upgradeOffset || [0, -2.3],
      interactRadius: Number.isFinite(item.interactRadius) ? item.interactRadius : null,
      builtOnStart,
      cost: builtOnStart ? 0 : (costs[0] ?? baseCost),
      costs,
      maxLevel,
      label: item.ruName || item.label || fb.label || TYPE_LABEL_RU[type] || 'БАШНЯ',
      shortLabel: fb.label || TYPE_LABEL_RU[type] || item.label || 'БАШНЯ',
    });
  }

  // Ensure any v2 default pads not yet in config are still present seamlessly
  for (let i = 0; i < DEFAULT_PADS.length; i++) {
    const fb = DEFAULT_PADS[i];
    if (!seen.has(fb.id)) {
      merged.push({
        ...fb,
        costs: fb.costs.slice(),
        upgradeOffset: fb.upgradeOffset.slice(),
        interactRadius: null,
        shortLabel: fb.label,
      });
    }
  }
  return merged;
}

function getArcherStats(level) {
  const cfgTiers = CFG.TOWER_TIERS || CFG.default?.TOWER_TIERS;
  const src = cfgTiers?.archer_tower || cfgTiers?.archer;
  const idx = clamp(level, 1, 3);
  const fb = DEFAULT_ARCHER_STATS[idx];
  const entry = Array.isArray(src) ? (src[idx] || src[idx - 1]) : src?.[idx];
  if (!entry) return fb;
  const volleySize = Number.isFinite(entry.volleySize) && entry.volleySize > 0 ? entry.volleySize : 3;
  const cfgFireInterval = Number.isFinite(entry.fireInterval)
    ? Math.max(0.95, entry.fireInterval)
    : Number.isFinite(entry.fireRate) && entry.fireRate > 0
      ? clamp(9 / (volleySize * entry.fireRate * 1.15), 0.95, 1.48)
      : fb.fireInterval;
  return {
    range: Number.isFinite(entry.range) ? Math.max(entry.range, fb.range - 1.0) : fb.range,
    fireInterval: cfgFireInterval,
    damage: Number.isFinite(entry.damage) ? entry.damage : fb.damage,
    arrowSpeed: Number.isFinite(entry.arrowSpeed) ? entry.arrowSpeed : fb.arrowSpeed,
    multi: Number.isFinite(entry.multi) ? entry.multi : (entry.fireArrows ? 3 : fb.multi),
    color: entry.color ?? (entry.fireArrows ? 0xff7a1f : fb.color),
    flaming: entry.flaming !== undefined
      ? Boolean(entry.flaming)
      : entry.fireArrows !== undefined
        ? Boolean(entry.fireArrows)
        : fb.flaming,
  };
}

function getCatapultStats(level) {
  const cfgTiers = CFG.TOWER_TIERS || CFG.default?.TOWER_TIERS;
  const src = cfgTiers?.catapult;
  const idx = clamp(level, 1, 3);
  const fb = DEFAULT_CATAPULT_STATS[idx];
  const entry = Array.isArray(src) ? (src[idx] || src[idx - 1]) : src?.[idx];
  if (!entry) return fb;
  return {
    range: Number.isFinite(entry.range) ? entry.range : fb.range,
    cooldown: Number.isFinite(entry.cooldown)
      ? entry.cooldown
      : Number.isFinite(entry.fireInterval)
        ? entry.fireInterval
        : Number.isFinite(entry.fireRate) && entry.fireRate > 0
          ? 1 / entry.fireRate
          : fb.cooldown,
    damage: Number.isFinite(entry.damage) ? entry.damage : fb.damage,
    aoeRadius: Number.isFinite(entry.aoeRadius)
      ? entry.aoeRadius
      : Number.isFinite(entry.radius)
        ? entry.radius
        : fb.aoeRadius,
    boulderSpeed: Number.isFinite(entry.boulderSpeed) ? entry.boulderSpeed : 18 + idx * 2,
    shots: Number.isFinite(entry.shots) ? entry.shots : fb.shots,
  };
}

function getGoldMineStats(level) {
  const cfgTiers = CFG.TOWER_TIERS || CFG.default?.TOWER_TIERS;
  const src = cfgTiers?.gold_mine;
  const idx = clamp(level, 1, 3);
  const fb = DEFAULT_GOLD_MINE_STATS[idx];
  const entry = Array.isArray(src) ? (src[idx] || src[idx - 1]) : src?.[idx];
  if (!entry) return fb;
  return {
    interval: Number.isFinite(entry.interval) && entry.interval > 0.5
      ? entry.interval
      : Number.isFinite(entry.dropInterval) && entry.dropInterval > 0.5
        ? entry.dropInterval
        : fb.interval,
    coinsPerDrop: Number.isFinite(entry.coinsPerDrop)
      ? entry.coinsPerDrop
      : Number.isFinite(entry.coins)
        ? entry.coins
        : Number.isFinite(entry.amount)
          ? entry.amount
          : fb.coinsPerDrop,
  };
}

function getOilTrapStats(level) {
  const cfgTiers = CFG.TOWER_TIERS || CFG.default?.TOWER_TIERS;
  const src = cfgTiers?.oil_trap;
  const idx = clamp(level, 1, 3);
  const fb = DEFAULT_OIL_TRAP_STATS[idx];
  const entry = Array.isArray(src) ? (src[idx] || src[idx - 1]) : src?.[idx];
  if (!entry) return fb;
  return {
    cooldown: Number.isFinite(entry.cooldown)
      ? entry.cooldown
      : Number.isFinite(entry.interval)
        ? entry.interval
        : fb.cooldown,
    damage: Number.isFinite(entry.damage) ? entry.damage : fb.damage,
    burnDps: Number.isFinite(entry.burnDps) ? entry.burnDps : fb.burnDps,
    burnDuration: Number.isFinite(entry.burnDuration) ? entry.burnDuration : fb.burnDuration,
    radius: Number.isFinite(entry.radius)
      ? entry.radius
      : Number.isFinite(entry.aoeRadius)
        ? entry.aoeRadius
        : fb.radius,
  };
}

function getFrostTowerStats(level) {
  const cfgTiers = CFG.TOWER_TIERS || CFG.default?.TOWER_TIERS;
  const src = cfgTiers?.frost_tower;
  const idx = clamp(level, 1, 3);
  const fb = DEFAULT_FROST_STATS[idx];
  const entry = Array.isArray(src) ? (src[idx] || src[idx - 1]) : src?.[idx];
  if (!entry) return fb;
  return {
    range: Number.isFinite(entry.range) ? entry.range : fb.range,
    cooldown: Number.isFinite(entry.cooldown)
      ? entry.cooldown
      : Number.isFinite(entry.fireRate) && entry.fireRate > 0
        ? 1 / entry.fireRate
        : fb.cooldown,
    damage: Number.isFinite(entry.damage) ? entry.damage : fb.damage,
    slowRadius: Number.isFinite(entry.slowRadius)
      ? entry.slowRadius
      : Number.isFinite(entry.aoeRadius)
        ? entry.aoeRadius
        : fb.slowRadius,
    slowFactor: Number.isFinite(entry.slowFactor) ? entry.slowFactor : fb.slowFactor,
    slowDuration: Number.isFinite(entry.slowDuration) ? entry.slowDuration : fb.slowDuration,
  };
}

function getBarricadeTier(level) {
  const cfgTiers = CFG.TOWER_TIERS || CFG.default?.TOWER_TIERS;
  const src = cfgTiers?.barricade;
  const idx = clamp(level, 0, 3);
  if (idx === 0) return { maxHp: 0, spikesDamage: 0 };
  const entry = Array.isArray(src) ? (src[idx] || src[idx - 1]) : src?.[idx];
  const maxHp = entry && Number.isFinite(entry.maxHp)
    ? entry.maxHp
    : entry && Number.isFinite(entry.hp)
      ? entry.hp
      : (DEFAULT_BARRICADE_HP[idx] || 350);
  const spikesDamage = entry && Number.isFinite(entry.spikesDamage) ? entry.spikesDamage : idx * 8;
  return { maxHp, spikesDamage };
}

function getKeepUpgradeTier(padLevel) {
  const cfgTiers = CFG.TOWER_TIERS || CFG.default?.TOWER_TIERS;
  const src = cfgTiers?.keep_upgrade;
  const idx = clamp(padLevel, 1, 2);
  const entry = Array.isArray(src) ? (src[idx] || src[idx - 1]) : src?.[idx];
  if (entry) return entry;
  return idx === 1
    ? { keepLevel: 2, keepMaxHp: 480, healAmount: 220, kingDamageMult: 1.35, magnetBonus: 1.4 }
    : { keepLevel: 3, keepMaxHp: 720, healAmount: 360, kingDamageMult: 1.75, magnetBonus: 2.8 };
}

function getBarracksKnightsForLevel(level) {
  const cfgTiers = CFG.TOWER_TIERS || CFG.default?.TOWER_TIERS;
  const src = cfgTiers?.barracks;
  const idx = clamp(level, 0, 3);
  if (idx === 0) return 0;
  const entry = Array.isArray(src) ? (src[idx] || src[idx - 1]) : src?.[idx];
  if (entry && Number.isFinite(entry.maxKnights)) return entry.maxKnights;
  if (entry && Number.isFinite(entry.knights)) return entry.knights;
  return DEFAULT_BARRACKS_KNIGHTS[idx] || 6;
}

export function createTowers({ scene, state, events, map } = {}) {
  const mobile = isMobileRuntime();
  const root = new THREE.Group();
  root.name = 'throne_towers_root';
  if (scene) scene.add(root);

  // Shared low-poly vertex-colored geometries (<= 5,800 tris even with ALL 10 buildings built!)
  const archerGeo = buildBlueArcherGeometry();
  const goldHelmGeo = buildGoldHelmetGeometry();
  const archerTowerGeo = buildArcherTowerGeometry();
  const towerLv2Geo = buildTowerLv2TrimGeometry();
  const towerLv3Geo = buildTowerLv3BrazierGeometry();
  const goldMineBaseGeo = buildGoldMineBaseGeometry();
  const goldWheelGeo = buildGoldWheelGeometry();
  const goldMineUpGeo = buildGoldMineUpgradeGeometry();
  const oilGrateGeo = buildOilTrapGrateGeometry();
  const oilBowlsGeo = buildOilTrapBowlsGeometry();
  const oilFlameWallGeo = buildOilFlameWallGeometry();
  const frostBaseGeo = buildFrostTowerBaseGeometry();
  const frostCrystalGeo = buildFrostCrystalGeometry();
  const barricadeGeo = buildBarricadeGeometry();
  const barricadeRubbleGeo = buildBarricadeRubbleGeometry();
  const catapultBaseGeo = buildCatapultBaseGeometry();
  const catapultTurretGeo = buildCatapultTurretGeometry();
  const catapultArmGeo = buildCatapultArmGeometry();
  const boulderGeo = new THREE.OctahedronGeometry(0.32, 0);
  const barracksGeo = buildBarracksGeometry();
  const bannerFlagGeo = buildBannerFlagGeometry();
  const padPlaneGeo = new THREE.PlaneGeometry(1, 1);
  const hpBarGeo = new THREE.PlaneGeometry(1, 1);

  const structureMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const barricadeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const archerMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const goldHelmMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3b2600 });
  const frostCrystalMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x15799e });
  const fireBoulderMat = new THREE.MeshBasicMaterial({ color: 0xff6e1a });
  const flameWallMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const hpBgMat = new THREE.MeshBasicMaterial({ color: 0x161214, side: THREE.DoubleSide });
  const hpFillMat = new THREE.MeshBasicMaterial({ color: 0x52e065, side: THREE.DoubleSide });

  // ONE shared InstancedMesh for ALL blue archers across ALL built archer towers!
  const archerInstMesh = new THREE.InstancedMesh(archerGeo, archerMat, MAX_ARCHERS);
  archerInstMesh.frustumCulled = false;
  archerInstMesh.castShadow = false;
  archerInstMesh.receiveShadow = false;
  archerInstMesh.count = 0;
  root.add(archerInstMesh);

  // Tiny shared InstancedMesh for Lv2/Lv3 golden helmets
  const helmInstMesh = new THREE.InstancedMesh(goldHelmGeo, goldHelmMat, MAX_ARCHERS);
  helmInstMesh.frustumCulled = false;
  helmInstMesh.castShadow = false;
  helmInstMesh.receiveShadow = false;
  helmInstMesh.count = 0;
  root.add(helmInstMesh);

  // Pre-allocated scratch math objects (zero GC per frame!)
  const _dummy = new THREE.Object3D();
  const _flashCol = new THREE.Color();
  const _redCol = new THREE.Color(0xff4433);

  const archerUnits = [];
  const padDefs = readPadDefsFromConfig();
  const pads = [];
  const padsById = new Map();
  let barricadePad = null;
  let barracksPad = null;
  let elapsed = 0;

  function configureShadow(mesh) {
    mesh.castShadow = !mobile;
    mesh.receiveShadow = !mobile;
    return mesh;
  }

  function createPadMarker(pad) {
    let canvas = null;
    let ctx = null;
    let tex = null;
    if (typeof document !== 'undefined') {
      canvas = document.createElement('canvas');
      canvas.width = PAD_CANVAS_SIZE;
      canvas.height = PAD_CANVAS_SIZE;
      ctx = canvas.getContext && canvas.getContext('2d');
      if (ctx) {
        tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
      }
    }

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(padPlaneGeo, mat);
    mesh.rotation.x = pad.type === 'oil_trap' ? -Math.PI / 2 + STAIR_SLOPE_RAD : -Math.PI / 2;
    mesh.renderOrder = 2;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    root.add(mesh);

    pad._padCanvas = canvas;
    pad._padCtx = ctx;
    pad._padTex = tex;
    pad._padMat = mat;
    pad._padMesh = mesh;
  }

  function buildStructureMeshes(pad) {
    const structGroup = new THREE.Group();
    structGroup.position.set(pad.buildX, pad.buildY, pad.buildZ);
    structGroup.visible = false;
    root.add(structGroup);
    pad._structGroup = structGroup;

    if (pad.type === 'archer_tower') {
      const baseMesh = configureShadow(new THREE.Mesh(archerTowerGeo, structureMat));
      const lv2Mesh = configureShadow(new THREE.Mesh(towerLv2Geo, structureMat));
      const lv3Mesh = new THREE.Mesh(towerLv3Geo, structureMat);
      lv3Mesh.castShadow = false;
      lv3Mesh.receiveShadow = false;
      lv2Mesh.visible = false;
      lv3Mesh.visible = false;

      const bannerPivot = new THREE.Group();
      bannerPivot.position.set(1.56, 3.18, -1.56);
      const bannerMesh = new THREE.Mesh(bannerFlagGeo, structureMat);
      bannerMesh.castShadow = false;
      bannerPivot.add(bannerMesh);

      structGroup.add(baseMesh, lv2Mesh, lv3Mesh, bannerPivot);
      pad._lv2Mesh = lv2Mesh;
      pad._lv3Mesh = lv3Mesh;
      pad._bannerPivot = bannerPivot;

      pad._archerSlots = [];
      let slotIdx = 0;
      for (let r = -1; r <= 1; r++) {
        for (let c = -1; c <= 1; c++) {
          const unit = {
            pad,
            localX: c * ARCHER_GRID_SPACING,
            localZ: r * ARCHER_GRID_SPACING,
            x: pad.buildX + c * ARCHER_GRID_SPACING,
            y: pad.buildY + ARCHER_DECK_Y,
            z: pad.buildZ + r * ARCHER_GRID_SPACING,
            yaw: 0,
            fireTimer: 0.12 + slotIdx * 0.15 + (pad.buildX > 0 ? 0.05 : 0.11),
            shotCount: slotIdx,
            recoil: 0,
            active: false,
          };
          pad._archerSlots.push(unit);
          archerUnits.push(unit);
          slotIdx++;
        }
      }
    } else if (pad.type === 'gold_mine') {
      const baseMesh = configureShadow(new THREE.Mesh(goldMineBaseGeo, structureMat));
      const wheelPivot = new THREE.Group();
      wheelPivot.position.set(1.58, 1.05, -0.35);
      const wheelMesh = new THREE.Mesh(goldWheelGeo, goldHelmMat);
      wheelMesh.castShadow = false;
      wheelPivot.add(wheelMesh);

      const upMesh = new THREE.Mesh(goldMineUpGeo, goldHelmMat);
      upMesh.castShadow = false;
      upMesh.visible = false;

      structGroup.add(baseMesh, wheelPivot, upMesh);
      pad._wheelPivot = wheelPivot;
      pad._mineUpMesh = upMesh;
      pad._mineTimer = 1.6;
      pad._minePulse = 0;
    } else if (pad.type === 'oil_trap') {
      const grateMesh = new THREE.Mesh(oilGrateGeo, structureMat);
      grateMesh.rotation.x = STAIR_SLOPE_RAD;
      grateMesh.position.y = 0.06;
      grateMesh.castShadow = false;
      grateMesh.receiveShadow = false;

      const bowlsMesh = configureShadow(new THREE.Mesh(oilBowlsGeo, structureMat));
      const flameWall = new THREE.Mesh(oilFlameWallGeo, flameWallMat);
      flameWall.position.y = 0.1;
      flameWall.visible = false;
      flameWall.castShadow = false;
      flameWall.receiveShadow = false;

      structGroup.add(grateMesh, bowlsMesh, flameWall);
      pad._flameWall = flameWall;
      pad._trapCooldown = 0.4;
      pad._flameTimer = 0;
    } else if (pad.type === 'frost_tower') {
      const baseMesh = configureShadow(new THREE.Mesh(frostBaseGeo, structureMat));
      const crystalPivot = new THREE.Group();
      crystalPivot.position.set(0, 3.35, 0);
      const crystalMesh = new THREE.Mesh(frostCrystalGeo, frostCrystalMat);
      crystalMesh.castShadow = false;
      crystalMesh.receiveShadow = false;
      crystalPivot.add(crystalMesh);

      structGroup.add(baseMesh, crystalPivot);
      pad._crystalPivot = crystalPivot;
      pad._frostCooldown = 0.45;
      pad._frostPulse = 0;
    } else if (pad.type === 'barricade') {
      const intactMesh = configureShadow(new THREE.Mesh(barricadeGeo, barricadeMat));
      const rubbleMesh = new THREE.Mesh(barricadeRubbleGeo, structureMat);
      rubbleMesh.visible = false;

      const hpGroup = new THREE.Group();
      hpGroup.position.set(0, 2.05, 0);
      hpGroup.rotation.x = -0.55;
      hpGroup.visible = false;
      const hpBg = new THREE.Mesh(hpBarGeo, hpBgMat);
      hpBg.scale.set(2.4, 0.24, 1);
      const hpFill = new THREE.Mesh(hpBarGeo, hpFillMat);
      hpFill.position.z = 0.02;
      hpFill.scale.set(2.3, 0.16, 1);
      hpGroup.add(hpBg, hpFill);

      structGroup.add(intactMesh, rubbleMesh, hpGroup);
      pad._intactMesh = intactMesh;
      pad._rubbleMesh = rubbleMesh;
      pad._hpGroup = hpGroup;
      pad._hpFill = hpFill;
      barricadePad = pad;
    } else if (pad.type === 'catapult') {
      const baseMesh = configureShadow(new THREE.Mesh(catapultBaseGeo, structureMat));
      const turretGroup = new THREE.Group();
      turretGroup.position.set(0, 0.5, 0);
      const carriageMesh = configureShadow(new THREE.Mesh(catapultTurretGeo, structureMat));
      const armPivot = new THREE.Group();
      armPivot.position.set(0, 0.62, 0.25);
      const armMesh = configureShadow(new THREE.Mesh(catapultArmGeo, structureMat));
      const loadedBoulder = new THREE.Mesh(boulderGeo, fireBoulderMat);
      loadedBoulder.position.set(0, 1.92, -0.38);
      armPivot.add(armMesh, loadedBoulder);
      turretGroup.add(carriageMesh, armPivot);
      structGroup.add(baseMesh, turretGroup);

      pad._turretGroup = turretGroup;
      pad._armPivot = armPivot;
      pad._loadedBoulder = loadedBoulder;
      pad._catapultYaw = 0.5;
      pad._fireCooldown = 0.6;
      pad._armAnim = 0;
      pad._queuedSecondShot = 0;
    } else if (pad.type === 'barracks') {
      const hallMesh = configureShadow(new THREE.Mesh(barracksGeo, structureMat));
      const bannerPivot = new THREE.Group();
      bannerPivot.position.set(-1.42, 3.16, 1.38);
      const bannerMesh = new THREE.Mesh(bannerFlagGeo, structureMat);
      bannerPivot.add(bannerMesh);
      structGroup.add(hallMesh, bannerPivot);
      pad._bannerPivot = bannerPivot;
      barracksPad = pad;
    }
  }

  function syncPadPositionAndVisibility(pad) {
    const isMaxed = pad.level >= pad.maxLevel;
    const isUpgrade = pad.level >= 1;
    const isStairPad = pad.type === 'barricade' || pad.type === 'oil_trap';

    if (isUpgrade && !isMaxed) {
      pad.x = pad.buildX + pad.upgradeOffset[0];
      pad.z = pad.buildZ + pad.upgradeOffset[1];
      pad.y = typeof map?.getGroundY === 'function' ? map.getGroundY(pad.x, pad.z) : pad.buildY;
      pad.radius = pad.type === 'oil_trap' ? 1.8 : 2.2;
      pad._padScale = pad.type === 'oil_trap' ? 2.0 : 2.15;
    } else {
      pad.x = pad.buildX;
      pad.z = pad.buildZ;
      pad.y = pad.buildY;
      pad.radius = isStairPad ? 1.85 : 2.3;
      pad._padScale = isStairPad ? 2.2 : 3.0;
    }

    if (pad._padMesh) {
      pad._padMesh.visible = !isMaxed;
      const yLift = pad.type === 'oil_trap' ? 0.16 : 0.045;
      pad._padMesh.position.set(pad.x, pad.y + yLift, pad.z);
      pad._padMesh.scale.set(pad._padScale, pad._padScale, 1);
    }

    if (pad._structGroup) {
      pad._structGroup.visible = pad.level >= 1 && pad.type !== 'keep_upgrade';
    }

    if (pad.type === 'archer_tower') {
      if (pad._lv2Mesh) pad._lv2Mesh.visible = pad.level >= 2;
      if (pad._lv3Mesh) pad._lv3Mesh.visible = pad.level >= 3;
      const active = pad.level >= 1;
      for (let i = 0; i < pad._archerSlots.length; i++) {
        pad._archerSlots[i].active = active;
      }
    } else if (pad.type === 'gold_mine') {
      if (pad._mineUpMesh) pad._mineUpMesh.visible = pad.level >= 2;
    } else if (pad.type === 'barricade') {
      if (pad._intactMesh) pad._intactMesh.visible = pad.level >= 1 && pad.hp > 0;
      if (pad._rubbleMesh) pad._rubbleMesh.visible = pad.level >= 1 && pad.hp <= 0;
      updateBarricadeHpVisual(pad);
    }
  }

  function refreshPadCanvas(pad, force = false) {
    if (pad.level >= pad.maxLevel) return;
    const coins = Number.isFinite(state?.coins) ? state.coins : 0;
    const affordable = coins >= pad.remaining && pad.remaining > 0;
    const key = `${pad.level}|${Math.ceil(pad.remaining)}|${pad.paid}|${affordable ? 1 : 0}`;
    if (force || key !== pad._lastRenderKey) {
      pad._lastRenderKey = key;
      pad._affordable = affordable;
      drawPadTexture(pad, affordable);
    }
  }

  function updateBarricadeHpVisual(pad) {
    if (!pad || pad.type !== 'barricade' || !pad._hpGroup) return;
    const show = pad.level >= 1 && pad.hp > 0 && pad.hp < pad.maxHp;
    pad._hpGroup.visible = show;
    if (show && pad._hpFill) {
      const ratio = clamp(pad.hp / Math.max(1, pad.maxHp), 0.02, 1);
      pad._hpFill.scale.x = 2.3 * ratio;
      pad._hpFill.position.x = -2.3 * 0.5 * (1 - ratio);
      hpFillMat.color.setHex(ratio > 0.5 ? 0x52e065 : ratio > 0.25 ? 0xffbf2e : 0xff3b3b);
    }
  }

  function getHpMultiplier() {
    const m = state?.barricadeHpMult ?? state?.keepHpMult ?? state?.metaKeepMult ?? 1;
    return Number.isFinite(m) && m > 0 ? m : 1;
  }

  function getTowerFireRateMult() {
    const meta = state?.archerFireRateMult ?? state?.towerFireRateMult ?? state?.metaArchersMult ?? 1;
    const rally = (state?.rallyTimer || 0) > 0 ? 1.45 : 1;
    return (Number.isFinite(meta) && meta > 0 ? meta : 1) * rally;
  }

  function repairBarricade(combatFx = null) {
    if (!barricadePad || barricadePad.level < 1) return false;
    const tier = getBarricadeTier(barricadePad.level);
    const maxHp = Math.round(tier.maxHp * getHpMultiplier());
    const wasDamaged = barricadePad.hp < maxHp;
    barricadePad.maxHp = maxHp;
    barricadePad.hp = maxHp;
    barricadePad.spikesDamage = tier.spikesDamage;
    if (barricadePad._intactMesh) barricadePad._intactMesh.visible = true;
    if (barricadePad._rubbleMesh) barricadePad._rubbleMesh.visible = false;
    updateBarricadeHpVisual(barricadePad);
    if (wasDamaged) {
      barricadePad._popAnim = 0.65;
      combatFx?.spawnBurst?.(barricadePad.buildX, barricadePad.buildY + 0.9, barricadePad.buildZ, 0xffd23f, 10);
    }
    return wasDamaged;
  }

  function damageBarricade(dmg, combatFx = null) {
    if (!barricadePad || barricadePad.level < 1 || barricadePad.hp <= 0) return 0;
    const amount = Number.isFinite(dmg) && dmg > 0 ? dmg : 0;
    if (amount <= 0) return barricadePad.hp;

    barricadePad.hp = Math.max(0, barricadePad.hp - amount);
    barricadePad._hitFlash = 1.0;
    updateBarricadeHpVisual(barricadePad);

    if (barricadePad.hp <= 0) {
      if (barricadePad._intactMesh) barricadePad._intactMesh.visible = false;
      if (barricadePad._rubbleMesh) barricadePad._rubbleMesh.visible = true;
      combatFx?.spawnBurst?.(barricadePad.buildX, barricadePad.buildY + 0.8, barricadePad.buildZ, 0x8b5a2b, 18);
      combatFx?.spawnSlashRing?.(barricadePad.buildX, barricadePad.buildY + 0.15, barricadePad.buildZ, 2.8, 0xff4d4d);
    }
    return barricadePad.hp;
  }

  function completePadStage(pad, combatFx = null, silent = false) {
    if (!pad || pad.level >= pad.maxLevel) return false;
    pad.level += 1;
    const isInitialBuild = pad.level === 1;

    if (pad.level < pad.maxLevel) {
      const nextCost = pad.costs[pad.level] ?? Math.round((pad.cost || 35) * 1.65);
      pad.cost = nextCost;
      pad.remaining = nextCost;
      pad.paid = 0;
    } else {
      pad.cost = 0;
      pad.remaining = 0;
      pad.paid = 0;
    }
    pad._pourAccum = 0;
    pad._dwellTimer = 0;
    pad._cooldownTimer = silent ? 0 : 1.0;

    if (pad.type === 'barricade') {
      const tier = getBarricadeTier(pad.level);
      pad.maxHp = Math.round(tier.maxHp * getHpMultiplier());
      pad.hp = pad.maxHp;
      pad.spikesDamage = tier.spikesDamage;
    } else if (pad.type === 'gold_mine') {
      pad._mineTimer = 1.2;
    } else if (pad.type === 'oil_trap') {
      pad._trapCooldown = 0.25;
    } else if (pad.type === 'frost_tower') {
      pad._frostCooldown = 0.35;
    } else if (pad.type === 'keep_upgrade') {
      const tier = getKeepUpgradeTier(pad.level);
      const newKeepLv = tier.keepLevel || (pad.level + 1);
      if (state) {
        state.keepLevel = Math.max(state.keepLevel || 1, newKeepLv);
        const targetMax = Math.round((tier.keepMaxHp || 480) * getHpMultiplier());
        state.keepMaxHp = Math.max(state.keepMaxHp || 300, targetMax);
        state.keepHp = Math.min(
          state.keepMaxHp,
          (Number.isFinite(state.keepHp) ? state.keepHp : state.keepMaxHp) + (tier.healAmount || 220)
        );
        if (Number.isFinite(tier.kingDamageMult)) {
          state.keepDamageMult = tier.kingDamageMult;
        }
        if (Number.isFinite(tier.magnetBonus)) {
          state.keepMagnetBonus = tier.magnetBonus;
        }
      }
      map?.setKeepLevel?.(newKeepLv);
    }

    syncPadPositionAndVisibility(pad);
    refreshPadCanvas(pad, true);

    if (!silent) {
      pad._popAnim = 1.0;
      const fxX = pad.type === 'keep_upgrade' ? -5.5 : pad.buildX;
      const fxY = pad.type === 'keep_upgrade' ? 2.6 : pad.buildY + 1.0;
      const fxZ = pad.type === 'keep_upgrade' ? -7.5 : pad.buildZ;
      const burstCol =
        pad.type === 'frost_tower' ? 0x5be8ff : pad.type === 'oil_trap' ? 0xff7a18 : 0xffd23f;
      combatFx?.spawnBurst?.(fxX, fxY, fxZ, burstCol, 20);
      combatFx?.spawnSlashRing?.(fxX, pad.buildY + 0.12, fxZ, 3.2, 0xc6ff2e);

      const evName = isInitialBuild && pad.type !== 'keep_upgrade' ? 'pad:built' : 'pad:upgraded';
      const payload = {
        id: pad.id,
        type: pad.type,
        level: pad.type === 'keep_upgrade' ? pad.level + 1 : pad.level,
        label: pad.label,
        x: fxX,
        y: fxY,
        z: fxZ,
      };
      events?.emit?.(evName, payload);
      if (pad.type === 'keep_upgrade' && isInitialBuild) {
        events?.emit?.('pad:built', payload);
      }
    }

    return true;
  }

  function initPads() {
    for (let i = 0; i < padDefs.length; i++) {
      const def = padDefs[i];
      const groundY =
        Number.isFinite(def.y)
          ? def.y
          : typeof map?.getGroundY === 'function'
            ? map.getGroundY(def.x, def.z)
            : 2.0;

      const pad = {
        id: def.id,
        type: def.type,
        label: def.label,
        shortLabel: def.shortLabel || def.label,
        buildX: def.x,
        buildY: groundY,
        buildZ: def.z,
        upgradeOffset: def.upgradeOffset || [0, -2.3],
        interactRadius: def.interactRadius || null,
        builtOnStart: Boolean(def.builtOnStart),
        x: def.x,
        y: groundY,
        z: def.z,
        radius: def.interactRadius || 2.3,
        level: 0,
        maxLevel: def.maxLevel,
        costs: def.costs.slice(),
        cost: def.costs[0] ?? def.cost ?? 25,
        remaining: def.costs[0] ?? def.cost ?? 25,
        paid: 0,
        hp: 0,
        maxHp: 0,
        spikesDamage: 0,
        _pourAccum: 0,
        _dwellTimer: 0,
        _cooldownTimer: 0,
        _popAnim: 0,
        _hitFlash: 0,
        _affordable: false,
        _lastRenderKey: '',
        _padScale: 3.0,
        _archerSlots: [],
      };

      createPadMarker(pad);
      buildStructureMeshes(pad);
      pads.push(pad);
      padsById.set(pad.id, pad);
    }
  }

  function resetAllPads() {
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      pad.level = 0;
      pad.cost = pad.costs[0] ?? 25;
      pad.remaining = pad.cost;
      pad.paid = 0;
      pad.hp = 0;
      pad.maxHp = 0;
      pad._pourAccum = 0;
      pad._dwellTimer = 0;
      pad._cooldownTimer = 0;
      pad._popAnim = 0;
      pad._hitFlash = 0;
      pad._lastRenderKey = '';

      if (pad._structGroup) {
        pad._structGroup.scale.set(1, 1, 1);
      }
      if (pad.type === 'catapult') {
        pad._fireCooldown = 0.5;
        pad._armAnim = 0;
        pad._queuedSecondShot = 0;
        if (pad._armPivot) pad._armPivot.rotation.x = 0;
        if (pad._loadedBoulder) pad._loadedBoulder.visible = true;
      } else if (pad.type === 'gold_mine') {
        pad._mineTimer = 1.6;
        pad._minePulse = 0;
      } else if (pad.type === 'oil_trap') {
        pad._trapCooldown = 0.4;
        pad._flameTimer = 0;
        if (pad._flameWall) pad._flameWall.visible = false;
      } else if (pad.type === 'frost_tower') {
        pad._frostCooldown = 0.45;
        pad._frostPulse = 0;
      }
      for (let a = 0; a < pad._archerSlots.length; a++) {
        const u = pad._archerSlots[a];
        u.active = false;
        u.recoil = 0;
        u.yaw = 0;
        u.fireTimer = 0.08 + a * 0.14;
      }

      if (pad.builtOnStart) {
        completePadStage(pad, null, true);
      } else {
        syncPadPositionAndVisibility(pad);
        refreshPadCanvas(pad, true);
      }
    }
    syncArcherInstances(0);
  }

  // Subscribe cleanly to wave:clear -> auto-repair barricade between waves!
  const unsubWaveClear = events?.on?.('wave:clear', () => {
    repairBarricade(null);
  });

  function extractTargetCoords(target) {
    if (!target) return null;
    const tx = Number.isFinite(target.x) ? target.x : target.pos?.x;
    const tz = Number.isFinite(target.z) ? target.z : target.pos?.z;
    if (!Number.isFinite(tx) || !Number.isFinite(tz)) return null;
    const ty = Number.isFinite(target.y)
      ? target.y
      : Number.isFinite(target.pos?.y)
        ? target.pos.y
        : typeof map?.getGroundY === 'function'
          ? map.getGroundY(tx, tz)
          : 0;
    return { x: tx, y: ty, z: tz, idx: target.idx, isBoss: Boolean(target.isBoss) };
  }

  function updateArchers(dt, horde, combatFx, hasFireBlessing) {
    const rateMult = getTowerFireRateMult();
    for (let p = 0; p < pads.length; p++) {
      const pad = pads[p];
      if (pad.type !== 'archer_tower' || pad.level < 1) continue;

      const stats = getArcherStats(pad.level);
      const isFlaming = stats.flaming || hasFireBlessing;
      const arrowColor = isFlaming ? 0xff7a1f : stats.color;
      const slots = pad._archerSlots;

      const rawTarget = horde?.getNearestTarget?.(pad.buildX, pad.buildZ, stats.range);
      const target = extractTargetCoords(rawTarget);

      for (let i = 0; i < slots.length; i++) {
        const u = slots[i];
        if (!u.active) continue;
        if (u.recoil > 0) {
          u.recoil = Math.max(0, u.recoil - dt * 5.2);
        }

        if (target) {
          const desiredYaw = Math.atan2(target.x - u.x, target.z - u.z);
          let diff = desiredYaw - u.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          u.yaw += diff * Math.min(1, dt * 12);

          u.fireTimer -= dt * rateMult;
          if (u.fireTimer <= 0) {
            u.fireTimer = stats.fireInterval * (0.86 + ((u.shotCount * 37) % 28) * 0.01);
            u.shotCount += 1;
            u.recoil = 1.0;

            const isTripleBurst = stats.multi >= 3 && u.shotCount % 3 === 0;
            const volleyCount = isTripleBurst ? 3 : 1;
            for (let v = 0; v < volleyCount; v++) {
              // v === 0 is always the center arrow (homes on Boss/primary target); v = 1,2 fan into surrounding horde
              const spreadOffset = v === 0 ? 0 : (v === 1 ? -1.25 : 1.25);
              const ox = (v === 0 ? 0 : Math.cos(u.yaw) * spreadOffset) + ((u.shotCount % 3) - 1) * 0.2;
              const oz = v === 0 ? 0 : -Math.sin(u.yaw) * spreadOffset;
              combatFx?.spawnArrow?.({
                x: u.x,
                y: u.y + 0.72,
                z: u.z,
                tx: target.x + ox,
                ty: target.y + 0.65,
                tz: target.z + oz,
                damage: stats.damage,
                speed: stats.arrowSpeed,
                color: arrowColor,
                flaming: isFlaming,
                isFire: isFlaming,
                fire: isFlaming,
                targetIdx: v === 0 ? target.idx : -1,
                isBoss: Boolean(target.isBoss) && v === 0,
                source: 'tower',
              });
            }
            events?.emit?.('arrow:fire', {
              x: u.x,
              y: u.y + 0.72,
              z: u.z,
              level: pad.level,
            });
          }
        } else if (u.fireTimer > 0.25) {
          u.fireTimer = Math.max(0.15, u.fireTimer - dt);
        }
      }
    }
  }

  function syncArcherInstances(timeNow) {
    let bodyIdx = 0;
    let helmIdx = 0;
    for (let i = 0; i < archerUnits.length; i++) {
      const u = archerUnits[i];
      if (!u.active || bodyIdx >= MAX_ARCHERS) continue;

      const pad = u.pad;
      const sx = pad._structGroup ? pad._structGroup.scale.x : 1;
      const sy = pad._structGroup ? pad._structGroup.scale.y : 1;
      const sz = pad._structGroup ? pad._structGroup.scale.z : 1;

      const bob = Math.sin(timeNow * 4.5 + i * 1.1) * 0.03 + u.recoil * 0.14;
      const px = pad.buildX + u.localX * sx;
      const py = pad.buildY + ARCHER_DECK_Y * sy + bob;
      const pz = pad.buildZ + u.localZ * sz;

      _dummy.position.set(px, py, pz);
      _dummy.rotation.set(-u.recoil * 0.24, u.yaw, 0);
      _dummy.scale.set(sx, sy * (1 + u.recoil * 0.08), sz);
      _dummy.updateMatrix();
      archerInstMesh.setMatrixAt(bodyIdx, _dummy.matrix);
      bodyIdx++;

      if (pad.level >= 2 && helmIdx < MAX_ARCHERS) {
        helmInstMesh.setMatrixAt(helmIdx, _dummy.matrix);
        helmIdx++;
      }
    }
    archerInstMesh.count = bodyIdx;
    helmInstMesh.count = helmIdx;
    if (bodyIdx > 0) archerInstMesh.instanceMatrix.needsUpdate = true;
    if (helmIdx > 0) helmInstMesh.instanceMatrix.needsUpdate = true;
  }

  function updateCatapults(dt, horde, combatFx, blastMult) {
    const rateMult = getTowerFireRateMult();
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad.type !== 'catapult' || pad.level < 1) continue;

      const stats = getCatapultStats(pad.level);
      const effRadius = stats.aoeRadius * blastMult;

      if (pad._armAnim > 0) {
        pad._armAnim = Math.max(0, pad._armAnim - dt * 2.2);
        const t = 1 - pad._armAnim;
        const angle = t < 0.22 ? (t / 0.22) * 1.1 : 1.1 - ((t - 0.22) / 0.78) * 1.32;
        if (pad._armPivot) pad._armPivot.rotation.x = angle;
        if (pad._loadedBoulder) pad._loadedBoulder.visible = t > 0.65;
      } else {
        if (pad._armPivot) pad._armPivot.rotation.x = -0.22;
        if (pad._loadedBoulder) pad._loadedBoulder.visible = true;
      }

      const rawTarget =
        horde?.getDensestCluster?.(pad.buildX, pad.buildZ, stats.range) ||
        horde?.getNearestTarget?.(pad.buildX, pad.buildZ, stats.range);
      const target = extractTargetCoords(rawTarget);

      if (target) {
        const desiredYaw = Math.atan2(target.x - pad.buildX, target.z - pad.buildZ);
        let diff = desiredYaw - pad._catapultYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        pad._catapultYaw += diff * Math.min(1, dt * 4.5);
        if (pad._turretGroup) pad._turretGroup.rotation.y = pad._catapultYaw;

        if (pad._queuedSecondShot > 0) {
          pad._queuedSecondShot -= dt;
          if (pad._queuedSecondShot <= 0) {
            combatFx?.spawnBoulder?.({
              x: pad.buildX,
              y: pad.buildY + 2.45,
              z: pad.buildZ,
              tx: target.x + (Math.random() - 0.5) * 2.2,
              ty: target.y,
              tz: target.z + (Math.random() - 0.5) * 2.2,
              damage: stats.damage * 0.85,
              radius: effRadius,
              aoeRadius: effRadius,
              speed: stats.boulderSpeed,
              color: 0xff5a18,
            });
          }
        }

        pad._fireCooldown -= dt * rateMult;
        if (pad._fireCooldown <= 0) {
          pad._fireCooldown = stats.cooldown;
          pad._armAnim = 1.0;
          combatFx?.spawnBoulder?.({
            x: pad.buildX,
            y: pad.buildY + 2.45,
            z: pad.buildZ,
            tx: target.x,
            ty: target.y,
            tz: target.z,
            damage: stats.damage,
            radius: effRadius,
            aoeRadius: effRadius,
            speed: stats.boulderSpeed,
            color: 0xff6e1a,
          });
          if (stats.shots >= 2) {
            pad._queuedSecondShot = 0.32;
          }
        }
      }
    }
  }

  function updateGoldMines(dt, combatFx) {
    const isPlayingWave = !state || (state.phase === 'playing' && (state.waveRestTimer || 0) <= 0);
    const rateMult = (state?.rallyTimer || 0) > 0 ? 1.45 : 1.0;

    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad.type !== 'gold_mine' || pad.level < 1) continue;

      const stats = getGoldMineStats(pad.level);

      // Spin golden mint wheel continuously (faster on higher tiers & Rally!)
      if (pad._wheelPivot) {
        pad._wheelPivot.rotation.x += dt * (1.8 + pad.level * 0.65) * rateMult;
      }

      if (pad._minePulse > 0) {
        pad._minePulse = Math.max(0, pad._minePulse - dt * 4.5);
        if (pad._popAnim <= 0 && pad._structGroup) {
          const p = Math.sin(pad._minePulse * Math.PI) * 0.08;
          pad._structGroup.scale.set(1 + p, 1 - p * 0.6, 1 + p);
        }
      }

      if (!isPlayingWave) continue;

      pad._mineTimer -= dt * rateMult;
      if (pad._mineTimer <= 0) {
        pad._mineTimer = stats.interval;
        pad._minePulse = 1.0;

        const totalGold = stats.coinsPerDrop;
        // Split into 4..7 lively physical gold coins summing to exact +4 / +8 / +14!
        const pieces = totalGold <= 4 ? totalGold : totalGold <= 8 ? 4 : 7;
        const baseVal = Math.floor(totalGold / pieces);
        let remainder = totalGold - baseVal * pieces;

        for (let k = 0; k < pieces; k++) {
          const val = baseVal + (remainder > 0 ? 1 : 0);
          if (remainder > 0) remainder--;
          const spreadAngle = -0.85 + (k / Math.max(1, pieces - 1)) * 1.7;
          const dist = 1.8 + (k % 2) * 0.55;
          const cx = pad.buildX + Math.sin(spreadAngle) * dist;
          const cz = pad.buildZ + Math.cos(spreadAngle) * dist;
          const cy = (typeof map?.getGroundY === 'function' ? map.getGroundY(cx, cz) : pad.buildY) + 0.55;
          combatFx?.spawnCoin?.(cx, cy, cz, val);
        }

        combatFx?.spawnBurst?.(pad.buildX, pad.buildY + 1.25, pad.buildZ + 0.8, 0xffd23f, 8);
        events?.emit?.('mine:drop', {
          id: pad.id,
          level: pad.level,
          amount: totalGold,
          coins: totalGold,
          x: pad.buildX,
          y: pad.buildY + 1.4,
          z: pad.buildZ,
        });
      }
    }
  }

  function updateOilTraps(dt, horde, combatFx, blastMult) {
    const rateMult = (state?.rallyTimer || 0) > 0 ? 1.35 : 1.0;

    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad.type !== 'oil_trap' || pad.level < 1) continue;

      const stats = getOilTrapStats(pad.level);

      // Flickering 3D flame wall visual when active
      if (pad._flameTimer > 0) {
        pad._flameTimer = Math.max(0, pad._flameTimer - dt);
        if (pad._flameWall) {
          pad._flameWall.visible = pad._flameTimer > 0;
          const fade = clamp(pad._flameTimer / 0.95, 0, 1);
          const flicker = 0.88 + Math.sin(elapsed * 32 + i) * 0.16;
          pad._flameWall.scale.set(1, Math.max(0.15, fade * flicker), 1);
          flameWallMat.opacity = Math.min(0.95, fade * 1.15);
        }
      } else if (pad._flameWall && pad._flameWall.visible) {
        pad._flameWall.visible = false;
      }

      if (pad._trapCooldown > 0) {
        pad._trapCooldown = Math.max(0, pad._trapCooldown - dt * rateMult);
        continue;
      }

      // Only ignite when enemies are actually stepping onto the stairs!
      const rawTarget = horde?.getNearestTarget?.(pad.buildX, pad.buildZ, stats.radius + 0.35);
      if (!rawTarget) continue;

      pad._trapCooldown = stats.cooldown;
      pad._flameTimer = 0.95;

      const effRadius = stats.radius * blastMult;
      horde?.damageArea?.(pad.buildX, pad.buildZ, effRadius, stats.damage, 2.2, combatFx);
      horde?.applyBurn?.(pad.buildX, pad.buildZ, effRadius + 0.3, stats.burnDps, stats.burnDuration);

      if (typeof combatFx?.spawnFlameWave === 'function') {
        combatFx.spawnFlameWave(pad.buildX, pad.buildY + 0.1, pad.buildZ, 5.8);
      } else {
        combatFx?.spawnSlashRing?.(pad.buildX, pad.buildY + 0.18, pad.buildZ, effRadius, 0xff7a18);
      }
      combatFx?.spawnBurst?.(pad.buildX, pad.buildY + 0.5, pad.buildZ, 0xff7a18, 16);

      events?.emit?.('trap:ignite', {
        id: pad.id,
        level: pad.level,
        damage: stats.damage,
        x: pad.buildX,
        y: pad.buildY + 0.8,
        z: pad.buildZ,
      });
    }
  }

  function updateFrostTowers(dt, horde, combatFx) {
    const rateMult = getTowerFireRateMult();

    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad.type !== 'frost_tower' || pad.level < 1) continue;

      const stats = getFrostTowerStats(pad.level);

      if (pad._frostPulse > 0) {
        pad._frostPulse = Math.max(0, pad._frostPulse - dt * 4.0);
      }

      // Spin & gently bob floating cyan crystal above the marble spire!
      if (pad._crystalPivot) {
        pad._crystalPivot.rotation.y += dt * (1.7 + pad.level * 0.45 + pad._frostPulse * 4.5);
        pad._crystalPivot.position.y = 3.35 + Math.sin(elapsed * 3.4 + i) * 0.18 + pad._frostPulse * 0.25;
        const cs = 1 + pad.level * 0.08 + pad._frostPulse * 0.22;
        pad._crystalPivot.scale.set(cs, cs, cs);
      }

      pad._frostCooldown -= dt * rateMult;
      if (pad._frostCooldown > 0) continue;

      const rawTarget =
        horde?.getDensestCluster?.(pad.buildX, pad.buildZ, stats.range) ||
        horde?.getNearestTarget?.(pad.buildX, pad.buildZ, stats.range);
      const target = extractTargetCoords(rawTarget);
      if (!target) continue;

      pad._frostCooldown = stats.cooldown;
      pad._frostPulse = 1.0;

      const fx = pad.buildX;
      const fy = pad.buildY + 3.45;
      const fz = pad.buildZ;

      if (typeof combatFx?.spawnFrostOrb === 'function') {
        combatFx.spawnFrostOrb({
          fromX: fx,
          fromY: fy,
          fromZ: fz,
          x: fx,
          y: fy,
          z: fz,
          targetX: target.x,
          targetZ: target.z,
          tx: target.x,
          ty: target.y + 0.4,
          tz: target.z,
          dmg: stats.damage,
          damage: stats.damage,
          slowRadius: stats.slowRadius,
          radius: stats.slowRadius,
          slowFactor: stats.slowFactor,
          slowDuration: stats.slowDuration,
          level: pad.level,
        });
      } else {
        // Fallback if combatFx.spawnFrostOrb isn't mocked
        horde?.damageArea?.(target.x, target.z, stats.slowRadius, stats.damage, 1.5, combatFx);
        horde?.applySlow?.(target.x, target.z, stats.slowRadius, stats.slowFactor, stats.slowDuration);
        combatFx?.spawnSlashRing?.(target.x, target.y + 0.15, target.z, stats.slowRadius, 0x5be8ff);
        combatFx?.spawnBurst?.(target.x, target.y + 0.6, target.z, 0x5be8ff, 12);
        events?.emit?.('frost:hit', { x: target.x, y: target.y + 0.6, z: target.z, level: pad.level });
      }
    }
  }

  function updatePadInteractions(dt, kingPos, combatFx) {
    const canSpend = !state || state.phase === 'playing';
    const kx = kingPos ? kingPos.x : state?.kingX;
    const kz = kingPos ? kingPos.z : state?.kingZ;
    const ky = kingPos && Number.isFinite(kingPos.y) ? kingPos.y : 2.0;
    const hasKing = Number.isFinite(kx) && Number.isFinite(kz);

    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];

      // Spring pop-out animation on build / upgrade / repair
      if (pad._popAnim > 0) {
        pad._popAnim = Math.max(0, pad._popAnim - dt * 2.25);
        const t = 1 - pad._popAnim;
        const overshoot = Math.sin(t * Math.PI * 2.2) * Math.exp(-t * 3.6) * 0.28;
        const baseGrow = Math.min(1, t * 4.5);
        const sy = Math.max(0.08, baseGrow + overshoot);
        const sXZ = Math.max(0.45, 1 + overshoot * 0.45);
        if (pad._structGroup) {
          pad._structGroup.scale.set(sXZ, sy, sXZ);
        }
      } else if (pad._structGroup && pad._structGroup.scale.y !== 1 && !(pad.type === 'gold_mine' && pad._minePulse > 0)) {
        pad._structGroup.scale.set(1, 1, 1);
      }

      // Banner wind flutter
      if (pad._bannerPivot && pad.level >= 1) {
        pad._bannerPivot.rotation.y = Math.sin(elapsed * 3.8 + i * 1.7) * 0.22;
        pad._bannerPivot.rotation.z = Math.sin(elapsed * 5.1 + i) * 0.06;
      }

      // Barricade hit flash decay
      if (pad.type === 'barricade' && pad._hitFlash > 0) {
        pad._hitFlash = Math.max(0, pad._hitFlash - dt * 6.5);
        _flashCol.setHex(0xffffff).lerp(_redCol, pad._hitFlash * 0.55);
        barricadeMat.color.copy(_flashCol);
        if (pad._hitFlash <= 0.001) {
          barricadeMat.color.setHex(0xffffff);
        }
      }

      if (pad.level >= pad.maxLevel) continue;

      refreshPadCanvas(pad, false);

      // Gentle scale/opacity pulse when player can afford the pad!
      if (pad._padMesh && pad._padMesh.visible) {
        const pulse = pad._affordable ? 1 + Math.sin(elapsed * 6.2 + i) * 0.048 : 1.0;
        const s = pad._padScale * pulse;
        pad._padMesh.scale.set(s, s, 1);
        pad._padMat.opacity = pad._affordable ? 0.94 + Math.sin(elapsed * 6.2 + i) * 0.06 : 0.88;
      }

      if (pad._cooldownTimer > 0) {
        pad._cooldownTimer = Math.max(0, pad._cooldownTimer - dt);
      }

      if (!canSpend || !hasKing || pad.remaining <= 0 || pad._cooldownTimer > 0) {
        pad._pourAccum = 0;
        pad._dwellTimer = 0;
        continue;
      }

      const dx = kx - pad.x;
      const dz = kz - pad.z;
      const distSq = dx * dx + dz * dz;
      const inRange = distSq <= pad.radius * pad.radius;

      if (!inRange || !state || (state.coins || 0) <= 0) {
        pad._dwellTimer = 0;
        pad._pourAccum = Math.max(0, pad._pourAccum - dt * 6);
        continue;
      }

      // Brief dwell grace so sprinting down stairs across pad_barricade / pad_oil_trap never steals coins!
      const isStairPad = pad.type === 'barricade' || pad.type === 'oil_trap';
      if (pad.level === 0 || pad.type === 'oil_trap') {
        const dwellReq = isStairPad && pad.paid === 0 ? 0.36 : 0.22;
        if (pad._dwellTimer < dwellReq) {
          pad._dwellTimer += dt;
          continue;
        }
      }

      // Pour coins smoothly at 18/sec from King into pad!
      pad._pourAccum += dt * POUR_RATE_PER_SEC;
      let spentThisFrame = false;
      while (pad._pourAccum >= 1 && state.coins > 0 && pad.remaining > 0) {
        pad._pourAccum -= 1;
        state.coins = Math.max(0, Math.floor(state.coins) - 1);
        pad.paid += 1;
        pad.remaining -= 1;
        spentThisFrame = true;

        combatFx?.spawnSpendCoin?.(kx, ky + 1.05, kz, pad.x, pad.y + 0.35, pad.z);
        events?.emit?.('pad:coin_in', {
          id: pad.id,
          type: pad.type,
          remaining: pad.remaining,
          paid: pad.paid,
          cost: pad.cost,
          x: pad.x,
          y: pad.y,
          z: pad.z,
        });

        if (pad.remaining <= 0) {
          completePadStage(pad, combatFx, false);
          break;
        }
      }

      if (spentThisFrame && pad.level < pad.maxLevel) {
        refreshPadCanvas(pad, false);
      }
    }
  }

  function update(dt, kingPos, horde, combatFx, blessingMods = null) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const stepDt = Math.min(dt, 0.1);
    elapsed += stepDt;

    const mods = blessingMods || state?.blessingMods || null;
    const hasFireBlessing = Boolean(
      mods?.fireArrows ||
        (Array.isArray(state?.activeBlessings) && state.activeBlessings.includes('fire_arrows'))
    );
    const blastMult =
      Number.isFinite(mods?.blastRadiusMult) && mods.blastRadiusMult > 0
        ? mods.blastRadiusMult
        : Number.isFinite(state?.blastRadiusMult) && state.blastRadiusMult > 0
          ? state.blastRadiusMult
          : 1.0;

    updatePadInteractions(stepDt, kingPos, combatFx);
    updateArchers(stepDt, horde, combatFx, hasFireBlessing);
    updateCatapults(stepDt, horde, combatFx, blastMult);
    updateGoldMines(stepDt, combatFx);
    updateOilTraps(stepDt, horde, combatFx, blastMult);
    updateFrostTowers(stepDt, horde, combatFx);
    syncArcherInstances(elapsed);
  }

  function forceBuild(padId, combatFx = null) {
    let pad = padId ? padsById.get(padId) : null;
    if (!pad && !padId) {
      pad = pads.find((p) => p.level < p.maxLevel) || null;
    }
    if (!pad) return null;
    const ok = completePadStage(pad, combatFx, false);
    if (!ok) return null;
    syncArcherInstances(elapsed);
    return {
      id: pad.id,
      type: pad.type,
      level: pad.level,
      maxLevel: pad.maxLevel,
      built: pad.level >= 1,
    };
  }

  const barricadeHandle = {
    id: 'pad_barricade',
    active: false,
    alive: false,
    built: false,
    x: 0,
    y: 2.0,
    z: 1.1,
    minX: -3.1,
    maxX: 3.1,
    halfWidth: 3.1,
    width: 6.2,
    depth: 0.72,
    hp: 0,
    maxHp: 0,
    spikesDamage: 0,
    level: 0,
    takeDamage(dmg, combatFx) {
      const rem = damageBarricade(dmg, combatFx);
      this.hp = rem;
      this.alive = rem > 0;
      this.active = rem > 0;
      return rem;
    },
    hit(dmg, combatFx) {
      return this.takeDamage(dmg, combatFx);
    },
    damage(dmg, combatFx) {
      return this.takeDamage(dmg, combatFx);
    },
    repair(combatFx) {
      return repairBarricade(combatFx);
    },
  };

  function getBarricade() {
    if (!barricadePad || barricadePad.level < 1 || barricadePad.hp <= 0) {
      return null;
    }
    barricadeHandle.active = true;
    barricadeHandle.alive = true;
    barricadeHandle.built = true;
    barricadeHandle.x = barricadePad.buildX;
    barricadeHandle.y = barricadePad.buildY;
    barricadeHandle.z = barricadePad.buildZ;
    barricadeHandle.hp = barricadePad.hp;
    barricadeHandle.maxHp = barricadePad.maxHp;
    barricadeHandle.spikesDamage = barricadePad.spikesDamage || 0;
    barricadeHandle.level = barricadePad.level;
    return barricadeHandle;
  }

  function getMaxKnights() {
    if (!barracksPad || barracksPad.level < 1) return 0;
    return getBarracksKnightsForLevel(barracksPad.level);
  }

  function getPads() {
    const out = [];
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      out.push({
        id: p.id,
        type: p.type,
        label: p.label,
        x: p.x,
        y: p.y,
        z: p.z,
        buildX: p.buildX,
        buildY: p.buildY,
        buildZ: p.buildZ,
        level: p.level,
        maxLevel: p.maxLevel,
        built: p.level >= 1,
        canUpgrade: p.level < p.maxLevel,
        cost: p.cost,
        remaining: p.remaining,
        paid: p.paid,
        radius: p.radius,
        affordable: p._affordable,
      });
    }
    return out;
  }

  function getBuiltCount() {
    let count = 0;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i].level >= 1) count++;
    }
    return count;
  }

  function reset() {
    elapsed = 0;
    barricadeMat.color.setHex(0xffffff);
    resetAllPads();
  }

  function dispose() {
    if (typeof unsubWaveClear === 'function') {
      unsubWaveClear();
    }
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p._padTex) p._padTex.dispose();
      if (p._padMat) p._padMat.dispose();
    }
    if (scene) scene.remove(root);

    archerGeo.dispose();
    goldHelmGeo.dispose();
    archerTowerGeo.dispose();
    towerLv2Geo.dispose();
    towerLv3Geo.dispose();
    goldMineBaseGeo.dispose();
    goldWheelGeo.dispose();
    goldMineUpGeo.dispose();
    oilGrateGeo.dispose();
    oilBowlsGeo.dispose();
    oilFlameWallGeo.dispose();
    frostBaseGeo.dispose();
    frostCrystalGeo.dispose();
    barricadeGeo.dispose();
    barricadeRubbleGeo.dispose();
    catapultBaseGeo.dispose();
    catapultTurretGeo.dispose();
    catapultArmGeo.dispose();
    boulderGeo.dispose();
    barracksGeo.dispose();
    bannerFlagGeo.dispose();
    padPlaneGeo.dispose();
    hpBarGeo.dispose();

    structureMat.dispose();
    barricadeMat.dispose();
    archerMat.dispose();
    goldHelmMat.dispose();
    frostCrystalMat.dispose();
    fireBoulderMat.dispose();
    flameWallMat.dispose();
    hpBgMat.dispose();
    hpFillMat.dispose();
  }

  initPads();
  resetAllPads();

  return {
    update,
    forceBuild,
    getBarricade,
    getMaxKnights,
    getPads,
    getBuiltCount,
    repairBarricade,
    reset,
    dispose,
  };
}
