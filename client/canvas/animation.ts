// Animation frame counter — independent of events, keeps office alive

export class AnimationClock {
  private frame = 0;
  private lastTime = 0;
  private fps = 30;
  private running = false;
  private callback: ((frame: number) => void) | null = null;
  private rafId: number | null = null;

  start(callback: (frame: number) => void) {
    this.callback = callback;
    this.running = true;
    this.lastTime = performance.now();
    this.tick(this.lastTime);
  }

  stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  getFrame(): number {
    return this.frame;
  }

  private tick = (now: number) => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.tick);

    const elapsed = now - this.lastTime;
    if (elapsed < 1000 / this.fps) return;

    this.lastTime = now - (elapsed % (1000 / this.fps));
    this.frame++;
    this.callback?.(this.frame);
  };
}
