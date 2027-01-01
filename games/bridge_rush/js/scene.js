// Bridge Rush — Three.js Scene, Sunlit Sky, Lighting, Responsive Camera, Mobile Perf Governor, Shake & Hit-Stop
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
  const profile = { isMobile, tier };
  if (hasWindow) {
    window.__BR_PERF__ = profile;
  }
  return profile;
}

// Populate window.__BR_PERF__ immediately at module load so sibling modules can read it anytime
detectPerfProfile();

const THEMES = {
  // Level 1 (default): Grounded rich coastal day — strong 3D contrast, zero blinding haze
  1: {
    background: 0x2b6298,
    fogColor: 0x4f84b0,
    fogNear: 72,
    fogFar: 145,
    skyTop: 0x1a4f88,
    skyMid: 0x2f6da5,
    skyHorizon: 0x4b84b5,
    skyBottom: 0x4f84b0,
    skySun: 0xdcc5a0,
    sunColor: 0xfff1dc,
    sunIntensity: 1.55,
    mobileSunIntensity: 1.65,
    hemiSky: 0x6ea6d4,
    hemiGround: 0x1e2b3d,
    hemiIntensity: 0.52,
    mobileHemiSky: 0x7cb6e4,
    mobileHemiGround: 0x273850,
    mobileHemiIntensity: 0.78,
    rimColor: 0x6bb0d8,
    rimIntensity: 0.35,
    frontFillColor: 0xdcebff,
    frontFillIntensity: 0.38,
    envIntensity: 0.55,
    mobileEnvIntensity: 0.68,
    exposure: 0.86,
  },
  // Level 2: Rich moody golden-dusk indigo / burnt-amber sunset (zero yellow washout)
  2: {
    background: 0x32284a,
    fogColor: 0x4d364d,
    fogNear: 72,
    fogFar: 145,
    skyTop: 0x191d42,
    skyMid: 0x4b3154,
    skyHorizon: 0x9e5138,
    skyBottom: 0x4d364d,
    skySun: 0xd98a52,
    sunColor: 0xffc68f,
    sunIntensity: 1.4,
    mobileSunIntensity: 1.52,
    hemiSky: 0x8f6b7d,
    hemiGround: 0x181326,
    hemiIntensity: 0.46,
    mobileHemiSky: 0xa68295,
    mobileHemiGround: 0x241d38,
    mobileHemiIntensity: 0.74,
    rimColor: 0x4b9cc2,
    rimIntensity: 0.34,
    frontFillColor: 0xdcc8d8,
    frontFillIntensity: 0.48,
    envIntensity: 0.58,
    mobileEnvIntensity: 0.74,
    exposure: 0.84,
  },
  // Level 3+: Deep dark obsidian Cyber Night — controlled moody rim so neons pop cleanly
  3: {
    background: 0x070914,
    fogColor: 0x0c1124,
    fogNear: 70,
    fogFar: 145,
    skyTop: 0x04060d,
    skyMid: 0x0a0f22,
    skyHorizon: 0x1e1436,
    skyBottom: 0x0c1124,
    skySun: 0x7a2b6d,
    sunColor: 0xc8daf0,
    sunIntensity: 1.25,
    mobileSunIntensity: 1.42,
    hemiSky: 0x355c82,
    hemiGround: 0x0d0b1a,
    hemiIntensity: 0.44,
    mobileHemiSky: 0x5c8ab8,
    mobileHemiGround: 0x1c1833,
    mobileHemiIntensity: 0.76,
    rimColor: 0xb03a8c,
    rimIntensity: 0.42,
    frontFillColor: 0x9ec8f5,
    frontFillIntensity: 0.58,
    envIntensity: 0.72,
    mobileEnvIntensity: 0.88,
    exposure: 0.86,
  },
};

const SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vLocalDir;

void main() {
  vLocalDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uTopColor;
uniform vec3 uMidColor;
uniform vec3 uHorizonColor;
uniform vec3 uBottomColor;
uniform vec3 uSunColor;
uniform vec3 uSunDir;

varying vec3 vLocalDir;

void main() {
  vec3 dir = normalize(vLocalDir);
  float h = dir.y;

  vec3 col;
  if (h >= 0.0) {
    float tSeam = smoothstep(0.0, 0.07, h);
    float tLow = smoothstep(0.06, 0.30, h);
    float tHigh = smoothstep(0.24, 0.82, h);
    col = mix(uBottomColor, uHorizonColor, tSeam);
    col = mix(col, uMidColor, tLow);
    col = mix(col, uTopColor, tHigh);
  } else {
    col = uBottomColor;
  }

  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  float sunHalo = pow(sunDot, 14.0) * 0.12 + pow(sunDot, 110.0) * 0.22;
  col += uSunColor * sunHalo * smoothstep(-0.04, 0.16, h);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createScene(containerEl, events) {
  const perfProfile = detectPerfProfile();
  const isMobile = perfProfile.isMobile;
  const perfTier = perfProfile.tier;
  const defaultTheme = THEMES[1];

  // Dynamic DPR Governor state (mobile: 1.25 -> 1.0 -> 0.85, desktop: capped at 2)
  let dprStepIndex = 0;
  let currentDprCap = isMobile ? MOBILE_DPR_STEPS[0] : DESKTOP_MAX_DPR;
  let lowFpsAccum = 0;
  let highFpsAccum = 0;

  function getEffectivePixelRatio() {
    const nativeDpr =
      typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0
        ? window.devicePixelRatio
        : 1;
    return Math.min(nativeDpr, currentDprCap);
  }

  // --- Renderer ---
  const renderer = new THREE.WebGLRenderer({
    antialias: !isMobile,
    powerPreference: 'high-performance',
    precision: isMobile ? 'mediump' : 'highp',
    alpha: false,
  });
  renderer.setPixelRatio(getEffectivePixelRatio());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = defaultTheme.exposure;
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

  // --- Scene & Fog ---
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(defaultTheme.background);
  scene.fog = new THREE.Fog(
    defaultTheme.fogColor,
    defaultTheme.fogNear,
    defaultTheme.fogFar
  );

  // --- Gradient Sky Dome ---
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(defaultTheme.skyTop) },
    uMidColor: { value: new THREE.Color(defaultTheme.skyMid) },
    uHorizonColor: { value: new THREE.Color(defaultTheme.skyHorizon) },
    uBottomColor: { value: new THREE.Color(defaultTheme.skyBottom) },
    uSunColor: { value: new THREE.Color(defaultTheme.skySun) },
    uSunDir: { value: new THREE.Vector3(0.42, 0.28, -0.86).normalize() },
  };
  const skyGeo = new THREE.SphereGeometry(
    240,
    isMobile ? 16 : 24,
    isMobile ? 12 : 16
  );
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: true,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'SkyDome';
  skyDome.renderOrder = -1000;
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // --- Procedural Studio-Sky PMREM Environment (crisp PBR metallic reflections, 0 external files) ---
  let envRenderTarget = null;
  function buildProceduralEnvironment() {
    if (typeof THREE.PMREMGenerator !== 'function') return null;
    const prevToneMapping = renderer.toneMapping;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    let pmrem = null;
    const tempGeos = [];
    const tempMats = [];
    try {
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x162235);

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

      // Overhead cool coastal sky canopy
      addPanel(24, 24, [0, 9.5, 0], Math.PI / 2, [0.95, 1.25, 1.65]);
      // Grounded dark slate floor so underside armor keeps rich contrast
      addPanel(26, 26, [0, -7, 0], -Math.PI / 2, [0.08, 0.12, 0.18]);
      // Warm-white key softbox (front-right-upper) for satin gold & steel specular glints
      addPanel(9.5, 7.0, [7.5, 6.2, 8.5], null, [1.85, 1.72, 1.48]);
      // Camera-side front-left cool-steel fill panel so +Z boss bevels, fangs & buzzsaws shine
      addPanel(10.5, 7.0, [-6.5, 4.5, 9.5], null, [1.35, 1.55, 1.85]);
      // Broad horizon-to-low-front reflection band catching vertical +Z armor plates from elevated camera
      addPanel(18, 6.5, [0, -0.6, 10.5], null, [0.92, 1.08, 1.28]);
      // Side rim catchlights (subtle cyan right, subtle magenta-violet left)
      addPanel(8, 5.5, [10, 3.0, -3], null, [0.75, 1.15, 1.45]);
      addPanel(8, 5.5, [-10, 3.0, -3], null, [1.05, 0.72, 1.15]);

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

  envRenderTarget = buildProceduralEnvironment();
  if (envRenderTarget && envRenderTarget.texture) {
    scene.environment = envRenderTarget.texture;
  }
  scene.environmentIntensity = isMobile
    ? defaultTheme.mobileEnvIntensity
    : defaultTheme.envIntensity;

  // --- Lighting ---
  const hemiLight = new THREE.HemisphereLight(
    isMobile ? defaultTheme.mobileHemiSky : defaultTheme.hemiSky,
    isMobile ? defaultTheme.mobileHemiGround : defaultTheme.hemiGround,
    isMobile ? defaultTheme.mobileHemiIntensity : defaultTheme.hemiIntensity
  );
  hemiLight.position.set(0, 30, 0);
  scene.add(hemiLight);

  // Warm key sunlight positioned forward-right so front faces of enemies/gates/tires
  // are brightly sunlit. Zero shadow pass on mobile; 1024 PCFShadowMap on desktop.
  const sunLight = new THREE.DirectionalLight(
    defaultTheme.sunColor,
    isMobile ? defaultTheme.mobileSunIntensity : defaultTheme.sunIntensity
  );
  sunLight.position.set(20, 40, 2);
  sunLight.target.position.set(0, 0, -22.5);
  sunLight.castShadow = !isMobile;

  if (!isMobile) {
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.left = -34;
    sunLight.shadow.camera.right = 34;
    sunLight.shadow.camera.top = 36;
    sunLight.shadow.camera.bottom = -30;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 115;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.04;
    sunLight.shadow.camera.updateProjectionMatrix();
  }

  scene.add(sunLight);
  scene.add(sunLight.target);

  // Subtle cool rim light from ahead-left for crisp mobile-ad silhouette separation
  const rimLight = new THREE.DirectionalLight(
    defaultTheme.rimColor,
    defaultTheme.rimIntensity
  );
  rimLight.position.set(-16, 14, -36);
  scene.add(rimLight);

  // Desktop-only camera-side front-fill light (disabled on mobile to save per-pixel PBR ALU;
  // compensated on mobile by boosted hemiLight + PMREM envIntensity).
  let frontFillLight = null;
  if (!isMobile) {
    frontFillLight = new THREE.DirectionalLight(
      defaultTheme.frontFillColor,
      defaultTheme.frontFillIntensity
    );
    frontFillLight.position.set(-10, 14, 24);
    frontFillLight.target.position.set(0, 1.5, -18);
    frontFillLight.castShadow = false;
    scene.add(frontFillLight);
    scene.add(frontFillLight.target);
  }

  // --- Camera Rig ---
  const BASE_CAM_Y = 10.5;
  const BASE_CAM_Z = 11.5;
  const BASE_LOOK_Y = 1.2;
  const BASE_LOOK_Z = -18.0;
  const SQUAD_PLANE_DIST = 14.13; // distance along camera forward to (0, 0, 0)
  const MAX_BANK_RAD = THREE.MathUtils.degToRad(2.8);
  const MAX_FOV_WARP = 10.0; // +6deg at Drive tier 1, +8.8deg..+10deg at Turbo-Drive / Frenzy

  const camera = new THREE.PerspectiveCamera(56, 9 / 16, 0.25, 360);

  let baseFov = 56;
  let currentFovOffset = 0;
  let aspectExtraY = 0;
  let aspectExtraZ = 0;

  let currentCamX = 0;
  let currentCamY = BASE_CAM_Y;
  let currentCamZ = BASE_CAM_Z;
  let currentLookX = 0;
  let currentLookY = BASE_LOOK_Y;
  let currentLookZ = BASE_LOOK_Z;

  // Kinetic lateral banking tilt reacting to squadX velocity
  let prevSquadX = 0;
  let hasPrevSquadX = false;
  let smoothedVelX = 0;
  let currentBankRoll = 0;

  let bossZoom = 0;
  let squadZoom = 0;
  let trackedSquadCount = 1;
  let fallbackFrenzyTimer = 0;
  let hasUpdatedOnce = false;

  // --- Trauma-based Screen Shake (punched up for adrenaline impact) ---
  let trauma = 0;
  let shakeTime = 0;
  const TRAUMA_DECAY = 2.25;
  const MAX_SHAKE_X = 0.68;
  const MAX_SHAKE_Y = 0.48;
  const MAX_SHAKE_Z = 0.28;
  const MAX_SHAKE_ROLL = 0.044;

  // --- Warm-Flash Exposure Kick on Big Hits ---
  let baseExposure = defaultTheme.exposure;
  let baseSunIntensity = isMobile
    ? defaultTheme.mobileSunIntensity
    : defaultTheme.sunIntensity;
  const baseSunColor = new THREE.Color(defaultTheme.sunColor);
  const WARM_FLASH_COLOR = new THREE.Color(0xffe29e);
  let flashEnergy = 0;

  // --- Hit-Stop ---
  let hitStopTimer = 0;

  const tempLookTarget = new THREE.Vector3();

  function getContainerDimensions() {
    const w =
      (containerEl && containerEl.clientWidth) ||
      window.innerWidth ||
      390;
    const h =
      (containerEl && containerEl.clientHeight) ||
      window.innerHeight ||
      844;
    return { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) };
  }

  function applyFlashLighting() {
    if (flashEnergy > 0.002) {
      renderer.toneMappingExposure = baseExposure + flashEnergy * 0.1;
      sunLight.intensity = baseSunIntensity + flashEnergy * 0.22;
      sunLight.color.copy(baseSunColor).lerp(WARM_FLASH_COLOR, flashEnergy * 0.22);
    } else {
      renderer.toneMappingExposure = baseExposure;
      sunLight.intensity = baseSunIntensity;
      sunLight.color.copy(baseSunColor);
    }
  }

  function applyCameraPose(shakeX = 0, shakeY = 0, shakeZ = 0, totalRoll = 0) {
    camera.position.set(
      currentCamX + shakeX,
      currentCamY + shakeY,
      currentCamZ + shakeZ
    );
    tempLookTarget.set(
      currentLookX + shakeX * 0.45,
      currentLookY + shakeY * 0.35,
      currentLookZ
    );
    camera.lookAt(tempLookTarget);
    if (totalRoll !== 0) {
      camera.rotateZ(totalRoll);
    }
    skyDome.position.copy(camera.position);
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

    // Dynamically adapt vertical FOV so the 10-unit-wide bridge + sparkling ocean margins
    // stay cleanly framed on 9:16 mobile portrait and wide desktop viewports alike.
    const clampedAspect = Math.max(aspect, 0.38);
    const neededRad = 2 * Math.atan(6.2 / (SQUAD_PLANE_DIST * clampedAspect));
    const neededDeg = THREE.MathUtils.radToDeg(neededRad);
    const targetFov = THREE.MathUtils.clamp(neededDeg, 50, 68);

    // For tall mobile screens where FOV caps at 68deg, gently pull back so bridge rails never clip.
    const halfFovTan = Math.tan(THREE.MathUtils.degToRad(targetFov * 0.5));
    const neededDist = 6.0 / (halfFovTan * clampedAspect);
    const extraDist = THREE.MathUtils.clamp(neededDist - SQUAD_PLANE_DIST, 0, 4.0);
    aspectExtraZ = extraDist * 0.9;
    aspectExtraY = extraDist * 0.44;

    baseFov = targetFov;
    camera.aspect = aspect;
    camera.fov = baseFov + currentFovOffset;
    camera.updateProjectionMatrix();

    const effectiveDpr = getEffectivePixelRatio();
    renderer.setPixelRatio(effectiveDpr);
    renderer.setSize(width, height, false);
    if (typeof window !== 'undefined' && window.__BR_PERF__) {
      window.__BR_PERF__.dpr = effectiveDpr;
      window.__BR_PERF__.dprCap = currentDprCap;
    }

    if (!hasUpdatedOnce) {
      currentCamY = BASE_CAM_Y + aspectExtraY;
      currentCamZ = BASE_CAM_Z + aspectExtraZ;
      applyCameraPose(0, 0, 0, 0);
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
          let nextIdx = dprStepIndex + 1;
          while (
            nextIdx < MOBILE_DPR_STEPS.length - 1 &&
            Math.min(
              typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0
                ? window.devicePixelRatio
                : 1,
              MOBILE_DPR_STEPS[nextIdx]
            ) >= prevEffective - 0.001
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
      // Deadband [45..57) FPS — prevent rapid DPR oscillation
      lowFpsAccum = Math.max(0, lowFpsAccum - dt * 0.5);
      highFpsAccum = 0;
    }

    return renderer.getPixelRatio();
  }

  function addFlash(intensity = 0.5) {
    let val = 0;
    if (typeof intensity === 'number') {
      val = intensity;
    } else if (intensity && typeof intensity === 'object') {
      val = intensity.intensity ?? intensity.amount ?? 0.5;
    }
    if (!Number.isFinite(val) || val <= 0) return;
    const clamped = Math.min(1, val);
    flashEnergy = Math.min(
      1,
      Math.max(flashEnergy, clamped) + Math.min(flashEnergy, clamped) * 0.25
    );
    applyFlashLighting();
  }

  function addShake(amount) {
    let val = 0;
    let optHitStop = 0;
    let optFlash = null;
    if (typeof amount === 'number') {
      val = amount;
    } else if (amount && typeof amount === 'object') {
      val =
        amount.amount ??
        amount.intensity ??
        amount.trauma ??
        amount.strength ??
        0;
      if (typeof amount.hitStop === 'number' && amount.hitStop > 0) {
        optHitStop = amount.hitStop;
      }
      if (typeof amount.flash === 'number') {
        optFlash = amount.flash;
      }
    }
    if (Number.isFinite(val) && val > 0) {
      trauma = Math.min(1, trauma + val);
      if (optFlash === null && val >= 0.5) {
        addFlash(val * 0.35);
      }
    }
    if (optFlash !== null && optFlash > 0) {
      addFlash(optFlash);
    }
    if (optHitStop > 0) {
      triggerHitStop(optHitStop);
    }
  }

  function triggerHitStop(sec = 0.035) {
    if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) return;
    const clamped = Math.min(sec, 0.15);
    if (clamped > hitStopTimer) {
      hitStopTimer = clamped;
    }
  }

  function isHitStopped() {
    return hitStopTimer > 0;
  }

  function setTheme(level = 1) {
    const idx = level <= 1 ? 1 : level === 2 ? 2 : 3;
    const t = THEMES[idx] || THEMES[1];
    scene.background.setHex(t.background);
    if (scene.fog) {
      scene.fog.color.setHex(t.fogColor);
      scene.fog.near = t.fogNear;
      scene.fog.far = t.fogFar;
    }
    skyUniforms.uTopColor.value.setHex(t.skyTop);
    skyUniforms.uMidColor.value.setHex(t.skyMid);
    skyUniforms.uHorizonColor.value.setHex(t.skyHorizon);
    skyUniforms.uBottomColor.value.setHex(t.skyBottom);
    skyUniforms.uSunColor.value.setHex(t.skySun);

    baseSunColor.setHex(t.sunColor);
    baseSunIntensity = isMobile ? t.mobileSunIntensity : t.sunIntensity;
    baseExposure = t.exposure;

    hemiLight.color.setHex(isMobile ? t.mobileHemiSky : t.hemiSky);
    hemiLight.groundColor.setHex(isMobile ? t.mobileHemiGround : t.hemiGround);
    hemiLight.intensity = isMobile ? t.mobileHemiIntensity : t.hemiIntensity;
    rimLight.color.setHex(t.rimColor);
    rimLight.intensity = t.rimIntensity;
    if (frontFillLight) {
      frontFillLight.color.setHex(t.frontFillColor);
      frontFillLight.intensity = t.frontFillIntensity;
    }
    scene.environmentIntensity = isMobile ? t.mobileEnvIntensity : t.envIntensity;

    applyFlashLighting();
  }

  function reset() {
    trauma = 0;
    hitStopTimer = 0;
    flashEnergy = 0;
    lowFpsAccum = 0;
    highFpsAccum = 0;
    fallbackFrenzyTimer = 0;
    trackedSquadCount = 1;
    bossZoom = 0;
    squadZoom = 0;
    prevSquadX = 0;
    hasPrevSquadX = false;
    smoothedVelX = 0;
    currentBankRoll = 0;
    currentFovOffset = 0;
    currentCamX = 0;
    currentCamY = BASE_CAM_Y + aspectExtraY;
    currentCamZ = BASE_CAM_Z + aspectExtraZ;
    currentLookX = 0;
    currentLookY = BASE_LOOK_Y;
    currentLookZ = BASE_LOOK_Z;

    if (Math.abs(camera.fov - baseFov) > 0.001) {
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
    }
    applyFlashLighting();
    applyCameraPose(0, 0, 0, 0);
  }

  function resolveDriveWarp(driveOrState) {
    if (typeof driveOrState === 'number') {
      return Number.isFinite(driveOrState)
        ? THREE.MathUtils.clamp(driveOrState, 0, 1)
        : 0;
    }
    if (driveOrState && typeof driveOrState === 'object') {
      if (
        typeof driveOrState.driveIntensity === 'number' &&
        Number.isFinite(driveOrState.driveIntensity)
      ) {
        return THREE.MathUtils.clamp(driveOrState.driveIntensity, 0, 1);
      }

      let warp = 0;
      const dl = Number(driveOrState.driveLevel) || 0;
      if (dl >= 2) {
        warp = 0.88; // +8.8deg Turbo-Drive
      } else if (dl >= 1) {
        warp = 0.62; // +6.2deg Drive
      }

      const frenzy =
        (Number(driveOrState.frenzyTimer) || 0) > 0 ||
        Boolean(driveOrState.frenzyActive);
      if (frenzy) {
        warp = Math.max(warp + 0.22, 0.96); // +9.6deg..+10deg Frenzy overdrive
      }

      const spd = Number(driveOrState.speed);
      if (Number.isFinite(spd) && spd > 20.5) {
        const speedWarp = THREE.MathUtils.clamp((spd - 20.5) / 6.5, 0, 0.85);
        warp = Math.max(warp, speedWarp);
      }

      return THREE.MathUtils.clamp(warp, 0, 1);
    }

    return fallbackFrenzyTimer > 0 ? 0.95 : 0;
  }

  function update(
    dt,
    squadX = 0,
    bossActive = false,
    squadCount = null,
    driveOrState = null
  ) {
    const safeDt =
      typeof dt === 'number' && Number.isFinite(dt)
        ? Math.min(Math.max(dt, 0), 0.1)
        : 0.016;

    hasUpdatedOnce = true;

    // Advance hit-stop timer using real frame dt so callers can pause gameplay while calling scene.update()
    const frozen = hitStopTimer > 0;
    if (hitStopTimer > 0) {
      hitStopTimer = Math.max(0, hitStopTimer - safeDt);
    }

    if (fallbackFrenzyTimer > 0) {
      fallbackFrenzyTimer = Math.max(0, fallbackFrenzyTimer - safeDt);
    }

    if (typeof squadCount === 'number' && Number.isFinite(squadCount)) {
      trackedSquadCount = squadCount;
    }

    // Smooth camera sway, velocity banking, dynamic zoom & FOV speed warp
    if (!frozen) {
      const clampedSquadX = Number.isFinite(squadX)
        ? THREE.MathUtils.clamp(squadX, -4.5, 4.5)
        : 0;

      // Kinetic lateral camera roll/banking tilt (±2.8deg) reacting to squadX velocity
      if (!hasPrevSquadX) {
        prevSquadX = clampedSquadX;
        hasPrevSquadX = true;
      } else if (safeDt > 0.0001) {
        const rawVelX = (clampedSquadX - prevSquadX) / safeDt;
        prevSquadX = clampedSquadX;
        const velAlpha = 1 - Math.exp(-14.0 * safeDt);
        smoothedVelX += (rawVelX - smoothedVelX) * velAlpha;
      }
      const targetBankRoll =
        -THREE.MathUtils.clamp(smoothedVelX / 13.5, -1, 1) * MAX_BANK_RAD;
      const bankAlpha = 1 - Math.exp(-9.5 * safeDt);
      currentBankRoll += (targetBankRoll - currentBankRoll) * bankAlpha;

      // Dynamic speed / drive / frenzy FOV warp (+6deg..+10deg smooth lerp)
      const targetWarp = resolveDriveWarp(driveOrState);
      const targetFovOffset = targetWarp * MAX_FOV_WARP;
      const fovRate = targetFovOffset > currentFovOffset ? 5.8 : 3.2;
      currentFovOffset +=
        (targetFovOffset - currentFovOffset) * (1 - Math.exp(-fovRate * safeDt));
      const nextFov = baseFov + currentFovOffset;
      if (Math.abs(nextFov - camera.fov) > 0.005) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }

      const targetBossZoom = bossActive ? 1 : 0;
      const targetSquadZoom = THREE.MathUtils.clamp(
        (trackedSquadCount - 15) / 70,
        0,
        1
      );

      const zoomAlpha = 1 - Math.exp(-3.4 * safeDt);
      bossZoom += (targetBossZoom - bossZoom) * zoomAlpha;
      squadZoom += (targetSquadZoom - squadZoom) * zoomAlpha;

      const targetCamX = clampedSquadX * 0.42;
      const targetCamY =
        BASE_CAM_Y + aspectExtraY + bossZoom * 1.45 + squadZoom * 1.1;
      const targetCamZ =
        BASE_CAM_Z + aspectExtraZ + bossZoom * 2.4 + squadZoom * 1.85;

      const targetLookX = clampedSquadX * 0.25;
      const targetLookY = BASE_LOOK_Y + bossZoom * 0.75;
      const targetLookZ = BASE_LOOK_Z - bossZoom * 4.5;

      const followAlpha = 1 - Math.exp(-7.2 * safeDt);
      currentCamX += (targetCamX - currentCamX) * followAlpha;
      currentCamY += (targetCamY - currentCamY) * followAlpha;
      currentCamZ += (targetCamZ - currentCamZ) * followAlpha;
      currentLookX += (targetLookX - currentLookX) * followAlpha;
      currentLookY += (targetLookY - currentLookY) * followAlpha;
      currentLookZ += (targetLookZ - currentLookZ) * followAlpha;
    }

    // Damped quadratic trauma screen shake
    let shakeX = 0;
    let shakeY = 0;
    let shakeZ = 0;
    let shakeRoll = 0;
    if (trauma > 0.0005) {
      shakeTime += safeDt;
      const mag = trauma * trauma;
      const nx =
        Math.sin(shakeTime * 47.0) * 0.6 + Math.cos(shakeTime * 83.0) * 0.4;
      const ny =
        Math.cos(shakeTime * 53.0) * 0.6 + Math.sin(shakeTime * 71.0) * 0.4;
      const nz =
        Math.sin(shakeTime * 61.0) * 0.55 + Math.cos(shakeTime * 97.0) * 0.45;
      const nr =
        Math.sin(shakeTime * 39.0) * 0.65 + Math.cos(shakeTime * 67.0) * 0.35;

      shakeX = nx * MAX_SHAKE_X * mag;
      shakeY = ny * MAX_SHAKE_Y * mag;
      shakeZ = nz * MAX_SHAKE_Z * mag;
      shakeRoll = nr * MAX_SHAKE_ROLL * mag;

      trauma = Math.max(0, trauma - TRAUMA_DECAY * safeDt);
    } else {
      trauma = 0;
    }

    // Decay warm-flash exposure kick smoothly
    if (flashEnergy > 0.002) {
      flashEnergy *= Math.exp(-10.5 * safeDt);
      if (flashEnergy <= 0.002) {
        flashEnergy = 0;
      }
      applyFlashLighting();
    }

    applyCameraPose(shakeX, shakeY, shakeZ, currentBankRoll + shakeRoll);
  }

  // --- EventBus Wiring ---
  const unsubscribers = [];

  function onSquadChange(payload) {
    const count =
      typeof payload === 'number'
        ? payload
        : payload?.count ?? payload?.squadCount ?? payload?.total ?? null;
    if (typeof count === 'number' && Number.isFinite(count)) {
      trackedSquadCount = count;
    }
  }

  function onGameStart() {
    trauma = 0;
    hitStopTimer = 0;
    flashEnergy = 0;
    lowFpsAccum = 0;
    highFpsAccum = 0;
    fallbackFrenzyTimer = 0;
    trackedSquadCount = 1;
    prevSquadX = 0;
    hasPrevSquadX = false;
    smoothedVelX = 0;
    currentBankRoll = 0;
    applyFlashLighting();
  }

  function onGateFlip() {
    addFlash(0.24);
  }

  function onBarrelBreak() {
    addFlash(0.45);
  }

  function onWeaponPickup() {
    addFlash(0.3);
  }

  function onBossPhase() {
    addFlash(0.55);
  }

  function onBossKill() {
    addFlash(0.9);
  }

  function onDriveUp() {
    addFlash(0.35);
    addShake(0.18);
  }

  function onBuffTrigger(payload) {
    const id = typeof payload === 'string' ? payload : payload?.id ?? payload?.buffId;
    if (id === 'frenzy_x3') {
      fallbackFrenzyTimer = Math.max(fallbackFrenzyTimer, Number(payload?.duration) || 8);
      addFlash(0.45);
    } else {
      addFlash(0.3);
    }
  }

  if (events && typeof events.on === 'function') {
    const bindings = [
      ['shake', addShake],
      ['squad:change', onSquadChange],
      ['game:start', onGameStart],
      ['gate:flip', onGateFlip],
      ['barrel:break', onBarrelBreak],
      ['weapon:pickup', onWeaponPickup],
      ['boss:phase', onBossPhase],
      ['boss:kill', onBossKill],
      ['drive:up', onDriveUp],
      ['buff:trigger', onBuffTrigger],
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
  window.addEventListener('resize', handleWindowResize, { passive: true });

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined' && containerEl) {
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(containerEl);
  }

  // Perform initial sizing & camera framing immediately
  resize();

  function dispose() {
    window.removeEventListener('resize', handleWindowResize);
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    for (let i = 0; i < unsubscribers.length; i++) {
      unsubscribers[i]();
    }
    unsubscribers.length = 0;

    scene.remove(skyDome);
    skyGeo.dispose();
    skyMat.dispose();

    scene.remove(sunLight);
    scene.remove(sunLight.target);
    scene.remove(hemiLight);
    scene.remove(rimLight);
    if (frontFillLight) {
      scene.remove(frontFillLight);
      scene.remove(frontFillLight.target);
    }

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

  return {
    renderer,
    scene,
    camera,
    isMobile,
    perfTier,
    resize,
    update,
    updatePerformance,
    addShake,
    addFlash,
    triggerHitStop,
    isHitStopped,
    setTheme,
    reset,
    dispose,
  };
}
