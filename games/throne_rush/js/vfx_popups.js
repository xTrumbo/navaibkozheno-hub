import * as THREE from '../vendor/three.module.min.js';

const POOL_SIZE = 22;

const PAD_BUILD_LABELS = {
  archer_tower: 'БАШНЯ!',
  barricade: 'БАРРИКАДА!',
  catapult: 'КАТАПУЛЬТА!',
  barracks: 'КАЗАРМА!',
  keep_upgrade: 'АПГРЕЙД!',
  gold_mine: 'ЗОЛОТАЯ ШАХТА!',
  oil_trap: 'ОГНЕННАЯ ЛОВУШКА!',
  frost_tower: 'ЛЕДЯНАЯ БАШНЯ!',
};

const PAD_BUILD_COLORS = {
  archer_tower: '#C6FF2E',
  barricade: '#C6FF2E',
  catapult: '#FF9F1C',
  barracks: '#38D8FF',
  keep_upgrade: '#FFD23F',
  gold_mine: '#FFD23F',
  oil_trap: '#FF6B2B',
  frost_tower: '#5BE8FF',
};

const BLESSING_META = {
  chain_lightning: { label: 'ЦЕПНАЯ МОЛНИЯ!', color: '#5CE6FF' },
  fire_arrows: { label: 'ОГНЕННЫЕ СТРЕЛЫ!', color: '#FF7B29' },
  gold_magnet: { label: 'МАГНИТ-ВИХРЬ!', color: '#FFD23F' },
  warhorse: { label: 'БОЕВОЙ КОНЬ!', color: '#C6FF2E' },
  mega_boulders: { label: 'МЕГА-ВАЛУНЫ!', color: '#FF9F1C' },
  champion_knights: { label: 'РЫЦАРИ-ЧЕМПИОНЫ!', color: '#FFD23F' },
  frost_whirlwind: { label: 'ЛЕДЯНОЙ ВИХРЬ!', color: '#5BE8FF' },
  royal_rush: { label: 'ЗОЛОТАЯ ЛИХОРАДКА!', color: '#FFD23F' },
};

// Reusable scratch objects (zero per-frame allocations)
const _proj = new THREE.Vector3();
const _eventPos = new THREE.Vector3();
const _screenPt = { x: 0, y: 0, visible: true };

function toCssColor(input, fallback = '#FFD23F') {
  if (typeof input === 'string' && input.length > 0) return input;
  if (typeof input === 'number' && Number.isFinite(input)) {
    return `#${(input & 0xffffff).toString(16).padStart(6, '0')}`;
  }
  return fallback;
}

function extractPos(payload, dx, dy, dz, out) {
  let x = dx;
  let y = dy;
  let z = dz;

  if (payload && typeof payload === 'object') {
    const src =
      payload.pos ||
      payload.position ||
      payload.pad ||
      payload.boss ||
      payload.king ||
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
    Number.isFinite(x) ? x : dx,
    Number.isFinite(y) ? y : dy,
    Number.isFinite(z) ? z : dz
  );
  return out;
}

function formatUpperBang(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const upper = trimmed.toUpperCase();
  return upper.endsWith('!') ? upper : `${upper}!`;
}

export function createVfxPopups({ containerEl, camera, events } = {}) {
  const hasDom = typeof document !== 'undefined';
  const hostEl =
    containerEl ||
    (hasDom
      ? document.getElementById('game-container') || document.getElementById('app-shell')
      : null);

  let rootEl = null;
  const pool = [];
  let cursor = 0;
  let activeCount = 0;

  if (hasDom && hostEl) {
    try {
      const pos =
        typeof window !== 'undefined' && window.getComputedStyle
          ? window.getComputedStyle(hostEl).position
          : '';
      if (pos === 'static') {
        hostEl.style.position = 'relative';
      }
    } catch {
      // Ignore synthetic DOM environments
    }

    rootEl = document.createElement('div');
    rootEl.className = 'tr-popup-layer';
    rootEl.style.cssText =
      'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:16;contain:layout style paint;';
    hostEl.appendChild(rootEl);

    // Pre-allocate exactly 22 reusable DOM nodes (0 createElement during combat)
    for (let i = 0; i < POOL_SIZE; i += 1) {
      const el = document.createElement('div');
      el.className = 'tr-popup';
      // Pure GPU-composited styles: transform translate3d + opacity only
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
        'font-size:20px',
        'line-height:1',
        'letter-spacing:0.02em',
        'text-shadow:0 2px 0 #0A0A0D,0 -2px 0 #0A0A0D,2px 0 0 #0A0A0D,-2px 0 0 #0A0A0D',
        'will-change:transform,opacity',
        'visibility:hidden',
        'opacity:0',
        'transform:translate3d(-9999px,-9999px,0)',
      ].join(';');
      rootEl.appendChild(el);

      pool.push({
        active: false,
        el,
        worldX: 0,
        worldY: 0,
        worldZ: 0,
        offsetX: 0,
        offsetY: 0,
        riseSpeed: 54,
        age: 0,
        life: 0.9,
        baseScale: 1,
        naturalW: 64,
        screenX: 0,
        screenY: 0,
        isBanner: false,
      });
    }
  }

  let elapsed = 0;
  let lastCoinPopupAt = -1;
  let pendingCoinSum = 0;
  let pendingCoinX = 0;
  let pendingCoinY = 2.6;
  let pendingCoinZ = 0;
  let lastBoomAt = -1;
  let lastKegAt = -1;
  let lastBomberAt = -1;
  let lastMineAt = -1;
  let lastTrapAt = -1;
  let lastFeverReadyAt = -2;
  let lastPopupText = '';
  let lastPopupAt = -1;

  function projectToScreen(wx, wy, wz, offsetX, isBanner, width, height) {
    let px = width * 0.5;
    let py = height * 0.38;
    let visible = true;

    if (camera && typeof _proj.project === 'function') {
      _proj.set(wx, wy, wz);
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

  function hasCollision(excludeSlot, px, py, myHalfW, minGapY) {
    for (let i = 0; i < pool.length; i += 1) {
      const other = pool[i];
      if (!other.active || other === excludeSlot) continue;
      const otherHalfW = other.naturalW * other.baseScale * 0.5;
      if (
        Math.abs(other.screenX - px) < myHalfW + otherHalfW + 8 &&
        Math.abs(other.screenY - py) < minGapY
      ) {
        return true;
      }
    }
    return false;
  }

  function renderSlot(slot, width, height) {
    const t = Math.min(1, slot.age / slot.life);
    const pt = projectToScreen(
      slot.worldX,
      slot.worldY,
      slot.worldZ,
      slot.offsetX,
      slot.isBanner,
      width,
      height
    );

    if (!pt.visible) {
      slot.el.style.opacity = '0';
      return;
    }

    let px = pt.x;
    let py = pt.y + slot.offsetY - slot.age * slot.riseSpeed;

    // Elastic pop-in -> crisp hold -> smooth fade-out
    const peak = slot.isBanner ? 1.14 : 1.2;
    let animScale = 1;
    if (t < 0.16) {
      animScale = 0.5 + (t / 0.16) * (peak - 0.5);
    } else if (t < 0.32) {
      animScale = peak - ((t - 0.16) / 0.16) * (peak - 1.0);
    } else if (t > 0.72) {
      animScale = 1.0 - ((t - 0.72) / 0.28) * 0.14;
    }

    const maxAllowedW = Math.max(120, width - 24);
    const finalScale = Math.min(
      slot.baseScale * animScale,
      maxAllowedW / Math.max(1, slot.naturalW)
    );

    // Clamp strictly inside viewport bounds
    const halfW = slot.naturalW * finalScale * 0.5;
    const minX = halfW + 10;
    const maxX = width - halfW - 10;
    if (minX >= maxX) {
      px = width * 0.5;
    } else {
      px = Math.max(minX, Math.min(maxX, px));
    }

    const minY = Math.min(96, height * 0.12);
    const maxY = height - 60;
    py = Math.max(minY, Math.min(maxY, py));

    slot.screenX = px;
    slot.screenY = py;

    const alpha = t < 0.68 ? 1 : Math.max(0, 1 - (t - 0.68) / 0.32);
    slot.el.style.opacity = alpha.toFixed(3);
    slot.el.style.transform =
      `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) translate(-50%,-50%) scale(${finalScale.toFixed(3)})`;
  }

  function spawn(worldX = 0, worldY = 2.4, worldZ = 0, text = '', color = '#FFD23F', scale = null) {
    if (!rootEl || pool.length === 0) return;
    const str = String(text ?? '').trim();
    if (!str) return;

    // Deduplicate identical labels emitted within 100ms
    if (str === lastPopupText && elapsed - lastPopupAt < 0.1) {
      return;
    }
    lastPopupText = str;
    lastPopupAt = elapsed;

    let slot = null;
    for (let n = 0; n < POOL_SIZE; n += 1) {
      const idx = (cursor + n) % POOL_SIZE;
      if (!pool[idx].active) {
        slot = pool[idx];
        cursor = (idx + 1) % POOL_SIZE;
        activeCount += 1;
        break;
      }
    }
    if (!slot) {
      slot = pool[cursor];
      cursor = (cursor + 1) % POOL_SIZE;
    }

    const width = hostEl.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 390);
    const height = hostEl.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 844);

    const cssColor = toCssColor(color, '#FFD23F');
    const isShortNumeric = str.length <= 4 && (str[0] === '+' || str[0] === '-');
    const isBanner = !isShortNumeric && (str.length >= 6 || (typeof scale === 'number' && scale >= 1.18));
    const desiredScale =
      typeof scale === 'number' && Number.isFinite(scale) && scale > 0
        ? Math.min(scale, 1.6)
        : isBanner
          ? 1.18
          : 0.96;

    const el = slot.el;
    el.textContent = str;
    el.style.color = cssColor;

    // Measure unscaled width once on spawn (+8px italic slant buffer)
    const measuredW = typeof el.offsetWidth === 'number' && el.offsetWidth > 4 ? el.offsetWidth + 8 : 0;
    const naturalW = measuredW || Math.max(32, str.length * 14.2 + 14);

    const peakMult = isBanner ? 1.14 : 1.2;
    const maxWidth = Math.max(120, width - 26);
    const fitScale = maxWidth / Math.max(1, naturalW * peakMult);
    const clampedBaseScale = Math.max(0.58, Math.min(desiredScale, fitScale));

    const sx = Number.isFinite(worldX) ? worldX : 0;
    const sy = Number.isFinite(worldY) ? worldY : 2.4;
    const sz = Number.isFinite(worldZ) ? worldZ : 0;
    const offsetX = isBanner ? 0 : (Math.random() - 0.5) * 26;

    // Vertical stagger to keep simultaneous popups crisp and non-overlapping
    const basePt = projectToScreen(sx, sy, sz, offsetX, isBanner, width, height);
    const myHalfW = naturalW * clampedBaseScale * 0.5;
    const minX = myHalfW + 10;
    const maxX = width - myHalfW - 10;
    const startPx = minX >= maxX ? width * 0.5 : Math.max(minX, Math.min(maxX, basePt.x));

    const minY = Math.min(100, height * 0.12);
    const maxY = height - 62;
    const stepY = isBanner ? 34 : 26;
    const basePy = Math.max(minY, Math.min(maxY, basePt.y));

    let chosenY = basePy;
    if (basePt.visible && hasCollision(slot, startPx, chosenY, myHalfW, stepY)) {
      let placed = false;
      for (let k = 1; k <= 5; k += 1) {
        const upY = basePy - k * stepY;
        if (upY >= minY && !hasCollision(slot, startPx, upY, myHalfW, stepY)) {
          chosenY = upY;
          placed = true;
          break;
        }
      }
      if (!placed) {
        for (let k = 1; k <= 3; k += 1) {
          const downY = basePy + k * stepY;
          if (downY <= maxY && !hasCollision(slot, startPx, downY, myHalfW, stepY)) {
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
    slot.worldX = sx;
    slot.worldY = sy;
    slot.worldZ = sz;
    slot.offsetX = offsetX;
    slot.offsetY = chosenY - basePt.y;
    slot.riseSpeed = isBanner ? 44 : 58;
    slot.age = 0;
    slot.life = isBanner ? 1.1 : 0.78;
    slot.baseScale = clampedBaseScale;
    slot.naturalW = naturalW;
    slot.isBanner = isBanner;

    el.style.visibility = 'visible';
    el.style.opacity = '1';
    renderSlot(slot, width, height);
  }

  function flushPendingCoins() {
    if (pendingCoinSum <= 0) return;
    const amount = pendingCoinSum;
    pendingCoinSum = 0;
    lastCoinPopupAt = elapsed;
    const scale = amount >= 5 ? 1.08 : 0.92;
    spawn(pendingCoinX, pendingCoinY, pendingCoinZ, `+${amount}`, '#FFD23F', scale);
  }

  function update(dt) {
    const step = Math.min(Math.max(dt || 0, 0), 0.05);
    if (step <= 0) return;
    elapsed += step;

    if (pendingCoinSum > 0 && elapsed - lastCoinPopupAt >= 0.16) {
      flushPendingCoins();
    }

    if (!rootEl || activeCount <= 0) return;

    const width = hostEl.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 390);
    const height = hostEl.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 844);

    for (let i = 0; i < pool.length; i += 1) {
      const slot = pool[i];
      if (!slot.active) continue;

      slot.age += step;
      if (slot.age >= slot.life) {
        slot.active = false;
        activeCount = Math.max(0, activeCount - 1);
        slot.el.style.opacity = '0';
        slot.el.style.visibility = 'hidden';
        slot.el.style.transform = 'translate3d(-9999px,-9999px,0)';
        continue;
      }

      renderSlot(slot, width, height);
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

  // Throttled & batched gold vacuum popups (+1, +5, ...)
  subscribe('coin:collect', (payload) => {
    const val =
      payload && typeof payload.value === 'number'
        ? Math.max(1, Math.round(payload.value))
        : payload && typeof payload.amount === 'number'
          ? Math.max(1, Math.round(payload.amount))
          : 1;
    extractPos(payload, 0, 2.5, -2.0, _eventPos);
    pendingCoinX = _eventPos.x;
    pendingCoinY = _eventPos.y + 1.1;
    pendingCoinZ = _eventPos.z;
    pendingCoinSum += val;

    if (elapsed - lastCoinPopupAt >= 0.16) {
      flushPendingCoins();
    }
  });

  // Pad built (БАШНЯ!, БАРРИКАДА!, КАТАПУЛЬТА!, КАЗАРМА!)
  subscribe('pad:built', (payload) => {
    const padType = (payload && (payload.type || (payload.pad && payload.pad.type))) || '';
    if (padType === 'keep_upgrade') return; // towers.js already emits pad:upgraded for keep_upgrade
    extractPos(payload, 0, 2.2, 0.2, _eventPos);
    const text =
      (payload && payload.text) ||
      PAD_BUILD_LABELS[padType] ||
      'БАШНЯ!';
    const color =
      (payload && payload.color) ||
      PAD_BUILD_COLORS[padType] ||
      '#C6FF2E';
    spawn(_eventPos.x, _eventPos.y + 2.2, _eventPos.z, text, color, 1.24);
  });

  // Pad upgraded (АПГРЕЙД!)
  subscribe('pad:upgraded', (payload) => {
    extractPos(payload, 0, 2.4, 0.2, _eventPos);
    const lvl = payload && typeof payload.level === 'number' ? payload.level : null;
    const text =
      (payload && payload.text) ||
      (lvl ? `АПГРЕЙД УР.${lvl}!` : 'АПГРЕЙД!');
    spawn(_eventPos.x, _eventPos.y + 2.4, _eventPos.z, text, '#FFD23F', 1.22);
  });

  // Boss spawn (АЛЫЙ ТИТАН! / АЛЫЙ ОГР-ТЕСАК!)
  subscribe('boss:spawn', (payload) => {
    extractPos(payload, 0, 2.0, 15.0, _eventPos);
    const rawName =
      payload && (payload.ruName || payload.name || (payload.boss && payload.boss.ruName));
    const text = formatUpperBang(rawName, 'АЛЫЙ ТИТАН!');
    spawn(_eventPos.x, _eventPos.y + 3.6, _eventPos.z, text, '#FF3B47', 1.32);
  });

  // Boss kill (БОСС ПОВЕРЖЕН!)
  subscribe('boss:kill', (payload) => {
    extractPos(payload, 0, 2.0, 10.0, _eventPos);
    const text = formatUpperBang(payload && payload.text, 'БОСС ПОВЕРЖЕН!');
    spawn(_eventPos.x, _eventPos.y + 3.4, _eventPos.z, text, '#FFD23F', 1.35);
  });

  // King Whirlwind (ВИХРЬ!)
  subscribe('king:whirlwind', (payload) => {
    extractPos(payload, 0, 2.2, 0, _eventPos);
    spawn(_eventPos.x, _eventPos.y + 2.2, _eventPos.z, 'ВИХРЬ!', '#FFD23F', 1.26);
  });

  // Royal War Horn Rally (ЗА ТРОН!) — support all likely event names
  const onRally = (payload) => {
    extractPos(payload, 0, 2.4, -2.0, _eventPos);
    const text = formatUpperBang(payload && payload.text, 'ЗА ТРОН!');
    spawn(_eventPos.x, _eventPos.y + 2.4, _eventPos.z, text, '#C6FF2E', 1.3);
  };
  subscribe('king:rally', onRally);
  subscribe('skill:rally', onRally);
  subscribe('rally:trigger', onRally);

  // Catapult AoE boom (throttled)
  subscribe('catapult:boom', (payload) => {
    if (elapsed - lastBoomAt < 0.28) return;
    lastBoomAt = elapsed;
    extractPos(payload, 0, 1.0, 10.0, _eventPos);
    const kills = payload && typeof payload.kills === 'number' ? payload.kills : 0;
    const text = kills >= 5 ? `БУМ ×${kills}!` : 'БУМ!';
    spawn(_eventPos.x, _eventPos.y + 1.8, _eventPos.z, text, '#FF9F1C', 1.12);
  });

  // v2: Powder keg detonation (ПОДРЫВ!)
  subscribe('keg:explode', (payload) => {
    if (elapsed - lastKegAt < 0.14) return;
    lastKegAt = elapsed;
    extractPos(payload, 0, 0.8, 12.0, _eventPos);
    const kills = payload && typeof payload.kills === 'number' ? payload.kills : 0;
    const text =
      (payload && payload.text) ||
      (kills >= 6 ? `ПОДРЫВ ×${kills}!` : 'ПОДРЫВ!');
    spawn(_eventPos.x, _eventPos.y + 2.2, _eventPos.z, text, '#FF7B29', 1.28);
  });

  // v2: Goblin bomber chain detonation (ЦЕПНОЙ БУМ!)
  subscribe('bomber:explode', (payload) => {
    if (elapsed - lastBomberAt < 0.18) return;
    lastBomberAt = elapsed;
    extractPos(payload, 0, 0.8, 10.0, _eventPos);
    const kills = payload && typeof payload.kills === 'number' ? payload.kills : 0;
    const text =
      (payload && payload.text) ||
      (kills >= 5 ? `ЦЕПНОЙ БУМ ×${kills}!` : 'ЦЕПНОЙ БУМ!');
    spawn(_eventPos.x, _eventPos.y + 2.0, _eventPos.z, text, '#FF5A1F', 1.22);
  });

  // v2: 3rd Active Skill — Meteor Rain (МЕТЕОРЫ!)
  subscribe('skill:meteor', (payload) => {
    extractPos(payload, 0, 2.2, 2.0, _eventPos);
    const text = formatUpperBang(payload && payload.text, 'МЕТЕОРЫ!');
    spawn(_eventPos.x, _eventPos.y + 2.6, _eventPos.z, text, '#FF9F1C', 1.36);
  });

  // v2: Fever bar reached 100% (МЕТЕОРЫ ГОТОВЫ!)
  subscribe('fever:ready', (payload) => {
    if (elapsed - lastFeverReadyAt < 1.5) return;
    lastFeverReadyAt = elapsed;
    extractPos(payload, 0, 2.4, -1.5, _eventPos);
    const text = formatUpperBang(payload && payload.text, 'МЕТЕОРЫ ГОТОВЫ!');
    spawn(_eventPos.x, _eventPos.y + 2.8, _eventPos.z, text, '#FFD23F', 1.3);
  });

  // v2: King mounts armored white warhorse (КОНЬ КОРОЛЯ!)
  subscribe('king:mount', (payload) => {
    extractPos(payload, 0, 2.4, -2.0, _eventPos);
    const text = formatUpperBang(payload && payload.text, 'КОНЬ КОРОЛЯ!');
    spawn(_eventPos.x, _eventPos.y + 2.6, _eventPos.z, text, '#C6FF2E', 1.34);
  });

  // v2: Roguelike King Blessing card chosen (название дара)
  subscribe('blessing:pick', (payload) => {
    extractPos(payload, 0, 2.4, -2.0, _eventPos);
    const src = (payload && payload.blessing) || payload || {};
    const id = src.id || (payload && payload.blessingId) || '';
    const meta = BLESSING_META[id] || null;
    const rawTitle = src.title || src.ruName || src.name || src.label || (payload && payload.text);
    const text = formatUpperBang(rawTitle, meta ? meta.label : 'ДАР КОРОЛЯ!');
    const color =
      (payload && payload.color) ||
      src.color ||
      (meta ? meta.color : '#C6FF2E');
    spawn(_eventPos.x, _eventPos.y + 2.6, _eventPos.z, text, color, 1.32);
  });

  // v2: Gold Mine coin drop (+🪙 ШАХТА)
  subscribe('mine:drop', (payload) => {
    if (elapsed - lastMineAt < 0.6) return;
    lastMineAt = elapsed;
    extractPos(payload, 4.2, 2.0, -9.8, _eventPos);
    const amt =
      payload && typeof payload.amount === 'number'
        ? Math.round(payload.amount)
        : payload && typeof payload.value === 'number'
          ? Math.round(payload.value)
          : payload && typeof payload.coins === 'number'
            ? Math.round(payload.coins)
            : 0;
    const text =
      (payload && payload.text) ||
      (amt > 0 ? `+${amt} 🪙 ШАХТА` : '+🪙 ШАХТА');
    spawn(_eventPos.x, _eventPos.y + 2.3, _eventPos.z, text, '#FFD23F', 1.06);
  });

  // v2: Boiling Oil Trap ignites on the white stairs (ОГОНЬ!)
  subscribe('trap:ignite', (payload) => {
    if (elapsed - lastTrapAt < 0.5) return;
    lastTrapAt = elapsed;
    extractPos(payload, 0.0, 1.0, 3.6, _eventPos);
    const text = formatUpperBang(payload && payload.text, 'ОГОНЬ!');
    spawn(_eventPos.x, _eventPos.y + 2.0, _eventPos.z, text, '#FF6B2B', 1.24);
  });

  // Boss loot chest pickup (if emitted by skills.js)
  subscribe('chest:open', (payload) => {
    extractPos(payload, 0, 2.0, 8.0, _eventPos);
    const gold = payload && (payload.gold || payload.amount || payload.value);
    const text = typeof gold === 'number' && gold > 0 ? `+${Math.round(gold)}!` : '+25!';
    spawn(_eventPos.x, _eventPos.y + 2.2, _eventPos.z, text, '#FFD23F', 1.24);
  });

  // Generic popup passthrough
  subscribe('popup', (payload) => {
    if (!payload) return;
    if (typeof payload === 'string') {
      spawn(0, 2.8, 0, payload, '#FFD23F');
      return;
    }
    extractPos(payload, 0, 2.6, 0, _eventPos);
    spawn(
      _eventPos.x,
      _eventPos.y,
      _eventPos.z,
      payload.text ?? payload.label ?? '',
      payload.color ?? '#FFD23F',
      payload.scale ?? null
    );
  });

  // Clear stale popups on new run
  subscribe('game:start', () => {
    clear();
  });

  // ---------------------------------------------------------------------------
  // Lifecycle: clear / reset / dispose
  // ---------------------------------------------------------------------------
  function clear() {
    for (let i = 0; i < pool.length; i += 1) {
      const slot = pool[i];
      slot.active = false;
      slot.age = 0;
      slot.offsetY = 0;
      slot.screenX = 0;
      slot.screenY = 0;
      slot.el.style.opacity = '0';
      slot.el.style.visibility = 'hidden';
      slot.el.style.transform = 'translate3d(-9999px,-9999px,0)';
    }
    cursor = 0;
    activeCount = 0;
    pendingCoinSum = 0;
    lastCoinPopupAt = -1;
    lastBoomAt = -1;
    lastKegAt = -1;
    lastBomberAt = -1;
    lastMineAt = -1;
    lastTrapAt = -1;
    lastFeverReadyAt = -2;
    lastPopupText = '';
    lastPopupAt = -1;
  }

  function dispose() {
    clear();

    for (let i = 0; i < subscriptions.length; i += 1) {
      const sub = subscriptions[i];
      if (typeof sub.unsub === 'function') {
        sub.unsub();
      } else if (events && typeof events.off === 'function') {
        events.off(sub.eventName, sub.handler);
      }
    }
    subscriptions.length = 0;

    if (rootEl && rootEl.parentNode) {
      rootEl.parentNode.removeChild(rootEl);
    }
    rootEl = null;
    pool.length = 0;
  }

  return {
    spawn,
    update,
    clear,
    reset: clear,
    dispose,
  };
}
