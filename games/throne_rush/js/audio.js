/**
 * Throne Rush («Война за трон») — 100% Procedural Web Audio API Sound Engine
 * Zero external audio files — works instantly offline & inside Telegram WebView.
 *
 * Strictly autoplay-safe: AudioContext is ONLY created/resumed on a real user gesture
 * (pointerdown / touchstart / keydown -> 0 browser warnings on ?demo=1 / ?adbot=1).
 *
 * Exports:
 *   createAudio({ state, events }) -> {
 *     toggleMute, setMuted, isMuted, unlock, update(dt), play, dispose
 *   }
 */

const MASTER_GAIN_LEVEL = 0.9;
const SFX_BUS_GAIN = 0.88;
const DRUM_GAIN_BASE = 0.22;
const DRUM_GAIN_HEAVY = 0.26;
const DRUM_GAIN_BOSS = 0.29;
const DRUM_GAIN_DUCKED = 0.045;
const DRUM_FILTER_OPEN = 11000;
const DRUM_FILTER_DUCKED = 480;

const MAX_ACTIVE_VOICES = 36;
const MIN_ARROW_INTERVAL_SEC = 0.055; // Strict >= 55ms arrow throttle
const COIN_STREAK_RESET_SEC = 0.45; // Reset ASMR coin chime climb after 0.45s silence

// Golden crystalline D-major pentatonic / Lydian ladder for ASMR coin vacuum pickups
const COIN_CHIME_FREQS = [
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  880.0, // A5
  987.77, // B5
  1174.66, // D6
  1318.51, // E6
  1479.98, // F#6
  1760.0, // A6
  1975.53, // B6
  2349.32, // D7
  2637.02, // E7
];

// 16-step medieval siege drum patterns (0 = rest, 1 = deep taiko/war drum, 2 = mid tom, 3 = wood rim/shaker)
const DRUM_PATTERN_BASE = [
  1, 0, 3, 0, 2, 0, 1, 3,
  1, 0, 3, 2, 0, 3, 2, 0,
];

const DRUM_PATTERN_HEAVY = [
  1, 0, 2, 3, 1, 3, 2, 2,
  1, 3, 2, 0, 1, 2, 2, 3,
];

const DRUM_PATTERN_BOSS = [
  1, 3, 1, 2, 1, 3, 2, 1,
  1, 2, 1, 3, 1, 2, 2, 2,
];

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function clampFreq(f) {
  return clamp(Number.isFinite(f) ? f : 440, 24, 20000);
}

function jitter(amount = 0.05) {
  return 1 + (Math.random() * 2 - 1) * amount;
}

export function createAudio({ state = null, events = null } = {}) {
  let ctx = null;
  let masterGain = null;
  let masterHighPass = null;
  let masterCompressor = null;
  let masterLimiter = null;
  let sfxGain = null;
  let drumGain = null;
  let drumFilter = null;

  let whiteNoiseBuffer = null;
  let pinkNoiseBuffer = null;

  let muted = Boolean(state && state.muted);
  let unlocked = false;
  let silentBufferSent = false;
  let suspendedByVisibility = false;
  let ctxStateHandler = null;
  let gestureListenersBound = false;
  let disposed = false;

  // Rhythm loop state driven cleanly by update(dt)
  let drumStepTimer = 0;
  let drumStepIdx = 0;
  let drumDuckUntil = 0;
  let currentDrumGainTarget = -1;
  let currentDrumFilterTarget = -1;

  // Rate limiting & streak trackers
  const lastPlayed = Object.create(null);
  let activeVoices = 0;
  let coinStreak = 0;
  let lastCoinAt = -10;
  let padTickStreak = 0;
  let lastPadTickAt = -10;

  const unsubscribers = [];

  function getAudioContextCtor() {
    if (typeof window === 'undefined') return null;
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function hasUserActivationIfBrowser() {
    if (typeof navigator !== 'undefined' && navigator && navigator.userActivation) {
      return Boolean(navigator.userActivation.hasBeenActive || navigator.userActivation.isActive);
    }
    return true;
  }

  function nowSec() {
    if (ctx && Number.isFinite(ctx.currentTime)) return ctx.currentTime;
    return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  }

  function createNoiseBuffers(audioCtx) {
    const sampleRate = audioCtx.sampleRate || 44100;
    const length = Math.floor(sampleRate * 2.0);

    const white = audioCtx.createBuffer(1, length, sampleRate);
    const wData = white.getChannelData(0);
    for (let i = 0; i < length; i++) {
      wData[i] = Math.random() * 2 - 1;
    }

    const pink = audioCtx.createBuffer(1, length, sampleRate);
    const pData = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const wn = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + wn * 0.0555179;
      b1 = 0.99332 * b1 + wn * 0.0750759;
      b2 = 0.969 * b2 + wn * 0.153852;
      b3 = 0.8665 * b3 + wn * 0.3104856;
      b4 = 0.55 * b4 + wn * 0.5329522;
      b5 = -0.7616 * b5 - wn * 0.016898;
      const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + wn * 0.5362) * 0.13;
      b6 = wn * 0.115926;
      pData[i] = clamp(sample, -1, 1);
    }

    whiteNoiseBuffer = white;
    pinkNoiseBuffer = pink;
  }

  function ensureContext() {
    if (disposed) return null;
    if (ctx) return ctx;

    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;

    try {
      ctx = new Ctor({ latencyHint: 'interactive' });
    } catch {
      try {
        ctx = new Ctor();
      } catch {
        return null;
      }
    }

    // Speaker-safe mastering chain: 32Hz highpass -> glue compressor -> brickwall limiter -> masterGain
    masterHighPass = ctx.createBiquadFilter();
    masterHighPass.type = 'highpass';
    masterHighPass.frequency.value = 32;
    masterHighPass.Q.value = 0.707;

    masterCompressor = ctx.createDynamicsCompressor();
    masterCompressor.threshold.value = -12;
    masterCompressor.knee.value = 12;
    masterCompressor.ratio.value = 8;
    masterCompressor.attack.value = 0.003;
    masterCompressor.release.value = 0.14;

    masterLimiter = ctx.createDynamicsCompressor();
    masterLimiter.threshold.value = -1.8;
    masterLimiter.knee.value = 2;
    masterLimiter.ratio.value = 20;
    masterLimiter.attack.value = 0.001;
    masterLimiter.release.value = 0.055;

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : MASTER_GAIN_LEVEL;

    sfxGain = ctx.createGain();
    sfxGain.gain.value = SFX_BUS_GAIN;

    drumFilter = ctx.createBiquadFilter();
    drumFilter.type = 'lowpass';
    drumFilter.frequency.value = DRUM_FILTER_OPEN;
    drumFilter.Q.value = 0.75;

    drumGain = ctx.createGain();
    drumGain.gain.value = 0;

    sfxGain.connect(masterHighPass);
    drumFilter.connect(drumGain);
    drumGain.connect(masterHighPass);

    masterHighPass.connect(masterCompressor);
    masterCompressor.connect(masterLimiter);
    masterLimiter.connect(masterGain);
    masterGain.connect(ctx.destination);

    createNoiseBuffers(ctx);

    if (typeof ctx.addEventListener === 'function') {
      ctxStateHandler = () => {
        if (!disposed && ctx && ctx.state === 'running') {
          markUnlocked(ctx);
        }
      };
      ctx.addEventListener('statechange', ctxStateHandler);
    }

    return ctx;
  }

  function canTrigger(bucket, minIntervalSec) {
    const t = nowSec();
    const prev = lastPlayed[bucket];
    if (prev !== undefined && t - prev < minIntervalSec) {
      return false;
    }
    lastPlayed[bucket] = t;
    return true;
  }

  function trackVoice(node, bus = 'sfx') {
    if (bus === 'sfx') {
      activeVoices++;
      node.onended = () => {
        activeVoices = Math.max(0, activeVoices - 1);
      };
    }
  }

  function duckDrums(durationSec = 0.65) {
    const t = nowSec();
    drumDuckUntil = Math.max(drumDuckUntil, t + durationSec);
    if (ctx && drumGain && drumFilter) {
      drumGain.gain.setTargetAtTime(DRUM_GAIN_DUCKED, t, 0.04);
      drumFilter.frequency.setTargetAtTime(650, t, 0.05);
      currentDrumGainTarget = -1;
      currentDrumFilterTarget = -1;
    }
  }

  // ---- Low-level synth primitives ----

  function playTone({
    type = 'sine',
    startFreq = 440,
    endFreq = null,
    midFreq = null,
    midAt = 0.4,
    startTime = null,
    attack = 0.004,
    duration = 0.1,
    gain = 0.2,
    detune = 0,
    filterType = null,
    filterFreq = 4000,
    filterEndFreq = null,
    filterQ = 1,
    bus = 'sfx',
  }) {
    if (!ctx || disposed) return;
    if (bus === 'sfx' && activeVoices >= MAX_ACTIVE_VOICES) return;

    const t0 = Math.max(ctx.currentTime, startTime ?? ctx.currentTime);
    const dur = Math.max(0.015, duration);
    const att = clamp(attack, 0.001, dur * 0.6);
    const tEnd = t0 + dur;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(clampFreq(startFreq), t0);
    if (detune) osc.detune.setValueAtTime(detune, t0);

    if (midFreq !== null) {
      const tMid = t0 + dur * clamp(midAt, 0.05, 0.85);
      osc.frequency.exponentialRampToValueAtTime(clampFreq(midFreq), tMid);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(clampFreq(endFreq), tEnd);
      }
    } else if (endFreq !== null && endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(clampFreq(endFreq), tEnd);
    }

    const amp = ctx.createGain();
    const peak = Math.max(0.0005, gain);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(peak, t0 + att);
    amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    const target = bus === 'drum' ? drumFilter : sfxGain;

    if (filterType) {
      const filt = ctx.createBiquadFilter();
      filt.type = filterType;
      filt.frequency.setValueAtTime(clampFreq(filterFreq), t0);
      filt.Q.setValueAtTime(clamp(filterQ, 0.1, 20), t0);
      if (filterEndFreq !== null && filterEndFreq !== filterFreq) {
        filt.frequency.exponentialRampToValueAtTime(clampFreq(filterEndFreq), tEnd);
      }
      osc.connect(filt);
      filt.connect(amp);
    } else {
      osc.connect(amp);
    }

    amp.connect(target);
    trackVoice(osc, bus);
    osc.start(t0);
    osc.stop(tEnd + 0.015);
  }

  function playNoise({
    color = 'white',
    startTime = null,
    attack = 0.002,
    duration = 0.08,
    gain = 0.2,
    filterType = 'bandpass',
    filterFreq = 1800,
    filterEndFreq = null,
    filterQ = 1.0,
    bus = 'sfx',
  }) {
    if (!ctx || disposed) return;
    if (bus === 'sfx' && activeVoices >= MAX_ACTIVE_VOICES) return;
    const buffer = color === 'pink' ? pinkNoiseBuffer : whiteNoiseBuffer;
    if (!buffer) return;

    const t0 = Math.max(ctx.currentTime, startTime ?? ctx.currentTime);
    const dur = Math.max(0.012, duration);
    const att = clamp(attack, 0.001, dur * 0.6);
    const tEnd = t0 + dur;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const maxOffset = Math.max(0, buffer.duration - dur - 0.05);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

    const amp = ctx.createGain();
    const peak = Math.max(0.0005, gain);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(peak, t0 + att);
    amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    const target = bus === 'drum' ? drumFilter : sfxGain;

    if (filterType) {
      const filt = ctx.createBiquadFilter();
      filt.type = filterType;
      filt.frequency.setValueAtTime(clampFreq(filterFreq), t0);
      filt.Q.setValueAtTime(clamp(filterQ, 0.1, 20), t0);
      if (filterEndFreq !== null && filterEndFreq !== filterFreq) {
        filt.frequency.exponentialRampToValueAtTime(clampFreq(filterEndFreq), tEnd);
      }
      src.connect(filt);
      filt.connect(amp);
    } else {
      src.connect(amp);
    }

    amp.connect(target);
    trackVoice(src, bus);
    src.start(t0, offset, dur + 0.02);
  }

  // ---- Medieval Siege SFX Synthesizers ----

  function synthCoinCollect() {
    if (!canTrigger('coin:collect', 0.036)) return false;

    const t = ctx.currentTime;
    if (t - lastCoinAt > COIN_STREAK_RESET_SEC) {
      coinStreak = 0;
    } else {
      coinStreak = Math.min(COIN_CHIME_FREQS.length - 1, coinStreak + 1);
    }
    lastCoinAt = t;

    const freq = COIN_CHIME_FREQS[coinStreak];

    // Pure golden coin bell ping + slightly detuned metallic 2nd partial
    playTone({
      type: 'sine',
      startFreq: freq,
      endFreq: freq * 1.006,
      startTime: t,
      attack: 0.002,
      duration: 0.115,
      gain: 0.21,
    });
    playTone({
      type: 'triangle',
      startFreq: freq * 2.015,
      startTime: t,
      attack: 0.002,
      duration: 0.072,
      gain: 0.085,
    });
    // Tiny metallic edge clink
    playNoise({
      color: 'white',
      startTime: t,
      attack: 0.001,
      duration: 0.012,
      gain: 0.055,
      filterType: 'bandpass',
      filterFreq: 5200,
      filterQ: 2.8,
    });
    return true;
  }

  function synthPadCoinIn(opts = {}) {
    if (!canTrigger('pad:coin_in', 0.044)) return false;

    const t = ctx.currentTime;
    let progress = 0;
    const cost = Number(opts?.cost ?? opts?.totalCost ?? 0);
    const remaining = Number(opts?.remaining ?? opts?.coinsLeft ?? NaN);
    if (cost > 0 && Number.isFinite(remaining)) {
      progress = clamp(1 - remaining / cost, 0, 1);
    } else if (typeof opts?.progress === 'number' && Number.isFinite(opts.progress)) {
      progress = clamp(opts.progress, 0, 1);
    } else {
      if (t - lastPadTickAt > 0.38) {
        padTickStreak = 0;
      } else {
        padTickStreak = Math.min(20, padTickStreak + 1);
      }
      progress = padTickStreak / 20;
    }
    lastPadTickAt = t;

    const pitchScale = 1 + progress * 0.48;

    // Crisp wooden-stone knock
    playTone({
      type: 'triangle',
      startFreq: 310 * pitchScale,
      endFreq: 145 * pitchScale,
      startTime: t,
      attack: 0.002,
      duration: 0.032,
      gain: 0.19,
      filterType: 'bandpass',
      filterFreq: 720 * pitchScale,
      filterQ: 1.8,
    });
    // Delicate golden coin drop tick
    playTone({
      type: 'sine',
      startFreq: 1174.66 * pitchScale,
      startTime: t + 0.004,
      attack: 0.0015,
      duration: 0.044,
      gain: 0.13,
    });
    return true;
  }

  function synthPadBuilt(isUpgrade = false) {
    const bucket = isUpgrade ? 'pad:upgraded' : 'pad:built';
    if (!canTrigger(bucket, 0.12)) return false;

    const t = ctx.currentTime;
    duckDrums(0.55);

    // 1. Juicy stone/wood construction "THOOM!" + elastic pop
    playTone({
      type: 'sine',
      startFreq: 158,
      endFreq: 42,
      startTime: t,
      attack: 0.003,
      duration: 0.19,
      gain: 0.44,
    });
    playTone({
      type: 'triangle',
      startFreq: 185,
      endFreq: 430,
      startTime: t + 0.01,
      attack: 0.004,
      duration: 0.068,
      gain: 0.17,
    });
    playNoise({
      color: 'pink',
      startTime: t,
      attack: 0.002,
      duration: 0.08,
      gain: 0.24,
      filterType: 'bandpass',
      filterFreq: 760,
      filterEndFreq: 340,
      filterQ: 1.2,
    });

    // 2. Triumphant medieval D-major brass/harp chord strum
    const chord = isUpgrade
      ? [293.66, 440.0, 587.33, 739.99, 880.0, 1174.66]
      : [293.66, 440.0, 587.33, 739.99, 880.0];

    chord.forEach((f, idx) => {
      const st = t + 0.032 + idx * 0.024;
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: st,
        attack: 0.005,
        duration: 0.38,
        gain: 0.165,
      });
      playTone({
        type: 'sawtooth',
        startFreq: f,
        startTime: st,
        attack: 0.008,
        duration: 0.28,
        gain: 0.068,
        filterType: 'lowpass',
        filterFreq: 2600,
        filterEndFreq: 1100,
      });
    });

    if (isUpgrade) {
      // Extra shimmering golden sparkle on upgrades
      [1479.98, 1760.0, 2349.32].forEach((f, i) => {
        playTone({
          type: 'sine',
          startFreq: f,
          startTime: t + 0.14 + i * 0.04,
          attack: 0.003,
          duration: 0.24,
          gain: 0.08,
        });
      });
    }
    return true;
  }

  function synthArrowFire() {
    // Strictly throttled >= 55ms so 18-27 archers sound crisp and clean
    if (!canTrigger('arrow:fire', MIN_ARROW_INTERVAL_SEC)) return false;

    const t = ctx.currentTime;
    const p = jitter(0.09);

    // Taut bowstring pluck
    playTone({
      type: 'triangle',
      startFreq: 350 * p,
      endFreq: 165 * p,
      startTime: t,
      attack: 0.0015,
      duration: 0.03,
      gain: 0.095,
    });
    // Feathered air whisper
    playNoise({
      color: 'white',
      startTime: t,
      attack: 0.002,
      duration: 0.044,
      gain: 0.115,
      filterType: 'bandpass',
      filterFreq: 2950 * p,
      filterEndFreq: 1250 * p,
      filterQ: 1.7,
    });
    return true;
  }

  function synthCatapultBoom() {
    if (!canTrigger('catapult:boom', 0.09)) return false;

    const t = ctx.currentTime;
    // Deep sub-bass crater boom
    playTone({
      type: 'sine',
      startFreq: 128,
      endFreq: 27,
      startTime: t,
      attack: 0.003,
      duration: 0.44,
      gain: 0.54,
    });
    playTone({
      type: 'triangle',
      startFreq: 210,
      endFreq: 48,
      startTime: t,
      attack: 0.002,
      duration: 0.16,
      gain: 0.26,
    });
    // Fiery boulder shatter roar
    playNoise({
      color: 'pink',
      startTime: t,
      attack: 0.003,
      duration: 0.46,
      gain: 0.4,
      filterType: 'lowpass',
      filterFreq: 2300,
      filterEndFreq: 160,
      filterQ: 1.1,
    });
    // Crisp stone/ember crackle
    playNoise({
      color: 'white',
      startTime: t + 0.01,
      attack: 0.002,
      duration: 0.14,
      gain: 0.19,
      filterType: 'bandpass',
      filterFreq: 2100,
      filterEndFreq: 680,
      filterQ: 1.2,
    });
    return true;
  }

  function synthKingWhirlwind() {
    if (!canTrigger('king:whirlwind', 0.16)) return false;

    const t = ctx.currentTime;
    // Royal spin impulse
    playTone({
      type: 'sine',
      startFreq: 165,
      endFreq: 52,
      startTime: t,
      attack: 0.004,
      duration: 0.15,
      gain: 0.28,
    });

    // Dual 360-degree steel blade cyclones
    [0, 0.13].forEach((offset, idx) => {
      const st = t + offset;
      playNoise({
        color: 'white',
        startTime: st,
        attack: 0.018,
        duration: 0.17,
        gain: idx === 0 ? 0.24 : 0.19,
        filterType: 'bandpass',
        filterFreq: 620,
        filterEndFreq: 2900,
        filterQ: 2.5,
      });
      playNoise({
        color: 'pink',
        startTime: st + 0.03,
        attack: 0.015,
        duration: 0.18,
        gain: 0.18,
        filterType: 'bandpass',
        filterFreq: 2200,
        filterEndFreq: 540,
        filterQ: 1.8,
      });
      // Razor steel shimmer harmonics
      playTone({
        type: 'sine',
        startFreq: idx === 0 ? 1560 : 1780,
        endFreq: idx === 0 ? 940 : 1120,
        startTime: st + 0.01,
        attack: 0.005,
        duration: 0.13,
        gain: 0.11,
      });
      playTone({
        type: 'triangle',
        startFreq: idx === 0 ? 2340 : 2620,
        endFreq: 1480,
        startTime: st + 0.015,
        attack: 0.004,
        duration: 0.1,
        gain: 0.065,
      });
    });
    return true;
  }

  function synthKingCleave() {
    if (!canTrigger('king:cleave', 0.085)) return false;

    const t = ctx.currentTime;
    const p = jitter(0.08);
    playNoise({
      color: 'white',
      startTime: t,
      attack: 0.003,
      duration: 0.07,
      gain: 0.15,
      filterType: 'bandpass',
      filterFreq: 2500 * p,
      filterEndFreq: 820 * p,
      filterQ: 2.0,
    });
    playTone({
      type: 'triangle',
      startFreq: 1480 * p,
      endFreq: 880 * p,
      startTime: t,
      attack: 0.002,
      duration: 0.055,
      gain: 0.075,
    });
    return true;
  }

  function synthBossSpawn() {
    if (!canTrigger('boss:spawn', 0.25)) return false;

    const t = ctx.currentTime;
    duckDrums(1.3);

    // Ominous war-drum thunder strike
    playTone({
      type: 'sine',
      startFreq: 112,
      endFreq: 34,
      startTime: t,
      attack: 0.005,
      duration: 0.42,
      gain: 0.46,
    });

    // Deep resonant medieval brass war-horn (D2 + A2 + D3 detuned brass choir)
    const hornVoices = [
      { f: 73.42, end: 71.5, g: 0.28, detune: -6 }, // D2
      { f: 73.42, end: 71.8, g: 0.24, detune: 7 },
      { f: 110.0, end: 108.0, g: 0.16, detune: 4 }, // A2 open fifth
      { f: 146.83, end: 144.0, g: 0.14, detune: -5 }, // D3 brass edge
    ];

    hornVoices.forEach((v) => {
      playTone({
        type: 'sawtooth',
        startFreq: v.f * 0.94,
        midFreq: v.f,
        midAt: 0.14,
        endFreq: v.end,
        startTime: t + 0.04,
        attack: 0.12,
        duration: 1.32,
        gain: v.g,
        detune: v.detune,
        filterType: 'lowpass',
        filterFreq: 310,
        filterEndFreq: 860,
        filterQ: 1.8,
      });
    });

    // Breathy brass air resonance
    playNoise({
      color: 'pink',
      startTime: t + 0.06,
      attack: 0.14,
      duration: 1.15,
      gain: 0.11,
      filterType: 'bandpass',
      filterFreq: 520,
      filterEndFreq: 680,
      filterQ: 2.2,
    });
    return true;
  }

  function synthBossHit() {
    if (!canTrigger('boss:hit', 0.085)) return false;

    const t = ctx.currentTime;
    const p = jitter(0.08);
    playTone({
      type: 'sine',
      startFreq: 130 * p,
      endFreq: 54 * p,
      startTime: t,
      attack: 0.002,
      duration: 0.055,
      gain: 0.14,
    });
    playTone({
      type: 'triangle',
      startFreq: 520 * p,
      endFreq: 310 * p,
      startTime: t,
      attack: 0.001,
      duration: 0.042,
      gain: 0.08,
      filterType: 'bandpass',
      filterFreq: 820,
      filterQ: 3.0,
    });
    return true;
  }

  function synthBossKill() {
    if (!canTrigger('boss:kill', 0.2)) return false;

    const t = ctx.currentTime;
    duckDrums(1.25);

    // Colossal boss shatter + secondary burst
    playTone({
      type: 'sine',
      startFreq: 120,
      endFreq: 25,
      startTime: t,
      attack: 0.004,
      duration: 0.78,
      gain: 0.54,
    });
    playNoise({
      color: 'pink',
      startTime: t,
      attack: 0.004,
      duration: 0.75,
      gain: 0.38,
      filterType: 'lowpass',
      filterFreq: 2400,
      filterEndFreq: 150,
    });
    playTone({
      type: 'sine',
      startFreq: 145,
      endFreq: 32,
      startTime: t + 0.14,
      attack: 0.003,
      duration: 0.38,
      gain: 0.38,
    });

    // Triumphant royal D-major fanfare burst as coins fountain out!
    [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: t + 0.18 + i * 0.045,
        attack: 0.008,
        duration: 0.52,
        gain: 0.16,
      });
    });
    return true;
  }

  function synthEnemyKill() {
    if (!canTrigger('enemy:kill', 0.055)) return false;

    const t = ctx.currentTime;
    const p = jitter(0.11);
    playTone({
      type: 'sine',
      startFreq: 260 * p,
      midFreq: 490 * p,
      midAt: 0.35,
      endFreq: 145 * p,
      startTime: t,
      attack: 0.002,
      duration: 0.048,
      gain: 0.115,
    });
    playNoise({
      color: 'pink',
      startTime: t,
      attack: 0.002,
      duration: 0.04,
      gain: 0.085,
      filterType: 'bandpass',
      filterFreq: 1250 * p,
      filterEndFreq: 460,
      filterQ: 1.4,
    });
    return true;
  }

  function synthKeepHit() {
    if (!canTrigger('keep:hit', 0.14)) return false;

    const t = ctx.currentTime;
    // Heavy fortress timber/stone gate impact
    playTone({
      type: 'sine',
      startFreq: 125,
      endFreq: 38,
      startTime: t,
      attack: 0.003,
      duration: 0.18,
      gain: 0.36,
    });
    playNoise({
      color: 'pink',
      startTime: t,
      attack: 0.002,
      duration: 0.12,
      gain: 0.22,
      filterType: 'lowpass',
      filterFreq: 760,
      filterEndFreq: 220,
    });
    // Subtle dark bronze warning tone
    playTone({
      type: 'triangle',
      startFreq: 220,
      endFreq: 196,
      startTime: t + 0.015,
      attack: 0.004,
      duration: 0.16,
      gain: 0.12,
    });
    return true;
  }

  function synthKingHit() {
    if (!canTrigger('king:hit', 0.12)) return false;

    const t = ctx.currentTime;
    playTone({
      type: 'sine',
      startFreq: 155,
      endFreq: 52,
      startTime: t,
      attack: 0.002,
      duration: 0.09,
      gain: 0.24,
    });
    playTone({
      type: 'square',
      startFreq: 680,
      endFreq: 380,
      startTime: t,
      attack: 0.002,
      duration: 0.055,
      gain: 0.075,
      filterType: 'bandpass',
      filterFreq: 1050,
      filterQ: 2.5,
    });
    return true;
  }

  function synthWaveStart() {
    if (!canTrigger('wave:start', 0.25)) return false;

    const t = ctx.currentTime;
    duckDrums(0.7);

    // Double battle-drum roll
    playTone({
      type: 'sine',
      startFreq: 118,
      endFreq: 42,
      startTime: t,
      attack: 0.003,
      duration: 0.14,
      gain: 0.34,
    });
    playTone({
      type: 'sine',
      startFreq: 124,
      endFreq: 40,
      startTime: t + 0.12,
      attack: 0.003,
      duration: 0.18,
      gain: 0.38,
    });

    // Crisp medieval call-to-arms brass horn (A4 -> D5 -> F#5 -> A5)
    const call = [
      { f: 440.0, at: 0.04, dur: 0.13 },
      { f: 587.33, at: 0.16, dur: 0.13 },
      { f: 739.99, at: 0.28, dur: 0.13 },
      { f: 880.0, at: 0.4, dur: 0.34 },
    ];
    call.forEach((n) => {
      playTone({
        type: 'sawtooth',
        startFreq: n.f,
        startTime: t + n.at,
        attack: 0.012,
        duration: n.dur,
        gain: 0.13,
        filterType: 'lowpass',
        filterFreq: 2400,
        filterEndFreq: 1100,
      });
      playTone({
        type: 'triangle',
        startFreq: n.f,
        startTime: t + n.at,
        attack: 0.008,
        duration: n.dur,
        gain: 0.12,
      });
    });
    return true;
  }

  function synthWaveClear() {
    if (!canTrigger('wave:clear', 0.25)) return false;

    const t = ctx.currentTime;
    duckDrums(0.8);

    const notes = [587.33, 659.25, 739.99, 880.0, 1174.66];
    notes.forEach((f, i) => {
      const isLast = i === notes.length - 1;
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: t + i * 0.065,
        attack: 0.006,
        duration: isLast ? 0.46 : 0.15,
        gain: isLast ? 0.2 : 0.15,
      });
      playTone({
        type: 'sine',
        startFreq: f * 2,
        startTime: t + i * 0.065,
        attack: 0.004,
        duration: isLast ? 0.32 : 0.09,
        gain: 0.055,
      });
    });
    return true;
  }

  function synthVictory() {
    if (!canTrigger('game:victory', 0.3)) return false;

    const t = ctx.currentTime;
    duckDrums(1.8);

    // Grand Royal D-Major Victory Fanfare
    const melody = [
      { f: 587.33, at: 0.0, dur: 0.14, g: 0.19 }, // D5
      { f: 739.99, at: 0.12, dur: 0.14, g: 0.19 }, // F#5
      { f: 880.0, at: 0.24, dur: 0.14, g: 0.2 }, // A5
      { f: 1174.66, at: 0.36, dur: 0.3, g: 0.23 }, // D6!
      { f: 987.77, at: 0.68, dur: 0.14, g: 0.19 }, // B5
      { f: 1108.73, at: 0.81, dur: 0.14, g: 0.2 }, // C#6
      { f: 1174.66, at: 0.94, dur: 0.74, g: 0.24 }, // D6 hold!
    ];

    melody.forEach((n) => {
      const st = t + n.at;
      playTone({
        type: 'sawtooth',
        startFreq: n.f,
        startTime: st,
        attack: 0.01,
        duration: n.dur,
        gain: n.g * 0.68,
        detune: -5,
        filterType: 'lowpass',
        filterFreq: 3400,
        filterEndFreq: 1450,
      });
      playTone({
        type: 'triangle',
        startFreq: n.f,
        startTime: st,
        attack: 0.008,
        duration: n.dur,
        gain: n.g * 0.74,
        detune: 5,
      });
    });

    // Regal final chord + war drum + golden bells
    playTone({
      type: 'sine',
      startFreq: 146.83, // D3
      startTime: t + 0.94,
      attack: 0.015,
      duration: 0.78,
      gain: 0.28,
    });
    [587.33, 739.99, 880.0].forEach((f) => {
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: t + 0.94,
        attack: 0.015,
        duration: 0.72,
        gain: 0.125,
      });
    });
    [1479.98, 1760.0, 2349.32].forEach((f, i) => {
      playTone({
        type: 'sine',
        startFreq: f,
        startTime: t + 1.04 + i * 0.06,
        attack: 0.004,
        duration: 0.36,
        gain: 0.085,
      });
    });
    return true;
  }

  function synthGameOver() {
    if (!canTrigger('game:over', 0.3)) return false;

    const t = ctx.currentTime;
    duckDrums(1.6);

    // Solemn medieval minor brass descent (D minor)
    const notes = [
      { f: 349.23, end: 349.23, at: 0.0, dur: 0.22 }, // F4
      { f: 329.63, end: 329.63, at: 0.23, dur: 0.22 }, // E4
      { f: 293.66, end: 293.66, at: 0.46, dur: 0.22 }, // D4
      { f: 277.18, end: 277.18, at: 0.69, dur: 0.22 }, // C#4
      { f: 293.66, end: 220.0, at: 0.92, dur: 0.6 }, // D4 -> A3 droop
    ];

    notes.forEach((n) => {
      const st = t + n.at;
      playTone({
        type: 'sawtooth',
        startFreq: n.f,
        endFreq: n.end,
        startTime: st,
        attack: 0.015,
        duration: n.dur,
        gain: 0.15,
        detune: -6,
        filterType: 'lowpass',
        filterFreq: 1650,
        filterEndFreq: 260,
      });
      playTone({
        type: 'triangle',
        startFreq: n.f * 0.5,
        endFreq: n.end * 0.5,
        startTime: st,
        attack: 0.015,
        duration: n.dur,
        gain: 0.15,
      });
    });

    playTone({
      type: 'sine',
      startFreq: 88,
      endFreq: 34,
      startTime: t + 0.92,
      attack: 0.01,
      duration: 0.48,
      gain: 0.3,
    });
    return true;
  }

  function synthGameStart() {
    if (!canTrigger('game:start', 0.2)) return false;

    const t = ctx.currentTime;
    playTone({
      type: 'sine',
      startFreq: 132,
      endFreq: 46,
      startTime: t,
      attack: 0.003,
      duration: 0.14,
      gain: 0.3,
    });
    [587.33, 880.0, 1174.66].forEach((f, i) => {
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: t + i * 0.055,
        attack: 0.004,
        duration: i === 2 ? 0.26 : 0.11,
        gain: 0.16,
      });
    });
    return true;
  }

  function synthUiClick() {
    if (!canTrigger('ui:click', 0.03)) return false;

    const t = ctx.currentTime;
    playTone({
      type: 'triangle',
      startFreq: 760,
      endFreq: 1140,
      startTime: t,
      attack: 0.002,
      duration: 0.03,
      gain: 0.11,
    });
    return true;
  }

  // ---- Atmospheric Medieval Battle Drum Loop (Driven cleanly by update(dt)) ----

  function playMedievalDrumStep(hitType, isBoss, wave) {
    if (!ctx || disposed) return;
    const t = ctx.currentTime + 0.01;

    if (hitType === 1) {
      // Deep medieval war-drum / taiko hit
      playTone({
        type: 'sine',
        startFreq: isBoss ? 124 : 112,
        endFreq: isBoss ? 44 : 48,
        startTime: t,
        attack: 0.003,
        duration: 0.18,
        gain: isBoss ? 0.44 : 0.36,
        bus: 'drum',
      });
      // Warm skin slap
      playNoise({
        color: 'pink',
        startTime: t,
        attack: 0.002,
        duration: 0.045,
        gain: 0.16,
        filterType: 'bandpass',
        filterFreq: 380,
        filterQ: 1.2,
        bus: 'drum',
      });
      // Subtle heroic war-horn drone pulse on downbeat during Boss or Wave 3+
      if (drumStepIdx % 16 === 0 && (isBoss || wave >= 3)) {
        playTone({
          type: 'sawtooth',
          startFreq: isBoss ? 73.42 : 146.83, // D2 / D3
          startTime: t,
          attack: 0.04,
          duration: 0.48,
          gain: isBoss ? 0.11 : 0.065,
          filterType: 'lowpass',
          filterFreq: isBoss ? 340 : 420,
          bus: 'drum',
        });
      }
    } else if (hitType === 2) {
      // Mid wooden frame-drum / marching tom
      playTone({
        type: 'triangle',
        startFreq: 175 * jitter(0.05),
        endFreq: 92,
        startTime: t,
        attack: 0.002,
        duration: 0.1,
        gain: 0.24,
        bus: 'drum',
      });
      playNoise({
        color: 'pink',
        startTime: t,
        attack: 0.002,
        duration: 0.032,
        gain: 0.11,
        filterType: 'bandpass',
        filterFreq: 680,
        filterQ: 1.6,
        bus: 'drum',
      });
    } else if (hitType === 3) {
      // Crisp medieval wooden rim / muted shaker accent
      playNoise({
        color: 'white',
        startTime: t,
        attack: 0.001,
        duration: 0.028,
        gain: 0.1,
        filterType: 'bandpass',
        filterFreq: isBoss ? 3200 : 2400,
        filterQ: 2.2,
        bus: 'drum',
      });
    }
  }

  function updateDrumBusMix() {
    if (!ctx || !drumGain || !drumFilter) return;

    const t = ctx.currentTime;
    const phase = state?.phase || 'menu';
    const wave = Math.max(1, Number(state?.wave || 1));
    const isBoss = Boolean(state?.bossActive);

    let targetGain = 0;
    let targetFreq = DRUM_FILTER_OPEN;

    if (phase === 'playing') {
      if (t < drumDuckUntil) {
        targetGain = DRUM_GAIN_DUCKED;
        targetFreq = 750;
      } else if (isBoss) {
        targetGain = DRUM_GAIN_BOSS;
        targetFreq = DRUM_FILTER_OPEN;
      } else if (wave >= 3) {
        targetGain = DRUM_GAIN_HEAVY;
        targetFreq = DRUM_FILTER_OPEN;
      } else {
        targetGain = DRUM_GAIN_BASE;
        targetFreq = DRUM_FILTER_OPEN;
      }
    } else if (phase === 'paused') {
      targetGain = 0.025;
      targetFreq = DRUM_FILTER_DUCKED;
    } else {
      targetGain = 0;
      targetFreq = DRUM_FILTER_DUCKED;
    }

    if (Math.abs(targetGain - currentDrumGainTarget) > 0.002) {
      drumGain.gain.setTargetAtTime(targetGain, t, 0.09);
      currentDrumGainTarget = targetGain;
    }
    if (Math.abs(targetFreq - currentDrumFilterTarget) > 25) {
      drumFilter.frequency.setTargetAtTime(targetFreq, t, 0.09);
      currentDrumFilterTarget = targetFreq;
    }
  }

  function update(dt = 0) {
    if (disposed || muted) return;
    if (!ctx || !unlocked || ctx.state !== 'running') return;
    if (typeof document !== 'undefined' && document.hidden) return;

    updateDrumBusMix();

    const phase = state?.phase || 'menu';
    if (phase !== 'playing') {
      drumStepTimer = 0;
      return;
    }

    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    const wave = Math.max(1, Number(state?.wave || 1));
    const isBoss = Boolean(state?.bossActive);

    // Dynamic siege tempo: 114 BPM (Wave 1-2) -> 122 BPM (Wave 3+) -> 130 BPM (Boss!)
    const bpm = isBoss ? 130 : wave >= 3 ? 122 : 114;
    const stepDuration = 60 / bpm / 4; // 16th-note pulse

    drumStepTimer += safeDt;
    if (drumStepTimer >= stepDuration) {
      drumStepTimer = drumStepTimer % stepDuration;
      const pattern = isBoss
        ? DRUM_PATTERN_BOSS
        : wave >= 3
          ? DRUM_PATTERN_HEAVY
          : DRUM_PATTERN_BASE;
      const hitType = pattern[drumStepIdx % pattern.length];
      if (hitType > 0) {
        playMedievalDrumStep(hitType, isBoss, wave);
      }
      drumStepIdx = (drumStepIdx + 1) % 16;
    }
  }

  // ---- Gesture & Visibility Lifecycle ----

  function unbindGestureListeners() {
    if (!gestureListenersBound || typeof window === 'undefined') return;
    gestureListenersBound = false;
    window.removeEventListener('pointerdown', handleUserGesture, true);
    window.removeEventListener('touchstart', handleUserGesture, true);
    window.removeEventListener('keydown', handleUserGesture, true);
  }

  function markUnlocked(audioCtx) {
    if (disposed || !audioCtx || ctx !== audioCtx) return false;
    if (audioCtx.state !== 'running') return false;
    unlocked = true;
    unbindGestureListeners();
    return true;
  }

  function handleUserGesture() {
    if (disposed || unlocked) return;
    unlock();
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    gestureListenersBound = true;
    window.addEventListener('pointerdown', handleUserGesture, { passive: true, capture: true });
    window.addEventListener('touchstart', handleUserGesture, { passive: true, capture: true });
    window.addEventListener('keydown', handleUserGesture, { passive: true, capture: true });
  }

  function handleVisibilityChange() {
    if (disposed || !ctx) return;
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      if (ctx.state === 'running') {
        suspendedByVisibility = true;
        ctx.suspend().catch(() => {});
      }
    } else if (suspendedByVisibility && unlocked && !muted) {
      suspendedByVisibility = false;
      ctx.resume().catch(() => {});
    }
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  // ---- Public API ----

  function unlock() {
    if (disposed) return false;
    // Strictly refuse to construct AudioContext before a real browser user gesture (?demo=1 safe!)
    if (!hasUserActivationIfBrowser()) return false;

    const audioCtx = ensureContext();
    if (!audioCtx) return false;

    try {
      // iOS Safari / Telegram WKWebView silent 1-sample unlock trick (once per context)
      if (!silentBufferSent) {
        silentBufferSent = true;
        const silent = audioCtx.createBuffer(1, 1, 22050);
        const src = audioCtx.createBufferSource();
        src.buffer = silent;
        src.connect(audioCtx.destination);
        src.start(0);
      }

      if (audioCtx.state === 'running') {
        return markUnlocked(audioCtx);
      }

      if (audioCtx.state === 'suspended' || audioCtx.state === 'interrupted') {
        const resumePromise = audioCtx.resume();
        if (resumePromise && typeof resumePromise.then === 'function') {
          resumePromise
            .then(() => {
              markUnlocked(audioCtx);
            })
            .catch(() => {});
        }
        if (audioCtx.state === 'running') {
          return markUnlocked(audioCtx);
        }
      }

      return unlocked;
    } catch {
      return false;
    }
  }

  function setMuted(m) {
    muted = Boolean(m);
    if (state && typeof state === 'object') {
      state.muted = muted;
    }
    if (ctx && masterGain && !disposed) {
      const t = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(t);
      masterGain.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN_LEVEL, t, 0.015);
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  function play(name, opts = {}) {
    if (disposed || muted || !name) return false;
    if (!ctx || !unlocked || ctx.state !== 'running') return false;
    if (typeof document !== 'undefined' && document.hidden) return false;

    const key = String(name).toLowerCase().trim();

    switch (key) {
      case 'coin:collect':
      case 'coin':
        return synthCoinCollect();
      case 'pad:coin_in':
        return synthPadCoinIn(opts);
      case 'pad:built':
        return synthPadBuilt(false);
      case 'pad:upgraded':
        return synthPadBuilt(true);
      case 'arrow:fire':
      case 'arrow':
        return synthArrowFire();
      case 'catapult:boom':
      case 'boom':
        return synthCatapultBoom();
      case 'king:whirlwind':
      case 'whirlwind':
        return synthKingWhirlwind();
      case 'king:cleave':
      case 'cleave':
        return synthKingCleave();
      case 'boss:spawn':
      case 'horn':
        return synthBossSpawn();
      case 'boss:hit':
        return synthBossHit();
      case 'boss:kill':
        return synthBossKill();
      case 'enemy:kill':
        return synthEnemyKill();
      case 'keep:hit':
        return synthKeepHit();
      case 'king:hit':
        return synthKingHit();
      case 'wave:start':
        return synthWaveStart();
      case 'wave:clear':
        return synthWaveClear();
      case 'game:victory':
      case 'victory':
        return synthVictory();
      case 'game:over':
      case 'gameover':
        return synthGameOver();
      case 'game:start':
      case 'start':
        return synthGameStart();
      case 'game:pause':
      case 'game:resume':
        updateDrumBusMix();
        return true;
      case 'ui:click':
      case 'click':
        return synthUiClick();
      default:
        return false;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    unbindGestureListeners();

    for (let i = 0; i < unsubscribers.length; i++) {
      try {
        unsubscribers[i]();
      } catch {
        // ignore listener cleanup errors
      }
    }
    unsubscribers.length = 0;

    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }

    if (ctx) {
      const toClose = ctx;
      if (ctxStateHandler && typeof toClose.removeEventListener === 'function') {
        toClose.removeEventListener('statechange', ctxStateHandler);
      }
      ctxStateHandler = null;
      ctx = null;
      masterGain = null;
      masterHighPass = null;
      masterCompressor = null;
      masterLimiter = null;
      sfxGain = null;
      drumGain = null;
      drumFilter = null;
      whiteNoiseBuffer = null;
      pinkNoiseBuffer = null;
      try {
        toClose.close().catch(() => {});
      } catch {
        // ignore close errors
      }
    }
  }

  // ---- Auto-wire to Throne Rush EventBus ----

  function bindEvent(eventName, handler) {
    if (!events || typeof events.on !== 'function') return;
    const unsub = events.on(eventName, handler);
    unsubscribers.push(() => {
      if (typeof unsub === 'function') {
        unsub();
      } else if (typeof events.off === 'function') {
        events.off(eventName, handler);
      }
    });
  }

  if (events && typeof events.on === 'function') {
    const autoBoundEvents = [
      'coin:collect',
      'pad:coin_in',
      'pad:built',
      'pad:upgraded',
      'arrow:fire',
      'catapult:boom',
      'king:whirlwind',
      'king:cleave',
      'boss:spawn',
      'boss:hit',
      'boss:kill',
      'enemy:kill',
      'keep:hit',
      'king:hit',
      'wave:start',
      'wave:clear',
      'game:start',
      'game:pause',
      'game:resume',
      'game:victory',
      'game:over',
    ];

    autoBoundEvents.forEach((ev) => {
      bindEvent(ev, (payload) => {
        play(ev, payload);
      });
    });
  }

  return {
    toggleMute,
    setMuted,
    isMuted,
    unlock,
    update,
    play,
    dispose,
  };
}
