// Autonomous idle life system for primary agents
// Two-stage: Stage 1 (desk→sofa, 60s) is handled by seats.ts
// Stage 2 (sofa→wander) is managed here

import { isWalking, startWalk, getPOIs, getSofaDestination, PRIORITY, occupyPOI, releasePOI } from './movement';
import type { EnrichedPOI } from './movement';
import { getSeatForAgent } from './seats';
import type { AgentStatus } from '@shared/types';
import { setPropActive } from './propState';

interface IdleWanderState {
  stage: 'at_sofa' | 'walking_to_poi' | 'at_poi' | 'walking_to_sofa';
  dwellUntil: number;
  lastPOIIndex: number;
  /** Position override while dwelling at a POI (prevents snap-back to sofa seat) */
  poiPosition?: { x: number; y: number };
}

// ── POI position overrides ──
// When an agent is dwelling at a POI, their render position should be the POI,
// not their sofa seat. This map stores that override.
const poiPositionOverrides = new Map<string, { x: number; y: number }>();

/** Get POI position override for an agent (used by seats.ts) */
export function getPoiPositionOverride(agentId: string): { x: number; y: number } | null {
  return poiPositionOverrides.get(agentId) ?? null;
}

const wanderStates = new Map<string, IdleWanderState>();

const SOFA_DWELL_MIN = 30_000;
const SOFA_DWELL_MAX = 90_000;
const POI_DWELL_MIN = 15_000;
const POI_DWELL_MAX = 45_000;

function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Called every animation tick for each primary agent.
 * Manages Stage 2 idle behavior (sofa→wander).
 */
export function tickIdleLife(
  agentId: string,
  status: AgentStatus,
  now: number,
): void {
  if (status !== 'idle') {
    wanderStates.delete(agentId);
    poiPositionOverrides.delete(agentId);
    releasePOI(agentId);
    return;
  }

  const seat = getSeatForAgent(agentId);
  if (!seat || seat.type !== 'sofa') {
    wanderStates.delete(agentId);
    poiPositionOverrides.delete(agentId);  // Clear stale POI position
    return;
  }

  if (isWalking(agentId)) return;

  let state = wanderStates.get(agentId);

  if (!state) {
    state = {
      stage: 'at_sofa',
      dwellUntil: now + randomRange(SOFA_DWELL_MIN, SOFA_DWELL_MAX),
      lastPOIIndex: -1,
    };
    wanderStates.set(agentId, state);
    return;
  }

  if (state.stage === 'at_sofa' && now >= state.dwellUntil) {
    const pois = getPOIs();
    if (pois.length === 0) return;

    // Try to find an unoccupied POI (max 5 attempts)
    let poiIndex = -1;
    for (let attempt = 0; attempt < 5; attempt++) {
      let candidate: number;
      do {
        candidate = Math.floor(Math.random() * pois.length);
      } while (candidate === state.lastPOIIndex && pois.length > 1);

      if (occupyPOI(pois[candidate].id, agentId)) {
        poiIndex = candidate;
        break;
      }
    }

    if (poiIndex === -1) {
      // All POIs occupied — stay on sofa, try again later
      state.dwellUntil = now + randomRange(SOFA_DWELL_MIN / 2, SOFA_DWELL_MAX / 2);
      return;
    }

    const started = startWalk(agentId, seat.x, seat.y, pois[poiIndex], PRIORITY.WANDER);
    if (started) {
      state.stage = 'walking_to_poi';
      state.lastPOIIndex = poiIndex;
    } else {
      releasePOI(agentId);
    }
    return;
  }

  if (state.stage === 'walking_to_poi' && !isWalking(agentId)) {
    state.stage = 'at_poi';
    // Use per-POI dwell times from enriched metadata
    const pois = getPOIs();
    const currentPoi = state.lastPOIIndex >= 0 ? pois[state.lastPOIIndex] : null;
    const dwellMin = currentPoi?.dwellMin ?? POI_DWELL_MIN;
    const dwellMax = currentPoi?.dwellMax ?? POI_DWELL_MAX;
    const actualDwell = randomRange(dwellMin, dwellMax);
    state.dwellUntil = now + actualDwell;
    // Set POI position override so agent stays at POI, not sofa seat
    if (currentPoi) {
      poiPositionOverrides.set(agentId, currentPoi.renderAnchor);
      // Trigger prop state action if defined — use actual dwell, not max
      if (currentPoi.onDwellStart) {
        setPropActive(currentPoi.onDwellStart, actualDwell);
      }
    }
    return;
  }

  if (state.stage === 'at_poi' && now >= state.dwellUntil) {
    // Clear POI position override and release occupancy
    poiPositionOverrides.delete(agentId);
    releasePOI(agentId);
    const returnToSofa = Math.random() < 0.3;
    const pois = getPOIs();

    if (returnToSofa) {
      const sofaDest = getSofaDestination(seat.x, seat.y);
      const currentPOI = state.lastPOIIndex >= 0 ? pois[state.lastPOIIndex] : null;
      const startPos = currentPOI?.renderAnchor ?? { x: seat.x, y: seat.y };
      startWalk(agentId, startPos.x, startPos.y, sofaDest, PRIORITY.WANDER);
      state.stage = 'walking_to_sofa';
    } else {
      // POI-to-POI hop — must check occupancy (Codex blocker fix)
      let poiIndex = -1;
      for (let attempt = 0; attempt < 5; attempt++) {
        let candidate: number;
        do {
          candidate = Math.floor(Math.random() * pois.length);
        } while (candidate === state.lastPOIIndex && pois.length > 1);

        if (occupyPOI(pois[candidate].id, agentId)) {
          poiIndex = candidate;
          break;
        }
      }

      if (poiIndex === -1) {
        // All POIs occupied — return to sofa
        const sofaDest = getSofaDestination(seat.x, seat.y);
        const currentPOI = state.lastPOIIndex >= 0 ? pois[state.lastPOIIndex] : null;
        const startPos = currentPOI?.renderAnchor ?? { x: seat.x, y: seat.y };
        startWalk(agentId, startPos.x, startPos.y, sofaDest, PRIORITY.WANDER);
        state.stage = 'walking_to_sofa';
        return;
      }

      const currentPOI = state.lastPOIIndex >= 0 ? pois[state.lastPOIIndex] : null;
      const startPos = currentPOI?.renderAnchor ?? { x: seat.x, y: seat.y };
      const started = startWalk(agentId, startPos.x, startPos.y, pois[poiIndex], PRIORITY.WANDER);
      if (started) {
        state.stage = 'walking_to_poi';
        state.lastPOIIndex = poiIndex;
      } else {
        releasePOI(agentId);
      }
    }
    return;
  }

  if (state.stage === 'walking_to_sofa' && !isWalking(agentId)) {
    state.stage = 'at_sofa';
    state.dwellUntil = now + randomRange(SOFA_DWELL_MIN, SOFA_DWELL_MAX);
  }
}

export function resetIdleLife(): void {
  wanderStates.clear();
  poiPositionOverrides.clear();
}
