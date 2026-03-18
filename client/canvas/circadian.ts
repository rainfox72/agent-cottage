// Circadian lighting system — time-of-day atmosphere
// Syncs to user's local clock, applies tint overlay + lamp scaling

interface CircadianPhase {
  name: string;
  startHour: number;
  tintColor: string;
  tintAlpha: number;
}

const PHASES: CircadianPhase[] = [
  { name: 'dawn',    startHour: 6,    tintColor: '#ffb854', tintAlpha: 0.12 },
  { name: 'day',     startHour: 9,    tintColor: '#ffffff', tintAlpha: 0.03 },
  { name: 'golden',  startHour: 15.5, tintColor: '#ff7043', tintAlpha: 0.15 },
  { name: 'evening', startHour: 19,   tintColor: '#4a4e69', tintAlpha: 0.20 },
  { name: 'night',   startHour: 22,   tintColor: '#1a1a2e', tintAlpha: 0.28 },
];

// Transition window in hours (smooth lerp between phases)
const TRANSITION_HOURS = 0.5;

function getCurrentHour(): number {
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60;
}

function getPhaseIndex(hour: number): number {
  for (let i = PHASES.length - 1; i >= 0; i--) {
    if (hour >= PHASES[i].startHour) return i;
  }
  return PHASES.length - 1; // Before dawn = night
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function lerpColor(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

export interface CircadianState {
  phaseName: string;
  tintR: number;
  tintG: number;
  tintB: number;
  tintAlpha: number;
  lampMultiplier: number;     // 1.0 = day, up to 2.0 at night
  skyColor: string;           // for window rendering
  isNight: boolean;
  transitionProgress: number; // 0 = fully current phase, 1 = fully next
}

export function getCircadianState(): CircadianState {
  const hour = getCurrentHour();
  const idx = getPhaseIndex(hour);
  const phase = PHASES[idx];
  const nextIdx = (idx + 1) % PHASES.length;
  const nextPhase = PHASES[nextIdx];

  // Calculate transition progress
  let nextStart = nextPhase.startHour;
  if (nextStart <= phase.startHour) nextStart += 24; // wrap around midnight

  const transitionStart = nextStart - TRANSITION_HOURS;
  let adjustedHour = hour;
  if (hour < phase.startHour) adjustedHour += 24;

  let t = 0; // 0 = fully current phase, 1 = fully next phase
  if (adjustedHour >= transitionStart) {
    t = Math.min(1, (adjustedHour - transitionStart) / TRANSITION_HOURS);
  }

  const colorA = hexToRgb(phase.tintColor);
  const colorB = hexToRgb(nextPhase.tintColor);
  const [r, g, b] = lerpColor(colorA, colorB, t);
  const alpha = phase.tintAlpha + (nextPhase.tintAlpha - phase.tintAlpha) * t;

  // Lamp multiplier: 1.0 during day, scaling up at evening/night
  let lampMultiplier = 1.0;
  if (phase.name === 'evening' || nextPhase.name === 'evening') {
    lampMultiplier = 1.0 + (0.5 * (phase.name === 'evening' ? 1 : t));
  }
  if (phase.name === 'night') lampMultiplier = 2.0;
  if (phase.name === 'evening' && nextPhase.name === 'night') {
    lampMultiplier = 1.5 + 0.5 * t;
  }

  // Sky color for window
  let skyColor: string;
  const isNight = phase.name === 'night' || (phase.name === 'evening' && t > 0.7);
  if (phase.name === 'dawn') skyColor = '#ffd699';
  else if (phase.name === 'day') skyColor = '#87ceeb';
  else if (phase.name === 'golden') skyColor = '#e8a050';
  else if (phase.name === 'evening') skyColor = '#2d2b55';
  else skyColor = '#0a0a1e';

  return {
    phaseName: phase.name,
    tintR: r, tintG: g, tintB: b,
    tintAlpha: alpha,
    lampMultiplier,
    skyColor,
    isNight,
    transitionProgress: t,
  };
}

/** Draw the circadian tint overlay. Call after bgCache blit, before dynamic elements. */
export function drawCircadianOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, state: CircadianState): void {
  if (state.tintAlpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = state.tintAlpha;
  ctx.fillStyle = `rgb(${state.tintR},${state.tintG},${state.tintB})`;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Draw sunbeam light strips from window onto floor (morning/golden hour only) */
export function drawSunbeams(
  ctx: CanvasRenderingContext2D,
  windowX: number, windowBottomY: number,
  state: CircadianState,
): void {
  if (state.phaseName !== 'dawn' && state.phaseName !== 'golden') return;

  const beamColor = state.phaseName === 'dawn' ? '#ffb854' : '#ff9040';
  const beamAlpha = state.phaseName === 'dawn' ? 0.08 : 0.06;

  ctx.save();
  ctx.globalAlpha = beamAlpha;
  ctx.fillStyle = beamColor;

  // 3 angled light strips falling from window onto floor
  for (let i = 0; i < 3; i++) {
    const stripX = windowX + 8 + i * 16;
    const stripW = 6;
    const stripH = 40 + i * 8;
    // Slight diagonal — shift X as Y increases
    ctx.beginPath();
    ctx.moveTo(stripX, windowBottomY);
    ctx.lineTo(stripX + stripW, windowBottomY);
    ctx.lineTo(stripX + stripW + 4, windowBottomY + stripH);
    ctx.lineTo(stripX + 4, windowBottomY + stripH);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}
