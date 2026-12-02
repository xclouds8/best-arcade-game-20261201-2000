// Keyboard + pointer input. Tracks held movement keys, edge-triggered dash / confirm,
// and the last pointer position (click dashes toward it). No input ever reaches the
// game except through this module's snapshot.
const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas, onConfirm, onDash, onPause) {
  const held = new Set();
  const pointer = { x: 0, y: 0, down: false };
  let dashQueued = false;
  let confirmQueued = false;
  let pauseQueued = false;
  let cashInQueued = false;

  function isMove(code) {
    return Object.prototype.hasOwnProperty.call(MOVE_KEYS, code);
  }

  window.addEventListener('keydown', (e) => {
    if (isMove(e.code)) {
      held.add(e.code);
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyP') {
      if (!e.repeat) pauseQueued = true;
      return;
    }
    if (e.code === 'KeyC') {
      if (!e.repeat) cashInQueued = true;
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        dashQueued = true;
        confirmQueued = true;
      }
      return;
    }
    if (e.code === 'Enter') {
      if (!e.repeat) confirmQueued = true;
    }
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
  });
  window.addEventListener('blur', () => held.clear());

  function canvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1280,
      y: ((e.clientY - rect.top) / rect.height) * 720,
    };
  }
  canvas.addEventListener('pointerdown', (e) => {
    const p = canvasPoint(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    dashQueued = true;
    confirmQueued = true;
  });
  canvas.addEventListener('pointerup', () => {
    pointer.down = false;
  });

  return {
    // Normalised move direction from held keys, {x, y} each in -1..1.
    moveVector() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const v = MOVE_KEYS[code];
        if (v) {
          x += v[0];
          y += v[1];
        }
      }
      const len = Math.hypot(x, y);
      if (len > 0) {
        x /= len;
        y /= len;
      }
      return { x, y };
    },
    pointer: { ...pointer },
    // Consume one queued dash (SPACE or click). Returns the pointer target for a click-dash.
    takeDash() {
      if (!dashQueued) return null;
      dashQueued = false;
      return { x: pointer.x, y: pointer.y, fromPointer: pointer.down };
    },
    takeConfirm() {
      if (!confirmQueued) return false;
      confirmQueued = false;
      return true;
    },
    // Consume one queued cash-in (C key). Returns true when C was pressed.
    takeCashIn() {
      if (!cashInQueued) return false;
      cashInQueued = false;
      return true;
    },
    // Called by the game loop so queued edges fire exactly once per frame.
    pump() {
      if (dashQueued) {
        dashQueued = false;
        onDash({ x: pointer.x, y: pointer.y });
      }
      if (confirmQueued) {
        confirmQueued = false;
        onConfirm();
      }
      if (pauseQueued) {
        pauseQueued = false;
        if (onPause) onPause();
      }
    },
  };
}
