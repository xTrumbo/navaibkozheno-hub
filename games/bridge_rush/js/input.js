/**
 * Bridge Rush — Player Input, Silky Mobile Drag, Desktop Controls,
 * Hilarious Fake-Ad Bot ("Режим бота из рекламы"), & Demo Steering Hook.
 */

const DEFAULT_CLAMP_X = 4.0;
const DEFAULT_LANE_X = 2.4;
const MOBILE_DRAG_SENSITIVITY = 1.35;
const MOUSE_DRAG_SENSITIVITY = 1.15;
const KEYBOARD_SPEED = 11.5; // world units / sec

const DRAG_SMOOTH_RATE = 32; // ultra-responsive touch/mouse feel without micro-jitter
const KEYBOARD_SMOOTH_RATE = 24;
const HOOK_SMOOTH_RATE = 18;
const ADBOT_SMOOTH_RATE = 9.5;
const ADBOT_SWERVE_SMOOTH_RATE = 15.5;

const LEFT_CODES = new Set(['ArrowLeft', 'KeyA']);
const RIGHT_CODES = new Set(['ArrowRight', 'KeyD']);
const LEFT_KEYS = new Set(['ArrowLeft', 'a', 'A', 'ф', 'Ф']);
const RIGHT_KEYS = new Set(['ArrowRight', 'd', 'D', 'в', 'В']);

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return 0;
  return v < min ? min : v > max ? max : v;
}

function expLerp(current, target, rate, dt) {
  if (dt <= 0) return current;
  const alpha = 1 - Math.exp(-rate * dt);
  return current + (target - current) * alpha;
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
      'button, a, input, select, textarea, label, [role="button"], [data-ui-interactive]'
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

function resolveEntityList(source) {
  if (!source) return [];
  if (Array.isArray(source)) return source;
  if (typeof source.getActive === 'function') {
    const list = source.getActive();
    return Array.isArray(list) ? list : [];
  }
  return [];
}

function resolveBoss(source) {
  if (!source) return null;
  if (typeof source.getActive === 'function') {
    return source.getActive() || null;
  }
  if (source.active === false) return null;
  return source;
}

function getEntityX(ent) {
  if (!ent) return 0;
  const x =
    ent.x ??
    ent.position?.x ??
    ent.mesh?.position?.x ??
    ent.group?.position?.x;
  return Number.isFinite(x) ? x : 0;
}

function getEntityZ(ent) {
  if (!ent) return -999;
  const z =
    ent.z ??
    ent.position?.z ??
    ent.mesh?.position?.z ??
    ent.group?.position?.z;
  return Number.isFinite(z) ? z : -999;
}

function scoreGateDesirability(gate) {
  if (!gate) return 0;
  const type = String(gate.type || 'add').toLowerCase();
  const op = String(gate.op || gate.operator || '').trim();
  const rawVal = Number(gate.value ?? gate.amount ?? 0);
  const val = Number.isFinite(rawVal) ? rawVal : 0;

  if (type === 'meme' || type === 'buff' || gate.buffId) {
    return 120;
  }
  if (type === 'stat') {
    return val < 0 ? -40 : 48;
  }
  if (type === 'div' || op === '÷' || op === '/') {
    return -95;
  }
  if (type === 'mult' || op === '×' || op === 'x' || op === '*') {
    if (gate.isNegative || (val > 0 && val < 1)) return -90;
    return 70 * Math.max(1.5, val || 2);
  }
  if (type === 'sub' || op === '-') {
    return -Math.abs(val || 10);
  }
  // Default 'add' gate: negative value is red, positive is blue
  return val;
}

function isShootableRedGate(gate) {
  if (!gate) return false;
  const type = String(gate.type || 'add').toLowerCase();
  if (type !== 'add' && type !== 'sub') return false;
  return scoreGateDesirability(gate) < 0;
}

/**
 * Create the Bridge Rush input controller.
 *
 * @param {object} opts
 * @param {HTMLElement|Window} [opts.domElement] - Element receiving pointer/touch gestures
 * @param {object} [opts.state] - Shared mutable game state
 * @param {object} [opts.config] - Game config module (expects config.BRIDGE.clampX or config.clampX)
 */
export function createInput({ domElement, state, config } = {}) {
  const hasWindow = typeof window !== 'undefined';
  const hasDocument = typeof document !== 'undefined';
  const targetEl = domElement || (hasWindow ? window : null);

  const clampX = Math.max(
    1,
    Number(config?.BRIDGE?.clampX ?? config?.clampX ?? DEFAULT_CLAMP_X) ||
      DEFAULT_CLAMP_X
  );
  const lanePositions = config?.BRIDGE?.laneX ?? config?.laneX ?? [
    -DEFAULT_LANE_X,
    DEFAULT_LANE_X,
  ];
  const laneMag = Math.min(
    clampX * 0.85,
    Math.abs(Number(lanePositions?.[1] ?? DEFAULT_LANE_X)) || DEFAULT_LANE_X
  );

  const supportsPointerEvents = Boolean(hasWindow && 'PointerEvent' in window);
  const isCoarsePointerDevice = Boolean(
    hasWindow &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches
  );

  // Save & set touch-action: none on HTMLElement so mobile browsers don't hijack horizontal drag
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

  // Core steering state
  let rawTargetX = clamp(Number(state?.squadX ?? 0), -clampX, clampX);
  let targetX = rawTargetX;
  let hasMovedFlag = false;
  let disposed = false;

  // Steering override hook (used by demo_mode.js or custom AI)
  let steeringHook = null;

  // Ad-Bot mode flags
  let adBotLocal = Boolean(state?.adBotMode === true);
  let suppressedAdBotMode = false;

  // Active drag tracking (strictly single-source to prevent Pointer+Touch double-counting)
  let activeSource = null; // 'pointer' | 'touch' | 'mouse' | null
  let activePointerId = null;
  let activeTouchId = null;
  let activePointerType = 'touch';
  let lastClientX = 0;
  let lastTouchEndTs = -10000;

  // Keyboard tracking (most-recently-pressed direction wins)
  let leftHeld = false;
  let rightHeld = false;
  let lastKeyDir = 0;

  // Hilarious Ad-Bot internal state
  let botTime = 0;
  let botDesiredX = 0;
  let botSmoothRate = ADBOT_SMOOTH_RATE;
  let swerveTimer = 0;
  let swerveTargetX = 0;
  let panicTimer = 0;
  let panicCooldown = 2.4;
  let panicPhase = 0;
  let panicCenterX = 0;
  let botDecisionCounter = 0;
  let abandonedBarrels = new WeakSet();
  let gatePairMemory = new Map();

  function isPlayablePhase() {
    if (!state || state.phase === undefined || state.phase === null) return true;
    return state.phase === 'playing';
  }

  function isAdBotActive() {
    if (state) {
      if (state.mode !== 'adbot') {
        suppressedAdBotMode = false;
      }
      if (state.adBotMode === true) return true;
      if (state.mode === 'adbot' && !suppressedAdBotMode) return true;
      return false;
    }
    return adBotLocal;
  }

  function getViewportWidth() {
    let w = 0;
    if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
      w = targetEl.getBoundingClientRect().width;
    }
    if ((!w || w <= 0) && targetEl && typeof targetEl.clientWidth === 'number') {
      w = targetEl.clientWidth;
    }
    if ((!w || w <= 0) && hasWindow) {
      w = window.innerWidth;
    }
    return Math.max(240, Number(w) || 390);
  }

  function getDragSensitivity(pointerType) {
    if (pointerType === 'touch' || pointerType === 'pen' || isCoarsePointerDevice) {
      return MOBILE_DRAG_SENSITIVITY;
    }
    return MOUSE_DRAG_SENSITIVITY;
  }

  function applyHorizontalDelta(dxPx, pointerType) {
    if (!Number.isFinite(dxPx) || dxPx === 0) return;
    const width = getViewportWidth();
    const worldSpan = clampX * 2;
    const sensitivity = getDragSensitivity(pointerType);
    const deltaWorld = (dxPx / width) * worldSpan * sensitivity;
    rawTargetX = clamp(rawTargetX + deltaWorld, -clampX, clampX);
    if (Math.abs(dxPx) >= 2) {
      hasMovedFlag = true;
    }
  }

  function clearDrag() {
    if (
      activeSource === 'pointer' &&
      activePointerId !== null &&
      targetEl &&
      typeof targetEl.releasePointerCapture === 'function'
    ) {
      try {
        targetEl.releasePointerCapture(activePointerId);
      } catch (_) {
        // Ignore if capture was already lost or synthetic event
      }
    }
    activeSource = null;
    activePointerId = null;
    activeTouchId = null;
  }

  function clearKeys() {
    leftHeld = false;
    rightHeld = false;
    lastKeyDir = 0;
  }

  // ---- Pointer Events (primary unified touch/pen/mouse drag) ----
  function onPointerDown(e) {
    if (disposed || !isPlayablePhase()) return;
    if (isInteractiveTarget(e.target)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (activeSource !== null) return; // Lock to primary finger/pointer

    activeSource = 'pointer';
    activePointerId = e.pointerId;
    activePointerType = e.pointerType || (isCoarsePointerDevice ? 'touch' : 'mouse');
    lastClientX = e.clientX;
    // Anchor rawTargetX to current smoothed targetX so touching never jumps
    rawTargetX = clamp(targetX, -clampX, clampX);

    if (targetEl && typeof targetEl.setPointerCapture === 'function') {
      try {
        targetEl.setPointerCapture(e.pointerId);
      } catch (_) {
        // Synthetic events in headless tests may throw NotFoundError
      }
    }
  }

  function onPointerMove(e) {
    if (disposed || activeSource !== 'pointer') return;
    if (e.pointerId !== activePointerId) return;

    // Handle mouse button released outside window
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      clearDrag();
      return;
    }

    if (!isPlayablePhase()) {
      clearDrag();
      return;
    }

    const dx = e.clientX - lastClientX;
    lastClientX = e.clientX;
    applyHorizontalDelta(dx, activePointerType);
  }

  function onPointerUpOrCancel(e) {
    if (activeSource !== 'pointer' || e.pointerId !== activePointerId) return;
    if (e.pointerType === 'touch') {
      lastTouchEndTs = nowMs();
    }
    clearDrag();
  }

  // ---- Touch Events (passive:false scroll/swipe lock + fallback when PointerEvents absent) ----
  function findTouchById(touchList, id) {
    if (!touchList) return null;
    for (let i = 0; i < touchList.length; i++) {
      if (touchList[i].identifier === id) return touchList[i];
    }
    return null;
  }

  function onTouchStart(e) {
    if (disposed || !isPlayablePhase()) return;
    if (isInteractiveTarget(e.target)) return;

    // If PointerEvents already claimed this touch, only guard against browser gestures
    if (activeSource === 'pointer') {
      return;
    }
    if (supportsPointerEvents && activeSource !== null) {
      return;
    }

    const touch = e.changedTouches && e.changedTouches[0];
    if (!touch) return;

    activeSource = 'touch';
    activeTouchId = touch.identifier;
    activePointerType = 'touch';
    lastClientX = touch.clientX;
    rawTargetX = clamp(targetX, -clampX, clampX);
  }

  function onTouchMove(e) {
    if (disposed) return;

    // Always block Telegram/Safari pull-to-refresh or rubber-band scroll while dragging gameplay
    if ((activeSource === 'pointer' || activeSource === 'touch') && isPlayablePhase()) {
      if (e.cancelable) {
        e.preventDefault();
      }
    }

    if (activeSource !== 'touch') return;
    if (!isPlayablePhase()) {
      clearDrag();
      return;
    }

    const touch = findTouchById(e.changedTouches, activeTouchId) ||
      findTouchById(e.touches, activeTouchId);
    if (!touch) return;

    const dx = touch.clientX - lastClientX;
    lastClientX = touch.clientX;
    applyHorizontalDelta(dx, 'touch');
  }

  function onTouchEndOrCancel(e) {
    lastTouchEndTs = nowMs();
    if (activeSource !== 'touch') return;
    const ended = findTouchById(e.changedTouches, activeTouchId);
    if (ended || !e.touches || e.touches.length === 0) {
      clearDrag();
    }
  }

  // ---- Mouse Events fallback (for legacy engines or synthetic MouseEvent tests) ----
  function onMouseDown(e) {
    if (disposed || !isPlayablePhase()) return;
    if (e.button !== 0) return;
    if (isInteractiveTarget(e.target)) return;
    if (activeSource !== null) return;
    if (nowMs() - lastTouchEndTs < 600) return; // Ignore mobile compatibility mouse events

    activeSource = 'mouse';
    activePointerType = 'mouse';
    lastClientX = e.clientX;
    rawTargetX = clamp(targetX, -clampX, clampX);
  }

  function onMouseMove(e) {
    if (disposed || activeSource !== 'mouse') return;
    if (e.buttons === 0) {
      clearDrag();
      return;
    }
    if (!isPlayablePhase()) {
      clearDrag();
      return;
    }
    const dx = e.clientX - lastClientX;
    lastClientX = e.clientX;
    applyHorizontalDelta(dx, 'mouse');
  }

  function onMouseUp() {
    if (activeSource === 'mouse') {
      clearDrag();
    }
  }

  // ---- Keyboard Events (Desktop ArrowLeft / ArrowRight / A / D, layout-independent) ----
  function onKeyDown(e) {
    if (disposed) return;
    if (isEditableElement(e.target)) return;

    const isLeft = LEFT_CODES.has(e.code) || LEFT_KEYS.has(e.key);
    const isRight = RIGHT_CODES.has(e.code) || RIGHT_KEYS.has(e.key);
    if (!isLeft && !isRight) return;

    if (isPlayablePhase() && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      e.preventDefault();
    }

    if (isLeft) {
      leftHeld = true;
      lastKeyDir = -1;
    }
    if (isRight) {
      rightHeld = true;
      lastKeyDir = 1;
    }
  }

  function onKeyUp(e) {
    const isLeft = LEFT_CODES.has(e.code) || LEFT_KEYS.has(e.key);
    const isRight = RIGHT_CODES.has(e.code) || RIGHT_KEYS.has(e.key);
    if (isLeft) {
      leftHeld = false;
      if (rightHeld) lastKeyDir = 1;
      else if (lastKeyDir === -1) lastKeyDir = 0;
    }
    if (isRight) {
      rightHeld = false;
      if (leftHeld) lastKeyDir = -1;
      else if (lastKeyDir === 1) lastKeyDir = 0;
    }
  }

  function onWindowBlur() {
    clearDrag();
    clearKeys();
  }

  function onVisibilityChange() {
    if (hasDocument && document.hidden) {
      clearDrag();
      clearKeys();
    }
  }

  // ---- Bind listeners ----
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

  // ---- Hilarious "Режим бота из рекламы" Comedy AI ----
  function getPairMemory(pairKey) {
    if (gatePairMemory.has(pairKey)) {
      return gatePairMemory.get(pairKey);
    }
    if (gatePairMemory.size > 64) {
      gatePairMemory.clear();
    }
    botDecisionCounter += 1;
    // Alternate between tease-then-betray and stubborn red-lane dives
    const plan = {
      teaseBestFirst: botDecisionCounter % 3 !== 0,
      betrayed: false,
      swerveDir: botDecisionCounter % 2 === 0 ? 1 : -1,
    };
    gatePairMemory.set(pairKey, plan);
    return plan;
  }

  function triggerSwerve(toX, duration = 0.7) {
    swerveTargetX = clamp(toX, -clampX * 0.9, clampX * 0.9);
    swerveTimer = Math.max(swerveTimer, duration);
    botDesiredX = swerveTargetX;
    botSmoothRate = ADBOT_SWERVE_SMOOTH_RATE;
  }

  function computeAdBotTargetX(dt, context) {
    botTime += dt;
    botSmoothRate = ADBOT_SMOOTH_RATE;

    if (panicCooldown > 0) panicCooldown -= dt;
    if (panicTimer > 0) {
      panicTimer -= dt;
      panicPhase += dt * 15.5;
    }

    // 1) Ongoing dramatic bail-out swerve (e.g., just ditched a 15-HP barrel!)
    if (swerveTimer > 0) {
      swerveTimer -= dt;
      botSmoothRate = ADBOT_SWERVE_SMOOTH_RATE;
      return swerveTargetX;
    }

    const currentX = clamp(Number(state?.squadX ?? targetX), -clampX, clampX);
    const barrels = resolveEntityList(context?.barrels);
    const gates = resolveEntityList(context?.gates);
    const enemies = resolveEntityList(context?.enemies);
    const bossObj = resolveBoss(context?.boss);

    // 2) Iconic Fake-Ad Gag #1: Shoot a weapon barrel down to ~15 HP, then SWERVE AWAY!
    let nearestBarrel = null;
    let nearestBarrelZ = -Infinity;
    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i];
      if (!b || b.active === false || b.destroyed) continue;
      if (abandonedBarrels.has(b)) continue;
      const bz = getEntityZ(b);
      if (bz < -58 || bz > -3.5) continue;
      const hp = Number(b.hp ?? b.health ?? 0);
      if (hp <= 0) continue;
      if (bz > nearestBarrelZ) {
        nearestBarrelZ = bz;
        nearestBarrel = b;
      }
    }

    if (nearestBarrel) {
      const bx = getEntityX(nearestBarrel);
      const hp = Number(nearestBarrel.hp ?? nearestBarrel.health ?? 0);
      const maxHp = Math.max(hp, Number(nearestBarrel.maxHp ?? nearestBarrel.maxHealth ?? hp), 1);
      // Bail right around ~15 HP (classic infuriating fake-ad moment!)
      const bailHp = Math.min(16, Math.max(8, Math.round(maxHp * 0.12)));

      if (hp <= bailHp) {
        abandonedBarrels.add(nearestBarrel);
        const fleeX = bx >= 0 ? -laneMag * 1.15 : laneMag * 1.15;
        triggerSwerve(fleeX, 0.78);
        return swerveTargetX;
      }

      // Diligently line up and shoot it down until it hits ~15 HP
      if (nearestBarrelZ < -7.5) {
        const wobble = Math.sin(botTime * 3.8) * 0.18;
        botDesiredX = clamp(bx + wobble, -clampX * 0.88, clampX * 0.88);
        botSmoothRate = 11;
        return botDesiredX;
      }
    }

    // 3) Iconic Fake-Ad Gag #2: Steer toward red -15 gate instead of blue ×2 / meme buff!
    const upcomingGates = [];
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      if (!g || g.active === false || g.triggered) continue;
      const gz = getEntityZ(g);
      if (gz < -50 || gz > -1.0) continue;
      upcomingGates.push({ gate: g, x: getEntityX(g), z: gz, score: scoreGateDesirability(g) });
    }

    if (upcomingGates.length > 0) {
      upcomingGates.sort((a, b) => b.z - a.z); // nearest (closest to 0) first
      const front = upcomingGates[0];
      const pairGroup = upcomingGates.filter((item) => {
        if (
          front.gate.pairId !== undefined &&
          front.gate.pairId !== null &&
          item.gate.pairId === front.gate.pairId
        ) {
          return true;
        }
        return Math.abs(item.z - front.z) <= 4.5;
      });

      if (pairGroup.length >= 2) {
        pairGroup.sort((a, b) => a.score - b.score);
        const worst = pairGroup[0]; // e.g., red -15 or ÷2
        const best = pairGroup[pairGroup.length - 1]; // e.g., blue ×2 or golden meme buff
        const pairKey =
          front.gate.pairId ??
          `pair_${Math.round(worst.x * 10)}_${Math.round(best.x * 10)}`;
        const plan = getPairMemory(pairKey);

        if (front.z < -15.5) {
          // Farther away: build viewer hope before the betrayal!
          if (isShootableRedGate(worst.gate) && worst.score < -3) {
            // Shoot the red gate almost to 0, stopping at -2 so it stays RED!
            botDesiredX = clamp(worst.x + Math.sin(botTime * 4) * 0.25, -clampX * 0.9, clampX * 0.9);
            return botDesiredX;
          }
          if (plan.teaseBestFirst) {
            // Pretend we're totally taking the blue ×2 gate!
            botDesiredX = clamp(best.x, -clampX * 0.9, clampX * 0.9);
            return botDesiredX;
          }
        }

        // Crunch time (z >= -15.5): SWERVE STRAIGHT INTO THE WORST RED GATE!
        if (!plan.betrayed && Math.abs(currentX - worst.x) > 1.2) {
          plan.betrayed = true;
          triggerSwerve(worst.x, 0.55);
          return swerveTargetX;
        }
        botDesiredX = clamp(worst.x, -clampX * 0.9, clampX * 0.9);
        botSmoothRate = ADBOT_SWERVE_SMOOTH_RATE;
        return botDesiredX;
      }

      // Single gate ahead: hug red traps, awkwardly dodge good gates!
      if (front.score < 0) {
        botDesiredX = clamp(front.x, -clampX * 0.9, clampX * 0.9);
        return botDesiredX;
      } else if (front.z > -16) {
        const missX = front.x >= 0 ? -laneMag * 1.1 : laneMag * 1.1;
        botDesiredX = clamp(missX, -clampX * 0.9, clampX * 0.9);
        return botDesiredX;
      }
    }

    // 4) Iconic Fake-Ad Gag #3: Panic left-right when enemies swarm or boss attacks!
    if (panicTimer > 0) {
      const amp = Math.min(2.15, clampX * 0.55);
      botDesiredX = clamp(panicCenterX + Math.sin(panicPhase) * amp, -clampX * 0.9, clampX * 0.9);
      botSmoothRate = 16;
      return botDesiredX;
    }

    let nearbyEnemyCount = 0;
    let enemySumX = 0;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (!en || en.active === false || en.dead) continue;
      const ez = getEntityZ(en);
      if (ez > -28 && ez < -1.5) {
        nearbyEnemyCount += 1;
        enemySumX += getEntityX(en);
      }
    }

    const bossActive = Boolean(state?.bossActive || (bossObj && bossObj.active !== false));

    if ((nearbyEnemyCount >= 4 || bossActive) && panicCooldown <= 0) {
      panicTimer = 0.8 + ((botDecisionCounter % 3) * 0.16);
      panicCooldown = 2.5 + ((botDecisionCounter % 4) * 0.45);
      panicPhase = 0;
      panicCenterX = clamp(currentX * 0.4, -laneMag * 0.6, laneMag * 0.6);
      botDecisionCounter += 1;
      botSmoothRate = 16;
      return clamp(panicCenterX + Math.sin(panicPhase) * 1.8, -clampX * 0.9, clampX * 0.9);
    }

    if (nearbyEnemyCount > 0) {
      // Hilariously aim slightly to the side of the enemy pack so bullets whiff past them!
      const avgEnemyX = enemySumX / nearbyEnemyCount;
      const whiffOffset = avgEnemyX >= 0 ? -1.45 : 1.45;
      botDesiredX = clamp(
        avgEnemyX + whiffOffset + Math.sin(botTime * 5.2) * 0.85,
        -clampX * 0.88,
        clampX * 0.88
      );
      return botDesiredX;
    }

    if (bossActive && bossObj) {
      const bossX = getEntityX(bossObj);
      // Wander clumsily away from the boss's hitbox, occasionally panicking
      const missSide = Math.sin(botTime * 1.7) >= 0 ? 1 : -1;
      botDesiredX = clamp(
        bossX + missSide * 2.2 + Math.sin(botTime * 6.5) * 0.7,
        -clampX * 0.9,
        clampX * 0.9
      );
      return botDesiredX;
    }

    // 5) Open bridge comedy weave (works even with empty context)
    if (panicCooldown <= 0) {
      panicTimer = 0.65;
      panicCooldown = 3.6;
      panicPhase = 0;
      panicCenterX = 0;
    }
    botDesiredX = clamp(
      Math.sin(botTime * 1.55) * laneMag * 0.95 + Math.sin(botTime * 4.3) * 0.35,
      -clampX * 0.88,
      clampX * 0.88
    );
    return botDesiredX;
  }

  // ---- External context-aware steering hook resolution ----
  function resolveHookTargetX(dt, context) {
    const hookCtx =
      context && typeof context === 'object'
        ? { ...context, targetX, clampX, state }
        : { targetX, clampX, state };

    // 1) Function passed directly as context
    if (typeof context === 'function') {
      const v = context(dt, hookCtx);
      if (typeof v === 'number' && Number.isFinite(v)) return clamp(v, -clampX, clampX);
    }

    // 2) Direct numeric override in context
    if (context && typeof context === 'object') {
      if (typeof context.overrideTargetX === 'number' && Number.isFinite(context.overrideTargetX)) {
        return clamp(context.overrideTargetX, -clampX, clampX);
      }
      if (typeof context.steerX === 'number' && Number.isFinite(context.steerX)) {
        return clamp(context.steerX, -clampX, clampX);
      }
      if (typeof context.steeringHook === 'function') {
        const v = context.steeringHook(dt, hookCtx);
        if (typeof v === 'number' && Number.isFinite(v)) return clamp(v, -clampX, clampX);
      }
      if (
        context.demoMode &&
        typeof context.demoMode.isActive === 'function' &&
        context.demoMode.isActive() &&
        typeof context.demoMode.computeSteerX === 'function'
      ) {
        const v = context.demoMode.computeSteerX(dt, hookCtx);
        if (typeof v === 'number' && Number.isFinite(v)) return clamp(v, -clampX, clampX);
      }
    }

    // 3) Registered steering hook via setSteeringHook(fn)
    if (typeof steeringHook === 'function') {
      const v = steeringHook(dt, hookCtx);
      if (typeof v === 'number' && Number.isFinite(v)) return clamp(v, -clampX, clampX);
    }

    return null;
  }

  // ---- Per-frame update ----
  function update(dt, context = null) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    if (disposed || !isPlayablePhase()) {
      return targetX;
    }

    // Priority 1: Context-aware steering hook (e.g. demo_mode.js)
    const hookX = resolveHookTargetX(safeDt, context);
    if (hookX !== null) {
      rawTargetX = hookX;
      targetX = clamp(
        safeDt > 0 ? expLerp(targetX, rawTargetX, HOOK_SMOOTH_RATE, safeDt) : rawTargetX,
        -clampX,
        clampX
      );
      return targetX;
    }

    // Priority 2: Built-in hilarious "Режим бота из рекламы"
    if (isAdBotActive()) {
      const aiX = computeAdBotTargetX(safeDt, context || {});
      rawTargetX = clamp(aiX, -clampX, clampX);
      targetX = clamp(
        safeDt > 0 ? expLerp(targetX, rawTargetX, botSmoothRate, safeDt) : rawTargetX,
        -clampX,
        clampX
      );
      return targetX;
    }

    // Priority 3: 100% responsive normal player control (drag + desktop keyboard)
    let keyDir = 0;
    if (leftHeld && rightHeld) {
      keyDir = lastKeyDir;
    } else if (leftHeld) {
      keyDir = -1;
    } else if (rightHeld) {
      keyDir = 1;
    }

    let smoothRate = DRAG_SMOOTH_RATE;
    if (keyDir !== 0 && activeSource === null) {
      rawTargetX = clamp(rawTargetX + keyDir * KEYBOARD_SPEED * safeDt, -clampX, clampX);
      hasMovedFlag = true;
      smoothRate = KEYBOARD_SMOOTH_RATE;
    }

    targetX = clamp(
      safeDt > 0 ? expLerp(targetX, rawTargetX, smoothRate, safeDt) : rawTargetX,
      -clampX,
      clampX
    );
    return targetX;
  }

  function getTargetX() {
    return clamp(targetX, -clampX, clampX);
  }

  function setTargetX(x) {
    const clamped = clamp(Number(x), -clampX, clampX);
    rawTargetX = clamped;
    targetX = clamped;
  }

  function setAdBotMode(enabled) {
    const flag = Boolean(enabled);
    adBotLocal = flag;
    if (state) {
      state.adBotMode = flag;
    }
    suppressedAdBotMode = !flag && state?.mode === 'adbot';
    if (!flag) {
      // Hand control back seamlessly from current position
      rawTargetX = clamp(targetX, -clampX, clampX);
    }
  }

  function setSteeringHook(fn) {
    steeringHook = typeof fn === 'function' ? fn : null;
  }

  function reset() {
    clearDrag();
    clearKeys();
    const startX = clamp(Number(state?.squadX ?? 0), -clampX, clampX);
    rawTargetX = startX;
    targetX = startX;
    hasMovedFlag = false;
    suppressedAdBotMode = false;
    if (state) {
      adBotLocal = Boolean(state.adBotMode === true);
    }

    botTime = 0;
    botDesiredX = startX;
    botSmoothRate = ADBOT_SMOOTH_RATE;
    swerveTimer = 0;
    swerveTargetX = 0;
    panicTimer = 0;
    panicCooldown = 2.4;
    panicPhase = 0;
    panicCenterX = 0;
    botDecisionCounter = 0;
    abandonedBarrels = new WeakSet();
    gatePairMemory.clear();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearDrag();
    clearKeys();
    steeringHook = null;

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
    getTargetX,
    setTargetX,
    setAdBotMode,
    isAdBotMode: isAdBotActive,
    setSteeringHook,
    isDragging: () => activeSource !== null,
    hasMoved: () => hasMovedFlag,
    reset,
    dispose,
  };
}
