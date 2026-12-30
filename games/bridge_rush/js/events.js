// Bridge Rush — Lightweight Pub/Sub Event Bus

export const EVENTS = Object.freeze({
  SHOOT: 'shoot',
  GATE_HIT: 'gate:hit',
  GATE_FLIP: 'gate:flip',
  GATE_TRIGGER: 'gate:trigger',
  BARREL_HIT: 'barrel:hit',
  BARREL_BREAK: 'barrel:break',
  ENEMY_HIT: 'enemy:hit',
  ENEMY_KILL: 'enemy:kill',
  BOSS_SPAWN: 'boss:spawn',
  BOSS_HIT: 'boss:hit',
  BOSS_PHASE: 'boss:phase',
  BOSS_SUMMON: 'boss:summon',
  BOSS_KILL: 'boss:kill',
  SQUAD_CHANGE: 'squad:change',
  WEAPON_PICKUP: 'weapon:pickup',
  BUFF_TRIGGER: 'buff:trigger',
  DRIVE_UP: 'drive:up',
  PLAYER_HIT: 'player:hit',
  LEVEL_COMPLETE: 'level:complete',
  GAME_OVER: 'game:over',
  GAME_START: 'game:start',
  SHAKE: 'shake',
  POPUP: 'popup',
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
    for (let i = 0; i < snapshot.length; i++) {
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
