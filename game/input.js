// Sunset Strikers — input.js
// Keyboard and mouse state, kept apart from the game rules so the rest of
// the code asks this module questions ("is the player moving left?") instead
// of reading events itself.
//
// Keyboard: WASD or arrow keys to move, Shift to sprint, Space or J to shoot,
// K or X to pass, Tab or Q to switch player, P to pause, M to mute, R to
// restart after full time, Enter to kick off.
// Mouse: click anywhere on the pitch — a click near the opponent's goal
// shoots there, any other click passes towards the clicked spot.

export class InputState {
  constructor(canvas) {
    this.canvas = canvas;
    this.keysDown = new Set();
    this.pressedKeys = new Set(); // keys pressed since the last consume
    this.mouseClick = null; // {x, y} in canvas pixels, consumed by the game
    this.mousePosition = { x: 0, y: 0 };

    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressedKeys.add(key);
      this.keysDown.add(key);
    });
    window.addEventListener('keyup', (event) => {
      this.keysDown.delete(event.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keysDown.clear();
    });
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mousePosition.x = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mousePosition.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('mousedown', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseClick = {
        x: (event.clientX - rect.left) * (canvas.width / rect.width),
        y: (event.clientY - rect.top) * (canvas.height / rect.height),
      };
    });
  }

  // True while the key is held down.
  isHeld(key) {
    return this.keysDown.has(key.toLowerCase());
  }

  // True once per physical press; the press is consumed by reading it.
  wasPressed(key) {
    const wanted = key.toLowerCase();
    if (this.pressedKeys.has(wanted)) {
      this.pressedKeys.delete(wanted);
      return true;
    }
    return false;
  }

  // True when any of the given keys was pressed since the last check.
  wasAnyPressed(keys) {
    return keys.some((key) => this.wasPressed(key));
  }

  // The movement direction from WASD / arrow keys, normalised, or null.
  moveDirection() {
    let x = 0;
    let y = 0;
    if (this.isHeld('a') || this.isHeld('arrowleft')) x -= 1;
    if (this.isHeld('d') || this.isHeld('arrowright')) x += 1;
    if (this.isHeld('w') || this.isHeld('arrowup')) y -= 1;
    if (this.isHeld('s') || this.isHeld('arrowdown')) y += 1;
    if (x === 0 && y === 0) return null;
    const length = Math.hypot(x, y);
    return { x: x / length, y: y / length };
  }

  isSprinting() {
    return this.isHeld('shift');
  }

  // The latest mouse click, consumed on read (null when there is none).
  takeMouseClick() {
    const click = this.mouseClick;
    this.mouseClick = null;
    return click;
  }

  // Forget one-off presses (used when the game changes state).
  clearPressed() {
    this.pressedKeys.clear();
  }
}
