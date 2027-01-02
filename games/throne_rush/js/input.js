/**
 * Война за трон (Throne Rush) — 1-Finger Floating Isometric Joystick,
 * Keyboard Controls (WASD / Arrows / Space / E / Q),
 * Smart Pro Demo Autopilot (?demo=1), and Hilarious Fake-Ad Bot (?adbot=1).
 *
 * Pure ES module (zero external dependencies).
 */

import { MAP, PADS } from './config.js';

// Matches scene.js diagonal 3/4 isometric offset (+5.5, +25.0, +22.0) when live camera is not passed.
// Automatically adapts to any live Three.js camera passed via createInput({ camera }) or update(dt, { camera }).
const DEFAULT_CAM_OFFSET_X = 5.5;
const DEFAULT_CAM_OFFSET_Z = 22.0;

// Floating virtual joystick tuning (snappy Brawl Stars / Archero mobile feel)
const JOY_DEADZONE_PX = 6;
const JOY_MAX_RADIUS_PX = 48;
const JOY_FOLLOW_RADIUS_PX = 66;

// Arena geometry constants from config/map for stair-aware autopilot routing
const STAIR_TOP_Z = MAP?.stairs?.minZ ?? 1.0;
const STAIR_BOT_Z = MAP?.stairs?.maxZ ?? 6.2;
const STAIR_SAFE_HALF_W = Math.max(1.5, (MAP?.stairs?.maxX ?? 3.2) - 0.9);
const KEEP_X = MAP?.keep?.x ?? -5.5;
const KEEP_Z = MAP?.keep?.z ?? -7.5;
const KEEP_AVOID_R = (MAP?.keep?.radius ?? 2.8) + 0.95;

// Build priority order for smart ?demo=1 autopilot (v2):
// 25 Left Tower -> 30 Gold Mine -> 35 Barricade -> 40 Oil Trap -> 45 Catapult -> 50 Frost Tower -> 55 Barracks -> 60 Keep -> upgrades
const DEMO_BUILD_ORDER = [
  'pad_left_stairs',
  'pad_gold_mine',
  'pad_barricade',
  'pad_oil_trap',
  'pad_catapult',
  'pad_frost_tower',
  'pad_barracks',
  'pad_keep',
  'tower_right_stairs',
  'tower_outpost',
];

// Roguelite "Дар Короля" priority ranking for ?demo=1 auto-picker (after 0.6s pause)
const DEMO_BLESSING_PRIORITY = [
  'warhorse',
  'chain_lightning',
  'fire_arrows',
  'mega_boulders',
  'frost_whirlwind',
  'champion_knights',
  'gold_magnet',
  'royal_rush',
];
const DEMO_BLESSING_DELAY_SEC = 0.6;

// Layout-independent keyboard bindings (EN + RU layouts!)
const UP_CODES = new Set(['KeyW', 'ArrowUp']);
const DOWN_CODES = new Set(['KeyS', 'ArrowDown']);
const LEFT_CODES = new Set(['KeyA', 'ArrowLeft']);
const RIGHT_CODES = new Set(['KeyD', 'ArrowRight']);
const WHIRLWIND_CODES = new Set(['Space', 'KeyE']);
const RALLY_CODES = new Set(['KeyQ']);
const METEOR_CODES = new Set(['KeyR']);

const UP_KEYS = new Set(['w', 'W', 'ArrowUp', 'ц', 'Ц']);
const DOWN_KEYS = new Set(['s', 'S', 'ArrowDown', 'ы', 'Ы']);
const LEFT_KEYS = new Set(['a', 'A', 'ArrowLeft', 'ф', 'Ф']);
const RIGHT_KEYS = new Set(['d', 'D', 'ArrowRight', 'в', 'В']);
const WHIRLWIND_KEYS = new Set([' ', 'e', 'E', 'у', 'У']);
const RALLY_KEYS = new Set(['q', 'Q', 'й', 'Й']);
const METEOR_KEYS = new Set(['r', 'R', 'к', 'К']);

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function isInteractiveTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return Boolean(
    target.closest(
      'button, a, input, select, textarea, label, [role="button"], [data-ui-interactive], .hud-actions, .modal-card, .menu-card, .result-card, .blessing-card, #modal-blessings'
    )
  );
}

function isEditableElement(el) {
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    Boolean(el.isContentEditable)
  );
}

function parseInitialUrlMode() {
  if (typeof window === 'undefined' || !window.location || typeof window.location.search !== 'string') {
    return null;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const demoVal = (params.get('demo') || '').trim().toLowerCase();
    if (demoVal === '1' || demoVal === 'true' || demoVal === 'yes') {
      return 'demo';
    }
    const adbotVal = (params.get('adbot') || '').trim().toLowerCase();
    if (adbotVal === '1' || adbotVal === 'true' || adbotVal === 'yes') {
      return 'adbot';
    }
    const modeVal = (params.get('mode') || '').trim().toLowerCase();
    if (modeVal === 'demo') return 'demo';
    if (modeVal === 'adbot') return 'adbot';
  } catch {
    // Ignore malformed query string
  }
  return null;
}

function resolveArray(source, methods = ['getActive', 'getAll', 'getPads', 'getCoins', 'getEnemies']) {
  if (!source) return [];
  if (Array.isArray(source)) return source;
  for (let i = 0; i < methods.length; i += 1) {
    const fn = source[methods[i]];
    if (typeof fn === 'function') {
      try {
        const res = fn.call(source);
        if (Array.isArray(res)) return res;
      } catch {
        // Ignore defensive getter error
      }
    }
  }
  if (Array.isArray(source.list)) return source.list;
  if (Array.isArray(source.items)) return source.items;
  if (Array.isArray(source.coins)) return source.coins;
  if (Array.isArray(source.enemies)) return source.enemies;
  if (Array.isArray(source.pads)) return source.pads;
  return [];
}

function getPosXZ(ent) {
  if (!ent) return null;
  if (typeof ent.getPosition === 'function') {
    try {
      const p = ent.getPosition();
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) {
        return { x: p.x, z: p.z };
      }
    } catch {
      // fallback below
    }
  }
  const x = ent.x ?? ent.position?.x ?? ent.mesh?.position?.x ?? ent.group?.position?.x;
  const z = ent.z ?? ent.position?.z ?? ent.mesh?.position?.z ?? ent.group?.position?.z;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return { x, z };
}

/**
 * Create the Throne Rush input & autopilot controller.
 *
 * @param {object} opts
 * @param {HTMLElement|Window} [opts.canvasEl] - Canvas or container element for touch/mouse joystick
 * @param {HTMLElement|Window} [opts.domElement] - Optional alias for canvasEl
 * @param {object} [opts.state] - Shared mutable game state
 * @param {object} [opts.events] - EventBus (`input:whirlwind`, `input:rally`)
 * @param {object} [opts.camera] - Optional Three.js camera for live XZ basis projection
 */
export function createInput({ canvasEl, domElement, state, events, camera: initCamera } = {}) {
  const hasWindow = typeof window !== 'undefined';
  const hasDocument = typeof document !== 'undefined';
  const targetEl = canvasEl || domElement || (hasWindow ? window : null);
  const supportsPointerEvents = Boolean(hasWindow && 'PointerEvent' in window);

  // Preserve & ensure touch-action: none so mobile browsers / Telegram never steal joystick swipes
  let prevTouchAction = null;
  const isHtmlElement = Boolean(
    targetEl && targetEl.style && typeof targetEl.getBoundingClientRect === 'function'
  );
  if (isHtmlElement) {
    prevTouchAction = targetEl.style.touchAction;
    if (!prevTouchAction) {
      targetEl.style.touchAction = 'none';
    }
  }

  // ---- Isometric Camera Horizontal Basis (Screen UP -> fwd, Screen RIGHT -> right) ----
  const defaultLen = Math.hypot(DEFAULT_CAM_OFFSET_X, DEFAULT_CAM_OFFSET_Z) || 1;
  let camFwdX = -DEFAULT_CAM_OFFSET_X / defaultLen;
  let camFwdZ = -DEFAULT_CAM_OFFSET_Z / defaultLen;
  let camRightX = -camFwdZ;
  let camRightZ = camFwdX;

  function updateCameraBasis(cam) {
    const activeCam = cam || initCamera;
    if (!activeCam) return;

    // Prefer matrixWorld column 2 (+Z points toward viewer -> -col2 is screen UP on XZ plane)
    const el = activeCam.matrixWorld?.elements;
    if (el && el.length >= 16) {
      const fx = -el[8];
      const fz = -el[10];
      const len = Math.hypot(fx, fz);
      if (len > 1e-3 && Number.isFinite(len)) {
        camFwdX = fx / len;
        camFwdZ = fz / len;
        // Right-handed Y-up: right = forward x (0, 1, 0) = (-fwdZ, 0, fwdX)
        camRightX = -camFwdZ;
        camRightZ = camFwdX;
        return;
      }
    }

    // Fallback: use camera.position relative to arena look center (0.3, 3.6)
    const pos = activeCam.position;
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.z)) {
      const fx = 0.3 - pos.x;
      const fz = 3.6 - pos.z;
      const len = Math.hypot(fx, fz);
      if (len > 1e-3) {
        camFwdX = fx / len;
        camFwdZ = fz / len;
        camRightX = -camFwdZ;
        camRightZ = camFwdX;
      }
    }
  }

  updateCameraBasis(initCamera);

  /**
   * Project screen-space stick vector (sx: +right, sy: +down) into world XZ movement { dx, dz }.
   * Swiping UP on screen (sy = -1) moves the King UP on screen toward the Keep!
   * Swiping DOWN on screen (sy = +1) moves the King DOWN on screen toward the Stairs & Valley!
   */
  function screenToWorld(sx, sy) {
    if (!Number.isFinite(sx) || !Number.isFinite(sy)) return { dx: 0, dz: 0 };
    const mag = Math.hypot(sx, sy);
    if (mag < 1e-5) return { dx: 0, dz: 0 };
    const scale = mag > 1 ? 1 / mag : 1;
    const nx = sx * scale;
    const up = -sy * scale; // DOM Y is downward; screen UP is -sy
    return {
      dx: nx * camRightX + up * camFwdX,
      dz: nx * camRightZ + up * camFwdZ,
    };
  }

  // ---- Mode State (URL ?demo=1 / ?adbot=1 + setMode + state.mode sync) ----
  const urlMode = parseInitialUrlMode();
  let explicitMode = urlMode; // 'demo' | 'adbot' | 'player' | null
  let suppressedStateAdBot = false;

  if (state) {
    if (urlMode === 'demo') {
      state.demoMode = true;
      state.adBotMode = false;
    } else if (urlMode === 'adbot') {
      state.adBotMode = true;
      state.demoMode = false;
      state.mode = 'adbot';
    }
  }

  function isDemo() {
    if (explicitMode === 'demo') return true;
    if (explicitMode === 'adbot' || explicitMode === 'player') return false;
    return Boolean(state?.demoMode === true);
  }

  function isAdBot() {
    if (explicitMode === 'adbot') return true;
    if (explicitMode === 'demo') return false;
    if (state) {
      if (state.mode !== 'adbot') {
        suppressedStateAdBot = false;
      }
      if (state.adBotMode === true) return true;
      if (state.mode === 'adbot' && !suppressedStateAdBot) return true;
    }
    return false;
  }

  function setMode(m) {
    const normalized = typeof m === 'string' ? m.trim().toLowerCase() : '';
    if (normalized === 'demo') {
      explicitMode = 'demo';
      suppressedStateAdBot = true;
      if (state) {
        state.demoMode = true;
        state.adBotMode = false;
      }
    } else if (normalized === 'adbot') {
      explicitMode = 'adbot';
      suppressedStateAdBot = false;
      if (state) {
        state.adBotMode = true;
        state.demoMode = false;
        state.mode = 'adbot';
      }
    } else if (
      normalized === 'player' ||
      normalized === 'manual' ||
      normalized === 'campaign' ||
      normalized === 'endless' ||
      normalized === ''
    ) {
      explicitMode = normalized === 'player' || normalized === 'manual' ? 'player' : null;
      suppressedStateAdBot = Boolean(state && state.mode === 'adbot');
      if (state) {
        state.demoMode = false;
        state.adBotMode = false;
        if (normalized === 'campaign' || normalized === 'endless') {
          state.mode = normalized;
          suppressedStateAdBot = false;
        }
      }
    }
    clearJoystick();
    outVec.dx = 0;
    outVec.dz = 0;
  }

  // ---- Output State (reused objects -> zero per-frame allocations) ----
  const outVec = { dx: 0, dz: 0 };
  const joyVisual = {
    active: false,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    dx: 0,
    dy: 0,
  };

  let disposed = false;

  // ---- Floating Virtual Joystick State (strictly single-source deduped) ----
  let activeSource = null; // 'pointer' | 'touch' | 'mouse' | null
  let activePointerId = null;
  let activeTouchId = null;
  let lastTouchEndTs = -10000;

  let joyOriginX = 0;
  let joyOriginY = 0;
  let joyCurrentX = 0;
  let joyCurrentY = 0;
  let joyScreenDx = 0;
  let joyScreenDy = 0;

  // ---- Keyboard State ----
  let keyUp = false;
  let keyDown = false;
  let keyLeft = false;
  let keyRight = false;

  // ---- Autopilot Internal State (?demo=1 & ?adbot=1) ----
  let aiTime = 0;
  let aiWhirlwindEmitCd = 0;
  let aiRallyEmitCd = 6.0;
  let aiMeteorEmitCd = 0;
  let demoBlessingTimer = 0;
  let demoBlessingStartMs = 0;
  let demoBlessingPickCd = 0;
  let adBotBailTimer = 0;
  let adBotBailTargetX = 3.5;
  let adBotBailTargetZ = -4.0;
  let adBotTeasePhase = 0;
  let adBotWhiffCd = 5.5;
  let demoLockedPadId = null;
  let demoLockedPadLevel = -1;

  function isPlayablePhase() {
    if (state?.blessingPending) return false;
    if (!state || state.phase === undefined || state.phase === null) return true;
    return state.phase === 'playing';
  }

  function syncJoystickVisual() {
    joyVisual.active = activeSource !== null && isPlayablePhase() && !isDemo() && !isAdBot();
    joyVisual.originX = joyOriginX;
    joyVisual.originY = joyOriginY;
    joyVisual.currentX = joyCurrentX;
    joyVisual.currentY = joyCurrentY;
    joyVisual.dx = joyScreenDx;
    joyVisual.dy = joyScreenDy;
  }

  function clearJoystick() {
    if (
      activeSource === 'pointer' &&
      activePointerId !== null &&
      targetEl &&
      typeof targetEl.releasePointerCapture === 'function'
    ) {
      try {
        targetEl.releasePointerCapture(activePointerId);
      } catch {
        // Ignore if capture was already released or synthetic event
      }
    }
    activeSource = null;
    activePointerId = null;
    activeTouchId = null;
    joyScreenDx = 0;
    joyScreenDy = 0;
    syncJoystickVisual();
  }

  function clearKeys() {
    keyUp = false;
    keyDown = false;
    keyLeft = false;
    keyRight = false;
  }

  function startJoystick(clientX, clientY) {
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    joyOriginX = clientX;
    joyOriginY = clientY;
    joyCurrentX = clientX;
    joyCurrentY = clientY;
    joyScreenDx = 0;
    joyScreenDy = 0;
    syncJoystickVisual();
  }

  function moveJoystick(clientX, clientY) {
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    joyCurrentX = clientX;
    joyCurrentY = clientY;

    let ox = joyCurrentX - joyOriginX;
    let oy = joyCurrentY - joyOriginY;
    let dist = Math.hypot(ox, oy);

    // Floating tether: smoothly pull origin toward thumb beyond follow radius so reversing feels instant
    if (dist > JOY_FOLLOW_RADIUS_PX) {
      const pull = dist - JOY_FOLLOW_RADIUS_PX;
      const nx = ox / dist;
      const ny = oy / dist;
      joyOriginX += nx * pull;
      joyOriginY += ny * pull;
      ox = joyCurrentX - joyOriginX;
      oy = joyCurrentY - joyOriginY;
      dist = JOY_FOLLOW_RADIUS_PX;
    }

    if (dist <= JOY_DEADZONE_PX) {
      joyScreenDx = 0;
      joyScreenDy = 0;
    } else {
      const effective = Math.min(1, (dist - JOY_DEADZONE_PX) / (JOY_MAX_RADIUS_PX - JOY_DEADZONE_PX));
      joyScreenDx = (ox / dist) * effective;
      joyScreenDy = (oy / dist) * effective;
    }

    syncJoystickVisual();
  }

  // ---- Pointer Events (Primary Unified Touch/Pen/Mouse Stream) ----
  function onPointerDown(e) {
    if (disposed || !isPlayablePhase()) return;
    if (isInteractiveTarget(e.target)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (activeSource !== null) return; // Keep primary movement finger locked while tapping skill buttons

    activeSource = 'pointer';
    activePointerId = e.pointerId;
    startJoystick(e.clientX, e.clientY);

    if (targetEl && typeof targetEl.setPointerCapture === 'function') {
      try {
        targetEl.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic events in headless tests may throw NotFoundError
      }
    }
  }

  function onPointerMove(e) {
    if (disposed || activeSource !== 'pointer') return;
    if (e.pointerId !== activePointerId) return;

    if (e.pointerType === 'mouse' && e.buttons === 0) {
      clearJoystick();
      return;
    }
    if (!isPlayablePhase()) {
      clearJoystick();
      return;
    }
    moveJoystick(e.clientX, e.clientY);
  }

  function onPointerUpOrCancel(e) {
    if (activeSource !== 'pointer' || e.pointerId !== activePointerId) return;
    if (e.pointerType === 'touch') {
      lastTouchEndTs = nowMs();
    }
    clearJoystick();
  }

  // ---- Touch Events (passive:false scroll/swipe lock + fallback if PointerEvents absent) ----
  function findTouchById(touchList, id) {
    if (!touchList) return null;
    for (let i = 0; i < touchList.length; i += 1) {
      if (touchList[i].identifier === id) return touchList[i];
    }
    return null;
  }

  function onTouchStart(e) {
    if (disposed || !isPlayablePhase()) return;
    if (isInteractiveTarget(e.target)) return;

    // Never double-count if PointerEvents already claimed this touch
    if (activeSource === 'pointer') return;
    if (supportsPointerEvents && activeSource !== null) return;

    const touch = e.changedTouches && e.changedTouches[0];
    if (!touch) return;

    activeSource = 'touch';
    activeTouchId = touch.identifier;
    startJoystick(touch.clientX, touch.clientY);
  }

  function onTouchMove(e) {
    if (disposed) return;

    // Block Safari/Telegram pull-to-refresh or vertical swipe dismiss while steering
    if ((activeSource === 'pointer' || activeSource === 'touch') && isPlayablePhase()) {
      if (e.cancelable) {
        e.preventDefault();
      }
    }

    if (activeSource !== 'touch') return;
    if (!isPlayablePhase()) {
      clearJoystick();
      return;
    }

    const touch =
      findTouchById(e.changedTouches, activeTouchId) ||
      findTouchById(e.touches, activeTouchId);
    if (!touch) return;
    moveJoystick(touch.clientX, touch.clientY);
  }

  function onTouchEndOrCancel(e) {
    lastTouchEndTs = nowMs();
    if (activeSource !== 'touch') return;
    const ended = findTouchById(e.changedTouches, activeTouchId);
    if (ended || !e.touches || e.touches.length === 0) {
      clearJoystick();
    }
  }

  // ---- Mouse Fallback (legacy browsers or synthetic MouseEvent QA tests) ----
  function onMouseDown(e) {
    if (disposed || !isPlayablePhase()) return;
    if (e.button !== 0) return;
    if (isInteractiveTarget(e.target)) return;
    if (activeSource !== null) return;
    if (nowMs() - lastTouchEndTs < 600) return;

    activeSource = 'mouse';
    startJoystick(e.clientX, e.clientY);
  }

  function onMouseMove(e) {
    if (disposed || activeSource !== 'mouse') return;
    if (e.buttons === 0) {
      clearJoystick();
      return;
    }
    if (!isPlayablePhase()) {
      clearJoystick();
      return;
    }
    moveJoystick(e.clientX, e.clientY);
  }

  function onMouseUp() {
    if (activeSource === 'mouse') {
      clearJoystick();
    }
  }

  // ---- Keyboard Controls (WASD / Arrows + Space/E Whirlwind + Q Battle Horn + R Meteor Rain) ----
  function onKeyDown(e) {
    if (disposed || isEditableElement(e.target)) return;

    const code = e.code || '';
    const key = e.key || '';

    const isUp = UP_CODES.has(code) || UP_KEYS.has(key);
    const isDown = DOWN_CODES.has(code) || DOWN_KEYS.has(key);
    const isLeft = LEFT_CODES.has(code) || LEFT_KEYS.has(key);
    const isRight = RIGHT_CODES.has(code) || RIGHT_KEYS.has(key);
    const isWhirlwind = WHIRLWIND_CODES.has(code) || WHIRLWIND_KEYS.has(key);
    const isRally = RALLY_CODES.has(code) || RALLY_KEYS.has(key);
    const isMeteor = METEOR_CODES.has(code) || METEOR_KEYS.has(key);

    if (isPlayablePhase() && (code.startsWith('Arrow') || code === 'Space' || key === ' ')) {
      e.preventDefault();
    }

    if (isUp) keyUp = true;
    if (isDown) keyDown = true;
    if (isLeft) keyLeft = true;
    if (isRight) keyRight = true;

    if (!e.repeat && isPlayablePhase()) {
      if (isWhirlwind) {
        events?.emit?.('input:whirlwind');
      } else if (isRally) {
        events?.emit?.('input:rally');
      } else if (isMeteor) {
        events?.emit?.('input:meteor');
      }
    }
  }

  function onKeyUp(e) {
    const code = e.code || '';
    const key = e.key || '';
    if (UP_CODES.has(code) || UP_KEYS.has(key)) keyUp = false;
    if (DOWN_CODES.has(code) || DOWN_KEYS.has(key)) keyDown = false;
    if (LEFT_CODES.has(code) || LEFT_KEYS.has(key)) keyLeft = false;
    if (RIGHT_CODES.has(code) || RIGHT_KEYS.has(key)) keyRight = false;
  }

  function onWindowBlur() {
    clearJoystick();
    clearKeys();
  }

  function onVisibilityChange() {
    if (hasDocument && document.hidden) {
      clearJoystick();
      clearKeys();
    }
  }

  // ---- Attach Event Listeners ----
  if (targetEl && typeof targetEl.addEventListener === 'function') {
    if (supportsPointerEvents) {
      targetEl.addEventListener('pointerdown', onPointerDown);
      if (hasWindow) {
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUpOrCancel);
        window.addEventListener('pointercancel', onPointerUpOrCancel);
      } else {
        targetEl.addEventListener('pointermove', onPointerMove);
        targetEl.addEventListener('pointerup', onPointerUpOrCancel);
        targetEl.addEventListener('pointercancel', onPointerUpOrCancel);
      }
    }

    targetEl.addEventListener('touchstart', onTouchStart, { passive: false });
    targetEl.addEventListener('touchmove', onTouchMove, { passive: false });
    targetEl.addEventListener('touchend', onTouchEndOrCancel, { passive: true });
    targetEl.addEventListener('touchcancel', onTouchEndOrCancel, { passive: true });

    targetEl.addEventListener('mousedown', onMouseDown);
    if (hasWindow) {
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    } else {
      targetEl.addEventListener('mousemove', onMouseMove);
      targetEl.addEventListener('mouseup', onMouseUp);
    }
  }

  if (hasWindow) {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
  }
  if (hasDocument) {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  // =========================================================================
  // STAIR-AWARE & KEEP-SAFE AUTOPILOT NAVIGATION (?demo=1 & ?adbot=1)
  // =========================================================================

  /**
   * Computes a smooth unit world-XZ vector from (kx, kz) toward (tx, tz)
   * that routes cleanly through the central staircase between plateau & valley
   * and glides around the Citadel Keep obstacle (-5.5, -7.5).
   */
  function steerTowardWorld(kx, kz, tx, tz, stopDist = 0.45) {
    let wx = tx;
    let wz = tz;

    const kingOnPlateau = kz < STAIR_TOP_Z + 0.4;
    const kingInValley = kz > STAIR_BOT_Z - 0.4;
    const targetOnPlateau = tz < STAIR_TOP_Z + 0.7;
    const targetInValley = tz > STAIR_BOT_Z - 0.5;
    const targetOnStairs = !targetOnPlateau && !targetInValley;

    // Route through central stone staircase when crossing elevation levels (or targeting pad_oil_trap on stairs)
    if (kingOnPlateau && (targetInValley || targetOnStairs)) {
      if (Math.abs(kx) > STAIR_SAFE_HALF_W) {
        wx = clamp(tx, -STAIR_SAFE_HALF_W * 0.7, STAIR_SAFE_HALF_W * 0.7);
        wz = STAIR_TOP_Z - 0.35;
      } else if (targetInValley) {
        wx = clamp(tx, -STAIR_SAFE_HALF_W * 0.85, STAIR_SAFE_HALF_W * 0.85);
        wz = STAIR_BOT_Z + 0.8;
      }
    } else if (kingInValley && (targetOnPlateau || targetOnStairs)) {
      if (Math.abs(kx) > STAIR_SAFE_HALF_W) {
        wx = clamp(tx, -STAIR_SAFE_HALF_W * 0.7, STAIR_SAFE_HALF_W * 0.7);
        wz = STAIR_BOT_Z + 0.55;
      } else if (targetOnPlateau) {
        wx = clamp(tx, -STAIR_SAFE_HALF_W * 0.85, STAIR_SAFE_HALF_W * 0.85);
        wz = STAIR_TOP_Z - 0.65;
      }
    }

    let vx = wx - kx;
    let vz = wz - kz;
    const dist = Math.hypot(vx, vz);

    if (dist <= stopDist && wx === tx && wz === tz) {
      return { dx: 0, dz: 0 };
    }

    if (dist < 1e-4) return { dx: 0, dz: 0 };
    vx /= dist;
    vz /= dist;

    // Gentle tangent avoidance around Keep (-5.5, -7.5) so autopilot never rubs walls
    const kdx = kx - KEEP_X;
    const kdz = kz - KEEP_Z;
    const kDist = Math.hypot(kdx, kdz);
    if (kDist < KEEP_AVOID_R + 1.0 && kDist > 1e-3) {
      const push = (KEEP_AVOID_R + 1.0 - kDist) / 1.0;
      const nx = kdx / kDist;
      const nz = kdz / kDist;
      // Add radial push + slight tangent slide toward target
      const tx1 = -nz;
      const tz1 = nx;
      const side = tx1 * vx + tz1 * vz >= 0 ? 1 : -1;
      vx += (nx * 1.15 + tx1 * side * 0.75) * push;
      vz += (nz * 1.15 + tz1 * side * 0.75) * push;
      const vLen = Math.hypot(vx, vz);
      if (vLen > 1e-4) {
        vx /= vLen;
        vz /= vLen;
      }
    }

    // Soft braking only on final target approach
    const speedScale =
      wx === tx && wz === tz && dist < stopDist * 2.2
        ? clamp((dist - stopDist) / Math.max(0.1, stopDist * 1.2), 0.25, 1)
        : 1;

    return { dx: vx * speedScale, dz: vz * speedScale };
  }

  function extractContextData(ctx) {
    const c = ctx && typeof ctx === 'object' ? ctx : {};
    const kingPos =
      getPosXZ(c.king) || {
        x: Number.isFinite(state?.kingX) ? state.kingX : MAP?.kingStart?.x ?? 0,
        z: Number.isFinite(state?.kingZ) ? state.kingZ : MAP?.kingStart?.z ?? -2.2,
      };

    const rawPads = resolveArray(c.towers || c.pads, ['getPads', 'getAll']);
    const pads = rawPads.length > 0 ? rawPads : PADS || [];
    const coinSource = c.combatFx || c.coins || null;
    const coins = resolveArray(coinSource, ['getActive', 'getCoins', 'getAll']);
    const hordeSource = c.horde || c.enemies || null;
    const enemies = resolveArray(hordeSource, ['getActive', 'getEnemies', 'getAll']);
    const kegs = resolveArray(c.kegs, ['getActiveKegs', 'getActive', 'getAll']);

    let boss = null;
    if (c.boss) {
      boss = typeof c.boss.getActive === 'function' ? c.boss.getActive() : c.boss;
    } else if (hordeSource && typeof hordeSource.getBoss === 'function') {
      try {
        boss = hordeSource.getBoss();
      } catch {
        boss = null;
      }
    }
    if (boss && (boss.active === false || boss.alive === false || boss.dead)) {
      boss = null;
    }

    return { kingPos, pads, coins, coinSource, enemies, boss, horde: hordeSource, kegs };
  }

  /**
   * Auto-picks the best offered Roguelite Blessing card in ?demo=1 after a 0.6s showcase pause.
   * Priority: warhorse -> chain_lightning -> fire_arrows -> mega_boulders -> rest.
   */
  function handleDemoBlessingAutoPick(safeDt, ctx) {
    if (demoBlessingPickCd > 0) {
      demoBlessingPickCd = Math.max(0, demoBlessingPickCd - (safeDt > 0 ? safeDt : 0.016));
    }

    const pending = Boolean(
      state?.blessingPending ||
      (ctx && ctx.blessingPending)
    );
    if (!isDemo() || !pending) {
      demoBlessingTimer = 0;
      demoBlessingStartMs = 0;
      return false;
    }

    if (demoBlessingStartMs === 0) {
      demoBlessingStartMs = nowMs();
    }
    demoBlessingTimer += safeDt;

    const wallElapsedSec = (nowMs() - demoBlessingStartMs) / 1000;
    const readyBySim = demoBlessingTimer >= DEMO_BLESSING_DELAY_SEC;
    const readyByWall = safeDt === 0 && wallElapsedSec >= DEMO_BLESSING_DELAY_SEC;

    if ((readyBySim || readyByWall) && demoBlessingPickCd <= 0) {
      const rawChoices =
        (Array.isArray(state?.blessingChoices) && state.blessingChoices.length > 0 && state.blessingChoices) ||
        (Array.isArray(ctx?.blessingChoices) && ctx.blessingChoices.length > 0 && ctx.blessingChoices) ||
        (typeof ctx?.blessings?.getChoices === 'function' ? ctx.blessings.getChoices() : null) ||
        [];

      const choiceIds = rawChoices
        .map((c) => (typeof c === 'string' ? c : c && c.id))
        .filter((id) => typeof id === 'string' && id.length > 0);

      let bestId = choiceIds[0] || null;
      if (choiceIds.length > 0) {
        for (let i = 0; i < DEMO_BLESSING_PRIORITY.length; i += 1) {
          const pref = DEMO_BLESSING_PRIORITY[i];
          if (choiceIds.includes(pref)) {
            bestId = pref;
            break;
          }
        }
      }

      if (bestId) {
        demoBlessingTimer = 0;
        demoBlessingStartMs = 0;
        demoBlessingPickCd = 0.25;
        if (typeof ctx?.onPickBlessing === 'function') {
          ctx.onPickBlessing(bestId);
        } else if (typeof ctx?.blessings?.pick === 'function') {
          ctx.blessings.pick(bestId);
        } else {
          events?.emit?.('blessing:pick', { id: bestId });
        }
      }
    }

    return true;
  }

  /**
   * Finds a nearby explosive Powder Keg (with enemies near it) or live Goblin Bomber
   * so ?demo=1 can opportunistically steer in to trigger chain explosions!
   */
  function findNearbyExplosiveTarget(kx, kz, kegs, enemies, horde) {
    // 1) Active powder kegs within reach when enemies are clustered nearby (or right next to King)
    let bestKeg = null;
    let bestKegDist = 8.8;
    for (let i = 0; i < kegs.length; i += 1) {
      const k = kegs[i];
      if (!k || k.active === false || k.exploded || k.detonated) continue;
      const kp = getPosXZ(k);
      if (!kp || kp.z > 16.5) continue;
      const dist = Math.hypot(kp.x - kx, kp.z - kz);
      if (dist > bestKegDist) continue;

      let hasCrowdNearKeg = false;
      if (horde && typeof horde.getDensestCluster === 'function') {
        try {
          const cl = horde.getDensestCluster(kp.x, kp.z, 4.8);
          if (cl && (cl.count || 0) >= 3) hasCrowdNearKeg = true;
        } catch {
          // ignore
        }
      }
      if (!hasCrowdNearKeg && horde && typeof horde.getNearestTarget === 'function') {
        try {
          const near = horde.getNearestTarget(kp.x, kp.z, 4.5);
          if (near) hasCrowdNearKeg = true;
        } catch {
          // ignore
        }
      }
      if (!hasCrowdNearKeg && enemies.length > 0) {
        for (let j = 0; j < enemies.length; j += 1) {
          const en = enemies[j];
          if (!en || en.active === false || en.alive === false || en.dead) continue;
          const ep = getPosXZ(en);
          if (ep && Math.hypot(ep.x - kp.x, ep.z - kp.z) <= 4.6) {
            hasCrowdNearKeg = true;
            break;
          }
        }
      }

      if (hasCrowdNearKeg) {
        bestKegDist = dist;
        bestKeg = { x: kp.x, z: kp.z, stopDist: 1.65 };
      }
    }
    if (bestKeg) return bestKeg;

    // 2) Live Goblin Bomber nearby (sniping it detonates 8-12 surrounding enemies!)
    if (horde && typeof horde.getNearestTarget === 'function') {
      try {
        const nearest = horde.getNearestTarget(kx, kz, 7.5);
        if (nearest && nearest.type === 'bomber' && Number.isFinite(nearest.x) && Number.isFinite(nearest.z) && nearest.z <= 14.5) {
          return { x: nearest.x, z: nearest.z, stopDist: 1.8 };
        }
      } catch {
        // ignore
      }
    }
    if (horde && typeof horde.getBombers === 'function') {
      try {
        const bombers = horde.getBombers();
        if (Array.isArray(bombers)) {
          let bestB = null;
          let bestBDist = 8.0;
          for (let i = 0; i < bombers.length; i += 1) {
            const b = bombers[i];
            const bp = getPosXZ(b);
            if (!bp || bp.z > 14.5) continue;
            const d = Math.hypot(bp.x - kx, bp.z - kz);
            if (d < bestBDist) {
              bestBDist = d;
              bestB = { x: bp.x, z: bp.z, stopDist: 1.8 };
            }
          }
          if (bestB) return bestB;
        }
      } catch {
        // ignore
      }
    }
    for (let i = 0; i < enemies.length; i += 1) {
      const en = enemies[i];
      if (!en || en.active === false || en.alive === false || en.dead || en.type !== 'bomber') continue;
      const ep = getPosXZ(en);
      if (!ep || ep.z > 14.5) continue;
      if (Math.hypot(ep.x - kx, ep.z - kz) <= 7.8) {
        return { x: ep.x, z: ep.z, stopDist: 1.8 };
      }
    }

    return null;
  }

  function findBestCoinTarget(kx, kz, coins, coinSource, maxZ = 16.5) {
    // 1) Fast path for live combat_fx.js (`getNearestCoin(x, z, maxR)`)
    if (coinSource && typeof coinSource.getNearestCoin === 'function') {
      try {
        const nearKing = coinSource.getNearestCoin(kx, kz, 22);
        if (nearKing && Number.isFinite(nearKing.x) && Number.isFinite(nearKing.z) && nearKing.z <= maxZ) {
          return { x: nearKing.x, z: nearKing.z };
        }
        // Fallback: check right around the central stairs where archer towers drop gold!
        const nearStairs = coinSource.getNearestCoin(0, 4.5, 13.5);
        if (nearStairs && Number.isFinite(nearStairs.x) && Number.isFinite(nearStairs.z) && nearStairs.z <= maxZ) {
          return { x: nearStairs.x, z: nearStairs.z };
        }
      } catch {
        // fallback to array scan
      }
    }

    // 2) Array fallback
    let bestCoin = null;
    let bestCoinScore = Infinity;
    for (let i = 0; i < coins.length; i += 1) {
      const c = coins[i];
      if (!c || c.active === false || c.collected) continue;
      const cp = getPosXZ(c);
      if (!cp || cp.z > maxZ) continue;
      const dist = Math.hypot(cp.x - kx, cp.z - kz);
      const val = Math.max(1, Number(c.value) || 1);
      const stairBias = Math.abs(cp.x) < 5.5 && cp.z < 12.5 ? -2.2 : 0;
      const score = dist / Math.sqrt(val) + stairBias;
      if (score < bestCoinScore) {
        bestCoinScore = score;
        bestCoin = cp;
      }
    }
    return bestCoin;
  }

  function findKeepBreachEnemy(enemies, horde) {
    // Fast spatial-hash path for live horde.js (`getNearestTarget(keepX, keepZ, maxR)`)
    if (horde && typeof horde.getNearestTarget === 'function') {
      try {
        const threat = horde.getNearestTarget(KEEP_X, KEEP_Z, 7.5);
        if (threat && Number.isFinite(threat.x) && Number.isFinite(threat.z) && threat.z <= 0.8) {
          return { x: threat.x, z: threat.z };
        }
      } catch {
        // fallback to array scan
      }
    }

    let breachEnemy = null;
    let breachBestDist = Infinity;
    for (let i = 0; i < enemies.length; i += 1) {
      const en = enemies[i];
      if (!en || en.active === false || en.alive === false || en.dead) continue;
      const ep = getPosXZ(en);
      if (!ep || ep.z > 0.8) continue;
      const dKeep = Math.hypot(ep.x - KEEP_X, ep.z - KEEP_Z);
      if (dKeep < 7.5 && dKeep < breachBestDist) {
        breachBestDist = dKeep;
        breachEnemy = ep;
      }
    }
    return breachEnemy;
  }

  function countNearbyEnemies(kingPos, enemies, boss, horde, radius) {
    if (horde && typeof horde.getCountNear === 'function') {
      try {
        const cnt = horde.getCountNear(kingPos.x, kingPos.z, radius);
        if (Number.isFinite(cnt)) return cnt;
      } catch {
        // fallback below
      }
    }
    // Live horde.js spatial-hash cluster density (zero allocation)
    if (horde && typeof horde.getDensestCluster === 'function') {
      try {
        const cluster = horde.getDensestCluster(kingPos.x, kingPos.z, radius);
        if (cluster && Number.isFinite(cluster.count) && cluster.count > 0) {
          let total = cluster.count;
          if (boss) {
            const bp = getPosXZ(boss);
            if (bp && Math.hypot(bp.x - kingPos.x, bp.z - kingPos.z) <= radius + 1.2) {
              total += 3;
            }
          }
          return total;
        }
      } catch {
        // fallback below
      }
    }
    if (horde && typeof horde.getNearestTarget === 'function' && enemies.length === 0) {
      try {
        const nearest = horde.getNearestTarget(kingPos.x, kingPos.z, radius);
        if (nearest) return nearest.isBoss ? 4 : 1;
      } catch {
        // fallback below
      }
    }
    let count = 0;
    const r2 = radius * radius;
    for (let i = 0; i < enemies.length; i += 1) {
      const en = enemies[i];
      if (!en || en.active === false || en.alive === false || en.dead) continue;
      const p = getPosXZ(en);
      if (!p) continue;
      const ddx = p.x - kingPos.x;
      const ddz = p.z - kingPos.z;
      if (ddx * ddx + ddz * ddz <= r2) count += 1;
    }
    if (boss) {
      const bp = getPosXZ(boss);
      if (bp && Math.hypot(bp.x - kingPos.x, bp.z - kingPos.z) <= radius + 1.2) {
        count += 3;
      }
    }
    return count;
  }

  function getPadRemaining(pad) {
    if (!pad) return Infinity;
    if (Number.isFinite(pad.remaining)) return pad.remaining;
    if (Number.isFinite(pad.cost)) {
      const paid = Number.isFinite(pad.paid) ? pad.paid : 0;
      return Math.max(0, pad.cost - paid);
    }
    return Infinity;
  }

  function isPadBuildableOrUpgradeable(pad) {
    if (!pad) return false;
    if (pad.canUpgrade === false) return false;
    if (Number.isFinite(pad.level) && Number.isFinite(pad.maxLevel) && pad.level >= pad.maxLevel) {
      return false;
    }
    return getPadRemaining(pad) > 0;
  }

  // ---- Smart Pro Autopilot (?demo=1) ----
  function computeDemoVector(dt, ctx) {
    aiTime += dt;
    if (aiWhirlwindEmitCd > 0) aiWhirlwindEmitCd -= dt;
    if (aiRallyEmitCd > 0) aiRallyEmitCd -= dt;
    if (aiMeteorEmitCd > 0) aiMeteorEmitCd -= dt;

    const { kingPos, pads, coins, coinSource, enemies, boss, horde, kegs } = extractContextData(ctx);
    const kx = kingPos.x;
    const kz = kingPos.z;
    const currentCoins = Number.isFinite(state?.coins) ? state.coins : 0;

    // 1) Spin Royal Whirlwind whenever surrounded by red enemies or close to Boss!
    const nearCount = countNearbyEnemies(kingPos, enemies, boss, horde, 4.4);
    const wwCd = Number.isFinite(state?.whirlwindCd) ? state.whirlwindCd : 0;
    if (nearCount >= 5 && wwCd <= 0.05 && aiWhirlwindEmitCd <= 0) {
      aiWhirlwindEmitCd = 1.0;
      events?.emit?.('input:whirlwind');
    }

    // Drop Meteor Rain whenever Throne Fever hits 100% and a crowd or Boss is on the field!
    const liveEnemyCount = Math.max(
      Number(state?.enemyCount) || 0,
      typeof horde?.getActiveCount === 'function' ? Number(horde.getActiveCount()) || 0 : enemies.length
    );
    if (
      (Number(state?.fever) || 0) >= 100 &&
      !state?.meteorActive &&
      aiMeteorEmitCd <= 0 &&
      (liveEnemyCount >= 8 || state?.bossActive || nearCount >= 4)
    ) {
      aiMeteorEmitCd = 2.0;
      events?.emit?.('input:meteor');
    }

    // Blow Battle Horn during intense waves or Boss fights
    if ((state?.bossActive || (state?.wave ?? 1) >= 2) && (nearCount >= 7 || liveEnemyCount >= 35) && aiRallyEmitCd <= 0) {
      aiRallyEmitCd = 15.0;
      events?.emit?.('input:rally');
    }

    // 2) Emergency retreat if King HP drops low (< 30%)
    const kingHp = Number.isFinite(state?.kingHp) ? state.kingHp : 180;
    const kingMaxHp = Math.max(1, Number.isFinite(state?.kingMaxHp) ? state.kingMaxHp : 180);
    if (kingHp < kingMaxHp * 0.30) {
      demoLockedPadId = null;
      return steerTowardWorld(kx, kz, 0.0, -4.5, 0.8);
    }

    // 3) Check if Keep is actively being breached by enemies on the upper plateau
    const breachEnemy = findKeepBreachEnemy(enemies, horde);
    if (breachEnemy) {
      return steerTowardWorld(kx, kz, breachEnemy.x, breachEnemy.z, 1.4);
    }

    // 4) Pick next build/upgrade pad in iconic order: 25 -> 35 -> 45 -> 55 -> 60 -> upgrades!
    let chosenPad = null;

    // If currently pouring coins into a pad at the same stage and still have coins, finish this stage cleanly
    if (demoLockedPadId) {
      const locked = pads.find((p) => p && p.id === demoLockedPadId);
      const lockedLevel = locked ? (Number(locked.level) || 0) : -1;
      if (
        locked &&
        lockedLevel === demoLockedPadLevel &&
        isPadBuildableOrUpgradeable(locked) &&
        currentCoins > 0
      ) {
        const rem = getPadRemaining(locked);
        if (currentCoins >= rem || (Number(locked.paid) || 0) > 0) {
          chosenPad = locked;
        }
      }
      if (!chosenPad) {
        demoLockedPadId = null;
        demoLockedPadLevel = -1;
      }
    }

    if (!chosenPad && currentCoins > 0) {
      // First pass: unbuilt structures in exact order 25 -> 35 -> 45 -> 55 -> 60
      for (let i = 0; i < DEMO_BUILD_ORDER.length; i += 1) {
        const id = DEMO_BUILD_ORDER[i];
        const pad = pads.find((p) => p && p.id === id);
        if (!pad || !isPadBuildableOrUpgradeable(pad)) continue;
        const isUnbuilt = !(pad.built || (Number(pad.level) || 0) >= 1);
        const rem = getPadRemaining(pad);
        if (isUnbuilt && currentCoins >= rem) {
          chosenPad = pad;
          break;
        }
      }

      // Second pass: affordable upgrades (prefer cheapest / closest)
      if (!chosenPad) {
        let bestUpgradeScore = Infinity;
        for (let i = 0; i < pads.length; i += 1) {
          const pad = pads[i];
          if (!pad || !isPadBuildableOrUpgradeable(pad)) continue;
          const rem = getPadRemaining(pad);
          if (currentCoins >= rem) {
            const dist = Math.hypot((pad.x ?? 0) - kx, (pad.z ?? 0) - kz);
            const score = rem * 0.6 + dist;
            if (score < bestUpgradeScore) {
              bestUpgradeScore = score;
              chosenPad = pad;
            }
          }
        }
      }
    }

    if (chosenPad) {
      demoLockedPadId = chosenPad.id;
      demoLockedPadLevel = Number(chosenPad.level) || 0;
      const px = Number.isFinite(chosenPad.x) ? chosenPad.x : 0;
      const pz = Number.isFinite(chosenPad.z) ? chosenPad.z : 0;
      // Stand dead-center inside pad trigger radius while coins stream in!
      return steerTowardWorld(kx, kz, px, pz, 0.55);
    }

    // 5) Opportunistically detonate nearby Powder Kegs or Goblin Bombers for massive chain blasts!
    const explosiveTarget = findNearbyExplosiveTarget(kx, kz, kegs, enemies, horde);
    if (explosiveTarget) {
      return steerTowardWorld(kx, kz, explosiveTarget.x, explosiveTarget.z, explosiveTarget.stopDist);
    }

    // 6) Vacuum golden coins near the staircase, Gold Mine & valley!
    const bestCoin = findBestCoinTarget(kx, kz, coins, coinSource, 16.5);
    if (bestCoin) {
      return steerTowardWorld(kx, kz, bestCoin.x, bestCoin.z, 0.6);
    }

    // 6) Active combat patrol at the top/middle of the staircase to cleave raiders & generate coins!
    if (boss) {
      const bp = getPosXZ(boss);
      if (bp && bp.z < 14.5) {
        // Kite slightly around the Boss at cleave distance
        const angle = aiTime * 1.4;
        const kiteX = clamp(bp.x + Math.cos(angle) * 2.4, -8.5, 8.5);
        const kiteZ = clamp(bp.z - 2.2, 0.2, 13.5);
        return steerTowardWorld(kx, kz, kiteX, kiteZ, 0.6);
      }
    }

    const patrolX = Math.sin(aiTime * 1.35) * 2.1;
    const patrolZ = 3.2 + Math.cos(aiTime * 0.9) * 1.4;
    return steerTowardWorld(kx, kz, patrolX, patrolZ, 0.5);
  }

  // ---- Hilarious Fake-Ad Stupid Bot (?adbot=1 / state.mode === 'adbot') ----
  function computeAdBotVector(dt, ctx) {
    aiTime += dt;
    adBotTeasePhase += dt;
    if (adBotBailTimer > 0) adBotBailTimer -= dt;
    if (adBotWhiffCd > 0) adBotWhiffCd -= dt;

    const { kingPos, pads, coins, coinSource, enemies, boss, horde } = extractContextData(ctx);
    const kx = kingPos.x;
    const kz = kingPos.z;
    const currentCoins = Number.isFinite(state?.coins) ? state.coins : 0;

    // Locate the iconic 25-coin Left Archer Tower pad (-6.2, 0.2)
    const leftPad =
      pads.find((p) => p && p.id === 'pad_left_stairs') || {
        id: 'pad_left_stairs',
        x: -6.2,
        z: 0.2,
        level: 0,
        built: false,
        cost: 25,
        remaining: 25,
        paid: 0,
        radius: 2.2,
      };
    const leftUnbuilt = !(leftPad.built || (Number(leftPad.level) || 0) >= 1);
    const leftRem = getPadRemaining(leftPad);

    // Ongoing hilarious bail-out sprint away from an almost-finished 25-coin pad!
    if (adBotBailTimer > 0) {
      return steerTowardWorld(kx, kz, adBotBailTargetX, adBotBailTargetZ, 0.7);
    }

    // Comedy Gag #1: Occasionally whiffs a pointless Whirlwind when almost NO enemies are nearby!
    const nearCount = countNearbyEnemies(kingPos, enemies, boss, horde, 4.5);
    if (nearCount === 0 && adBotWhiffCd <= 0 && (state?.whirlwindCd ?? 0) <= 0.05) {
      adBotWhiffCd = 8.5;
      events?.emit?.('input:whirlwind');
    }

    // Comedy Gag #2: ICONIC 24/25 COINS CIRCLE AROUND THE 25-COIN PAD!
    if (leftUnbuilt) {
      // Phase A: If under 23 coins, run toward the stairs to grab just enough coins to reach ~24!
      if (currentCoins < 23) {
        const bestCoin = findBestCoinTarget(kx, kz, coins, coinSource, 13.5);
        if (bestCoin) {
          return steerTowardWorld(kx, kz, bestCoin.x, bestCoin.z, 0.6);
        }
      }

      // Phase B: Sitting at 23-24 coins (literally 1 coin short of 25!) OR no coins yet at 18+:
      // Hilariously circle & bump right around the 25-coin pad (-6.2, 0.2) without grabbing the 25th coin!
      if (currentCoins < leftRem) {
        const cycle = adBotTeasePhase % 6.2;
        if (cycle < 4.3) {
          // Tight frustrating orbit right beside the 25-coin pad!
          const angle = adBotTeasePhase * 2.55;
          const orbitR = 2.0 + Math.sin(adBotTeasePhase * 4.2) * 0.55;
          const tx = clamp(leftPad.x + Math.cos(angle) * orbitR, -11.4, -1.8);
          const tz = clamp(leftPad.z - 1.45 + Math.sin(angle) * orbitR * 0.72, -4.4, 0.65);
          return steerTowardWorld(kx, kz, tx, tz, 0.25);
        }
        // Fake-out! Takes a quick hopeful jog toward the stairs... then immediately turns back!
        return steerTowardWorld(kx, kz, -1.8, 0.6, 0.4);
      }

      // Phase C: Even if it DOES hit 25+ coins, pour down to ~2-4 coins remaining... then PANIC SWERVE AWAY!
      if (leftRem <= 8 && (Number(leftPad.paid) || 0) > 0) {
        adBotBailTimer = 3.6;
        adBotBailTargetX = 4.6;
        adBotBailTargetZ = -4.2;
        return steerTowardWorld(kx, kz, adBotBailTargetX, adBotBailTargetZ, 0.7);
      }

      // Step onto the pad briefly to tease pouring coins in (before Phase C bails out!)
      const teaseCycle = adBotTeasePhase % 4.0;
      if (teaseCycle < 2.1) {
        return steerTowardWorld(kx, kz, leftPad.x, leftPad.z, 0.45);
      }
      // Suddenly get distracted and wander away from the glowing green pad!
      return steerTowardWorld(kx, kz, -1.6, -2.8, 0.5);
    }

    // Comedy Gag #3: If left pad was somehow built, do the exact same goofy orbiting around next unbuilt pad
    const nextPad = pads.find((p) => p && isPadBuildableOrUpgradeable(p));
    if (nextPad) {
      const rem = getPadRemaining(nextPad);
      if (rem <= 3 && (Number(nextPad.paid) || 0) > 0) {
        adBotBailTimer = 2.8;
        adBotBailTargetX = -nextPad.x * 0.5;
        adBotBailTargetZ = -5.0;
        return steerTowardWorld(kx, kz, adBotBailTargetX, adBotBailTargetZ, 0.7);
      }
      const angle = adBotTeasePhase * 2.3;
      const ox = clamp((nextPad.x ?? 0) + Math.cos(angle) * 2.9, -11.0, 11.0);
      const oz = clamp((nextPad.z ?? 0) - 1.2 + Math.sin(angle) * 2.1, -9.0, 0.65);
      return steerTowardWorld(kx, kz, ox, oz, 0.35);
    }

    // Fallback goofy panic figure-8 near the stairs
    const fx = Math.sin(aiTime * 2.4) * 3.8;
    const fz = -0.8 + Math.sin(aiTime * 4.8) * 1.4;
    return steerTowardWorld(kx, kz, fx, fz, 0.3);
  }

  // =========================================================================
  // PER-FRAME UPDATE & PUBLIC API
  // =========================================================================

  function update(dt, ctx = null) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;

    if (ctx && ctx.camera) {
      updateCameraBasis(ctx.camera);
    }

    if (disposed) {
      outVec.dx = 0;
      outVec.dz = 0;
      syncJoystickVisual();
      return outVec;
    }

    // Auto-pick best Roguelite Blessing card in ?demo=1 (runs even while battle is paused on #modal-blessings!)
    if (handleDemoBlessingAutoPick(safeDt, ctx)) {
      outVec.dx = 0;
      outVec.dz = 0;
      syncJoystickVisual();
      return outVec;
    }

    if (!isPlayablePhase()) {
      outVec.dx = 0;
      outVec.dz = 0;
      syncJoystickVisual();
      return outVec;
    }

    // Priority 1: Smart Pro Demo Autopilot (?demo=1)
    if (isDemo()) {
      const v = computeDemoVector(safeDt, ctx);
      outVec.dx = Number.isFinite(v.dx) ? v.dx : 0;
      outVec.dz = Number.isFinite(v.dz) ? v.dz : 0;
      syncJoystickVisual();
      return outVec;
    }

    // Priority 2: Hilarious Fake-Ad Bot (?adbot=1 / state.mode === 'adbot')
    if (isAdBot()) {
      const v = computeAdBotVector(safeDt, ctx);
      outVec.dx = Number.isFinite(v.dx) ? v.dx : 0;
      outVec.dz = Number.isFinite(v.dz) ? v.dz : 0;
      syncJoystickVisual();
      return outVec;
    }

    // Priority 3: Floating 1-finger virtual joystick (touch / mouse)
    let sx = 0;
    let sy = 0;
    if (activeSource !== null && (joyScreenDx !== 0 || joyScreenDy !== 0)) {
      sx = joyScreenDx;
      sy = joyScreenDy;
    } else {
      // Priority 4: Keyboard WASD / Arrow keys
      const kx = (keyRight ? 1 : 0) - (keyLeft ? 1 : 0);
      const ky = (keyDown ? 1 : 0) - (keyUp ? 1 : 0);
      if (kx !== 0 || ky !== 0) {
        const len = Math.hypot(kx, ky) || 1;
        sx = kx / len;
        sy = ky / len;
      }
    }

    const worldVec = screenToWorld(sx, sy);
    outVec.dx = worldVec.dx;
    outVec.dz = worldVec.dz;
    syncJoystickVisual();
    return outVec;
  }

  function getVector() {
    return outVec;
  }

  function getJoystickVisual() {
    return joyVisual;
  }

  function reset() {
    clearJoystick();
    clearKeys();
    outVec.dx = 0;
    outVec.dz = 0;
    aiTime = 0;
    aiWhirlwindEmitCd = 0;
    aiRallyEmitCd = 6.0;
    aiMeteorEmitCd = 0;
    demoBlessingTimer = 0;
    demoBlessingStartMs = 0;
    demoBlessingPickCd = 0;
    adBotBailTimer = 0;
    adBotTeasePhase = 0;
    adBotWhiffCd = 5.5;
    demoLockedPadId = null;
    demoLockedPadLevel = -1;
    suppressedStateAdBot = false;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearJoystick();
    clearKeys();
    outVec.dx = 0;
    outVec.dz = 0;

    if (targetEl && typeof targetEl.removeEventListener === 'function') {
      if (supportsPointerEvents) {
        targetEl.removeEventListener('pointerdown', onPointerDown);
        if (hasWindow) {
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUpOrCancel);
          window.removeEventListener('pointercancel', onPointerUpOrCancel);
        } else {
          targetEl.removeEventListener('pointermove', onPointerMove);
          targetEl.removeEventListener('pointerup', onPointerUpOrCancel);
          targetEl.removeEventListener('pointercancel', onPointerUpOrCancel);
        }
      }

      targetEl.removeEventListener('touchstart', onTouchStart, { passive: false });
      targetEl.removeEventListener('touchmove', onTouchMove, { passive: false });
      targetEl.removeEventListener('touchend', onTouchEndOrCancel, { passive: true });
      targetEl.removeEventListener('touchcancel', onTouchEndOrCancel, { passive: true });

      targetEl.removeEventListener('mousedown', onMouseDown);
      if (hasWindow) {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      } else {
        targetEl.removeEventListener('mousemove', onMouseMove);
        targetEl.removeEventListener('mouseup', onMouseUp);
      }
    }

    if (hasWindow) {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    }
    if (hasDocument) {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }

    if (isHtmlElement && prevTouchAction !== null) {
      targetEl.style.touchAction = prevTouchAction;
    }
  }

  return {
    update,
    getVector,
    getJoystickVisual,
    isDemo,
    isAdBot,
    setMode,
    reset,
    dispose,
  };
}
