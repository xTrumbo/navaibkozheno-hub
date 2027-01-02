import * as THREE from '../../vendor/three.module.min.js';

/**
 * Isometric 3D Citadel Arena v2 for "Война за трон" (Throne Rush).
 *
 * World Coordinate Contract (10 v2 PADS supported cleanly):
 *  - Upper Courtyard Plateau : x in [-13.5, 13.5], z in [-14.0, 1.0], y = 2.0
 *    + Circular Mosaic Golden Royal Seal centered at (0, -4.5)
 *    + Fortified bastion shelves supporting (-6.2, 0.2), (6.2, 0.2) & (10.2, -0.4)
 *  - Central Stone Staircase : x in [-3.2, 3.2], z in [1.0, 6.2], y: 2.0 -> 0.0 (8 steps)
 *    + Carved flanking stone pylons & side arches (clear middle for pad_oil_trap at (0, 1.0, 3.6))
 *  - Lower Valley            : x in [-22, 22], z in [6.2, 32], y = 0.0
 *    + Organic stone cobblestone siege road + Outpost dais at (7.6, 0.6, 12.0)
 *  - Citadel Keep / Town Hall: (-5.5, 2.0, -7.5), collision radius 2.8
 *    + Half-timbered facade, arched iron-bound oak door, royal blue canopy,
 *      warm glowing mullioned windows, stone chimney with live rising smoke puffs,
 *      3D Royal Crown, Lv2 blue-tiled corner turret spires, Lv3 Golden Imperial Dome & Spire.
 *
 * Mobile-First 60 FPS Budget:
 *  - <= 6,200 triangles across the entire arena (even with Lv3 Keep active).
 *  - 100% lightweight MeshLambertMaterial / MeshBasicMaterial (zero heavy PBR).
 *  - Zero shadow casters / receivers on mobile (`window.__TR_PERF__?.isMobile`).
 */

const PLATEAU_Y = 2.0;
const PLATEAU_W = 27.2;
const PLATEAU_D = 15.2;
const PLATEAU_CENTER_Z = -6.5; // z in [-14.1, +1.1]

const STAIR_Z_TOP = 1.0;
const STAIR_Z_BOT = 6.2;
const STAIR_HALF_W = 3.2;

const KEEP_X = -5.5;
const KEEP_Z = -7.5;
const KEEP_KING_CLEARANCE = 3.25; // Keep radius (2.8) + King body radius (~0.45)

const OUTPOST_X = 7.6;
const OUTPOST_Z = 12.0;
const OUTPOST_Y = 0.6;
const OUTPOST_HALF = 2.35;

function detectIsMobile() {
  if (typeof window !== 'undefined' && window.__TR_PERF__) {
    return Boolean(window.__TR_PERF__.isMobile);
  }
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location?.search || '');
    const q = (params.get('quality') || '').toLowerCase();
    if (q === 'mobile') return true;
    if (q === 'desktop') return false;
  } catch {
    // ignore URL parsing errors
  }
  const tgPlat = window.Telegram?.WebApp?.platform;
  if (tgPlat === 'android' || tgPlat === 'ios') return true;
  const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  const minDim = Math.min(window.innerWidth || 9999, window.innerHeight || 9999);
  return touch && minDim <= 900;
}

/** Deterministic PRNG for procedural masonry, cracks, and canyon details. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Cross-browser rounded rect helper. */
function drawRoundedRectPath(ctx, x, y, w, h, r) {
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

/**
 * High-craft 1:1 upper courtyard sandstone CanvasTexture (1024x576):
 * - Tone-varied warm sandy flagstones (#EED8B8 / #E1C39B / #D6B284) with crisp
 *   bevels, fine recessed mortar seams, and subtle weathered hairline cracks.
 * - Carved royal promenade border framing the central axis.
 * - Circular Mosaic Golden Royal Seal inlaid at exact world coords (0, -4.5)!
 */
function createCourtyardTexture(anisotropy) {
  const W = 1024;
  const H = 576;
  const canvas = makeCanvas(W, H);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(41092);

  // World -> Canvas coordinate mapper for plateau plane (x in [-13.6..13.6], z in [-14.1..1.1])
  const wx = (x) => ((x + PLATEAU_W * 0.5) / PLATEAU_W) * W;
  const wz = (z) => ((z - (PLATEAU_CENTER_Z - PLATEAU_D * 0.5)) / PLATEAU_D) * H;
  const scaleX = W / PLATEAU_W;

  // Base warm recessed mortar bed
  ctx.fillStyle = '#AC8A64';
  ctx.fillRect(0, 0, W, H);

  // 1) Ashlar coursed warm sandstone flagstones with bevels & subtle cracks
  const rows = 14;
  const rowH = H / rows;
  const palette = ['#EED8B8', '#EAD2AE', '#E1C39B', '#DCBC90', '#D6B284', '#F1DEC0'];

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    let x = -((r % 2) * 32) - rng() * 14;
    while (x < W + 4) {
      const tw = 50 + Math.floor(rng() * 34); // Varied natural stone slab widths
      const fill = palette[Math.floor(rng() * palette.length)];
      const gx = x + 1.5;
      const gy = y + 1.5;
      const gw = tw - 3;
      const gh = rowH - 3;

      drawRoundedRectPath(ctx, gx, gy, gw, gh, 3);
      ctx.fillStyle = fill;
      ctx.fill();

      // Sunlit top-left chamfer highlight
      ctx.fillStyle = 'rgba(255, 249, 236, 0.34)';
      ctx.fillRect(gx + 2, gy + 1, gw - 4, 2.2);
      ctx.fillRect(gx + 1, gy + 2, 2.0, gh - 4);

      // Soft bottom-right bevel shade
      ctx.fillStyle = 'rgba(116, 82, 48, 0.22)';
      ctx.fillRect(gx + 2, gy + gh - 2.6, gw - 4, 2.2);
      ctx.fillRect(gx + gw - 2.4, gy + 2, 2.0, gh - 4);

      // Delicate weathered hairline stone cracks on ~18% of flagstones
      if (rng() < 0.18) {
        ctx.strokeStyle = 'rgba(112, 82, 52, 0.32)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        const cx0 = gx + gw * (0.2 + rng() * 0.6);
        const cy0 = gy + gh * (0.15 + rng() * 0.3);
        ctx.moveTo(cx0, cy0);
        ctx.lineTo(cx0 + (rng() - 0.5) * 18, cy0 + gh * 0.35);
        ctx.lineTo(cx0 + (rng() - 0.5) * 24, cy0 + gh * 0.68);
        ctx.stroke();
      }
      x += tw;
    }
  }

  // Fine mineral grain across all courtyard slabs
  for (let i = 0; i < 4200; i++) {
    const px = rng() * W;
    const py = rng() * H;
    const sz = 1 + rng() * 1.8;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 248, 234, 0.12)' : 'rgba(116, 82, 48, 0.11)';
    ctx.fillRect(px, py, sz, sz);
  }

  // 2) Carved ochre border inlay along courtyard perimeter & central promenade toward stairs
  ctx.strokeStyle = '#C49D6D';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.strokeStyle = 'rgba(255, 244, 218, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, W - 48, H - 48);

  // Subtle lighter royal carpet/promenade inlay from seal (0, -4.5) straight to stair top (0, 1.1)
  const promX0 = wx(-2.75);
  const promW = wx(2.75) - promX0;
  const promY0 = wz(-4.5);
  ctx.fillStyle = 'rgba(245, 230, 200, 0.22)';
  ctx.fillRect(promX0, promY0, promW, H - promY0);
  ctx.fillStyle = '#C8A06D';
  ctx.fillRect(promX0 - 6, promY0, 6, H - promY0);
  ctx.fillRect(promX0 + promW, promY0, 6, H - promY0);

  // 3) CIRCULAR MOSAIC GOLDEN ROYAL SEAL centered at exact world (0, -4.5)
  const sealX = wx(0.0);
  const sealY = wz(-4.5);
  const sealR = 2.65 * scaleX; // ~100px radius

  ctx.save();
  ctx.translate(sealX, sealY);

  // Recessed outer carved stone shadow bed
  ctx.beginPath();
  ctx.arc(0, 0, sealR + 6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(104, 72, 42, 0.34)';
  ctx.fill();

  // Outer carved ochre stone mosaic ring
  ctx.beginPath();
  ctx.arc(0, 0, sealR, 0, Math.PI * 2);
  ctx.fillStyle = '#C59C68';
  ctx.fill();

  // 20 radial inlaid sandstone mosaic tesserae wedges around the perimeter
  for (let i = 0; i < 20; i++) {
    const a0 = (i / 20) * Math.PI * 2;
    const a1 = ((i + 1) / 20) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(0, 0, sealR - 3, a0 + 0.025, a1 - 0.025);
    ctx.arc(0, 0, sealR * 0.78, a1 - 0.025, a0 + 0.025, true);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#EED7B4' : '#DFC094';
    ctx.fill();
  }

  // Gleaming brushed-gold mosaic border ring
  const goldGrad = ctx.createLinearGradient(-sealR, -sealR, sealR, sealR);
  goldGrad.addColorStop(0.0, '#FFE37A');
  goldGrad.addColorStop(0.5, '#E4AE32');
  goldGrad.addColorStop(1.0, '#C78E1C');
  ctx.beginPath();
  ctx.arc(0, 0, sealR * 0.77, 0, Math.PI * 2);
  ctx.fillStyle = goldGrad;
  ctx.fill();

  // Royal cobalt-blue mosaic enamel ring (ties visually to King & Keep!)
  ctx.beginPath();
  ctx.arc(0, 0, sealR * 0.67, 0, Math.PI * 2);
  ctx.fillStyle = '#265FA8';
  ctx.fill();

  // Inner golden hairline ring + warm sunlit sandstone center disc
  ctx.beginPath();
  ctx.arc(0, 0, sealR * 0.59, 0, Math.PI * 2);
  ctx.fillStyle = '#F0D9B5';
  ctx.fill();
  ctx.strokeStyle = '#E8B638';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 8 subtle golden sunburst compass rays inside the seal
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    ctx.save();
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, -sealR * 0.56);
    ctx.lineTo(7, -sealR * 0.34);
    ctx.lineTo(-7, -sealR * 0.34);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(228, 174, 50, 0.75)' : 'rgba(196, 148, 72, 0.45)';
    ctx.fill();
    ctx.restore();
  }

  // Central Inlaid Golden Royal Crown Crest
  ctx.fillStyle = '#D99E1F';
  ctx.beginPath();
  ctx.moveTo(-28, 14);
  ctx.lineTo(-33, -12);
  ctx.lineTo(-14, 0);
  ctx.lineTo(0, -24);
  ctx.lineTo(14, 0);
  ctx.lineTo(33, -12);
  ctx.lineTo(28, 14);
  ctx.closePath();
  ctx.fill();

  // Bright gold crown highlight + base band
  ctx.fillStyle = '#FFE066';
  ctx.beginPath();
  ctx.moveTo(-24, 10);
  ctx.lineTo(-28, -8);
  ctx.lineTo(-13, 2);
  ctx.lineTo(0, -18);
  ctx.lineTo(13, 2);
  ctx.lineTo(28, -8);
  ctx.lineTo(24, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#B87E14';
  ctx.fillRect(-27, 13, 54, 7);

  ctx.restore();

  // 4) Soft edge ambient vignette near cliff walls so parapets & Keep sit grounded
  const topAO = ctx.createLinearGradient(0, 0, 0, 42);
  topAO.addColorStop(0, 'rgba(92, 62, 38, 0.30)');
  topAO.addColorStop(1, 'rgba(92, 62, 38, 0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(0, 0, W, 42);

  const leftAO = ctx.createLinearGradient(0, 0, 38, 0);
  leftAO.addColorStop(0, 'rgba(92, 62, 38, 0.24)');
  leftAO.addColorStop(1, 'rgba(92, 62, 38, 0)');
  ctx.fillStyle = leftAO;
  ctx.fillRect(0, 0, 38, H);

  const rightAO = ctx.createLinearGradient(W, 0, W - 38, 0);
  rightAO.addColorStop(0, 'rgba(92, 62, 38, 0.24)');
  rightAO.addColorStop(1, 'rgba(92, 62, 38, 0)');
  ctx.fillStyle = rightAO;
  ctx.fillRect(W - 38, 0, 38, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Rich sun-baked lower valley CanvasTexture (1024x768) with organic multi-size
 * stone cobblestones leading up to the stairs, a fan plaza at the stair foot,
 * and subtle canyon-side earth variation.
 */
function createValleyTexture(anisotropy) {
  const W = 1024;
  const H = 768;
  const canvas = makeCanvas(W, H);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(82173);

  // World -> Canvas mapper for valley plane (46x34 centered at z=16.5 -> x in [-23..23], z in [-0.5..33.5])
  const vx = (x) => ((x + 23.0) / 46.0) * W;
  const vz = (z) => ((z + 0.5) / 34.0) * H;

  // Warm sun-baked canyon floor gradient
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.0, '#D9BC94');
  bg.addColorStop(0.48, '#CFAD82');
  bg.addColorStop(1.0, '#BD996D');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Natural earth shade along flanking canyon walls
  const leftShade = ctx.createLinearGradient(0, 0, W * 0.22, 0);
  leftShade.addColorStop(0, 'rgba(98, 70, 48, 0.36)');
  leftShade.addColorStop(1, 'rgba(98, 70, 48, 0)');
  ctx.fillStyle = leftShade;
  ctx.fillRect(0, 0, W * 0.22, H);

  const rightShade = ctx.createLinearGradient(W, 0, W * 0.78, 0);
  rightShade.addColorStop(0, 'rgba(98, 70, 48, 0.36)');
  rightShade.addColorStop(1, 'rgba(98, 70, 48, 0)');
  ctx.fillStyle = rightShade;
  ctx.fillRect(W * 0.78, 0, W * 0.22, H);

  // Organic sandy pebble patches & subtle grass/soil tinting near canyon edges
  for (let i = 0; i < 4200; i++) {
    const px = rng() * W;
    const py = rng() * H;
    const sz = 1.4 + rng() * 3.0;
    ctx.fillStyle = rng() > 0.48 ? 'rgba(112, 80, 52, 0.14)' : 'rgba(248, 235, 210, 0.14)';
    ctx.fillRect(px, py, sz, sz);
  }

  // Soft mossy soil patches tucked near canyon bases & outpost rim
  const drawSoilPatch = (cx, cy, rad, col) => {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  };
  drawSoilPatch(vx(-14.5), vz(9.0), 90, 'rgba(82, 128, 72, 0.20)');
  drawSoilPatch(vx(15.0), vz(9.5), 95, 'rgba(82, 128, 72, 0.20)');
  drawSoilPatch(vx(7.6), vz(12.0), 82, 'rgba(96, 72, 48, 0.28)');

  // Hand-laid organic stone cobblestone road from bottom valley up to stairs
  const cobblePalette = ['#E6CFA9', '#DEC39C', '#D6B68B', '#CCA97C', '#EAD5B4', '#C7A376'];
  const roadTopY = vz(5.8);
  const roadBotY = vz(33.2);
  const drawCobbleStrip = (yStart, yEnd, halfWidthAt) => {
    let y = yStart;
    let rowIdx = 0;
    while (y < yEnd) {
      const rh = 16 + Math.floor(rng() * 8);
      const t = (y - yStart) / Math.max(1, yEnd - yStart);
      const hw = halfWidthAt(t);
      const xLeft = vx(0) - hw;
      const xRight = vx(0) + hw;

      // Recessed mortar bed row
      ctx.fillStyle = 'rgba(138, 106, 74, 0.55)';
      ctx.fillRect(xLeft - 5, y, hw * 2 + 10, rh + 1);

      let x = xLeft + ((rowIdx % 2) * 10);
      while (x < xRight - 6) {
        const cw = Math.min(xRight - x, 18 + Math.floor(rng() * 18));
        if (cw < 10) break;
        const fill = cobblePalette[Math.floor(rng() * cobblePalette.length)];
        drawRoundedRectPath(ctx, x + 1.5, y + 1.5, cw - 3, rh - 3, 4);
        ctx.fillStyle = fill;
        ctx.fill();

        // Sunlit pebble crown + bottom shadow
        ctx.fillStyle = 'rgba(255, 248, 232, 0.26)';
        ctx.fillRect(x + 4, y + 2.5, Math.max(2, cw - 8), 2);
        ctx.fillStyle = 'rgba(104, 74, 44, 0.22)';
        ctx.fillRect(x + 4, y + rh - 3.5, Math.max(2, cw - 8), 2);
        x += cw;
      }

      // Subtle moss fleck along outer road verge
      if (rng() < 0.35) {
        const mx = rng() > 0.5 ? xLeft - 6 : xRight + 4;
        ctx.fillStyle = 'rgba(72, 134, 68, 0.42)';
        ctx.beginPath();
        ctx.arc(mx, y + rh * 0.5, 3 + rng() * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      y += rh;
      rowIdx++;
    }
  };

  // Road widens gracefully into a fan-shaped cobblestone landing apron at foot of stairs!
  drawCobbleStrip(roadTopY, roadBotY, (t) => {
    const stairBaseHW = 3.9 * (W / 46.0);
    const fanBoost = t < 0.22 ? (1 - t / 0.22) * (1.8 * (W / 46.0)) : 0;
    const meander = Math.sin(t * Math.PI * 2.2) * 4;
    return stairBaseHW + fanBoost + meander;
  });

  // Subtle cobbled causeway spur linking the central siege road to outpost dais (7.6, 12.0)
  const spurY = vz(12.0);
  const spurX0 = vx(3.6);
  const spurX1 = vx(5.4);
  for (let sy = spurY - 26; sy < spurY + 26; sy += 16) {
    for (let sx = spurX0; sx < spurX1; sx += 20) {
      drawRoundedRectPath(ctx, sx + 1, sy + 1, 17, 13, 3);
      ctx.fillStyle = cobblePalette[Math.floor(rng() * cobblePalette.length)];
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Creates a box transform Matrix4. */
function boxMatrix(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const pos = new THREE.Vector3(x, y, z);
  const euler = new THREE.Euler(rx, ry, rz);
  const quat = new THREE.Quaternion().setFromEuler(euler);
  const scale = new THREE.Vector3(sx, sy, sz);
  return new THREE.Matrix4().compose(pos, quat, scale);
}

/**
 * Exact triangular gable wall prism (width along X, peak height along Y, depth along Z)
 * so pitched chalet/citadel roofs NEVER have rectangular blocks poking through them!
 */
function createGablePrismGeometry(width, height, depth) {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  // Build clean non-indexed triangles with exact outward winding
  const verts = [
    // Left gable triangle (-X face)
    -hw, 0, -hd,   -hw, 0, hd,   -hw, height, 0,
    // Right gable triangle (+X face)
    hw, 0, hd,     hw, 0, -hd,   hw, height, 0,
    // Front roof slope (+Z)
    -hw, 0, hd,    hw, 0, hd,    hw, height, 0,
    -hw, 0, hd,    hw, height, 0, -hw, height, 0,
    // Back roof slope (-Z)
    hw, 0, -hd,    -hw, 0, -hd,  -hw, height, 0,
    hw, 0, -hd,    -hw, height, 0, hw, height, 0,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted 3-blade emerald grass & moss tuft cluster (18 tris) with baked
 * vertical vertex-color gradient from mossy base to sunlit emerald leaf tips.
 */
function createGrassTuftGeometry() {
  const parts = [];
  const baseCol = new THREE.Color(0x216336);
  const midCol = new THREE.Color(0x338e4b);
  const tipCol = new THREE.Color(0x63c75a);

  // 3 crossed tapered leaf blades + 1 low mossy mound cushion
  const angles = [0.0, 1.05, 2.15];
  const verts = [];
  const cols = [];

  const pushTri = (ax, ay, az, ca, bx, by, bz, cb, cx, cy, cz, cc) => {
    verts.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    cols.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  };

  for (let i = 0; i < angles.length; i++) {
    const a = angles[i];
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const w = 0.24;
    const h = 0.56 + (i === 1 ? 0.14 : 0);
    const lean = 0.12;

    // Front face of tapered blade
    const lx = -w * cos;
    const lz = -w * sin;
    const rx = w * cos;
    const rz = w * sin;
    const tx = -lean * sin;
    const tz = lean * cos;

    pushTri(lx, 0, lz, baseCol, rx, 0, rz, baseCol, tx, h, tz, tipCol);
    // Back face so visible from any isometric rotation
    pushTri(rx, 0, rz, baseCol, lx, 0, lz, baseCol, tx, h, tz, tipCol);

    // Side sprouting smaller blade
    const w2 = 0.18;
    const h2 = 0.36;
    const ox = 0.16 * cos;
    const oz = 0.16 * sin;
    pushTri(
      ox - w2 * sin, 0, oz + w2 * cos, baseCol,
      ox + w2 * sin, 0, oz - w2 * cos, baseCol,
      ox * 1.6, h2, oz * 1.6, midCol
    );
    pushTri(
      ox + w2 * sin, 0, oz - w2 * cos, baseCol,
      ox - w2 * sin, 0, oz + w2 * cos, baseCol,
      ox * 1.6, h2, oz * 1.6, midCol
    );
  }

  // Low mossy cushion cap (4 tris)
  const mr = 0.38;
  const mh = 0.16;
  const ring = [
    [mr, 0, 0], [0, 0, mr], [-mr, 0, 0], [0, 0, -mr],
  ];
  for (let i = 0; i < 4; i++) {
    const p0 = ring[i];
    const p1 = ring[(i + 1) % 4];
    pushTri(p0[0], p0[1], p0[2], baseCol, p1[0], p1[1], p1[2], baseCol, 0, mh, 0, midCol);
  }

  void parts;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Merges multiple { geo, matrix, color } parts into ONE vertex-colored BufferGeometry
 * (1 draw call on mobile WebGL with exact transformed normals and zero external utils).
 */
function mergeColoredParts(parts) {
  const clones = [];
  let totalVerts = 0;

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    g.applyMatrix4(p.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    totalVerts += g.attributes.position.count;
    clones.push({ g, color: new THREE.Color(p.color) });
  }

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const colArr = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (let i = 0; i < clones.length; i++) {
    const { g, color } = clones[i];
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const count = pos.count;

    for (let v = 0; v < count; v++) {
      const idx = (offset + v) * 3;
      posArr[idx] = pos.getX(v);
      posArr[idx + 1] = pos.getY(v);
      posArr[idx + 2] = pos.getZ(v);

      normArr[idx] = norm.getX(v);
      normArr[idx + 1] = norm.getY(v);
      normArr[idx + 2] = norm.getZ(v);

      colArr[idx] = color.r;
      colArr[idx + 1] = color.g;
      colArr[idx + 2] = color.b;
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

/** Builds an InstancedMesh from [{ matrix, color? }] descriptors cleanly. */
function buildInstanced(geo, mat, items, { castShadow = false, receiveShadow = false } = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  mesh.frustumCulled = false;

  const c = new THREE.Color();
  for (let i = 0; i < items.length; i++) {
    mesh.setMatrixAt(i, items[i].matrix);
    if (items[i].color !== undefined) {
      c.setHex(items[i].color);
      mesh.setColorAt(i, c);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

/**
 * Computes exact ground height y(x, z) across plateau, bastions, stairs,
 * raised outpost platform, and lower valley.
 */
export function getGroundY(x, z) {
  const nx = Number.isFinite(x) ? x : 0;
  const nz = Number.isFinite(z) ? z : 0;

  // Upper courtyard plateau (x in [-13.8, 13.8], z <= 1.0)
  if (nz <= STAIR_Z_TOP && Math.abs(nx) <= 13.8) {
    return PLATEAU_Y;
  }

  // Central stone staircase smooth slope (x in [-3.35, 3.35], z in (1.0, 6.2))
  if (nz > STAIR_Z_TOP && nz < STAIR_Z_BOT && Math.abs(nx) <= STAIR_HALF_W + 0.15) {
    const t = (nz - STAIR_Z_TOP) / (STAIR_Z_BOT - STAIR_Z_TOP);
    return PLATEAU_Y * (1.0 - t);
  }

  // Fortified bastion shelves under pad_left_stairs (-6.2, 0.2), tower_right_stairs (6.2, 0.2) & pad_frost_tower (10.2, -0.4)
  if (nz > STAIR_Z_TOP && nz <= 2.25 && (Math.abs(nx - 6.2) <= 2.15 || Math.abs(nx + 6.2) <= 2.15)) {
    return PLATEAU_Y;
  }
  if (nz > STAIR_Z_TOP && nz <= 1.65 && Math.abs(nx - 10.2) <= 2.0) {
    return PLATEAU_Y;
  }

  // Raised outpost platform around (7.6, 12.0) for tower_outpost
  const dxOut = Math.abs(nx - OUTPOST_X);
  const dzOut = Math.abs(nz - OUTPOST_Z);
  const maxOut = Math.max(dxOut, dzOut);
  if (maxOut <= OUTPOST_HALF) {
    return OUTPOST_Y;
  }
  if (maxOut < OUTPOST_HALF + 0.45) {
    const blend = 1.0 - (maxOut - OUTPOST_HALF) / 0.45;
    return OUTPOST_Y * blend;
  }

  // Lower valley floor
  return 0.0;
}

/**
 * Clamps King movement strictly to playable courtyard, central staircase, and
 * lower valley while smoothly sliding around cliffs, parapets, Keep, and outpost dais.
 * Supports all 10 v2 PADS (including pad_gold_mine, pad_oil_trap, pad_frost_tower).
 */
export function clampKingPos(x, z) {
  let cx = Number.isFinite(x) ? x : 0;
  let cz = Number.isFinite(z) ? z : -2.2;

  cz = Math.max(-13.0, Math.min(24.8, cz));

  if (cz <= 1.15) {
    cx = Math.max(-12.5, Math.min(12.5, cx));
    if (Math.abs(cx) > STAIR_HALF_W - 0.45 && cz > 0.85) {
      cz = 0.85;
    }
  } else if (cz < STAIR_Z_BOT) {
    if (Math.abs(cx) <= STAIR_HALF_W + 0.15) {
      cx = Math.max(-(STAIR_HALF_W - 0.45), Math.min(STAIR_HALF_W - 0.45, cx));
    } else if (cz < 3.45) {
      cx = Math.max(-12.5, Math.min(12.5, cx));
      cz = 0.85;
    } else {
      cx = Math.max(-17.4, Math.min(17.4, cx));
      cz = STAIR_Z_BOT;
    }
  } else {
    cx = Math.max(-17.4, Math.min(17.4, cx));
  }

  // Push King smoothly outside Citadel Keep collision circle (-5.5, -7.5, r=2.8)
  const kdx = cx - KEEP_X;
  const kdz = cz - KEEP_Z;
  const kDistSq = kdx * kdx + kdz * kdz;
  if (kDistSq < KEEP_KING_CLEARANCE * KEEP_KING_CLEARANCE) {
    const dist = Math.sqrt(kDistSq);
    if (dist > 1e-4) {
      cx = KEEP_X + (kdx / dist) * KEEP_KING_CLEARANCE;
      cz = KEEP_Z + (kdz / dist) * KEEP_KING_CLEARANCE;
    } else {
      cz = KEEP_Z + KEEP_KING_CLEARANCE;
    }
  }

  // Keep King outside solid tower_outpost plinth (still within upgrade interactRadius=2.2)
  const odx = cx - OUTPOST_X;
  const odz = cz - OUTPOST_Z;
  const oDistSq = odx * odx + odz * odz;
  const outpostClear = 1.65;
  if (oDistSq < outpostClear * outpostClear) {
    const dist = Math.sqrt(oDistSq);
    if (dist > 1e-4) {
      cx = OUTPOST_X + (odx / dist) * outpostClear;
      cz = OUTPOST_Z + (odz / dist) * outpostClear;
    } else {
      cx = OUTPOST_X - outpostClear;
    }
  }

  return { x: cx, y: getGroundY(cx, cz), z: cz };
}

export function createMap({ scene, state } = {}) {
  const isMobile = detectIsMobile();
  const allowCast = !isMobile;
  const allowRecv = !isMobile;
  const texAniso = isMobile ? 2 : 4;

  const group = new THREE.Group();
  group.name = 'ThroneRushArena';

  // --- Disposable trackers ---
  const geometries = [];
  const materials = [];
  const textures = [];

  const trackGeo = (g) => { geometries.push(g); return g; };
  const trackMat = (m) => { materials.push(m); return m; };
  const trackTex = (t) => { if (t) textures.push(t); return t; };

  // --- Shared low-poly primitives ---
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl6Geo = trackGeo(new THREE.CylinderGeometry(1, 1, 1, 6));
  const unitCyl8Geo = trackGeo(new THREE.CylinderGeometry(1, 1, 1, 8));
  const unitCone6Geo = trackGeo(new THREE.ConeGeometry(1, 1, 6));
  const unitCone8Geo = trackGeo(new THREE.ConeGeometry(1, 1, 8));
  const smokePuffGeo = trackGeo(new THREE.IcosahedronGeometry(1, 0)); // 20 tris/puff
  const grassTuftGeo = trackGeo(createGrassTuftGeometry());

  // --- Procedural warm sandstone & cobblestone CanvasTextures ---
  const courtyardTex = trackTex(createCourtyardTexture(texAniso));
  const valleyTex = trackTex(createValleyTexture(texAniso));

  // --- Lightweight Lambert & Basic Materials (zero heavy PBR!) ---
  const courtyardMat = trackMat(new THREE.MeshLambertMaterial({
    color: courtyardTex ? 0xffffff : 0xeed8b8,
    map: courtyardTex || null,
  }));
  const valleyMat = trackMat(new THREE.MeshLambertMaterial({
    color: valleyTex ? 0xffffff : 0xd4b58d,
    map: valleyTex || null,
  }));
  const stoneWarmMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const stairWhiteMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const cliffMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
  const grassMat = trackMat(new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: true,
  }));
  const shadowStripMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0x3b2a1c,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  }));
  const smokeMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xf4eee4,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  }));

  // =========================================================================
  // 1. UPPER PLATEAU COURTYARD (x: -13.5..13.5, z: -14..1, y = 2.0)
  // =========================================================================
  const plateauFloorGeo = trackGeo(new THREE.PlaneGeometry(PLATEAU_W, PLATEAU_D));
  const plateauFloor = new THREE.Mesh(plateauFloorGeo, courtyardMat);
  plateauFloor.rotation.x = -Math.PI / 2;
  plateauFloor.position.set(0, PLATEAU_Y, PLATEAU_CENTER_Z);
  plateauFloor.receiveShadow = allowRecv;
  plateauFloor.castShadow = false;
  plateauFloor.name = 'CourtyardPlateauFloor';
  group.add(plateauFloor);

  // Solid warm masonry plinth block beneath upper plateau (y = 0..2.0)
  const plateauBodyGeo = trackGeo(new THREE.BoxGeometry(PLATEAU_W, PLATEAU_Y, PLATEAU_D));
  const plateauBodyMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xbe966b }));
  const plateauBody = new THREE.Mesh(plateauBodyGeo, plateauBodyMat);
  plateauBody.position.set(0, PLATEAU_Y * 0.5 - 0.02, PLATEAU_CENTER_Z);
  plateauBody.receiveShadow = allowRecv;
  plateauBody.castShadow = false;
  group.add(plateauBody);

  // =========================================================================
  // 2. LOWER VALLEY COBBLESTONE FLOOR (x: -22..22, z: 6.2..32, y = 0.0)
  // =========================================================================
  const valleyGeo = trackGeo(new THREE.PlaneGeometry(46.0, 34.0));
  const valleyFloor = new THREE.Mesh(valleyGeo, valleyMat);
  valleyFloor.rotation.x = -Math.PI / 2;
  valleyFloor.position.set(0, 0.0, 16.5);
  valleyFloor.receiveShadow = allowRecv;
  valleyFloor.castShadow = false;
  valleyFloor.name = 'LowerValleyFloor';
  group.add(valleyFloor);

  // =========================================================================
  // 3. GOLDEN-OCHRE PARAPETS, BASTION SHELVES, OUTPOST DAIS & MASONRY
  // =========================================================================
  const stoneItems = [];
  const C_PARAPET = 0xdab378;   // Golden-ochre wall body
  const C_MERLON = 0xecc991;    // Sunlit ochre battlements
  const C_WALL_DARK = 0xb08659; // Lower retaining cliff masonry
  const C_PLAT_TOP = 0xe7cda7;  // Warm sandstone shelf top
  const C_TRIM_GOLD = 0xdba948; // Carved relief accent

  const addParapetRunX = (x0, x1, z, baseY = PLATEAU_Y) => {
    const len = Math.abs(x1 - x0);
    if (len < 0.2) return;
    const cx = (x0 + x1) * 0.5;
    stoneItems.push({ matrix: boxMatrix(cx, baseY + 0.42, z, len, 0.84, 0.62), color: C_PARAPET });
    stoneItems.push({ matrix: boxMatrix(cx, baseY + 0.88, z, len + 0.08, 0.14, 0.74), color: C_MERLON });
    const count = Math.max(1, Math.floor(len / 1.45));
    const step = len / count;
    for (let i = 0; i < count; i++) {
      const mx = x0 + (i + 0.5) * step;
      stoneItems.push({ matrix: boxMatrix(mx, baseY + 1.15, z, Math.min(0.76, step * 0.55), 0.42, 0.66), color: C_MERLON });
    }
  };

  const addParapetRunZ = (x, z0, z1, baseY = PLATEAU_Y) => {
    const len = Math.abs(z1 - z0);
    if (len < 0.2) return;
    const cz = (z0 + z1) * 0.5;
    stoneItems.push({ matrix: boxMatrix(x, baseY + 0.42, cz, 0.62, 0.84, len), color: C_PARAPET });
    stoneItems.push({ matrix: boxMatrix(x, baseY + 0.88, cz, 0.74, 0.14, len + 0.08), color: C_MERLON });
    const count = Math.max(1, Math.floor(len / 1.55));
    const step = len / count;
    for (let i = 0; i < count; i++) {
      const mz = z0 + (i + 0.5) * step;
      stoneItems.push({ matrix: boxMatrix(x, baseY + 1.15, mz, 0.66, 0.42, Math.min(0.78, step * 0.54)), color: C_MERLON });
    }
  };

  // Fortified bastion shelves directly supporting pad_left_stairs (-6.2, 0.2) & tower_right_stairs (6.2, 0.2)
  for (const bx of [-6.2, 6.2]) {
    stoneItems.push({ matrix: boxMatrix(bx, PLATEAU_Y * 0.5 - 0.01, 1.35, 4.2, PLATEAU_Y, 1.75), color: C_WALL_DARK });
    stoneItems.push({ matrix: boxMatrix(bx, PLATEAU_Y - 0.06, 1.35, 4.32, 0.12, 1.84), color: C_PLAT_TOP });
    // Sculpted corner buttress piers + base moldings
    for (const dx of [-1.95, 1.95]) {
      stoneItems.push({ matrix: boxMatrix(bx + dx, 1.0, 2.16, 0.60, 2.06, 0.54), color: C_PARAPET });
      stoneItems.push({ matrix: boxMatrix(bx + dx, 0.18, 2.22, 0.76, 0.36, 0.68), color: C_WALL_DARK });
    }
  }

  // Extra sandstone bastion lip under new v2 pad_frost_tower (10.2, 2.0, -0.4) so tower sits solidly!
  stoneItems.push({ matrix: boxMatrix(10.2, PLATEAU_Y * 0.5 - 0.01, 1.25, 3.6, PLATEAU_Y, 0.95), color: C_WALL_DARK });
  stoneItems.push({ matrix: boxMatrix(10.2, PLATEAU_Y - 0.06, 1.25, 3.7, 0.12, 1.02), color: C_PLAT_TOP });

  // Front plateau crenellated parapet segments (coping stays at z=1.18..1.24 matching props.js banners!)
  addParapetRunX(-13.4, -8.35, 1.18);
  addParapetRunX(-4.05, -3.55, 1.18);
  addParapetRunX(3.55, 4.05, 1.18);
  addParapetRunX(8.35, 13.4, 1.24);

  // Left & Right courtyard perimeter parapet walls
  addParapetRunZ(-13.45, -13.6, 1.25);
  addParapetRunZ(13.45, -13.6, 1.25);

  // Back retaining wall along z = -13.85 (in front of rear canyon cliffs, clear of pad_gold_mine (4.2, -9.8))
  stoneItems.push({ matrix: boxMatrix(0, PLATEAU_Y + 0.34, -13.9, 27.0, 0.68, 0.58), color: C_PARAPET });
  stoneItems.push({ matrix: boxMatrix(0, PLATEAU_Y + 0.72, -13.9, 27.2, 0.12, 0.68), color: C_MERLON });

  // Carved lower retaining pilasters along front cliff face
  for (const rx of [-11.8, -9.0, 8.8, 11.8]) {
    stoneItems.push({ matrix: boxMatrix(rx, 0.96, 1.42, 0.72, 1.98, 0.62), color: C_WALL_DARK });
    stoneItems.push({ matrix: boxMatrix(rx, 1.94, 1.46, 0.84, 0.18, 0.70), color: C_PARAPET });
  }

  // Raised Outpost Stone Dais at (7.6, 0.6, 12.0) supporting tower_outpost
  stoneItems.push({ matrix: boxMatrix(OUTPOST_X, 0.22, OUTPOST_Z, 5.45, 0.44, 5.45), color: C_WALL_DARK });
  stoneItems.push({ matrix: boxMatrix(OUTPOST_X, 0.52, OUTPOST_Z, 4.78, 0.16, 4.78), color: C_PLAT_TOP });
  for (const ox of [-2.18, 2.18]) {
    for (const oz of [-2.18, 2.18]) {
      stoneItems.push({ matrix: boxMatrix(OUTPOST_X + ox, 0.36, OUTPOST_Z + oz, 0.66, 0.60, 0.66), color: C_PARAPET });
      stoneItems.push({ matrix: boxMatrix(OUTPOST_X + ox, 0.68, OUTPOST_Z + oz, 0.74, 0.10, 0.74), color: C_MERLON });
    }
  }

  // Weathered carved roadside border stones flanking the valley cobblestone siege road
  for (let i = 0; i < 6; i++) {
    const rz = 8.4 + i * 3.4;
    stoneItems.push({ matrix: boxMatrix(-4.05, 0.12, rz, 0.52, 0.24, 1.42), color: i % 2 === 0 ? C_PARAPET : C_WALL_DARK });
    if (Math.abs(rz - OUTPOST_Z) > 3.2) {
      stoneItems.push({ matrix: boxMatrix(4.05, 0.12, rz, 0.52, 0.24, 1.42), color: i % 2 === 0 ? C_PARAPET : C_WALL_DARK });
    }
  }

  const stoneStructureMesh = buildInstanced(unitBoxGeo, stoneWarmMat, stoneItems, {
    castShadow: allowCast,
    receiveShadow: allowRecv,
  });
  stoneStructureMesh.name = 'ParapetAndStonework';
  group.add(stoneStructureMesh);

  // =========================================================================
  // 4. WHITE STONE STAIRCASE + CARVED STONE ARCHES & FLANKING PYLONS
  // =========================================================================
  const stairItems = [];
  const shadowItems = [];
  const STEP_COUNT = 8;
  const STAIR_LEN = STAIR_Z_BOT - STAIR_Z_TOP; // 5.2
  const STEP_DEPTH = STAIR_LEN / STEP_COUNT;   // 0.65
  const STEP_RISE = PLATEAU_Y / STEP_COUNT;    // 0.25
  const STAIR_W = STAIR_HALF_W * 2;            // 6.4

  const C_STEP_WHITE = 0xf5efe4;
  const C_STEP_WARM = 0xe9e0d1;
  const C_BALUSTRADE = 0xe5dac7;
  const C_ARCH_STONE = 0xdfd1bc;
  const C_FINIAL = 0xdba948;

  for (let s = 0; s < STEP_COUNT; s++) {
    const stepTopY = PLATEAU_Y - s * STEP_RISE;
    const zFront = STAIR_Z_TOP + (s + 1) * STEP_DEPTH;
    const zCenter = STAIR_Z_TOP + (s + 0.5) * STEP_DEPTH;

    stairItems.push({
      matrix: boxMatrix(0, stepTopY * 0.5, zCenter, STAIR_W, stepTopY, STEP_DEPTH + 0.04),
      color: s % 2 === 0 ? C_STEP_WHITE : C_STEP_WARM,
    });

    // Subtle baked step riser shadow (crisp 8-step readability on mobile with 0 shadow map!)
    if (s < STEP_COUNT - 1) {
      const nextTopY = PLATEAU_Y - (s + 1) * STEP_RISE;
      shadowItems.push({
        matrix: boxMatrix(0, nextTopY + 0.012, zFront + 0.09, STAIR_W - 0.08, 0.01, 0.16),
      });
    } else {
      shadowItems.push({
        matrix: boxMatrix(0, 0.014, STAIR_Z_BOT + 0.16, STAIR_W + 0.25, 0.01, 0.34),
      });
    }
  }

  // Carved flanking balustrades, decorative side-arch piers & sculpted gateway pylons
  // (Top/bottom newel finial tops stay at y=3.27 & y=1.47 so props.js braziers sit flush!)
  const stairSlopeAngle = Math.atan2(PLATEAU_Y, STAIR_LEN);
  const stairSlopeLen = Math.hypot(PLATEAU_Y, STAIR_LEN) + 0.3;
  for (const side of [-1, 1]) {
    const bx = side * (STAIR_HALF_W + 0.28); // ±3.48

    // Sloped limestone balustrade wall + chamfered coping rail
    stairItems.push({
      matrix: boxMatrix(bx, PLATEAU_Y * 0.5 + 0.14, (STAIR_Z_TOP + STAIR_Z_BOT) * 0.5, 0.56, 1.32, stairSlopeLen, stairSlopeAngle, 0, 0),
      color: C_BALUSTRADE,
    });
    stairItems.push({
      matrix: boxMatrix(bx, PLATEAU_Y * 0.5 + 0.84, (STAIR_Z_TOP + STAIR_Z_BOT) * 0.5, 0.68, 0.14, stairSlopeLen + 0.1, stairSlopeAngle, 0, 0),
      color: C_STEP_WHITE,
    });

    // Top Carved Pylon at z=1.05 (keeps finial top at y=3.27 for brazier!)
    stairItems.push({ matrix: boxMatrix(bx, PLATEAU_Y + 0.45, STAIR_Z_TOP + 0.05, 0.82, 1.30, 0.82), color: C_STEP_WHITE });
    stairItems.push({ matrix: boxMatrix(bx, PLATEAU_Y + 0.10, STAIR_Z_TOP + 0.05, 0.96, 0.24, 0.96), color: C_ARCH_STONE });
    stairItems.push({ matrix: boxMatrix(bx, PLATEAU_Y + 1.18, STAIR_Z_TOP + 0.05, 0.92, 0.18, 0.92), color: C_FINIAL });

    // Outer Carved Flanking Arch-Buttress Pylons framing the upper stair entrance (clear of stairs & braziers!)
    const px = side * (STAIR_HALF_W + 0.92); // ±4.12
    stairItems.push({ matrix: boxMatrix(px, PLATEAU_Y + 1.05, STAIR_Z_TOP + 0.12, 0.72, 2.15, 0.76), color: C_ARCH_STONE });
    stairItems.push({ matrix: boxMatrix(px, PLATEAU_Y + 2.22, STAIR_Z_TOP + 0.12, 0.90, 0.24, 0.92), color: C_STEP_WHITE });
    stairItems.push({ matrix: boxMatrix(px, PLATEAU_Y + 2.48, STAIR_Z_TOP + 0.12, 0.62, 0.28, 0.62), color: C_FINIAL });
    // Sculpted corbel arch shoulder curving subtly toward balustrade
    stairItems.push({ matrix: boxMatrix(px - side * 0.42, PLATEAU_Y + 1.92, STAIR_Z_TOP + 0.12, 0.46, 0.34, 0.56, 0, 0, side * 0.42), color: C_STEP_WHITE });

    // Mid-staircase carved stone side-arch piers & decorative recessed arcade ribs (outer flank)
    for (const mz of [2.75, 4.55]) {
      const my = getGroundY(0, mz);
      const ax = bx + side * 0.36;
      stairItems.push({ matrix: boxMatrix(ax, my * 0.5 + 0.35, mz, 0.42, my + 0.95, 0.52), color: C_ARCH_STONE });
      stairItems.push({ matrix: boxMatrix(ax, my + 0.88, mz, 0.52, 0.16, 0.60), color: C_FINIAL });
    }
    // Carved side arch lintel linking the two mid-stair piers along outer flank
    stairItems.push({
      matrix: boxMatrix(bx + side * 0.36, 1.38, 3.65, 0.36, 0.28, 1.65, stairSlopeAngle, 0, 0),
      color: C_STEP_WHITE,
    });

    // Bottom Carved Gateway Pylon at z=6.30 (finial top stays at y=1.47 for brazier!)
    stairItems.push({ matrix: boxMatrix(bx, 0.65, STAIR_Z_BOT + 0.10, 0.86, 1.30, 0.86), color: C_STEP_WHITE });
    stairItems.push({ matrix: boxMatrix(bx, 0.16, STAIR_Z_BOT + 0.10, 1.04, 0.32, 1.04), color: C_ARCH_STONE });
    stairItems.push({ matrix: boxMatrix(bx, 1.38, STAIR_Z_BOT + 0.10, 0.94, 0.18, 0.94), color: C_FINIAL });
    // Golden royal medallion plaque on front face of bottom gateway pylons
    stairItems.push({ matrix: boxMatrix(bx, 0.78, STAIR_Z_BOT + 0.55, 0.42, 0.44, 0.08), color: C_TRIM_GOLD });
  }

  // Soft baked contact shadows along walls, Keep & outpost dais
  shadowItems.push({ matrix: boxMatrix(-8.6, 0.014, 2.35, 10.6, 0.01, 1.2) });
  shadowItems.push({ matrix: boxMatrix(8.6, 0.014, 2.35, 10.6, 0.01, 1.2) });
  shadowItems.push({ matrix: boxMatrix(OUTPOST_X, 0.014, OUTPOST_Z, 6.0, 0.01, 6.0) });
  shadowItems.push({ matrix: boxMatrix(KEEP_X, PLATEAU_Y + 0.016, KEEP_Z, 6.1, 0.01, 5.7) });

  const staircaseMesh = buildInstanced(unitBoxGeo, stairWhiteMat, stairItems, {
    castShadow: allowCast,
    receiveShadow: allowRecv,
  });
  staircaseMesh.name = 'CentralStoneStaircase';
  group.add(staircaseMesh);

  const shadowStripsMesh = buildInstanced(unitBoxGeo, shadowStripMat, shadowItems);
  shadowStripsMesh.name = 'BakedContactShadows';
  group.add(shadowStripsMesh);

  // =========================================================================
  // 5. STRATIFIED TERRACOTTA CANYON CLIFFS (#A8846A / #8A6D5B / #6F5648)
  // =========================================================================
  const cliffItems = [];
  const C_CLIFF_SUN = 0xab886e;
  const C_CLIFF_MID = 0x8f6f5b;
  const C_CLIFF_DARK = 0x735747;
  const C_CLIFF_DEEP = 0x5c4539;

  // Sculpted 3-tier stratified terracotta mesa block
  const addMesa = (x, z, w, d, h, yaw = 0) => {
    cliffItems.push({
      matrix: boxMatrix(x, h * 0.34, z, w, h * 0.68, d, 0, yaw, 0),
      color: C_CLIFF_DARK,
    });
    cliffItems.push({
      matrix: boxMatrix(x, h * 0.78, z, w * 0.88, h * 0.34, d * 0.86, 0, yaw * 0.7, 0),
      color: C_CLIFF_MID,
    });
    cliffItems.push({
      matrix: boxMatrix(x, h + 0.34, z, w * 0.74, 0.72, d * 0.72, 0, yaw * 0.4, 0),
      color: C_CLIFF_SUN,
    });
  };

  // Upper rear terracotta canyon backdrop (z in [-14.5..-21])
  addMesa(-13.8, -16.8, 7.6, 6.4, 5.6, 0.06);
  addMesa(-6.8, -17.4, 8.2, 6.8, 6.4, -0.04);
  addMesa(0.8, -17.6, 8.6, 6.4, 5.8, 0.03);
  addMesa(8.2, -17.0, 8.2, 6.6, 6.2, -0.05);
  addMesa(14.6, -16.2, 7.4, 6.4, 5.4, 0.08);

  // Left canyon walls stepping down along courtyard & lower valley flank
  addMesa(-16.6, -10.4, 6.2, 7.4, 4.8, -0.06);
  addMesa(-16.8, -3.2, 6.4, 7.8, 4.4, 0.05);
  addMesa(-16.6, 3.6, 6.2, 6.8, 3.4, -0.04);
  addMesa(-20.6, 10.6, 5.8, 9.2, 2.8, 0.04);
  addMesa(-21.2, 19.8, 6.2, 10.4, 2.4, -0.05);
  addMesa(-21.0, 28.6, 6.6, 8.8, 2.1, 0.07);

  // Right canyon walls stepping down along courtyard & lower valley flank
  addMesa(16.6, -10.4, 6.2, 7.4, 4.9, 0.05);
  addMesa(16.8, -3.2, 6.4, 7.8, 4.3, -0.06);
  addMesa(16.6, 3.6, 6.2, 6.8, 3.3, 0.04);
  addMesa(20.6, 10.8, 5.8, 9.4, 2.7, -0.05);
  addMesa(21.2, 20.0, 6.2, 10.2, 2.3, 0.06);
  addMesa(21.0, 28.6, 6.6, 8.8, 2.0, -0.04);

  // Natural terraced rock buttresses tucked into the front cliff cheeks
  cliffItems.push({ matrix: boxMatrix(-12.2, 0.72, 2.35, 3.4, 1.44, 2.1, 0, 0.14, 0), color: C_CLIFF_MID });
  cliffItems.push({ matrix: boxMatrix(12.2, 0.72, 2.35, 3.4, 1.44, 2.1, 0, -0.14, 0), color: C_CLIFF_MID });
  cliffItems.push({ matrix: boxMatrix(-16.2, 0.90, 7.2, 3.8, 1.80, 3.6, 0, 0.22, 0), color: C_CLIFF_DEEP });
  cliffItems.push({ matrix: boxMatrix(16.2, 0.90, 7.2, 3.8, 1.80, 3.6, 0, -0.22, 0), color: C_CLIFF_DEEP });

  const cliffsMesh = buildInstanced(unitBoxGeo, cliffMat, cliffItems, {
    castShadow: allowCast,
    receiveShadow: allowRecv,
  });
  cliffsMesh.name = 'TerracottaCanyonCliffs';
  group.add(cliffsMesh);

  // =========================================================================
  // 6. LUSH EMERALD-GREEN MOSS & GRASS TUFTS ALONG CLIFF & WALL SEAMS (1 DC!)
  // =========================================================================
  const grassRng = mulberry32(9917);
  const grassSpecs = [
    // Upper courtyard rear wall & cliff seam (clear of Keep & pad_gold_mine at (4.2, -9.8))
    [-12.4, PLATEAU_Y, -13.2, 1.25], [-10.2, PLATEAU_Y, -13.3, 1.05], [-1.2, PLATEAU_Y, -13.3, 1.15],
    [1.4, PLATEAU_Y, -13.2, 1.20], [7.8, PLATEAU_Y, -13.3, 1.10], [11.6, PLATEAU_Y, -13.1, 1.30],
    // Side parapet inner corners (clear of catapult, barracks, frost tower)
    [-12.8, PLATEAU_Y, -10.6, 1.15], [-12.9, PLATEAU_Y, -1.2, 1.10], [-11.8, PLATEAU_Y, 0.55, 1.05],
    [12.8, PLATEAU_Y, -10.4, 1.15], [12.8, PLATEAU_Y, -2.6, 1.00],
    // Rear upper canyon terrace ledges (visible at top of isometric frame!)
    [-11.2, 5.7, -14.2, 1.45], [-8.4, 6.2, -14.5, 1.35], [-2.5, 6.0, -14.6, 1.50],
    [2.8, 5.9, -14.5, 1.40], [6.5, 6.2, -14.4, 1.45], [11.5, 5.6, -14.2, 1.35],
    // Front cliff wall base & staircase cheeks in valley
    [-10.8, 0.0, 2.8, 1.30], [-8.2, 0.0, 2.5, 1.15], [-4.2, 0.0, 2.4, 1.20],
    [-4.1, 0.0, 5.2, 1.15], [-4.3, 0.0, 6.9, 1.25],
    [4.2, 0.0, 2.4, 1.20], [4.1, 0.0, 5.2, 1.15], [4.3, 0.0, 6.9, 1.25],
    [8.6, 0.0, 2.6, 1.20], [11.2, 0.0, 2.8, 1.35],
    // Outpost dais perimeter moss cushions
    [4.8, 0.0, 10.6, 1.15], [4.9, 0.0, 13.6, 1.10], [10.4, 0.0, 10.4, 1.20], [10.3, 0.0, 13.8, 1.15],
    // Valley left & right canyon flank ledges
    [-14.6, 0.0, 6.2, 1.40], [-16.8, 0.0, 9.4, 1.35], [-17.4, 0.0, 13.8, 1.45],
    [-17.6, 0.0, 18.2, 1.35], [-17.2, 0.0, 23.0, 1.40],
    [14.6, 0.0, 6.2, 1.40], [16.8, 0.0, 9.8, 1.35], [17.4, 0.0, 14.4, 1.45],
    [17.6, 0.0, 19.0, 1.35], [17.2, 0.0, 23.4, 1.40],
    // Cozy moss right beside Keep plinth corners
    [KEEP_X - 2.65, PLATEAU_Y, KEEP_Z + 1.85, 0.95], [KEEP_X + 2.65, PLATEAU_Y, KEEP_Z - 1.95, 1.00],
  ];

  const grassItems = [];
  for (let i = 0; i < grassSpecs.length; i++) {
    const [gx, gy, gz, sc] = grassSpecs[i];
    const yaw = grassRng() * Math.PI * 2;
    const hVar = sc * (0.85 + grassRng() * 0.35);
    grassItems.push({
      matrix: boxMatrix(gx, gy, gz, sc, hVar, sc, 0, yaw, 0),
    });
  }
  const grassTuftsMesh = buildInstanced(grassTuftGeo, grassMat, grassItems);
  grassTuftsMesh.name = 'EmeraldMossAndGrassTufts';
  group.add(grassTuftsMesh);

  // =========================================================================
  // 7. HALF-TIMBERED CITADEL KEEP (-5.5, 2.0, -7.5) — MERGED LOW-DC SHOWSTOPPER
  // =========================================================================
  const keepGroup = new THREE.Group();
  keepGroup.name = 'CitadelKeep';
  keepGroup.position.set(KEEP_X, PLATEAU_Y, KEEP_Z);
  group.add(keepGroup);

  const C_KEEP_PLASTER = 0xf2e6d2; // Warm cream plaster masonry
  const C_KEEP_STONE = 0xdccbb2;   // Carved limestone quoins & arch
  const C_KEEP_PLINTH = 0x937e6a;  // Solid stone base
  const C_KEEP_ROOF = 0x9e6334;    // Warm timber shingle roof
  const C_KEEP_ROOF_DARK = 0x824e26;
  const C_KEEP_TIMBER = 0x5c3a21;  // Half-timber (fachwerk) dark oak
  const C_KEEP_DOOR = 0x4d2d18;    // Recessed oak double door
  const C_KEEP_IRON = 0x2e343e;    // Wrought-iron door straps & hinges
  const C_KEEP_BLUE = 0x1d6ff2;    // Royal blue canopy & tiled spires
  const C_KEEP_BLUE_LIGHT = 0x358bff;
  const C_KEEP_GOLD = 0xffd23f;    // Radiant 3D crown & golden dome
  const C_KEEP_VELVET = 0xc91a2e;  // Royal crimson crown velvet

  const keepBodyMat = trackMat(new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
  }));
  const keepBannerMat = trackMat(new THREE.MeshLambertMaterial({ color: C_KEEP_BLUE }));
  const keepWindowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe699 }));

  const keepFlashMats = [keepBodyMat, keepBannerMat];
  const keepFlashBaseEmissive = keepFlashMats.map((m) => m.emissive.clone());

  const pushPart = (arr, geo, color, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    arr.push({ geo, color, matrix: boxMatrix(x, y, z, sx, sy, sz, rx, ry, rz) });
  };

  // --- Level 1 Base Half-Timbered Citadel Hall (1 single merged draw call!) ---
  const lv1Parts = [];
  const gablePrismGeo = trackGeo(createGablePrismGeometry(4.42, 1.38, 3.92));

  // Stepped masonry foundation plinth + corner stone quoins
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_PLINTH, 0, 0.34, 0, 5.0, 0.68, 4.55);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_STONE, 0, 0.72, 0, 4.72, 0.14, 4.24);
  // Main cream-plaster walls
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_PLASTER, 0, 1.84, 0, 4.42, 2.26, 3.92);

  // Authentic Half-Timbered (Fachwerk) Oak Framing: corner posts, center posts, belt beams & X-braces
  for (const cx of [-2.20, 0.0, 2.20]) {
    if (cx !== 0) {
      for (const cz of [-1.94, 1.94]) {
        pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, cx, 1.84, cz, 0.24, 2.34, 0.24);
      }
      // Side facade half-timber mid posts & diagonal timber braces
      pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, cx, 1.84, 0.0, 0.18, 2.28, 0.20);
      pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, cx, 1.72, -0.96, 0.14, 1.85, 0.14, 0.68, 0, 0);
      pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, cx, 1.72, 0.96, 0.14, 1.85, 0.14, -0.68, 0, 0);
    }
  }
  // Horizontal oak tie-beams wrapping walls (mid-story & eaves)
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, 0, 1.62, 0, 4.58, 0.16, 4.06);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, 0, 2.94, 0, 4.68, 0.22, 4.18);
  // Front facade diagonal half-timber braces flanking door
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, -1.52, 2.26, 1.97, 0.14, 1.35, 0.10, 0, 0, 0.54);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, 1.52, 2.26, 1.97, 0.14, 1.35, 0.10, 0, 0, -0.54);

  // Exact Flush Triangular Gable Prism (ZERO blocks poking through roof slopes!)
  pushPart(lv1Parts, gablePrismGeo, C_KEEP_PLASTER, 0, 2.96, 0, 1, 1, 1);

  // Rich Layered Pitched Timber Shingle Roof (~32 deg pitch, clean overhang)
  const roofPitch = 0.60;
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_ROOF, 0, 3.66, -1.10, 5.18, 0.22, 2.74, -roofPitch, 0, 0);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_ROOF, 0, 3.66, 1.10, 5.18, 0.22, 2.74, roofPitch, 0, 0);
  // Darker shingled eaves trim boards & ridge cap
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_ROOF_DARK, 0, 2.96, -2.26, 5.26, 0.16, 0.22);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_ROOF_DARK, 0, 2.96, 2.26, 5.26, 0.16, 0.22);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, 0, 4.42, 0, 5.30, 0.26, 0.30);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_GOLD, 0, 4.58, 0, 5.18, 0.08, 0.14);

  // Tapered Stone Chimney + Clay Flue Pot (source of rising smoke puffs in update(dt)!)
  const CHIMNEY_X = 1.62;
  const CHIMNEY_Z = -0.92;
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_PLINTH, CHIMNEY_X, 4.22, CHIMNEY_Z, 0.72, 1.56, 0.72);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_STONE, CHIMNEY_X, 5.04, CHIMNEY_Z, 0.88, 0.18, 0.88);
  pushPart(lv1Parts, unitCyl6Geo, C_KEEP_ROOF_DARK, CHIMNEY_X, 5.26, CHIMNEY_Z, 0.24, 0.34, 0.24);

  // Arched Iron-Bound Oak Double Door (+Z facing courtyard)
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_STONE, -0.78, 1.12, 2.00, 0.26, 1.48, 0.26);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_STONE, 0.78, 1.12, 2.00, 0.26, 1.48, 0.26);
  // Sculpted 3-block stone arch voussoirs + golden keystone
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_STONE, -0.54, 1.88, 2.00, 0.56, 0.26, 0.26, 0, 0, 0.44);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_STONE, 0.54, 1.88, 2.00, 0.56, 0.26, 0.26, 0, 0, -0.44);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_GOLD, 0.0, 2.02, 2.02, 0.38, 0.32, 0.28);
  // Recessed oak double doors + wrought-iron hinge bands + brass handles
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_DOOR, 0, 1.16, 2.04, 1.32, 1.50, 0.14);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_IRON, 0, 1.16, 2.12, 0.08, 1.48, 0.04); // Center seam
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_IRON, 0, 0.82, 2.12, 1.24, 0.11, 0.05); // Lower iron strap
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_IRON, 0, 1.50, 2.12, 1.24, 0.11, 0.05); // Upper iron strap
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_GOLD, -0.22, 1.16, 2.14, 0.12, 0.12, 0.06); // Brass rings
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_GOLD, 0.22, 1.16, 2.14, 0.12, 0.12, 0.06);

  // Royal Blue Entrance Canopy / Awning (синий королевский козырёк) over the doorway!
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_BLUE, 0, 2.38, 2.42, 2.38, 0.16, 1.06, 0.36, 0, 0);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_BLUE_LIGHT, -0.58, 2.44, 2.40, 0.42, 0.17, 1.04, 0.36, 0, 0);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_BLUE_LIGHT, 0.58, 2.44, 2.40, 0.42, 0.17, 1.04, 0.36, 0, 0);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_GOLD, 0, 2.16, 2.90, 2.42, 0.11, 0.10); // Golden canopy fringe
  // Timber awning brackets
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, -1.04, 2.04, 2.30, 0.12, 0.58, 0.12, 0.72, 0, 0);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, 1.04, 2.04, 2.30, 0.12, 0.58, 0.12, 0.72, 0, 0);

  // Window stone sills & cross mullions
  for (const wxPos of [-1.45, 1.45]) {
    pushPart(lv1Parts, unitBoxGeo, C_KEEP_STONE, wxPos, 1.66, 2.00, 0.68, 0.12, 0.18);
    pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, wxPos, 2.04, 2.02, 0.08, 0.72, 0.06);
    pushPart(lv1Parts, unitBoxGeo, C_KEEP_TIMBER, wxPos, 2.04, 2.02, 0.60, 0.08, 0.06);
  }

  // Gold banner mounting rods flanking entrance
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_GOLD, -1.62, 2.86, 2.06, 0.58, 0.09, 0.09);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_GOLD, 1.62, 2.86, 2.06, 0.58, 0.09, 0.09);

  // Radiant Sculpted 3D Golden Royal Crown Emblem on Front Gable!
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_GOLD, 0, 3.22, 2.24, 1.38, 0.28, 0.26);
  pushPart(lv1Parts, unitBoxGeo, C_KEEP_VELVET, 0, 3.44, 2.22, 0.96, 0.28, 0.18);
  pushPart(lv1Parts, unitCone6Geo, C_KEEP_GOLD, -0.54, 3.58, 2.26, 0.20, 0.52, 0.18);
  pushPart(lv1Parts, unitCone6Geo, C_KEEP_GOLD, -0.26, 3.64, 2.28, 0.20, 0.60, 0.18);
  pushPart(lv1Parts, unitCone6Geo, C_KEEP_GOLD, 0.0, 3.74, 2.30, 0.24, 0.76, 0.20);
  pushPart(lv1Parts, unitCone6Geo, C_KEEP_GOLD, 0.26, 3.64, 2.28, 0.20, 0.60, 0.18);
  pushPart(lv1Parts, unitCone6Geo, C_KEEP_GOLD, 0.54, 3.58, 2.26, 0.20, 0.52, 0.18);

  const keepLv1Geo = trackGeo(mergeColoredParts(lv1Parts));
  const keepLv1Mesh = new THREE.Mesh(keepLv1Geo, keepBodyMat);
  keepLv1Mesh.castShadow = allowCast;
  keepLv1Mesh.receiveShadow = allowRecv;
  keepLv1Mesh.name = 'KeepLevel1Hall';
  keepGroup.add(keepLv1Mesh);

  // Soft warm glowing citadel windows (1 instanced draw call)
  const keepWindowsMesh = buildInstanced(unitBoxGeo, keepWindowMat, [
    { matrix: boxMatrix(-1.45, 2.04, 1.98, 0.56, 0.68, 0.06) },
    { matrix: boxMatrix(1.45, 2.04, 1.98, 0.56, 0.68, 0.06) },
    { matrix: boxMatrix(2.22, 2.10, -0.92, 0.06, 0.66, 0.62) },
    { matrix: boxMatrix(2.22, 2.10, 0.92, 0.06, 0.66, 0.62) },
    { matrix: boxMatrix(-2.22, 2.10, 0.0, 0.06, 0.68, 0.78) },
  ]);
  keepGroup.add(keepWindowsMesh);

  // Twin fluttering royal-blue entrance banners
  const banners = [];
  for (const bx of [-1.62, 1.62]) {
    const bPivot = new THREE.Group();
    bPivot.position.set(bx, 2.82, 2.06);
    const cloth = new THREE.Mesh(unitBoxGeo, keepBannerMat);
    cloth.position.set(0, -0.56, 0.02);
    cloth.scale.set(0.46, 1.12, 0.06);
    cloth.castShadow = allowCast;
    bPivot.add(cloth);
    keepGroup.add(bPivot);
    banners.push(bPivot);
  }

  // Soft rising chimney smoke puffs (1 InstancedMesh = 6 puffs × 20 tris = 120 tris!)
  const SMOKE_COUNT = 6;
  const smokeMesh = new THREE.InstancedMesh(smokePuffGeo, smokeMat, SMOKE_COUNT);
  smokeMesh.frustumCulled = false;
  smokeMesh.castShadow = false;
  smokeMesh.receiveShadow = false;
  smokeMesh.name = 'KeepChimneySmoke';
  keepGroup.add(smokeMesh);

  // --- Level 2 Upgrade Wing: Carved Battlements + 4 Turrets w/ Royal Blue Tiled Spires (1 DC!) ---
  const keepLv2Group = new THREE.Group();
  keepLv2Group.name = 'KeepLevel2Turrets';
  keepLv2Group.visible = false;
  keepGroup.add(keepLv2Group);

  const lv2Parts = [];
  const lv2Turrets = [
    [-2.48, -1.62, 4.5],
    [2.48, -1.62, 4.5],
    [-2.42, 1.52, 3.65],
    [2.42, 1.52, 3.65],
  ];
  for (let i = 0; i < lv2Turrets.length; i++) {
    const [tx, tz, h] = lv2Turrets[i];
    // Octagonal stone watch-turret shaft + carved plinth + golden battlement collar
    pushPart(lv2Parts, unitCyl8Geo, C_KEEP_PLINTH, tx, 0.42, tz, 0.84, 0.84, 0.84);
    pushPart(lv2Parts, unitCyl8Geo, C_KEEP_STONE, tx, h * 0.5, tz, 0.72, h, 0.72);
    pushPart(lv2Parts, unitCyl8Geo, C_KEEP_PLASTER, tx, h - 0.12, tz, 0.84, 0.34, 0.84);
    pushPart(lv2Parts, unitCyl8Geo, C_KEEP_GOLD, tx, h + 0.10, tz, 0.88, 0.14, 0.88);
    // Royal Blue Tiled Conical Spire (голубые черепичные шпили!)
    pushPart(lv2Parts, unitCone8Geo, C_KEEP_BLUE, tx, h + 0.96, tz, 0.98, 1.66, 0.98);
    pushPart(lv2Parts, unitCone8Geo, C_KEEP_BLUE_LIGHT, tx, h + 1.32, tz, 0.62, 0.95, 0.62);
    // Golden finial spire & fluttering blue pennant
    pushPart(lv2Parts, unitBoxGeo, C_KEEP_GOLD, tx, h + 1.98, tz, 0.09, 0.62, 0.09);
    pushPart(lv2Parts, unitBoxGeo, C_KEEP_BLUE_LIGHT, tx + 0.28, h + 2.12, tz, 0.52, 0.26, 0.05);
  }
  // Carved battlements along front & back eaves cornice
  for (let m = -1.6; m <= 1.61; m += 0.8) {
    pushPart(lv2Parts, unitBoxGeo, C_KEEP_STONE, m, 3.16, 2.26, 0.44, 0.32, 0.26);
    pushPart(lv2Parts, unitBoxGeo, C_KEEP_STONE, m, 3.16, -2.26, 0.44, 0.32, 0.26);
  }
  // Golden canopy crest accent
  pushPart(lv2Parts, unitBoxGeo, C_KEEP_GOLD, 0, 2.52, 2.94, 2.48, 0.12, 0.12);

  const keepLv2Geo = trackGeo(mergeColoredParts(lv2Parts));
  const keepLv2Mesh = new THREE.Mesh(keepLv2Geo, keepBodyMat);
  keepLv2Mesh.castShadow = allowCast;
  keepLv2Mesh.receiveShadow = allowRecv;
  keepLv2Group.add(keepLv2Mesh);

  // --- Level 3 Upgrade Spire: Carved Belfry + Gleaming Golden Imperial Dome & Spire (1 DC!) ---
  const keepLv3Group = new THREE.Group();
  keepLv3Group.name = 'KeepLevel3GoldenDome';
  keepLv3Group.visible = false;
  keepGroup.add(keepLv3Group);

  const domeGeo = trackGeo(new THREE.SphereGeometry(1.22, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58));
  const lv3Parts = [];
  // Octagonal carved stone belfry tower + golden merlon gallery
  pushPart(lv3Parts, unitCyl8Geo, C_KEEP_STONE, 0, 5.05, 0, 1.30, 1.95, 1.30);
  pushPart(lv3Parts, unitCyl8Geo, C_KEEP_BLUE, 0, 5.42, 0, 1.34, 0.38, 1.34);
  pushPart(lv3Parts, unitCyl8Geo, C_KEEP_GOLD, 0, 6.02, 0, 1.44, 0.22, 1.44);
  // Gleaming Golden Dome
  pushPart(lv3Parts, domeGeo, C_KEEP_GOLD, 0, 6.08, 0, 1, 1, 1);
  // Soaring Golden Royal Spire + Imperial Standard
  pushPart(lv3Parts, unitCone8Geo, C_KEEP_GOLD, 0, 7.68, 0, 0.30, 1.05, 0.30);
  pushPart(lv3Parts, unitBoxGeo, C_KEEP_GOLD, 0, 8.34, 0, 0.10, 0.55, 0.10);
  pushPart(lv3Parts, unitBoxGeo, C_KEEP_BLUE, 0.46, 8.34, 0, 0.86, 0.38, 0.06);
  pushPart(lv3Parts, unitBoxGeo, C_KEEP_GOLD, 0.46, 8.34, 0.03, 0.44, 0.12, 0.03);

  const keepLv3Geo = trackGeo(mergeColoredParts(lv3Parts));
  const keepLv3Mesh = new THREE.Mesh(keepLv3Geo, keepBodyMat);
  keepLv3Mesh.castShadow = allowCast;
  keepLv3Mesh.receiveShadow = allowRecv;
  keepLv3Group.add(keepLv3Mesh);

  // Add arena to scene
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  // =========================================================================
  // 8. ANIMATION STATE, CHIMNEY SMOKE, KEEP UPGRADES & HIT FLASH (ZERO-GC)
  // =========================================================================
  let keepLevel = 1;
  let elapsed = 0;
  let hitFlashTimer = 0;
  let isHitFlashing = false;
  let upgradePopTimer = 0;
  let lastObservedKeepLevel = state && Number.isFinite(state.keepLevel) ? state.keepLevel : 1;

  const FLASH_DURATION = 0.24;
  const POP_DURATION = 0.42;
  const HIT_RED = new THREE.Color(0xff2626);

  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpMat = new THREE.Matrix4();

  function updateChimneySmoke(t) {
    for (let i = 0; i < SMOKE_COUNT; i++) {
      // Staggered looping phase p in [0, 1)
      const p = (t * 0.26 + i / SMOKE_COUNT) % 1.0;
      const riseY = 5.45 + p * 2.85;
      const driftX = CHIMNEY_X + Math.sin(p * 4.2 + i) * 0.22 + p * 0.72;
      const driftZ = CHIMNEY_Z + Math.cos(p * 3.4 + i) * 0.18 - p * 0.48;
      // Grow softly from flue then taper smoothly to 0 so loop wrap is invisible!
      const envelope = Math.sin(p * Math.PI);
      const radius = 0.12 + envelope * 0.34 * (0.65 + p * 0.55);

      tmpPos.set(driftX, riseY, driftZ);
      tmpEuler.set(p * 2.1 + i, p * 1.7, i * 0.8);
      tmpQuat.setFromEuler(tmpEuler);
      tmpScale.set(radius, radius * 0.86, radius);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      smokeMesh.setMatrixAt(i, tmpMat);
    }
    smokeMesh.instanceMatrix.needsUpdate = true;
  }

  function setKeepLevel(lv = 1) {
    const clamped = Math.max(1, Math.min(3, Math.floor(Number(lv) || 1)));
    const leveledUp = clamped > keepLevel;
    keepLevel = clamped;
    lastObservedKeepLevel = clamped;

    keepLv2Group.visible = clamped >= 2;
    keepLv3Group.visible = clamped >= 3;

    if (leveledUp) {
      upgradePopTimer = POP_DURATION;
    } else {
      upgradePopTimer = 0;
      keepGroup.scale.set(1, 1, 1);
    }
  }

  function flashKeepHit() {
    hitFlashTimer = FLASH_DURATION;
    isHitFlashing = true;
  }

  function update(dt) {
    const safeDt = Math.min(Math.max(Number(dt) || 0, 0), 0.1);
    if (safeDt <= 0) return;

    elapsed += safeDt;

    // Auto-sync keepLevel if state.keepLevel advances externally
    if (state && Number.isFinite(state.keepLevel) && state.keepLevel !== lastObservedKeepLevel) {
      setKeepLevel(state.keepLevel);
    }

    // Gentle banner breeze + soft rising Keep chimney smoke puffs
    for (let i = 0; i < banners.length; i++) {
      banners[i].rotation.x = 0.06 + Math.sin(elapsed * 2.8 + i * 1.4) * 0.08;
    }
    updateChimneySmoke(elapsed);

    // Elastic spring pop-in on Keep upgrade
    if (upgradePopTimer > 0) {
      upgradePopTimer = Math.max(0, upgradePopTimer - safeDt);
      const p = 1.0 - upgradePopTimer / POP_DURATION;
      const overshoot = Math.sin(p * Math.PI * 2.5) * (1.0 - p) * 0.18;
      const sxz = 1.0 + overshoot;
      const sy = 1.0 - overshoot * 0.75 + Math.sin(p * Math.PI) * 0.10;
      keepGroup.scale.set(sxz, sy, sxz);
    } else if (keepGroup.scale.x !== 1 || keepGroup.scale.y !== 1) {
      keepGroup.scale.set(1, 1, 1);
    }

    // Red flash + damped horizontal recoil on Keep hit
    if (hitFlashTimer > 0) {
      hitFlashTimer = Math.max(0, hitFlashTimer - safeDt);
      const t = hitFlashTimer / FLASH_DURATION;
      const intensity = t * 0.78;
      for (let i = 0; i < keepFlashMats.length; i++) {
        keepFlashMats[i].emissive.copy(keepFlashBaseEmissive[i]).lerp(HIT_RED, t);
        keepFlashMats[i].emissiveIntensity = intensity;
      }
      const shakeAmp = t * 0.22;
      keepGroup.position.set(
        KEEP_X + Math.sin(elapsed * 78.0) * shakeAmp,
        PLATEAU_Y,
        KEEP_Z + Math.cos(elapsed * 64.0) * shakeAmp * 0.7
      );
      if (hitFlashTimer <= 0) {
        isHitFlashing = false;
        keepGroup.position.set(KEEP_X, PLATEAU_Y, KEEP_Z);
        for (let i = 0; i < keepFlashMats.length; i++) {
          keepFlashMats[i].emissive.copy(keepFlashBaseEmissive[i]);
          keepFlashMats[i].emissiveIntensity = 1.0;
        }
      }
    } else if (isHitFlashing) {
      isHitFlashing = false;
      keepGroup.position.set(KEEP_X, PLATEAU_Y, KEEP_Z);
      for (let i = 0; i < keepFlashMats.length; i++) {
        keepFlashMats[i].emissive.copy(keepFlashBaseEmissive[i]);
        keepFlashMats[i].emissiveIntensity = 1.0;
      }
    }
  }

  function reset() {
    elapsed = 0;
    hitFlashTimer = 0;
    isHitFlashing = false;
    upgradePopTimer = 0;
    keepGroup.position.set(KEEP_X, PLATEAU_Y, KEEP_Z);
    keepGroup.scale.set(1, 1, 1);
    for (let i = 0; i < keepFlashMats.length; i++) {
      keepFlashMats[i].emissive.copy(keepFlashBaseEmissive[i]);
      keepFlashMats[i].emissiveIntensity = 1.0;
    }
    const startLv = state && Number.isFinite(state.keepLevel) ? state.keepLevel : 1;
    keepLevel = 1;
    setKeepLevel(startLv);
    updateChimneySmoke(0);
  }

  function dispose() {
    if (scene && group.parent === scene) {
      scene.remove(group);
    }
    for (let i = 0; i < geometries.length; i++) geometries[i].dispose();
    for (let i = 0; i < materials.length; i++) materials[i].dispose();
    for (let i = 0; i < textures.length; i++) textures[i].dispose();
  }

  // Initialize starting Keep level & initial chimney smoke positions
  setKeepLevel(lastObservedKeepLevel);
  updateChimneySmoke(0);

  return {
    group,
    getGroundY,
    clampKingPos,
    setKeepLevel,
    flashKeepHit,
    update,
    reset,
    dispose,
  };
}
