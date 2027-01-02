// Война за трон (Throne Rush v2) — Atmospheric Low-Poly Citadel Props & Flora
// Strict mobile-60fps budget: <= 2,400 triangles total, MeshLambertMaterial / MeshBasicMaterial only,
// 0 PointLights, 0 shadow casters/receivers, zero per-frame allocations.

import * as THREE from '../../vendor/three.module.min.js';

const BANNER_SPECS = [
  // 2 Royal standards flanking the Citadel Keep (-5.5, 2.0, -7.5)
  { x: -8.55, y: 2.0, z: -9.15, yaw: 0.35, phase: 0.0, scale: 1.12 },
  { x: -2.45, y: 2.0, z: -9.15, yaw: -0.35, phase: 1.1, scale: 1.12 },
  // 3 Front golden-ochre parapet banners (keeping pad_left_stairs, tower_right_stairs & pad_frost_tower at (10.2,-0.4) clear!)
  { x: -11.85, y: 2.94, z: 1.18, yaw: 0.0, phase: 0.6, scale: 1.0 },
  { x: -9.25, y: 2.94, z: 1.18, yaw: 0.0, phase: 1.9, scale: 1.0 },
  { x: 13.15, y: 2.94, z: 1.18, yaw: 0.0, phase: 3.8, scale: 1.0 },
  // 3 Side parapet banners (x = ±13.45, coping top y = 2.94, clear of catapult, barracks & frost tower)
  { x: -13.45, y: 2.94, z: -10.8, yaw: Math.PI * 0.5, phase: 1.4, scale: 0.96 },
  { x: -13.45, y: 2.94, z: -5.4, yaw: Math.PI * 0.5, phase: 2.5, scale: 0.96 },
  { x: 13.45, y: 2.94, z: -10.8, yaw: -Math.PI * 0.5, phase: 3.2, scale: 0.96 },
  // 2 Rear citadel curb banners (z = -13.85, curb top y = 2.68, framing pad_gold_mine at (4.2, -9.8) cleanly)
  { x: 1.45, y: 2.68, z: -13.85, yaw: 0.0, phase: 4.4, scale: 1.04 },
  { x: 8.35, y: 2.68, z: -13.85, yaw: 0.0, phase: 2.7, scale: 1.02 },
];

// 6 Medieval iron fire braziers: 4 mounted directly on the staircase newel finials + 2 flanking Keep door
// Completely clear of pad_oil_trap (0.0, 1.0, 3.6) and pad_keep (-5.5, 2.0, -3.2)
const BRAZIER_SPECS = [
  // Staircase top newel pillars (map.js: x = ±3.48, finial top y = 3.27, z = 1.05)
  { x: -3.48, y: 3.27, z: 1.05, pedestalH: 0.0, scale: 0.96, phase: 0.0 },
  { x: 3.48, y: 3.27, z: 1.05, pedestalH: 0.0, scale: 0.96, phase: 1.7 },
  // Staircase bottom newel pillars (map.js: x = ±3.48, finial top y = 1.47, z = 6.30)
  { x: -3.48, y: 1.47, z: 6.30, pedestalH: 0.0, scale: 1.0, phase: 3.1 },
  { x: 3.48, y: 1.47, z: 6.30, pedestalH: 0.0, scale: 1.0, phase: 4.6 },
  // Keep entrance flanking braziers on stone pedestals
  { x: -7.25, y: 2.0, z: -5.05, pedestalH: 0.62, scale: 1.04, phase: 2.3 },
  { x: -3.75, y: 2.0, z: -5.05, pedestalH: 0.62, scale: 1.04, phase: 5.2 },
];

// 7 Wooden oak barrels tucked cleanly around the Keep and rear supply corners
const BARREL_SPECS = [
  // Keep right-flank cluster
  { x: -2.65, y: 2.0, z: -7.35, scale: 1.0, tiltZ: 0.0, yaw: 0.2 },
  { x: -2.45, y: 2.0, z: -8.15, scale: 0.94, tiltZ: 0.0, yaw: 1.1 },
  { x: -2.95, y: 2.0, z: -8.55, scale: 0.88, tiltZ: 0.0, yaw: 2.4 },
  // Keep left-flank supply cluster (clear of catapult at -9.4, -4.6)
  { x: -8.55, y: 2.0, z: -7.75, scale: 1.0, tiltZ: 0.0, yaw: 0.7 },
  { x: -8.95, y: 2.0, z: -8.45, scale: 0.92, tiltZ: 0.0, yaw: 1.9 },
  // Rear wall supply stash (clear of pad_gold_mine at 4.2, -9.8)
  { x: -0.95, y: 2.0, z: -12.75, scale: 0.98, tiltZ: 0.0, yaw: 0.5 },
  { x: 11.45, y: 2.0, z: -12.35, scale: 0.96, tiltZ: 0.0, yaw: 1.4 },
];

// 5 Wooden supply crates + 2 medieval weapon racks (spears & royal shields) beside Keep & rear wall
const CRATE_SPECS = [
  { x: -2.65, y: 2.0, z: -6.35, sx: 0.92, sy: 0.76, sz: 0.86, yaw: 0.14 },
  { x: -8.45, y: 2.0, z: -6.85, sx: 0.88, sy: 0.72, sz: 0.88, yaw: -0.18 },
  { x: -1.95, y: 2.0, z: -12.65, sx: 1.05, sy: 0.84, sz: 0.92, yaw: 0.06 },
  { x: -10.55, y: 2.0, z: -12.55, sx: 0.96, sy: 0.78, sz: 0.90, yaw: -0.22 },
  { x: 12.15, y: 2.0, z: -11.45, sx: 0.94, sy: 0.76, sz: 0.94, yaw: 0.28 },
];

const WEAPON_RACK_SPECS = [
  // Right of Keep courtyard corner
  { x: -2.55, y: 2.0, z: -9.85, yaw: 0.35 },
  // Rear courtyard armory rack
  { x: -0.1, y: 2.0, z: -12.95, yaw: -0.08 },
];

// 14 Low-poly faceted cliff boulders hugging cliff bases, valley flanks & rear escarpment
const BOULDER_SPECS = [
  // Along front cliff retaining base (y = 0 valley edge, clear of stairs, bastion fronts & frost tower)
  { x: -13.1, z: 3.1, sx: 1.35, sy: 0.95, sz: 1.15, rx: 0.2, ry: 0.5, rz: 0.1, color: 0x8a6d5b },
  { x: -10.6, z: 2.7, sx: 0.92, sy: 0.68, sz: 0.88, rx: -0.1, ry: 1.2, rz: 0.2, color: 0x775c4b },
  { x: -8.6, z: 2.6, sx: 0.74, sy: 0.55, sz: 0.72, rx: 0.3, ry: 2.1, rz: -0.1, color: 0x997a65 },
  { x: 9.0, z: 2.75, sx: 0.82, sy: 0.58, sz: 0.78, rx: 0.15, ry: 0.9, rz: 0.2, color: 0x8c6f5c },
  { x: 11.4, z: 3.05, sx: 1.18, sy: 0.82, sz: 1.02, rx: -0.2, ry: 2.6, rz: 0.1, color: 0x735848 },
  { x: 13.7, z: 3.45, sx: 1.42, sy: 1.02, sz: 1.22, rx: 0.1, ry: 1.7, rz: -0.2, color: 0x8a6d5b },
  // Left canyon valley flank (outside playable walk margin x <= -15.6)
  { x: -16.8, z: 9.4, sx: 1.45, sy: 1.05, sz: 1.25, rx: 0.25, ry: 0.4, rz: 0.15, color: 0x755a4a },
  { x: -17.4, z: 14.8, sx: 1.28, sy: 0.88, sz: 1.38, rx: -0.15, ry: 1.9, rz: 0.2, color: 0x8f715e },
  { x: -17.2, z: 21.6, sx: 1.52, sy: 1.12, sz: 1.32, rx: 0.1, ry: 2.8, rz: -0.1, color: 0x6c5344 },
  // Right canyon valley flank (clear of outpost at 7.6, 12.0)
  { x: 16.9, z: 9.2, sx: 1.38, sy: 0.96, sz: 1.22, rx: 0.2, ry: 2.2, rz: -0.15, color: 0x785d4c },
  { x: 17.5, z: 15.6, sx: 1.48, sy: 1.05, sz: 1.30, rx: -0.2, ry: 0.8, rz: 0.1, color: 0x8b6e5b },
  { x: 17.2, z: 22.4, sx: 1.32, sy: 0.92, sz: 1.24, rx: 0.15, ry: 1.5, rz: 0.25, color: 0x6f5647 },
  // Rear plateau cliff-edge rocks tucked against rear retaining wall (clear of pad_gold_mine)
  { x: 6.4, z: -13.15, sx: 0.82, sy: 0.56, sz: 0.68, rx: 0.1, ry: 0.7, rz: 0.1, color: 0x9b7c67 },
  { x: -12.35, z: -12.95, sx: 0.90, sy: 0.64, sz: 0.76, rx: -0.1, ry: 2.3, rz: 0.15, color: 0x846755 },
];

// 12 Stylized Mediterranean Cypresses (slender emerald spires on canyon terraces & cliff cheeks)
// All coordinates verified >= 2.0 units clear of map.js trees and >= 3.2 units clear of all 10 build pads!
const CYPRESS_SPECS = [
  // Rear canyon terraces framing the Keep & sunlit horizon
  { x: -9.2, y: 6.2, z: -15.4, sx: 1.08, sy: 1.18, ry: 0.4 },
  { x: -5.4, y: 7.0, z: -16.1, sx: 1.16, sy: 1.28, ry: 1.3 },
  { x: 1.4, y: 6.4, z: -15.8, sx: 1.12, sy: 1.24, ry: 2.1 },
  { x: 8.8, y: 6.8, z: -15.5, sx: 1.10, sy: 1.20, ry: 0.9 },
  { x: 15.2, y: 6.0, z: -15.0, sx: 1.04, sy: 1.14, ry: 2.7 },
  // Left canyon wall & front escarpment cheek
  { x: -15.5, y: 5.2, z: -11.4, sx: 1.02, sy: 1.12, ry: 0.2 },
  { x: -15.6, y: 4.8, z: -4.0, sx: 1.06, sy: 1.16, ry: 1.8 },
  { x: -13.2, y: 1.28, z: 2.25, sx: 0.92, sy: 0.98, ry: 0.7 },
  // Right canyon wall & front escarpment cheek (cleanly below & outside pad_frost_tower)
  { x: 15.5, y: 5.3, z: -11.6, sx: 1.04, sy: 1.14, ry: 2.4 },
  { x: 15.6, y: 4.7, z: -3.6, sx: 1.05, sy: 1.15, ry: 0.5 },
  { x: 13.35, y: 1.28, z: 2.35, sx: 0.92, sy: 0.96, ry: 1.6 },
  // Left lower valley cliff overlook
  { x: -19.5, y: 3.25, z: 12.6, sx: 1.02, sy: 1.10, ry: 2.9 },
];

// 12 Tiered Mediterranean Pines (rich layered #2C6B3F / #3E8A4D evergreens framing canyon rims)
const PINE_SPECS = [
  // Rear canyon upper mesas
  { x: -14.6, y: 6.0, z: -16.6, sx: 1.12, sy: 1.16, ry: 0.6 },
  { x: -7.6, y: 7.0, z: -17.6, sx: 1.18, sy: 1.22, ry: 1.9 },
  { x: -0.4, y: 6.4, z: -17.4, sx: 1.15, sy: 1.18, ry: 2.8 },
  { x: 3.8, y: 6.0, z: -16.2, sx: 1.06, sy: 1.10, ry: 0.3 },
  { x: 10.6, y: 6.8, z: -17.4, sx: 1.14, sy: 1.18, ry: 1.4 },
  // Left canyon flank & cliff drop-off
  { x: -17.4, y: 5.3, z: -9.2, sx: 1.05, sy: 1.08, ry: 2.2 },
  { x: -15.6, y: 3.85, z: 3.4, sx: 1.04, sy: 1.06, ry: 0.9 },
  { x: -16.0, y: 1.62, z: 6.8, sx: 0.96, sy: 0.98, ry: 1.7 },
  // Right canyon flank & valley rim
  { x: 15.6, y: 3.75, z: 3.6, sx: 1.04, sy: 1.06, ry: 2.5 },
  { x: 16.0, y: 1.62, z: 6.9, sx: 0.96, sy: 0.98, ry: 0.4 },
  { x: 19.6, y: 3.15, z: 12.8, sx: 1.08, sy: 1.10, ry: 1.2 },
  { x: -20.4, y: 2.85, z: 21.8, sx: 1.12, sy: 1.14, ry: 2.1 },
];

const SPARKS_PER_BRAZIER = 4; // 6 braziers * 4 = 24 live rising orange sparks
const TOTAL_SPARKS = BRAZIER_SPECS.length * SPARKS_PER_BRAZIER;
const TOTAL_SUN_MOTES = 20;

/**
 * Merges static transformed geometries with per-part vertex colors into 1 lean BufferGeometry.
 */
function mergeColoredParts(parts) {
  const prepared = [];
  let totalVerts = 0;

  const posVec = new THREE.Vector3();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const scaleVec = new THREE.Vector3();
  const mat = new THREE.Matrix4();
  const tmpColor = new THREE.Color();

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

    tmpColor.setHex(p.color !== undefined ? p.color : 0xffffff);
    prepared.push({ g, count: posAttr.count, r: tmpColor.r, gr: tmpColor.g, b: tmpColor.b });
    totalVerts += posAttr.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (let i = 0; i < prepared.length; i++) {
    const item = prepared[i];
    const posArr = item.g.attributes.position.array;
    const normArr = item.g.attributes.normal ? item.g.attributes.normal.array : null;

    positions.set(posArr, offset * 3);
    if (normArr) {
      normals.set(normArr, offset * 3);
    }
    for (let v = 0; v < item.count; v++) {
      const idx = (offset + v) * 3;
      colors[idx] = item.r;
      colors[idx + 1] = item.gr;
      colors[idx + 2] = item.b;
    }
    offset += item.count;
    item.g.dispose?.();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Tiny crisp royal blue heraldic banner CanvasTexture (64x128) with golden trim & crown emblem.
 */
function createBannerTexture() {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Royal cobalt blue cloth gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#247BFF');
  grad.addColorStop(0.55, '#1A65DC');
  grad.addColorStop(1, '#1249A8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);

  // Subtle vertical cloth weave stripe
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(26, 0, 12, 128);

  // Golden side border trims
  ctx.fillStyle = '#FFD23F';
  ctx.fillRect(4, 0, 4, 118);
  ctx.fillRect(56, 0, 4, 118);
  ctx.fillRect(4, 4, 56, 5);
  ctx.fillRect(4, 114, 56, 6);

  // Crisp golden crown heraldry centered on the banner
  ctx.fillStyle = '#FFD23F';
  ctx.beginPath();
  ctx.moveTo(16, 68);
  ctx.lineTo(14, 44);
  ctx.lineTo(24, 54);
  ctx.lineTo(32, 38);
  ctx.lineTo(40, 54);
  ctx.lineTo(50, 44);
  ctx.lineTo(48, 68);
  ctx.closePath();
  ctx.fill();

  // Crown base band
  ctx.fillStyle = '#E6A817';
  ctx.fillRect(16, 68, 32, 6);

  const tex = new THREE.CanvasTexture(canvas);
  if ('SRGBColorSpace' in THREE) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds 1 single dynamic BufferGeometry holding all 10 royal banner cloths (6 tris each = 60 tris total)
 * with base local vertices cached for ultra-fast sinusoidal breeze animation in update(dt).
 */
function buildAnimatedBannersMesh(specs, material) {
  const SEG_Y = 3; // 3 vertical bands -> 6 triangles per banner, smooth wave ripple
  const W = 0.74;
  const H = 1.42;
  const vertsPerBanner = SEG_Y * 6; // 2 tris * 3 verts per vertical band = 18 verts
  const totalVerts = specs.length * vertsPerBanner;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  // Precompute per-banner transform basis so update(dt) is pure scalar math (0 allocations!)
  const clothMeta = [];

  let vCursor = 0;
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const s = sp.scale || 1.0;
    const cosY = Math.cos(sp.yaw || 0);
    const sinY = Math.sin(sp.yaw || 0);
    // Top crossbar hang anchor in world space (slightly forward of flagpole along local +Z)
    const anchorX = sp.x + sinY * (0.09 * s);
    const anchorY = sp.y + 2.48 * s;
    const anchorZ = sp.z + cosY * (0.09 * s);

    // Local +X (banner width) and +Z (wave normal) in world XZ
    const rightX = cosY;
    const rightZ = -sinY;
    const fwdX = sinY;
    const fwdZ = cosY;

    const startVert = vCursor;
    for (let r = 0; r < SEG_Y; r++) {
      const v0 = r / SEG_Y;
      const v1 = (r + 1) / SEG_Y;
      // Gentle royal pennant taper toward the bottom tip
      const halfW0 = W * 0.5 * s * (1.0 - v0 * 0.18);
      const halfW1 = W * 0.5 * s * (1.0 - v1 * 0.18);
      const y0 = anchorY - v0 * H * s;
      const y1 = anchorY - v1 * H * s;

      const corners = [
        // Tri 1: TL, BL, TR
        { lx: -halfW0, y: y0, u: 0, v: 1 - v0 },
        { lx: -halfW1, y: y1, u: 0, v: 1 - v1 },
        { lx: halfW0, y: y0, u: 1, v: 1 - v0 },
        // Tri 2: TR, BL, BR
        { lx: halfW0, y: y0, u: 1, v: 1 - v0 },
        { lx: -halfW1, y: y1, u: 0, v: 1 - v1 },
        { lx: halfW1, y: y1, u: 1, v: 1 - v1 },
      ];

      for (let k = 0; k < 6; k++) {
        const c = corners[k];
        const idx3 = vCursor * 3;
        const idx2 = vCursor * 2;
        positions[idx3] = anchorX + rightX * c.lx;
        positions[idx3 + 1] = c.y;
        positions[idx3 + 2] = anchorZ + rightZ * c.lx;

        normals[idx3] = fwdX;
        normals[idx3 + 1] = 0.08;
        normals[idx3 + 2] = fwdZ;

        uvs[idx2] = c.u;
        uvs[idx2 + 1] = c.v;
        vCursor++;
      }
    }

    clothMeta.push({
      startVert,
      anchorX,
      anchorY,
      anchorZ,
      rightX,
      rightZ,
      fwdX,
      fwdZ,
      scale: s,
      phase: sp.phase || 0,
    });
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'CitadelRoyalBannersCloth';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;

  const rowOffsets = [0, 1, 0, 0, 1, 1];
  const sideSign = [-1, -1, 1, 1, -1, 1];

  function animate(time) {
    const arr = posAttr.array;
    for (let i = 0; i < clothMeta.length; i++) {
      const m = clothMeta[i];
      const s = m.scale;
      let vIdx = m.startVert;

      for (let r = 0; r < SEG_Y; r++) {
        for (let k = 0; k < 6; k++) {
          const row = r + rowOffsets[k]; // 0..3
          const t = row / SEG_Y;         // 0 at pinned crossbar -> 1 at bottom hem
          const halfW = W * 0.5 * s * (1.0 - t * 0.18);
          const lx = sideSign[k] * halfW;

          // Soft traveling medieval castle breeze wave (0 at top bar, smooth billowing ripple below)
          const wave =
            t === 0
              ? 0
              : (Math.sin(time * 2.9 - row * 1.15 + m.phase) * 0.14 +
                  Math.sin(time * 4.7 - row * 1.8 + m.phase * 1.7 + sideSign[k] * 0.35) * 0.045) *
                t *
                s;

          const swayX = t === 0 ? 0 : Math.cos(time * 2.1 + m.phase - row * 0.7) * 0.04 * t * s;
          const yLift = t === 0 ? 0 : Math.abs(wave) * 0.14;

          const idx3 = vIdx * 3;
          arr[idx3] = m.anchorX + m.rightX * (lx + swayX) + m.fwdX * wave;
          arr[idx3 + 1] = m.anchorY - t * H * s + yLift;
          arr[idx3 + 2] = m.anchorZ + m.rightZ * (lx + swayX) + m.fwdZ * wave;
          vIdx++;
        }
      }
    }
    posAttr.needsUpdate = true;
  }

  return { mesh, geo, animate };
}

/**
 * Builds static wooden supply crates & medieval weapon racks (spears + royal shields) in 1 merged BufferGeometry.
 */
function buildCratesAndWeaponRacksGeometry() {
  const parts = [];
  const C_WOOD_MAIN = 0x9b683b;
  const C_WOOD_DARK = 0x6b4527;
  const C_STEEL = 0xc9d2de;
  const C_ROYAL_BLUE = 0x1d6ff2;
  const C_GOLD = 0xffd23f;

  // 5 Wooden Supply Crates (each 24 tris -> 120 tris total)
  for (let i = 0; i < CRATE_SPECS.length; i++) {
    const c = CRATE_SPECS[i];
    parts.push({
      geo: new THREE.BoxGeometry(c.sx, c.sy, c.sz),
      x: c.x,
      y: c.y + c.sy * 0.5,
      z: c.z,
      ry: c.yaw,
      color: C_WOOD_MAIN,
    });
    parts.push({
      geo: new THREE.BoxGeometry(c.sx * 1.07, c.sy * 0.16, c.sz * 1.07),
      x: c.x,
      y: c.y + c.sy * 0.94,
      z: c.z,
      ry: c.yaw,
      color: C_WOOD_DARK,
    });
  }

  // 2 Medieval Weapon Racks with upright iron spears & leaning royal shields
  for (let i = 0; i < WEAPON_RACK_SPECS.length; i++) {
    const r = WEAPON_RACK_SPECS[i];
    const cosY = Math.cos(r.yaw);
    const sinY = Math.sin(r.yaw);
    const place = (lx, ly, lz, geo, color, rx = 0, ry = 0, rz = 0) => {
      parts.push({
        geo,
        x: r.x + cosY * lx + sinY * lz,
        y: r.y + ly,
        z: r.z - sinY * lx + cosY * lz,
        rx,
        ry: r.yaw + ry,
        rz,
        color,
      });
    };

    place(0, 0.10, 0, new THREE.BoxGeometry(1.45, 0.20, 0.44), C_WOOD_DARK);
    place(0, 0.78, -0.06, new THREE.BoxGeometry(1.40, 0.10, 0.10), C_WOOD_MAIN);

    const spearXs = [-0.46, 0.0, 0.46];
    for (let s = 0; s < spearXs.length; s++) {
      const sx = spearXs[s];
      place(sx, 0.92, -0.05, new THREE.CylinderGeometry(0.038, 0.038, 1.72, 4, 1, true), C_WOOD_MAIN, 0.06, 0, (s - 1) * 0.04);
      place(sx, 1.90, 0.0, new THREE.ConeGeometry(0.09, 0.34, 4, 1, true), C_STEEL, 0.06, 0, (s - 1) * 0.04);
    }

    place(0.18, 0.56, 0.24, new THREE.BoxGeometry(0.56, 0.74, 0.08), C_ROYAL_BLUE, -0.26, 0.18, 0);
    place(0.18, 0.58, 0.29, new THREE.ConeGeometry(0.11, 0.10, 4, 1, true), C_GOLD, Math.PI * 0.5 - 0.26, 0.18, 0);
  }

  return mergeColoredParts(parts);
}

/**
 * Stylized Mediterranean Cypress (26 tris/tree): tapered cedar trunk + 3 stacked slender emerald cones.
 */
function buildCypressGeometry() {
  return mergeColoredParts([
    // Embedded cedar trunk (8 tris)
    { geo: new THREE.CylinderGeometry(0.10, 0.17, 1.15, 4, 1, true), y: 0.35, color: 0x5c3e2a },
    // Lower deep Mediterranean cypress foliage tier (#255E36, 6 tris)
    { geo: new THREE.ConeGeometry(0.52, 1.65, 6, 1, true), y: 1.48, color: 0x255e36 },
    // Mid rich emerald foliage tier (#2C6B3F, 6 tris)
    { geo: new THREE.ConeGeometry(0.42, 1.80, 6, 1, true), y: 2.38, ry: 0.52, color: 0x2c6b3f },
    // Sunlit upper cypress spire (#3E8A4D, 6 tris)
    { geo: new THREE.ConeGeometry(0.27, 1.48, 6, 1, true), y: 3.38, ry: 1.04, color: 0x3e8a4d },
  ]);
}

/**
 * Stylized Tiered Mediterranean Pine (32 tris/tree): sturdy trunk + 4 broad layered pine needle tiers.
 */
function buildTieredPineGeometry() {
  return mergeColoredParts([
    // Sturdy cedar trunk embedded below terrace top (8 tris)
    { geo: new THREE.CylinderGeometry(0.13, 0.22, 1.35, 4, 1, true), y: 0.42, color: 0x64432d },
    // Broad lower shaded bough tier (#245B35, 6 tris)
    { geo: new THREE.ConeGeometry(1.18, 1.24, 6, 1, true), y: 1.46, color: 0x245b35 },
    // Middle lush pine tier (#2C6B3F, 6 tris)
    { geo: new THREE.ConeGeometry(0.92, 1.18, 6, 1, true), y: 2.18, ry: 0.52, color: 0x2c6b3f },
    // Upper sunlit pine tier (#3E8A4D, 6 tris)
    { geo: new THREE.ConeGeometry(0.64, 1.02, 6, 1, true), y: 2.84, ry: 1.04, color: 0x3e8a4d },
    // Warm sunlit pine crown tuft (#4D9B58, 6 tris)
    { geo: new THREE.ConeGeometry(0.35, 0.68, 6, 1, true), y: 3.38, ry: 1.56, color: 0x4d9b58 },
  ]);
}

export function createMapProps({ scene, map } = {}) {
  const group = new THREE.Group();
  group.name = 'CitadelAtmosphericProps';

  const geometries = [];
  const materials = [];
  const textures = [];

  const trackGeo = (g) => {
    geometries.push(g);
    return g;
  };
  const trackMat = (m) => {
    materials.push(m);
    return m;
  };
  const trackTex = (t) => {
    if (t) textures.push(t);
    return t;
  };

  const _mat4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _euler = new THREE.Euler();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();
  const _color = new THREE.Color();

  const composeMat = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    _pos.set(x, y, z);
    _euler.set(rx, ry, rz);
    _quat.setFromEuler(_euler);
    _scale.set(sx, sy, sz);
    return new THREE.Matrix4().compose(_pos, _quat, _scale);
  };

  const vertexLambertMat = trackMat(
    new THREE.MeshLambertMaterial({
      vertexColors: true,
    })
  );
  const foliageLambertMat = trackMat(
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
    })
  );

  // =========================================================================
  // 1. ROYAL CITADEL BANNERS (10 Flagpoles InstancedMesh + 1 Dynamic Cloth Mesh)
  // =========================================================================
  const poleGeo = trackGeo(
    mergeColoredParts([
      { geo: new THREE.CylinderGeometry(0.055, 0.07, 2.58, 4, 1, true), y: 1.29, ry: Math.PI * 0.25, color: 0x6b472b },
      { geo: new THREE.CylinderGeometry(0.045, 0.045, 0.86, 4, 1, true), y: 2.48, z: 0.07, rz: Math.PI * 0.5, color: 0x8a5d36 },
      { geo: new THREE.ConeGeometry(0.11, 0.30, 4, 1, true), y: 2.71, color: 0xffd23f },
    ])
  );

  const polesMesh = new THREE.InstancedMesh(poleGeo, vertexLambertMat, BANNER_SPECS.length);
  polesMesh.name = 'CitadelBannerPoles';
  polesMesh.castShadow = false;
  polesMesh.receiveShadow = false;
  polesMesh.frustumCulled = false;
  for (let i = 0; i < BANNER_SPECS.length; i++) {
    const sp = BANNER_SPECS[i];
    const s = sp.scale || 1.0;
    polesMesh.setMatrixAt(i, composeMat(sp.x, sp.y, sp.z, s, s, s, 0, sp.yaw || 0, 0));
  }
  polesMesh.instanceMatrix.needsUpdate = true;
  group.add(polesMesh);

  const bannerTex = trackTex(createBannerTexture());
  const bannerClothMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: bannerTex ? 0xffffff : 0x1d6ff2,
      map: bannerTex || null,
      side: THREE.DoubleSide,
    })
  );
  const animatedBanners = buildAnimatedBannersMesh(BANNER_SPECS, bannerClothMat);
  trackGeo(animatedBanners.geo);
  group.add(animatedBanners.mesh);

  // =========================================================================
  // 2. MEDIEVAL FLICKERING IRON BRAZIERS + 24 LIVE RISING SPARKS (ZERO PointLights!)
  // =========================================================================
  const brazierBodyGeo = trackGeo(
    mergeColoredParts([
      { geo: new THREE.CylinderGeometry(0.11, 0.20, 0.28, 5, 1, true), y: 0.14, color: 0x2d3038 },
      { geo: new THREE.CylinderGeometry(0.38, 0.22, 0.26, 5, 1, true), y: 0.38, color: 0x383d48 },
      { geo: new THREE.CircleGeometry(0.34, 5), y: 0.49, rx: -Math.PI * 0.5, color: 0xd94414 },
    ])
  );

  const plinthParts = [];
  for (let i = 0; i < BRAZIER_SPECS.length; i++) {
    const br = BRAZIER_SPECS[i];
    if (br.pedestalH > 0) {
      plinthParts.push({
        geo: new THREE.BoxGeometry(0.68, br.pedestalH, 0.68),
        x: br.x,
        y: br.y + br.pedestalH * 0.5,
        z: br.z,
        color: 0xcfb692,
      });
    }
  }
  if (plinthParts.length > 0) {
    const plinthsGeo = trackGeo(mergeColoredParts(plinthParts));
    const plinthsMesh = new THREE.Mesh(plinthsGeo, vertexLambertMat);
    plinthsMesh.name = 'KeepBrazierPlinths';
    plinthsMesh.castShadow = false;
    plinthsMesh.receiveShadow = false;
    group.add(plinthsMesh);
  }

  const brazierBodiesMesh = new THREE.InstancedMesh(brazierBodyGeo, vertexLambertMat, BRAZIER_SPECS.length);
  brazierBodiesMesh.name = 'CitadelBrazierBowls';
  brazierBodiesMesh.castShadow = false;
  brazierBodiesMesh.receiveShadow = false;
  brazierBodiesMesh.frustumCulled = false;
  for (let i = 0; i < BRAZIER_SPECS.length; i++) {
    const br = BRAZIER_SPECS[i];
    const s = br.scale || 1.0;
    brazierBodiesMesh.setMatrixAt(i, composeMat(br.x, br.y + br.pedestalH, br.z, s, s, s));
  }
  brazierBodiesMesh.instanceMatrix.needsUpdate = true;
  group.add(brazierBodiesMesh);

  const flameOuterGeo = trackGeo(new THREE.ConeGeometry(0.25, 0.64, 5, 1, true));
  flameOuterGeo.translate(0, 0.32, 0);
  const flameOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff6b14,
      side: THREE.DoubleSide,
    })
  );
  const flameOuterMesh = new THREE.InstancedMesh(flameOuterGeo, flameOuterMat, BRAZIER_SPECS.length);
  flameOuterMesh.name = 'BrazierFlamesOuter';
  flameOuterMesh.castShadow = false;
  flameOuterMesh.receiveShadow = false;
  flameOuterMesh.frustumCulled = false;
  group.add(flameOuterMesh);

  const flameCoreGeo = trackGeo(new THREE.ConeGeometry(0.135, 0.42, 4, 1, true));
  flameCoreGeo.translate(0, 0.21, 0);
  const flameCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe46b,
      side: THREE.DoubleSide,
    })
  );
  const flameCoreMesh = new THREE.InstancedMesh(flameCoreGeo, flameCoreMat, BRAZIER_SPECS.length);
  flameCoreMesh.name = 'BrazierFlamesCore';
  flameCoreMesh.castShadow = false;
  flameCoreMesh.receiveShadow = false;
  flameCoreMesh.frustumCulled = false;
  group.add(flameCoreMesh);

  const flameGlowGeo = trackGeo(new THREE.OctahedronGeometry(0.46, 0));
  const flameGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff9224,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const flameGlowMesh = new THREE.InstancedMesh(flameGlowGeo, flameGlowMat, BRAZIER_SPECS.length);
  flameGlowMesh.name = 'BrazierGlowHalos';
  flameGlowMesh.castShadow = false;
  flameGlowMesh.receiveShadow = false;
  flameGlowMesh.frustumCulled = false;
  group.add(flameGlowMesh);

  // 24 Live Rising Orange Brazier Sparks (4 tris * 24 = 96 tris, 1 draw call, zero-GC!)
  const sparkGeo = trackGeo(new THREE.TetrahedronGeometry(0.068, 0));
  const sparkMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
    })
  );
  const sparksMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, TOTAL_SPARKS);
  sparksMesh.name = 'BrazierRisingSparks';
  sparksMesh.castShadow = false;
  sparksMesh.receiveShadow = false;
  sparksMesh.frustumCulled = false;

  const sparkMeta = [];
  const sparkPalette = [0xff8c1a, 0xffd23f, 0xff5a12, 0xfff094];
  for (let b = 0; b < BRAZIER_SPECS.length; b++) {
    const br = BRAZIER_SPECS[b];
    const s = br.scale || 1.0;
    const baseY = br.y + br.pedestalH + 0.54 * s;
    for (let k = 0; k < SPARKS_PER_BRAZIER; k++) {
      const idx = b * SPARKS_PER_BRAZIER + k;
      sparkMeta.push({
        x: br.x,
        y: baseY,
        z: br.z,
        scale: s,
        offset: (k / SPARKS_PER_BRAZIER) + ((b * 0.17) % 1),
        speed: 0.56 + ((b * 3 + k * 7) % 5) * 0.09,
        riseH: 1.85 + ((b + k * 2) % 4) * 0.28,
        swirlR: 0.18 + ((b * 5 + k) % 3) * 0.07,
        phase: br.phase + k * 1.57,
      });
      _color.setHex(sparkPalette[idx % sparkPalette.length]);
      sparksMesh.setColorAt(idx, _color);
    }
  }
  if (sparksMesh.instanceColor) {
    sparksMesh.instanceColor.needsUpdate = true;
  }
  group.add(sparksMesh);

  // =========================================================================
  // 3. 20 FLOATING GOLDEN SUN MOTES DRIFTING ABOVE COURTYARD (160 tris, 1 draw call)
  // =========================================================================
  const sunMoteGeo = trackGeo(new THREE.OctahedronGeometry(0.072, 0));
  const sunMoteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe494,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const sunMotesMesh = new THREE.InstancedMesh(sunMoteGeo, sunMoteMat, TOTAL_SUN_MOTES);
  sunMotesMesh.name = 'CourtyardGoldenSunMotes';
  sunMotesMesh.castShadow = false;
  sunMotesMesh.receiveShadow = false;
  sunMotesMesh.frustumCulled = false;

  const sunMoteMeta = [];
  for (let i = 0; i < TOTAL_SUN_MOTES; i++) {
    // Deterministic golden-angle spread across warm sunlit upper courtyard & staircase air
    const golden = i * 2.3999632;
    const frac = (i + 0.5) / TOTAL_SUN_MOTES;
    const bx = Math.cos(golden) * (2.5 + 9.2 * Math.sqrt(frac));
    const bz = -5.2 + Math.sin(golden) * (2.2 + 6.4 * Math.sqrt(frac));
    const by = 3.4 + ((i * 1.37) % 4.1);
    sunMoteMeta.push({
      x: Math.max(-11.8, Math.min(11.8, bx)),
      y: by,
      z: Math.max(-12.2, Math.min(2.8, bz)),
      ampX: 0.45 + (i % 4) * 0.18,
      ampY: 0.30 + (i % 3) * 0.14,
      ampZ: 0.40 + ((i * 3) % 4) * 0.16,
      freqX: 0.42 + (i % 5) * 0.08,
      freqY: 0.65 + (i % 4) * 0.11,
      freqZ: 0.38 + ((i * 2) % 5) * 0.07,
      phase: i * 1.13,
      baseScale: 0.68 + (i % 4) * 0.16,
    });
  }
  group.add(sunMotesMesh);

  // =========================================================================
  // 4. WOODEN BARRELS + WEAPON SUPPLY CRATES & RACKS NEAR THE KEEP
  // =========================================================================
  const barrelGeo = trackGeo(
    mergeColoredParts([
      { geo: new THREE.CylinderGeometry(0.31, 0.29, 0.76, 6, 1, true), y: 0.38, color: 0x8e5b32 },
      { geo: new THREE.CircleGeometry(0.31, 6), y: 0.76, rx: -Math.PI * 0.5, color: 0x774a28 },
      { geo: new THREE.CylinderGeometry(0.328, 0.325, 0.08, 6, 1, true), y: 0.56, color: 0x2d313a },
      { geo: new THREE.CylinderGeometry(0.322, 0.315, 0.08, 6, 1, true), y: 0.20, color: 0x2d313a },
    ])
  );
  const barrelsMesh = new THREE.InstancedMesh(barrelGeo, vertexLambertMat, BARREL_SPECS.length);
  barrelsMesh.name = 'CitadelWoodenBarrels';
  barrelsMesh.castShadow = false;
  barrelsMesh.receiveShadow = false;
  barrelsMesh.frustumCulled = false;
  for (let i = 0; i < BARREL_SPECS.length; i++) {
    const b = BARREL_SPECS[i];
    const s = b.scale || 1.0;
    barrelsMesh.setMatrixAt(i, composeMat(b.x, b.y, b.z, s, s, s, 0, b.yaw || 0, b.tiltZ || 0));
  }
  barrelsMesh.instanceMatrix.needsUpdate = true;
  group.add(barrelsMesh);

  const cratesAndRacksGeo = trackGeo(buildCratesAndWeaponRacksGeometry());
  const cratesAndRacksMesh = new THREE.Mesh(cratesAndRacksGeo, vertexLambertMat);
  cratesAndRacksMesh.name = 'CitadelWeaponCratesAndRacks';
  cratesAndRacksMesh.castShadow = false;
  cratesAndRacksMesh.receiveShadow = false;
  group.add(cratesAndRacksMesh);

  // =========================================================================
  // 5. SCULPTED LOW-POLY CLIFF BOULDERS ALONG ESCARPMENT (20 tris * 14 = 280 tris)
  // =========================================================================
  const boulderGeo = trackGeo(new THREE.IcosahedronGeometry(1.0, 0));
  const boulderMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: 0xffffff,
      flatShading: true,
    })
  );
  const bouldersMesh = new THREE.InstancedMesh(boulderGeo, boulderMat, BOULDER_SPECS.length);
  bouldersMesh.name = 'CitadelCliffBoulders';
  bouldersMesh.castShadow = false;
  bouldersMesh.receiveShadow = false;
  bouldersMesh.frustumCulled = false;

  const sampleGroundY = (x, z) => {
    if (map && typeof map.getGroundY === 'function') {
      const y = map.getGroundY(x, z);
      if (Number.isFinite(y)) return y;
    }
    return z <= 1.0 && Math.abs(x) <= 13.8 ? 2.0 : 0.0;
  };

  for (let i = 0; i < BOULDER_SPECS.length; i++) {
    const r = BOULDER_SPECS[i];
    const groundY = sampleGroundY(r.x, r.z);
    const centerY = groundY + r.sy * 0.42;
    bouldersMesh.setMatrixAt(i, composeMat(r.x, centerY, r.z, r.sx, r.sy, r.sz, r.rx, r.ry, r.rz));
    _color.setHex(r.color);
    bouldersMesh.setColorAt(i, _color);
  }
  bouldersMesh.instanceMatrix.needsUpdate = true;
  if (bouldersMesh.instanceColor) {
    bouldersMesh.instanceColor.needsUpdate = true;
  }
  group.add(bouldersMesh);

  // =========================================================================
  // 6. MEDITERRANEAN CYPRESSES (12) & TIERED PINES (12) ALONG CANYON TERRACES
  // =========================================================================
  const cypressGeo = trackGeo(buildCypressGeometry());
  const cypressMesh = new THREE.InstancedMesh(cypressGeo, foliageLambertMat, CYPRESS_SPECS.length);
  cypressMesh.name = 'MediterraneanCypresses';
  cypressMesh.castShadow = false;
  cypressMesh.receiveShadow = false;
  cypressMesh.frustumCulled = false;
  for (let i = 0; i < CYPRESS_SPECS.length; i++) {
    const t = CYPRESS_SPECS[i];
    cypressMesh.setMatrixAt(i, composeMat(t.x, t.y, t.z, t.sx, t.sy, t.sx, 0, t.ry, 0));
  }
  cypressMesh.instanceMatrix.needsUpdate = true;
  group.add(cypressMesh);

  const pineGeo = trackGeo(buildTieredPineGeometry());
  const pineMesh = new THREE.InstancedMesh(pineGeo, foliageLambertMat, PINE_SPECS.length);
  pineMesh.name = 'MediterraneanTieredPines';
  pineMesh.castShadow = false;
  pineMesh.receiveShadow = false;
  pineMesh.frustumCulled = false;
  for (let i = 0; i < PINE_SPECS.length; i++) {
    const t = PINE_SPECS[i];
    pineMesh.setMatrixAt(i, composeMat(t.x, t.y, t.z, t.sx, t.sy, t.sx, 0, t.ry, 0));
  }
  pineMesh.instanceMatrix.needsUpdate = true;
  group.add(pineMesh);

  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  // =========================================================================
  // 7. ZERO-GC ANIMATION LOOP (Banners, Braziers, Rising Sparks & Sun Motes)
  // =========================================================================
  let elapsed = 0;

  function updateBraziersAndSparks(time) {
    for (let i = 0; i < BRAZIER_SPECS.length; i++) {
      const br = BRAZIER_SPECS[i];
      const s = br.scale || 1.0;
      const p = br.phase;
      const fireBaseY = br.y + br.pedestalH + 0.49 * s;

      const f1 = Math.sin(time * 9.8 + p);
      const f2 = Math.sin(time * 16.4 + p * 1.9);
      const f3 = Math.cos(time * 6.3 + p * 0.7);

      const outerSy = s * (0.94 + f1 * 0.14 + f2 * 0.08);
      const outerSxz = s * (0.96 - f1 * 0.07 + f3 * 0.05);
      const tiltX = f3 * 0.12;
      const tiltZ = f2 * 0.10;
      const spinY = time * 1.4 + p;

      _pos.set(br.x, fireBaseY, br.z);
      _euler.set(tiltX, spinY, tiltZ);
      _quat.setFromEuler(_euler);
      _scale.set(outerSxz, outerSy, outerSxz);
      _mat4.compose(_pos, _quat, _scale);
      flameOuterMesh.setMatrixAt(i, _mat4);

      const coreSy = s * (0.92 + f2 * 0.16 - f1 * 0.06);
      const coreSxz = s * (0.95 + f1 * 0.08);
      _pos.set(br.x, fireBaseY + 0.02 * s, br.z);
      _euler.set(-tiltX * 0.7, -spinY * 1.3, tiltZ * 0.8);
      _quat.setFromEuler(_euler);
      _scale.set(coreSxz, coreSy, coreSxz);
      _mat4.compose(_pos, _quat, _scale);
      flameCoreMesh.setMatrixAt(i, _mat4);

      const glowScale = s * (0.95 + f1 * 0.12 + f2 * 0.06);
      _pos.set(br.x, fireBaseY + 0.28 * s, br.z);
      _euler.set(0, spinY * 0.5, 0);
      _quat.setFromEuler(_euler);
      _scale.set(glowScale, glowScale * 1.08, glowScale);
      _mat4.compose(_pos, _quat, _scale);
      flameGlowMesh.setMatrixAt(i, _mat4);
    }

    flameOuterMesh.instanceMatrix.needsUpdate = true;
    flameCoreMesh.instanceMatrix.needsUpdate = true;
    flameGlowMesh.instanceMatrix.needsUpdate = true;

    // 24 Rising orange sparks swirling upward from the 6 braziers
    for (let i = 0; i < TOTAL_SPARKS; i++) {
      const sp = sparkMeta[i];
      const lifeT = (time * sp.speed + sp.offset) % 1.0;
      const arch = Math.sin(lifeT * Math.PI); // 0 at launch -> 1 mid-air -> 0 at fadeout
      const spiralAngle = lifeT * 6.8 + sp.phase;
      const driftR = sp.swirlR * (0.35 + lifeT * 1.15);

      const sx = sp.x + Math.cos(spiralAngle) * driftR;
      const sy = sp.y + lifeT * sp.riseH * sp.scale;
      const sz = sp.z + Math.sin(spiralAngle) * driftR;
      const sc = sp.scale * (0.35 + 0.95 * arch);

      _pos.set(sx, sy, sz);
      _euler.set(time * 4.2 + sp.phase, time * 5.6 + sp.phase, time * 3.1);
      _quat.setFromEuler(_euler);
      _scale.set(sc, sc * 1.35, sc);
      _mat4.compose(_pos, _quat, _scale);
      sparksMesh.setMatrixAt(i, _mat4);
    }
    sparksMesh.instanceMatrix.needsUpdate = true;
  }

  function updateSunMotes(time) {
    for (let i = 0; i < TOTAL_SUN_MOTES; i++) {
      const m = sunMoteMeta[i];
      const mx = m.x + Math.sin(time * m.freqX + m.phase) * m.ampX;
      const my = m.y + Math.sin(time * m.freqY + m.phase * 1.3) * m.ampY;
      const mz = m.z + Math.cos(time * m.freqZ + m.phase * 0.8) * m.ampZ;
      const shimmer = 0.52 + 0.48 * Math.sin(time * 1.9 + m.phase * 2.1);
      const sc = m.baseScale * shimmer;

      _pos.set(mx, my, mz);
      _euler.set(time * 0.7 + m.phase, time * 1.1 + m.phase, 0);
      _quat.setFromEuler(_euler);
      _scale.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scale);
      sunMotesMesh.setMatrixAt(i, _mat4);
    }
    sunMotesMesh.instanceMatrix.needsUpdate = true;
  }

  function update(dt) {
    const safeDt = Math.min(Math.max(Number(dt) || 0, 0), 0.1);
    elapsed += safeDt;

    animatedBanners.animate(elapsed);
    updateBraziersAndSparks(elapsed);
    updateSunMotes(elapsed);
  }

  function reset() {
    elapsed = 0;
    animatedBanners.animate(0);
    updateBraziersAndSparks(0);
    updateSunMotes(0);
  }

  function dispose() {
    if (scene && group.parent === scene) {
      scene.remove(group);
    }
    for (let i = 0; i < geometries.length; i++) {
      geometries[i].dispose?.();
    }
    for (let i = 0; i < materials.length; i++) {
      materials[i].dispose?.();
    }
    for (let i = 0; i < textures.length; i++) {
      textures[i].dispose?.();
    }
    geometries.length = 0;
    materials.length = 0;
    textures.length = 0;
  }

  // Initialize starting poses on frame 0 so static menu screen already looks alive
  animatedBanners.animate(0);
  updateBraziersAndSparks(0);
  updateSunMotes(0);

  return {
    group,
    update,
    reset,
    dispose,
  };
}
