import * as THREE from '../vendor/three.module.min.js';

const DESKTOP_MAX_PARTICLES = 560;
const MOBILE_MAX_PARTICLES = 180;
const DESKTOP_MAX_MUZZLE_FLASHES = 28;
const MOBILE_MAX_MUZZLE_FLASHES = 16;
const DESKTOP_MAX_SHOCKWAVES = 24;
const MOBILE_MAX_SHOCKWAVES = 14;
const MAX_POPUPS = 36;
const MAX_SCHEDULED = 16;

function detectMobilePerf() {
  if (typeof window === 'undefined') return false;
  if (window.__BR_PERF__ && typeof window.__BR_PERF__.isMobile === 'boolean') {
    return window.__BR_PERF__.isMobile;
  }
  try {
    const q = new URLSearchParams(window.location && window.location.search ? window.location.search : '').get('quality');
    if (q === 'mobile') return true;
    if (q === 'desktop') return false;
  } catch {
    // Ignore invalid location/URLSearchParams
  }
  const tgPlat = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.platform;
  if (tgPlat === 'android' || tgPlat === 'ios') return true;
  const ua = typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  const touch = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  const minDim = Math.min(window.innerWidth || 9999, window.innerHeight || 9999);
  return touch > 0 && minDim <= 900;
}

const ACID_LIME_HEX = 0xa6de24;
const ACID_LIME_CSS = '#B8F028';
const GUNMETAL_HEX = 0x2a303c;
const RUBBER_HEX = 0x1b1f27;
const AMBER_SPARK_HEX = 0xee961e;
const CRIMSON_HEX = 0xb51c2e;

const PARTICLE_KIND_STANDARD = 0;
const PARTICLE_KIND_SPARK = 1;
const PARTICLE_KIND_CONFETTI = 2;

const CONFETTI_PALETTE = [
  0xa6de24, // Grounded Acid-Lime
  0x18b4e2, // Rich Coastal Cyan
  0xdc3488, // Saturated Magenta
  0xe8941e, // Warm Amber-Orange
  0xd8a424, // Satin Gold
  0xd8e0ec, // Muted Crisp White
];

const WEAPON_LABELS = {
  pistol: 'ПИСТОЛЕТ',
  smg: 'АВТОМАТ SMG!',
  shotgun: 'ДРОБОВИК!',
  gold_minigun: 'ЗОЛОТОЙ МИНИГАН!',
  flamethrower: 'ОГНЕМЁТ!',
  plasma_laser: 'ПЛАЗМА-ЛАЗЕР!',
  rocket_launcher: 'РАКЕТНИЦА!',
};

const WEAPON_COLORS = {
  pistol: '#23F0FF',
  smg: '#4DF7FF',
  shotgun: '#FFAF2D',
  gold_minigun: '#FFD23F',
  flamethrower: '#FF5A1F',
  plasma_laser: '#FF48B9',
  rocket_launcher: '#FF9F1C',
};

const BUFF_LABELS = {
  giant_bullets: 'ГИГАНТ ПУЛИ!',
  mini_tank: 'МИНИ-ТАНК!',
  battle_drone: 'БОЕВОЙ ДРОН!',
  frenzy_x3: '×3 БЕЗУМИЕ!',
};

const BUFF_COLORS = {
  giant_bullets: '#FFAF2D',
  mini_tank: '#23F0FF',
  battle_drone: '#38F9D7',
  frenzy_x3: '#FF48B9',
};

// Reusable module-level scratch math objects (zero per-frame allocations)
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _mat = new THREE.Matrix4();
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
const _color = new THREE.Color();
const _baseColor = new THREE.Color();
const _proj = new THREE.Vector3();
const _eventPos = new THREE.Vector3();
const _screenPt = { x: 0, y: 0, visible: true };

function setThreeColor(target, input, fallbackHex) {
  if (input === undefined || input === null) {
    target.setHex(fallbackHex);
    return target;
  }
  if (typeof input === 'number' && Number.isFinite(input)) {
    target.setHex(input);
    return target;
  }
  if (input instanceof THREE.Color) {
    target.copy(input);
    return target;
  }
  if (typeof input === 'string' && input.length > 0) {
    try {
      target.set(input);
      return target;
    } catch {
      target.setHex(fallbackHex);
      return target;
    }
  }
  target.setHex(fallbackHex);
  return target;
}

function toCssColor(input, fallbackCss = '#FCFCFF') {
  if (input === undefined || input === null) return fallbackCss;
  if (typeof input === 'string' && input.length > 0) return input;
  if (typeof input === 'number' && Number.isFinite(input)) {
    return `#${(input & 0xffffff).toString(16).padStart(6, '0')}`;
  }
  if (input instanceof THREE.Color) {
    return `#${input.getHexString()}`;
  }
  return fallbackCss;
}

function extractPos(payload, defaultX, defaultY, defaultZ, out) {
  let x = defaultX;
  let y = defaultY;
  let z = defaultZ;

  if (payload && typeof payload === 'object') {
    const src =
      payload.pos ||
      payload.position ||
      payload.gate ||
      payload.barrel ||
      payload.enemy ||
      payload.boss ||
      payload;

    if (typeof payload.worldX === 'number') x = payload.worldX;
    else if (typeof payload.x === 'number') x = payload.x;
    else if (src && typeof src.x === 'number') x = src.x;

    if (typeof payload.worldY === 'number') y = payload.worldY;
    else if (typeof payload.y === 'number') y = payload.y;
    else if (src && typeof src.y === 'number') y = src.y;

    if (typeof payload.worldZ === 'number') z = payload.worldZ;
    else if (typeof payload.z === 'number') z = payload.z;
    else if (src && typeof src.z === 'number') z = src.z;
  }

  out.set(
    Number.isFinite(x) ? x : defaultX,
    Number.isFinite(y) ? y : defaultY,
    Number.isFinite(z) ? z : defaultZ
  );
  return out;
}

function formatRussianUpper(str) {
  if (typeof str !== 'string') return '';
  return str.trim().toUpperCase();
}

export function createVfx({ scene, camera, events, containerEl, state } = {}) {
  const isMobile = detectMobilePerf();
  const maxParticles = isMobile ? MOBILE_MAX_PARTICLES : DESKTOP_MAX_PARTICLES;
  const maxMuzzleFlashes = isMobile ? MOBILE_MAX_MUZZLE_FLASHES : DESKTOP_MAX_MUZZLE_FLASHES;
  const maxShockwaves = isMobile ? MOBILE_MAX_SHOCKWAVES : DESKTOP_MAX_SHOCKWAVES;
  const mobileScaleBoost = isMobile ? 1.1 : 1.0;

  function scaleParticleCount(count, cap) {
    const raw = Math.round(count);
    if (raw <= 0) return 0;
    const scaled = isMobile ? Math.max(3, Math.round(raw * 0.5)) : raw;
    return Math.min(scaled, cap);
  }

  const rootGroup = new THREE.Group();
  rootGroup.name = 'vfx-root';
  if (scene) {
    scene.add(rootGroup);
  }

  // ---------------------------------------------------------------------------
  // 1. Pre-allocated 3D InstancedMesh Particle Pool (180 mobile / 560 desktop, Lambert zero-PBR)
  // ---------------------------------------------------------------------------
  const particleGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
  const particleMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    toneMapped: true,
  });

  const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, maxParticles);
  particleMesh.frustumCulled = false;
  particleMesh.castShadow = false;
  particleMesh.receiveShadow = false;
  particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // Initialize every matrix and instanceColor once so WebGL buffers allocate upfront
  _color.setHex(0xffffff);
  for (let i = 0; i < maxParticles; i++) {
    particleMesh.setMatrixAt(i, _zeroMat);
    particleMesh.setColorAt(i, _color);
  }
  particleMesh.instanceMatrix.needsUpdate = true;
  if (particleMesh.instanceColor) {
    particleMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    particleMesh.instanceColor.needsUpdate = true;
  }
  rootGroup.add(particleMesh);

  // Structure-of-Arrays particle state (zero per-frame allocations)
  const pActive = new Uint8Array(maxParticles);
  const pKind = new Uint8Array(maxParticles);
  const pBounce = new Uint8Array(maxParticles);
  const pX = new Float32Array(maxParticles);
  const pY = new Float32Array(maxParticles);
  const pZ = new Float32Array(maxParticles);
  const pVx = new Float32Array(maxParticles);
  const pVy = new Float32Array(maxParticles);
  const pVz = new Float32Array(maxParticles);
  const pRx = new Float32Array(maxParticles);
  const pRy = new Float32Array(maxParticles);
  const pRz = new Float32Array(maxParticles);
  const pVrx = new Float32Array(maxParticles);
  const pVry = new Float32Array(maxParticles);
  const pVrz = new Float32Array(maxParticles);
  const pAge = new Float32Array(maxParticles);
  const pLife = new Float32Array(maxParticles);
  const pScale0 = new Float32Array(maxParticles);
  const pAspectX = new Float32Array(maxParticles);
  const pAspectY = new Float32Array(maxParticles);
  const pAspectZ = new Float32Array(maxParticles);
  const pGravity = new Float32Array(maxParticles);
  const pDrag = new Float32Array(maxParticles);

  let pCursor = 0;
  let activeParticleCount = 0;
  let particleMatrixDirty = false;
  let particleColorDirty = false;

  function allocParticleSlot() {
    for (let n = 0; n < maxParticles; n++) {
      const idx = (pCursor + n) % maxParticles;
      if (pActive[idx] === 0) {
        pCursor = (idx + 1) % maxParticles;
        activeParticleCount++;
        return idx;
      }
    }
    const idx = pCursor;
    pCursor = (pCursor + 1) % maxParticles;
    return idx;
  }

  function spawnParticle(
    x,
    y,
    z,
    vx,
    vy,
    vz,
    colorInput,
    life,
    scale0,
    gravity,
    drag,
    kind,
    aspectX,
    aspectY,
    aspectZ,
    bounce
  ) {
    const i = allocParticleSlot();
    pActive[i] = 1;
    pKind[i] = kind;
    pBounce[i] = bounce ? 1 : 0;

    pX[i] = x;
    pY[i] = y;
    pZ[i] = z;
    pVx[i] = vx;
    pVy[i] = vy;
    pVz[i] = vz;

    pRx[i] = Math.random() * Math.PI * 2;
    pRy[i] = Math.random() * Math.PI * 2;
    pRz[i] = Math.random() * Math.PI * 2;

    const spin = kind === PARTICLE_KIND_CONFETTI ? 10 : 12;
    pVrx[i] = (Math.random() - 0.5) * spin;
    pVry[i] = (Math.random() - 0.5) * spin;
    pVrz[i] = (Math.random() - 0.5) * spin;

    pAge[i] = 0;
    pLife[i] = life;
    pScale0[i] = scale0;
    pAspectX[i] = aspectX;
    pAspectY[i] = aspectY;
    pAspectZ[i] = aspectZ;
    pGravity[i] = gravity;
    pDrag[i] = drag;

    setThreeColor(_color, colorInput, 0x18b4e2);
    // Grounded tonal variation for rich readable chunks (avoid blowing out to white)
    const shade = 0.82 + Math.random() * 0.24;
    _color.r = Math.min(1, _color.r * shade);
    _color.g = Math.min(1, _color.g * shade);
    _color.b = Math.min(1, _color.b * shade);
    particleMesh.setColorAt(i, _color);
    particleColorDirty = true;

    _pos.set(x, y, z);
    _euler.set(pRx[i], pRy[i], pRz[i]);
    _quat.setFromEuler(_euler);
    _scale.set(scale0 * aspectX, scale0 * aspectY, scale0 * aspectZ);
    _mat.compose(_pos, _quat, _scale);
    particleMesh.setMatrixAt(i, _mat);
    particleMatrixDirty = true;
  }

  // ---------------------------------------------------------------------------
  // 2. Pre-allocated 3D Muzzle Flash Pool (16 mobile / 28 desktop warm amber stars)
  // ---------------------------------------------------------------------------
  const muzzleGeo = new THREE.OctahedronGeometry(0.19, 0);
  const muzzleMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: true,
  });

  const muzzleMesh = new THREE.InstancedMesh(muzzleGeo, muzzleMat, maxMuzzleFlashes);
  muzzleMesh.frustumCulled = false;
  muzzleMesh.castShadow = false;
  muzzleMesh.receiveShadow = false;
  muzzleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  _color.setHex(AMBER_SPARK_HEX);
  for (let i = 0; i < maxMuzzleFlashes; i++) {
    muzzleMesh.setMatrixAt(i, _zeroMat);
    muzzleMesh.setColorAt(i, _color);
  }
  muzzleMesh.instanceMatrix.needsUpdate = true;
  if (muzzleMesh.instanceColor) {
    muzzleMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    muzzleMesh.instanceColor.needsUpdate = true;
  }
  rootGroup.add(muzzleMesh);

  const mActive = new Uint8Array(maxMuzzleFlashes);
  const mX = new Float32Array(maxMuzzleFlashes);
  const mY = new Float32Array(maxMuzzleFlashes);
  const mZ = new Float32Array(maxMuzzleFlashes);
  const mRoll = new Float32Array(maxMuzzleFlashes);
  const mAge = new Float32Array(maxMuzzleFlashes);
  const mLife = new Float32Array(maxMuzzleFlashes);
  const mScale0 = new Float32Array(maxMuzzleFlashes);
  let mCursor = 0;
  let activeMuzzleCount = 0;
  let muzzleMatrixDirty = false;
  let muzzleColorDirty = false;

  // ---------------------------------------------------------------------------
  // 3. Pre-allocated Sleek Thin 3D Shockwave Rings (14 mobile / 24 desktop, <=0.42 alpha)
  // ---------------------------------------------------------------------------
  const shockwaveGeo = new THREE.RingGeometry(0.88, 1.0, isMobile ? 20 : 36);
  const shockwaves = [];
  for (let i = 0; i < maxShockwaves; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x18b4e2,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      depthWrite: false,
      toneMapped: true,
    });
    const mesh = new THREE.Mesh(shockwaveGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.rotation.x = -Math.PI * 0.5;
    rootGroup.add(mesh);

    shockwaves.push({
      active: false,
      mesh,
      mat,
      age: 0,
      life: 0.38,
      startRadius: 0.45,
      maxRadius: 4.5,
      maxOpacity: 0.38,
      vertical: false,
    });
  }
  let shockwaveCursor = 0;

  // ---------------------------------------------------------------------------
  // 4. Lightweight Pooled 2D DOM Overlay Floating Popups (36 pre-created nodes)
  // ---------------------------------------------------------------------------
  const hasDom = typeof document !== 'undefined';
  const hostEl =
    containerEl ||
    (hasDom
      ? document.getElementById('vfx-layer') || document.getElementById('game-container')
      : null);

  let popupRoot = null;
  let flashEl = null;
  const popups = [];
  let popupCursor = 0;

  let flashActive = false;
  let flashAge = 0;
  let flashDuration = 0.09;
  let flashPeakOpacity = 0.28;

  if (hasDom && hostEl) {
    // Ensure host can anchor our absolute overlay without disturbing its existing positioning
    try {
      const computedPos =
        typeof window !== 'undefined' && window.getComputedStyle
          ? window.getComputedStyle(hostEl).position
          : '';
      if (computedPos === 'static') {
        hostEl.style.position = 'relative';
      }
    } catch {
      // Ignore if synthetic DOM
    }

    popupRoot = document.createElement('div');
    popupRoot.className = 'vfx-popup-root';
    popupRoot.style.cssText =
      'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:35;contain:layout style;';
    hostEl.appendChild(popupRoot);

    // GPU-composited radial edge screen-flash overlay pulse (zero layout thrash)
    flashEl = document.createElement('div');
    flashEl.className = 'vfx-screen-flash';
    flashEl.style.cssText = [
      'position:absolute',
      'inset:0',
      'pointer-events:none',
      'will-change:opacity',
      'visibility:hidden',
      'opacity:0',
      'z-index:0',
    ].join(';');
    popupRoot.appendChild(flashEl);

    for (let i = 0; i < MAX_POPUPS; i++) {
      const el = document.createElement('div');
      el.className = 'vfx-popup';
      el.style.cssText = [
        'position:absolute',
        'left:0',
        'top:0',
        'pointer-events:none',
        'user-select:none',
        'white-space:nowrap',
        'font-family:"Montserrat","Segoe UI",system-ui,-apple-system,sans-serif',
        'font-weight:900',
        'font-style:italic',
        'font-size:22px',
        'line-height:1',
        'letter-spacing:0.02em',
        'will-change:transform,opacity',
        'visibility:hidden',
        'opacity:0',
        'transform:translate3d(-9999px,-9999px,0)',
      ].join(';');
      popupRoot.appendChild(el);

      popups.push({
        active: false,
        el,
        worldX: 0,
        worldY: 0,
        worldZ: 0,
        offsetX: 0,
        offsetY: 0,
        riseSpeed: 64,
        age: 0,
        life: 0.95,
        baseScale: 1,
        naturalW: 64,
        screenX: 0,
        screenY: 0,
        isBanner: false,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Internal Fixed-Size Delayed Burst Queue (for multi-stage boss/confetti)
  // ---------------------------------------------------------------------------
  const scheduled = [];
  for (let i = 0; i < MAX_SCHEDULED; i++) {
    scheduled.push({
      active: false,
      delay: 0,
      kind: 0, // 0 = explosion, 1 = confetti
      x: 0,
      y: 0,
      z: 0,
      color: 0xffaf2d,
      count: 20,
      speed: 10,
      radius: 6,
    });
  }

  function scheduleEffect(delay, kind, x, y, z, color, count, speed, radius) {
    for (let i = 0; i < MAX_SCHEDULED; i++) {
      if (!scheduled[i].active) {
        const s = scheduled[i];
        s.active = true;
        s.delay = delay;
        s.kind = kind;
        s.x = x;
        s.y = y;
        s.z = z;
        s.color = color;
        s.count = count;
        s.speed = speed;
        s.radius = radius;
        return;
      }
    }
  }

  // Internal timers for smart throttling, Drive Overdrive state & popup deduplication
  let elapsed = 0;
  let lastGateHitAt = -1;
  let lastBarrelHitAt = -1;
  let lastBossHitAt = -1;
  let lastKillPopupAt = -1;
  let lastShootFlashAt = -1;
  let lastPopupText = '';
  let lastPopupAt = -1;
  let eventDriveLevel = 0;
  let frenzySparkTimer = 0;
  let driveSparkAccum = 0;

  function getActiveDriveLevel() {
    const stDrive = state && typeof state.driveLevel === 'number' ? state.driveLevel : 0;
    const stFrenzy = state && typeof state.frenzyTimer === 'number' && state.frenzyTimer > 0 ? 1 : 0;
    const evFrenzy = frenzySparkTimer > 0 ? 1 : 0;
    return Math.max(stDrive, eventDriveLevel, stFrenzy, evFrenzy);
  }

  function setDriveLevel(level) {
    eventDriveLevel = Number.isFinite(level) ? Math.max(0, Math.min(2, Math.floor(level))) : 0;
  }

  function screenFlash(color = '#E89C1E', opacity = 0.08, duration = 0.085) {
    if (!flashEl) return;
    const css = toCssColor(color, '#E89C1E');
    // Strict 0.12 peak ceiling + clear center so gameplay & 3D models never wash out
    const peak = Math.max(0.03, Math.min(0.12, Number.isFinite(opacity) ? opacity : 0.08));
    const dur = Math.max(0.04, Math.min(0.18, Number.isFinite(duration) ? duration : 0.085));

    flashActive = true;
    flashAge = 0;
    flashDuration = dur;
    flashPeakOpacity = peak;
    flashEl.style.background = `radial-gradient(ellipse 68% 64% at 50% 50%, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 64%, ${css} 100%)`;
    flashEl.style.visibility = 'visible';
    flashEl.style.opacity = peak.toFixed(3);
  }

  function spawnLimeSparks(x, y, z, count = 6, speed = 12) {
    const n = scaleParticleCount(count, isMobile ? 48 : 96);
    if (n <= 0) return;
    for (let i = 0; i < n; i++) {
      const theta = Math.random() * Math.PI * 2;
      const spd = speed * (0.55 + Math.random() * 0.75);
      spawnParticle(
        x + (Math.random() - 0.5) * 0.45,
        Math.max(0.18, y + (Math.random() - 0.5) * 0.35),
        z + (Math.random() - 0.5) * 0.45,
        Math.cos(theta) * spd,
        2.4 + Math.random() * spd * 0.72,
        Math.sin(theta) * spd,
        ACID_LIME_HEX,
        0.22 + Math.random() * 0.24,
        (0.52 + Math.random() * 0.48) * mobileScaleBoost,
        18.0,
        2.0,
        PARTICLE_KIND_SPARK,
        0.42,
        0.42,
        2.15,
        true
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Public VFX API
  // ---------------------------------------------------------------------------
  function burst(x = 0, y = 1, z = 0, color = 0x23f0ff, count = 14, speed = 8) {
    const n = scaleParticleCount(count, isMobile ? 90 : 180);
    if (n <= 0) return;

    setThreeColor(_baseColor, color, 0x23f0ff);

    for (let i = 0; i < n; i++) {
      // Spherical spray biased upward for lively arcade arc
      const theta = Math.random() * Math.PI * 2;
      const upBias = 0.25 + Math.random() * 0.85;
      const horiz = Math.sqrt(Math.max(0.05, 1 - upBias * upBias * 0.55));
      const spd = speed * (0.45 + Math.random() * 0.85);

      const vx = Math.cos(theta) * horiz * spd;
      const vy = upBias * spd * 0.95 + 1.4;
      const vz = Math.sin(theta) * horiz * spd;

      const life = 0.32 + Math.random() * 0.38;
      const sc = (0.65 + Math.random() * 0.85) * mobileScaleBoost;
      const elongated = Math.random() < 0.35;

      spawnParticle(
        x + (Math.random() - 0.5) * 0.35,
        Math.max(0.16, y + (Math.random() - 0.5) * 0.3),
        z + (Math.random() - 0.5) * 0.35,
        vx,
        vy,
        vz,
        _baseColor,
        life,
        sc,
        24.0,
        1.8,
        PARTICLE_KIND_STANDARD,
        elongated ? 0.55 : 1.0,
        elongated ? 1.55 : 1.0,
        elongated ? 0.55 : 1.0,
        true
      );
    }
  }

  function confetti(x = 0, y = 4.2, z = -5, count = 65) {
    const n = scaleParticleCount(count, isMobile ? 72 : 140);
    if (n <= 0) return;

    for (let i = 0; i < n; i++) {
      const col = CONFETTI_PALETTE[i % CONFETTI_PALETTE.length];
      const theta = Math.random() * Math.PI * 2;
      const radial = 1.6 + Math.random() * 6.5;

      const vx = Math.cos(theta) * radial;
      const vy = 4.2 + Math.random() * 7.2;
      const vz = Math.sin(theta) * radial * 0.85;

      const life = 1.55 + Math.random() * 1.15;
      const sc = (0.85 + Math.random() * 0.7) * mobileScaleBoost;

      spawnParticle(
        x + (Math.random() - 0.5) * 4.5,
        y + (Math.random() - 0.5) * 1.2,
        z + (Math.random() - 0.5) * 3.5,
        vx,
        vy,
        vz,
        col,
        life,
        sc,
        5.2,
        1.45,
        PARTICLE_KIND_CONFETTI,
        1.45,
        0.22,
        0.9,
        false
      );
    }
  }

  function muzzleFlash(x = 0, y = 1.1, z = -0.6, color = AMBER_SPARK_HEX) {
    // Allocate a compact 0.6x warm amber-orange muzzle star slot
    let idx = -1;
    for (let n = 0; n < maxMuzzleFlashes; n++) {
      const cand = (mCursor + n) % maxMuzzleFlashes;
      if (mActive[cand] === 0) {
        idx = cand;
        mCursor = (cand + 1) % maxMuzzleFlashes;
        activeMuzzleCount++;
        break;
      }
    }
    if (idx === -1) {
      idx = mCursor;
      mCursor = (mCursor + 1) % maxMuzzleFlashes;
    }

    mActive[idx] = 1;
    mX[idx] = x;
    mY[idx] = y;
    mZ[idx] = z;
    mRoll[idx] = Math.random() * Math.PI * 2;
    mAge[idx] = 0;
    mLife[idx] = 0.055;
    mScale0[idx] = 0.7 + Math.random() * 0.3;

    // Ground flash color toward warm amber-orange (prevent white additive washout)
    setThreeColor(_color, color, AMBER_SPARK_HEX);
    _baseColor.setHex(AMBER_SPARK_HEX);
    _color.lerp(_baseColor, 0.45).multiplyScalar(0.84);
    muzzleMesh.setColorAt(idx, _color);
    muzzleColorDirty = true;

    _pos.set(x, y, z);
    _euler.set(0, 0, mRoll[idx]);
    _quat.setFromEuler(_euler);
    _scale.set(mScale0[idx], mScale0[idx], mScale0[idx] * 1.55);
    _mat.compose(_pos, _quat, _scale);
    muzzleMesh.setMatrixAt(idx, _mat);
    muzzleMatrixDirty = true;

    // Emit 1 crisp directional warm amber spark when particle headroom is plentiful
    const muzzleHeadroom = isMobile ? maxParticles - 60 : maxParticles - 90;
    if (activeParticleCount < muzzleHeadroom && (!isMobile || Math.random() < 0.5)) {
      const driveLvl = getActiveDriveLevel();
      const sparkCol = driveLvl >= 1 && Math.random() < 0.35 ? ACID_LIME_HEX : AMBER_SPARK_HEX;
      spawnParticle(
        x,
        y,
        z - 0.1,
        (Math.random() - 0.5) * 3.6,
        (Math.random() - 0.25) * 2.4,
        -(8.0 + Math.random() * 6.5),
        sparkCol,
        0.1 + Math.random() * 0.07,
        0.34 + Math.random() * 0.18,
        5.0,
        3.2,
        PARTICLE_KIND_SPARK,
        0.38,
        0.38,
        1.85,
        false
      );
    }
  }

  function shockwave(x = 0, y = 0.22, z = 0, color = 0x18b4e2, maxRadius = 4.5, opts = null) {
    let slot = null;
    for (let n = 0; n < maxShockwaves; n++) {
      const idx = (shockwaveCursor + n) % maxShockwaves;
      if (!shockwaves[idx].active) {
        slot = shockwaves[idx];
        shockwaveCursor = (idx + 1) % maxShockwaves;
        break;
      }
    }
    if (!slot) {
      slot = shockwaves[shockwaveCursor];
      shockwaveCursor = (shockwaveCursor + 1) % maxShockwaves;
    }

    const vertical = !!(opts && opts.vertical);
    const duration = opts && typeof opts.duration === 'number' ? opts.duration : 0.38;
    const reqOpacity = opts && typeof opts.opacity === 'number' ? opts.opacity : (vertical ? 0.28 : 0.38);
    const clampedOpacity = Math.max(0.08, Math.min(0.42, reqOpacity));

    slot.active = true;
    slot.age = 0;
    slot.life = Math.max(0.12, duration);
    slot.startRadius = Math.max(0.28, maxRadius * 0.14);
    slot.maxRadius = Math.max(1.0, maxRadius);
    slot.maxOpacity = clampedOpacity;
    slot.vertical = vertical;

    setThreeColor(slot.mat.color, color, 0x18b4e2);
    slot.mat.opacity = clampedOpacity;

    slot.mesh.position.set(x, vertical ? Math.max(0.8, y) : Math.max(0.18, y), z);
    slot.mesh.rotation.set(vertical ? 0 : -Math.PI * 0.5, 0, 0);
    slot.mesh.scale.setScalar(slot.startRadius);
    slot.mesh.visible = true;
  }

  function projectPopupBase(worldX, worldY, worldZ, offsetX, isBanner, width, height) {
    let px = width * 0.5;
    let py = height * 0.36;
    let visible = true;

    if (camera) {
      _proj.set(worldX, worldY, worldZ);
      _proj.project(camera);

      if (
        !Number.isFinite(_proj.x) ||
        !Number.isFinite(_proj.y) ||
        !Number.isFinite(_proj.z) ||
        _proj.z > 1 ||
        _proj.z < -1
      ) {
        if (isBanner) {
          px = width * 0.5;
          py = height * 0.34;
        } else {
          visible = false;
        }
      } else {
        px = (_proj.x * 0.5 + 0.5) * width + offsetX;
        py = (-_proj.y * 0.5 + 0.5) * height;
      }
    } else {
      px = width * 0.5 + offsetX;
      py = height * 0.42;
    }

    _screenPt.x = px;
    _screenPt.y = py;
    _screenPt.visible = visible;
    return _screenPt;
  }

  function hasPopupCollision(excludeSlot, px, py, myHalfW, isBanner, minGapY) {
    for (let i = 0; i < popups.length; i++) {
      const other = popups[i];
      if (!other.active || other === excludeSlot) continue;
      if (isBanner && !other.isBanner && other.baseScale < 1.05) continue;
      const otherHalfW = other.naturalW * other.baseScale * 0.5;
      const dx = Math.abs(other.screenX - px);
      const dy = Math.abs(other.screenY - py);
      if (dx < myHalfW + otherHalfW + 10 && dy < minGapY) {
        return true;
      }
    }
    return false;
  }

  function spawnPopup(
    worldX = 0,
    worldY = 1.8,
    worldZ = 0,
    text = '',
    color = '#23F0FF',
    scale = 1
  ) {
    if (!popupRoot || popups.length === 0) return;
    const str = String(text ?? '').trim();
    if (!str) return;

    // Deduplicate identical popup text emitted twice in the same 110ms window
    if (str === lastPopupText && elapsed - lastPopupAt < 0.11) {
      return;
    }
    lastPopupText = str;
    lastPopupAt = elapsed;

    let slot = null;
    for (let n = 0; n < MAX_POPUPS; n++) {
      const idx = (popupCursor + n) % MAX_POPUPS;
      if (!popups[idx].active) {
        slot = popups[idx];
        popupCursor = (idx + 1) % MAX_POPUPS;
        break;
      }
    }
    if (!slot) {
      slot = popups[popupCursor];
      popupCursor = (popupCursor + 1) % MAX_POPUPS;
    }

    const width = hostEl.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 390);
    const height = hostEl.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 844);

    const cssColor = toCssColor(color, '#23F0FF');
    const rawScale = Number.isFinite(scale) && scale > 0 ? Math.min(scale, 2.0) : 1;
    const isBanner = rawScale >= 1.24 || str.length >= 9;

    const el = slot.el;
    el.textContent = str;
    el.style.color = cssColor;
    el.style.textShadow = isMobile
      ? `0 2px 0 #0A0A0D, 0 -2px 0 #0A0A0D, 2px 0 0 #0A0A0D, -2px 0 0 #0A0A0D, 0 0 6px ${cssColor}`
      : `0 2px 0 #0A0A0D, 0 -2px 0 #0A0A0D, 2px 0 0 #0A0A0D, -2px 0 0 #0A0A0D, ` +
        `2px 2px 0 #0A0A0D, -2px 2px 0 #0A0A0D, 0 0 8px ${cssColor}`;

    // Measure unscaled layout width (+10px italic slant & outline buffer; fallback for headless)
    const measuredW = typeof el.offsetWidth === 'number' && el.offsetWidth > 4 ? el.offsetWidth + 10 : 0;
    const estW = Math.max(36, str.length * 15.8 + 18);
    const naturalW = measuredW || estW;

    // Fit baseScale cleanly inside viewport width even at elastic pop-in peak overshoot
    const peakMult = isBanner ? 1.14 : 1.22;
    const maxWidth = Math.max(120, width - 28);
    const fitScale = maxWidth / Math.max(1, naturalW * peakMult);
    const mobileBannerCap = isBanner && width <= 430 ? 1.28 : 2.0;
    const clampedBaseScale = Math.max(0.55, Math.min(rawScale, mobileBannerCap, fitScale));

    const safeWorldX = Number.isFinite(worldX) ? worldX : 0;
    const safeWorldY = Number.isFinite(worldY) ? worldY : 1.8;
    const safeWorldZ = Number.isFinite(worldZ) ? worldZ : 0;
    const offsetX = isBanner ? 0 : (Math.random() - 0.5) * 32;

    // Compute vertical stagger using actual clamped X & half-width so popups never overlap
    const basePt = projectPopupBase(safeWorldX, safeWorldY, safeWorldZ, offsetX, isBanner, width, height);
    const myHalfW = naturalW * clampedBaseScale * 0.5;
    const clampMinX = myHalfW + 12;
    const clampMaxX = width - myHalfW - 12;
    const startPx =
      clampMinX >= clampMaxX
        ? width * 0.5
        : Math.max(clampMinX, Math.min(clampMaxX, basePt.x));

    const minY = Math.min(112, height * 0.14);
    const maxY = height - 64;
    const stepY = isBanner ? 38 : 34;
    const basePy = Math.max(minY, Math.min(maxY, basePt.y));

    let chosenY = basePy;
    if (basePt.visible && hasPopupCollision(slot, startPx, chosenY, myHalfW, isBanner, stepY)) {
      let placed = false;
      // Prefer stacking cleanly upward while staying below the top HUD bar
      for (let k = 1; k <= 6; k++) {
        const upY = basePy - k * stepY;
        if (upY >= minY && !hasPopupCollision(slot, startPx, upY, myHalfW, isBanner, stepY)) {
          chosenY = upY;
          placed = true;
          break;
        }
      }
      // Fall back to stacking downward if upper space is occupied
      if (!placed) {
        for (let k = 1; k <= 4; k++) {
          const downY = basePy + k * stepY;
          if (downY <= maxY && !hasPopupCollision(slot, startPx, downY, myHalfW, isBanner, stepY)) {
            chosenY = downY;
            placed = true;
            break;
          }
        }
      }
      if (!placed) {
        chosenY = Math.max(minY, basePy - stepY);
      }
    }

    slot.active = true;
    slot.worldX = safeWorldX;
    slot.worldY = safeWorldY;
    slot.worldZ = safeWorldZ;
    slot.offsetX = offsetX;
    slot.offsetY = chosenY - basePt.y;
    slot.riseSpeed = isBanner ? 46 : 68;
    slot.age = 0;
    slot.life = isBanner ? 1.2 : 0.88;
    slot.baseScale = clampedBaseScale;
    slot.naturalW = naturalW;
    slot.isBanner = isBanner;

    el.style.visibility = 'visible';
    el.style.opacity = '1';

    // Immediately position so there's zero 1-frame flash at old coordinates
    updatePopupElement(slot, width, height);
  }

  function updatePopupElement(p, width, height) {
    const t = Math.min(1, p.age / p.life);
    const pt = projectPopupBase(p.worldX, p.worldY, p.worldZ, p.offsetX, p.isBanner, width, height);

    if (!pt.visible) {
      p.el.style.opacity = '0';
      return;
    }

    // Float smoothly upward in screen space with vertical stagger preserved
    let px = pt.x;
    let py = pt.y + p.offsetY - p.age * p.riseSpeed;

    // Snappy elastic pop-in + clean fade-out
    const peakOvershoot = p.isBanner ? 1.14 : 1.22;
    let animScale = 1;
    if (t < 0.16) {
      const k = t / 0.16;
      animScale = 0.48 + k * (peakOvershoot - 0.48);
    } else if (t < 0.32) {
      const k = (t - 0.16) / 0.16;
      animScale = peakOvershoot - k * (peakOvershoot - 1.0);
    } else if (t > 0.72) {
      const k = (t - 0.72) / 0.28;
      animScale = 1.0 - k * 0.14;
    }

    const maxAllowedWidth = Math.max(120, width - 24);
    const finalScale = Math.min(
      p.baseScale * animScale,
      maxAllowedWidth / Math.max(1, p.naturalW)
    );

    // Clamp horizontally by exact rendered half-width + 12px margin (zero edge clipping)
    const halfW = p.naturalW * finalScale * 0.5;
    const minX = halfW + 12;
    const maxX = width - halfW - 12;
    if (minX >= maxX) {
      px = width * 0.5;
    } else {
      px = Math.max(minX, Math.min(maxX, px));
    }

    const minY = Math.min(104, height * 0.13);
    const maxY = height - 56;
    py = Math.max(minY, Math.min(maxY, py));

    p.screenX = px;
    p.screenY = py;

    const alpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);

    p.el.style.opacity = alpha.toFixed(3);
    p.el.style.transform =
      `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) translate(-50%,-50%) scale(${finalScale.toFixed(3)})`;
  }

  // ---------------------------------------------------------------------------
  // Frame Update Loop (zero per-frame heap allocations)
  // ---------------------------------------------------------------------------
  function update(dt) {
    const step = Math.min(Math.max(dt || 0, 0), 0.05);
    if (step <= 0) return;
    elapsed += step;
    if (frenzySparkTimer > 0) {
      frenzySparkTimer = Math.max(0, frenzySparkTimer - step);
    }

    // 0. Update GPU radial edge screen-flash pulse
    if (flashActive && flashEl) {
      flashAge += step;
      if (flashAge >= flashDuration) {
        flashActive = false;
        flashEl.style.opacity = '0';
        flashEl.style.visibility = 'hidden';
      } else {
        const rem = 1 - flashAge / flashDuration;
        flashEl.style.opacity = (flashPeakOpacity * rem * rem).toFixed(3);
      }
    }

    // 0b. Restrained ambient acid-lime overdrive sparks streaking past the squad
    const driveLvl = getActiveDriveLevel();
    const isPlaying = !state || state.phase === 'playing';
    const ambientHeadroom = isMobile ? maxParticles - 55 : maxParticles - 110;
    if (driveLvl >= 1 && isPlaying && activeParticleCount < ambientHeadroom) {
      const interval = isMobile
        ? (driveLvl >= 2 ? 0.095 : 0.14)
        : (driveLvl >= 2 ? 0.055 : 0.088);
      driveSparkAccum += step;
      while (driveSparkAccum >= interval) {
        driveSparkAccum -= interval;
        const sx = (state && Number.isFinite(state.squadX) ? state.squadX : 0) + (Math.random() - 0.5) * 4.4;
        const sy = 0.25 + Math.random() * 1.3;
        const sz = -0.8 - Math.random() * 3.4;
        spawnParticle(
          sx,
          sy,
          sz,
          (Math.random() - 0.5) * 2.4,
          1.4 + Math.random() * 2.8,
          14.0 + Math.random() * 9.0,
          ACID_LIME_HEX,
          0.18 + Math.random() * 0.14,
          0.36 + Math.random() * 0.24,
          4.5,
          1.4,
          PARTICLE_KIND_SPARK,
          0.32,
          0.32,
          2.3,
          false
        );
      }
    } else {
      driveSparkAccum = 0;
    }

    // 1. Advance scheduled multi-stage bursts / victory confetti
    for (let i = 0; i < MAX_SCHEDULED; i++) {
      const s = scheduled[i];
      if (!s.active) continue;
      s.delay -= step;
      if (s.delay <= 0) {
        s.active = false;
        if (s.kind === 1) {
          confetti(s.x, s.y, s.z, s.count);
        } else {
          burst(s.x, s.y, s.z, s.color, s.count, s.speed);
          if (s.radius > 0) {
            shockwave(s.x, Math.max(0.24, s.y * 0.2), s.z, s.color, s.radius);
          }
          if (s.kind === 2) {
            screenFlash(s.color, 0.075, 0.08);
          }
        }
      }
    }

    // 2. Update 3D InstancedMesh particles
    if (activeParticleCount > 0) {
      for (let i = 0; i < maxParticles; i++) {
        if (pActive[i] === 0) continue;

        const age = pAge[i] + step;
        const life = pLife[i];
        if (age >= life) {
          pActive[i] = 0;
          activeParticleCount--;
          particleMesh.setMatrixAt(i, _zeroMat);
          particleMatrixDirty = true;
          continue;
        }
        pAge[i] = age;

        const drag = Math.exp(-pDrag[i] * step);
        let vx = pVx[i] * drag;
        let vy = (pVy[i] - pGravity[i] * step) * drag;
        let vz = pVz[i] * drag;

        // Fluttering confetti sway
        if (pKind[i] === PARTICLE_KIND_CONFETTI) {
          vx += Math.sin(age * 8.5 + i * 1.7) * 3.4 * step;
          vz += Math.cos(age * 7.2 + i * 1.3) * 2.4 * step;
        }

        let x = pX[i] + vx * step;
        let y = pY[i] + vy * step;
        let z = pZ[i] + vz * step;

        // Crisp bounce off the bridge road deck
        if (pBounce[i] === 1 && y < 0.12 && vy < 0) {
          y = 0.12;
          vy = -vy * 0.42;
          vx *= 0.72;
          vz *= 0.72;
        }

        pVx[i] = vx;
        pVy[i] = vy;
        pVz[i] = vz;
        pX[i] = x;
        pY[i] = y;
        pZ[i] = z;

        pRx[i] += pVrx[i] * step;
        pRy[i] += pVry[i] * step;
        pRz[i] += pVrz[i] * step;

        const t = age / life;
        let sCurve;
        if (t < 0.1) {
          sCurve = 0.55 + (t / 0.1) * 0.45;
        } else {
          const rem = 1 - (t - 0.1) / 0.9;
          sCurve = rem * rem;
        }
        const sc = pScale0[i] * sCurve;

        _pos.set(x, y, z);
        _euler.set(pRx[i], pRy[i], pRz[i]);
        _quat.setFromEuler(_euler);
        _scale.set(sc * pAspectX[i], sc * pAspectY[i], sc * pAspectZ[i]);
        _mat.compose(_pos, _quat, _scale);
        particleMesh.setMatrixAt(i, _mat);
        particleMatrixDirty = true;
      }
    }

    if (particleMatrixDirty) {
      particleMesh.instanceMatrix.needsUpdate = true;
      particleMatrixDirty = false;
    }
    if (particleColorDirty && particleMesh.instanceColor) {
      particleMesh.instanceColor.needsUpdate = true;
      particleColorDirty = false;
    }

    // 3. Update 3D muzzle flashes
    if (activeMuzzleCount > 0) {
      for (let i = 0; i < maxMuzzleFlashes; i++) {
        if (mActive[i] === 0) continue;

        const age = mAge[i] + step;
        const life = mLife[i];
        if (age >= life) {
          mActive[i] = 0;
          activeMuzzleCount--;
          muzzleMesh.setMatrixAt(i, _zeroMat);
          muzzleMatrixDirty = true;
          continue;
        }
        mAge[i] = age;

        const rem = 1 - age / life;
        const sc = mScale0[i] * (0.25 + rem * 0.95);
        _pos.set(mX[i], mY[i], mZ[i]);
        _euler.set(0, 0, mRoll[i] + age * 14);
        _quat.setFromEuler(_euler);
        _scale.set(sc, sc, sc * 1.9);
        _mat.compose(_pos, _quat, _scale);
        muzzleMesh.setMatrixAt(i, _mat);
        muzzleMatrixDirty = true;
      }
    }

    if (muzzleMatrixDirty) {
      muzzleMesh.instanceMatrix.needsUpdate = true;
      muzzleMatrixDirty = false;
    }
    if (muzzleColorDirty && muzzleMesh.instanceColor) {
      muzzleMesh.instanceColor.needsUpdate = true;
      muzzleColorDirty = false;
    }

    // 4. Update expanding 3D shockwave rings
    for (let i = 0; i < maxShockwaves; i++) {
      const sw = shockwaves[i];
      if (!sw.active) continue;

      sw.age += step;
      if (sw.age >= sw.life) {
        sw.active = false;
        sw.mesh.visible = false;
        sw.mat.opacity = 0;
        continue;
      }

      const t = sw.age / sw.life;
      const easeOut = 1 - (1 - t) * (1 - t) * (1 - t);
      const radius = sw.startRadius + (sw.maxRadius - sw.startRadius) * easeOut;
      sw.mesh.scale.setScalar(radius);
      sw.mat.opacity = sw.maxOpacity * Math.pow(1 - t, 1.65);
    }

    // 5. Update 2D projected floating DOM popups (read layout dimensions once)
    if (popupRoot && popups.length > 0) {
      let anyActive = false;
      for (let i = 0; i < MAX_POPUPS; i++) {
        if (popups[i].active) {
          anyActive = true;
          break;
        }
      }
      if (anyActive) {
        const width = hostEl.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 390);
        const height = hostEl.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 844);

        for (let i = 0; i < MAX_POPUPS; i++) {
          const p = popups[i];
          if (!p.active) continue;

          p.age += step;
          if (p.age >= p.life) {
            p.active = false;
            p.el.style.opacity = '0';
            p.el.style.visibility = 'hidden';
            p.el.style.transform = 'translate3d(-9999px,-9999px,0)';
            continue;
          }
          updatePopupElement(p, width, height);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // EventBus Auto-Subscriptions
  // ---------------------------------------------------------------------------
  const subscriptions = [];

  function subscribe(eventName, handler) {
    if (!events || typeof events.on !== 'function') return;
    const unsub = events.on(eventName, handler);
    subscriptions.push({ eventName, handler, unsub });
  }

  // gate:hit — crisp spark on shootable gates (throttled)
  subscribe('gate:hit', (payload) => {
    if (elapsed - lastGateHitAt < (isMobile ? 0.065 : 0.04)) return;
    lastGateHitAt = elapsed;
    extractPos(payload, 0, 1.6, -12, _eventPos);
    const col =
      payload && payload.color !== undefined
        ? payload.color
        : payload && (payload.isPositive || (typeof payload.value === 'number' && payload.value >= 0))
          ? 0x14aae0
          : 0xc92244;
    burst(_eventPos.x, _eventPos.y, _eventPos.z + 0.35, col, 5, 7.0);
    if (!isMobile && getActiveDriveLevel() >= 1) {
      spawnLimeSparks(_eventPos.x, _eventPos.y, _eventPos.z + 0.35, 2, 9.0);
    }
  });

  // gate:flip — red -> blue celebration (crisp, zero white washout)
  subscribe('gate:flip', (payload) => {
    extractPos(payload, 0, 1.6, -12, _eventPos);
    const col = payload && payload.color !== undefined ? payload.color : 0x16b6e8;
    burst(_eventPos.x, _eventPos.y, _eventPos.z, col, 24, 12.2);
    burst(_eventPos.x, _eventPos.y, _eventPos.z, 0x8ea6be, 10, 9.2);
    if (getActiveDriveLevel() >= 1) {
      spawnLimeSparks(_eventPos.x, _eventPos.y, _eventPos.z, 6, 12.5);
    }
    shockwave(_eventPos.x, 0.24, _eventPos.z, col, 5.0, { opacity: 0.38 });
    shockwave(_eventPos.x, _eventPos.y, _eventPos.z, col, 3.2, {
      vertical: true,
      duration: 0.3,
      opacity: 0.26,
    });
    screenFlash(toCssColor(col, '#18B8E8'), 0.075, 0.08);

    let label = '';
    if (payload && (payload.text || payload.label)) {
      label = String(payload.text || payload.label);
    } else if (payload && typeof payload.value === 'number') {
      const v = Math.round(payload.value);
      label = v >= 0 ? `+${Math.max(1, v)}!` : `${v}`;
    } else {
      label = '+1!';
    }
    spawnPopup(_eventPos.x, _eventPos.y + 1.1, _eventPos.z, label, toCssColor(col, '#23F0FF'), 1.18);
  });

  // gate:trigger — player walks through a gate (+25!, ×2!, -12, etc.)
  subscribe('gate:trigger', (payload) => {
    extractPos(payload, 0, 1.5, 0, _eventPos);
    const type = payload && payload.type ? payload.type : '';
    const rawVal = payload && typeof payload.value === 'number' ? payload.value : null;
    const rawDelta = payload && typeof payload.delta === 'number' ? payload.delta : null;

    let isPositive = true;
    if (payload && typeof payload.isPositive === 'boolean') {
      isPositive = payload.isPositive;
    } else if (type === 'mult' && rawVal !== null) {
      isPositive = rawVal >= 1;
    } else if (rawDelta !== null) {
      isPositive = rawDelta >= 0;
    } else if (rawVal !== null) {
      isPositive = rawVal >= 0;
    }

    const col =
      payload && payload.color !== undefined
        ? payload.color
        : type === 'meme'
          ? 0xdba022
          : isPositive
            ? 0x16b4e6
            : 0xc8203c;

    burst(_eventPos.x, _eventPos.y, _eventPos.z, col, isPositive ? 22 : 18, 10.8);
    if (isPositive && getActiveDriveLevel() >= 1) {
      spawnLimeSparks(_eventPos.x, _eventPos.y, _eventPos.z, 5, 12.2);
    }
    shockwave(_eventPos.x, 0.22, _eventPos.z, col, isPositive ? 4.4 : 3.4, { opacity: 0.36 });
    if (isPositive && (type === 'mult' || (rawVal !== null && rawVal >= 12))) {
      screenFlash(toCssColor(col, '#18B8E8'), 0.06, 0.075);
    }

    if (payload && payload.noPopup) return;
    if (type === 'meme') return; // buff:trigger emits the dedicated meme popup

    let label = '';
    if (payload && (payload.text || payload.label)) {
      label = String(payload.text || payload.label);
    } else if (type === 'mult' && rawVal !== null) {
      label = rawVal >= 1 ? `×${rawVal}!` : `÷${Math.round(1 / Math.max(0.1, rawVal))}`;
    } else if (rawVal !== null && rawVal !== 0) {
      const v = Math.round(rawVal);
      label = v > 0 ? `+${v}!` : `${v}`;
    } else if (rawDelta !== null && rawDelta !== 0) {
      const v = Math.round(rawDelta);
      label = v > 0 ? `+${v}!` : `${v}`;
    }

    if (label) {
      const scale = type === 'mult' || (rawVal !== null && Math.abs(rawVal) >= 15) ? 1.32 : 1.14;
      spawnPopup(
        _eventPos.x,
        _eventPos.y + 1.2,
        _eventPos.z,
        label,
        toCssColor(col, isPositive ? '#23F0FF' : '#FF2B55'),
        scale
      );
    }
  });

  // barrel:hit — dark rubber + amber spark chip feedback (throttled)
  subscribe('barrel:hit', (payload) => {
    if (elapsed - lastBarrelHitAt < (isMobile ? 0.065 : 0.04)) return;
    lastBarrelHitAt = elapsed;
    extractPos(payload, 0, 1.1, -15, _eventPos);
    if (isMobile) {
      burst(_eventPos.x, _eventPos.y, _eventPos.z + 0.5, AMBER_SPARK_HEX, 6, 8.2);
    } else {
      burst(_eventPos.x, _eventPos.y, _eventPos.z + 0.5, RUBBER_HEX, 4, 7.0);
      burst(_eventPos.x, _eventPos.y, _eventPos.z + 0.5, AMBER_SPARK_HEX, 3, 8.6);
      if (getActiveDriveLevel() >= 1) {
        spawnLimeSparks(_eventPos.x, _eventPos.y, _eventPos.z + 0.5, 2, 10.0);
      }
    }
  });

  // barrel:break — tactile dark rubber/gunmetal debris + rich gold/amber sparks!
  subscribe('barrel:break', (payload) => {
    extractPos(payload, 0, 1.1, -12, _eventPos);
    const col = payload && payload.color !== undefined ? payload.color : AMBER_SPARK_HEX;

    burst(_eventPos.x, _eventPos.y, _eventPos.z, RUBBER_HEX, 20, 13.8);
    burst(_eventPos.x, _eventPos.y + 0.15, _eventPos.z, GUNMETAL_HEX, 10, 12.6);
    burst(_eventPos.x, _eventPos.y + 0.25, _eventPos.z, col, 22, 15.8);
    burst(_eventPos.x, _eventPos.y + 0.3, _eventPos.z, 0xd8521c, 10, 13.2);
    if (getActiveDriveLevel() >= 1) {
      spawnLimeSparks(_eventPos.x, _eventPos.y + 0.3, _eventPos.z, 8, 14.8);
    }
    shockwave(_eventPos.x, 0.24, _eventPos.z, col, 5.8, { opacity: 0.4 });
    shockwave(_eventPos.x, _eventPos.y + 0.4, _eventPos.z, 0xdba022, 3.8, {
      vertical: true,
      duration: 0.3,
      opacity: 0.26,
    });
    screenFlash('#E88D1A', 0.09, 0.085);

    const hasWeapon = !!(payload && (payload.weaponId || payload.rewardWeaponId || payload.weapon));
    const text = payload && payload.text ? String(payload.text) : 'БУМ!';
    spawnPopup(
      _eventPos.x,
      _eventPos.y + (hasWeapon ? 0.9 : 1.5),
      _eventPos.z,
      text,
      '#FFAF2D',
      hasWeapon ? 1.12 : 1.32
    );
  });

  // enemy:kill — rich dark crimson + gunmetal armor debris + bomber blast
  subscribe('enemy:kill', (payload) => {
    extractPos(payload, 0, 0.95, -10, _eventPos);
    const type = payload && payload.type ? payload.type : 'runner';
    const isBomber = type === 'bomber' || !!(payload && (payload.isBomber || payload.aoe));
    const isHeavy = type === 'heavy';
    const col = payload && payload.color !== undefined ? payload.color : CRIMSON_HEX;
    const driveLvl = getActiveDriveLevel();

    if (isBomber) {
      burst(_eventPos.x, _eventPos.y + 0.2, _eventPos.z, 0xdc4a18, 20, 15.8);
      burst(_eventPos.x, _eventPos.y + 0.2, _eventPos.z, AMBER_SPARK_HEX, 12, 13.8);
      burst(_eventPos.x, _eventPos.y + 0.1, _eventPos.z, RUBBER_HEX, 10, 12.2);
      if (driveLvl >= 1) {
        spawnLimeSparks(_eventPos.x, _eventPos.y + 0.3, _eventPos.z, 6, 14.0);
      }
      shockwave(_eventPos.x, 0.22, _eventPos.z, 0xe8641e, 5.4, { opacity: 0.4 });
      screenFlash('#E86818', 0.07, 0.075);
      spawnPopup(_eventPos.x, _eventPos.y + 1.3, _eventPos.z, 'БУМ!', '#FFAF2D', 1.24);
      return;
    }

    burst(_eventPos.x, _eventPos.y, _eventPos.z, col, isHeavy ? 15 : 9, isHeavy ? 12.8 : 10.2);
    burst(_eventPos.x, _eventPos.y + 0.1, _eventPos.z, GUNMETAL_HEX, isHeavy ? 10 : 4, isHeavy ? 11.4 : 8.8);
    if (isHeavy) {
      burst(_eventPos.x, _eventPos.y + 0.25, _eventPos.z, AMBER_SPARK_HEX, 6, 12.2);
    }
    if (driveLvl >= 1) {
      spawnLimeSparks(_eventPos.x, _eventPos.y + 0.15, _eventPos.z, isHeavy ? 5 : 2, 12.0);
    }
    if (isHeavy) {
      shockwave(_eventPos.x, 0.2, _eventPos.z, col, 4.0, { opacity: 0.36 });
      const pts = payload && typeof payload.coins === 'number' ? `+${payload.coins}` : '+5!';
      spawnPopup(_eventPos.x, _eventPos.y + 1.3, _eventPos.z, pts, '#FFAF2D', 1.05);
    } else if (elapsed - lastKillPopupAt >= 0.17) {
      lastKillPopupAt = elapsed;
      const pts = payload && typeof payload.coins === 'number' && payload.coins > 0
        ? `+${payload.coins}`
        : '+1';
      spawnPopup(
        _eventPos.x,
        _eventPos.y + 1.05,
        _eventPos.z,
        pts,
        driveLvl >= 1 ? ACID_LIME_CSS : '#FCFCFF',
        0.86
      );
    }
  });

  // boss:spawn — dramatic crimson-steel arena shockwave
  subscribe('boss:spawn', (payload) => {
    extractPos(payload, 0, 2.2, -24, _eventPos);
    burst(_eventPos.x, _eventPos.y, _eventPos.z, CRIMSON_HEX, 24, 14.5);
    burst(_eventPos.x, _eventPos.y, _eventPos.z, GUNMETAL_HEX, 12, 12.0);
    shockwave(_eventPos.x, 0.26, _eventPos.z, 0xc81e38, 8.2, { opacity: 0.4 });
    screenFlash('#B81D36', 0.08, 0.09);
  });

  // boss:hit — amber sparks + gunmetal armor chips (throttled)
  subscribe('boss:hit', (payload) => {
    if (elapsed - lastBossHitAt < (isMobile ? 0.07 : 0.045)) return;
    lastBossHitAt = elapsed;
    extractPos(payload, 0, 2.0, -22, _eventPos);
    if (isMobile) {
      burst(_eventPos.x, _eventPos.y, _eventPos.z + 1.2, AMBER_SPARK_HEX, 6, 10.2);
    } else {
      burst(_eventPos.x, _eventPos.y, _eventPos.z + 1.2, AMBER_SPARK_HEX, 4, 10.2);
      burst(_eventPos.x, _eventPos.y, _eventPos.z + 1.2, GUNMETAL_HEX, 2, 8.6);
      if (getActiveDriveLevel() >= 1) {
        spawnLimeSparks(_eventPos.x, _eventPos.y, _eventPos.z + 1.2, 2, 11.5);
      }
    }
  });

  // boss:phase — rage phase blast!
  subscribe('boss:phase', (payload) => {
    extractPos(payload, 0, 2.4, -24, _eventPos);
    burst(_eventPos.x, _eventPos.y, _eventPos.z, 0xd42c82, 24, 16.5);
    burst(_eventPos.x, _eventPos.y, _eventPos.z, CRIMSON_HEX, 20, 14.5);
    burst(_eventPos.x, _eventPos.y, _eventPos.z, GUNMETAL_HEX, 12, 12.5);
    shockwave(_eventPos.x, 0.28, _eventPos.z, 0xd42c82, 8.4, { opacity: 0.4 });
    shockwave(_eventPos.x, _eventPos.y, _eventPos.z, CRIMSON_HEX, 6.0, {
      vertical: true,
      duration: 0.42,
      opacity: 0.28,
    });
    screenFlash('#C82874', 0.095, 0.09);
    const text = payload && payload.text ? String(payload.text) : 'ЯРОСТЬ БОССА!';
    spawnPopup(_eventPos.x, _eventPos.y + 1.8, _eventPos.z, text, '#FF48B9', 1.38);
  });

  // boss:kill — epic grounded 5-burst chain detonation + warm gold flash + confetti!
  subscribe('boss:kill', (payload) => {
    extractPos(payload, 0, 2.2, -22, _eventPos);
    const bx = _eventPos.x;
    const by = _eventPos.y;
    const bz = _eventPos.z;

    burst(bx, by, bz, 0xdba022, 36, 19.5);
    burst(bx, by + 0.3, bz, GUNMETAL_HEX, 26, 16.5);
    burst(bx, by + 0.4, bz, CRIMSON_HEX, 28, 17.5);
    burst(bx, by + 0.2, bz, 0xd42c82, 20, 16.8);
    spawnLimeSparks(bx, by + 0.5, bz, 12, 18.0);
    shockwave(bx, 0.28, bz, 0xe8a422, 10.5, { duration: 0.55, opacity: 0.42 });
    shockwave(bx, by, bz, 0x18b4e2, 7.2, { vertical: true, duration: 0.45, opacity: 0.28 });
    screenFlash('#F2B233', 0.12, 0.1);

    // 4 staggered follow-up chain bursts (total 5-burst chain detonation!)
    scheduleEffect(0.14, 0, bx - 1.8, by + 0.6, bz + 0.9, AMBER_SPARK_HEX, 28, 16.8, 7.6);
    scheduleEffect(0.28, 0, bx + 2.0, by + 0.9, bz - 0.5, 0xd42c82, 28, 17.2, 8.2);
    scheduleEffect(0.42, 2, bx - 0.6, by + 1.3, bz + 0.4, ACID_LIME_HEX, 28, 17.8, 8.8);
    scheduleEffect(0.56, 2, bx + 0.6, by + 1.4, bz - 0.3, 0x18b4e2, 32, 18.8, 9.6);
    scheduleEffect(0.26, 1, bx, by + 2.8, Math.max(-14, bz * 0.5), 0xffffff, 85, 0, 0);
    scheduleEffect(0.62, 1, bx, by + 3.4, Math.max(-10, bz * 0.35), 0xffffff, 65, 0, 0);

    const text = payload && payload.text ? String(payload.text) : 'БОСС ПОВЕРЖЕН!';
    spawnPopup(bx, by + 2.2, bz, text, '#FFD84D', 1.5);
  });

  // weapon:pickup — rich satin gold burst + restrained edge flash + bold popup!
  subscribe('weapon:pickup', (payload) => {
    extractPos(payload, 0, 1.5, 0, _eventPos);
    const weaponId =
      (payload && (payload.weaponId || payload.id || (payload.weapon && payload.weapon.id))) || '';
    const customLabel =
      payload && (payload.ruName || payload.label || (payload.weapon && payload.weapon.ruName));
    const label = customLabel
      ? `${formatRussianUpper(customLabel).replace(/!+$/, '')}!`
      : WEAPON_LABELS[weaponId] || 'НОВОЕ ОРУЖИЕ!';

    const cssCol =
      payload && payload.color !== undefined
        ? toCssColor(payload.color, '#FFD84D')
        : WEAPON_COLORS[weaponId] || '#FFD84D';

    burst(_eventPos.x, _eventPos.y + 0.4, _eventPos.z, 0xdba022, 24, 14.5);
    burst(_eventPos.x, _eventPos.y + 0.4, _eventPos.z, cssCol, 16, 13.0);
    burst(_eventPos.x, _eventPos.y + 0.2, _eventPos.z, GUNMETAL_HEX, 8, 11.2);
    if (getActiveDriveLevel() >= 1) {
      spawnLimeSparks(_eventPos.x, _eventPos.y + 0.4, _eventPos.z, 8, 14.2);
    }
    shockwave(_eventPos.x, 0.24, _eventPos.z, 0xe0a424, 5.8, { opacity: 0.4 });
    shockwave(_eventPos.x, _eventPos.y + 0.5, _eventPos.z, cssCol, 4.0, {
      vertical: true,
      duration: 0.34,
      opacity: 0.26,
    });
    screenFlash('#D4A024', 0.09, 0.085);
    spawnPopup(_eventPos.x, _eventPos.y + 1.8, _eventPos.z, label, cssCol, 1.38);
  });

  // buff:trigger — Vibe-Gradient meme buff activation!
  subscribe('buff:trigger', (payload) => {
    extractPos(payload, 0, 1.6, 0, _eventPos);
    const buffId = (payload && (payload.buffId || payload.id || payload.type)) || '';
    if (buffId === 'frenzy_x3') {
      frenzySparkTimer = Math.max(frenzySparkTimer, 8.0);
    }
    const customLabel = payload && (payload.ruName || payload.label || payload.name || payload.text);
    const label = customLabel
      ? `${formatRussianUpper(customLabel).replace(/!+$/, '')}!`
      : BUFF_LABELS[buffId] || 'СУПЕР БАФФ!';

    const cssCol =
      payload && payload.color !== undefined
        ? toCssColor(payload.color, '#FF48B9')
        : BUFF_COLORS[buffId] || '#FF48B9';

    burst(_eventPos.x, _eventPos.y + 0.3, _eventPos.z, 0x16b4e6, 18, 13.2);
    burst(_eventPos.x, _eventPos.y + 0.3, _eventPos.z, 0xd83286, 18, 14.0);
    spawnLimeSparks(_eventPos.x, _eventPos.y + 0.5, _eventPos.z, 8, 13.5);
    shockwave(_eventPos.x, 0.24, _eventPos.z, cssCol, 5.8, { opacity: 0.38 });
    shockwave(_eventPos.x, _eventPos.y + 0.4, _eventPos.z, ACID_LIME_HEX, 4.2, {
      vertical: true,
      duration: 0.34,
      opacity: 0.26,
    });
    screenFlash(buffId === 'frenzy_x3' ? ACID_LIME_CSS : cssCol, 0.085, 0.085);
    spawnPopup(_eventPos.x, _eventPos.y + 1.9, _eventPos.z, label, cssCol, 1.4);
  });

  // drive:up / drive:down — Acid-Lime Drive Overdrive ignition!
  subscribe('drive:up', (payload) => {
    const lvl =
      payload && typeof payload.level === 'number'
        ? payload.level
        : payload && typeof payload.driveLevel === 'number'
          ? payload.driveLevel
          : 1;
    setDriveLevel(Math.max(1, lvl));
    const sx = state && Number.isFinite(state.squadX) ? state.squadX : 0;
    extractPos(payload, sx, 1.4, 0, _eventPos);
    spawnLimeSparks(_eventPos.x, _eventPos.y, _eventPos.z, lvl >= 2 ? 22 : 16, lvl >= 2 ? 15.0 : 12.8);
    burst(_eventPos.x, _eventPos.y, _eventPos.z, 0x16b4e6, 10, 11.0);
    shockwave(_eventPos.x, 0.24, _eventPos.z, ACID_LIME_HEX, lvl >= 2 ? 6.2 : 5.0, { opacity: 0.38 });
    shockwave(_eventPos.x, _eventPos.y + 0.4, _eventPos.z, ACID_LIME_HEX, 3.8, {
      vertical: true,
      duration: 0.32,
      opacity: 0.24,
    });
    screenFlash(ACID_LIME_CSS, lvl >= 2 ? 0.1 : 0.075, 0.085);
    const label =
      (payload && (payload.label || payload.text)) ||
      (lvl >= 2 ? 'ТУРБО-ДРАЙВ!' : 'ДРАЙВ!');
    spawnPopup(_eventPos.x, _eventPos.y + 1.9, _eventPos.z, label, ACID_LIME_CSS, 1.36);
  });

  subscribe('drive:down', () => {
    eventDriveLevel = 0;
  });

  subscribe('game:start', () => {
    eventDriveLevel = 0;
    frenzySparkTimer = 0;
  });

  // player:hit — tactical cobalt + gunmetal armor pop feedback
  subscribe('player:hit', (payload) => {
    extractPos(payload, 0, 1.0, 0, _eventPos);
    burst(_eventPos.x, _eventPos.y, _eventPos.z, 0x1a5fd1, 9, 7.2);
    burst(_eventPos.x, _eventPos.y, _eventPos.z, GUNMETAL_HEX, 5, 6.0);
  });

  // level:complete — joyous Victory confetti shower!
  subscribe('level:complete', (payload) => {
    extractPos(payload, 0, 4.2, -6, _eventPos);
    confetti(_eventPos.x, Math.max(3.6, _eventPos.y), _eventPos.z, 85);
    shockwave(_eventPos.x, 0.26, 0, 0x18b4e2, 7.5, { duration: 0.5, opacity: 0.38 });
    scheduleEffect(0.42, 1, _eventPos.x, 4.6, -4, 0xffffff, 70, 0, 0);
  });

  // shoot — optional throttled warm amber muzzleFlash when emitted with coordinates
  subscribe('shoot', (payload) => {
    if (!payload || typeof payload !== 'object') return;
    if (
      payload.x === undefined &&
      payload.pos === undefined &&
      payload.position === undefined
    ) {
      return;
    }
    if (elapsed - lastShootFlashAt < (isMobile ? 0.075 : 0.045)) return;
    lastShootFlashAt = elapsed;
    extractPos(payload, 0, 1.1, -0.6, _eventPos);
    muzzleFlash(_eventPos.x, _eventPos.y, _eventPos.z, payload.color ?? AMBER_SPARK_HEX);
  });

  // popup — generic floating text popup event
  subscribe('popup', (payload) => {
    if (!payload) return;
    if (typeof payload === 'string') {
      spawnPopup(0, 2.2, 0, payload, '#23F0FF', 1.15);
      return;
    }
    extractPos(payload, 0, 2.0, 0, _eventPos);
    const text = payload.text ?? payload.label ?? payload.msg ?? '';
    const color = payload.color ?? '#23F0FF';
    const scale = typeof payload.scale === 'number' ? payload.scale : 1.1;
    spawnPopup(_eventPos.x, _eventPos.y, _eventPos.z, text, color, scale);
  });

  // ---------------------------------------------------------------------------
  // Reset & Dispose
  // ---------------------------------------------------------------------------
  function reset() {
    for (let i = 0; i < maxParticles; i++) {
      if (pActive[i] !== 0) {
        pActive[i] = 0;
        particleMesh.setMatrixAt(i, _zeroMat);
      }
    }
    activeParticleCount = 0;
    pCursor = 0;
    particleMesh.instanceMatrix.needsUpdate = true;
    particleMatrixDirty = false;

    for (let i = 0; i < maxMuzzleFlashes; i++) {
      if (mActive[i] !== 0) {
        mActive[i] = 0;
        muzzleMesh.setMatrixAt(i, _zeroMat);
      }
    }
    activeMuzzleCount = 0;
    mCursor = 0;
    muzzleMesh.instanceMatrix.needsUpdate = true;
    muzzleMatrixDirty = false;

    for (let i = 0; i < maxShockwaves; i++) {
      const sw = shockwaves[i];
      sw.active = false;
      sw.age = 0;
      sw.mesh.visible = false;
      sw.mat.opacity = 0;
    }
    shockwaveCursor = 0;

    for (let i = 0; i < popups.length; i++) {
      const p = popups[i];
      p.active = false;
      p.age = 0;
      p.offsetY = 0;
      p.screenX = 0;
      p.screenY = 0;
      p.el.style.opacity = '0';
      p.el.style.visibility = 'hidden';
      p.el.style.transform = 'translate3d(-9999px,-9999px,0)';
    }
    popupCursor = 0;

    for (let i = 0; i < MAX_SCHEDULED; i++) {
      scheduled[i].active = false;
    }

    if (flashEl) {
      flashActive = false;
      flashAge = 0;
      flashEl.style.opacity = '0';
      flashEl.style.visibility = 'hidden';
    }

    lastGateHitAt = -1;
    lastBarrelHitAt = -1;
    lastBossHitAt = -1;
    lastKillPopupAt = -1;
    lastShootFlashAt = -1;
    lastPopupText = '';
    lastPopupAt = -1;
    eventDriveLevel = 0;
    frenzySparkTimer = 0;
    driveSparkAccum = 0;
  }

  function dispose() {
    reset();

    for (let i = 0; i < subscriptions.length; i++) {
      const sub = subscriptions[i];
      if (typeof sub.unsub === 'function') {
        sub.unsub();
      } else if (events && typeof events.off === 'function') {
        events.off(sub.eventName, sub.handler);
      }
    }
    subscriptions.length = 0;

    if (rootGroup.parent) {
      rootGroup.parent.remove(rootGroup);
    }

    particleGeo.dispose();
    particleMat.dispose();
    muzzleGeo.dispose();
    muzzleMat.dispose();
    shockwaveGeo.dispose();
    for (let i = 0; i < shockwaves.length; i++) {
      shockwaves[i].mat.dispose();
    }

    if (popupRoot && popupRoot.parentNode) {
      popupRoot.parentNode.removeChild(popupRoot);
    }
    popupRoot = null;
    flashEl = null;
    popups.length = 0;
  }

  function getStats() {
    return {
      isMobile,
      maxParticles,
      activeParticles: activeParticleCount,
      maxMuzzleFlashes,
      activeMuzzles: activeMuzzleCount,
      maxShockwaves,
    };
  }

  return {
    update,
    burst,
    muzzleFlash,
    shockwave,
    spawnPopup,
    confetti,
    screenFlash,
    setDriveLevel,
    getStats,
    reset,
    dispose,
  };
}
