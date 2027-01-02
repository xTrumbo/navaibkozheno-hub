// Throne Rush v2 («Война за трон») — Mobile-First 60 FPS Scene, Mediterranean SkyDome, Drifting Clouds, Wave Mood Lighting, Isometric 3/4 Camera & DPR Governor
import * as THREE from '../vendor/three.module.min.js';

const MOBILE_DPR_STEPS = [1.25, 1.0, 0.85];
const DESKTOP_MAX_DPR = 2;
const LOW_FPS_THRESHOLD = 45;
const LOW_FPS_HOLD_SEC = 1.2;
const HIGH_FPS_THRESHOLD = 57;
const HIGH_FPS_HOLD_SEC = 3.5;

const CLOUD_COUNT = 8;
const MAX_FOV_PULSE = 5.5;

// Mood presets interpolated smoothly via setWaveMood(waveNum):
// 0.0 (Waves 1-4): Sunlit Mediterranean day (golden-peach horizon -> azure sky)
// 1.0 (Waves 6-7): Dramatic crimson-gold sunset siege
const MOOD_DAY = {
  background: new THREE.Color(0xa9856d),
  fogColor: new THREE.Color(0xd6b190),
  skyTop: new THREE.Color(0x2872b8),
  skyMid: new THREE.Color(0x63b2e3),
  skyHorizon: new THREE.Color(0xf7c996),
  skyCanyon: new THREE.Color(0xa9856d),
  skySun: new THREE.Color(0xffe3a8),
  sunColor: new THREE.Color(0xfff0d0),
  sunIntensityDesktop: 1.62,
  sunIntensityMobile: 1.68,
  hemiSky: new THREE.Color(0xffe8c6),
  hemiGround: new THREE.Color(0x5b3c2d),
  hemiIntensityDesktop: 0.62,
  hemiIntensityMobile: 0.7,
  rimColor: new THREE.Color(0x32c8f0),
  rimIntensity: 0.48,
  cloudColor: new THREE.Color(0xfff4e6),
};

const MOOD_SUNSET = {
  background: new THREE.Color(0x7c4a46),
  fogColor: new THREE.Color(0xc47555),
  skyTop: new THREE.Color(0x2d1e4a),
  skyMid: new THREE.Color(0x9e3f52),
  skyHorizon: new THREE.Color(0xf28d4b),
  skyCanyon: new THREE.Color(0x7c4a46),
  skySun: new THREE.Color(0xffb454),
  sunColor: new THREE.Color(0xffc178),
  sunIntensityDesktop: 1.7,
  sunIntensityMobile: 1.76,
  hemiSky: new THREE.Color(0xffb68a),
  hemiGround: new THREE.Color(0x3e222e),
  hemiIntensityDesktop: 0.58,
  hemiIntensityMobile: 0.66,
  rimColor: new THREE.Color(0x2cd8ff),
  rimIntensity: 0.58,
  cloudColor: new THREE.Color(0xffb98a),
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
uniform vec3 uCanyonColor;
uniform vec3 uSunColor;
uniform vec3 uSunDir;

varying vec3 vLocalDir;

void main() {
  vec3 dir = normalize(vLocalDir);
  // Shift horizon smoothly into the tilted isometric 3/4 view band so the
  // golden-peach horizon -> azure sky (or crimson-gold sunset) frames the upper canyon rim
  float h = dir.y;

  vec3 col = uCanyonColor;
  float tHorizon = smoothstep(-0.56, -0.26, h);
  float tMid = smoothstep(-0.28, -0.02, h);
  float tTop = smoothstep(-0.04, 0.36, h);

  col = mix(col, uHorizonColor, tHorizon);
  col = mix(col, uMidColor, tMid);
  col = mix(col, uTopColor, tTop);

  // Soft Mediterranean solar glow peeking near the upper canyon horizon
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  float sunHalo = pow(sunDot, 10.0) * 0.22 + pow(sunDot, 72.0) * 0.34;
  col += uSunColor * sunHalo * smoothstep(-0.52, -0.18, h);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function buildMergedCloudGeometry() {
  // Stylized 3-lobe faceted Mediterranean cloud: 20 + 8 + 8 = 36 tris/cloud (8 clouds = 288 tris <= 320!)
  const parts = [
    { geo: new THREE.IcosahedronGeometry(1.0, 0), scale: [1.55, 0.58, 1.05], pos: [0, 0, 0] },
    { geo: new THREE.OctahedronGeometry(0.76, 0), scale: [1.1, 0.54, 0.86], pos: [-1.12, -0.08, 0.1] },
    { geo: new THREE.OctahedronGeometry(0.72, 0), scale: [1.04, 0.5, 0.82], pos: [1.12, -0.1, -0.08] },
  ];

  const nonIndexed = [];
  let totalVerts = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    g.scale(p.scale[0], p.scale[1], p.scale[2]);
    g.translate(p.pos[0], p.pos[1], p.pos[2]);
    nonIndexed.push(g);
    totalVerts += g.attributes.position.count;
    if (g !== p.geo) p.geo.dispose();
  }

  const positions = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (let i = 0; i < nonIndexed.length; i++) {
    const arr = nonIndexed[i].attributes.position.array;
    positions.set(arr, offset);
    offset += arr.length;
    nonIndexed[i].dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.computeVertexNormals();
  return merged;
}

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
  renderer.toneMappingExposure = 0.98;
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

  // --- Scene & Warm Mediterranean Backdrop / Distant Canyon Fog ---
  const scene = new THREE.Scene();
  scene.background = MOOD_DAY.background.clone();
  scene.fog = new THREE.Fog(MOOD_DAY.fogColor.getHex(), 78, 155);

  // --- Procedural Warm Mediterranean SkyDome ---
  const skyUniforms = {
    uTopColor: { value: MOOD_DAY.skyTop.clone() },
    uMidColor: { value: MOOD_DAY.skyMid.clone() },
    uHorizonColor: { value: MOOD_DAY.skyHorizon.clone() },
    uCanyonColor: { value: MOOD_DAY.skyCanyon.clone() },
    uSunColor: { value: MOOD_DAY.skySun.clone() },
    uSunDir: { value: new THREE.Vector3(-0.34, -0.14, -0.93).normalize() },
  };
  const skyGeo = new THREE.SphereGeometry(
    170,
    isMobile ? 14 : 20,
    isMobile ? 10 : 14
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
  skyDome.name = 'MediterraneanSkyDome';
  skyDome.renderOrder = -1000;
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // --- 8 Stylized Low-Poly Drifting Clouds (1 InstancedMesh, 288 tris <= 320, 0 shadows) ---
  const cloudGeo = buildMergedCloudGeometry();
  const cloudMat = new THREE.MeshLambertMaterial({
    color: MOOD_DAY.cloudColor.clone(),
    flatShading: true,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    fog: false,
  });
  const cloudMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUD_COUNT);
  cloudMesh.name = 'DriftingClouds';
  cloudMesh.castShadow = false;
  cloudMesh.receiveShadow = false;
  cloudMesh.frustumCulled = false;

  // Placed serenely above the northern canyon rim (z = -16..-22) and flanking outer gorges
  // so 4-5 puffy clouds are always visibly drifting across the upper sky strip on 390x844 mobile
  // (and all 8 sweep across wide desktop sky) without ever obstructing the Keep or courtyard.
  const cloudData = [
    { x: -12.5, y: 4.8, z: -18.2, sx: 1.85, sy: 1.15, sz: 1.45, speed: 0.58, bobPhase: 0.3, minX: -24, maxX: 20 },
    { x: -5.2,  y: 5.4, z: -19.8, sx: 2.2,  sy: 1.3,  sz: 1.65, speed: 0.46, bobPhase: 1.4, minX: -25, maxX: 22 },
    { x: 1.8,   y: 5.0, z: -18.6, sx: 1.95, sy: 1.2,  sz: 1.5,  speed: 0.64, bobPhase: 2.6, minX: -24, maxX: 20 },
    { x: -8.6,  y: 4.2, z: -16.8, sx: 1.45, sy: 0.95, sz: 1.2,  speed: 0.78, bobPhase: 3.8, minX: -22, maxX: 18 },
    { x: 8.8,   y: 5.6, z: -20.5, sx: 2.35, sy: 1.35, sz: 1.75, speed: 0.52, bobPhase: 4.9, minX: -25, maxX: 24 },
    { x: -19.0, y: 5.2, z: -19.4, sx: 2.1,  sy: 1.25, sz: 1.6,  speed: 0.62, bobPhase: 5.5, minX: -26, maxX: 22 },
    { x: -20.5, y: 3.6, z: -12.0, sx: 1.9,  sy: 1.1,  sz: 1.5,  speed: 0.5,  bobPhase: 2.1, minX: -28, maxX: -14 },
    { x: 16.5,  y: 3.8, z: -13.5, sx: 2.0,  sy: 1.15, sz: 1.55, speed: 0.48, bobPhase: 4.2, minX: 11,  maxX: 26 },
  ];
  const cloudDummy = new THREE.Object3D();
  let cloudTime = 0;

  function syncCloudMatrices(dt) {
    cloudTime += dt;
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const c = cloudData[i];
      c.x += c.speed * dt;
      if (c.x > c.maxX) c.x = c.minX;
      const bobY = Math.sin(cloudTime * 0.55 + c.bobPhase) * 0.22;
      cloudDummy.position.set(c.x, c.y + bobY, c.z);
      cloudDummy.rotation.set(0, (i * 0.41) % Math.PI, 0);
      cloudDummy.scale.set(c.sx, c.sy, c.sz);
      cloudDummy.updateMatrix();
      cloudMesh.setMatrixAt(i, cloudDummy.matrix);
    }
    cloudMesh.instanceMatrix.needsUpdate = true;
  }
  syncCloudMatrices(0);
  scene.add(cloudMesh);

  // --- Lightweight Procedural Warm Studio PMREM (zero draw calls/frame; crisp metallic crown/blade glints) ---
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
      envScene.background = new THREE.Color(0x4a3830);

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

      // Mediterranean sky canopy
      addPanel(24, 24, [0, 9.5, 0], Math.PI / 2, [1.28, 1.32, 1.24]);
      // Deep warm terracotta floor bounce
      addPanel(26, 26, [0, -7, 0], -Math.PI / 2, [0.34, 0.24, 0.18]);
      // Creamy-gold solar key softbox
      addPanel(10, 8, [8.5, 7.5, 6.0], null, [2.05, 1.84, 1.48]);
      // Vivid turquoise-sky rim catchlight for blue armor & steel blades
      addPanel(10, 7, [-9.0, 5.5, -6.5], null, [0.65, 1.28, 1.62]);
      // Front-side bounce strip so camera-facing gold crowns & boss cleavers gleam
      addPanel(14, 5.5, [2.0, 2.5, 10.5], null, [1.18, 1.06, 0.92]);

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
  scene.environmentIntensity = 0.48;

  // --- Sculptural Warm Sunlit Lighting (Strong Volume Contrast, Zero Blown-Out Glare) ---
  // 1) Warm sunlit sky + deeper terracotta canyon ground bounce
  const hemiLight = new THREE.HemisphereLight(
    MOOD_DAY.hemiSky.getHex(),
    MOOD_DAY.hemiGround.getHex(),
    isMobile ? MOOD_DAY.hemiIntensityMobile : MOOD_DAY.hemiIntensityDesktop
  );
  hemiLight.position.set(0, 32, 0);
  scene.add(hemiLight);

  // 2) Warm creamy-gold solar key light (0 shadow pass on mobile; 1024 PCFShadowMap on desktop)
  const sunLight = new THREE.DirectionalLight(
    MOOD_DAY.sunColor.getHex(),
    isMobile ? MOOD_DAY.sunIntensityMobile : MOOD_DAY.sunIntensityDesktop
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

  // 3) Rich turquoise-sky rim light from back-left so blue knights, gold crowns & red horde pop in 3D
  const rimLight = new THREE.DirectionalLight(
    MOOD_DAY.rimColor.getHex(),
    MOOD_DAY.rimIntensity
  );
  rimLight.position.set(-24, 18, -16);
  rimLight.castShadow = false;
  scene.add(rimLight);

  // --- Wave Mood Transition State (Waves 1-4 Day -> Waves 5-7 Crimson-Gold Sunset) ---
  let currentMood = 0;
  let targetMood = 0;

  function applyMoodBlend(t) {
    const k = THREE.MathUtils.clamp(t, 0, 1);

    scene.background.copy(MOOD_DAY.background).lerp(MOOD_SUNSET.background, k);
    if (scene.fog) {
      scene.fog.color.copy(MOOD_DAY.fogColor).lerp(MOOD_SUNSET.fogColor, k);
    }

    skyUniforms.uTopColor.value.copy(MOOD_DAY.skyTop).lerp(MOOD_SUNSET.skyTop, k);
    skyUniforms.uMidColor.value.copy(MOOD_DAY.skyMid).lerp(MOOD_SUNSET.skyMid, k);
    skyUniforms.uHorizonColor.value.copy(MOOD_DAY.skyHorizon).lerp(MOOD_SUNSET.skyHorizon, k);
    skyUniforms.uCanyonColor.value.copy(MOOD_DAY.skyCanyon).lerp(MOOD_SUNSET.skyCanyon, k);
    skyUniforms.uSunColor.value.copy(MOOD_DAY.skySun).lerp(MOOD_SUNSET.skySun, k);

    sunLight.color.copy(MOOD_DAY.sunColor).lerp(MOOD_SUNSET.sunColor, k);
    const sunDay = isMobile ? MOOD_DAY.sunIntensityMobile : MOOD_DAY.sunIntensityDesktop;
    const sunSet = isMobile ? MOOD_SUNSET.sunIntensityMobile : MOOD_SUNSET.sunIntensityDesktop;
    sunLight.intensity = THREE.MathUtils.lerp(sunDay, sunSet, k);

    hemiLight.color.copy(MOOD_DAY.hemiSky).lerp(MOOD_SUNSET.hemiSky, k);
    hemiLight.groundColor.copy(MOOD_DAY.hemiGround).lerp(MOOD_SUNSET.hemiGround, k);
    const hemiDay = isMobile ? MOOD_DAY.hemiIntensityMobile : MOOD_DAY.hemiIntensityDesktop;
    const hemiSet = isMobile ? MOOD_SUNSET.hemiIntensityMobile : MOOD_SUNSET.hemiIntensityDesktop;
    hemiLight.intensity = THREE.MathUtils.lerp(hemiDay, hemiSet, k);

    rimLight.color.copy(MOOD_DAY.rimColor).lerp(MOOD_SUNSET.rimColor, k);
    rimLight.intensity = THREE.MathUtils.lerp(MOOD_DAY.rimIntensity, MOOD_SUNSET.rimIntensity, k);

    cloudMat.color.copy(MOOD_DAY.cloudColor).lerp(MOOD_SUNSET.cloudColor, k);
  }

  function setWaveMood(waveNum = 1, immediate = false) {
    const w = Number.isFinite(Number(waveNum)) ? Math.max(1, Math.floor(Number(waveNum))) : 1;
    // Waves 1-4: crisp sunlit Mediterranean day (0.0)
    // Wave 5: warm amber dusk (0.45)
    // Wave 6: fiery sunset (0.78)
    // Wave 7+: dramatic crimson-gold siege sunset (1.0)
    if (w <= 4) {
      targetMood = 0;
    } else if (w === 5) {
      targetMood = 0.45;
    } else if (w === 6) {
      targetMood = 0.78;
    } else {
      targetMood = 1.0;
    }

    if (immediate) {
      currentMood = targetMood;
      applyMoodBlend(currentMood);
    }
    return targetMood;
  }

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

  const camera = new THREE.PerspectiveCamera(FOV_PORTRAIT, 9 / 16, 0.5, 240);

  let baseFov = FOV_PORTRAIT;
  let fovImpulse = 0;
  let currentFovOffset = 0;
  let aspectOffsetScale = 1.0;
  let currentLookX = BASE_LOOK_X;
  let currentLookY = BASE_LOOK_Y;
  let currentLookZ = BASE_LOOK_Z;
  let bossZoom = 0;
  let hasUpdatedOnce = false;
  let frameCounter = 0;

  // --- Trauma-Based Screen Shake ---
  let trauma = 0;
  let shakeTime = 0;
  const TRAUMA_DECAY = 2.4;
  const MAX_SHAKE_POS = 0.68;
  const MAX_SHAKE_ROLL = 0.026;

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

    baseFov = targetFov;
    camera.aspect = aspect;
    camera.fov = baseFov + currentFovOffset;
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

  function pulseFov(degrees = 2.8) {
    if (typeof degrees !== 'number' || !Number.isFinite(degrees) || degrees <= 0) return;
    fovImpulse = Math.min(MAX_FOV_PULSE, Math.max(fovImpulse, degrees) + Math.min(fovImpulse, degrees) * 0.2);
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
    frameCounter += 1;

    // Smooth wave mood transition (Mediterranean day -> crimson-gold sunset on Waves 5-7)
    if (Math.abs(targetMood - currentMood) > 0.0005) {
      currentMood += (targetMood - currentMood) * (1 - Math.exp(-1.4 * safeDt));
      if (Math.abs(targetMood - currentMood) <= 0.0005) {
        currentMood = targetMood;
      }
      applyMoodBlend(currentMood);
    }

    // Drift the 8 stylized low-poly clouds smoothly (throttled to every 2nd frame on mobile)
    if (!isMobile || (frameCounter & 1) === 0) {
      syncCloudMatrices(isMobile ? safeDt * 2 : safeDt);
    }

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

    // Dramatic spring FOV pulse (meteor barrage & massive chain explosions)
    if (fovImpulse > 0.005 || currentFovOffset > 0.005) {
      fovImpulse *= Math.exp(-2.8 * safeDt);
      if (fovImpulse < 0.005) fovImpulse = 0;
      const pulseAlpha = 1 - Math.exp(-13.0 * safeDt);
      currentFovOffset += (fovImpulse - currentFovOffset) * pulseAlpha;
      if (currentFovOffset < 0.005 && fovImpulse === 0) currentFovOffset = 0;
      const nextFov = baseFov + currentFovOffset;
      if (Math.abs(nextFov - camera.fov) > 0.005) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }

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
    fovImpulse = 0;
    currentFovOffset = 0;
    lowFpsAccum = 0;
    highFpsAccum = 0;
    setWaveMood(1, true);
    if (Math.abs(camera.fov - baseFov) > 0.001) {
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
    }
  }

  function onWaveStart(payload) {
    const waveNum = typeof payload === 'number' ? payload : payload?.wave;
    if (Number.isFinite(waveNum)) {
      setWaveMood(waveNum, false);
    }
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
    shake(0.68);
    pulseFov(2.0);
  }

  function onKeepHit() {
    shake(0.28);
  }

  function onPadBuilt() {
    shake(0.2);
  }

  function onSkillMeteor() {
    shake(0.32);
    pulseFov(4.2);
  }

  function onMeteorImpact() {
    shake(0.72);
    pulseFov(2.4);
  }

  function onKegExplode() {
    shake(0.56);
    pulseFov(1.4);
  }

  function onBomberExplode() {
    shake(0.46);
    pulseFov(1.0);
  }

  if (events && typeof events.on === 'function') {
    const bindings = [
      ['game:start', onGameStart],
      ['wave:start', onWaveStart],
      ['shake', shake],
      ['catapult:boom', onCatapultBoom],
      ['king:whirlwind', onKingWhirlwind],
      ['boss:spawn', onBossSpawn],
      ['boss:kill', onBossKill],
      ['keep:hit', onKeepHit],
      ['pad:built', onPadBuilt],
      ['pad:upgraded', onPadBuilt],
      ['skill:meteor', onSkillMeteor],
      ['meteor:impact', onMeteorImpact],
      ['keg:explode', onKegExplode],
      ['bomber:explode', onBomberExplode],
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

    scene.remove(skyDome);
    skyGeo.dispose();
    skyMat.dispose();

    scene.remove(cloudMesh);
    cloudGeo.dispose();
    cloudMat.dispose();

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
    pulseFov,
    setWaveMood,
    updatePerformance,
    getGroundBasis,
    resize,
    dispose,
  };
}
