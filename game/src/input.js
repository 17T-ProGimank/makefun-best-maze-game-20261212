// Keyboard + mouse input. Held directions are tracked as a stack so the
// most recently pressed key wins; clicks become auto-walk requests (or
// tool-card presses, which main.js routes before tile clicks).
// Tool keys: Q echo ping, F flare, C chalk, R recall rope.

const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas, handlers) {
  const held = []; // codes, most recent last
  const state = {
    sprint: false,
    direction() {
      for (let i = held.length - 1; i >= 0; i--) {
        if (KEY_DIRS[held[i]]) return KEY_DIRS[held[i]];
      }
      return null;
    },
  };

  window.addEventListener('keydown', (e) => {
    if (KEY_DIRS[e.code] || e.code === 'Space') e.preventDefault();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.sprint = true;
    if (KEY_DIRS[e.code] && !held.includes(e.code)) held.push(e.code);
    if (!e.repeat) handlers.onKey(e.code);
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.sprint = false;
    const i = held.indexOf(e.code);
    if (i >= 0) held.splice(i, 1);
  });
  window.addEventListener('blur', () => { held.length = 0; state.sprint = false; });

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    handlers.onClick(x, y);
  });

  return state;
}
