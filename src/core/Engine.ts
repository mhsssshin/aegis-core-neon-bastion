import { MAX_FRAME_DT, FIXED_DT, VIEW_H, VIEW_W } from './math';

/**
 * Fixed-timestep game loop with a 16:9 logical stage.
 *
 * Physics, movement and cooldowns all advance in FIXED_DT slices through an
 * accumulator, so a 60Hz, 144Hz or 165Hz display plays at exactly the same
 * speed. The frame delta is capped at MAX_FRAME_DT so returning from a
 * background tab cannot teleport the player.
 */
export class Engine {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;

  onUpdate: (dt: number) => void = () => {};
  onRender: () => void = () => {};

  paused = false;
  pausedForAd = false;
  hitStopMs = 0;
  shakeEnabled = true;

  /** Seconds of simulated game time. */
  gameTime = 0;
  /** Wall-clock seconds since the loop started (for debugging/QA). */
  wallTime = 0;
  fps = 0;

  private raf = 0;
  private running = false;
  private last = 0;
  private acc = 0;
  private frames = 0;
  private fpsClock = 0;
  private backing = 1;

  private shakeAmp = 0;
  private shakeDecay = 6;
  shakeX = 0;
  shakeY = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
    this.ctx = ctx;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => this.resize());
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => this.resize());
      ro.observe(canvas);
    }
  }

  /** Match the backing store to the on-screen size for crisp vector text. */
  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = rect.width || VIEW_W;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Cap the backing store so huge full-screen windows stay at 60fps while
    // still being crisp at 1080p and on high-DPI laptops.
    const q = Math.max(1, Math.min(1.5, (cssW / VIEW_W) * dpr));
    if (Math.abs(q - this.backing) > 0.01) {
      this.backing = q;
      this.canvas.width = Math.round(VIEW_W * q);
      this.canvas.height = Math.round(VIEW_H * q);
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = 0;
    this.acc = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  pause(): void {
    this.paused = true;
    this.acc = 0;
  }

  resume(): void {
    this.paused = false;
    this.acc = 0;
    this.last = 0;
  }

  pauseForAd(): void {
    this.pausedForAd = true;
    this.acc = 0;
  }

  resumeFromAd(): void {
    this.pausedForAd = false;
    this.acc = 0;
    this.last = 0;
  }

  /** Brief freeze-frame for heavy impacts (elite/boss kills, crits). */
  freeze(ms: number): void {
    this.hitStopMs = Math.max(this.hitStopMs, ms);
  }

  shake(power: number, duration = 0.35): void {
    if (!this.shakeEnabled) return;
    this.shakeAmp = Math.min(26, Math.max(this.shakeAmp, power));
    this.shakeDecay = 3 / Math.max(0.1, duration);
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);

    if (!this.last) this.last = now;
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!isFinite(dt) || dt < 0) dt = 0;
    if (dt > MAX_FRAME_DT) dt = MAX_FRAME_DT;

    this.wallTime += dt;
    this.frames++;
    if (this.wallTime - this.fpsClock >= 0.5) {
      this.fps = Math.round(this.frames / (this.wallTime - this.fpsClock));
      this.frames = 0;
      this.fpsClock = this.wallTime;
    }

    if (this.hitStopMs > 0) {
      this.hitStopMs = Math.max(0, this.hitStopMs - dt * 1000);
    } else if (!this.paused && !this.pausedForAd) {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= FIXED_DT && steps < 5) {
        this.onUpdate(FIXED_DT);
        this.gameTime += FIXED_DT;
        this.acc -= FIXED_DT;
        steps++;
      }
      // If the machine cannot keep up, drop the backlog instead of spiralling.
      if (steps === 5) this.acc = 0;
    }

    if (this.shakeAmp > 0.05) {
      this.shakeAmp = Math.max(0, this.shakeAmp - this.shakeAmp * this.shakeDecay * dt - dt * 2);
      const a = this.shakeAmp;
      this.shakeX = (Math.random() * 2 - 1) * a;
      this.shakeY = (Math.random() * 2 - 1) * a;
    } else {
      this.shakeAmp = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    this.render();
  };

  private render(): void {
    const ctx = this.ctx;
    const q = this.backing;
    ctx.setTransform(q, 0, 0, q, 0, 0);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    if (this.shakeX || this.shakeY) ctx.translate(this.shakeX, this.shakeY);
    this.onRender();
    ctx.restore();
  }
}
