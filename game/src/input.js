// Keyboard and mouse input. Keys drive the car the usual way; holding the
// left mouse button also drives — the car steers toward the pointer and
// accelerates — and the right button brakes, so the game plays with the
// mouse alone. Clicks are queued in view coordinates for the menus.

import { VIEW } from './config.js';

const DRIVE_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight',
]);

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const clicks = [];
  const pointer = { x: VIEW.width / 2, y: VIEW.height / 2, down: false, rightDown: false, seen: false };

  function toViewCoordinates(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (DRIVE_KEYS.has(event.code)) event.preventDefault();
    if (!keys.has(event.code)) pressed.add(event.code);
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
    pointer.down = false;
    pointer.rightDown = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const point = toViewCoordinates(event);
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.seen = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = toViewCoordinates(event);
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.seen = true;
    if (event.button === 0) {
      pointer.down = true;
      clicks.push({ x: point.x, y: point.y });
    }
    if (event.button === 2) pointer.rightDown = true;
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) pointer.down = false;
    if (event.button === 2) pointer.rightDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function wasPressed(code) {
    if (!pressed.has(code)) return false;
    pressed.delete(code);
    return true;
  }

  function clearPressed() {
    pressed.clear();
  }

  function takeClicks() {
    return clicks.splice(0, clicks.length);
  }

  /**
   * The drive input for this frame. carScreen is the player car's position
   * in view coordinates, used to turn pointer offset into steering.
   */
  function readDriveInput(carScreen) {
    let steer = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) steer -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) steer += 1;
    let throttle = keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0;
    let brake = keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0;
    const handbrake = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');

    if (pointer.down && carScreen) {
      throttle = 1;
      steer = Math.max(-1, Math.min(1, (pointer.x - carScreen.x) / 130));
    }
    if (pointer.rightDown) {
      brake = 1;
      throttle = 0;
    }
    return { steer, throttle, brake, handbrake };
  }

  return { keys, pointer, wasPressed, clearPressed, takeClicks, readDriveInput };
}
