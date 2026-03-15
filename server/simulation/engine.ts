import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuid } from 'uuid';
import type { CanonicalEvent, EventType } from '../../shared/types.js';
import { EventStore } from '../events/store.js';
import { EventValidator } from '../events/validator.js';
import { ProjectionEngine } from '../projections/engine.js';
import { WsBroadcaster } from '../broadcast/websocket.js';

interface ScenarioEvent {
  delay: number;
  type: EventType;
  payload: Record<string, unknown>;
  workflowId?: string;
  taskId?: string;
}

interface Scenario {
  name: string;
  description: string;
  events: ScenarioEvent[];
}

export class SimulationEngine {
  private scenario: Scenario | null = null;
  private currentIndex = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private paused = false;
  private running = false;
  private baseTime = 0;
  private pausedAt = 0;
  private pausedDuration = 0;

  constructor(
    private store: EventStore,
    private validator: EventValidator,
    private projections: ProjectionEngine,
    private broadcaster: WsBroadcaster,
  ) {}

  loadScenario(name?: string): Scenario {
    const __dirname = dirname(fileURLToPath(import.meta.url));
    const scenarioName = name || 'demo-auth';
    const filePath = join(__dirname, 'scenarios', `${scenarioName}.json`);
    this.scenario = JSON.parse(readFileSync(filePath, 'utf-8')) as Scenario;
    return this.scenario;
  }

  start(scenarioName?: string): { name: string; totalEvents: number } | { error: string } {
    if (this.projections.hasLiveEvents()) {
      return { error: 'Demo unavailable during live session' };
    }
    if (this.running) this.stop();
    this.reset();
    const scenario = this.loadScenario(scenarioName);
    this.running = true;
    this.paused = false;
    this.baseTime = Date.now();
    this.pausedAt = 0;
    this.pausedDuration = 0;
    this.scheduleNext();
    return { name: scenario.name, totalEvents: scenario.events.length };
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.running = false;
    this.paused = false;
  }

  pause(): void {
    if (!this.running || this.paused) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.paused = true;
    this.pausedAt = Date.now();
  }

  resume(): void {
    if (!this.running || !this.paused) return;
    this.pausedDuration += Date.now() - this.pausedAt;
    this.pausedAt = 0;
    this.paused = false;
    this.scheduleNext();
  }

  step(): CanonicalEvent | null {
    if (!this.scenario || this.currentIndex >= this.scenario.events.length) return null;
    return this.injectCurrent();
  }

  reset(): { success: boolean; reason?: string } {
    if (this.projections.hasLiveEvents()) {
      return { success: false, reason: 'Demo unavailable during live session' };
    }
    this.stop();
    this.currentIndex = 0;
    this.pausedAt = 0;
    this.pausedDuration = 0;
    this.projections.reset();
    this.store.clear();
    this.validator.clearDedupeSet();
    this.broadcaster.resetVersion();
    this.broadcaster.broadcastSnapshot();
    return { success: true };
  }

  getStatus() {
    return {
      running: this.running,
      paused: this.paused,
      currentIndex: this.currentIndex,
      totalEvents: this.scenario?.events.length || 0,
      scenarioName: this.scenario?.name || null,
    };
  }

  private scheduleNext(): void {
    if (!this.scenario || this.currentIndex >= this.scenario.events.length) {
      this.running = false;
      return;
    }

    const scenarioEvent = this.scenario.events[this.currentIndex];
    const elapsed = Date.now() - this.baseTime - this.pausedDuration;
    const waitMs = Math.max(0, scenarioEvent.delay - elapsed);

    this.timer = setTimeout(() => {
      if (!this.paused) {
        this.injectCurrent();
        this.scheduleNext();
      }
    }, waitMs);
  }

  private injectCurrent(): CanonicalEvent | null {
    if (!this.scenario || this.currentIndex >= this.scenario.events.length) return null;

    const scenarioEvent = this.scenario.events[this.currentIndex];
    this.currentIndex++;

    const event: CanonicalEvent = {
      eventId: uuid(),
      type: scenarioEvent.type,
      timestamp: Date.now(),
      ingestedAt: Date.now(),
      source: 'simulate',
      channel: 'workflow' as const,
      workflowId: scenarioEvent.workflowId,
      taskId: scenarioEvent.taskId,
      schemaVersion: 1,
      payload: scenarioEvent.payload,
    };

    const result = this.validator.validate(event);
    if (!result.valid) {
      console.warn(`Simulation event rejected: ${result.errors?.join(', ')}`);
      this.validator.addDeadLetter(event, result.errors!);
      return null;
    }

    this.validator.markSeen(event);
    this.store.append(event, { persist: false });
    const projResult = this.projections.apply(event);
    this.broadcaster.broadcast(event, projResult);
    return event;
  }
}
