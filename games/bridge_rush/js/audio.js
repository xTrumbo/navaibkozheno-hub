/**
 * Bridge Rush — 100% Procedural Web Audio API Sound & Music Synthesizer
 * Adrenaline / Drive Overhaul Edition:
 *   - 146 BPM Phonk / Cyber-Arcade Banger (distorted 808 sub-bass, tight kick,
 *     crisp snare/clap, iconic metallic 808 cowbell riff, dynamic 3-gear overdrive
 *     with 16th-note driving synth + hi-hat rolls on Drive / Frenzy / Boss)
 *   - Ascending C-minor pentatonic kill-streak chime on enemy:kill combos
 *   - Heavy-hitting punch on Shotgun / Gold Minigun / Rocket Launcher (strict 55ms rate-limit)
 *   - Master 32Hz highpass -> glue compressor -> brickwall limiter (zero distortion on phone speakers)
 *   - Zero external files & strict Chrome/Safari/Telegram WebView autoplay-safe unlock
 *
 * Exports:
 *   createAudio({ state, events }) -> {
 *     unlock(), setMuted(m), toggleMute(),
 *     startMusic(), stopMusic(), play(name, opts), dispose()
 *   }
 */

const MUSIC_BPM = 146;
const SIXTEENTH_SEC = 60 / MUSIC_BPM / 4; // ~0.10274s
const SCHEDULER_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.125;

const MASTER_GAIN_LEVEL = 0.9;
const SFX_BUS_GAIN = 0.88;
const MUSIC_GAIN_BASE = 0.25;
const MUSIC_GAIN_DRIVE = 0.285;
const MUSIC_GAIN_TURBO = 0.305;
const MUSIC_GAIN_DUCKED = 0.085;
const MUSIC_GAIN_RESULT = 0.04;
const MUSIC_FILTER_OPEN = 15000;
const MUSIC_FILTER_DUCKED = 520;
const MUSIC_FILTER_RESULT = 340;

const MAX_ACTIVE_VOICES = 42;
const MIN_SHOT_INTERVAL_SEC = 0.055; // Strict 55ms shot rate limit

// Bright ascending C-major pentatonic / major steps for gate:hit rising chime
const GATE_CHIME_FREQS = [
  261.63, 293.66, 329.63, 392.0, 440.0,
  523.25, 587.33, 659.25, 783.99, 880.0,
  987.77, 1046.5, 1174.66, 1318.51, 1396.91,
  1567.98, 1760.0, 1975.53, 2093.0,
];

// Addictive 2-octave C minor pentatonic ladder for enemy:kill streak chimes
// Harmonizes 100% cleanly with the C minor 146 BPM phonk banger!
const KILL_STREAK_PENTATONIC = [
  523.25, // C5
  622.25, // Eb5
  698.46, // F5
  783.99, // G5
  932.33, // Bb5
  1046.5, // C6
  1244.51, // Eb6
  1396.91, // F6
  1567.98, // G6
  1864.66, // Bb6
  2093.0, // C7
];

// ---- 146 BPM 4-Bar (64 16th-note) Phonk / Cyber-Arcade Patterns (Key: C minor) ----

// Syncopated phonk kick pattern per 16-step bar (1 = main punch, 0.75 = bounce)
const KICK_PATTERN = [
  // Bar 1
  1, 0, 0, 0.8, 0, 0, 1, 0, 1, 0, 0.8, 0, 0, 0, 0.85, 0,
  // Bar 2
  1, 0, 0, 0.8, 0, 0, 1, 0, 1, 0, 0, 0.85, 0, 0, 1, 0,
  // Bar 3
  1, 0, 0, 0.8, 0, 0, 1, 0, 1, 0, 0.8, 0, 0, 0, 0.85, 0,
  // Bar 4 (driving turnaround fill)
  1, 0, 0, 0.8, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0.8, 1, 0.75,
];

// Heavy distorted 808 sub-bass hits (Hz, 0 = rest) — Cm -> Ab -> Bb -> G Phonk progression
const BASS_808_PATTERN = [
  // Bar 1: C2 punch + octave pop
  65.41, 0, 0, 65.41, 0, 0, 65.41, 0, 65.41, 0, 130.81, 0, 0, 0, 98.0, 0,
  // Bar 2: Ab1 deep bounce
  51.91, 0, 0, 51.91, 0, 0, 51.91, 0, 51.91, 0, 0, 103.83, 0, 0, 77.78, 0,
  // Bar 3: Bb1 forward push
  58.27, 0, 0, 58.27, 0, 0, 58.27, 0, 58.27, 0, 116.54, 0, 0, 0, 87.31, 0,
  // Bar 4: G1 gritty turnaround
  49.0, 0, 0, 49.0, 0, 0, 49.0, 0, 58.27, 0, 61.74, 0, 0, 98.0, 123.47, 0,
];

// Iconic viral drift-phonk metallic 808 cowbell melody (Hz, 0 = rest)
const COWBELL_PATTERN = [
  // Bar 1 (Cm hook: C5 - Eb5 - G5 - Ab5 - G5 - Eb5)
  523.25, 0, 622.25, 0, 0, 783.99, 0, 830.61,
  783.99, 0, 622.25, 0, 523.25, 0, 622.25, 0,
  // Bar 2 (climbs to Bb5 / G5)
  523.25, 0, 622.25, 698.46, 0, 783.99, 0, 830.61,
  932.33, 0, 783.99, 0, 698.46, 0, 622.25, 0,
  // Bar 3 (Ab -> Eb lift)
  415.3, 0, 523.25, 0, 0, 622.25, 0, 783.99,
  698.46, 0, 622.25, 0, 587.33, 0, 523.25, 0,
  // Bar 4 (G -> high tension turnaround)
  392.0, 0, 493.88, 0, 587.33, 0, 783.99, 0,
  830.61, 0, 783.99, 698.46, 622.25, 0, 587.33, 493.88,
];

// Extra driving 16th-note cyber-arcade synth riff (kicks in on Drive / Boss / Frenzy!)
const OVERDRIVE_SYNTH_PATTERN = [
  // Bar 1 (Cm)
  261.63, 523.25, 311.13, 622.25, 392.0, 523.25, 311.13, 783.99,
  261.63, 523.25, 392.0, 622.25, 466.16, 783.99, 392.0, 622.25,
  // Bar 2 (Ab)
  207.65, 415.3, 261.63, 523.25, 311.13, 415.3, 261.63, 622.25,
  207.65, 415.3, 311.13, 523.25, 415.3, 622.25, 311.13, 523.25,
  // Bar 3 (Bb)
  233.08, 466.16, 293.66, 587.33, 349.23, 466.16, 293.66, 698.46,
  233.08, 466.16, 349.23, 587.33, 466.16, 698.46, 349.23, 587.33,
  // Bar 4 (G turnaround)
  196.0, 392.0, 246.94, 493.88, 293.66, 392.0, 246.94, 587.33,
  233.08, 466.16, 293.66, 587.33, 392.0, 622.25, 493.88, 783.99,
];

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function clampFreq(f) {
  return clamp(Number.isFinite(f) ? f : 440, 22, 20000);
}

function jitter(amount = 0.04) {
  return 1 + (Math.random() * 2 - 1) * amount;
}

function makePhonkDistortionCurve(drive = 4.2) {
  const samples = 2048;
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    // Warm asymmetric soft-clip saturation for punchy audible 808 harmonics on phone speakers
    curve[i] = Math.tanh(x * drive + 0.08 * x * x);
  }
  return curve;
}

function normalizeWeaponId(opts, state) {
  let raw = '';
  if (typeof opts === 'string') {
    raw = opts;
  } else if (opts && typeof opts === 'object') {
    raw = opts.weaponId || opts.id || opts.weapon?.id || opts.type || '';
  }
  if (!raw && state && state.weaponId) {
    raw = state.weaponId;
  }
  const key = String(raw || 'pistol').toLowerCase().trim();
  if (key === 'minigun' || key === 'gold_minigun' || key === 'golden_minigun') return 'gold_minigun';
  if (key === 'flame' || key === 'flamethrower') return 'flamethrower';
  if (key === 'plasma' || key === 'laser' || key === 'plasma_laser') return 'plasma_laser';
  if (key === 'rocket' || key === 'rpg' || key === 'rocket_launcher') return 'rocket_launcher';
  if (key === 'shotgun') return 'shotgun';
  if (key === 'smg') return 'smg';
  return 'pistol';
}

function isPositiveGate(opts) {
  if (!opts || typeof opts !== 'object') return true;
  const g = opts.gate && typeof opts.gate === 'object' ? opts.gate : opts;

  if (typeof opts.positive === 'boolean') return opts.positive;
  if (typeof opts.isPositive === 'boolean') return opts.isPositive;
  if (typeof opts.good === 'boolean') return opts.good;
  if (typeof opts.isGood === 'boolean') return opts.isGood;
  if (typeof opts.negative === 'boolean') return !opts.negative;
  if (typeof opts.isNegative === 'boolean') return !opts.isNegative;
  if (typeof g.positive === 'boolean') return g.positive;
  if (typeof g.isPositive === 'boolean') return g.isPositive;

  const type = String(g.type || opts.type || '').toLowerCase();
  if (type === 'meme' || type === 'buff' || type === 'stat') return true;

  const op = String(g.op || g.operator || opts.op || '').toLowerCase();
  if (op === 'div' || op === '/' || op === '÷' || op === 'sub' || op === '-') return false;
  if (op === 'mul' || op === '*' || op === '×' || op === 'x') {
    const factor = Number(g.factor ?? g.value ?? opts.factor ?? opts.value ?? 2);
    return Number.isFinite(factor) ? factor >= 1 : true;
  }

  if (typeof opts.delta === 'number' && Number.isFinite(opts.delta)) return opts.delta >= 0;
  if (typeof opts.value === 'number' && Number.isFinite(opts.value)) return opts.value >= 0;
  if (typeof g.value === 'number' && Number.isFinite(g.value)) return g.value >= 0;

  return true;
}

export function createAudio({ state = null, events = null } = {}) {
  let ctx = null;
  let masterGain = null;
  let masterHighPass = null;
  let masterCompressor = null;
  let masterLimiter = null;
  let sfxGain = null;
  let musicGain = null;
  let musicFilter = null;
  let bassDriveNode = null;
  let bassFilterNode = null;
  let bassBusGain = null;

  let whiteNoiseBuffer = null;
  let pinkNoiseBuffer = null;

  let muted = Boolean(state && state.muted);
  let unlocked = false;
  let silentBufferSent = false;
  let suspendedByVisibility = false;
  let ctxStateHandler = null;
  let disposed = false;

  // Music scheduler state
  let musicWanted = false;
  let musicRunning = false;
  let musicTimer = null;
  let nextStepTime = 0;
  let currentStep = 0;
  let musicDuckUntil = 0;
  let currentMusicGainTarget = -1;
  let currentMusicFilterTarget = -1;
  let currentBassCutoffTarget = -1;

  // Rate limiting & voice accounting
  const lastPlayed = Object.create(null);
  let activeVoices = 0;
  let gateHitStreak = 0;
  let lastGateHitAt = 0;
  let killStreakStep = 0;
  let lastKillAt = 0;
  let minigunToggle = false;

  const unsubscribers = [];

  function getAudioContextCtor() {
    if (typeof window === 'undefined') return null;
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function nowSec() {
    if (ctx && Number.isFinite(ctx.currentTime)) return ctx.currentTime;
    return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  }

  function getMusicGear() {
    const driveLevel = Math.max(0, Math.floor(Number(state?.driveLevel || 0)));
    const isFrenzy = Number(state?.frenzyTimer || 0) > 0;
    const isBoss = Boolean(state?.bossActive);
    const isBossRage = Boolean(state?.bossRage);

    if (driveLevel >= 2 || isFrenzy || (isBoss && isBossRage)) return 2;
    if (driveLevel >= 1 || isBoss) return 1;
    return 0;
  }

  function createNoiseBuffers(audioCtx) {
    const sampleRate = audioCtx.sampleRate || 44100;
    const length = Math.floor(sampleRate * 2.0);

    // White noise buffer
    const white = audioCtx.createBuffer(1, length, sampleRate);
    const wData = white.getChannelData(0);
    for (let i = 0; i < length; i++) {
      wData[i] = Math.random() * 2 - 1;
    }

    // Pink/warm noise buffer (Paul Kellet's filter)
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

    // Master output safety chain (phone-speaker friendly, zero clipping):
    // [sfxGain + musicGain] -> masterHighPass (32Hz) -> masterCompressor -> masterLimiter -> masterGain -> destination
    masterHighPass = ctx.createBiquadFilter();
    masterHighPass.type = 'highpass';
    masterHighPass.frequency.value = 32;
    masterHighPass.Q.value = 0.707;

    masterCompressor = ctx.createDynamicsCompressor();
    masterCompressor.threshold.value = -11.5;
    masterCompressor.knee.value = 11;
    masterCompressor.ratio.value = 9.5;
    masterCompressor.attack.value = 0.0025;
    masterCompressor.release.value = 0.13;

    masterLimiter = ctx.createDynamicsCompressor();
    masterLimiter.threshold.value = -1.8;
    masterLimiter.knee.value = 2;
    masterLimiter.ratio.value = 20;
    masterLimiter.attack.value = 0.001;
    masterLimiter.release.value = 0.05;

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : MASTER_GAIN_LEVEL;

    sfxGain = ctx.createGain();
    sfxGain.gain.value = SFX_BUS_GAIN;

    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = MUSIC_FILTER_OPEN;
    musicFilter.Q.value = 0.85;

    musicGain = ctx.createGain();
    musicGain.gain.value = 0;

    // Dedicated distorted 808 Phonk sub-bass bus (zero per-note WaveShaper allocation!)
    bassFilterNode = ctx.createBiquadFilter();
    bassFilterNode.type = 'lowpass';
    bassFilterNode.frequency.value = 540;
    bassFilterNode.Q.value = 1.6;

    bassBusGain = ctx.createGain();
    bassBusGain.gain.value = 0.82;

    if (typeof ctx.createWaveShaper === 'function') {
      bassDriveNode = ctx.createWaveShaper();
      bassDriveNode.curve = makePhonkDistortionCurve(4.4);
      bassDriveNode.oversample = '2x';
      bassDriveNode.connect(bassFilterNode);
    } else {
      bassDriveNode = bassFilterNode;
    }
    bassFilterNode.connect(bassBusGain);
    bassBusGain.connect(musicFilter);

    sfxGain.connect(masterHighPass);
    musicFilter.connect(musicGain);
    musicGain.connect(masterHighPass);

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

  function canSpawnSfxVoice() {
    return activeVoices < MAX_ACTIVE_VOICES;
  }

  function duckMusic(durationSec = 0.75) {
    const t = nowSec();
    musicDuckUntil = Math.max(musicDuckUntil, t + durationSec);
    if (ctx && musicGain && musicFilter && musicRunning) {
      musicGain.gain.setTargetAtTime(MUSIC_GAIN_DUCKED * 0.55, t, 0.04);
      musicFilter.frequency.setTargetAtTime(700, t, 0.05);
      currentMusicGainTarget = -1;
      currentMusicFilterTarget = -1;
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
    dest = null,
    bus = 'sfx',
  }) {
    if (!ctx || disposed) return;
    if (bus === 'sfx' && !canSpawnSfxVoice()) return;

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

    const target = dest || (bus === 'music' ? musicFilter : sfxGain);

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
    dest = null,
    bus = 'sfx',
  }) {
    if (!ctx || disposed) return;
    if (bus === 'sfx' && !canSpawnSfxVoice()) return;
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

    const target = dest || (bus === 'music' ? musicFilter : sfxGain);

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

  // ---- Weapon Shot Synthesizers (7 distinct tiers, extra punch on Shotgun/Minigun/Rocket!) ----

  function synthShot(opts = {}) {
    const weaponId = normalizeWeaponId(opts, state);
    const minInterval = weaponId === 'flamethrower' ? 0.068 : MIN_SHOT_INTERVAL_SEC;
    if (!canTrigger('shoot', minInterval)) return false;

    const t = ctx.currentTime;
    const giant = Boolean((opts && opts.giant) || (state && state.giantBulletsTimer > 0));
    const squadCount = Math.max(1, Number(state?.squadCount || opts?.squadCount || 1));
    // Subtle thunderous weight as squad grows (capped safely before compressor)
    const squadWeight = 1 + Math.min(0.24, ((squadCount - 1) / 80) * 0.24);
    const pitchScale = (giant ? 0.8 : 1.0) * jitter(weaponId === 'smg' ? 0.065 : 0.04);

    switch (weaponId) {
      case 'pistol': {
        // Crisp pistol snap
        playTone({
          type: 'triangle',
          startFreq: 480 * pitchScale,
          endFreq: 90 * pitchScale,
          startTime: t,
          attack: 0.002,
          duration: 0.056,
          gain: 0.26 * squadWeight,
        });
        playNoise({
          color: 'white',
          startTime: t,
          attack: 0.001,
          duration: 0.036,
          gain: 0.25 * squadWeight,
          filterType: 'bandpass',
          filterFreq: 2700 * pitchScale,
          filterEndFreq: 1100,
          filterQ: 1.1,
        });
        playNoise({
          color: 'white',
          startTime: t,
          attack: 0.001,
          duration: 0.015,
          gain: 0.11 * squadWeight,
          filterType: 'highpass',
          filterFreq: 4600,
        });
        break;
      }

      case 'smg': {
        // Punchy tight rapid SMG pop
        playTone({
          type: 'sawtooth',
          startFreq: 575 * pitchScale,
          endFreq: 124 * pitchScale,
          startTime: t,
          attack: 0.002,
          duration: 0.042,
          gain: 0.22 * squadWeight,
          filterType: 'lowpass',
          filterFreq: 2500,
          filterEndFreq: 580,
        });
        playNoise({
          color: 'white',
          startTime: t,
          attack: 0.001,
          duration: 0.032,
          gain: 0.22 * squadWeight,
          filterType: 'bandpass',
          filterFreq: 3150 * pitchScale,
          filterEndFreq: 1400,
          filterQ: 1.35,
        });
        break;
      }

      case 'shotgun': {
        // HEAVY chest-thumping arcade shotgun cannon boom!
        playTone({
          type: 'sine',
          startFreq: 215 * pitchScale,
          endFreq: 34 * pitchScale,
          startTime: t,
          attack: 0.002,
          duration: 0.195,
          gain: 0.5 * squadWeight,
        });
        // Hard mid-low punch bark
        playTone({
          type: 'triangle',
          startFreq: 390 * pitchScale,
          endFreq: 86 * pitchScale,
          startTime: t,
          attack: 0.002,
          duration: 0.08,
          gain: 0.28 * squadWeight,
        });
        // Wide explosive shotgun blast
        playNoise({
          color: 'pink',
          startTime: t,
          attack: 0.002,
          duration: 0.21,
          gain: 0.42 * squadWeight,
          filterType: 'lowpass',
          filterFreq: 3800 * pitchScale,
          filterEndFreq: 340,
          filterQ: 1.0,
        });
        playNoise({
          color: 'white',
          startTime: t,
          attack: 0.001,
          duration: 0.06,
          gain: 0.24 * squadWeight,
          filterType: 'highpass',
          filterFreq: 2200,
        });
        // Crisp mechanical pump-rack shimmer tail
        playNoise({
          color: 'white',
          startTime: t + 0.08,
          attack: 0.002,
          duration: 0.03,
          gain: 0.08,
          filterType: 'bandpass',
          filterFreq: 3900,
          filterQ: 3.4,
        });
        break;
      }

      case 'gold_minigun': {
        // Heavy rapid metallic rotary Gatling BRRRRT!
        minigunToggle = !minigunToggle;
        const rotPitch = pitchScale * (minigunToggle ? 1.045 : 0.955);
        // Deep punchy barrel thump + low-end kick
        playTone({
          type: 'sine',
          startFreq: 155 * rotPitch,
          endFreq: 42 * rotPitch,
          startTime: t,
          attack: 0.002,
          duration: 0.062,
          gain: 0.3 * squadWeight,
        });
        playTone({
          type: 'triangle',
          startFreq: 375 * rotPitch,
          endFreq: 76 * rotPitch,
          startTime: t,
          attack: 0.001,
          duration: 0.048,
          gain: 0.28 * squadWeight,
        });
        // Signature metallic rotary spin-ring + brass sheen
        playTone({
          type: 'square',
          startFreq: (minigunToggle ? 1680 : 1480) * pitchScale,
          endFreq: 1080 * rotPitch,
          startTime: t,
          attack: 0.001,
          duration: 0.034,
          gain: 0.115 * squadWeight,
          filterType: 'bandpass',
          filterFreq: minigunToggle ? 1850 : 1550,
          filterQ: 3.6,
        });
        // Hard ballistic snap
        playNoise({
          color: 'white',
          startTime: t,
          attack: 0.001,
          duration: 0.036,
          gain: 0.26 * squadWeight,
          filterType: 'bandpass',
          filterFreq: 2600 * rotPitch,
          filterEndFreq: 980,
          filterQ: 1.0,
        });
        break;
      }

      case 'flamethrower': {
        // Roaring warm flame whoosh + ember crackle
        playNoise({
          color: 'pink',
          startTime: t,
          attack: 0.02,
          duration: 0.17,
          gain: 0.32 * squadWeight,
          filterType: 'bandpass',
          filterFreq: 340 * pitchScale,
          filterEndFreq: 960 * pitchScale,
          filterQ: 1.25,
        });
        playNoise({
          color: 'pink',
          startTime: t,
          attack: 0.015,
          duration: 0.155,
          gain: 0.21 * squadWeight,
          filterType: 'lowpass',
          filterFreq: 250,
        });
        playNoise({
          color: 'white',
          startTime: t + 0.018,
          attack: 0.002,
          duration: 0.026,
          gain: 0.07,
          filterType: 'highpass',
          filterFreq: 4200,
        });
        break;
      }

      case 'plasma_laser': {
        // Sci-fi plasma zap with detuned cyber harmonics
        playTone({
          type: 'sawtooth',
          startFreq: 1960 * pitchScale,
          endFreq: 230 * pitchScale,
          startTime: t,
          attack: 0.002,
          duration: 0.12,
          gain: 0.22 * squadWeight,
          filterType: 'bandpass',
          filterFreq: 3300,
          filterEndFreq: 660,
          filterQ: 2.0,
        });
        playTone({
          type: 'sine',
          startFreq: 2620 * pitchScale,
          endFreq: 310 * pitchScale,
          startTime: t,
          attack: 0.002,
          duration: 0.1,
          gain: 0.16 * squadWeight,
          detune: 14,
        });
        playTone({
          type: 'triangle',
          startFreq: 800 * pitchScale,
          endFreq: 120 * pitchScale,
          startTime: t,
          attack: 0.001,
          duration: 0.044,
          gain: 0.19 * squadWeight,
        });
        break;
      }

      case 'rocket_launcher': {
        // MASSIVE visceral pneumatic rocket THOOMP + roaring propellant tail!
        playTone({
          type: 'sine',
          startFreq: 175 * pitchScale,
          endFreq: 30 * pitchScale,
          startTime: t,
          attack: 0.002,
          duration: 0.23,
          gain: 0.52 * squadWeight,
        });
        playTone({
          type: 'triangle',
          startFreq: 360 * pitchScale,
          endFreq: 72 * pitchScale,
          startTime: t,
          attack: 0.002,
          duration: 0.085,
          gain: 0.26 * squadWeight,
        });
        // Gritty rocket tube ignition roar
        playNoise({
          color: 'pink',
          startTime: t + 0.012,
          attack: 0.03,
          duration: 0.26,
          gain: 0.31 * squadWeight,
          filterType: 'bandpass',
          filterFreq: 480,
          filterEndFreq: 1850,
          filterQ: 0.95,
        });
        playNoise({
          color: 'white',
          startTime: t,
          attack: 0.002,
          duration: 0.075,
          gain: 0.18 * squadWeight,
          filterType: 'bandpass',
          filterFreq: 1900,
          filterEndFreq: 700,
          filterQ: 1.1,
        });
        break;
      }
    }

    // Extra sub punch when Giant Bullets buff is active
    if (giant) {
      playTone({
        type: 'sine',
        startFreq: 125,
        endFreq: 40,
        startTime: t,
        attack: 0.002,
        duration: 0.095,
        gain: 0.2,
      });
    }

    return true;
  }

  // ---- Gameplay Event Synthesizers ----

  function synthGateHit(opts = {}) {
    if (!canTrigger('gate:hit', 0.042)) return false;

    const t = ctx.currentTime;
    const rawVal = opts?.value ?? opts?.gate?.value;
    let stepIndex;

    if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
      const norm = clamp((rawVal + 20) / 50, 0, 1);
      stepIndex = Math.round(norm * (GATE_CHIME_FREQS.length - 1));
    } else {
      if (t - lastGateHitAt > 0.55) {
        gateHitStreak = 0;
      } else {
        gateHitStreak = Math.min(GATE_CHIME_FREQS.length - 1, gateHitStreak + 1);
      }
      stepIndex = gateHitStreak;
    }
    lastGateHitAt = t;

    const freq = GATE_CHIME_FREQS[clamp(stepIndex, 0, GATE_CHIME_FREQS.length - 1)];
    const isPos = typeof rawVal === 'number' ? rawVal >= 0 : true;

    playTone({
      type: 'sine',
      startFreq: freq,
      endFreq: freq * 1.015,
      startTime: t,
      attack: 0.003,
      duration: 0.088,
      gain: 0.2,
    });
    playTone({
      type: 'triangle',
      startFreq: freq * 2,
      startTime: t,
      attack: 0.002,
      duration: 0.055,
      gain: isPos ? 0.085 : 0.04,
    });
    return true;
  }

  function synthGateFlip() {
    if (!canTrigger('gate:flip', 0.1)) return false;

    const t = ctx.currentTime;
    // Bright triumphant Cmaj9 chord strum (Red -> Blue flip!)
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((f, i) => {
      const st = t + i * 0.022;
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: st,
        attack: 0.005,
        duration: 0.3,
        gain: 0.18,
      });
      playTone({
        type: 'sine',
        startFreq: f * 2,
        startTime: st,
        attack: 0.004,
        duration: 0.18,
        gain: 0.06,
      });
    });

    playNoise({
      color: 'white',
      startTime: t,
      attack: 0.01,
      duration: 0.15,
      gain: 0.085,
      filterType: 'bandpass',
      filterFreq: 2400,
      filterEndFreq: 6800,
      filterQ: 2.2,
    });
    return true;
  }

  function synthGateTrigger(opts = {}) {
    if (!canTrigger('gate:trigger', 0.08)) return false;

    const t = ctx.currentTime;
    const positive = isPositiveGate(opts);

    if (positive) {
      const isMeme = String(opts?.type || opts?.gate?.type || '').toLowerCase() === 'meme';
      const arp = isMeme
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : [523.25, 659.25, 783.99, 1046.5];

      playTone({
        type: 'sine',
        startFreq: 155,
        endFreq: 68,
        startTime: t,
        attack: 0.003,
        duration: 0.085,
        gain: 0.22,
      });

      arp.forEach((f, idx) => {
        const st = t + idx * 0.038;
        playTone({
          type: 'triangle',
          startFreq: f,
          startTime: st,
          attack: 0.004,
          duration: idx === arp.length - 1 ? 0.28 : 0.13,
          gain: 0.2,
        });
        playTone({
          type: 'sawtooth',
          startFreq: f,
          startTime: st,
          attack: 0.004,
          duration: 0.11,
          gain: 0.078,
          filterType: 'lowpass',
          filterFreq: 4200,
        });
      });
    } else {
      // Negative red gate buzz / downward womp
      playTone({
        type: 'sawtooth',
        startFreq: 215,
        endFreq: 118,
        startTime: t,
        attack: 0.006,
        duration: 0.26,
        gain: 0.22,
        filterType: 'bandpass',
        filterFreq: 720,
        filterEndFreq: 320,
        filterQ: 1.8,
      });
      playTone({
        type: 'sawtooth',
        startFreq: 229,
        endFreq: 110,
        startTime: t,
        attack: 0.006,
        duration: 0.25,
        gain: 0.18,
        filterType: 'lowpass',
        filterFreq: 950,
        filterEndFreq: 260,
      });
      playTone({
        type: 'sine',
        startFreq: 115,
        endFreq: 48,
        startTime: t,
        attack: 0.004,
        duration: 0.18,
        gain: 0.24,
      });
    }

    return true;
  }

  function synthBarrelHit(opts = {}) {
    if (!canTrigger('barrel:hit', 0.048)) return false;

    const t = ctx.currentTime;
    let damageRatio = 0;
    const hp = opts?.hp ?? opts?.barrel?.hp;
    const maxHp = opts?.maxHp ?? opts?.barrel?.maxHp;
    if (typeof hp === 'number' && typeof maxHp === 'number' && maxHp > 0) {
      damageRatio = clamp(1 - hp / maxHp, 0, 1);
    } else if (typeof opts?.ratio === 'number') {
      damageRatio = clamp(opts.ratio, 0, 1);
    }

    const p = (1 + damageRatio * 0.26) * jitter(0.05);

    playTone({
      type: 'sine',
      startFreq: 192 * p,
      endFreq: 66 * p,
      startTime: t,
      attack: 0.002,
      duration: 0.068,
      gain: 0.3,
    });
    playTone({
      type: 'triangle',
      startFreq: 295 * p,
      endFreq: 140 * p,
      startTime: t,
      attack: 0.002,
      duration: 0.05,
      gain: 0.16,
      filterType: 'bandpass',
      filterFreq: 390 * p,
      filterQ: 2.6,
    });
    playNoise({
      color: 'pink',
      startTime: t,
      attack: 0.001,
      duration: 0.024,
      gain: 0.15,
      filterType: 'bandpass',
      filterFreq: 950 * p,
      filterQ: 1.5,
    });
    return true;
  }

  function synthBarrelBreak() {
    if (!canTrigger('barrel:break', 0.1)) return false;

    const t = ctx.currentTime;
    // Massive rewarding crunch + heavy sub punch + jackpot chord
    playTone({
      type: 'sine',
      startFreq: 145,
      endFreq: 28,
      startTime: t,
      attack: 0.002,
      duration: 0.3,
      gain: 0.5,
    });
    playNoise({
      color: 'pink',
      startTime: t,
      attack: 0.002,
      duration: 0.32,
      gain: 0.38,
      filterType: 'lowpass',
      filterFreq: 2200,
      filterEndFreq: 240,
      filterQ: 1.1,
    });
    playNoise({
      color: 'white',
      startTime: t,
      attack: 0.001,
      duration: 0.11,
      gain: 0.24,
      filterType: 'bandpass',
      filterFreq: 2600,
      filterEndFreq: 900,
      filterQ: 1.2,
    });
    playNoise({
      color: 'white',
      startTime: t + 0.045,
      attack: 0.002,
      duration: 0.085,
      gain: 0.16,
      filterType: 'bandpass',
      filterFreq: 3400,
      filterQ: 1.5,
    });

    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: t + 0.04 + i * 0.028,
        attack: 0.005,
        duration: 0.28,
        gain: 0.17,
      });
    });
    return true;
  }

  function synthWeaponPickup() {
    if (!canTrigger('weapon:pickup', 0.14)) return false;

    const t = ctx.currentTime;
    duckMusic(0.65);

    playNoise({
      color: 'white',
      startTime: t,
      attack: 0.001,
      duration: 0.022,
      gain: 0.19,
      filterType: 'bandpass',
      filterFreq: 2800,
      filterQ: 3.0,
    });
    playNoise({
      color: 'white',
      startTime: t + 0.048,
      attack: 0.001,
      duration: 0.026,
      gain: 0.21,
      filterType: 'bandpass',
      filterFreq: 4200,
      filterQ: 3.5,
    });

    const notes = [392.0, 493.88, 587.33, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const st = t + 0.065 + i * 0.05;
      const isLast = i === notes.length - 1;
      playTone({
        type: 'sawtooth',
        startFreq: f,
        startTime: st,
        attack: 0.006,
        duration: isLast ? 0.42 : 0.15,
        gain: isLast ? 0.19 : 0.145,
        filterType: 'lowpass',
        filterFreq: 1600,
        filterEndFreq: 4800,
      });
      playTone({
        type: 'triangle',
        startFreq: f * 2,
        startTime: st,
        attack: 0.005,
        duration: isLast ? 0.36 : 0.12,
        gain: 0.075,
      });
    });
    return true;
  }

  function synthBuffTrigger() {
    if (!canTrigger('buff:trigger', 0.14)) return false;

    const t = ctx.currentTime;
    duckMusic(0.55);

    playTone({
      type: 'sawtooth',
      startFreq: 220,
      endFreq: 1320,
      startTime: t,
      attack: 0.015,
      duration: 0.24,
      gain: 0.17,
      filterType: 'bandpass',
      filterFreq: 700,
      filterEndFreq: 3800,
      filterQ: 2.2,
    });
    playTone({
      type: 'sine',
      startFreq: 115,
      endFreq: 40,
      startTime: t + 0.18,
      attack: 0.005,
      duration: 0.26,
      gain: 0.38,
    });

    [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, i) => {
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: t + 0.15 + i * 0.032,
        attack: 0.004,
        duration: 0.3,
        gain: 0.16,
      });
    });
    return true;
  }

  function synthDriveUp(opts = {}) {
    if (!canTrigger('drive:up', 0.18)) return false;

    const t = ctx.currentTime;
    const lvl = Math.max(1, Number(opts?.level ?? opts?.driveLevel ?? state?.driveLevel ?? 1));
    const isTurbo = lvl >= 2;

    duckMusic(0.32);

    // Nitro turbo spool-up riser
    playTone({
      type: 'sawtooth',
      startFreq: isTurbo ? 261.63 : 196.0,
      endFreq: isTurbo ? 1567.98 : 1046.5,
      startTime: t,
      attack: 0.012,
      duration: 0.22,
      gain: 0.18,
      filterType: 'bandpass',
      filterFreq: 900,
      filterEndFreq: 4600,
      filterQ: 2.4,
    });
    playNoise({
      color: 'white',
      startTime: t,
      attack: 0.02,
      duration: 0.2,
      gain: 0.13,
      filterType: 'bandpass',
      filterFreq: 1200,
      filterEndFreq: 5400,
      filterQ: 1.6,
    });

    // Sub ignition drop + electrifying C minor cyber-phonk overdrive stab
    playTone({
      type: 'sine',
      startFreq: 140,
      endFreq: 38,
      startTime: t + 0.14,
      attack: 0.003,
      duration: 0.24,
      gain: 0.4,
    });

    const chord = isTurbo
      ? [523.25, 622.25, 783.99, 1046.5, 1244.51, 1567.98]
      : [523.25, 622.25, 783.99, 1046.5];
    chord.forEach((f, idx) => {
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: t + 0.13 + idx * 0.024,
        attack: 0.004,
        duration: 0.32,
        gain: 0.14,
      });
    });

    return true;
  }

  function synthEnemyHit() {
    if (!canTrigger('enemy:hit', 0.07)) return false;

    const t = ctx.currentTime;
    const p = jitter(0.1);
    playTone({
      type: 'sine',
      startFreq: 250 * p,
      endFreq: 115 * p,
      startTime: t,
      attack: 0.001,
      duration: 0.028,
      gain: 0.085,
    });
    playNoise({
      color: 'white',
      startTime: t,
      attack: 0.001,
      duration: 0.018,
      gain: 0.065,
      filterType: 'bandpass',
      filterFreq: 1500 * p,
      filterQ: 1.4,
    });
    return true;
  }

  function synthEnemyKill(opts = {}) {
    if (!canTrigger('enemy:kill', 0.042)) return false;

    const t = ctx.currentTime;

    // Track continuous kill-streak timing (resets gracefully after 1.4s lull)
    if (t - lastKillAt > 1.4) {
      killStreakStep = 0;
    } else {
      killStreakStep = Math.min(KILL_STREAK_PENTATONIC.length - 1, killStreakStep + 1);
    }
    lastKillAt = t;

    const combo = Math.max(0, Number(opts?.combo ?? state?.combo ?? 0));
    const comboPitch = 1 + Math.min(0.35, combo * 0.016);
    const p = comboPitch * jitter(0.055);

    // Satisfying juicy arcade bubble-pop flick
    playTone({
      type: 'sine',
      startFreq: 285 * p,
      midFreq: 660 * p,
      midAt: 0.35,
      endFreq: 155 * p,
      startTime: t,
      attack: 0.002,
      duration: 0.062,
      gain: 0.23,
    });
    // Crisp wet splat transient
    playNoise({
      color: 'pink',
      startTime: t,
      attack: 0.002,
      duration: 0.068,
      gain: 0.17,
      filterType: 'bandpass',
      filterFreq: 1600 * p,
      filterEndFreq: 420,
      filterQ: 1.6,
    });

    // Addictive ascending C-minor pentatonic kill-streak chime!
    // Climbs smoothly with combo/streak and sparkles extra bright on every 5th kill!
    const effectiveStreak = Math.max(combo, killStreakStep + 1);
    if (effectiveStreak >= 2) {
      const noteIdx = Math.min(
        KILL_STREAK_PENTATONIC.length - 1,
        Math.floor((effectiveStreak - 2) / 2)
      );
      const chimeFreq = KILL_STREAK_PENTATONIC[noteIdx];
      const isMilestone = effectiveStreak >= 5 && effectiveStreak % 5 === 0;

      playTone({
        type: 'sine',
        startFreq: chimeFreq,
        endFreq: chimeFreq * 1.01,
        startTime: t + 0.006,
        attack: 0.003,
        duration: isMilestone ? 0.16 : 0.1,
        gain: isMilestone ? 0.165 : 0.125,
      });
      playTone({
        type: 'triangle',
        startFreq: chimeFreq * 2,
        startTime: t + 0.006,
        attack: 0.002,
        duration: 0.065,
        gain: isMilestone ? 0.07 : 0.042,
      });

      if (isMilestone) {
        // Sparkling fifth accent on 5x / 10x / 15x / 20x... streak milestones
        playTone({
          type: 'sine',
          startFreq: clampFreq(chimeFreq * 1.498),
          startTime: t + 0.036,
          attack: 0.003,
          duration: 0.15,
          gain: 0.11,
        });
      }
    }

    // Bomber enemy mini-explosion!
    const isBomber =
      Boolean(opts?.isBomber) ||
      String(opts?.type || opts?.enemy?.type || '').toLowerCase() === 'bomber';
    if (isBomber) {
      playTone({
        type: 'sine',
        startFreq: 150,
        endFreq: 34,
        startTime: t,
        attack: 0.002,
        duration: 0.23,
        gain: 0.39,
      });
      playNoise({
        color: 'pink',
        startTime: t,
        attack: 0.002,
        duration: 0.23,
        gain: 0.28,
        filterType: 'lowpass',
        filterFreq: 1850,
        filterEndFreq: 260,
      });
    }
    return true;
  }

  function synthBossSpawn() {
    if (!canTrigger('boss:spawn', 0.2)) return false;

    const t = ctx.currentTime;
    duckMusic(1.05);

    [0, 0.46].forEach((offset) => {
      const st = t + offset;
      playTone({
        type: 'sawtooth',
        startFreq: 390,
        midFreq: 790,
        midAt: 0.55,
        endFreq: 420,
        startTime: st,
        attack: 0.025,
        duration: 0.42,
        gain: 0.2,
        filterType: 'bandpass',
        filterFreq: 950,
        filterEndFreq: 1500,
        filterQ: 2.0,
      });
      playTone({
        type: 'sawtooth',
        startFreq: 396,
        midFreq: 802,
        midAt: 0.55,
        endFreq: 426,
        startTime: st,
        attack: 0.025,
        duration: 0.42,
        gain: 0.14,
        filterType: 'bandpass',
        filterFreq: 980,
        filterQ: 2.0,
      });
    });

    playTone({
      type: 'sawtooth',
      startFreq: 65.41,
      endFreq: 49.0,
      startTime: t,
      attack: 0.04,
      duration: 1.0,
      gain: 0.26,
      filterType: 'lowpass',
      filterFreq: 360,
      filterEndFreq: 140,
    });
    playTone({
      type: 'sine',
      startFreq: 65.41,
      endFreq: 44.0,
      startTime: t,
      attack: 0.03,
      duration: 1.0,
      gain: 0.34,
    });
    return true;
  }

  function synthBossHit() {
    if (!canTrigger('boss:hit', 0.075)) return false;

    const t = ctx.currentTime;
    const p = jitter(0.08);
    playTone({
      type: 'triangle',
      startFreq: 430 * p,
      endFreq: 210 * p,
      startTime: t,
      attack: 0.002,
      duration: 0.055,
      gain: 0.11,
      filterType: 'bandpass',
      filterFreq: 750,
      filterQ: 3.0,
    });
    playTone({
      type: 'square',
      startFreq: 695 * p,
      endFreq: 520 * p,
      startTime: t,
      attack: 0.001,
      duration: 0.04,
      gain: 0.065,
      filterType: 'bandpass',
      filterFreq: 1200,
      filterQ: 4.0,
    });
    playTone({
      type: 'sine',
      startFreq: 135 * p,
      endFreq: 56 * p,
      startTime: t,
      attack: 0.002,
      duration: 0.055,
      gain: 0.15,
    });
    return true;
  }

  function synthBossPhase() {
    if (!canTrigger('boss:phase', 0.2)) return false;

    const t = ctx.currentTime;
    playTone({
      type: 'sawtooth',
      startFreq: 125,
      endFreq: 540,
      startTime: t,
      attack: 0.03,
      duration: 0.52,
      gain: 0.22,
      filterType: 'lowpass',
      filterFreq: 400,
      filterEndFreq: 2600,
      filterQ: 2.8,
    });
    playTone({
      type: 'sawtooth',
      startFreq: 131,
      endFreq: 562,
      startTime: t,
      attack: 0.03,
      duration: 0.52,
      gain: 0.16,
      filterType: 'lowpass',
      filterFreq: 420,
      filterEndFreq: 2600,
    });
    playNoise({
      color: 'pink',
      startTime: t + 0.08,
      attack: 0.15,
      duration: 0.45,
      gain: 0.2,
      filterType: 'bandpass',
      filterFreq: 600,
      filterEndFreq: 3200,
      filterQ: 1.5,
    });
    playTone({
      type: 'sine',
      startFreq: 150,
      endFreq: 34,
      startTime: t + 0.48,
      attack: 0.004,
      duration: 0.28,
      gain: 0.38,
    });
    return true;
  }

  function synthBossKill() {
    if (!canTrigger('boss:kill', 0.2)) return false;

    const t = ctx.currentTime;
    duckMusic(1.35);

    // Stage 1: Colossal deep sub-bass explosion
    playTone({
      type: 'sine',
      startFreq: 124,
      endFreq: 24,
      startTime: t,
      attack: 0.004,
      duration: 0.92,
      gain: 0.56,
    });
    playNoise({
      color: 'pink',
      startTime: t,
      attack: 0.004,
      duration: 0.95,
      gain: 0.42,
      filterType: 'lowpass',
      filterFreq: 2800,
      filterEndFreq: 140,
      filterQ: 1.2,
    });

    // Staggered chain-detonation explosions
    [0.12, 0.25, 0.39].forEach((delay, idx) => {
      const st = t + delay;
      playTone({
        type: 'sine',
        startFreq: 155 - idx * 18,
        endFreq: 28,
        startTime: st,
        attack: 0.003,
        duration: 0.4,
        gain: 0.4,
      });
      playNoise({
        color: 'white',
        startTime: st,
        attack: 0.002,
        duration: 0.21,
        gain: 0.26,
        filterType: 'bandpass',
        filterFreq: 2000 - idx * 380,
        filterEndFreq: 320,
        filterQ: 1.0,
      });
    });

    // Triumphant radiant release chord tail
    [523.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: t + 0.46 + i * 0.04,
        attack: 0.04,
        duration: 0.58,
        gain: 0.135,
      });
    });
    return true;
  }

  function synthPlayerHit() {
    if (!canTrigger('player:hit', 0.085)) return false;

    const t = ctx.currentTime;
    playTone({
      type: 'sine',
      startFreq: 165,
      endFreq: 50,
      startTime: t,
      attack: 0.002,
      duration: 0.095,
      gain: 0.28,
    });
    playTone({
      type: 'triangle',
      startFreq: 310,
      endFreq: 165,
      startTime: t,
      attack: 0.002,
      duration: 0.075,
      gain: 0.14,
    });
    playNoise({
      color: 'pink',
      startTime: t,
      attack: 0.002,
      duration: 0.055,
      gain: 0.15,
      filterType: 'bandpass',
      filterFreq: 760,
      filterQ: 1.3,
    });
    return true;
  }

  function synthVictory() {
    if (!canTrigger('level:complete', 0.25)) return false;

    const t = ctx.currentTime;
    duckMusic(1.8);

    const melody = [
      { f: 523.25, at: 0.0, dur: 0.14, g: 0.19 },
      { f: 659.25, at: 0.12, dur: 0.14, g: 0.19 },
      { f: 783.99, at: 0.24, dur: 0.14, g: 0.2 },
      { f: 1046.5, at: 0.36, dur: 0.3, g: 0.23 },
      { f: 880.0, at: 0.68, dur: 0.14, g: 0.19 },
      { f: 987.77, at: 0.81, dur: 0.14, g: 0.2 },
      { f: 1046.5, at: 0.94, dur: 0.72, g: 0.24 },
    ];

    melody.forEach((n) => {
      const st = t + n.at;
      playTone({
        type: 'sawtooth',
        startFreq: n.f,
        startTime: st,
        attack: 0.008,
        duration: n.dur,
        gain: n.g * 0.72,
        detune: -6,
        filterType: 'lowpass',
        filterFreq: 3800,
        filterEndFreq: 1600,
      });
      playTone({
        type: 'triangle',
        startFreq: n.f,
        startTime: st,
        attack: 0.006,
        duration: n.dur,
        gain: n.g * 0.75,
        detune: 6,
      });
    });

    playTone({
      type: 'sine',
      startFreq: 130.81,
      startTime: t + 0.94,
      attack: 0.015,
      duration: 0.75,
      gain: 0.26,
    });
    [523.25, 659.25, 783.99].forEach((f) => {
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: t + 0.94,
        attack: 0.015,
        duration: 0.7,
        gain: 0.12,
      });
    });

    [1318.51, 1567.98, 2093.0].forEach((f, i) => {
      playTone({
        type: 'sine',
        startFreq: f,
        startTime: t + 1.04 + i * 0.06,
        attack: 0.004,
        duration: 0.34,
        gain: 0.085,
      });
    });
    return true;
  }

  function synthGameOver() {
    if (!canTrigger('game:over', 0.25)) return false;

    const t = ctx.currentTime;
    duckMusic(1.55);

    const notes = [
      { f: 329.63, end: 329.63, at: 0.0, dur: 0.2 },
      { f: 311.13, end: 311.13, at: 0.21, dur: 0.2 },
      { f: 293.66, end: 293.66, at: 0.42, dur: 0.2 },
      { f: 277.18, end: 277.18, at: 0.63, dur: 0.2 },
      { f: 261.63, end: 220.0, at: 0.84, dur: 0.58 },
    ];

    notes.forEach((n) => {
      const st = t + n.at;
      playTone({
        type: 'sawtooth',
        startFreq: n.f,
        endFreq: n.end,
        startTime: st,
        attack: 0.01,
        duration: n.dur,
        gain: 0.16,
        detune: -7,
        filterType: 'lowpass',
        filterFreq: 1900,
        filterEndFreq: 280,
      });
      playTone({
        type: 'triangle',
        startFreq: n.f * 0.5,
        endFreq: n.end * 0.5,
        startTime: st,
        attack: 0.01,
        duration: n.dur,
        gain: 0.15,
      });
    });

    playTone({
      type: 'sine',
      startFreq: 84,
      endFreq: 34,
      startTime: t + 0.84,
      attack: 0.008,
      duration: 0.46,
      gain: 0.3,
    });
    return true;
  }

  function synthGameStart() {
    if (!canTrigger('game:start', 0.15)) return false;

    const t = ctx.currentTime;
    const notes = [523.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: t + i * 0.055,
        attack: 0.004,
        duration: i === 2 ? 0.24 : 0.11,
        gain: 0.18,
      });
    });
    playTone({
      type: 'sine',
      startFreq: 150,
      endFreq: 52,
      startTime: t,
      attack: 0.003,
      duration: 0.11,
      gain: 0.24,
    });
    return true;
  }

  function synthUiClick() {
    if (!canTrigger('ui:click', 0.03)) return false;

    const t = ctx.currentTime;
    playTone({
      type: 'sine',
      startFreq: 880,
      endFreq: 1320,
      startTime: t,
      attack: 0.002,
      duration: 0.032,
      gain: 0.12,
    });
    return true;
  }

  function synthUpgradeBuy() {
    if (!canTrigger('upgrade:buy', 0.08)) return false;

    const t = ctx.currentTime;
    [659.25, 880.0, 1108.73, 1318.51].forEach((f, i) => {
      playTone({
        type: 'triangle',
        startFreq: f,
        startTime: t + i * 0.035,
        attack: 0.003,
        duration: i === 3 ? 0.24 : 0.09,
        gain: 0.16,
      });
    });
    return true;
  }

  function synthCoin() {
    if (!canTrigger('coin', 0.045)) return false;

    const t = ctx.currentTime;
    playTone({
      type: 'sine',
      startFreq: 987.77,
      startTime: t,
      attack: 0.002,
      duration: 0.055,
      gain: 0.14,
    });
    playTone({
      type: 'sine',
      startFreq: 1318.51,
      startTime: t + 0.048,
      attack: 0.002,
      duration: 0.14,
      gain: 0.15,
    });
    return true;
  }

  function synthSquadChange(opts = {}) {
    if (!canTrigger('squad:change', 0.07)) return false;
    const delta = Number(opts?.delta ?? 1);
    const t = ctx.currentTime;
    if (delta >= 0) {
      playTone({
        type: 'sine',
        startFreq: 480,
        endFreq: 740,
        startTime: t,
        attack: 0.003,
        duration: 0.06,
        gain: 0.11,
      });
    } else {
      playTone({
        type: 'sine',
        startFreq: 300,
        endFreq: 170,
        startTime: t,
        attack: 0.003,
        duration: 0.06,
        gain: 0.11,
      });
    }
    return true;
  }

  // ---- 146 BPM Phonk / Cyber-Arcade Music Banger ----

  function playPhonkCowbell(freq, time, gear) {
    if (!ctx || disposed) return;
    const dur = gear >= 2 ? 0.115 : 0.135;
    const level = gear >= 2 ? 0.115 : gear >= 1 ? 0.1 : 0.088;
    const bpFreq = clampFreq(freq * (gear >= 1 ? 1.55 : 1.38));

    // Authentic TR-808 cowbell metallic dual-square ratio (1 : 1.482)
    playTone({
      type: 'square',
      startFreq: freq,
      startTime: time,
      attack: 0.002,
      duration: dur,
      gain: level,
      filterType: 'bandpass',
      filterFreq: bpFreq,
      filterQ: 2.8,
      bus: 'music',
    });
    playTone({
      type: 'square',
      startFreq: freq * 1.482,
      startTime: time,
      attack: 0.002,
      duration: dur * 0.85,
      gain: level * 0.72,
      filterType: 'bandpass',
      filterFreq: bpFreq * 1.15,
      filterQ: 3.1,
      bus: 'music',
    });
  }

  function updateMusicDucking() {
    if (!ctx || !musicGain || !musicFilter || !musicRunning) return;

    const t = ctx.currentTime;
    const phase = state?.phase || 'playing';
    const gear = getMusicGear();

    let targetGain = MUSIC_GAIN_BASE;
    let targetFreq = MUSIC_FILTER_OPEN;
    let targetBassCutoff = gear >= 2 ? 960 : gear >= 1 ? 760 : 540;

    if (phase === 'victory' || phase === 'gameover') {
      targetGain = MUSIC_GAIN_RESULT;
      targetFreq = MUSIC_FILTER_RESULT;
    } else if (phase === 'paused' || phase === 'menu') {
      targetGain = MUSIC_GAIN_DUCKED;
      targetFreq = MUSIC_FILTER_DUCKED;
    } else if (t < musicDuckUntil) {
      targetGain = MUSIC_GAIN_DUCKED * 0.65;
      targetFreq = 900;
    } else {
      targetGain = gear >= 2 ? MUSIC_GAIN_TURBO : gear >= 1 ? MUSIC_GAIN_DRIVE : MUSIC_GAIN_BASE;
      targetFreq = MUSIC_FILTER_OPEN;
    }

    if (Math.abs(targetGain - currentMusicGainTarget) > 0.002) {
      musicGain.gain.setTargetAtTime(targetGain, t, 0.075);
      currentMusicGainTarget = targetGain;
    }
    if (Math.abs(targetFreq - currentMusicFilterTarget) > 20) {
      musicFilter.frequency.setTargetAtTime(targetFreq, t, 0.085);
      currentMusicFilterTarget = targetFreq;
    }
    if (bassFilterNode && Math.abs(targetBassCutoff - currentBassCutoffTarget) > 15) {
      bassFilterNode.frequency.setTargetAtTime(targetBassCutoff, t, 0.08);
      currentBassCutoffTarget = targetBassCutoff;
    }
  }

  function scheduleMusicStep(stepIdx, time) {
    const stepInBar = stepIdx & 15; // 0..15
    const barIndex = (stepIdx >> 4) & 3; // 0..3
    const gear = getMusicGear();

    // 1. Tight Phonk Kick (syncopated punch + extra energy in Gear 1/2)
    const kickVel = KICK_PATTERN[stepIdx % KICK_PATTERN.length];
    if (kickVel > 0) {
      const kGain = (0.42 + gear * 0.03) * kickVel;
      playTone({
        type: 'sine',
        startFreq: 162,
        midFreq: 68,
        midAt: 0.22,
        endFreq: 40,
        startTime: time,
        attack: 0.0015,
        duration: 0.125,
        gain: kGain,
        bus: 'music',
      });
      // Crisp transient beater click so kick cuts through dense gunfire
      playTone({
        type: 'triangle',
        startFreq: 440,
        endFreq: 88,
        startTime: time,
        attack: 0.001,
        duration: 0.02,
        gain: 0.15 * kickVel,
        bus: 'music',
      });
    }

    // 2. Crisp Trap/Phonk Snare + Layered Handclap on backbeats (steps 4 & 12)
    if (stepInBar === 4 || stepInBar === 12) {
      // Snare crisp crack
      playNoise({
        color: 'white',
        startTime: time,
        attack: 0.001,
        duration: 0.095,
        gain: 0.22 + gear * 0.015,
        filterType: 'bandpass',
        filterFreq: 2450,
        filterEndFreq: 1150,
        filterQ: 0.9,
        bus: 'music',
      });
      // Layered tight handclap flam (+11ms)
      playNoise({
        color: 'white',
        startTime: time + 0.011,
        attack: 0.002,
        duration: 0.07,
        gain: 0.14,
        filterType: 'bandpass',
        filterFreq: 1650,
        filterQ: 1.5,
        bus: 'music',
      });
      // Snappy snare body thump
      playTone({
        type: 'triangle',
        startFreq: 235,
        endFreq: 120,
        startTime: time,
        attack: 0.0015,
        duration: 0.06,
        gain: 0.16,
        bus: 'music',
      });
    }

    // 3. Driving Hi-Hat Engine (Gear 0: crisp 8ths + trap turnaround; Gear 1/2: full 16ths + 32nd-note trap rolls!)
    const is8th = stepInBar % 2 === 0;
    const isOffbeat8th = stepInBar % 4 === 2;
    const isOpenHat =
      (stepInBar === 14 && (barIndex === 1 || barIndex === 3)) ||
      (gear >= 2 && stepInBar === 6 && barIndex === 2);
    const isTrapRoll =
      (gear >= 1 && (stepInBar === 14 || stepInBar === 15) && (barIndex === 1 || barIndex === 3)) ||
      (gear >= 2 && stepInBar === 7 && (barIndex === 0 || barIndex === 2));

    if (isOpenHat) {
      playNoise({
        color: 'white',
        startTime: time,
        attack: 0.002,
        duration: 0.115,
        gain: 0.125,
        filterType: 'highpass',
        filterFreq: 7000,
        bus: 'music',
      });
    } else if (isTrapRoll) {
      // Crisp 32nd-note trap/phonk hi-hat double-hit!
      playNoise({
        color: 'white',
        startTime: time,
        attack: 0.001,
        duration: 0.022,
        gain: 0.105,
        filterType: 'highpass',
        filterFreq: 8400,
        bus: 'music',
      });
      playNoise({
        color: 'white',
        startTime: time + SIXTEENTH_SEC * 0.5,
        attack: 0.001,
        duration: 0.022,
        gain: 0.085,
        filterType: 'highpass',
        filterFreq: 9000,
        bus: 'music',
      });
    } else if (gear >= 1) {
      // Full driving 16th-note hi-hats in Overdrive / Boss / Frenzy
      playNoise({
        color: 'white',
        startTime: time,
        attack: 0.001,
        duration: isOffbeat8th ? 0.04 : 0.024,
        gain: isOffbeat8th ? 0.13 : is8th ? 0.09 : 0.068,
        filterType: 'highpass',
        filterFreq: isOffbeat8th ? 7600 : 8800,
        bus: 'music',
      });
    } else if (is8th || stepInBar === 15) {
      // Gear 0: tight 8th-note groove + step-15 pickup
      playNoise({
        color: 'white',
        startTime: time,
        attack: 0.001,
        duration: isOffbeat8th ? 0.04 : 0.025,
        gain: isOffbeat8th ? 0.12 : 0.072,
        filterType: 'highpass',
        filterFreq: isOffbeat8th ? 7600 : 8600,
        bus: 'music',
      });
    }

    // 4. Punchy Distorted 808 Phonk Sub-Bass (routed through persistent bassDriveNode!)
    const bassFreq = BASS_808_PATTERN[stepIdx % BASS_808_PATTERN.length];
    if (bassFreq > 0 && bassDriveNode) {
      const bassDur = SIXTEENTH_SEC * (stepInBar === 0 || stepInBar === 6 ? 2.5 : 1.75);
      // Slight pitch attack punch for authentic 808 thump
      playTone({
        type: 'sine',
        startFreq: bassFreq * 1.45,
        midFreq: bassFreq,
        midAt: 0.14,
        endFreq: bassFreq * 0.985,
        startTime: time,
        attack: 0.003,
        duration: bassDur,
        gain: gear >= 1 ? 0.54 : 0.46,
        dest: bassDriveNode,
        bus: 'music',
      });
      // Gritty harmonic saw layer into the same 808 wave-shaper
      playTone({
        type: 'sawtooth',
        startFreq: bassFreq,
        startTime: time,
        attack: 0.004,
        duration: bassDur * 0.85,
        gain: gear >= 2 ? 0.18 : gear >= 1 ? 0.14 : 0.1,
        dest: bassDriveNode,
        bus: 'music',
      });
    }

    // 5. Iconic Metallic 808 Phonk Cowbell Riff
    const cowbellFreq = COWBELL_PATTERN[stepIdx % COWBELL_PATTERN.length];
    if (cowbellFreq > 0) {
      playPhonkCowbell(cowbellFreq, time, gear);
    }

    // 6. Dynamic Gear-Shift Layer: Driving 16th-Note Cyber-Arcade Synth!
    // Activates automatically when state.driveLevel >= 1, state.frenzyTimer > 0, or state.bossActive!
    if (gear >= 1) {
      const leadFreq = OVERDRIVE_SYNTH_PATTERN[stepIdx % OVERDRIVE_SYNTH_PATTERN.length];
      if (leadFreq > 0) {
        playTone({
          type: 'sawtooth',
          startFreq: leadFreq,
          startTime: time,
          attack: 0.003,
          duration: SIXTEENTH_SEC * 0.9,
          gain: gear >= 2 ? 0.095 : 0.075,
          filterType: 'lowpass',
          filterFreq: gear >= 2 ? 4600 : 3200,
          filterEndFreq: 950,
          filterQ: 2.2,
          bus: 'music',
        });
        // Gear 2 (Turbo-Drive / Frenzy / Boss Rage): add upper-octave hyper-arcade shimmer!
        if (gear >= 2 && stepInBar % 2 === 0) {
          playTone({
            type: 'triangle',
            startFreq: clampFreq(leadFreq * 2),
            startTime: time,
            attack: 0.003,
            duration: SIXTEENTH_SEC * 0.85,
            gain: 0.06,
            bus: 'music',
          });
        }
      }
    }
  }

  function musicSchedulerTick() {
    if (disposed || !musicRunning || !ctx) return;

    updateMusicDucking();

    if (ctx.state !== 'running') return;

    const current = ctx.currentTime;
    if (nextStepTime < current - 0.25) {
      nextStepTime = current + 0.04;
    }

    while (nextStepTime < current + SCHEDULE_AHEAD_SEC) {
      if (!muted) {
        scheduleMusicStep(currentStep, nextStepTime);
      }
      nextStepTime += SIXTEENTH_SEC;
      currentStep = (currentStep + 1) % 64;
    }
  }

  function beginMusicScheduler() {
    if (disposed || !ctx || musicRunning) return;
    musicRunning = true;
    currentStep = 0;
    nextStepTime = ctx.currentTime + 0.04;
    currentMusicGainTarget = -1;
    currentMusicFilterTarget = -1;
    currentBassCutoffTarget = -1;
    updateMusicDucking();
    musicTimer = setInterval(musicSchedulerTick, SCHEDULER_INTERVAL_MS);
  }

  // ---- Visibility handling (suspend cleanly when user switches Telegram chats) ----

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
      if (musicRunning) {
        nextStepTime = ctx.currentTime + 0.05;
      }
    }
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  // ---- Public API ----

  function markUnlocked(audioCtx) {
    if (disposed || !audioCtx || ctx !== audioCtx) return false;
    if (audioCtx.state !== 'running') return false;
    unlocked = true;
    if (musicWanted && !musicRunning) {
      beginMusicScheduler();
    }
    return true;
  }

  function unlock() {
    if (disposed) return false;
    const audioCtx = ensureContext();
    if (!audioCtx) return false;

    try {
      // iOS Safari / Telegram WKWebView silent buffer unlock trick (once per context)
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

  function startMusic() {
    if (disposed) return false;
    musicWanted = true;
    if (ctx && unlocked && ctx.state === 'running') {
      beginMusicScheduler();
      return true;
    }
    return false;
  }

  function stopMusic() {
    musicWanted = false;
    musicRunning = false;
    if (musicTimer !== null) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
    currentMusicGainTarget = -1;
    currentMusicFilterTarget = -1;
    currentBassCutoffTarget = -1;
    if (ctx && musicGain && !disposed) {
      const t = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(t);
      musicGain.gain.setTargetAtTime(0, t, 0.04);
    }
  }

  function play(name, opts = {}) {
    if (disposed || muted || !name) return false;
    if (!ctx || !unlocked || ctx.state !== 'running') return false;
    if (typeof document !== 'undefined' && document.hidden) return false;

    const key = String(name).toLowerCase().trim();

    switch (key) {
      case 'shoot':
        return synthShot(opts);
      case 'pistol':
      case 'smg':
      case 'shotgun':
      case 'gold_minigun':
      case 'minigun':
      case 'flamethrower':
      case 'flame':
      case 'plasma_laser':
      case 'plasma':
      case 'laser':
      case 'rocket_launcher':
      case 'rocket':
        return synthShot({ ...(typeof opts === 'object' ? opts : {}), weaponId: key });

      case 'gate:hit':
        return synthGateHit(opts);
      case 'gate:flip':
        return synthGateFlip();
      case 'gate:trigger':
        return synthGateTrigger(opts);
      case 'gate:positive':
        return synthGateTrigger({ ...(typeof opts === 'object' ? opts : {}), positive: true });
      case 'gate:negative':
        return synthGateTrigger({ ...(typeof opts === 'object' ? opts : {}), positive: false });

      case 'barrel:hit':
        return synthBarrelHit(opts);
      case 'barrel:break':
        return synthBarrelBreak();

      case 'weapon:pickup':
        return synthWeaponPickup();
      case 'buff:trigger':
        return synthBuffTrigger();
      case 'drive:up':
      case 'drive':
        return synthDriveUp(opts);

      case 'enemy:hit':
        return synthEnemyHit();
      case 'enemy:kill':
        return synthEnemyKill(opts);

      case 'boss:spawn':
      case 'siren':
        return synthBossSpawn();
      case 'boss:hit':
        return synthBossHit();
      case 'boss:phase':
        return synthBossPhase();
      case 'boss:kill':
      case 'explosion':
        return synthBossKill();

      case 'player:hit':
        return synthPlayerHit();
      case 'squad:change':
        return synthSquadChange(opts);

      case 'level:complete':
      case 'victory':
      case 'win':
        return synthVictory();

      case 'game:over':
      case 'gameover':
      case 'lose':
        return synthGameOver();

      case 'game:start':
      case 'start':
        return synthGameStart();

      case 'ui:click':
      case 'click':
        return synthUiClick();

      case 'upgrade:buy':
      case 'buy':
        return synthUpgradeBuy();

      case 'coin':
        return synthCoin();

      default:
        return false;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    stopMusic();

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
      musicGain = null;
      musicFilter = null;
      bassDriveNode = null;
      bassFilterNode = null;
      bassBusGain = null;
      whiteNoiseBuffer = null;
      pinkNoiseBuffer = null;
      try {
        toClose.close().catch(() => {});
      } catch {
        // ignore close errors
      }
    }
  }

  // ---- Auto-wire to EventBus ----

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
      'shoot',
      'gate:hit',
      'gate:flip',
      'gate:trigger',
      'barrel:hit',
      'barrel:break',
      'enemy:hit',
      'enemy:kill',
      'boss:spawn',
      'boss:hit',
      'boss:phase',
      'boss:kill',
      'weapon:pickup',
      'buff:trigger',
      'drive:up',
      'player:hit',
      'level:complete',
      'game:over',
      'game:start',
    ];

    autoBoundEvents.forEach((ev) => {
      bindEvent(ev, (payload) => {
        play(ev, payload);
      });
    });
  }

  return {
    unlock,
    setMuted,
    toggleMute,
    startMusic,
    stopMusic,
    play,
    dispose,
  };
}
