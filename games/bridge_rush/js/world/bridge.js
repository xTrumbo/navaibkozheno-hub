import * as THREE from '../../vendor/three.module.min.js';

/**
 * Endless 3D Suspension Bridge World for Bridge Rush ("Мост из рекламы").
 *
 * Visual Craft & Grounded Contrast Edition:
 *  - Rich charcoal-slate asphalt deck (#2B313C / #343B48) with dark rubber tire
 *    tracks, tar expansion seams & crisp muted off-white markings (#B8C2D0) so
 *    soldiers, enemies, barrels, gates & bosses pop with zero eye-straining glare.
 *  - Industrial crimson-steel (#9E2432) & dark gunmetal (#2E3440) suspension
 *    towers with bolted gusset plates, I-beam flange ribs, cable clamps,
 *    parabolic cables & overhead X-trusses (5 seamless 48m bays, zero pop-in).
 *  - Deep dark-navy coastal ocean (#0C355C / #134878) with restrained wave
 *    ripples (NormalBlending + matte coastal roughness = zero white glare!).
 *  - Restrained forward speed-boost chevrons (opacity 0.22–0.32), 60 sleek
 *    racing guardrail/cable light-streaks, and controlled pulsing #C6FF2E
 *    acid-lime / cyan overdrive trim (emissiveIntensity <= 0.42) in Drive/Frenzy.
 *  - <= 20 draw calls total, zero per-frame allocations, locked 60fps mobile.
 */

const DECK_WIDTH = 10.0;
const DECK_LENGTH = 204.0;
const DECK_CENTER_Z = -68.0; // Covers z in [-170, +34] (past fog & well behind max camera z)
const ROAD_TILE_LEN = 12.0;
const CURB_TILE_LEN = 6.0;
const CHEVRON_TILE_LEN = 10.0;
const TRIM_TILE_LEN = 16.0;

const BAY_LEN = 48.0;
const BAY_COUNT = 5; // Base tower Zs: -192, -144, -96, -48, 0 -> wraps [-192..+96], 0 pop-in
const BAY_START_Z = -192.0;
const POST_STEP = 6.0;
const OCEAN_Y = -5.5;
const DEFAULT_SPEED = 20.5;

const ISLAND_SPAN_Z = 230.0;
const ISLAND_START_Z = -170.0;
const CLOUD_SPAN_Z = 210.0;
const CLOUD_START_Z = -165.0;

const STREAK_START_Z = -156.0;
const STREAK_SPAN_Z = 188.0; // Covers [-156..+32]

const BEAT_HZ = 146 / 60; // Synced to 146 BPM adrenaline soundtrack
const COLOR_LIME = new THREE.Color(0xb4eb26); // Controlled acid-lime (never clips white)
const COLOR_CYAN = new THREE.Color(0x1ac4dc); // Controlled electric cyan
const COLOR_LIME_SOFT = new THREE.Color(0xc6ff2e);
const COLOR_FRENZY_AMBER = new THREE.Color(0xe69524);
const UP_VEC = new THREE.Vector3(0, 1, 0);

const THEMES = {
  1: {
    id: 1,
    key: 'sunny',
    // Standalone fallback fog/bg aligned with grounded scene.js Day palette
    fogColor: 0x4f84b0,
    bgColor: 0x2f689e,
    steelPrimary: 0x9e2432, // Grounded industrial crimson-steel towers
    steelSecondary: 0x2e3440, // Dark machined gunmetal trusses, collars & bolts
    railColor: 0x465061, // Brushed industrial gunmetal guardrails
    cableColor: 0x5c687a, // Weathered galvanized suspension cables
    deckSlabColor: 0x282f3c,
    concretePierColor: 0x545f72, // Tuned for MeshLambertMaterial (no PMREM IBL)
    oceanColor: 0x134a78, // Rich dark-navy coastal sea (#0C355C..#134878)
    oceanEmissive: 0x06203a,
    oceanEmissiveIntensity: 0.28,
    shimmerColor: 0x6ea6cc,
    shimmerOpacity: 0.16,
    foamColor: 0x9cbdd4,
    foamOpacity: 0.34,
    cloudColor: 0xb6c8dc, // Grounded coastal clouds (no blinding pure white)
    cloudEmissive: 0x334d6c,
    cloudEmissiveIntensity: 0.16,
    islandColors: [0x1f5250, 0x266060, 0x2f6a74, 0x3b7388],
    islandEmissive: 0x091a21,
    islandEmissiveIntensity: 0.14,
    lightPalette: [0xdcc288, 0xc9964e, 0xc93b44], // Warm grounded streetlamps & crimson beacons
    streakPalette: [0x92d4e8, 0x3ab8d4, 0xd4b26a],
    chevronColor: 0x5ec6db,
    chevronBaseOpacity: 0.22,
    lightPulseAmp: 0.04,
    sunPos: [30, 29, -138],
    sunScale: 28,
    sunOpacity: 0.58,
    starsVisible: false,
    road: {
      base: '#2e3440', // Charcoal-slate asphalt (#2B313C / #343B48)
      slabAlt: '#333a47',
      grainDark: 'rgba(14, 18, 24, 0.30)',
      grainLight: 'rgba(116, 130, 148, 0.11)',
      tireTrack: 'rgba(12, 15, 20, 0.44)',
      seam: 'rgba(10, 13, 18, 0.58)',
      seamLip: 'rgba(130, 144, 164, 0.09)',
      edgeShadow: 'rgba(8, 11, 16, 0.48)',
      shoulderLeft: '#9aa6b8',
      shoulderRight: '#9aa6b8',
      centerDash: '#b8c2d0', // Muted off-white dashed divider
      centerGlow: null,
      chevronLeft: 'rgba(164, 182, 204, 0.16)',
      chevronRight: 'rgba(164, 182, 204, 0.16)',
      chevronRim: 'rgba(42, 164, 194, 0.14)',
    },
    curb: {
      a: '#b8c2cf',
      b: '#9e2432',
      c: '#9e2432',
      shade: 'rgba(10, 14, 22, 0.34)',
      glow: false,
      baseEmissive: 0.0,
    },
  },
  2: {
    id: 2,
    key: 'sunset',
    fogColor: 0x82564e,
    bgColor: 0x4b344d,
    steelPrimary: 0x802b2a, // Weathered dusk rust-crimson
    steelSecondary: 0x2c2833, // Dark iron-slate trusses & collars
    railColor: 0x473f4a,
    cableColor: 0x665c63,
    deckSlabColor: 0x29242f,
    concretePierColor: 0x524956,
    oceanColor: 0x133559, // Deep dusky coastal navy
    oceanEmissive: 0x1e1324,
    oceanEmissiveIntensity: 0.30,
    shimmerColor: 0xb88b6e,
    shimmerOpacity: 0.18,
    foamColor: 0xa68c80,
    foamOpacity: 0.28,
    cloudColor: 0xa67c6c,
    cloudEmissive: 0x522b38,
    cloudEmissiveIntensity: 0.20,
    islandColors: [0x2e233e, 0x3d2c49, 0x4e3550, 0x614058],
    islandEmissive: 0x17101e,
    islandEmissiveIntensity: 0.16,
    lightPalette: [0xd9a85b, 0xcc7b39, 0xc7403a],
    streakPalette: [0xd6ab6b, 0xc97b42, 0x9cb3c9],
    chevronColor: 0xcf9b53,
    chevronBaseOpacity: 0.22,
    lightPulseAmp: 0.06,
    sunPos: [20, 15.5, -138],
    sunScale: 36,
    sunOpacity: 0.72,
    starsVisible: false,
    road: {
      base: '#2d2a33',
      slabAlt: '#332f3a',
      grainDark: 'rgba(15, 12, 20, 0.30)',
      grainLight: 'rgba(152, 132, 120, 0.10)',
      tireTrack: 'rgba(12, 10, 16, 0.44)',
      seam: 'rgba(12, 9, 16, 0.58)',
      seamLip: 'rgba(160, 136, 120, 0.08)',
      edgeShadow: 'rgba(10, 7, 14, 0.48)',
      shoulderLeft: '#b3a392',
      shoulderRight: '#b3a392',
      centerDash: '#c7b497',
      centerGlow: null,
      chevronLeft: 'rgba(204, 164, 114, 0.16)',
      chevronRight: 'rgba(204, 164, 114, 0.16)',
      chevronRim: 'rgba(196, 128, 62, 0.14)',
    },
    curb: {
      a: '#bfae9b',
      b: '#b35728',
      c: '#993c28',
      shade: 'rgba(18, 10, 16, 0.34)',
      glow: false,
      baseEmissive: 0.0,
    },
  },
  3: {
    id: 3,
    key: 'cyber',
    fogColor: 0x0c1124,
    bgColor: 0x070914,
    steelPrimary: 0x1b1f2e, // Stealth obsidian cyber-steel
    steelSecondary: 0x2b3246, // Machined dark gunmetal
    railColor: 0x262d40,
    cableColor: 0x3f4a69,
    deckSlabColor: 0x141828,
    concretePierColor: 0x22273d,
    oceanColor: 0x0a2040, // Deep nocturnal navy
    oceanEmissive: 0x0a0d26,
    oceanEmissiveIntensity: 0.34,
    shimmerColor: 0x1e8ca6,
    shimmerOpacity: 0.18,
    foamColor: 0x2c6f8c,
    foamOpacity: 0.24,
    cloudColor: 0x222744,
    cloudEmissive: 0x241542,
    cloudEmissiveIntensity: 0.28,
    islandColors: [0x10162e, 0x171e3d, 0x1f264c, 0x29305c],
    islandEmissive: 0x080b1c,
    islandEmissiveIntensity: 0.20,
    lightPalette: [0x1dc4dc, 0xc73c92, 0xd48e2a],
    streakPalette: [0x1ec8de, 0xc93e94, 0xa8de24],
    chevronColor: 0x1dbcd4,
    chevronBaseOpacity: 0.24,
    lightPulseAmp: 0.08,
    sunPos: [0, 17.5, -138],
    sunScale: 40,
    sunOpacity: 0.80,
    starsVisible: true,
    road: {
      base: '#1c202e',
      slabAlt: '#212636',
      grainDark: 'rgba(6, 8, 15, 0.34)',
      grainLight: 'rgba(92, 108, 148, 0.10)',
      tireTrack: 'rgba(6, 8, 14, 0.48)',
      seam: 'rgba(28, 184, 208, 0.16)',
      seamLip: 'rgba(104, 130, 178, 0.07)',
      edgeShadow: 'rgba(5, 6, 12, 0.54)',
      shoulderLeft: '#18b2c9',
      shoulderRight: '#c23a8c',
      centerDash: '#aebfd1',
      centerGlow: 'rgba(28, 196, 220, 0.25)',
      chevronLeft: 'rgba(28, 188, 212, 0.18)',
      chevronRight: 'rgba(196, 58, 140, 0.18)',
      chevronRim: 'rgba(164, 204, 220, 0.12)',
    },
    curb: {
      a: '#141826',
      b: '#18afc7',
      c: '#b83784',
      shade: 'rgba(6, 7, 14, 0.38)',
      glow: true,
      baseEmissive: 0.26,
    },
  },
};

function isMobilePerf() {
  return Boolean(
    typeof window !== 'undefined' &&
    window.__BR_PERF__ &&
    window.__BR_PERF__.isMobile
  );
}

function resolveThemeId(levelOrKey) {
  if (typeof levelOrKey === 'string') {
    const lower = levelOrKey.toLowerCase();
    if (lower === 'sunset' || lower === '2') return 2;
    if (lower === 'cyber' || lower === 'neon' || lower === '3') return 3;
    return 1;
  }
  const n = Math.floor(Number(levelOrKey) || 1);
  if (n <= 1) return 1;
  if (n === 2) return 2;
  return 3;
}

/** Deterministic fast PRNG so textures & world placement are 100% consistent. */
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
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/** Cross-browser rounded rect helper (safe on older iOS Telegram WebViews). */
function fillRoundedRect(ctx, x, y, w, h, r) {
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
  ctx.fill();
}

/** Draws a sleek forward-pointing speed chevron (^ pointing toward -Z / canvas top). */
function drawForwardChevron(ctx, cx, cy, halfW, height, thickness) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - height * 0.5);
  ctx.lineTo(cx + halfW, cy + height * 0.5);
  ctx.lineTo(cx + halfW, cy + height * 0.5 + thickness);
  ctx.lineTo(cx, cy - height * 0.5 + thickness);
  ctx.lineTo(cx - halfW, cy + height * 0.5 + thickness);
  ctx.lineTo(cx - halfW, cy + height * 0.5);
  ctx.closePath();
  ctx.fill();
}

/** Grounded realistic charcoal-slate highway asphalt texture with tire ruts, seams & chevrons. */
function createRoadTexture(theme) {
  const W = 512;
  const H = 1024;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const cfg = theme.road;
  const rng = mulberry32(101 + theme.id * 97);

  // Base weathered charcoal-slate asphalt slabs (2 distinct slabs per 12m tile)
  ctx.fillStyle = cfg.base;
  ctx.fillRect(0, 0, W, H / 2);
  ctx.fillStyle = cfg.slabAlt;
  ctx.fillRect(0, H / 2, W, H / 2);

  // Fine mineral aggregate texture
  for (let i = 0; i < 4800; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const sz = 1 + rng() * 2.2;
    ctx.fillStyle = rng() > 0.45 ? cfg.grainDark : cfg.grainLight;
    ctx.fillRect(x, y, sz, sz * (1 + rng() * 1.4));
  }

  // Realistic double rubber tire-wear ruts centered on both lanes (x = ±2.4 -> u = 0.26, 0.74)
  const drawLaneTireTracks = (cx) => {
    const offsets = [-30, 30];
    for (let k = 0; k < offsets.length; k++) {
      const tx = cx + offsets[k];
      const halfW = 28;
      const grad = ctx.createLinearGradient(tx - halfW, 0, tx + halfW, 0);
      grad.addColorStop(0.0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.35, cfg.tireTrack);
      grad.addColorStop(0.65, cfg.tireTrack);
      grad.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(tx - halfW, 0, halfW * 2, H);
    }
  };
  drawLaneTireTracks(W * 0.26);
  drawLaneTireTracks(W * 0.74);

  // Subtle painted asphalt chevrons on both lanes (grounded highway markings)
  const laneSpecs = [
    { cx: W * 0.26, fill: cfg.chevronLeft },
    { cx: W * 0.74, fill: cfg.chevronRight },
  ];
  const chevronRows = [256, 768];
  for (let r = 0; r < chevronRows.length; r++) {
    const rowY = chevronRows[r];
    for (let l = 0; l < laneSpecs.length; l++) {
      const { cx, fill } = laneSpecs[l];
      ctx.fillStyle = cfg.chevronRim;
      drawForwardChevron(ctx, cx, rowY - 24, 48, 38, 12);
      ctx.fillStyle = fill;
      drawForwardChevron(ctx, cx, rowY - 20, 44, 34, 10);
      drawForwardChevron(ctx, cx, rowY + 24, 36, 28, 8);
    }
  }

  // Deep curb ambient occlusion shadows on road edges
  const leftAO = ctx.createLinearGradient(0, 0, 34, 0);
  leftAO.addColorStop(0, cfg.edgeShadow);
  leftAO.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = leftAO;
  ctx.fillRect(0, 0, 34, H);

  const rightAO = ctx.createLinearGradient(W, 0, W - 34, 0);
  rightAO.addColorStop(0, cfg.edgeShadow);
  rightAO.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightAO;
  ctx.fillRect(W - 34, 0, 34, H);

  // Weathered transverse tar expansion joints (seamless at y=0 and y=H/2)
  ctx.fillStyle = cfg.seam;
  ctx.fillRect(0, 0, W, 6);
  ctx.fillRect(0, H / 2 - 3, W, 6);
  ctx.fillStyle = cfg.seamLip;
  ctx.fillRect(0, 6, W, 2);
  ctx.fillRect(0, H / 2 + 3, W, 2);

  // Longitudinal dark asphalt center tar seam
  ctx.fillStyle = 'rgba(8, 10, 14, 0.42)';
  ctx.fillRect(W * 0.5 - 2, 0, 4, H);

  // Crisp muted outer shoulder lines
  const shoulderW = 9;
  const drawShoulder = (x, color) => {
    if (theme.id === 3) {
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 7;
      ctx.fillStyle = color;
      ctx.fillRect(x, 0, shoulderW, H);
      ctx.restore();
    } else {
      ctx.fillStyle = color;
      ctx.fillRect(x, 0, shoulderW, H);
    }
  };
  drawShoulder(26, cfg.shoulderLeft);
  drawShoulder(W - 26 - shoulderW, cfg.shoulderRight);

  // Crisp muted off-white dashed center lane divider (#B8C2D0, never blinding white)
  const dashW = 14;
  const dashH = 264;
  const dashPositions = [112, 112 + H / 2];
  for (let i = 0; i < dashPositions.length; i++) {
    const dy = dashPositions[i];
    ctx.save();
    if (cfg.centerGlow) {
      ctx.shadowColor = cfg.centerGlow;
      ctx.shadowBlur = 8;
    }
    if (theme.id === 3) {
      const dashGrad = ctx.createLinearGradient(0, dy, 0, dy + dashH);
      dashGrad.addColorStop(0, '#1ab4cc');
      dashGrad.addColorStop(0.5, '#b8c8db');
      dashGrad.addColorStop(1, '#bd3a89');
      ctx.fillStyle = dashGrad;
    } else {
      ctx.fillStyle = cfg.centerDash;
    }
    fillRoundedRect(ctx, W * 0.5 - dashW * 0.5, dy, dashW, dashH, 5);
    ctx.restore();
  }

  // Subtle dark rubber brake/scuff streaks for realistic highway character
  ctx.fillStyle = 'rgba(8, 10, 14, 0.24)';
  for (let i = 0; i < 18; i++) {
    const sx = (rng() > 0.5 ? W * 0.26 : W * 0.74) + (rng() - 0.5) * 76;
    const sy = rng() * H;
    ctx.fillRect(sx, sy, 2.5 + rng() * 3.5, 22 + rng() * 68);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, DECK_LENGTH / ROAD_TILE_LEN);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Crisp transparent RGBA forward speed-boost chevron overlay texture (512x512).
 * Uses clean alpha transparency + NormalBlending so distant chevrons fade smoothly
 * into horizon fog with ZERO white/cyan fog double-addition glare!
 */
function createChevronOverlayTexture() {
  const W = 512;
  const H = 512;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, W, H);

  // Crisp double forward chevrons in both asphalt lanes (u = 0.26, 0.74)
  const lanes = [W * 0.26, W * 0.74];
  for (let l = 0; l < lanes.length; l++) {
    const cx = lanes[l];

    // Lead chevron (sharp, legible, zero foggy white halo)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    drawForwardChevron(ctx, cx, H * 0.36, 52, 42, 11);

    // Trailing kinetic echo chevron
    ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
    drawForwardChevron(ctx, cx, H * 0.55, 42, 34, 9);
  }

  // Thin crisp shoulder energy dashes along outer lane lines
  const drawEdgeDash = (xCenter) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.62)');
    g.addColorStop(0.46, 'rgba(255,255,255,0.08)');
    g.addColorStop(0.78, 'rgba(255,255,255,0.52)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(xCenter - 3, 0, 6, H);
  };
  drawEdgeDash(30);
  drawEdgeDash(W - 30);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, DECK_LENGTH / CHEVRON_TILE_LEN);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Scrolling alpha-blended pulse texture for Drive Overdrive bridge trim rails. */
function createOverdriveTrimTexture() {
  const W = 64;
  const H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, W, H);

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.00, 'rgba(255,255,255,0.18)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.36, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.50, 'rgba(255,255,255,0.16)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.90)');
  g.addColorStop(0.86, 'rgba(255,255,255,0.28)');
  g.addColorStop(1.00, 'rgba(255,255,255,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, DECK_LENGTH / TRIM_TILE_LEN);
  tex.needsUpdate = true;
  return tex;
}

/** Crisp grounded industrial hazard-striped curb texture (seamless along V). */
function createCurbTexture(theme) {
  const W = 128;
  const H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const c = theme.curb;

  const bands = [c.a, c.b, c.a, c.c];
  const bandH = H / bands.length;
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, i * bandH, W, bandH + 1);

    // Concrete block joint seam
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(0, i * bandH, W, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, i * bandH + 3, W, 2);
  }

  // Subtle grime & 3D edge bevel shading across U
  const bevel = ctx.createLinearGradient(0, 0, W, 0);
  bevel.addColorStop(0, c.shade);
  bevel.addColorStop(0.25, 'rgba(255,255,255,0.06)');
  bevel.addColorStop(0.75, 'rgba(0,0,0,0.04)');
  bevel.addColorStop(1, c.shade);
  ctx.fillStyle = bevel;
  ctx.fillRect(0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, DECK_LENGTH / CURB_TILE_LEN);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Seamless periodic deep coastal ocean albedo texture (restrained highlights, zero white glare). */
function createOceanAlbedoTexture() {
  const S = 256;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const tau = Math.PI * 2;

  for (let y = 0; y < S; y++) {
    const v = (y / S) * tau;
    for (let x = 0; x < S; x++) {
      const u = (x / S) * tau;

      const w1 = Math.sin(u * 2 + v * 1) * 0.5 + 0.5;
      const w2 = Math.sin(u * 3 - v * 2 + 1.3) * 0.5 + 0.5;
      const w3 = Math.cos(u * 5 + v * 4 + Math.sin(u * 2 - v * 2) * 0.9) * 0.5 + 0.5;
      const wave = w1 * 0.38 + w2 * 0.34 + w3 * 0.28;
      const crest = Math.pow(wave, 2.2);

      // Rich deep coastal tonal modulation (stays well below blown-out white)
      const r = Math.min(255, Math.round(118 + crest * 54));
      const g = Math.min(255, Math.round(166 + crest * 46));
      const b = Math.min(255, Math.round(206 + crest * 34));

      const idx = (y * S + x) * 4;
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = b;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 16);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Seamless periodic analytical ocean normal map for gentle coastal swells. */
function createOceanNormalTexture() {
  const S = 256;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const tau = Math.PI * 2;
  const amp = 0.18;

  for (let y = 0; y < S; y++) {
    const v = (y / S) * tau;
    for (let x = 0; x < S; x++) {
      const u = (x / S) * tau;

      let dhdu = 0;
      let dhdv = 0;

      const c1 = Math.cos(2 * u + v) * 0.45;
      dhdu += c1 * 2;
      dhdv += c1 * 1;

      const c2 = Math.cos(3 * u - 2 * v + 1.1) * 0.35;
      dhdu += c2 * 3;
      dhdv += c2 * -2;

      const c3 = Math.cos(-4 * u + 3 * v + 2.4) * 0.22;
      dhdu += c3 * -4;
      dhdv += c3 * 3;

      const c4 = Math.cos(6 * u + 5 * v) * 0.10;
      dhdu += c4 * 6;
      dhdv += c4 * 5;

      const nx = -dhdu * amp;
      const ny = -dhdv * amp;
      const nz = 1.0;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);

      const idx = (y * S + x) * 4;
      d[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 16);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Seamless subtle wave-crest ripple overlay texture (NormalBlending, zero white blowout). */
function createWaterShimmerTexture() {
  const S = 256;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(4242);

  ctx.clearRect(0, 0, S, S);

  for (let i = 0; i < 34; i++) {
    const cx = rng() * S;
    const cy = rng() * S;
    const len = 18 + rng() * 34;
    const thick = 1.8 + rng() * 2.6;
    const alpha = 0.22 + rng() * 0.34;

    for (let ox = -S; ox <= S; ox += S) {
      for (let oy = -S; oy <= S; oy += S) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < -len || px > S + len || py < -20 || py > S + 20) continue;

        const grad = ctx.createLinearGradient(px - len * 0.5, py, px + len * 0.5, py);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, `rgba(255,255,255,${alpha.toFixed(2)})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');

        ctx.strokeStyle = grad;
        ctx.lineWidth = thick;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px - len * 0.5, py);
        ctx.quadraticCurveTo(px, py - 4.0, px + len * 0.5, py);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 12);
  tex.needsUpdate = true;
  return tex;
}

/** Frothy organic foam collar ring texture for piers and coastal edges. */
function createFoamRingTexture() {
  const S = 128;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext('2d');
  const cx = S * 0.5;
  const cy = S * 0.5;

  ctx.clearRect(0, 0, S, S);

  const grad = ctx.createRadialGradient(cx, cy, S * 0.16, cx, cy, S * 0.49);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.52, 'rgba(255,255,255,0.48)');
  grad.addColorStop(0.76, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  const rng = mulberry32(777);
  for (let i = 0; i < 22; i++) {
    const ang = (i / 22) * Math.PI * 2 + rng() * 0.18;
    const dist = S * (0.29 + rng() * 0.11);
    const r = 3.5 + rng() * 5.5;
    ctx.fillStyle = `rgba(255,255,255,${(0.28 + rng() * 0.32).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Atmospheric horizon sun / synthwave cyber orb texture per theme (non-glaring). */
function createSunTexture(themeId) {
  const S = 256;
  const canvas = makeCanvas(S, S);
  const ctx = canvas.getContext('2d');
  const cx = S * 0.5;
  const cy = S * 0.5;
  ctx.clearRect(0, 0, S, S);

  if (themeId === 1) {
    const halo = ctx.createRadialGradient(cx, cy, 8, cx, cy, S * 0.46);
    halo.addColorStop(0.0, 'rgba(255, 244, 214, 0.92)');
    halo.addColorStop(0.24, 'rgba(255, 230, 178, 0.65)');
    halo.addColorStop(0.50, 'rgba(235, 210, 155, 0.22)');
    halo.addColorStop(1.0, 'rgba(235, 210, 155, 0.0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, S, S);
  } else if (themeId === 2) {
    const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, S * 0.48);
    halo.addColorStop(0.0, 'rgba(255, 224, 168, 0.95)');
    halo.addColorStop(0.32, 'rgba(235, 148, 68, 0.78)');
    halo.addColorStop(0.56, 'rgba(196, 86, 62, 0.32)');
    halo.addColorStop(1.0, 'rgba(196, 72, 68, 0.0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, S, S);
  } else {
    const halo = ctx.createRadialGradient(cx, cy, 18, cx, cy, S * 0.48);
    halo.addColorStop(0.0, 'rgba(204, 58, 148, 0.52)');
    halo.addColorStop(0.55, 'rgba(26, 178, 204, 0.18)');
    halo.addColorStop(1.0, 'rgba(7, 9, 20, 0.0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, S, S);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, S * 0.29, 0, Math.PI * 2);
    ctx.clip();

    const orbGrad = ctx.createLinearGradient(0, cy - S * 0.29, 0, cy + S * 0.29);
    orbGrad.addColorStop(0.0, '#E09226');
    orbGrad.addColorStop(0.45, '#CF3A94');
    orbGrad.addColorStop(1.0, '#1BB8D4');
    ctx.fillStyle = orbGrad;
    ctx.fillRect(0, 0, S, S);

    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 6; i++) {
      const sy = cy + 6 + i * 12;
      const sh = 2 + i * 1.1;
      ctx.fillRect(0, sy, S, sh);
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Subtle nocturnal starfield canopy texture for Level 3+ Cyber Night. */
function createStarfieldTexture() {
  const W = 512;
  const H = 256;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const rng = mulberry32(9001);
  for (let i = 0; i < 150; i++) {
    const sx = rng() * W;
    const sy = rng() * (H * 0.45);
    const r = 0.7 + rng() * 1.3;
    const alpha = 0.35 + rng() * 0.55;
    ctx.fillStyle = i % 6 === 0
      ? `rgba(30, 198, 224, ${alpha.toFixed(2)})`
      : i % 9 === 0
        ? `rgba(208, 66, 152, ${alpha.toFixed(2)})`
        : `rgba(218, 226, 240, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Remaps BoxGeometry UVs so both top (+Y) and side (±X) faces align seamlessly
 * along world Z and scroll in exact pixel lockstep with the road texture.
 */
function createSeamlessLongBoxGeometry(width, height, length) {
  const geo = new THREE.BoxGeometry(width, height, length);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const halfLen = length * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const ny = Math.abs(norm.getY(i));

    const v = (halfLen - pz) / length;
    const u = ny > 0.5
      ? (px / width) + 0.5
      : (py / height) + 0.5;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Helper to compose an InstancedMesh from a list of { matrix, color? } descriptors. */
function buildInstancedMesh(geometry, material, items, options = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
  mesh.frustumCulled = false;
  mesh.castShadow = Boolean(options.castShadow);
  mesh.receiveShadow = Boolean(options.receiveShadow);

  const tmpColor = new THREE.Color();
  for (let i = 0; i < items.length; i++) {
    mesh.setMatrixAt(i, items[i].matrix);
    if (items[i].color !== undefined) {
      tmpColor.setHex(items[i].color);
      mesh.setColorAt(i, tmpColor);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

/** Creates a box transform Matrix4. */
function boxMatrix(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const pos = new THREE.Vector3(x, y, z);
  const euler = new THREE.Euler(rx, ry, rz);
  const quat = new THREE.Quaternion().setFromEuler(euler);
  const scale = new THREE.Vector3(sx, sy, sz);
  return new THREE.Matrix4().compose(pos, quat, scale);
}

/** Creates a unit-cylinder transform Matrix4 connecting 3D points (ax,ay,az) -> (bx,by,bz). */
function segmentMatrix(ax, ay, az, bx, by, bz, radius) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const quat = new THREE.Quaternion();
  if (len > 1e-5) {
    dir.divideScalar(len);
    if (dir.y < -0.9999) {
      quat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    } else {
      quat.setFromUnitVectors(UP_VEC, dir);
    }
  }
  const scale = new THREE.Vector3(radius, Math.max(len, 0.001), radius);
  return new THREE.Matrix4().compose(mid, quat, scale);
}

export function createBridge({ scene, state } = {}) {
  const isMobile = isMobilePerf();
  const allowShadows = !isMobile;
  const texAniso = isMobile ? 2 : 4;

  const group = new THREE.Group();
  group.name = 'BridgeWorld';

  // --- Track disposables cleanly ---
  const geometries = [];
  const materials = [];
  const textures = [];

  const trackGeo = (g) => { geometries.push(g); return g; };
  const trackMat = (m) => { materials.push(m); return m; };
  const trackTex = (t) => {
    if (t && t.anisotropy > texAniso) t.anisotropy = texAniso;
    textures.push(t);
    return t;
  };

  // --- Shared primitive geometries (leaner facets on mobile) ---
  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitCylGeo = trackGeo(new THREE.CylinderGeometry(1, 1, 1, isMobile ? 4 : 6, 1, true));
  const unitSphereGeo = trackGeo(new THREE.IcosahedronGeometry(1, isMobile ? 0 : 1));
  const unitConeGeo = trackGeo(new THREE.ConeGeometry(1, 1, isMobile ? 6 : 7));

  // --- Theme-cached procedural textures ---
  const roadTextures = {
    1: trackTex(createRoadTexture(THEMES[1])),
    2: trackTex(createRoadTexture(THEMES[2])),
    3: trackTex(createRoadTexture(THEMES[3])),
  };
  const curbTextures = {
    1: trackTex(createCurbTexture(THEMES[1])),
    2: trackTex(createCurbTexture(THEMES[2])),
    3: trackTex(createCurbTexture(THEMES[3])),
  };
  const sunTextures = {
    1: trackTex(createSunTexture(1)),
    2: trackTex(createSunTexture(2)),
    3: trackTex(createSunTexture(3)),
  };

  const chevronOverlayTex = trackTex(createChevronOverlayTexture());
  const overdriveTrimTex = trackTex(createOverdriveTrimTexture());
  const oceanAlbedoTex = trackTex(createOceanAlbedoTexture());
  const oceanNormalTex = isMobile ? null : trackTex(createOceanNormalTexture());
  const waterShimmerTex = trackTex(createWaterShimmerTexture());
  const foamRingTex = trackTex(createFoamRingTexture());
  const starfieldTex = trackTex(createStarfieldTexture());

  // =========================================================================
  // 1. CONTINUOUS BRIDGE DECK, SPEED CHEVRONS, CURBS & GUARDRAIL BEAMS
  // =========================================================================
  const roadGeo = trackGeo(new THREE.PlaneGeometry(DECK_WIDTH, DECK_LENGTH));
  const roadMat = trackMat(new THREE.MeshStandardMaterial({
    map: roadTextures[1],
    roughness: 0.88,
    metalness: 0.04,
  }));
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0.0, DECK_CENTER_Z);
  roadMesh.receiveShadow = allowShadows;
  roadMesh.name = 'BridgeRoadDeck';
  group.add(roadMesh);

  // Restrained NormalBlending speed-boost chevrons (opacity 0.22..0.32, zero horizon fog glare!)
  const chevronOverlayMat = trackMat(new THREE.MeshBasicMaterial({
    map: chevronOverlayTex,
    color: THEMES[1].chevronColor,
    transparent: true,
    opacity: THEMES[1].chevronBaseOpacity,
    depthWrite: false,
    toneMapped: true,
  }));
  const chevronOverlayMesh = new THREE.Mesh(roadGeo, chevronOverlayMat);
  chevronOverlayMesh.rotation.x = -Math.PI / 2;
  chevronOverlayMesh.position.set(0, 0.015, DECK_CENTER_Z);
  chevronOverlayMesh.renderOrder = 1;
  chevronOverlayMesh.name = 'SpeedBoostChevrons';
  group.add(chevronOverlayMesh);

  // Solid dark concrete deck slab underneath road (lightweight Lambert)
  const slabGeo = trackGeo(new THREE.BoxGeometry(11.6, 1.14, DECK_LENGTH));
  const slabMat = trackMat(new THREE.MeshLambertMaterial({
    color: THEMES[1].deckSlabColor,
  }));
  const slabMesh = new THREE.Mesh(slabGeo, slabMat);
  slabMesh.position.set(0, -0.59, DECK_CENTER_Z);
  slabMesh.receiveShadow = allowShadows;
  group.add(slabMesh);

  // Left & Right Grounded Striped Curbs flush along x = ±5.21 (playable road stays open [-5, +5])
  const curbGeo = trackGeo(createSeamlessLongBoxGeometry(0.42, 0.30, DECK_LENGTH));
  const curbMat = trackMat(new THREE.MeshStandardMaterial({
    map: curbTextures[1],
    roughness: 0.68,
    metalness: 0.08,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0,
  }));
  const curbMesh = buildInstancedMesh(curbGeo, curbMat, [
    { matrix: boxMatrix(-5.21, 0.14, DECK_CENTER_Z, 1, 1, 1) },
    { matrix: boxMatrix(5.21, 0.14, DECK_CENTER_Z, 1, 1, 1) },
  ], { receiveShadow: allowShadows });
  group.add(curbMesh);

  // Continuous horizontal steel guardrails + outer fascia I-beam girders (1 draw call)
  const railMat = trackMat(new THREE.MeshStandardMaterial({
    color: THEMES[1].railColor,
    roughness: 0.46,
    metalness: 0.52,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0,
  }));
  const continuousRailItems = [];
  for (const side of [-1, 1]) {
    continuousRailItems.push({ matrix: boxMatrix(side * 5.52, 1.08, DECK_CENTER_Z, 0.13, 0.14, DECK_LENGTH) });
    continuousRailItems.push({ matrix: boxMatrix(side * 5.52, 0.62, DECK_CENTER_Z, 0.11, 0.11, DECK_LENGTH) });
    continuousRailItems.push({ matrix: boxMatrix(side * 5.88, -0.35, DECK_CENTER_Z, 0.24, 0.54, DECK_LENGTH) });
  }
  const continuousRailsMesh = buildInstancedMesh(unitBoxGeo, railMat, continuousRailItems, { receiveShadow: allowShadows });
  group.add(continuousRailsMesh);

  // Controlled Pulsing Acid-Lime / Cyan Overdrive Trim Rails (NormalBlending, max opacity 0.42)
  const overdriveTrimGeo = trackGeo(createSeamlessLongBoxGeometry(0.11, 0.075, DECK_LENGTH));
  const overdriveTrimMat = trackMat(new THREE.MeshBasicMaterial({
    map: overdriveTrimTex,
    color: 0xb4eb26,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    toneMapped: true,
  }));
  const overdriveTrimMesh = buildInstancedMesh(overdriveTrimGeo, overdriveTrimMat, [
    { matrix: boxMatrix(-5.03, 0.305, DECK_CENTER_Z, 1, 1, 1) },
    { matrix: boxMatrix(5.03, 0.305, DECK_CENTER_Z, 1, 1, 1) },
    { matrix: boxMatrix(-5.52, 1.18, DECK_CENTER_Z, 1.05, 1.0, 1) },
    { matrix: boxMatrix(5.52, 1.18, DECK_CENTER_Z, 1.05, 1.0, 1) },
  ]);
  overdriveTrimMesh.visible = false;
  overdriveTrimMesh.name = 'OverdriveBridgeTrim';
  group.add(overdriveTrimMesh);

  // =========================================================================
  // 2. SEAMLESS SCROLLING SUSPENSION BRIDGE BAYS (5 × 48m, ZERO POP-IN)
  // =========================================================================
  const bayGroup = new THREE.Group();
  bayGroup.name = 'SuspensionBays';
  group.add(bayGroup);

  const primarySteelItems = [];
  const secondarySteelItems = [];
  const concretePierItems = [];
  const cableItems = [];
  const lightItems = []; // role: 0 | 1 | 2 mapped to theme.lightPalette
  const pierFoamItems = [];

  const TOWER_X = 6.32;
  const CABLE_PEAK_Y = 21.4;
  const CABLE_DIP_Y = 3.2;
  const parabolaY = (t) => CABLE_DIP_Y + (CABLE_PEAK_Y - CABLE_DIP_Y) * Math.pow(2 * t - 1, 2);
  const parabolaSlope = (t) => (4 * (CABLE_PEAK_Y - CABLE_DIP_Y) * (2 * t - 1)) / BAY_LEN;

  for (let b = 0; b < BAY_COUNT; b++) {
    const z0 = BAY_START_Z + b * BAY_LEN;

    // --- A. Sculpted Industrial Twin Suspension Pylons at z0 ---
    for (const side of [-1, 1]) {
      const tx = side * TOWER_X;

      // Underwater Weathered Concrete Pier Foundation
      concretePierItems.push({ matrix: boxMatrix(tx, -3.55, z0, 2.34, 5.7, 3.28) });
      concretePierItems.push({ matrix: boxMatrix(tx, -5.25, z0, 2.98, 1.05, 3.92) });

      // Frothy coastal foam collar around pier waterline
      pierFoamItems.push({
        baseX: tx,
        baseY: OCEAN_Y + 0.08,
        baseZ: z0,
        scaleX: 5.4,
        scaleZ: 6.6,
        phase: b * 1.4 + (side > 0 ? 0.7 : 0),
      });

      // Stepped Industrial Crimson-Steel Tower Shaft + Side Structural Ribs
      primarySteelItems.push({ matrix: boxMatrix(tx, 4.9, z0, 1.38, 11.2, 1.68) });
      primarySteelItems.push({ matrix: boxMatrix(tx, 14.0, z0, 1.12, 7.2, 1.38) });
      primarySteelItems.push({ matrix: boxMatrix(tx, 19.65, z0, 0.90, 4.3, 1.12) });
      // Sculpted I-beam outer vertical flange ribs
      primarySteelItems.push({ matrix: boxMatrix(tx + side * 0.74, 5.2, z0, 0.24, 10.6, 0.88) });
      primarySteelItems.push({ matrix: boxMatrix(tx + side * 0.62, 13.8, z0, 0.20, 6.8, 0.72) });

      // Dark Gunmetal Bolted Anchor Shoes, Structural Collars, Gussets & Cable Saddle
      secondarySteelItems.push({ matrix: boxMatrix(tx, -0.55, z0, 1.88, 0.62, 2.24) }); // Heavy base shoe
      secondarySteelItems.push({ matrix: boxMatrix(tx, 1.50, z0, 1.58, 0.38, 1.88) });
      secondarySteelItems.push({ matrix: boxMatrix(tx, 6.20, z0, 1.52, 0.28, 1.82) }); // Mid bolt plate
      secondarySteelItems.push({ matrix: boxMatrix(tx, 10.45, z0, 1.50, 0.42, 1.80) });
      secondarySteelItems.push({ matrix: boxMatrix(tx, 14.60, z0, 1.28, 0.28, 1.54) }); // Upper bolt plate
      secondarySteelItems.push({ matrix: boxMatrix(tx, 17.55, z0, 1.28, 0.40, 1.52) });
      secondarySteelItems.push({ matrix: boxMatrix(tx, 21.95, z0, 1.24, 0.52, 1.48) }); // Cable saddle clamp
      // Side gusset brackets joining tower shaft to overhead portal beams
      secondarySteelItems.push({ matrix: boxMatrix(tx - side * 0.76, 18.0, z0, 0.52, 0.84, 0.96) });
      secondarySteelItems.push({ matrix: boxMatrix(tx - side * 0.76, 20.3, z0, 0.52, 1.10, 1.12) });

      // Tower Peak Aviation / Cyber Beacon
      lightItems.push({
        matrix: boxMatrix(tx, 22.44, z0, 0.44, 0.44, 0.44),
        role: 2,
      });

      // Recessed Vertical Accent Strips on inner tower face
      lightItems.push({
        matrix: boxMatrix(tx - side * 0.64, 8.8, z0 + 0.44, 0.12, 15.2, 0.15),
        role: side < 0 ? 0 : 1,
      });
      lightItems.push({
        matrix: boxMatrix(tx - side * 0.64, 8.8, z0 - 0.44, 0.12, 15.2, 0.15),
        role: side < 0 ? 0 : 1,
      });
    }

    // Overhead Portal Crossbeams (y = 20.3 & y = 18.0 — well clear of max boss-zoom camera y=14.8)
    primarySteelItems.push({ matrix: boxMatrix(0, 20.3, z0, TOWER_X * 2 - 0.4, 0.92, 1.0) });
    primarySteelItems.push({ matrix: boxMatrix(0, 18.0, z0, TOWER_X * 2 - 0.6, 0.60, 0.76) });
    // Gunmetal flange caps & bolted mid-span truss plates
    secondarySteelItems.push({ matrix: boxMatrix(0, 20.85, z0, TOWER_X * 2 - 0.8, 0.22, 1.12) });
    secondarySteelItems.push({ matrix: boxMatrix(0, 17.64, z0, TOWER_X * 2 - 0.9, 0.18, 0.88) });
    secondarySteelItems.push({ matrix: boxMatrix(-1.8, 19.15, z0, 0.34, 2.35, 0.46) });
    secondarySteelItems.push({ matrix: boxMatrix(1.8, 19.15, z0, 0.34, 2.35, 0.46) });

    // Overhead portal accent bar
    lightItems.push({
      matrix: boxMatrix(0, 19.75, z0 + 0.48, TOWER_X * 2 - 1.6, 0.16, 0.10),
      role: b % 2 === 0 ? 0 : 1,
    });

    // Overhead Gunmetal Steel Truss X-Braces between y=18.0 and y=20.3
    const braceSplits = [-5.4, -1.8, 1.8, 5.4];
    for (let k = 0; k < braceSplits.length - 1; k++) {
      const x1 = braceSplits[k];
      const x2 = braceSplits[k + 1];
      cableItems.push({ matrix: segmentMatrix(x1, 18.12, z0, x2, 20.15, z0, 0.14) });
      cableItems.push({ matrix: segmentMatrix(x2, 18.12, z0, x1, 20.15, z0, 0.14) });
    }

    // --- B. Sweeping Parabolic Main Suspension Cables (z0 -> z0 + BAY_LEN) ---
    const curveSegs = 12;
    for (const side of [-1, 1]) {
      const cx = side * TOWER_X;
      for (let s = 0; s < curveSegs; s++) {
        const t0 = s / curveSegs;
        const t1 = (s + 1) / curveSegs;
        const p0z = z0 + t0 * BAY_LEN;
        const p1z = z0 + t1 * BAY_LEN;
        cableItems.push({
          matrix: segmentMatrix(cx, parabolaY(t0), p0z, cx, parabolaY(t1), p1z, 0.18),
        });
      }

      // Vertical Suspender Hanger Rods + Gunmetal Cable Clamp Collars every 6m
      const hangerCount = 8;
      for (let h = 1; h < hangerCount; h++) {
        const th = h / hangerCount;
        const hz = z0 + th * BAY_LEN;
        const topY = parabolaY(th);
        cableItems.push({
          matrix: segmentMatrix(cx, 0.15, hz, cx, topY, hz, 0.054),
        });
        secondarySteelItems.push({
          matrix: boxMatrix(cx, topY, hz, 0.42, 0.34, 0.42),
        });
      }

      // Angled Fan Stay Cables radiating forward & backward from tower upper shaft
      const deckAnchorX = side * 5.84;
      const stays = [
        [19.2, 9.5],
        [17.2, 16.0],
        [15.0, 21.5],
      ];
      for (let k = 0; k < stays.length; k++) {
        const [ay, dz] = stays[k];
        cableItems.push({
          matrix: segmentMatrix(cx, ay, z0, deckAnchorX, 0.2, z0 + dz, 0.066),
        });
        cableItems.push({
          matrix: segmentMatrix(cx, ay, z0 + BAY_LEN, deckAnchorX, 0.2, z0 + BAY_LEN - dz, 0.066),
        });
      }
    }

    // --- C. Guardrail Posts, Deck Cross-Girders & Industrial Bridge Streetlamps ---
    const postsPerBay = Math.round(BAY_LEN / POST_STEP);
    for (let p = 0; p < postsPerBay; p++) {
      const pz = z0 + p * POST_STEP;

      for (const side of [-1, 1]) {
        primarySteelItems.push({ matrix: boxMatrix(side * 5.52, 0.56, pz, 0.16, 1.18, 0.18) });
        secondarySteelItems.push({ matrix: boxMatrix(side * 5.52, 1.18, pz, 0.22, 0.12, 0.24) });
        secondarySteelItems.push({ matrix: boxMatrix(side * 5.52, 0.06, pz, 0.28, 0.12, 0.30) }); // Bolted post base
      }

      if (p % 2 === 0) {
        secondarySteelItems.push({ matrix: boxMatrix(0, -1.32, pz, 13.0, 0.36, 0.58) });
      }

      // Sleek Industrial Streetlights every 24m (offset +12m and +36m from towers)
      if (p === 2 || p === 6) {
        for (const side of [-1, 1]) {
          secondarySteelItems.push({ matrix: boxMatrix(side * 5.66, 2.55, pz, 0.17, 5.1, 0.17) });
          secondarySteelItems.push({ matrix: boxMatrix(side * 5.38, 5.05, pz, 0.72, 0.15, 0.16) });
          lightItems.push({
            matrix: boxMatrix(side * 5.12, 4.94, pz, 0.42, 0.14, 0.22),
            role: side < 0 ? 0 : 1,
          });
        }
      }
    }
  }

  const primarySteelMat = trackMat(new THREE.MeshStandardMaterial({
    color: THEMES[1].steelPrimary,
    roughness: 0.50,
    metalness: 0.42,
  }));
  const secondarySteelMat = trackMat(new THREE.MeshStandardMaterial({
    color: THEMES[1].steelSecondary,
    roughness: 0.48,
    metalness: 0.58,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0,
  }));
  const concretePierMat = trackMat(new THREE.MeshLambertMaterial({
    color: THEMES[1].concretePierColor,
  }));
  const cableMat = trackMat(new THREE.MeshStandardMaterial({
    color: THEMES[1].cableColor,
    roughness: 0.44,
    metalness: 0.62,
  }));
  const lightMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: true,
  }));

  const primarySteelMesh = buildInstancedMesh(unitBoxGeo, primarySteelMat, primarySteelItems, { receiveShadow: allowShadows });
  const secondarySteelMesh = buildInstancedMesh(unitBoxGeo, secondarySteelMat, secondarySteelItems, { receiveShadow: allowShadows });
  const concretePierMesh = buildInstancedMesh(unitBoxGeo, concretePierMat, concretePierItems);
  const cableMesh = buildInstancedMesh(unitCylGeo, cableMat, cableItems);
  const lightMesh = buildInstancedMesh(unitBoxGeo, lightMat, lightItems);

  bayGroup.add(primarySteelMesh);
  bayGroup.add(secondarySteelMesh);
  bayGroup.add(concretePierMesh);
  bayGroup.add(cableMesh);
  bayGroup.add(lightMesh);

  // Pier Waterline Coastal Foam Collars (1 draw call)
  const foamPlaneGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  foamPlaneGeo.rotateX(-Math.PI / 2);
  const pierFoamMat = trackMat(new THREE.MeshBasicMaterial({
    map: foamRingTex,
    color: THEMES[1].foamColor,
    transparent: true,
    opacity: THEMES[1].foamOpacity,
    depthWrite: false,
  }));
  const pierFoamMesh = new THREE.InstancedMesh(foamPlaneGeo, pierFoamMat, pierFoamItems.length);
  pierFoamMesh.frustumCulled = false;
  bayGroup.add(pierFoamMesh);

  // =========================================================================
  // 2B. SLEEK RACING LIGHT-STREAKS ON RAILINGS & SUSPENSION CABLES (1 DC)
  // =========================================================================
  const streakRng = mulberry32(20501);
  const streakMeta = [];

  // 36 guardrail velocity streaks (18 left, 18 right, alternating top & mid rail)
  for (let i = 0; i < 36; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const isTop = (i >> 1) % 2 === 0;
    streakMeta.push({
      kind: 'rail',
      side,
      x: side * 5.47,
      y: isTop ? 1.13 : 0.65,
      baseZ: STREAK_START_Z + (i / 36) * STREAK_SPAN_Z + (streakRng() - 0.5) * 4.0,
      speedMult: 2.25 + streakRng() * 1.15,
      baseLen: 4.4 + streakRng() * 4.0,
      thickness: isTop ? 0.11 : 0.09,
      role: i % 3,
      phase: streakRng() * Math.PI * 2,
    });
  }

  // 24 parabolic suspension cable streaks riding the sweeping main catenary curves
  for (let i = 0; i < 24; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    streakMeta.push({
      kind: 'cable',
      side,
      x: side * TOWER_X,
      y: 0,
      baseZ: STREAK_START_Z + (i / 24) * STREAK_SPAN_Z + (streakRng() - 0.5) * 5.0,
      speedMult: 2.55 + streakRng() * 1.35,
      baseLen: 4.8 + streakRng() * 4.2,
      thickness: 0.17,
      role: (i + 1) % 3,
      phase: streakRng() * Math.PI * 2,
    });
  }

  // NormalBlending + toneMapped:true so streaks read crisply & fade cleanly in fog (no white glare!)
  const streakMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    toneMapped: true,
  }));
  const streakMesh = new THREE.InstancedMesh(unitBoxGeo, streakMat, streakMeta.length);
  streakMesh.frustumCulled = false;
  streakMesh.name = 'VelocityLightStreaks';
  {
    const initCol = new THREE.Color(0xffffff);
    for (let i = 0; i < streakMeta.length; i++) {
      streakMesh.setColorAt(i, initCol);
    }
    if (streakMesh.instanceColor) streakMesh.instanceColor.needsUpdate = true;
  }
  group.add(streakMesh);

  // =========================================================================
  // 3. DEEP DARK-NAVY COASTAL OCEAN & SUBTLE WAVE RIPPLE LAYER (y = -5.5)
  // =========================================================================
  const oceanGeo = trackGeo(new THREE.PlaneGeometry(440, 310));
  const oceanMatOpts = {
    color: THEMES[1].oceanColor,
    map: oceanAlbedoTex,
    emissive: new THREE.Color(THEMES[1].oceanEmissive),
    emissiveIntensity: THEMES[1].oceanEmissiveIntensity,
  };
  if (oceanNormalTex) {
    oceanMatOpts.normalMap = oceanNormalTex;
    oceanMatOpts.normalScale = new THREE.Vector2(0.42, 0.42);
  }
  const oceanMat = trackMat(new THREE.MeshLambertMaterial(oceanMatOpts));
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(0, OCEAN_Y, -62);
  oceanMesh.name = 'OceanSurface';
  group.add(oceanMesh);

  // Restrained NormalBlending wave ripple overlay (eliminates blown-out white ocean glare!)
  const shimmerGeo = trackGeo(new THREE.PlaneGeometry(440, 310));
  const shimmerMat = trackMat(new THREE.MeshBasicMaterial({
    map: waterShimmerTex,
    color: THEMES[1].shimmerColor,
    transparent: true,
    opacity: THEMES[1].shimmerOpacity,
    depthWrite: false,
    toneMapped: true,
  }));
  const shimmerMesh = new THREE.Mesh(shimmerGeo, shimmerMat);
  shimmerMesh.rotation.x = -Math.PI / 2;
  shimmerMesh.position.set(0, OCEAN_Y + 0.06, -62);
  shimmerMesh.name = 'OceanShimmer';
  group.add(shimmerMesh);

  // =========================================================================
  // 4. DISTANT PUFFY STYLIZED CLOUDS (1 InstancedMesh, rigid cluster wrap)
  // =========================================================================
  const cloudGroup = new THREE.Group();
  cloudGroup.name = 'StylizedClouds';
  group.add(cloudGroup);

  const cloudRng = mulberry32(31415);
  const cloudPuffItems = [];
  const cloudMeta = [];

  const cloudSpecs = [
    [-58, 30, -142, 1.35],
    [62, 33, -130, 1.45],
    [-34, 27, -104, 1.05],
    [40, 28, -92, 1.15],
    [-72, 34, -68, 1.50],
    [76, 31, -56, 1.30],
    [-44, 28, -32, 1.10],
    [48, 29, -18, 1.20],
    [-64, 35, 8, 1.40],
    [66, 32, 22, 1.25],
    [-18, 36, -136, 1.25],
    [22, 38, -112, 1.15],
  ];

  const puffOffsets = [
    [0.0, 0.4, 0.0, 4.6, 2.7, 3.6],
    [-3.4, -0.2, 0.4, 3.3, 2.0, 2.9],
    [3.5, -0.1, -0.3, 3.4, 2.1, 3.0],
    [-1.4, 1.3, -0.4, 2.8, 2.1, 2.6],
    [1.7, 1.1, 0.5, 2.6, 1.9, 2.4],
  ];

  for (let c = 0; c < cloudSpecs.length; c++) {
    const [cx, cy, cz, sc] = cloudSpecs[c];
    const yaw = (cloudRng() - 0.5) * 0.5;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    for (let p = 0; p < puffOffsets.length; p++) {
      const [ox, oy, oz, sx, sy, sz] = puffOffsets[p];
      const rx = (ox * cosY - oz * sinY) * sc;
      const rz = (ox * sinY + oz * cosY) * sc;
      cloudMeta.push({
        clusterX: cx,
        clusterY: cy,
        clusterZ: cz,
        offsetX: rx,
        offsetY: oy * sc,
        offsetZ: rz,
        sx: sx * sc,
        sy: sy * sc,
        sz: sz * sc,
        bobPhase: c * 0.8 + p * 0.25,
      });
      cloudPuffItems.push({
        matrix: boxMatrix(cx + rx, cy + oy * sc, cz + rz, sx * sc, sy * sc, sz * sc),
      });
    }
  }

  const cloudMat = trackMat(new THREE.MeshLambertMaterial({
    color: THEMES[1].cloudColor,
    emissive: new THREE.Color(THEMES[1].cloudEmissive),
    emissiveIntensity: THEMES[1].cloudEmissiveIntensity,
    flatShading: true,
  }));
  const cloudMesh = buildInstancedMesh(unitSphereGeo, cloudMat, cloudPuffItems);
  cloudGroup.add(cloudMesh);

  // =========================================================================
  // 5. DISTANT COASTAL SILHOUETTES / ISLANDS WITH SHORELINE FOAM (Parallax)
  // =========================================================================
  const islandGroup = new THREE.Group();
  islandGroup.name = 'CoastalSilhouettes';
  group.add(islandGroup);

  const islandMeta = [];
  const islandFoamMeta = [];
  const islandSpecs = [
    [-58, -148, 22, 16, 2],
    [-46, -136, 14, 10, 1],
    [66, -142, 25, 19, 3],
    [52, -128, 15, 11, 1],
    [-74, -86, 28, 21, 3],
    [-56, -74, 16, 11, 0],
    [62, -68, 21, 14, 1],
    [78, -54, 26, 20, 2],
    [-52, -18, 17, 11, 0],
    [-68, -4, 24, 17, 2],
    [58, 8, 19, 13, 0],
    [74, 26, 25, 18, 3],
  ];

  const islRng = mulberry32(8088);
  for (let i = 0; i < islandSpecs.length; i++) {
    const [ix, iz, rad, h, colIdx] = islandSpecs[i];
    const yaw = islRng() * Math.PI * 2;
    islandMeta.push({ baseX: ix, baseZ: iz, rad, h, yaw, colIdx });
    islandFoamMeta.push({ baseX: ix, baseZ: iz, scale: rad * 2.25, phase: i * 0.9 });
  }

  const islandMat = trackMat(new THREE.MeshLambertMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(THEMES[1].islandEmissive),
    emissiveIntensity: THEMES[1].islandEmissiveIntensity,
    flatShading: true,
  }));
  const islandMesh = new THREE.InstancedMesh(unitConeGeo, islandMat, islandMeta.length);
  islandMesh.frustumCulled = false;
  islandGroup.add(islandMesh);

  const islandFoamMat = trackMat(new THREE.MeshBasicMaterial({
    map: foamRingTex,
    color: THEMES[1].foamColor,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  }));
  const islandFoamMesh = new THREE.InstancedMesh(foamPlaneGeo, islandFoamMat, islandFoamMeta.length);
  islandFoamMesh.frustumCulled = false;
  islandGroup.add(islandFoamMesh);

  // =========================================================================
  // 6. HORIZON SUN / CYBER ORB & NOCTURNAL STARFIELD
  // =========================================================================
  const sunGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  const sunMat = trackMat(new THREE.MeshBasicMaterial({
    map: sunTextures[1],
    transparent: true,
    opacity: THEMES[1].sunOpacity,
    depthWrite: false,
    fog: false,
    toneMapped: true,
  }));
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.set(30, 29, -138);
  sunMesh.scale.set(28, 28, 1);
  sunMesh.name = 'HorizonSun';
  group.add(sunMesh);

  // Subtle nocturnal stars (only visible on Level 3+ Cyber Night; lets scene.js SkyDome shine)
  const starsGeo = trackGeo(new THREE.SphereGeometry(185, isMobile ? 12 : 20, isMobile ? 8 : 14));
  const starsMat = trackMat(new THREE.MeshBasicMaterial({
    map: starfieldTex,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    fog: false,
    toneMapped: true,
  }));
  const starsMesh = new THREE.Mesh(starsGeo, starsMat);
  starsMesh.visible = false;
  starsMesh.position.set(0, 0, -10);
  starsMesh.name = 'CyberStarfield';
  group.add(starsMesh);

  // Attach world group to scene
  if (scene && typeof scene.add === 'function') {
    scene.add(group);
  }

  // =========================================================================
  // 7. ANIMATION STATE & REUSABLE SCRATCH OBJECTS (ZERO PER-FRAME ALLOCS)
  // =========================================================================
  let scrollDist = 0;
  let chevronScrollDist = 0;
  let streakScrollDist = 0;
  let trimScrollDist = 0;
  let elapsed = 0;
  let ambientFrame = 0;
  let driveBlend = 0; // Smooth 0..1 intensity (0=normal, 0.72=Drive 1, 1.0=Turbo/Frenzy)
  let lastDriveColorBucket = -1;
  let currentThemeId = 1;
  let currentTheme = THEMES[1];
  let lastObservedStateLevel = state && typeof state.level === 'number' ? state.level : 1;

  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpMat = new THREE.Matrix4();
  const tmpColor = new THREE.Color();
  const tmpColorB = new THREE.Color();

  function getTargetDriveIntensity() {
    if (!state) return 0;
    const driveLvl = Number(state.driveLevel) || 0;
    const frenzy = (Number(state.frenzyTimer) || 0) > 0;
    if (frenzy || driveLvl >= 2) return 1.0;
    if (driveLvl >= 1) return 0.72;
    return 0.0;
  }

  function applyLightAndStreakColors(blend) {
    const themePalette = currentTheme.lightPalette;
    const streakPalette = currentTheme.streakPalette;
    const frenzyActive = Boolean(state && (Number(state.frenzyTimer) || 0) > 0);

    // Bridge tower & streetlight accents shift cleanly toward acid-lime / cyan in Drive
    for (let i = 0; i < lightItems.length; i++) {
      const role = lightItems[i].role;
      tmpColor.setHex(themePalette[role % themePalette.length]);
      if (blend > 0.01) {
        if (role === 0) tmpColorB.copy(COLOR_LIME);
        else if (role === 1) tmpColorB.copy(COLOR_CYAN);
        else tmpColorB.copy(frenzyActive ? COLOR_FRENZY_AMBER : COLOR_LIME_SOFT);
        tmpColor.lerp(tmpColorB, blend);
      }
      lightMesh.setColorAt(i, tmpColor);
    }
    if (lightMesh.instanceColor) lightMesh.instanceColor.needsUpdate = true;

    // Velocity light-streak colors (saturated, never clipped white)
    for (let i = 0; i < streakMeta.length; i++) {
      const role = streakMeta[i].role;
      tmpColor.setHex(streakPalette[role % streakPalette.length]);
      if (blend > 0.01) {
        if (role === 0) tmpColorB.copy(COLOR_LIME);
        else if (role === 1) tmpColorB.copy(COLOR_CYAN);
        else tmpColorB.copy(frenzyActive ? COLOR_FRENZY_AMBER : COLOR_LIME_SOFT);
        tmpColor.lerp(tmpColorB, blend);
      }
      streakMesh.setColorAt(i, tmpColor);
    }
    if (streakMesh.instanceColor) streakMesh.instanceColor.needsUpdate = true;
  }

  function updateVelocityStreaks(bayZ, speedRatio) {
    const stretch = (0.85 + 0.32 * speedRatio) * (1.0 + driveBlend * 0.45);
    const thickScale = 1.0 + driveBlend * 0.25;

    for (let i = 0; i < streakMeta.length; i++) {
      const s = streakMeta[i];
      const travel = streakScrollDist * s.speedMult;
      const rel = ((s.baseZ - STREAK_START_Z + travel) % STREAK_SPAN_Z + STREAK_SPAN_Z) % STREAK_SPAN_Z;
      const z = STREAK_START_Z + rel;

      const flicker = 0.88 + 0.12 * Math.sin(elapsed * 14.0 + s.phase);
      const len = s.baseLen * stretch * flicker;

      if (s.kind === 'rail') {
        tmpPos.set(s.x, s.y, z);
        tmpQuat.identity();
        tmpScale.set(s.thickness * thickScale, s.thickness * 0.85 * thickScale, len);
      } else {
        const zInBay = (((z - bayZ - BAY_START_Z) % BAY_LEN) + BAY_LEN) % BAY_LEN;
        const t = zInBay / BAY_LEN;
        const y = parabolaY(t);
        const slope = parabolaSlope(t);
        const pitchX = -Math.atan(slope);

        tmpPos.set(s.x, y, z);
        tmpEuler.set(pitchX, 0, 0);
        tmpQuat.setFromEuler(tmpEuler);
        tmpScale.set(s.thickness * thickScale, s.thickness * thickScale, len);
      }

      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      streakMesh.setMatrixAt(i, tmpMat);
    }
    streakMesh.instanceMatrix.needsUpdate = true;
  }

  function updatePierFoamInstances(t) {
    for (let i = 0; i < pierFoamItems.length; i++) {
      const f = pierFoamItems[i];
      const pulse = 1.0 + Math.sin(t * 2.4 + f.phase) * 0.08;
      tmpPos.set(f.baseX, f.baseY, f.baseZ);
      tmpQuat.identity();
      tmpScale.set(f.scaleX * pulse, 1, f.scaleZ * pulse);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      pierFoamMesh.setMatrixAt(i, tmpMat);
    }
    pierFoamMesh.instanceMatrix.needsUpdate = true;
  }

  function updateIslandInstances(dist, t) {
    const parallaxDist = dist * 0.14;
    for (let i = 0; i < islandMeta.length; i++) {
      const isl = islandMeta[i];
      const rel = ((isl.baseZ - ISLAND_START_Z + parallaxDist) % ISLAND_SPAN_Z + ISLAND_SPAN_Z) % ISLAND_SPAN_Z;
      const z = ISLAND_START_Z + rel;

      tmpPos.set(isl.baseX, OCEAN_Y + isl.h * 0.42, z);
      tmpEuler.set(0, isl.yaw, 0);
      tmpQuat.setFromEuler(tmpEuler);
      tmpScale.set(isl.rad, isl.h, isl.rad * 0.88);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      islandMesh.setMatrixAt(i, tmpMat);

      const foam = islandFoamMeta[i];
      const pulse = 1.0 + Math.sin(t * 1.8 + foam.phase) * 0.04;
      tmpPos.set(foam.baseX, OCEAN_Y + 0.07, z);
      tmpQuat.identity();
      tmpScale.set(foam.scale * pulse, 1, foam.scale * 0.88 * pulse);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      islandFoamMesh.setMatrixAt(i, tmpMat);
    }
    islandMesh.instanceMatrix.needsUpdate = true;
    islandFoamMesh.instanceMatrix.needsUpdate = true;
  }

  function updateCloudInstances(dist, t) {
    const driftZ = dist * 0.08 + t * 0.6;
    const driftX = Math.sin(t * 0.12) * 3.5;

    for (let i = 0; i < cloudMeta.length; i++) {
      const c = cloudMeta[i];
      const rel = ((c.clusterZ - CLOUD_START_Z + driftZ) % CLOUD_SPAN_Z + CLOUD_SPAN_Z) % CLOUD_SPAN_Z;
      const cz = CLOUD_START_Z + rel;
      const bobY = Math.sin(t * 0.55 + c.bobPhase) * 0.35;

      tmpPos.set(c.clusterX + c.offsetX + driftX, c.clusterY + c.offsetY + bobY, cz + c.offsetZ);
      tmpQuat.identity();
      tmpScale.set(c.sx, c.sy, c.sz);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      cloudMesh.setMatrixAt(i, tmpMat);
    }
    cloudMesh.instanceMatrix.needsUpdate = true;
  }

  function applyOverdriveVisuals(beat) {
    const limeCyanMix = 0.5 + 0.5 * Math.sin(elapsed * Math.PI * 2 * BEAT_HZ * 0.5);

    // 1. Speed-boost chevron overlay strictly within crisp subtle [0.22..0.32]
    tmpColor.setHex(currentTheme.chevronColor);
    if (driveBlend > 0.005) {
      tmpColorB.copy(COLOR_LIME).lerp(COLOR_CYAN, limeCyanMix * 0.45);
      tmpColor.lerp(tmpColorB, driveBlend);
    }
    chevronOverlayMat.color.copy(tmpColor);
    chevronOverlayMat.opacity = Math.min(
      0.32,
      currentTheme.chevronBaseOpacity + driveBlend * (0.06 + 0.04 * beat)
    );

    // 2. Controlled Acid-Lime / Cyan Overdrive Trim Rails (max opacity 0.42, never bright white)
    if (driveBlend > 0.005) {
      overdriveTrimMesh.visible = true;
      overdriveTrimMat.color.copy(COLOR_LIME).lerp(COLOR_CYAN, limeCyanMix * 0.5);
      overdriveTrimMat.opacity = Math.min(0.42, driveBlend * (0.30 + 0.12 * beat));
      overdriveTrimTex.offset.y = ((trimScrollDist / TRIM_TILE_LEN) % 1 + 1) % 1;
    } else {
      overdriveTrimMesh.visible = false;
      overdriveTrimMat.opacity = 0.0;
    }

    // 3. Bridge guardrail, steel trim & curb overdrive emissive sheen (strictly <= 0.42!)
    if (driveBlend > 0.005) {
      tmpColor.copy(COLOR_LIME).lerp(COLOR_CYAN, limeCyanMix * 0.55);
      railMat.emissive.copy(tmpColor);
      railMat.emissiveIntensity = Math.min(0.36, driveBlend * (0.22 + 0.12 * beat));

      secondarySteelMat.emissive.copy(tmpColor);
      secondarySteelMat.emissiveIntensity = Math.min(0.24, driveBlend * (0.14 + 0.08 * beat));

      if (!currentTheme.curb.glow) {
        curbMat.emissive.copy(tmpColor);
        curbMat.emissiveIntensity = Math.min(0.28, driveBlend * (0.18 + 0.08 * beat));
      } else {
        curbMat.emissive.setHex(0xffffff);
        curbMat.emissiveIntensity = Math.min(
          0.42,
          currentTheme.curb.baseEmissive + driveBlend * (0.10 + 0.06 * beat)
        );
      }
    } else {
      railMat.emissive.setHex(0x000000);
      railMat.emissiveIntensity = 0.0;
      secondarySteelMat.emissive.setHex(0x000000);
      secondarySteelMat.emissiveIntensity = 0.0;
      if (!currentTheme.curb.glow) {
        curbMat.emissive.setHex(0x000000);
        curbMat.emissiveIntensity = 0.0;
      } else {
        curbMat.emissive.setHex(0xffffff);
        curbMat.emissiveIntensity = currentTheme.curb.baseEmissive;
      }
    }

    // 4. Refresh per-instance tower light & streak colors only when Drive blend bucket changes
    const bucket = Math.round(driveBlend * 24)
      + (state && (Number(state.frenzyTimer) || 0) > 0 ? 100 : 0);
    if (bucket !== lastDriveColorBucket) {
      lastDriveColorBucket = bucket;
      applyLightAndStreakColors(driveBlend);
    }

    // 5. Restrained velocity streak & ocean ripple opacity
    streakMat.opacity = (currentThemeId === 3 ? 0.58 : 0.46)
      + driveBlend * (0.18 + 0.04 * beat);
    shimmerMat.opacity = currentTheme.shimmerOpacity + driveBlend * 0.04;
  }

  function applyScrollTransforms(forceAmbient = false) {
    const baseSpeed = state && Number.isFinite(state.speed) ? state.speed : DEFAULT_SPEED;
    const speedRatio = Math.max(0.4, Math.min(2.2, baseSpeed / DEFAULT_SPEED));
    const beat = 0.5 + 0.5 * Math.sin(elapsed * Math.PI * 2 * BEAT_HZ);

    // 1. Road, Speed Chevrons & Curb textures scrolling cleanly every frame
    const roadOffset = ((scrollDist / ROAD_TILE_LEN) % 1 + 1) % 1;
    const curbOffset = ((scrollDist / CURB_TILE_LEN) % 1 + 1) % 1;
    const chevronOffset = ((chevronScrollDist / CHEVRON_TILE_LEN) % 1 + 1) % 1;
    roadTextures[currentThemeId].offset.y = roadOffset;
    curbTextures[currentThemeId].offset.y = curbOffset;
    chevronOverlayTex.offset.y = chevronOffset;

    // 2. Entire 5-bay suspension superstructure wraps seamlessly every 48m every frame
    const bayZ = ((scrollDist % BAY_LEN) + BAY_LEN) % BAY_LEN;
    bayGroup.position.z = bayZ;

    // 3. Racing light-streaks along guardrails & parabolic suspension cables
    updateVelocityStreaks(bayZ, speedRatio);

    // 4. Deep Coastal Ocean & Ripple Layer scrolling smoothly + gentle wave heave
    const oceanTileZ = 310 / 16;
    oceanAlbedoTex.offset.y = (((scrollDist * 0.88) / oceanTileZ) % 1 + 1) % 1;
    oceanAlbedoTex.offset.x = Math.sin(elapsed * 0.35) * 0.04;

    if (oceanNormalTex) {
      oceanNormalTex.offset.y = (((scrollDist * 0.94 + elapsed * 1.1) / oceanTileZ) % 1 + 1) % 1;
      oceanNormalTex.offset.x = ((elapsed * 0.025) % 1 + 1) % 1;
    }

    const shimmerTileZ = 310 / 12;
    waterShimmerTex.offset.y = (((scrollDist * (1.05 + driveBlend * 0.22) + elapsed * 1.6) / shimmerTileZ) % 1 + 1) % 1;
    waterShimmerTex.offset.x = Math.cos(elapsed * 0.42) * 0.05;

    const waveBob = Math.sin(elapsed * 1.6) * 0.07;
    oceanMesh.position.y = OCEAN_Y + waveBob;
    shimmerMesh.position.y = OCEAN_Y + 0.06 + waveBob;

    // Controlled accent light pulse (capped <= 1.0 so lights never clip bright white)
    const pulseAmp = currentTheme.lightPulseAmp + driveBlend * 0.08;
    const pulse = Math.min(1.0, 0.88 + (beat * 2 - 1) * pulseAmp);
    lightMat.color.setRGB(pulse, pulse, pulse);

    if (starsMesh.visible) {
      starsMesh.rotation.y = elapsed * 0.008;
    }

    // 5. Overdrive trim & emissive sheen (every frame) + distant ambient instances (every 3rd frame on mobile)
    applyOverdriveVisuals(beat);
    const mobileThrottle = isMobile || isMobilePerf();
    if (forceAmbient || !mobileThrottle || (ambientFrame % 3 === 0)) {
      updatePierFoamInstances(elapsed);
      updateIslandInstances(scrollDist, elapsed);
      updateCloudInstances(scrollDist, elapsed);
    }
  }

  function setTheme(level = 1) {
    const id = resolveThemeId(level);
    const theme = THEMES[id];
    currentThemeId = id;
    currentTheme = theme;
    lastDriveColorBucket = -1; // Force light/streak palette refresh

    // Road & Curb procedural CanvasTextures
    roadMat.map = roadTextures[id];
    roadMat.needsUpdate = true;

    curbMat.map = curbTextures[id];
    if (theme.curb.glow) {
      curbMat.emissive.setHex(0xffffff);
      curbMat.emissiveMap = curbTextures[id];
      curbMat.emissiveIntensity = theme.curb.baseEmissive;
    } else {
      curbMat.emissive.setHex(0x000000);
      curbMat.emissiveMap = null;
      curbMat.emissiveIntensity = 0.0;
    }
    curbMat.needsUpdate = true;

    // Bridge structural materials
    primarySteelMat.color.setHex(theme.steelPrimary);
    secondarySteelMat.color.setHex(theme.steelSecondary);
    railMat.color.setHex(theme.railColor);
    cableMat.color.setHex(theme.cableColor);
    slabMat.color.setHex(theme.deckSlabColor);
    concretePierMat.color.setHex(theme.concretePierColor);

    // Deep coastal ocean & subtle ripple materials (MeshLambertMaterial)
    oceanMat.color.setHex(theme.oceanColor);
    oceanMat.emissive.setHex(theme.oceanEmissive);
    oceanMat.emissiveIntensity = theme.oceanEmissiveIntensity;

    shimmerMat.color.setHex(theme.shimmerColor);
    shimmerMat.opacity = theme.shimmerOpacity;

    pierFoamMat.color.setHex(theme.foamColor);
    pierFoamMat.opacity = theme.foamOpacity;
    islandFoamMat.color.setHex(theme.foamColor);
    islandFoamMat.opacity = theme.foamOpacity * 0.65;

    // Clouds & coastal silhouettes (MeshLambertMaterial)
    cloudMat.color.setHex(theme.cloudColor);
    cloudMat.emissive.setHex(theme.cloudEmissive);
    cloudMat.emissiveIntensity = theme.cloudEmissiveIntensity;

    islandMat.emissive.setHex(theme.islandEmissive);
    islandMat.emissiveIntensity = theme.islandEmissiveIntensity;

    for (let i = 0; i < islandMeta.length; i++) {
      const paletteHex = theme.islandColors[islandMeta[i].colIdx % theme.islandColors.length];
      tmpColor.setHex(paletteHex);
      islandMesh.setColorAt(i, tmpColor);
    }
    if (islandMesh.instanceColor) islandMesh.instanceColor.needsUpdate = true;

    // Horizon Sun / Cyber Orb & Nocturnal Starfield
    sunMat.map = sunTextures[id];
    sunMat.opacity = theme.sunOpacity;
    sunMat.needsUpdate = true;
    sunMesh.position.set(theme.sunPos[0], theme.sunPos[1], theme.sunPos[2]);
    sunMesh.scale.set(theme.sunScale, theme.sunScale, 1);
    starsMesh.visible = Boolean(theme.starsVisible);

    // Respect scene.js when its SkyDome owns scene fog/background; update fallback scene cleanly if standalone
    if (scene) {
      const managedSky = typeof scene.getObjectByName === 'function'
        ? scene.getObjectByName('SkyDome')
        : null;
      if (!managedSky) {
        if (scene.fog && scene.fog.color && typeof scene.fog.color.setHex === 'function') {
          scene.fog.color.setHex(theme.fogColor);
        }
        if (scene.background && scene.background.isColor) {
          scene.background.setHex(theme.bgColor);
        }
      }
    }

    applyScrollTransforms(true);
  }

  function update(dt) {
    const safeDt = Math.min(Math.max(Number(dt) || 0, 0), 0.1);
    if (safeDt <= 0) return;

    if (state && state.phase === 'paused') return;

    // Auto-sync theme if state.level changes externally, without fighting manual setTheme()
    if (state && typeof state.level === 'number' && state.level !== lastObservedStateLevel) {
      lastObservedStateLevel = state.level;
      setTheme(state.level);
    }

    const baseSpeed = state && Number.isFinite(state.speed) ? state.speed : DEFAULT_SPEED;
    let moveSpeed = baseSpeed;
    if (state) {
      if (state.phase === 'menu') {
        moveSpeed = baseSpeed * 0.45;
      } else if (state.phase === 'victory' || state.phase === 'gameover') {
        moveSpeed = baseSpeed * 0.18;
      }
    }

    // Smoothly ramp Drive / Frenzy overdrive visuals in & out
    const targetDrive = (state && state.phase === 'playing') ? getTargetDriveIntensity() : 0.0;
    const driveAlpha = 1 - Math.exp(-8.5 * safeDt);
    driveBlend += (targetDrive - driveBlend) * driveAlpha;
    if (driveBlend < 0.002 && targetDrive === 0) driveBlend = 0;

    elapsed += safeDt;
    ambientFrame++;
    scrollDist += moveSpeed * safeDt;
    chevronScrollDist += moveSpeed * (1.28 + driveBlend * 0.72) * safeDt;
    streakScrollDist += moveSpeed * (1.0 + driveBlend * 0.65) * safeDt;
    trimScrollDist += moveSpeed * (2.4 + driveBlend * 1.2) * safeDt;

    applyScrollTransforms(false);
  }

  function reset() {
    scrollDist = 0;
    chevronScrollDist = 0;
    streakScrollDist = 0;
    trimScrollDist = 0;
    elapsed = 0;
    ambientFrame = 0;
    driveBlend = 0;
    lastDriveColorBucket = -1;
    const lvl = state && typeof state.level === 'number' ? state.level : 1;
    lastObservedStateLevel = lvl;
    setTheme(lvl);
  }

  function dispose() {
    if (scene && group.parent === scene) {
      scene.remove(group);
    }
    for (let i = 0; i < geometries.length; i++) geometries[i].dispose();
    for (let i = 0; i < materials.length; i++) materials[i].dispose();
    for (let i = 0; i < textures.length; i++) textures[i].dispose();
  }

  // Initialize starting theme & transforms immediately
  setTheme(state && typeof state.level === 'number' ? state.level : 1);

  return {
    group,
    update,
    reset,
    setTheme,
    dispose,
  };
}
