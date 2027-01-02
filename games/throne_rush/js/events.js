// Война за трон (Throne Rush) — Lightweight Pub/Sub Event Bus

export const EVENTS = Object.freeze({
  GAME_START: 'game:start',
  GAME_PAUSE: 'game:pause',
  GAME_RESUME: 'game:resume',
  GAME_VICTORY: 'game:victory',
  GAME_OVER: 'game:over',
  WAVE_START: 'wave:start',
  WAVE_CLEAR: 'wave:clear',
  BOSS_SPAWN: 'boss:spawn',
  BOSS_HIT: 'boss:hit',
  BOSS_KILL: 'boss:kill',
  COIN_SPAWN: 'coin:spawn',
  COIN_COLLECT: 'coin:collect',
  PAD_COIN_IN: 'pad:coin_in',
  PAD_BUILT: 'pad:built',
  PAD_UPGRADED: 'pad:upgraded',
  KEEP_HIT: 'keep:hit',
  KING_HIT: 'king:hit',
  KING_CLEAVE: 'king:cleave',
  KING_WHIRLWIND: 'king:whirlwind',
  ARROW_FIRE: 'arrow:fire',
  CATAPULT_BOOM: 'catapult:boom',
  ENEMY_KILL: 'enemy:kill',
});

export function createEventBus() {
  const listeners = new Map();

  function on(event, handler) {
    if (typeof event !== 'string' || typeof handler !== 'function') {
      return () => {};
    }
    let set = listeners.get(event);
    if (!set) {
      set = new Set();
      listeners.set(event, set);
    }
    set.add(handler);
    return () => off(event, handler);
  }

  function once(event, handler) {
    if (typeof event !== 'string' || typeof handler !== 'function') {
      return () => {};
    }
    const wrapper = (...args) => {
      off(event, wrapper);
      handler(...args);
    };
    return on(event, wrapper);
  }

  function off(event, handler) {
    if (typeof event !== 'string') return;
    if (handler === undefined) {
      listeners.delete(event);
      return;
    }
    const set = listeners.get(event);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) {
      listeners.delete(event);
    }
  }

  function emit(event, ...args) {
    const set = listeners.get(event);
    if (!set || set.size === 0) return;
    const snapshot = Array.from(set);
    for (let i = 0; i < snapshot.length; i += 1) {
      try {
        snapshot[i](...args);
      } catch (err) {
        console.error(`[EventBus] listener error for "${event}":`, err);
      }
    }
  }

  function clear(event) {
    if (typeof event === 'string') {
      listeners.delete(event);
    } else {
      listeners.clear();
    }
  }

  return { on, once, off, emit, clear };
}
