// Bridge Rush — Iconic Translucent Glowing Gates (Add / Mult / Stat / Vibe-Gradient Meme)
import * as THREE from '../../vendor/three.module.min.js';
import { BRIDGE, MEME_BUFFS } from '../config.js';

const CANVAS_W = 512;
const CANVAS_H = 384;
const DEFAULT_WIDTH = 4.54;
const DEFAULT_HEIGHT = 3.88;
const PILLAR_INSET = 0.21;
const DEFAULT_GIRDER_SPAN = (DEFAULT_WIDTH * 0.5 - PILLAR_INSET) * 2 + 0.3;

const THEME_HEX = Object.freeze({
  blue: 0x0a9ee6,
  red: 0xd91e45,
  stat: 0x0eb5c9,
  meme: 0xd99316,
});

const GLASS_BASE_OPACITY = 0.52;
const GROUND_BASE_OPACITY = 0.34;
const GROUND_MEME_OPACITY = 0.4;

const MEME_META = Object.freeze({
  giant_bullets: {
    id: 'giant_bullets',
    label: MEME_BUFFS?.giant_bullets?.label || 'ГИГАНТ ПУЛИ',
    sub: 'ПУЛИ ×2.4',
    icon: 'bullet',
  },
  mini_tank: {
    id: 'mini_tank',
    label: MEME_BUFFS?.mini_tank?.label || 'МИНИ-ТАНК',
    sub: 'СОЮЗНИК',
    icon: 'tank',
  },
  battle_drone: {
    id: 'battle_drone',
    label: MEME_BUFFS?.battle_drone?.label || 'БОЕВОЙ ДРОН',
    sub: 'АВТО-ОГОНЬ',
    icon: 'drone',
  },
  frenzy_x3: {
    id: 'frenzy_x3',
    label: MEME_BUFFS?.frenzy_x3?.label || '×3 БЕЗУМИЕ',
    sub: 'ОГОНЬ ×2.2',
    icon: 'frenzy',
  },
});

const STAT_META = Object.freeze({
  fireRate: {
    stat: 'fireRate',
    posLabel: '+СКОРОСТЬ',
    negLabel: '-СКОРОСТЬ',
    sub: 'ТЕМП ОГНЯ',
    defaultValue: 0.22,
    icon: 'bolt',
  },
  damage: {
    stat: 'damage',
    posLabel: '+УРОН',
    negLabel: '-УРОН',
    sub: 'СИЛА ПУЛЬ',
    defaultValue: 0.25,
    icon: 'burst',
  },
});

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function normalizeStatKey(raw, label) {
  const s = String(raw || label || '').toLowerCase();
  if (
    s.includes('dmg') ||
    s.includes('damage') ||
    s.includes('урон') ||
    s.includes('power') ||
    s.includes('atk')
  ) {
    return 'damage';
  }
  return 'fireRate';
}

function normalizeMemeId(opts) {
  const raw =
    opts.buffId ??
    opts.buff ??
    opts.memeId ??
    opts.subType ??
    (typeof opts.value === 'string' ? opts.value : null) ??
    opts.label ??
    'giant_bullets';
  const s = String(raw).toLowerCase();
  if (s.includes('tank') || s.includes('танк')) return 'mini_tank';
  if (s.includes('drone') || s.includes('дрон')) return 'battle_drone';
  if (s.includes('frenzy') || s.includes('безум') || s.includes('x3') || s.includes('×3')) {
    return 'frenzy_x3';
  }
  if (s.includes('giant') || s.includes('гигант') || s.includes('bullet') || s.includes('пул')) {
    return 'giant_bullets';
  }
  return MEME_META[raw] ? raw : 'giant_bullets';
}

function resolveLaneX(opts, fallbackX = 0, laneX = BRIDGE.laneX) {
  if (Number.isFinite(opts?.x)) return opts.x;
  const lane = opts?.lane;
  if (lane === 'left' || lane === -1 || lane === 0) return laneX[0];
  if (lane === 'right' || lane === 1) return laneX[1];
  if (lane === 'center') return 0;
  return fallbackX;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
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
}

function drawVectorIcon(ctx, icon, cx, cy, size, accentColor) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (icon === 'bolt') {
    ctx.beginPath();
    ctx.moveTo(size * 0.12, -size * 0.56);
    ctx.lineTo(-size * 0.36, size * 0.04);
    ctx.lineTo(size * 0.02, size * 0.04);
    ctx.lineTo(-size * 0.16, size * 0.56);
    ctx.lineTo(size * 0.38, -size * 0.08);
    ctx.lineTo(0, -size * 0.08);
    ctx.closePath();
    ctx.fillStyle = '#FFF39A';
    ctx.strokeStyle = '#08182E';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fill();
  } else if (icon === 'burst') {
    const spikes = 8;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? size * 0.54 : size * 0.25;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#FFDE59';
    ctx.strokeStyle = '#09152B';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fill();
  } else if (icon === 'bullet') {
    ctx.rotate(-0.22);
    ctx.beginPath();
    ctx.moveTo(-size * 0.45, -size * 0.24);
    ctx.lineTo(size * 0.12, -size * 0.24);
    ctx.quadraticCurveTo(size * 0.58, 0, size * 0.12, size * 0.24);
    ctx.lineTo(-size * 0.45, size * 0.24);
    ctx.closePath();
    ctx.fillStyle = '#FFE46B';
    ctx.strokeStyle = '#180826';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = '#FF5F2E';
    ctx.fillRect(-size * 0.42, -size * 0.2, size * 0.2, size * 0.4);
  } else if (icon === 'tank') {
    // Treads
    drawRoundedRect(ctx, -size * 0.54, size * 0.12, size * 1.08, size * 0.34, size * 0.16);
    ctx.fillStyle = '#1D253A';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.fill();
    ctx.stroke();
    // Hull
    drawRoundedRect(ctx, -size * 0.44, -size * 0.16, size * 0.88, size * 0.34, size * 0.08);
    ctx.fillStyle = '#23F0FF';
    ctx.strokeStyle = '#0D1326';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fill();
    // Turret + barrel
    drawRoundedRect(ctx, -size * 0.24, -size * 0.4, size * 0.44, size * 0.28, size * 0.08);
    ctx.fillStyle = '#FFF07A';
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(size * 0.16, -size * 0.31, size * 0.44, size * 0.11);
  } else if (icon === 'drone') {
    // Twin rotors
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-size * 0.56, -size * 0.22);
    ctx.lineTo(-size * 0.14, -size * 0.22);
    ctx.moveTo(size * 0.14, -size * 0.22);
    ctx.lineTo(size * 0.56, -size * 0.22);
    ctx.stroke();
    // Arms
    ctx.strokeStyle = '#120822';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-size * 0.36, -size * 0.18);
    ctx.lineTo(0, size * 0.08);
    ctx.lineTo(size * 0.36, -size * 0.18);
    ctx.stroke();
    // Core pod
    ctx.beginPath();
    ctx.arc(0, size * 0.08, size * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = '#23F0FF';
    ctx.strokeStyle = '#120822';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, size * 0.08, size * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = '#FF48B9';
    ctx.fill();
  } else if (icon === 'frenzy') {
    // Three stylized high-voltage chevrons / bolts
    for (let i = -1; i <= 1; i++) {
      ctx.save();
      ctx.translate(i * size * 0.34, i === 0 ? -size * 0.08 : size * 0.04);
      const s = i === 0 ? size * 0.44 : size * 0.32;
      ctx.beginPath();
      ctx.moveTo(s * 0.15, -s * 0.9);
      ctx.lineTo(-s * 0.5, s * 0.05);
      ctx.lineTo(0, s * 0.05);
      ctx.lineTo(-s * 0.2, s * 0.9);
      ctx.lineTo(s * 0.52, -s * 0.12);
      ctx.lineTo(0.05 * s, -s * 0.12);
      ctx.closePath();
      ctx.fillStyle = i === 0 ? '#FFF275' : '#23F0FF';
      ctx.strokeStyle = '#160728';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }
  } else if (accentColor) {
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = accentColor;
    ctx.fill();
  }

  ctx.restore();
}

function drawGateTexture(gate) {
  const ctx = gate._ctx;
  const w = CANVAS_W;
  const h = CANVAS_H;
  ctx.clearRect(0, 0, w, h);

  const theme = gate._theme; // 'blue' | 'red' | 'stat' | 'meme'
  const pad = 12;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;

  ctx.save();
  drawRoundedRect(ctx, pad, pad, innerW, innerH, 20);
  ctx.clip();

  // 1) Rich, grounded translucent glass tint (paired with 0.52 backGlass — deep color, zero milky glare)
  let bgGrad;
  if (theme === 'blue') {
    bgGrad = ctx.createLinearGradient(0, pad, 0, h - pad);
    bgGrad.addColorStop(0, 'rgba(10, 158, 230, 0.42)');
    bgGrad.addColorStop(0.5, 'rgba(7, 94, 174, 0.30)');
    bgGrad.addColorStop(1, 'rgba(6, 44, 114, 0.54)');
  } else if (theme === 'red') {
    bgGrad = ctx.createLinearGradient(0, pad, 0, h - pad);
    bgGrad.addColorStop(0, 'rgba(217, 30, 69, 0.46)');
    bgGrad.addColorStop(0.5, 'rgba(164, 16, 48, 0.34)');
    bgGrad.addColorStop(1, 'rgba(92, 8, 28, 0.58)');
  } else if (theme === 'stat') {
    bgGrad = ctx.createLinearGradient(0, pad, w, h - pad);
    bgGrad.addColorStop(0, 'rgba(14, 181, 201, 0.44)');
    bgGrad.addColorStop(0.5, 'rgba(10, 108, 172, 0.32)');
    bgGrad.addColorStop(1, 'rgba(42, 34, 128, 0.56)');
  } else {
    // Rich deep satin gold -> crimson-magenta -> cobalt-cyan (legendary but zero glare)
    bgGrad = ctx.createLinearGradient(pad, pad, w - pad, h - pad);
    bgGrad.addColorStop(0, 'rgba(217, 147, 22, 0.58)');
    bgGrad.addColorStop(0.52, 'rgba(182, 36, 116, 0.52)');
    bgGrad.addColorStop(1, 'rgba(10, 138, 198, 0.54)');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(pad, pad, innerW, innerH);

  // Subtle dark center band vignette so bold white typography pops crisply against daylight or night
  const scrim = ctx.createLinearGradient(0, pad, 0, h - pad);
  scrim.addColorStop(0, 'rgba(6, 10, 18, 0.14)');
  scrim.addColorStop(0.5, 'rgba(6, 10, 18, 0.24)');
  scrim.addColorStop(1, 'rgba(6, 10, 18, 0.32)');
  ctx.fillStyle = scrim;
  ctx.fillRect(pad, pad, innerW, innerH);

  // 2) Subtle industrial HUD scanlines + restrained diagonal glass sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  for (let y = pad + 18; y < h - pad; y += 24) {
    ctx.fillRect(pad, y, innerW, 4);
  }

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pad + innerW * 0.08, pad);
  ctx.lineTo(pad + innerW * 0.32, pad);
  ctx.lineTo(pad + innerW * 0.12, h - pad);
  ctx.lineTo(pad - innerW * 0.08, h - pad);
  ctx.closePath();
  const sheen = ctx.createLinearGradient(0, pad, 0, h - pad);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.15)');
  sheen.addColorStop(0.55, 'rgba(255, 255, 255, 0.03)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fill();
  ctx.restore();

  // Subtle top bevel glint
  const topGloss = ctx.createLinearGradient(0, pad, 0, pad + 44);
  topGloss.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  topGloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topGloss;
  ctx.fillRect(pad, pad, innerW, 44);

  // Industrial corner reticle brackets (accented gold on meme, subtle steel-tinted on standard)
  ctx.strokeStyle =
    theme === 'meme' ? 'rgba(255, 218, 120, 0.45)' : 'rgba(220, 240, 255, 0.24)';
  ctx.lineWidth = theme === 'meme' ? 5 : 4;
  ctx.beginPath();
  ctx.moveTo(pad + 22, pad + 52);
  ctx.lineTo(pad + 22, pad + 22);
  ctx.lineTo(pad + 52, pad + 22);
  ctx.moveTo(w - pad - 52, pad + 22);
  ctx.lineTo(w - pad - 22, pad + 22);
  ctx.lineTo(w - pad - 22, pad + 52);
  ctx.moveTo(pad + 22, h - pad - 52);
  ctx.lineTo(pad + 22, h - pad - 22);
  ctx.lineTo(pad + 52, h - pad - 22);
  ctx.moveTo(w - pad - 52, h - pad - 22);
  ctx.lineTo(w - pad - 22, h - pad - 22);
  ctx.lineTo(w - pad - 22, h - pad - 52);
  ctx.stroke();

  ctx.restore();

  // 3) Crisp recessed inner frame bezel (controlled saturation, zero glare washout)
  ctx.save();
  drawRoundedRect(ctx, pad + 4, pad + 4, innerW - 8, innerH - 8, 18);
  ctx.lineWidth = theme === 'meme' ? 8 : 6;
  if (theme === 'blue') {
    ctx.strokeStyle = '#5FD0FF';
    ctx.shadowColor = '#0A9EE6';
  } else if (theme === 'red') {
    ctx.strokeStyle = '#FF6A88';
    ctx.shadowColor = '#D91E45';
  } else if (theme === 'stat') {
    ctx.strokeStyle = '#6CE6F0';
    ctx.shadowColor = '#0EB5C9';
  } else {
    ctx.strokeStyle = '#F2C15A';
    ctx.shadowColor = '#D99316';
  }
  ctx.shadowBlur = 10;
  ctx.stroke();
  ctx.restore();

  // 4) Optional icon badge for stat & meme gates
  const hasIcon = Boolean(gate._icon);
  if (hasIcon) {
    drawVectorIcon(ctx, gate._icon, w * 0.5, 86, 56);
  }

  // 5) Razor-sharp dark-outlined white main label (100% legible, auto-fit width, zero clipping)
  const mainText = gate.label;
  const maxTextW = innerW - 44;
  const isNumeric = gate.type === 'add' || gate.type === 'mult';
  let fontSize = isNumeric ? 176 : 74;
  const fontPrefix = theme === 'meme' ? 'italic 900 ' : '900 ';
  const fontFamily = '"Arial Black", "Impact", "Segoe UI", system-ui, sans-serif';

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Split 2-word Russian meme labels cleanly onto 2 bold lines for maximum mobile readability
  const words = !isNumeric && mainText.includes(' ') ? mainText.split(' ') : null;
  if (words && words.length === 2 && mainText.length >= 9) {
    let lineFont = 76;
    while (lineFont > 38) {
      ctx.font = `${fontPrefix}${lineFont}px ${fontFamily}`;
      const m0 = ctx.measureText(words[0]).width;
      const m1 = ctx.measureText(words[1]).width;
      if (Math.max(m0, m1) <= maxTextW) break;
      lineFont -= 4;
    }
    ctx.font = `${fontPrefix}${lineFont}px ${fontFamily}`;
    const lineGap = lineFont * 0.96;
    const baseY = hasIcon ? 196 : 178;
    const ys = [baseY - lineGap * 0.5, baseY + lineGap * 0.5];

    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(14, Math.round(lineFont * 0.24));
    ctx.strokeStyle = theme === 'meme' ? '#140620' : '#060E1C';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 5;

    for (let i = 0; i < 2; i++) {
      ctx.strokeText(words[i], w * 0.5, ys[i]);
    }
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#F7FAFF';
    for (let i = 0; i < 2; i++) {
      ctx.fillText(words[i], w * 0.5, ys[i]);
    }
  } else {
    while (fontSize > 36) {
      ctx.font = `${fontPrefix}${fontSize}px ${fontFamily}`;
      if (ctx.measureText(mainText).width <= maxTextW) break;
      fontSize -= 6;
    }
    ctx.font = `${fontPrefix}${fontSize}px ${fontFamily}`;
    const centerY = hasIcon ? 204 : gate._subLabel ? 170 : 192;

    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(16, Math.round(fontSize * 0.17));
    ctx.strokeStyle =
      theme === 'red' ? '#2A040E' : theme === 'meme' ? '#160622' : '#061228';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 6;
    ctx.strokeText(mainText, w * 0.5, centerY);

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#F7FAFF';
    ctx.fillText(mainText, w * 0.5, centerY);
  }
  ctx.restore();

  // 6) Crisp dark industrial bottom pill badge (shoot hint / buff sublabel / multiplier tag)
  if (gate._subLabel) {
    ctx.save();
    const pillW = Math.min(innerW - 76, 310);
    const pillH = 44;
    const pillX = (w - pillW) * 0.5;
    const pillY = h - pad - pillH - 22;

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 16);
    ctx.fillStyle =
      theme === 'red'
        ? 'rgba(26, 4, 12, 0.84)'
        : theme === 'meme'
          ? 'rgba(18, 6, 28, 0.86)'
          : 'rgba(6, 16, 34, 0.82)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle =
      theme === 'red'
        ? 'rgba(255, 118, 145, 0.75)'
        : theme === 'meme'
          ? 'rgba(242, 193, 90, 0.82)'
          : 'rgba(95, 208, 255, 0.72)';
    ctx.stroke();

    ctx.font = `900 24px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme === 'meme' ? '#F5CF6B' : '#F2F7FF';
    ctx.fillText(gate._subLabel, w * 0.5, pillY + pillH * 0.5 + 1);
    ctx.restore();
  }

  gate._texture.needsUpdate = true;
}

// --- Sculpted Industrial Sci-Fi Portal Geometry Helpers (Merged Vertex-Colored Buffers) ---

function mergeColoredGeos(parts) {
  const prepared = [];
  let totalVerts = 0;
  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const posVec = new THREE.Vector3();
  const scaleVec = new THREE.Vector3();
  const col = new THREE.Color();

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    posVec.set(p.x || 0, p.y || 0, p.z || 0);
    euler.set(p.rx || 0, p.ry || 0, p.rz || 0);
    quat.setFromEuler(euler);
    scaleVec.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
    mat.compose(posVec, quat, scaleVec);
    g.applyMatrix4(mat);
    g.computeVertexNormals();
    const count = g.attributes.position.count;
    totalVerts += count;
    prepared.push({ geo: g, count, hex: p.color });
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (let i = 0; i < prepared.length; i++) {
    const { geo, count, hex } = prepared[i];
    positions.set(geo.attributes.position.array, offset);
    normals.set(geo.attributes.normal.array, offset);
    col.setHex(hex);
    for (let v = 0; v < count; v++) {
      const idx = offset + v * 3;
      colors[idx] = col.r;
      colors[idx + 1] = col.g;
      colors[idx + 2] = col.b;
    }
    offset += count * 3;
    geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

function buildStanchionGeometry(unitH = DEFAULT_HEIGHT) {
  const parts = [];
  const DARK_GUNMETAL = 0x202631;
  const MID_GUNMETAL = 0x2f3746;
  const RIB_STEEL = 0x455064;
  const PLATE_STEEL = 0x566378;
  const BOLT_STEEL = 0x8d9bb0;

  const box1 = new THREE.BoxGeometry(1, 1, 1);
  const octCyl = new THREE.CylinderGeometry(1, 1, 1, 8);
  const hexCyl = new THREE.CylinderGeometry(1, 1, 1, 6);
  const capPyr = new THREE.CylinderGeometry(0.62, 1.0, 1, 4);

  // 1) Bolted steel footplate (cleanly <= 0.60 wide so twin inner footplates have zero Z-fighting)
  parts.push({ geo: box1, x: 0, y: 0.05, z: 0, sx: 0.6, sy: 0.1, sz: 0.68, color: PLATE_STEEL });
  // Stepped inner anchor plinth
  parts.push({ geo: box1, x: 0, y: 0.165, z: 0, sx: 0.44, sy: 0.14, sz: 0.5, color: DARK_GUNMETAL });
  // 4 machined hex anchor bolts on the footplate corners
  const bx = 0.22;
  const bz = 0.25;
  parts.push(
    { geo: hexCyl, x: -bx, y: 0.125, z: -bz, sx: 0.042, sy: 0.055, sz: 0.042, color: BOLT_STEEL },
    { geo: hexCyl, x: bx, y: 0.125, z: -bz, sx: 0.042, sy: 0.055, sz: 0.042, color: BOLT_STEEL },
    { geo: hexCyl, x: -bx, y: 0.125, z: bz, sx: 0.042, sy: 0.055, sz: 0.042, color: BOLT_STEEL },
    { geo: hexCyl, x: bx, y: 0.125, z: bz, sx: 0.042, sy: 0.055, sz: 0.042, color: BOLT_STEEL }
  );
  // Front, rear, and outer diagonal steel gusset brackets bracing column into footplate
  parts.push(
    { geo: box1, x: 0, y: 0.34, z: 0.21, rx: -0.44, sx: 0.11, sy: 0.34, sz: 0.14, color: RIB_STEEL },
    { geo: box1, x: 0, y: 0.34, z: -0.21, rx: 0.44, sx: 0.11, sy: 0.34, sz: 0.14, color: RIB_STEEL },
    { geo: box1, x: -0.2, y: 0.32, z: 0, rz: -0.44, sx: 0.12, sy: 0.3, sz: 0.16, color: RIB_STEEL }
  );

  // 2) Ribbed dark gunmetal stanchion column core + front/back structural flanges + outer armor spine
  const colBot = 0.22;
  const colTop = unitH - 0.22;
  const colH = colTop - colBot;
  const colMid = (colBot + colTop) * 0.5;
  parts.push(
    { geo: octCyl, x: 0, y: colMid, z: 0, ry: Math.PI / 8, sx: 0.165, sy: colH, sz: 0.185, color: DARK_GUNMETAL },
    { geo: box1, x: -0.02, y: colMid, z: 0, sx: 0.18, sy: colH - 0.08, sz: 0.36, color: MID_GUNMETAL },
    // Outer heavy beveled armor spine (faces away from screen; mirrored on right stanchion via ry=PI)
    { geo: box1, x: -0.155, y: colMid, z: 0, sx: 0.085, sy: colH - 0.24, sz: 0.22, color: RIB_STEEL },
    // Twin inner recessed channel lips (+X side, framing the glowing trim strip cleanly inside steel)
    { geo: box1, x: 0.135, y: colMid, z: 0.115, sx: 0.065, sy: colH - 0.18, sz: 0.055, color: RIB_STEEL },
    { geo: box1, x: 0.135, y: colMid, z: -0.115, sx: 0.065, sy: colH - 0.18, sz: 0.055, color: RIB_STEEL }
  );

  // 5 sculpted horizontal armor collar ribs along the column height
  const ribCount = 5;
  for (let i = 0; i < ribCount; i++) {
    const ryPos = colBot + ((i + 0.5) / ribCount) * colH;
    parts.push(
      { geo: octCyl, x: -0.01, y: ryPos, z: 0, ry: Math.PI / 8, sx: 0.215, sy: 0.1, sz: 0.23, color: RIB_STEEL },
      { geo: box1, x: -0.175, y: ryPos, z: 0, sx: 0.06, sy: 0.065, sz: 0.26, color: PLATE_STEEL }
    );
  }

  // 3) Armored top shoulder housing & tapered emitter crown (zero primitive ball!)
  parts.push(
    { geo: box1, x: 0, y: unitH - 0.12, z: 0, sx: 0.36, sy: 0.3, sz: 0.42, color: MID_GUNMETAL },
    { geo: capPyr, x: 0, y: unitH + 0.11, z: 0, ry: Math.PI / 4, sx: 0.24, sy: 0.17, sz: 0.26, color: PLATE_STEEL },
    // Twin machined side shoulder bolts/lugs
    { geo: hexCyl, x: -0.2, y: unitH - 0.12, z: 0, rz: Math.PI / 2, sx: 0.06, sy: 0.06, sz: 0.06, color: BOLT_STEEL }
  );

  const merged = mergeColoredGeos(parts);
  box1.dispose();
  octCyl.dispose();
  hexCyl.dispose();
  capPyr.dispose();
  return merged;
}

function buildOverheadGirderGeometry(span = DEFAULT_GIRDER_SPAN) {
  const parts = [];
  const DARK_GUNMETAL = 0x1e242f;
  const MID_GUNMETAL = 0x2e3645;
  const RIB_STEEL = 0x465266;
  const PLATE_STEEL = 0x5c6a80;
  const BOLT_STEEL = 0x8d9bb0;

  const box1 = new THREE.BoxGeometry(1, 1, 1);
  const half = span * 0.5;
  const centerW = span * 0.48;
  const slopeW = span * 0.27;
  const slopeX = centerW * 0.5 + slopeW * 0.42;

  // Lower heavy structural I-beam flange spanning between twin stanchions
  parts.push({ geo: box1, x: 0, y: -0.1, z: 0, sx: span, sy: 0.12, sz: 0.36, color: DARK_GUNMETAL });
  // Raised central gantry bridge housing
  parts.push({ geo: box1, x: 0, y: 0.07, z: 0, sx: centerW, sy: 0.22, sz: 0.31, color: MID_GUNMETAL });
  // Top machined armor cap plate on central gantry
  parts.push({ geo: box1, x: 0, y: 0.195, z: 0, sx: centerW - 0.18, sy: 0.05, sz: 0.25, color: PLATE_STEEL });

  // Left & right angled overhead girder slopes connecting center housing down into stanchion caps
  parts.push(
    { geo: box1, x: -slopeX, y: 0.005, z: 0, rz: 0.22, sx: slopeW, sy: 0.145, sz: 0.29, color: RIB_STEEL },
    { geo: box1, x: slopeX, y: 0.005, z: 0, rz: -0.22, sx: slopeW, sy: 0.145, sz: 0.29, color: RIB_STEEL }
  );

  // 4 transverse reinforcement ribs / vent fins across the center gantry
  for (let i = -1.5; i <= 1.5; i += 1) {
    parts.push({
      geo: box1,
      x: i * (centerW * 0.22),
      y: 0.08,
      z: 0,
      sx: 0.08,
      sy: 0.25,
      sz: 0.35,
      color: RIB_STEEL,
    });
  }

  // Underside diagonal steel knee-brace gussets locking the overhead girder into both stanchions
  parts.push(
    { geo: box1, x: -(half - 0.36), y: -0.28, z: 0, rz: 0.72, sx: 0.42, sy: 0.1, sz: 0.22, color: RIB_STEEL },
    { geo: box1, x: half - 0.36, y: -0.28, z: 0, rz: -0.72, sx: 0.42, sy: 0.1, sz: 0.22, color: RIB_STEEL },
    // Front bolt plates at girder-to-stanchion joints
    { geo: box1, x: -(half - 0.16), y: -0.07, z: 0.185, sx: 0.14, sy: 0.14, sz: 0.03, color: BOLT_STEEL },
    { geo: box1, x: half - 0.16, y: -0.07, z: 0.185, sx: 0.14, sy: 0.14, sz: 0.03, color: BOLT_STEEL }
  );

  const merged = mergeColoredGeos(parts);
  box1.dispose();
  return merged;
}

function createSoftPoolTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext && c.getContext('2d');
  if (!ctx || typeof ctx.createRadialGradient !== 'function') return null;
  const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.42)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

export function createGates({ scene, state, events, config } = {}) {
  const bridgeCfg = config?.BRIDGE || BRIDGE;
  const laneX = bridgeCfg.laneX || [-2.4, 2.4];
  const defaultSpawnZ = bridgeCfg.spawnZ ?? -105;
  const despawnZ = bridgeCfg.despawnZ ?? 12;

  const activeGates = [];
  const animatingGates = []; // triggered / vanishing sibling gates finishing quick fade
  const pool = [];
  const triggeredPairIds = new Set();

  let nextGateId = 1;
  let nextPairId = 1;
  let elapsed = 0;

  // Shared sculpted industrial sci-fi portal geometries (merged vertex-colored buffers -> low draw calls!)
  const stanchionGeo = buildStanchionGeometry(DEFAULT_HEIGHT);
  const girderGeo = buildOverheadGirderGeometry(DEFAULT_GIRDER_SPAN);
  const topTrimGeo = new THREE.BoxGeometry(1, 0.08, 0.12);
  const bottomTrimGeo = new THREE.BoxGeometry(1, 0.065, 0.11);
  const sideTrimGeo = new THREE.BoxGeometry(0.06, 1, 0.09);
  const emitterLensGeo = new THREE.BoxGeometry(0.14, 0.075, 0.16);
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const shockRingGeo = new THREE.RingGeometry(0.84, 0.98, 28);
  const softPoolTex = createSoftPoolTexture();

  // Shared grounded metallic frame materials (vertex-colored dark gunmetal + brushed steel / satin gold)
  const frameSteelMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: 0xffffff,
    metalness: 0.74,
    roughness: 0.36,
  });
  const frameGoldMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: 0xe6b650,
    emissive: 0x3b2404,
    emissiveIntensity: 0.18,
    metalness: 0.82,
    roughness: 0.28,
  });

  // Reusable colors for meme shimmer animation (grounded deeper tones, zero per-frame allocations)
  const _colGold = new THREE.Color(THEME_HEX.meme);
  const _colMagenta = new THREE.Color(0xc9328a);
  const _colCyan = new THREE.Color(THEME_HEX.blue);
  const _colWhite = new THREE.Color(0xdce8f8);
  const _colWork = new THREE.Color();

  function createGateRig() {
    const group = new THREE.Group();
    group.visible = false;

    // Dedicated canvas & texture (reused across pooled spawns; redrawn ONLY on display change)
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;

    // Recessed glowing trim material (controlled emissive, grounded in scene lighting — zero whiteout!)
    const accentMat = new THREE.MeshStandardMaterial({
      color: THEME_HEX.blue,
      emissive: THEME_HEX.blue,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.15,
      transparent: true,
      opacity: 0.94,
    });

    const neonEdgeMat = new THREE.MeshStandardMaterial({
      color: THEME_HEX.blue,
      emissive: THEME_HEX.blue,
      emissiveIntensity: 1.05,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.92,
    });

    // Grounded translucent glass backing (opacity 0.52, deep tint, toneMapped for crisp contrast)
    const backGlassMat = new THREE.MeshBasicMaterial({
      color: THEME_HEX.blue,
      transparent: true,
      opacity: GLASS_BASE_OPACITY,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: true,
    });

    const labelMat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });

    const flashMat = new THREE.MeshBasicMaterial({
      color: 0x6cd8ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: true,
    });

    const shockRingMat = new THREE.MeshBasicMaterial({
      color: 0x3ec8ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: true,
    });

    // Soft feathered ground reflection pool on dark charcoal asphalt (low glare, zero harsh rectangle)
    const groundGlowMat = new THREE.MeshBasicMaterial({
      color: THEME_HEX.blue,
      map: softPoolTex,
      transparent: true,
      opacity: GROUND_BASE_OPACITY,
      depthWrite: false,
      toneMapped: true,
    });

    // Twin sculpted industrial sci-fi stanchion columns (bolted footplates, 5 ribs, shoulder caps)
    const leftStanchion = new THREE.Mesh(stanchionGeo, frameSteelMat);
    const rightStanchion = new THREE.Mesh(stanchionGeo, frameSteelMat);
    rightStanchion.rotation.y = Math.PI;
    leftStanchion.castShadow = true;
    rightStanchion.castShadow = true;
    leftStanchion.receiveShadow = true;
    rightStanchion.receiveShadow = true;

    // Sculpted angled overhead steel crossbar girder w/ sloped shoulders & corner knee braces
    const overheadGirder = new THREE.Mesh(girderGeo, frameSteelMat);
    overheadGirder.castShadow = true;
    overheadGirder.receiveShadow = true;

    // Recessed glowing trim strips & compact armored emitter lenses
    const leftEmitter = new THREE.Mesh(emitterLensGeo, accentMat);
    const rightEmitter = new THREE.Mesh(emitterLensGeo, accentMat);
    const topLed = new THREE.Mesh(topTrimGeo, neonEdgeMat);
    const bottomLed = new THREE.Mesh(bottomTrimGeo, neonEdgeMat);
    const leftRail = new THREE.Mesh(sideTrimGeo, neonEdgeMat);
    const rightRail = new THREE.Mesh(sideTrimGeo, neonEdgeMat);

    const backGlass = new THREE.Mesh(planeGeo, backGlassMat);
    backGlass.position.z = -0.02;
    backGlass.renderOrder = 3;

    const labelPlane = new THREE.Mesh(planeGeo, labelMat);
    labelPlane.position.z = 0.05;
    labelPlane.renderOrder = 4;

    const flashPlane = new THREE.Mesh(planeGeo, flashMat);
    flashPlane.position.z = 0.085;
    flashPlane.visible = false;
    flashPlane.renderOrder = 5;

    const shockRing = new THREE.Mesh(shockRingGeo, shockRingMat);
    shockRing.position.z = 0.1;
    shockRing.visible = false;
    shockRing.renderOrder = 5;

    const groundGlow = new THREE.Mesh(planeGeo, groundGlowMat);
    groundGlow.rotation.x = -Math.PI / 2;
    groundGlow.position.y = 0.032;
    groundGlow.renderOrder = 1;

    group.add(
      leftStanchion,
      rightStanchion,
      overheadGirder,
      leftEmitter,
      rightEmitter,
      topLed,
      bottomLed,
      leftRail,
      rightRail,
      backGlass,
      labelPlane,
      flashPlane,
      shockRing,
      groundGlow
    );

    if (scene) {
      scene.add(group);
    }

    return {
      // Public contract fields
      id: 0,
      pairId: null,
      active: false,
      triggered: false,
      type: 'add',
      op: '+',
      value: 0,
      factor: 1,
      divisor: 1,
      stat: null,
      buffId: null,
      buff: null,
      shootable: true,
      isPositive: true,
      flipped: false,
      label: '',
      x: 0,
      y: 0,
      z: defaultSpawnZ,
      width: DEFAULT_WIDTH,
      halfWidth: DEFAULT_WIDTH * 0.5,
      height: DEFAULT_HEIGHT,
      colorHex: THEME_HEX.blue,
      mesh: group,
      group,

      // Internal state & mesh handles
      _baseX: 0,
      _moveAmp: 0,
      _moveSpeed: 0,
      _movePhase: 0,
      _floatValue: 0,
      _step: 1.75,
      _maxValue: 50,
      _multDamageAccum: 0,
      _theme: 'blue',
      _icon: null,
      _subLabel: '',
      _lastRenderKey: '',
      _hitAnim: 0,
      _hitPulse: 0,
      _flipAnim: 0,
      _flipWaveAnim: 0,
      _animState: 'idle', // 'idle' | 'triggered' | 'vanishing'
      _animTime: 0,

      _canvas: canvas,
      _ctx: ctx,
      _texture: texture,
      _accentMat: accentMat,
      _neonEdgeMat: neonEdgeMat,
      _backGlassMat: backGlassMat,
      _labelMat: labelMat,
      _flashMat: flashMat,
      _shockRingMat: shockRingMat,
      _groundGlowMat: groundGlowMat,
      _parts: {
        leftStanchion,
        rightStanchion,
        overheadGirder,
        leftEmitter,
        rightEmitter,
        topLed,
        bottomLed,
        leftRail,
        rightRail,
        backGlass,
        labelPlane,
        flashPlane,
        shockRing,
        groundGlow,
      },
    };
  }

  function layoutGateRig(gate, width, height) {
    const p = gate._parts;
    const halfSpan = Math.max(0.95, width * 0.5 - PILLAR_INSET);
    const heightRatio = height / DEFAULT_HEIGHT;
    const girderSpan = halfSpan * 2 + 0.3;
    const screenW = Math.max(1.3, halfSpan * 2 - 0.34);
    const screenH = Math.max(1.75, height - 0.62);
    const screenCenterY = 0.28 + screenH * 0.5;

    p.leftStanchion.scale.set(1, heightRatio, 1);
    p.rightStanchion.scale.set(1, heightRatio, 1);
    p.leftStanchion.position.set(-halfSpan, 0, 0);
    p.rightStanchion.position.set(halfSpan, 0, 0);

    p.overheadGirder.scale.set(girderSpan / DEFAULT_GIRDER_SPAN, 1, 1);
    p.overheadGirder.position.set(0, height - 0.08, 0);

    p.leftEmitter.position.set(-halfSpan, height + 0.14 * heightRatio, 0.1);
    p.rightEmitter.position.set(halfSpan, height + 0.14 * heightRatio, 0.1);

    p.topLed.scale.set(screenW + 0.04, 1, 1);
    p.topLed.position.set(0, height - 0.26, 0.03);

    p.bottomLed.scale.set(screenW, 1, 1);
    p.bottomLed.position.set(0, 0.23, 0.03);

    // Seated cleanly inside each stanchion's inner recessed steel channel
    p.leftRail.scale.set(1, screenH, 1);
    p.rightRail.scale.set(1, screenH, 1);
    p.leftRail.position.set(-halfSpan + 0.14, screenCenterY, 0.015);
    p.rightRail.position.set(halfSpan - 0.14, screenCenterY, 0.015);

    p.backGlass.scale.set(screenW, screenH, 1);
    p.backGlass.position.set(0, screenCenterY, -0.02);

    p.labelPlane.scale.set(screenW, screenH, 1);
    p.labelPlane.position.set(0, screenCenterY, 0.05);

    p.flashPlane.scale.set(screenW + 0.08, screenH + 0.08, 1);
    p.flashPlane.position.set(0, screenCenterY, 0.085);

    p.shockRing.position.set(0, screenCenterY, 0.1);
    p.shockRing.scale.set(1, 1, 1);

    p.groundGlow.scale.set(screenW + 0.55, 1.15, 1);
    p.groundGlow.position.set(0, 0.032, 0.08);
  }

  function applyThemeColors(gate) {
    const theme = gate._theme;
    const hex = THEME_HEX[theme] ?? THEME_HEX.blue;
    gate.colorHex = hex;

    gate._accentMat.color.setHex(hex);
    gate._accentMat.emissive.setHex(hex);
    gate._accentMat.emissiveIntensity = theme === 'meme' ? 1.12 : 0.95;

    gate._neonEdgeMat.color.setHex(hex);
    gate._neonEdgeMat.emissive.setHex(hex);
    gate._neonEdgeMat.emissiveIntensity = theme === 'meme' ? 1.2 : 1.05;
    gate._neonEdgeMat.opacity = 0.92;

    gate._backGlassMat.color.setHex(hex);
    gate._backGlassMat.opacity = GLASS_BASE_OPACITY;
    gate._groundGlowMat.color.setHex(hex);
    gate._groundGlowMat.opacity = theme === 'meme' ? GROUND_MEME_OPACITY : GROUND_BASE_OPACITY;

    const frameMat = theme === 'meme' ? frameGoldMat : frameSteelMat;
    gate._parts.leftStanchion.material = frameMat;
    gate._parts.rightStanchion.material = frameMat;
    gate._parts.overheadGirder.material = frameMat;
  }

  function refreshGateDisplay(gate, force = false) {
    if (gate.type === 'add') {
      const v = gate.value;
      gate.isPositive = v > 0;
      gate.op = v >= 0 ? '+' : '-';
      gate.label = v > 0 ? `+${v}` : `${v}`;
      gate._theme = gate.isPositive ? 'blue' : 'red';
      gate._icon = null;
      gate._subLabel = gate.shootable
        ? gate.isPositive
          ? 'ОТРЯД ▲'
          : 'СТРЕЛЯЙ ▲'
        : 'ОТРЯД';
    } else if (gate.type === 'mult') {
      if (gate.value >= 1) {
        gate.isPositive = true;
        gate.op = 'x';
        gate.factor = gate.value;
        gate.divisor = 1;
        const clean = Number.isInteger(gate.value)
          ? gate.value
          : Number(gate.value.toFixed(1));
        gate.label = `×${clean}`;
        gate._theme = 'blue';
        gate._subLabel = 'МНОЖИТЕЛЬ';
      } else {
        gate.isPositive = false;
        gate.op = '/';
        gate.factor = gate.value;
        const div = gate.divisor >= 2 ? gate.divisor : Math.max(2, Math.round(1 / Math.max(0.05, gate.value)));
        gate.divisor = div;
        gate.label = `÷${div}`;
        gate._theme = 'red';
        gate._subLabel = gate.shootable ? 'СТРЕЛЯЙ ▲' : 'ОПАСНО';
      }
      gate._icon = null;
    } else if (gate.type === 'stat') {
      const meta = STAT_META[gate.stat] || STAT_META.fireRate;
      gate.isPositive = gate.value >= 0;
      gate.op = 'stat';
      gate._theme = gate.isPositive ? 'stat' : 'red';
      gate._icon = meta.icon;
      const pct = Math.round(Math.abs(gate.value) * 100);
      gate.label = gate._customLabel || (gate.isPositive ? meta.posLabel : meta.negLabel);
      gate._subLabel = pct > 0 ? `${gate.isPositive ? '+' : '-'}${pct}% ${meta.sub}` : meta.sub;
    } else {
      // 'meme' — Golden/Magenta Vibe-Gradient special gate
      const meta = MEME_META[gate.buffId] || MEME_META.giant_bullets;
      gate.isPositive = true;
      gate.op = 'meme';
      gate._theme = 'meme';
      gate._icon = meta.icon;
      gate.label = gate._customLabel || meta.label;
      gate._subLabel = meta.sub;
    }

    const renderKey = `${gate._theme}|${gate.label}|${gate._subLabel}|${gate._icon || ''}`;
    if (force || renderKey !== gate._lastRenderKey) {
      gate._lastRenderKey = renderKey;
      applyThemeColors(gate);
      drawGateTexture(gate);
    }
  }

  function configureGate(gate, opts = {}) {
    const rawType = String(opts.type || 'add').toLowerCase();
    let type = 'add';
    if (rawType === 'mult' || rawType === 'mul' || rawType === 'multiply' || rawType === 'div' || rawType === 'divide') {
      type = 'mult';
    } else if (rawType === 'stat' || rawType === 'upgrade') {
      type = 'stat';
    } else if (rawType === 'meme' || rawType === 'buff' || rawType === 'special') {
      type = 'meme';
    }

    gate.id = nextGateId++;
    gate.pairId = opts.pairId ?? null;
    gate.active = true;
    gate.triggered = false;
    gate.type = type;
    gate.flipped = false;
    gate.stat = null;
    gate.buffId = null;
    gate.buff = null;
    gate._customLabel = typeof opts.label === 'string' && opts.label.trim() ? opts.label.trim() : null;

    const width = Number.isFinite(opts.width) ? opts.width : DEFAULT_WIDTH;
    const height = Number.isFinite(opts.height) ? opts.height : DEFAULT_HEIGHT;
    gate.width = width;
    gate.halfWidth = width * 0.5;
    gate.height = height;

    const spawnX = resolveLaneX(opts, 0, laneX);
    const spawnZ = Number.isFinite(opts.z) ? opts.z : defaultSpawnZ;
    gate.x = spawnX;
    gate.y = 0;
    gate.z = spawnZ;
    gate._baseX = spawnX;
    gate._moveAmp = Number.isFinite(opts.moveAmp) ? opts.moveAmp : 0;
    gate._moveSpeed = Number.isFinite(opts.moveSpeed) ? opts.moveSpeed : 1.6;
    gate._movePhase = Number.isFinite(opts.movePhase) ? opts.movePhase : 0;

    gate._hitAnim = 0;
    gate._hitPulse = 0;
    gate._flipAnim = 0;
    gate._flipWaveAnim = 0;
    gate._animState = 'idle';
    gate._animTime = 0;
    gate._multDamageAccum = 0;

    if (type === 'add') {
      let startVal = Number.isFinite(opts.value) ? Math.round(opts.value) : 5;
      if (rawType === 'sub' && startVal > 0) startVal = -startVal;
      gate.value = startVal;
      gate._floatValue = startVal;
      gate.factor = 1;
      gate.divisor = 1;
      gate.shootable = opts.shootable !== undefined ? Boolean(opts.shootable) : true;
      gate._step = Number.isFinite(opts.step)
        ? opts.step
        : Number.isFinite(opts.valuePerHit)
          ? opts.valuePerHit
          : 1.75;
      gate._maxValue = Number.isFinite(opts.maxValue)
        ? opts.maxValue
        : Math.max(50, startVal + 30);
    } else if (type === 'mult') {
      const isExplicitDiv =
        rawType === 'div' ||
        rawType === 'divide' ||
        opts.op === 'div' ||
        opts.op === '/' ||
        opts.op === '÷';
      const rawVal = Number.isFinite(opts.value) ? opts.value : 2;
      if (isExplicitDiv) {
        const div = rawVal >= 1 ? Math.round(rawVal) : Math.max(2, Math.round(1 / Math.max(0.1, rawVal)));
        gate.divisor = div;
        gate.value = 1 / div;
        gate.factor = gate.value;
      } else if (rawVal < 0) {
        const div = Math.max(2, Math.round(Math.abs(rawVal)));
        gate.divisor = div;
        gate.value = 1 / div;
        gate.factor = gate.value;
      } else if (rawVal > 0 && rawVal < 1) {
        gate.divisor = Math.max(2, Math.round(1 / rawVal));
        gate.value = rawVal;
        gate.factor = rawVal;
      } else {
        const mult = Math.max(2, Math.round(rawVal));
        gate.divisor = 1;
        gate.value = mult;
        gate.factor = mult;
      }
      gate._floatValue = gate.value;
      gate.shootable = Boolean(opts.shootable);
      gate._maxValue = Number.isFinite(opts.maxValue) ? opts.maxValue : 3;
    } else if (type === 'stat') {
      const statKey = normalizeStatKey(opts.stat ?? opts.subType ?? opts.statType, opts.label);
      const meta = STAT_META[statKey];
      gate.stat = statKey;
      gate.value = Number.isFinite(opts.value) ? opts.value : meta.defaultValue;
      gate._floatValue = gate.value;
      gate.factor = 1;
      gate.divisor = 1;
      gate.shootable = Boolean(opts.shootable);
      gate._maxValue = Number.isFinite(opts.maxValue) ? opts.maxValue : 0.6;
    } else {
      const buffId = normalizeMemeId(opts);
      gate.buffId = buffId;
      gate.buff = buffId;
      gate.value = Number.isFinite(opts.value) ? opts.value : 1;
      gate._floatValue = gate.value;
      gate.factor = 1;
      gate.divisor = 1;
      gate.shootable = Boolean(opts.shootable);
      gate._maxValue = 1;
    }

    layoutGateRig(gate, width, height);

    gate.group.position.set(gate.x, 0, gate.z);
    gate.group.rotation.set(0, 0, 0);
    gate.group.scale.set(1, 1, 1);
    gate.group.visible = true;
    gate._labelMat.opacity = 1;
    gate._accentMat.opacity = 1;
    gate._neonEdgeMat.opacity = 0.92;
    gate._parts.flashPlane.visible = false;
    gate._flashMat.opacity = 0;
    gate._parts.shockRing.visible = false;
    gate._shockRingMat.opacity = 0;

    gate._lastRenderKey = '';
    refreshGateDisplay(gate, true);
  }

  function recycleGate(gate) {
    gate.active = false;
    gate.group.visible = false;
    gate.group.rotation.set(0, 0, 0);
    gate._parts.flashPlane.visible = false;
    gate._parts.shockRing.visible = false;
    gate._animState = 'idle';
    gate._animTime = 0;
    pool.push(gate);
  }

  function removeFromArray(arr, item) {
    const idx = arr.indexOf(item);
    if (idx !== -1) {
      arr.splice(idx, 1);
    }
  }

  function spawnGate(opts = {}) {
    const gate = pool.length > 0 ? pool.pop() : createGateRig();
    configureGate(gate, opts);
    activeGates.push(gate);
    return gate;
  }

  function spawnGatePair(leftOpts, rightOpts, z) {
    // Convenience overload: spawnGatePair({ left, right, z })
    if (rightOpts === undefined && leftOpts && (leftOpts.left || leftOpts.right)) {
      z = leftOpts.z;
      rightOpts = leftOpts.right;
      leftOpts = leftOpts.left;
    }

    const pairId = leftOpts?.pairId ?? rightOpts?.pairId ?? nextPairId++;
    const pairZ = Number.isFinite(z)
      ? z
      : Number.isFinite(leftOpts?.z)
        ? leftOpts.z
        : Number.isFinite(rightOpts?.z)
          ? rightOpts.z
          : defaultSpawnZ;

    const spawned = [];
    if (leftOpts) {
      spawned.push(
        spawnGate({
          ...leftOpts,
          x: Number.isFinite(leftOpts.x) ? leftOpts.x : laneX[0],
          z: pairZ,
          pairId,
        })
      );
    }
    if (rightOpts) {
      spawned.push(
        spawnGate({
          ...rightOpts,
          x: Number.isFinite(rightOpts.x) ? rightOpts.x : laneX[1],
          z: pairZ,
          pairId,
        })
      );
    }
    return spawned;
  }

  function hitGate(gate, damage = 10) {
    if (!gate || !gate.active || gate.triggered || !gate.shootable) {
      return { hit: false, flipped: false, value: gate?.value ?? 0, delta: 0 };
    }

    const dmg = Number.isFinite(damage) && damage > 0 ? damage : 10;
    const prevValue = gate.value;
    const wasPositive = gate.isPositive;
    let flipped = false;

    if (gate.type === 'add') {
      // Scale damage relative to baseline pistol shot (10 dmg), capped to keep flips crisp & visible
      const dmgNorm = clamp(dmg / 10, 0.7, 2.5);
      let gain = gate._step * dmgNorm;

      // Soft diminishing returns once well into positive territory so huge squads don't break balance
      if (gate._floatValue >= 30) {
        gain *= 0.18;
      } else if (gate._floatValue >= 15) {
        gain *= 0.42;
      } else if (gate._floatValue >= 0) {
        gain *= 0.8;
      }

      gate._floatValue = Math.min(gate._maxValue, gate._floatValue + gain);
      const nextInt = Math.round(gate._floatValue);
      gate.value = Math.min(gate._maxValue, nextInt);

      if (!wasPositive && gate.value > 0) {
        flipped = true;
        gate.flipped = true;
      }
    } else if (gate.type === 'mult') {
      gate._multDamageAccum += dmg;
      if (!wasPositive && gate._multDamageAccum >= 110) {
        gate._multDamageAccum = 0;
        gate.divisor = 1;
        gate.value = 2;
        gate.factor = 2;
        flipped = true;
        gate.flipped = true;
      } else if (wasPositive && gate.value < gate._maxValue && gate._multDamageAccum >= 220) {
        gate._multDamageAccum = 0;
        gate.value = Math.min(gate._maxValue, gate.value + 1);
        gate.factor = gate.value;
      }
    } else if (gate.type === 'stat') {
      const gain = 0.015 * clamp(dmg / 10, 0.5, 2.0);
      gate._floatValue = Math.min(gate._maxValue, gate._floatValue + gain);
      gate.value = Math.round(gate._floatValue * 100) / 100;
      if (!wasPositive && gate.value >= 0) {
        flipped = true;
        gate.flipped = true;
      }
    }

    gate._hitAnim = 1;
    gate._hitPulse = Math.min(1.45, gate._hitPulse + 0.58);
    if (flipped) {
      gate._flipAnim = 1;
      gate._flipWaveAnim = 1;
      gate._parts.flashPlane.visible = true;
      gate._flashMat.color.setHex(0x6cd8ff);
      gate._flashMat.opacity = 0.46;
      gate._parts.shockRing.visible = true;
      gate._shockRingMat.color.setHex(0x3ec8ff);
      gate._shockRingMat.opacity = 0.52;
      gate._parts.shockRing.scale.set(0.65, 0.65, 1);
    }

    // Only redraws CanvasTexture if displayed string or theme actually changed
    refreshGateDisplay(gate, false);

    const delta = gate.value - prevValue;
    events?.emit?.('gate:hit', {
      gate,
      id: gate.id,
      x: gate.x,
      y: 1.9,
      z: gate.z,
      value: gate.value,
      prevValue,
      delta,
      isPositive: gate.isPositive,
      positive: gate.isPositive,
      color: gate.colorHex,
    });

    if (flipped) {
      events?.emit?.('gate:flip', {
        gate,
        id: gate.id,
        x: gate.x,
        y: 2.0,
        z: gate.z,
        value: gate.value,
        label: gate.label,
        text: `${gate.label}!`,
        color: THEME_HEX.blue,
        big: true,
        impulse: 1.4,
        shockwaveRadius: 5.4,
      });
      events?.emit?.('shake', { amount: 0.26, flash: 0.14 });
    }

    return {
      hit: true,
      flipped,
      value: gate.value,
      prevValue,
      delta,
      isPositive: gate.isPositive,
    };
  }

  function startGateExit(gate, animState) {
    gate.active = false;
    gate.triggered = true;
    gate._animState = animState;
    gate._animTime = 0;
    removeFromArray(activeGates, gate);
    if (!animatingGates.includes(gate)) {
      animatingGates.push(gate);
    }
  }

  function triggerGate(gate) {
    if (!gate || !gate.active || gate.triggered) {
      return null;
    }

    // Strict pairId mutual exclusion: impossible to trigger both gates of a pair
    if (gate.pairId !== null && gate.pairId !== undefined) {
      if (triggeredPairIds.has(gate.pairId)) {
        startGateExit(gate, 'vanishing');
        return null;
      }
      triggeredPairIds.add(gate.pairId);
    }

    startGateExit(gate, 'triggered');

    // Vanish sibling gate(s) sharing the same pairId cleanly
    if (gate.pairId !== null && gate.pairId !== undefined) {
      for (let i = activeGates.length - 1; i >= 0; i--) {
        const sibling = activeGates[i];
        if (sibling !== gate && sibling.pairId === gate.pairId) {
          startGateExit(sibling, 'vanishing');
        }
      }
    }

    const triggerPositive =
      gate.type === 'add' ? gate.value >= 0 : gate.isPositive;
    const popupText =
      gate.type === 'add' && gate.value === 0
        ? ''
        : triggerPositive
          ? `${gate.label}!`
          : gate.label;

    const payload = {
      gate,
      id: gate.id,
      pairId: gate.pairId,
      type: gate.type,
      op: gate.op,
      value: gate.value,
      delta: gate.type === 'add' ? gate.value : undefined,
      factor: gate.factor,
      divisor: gate.divisor,
      stat: gate.stat,
      buffId: gate.buffId,
      buff: gate.buff,
      label: gate.label,
      text: popupText,
      isPositive: triggerPositive,
      positive: triggerPositive,
      x: gate.x,
      y: 1.85,
      z: gate.z,
      color: gate.colorHex,
    };

    events?.emit?.('gate:trigger', payload);
    return payload;
  }

  function update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const stepDt = Math.min(dt, 0.1);
    elapsed += stepDt;
    const speed = Number.isFinite(state?.speed) ? state.speed : bridgeCfg.baseSpeed ?? 20.5;
    const driveActive = (state?.driveLevel || 0) >= 1 || (state?.frenzyTimer || 0) > 0;
    const driveBoost = (state?.driveLevel || 0) >= 2 ? 1.18 : driveActive ? 1.1 : 1.0;

    // 1) Update live active gates
    for (let i = activeGates.length - 1; i >= 0; i--) {
      const gate = activeGates[i];
      if (!gate.active) {
        activeGates.splice(i, 1);
        continue;
      }

      gate.z += speed * stepDt;

      // Optional lateral oscillation (for advanced stages / endless mode)
      if (gate._moveAmp > 0) {
        const limit = (bridgeCfg.width ?? 10) * 0.5 - gate.halfWidth - 0.15;
        gate.x = clamp(
          gate._baseX + Math.sin(elapsed * gate._moveSpeed + gate._movePhase) * gate._moveAmp,
          -limit,
          limit
        );
      }

      // Despawn cleanly once past the camera
      if (gate.z > despawnZ) {
        activeGates.splice(i, 1);
        recycleGate(gate);
        continue;
      }

      // Punchy elastic hit recoil + dramatic red->blue flip pop & shockwave
      let scaleX = 1;
      let scaleY = 1;
      let scaleZ = 1;
      let yOffset = 0;
      let zOffset = 0;
      let rotX = 0;

      if (gate._hitPulse > 0) {
        gate._hitPulse = Math.max(0, gate._hitPulse - stepDt * 6.4);
      }

      if (gate._hitAnim > 0) {
        gate._hitAnim = Math.max(0, gate._hitAnim - stepDt * 6.2);
        const t = 1 - gate._hitAnim; // 0..1
        const amp = 0.72 + gate._hitPulse * 0.35;
        // Snappy elastic recoil bounce: squash wide on impact, rebound tall, kick & tilt back
        const elastic = Math.sin(t * Math.PI * 2.35) * Math.exp(-t * 4.4);
        const kick = gate._hitAnim * gate._hitAnim;
        scaleX += (kick * 0.085 + elastic * 0.065) * amp;
        scaleY += (-kick * 0.065 - elastic * 0.055) * amp;
        scaleZ += kick * 0.09 * amp;
        zOffset -= kick * 0.36 * amp;
        rotX -= kick * 0.095 * amp;
      }

      if (gate._flipAnim > 0) {
        gate._flipAnim = Math.max(0, gate._flipAnim - stepDt * 2.35);
        const t = 1 - gate._flipAnim; // 0..1
        // High-energy elastic pop overshoot: surges ~1.34x with lively hop & double rebound
        const pop = Math.sin(t * Math.PI * 2.0) * Math.exp(-t * 3.1) * 0.42;
        const hop = Math.sin(Math.min(1, t * 2.2) * Math.PI) * 0.28 * gate._flipAnim;
        scaleX += pop;
        scaleY += pop * 1.12;
        scaleZ += pop * 0.55;
        yOffset += hop;
      }

      // Dedicated expanding 3D flip shockwave ring (sleek, glare-controlled!)
      if (gate._flipWaveAnim > 0) {
        gate._flipWaveAnim = Math.max(0, gate._flipWaveAnim - stepDt * 2.65);
        const wt = 1 - gate._flipWaveAnim; // 0..1
        const ringScale = 0.65 + wt * 3.1;
        gate._parts.shockRing.visible = true;
        gate._parts.shockRing.scale.set(ringScale, ringScale * 0.85, 1);
        gate._shockRingMat.opacity = Math.pow(1 - wt, 1.6) * 0.52;
        if (gate._flipWaveAnim <= 0.001) {
          gate._parts.shockRing.visible = false;
          gate._shockRingMat.opacity = 0;
        }
      }

      // Controlled recessed trim flicker (zero glare whiteout; material-only, zero canvas redraw!)
      const nearFlip = gate.type === 'add' && !gate.isPositive && gate.shootable && gate.value >= -4;
      const flickerFreq = nearFlip ? 42.0 : 28.0;
      const rawFlicker =
        Math.sin(elapsed * flickerFreq + gate.id * 2.7) * 0.55 +
        Math.cos(elapsed * (flickerFreq * 0.61) + gate.id * 1.3) * 0.45;
      const microSurge = rawFlicker > 0.78 ? 0.1 : 0;
      const neonFlicker = (0.92 + rawFlicker * 0.09 + microSurge) * driveBoost;

      if (gate._theme === 'meme') {
        const pulse = 1 + Math.sin(elapsed * 5.2 + gate.id) * 0.025;
        scaleX *= pulse;
        scaleY *= pulse;

        const cycle = (elapsed * 1.45 + gate.id * 0.7) % 3;
        if (cycle < 1) {
          _colWork.copy(_colGold).lerp(_colMagenta, cycle);
        } else if (cycle < 2) {
          _colWork.copy(_colMagenta).lerp(_colCyan, cycle - 1);
        } else {
          _colWork.copy(_colCyan).lerp(_colGold, cycle - 2);
        }
        gate._accentMat.color.copy(_colWork);
        gate._accentMat.emissive.copy(_colWork);
        gate._neonEdgeMat.color.copy(_colWork);
        gate._neonEdgeMat.emissive.copy(_colWork);
        gate._groundGlowMat.color.copy(_colWork);
        gate._backGlassMat.color.copy(_colWork);
      }

      // Grounded impact / flip highlight & controlled recessed trim emissive (zero whiteout!)
      const hitFlash = gate._hitAnim * 0.45;
      const flipFlash = Math.pow(gate._flipAnim, 0.85) * 0.85;
      const flash = Math.max(hitFlash, flipFlash);

      const baseAccent = (gate._theme === 'meme' ? 1.12 : 0.95) * neonFlicker;
      const baseEdge = (gate._theme === 'meme' ? 1.2 : 1.05) * neonFlicker;
      gate._accentMat.emissiveIntensity = baseAccent + flash * 0.85;
      gate._neonEdgeMat.emissiveIntensity = baseEdge + flash * 0.95;
      gate._neonEdgeMat.opacity = clamp(0.88 + rawFlicker * 0.06 + flash * 0.1, 0.75, 1);

      if (gate._theme !== 'meme') {
        gate._neonEdgeMat.color
          .setHex(gate.colorHex)
          .lerp(_colWhite, clamp(0.1 + microSurge * 0.4 + flash * 0.25, 0, 0.45));
      }

      const baseGroundOp = gate._theme === 'meme' ? GROUND_MEME_OPACITY : GROUND_BASE_OPACITY;
      if (flash > 0.01) {
        gate._backGlassMat.color.setHex(gate.colorHex).lerp(_colWhite, clamp(flash * 0.34, 0, 0.38));
        gate._backGlassMat.opacity = GLASS_BASE_OPACITY + clamp(flash * 0.14, 0, 0.16);
        gate._groundGlowMat.opacity = baseGroundOp * clamp(neonFlicker, 0.85, 1.15) + clamp(flash * 0.16, 0, 0.18);

        const faceAlpha = Math.max(gate._hitAnim * 0.16, Math.pow(gate._flipAnim, 1.4) * 0.46);
        if (faceAlpha > 0.02) {
          gate._parts.flashPlane.visible = true;
          gate._flashMat.color.setHex(gate._flipAnim > 0.05 ? 0x6cd8ff : 0xcce8ff);
          gate._flashMat.opacity = clamp(faceAlpha, 0, 0.46);
        } else {
          gate._parts.flashPlane.visible = false;
        }
      } else {
        if (gate._theme !== 'meme') {
          gate._backGlassMat.color.setHex(gate.colorHex);
          gate._backGlassMat.opacity = GLASS_BASE_OPACITY;
        }
        gate._groundGlowMat.opacity = baseGroundOp * clamp(neonFlicker, 0.85, 1.12);
        gate._parts.flashPlane.visible = false;
      }

      gate.group.position.set(gate.x, yOffset, gate.z + zOffset);
      gate.group.rotation.x = rotX;
      gate.group.scale.set(scaleX, scaleY, scaleZ);
    }

    // 2) Finish brief exit animations for triggered gates & vanished siblings
    for (let i = animatingGates.length - 1; i >= 0; i--) {
      const gate = animatingGates[i];
      gate._animTime += stepDt;
      gate.z += speed * stepDt * 0.35;
      gate.group.rotation.x = 0;
      gate._parts.shockRing.visible = false;

      if (gate._animState === 'triggered') {
        const dur = 0.2;
        const t = clamp(gate._animTime / dur, 0, 1);
        const s = 1 + t * 0.36;
        const alpha = 1 - t;
        gate.group.position.set(gate.x, t * 0.35, gate.z);
        gate.group.scale.set(s, s, 1);
        gate._labelMat.opacity = alpha;
        gate._accentMat.opacity = alpha;
        gate._neonEdgeMat.opacity = alpha;
        gate._backGlassMat.opacity = GLASS_BASE_OPACITY * alpha;
        gate._groundGlowMat.opacity = GROUND_BASE_OPACITY * alpha;
        gate._parts.flashPlane.visible = t < 0.55;
        gate._flashMat.opacity = Math.max(0, 0.26 * (1 - t / 0.55));
        if (t >= 1) {
          animatingGates.splice(i, 1);
          recycleGate(gate);
        }
      } else {
        // Sibling gate vanishes cleanly with downward collapse + fade
        const dur = 0.16;
        const t = clamp(gate._animTime / dur, 0, 1);
        const alpha = 1 - t;
        gate.group.position.set(gate.x, 0, gate.z);
        gate.group.scale.set(1 - t * 0.18, Math.max(0.04, 1 - t * 0.92), 1);
        gate._labelMat.opacity = alpha;
        gate._accentMat.opacity = alpha;
        gate._neonEdgeMat.opacity = alpha;
        gate._backGlassMat.opacity = GLASS_BASE_OPACITY * alpha;
        gate._groundGlowMat.opacity = GROUND_BASE_OPACITY * alpha;
        gate._parts.flashPlane.visible = false;
        if (t >= 1) {
          animatingGates.splice(i, 1);
          recycleGate(gate);
        }
      }
    }
  }

  function getActive() {
    return activeGates;
  }

  function reset() {
    triggeredPairIds.clear();
    for (let i = activeGates.length - 1; i >= 0; i--) {
      recycleGate(activeGates[i]);
    }
    activeGates.length = 0;

    for (let i = animatingGates.length - 1; i >= 0; i--) {
      recycleGate(animatingGates[i]);
    }
    animatingGates.length = 0;

    nextPairId = 1;
    elapsed = 0;
  }

  function dispose() {
    reset();
    for (let i = 0; i < pool.length; i++) {
      const gate = pool[i];
      if (scene) scene.remove(gate.group);
      gate._texture.dispose();
      gate._accentMat.dispose();
      gate._neonEdgeMat.dispose();
      gate._backGlassMat.dispose();
      gate._labelMat.dispose();
      gate._flashMat.dispose();
      gate._shockRingMat.dispose();
      gate._groundGlowMat.dispose();
    }
    pool.length = 0;

    stanchionGeo.dispose();
    girderGeo.dispose();
    topTrimGeo.dispose();
    bottomTrimGeo.dispose();
    sideTrimGeo.dispose();
    emitterLensGeo.dispose();
    planeGeo.dispose();
    shockRingGeo.dispose();
    if (softPoolTex) softPoolTex.dispose();

    frameSteelMat.dispose();
    frameGoldMat.dispose();
  }

  return {
    spawnGate,
    spawnGatePair,
    update,
    getActive,
    hitGate,
    triggerGate,
    reset,
    dispose,
  };
}
