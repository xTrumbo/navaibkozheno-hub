// Bridge Rush — Shootable Tire Stacks, Armored Crates & Explosive Barrels
// Iconic mobile-ad lane obstacles with live-countdown HP plaque, holographic reward pickup & debris burst.

import * as THREE from '../../vendor/three.module.min.js';
import { BRIDGE, COLORS, WEAPONS, MEME_BUFFS } from '../config.js';

const VALID_STYLES = new Set(['tires', 'barrel', 'crate']);

const STYLE_ALIASES = {
  tires: 'tires',
  tire: 'tires',
  stack: 'tires',
  tires_stack: 'tires',
  barrel: 'barrel',
  drum: 'barrel',
  explosive: 'barrel',
  red_barrel: 'barrel',
  crate: 'crate',
  box: 'crate',
  armored: 'crate',
  armored_crate: 'crate',
};

const WEAPON_SHORT_LABELS = {
  pistol: 'ПИСТОЛЕТ',
  smg: 'SMG',
  shotgun: 'ДРОБОВИК',
  gold_minigun: 'ЗОЛ. МИНИГАН',
  flamethrower: 'ОГНЕМЁТ',
  plasma_laser: 'ПЛАЗМА-ЛАЗЕР',
  rocket_launcher: 'РАКЕТНИЦА',
};

const BUFF_SHORT_LABELS = {
  giant_bullets: 'ГИГАНТ ПУЛИ',
  mini_tank: 'МИНИ-ТАНК',
  battle_drone: 'БОЕВОЙ ДРОН',
  frenzy_x3: '×3 БЕЗУМИЕ',
};

const MAX_DEBRIS = 160;
const BARREL_VISUAL_SCALE = 1.12;
const LOW_HP_THRESHOLD = 0.40;
const HIT_CHIP_COOLDOWN = 0.045;
const HIT_FLASH_COOLDOWN = 0.15;
const FALLBACK_SQUAD_COLLIDE_Z_MIN = 0.65;
const FALLBACK_SQUAD_COLLIDE_Z_MAX = 2.3;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function colorToHexCss(colorValue, fallback = '#FFD23F') {
  if (typeof colorValue === 'string' && colorValue.trim()) return colorValue;
  if (typeof colorValue === 'number' && Number.isFinite(colorValue)) {
    return '#' + (colorValue & 0xffffff).toString(16).padStart(6, '0');
  }
  return fallback;
}

function createRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Shared subtle rubber tread CanvasTexture so black stacked tires have sculpted 3D detail under sunlight.
 */
function createTireTreadTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1e232c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Diagonal chevron rubber treads
  ctx.strokeStyle = '#303846';
  ctx.lineWidth = 8;
  for (let x = -64; x < canvas.width + 64; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 20, 64);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }

  // Subtle darker grooves
  ctx.strokeStyle = '#12151b';
  ctx.lineWidth = 4;
  for (let x = -53; x < canvas.width + 64; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 20, 64);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }

  // Sidewall subtle rib lines
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(0, 14, canvas.width, 6);
  ctx.fillRect(0, 108, canvas.width, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  if ('SRGBColorSpace' in THREE) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shared dark industrial hazard-stripe CanvasTexture for oil drum caution bands.
 */
function createHazardTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#d69c1c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#16181f';
  for (let x = -64; x < canvas.width + 64; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 18, 0);
    ctx.lineTo(x + 36, 64);
    ctx.lineTo(x + 18, 64);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle grime & top/bottom metallic edge seams
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(0, 0, canvas.width, 5);
  ctx.fillRect(0, canvas.height - 5, canvas.width, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  if ('SRGBColorSpace' in THREE) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Merges static transformed BufferGeometry parts into one clean single-draw-call BufferGeometry.
 */
function mergePartGeometries(parts) {
  const prepared = [];
  let totalVerts = 0;
  const posVec = new THREE.Vector3();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const scaleVec = new THREE.Vector3();
  const mat = new THREE.Matrix4();

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p || !p.geo) continue;
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    p.geo.dispose?.();

    posVec.set(p.x || 0, p.y || 0, p.z || 0);
    euler.set(p.rx || 0, p.ry || 0, p.rz || 0);
    quat.setFromEuler(euler);
    scaleVec.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
    mat.compose(posVec, quat, scaleVec);
    g.applyMatrix4(mat);

    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    const posAttr = g.attributes.position;
    if (!posAttr || posAttr.count === 0) {
      g.dispose?.();
      continue;
    }
    totalVerts += posAttr.count;
    prepared.push(g);
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let vOffset = 0;
  for (let i = 0; i < prepared.length; i++) {
    const g = prepared[i];
    const posAttr = g.attributes.position;
    const normAttr = g.attributes.normal;
    const uvAttr = g.attributes.uv;
    const count = posAttr.count;

    positions.set(posAttr.array, vOffset * 3);
    if (normAttr) {
      normals.set(normAttr.array, vOffset * 3);
    }
    if (uvAttr) {
      uvs.set(uvAttr.array, vOffset * 2);
    }
    vOffset += count;
    g.dispose?.();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Sculpted heavy off-road rubber tire with 18 raised 3D radial tread lugs & sidewall beads.
 */
function buildSculptedTireGeometry() {
  const parts = [
    // Core thick tire torus carcass
    { geo: new THREE.TorusGeometry(0.84, 0.30, 10, 20), rx: Math.PI * 0.5 },
    // Molded upper & lower sidewall rim beads
    { geo: new THREE.TorusGeometry(0.60, 0.052, 6, 18), y: 0.22, rx: Math.PI * 0.5 },
    { geo: new THREE.TorusGeometry(0.60, 0.052, 6, 18), y: -0.22, rx: Math.PI * 0.5 },
  ];

  // 16 bold raised radial off-road tread lugs around outer circumference + upper/lower shoulder blocks
  const lugCount = 16;
  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const tilt = i % 2 === 0 ? 0.22 : -0.22;

    // Main outer radial tread lug block (chunky & unmistakable on mobile)
    parts.push({
      geo: new THREE.BoxGeometry(0.125, 0.34, 0.19),
      x: cos * 1.13,
      y: 0,
      z: sin * 1.13,
      ry: -a,
      rx: tilt,
    });
    // Upper shoulder tread tooth (highly legible from overhead 3/4 camera!)
    parts.push({
      geo: new THREE.BoxGeometry(0.155, 0.09, 0.16),
      x: cos * 1.03,
      y: 0.21,
      z: sin * 1.03,
      ry: -a,
      rz: -0.34,
    });
    // Lower shoulder tread tooth
    parts.push({
      geo: new THREE.BoxGeometry(0.155, 0.09, 0.16),
      x: cos * 1.03,
      y: -0.21,
      z: sin * 1.03,
      ry: -a,
      rz: 0.34,
    });
  }

  return mergePartGeometries(parts);
}

/**
 * Dark gunmetal 5-spoke deep-dish alloy wheel hub with outer bead lip & lug nuts.
 */
function buildTireAlloyHubGeometry() {
  const parts = [
    // Deep-dish inner wheel barrel
    { geo: new THREE.CylinderGeometry(0.55, 0.55, 0.28, 16), y: 0 },
    // Upper & lower alloy rim bead rings
    { geo: new THREE.TorusGeometry(0.56, 0.045, 6, 18), y: 0.155, rx: Math.PI * 0.5 },
    { geo: new THREE.TorusGeometry(0.56, 0.045, 6, 18), y: -0.155, rx: Math.PI * 0.5 },
    // Recessed center hub boss
    { geo: new THREE.CylinderGeometry(0.18, 0.21, 0.36, 10), y: 0.01 },
  ];

  // 5 sculpted alloy spokes + 5 hex lug nuts
  const spokes = 5;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    parts.push({
      geo: new THREE.BoxGeometry(0.36, 0.065, 0.092),
      x: cos * 0.35,
      y: 0.14,
      z: sin * 0.35,
      ry: -a,
    });
    parts.push({
      geo: new THREE.CylinderGeometry(0.026, 0.026, 0.055, 6),
      x: cos * 0.12,
      y: 0.20,
      z: sin * 0.12,
    });
  }

  return mergePartGeometries(parts);
}

/**
 * Industrial ribbed crimson-iron 55-gallon oil drum shell with pressed swage ribs & recessed top head.
 */
function buildOilDrumShellGeometry() {
  return mergePartGeometries([
    // Main heavy rolled steel cylinder
    { geo: new THREE.CylinderGeometry(0.90, 0.91, 1.94, 24), y: 0.99 },
    // Pressed rolling swage ribs
    { geo: new THREE.TorusGeometry(0.915, 0.05, 8, 24), y: 0.65, rx: Math.PI * 0.5 },
    { geo: new THREE.TorusGeometry(0.915, 0.05, 8, 24), y: 1.33, rx: Math.PI * 0.5 },
    // Recessed top head inset cleanly below top steel chime
    { geo: new THREE.CylinderGeometry(0.84, 0.84, 0.06, 24), y: 1.90 },
  ]);
}

/**
 * Oil drum forged steel top/bottom chimes, center hoop & dual recessed top bung caps.
 */
function buildOilDrumHardwareGeometry() {
  return mergePartGeometries([
    // Heavy rolled bottom & top steel chimes
    { geo: new THREE.TorusGeometry(0.915, 0.062, 10, 28), y: 0.065, rx: Math.PI * 0.5 },
    { geo: new THREE.TorusGeometry(0.915, 0.062, 10, 28), y: 1.99, rx: Math.PI * 0.5 },
    { geo: new THREE.CylinderGeometry(0.935, 0.935, 0.10, 24, 1, true), y: 1.96 },
    { geo: new THREE.CylinderGeometry(0.935, 0.935, 0.10, 24, 1, true), y: 0.09 },
    // Center reinforcing ring
    { geo: new THREE.TorusGeometry(0.922, 0.036, 8, 24), y: 0.99, rx: Math.PI * 0.5 },
    // Large 2" recessed top fill bung + wrench crossbar
    { geo: new THREE.CylinderGeometry(0.115, 0.115, 0.085, 10), x: 0.34, y: 1.96, z: -0.18 },
    { geo: new THREE.BoxGeometry(0.16, 0.035, 0.04), x: 0.34, y: 2.01, z: -0.18 },
    // Secondary top vent cap + collar
    { geo: new THREE.CylinderGeometry(0.072, 0.072, 0.075, 8), x: -0.36, y: 1.955, z: 0.24 },
    { geo: new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8), x: -0.36, y: 2.005, z: 0.24 },
  ]);
}

/**
 * Beveled olive-charcoal armored military supply crate with pallet skids, chamfered lid & 3D X-rib panels.
 */
function buildArmoredCrateBodyGeometry() {
  const parts = [
    // Pallet armor skid feet
    { geo: new THREE.BoxGeometry(1.90, 0.12, 0.34), y: 0.06, z: 0.70 },
    { geo: new THREE.BoxGeometry(1.90, 0.12, 0.34), y: 0.06, z: -0.70 },
    // Recessed armored core housing
    { geo: new THREE.BoxGeometry(1.76, 1.64, 1.68), y: 0.94 },
    // Stepped beveled armored top lid slab + upper chamfer cap
    { geo: new THREE.BoxGeometry(1.90, 0.18, 1.82), y: 1.83 },
    { geo: new THREE.BoxGeometry(1.64, 0.10, 1.56), y: 1.96 },
    // Top lid reinforcement cross-ribs
    { geo: new THREE.BoxGeometry(1.56, 0.045, 0.14), y: 2.02, z: 0.38 },
    { geo: new THREE.BoxGeometry(1.56, 0.045, 0.14), y: 2.02, z: -0.38 },
  ];

  // 3D X-rib reinforcement panels on Left & Right faces (x = ±0.89)
  const sidesX = [-0.895, 0.895];
  for (let i = 0; i < sidesX.length; i++) {
    const sx = sidesX[i];
    parts.push({ geo: new THREE.BoxGeometry(0.065, 1.62, 0.13), x: sx, y: 0.94, rx: 0.78 });
    parts.push({ geo: new THREE.BoxGeometry(0.065, 1.62, 0.13), x: sx, y: 0.94, rx: -0.78 });
    parts.push({ geo: new THREE.BoxGeometry(0.07, 0.12, 1.56), x: sx, y: 1.58 });
    parts.push({ geo: new THREE.BoxGeometry(0.07, 0.12, 1.56), x: sx, y: 0.28 });
  }

  // 3D X-rib reinforcement panels on Front & Back faces (z = ±0.855)
  const sidesZ = [-0.855, 0.855];
  for (let i = 0; i < sidesZ.length; i++) {
    const sz = sidesZ[i];
    parts.push({ geo: new THREE.BoxGeometry(1.62, 0.13, 0.065), y: 0.94, z: sz, rz: 0.76 });
    parts.push({ geo: new THREE.BoxGeometry(1.62, 0.13, 0.065), y: 0.94, z: sz, rz: -0.76 });
    parts.push({ geo: new THREE.BoxGeometry(1.62, 0.12, 0.07), y: 1.58, z: sz });
    parts.push({ geo: new THREE.BoxGeometry(1.62, 0.12, 0.07), y: 0.28, z: sz });
  }

  return mergePartGeometries(parts);
}

/**
 * Dark steel bolted corner brackets, armored lid rails, carry handles & latch backplates for military crate.
 */
function buildArmoredCrateSteelGeometry() {
  const parts = [
    // Armored lid & base edge frame collars
    { geo: new THREE.BoxGeometry(1.98, 0.12, 1.90), y: 1.74 },
    { geo: new THREE.BoxGeometry(1.98, 0.14, 1.90), y: 0.18 },
  ];

  // 4 heavy bolted corner armor columns + 8 reinforced corner gusset caps
  const corners = [
    [-0.89, -0.85],
    [0.89, -0.85],
    [-0.89, 0.85],
    [0.89, 0.85],
  ];
  for (let i = 0; i < corners.length; i++) {
    const cx = corners[i][0];
    const cz = corners[i][1];
    parts.push({ geo: new THREE.BoxGeometry(0.24, 1.74, 0.24), x: cx, y: 0.97, z: cz });
    parts.push({ geo: new THREE.BoxGeometry(0.30, 0.24, 0.30), x: cx, y: 1.82, z: cz });
    parts.push({ geo: new THREE.BoxGeometry(0.30, 0.22, 0.30), x: cx, y: 0.18, z: cz });
  }

  // Dual heavy steel side carry handles (left & right flanks)
  const handleSides = [-0.95, 0.95];
  for (let i = 0; i < handleSides.length; i++) {
    const hx = handleSides[i];
    parts.push({ geo: new THREE.BoxGeometry(0.08, 0.08, 0.56), x: hx, y: 1.18 });
    parts.push({ geo: new THREE.BoxGeometry(0.11, 0.14, 0.08), x: hx * 0.97, y: 1.18, z: 0.25 });
    parts.push({ geo: new THREE.BoxGeometry(0.11, 0.14, 0.08), x: hx * 0.97, y: 1.18, z: -0.25 });
  }

  // Toggle latch mounting backplates (front & rear)
  const latchX = [-0.52, 0.52];
  for (let i = 0; i < latchX.length; i++) {
    parts.push({ geo: new THREE.BoxGeometry(0.18, 0.30, 0.07), x: latchX[i], y: 1.70, z: 0.92 });
    parts.push({ geo: new THREE.BoxGeometry(0.18, 0.30, 0.07), x: latchX[i], y: 1.70, z: -0.92 });
  }

  return mergePartGeometries(parts);
}

/**
 * Brushed metal toggle clasps & corner rivets for the armored supply crate.
 */
function buildArmoredCrateBrassGeometry() {
  const parts = [];
  const latchX = [-0.52, 0.52];
  for (let i = 0; i < latchX.length; i++) {
    parts.push({ geo: new THREE.BoxGeometry(0.10, 0.20, 0.06), x: latchX[i], y: 1.71, z: 0.96 });
    parts.push({ geo: new THREE.BoxGeometry(0.10, 0.20, 0.06), x: latchX[i], y: 1.71, z: -0.96 });
  }
  return mergePartGeometries(parts);
}

/**
 * Dark-framed bolted armored steel housing for the front HP plaque.
 */
function buildPlaqueFrameGeometry() {
  return mergePartGeometries([
    // Main armored backing plate
    { geo: new THREE.BoxGeometry(2.30, 1.32, 0.15), z: 0 },
    // Top & bottom beveled frame rails
    { geo: new THREE.BoxGeometry(2.36, 0.10, 0.20), y: 0.65, z: 0.02 },
    { geo: new THREE.BoxGeometry(2.36, 0.10, 0.20), y: -0.65, z: 0.02 },
    // Left & right beveled side armor rails
    { geo: new THREE.BoxGeometry(0.10, 1.32, 0.20), x: -1.14, z: 0.02 },
    { geo: new THREE.BoxGeometry(0.10, 1.32, 0.20), x: 1.14, z: 0.02 },
    // 4 raised corner hex bolts
    { geo: new THREE.CylinderGeometry(0.052, 0.052, 0.06, 6), x: -1.08, y: 0.58, z: 0.11, rx: Math.PI * 0.5 },
    { geo: new THREE.CylinderGeometry(0.052, 0.052, 0.06, 6), x: 1.08, y: 0.58, z: 0.11, rx: Math.PI * 0.5 },
    { geo: new THREE.CylinderGeometry(0.052, 0.052, 0.06, 6), x: -1.08, y: -0.58, z: 0.11, rx: Math.PI * 0.5 },
    { geo: new THREE.CylinderGeometry(0.052, 0.052, 0.06, 6), x: 1.08, y: -0.58, z: 0.11, rx: Math.PI * 0.5 },
  ]);
}

/**
 * Creates a crisp CanvasTexture for the bold white-on-red front HP plaque.
 */
function createHpDisplay() {
  if (typeof document === 'undefined') {
    return { canvas: null, ctx: null, texture: null, draw: () => {} };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 208;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  if ('SRGBColorSpace' in THREE) {
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  function draw(displayHp, maxHp, isHitPulse = false) {
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const ratio = maxHp > 0 ? clamp(displayHp / maxHp, 0, 1) : 0;
    const lowHp = ratio <= LOW_HP_THRESHOLD;

    ctx.clearRect(0, 0, w, h);

    // Crisp dark-framed deep crimson-red / gold HP sign (zero white bloom)
    createRoundedRectPath(ctx, 4, 4, w - 8, h - 8, 24);
    ctx.fillStyle = '#12151d';
    ctx.fill();

    createRoundedRectPath(ctx, 12, 12, w - 24, h - 24, 18);
    const bgGrad = ctx.createLinearGradient(0, 12, 0, h - 12);
    if (isHitPulse) {
      bgGrad.addColorStop(0, '#e34252');
      bgGrad.addColorStop(0.5, '#bd162c');
      bgGrad.addColorStop(1, '#7d0a1a');
    } else if (lowHp) {
      bgGrad.addColorStop(0, '#d93d26');
      bgGrad.addColorStop(0.52, '#b81529');
      bgGrad.addColorStop(1, '#730816');
    } else {
      bgGrad.addColorStop(0, '#cf2038');
      bgGrad.addColorStop(0.55, '#a61026');
      bgGrad.addColorStop(1, '#6e0817');
    }
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Subtle restrained metallic top sheen (low opacity so digits never bloom)
    ctx.save();
    createRoundedRectPath(ctx, 18, 16, w - 36, (h - 32) * 0.36, 14);
    const gloss = ctx.createLinearGradient(0, 16, 0, h * 0.44);
    gloss.addColorStop(0, 'rgba(255, 248, 232, 0.16)');
    gloss.addColorStop(1, 'rgba(255, 248, 232, 0.0)');
    ctx.fillStyle = gloss;
    ctx.fill();
    ctx.restore();

    // Crisp satin-gold / off-white framed inner trim
    createRoundedRectPath(ctx, 12, 12, w - 24, h - 24, 18);
    ctx.lineWidth = 7;
    ctx.strokeStyle = lowHp ? '#eab538' : '#d69d2c';
    ctx.stroke();

    createRoundedRectPath(ctx, 20, 20, w - 40, h - 40, 13);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255, 235, 190, 0.24)';
    ctx.stroke();

    // Subtle steel corner rivets
    const rivets = [
      [32, 32],
      [w - 32, 32],
      [32, h - 32],
      [w - 32, h - 32],
    ];
    for (let i = 0; i < rivets.length; i++) {
      ctx.beginPath();
      ctx.arc(rivets[i][0], rivets[i][1], 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(218, 180, 96, 0.65)';
      ctx.fill();
    }

    // Bottom dark-framed HP progress bar
    const barX = 34;
    const barY = h - 38;
    const barW = w - 68;
    const barH = 16;
    createRoundedRectPath(ctx, barX, barY, barW, barH, 7);
    ctx.fillStyle = 'rgba(14, 6, 10, 0.78)';
    ctx.fill();

    if (ratio > 0) {
      const fillW = Math.max(12, barW * ratio);
      createRoundedRectPath(ctx, barX + 2, barY + 2, Math.max(8, fillW - 4), barH - 4, 5);
      const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
      barGrad.addColorStop(0, '#d9981e');
      barGrad.addColorStop(1, '#f5d26b');
      ctx.fillStyle = barGrad;
      ctx.fill();
    }

    // Razor-sharp bold off-white HP number with heavy dark outline (zero bloom!)
    const text = String(Math.max(0, Math.ceil(displayHp)));
    const digits = text.length;
    const fontSize = digits >= 5 ? 82 : digits === 4 ? 98 : digits === 3 ? 116 : 126;
    ctx.font = `900 ${fontSize}px "Arial Black", "Impact", "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const cx = w * 0.5;
    const cy = h * 0.45;

    ctx.save();
    ctx.shadowColor = 'rgba(10, 4, 8, 0.9)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 5;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 16;
    ctx.strokeStyle = '#18050b';
    ctx.strokeText(text, cx, cy);
    ctx.restore();

    ctx.fillStyle = '#f5f8fc';
    ctx.fillText(text, cx, cy);

    texture.needsUpdate = true;
  }

  return { canvas, ctx, texture, draw };
}

/**
 * Compact dark-pill sprite label floating just above the spinning reward halo.
 */
function createRewardTagSprite(labelText, accentCss) {
  if (typeof document === 'undefined' || !labelText) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  createRoundedRectPath(ctx, 8, 8, w - 16, h - 16, 28);
  ctx.fillStyle = 'rgba(10, 10, 13, 0.90)';
  ctx.fill();

  ctx.lineWidth = 4.5;
  ctx.strokeStyle = accentCss || '#D4A024';
  ctx.stroke();

  const fontSize = labelText.length > 12 ? 26 : labelText.length > 9 ? 30 : 34;
  ctx.font = `900 ${fontSize}px "Segoe UI", "Arial Black", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
  ctx.strokeText(labelText, w * 0.5, h * 0.52);

  ctx.fillStyle = '#F5F8FC';
  ctx.fillText(labelText, w * 0.5, h * 0.52);

  const texture = new THREE.CanvasTexture(canvas);
  if ('SRGBColorSpace' in THREE) {
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  texture.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.55, 0.62, 1);
  return { sprite, texture, material: mat };
}

/**
 * Fallback 3D weapon pickup silhouette if weapons.createPickupMesh is unavailable.
 */
function createFallbackWeaponMesh(accentColor) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x262d3d,
    metalness: 0.72,
    roughness: 0.25,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.45,
    metalness: 0.65,
    roughness: 0.22,
  });

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.34, 0.28), bodyMat);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.78, 10), accentMat);
  barrel.rotation.z = Math.PI * 0.5;
  barrel.position.set(0.75, 0.04, 0);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.22), bodyMat);
  grip.position.set(-0.22, -0.28, 0);
  grip.rotation.z = 0.2;

  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.3), accentMat);
  rail.position.set(0.08, 0.2, 0);

  group.add(receiver, barrel, grip, rail);
  return group;
}

/**
 * Glowing holographic bonus orb for meme buffs / squad / coin caches.
 */
function createBonusOrbMesh(rewardType, accentColor) {
  const group = new THREE.Group();

  if (rewardType === 'coins') {
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xffd23f,
      emissive: 0xff9800,
      emissiveIntensity: 0.45,
      metalness: 0.88,
      roughness: 0.16,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xfff3b0,
      emissive: 0xffc300,
      emissiveIntensity: 0.55,
      metalness: 0.9,
      roughness: 0.15,
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.16, 20), coinMat);
    disc.rotation.x = Math.PI * 0.5;
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.19, 16), rimMat);
    inner.rotation.x = Math.PI * 0.5;
    group.add(disc, inner);
    return group;
  }

  const coreMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.72,
    metalness: 0.35,
    roughness: 0.18,
  });
  const shellMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    wireframe: true,
    transparent: true,
    opacity: 0.45,
  });

  const coreGeo =
    rewardType === 'squad'
      ? new THREE.OctahedronGeometry(0.48, 0)
      : new THREE.IcosahedronGeometry(0.46, 0);
  const core = new THREE.Mesh(coreGeo, coreMat);
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 0), shellMat);
  group.add(core, shell);
  return group;
}

/**
 * Safely normalizes an external 3D pickup mesh so it sits centered inside the golden halo ring.
 */
function wrapAndNormalizePickup(mesh, targetSize = 1.42) {
  const holder = new THREE.Group();
  holder.add(mesh);

  try {
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(size.x, size.y, size.z);
      if (Number.isFinite(maxDim) && maxDim > 0.001) {
        let scale = 1;
        if (maxDim < 0.85 || maxDim > 2.15) {
          scale = targetSize / maxDim;
        } else {
          scale = Math.min(1.35, targetSize / maxDim);
        }
        mesh.scale.multiplyScalar(scale);
        mesh.position.sub(center.multiplyScalar(scale));
      }
    }
  } catch (_) {
    // Keep mesh as-is if bounds cannot be computed
  }

  return holder;
}

function disposeObject3D(root, sharedGeos, sharedMats, sharedTex) {
  if (!root) return;
  const stack = [root];
  while (stack.length > 0) {
    const obj = stack.pop();
    if (!obj) continue;
    // Never dispose geometries or shared materials belonging to external weapon/companion factories
    if (obj.userData && obj.userData._externalMesh) {
      continue;
    }
    if (obj.geometry && !sharedGeos.has(obj.geometry)) {
      obj.geometry.dispose?.();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m || sharedMats.has(m)) continue;
        if (m.map && !sharedTex.has(m.map)) m.map.dispose?.();
        if (m.emissiveMap && m.emissiveMap !== m.map && !sharedTex.has(m.emissiveMap)) {
          m.emissiveMap.dispose?.();
        }
        m.dispose?.();
      }
    }
    if (obj.children && obj.children.length > 0) {
      for (let i = 0; i < obj.children.length; i++) {
        stack.push(obj.children[i]);
      }
    }
  }
}

export function createBarrels({ scene, state, events, weapons, config } = {}) {
  const bridgeCfg = config?.BRIDGE || BRIDGE;
  const weaponsCfg = config?.WEAPONS || WEAPONS;
  const buffsCfg = config?.MEME_BUFFS || MEME_BUFFS;

  const rootGroup = new THREE.Group();
  rootGroup.name = 'barrels_root';
  if (scene) {
    scene.add(rootGroup);
  }

  // Shared textures & geometries (low draw cost, disposed cleanly on dispose())
  const tireTreadTex = createTireTreadTexture();
  const hazardTex = createHazardTexture();

  const sharedGeos = new Set();
  const sharedMats = new Set();
  const sharedTex = new Set();
  if (tireTreadTex) sharedTex.add(tireTreadTex);
  if (hazardTex) sharedTex.add(hazardTex);

  const trackGeo = (g) => {
    sharedGeos.add(g);
    return g;
  };
  const trackMat = (m) => {
    sharedMats.add(m);
    return m;
  };

  // Sculpted merged shared geometries (zero primitive box slop, tiny draw calls)
  const tireSculptedGeo = trackGeo(buildSculptedTireGeometry());
  const tireAlloyHubGeo = trackGeo(buildTireAlloyHubGeometry());
  const shadowDiscGeo = trackGeo(new THREE.CircleGeometry(1.48, 22));

  // Ribbed industrial crimson-iron oil drum geometries
  const drumShellGeo = trackGeo(buildOilDrumShellGeometry());
  const drumHardwareGeo = trackGeo(buildOilDrumHardwareGeometry());
  const drumBandGeo = trackGeo(new THREE.CylinderGeometry(0.918, 0.918, 0.28, 24, 1, true));

  // Beveled olive/charcoal armored military supply crate geometries
  const crateBodyGeo = trackGeo(buildArmoredCrateBodyGeometry());
  const crateSteelGeo = trackGeo(buildArmoredCrateSteelGeometry());
  const crateBrassGeo = trackGeo(buildArmoredCrateBrassGeometry());
  const crateTrimGeo = trackGeo(new THREE.BoxGeometry(1.88, 0.065, 1.80));

  // Dark-framed bolted armored plaque geometries
  const plaqueBackGeo = trackGeo(buildPlaqueFrameGeometry());
  const plaqueFaceGeo = trackGeo(new THREE.PlaneGeometry(2.14, 1.16));

  // Floating holographic pickup ring & beam geometries
  const haloOuterGeo = trackGeo(new THREE.TorusGeometry(0.98, 0.068, 10, 32));
  const haloInnerGeo = trackGeo(new THREE.TorusGeometry(0.79, 0.028, 8, 28));
  const holoBeamGeo = trackGeo(new THREE.CylinderGeometry(0.88, 0.42, 1.24, 16, 1, true));
  const topGlowDiscGeo = trackGeo(new THREE.CircleGeometry(0.78, 20));

  // Shared grounded metallic/matte materials (balanced under 0.86 toneMappingExposure)
  const shadowDiscMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x050910,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    })
  );
  const alloyHubMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x353c48,
      metalness: 0.78,
      roughness: 0.32,
    })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262c37,
      metalness: 0.80,
      roughness: 0.33,
    })
  );
  const brushedBrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb8892c,
      metalness: 0.76,
      roughness: 0.30,
    })
  );
  const hazardBandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e6e6,
      map: hazardTex || null,
      roughness: 0.54,
      metalness: 0.16,
    })
  );
  const plaqueHousingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161922,
      metalness: 0.72,
      roughness: 0.36,
    })
  );
  const goldHaloMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a024,
      emissive: 0x7a4d08,
      emissiveIntensity: 0.28,
      metalness: 0.85,
      roughness: 0.24,
    })
  );

  // Pre-allocated 3D explosive debris InstancedMesh pool (single draw call, zero per-frame allocs)
  const debrisGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.22, 0.32));
  const debrisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.52,
      metalness: 0.25,
    })
  );
  const debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, MAX_DEBRIS);
  debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  debrisMesh.frustumCulled = false;
  // Pre-initialize instanceColor buffer at creation to avoid mid-game shader recompile on first explosion
  const _initColor = new THREE.Color(0xffffff);
  for (let i = 0; i < MAX_DEBRIS; i++) {
    debrisMesh.setColorAt(i, _initColor);
  }
  if (debrisMesh.instanceColor) {
    debrisMesh.instanceColor.needsUpdate = true;
  }
  debrisMesh.count = 0;
  rootGroup.add(debrisMesh);

  const debrisPool = [];
  for (let i = 0; i < MAX_DEBRIS; i++) {
    debrisPool.push({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      scale: 1,
      life: 0,
      maxLife: 0.8,
      color: new THREE.Color(0xffffff),
    });
  }
  let debrisCursor = 0;
  const _dummy = new THREE.Object3D();
  const _tmpColor = new THREE.Color();
  const _flashColor = new THREE.Color(0xfff0d4);
  const _hotPulseColor = new THREE.Color(0xff5214);

  const activeBarrels = [];
  let nextBarrelId = 1;
  let elapsed = 0;

  function spawnDebrisBurst(x, y, z, colors, count, speedScale = 1.0, sizeScale = 1.0, extraUp = 0) {
    const num = Math.min(count, MAX_DEBRIS);
    for (let i = 0; i < num; i++) {
      const slot = debrisPool[debrisCursor];
      debrisCursor = (debrisCursor + 1) % MAX_DEBRIS;

      const angle = Math.random() * Math.PI * 2;
      const horiz = (2.6 + Math.random() * 6.8) * speedScale;
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 1.25;
      slot.y = Math.max(0.25, y + (Math.random() - 0.5) * 0.95);
      slot.z = z + (Math.random() - 0.5) * 1.1;
      slot.vx = Math.cos(angle) * horiz;
      slot.vy = (4.4 + Math.random() * 7.2) * speedScale + extraUp;
      slot.vz = Math.sin(angle) * horiz + (state?.speed ?? bridgeCfg.baseSpeed) * 0.25;
      slot.rx = Math.random() * Math.PI;
      slot.ry = Math.random() * Math.PI;
      slot.rz = Math.random() * Math.PI;
      slot.vrx = (Math.random() - 0.5) * 16;
      slot.vry = (Math.random() - 0.5) * 16;
      slot.vrz = (Math.random() - 0.5) * 16;
      slot.scale = (0.65 + Math.random() * 0.95) * (speedScale > 0.8 ? 1.0 : 0.62) * sizeScale;
      slot.maxLife = 0.45 + Math.random() * 0.48;
      slot.life = slot.maxLife;
      slot.color.setHex(colors[i % colors.length]);
    }
  }

  function spawnTireSparks(barrel, urgency) {
    const sparkColors = [0xffd23f, 0xff6b1a, 0xfff5ad, 0xff3b4e];
    const sparkCount = urgency > 0.55 ? 4 : 2;
    for (let i = 0; i < sparkCount; i++) {
      const slot = debrisPool[debrisCursor];
      debrisCursor = (debrisCursor + 1) % MAX_DEBRIS;

      const sideAngle = Math.random() * Math.PI * 2;
      const rimR = 0.85 + Math.random() * 0.45;
      const outSpeed = (3.4 + Math.random() * 4.8) * (0.85 + urgency * 0.55);
      slot.active = true;
      slot.x = barrel.x + Math.cos(sideAngle) * rimR;
      slot.y = Math.max(0.3, barrel.height * (0.28 + Math.random() * 0.68));
      slot.z = barrel.z + Math.sin(sideAngle) * rimR;
      slot.vx = Math.cos(sideAngle) * outSpeed;
      slot.vy = (4.8 + Math.random() * 5.2) * (0.85 + urgency * 0.45);
      slot.vz = Math.sin(sideAngle) * outSpeed + (state?.speed ?? bridgeCfg.baseSpeed) * 0.35;
      slot.rx = Math.random() * Math.PI;
      slot.ry = Math.random() * Math.PI;
      slot.rz = Math.random() * Math.PI;
      slot.vrx = (Math.random() - 0.5) * 24;
      slot.vry = (Math.random() - 0.5) * 24;
      slot.vrz = (Math.random() - 0.5) * 24;
      slot.scale = 0.36 + Math.random() * 0.28;
      slot.maxLife = 0.24 + Math.random() * 0.22;
      slot.life = slot.maxLife;
      slot.color.setHex(sparkColors[i % sparkColors.length]);
    }
  }

  function updateDebris(dt) {
    let visibleCount = 0;
    const gravity = 24.0;
    for (let i = 0; i < MAX_DEBRIS; i++) {
      const p = debrisPool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      p.vy -= gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      // Bounce off bridge deck cleanly
      if (p.y < 0.14 && p.x > -5.2 && p.x < 5.2) {
        p.y = 0.14;
        p.vy = Math.abs(p.vy) * 0.42;
        p.vx *= 0.78;
        p.vz *= 0.78;
      }

      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      const t = clamp(p.life / p.maxLife, 0, 1);
      const s = p.scale * (t < 0.35 ? t / 0.35 : 1.0);

      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rx, p.ry, p.rz);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      debrisMesh.setMatrixAt(visibleCount, _dummy.matrix);
      debrisMesh.setColorAt(visibleCount, p.color);
      visibleCount++;
    }

    debrisMesh.count = visibleCount;
    if (visibleCount > 0) {
      debrisMesh.instanceMatrix.needsUpdate = true;
      if (debrisMesh.instanceColor) {
        debrisMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  function resolveSpawnOptions(opts = {}) {
    // Lane / X resolution
    let x = 0;
    if (Number.isFinite(opts.x)) {
      x = opts.x;
    } else if (opts.lane !== undefined) {
      if (opts.lane === 'left' || opts.lane === 0 || opts.lane === -1) {
        x = bridgeCfg.laneX[0];
      } else if (opts.lane === 'right' || opts.lane === 1) {
        x = bridgeCfg.laneX[1];
      } else if (opts.lane === 'center') {
        x = 0;
      } else if (Number.isFinite(opts.lane)) {
        x = opts.lane;
      }
    } else {
      x = bridgeCfg.laneX[nextBarrelId % 2];
    }
    const maxLaneX = (bridgeCfg.clampX || 4.0) - 0.35;
    x = clamp(x, -maxLaneX, maxLaneX);

    const z = Number.isFinite(opts.z) ? opts.z : (bridgeCfg.spawnZ ?? -105);
    const rawHp = Number.isFinite(opts.hp)
      ? opts.hp
      : Number.isFinite(opts.maxHp)
      ? opts.maxHp
      : 200;
    const maxHp = Math.max(1, Math.round(rawHp));

    // Resolve reward type & target id/value flexibly
    let rewardWeaponId = opts.rewardWeaponId || opts.weaponId || opts.weapon || null;
    let rewardBuffId = opts.rewardBuffId || opts.buffId || opts.buff || null;
    let rewardType = opts.rewardType || null;
    let rewardValue =
      opts.rewardValue ??
      opts.value ??
      opts.amount ??
      (Number.isFinite(opts.squadBonus) ? opts.squadBonus : null);

    // Support `type: 'weapon' | 'buff' | 'squad' | 'coins'` when not a visual style
    if (!rewardType && typeof opts.type === 'string' && !STYLE_ALIASES[opts.type.toLowerCase()]) {
      rewardType = opts.type.toLowerCase();
    }

    if (rewardType === 'weapon' && !rewardWeaponId) {
      rewardWeaponId = opts.rewardId || opts.reward || (typeof rewardValue === 'string' ? rewardValue : 'smg');
    } else if (rewardType === 'buff' && !rewardBuffId) {
      rewardBuffId = opts.rewardId || opts.reward || (typeof rewardValue === 'string' ? rewardValue : 'giant_bullets');
    } else if (rewardType === 'squad' && rewardValue == null && Number.isFinite(opts.squadBonus)) {
      rewardValue = opts.squadBonus;
    } else if (rewardType === 'coins' && rewardValue == null) {
      rewardValue = opts.coins ?? opts.coinReward ?? null;
    }

    if (!rewardType) {
      if (rewardWeaponId) {
        rewardType = 'weapon';
      } else if (rewardBuffId) {
        rewardType = 'buff';
      } else if (Number.isFinite(opts.squadBonus)) {
        rewardType = 'squad';
        rewardValue = Math.max(1, Math.round(opts.squadBonus));
      } else if (Number.isFinite(opts.coins) || Number.isFinite(opts.coinReward)) {
        rewardType = 'coins';
        rewardValue = Math.max(5, Math.round(opts.coins ?? opts.coinReward));
      } else {
        // Default iconic reward if unspecified
        rewardType = 'weapon';
        rewardWeaponId = 'smg';
      }
    }

    // Validate weapon / buff IDs against config gracefully
    if (rewardType === 'weapon') {
      if (!rewardWeaponId || !weaponsCfg[rewardWeaponId]) {
        rewardWeaponId = 'smg';
      }
      rewardValue = rewardWeaponId;
    } else if (rewardType === 'buff') {
      if (!rewardBuffId || !buffsCfg[rewardBuffId]) {
        rewardBuffId = 'giant_bullets';
      }
      rewardValue = rewardBuffId;
    } else if (rewardType === 'squad') {
      rewardValue = Math.max(1, Math.round(Number(rewardValue) || 8));
    } else if (rewardType === 'coins') {
      rewardValue = Math.max(10, Math.round(Number(rewardValue) || Math.round(15 + maxHp * 0.08)));
    }

    // Resolve visual style ('tires' | 'barrel' | 'crate')
    const rawStyle = opts.style || opts.variant || opts.kind || opts.model || opts.type || '';
    let style = typeof rawStyle === 'string' ? STYLE_ALIASES[rawStyle.toLowerCase()] : null;
    if (!style || !VALID_STYLES.has(style)) {
      if (rewardType === 'weapon') {
        style = 'tires'; // Iconic stacked black rubber tires!
      } else if (rewardType === 'buff') {
        style = 'crate'; // Armored tactical supply crate
      } else {
        style = maxHp >= 300 ? 'tires' : 'barrel';
      }
    }

    // Determine reward accent color & short Russian floating label
    let accentColor = 0xffd23f;
    let rewardLabel = opts.label || opts.rewardLabel || '';
    if (rewardType === 'weapon') {
      const wDef = weaponsCfg[rewardWeaponId];
      accentColor = wDef?.color ?? 0xffd23f;
      if (!rewardLabel) {
        rewardLabel = WEAPON_SHORT_LABELS[rewardWeaponId] || wDef?.ruName || rewardWeaponId.toUpperCase();
      }
    } else if (rewardType === 'buff') {
      const bDef = buffsCfg[rewardBuffId];
      accentColor = bDef?.color ?? 0xff48b9;
      if (!rewardLabel) {
        rewardLabel = BUFF_SHORT_LABELS[rewardBuffId] || bDef?.ruName || rewardBuffId.toUpperCase();
      }
    } else if (rewardType === 'squad') {
      accentColor = COLORS.squadBlue ?? 0x1c7dff;
      if (!rewardLabel) {
        rewardLabel = `+${rewardValue} БОЙЦОВ`;
      }
    } else {
      accentColor = 0xffd23f;
      if (!rewardLabel) {
        rewardLabel = `+${rewardValue} МОНЕТ`;
      }
    }

    const coinsBonus =
      rewardType === 'coins'
        ? rewardValue
        : Number.isFinite(opts.coins)
        ? Math.max(0, Math.round(opts.coins))
        : Math.max(10, Math.round(12 + maxHp * 0.05));

    const squadDamage = Number.isFinite(opts.squadDamage)
      ? Math.max(1, Math.round(opts.squadDamage))
      : Number.isFinite(opts.crushDamage)
      ? Math.max(1, Math.round(opts.crushDamage))
      : clamp(Math.round(2 + maxHp / 320), 2, 5);

    return {
      x,
      z,
      maxHp,
      style,
      rewardType,
      rewardWeaponId,
      rewardBuffId,
      rewardValue,
      accentColor,
      rewardLabel,
      coins: coinsBonus,
      squadDamage,
      radius: Number.isFinite(opts.radius) ? opts.radius : 1.25,
      speedMult: Number.isFinite(opts.speedMult) ? opts.speedMult : 1.0,
    };
  }

  function buildBodyMesh(style, maxHp, accentColor) {
    const bodyGroup = new THREE.Group();
    const flashMaterials = [];
    let stackHeight = 2.05;
    let plaqueZ = 1.08;
    let plaqueY = 1.06;

    // Grounded soft contact shadow
    const shadow = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
    shadow.rotation.x = -Math.PI * 0.5;
    shadow.position.y = 0.025;
    bodyGroup.add(shadow);

    if (style === 'tires') {
      // Sculpted dark charcoal rubber tire stack with raised 3D radial tread lugs & 5-spoke alloy wheel hubs
      const tireCount = maxHp >= 420 ? 4 : 3;
      const tireMat = new THREE.MeshStandardMaterial({
        color: 0x1d2026,
        map: tireTreadTex || null,
        roughness: 0.85,
        metalness: 0.08,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });
      flashMaterials.push(tireMat);

      const spacing = 0.56;
      for (let i = 0; i < tireCount; i++) {
        const y = 0.32 + i * spacing;
        const jitterX = i === 0 ? 0 : (i % 2 === 0 ? -0.04 : 0.045);
        const jitterZ = i === 0 ? 0 : (i % 2 === 0 ? 0.035 : -0.03);
        const tireScale = 1.04 - i * 0.03;
        const yaw = i * 0.58;

        const tire = new THREE.Mesh(tireSculptedGeo, tireMat);
        tire.rotation.y = yaw;
        tire.scale.set(tireScale, 1.0, tireScale);
        tire.position.set(jitterX, y, jitterZ);
        tire.castShadow = true;
        tire.receiveShadow = true;
        bodyGroup.add(tire);

        const hub = new THREE.Mesh(tireAlloyHubGeo, alloyHubMat);
        hub.rotation.y = yaw;
        hub.scale.set(tireScale, 1.0, tireScale);
        hub.position.set(jitterX, y, jitterZ);
        hub.castShadow = true;
        hub.receiveShadow = true;
        bodyGroup.add(hub);
      }

      stackHeight = 0.32 + (tireCount - 1) * spacing + 0.33;
      plaqueZ = 1.26;
      plaqueY = stackHeight * 0.54;
    } else if (style === 'barrel') {
      // Ribbed industrial crimson-iron oil drum with rolled steel chimes, hazard stripe & recessed top bung caps
      const drumMat = new THREE.MeshStandardMaterial({
        color: 0xb81e30,
        roughness: 0.46,
        metalness: 0.42,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });
      flashMaterials.push(drumMat);

      const drumShell = new THREE.Mesh(drumShellGeo, drumMat);
      drumShell.castShadow = true;
      drumShell.receiveShadow = true;
      bodyGroup.add(drumShell);

      const drumHardware = new THREE.Mesh(drumHardwareGeo, darkMetalMat);
      drumHardware.castShadow = true;
      drumHardware.receiveShadow = true;
      bodyGroup.add(drumHardware);

      const band = new THREE.Mesh(drumBandGeo, hazardBandMat);
      band.position.y = 1.62;
      bodyGroup.add(band);

      stackHeight = 2.08;
      plaqueZ = 1.03;
      plaqueY = 1.02;
    } else {
      // Beveled olive/charcoal armored military supply crate with X-rib panels, steel corner brackets & metal latches
      const crateMat = new THREE.MeshStandardMaterial({
        color: 0x3b4437,
        roughness: 0.64,
        metalness: 0.20,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });
      const steelBracketMat = new THREE.MeshStandardMaterial({
        color: 0x242a34,
        roughness: 0.34,
        metalness: 0.78,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: new THREE.Color(accentColor),
        emissiveIntensity: 0.34,
        roughness: 0.32,
        metalness: 0.35,
      });
      flashMaterials.push(crateMat, steelBracketMat);

      const crateBody = new THREE.Mesh(crateBodyGeo, crateMat);
      crateBody.castShadow = true;
      crateBody.receiveShadow = true;
      bodyGroup.add(crateBody);

      const crateSteel = new THREE.Mesh(crateSteelGeo, steelBracketMat);
      crateSteel.castShadow = true;
      crateSteel.receiveShadow = true;
      bodyGroup.add(crateSteel);

      const crateBrass = new THREE.Mesh(crateBrassGeo, brushedBrassMat);
      crateBrass.castShadow = true;
      bodyGroup.add(crateBrass);

      const seamTrim = new THREE.Mesh(crateTrimGeo, trimMat);
      seamTrim.position.y = 1.68;
      bodyGroup.add(seamTrim);

      stackHeight = 2.04;
      plaqueZ = 1.04;
      plaqueY = 0.96;
    }

    return { bodyGroup, flashMaterials, stackHeight, plaqueZ, plaqueY };
  }

  function buildRewardShowcase(spec, stackHeight) {
    const rewardPivot = new THREE.Group();
    const baseHoverY = stackHeight + 1.18;
    rewardPivot.position.set(0, baseHoverY, 0);

    // Restrained soft glow disc resting on top of the stack (zero glare)
    const topGlowMat = new THREE.MeshBasicMaterial({
      color: spec.accentColor,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const topGlow = new THREE.Mesh(topGlowDiscGeo, topGlowMat);
    topGlow.rotation.x = -Math.PI * 0.5;
    topGlow.position.set(0, stackHeight + 0.03, 0);

    // Subtle translucent holographic pedestal beam (low opacity <= 0.10 so weapons stay crisp)
    const holoBeamMat = new THREE.MeshBasicMaterial({
      color: spec.accentColor,
      transparent: true,
      opacity: 0.085,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const holoBeam = new THREE.Mesh(holoBeamGeo, holoBeamMat);
    holoBeam.position.set(0, stackHeight + 0.64, 0);

    // Spinning satin-gold outer halo ring
    const outerRing = new THREE.Mesh(haloOuterGeo, goldHaloMat);
    rewardPivot.add(outerRing);

    // Counter-rotating subtle accent energy ring
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: spec.accentColor,
      emissive: new THREE.Color(spec.accentColor),
      emissiveIntensity: 0.34,
      metalness: 0.55,
      roughness: 0.26,
    });
    const innerRing = new THREE.Mesh(haloInnerGeo, innerRingMat);
    innerRing.rotation.x = 0.55;
    rewardPivot.add(innerRing);

    // Center 3D weapon pickup or glowing bonus orb
    let pickupModel = null;
    let rawPickupMesh = null;
    if (spec.rewardType === 'weapon') {
      if (weapons && typeof weapons.createPickupMesh === 'function') {
        try {
          rawPickupMesh = weapons.createPickupMesh(spec.rewardWeaponId);
        } catch (err) {
          console.warn('[barrels] weapons.createPickupMesh failed, using fallback:', err);
          rawPickupMesh = null;
        }
      }
      if (rawPickupMesh && rawPickupMesh.isObject3D) {
        rawPickupMesh.userData = rawPickupMesh.userData || {};
        rawPickupMesh.userData._externalMesh = true;
        pickupModel = wrapAndNormalizePickup(rawPickupMesh, 1.62);
      } else {
        rawPickupMesh = null;
        pickupModel = createFallbackWeaponMesh(spec.accentColor);
        pickupModel.scale.setScalar(1.12);
      }
    } else if (
      spec.rewardType === 'buff' &&
      (spec.rewardBuffId === 'mini_tank' || spec.rewardBuffId === 'battle_drone') &&
      weapons &&
      typeof weapons.createCompanionMesh === 'function'
    ) {
      try {
        const compMesh = weapons.createCompanionMesh(spec.rewardBuffId);
        if (compMesh && compMesh.isObject3D) {
          rawPickupMesh = compMesh;
          rawPickupMesh.userData = rawPickupMesh.userData || {};
          rawPickupMesh.userData._externalMesh = true;
          pickupModel = wrapAndNormalizePickup(compMesh, 1.40);
        }
      } catch (_) {
        rawPickupMesh = null;
      }
      if (!pickupModel) {
        pickupModel = createBonusOrbMesh('buff', spec.accentColor);
      }
    } else {
      pickupModel = createBonusOrbMesh(spec.rewardType, spec.accentColor);
    }

    const modelSpinGroup = new THREE.Group();
    modelSpinGroup.add(pickupModel);
    // Start angled cleanly so broad weapon silhouette reads immediately from overhead camera
    modelSpinGroup.rotation.y = Math.PI * 0.35;
    modelSpinGroup.rotation.z = 0.14;
    rewardPivot.add(modelSpinGroup);

    // Crisp compact floating reward pill above the golden ring
    const tagObj = createRewardTagSprite(spec.rewardLabel, colorToHexCss(spec.accentColor));
    if (tagObj?.sprite) {
      tagObj.sprite.position.set(0, 1.38, 0);
      rewardPivot.add(tagObj.sprite);
    }

    return {
      rewardPivot,
      outerRing,
      innerRing,
      modelSpinGroup,
      rawPickupMesh,
      topGlow,
      holoBeam,
      baseHoverY,
    };
  }

  function spawnBarrel(opts = {}) {
    const spec = resolveSpawnOptions(opts);
    const id = `barrel_${nextBarrelId++}`;

    const group = new THREE.Group();
    group.name = id;
    group.position.set(spec.x, 0, spec.z);
    group.scale.setScalar(BARREL_VISUAL_SCALE);

    // Main destructible stack body
    const { bodyGroup, flashMaterials, stackHeight, plaqueZ, plaqueY } = buildBodyMesh(
      spec.style,
      spec.maxHp,
      spec.accentColor
    );
    group.add(bodyGroup);

    // Huge front-mounted glowing white-on-red HP plaque tilted slightly toward high camera
    const hpDisplay = createHpDisplay();
    hpDisplay.draw(spec.maxHp, spec.maxHp, false);

    const plaqueGroup = new THREE.Group();
    plaqueGroup.position.set(0, plaqueY, plaqueZ);
    plaqueGroup.rotation.x = -0.22; // Tilt upward ~12.5 deg for razor-sharp readability from y=10.5 camera

    const plaqueBack = new THREE.Mesh(plaqueBackGeo, plaqueHousingMat);
    plaqueGroup.add(plaqueBack);

    const plaqueFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hpDisplay.texture,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: hpDisplay.texture,
      emissiveIntensity: 0.22,
      roughness: 0.44,
      metalness: 0.06,
      transparent: true,
    });
    const plaqueFace = new THREE.Mesh(plaqueFaceGeo, plaqueFaceMat);
    plaqueFace.position.z = 0.088;
    plaqueGroup.add(plaqueFace);
    bodyGroup.add(plaqueGroup);

    // Floating holographic weapon pickup / bonus orb above the stack
    const showcase = buildRewardShowcase(spec, stackHeight);
    group.add(showcase.topGlow);
    group.add(showcase.holoBeam);
    group.add(showcase.rewardPivot);

    rootGroup.add(group);

    const barrel = {
      id,
      active: true,
      broken: false,
      collided: false,
      x: spec.x,
      y: 0,
      z: spec.z,
      radius: spec.radius,
      halfWidth: spec.radius * 0.92,
      halfDepth: spec.radius * 0.86,
      height: stackHeight * BARREL_VISUAL_SCALE,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      style: spec.style,
      rewardType: spec.rewardType,
      rewardWeaponId: spec.rewardWeaponId,
      weaponId: spec.rewardWeaponId, // alias for consumers
      rewardBuffId: spec.rewardBuffId,
      rewardBuff: spec.rewardBuffId, // alias for demo_mode
      buffId: spec.rewardBuffId, // alias for consumers
      rewardValue: spec.rewardValue,
      rewardLabel: spec.rewardLabel,
      accentColor: spec.accentColor,
      coins: spec.coins,
      squadDamage: spec.squadDamage,
      speedMult: spec.speedMult,
      mesh: group,

      // Internal animation & rendering handles
      _bodyGroup: bodyGroup,
      _flashMaterials: flashMaterials,
      _plaqueFaceMat: plaqueFaceMat,
      _hpDisplay: hpDisplay,
      _lastDisplayedHp: spec.maxHp,
      _showcase: showcase,
      _bobPhase: Math.random() * Math.PI * 2,
      _hitSquish: 0,
      _hitFlash: 0,
      _hitKickZ: 0,
      _lastChipTime: -1,
      _lastFlashTime: -1,
      _lastSparkTime: -1,
    };

    activeBarrels.push(barrel);
    return barrel;
  }

  function removeBarrelVisuals(barrel) {
    if (!barrel) return;
    if (barrel.mesh && barrel.mesh.parent) {
      barrel.mesh.parent.remove(barrel.mesh);
    }
    disposeObject3D(barrel.mesh, sharedGeos, sharedMats, sharedTex);
    barrel._hpDisplay = null;
  }

  function getDebrisPalette(barrel, rewarded) {
    if (barrel.style === 'tires') {
      return rewarded
        ? [0x1c212b, 0x2f3644, 0xe8213a, 0xffd23f, barrel.accentColor]
        : [0x1a1f28, 0x2b3240, 0x5c667a, 0xd91c36];
    }
    if (barrel.style === 'barrel') {
      return rewarded
        ? [0xe8213a, 0xff6a24, 0xffd23f, 0x2b303a, barrel.accentColor]
        : [0xd91c36, 0x8f1022, 0x2b303a, 0xffbe26];
    }
    // Armored crate
    return rewarded
      ? [0x2a344c, 0xffa726, 0xffd23f, barrel.accentColor, 0xffffff]
      : [0x2a344c, 0x45526e, 0xffa726, 0x1a1e2b];
  }

  function grantBarrelReward(barrel) {
    const x = barrel.x;
    const y = barrel.height + 1.0;
    const z = barrel.z;

    // Check for weapon tier downgrade (never replace a stronger equipped weapon with a lower-tier barrel reward)
    const isWeaponReward = barrel.rewardType === 'weapon' && Boolean(barrel.rewardWeaponId);
    const nextWeaponDef = isWeaponReward ? weaponsCfg[barrel.rewardWeaponId] || {} : null;
    const currentWeaponDef = state?.weaponId ? weaponsCfg[state.weaponId] || null : null;
    const nextWeaponTier = Number.isFinite(nextWeaponDef?.tier) ? nextWeaponDef.tier : 1;
    const currentWeaponTier = Number.isFinite(currentWeaponDef?.tier) ? currentWeaponDef.tier : 0;
    const isWeaponDowngrade = Boolean(
      isWeaponReward && state && state.weaponId && nextWeaponTier < currentWeaponTier
    );

    // Apply bonus coins & score cleanly
    const coinMult = state && Number.isFinite(state.coinMult) ? state.coinMult : 1;
    const downgradeExtraCoins = isWeaponDowngrade
      ? Math.max(20, Math.round((25 + nextWeaponTier * 10) * coinMult))
      : 0;
    const grantedCoins = Math.max(0, Math.round((barrel.coins || 0) * coinMult)) + downgradeExtraCoins;
    const grantedScore = Math.max(50, Math.round(barrel.maxHp * 0.5)) + (isWeaponDowngrade ? 100 : 0);
    if (state) {
      if (Number.isFinite(state.runCoins)) state.runCoins += grantedCoins;
      if (Number.isFinite(state.coins)) state.coins += grantedCoins;
      if (Number.isFinite(state.score)) state.score += grantedScore;
    }

    events?.emit?.('barrel:break', {
      barrel,
      id: barrel.id,
      x,
      y: barrel.height * 0.65,
      z,
      style: barrel.style,
      rewardType: barrel.rewardType,
      rewardWeaponId: isWeaponDowngrade ? null : barrel.rewardWeaponId,
      weaponId: isWeaponDowngrade ? null : barrel.rewardWeaponId,
      originalWeaponId: isWeaponReward ? barrel.rewardWeaponId : null,
      downgradePrevented: isWeaponDowngrade,
      rewardBuffId: barrel.rewardBuffId,
      buffId: barrel.rewardBuffId,
      rewardValue: barrel.rewardValue,
      rewardLabel: barrel.rewardLabel,
      color: barrel.accentColor,
      coins: grantedCoins,
      bonusCoins: downgradeExtraCoins,
      score: grantedScore,
      coinsApplied: true,
      rewarded: true,
      crashed: false,
      shake: 0.55,
      hitStop: 0.032,
    });

    events?.emit?.('shake', { amount: 0.55, intensity: 0.55, hitStop: 0.032 });

    if (isWeaponReward) {
      if (isWeaponDowngrade) {
        // Keep the player's stronger weapon (skip weapon:pickup); convert barrel into bonus squad + coins!
        let squadDelta = 0;
        if (state && Number.isFinite(state.squadCount) && state.squadCount > 0) {
          const prevCount = state.squadCount;
          const nextCount = clamp(prevCount + 3, 1, 120);
          squadDelta = nextCount - prevCount;
          state.squadCount = nextCount;
          if (Number.isFinite(state.peakSquad)) {
            state.peakSquad = Math.max(state.peakSquad, nextCount);
          }
          if (squadDelta > 0) {
            events?.emit?.('squad:change', {
              delta: squadDelta,
              count: nextCount,
              source: 'barrel_bonus',
              x,
              y,
              z,
            });
          }
        }
        const bonusText =
          squadDelta > 0
            ? `+${squadDelta} БОЙЦА • +${downgradeExtraCoins} МОНЕТ!`
            : `+${downgradeExtraCoins} МОНЕТ!`;
        events?.emit?.('popup', {
          x,
          y: y + 0.4,
          z,
          text: bonusText,
          color: COLORS.lime || COLORS.orange || '#C6FF2E',
          scale: 1.24,
        });
      } else {
        const wDef = nextWeaponDef || {};
        if (state) {
          state.weaponId = barrel.rewardWeaponId;
        }
        events?.emit?.('weapon:pickup', {
          weaponId: barrel.rewardWeaponId,
          id: barrel.rewardWeaponId,
          name: wDef.ruName || barrel.rewardLabel,
          ruName: wDef.ruName || barrel.rewardLabel,
          tier: nextWeaponTier,
          color: colorToHexCss(wDef.color ?? barrel.accentColor),
          x,
          y,
          z,
          barrel,
        });
      }
    } else if (barrel.rewardType === 'buff' && barrel.rewardBuffId) {
      const bDef = buffsCfg[barrel.rewardBuffId] || {};
      const duration = Number.isFinite(bDef.duration) ? bDef.duration : 8;
      if (state) {
        if (barrel.rewardBuffId === 'giant_bullets') {
          state.giantBulletsTimer = Math.max(state.giantBulletsTimer || 0, duration || 10);
        } else if (barrel.rewardBuffId === 'frenzy_x3') {
          state.frenzyTimer = Math.max(state.frenzyTimer || 0, duration || 8);
        } else if (barrel.rewardBuffId === 'mini_tank') {
          state.hasTank = true;
        } else if (barrel.rewardBuffId === 'battle_drone') {
          state.hasDrone = true;
        }
      }
      events?.emit?.('buff:trigger', {
        buffId: barrel.rewardBuffId,
        id: barrel.rewardBuffId,
        type: barrel.rewardBuffId,
        name: bDef.ruName || barrel.rewardLabel,
        ruName: bDef.ruName || barrel.rewardLabel,
        duration,
        color: colorToHexCss(bDef.color ?? barrel.accentColor),
        x,
        y,
        z,
        barrel,
      });
    } else if (barrel.rewardType === 'squad') {
      const delta = Math.max(1, Math.round(Number(barrel.rewardValue) || 5));
      if (state && Number.isFinite(state.squadCount)) {
        state.squadCount = clamp(state.squadCount + delta, 1, 120);
        if (Number.isFinite(state.peakSquad)) {
          state.peakSquad = Math.max(state.peakSquad, state.squadCount);
        }
      }
      events?.emit?.('squad:change', {
        delta,
        count: state?.squadCount ?? delta,
        source: 'barrel',
        x,
        y,
        z,
      });
      events?.emit?.('popup', {
        x,
        y,
        z,
        text: `+${delta}!`,
        color: COLORS.cyan || '#23F0FF',
        scale: 1.25,
      });
    } else if (barrel.rewardType === 'coins') {
      events?.emit?.('popup', {
        x,
        y,
        z,
        text: `+${grantedCoins} МОНЕТ!`,
        color: COLORS.orange || '#FFAF2D',
        scale: 1.2,
      });
    }
  }

  function destroyBarrel(barrel, opts) {
    if (!barrel || !barrel.active || barrel.broken) return false;

    const options =
      typeof opts === 'boolean'
        ? { grantReward: opts }
        : opts && typeof opts === 'object'
        ? opts
        : {};

    // Determine whether this destruction earned the reward:
    // - Explicitly requested via options.grantReward / options.reward
    // - Otherwise true ONLY if barrel HP actually reached 0 (and not crashed into squad)
    let shouldReward;
    if (options.grantReward !== undefined) {
      shouldReward = Boolean(options.grantReward);
    } else if (options.reward !== undefined) {
      shouldReward = Boolean(options.reward);
    } else {
      shouldReward = barrel.hp <= 0 && !options.crashed && !options.fromSquadCollision;
    }

    barrel.active = false;
    barrel.broken = true;
    barrel.collided = Boolean(options.crashed || options.fromSquadCollision || !shouldReward);

    // Explosive 3D rubber/crate/metal debris burst + massive golden celebration shower on break
    const palette = getDebrisPalette(barrel, shouldReward);
    if (shouldReward) {
      spawnDebrisBurst(barrel.x, barrel.height * 0.52, barrel.z, palette, 24, 1.28, 1.15, 0.8);
      spawnDebrisBurst(
        barrel.x,
        barrel.height * 0.72,
        barrel.z,
        [0xffd23f, 0xfff3a3, 0xffaf2d, barrel.accentColor, 0xc6ff2e],
        26,
        1.52,
        1.18,
        2.6
      );
    } else {
      spawnDebrisBurst(barrel.x, barrel.height * 0.55, barrel.z, palette, 24, 1.08, 1.05, 0.4);
    }

    if (shouldReward) {
      grantBarrelReward(barrel);
    } else {
      events?.emit?.('barrel:shatter', {
        barrel,
        id: barrel.id,
        x: barrel.x,
        y: barrel.height * 0.55,
        z: barrel.z,
        style: barrel.style,
        crashed: true,
      });
    }

    const idx = activeBarrels.indexOf(barrel);
    if (idx !== -1) {
      activeBarrels.splice(idx, 1);
    }
    removeBarrelVisuals(barrel);
    return true;
  }

  function hitBarrel(barrel, damage) {
    if (!barrel || !barrel.active || barrel.broken) return false;
    const dmg = Number(damage);
    if (!Number.isFinite(dmg) || dmg <= 0) return false;

    barrel.hp = Math.max(0, barrel.hp - dmg);
    if (barrel._hitSquish <= 0.35) {
      barrel._hitSquish = 1.0;
    } else {
      barrel._hitSquish = Math.min(1.0, barrel._hitSquish + 0.18);
    }
    // Throttle emissive hit flash so dark rubber tires stay crisp & legible under continuous rapid fire
    if (barrel._hitFlash <= 0.15 && elapsed - barrel._lastFlashTime >= HIT_FLASH_COOLDOWN) {
      barrel._hitFlash = 1.0;
      barrel._lastFlashTime = elapsed;
    }
    barrel._hitKickZ = -0.22;

    // Rate-limited tactile rubber/spark impact chips
    if (elapsed - barrel._lastChipTime >= HIT_CHIP_COOLDOWN) {
      barrel._lastChipTime = elapsed;
      const chipColors =
        barrel.style === 'tires'
          ? [0x1c212b, 0xffd23f, 0xff4455]
          : barrel.style === 'barrel'
          ? [0xe8213a, 0xffbe26, 0xffffff]
          : [0x2a344c, 0xffa726, barrel.accentColor];
      spawnDebrisBurst(barrel.x, barrel.height * 0.5, barrel.z + 0.95, chipColors, 3, 0.52);
    }

    const displayHp = Math.ceil(barrel.hp);
    if (displayHp !== barrel._lastDisplayedHp && barrel._hpDisplay) {
      barrel._lastDisplayedHp = displayHp;
      barrel._hpDisplay.draw(displayHp, barrel.maxHp, false);
    }

    events?.emit?.('barrel:hit', {
      barrel,
      id: barrel.id,
      x: barrel.x,
      y: barrel.height * 0.55,
      z: barrel.z,
      damage: dmg,
      hp: barrel.hp,
      maxHp: barrel.maxHp,
      style: barrel.style,
    });

    if (barrel.hp <= 0) {
      destroyBarrel(barrel, { grantReward: true });
      return true;
    }
    return false;
  }

  function applyFallbackSquadCrash(barrel) {
    const squadLoss = barrel.squadDamage || 3;
    if (state && Number.isFinite(state.squadCount)) {
      const nextCount = Math.max(0, state.squadCount - squadLoss);
      const actualLoss = state.squadCount - nextCount;
      state.squadCount = nextCount;
      events?.emit?.('squad:change', {
        delta: -actualLoss,
        count: nextCount,
        source: 'barrel_crash',
        x: barrel.x,
        y: 1.0,
        z: 0,
      });
    }

    events?.emit?.('player:hit', {
      source: 'barrel',
      damage: squadLoss,
      x: barrel.x,
      y: 1.0,
      z: 0,
    });
    events?.emit?.('shake', { amount: 0.55, intensity: 0.55, hitStop: 0.032 });
    events?.emit?.('popup', {
      x: barrel.x,
      y: 1.6,
      z: 0,
      text: `-${squadLoss}`,
      color: '#FF2B55',
      scale: 1.2,
    });

    destroyBarrel(barrel, { grantReward: false, crashed: true, fromSquadCollision: true });

    if (state && Number.isFinite(state.squadCount) && state.squadCount <= 0) {
      if (state.phase === 'playing') {
        state.phase = 'gameover';
      }
      events?.emit?.('game:over', { reason: 'barrel_crash' });
    }
  }

  function update(dt) {
    if (state && state.phase === 'paused') return;
    const step = clamp(Number(dt) || 0, 0, 0.1);
    if (step <= 0) return;

    elapsed += step;
    updateDebris(step);

    const moveSpeed = Number.isFinite(state?.speed) ? state.speed : bridgeCfg.baseSpeed;
    const despawnZ = bridgeCfg.despawnZ ?? 12;
    const isPlaying = !state || !state.phase || state.phase === 'playing';
    const squadX = Number.isFinite(state?.squadX) ? state.squadX : 0;

    for (let i = activeBarrels.length - 1; i >= 0; i--) {
      const b = activeBarrels[i];
      if (!b || !b.active) {
        activeBarrels.splice(i, 1);
        continue;
      }

      // Advance down the bridge toward player at z = 0
      b.z += moveSpeed * b.speedMult * step;
      b.mesh.position.set(b.x, 0, b.z);

      // Low-HP urgent state (< 40% HP): hot pulse, rising tremble & sparks spitting off tires!
      const hpRatio = b.maxHp > 0 ? b.hp / b.maxHp : 1;
      const isUrgent = hpRatio < LOW_HP_THRESHOLD && hpRatio > 0;
      const urgency = isUrgent ? clamp((LOW_HP_THRESHOLD - hpRatio) / LOW_HP_THRESHOLD, 0, 1) : 0;
      const hotFreq = 10 + urgency * 12;
      const hotWave = isUrgent ? 0.5 + 0.5 * Math.sin(elapsed * hotFreq + b._bobPhase) : 0;

      // Hit squish & spring bounce animation (layered with urgent heartbeat swell below 40% HP)
      if (b._hitSquish > 0) {
        b._hitSquish = Math.max(0, b._hitSquish - step * 8.5);
        const s = b._hitSquish;
        const swell = isUrgent ? (0.02 + 0.035 * urgency) * hotWave : 0;
        const sx = 1 + 0.17 * s + swell;
        const sy = 1 - 0.19 * s + swell * 0.5;
        const sz = 1 + 0.17 * s + swell;
        b._bodyGroup.scale.set(sx, sy, sz);
      } else if (isUrgent) {
        const pulseScale = 1 + (0.024 + 0.044 * urgency) * hotWave;
        b._bodyGroup.scale.set(pulseScale, pulseScale, pulseScale);
      } else if (b._bodyGroup.scale.x !== 1) {
        b._bodyGroup.scale.set(1, 1, 1);
      }

      // Subtle bullet impact knockback jiggle on visual body
      if (Math.abs(b._hitKickZ) > 0.002) {
        b._hitKickZ *= Math.exp(-18 * step);
        b._bodyGroup.position.z = b._hitKickZ;
      } else if (b._bodyGroup.position.z !== 0) {
        b._bodyGroup.position.z = 0;
      }

      // Urgent tremble & live sparks flying off tires below 40% HP
      if (isUrgent) {
        const tremorAmp = 0.024 + 0.046 * urgency;
        b._bodyGroup.position.x = Math.sin(elapsed * (36 + urgency * 22) + b._bobPhase) * tremorAmp;

        const sparkInterval = 0.16 - urgency * 0.095;
        if (elapsed - b._lastSparkTime >= sparkInterval) {
          b._lastSparkTime = elapsed;
          spawnTireSparks(b, urgency);
        }
      } else if (b._bodyGroup.position.x !== 0) {
        b._bodyGroup.position.x = 0;
      }

      // Emissive flash decay on hit (brief subtle pulse so sculpted dark charcoal rubber never washes out)
      if (b._hitFlash > 0) {
        b._hitFlash = Math.max(0, b._hitFlash - step * 14.0);
        const f = b._hitFlash;
        for (let m = 0; m < b._flashMaterials.length; m++) {
          const mat = b._flashMaterials[m];
          mat.emissive.copy(_flashColor);
          mat.emissiveIntensity = f * 0.28;
        }
        if (b._plaqueFaceMat) {
          b._plaqueFaceMat.emissiveIntensity = 0.22 + f * 0.18;
        }
      } else if (isUrgent) {
        // Fiery hot-orange internal pulse below 40% HP (capped <= 0.24 so dark rubber lugs stay razor-sharp)
        const hotGlow = 0.05 + (0.08 + 0.11 * urgency) * hotWave;
        for (let m = 0; m < b._flashMaterials.length; m++) {
          const mat = b._flashMaterials[m];
          mat.emissive.copy(_hotPulseColor);
          mat.emissiveIntensity = hotGlow;
        }
        if (b._plaqueFaceMat) {
          b._plaqueFaceMat.emissiveIntensity = 0.24 + (0.06 + 0.10 * urgency) * hotWave;
        }
      } else {
        for (let m = 0; m < b._flashMaterials.length; m++) {
          if (b._flashMaterials[m].emissiveIntensity !== 0) {
            b._flashMaterials[m].emissiveIntensity = 0;
          }
        }
        if (b._plaqueFaceMat) {
          b._plaqueFaceMat.emissiveIntensity = 0.22;
        }
      }

      // Animate floating holographic weapon pickup / bonus orb + golden ring
      const sc = b._showcase;
      if (sc) {
        const bob = Math.sin(elapsed * (3.4 + urgency * 1.8) + b._bobPhase) * 0.2;
        sc.rewardPivot.position.y = sc.baseHoverY + bob;
        sc.modelSpinGroup.rotation.y += step * (2.25 + urgency * 1.6);
        sc.outerRing.rotation.z += step * (1.95 + urgency * 2.5);
        sc.outerRing.rotation.y = Math.sin(elapsed * 1.7 + b._bobPhase) * 0.35;
        sc.innerRing.rotation.y -= step * (2.6 + urgency * 2.2);
        sc.innerRing.rotation.x = 0.55 + Math.cos(elapsed * 2.1 + b._bobPhase) * 0.25;
        if (sc.rawPickupMesh?.userData?.animate) {
          sc.rawPickupMesh.userData.animate(step, elapsed);
        }
      }

      // Fallback safety collision with player squad if unbroken barrel wasn't already resolved by collision.js at z≈0
      if (
        isPlaying &&
        !b.collided &&
        b.z >= FALLBACK_SQUAD_COLLIDE_Z_MIN &&
        b.z <= FALLBACK_SQUAD_COLLIDE_Z_MAX
      ) {
        const dx = Math.abs(b.x - squadX);
        if (dx < b.radius + 0.85) {
          applyFallbackSquadCrash(b);
          continue;
        }
      }

      // Despawn cleanly behind camera
      if (b.z > despawnZ) {
        b.active = false;
        activeBarrels.splice(i, 1);
        removeBarrelVisuals(b);
      }
    }
  }

  function getActive() {
    return activeBarrels.filter((b) => b && b.active && !b.broken);
  }

  function reset() {
    for (let i = activeBarrels.length - 1; i >= 0; i--) {
      const b = activeBarrels[i];
      if (b) {
        b.active = false;
        removeBarrelVisuals(b);
      }
    }
    activeBarrels.length = 0;

    for (let i = 0; i < MAX_DEBRIS; i++) {
      debrisPool[i].active = false;
    }
    debrisMesh.count = 0;
    debrisCursor = 0;
    elapsed = 0;
  }

  function dispose() {
    reset();
    if (rootGroup.parent) {
      rootGroup.parent.remove(rootGroup);
    }
    sharedGeos.forEach((g) => g.dispose?.());
    sharedMats.forEach((m) => m.dispose?.());
    sharedTex.forEach((t) => t.dispose?.());
    sharedGeos.clear();
    sharedMats.clear();
    sharedTex.clear();
  }

  return {
    spawnBarrel,
    update,
    getActive,
    hitBarrel,
    destroyBarrel,
    reset,
    dispose,
  };
}
