import { VIEW_W, VIEW_H } from './math';

export interface PointerState {
  x: number;
  y: number;
  down: boolean;
}

/** full throw of the touch stick, in CSS px (screen space, so it feels the same at every stage scale) */
export const JOY_RADIUS = 48;
const JOY_DEADZONE = 5;

/** ox/oy are client (screen) coordinates; x/y are the -1..1 move vector. */
export interface JoystickState {
  active: boolean;
  id: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
}

const MOVE_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/**
 * Keyboard + mouse + touch input. Keyboard is the default movement scheme and
 * always wins over the optional mouse follow.
 */
export class InputManager {
  private keys = new Set<string>();
  dashQueued = false;
  pauseQueued = false;
  touchSeen = false;
  mouseFollow = false;

  pointer: PointerState = { x: VIEW_W / 2, y: VIEW_H / 2, down: false };
  joystick: JoystickState = { active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0 };

  /** Called with logical coordinates for canvas HUD buttons. */
  onCanvasTap: (x: number, y: number) => boolean = () => false;
  /** true while a finger on the screen should steer the ship (a run is live) */
  canDrag: () => boolean = () => true;
  onFirstInteraction: () => void = () => {};

  constructor(private canvas: HTMLCanvasElement) {
    this.attachKeyboard();
    this.attachPointer();
    this.attachTouch();
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private firstTouch(): void {
    this.onFirstInteraction();
  }

  private attachKeyboard(): void {
    window.addEventListener(
      'keydown',
      (e) => {
        const code = e.code;
        if (code === 'Space' || code.startsWith('Arrow') || MOVE_KEYS.has(code)) {
          // Required by CrazyGames: the page must not scroll while playing.
          e.preventDefault();
        }
        if (e.repeat) {
          if (MOVE_KEYS.has(code)) this.keys.add(code);
          return;
        }
        this.keys.add(code);
        if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
          this.dashQueued = true;
          this.onFirstInteraction();
        }
        if (code === 'KeyP' || code === 'Escape') this.pauseQueued = true;
        this.firstTouch();
      },
      { passive: false },
    );

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.joystick.active = false;
    });
  }

  private attachPointer(): void {
    const toLogical = (clientX: number, clientY: number) => {
      const r = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - r.left) / Math.max(1, r.width)) * VIEW_W,
        y: ((clientY - r.top) / Math.max(1, r.height)) * VIEW_H,
      };
    };

    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const p = toLogical(e.clientX, e.clientY);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      this.onFirstInteraction();
      const p = toLogical(e.clientX, e.clientY);
      this.pointer.x = p.x;
      this.pointer.y = p.y;
      this.pointer.down = true;
      if (e.button === 2) {
        this.dashQueued = true;
      } else if (e.button === 0) {
        this.onCanvasTap(p.x, p.y);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') return;
      this.pointer.down = false;
    });
  }

  private attachTouch(): void {
    const toLogical = (clientX: number, clientY: number) => {
      const r = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - r.left) / Math.max(1, r.width)) * VIEW_W,
        y: ((clientY - r.top) / Math.max(1, r.height)) * VIEW_H,
      };
    };

    // Listened on the window, not the canvas: on phones the letterbox bars and the area under a
    // portrait stage are where the thumb rests, so the whole screen is the stick.
    let tapStart = { t: 0, x: 0, y: 0 };
    let lastTap = { t: -1e9, x: 0, y: 0 };

    window.addEventListener(
      'touchstart',
      (e) => {
        this.touchSeen = true;
        const target = e.target as Element | null;
        // DOM buttons and modals keep their native tap -> click
        if (target?.closest?.('button, .screen, #ad-spinner')) return;
        this.onFirstInteraction();
        for (const t of Array.from(e.changedTouches)) {
          const p = toLogical(t.clientX, t.clientY);
          if (this.onCanvasTap(p.x, p.y)) continue; // canvas pause / mute buttons
          if (!this.canDrag() || this.joystick.active) continue;
          const now = performance.now();
          // double tap = dash, so one thumb can do everything
          if (now - lastTap.t < 300 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 70) {
            this.dashQueued = true;
            lastTap.t = -1e9;
          }
          tapStart = { t: now, x: t.clientX, y: t.clientY };
          this.joystick = { active: true, id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0 };
        }
        e.preventDefault();
      },
      { passive: false },
    );

    window.addEventListener(
      'touchmove',
      (e) => {
        const j = this.joystick;
        for (const t of Array.from(e.changedTouches)) {
          if (!j.active || t.identifier !== j.id) continue;
          let dx = t.clientX - j.ox;
          let dy = t.clientY - j.oy;
          let len = Math.hypot(dx, dy);
          if (len > JOY_RADIUS) {
            // the base follows the thumb, so reversing direction is always a short move
            j.ox += (dx / len) * (len - JOY_RADIUS);
            j.oy += (dy / len) * (len - JOY_RADIUS);
            dx = t.clientX - j.ox;
            dy = t.clientY - j.oy;
            len = JOY_RADIUS;
          }
          j.x = len < JOY_DEADZONE ? 0 : dx / JOY_RADIUS;
          j.y = len < JOY_DEADZONE ? 0 : dy / JOY_RADIUS;
          e.preventDefault();
        }
      },
      { passive: false },
    );

    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (!this.joystick.active || t.identifier !== this.joystick.id) continue;
        const now = performance.now();
        if (now - tapStart.t < 220 && Math.hypot(t.clientX - tapStart.x, t.clientY - tapStart.y) < 16) {
          lastTap = { t: now, x: t.clientX, y: t.clientY };
        }
        this.joystick.active = false;
        this.joystick.x = 0;
        this.joystick.y = 0;
        this.joystick.id = -1;
      }
    };
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
  }

  getMove(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;

    if (x === 0 && y === 0 && this.joystick.active) {
      x = this.joystick.x;
      y = this.joystick.y;
    }

    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  private isPointerFresh(): boolean {
    return this.pointer.x !== VIEW_W / 2 || this.pointer.y !== VIEW_H / 2;
  }

  /** Keyboard/joystick vector only; mouse follow is resolved by the game. */
  getRawMove(): { x: number; y: number } {
    return this.getMove();
  }

  consumeDash(): boolean {
    if (!this.dashQueued) return false;
    this.dashQueued = false;
    return true;
  }

  consumePause(): boolean {
    if (!this.pauseQueued) return false;
    this.pauseQueued = false;
    return true;
  }

  clearQueue(): void {
    this.dashQueued = false;
    this.pauseQueued = false;
  }
}
