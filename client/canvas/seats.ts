// Seat registry — client-only occupancy state for sub-agents and idle primaries
// No server events or WebSocket changes needed (per Codex review)

import type { AgentStatus } from '@shared/types';
import { WORKSTATIONS } from './layout';
import { isWalking, getWalkPosition } from './movement';
import { getPoiPositionOverride } from './idleLife';

export type SeatType = 'aux' | 'table' | 'round' | 'sofa';
export type Facing = 'north' | 'south';

export interface Seat {
  id: string;
  type: SeatType;
  x: number;       // world-space X for agent position
  y: number;       // world-space Y for agent position
  facing: Facing;
  occupantId: string | null;
}

// ── All 16 seats ──

function createSeats(): Seat[] {
  return [
    // Aux desk seats (4) — paired face-to-face, agents face toward their desk's monitor
    // Pair 1 left: agent below desk A (y=135), faces north toward monitor
    { id: 'aux-1', type: 'aux', x: 65 + 14,  y: 153, facing: 'north', occupantId: null },
    // Pair 1 left: agent above desk B (y=159), faces south toward monitor
    { id: 'aux-2', type: 'aux', x: 65 + 14,  y: 147, facing: 'south', occupantId: null },
    // Pair 2 right: agent below desk C (y=135), faces north
    { id: 'aux-3', type: 'aux', x: 230 + 14, y: 153, facing: 'north', occupantId: null },
    // Pair 2 right: agent above desk D (y=159), faces south
    { id: 'aux-4', type: 'aux', x: 230 + 14, y: 147, facing: 'south', occupantId: null },

    // Shared table seats (6) — 3 top, 3 bottom
    { id: 'table-1', type: 'table', x: 150, y: 190, facing: 'south', occupantId: null },
    { id: 'table-2', type: 'table', x: 172, y: 190, facing: 'south', occupantId: null },
    { id: 'table-3', type: 'table', x: 194, y: 190, facing: 'south', occupantId: null },
    { id: 'table-4', type: 'table', x: 150, y: 228, facing: 'north', occupantId: null },
    { id: 'table-5', type: 'table', x: 172, y: 228, facing: 'north', occupantId: null },
    { id: 'table-6', type: 'table', x: 194, y: 228, facing: 'north', occupantId: null },

    // Round table seats (4) — diagonal positions (per Gemini R2)
    { id: 'round-nw', type: 'round', x: 380, y: 148, facing: 'south', occupantId: null },
    { id: 'round-ne', type: 'round', x: 420, y: 148, facing: 'south', occupantId: null },
    { id: 'round-sw', type: 'round', x: 380, y: 176, facing: 'north', occupantId: null },
    { id: 'round-se', type: 'round', x: 420, y: 176, facing: 'north', occupantId: null },

    // Sofa seats (2) — agent sits within sofa cushion area (sofa y=210, h=14)
    { id: 'sofa-1', type: 'sofa', x: 42, y: 213, facing: 'south', occupantId: null },
    { id: 'sofa-2', type: 'sofa', x: 56, y: 213, facing: 'south', occupantId: null },
  ];
}

let seats: Seat[] = createSeats();

// ── Working status helper ──

const WORKING_STATUSES: AgentStatus[] = ['typing', 'reading', 'waiting', 'blocked'];
export const isWorking = (status: AgentStatus) => WORKING_STATUSES.includes(status);

// ── Biased random weights ──

const SEAT_WEIGHTS: Record<SeatType, number> = {
  aux: 3,
  table: 2,
  round: 2,
  sofa: 0,  // excluded from normal selection
};

// ── Assignment functions ──

/** Assign a sub-agent to a seat using biased random selection */
export function assignSubAgentSeat(agentId: string): Seat | null {
  // Enforce invariant: release any existing seat first
  releaseSeat(agentId);

  // Build weighted pool from free non-sofa seats
  const free = seats.filter(s => s.type !== 'sofa' && !s.occupantId);
  if (free.length > 0) {
    const weighted = free.map(s => ({ seat: s, weight: SEAT_WEIGHTS[s.type] }));
    const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0);
    let roll = Math.random() * totalWeight;
    for (const { seat, weight } of weighted) {
      roll -= weight;
      if (roll <= 0) {
        seat.occupantId = agentId;
        return seat;
      }
    }
    // Rounding fallback
    const last = weighted[weighted.length - 1].seat;
    last.occupantId = agentId;
    return last;
  }

  // Overflow: try sofa seats (all 14 work seats full)
  const overflow = seats.filter(s => s.type === 'sofa' && !s.occupantId);
  if (overflow.length > 0) {
    overflow[0].occupantId = agentId;
    return overflow[0];
  }

  return null; // No seat available — fall back to parent-relative offset
}

// ── Huddle relocation ──

/** Assign agents sharing a workflowId to adjacent shared-table seats */
export function reconcileHuddle(agentIds: string[]): void {
  if (agentIds.length < 2) return;

  // Use symmetric facing pairs for collaboration signal
  const huddleSeats = seats.filter(s => s.type === 'table' || s.type === 'round');
  // Find facing pairs (same x or nearby, opposite facing)
  const facingPairs: [Seat, Seat][] = [];
  const tableSeats = huddleSeats.filter(s => s.type === 'table');
  for (let i = 0; i < tableSeats.length; i++) {
    for (let j = i + 1; j < tableSeats.length; j++) {
      if (tableSeats[i].x === tableSeats[j].x && tableSeats[i].facing !== tableSeats[j].facing) {
        facingPairs.push([tableSeats[i], tableSeats[j]]);
      }
    }
  }

  // Assign agents to huddle seats (release existing seats first)
  let assigned = 0;
  for (const agentId of agentIds) {
    if (assigned >= huddleSeats.length) break;
    // Find a free huddle seat (prefer facing pairs first)
    const freePair = facingPairs.find(([a, b]) => !a.occupantId && !b.occupantId);
    if (freePair && assigned < agentIds.length - 1) {
      releaseSeat(agentId);
      freePair[0].occupantId = agentId;
      assigned++;
      const nextAgent = agentIds[assigned];
      if (nextAgent) {
        releaseSeat(nextAgent);
        freePair[1].occupantId = nextAgent;
        assigned++;
      }
    } else {
      const freeSeat = huddleSeats.find(s => !s.occupantId);
      if (freeSeat) {
        releaseSeat(agentId);
        freeSeat.occupantId = agentId;
        assigned++;
      }
    }
  }
}

/** Release all huddle seats for agents returning to desks */
export function releaseHuddle(agentIds: string[]): void {
  for (const agentId of agentIds) {
    const seat = seats.find(s => s.occupantId === agentId && (s.type === 'table' || s.type === 'round'));
    if (seat) seat.occupantId = null;
  }
}

const IDLE_COUCH_THRESHOLD_MS = 60_000; // 60 seconds before moving to couch

/** Reconcile primary agent idle/blocked ↔ working transitions */
export function reconcileIdlePrimary(agentId: string, status: AgentStatus, lastEventAt?: number): void {
  const heldSofa = seats.find(s => s.occupantId === agentId && s.type === 'sofa');

  if (status === 'blocked') {
    // Blocked → move to sofa immediately (no threshold — user must act)
    if (!heldSofa) {
      const freeSofa = seats.find(s => s.type === 'sofa' && !s.occupantId);
      if (freeSofa) freeSofa.occupantId = agentId;
    }
  } else if (status === 'idle') {
    // Idle → move to sofa only after sustained period
    const idleDuration = lastEventAt ? (Date.now() - lastEventAt) : 0;
    if (!heldSofa && idleDuration >= IDLE_COUCH_THRESHOLD_MS) {
      const freeSofa = seats.find(s => s.type === 'sofa' && !s.occupantId);
      if (freeSofa) freeSofa.occupantId = agentId;
    }
  } else {
    // Any working status → return to desk immediately
    if (heldSofa) {
      heldSofa.occupantId = null;
    }
    // Also release any huddle seat — working agent returns to canonical desk
    const heldHuddle = seats.find(s => s.occupantId === agentId && (s.type === 'table' || s.type === 'round'));
    if (heldHuddle) {
      heldHuddle.occupantId = null;
    }
  }
}

/** Release any seat held by an agent */
export function releaseSeat(agentId: string): void {
  const seat = seats.find(s => s.occupantId === agentId);
  if (seat) seat.occupantId = null;
}

/** Reset all seats (simulation reset) */
export function resetSeats(): void {
  seats = createSeats();
}

/** Get the seat for an agent (or null) */
export function getSeatForAgent(agentId: string): Seat | null {
  return seats.find(s => s.occupantId === agentId) || null;
}

/** Get all seats (for debugging/rendering) */
export function getAllSeats(): readonly Seat[] {
  return seats;
}

// ── Derived render position ──

export interface AgentRenderPosition {
  x: number;
  y: number;
  facing: Facing;
  seatType: SeatType | 'desk';
}

/** Get agent's current visual position based on walk state, seat, or primary desk */
export function getAgentRenderPosition(
  agentId: string,
  _agentKind: 'primary' | 'sub',
  _agentStatus: AgentStatus,
): AgentRenderPosition {
  // Walking agent — return interpolated position
  const walkPos = getWalkPosition(agentId);
  if (walkPos) {
    return { x: walkPos.x, y: walkPos.y, facing: walkPos.facing, seatType: 'desk' };
  }

  // POI dwell override — agent is at a POI, not at their seat
  const poiPos = getPoiPositionOverride(agentId);
  if (poiPos) {
    return { x: poiPos.x, y: poiPos.y, facing: 'south', seatType: 'desk' };
  }

  // Check if agent has a seat assignment
  const seat = getSeatForAgent(agentId);
  if (seat) {
    // Sub-agent micro-fidget when idle
    if (_agentKind === 'sub' && _agentStatus === 'idle') {
      const hash = agentId.charCodeAt(agentId.length - 1) || 0;
      const fidgetX = Math.sin(Date.now() / 2000 + hash) * 1.5;
      const fidgetY = Math.cos(Date.now() / 3000 + hash) * 1;
      return {
        x: seat.x + Math.round(fidgetX),
        y: seat.y + Math.round(fidgetY),
        facing: seat.facing,
        seatType: seat.type,
      };
    }
    return { x: seat.x, y: seat.y, facing: seat.facing, seatType: seat.type };
  }

  // Primary agent at own desk (default)
  const ws = WORKSTATIONS[agentId];
  if (ws) {
    return { x: ws.agentX, y: ws.agentY, facing: 'south', seatType: 'desk' };
  }

  // Fallback for unknown agents
  return { x: 100, y: 100, facing: 'south', seatType: 'desk' };
}
