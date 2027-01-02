// Throne Rush («Война за трон») — Mobile-First 60 FPS Three.js Scene, Warm Isometric 3/4 Camera & DPR Governor
import * as THREE from '../vendor/three.module.min.js';

const MOBILE_DPR_STEPS = [1.25, 1.0, 0.85];
const DESKTOP_MAX_DPR = 2;
const LOW_FPS_THRESHOLD = 45;
const LOW_FPS_HOLD_SEC = 1.2;
const HIGH_FPS_THRESHOLD = 57;
const HIGH_FPS_HOLD_SEC = 3.5;

export function detectPerfProfile() {
  const hasWindow = typeof window !== 'undefined';
  const hasNavigator = typeof navigator !== 'undefined';

  // Explicit URL override (?quality=mobile | ?quality=desktop)
  let qualityOverride = null;
  if (hasWindow && window.location && typeof window.location.search === 'string') {
    try {
      const params = new URLSearchParams(window.location.search);
      const q = (params.get('quality') || '').trim().toLowerCase();
      if (q === 'mobile') qualityOverride = true;
      else if (q === 'desktop') qualityOverride = false;
    } catch {
      // ignore malformed URL query
    }
  }

  let isMobile = false;
  if (qualityOverride !== null) {
    isMobile = qualityOverride;
  } else {
    const tgPlatform = (
      (hasWindow &&
        window.Telegram &&
        window.Telegram.WebApp &&
        window.Telegram.WebApp.platform) ||
      ''
    )
      .toString()
      .trim()
      .toLowerCase();
    const isTgMobile = tgPlatform === 'android' || tgPlatform === 'ios';

    const ua =
      hasNavigator && typeof navigator.userAgent === 'string'
        ? navigator.userAgent
        : '';
    const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

    const maxTouchPoints =
      hasNavigator && Number.isFinite(navigator.maxTouchPoints)
        ? navigator.maxTouchPoints
        : 0;
    const minDim = hasWindow
      ? Math.min(window.innerWidth || 0, window.innerHeight || 0)
      : 0;
    const isTouchCompact = maxTouchPoints > 0 && minDim > 0 && minDim <= 900;

    isMobile = isTgMobile || isMobileUa || isTouchCompact;
  }

  const tier = isMobile ? 'mobile' : 'desktop';
  const dprCap = isMobile ? MOBILE_DPR_STEPS[0] : DESKTOP_MAX_DPR;
  const nativeDpr =
    hasWindow && Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0
      ? window.devicePixelRatio
      : 1;
  const dpr = Math.min(nativeDpr, dprCap);

  const profile = { isMobile, tier, dpr, dprCap };
  if (hasWindow) {
    window.__TR_PERF__ = profile;
  }
  return profile;
}

// Populate window.__TR_PERF__ immediately at module load so sibling modules can read it at any time
detectPerfProfile();

export function createScene(containerEl, events) {
  const perfProfile = detectPerfProfile();
  const isMobile = perfProfile.isMobile;
  const perfTier = perfProfile.tier;

  // Dynamic DPR Governor state (mobile: 1.25 -> 1.0 -> 0.85, desktop: capped at 2)
  let dprStepIndex = 0;
  let currentDprCap = isMobile ? MOBILE_DPR_STEPS[0] : DESKTOP_MAX_DPR;
  let lowFpsAccum = 0;
  let highFpsAccum = 0;

  function getNativeDpr() {
    return typeof window !== 'undefined' &&
      Number.isFinite(window.devicePixelRatio) &&
      window.devicePixelRatio > 0
      ? window.devicePixelRatio
      : 1;
  }

  function getEffectivePixelRatio() {
    return Math.min(getNativeDpr(), currentDprCap);
  }

  function syncGlobalPerf() {
    if (typeof window !== 'undefined') {
      const effectiveDpr = getEffectivePixelRatio();
      window.__TR_PERF__ = {
        isMobile,
        tier: perfTier,
        dpr: effectiveDpr,
        dprCap: currentDprCap,
      };
    }
  }

  // --- WebGLRenderer (Mobile-First 60 FPS) ---
  const renderer = new THREE.WebGLRenderer({
    antialias: !isMobile,
    powerPreference: 'high-performance',
    precision: isMobile ? 'mediump' : 'highp',
    alpha: false,
  });
  renderer.setPixelRatio(getEffectivePixelRatio());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = !isMobile;
  if (!isMobile) {
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }

  const canvas = renderer.domElement;
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.touchAction = 'none';

  if (containerEl && typeof containerEl.appendChild === 'function') {
    containerEl.appendChild(canvas);
  }

  // --- Scene & Warm Sunlit Canyon Backdrop / Subtle Distant Fog ---
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9a7863);
  scene.fog = new THREE.Fog(0xbda088, 78, 155);

  // --- Lightweight Procedural Warm Studio PMREM (zero draw calls/frame; gives gold crowns/steel crisp glint) ---
  let envRenderTarget = null;
  function buildWarmEnvironment() {
    if (typeof THREE.PMREMGenerator !== 'function') return null;
    const prevToneMapping = renderer.toneMapping;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    let pmrem = null;
    const tempGeos = [];
    const tempMats = [];
    try {
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x524036);

      const addPanel = (w, h, pos, rotX, rgb) => {
        const geo = new THREE.PlaneGeometry(w, h);
        const col = new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2]);
        const mat = new THREE.MeshBasicMaterial({
          color: col,
          side: THREE.DoubleSide,
          toneMapped: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(pos[0], pos[1], pos[2]);
        if (rotX !== null) {
          mesh.rotation.x = rotX;
        } else {
          mesh.lookAt(0, 0, 0);
        }
        envScene.add(mesh);
        tempGeos.push(geo);
        tempMats.push(mat);
      };

      // Warm sunlit overhead canopy
      addPanel(24, 24, [0, 9.5, 0], Math.PI / 2, [1.45, 1.32, 1.1]);
      // Terracotta canyon floor bounce
      addPanel(26, 26, [0, -7, 0], -Math.PI / 2, [0.42, 0.3, 0.22]);
      // Creamy-gold solar key softbox (matches sunLight direction)
      addPanel(10, 8, [8.5, 7.5, 6.0], null, [2.0, 1.82, 1.48]);
      // Soft cool-sky opposite rim panel for blue armor & steel edge separation
      addPanel(10, 7, [-9.0, 5.5, -6.5], null, [0.85, 1.12, 1.48]);
      // Front-side bounce strip so camera-facing gold crowns & boss cleavers gleam
      addPanel(14, 5.5, [2.0, 2.5, 10.5], null, [1.15, 1.05, 0.92]);

      renderer.toneMapping = THREE.NoToneMapping;
      renderer.shadowMap.autoUpdate = false;
      pmrem = new THREE.PMREMGenerator(renderer);
      const rt = pmrem.fromScene(envScene, 0.04);
      return rt && rt.texture ? rt : null;
    } catch {
      return null;
    } finally {
      renderer.toneMapping = prevToneMapping;
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      for (let i = 0; i < tempGeos.length; i++) tempGeos[i].dispose();
      for (let i = 0; i < tempMats.length; i++) tempMats[i].dispose();
      if (pmrem) {
        try {
          pmrem.dispose();
        } catch {
          // ignore cleanup failure on mock WebGL contexts
        }
      }
    }
  }

  envRenderTarget = buildWarmEnvironment();
  if (envRenderTarget && envRenderTarget.texture) {
    scene.environment = envRenderTarget.texture;
  }
  scene.environmentIntensity = 0.45;

  // --- Warm Sunlit Lighting (Zero Blown-Out Glare, Vivid Blue/Crimson Contrast) ---
  // 1) Warm sandy hemisphere bounce
  const hemiLight = new THREE.HemisphereLight(
    0xffe9c8,
    0x72503e,
    isMobile ? 0.76 : 0.68
  );
  hemiLight.position.set(0, 32, 0);
  scene.add(hemiLight);

  // 2) Creamy-golden solar key light (0 shadow pass on mobile; 1024 PCFShadowMap on desktop)
  const sunLight = new THREE.DirectionalLight(
    0xffefd2,
    isMobile ? 1.54 : 1.48
  );
  sunLight.position.set(22, 36, 14);
  sunLight.target.position.set(0, 1.0, 4.0);
  sunLight.castShadow = !isMobile;

  if (!isMobile) {
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.left = -26;
    sunLight.shadow.camera.right = 26;
    sunLight.shadow.camera.top = 26;
    sunLight.shadow.camera.bottom = -26;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 95;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.045;
    sunLight.shadow.camera.updateProjectionMatrix();
  }

  scene.add(sunLight);
  scene.add(sunLight.target);

  // 3) Subtle cool sky-blue rim light from back-left to pop blue archers & crimson horde off warm stone
  const rimLight = new THREE.DirectionalLight(0x8cc9f5, 0.36);
  rimLight.position.set(-24, 18, -16);
  rimLight.castShadow = false;
  scene.add(rimLight);

  // --- Tilted Isometric 3/4 Camera Rig ---
  // Diagonal 3/4 offset (+5.5, +25.0, +22.0) relative to look target frames Keep (upper-left),
  // sandy courtyard & 25-coin pad (mid-left), central stairs (dead center), 2 blue archer towers
  // (mid-right & lower-right outpost), and the surging red horde + Giant Boss in the lower valley!
  const BASE_OFFSET_X = 5.5;
  const BASE_OFFSET_Y = 25.0;
  const BASE_OFFSET_Z = 22.0;
  const BASE_OFFSET_DIST = Math.hypot(BASE_OFFSET_X, BASE_OFFSET_Y, BASE_OFFSET_Z); // ~33.75
  const BASE_OFFSET_XZ = Math.hypot(BASE_OFFSET_X, BASE_OFFSET_Z);
  const GROUND_BASIS = Object.freeze({
    forwardX: -BASE_OFFSET_X / BASE_OFFSET_XZ,
    forwardZ: -BASE_OFFSET_Z / BASE_OFFSET_XZ,
    rightX: BASE_OFFSET_Z / BASE_OFFSET_XZ,
    rightZ: -BASE_OFFSET_X / BASE_OFFSET_XZ,
  });

  const BASE_LOOK_X = 0.3;
  const BASE_LOOK_Y = 1.0;
  const BASE_LOOK_Z = 3.6;

  const FOV_PORTRAIT = 38;
  const FOV_DESKTOP = 34;

  const camera = new THREE.PerspectiveCamera(FOV_PORTRAIT, 9 / 16, 0.5, 220);

  let aspectOffsetScale = 1.0;
  let currentLookX = BASE_LOOK_X;
  let currentLookY = BASE_LOOK_Y;
  let currentLookZ = BASE_LOOK_Z;
  let bossZoom = 0;
  let hasUpdatedOnce = false;

  // --- Trauma-Based Screen Shake ---
  let trauma = 0;
  let shakeTime = 0;
  const TRAUMA_DECAY = 2.5;
  const MAX_SHAKE_POS = 0.58;
  const MAX_SHAKE_ROLL = 0.022;

  const tempLookTarget = new THREE.Vector3();
  const tempRight = new THREE.Vector3();
  const tempUp = new THREE.Vector3();

  function getContainerDimensions() {
    const hasWindow = typeof window !== 'undefined';
    const w =
      (containerEl && containerEl.clientWidth) ||
      (hasWindow && window.innerWidth) ||
      390;
    const h =
      (containerEl && containerEl.clientHeight) ||
      (hasWindow && window.innerHeight) ||
      844;
    return {
      width: Math.max(1, Math.round(w)),
      height: Math.max(1, Math.round(h)),
    };
  }

  function applyCameraPose(shakeX = 0, shakeY = 0, shakeRoll = 0) {
    const zoomScale = aspectOffsetScale * (1 + bossZoom * 0.1);
    const camX = currentLookX + BASE_OFFSET_X * zoomScale;
    const camY = currentLookY + BASE_OFFSET_Y * zoomScale;
    const camZ = currentLookZ + BASE_OFFSET_Z * zoomScale;

    camera.position.set(camX, camY, camZ);
    tempLookTarget.set(currentLookX, currentLookY, currentLookZ);
    camera.lookAt(tempLookTarget);

    if (shakeX !== 0 || shakeY !== 0) {
      camera.updateMatrixWorld();
      tempRight.setFromMatrixColumn(camera.matrixWorld, 0);
      tempUp.setFromMatrixColumn(camera.matrixWorld, 1);
      camera.position.addScaledVector(tempRight, shakeX);
      camera.position.addScaledVector(tempUp, shakeY);
      tempLookTarget.addScaledVector(tempRight, shakeX * 0.5);
      tempLookTarget.addScaledVector(tempUp, shakeY * 0.5);
      camera.lookAt(tempLookTarget);
    }

    if (shakeRoll !== 0) {
      camera.rotateZ(shakeRoll);
    }
  }

  function resize(explicitWidth, explicitHeight) {
    const dims = getContainerDimensions();
    const width =
      typeof explicitWidth === 'number' && explicitWidth > 0
        ? Math.round(explicitWidth)
        : dims.width;
    const height =
      typeof explicitHeight === 'number' && explicitHeight > 0
        ? Math.round(explicitHeight)
        : dims.height;

    const aspect = width / Math.max(height, 1);
    const isPortrait = aspect < 0.92;
    const targetFov = isPortrait ? FOV_PORTRAIT : FOV_DESKTOP;

    // On narrow portrait phones (e.g. 9:16 or 390x844), scale along the diagonal isometric ray
    // so Keep, left 25-coin pad (-6.2, 0.2), right archer tower (+6.2, 0.2), outpost (+7.6, 12.0),
    // and lower red sea all stay cleanly framed without horizontal clipping!
    if (aspect < 0.85) {
      const halfFovTan = Math.tan(THREE.MathUtils.degToRad(targetFov * 0.5));
      const neededDist = 7.6 / (halfFovTan * Math.max(aspect, 0.42));
      aspectOffsetScale = THREE.MathUtils.clamp(
        neededDist / BASE_OFFSET_DIST,
        1.0,
        1.46
      );
    } else {
      aspectOffsetScale = 1.0;
    }

    camera.aspect = aspect;
    camera.fov = targetFov;
    camera.updateProjectionMatrix();

    const effectiveDpr = getEffectivePixelRatio();
    renderer.setPixelRatio(effectiveDpr);
    renderer.setSize(width, height, false);
    syncGlobalPerf();

    if (!hasUpdatedOnce) {
      applyCameraPose(0, 0, 0);
    }
  }

  function shake(intensity = 0.35) {
    let val = 0;
    if (typeof intensity === 'number') {
      val = intensity;
    } else if (intensity && typeof intensity === 'object') {
      val =
        intensity.intensity ??
        intensity.amount ??
        intensity.trauma ??
        intensity.strength ??
        0.35;
    }
    if (Number.isFinite(val) && val > 0) {
      trauma = Math.min(1, trauma + val);
    }
  }

  function updatePerformance(smoothedFps, rawDt) {
    if (!isMobile) {
      return renderer.getPixelRatio();
    }
    if (
      !Number.isFinite(smoothedFps) ||
      smoothedFps <= 0 ||
      !Number.isFinite(rawDt) ||
      rawDt <= 0
    ) {
      return renderer.getPixelRatio();
    }

    const dt = Math.min(rawDt, 0.25);

    if (smoothedFps < LOW_FPS_THRESHOLD) {
      highFpsAccum = 0;
      if (dprStepIndex < MOBILE_DPR_STEPS.length - 1) {
        lowFpsAccum += dt;
        if (lowFpsAccum >= LOW_FPS_HOLD_SEC) {
          const prevEffective = getEffectivePixelRatio();
          const nativeDpr = getNativeDpr();
          let nextIdx = dprStepIndex + 1;
          while (
            nextIdx < MOBILE_DPR_STEPS.length - 1 &&
            Math.min(nativeDpr, MOBILE_DPR_STEPS[nextIdx]) >= prevEffective - 0.001
          ) {
            nextIdx += 1;
          }
          dprStepIndex = nextIdx;
          currentDprCap = MOBILE_DPR_STEPS[dprStepIndex];
          lowFpsAccum = 0;
          resize();
        }
      } else {
        lowFpsAccum = 0;
      }
    } else if (smoothedFps >= HIGH_FPS_THRESHOLD) {
      lowFpsAccum = 0;
      if (dprStepIndex > 0) {
        highFpsAccum += dt;
        if (highFpsAccum >= HIGH_FPS_HOLD_SEC) {
          dprStepIndex -= 1;
          currentDprCap = MOBILE_DPR_STEPS[dprStepIndex];
          highFpsAccum = 0;
          resize();
        }
      } else {
        highFpsAccum = 0;
      }
    } else {
      // Deadband [45..57) FPS prevents DPR ping-pong
      lowFpsAccum = Math.max(0, lowFpsAccum - dt * 0.5);
      highFpsAccum = 0;
    }

    return renderer.getPixelRatio();
  }

  function update(dt, focusX = 0, focusZ = -2.2, bossActive = false) {
    const safeDt =
      typeof dt === 'number' && Number.isFinite(dt)
        ? Math.min(Math.max(dt, 0), 0.1)
        : 0.016;

    hasUpdatedOnce = true;

    const fx = Number.isFinite(focusX) ? focusX : 0;
    const fz = Number.isFinite(focusZ) ? focusZ : -2.2;

    // Gentle boss zoom-out so towering Red Boss + King + towers stay heroically framed
    const targetBossZoom = bossActive ? 1 : 0;
    bossZoom += (targetBossZoom - bossZoom) * (1 - Math.exp(-3.0 * safeDt));

    // Tight soft bounds around courtyard, central stairs, and red sea valley
    const targetLookX =
      BASE_LOOK_X + THREE.MathUtils.clamp(fx * 0.34, -4.2, 4.2);
    const targetLookZ =
      BASE_LOOK_Z +
      THREE.MathUtils.clamp((fz - 0.5) * 0.32, -3.5, 4.5) +
      bossZoom * 1.4;
    const targetLookY = BASE_LOOK_Y;

    const followAlpha = 1 - Math.exp(-5.0 * safeDt);
    currentLookX += (targetLookX - currentLookX) * followAlpha;
    currentLookY += (targetLookY - currentLookY) * followAlpha;
    currentLookZ += (targetLookZ - currentLookZ) * followAlpha;

    // Quadratic trauma screen shake
    let shakeX = 0;
    let shakeY = 0;
    let shakeRoll = 0;
    if (trauma > 0.0005) {
      shakeTime += safeDt;
      const mag = trauma * trauma;
      const nx =
        Math.sin(shakeTime * 46.0) * 0.6 + Math.cos(shakeTime * 82.0) * 0.4;
      const ny =
        Math.cos(shakeTime * 52.0) * 0.6 + Math.sin(shakeTime * 74.0) * 0.4;
      const nr =
        Math.sin(shakeTime * 38.0) * 0.65 + Math.cos(shakeTime * 68.0) * 0.35;

      shakeX = nx * MAX_SHAKE_POS * mag;
      shakeY = ny * MAX_SHAKE_POS * 0.72 * mag;
      shakeRoll = nr * MAX_SHAKE_ROLL * mag;

      trauma = Math.max(0, trauma - TRAUMA_DECAY * safeDt);
    } else {
      trauma = 0;
    }

    applyCameraPose(shakeX, shakeY, shakeRoll);
  }

  // --- EventBus Wiring ---
  const unsubscribers = [];

  function onGameStart() {
    trauma = 0;
    bossZoom = 0;
    lowFpsAccum = 0;
    highFpsAccum = 0;
  }

  function onCatapultBoom() {
    shake(0.32);
  }

  function onKingWhirlwind() {
    shake(0.24);
  }

  function onBossSpawn() {
    shake(0.42);
  }

  function onBossKill() {
    shake(0.65);
  }

  function onKeepHit() {
    shake(0.28);
  }

  function onPadBuilt() {
    shake(0.2);
  }

  if (events && typeof events.on === 'function') {
    const bindings = [
      ['game:start', onGameStart],
      ['shake', shake],
      ['catapult:boom', onCatapultBoom],
      ['king:whirlwind', onKingWhirlwind],
      ['boss:spawn', onBossSpawn],
      ['boss:kill', onBossKill],
      ['keep:hit', onKeepHit],
      ['pad:built', onPadBuilt],
      ['pad:upgraded', onPadBuilt],
    ];
    for (let i = 0; i < bindings.length; i++) {
      const [evt, fn] = bindings[i];
      const unsub = events.on(evt, fn);
      if (typeof unsub === 'function') {
        unsubscribers.push(unsub);
      } else {
        unsubscribers.push(() => events.off?.(evt, fn));
      }
    }
  }

  // --- Resize Listeners ---
  const handleWindowResize = () => resize();
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', handleWindowResize, { passive: true });
  }

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined' && containerEl) {
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(containerEl);
  }

  // Perform initial sizing & isometric framing immediately
  resize();

  function dispose() {
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('resize', handleWindowResize);
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    for (let i = 0; i < unsubscribers.length; i++) {
      unsubscribers[i]();
    }
    unsubscribers.length = 0;

    scene.remove(sunLight);
    scene.remove(sunLight.target);
    scene.remove(hemiLight);
    scene.remove(rimLight);

    if (envRenderTarget) {
      scene.environment = null;
      envRenderTarget.dispose();
      envRenderTarget = null;
    }

    if (canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
    renderer.dispose();
  }

  function getGroundBasis() {
    return GROUND_BASIS;
  }

  return {
    renderer,
    scene,
    camera,
    isMobile,
    perfTier,
    update,
    shake,
    addShake: shake,
    updatePerformance,
    getGroundBasis,
    resize,
    dispose,
  };
}
