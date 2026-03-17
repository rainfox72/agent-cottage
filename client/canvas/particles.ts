// Particle effects system — spawn bursts, despawn bursts, completion rings
// Self-contained, driven from animation loop, visually secondary

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  alpha: number;
  color: string;
}

interface ParticleEffect {
  particles: Particle[];
  startTime: number;
  duration: number;
  type: 'burst' | 'ring';
}

const MAX_CONCURRENT_EFFECTS = 6;  // Phase 12: raised from 3
const activeEffects: ParticleEffect[] = [];

/** Spawn burst: 8-12 pixels burst outward from position */
export function emitSpawnBurst(x: number, y: number, color: string): void {
  if (activeEffects.length >= MAX_CONCURRENT_EFFECTS) return;
  const count = 8 + Math.floor(Math.random() * 5);
  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
    const speed = 3 + Math.random() * 5;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      alpha: 1,
      color,
    });
  }
  activeEffects.push({ particles, startTime: Date.now(), duration: 300, type: 'burst' });
}

/** Despawn burst: particles converge inward (sub-agents only) */
export function emitDespawnBurst(x: number, y: number, color: string): void {
  if (activeEffects.length >= MAX_CONCURRENT_EFFECTS) return;
  const count = 8 + Math.floor(Math.random() * 5);
  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count;
    const dist = 6 + Math.random() * 4;
    particles.push({
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist,
      vx: -Math.cos(angle) * dist / 0.3,
      vy: -Math.sin(angle) * dist / 0.3,
      alpha: 1,
      color,
    });
  }
  activeEffects.push({ particles, startTime: Date.now(), duration: 300, type: 'burst' });
}

/** Completion ring: expanding arc in agent's identity color */
export function emitCompletionRing(x: number, y: number, color: string): void {
  if (activeEffects.length >= MAX_CONCURRENT_EFFECTS) return;
  activeEffects.push({
    particles: [{ x, y, vx: 0, vy: 0, alpha: 0.6, color }],
    startTime: Date.now(),
    duration: 400,
    type: 'ring',
  });
}

/** Draw all active particle effects. Call after agents, before foreground overlays. */
export function drawParticles(ctx: CanvasRenderingContext2D): void {
  const now = Date.now();
  let i = activeEffects.length;
  while (i--) {
    const effect = activeEffects[i];
    const elapsed = now - effect.startTime;
    const t = Math.min(elapsed / effect.duration, 1);

    if (t >= 1) {
      activeEffects.splice(i, 1);
      continue;
    }

    if (effect.type === 'ring') {
      const p = effect.particles[0];
      const radius = 4 + 8 * t;
      ctx.save();
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = p.alpha * (1 - t);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    // Normal particle burst
    ctx.save();
    for (const p of effect.particles) {
      const px = p.x + p.vx * t;
      const py = p.y + p.vy * t;
      ctx.globalAlpha = p.alpha * (1 - t);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
    }
    ctx.restore();
  }
}

export function resetParticles(): void {
  activeEffects.length = 0;
}
