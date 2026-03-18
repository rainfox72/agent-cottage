import { useEffect, useRef, useCallback, useState } from 'react';
import { useOfficeStore } from '../store/state';
import { OfficeRenderer, AgentLabelInfo } from './renderer';
import { AnimationClock } from './animation';
import { SCENE_WIDTH, SCENE_HEIGHT } from './layout';
import { reconcileIdlePrimary } from './seats';
import { preloadAssets } from './assets';
import { initMovement, tickMovement, getWalkingAgentIds } from './movement';
import { tickIdleLife } from './idleLife';
import { tickAgentAnim } from './agentAnim';
import { hitTestCat, scareCat } from './pet';

// Visual idle tracking — detect when an agent's status hasn't meaningfully changed
const lastMeaningfulChange = new Map<string, { status: string; at: number }>();
const VISUAL_IDLE_THRESHOLD = 90_000; // 90s without a different status = visually idle

function isVisuallyIdle(agentId: string, currentStatus: string, now: number, lastEventAt?: number): boolean {
  if (currentStatus === 'idle') {
    // Reset the tracker so returning to work gets a fresh 90s window
    lastMeaningfulChange.delete(agentId);
    return true;
  }
  // If events are still arriving, the agent is genuinely active — not visually idle.
  // This prevents moving Claude to sofa while hooks are still firing (e.g. sustained typing).
  if (lastEventAt && (now - lastEventAt) < VISUAL_IDLE_THRESHOLD) {
    lastMeaningfulChange.set(agentId, { status: currentStatus, at: now });
    return false;
  }
  const last = lastMeaningfulChange.get(agentId);
  if (!last) {
    lastMeaningfulChange.set(agentId, { status: currentStatus, at: now });
    return false;
  }
  if (last.status !== currentStatus) {
    lastMeaningfulChange.set(agentId, { status: currentStatus, at: now });
    return false;
  }
  return (now - last.at) >= VISUAL_IDLE_THRESHOLD;
}

interface SceneTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export function OfficeCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef(new OfficeRenderer());
  const clockRef = useRef(new AnimationClock());
  // Off-DOM scene buffer (regular canvas, NOT OffscreenCanvas API)
  const sceneRef = useRef<HTMLCanvasElement>(document.createElement('canvas'));
  const [labels, setLabels] = useState<AgentLabelInfo[]>([]);
  const [transform, setTransform] = useState<SceneTransform>({ scale: 1, offsetX: 0, offsetY: 0 });

  const selectAgent = useOfficeStore(s => s.selectAgent);
  const setHoveredAgent = useOfficeStore(s => s.setHoveredAgent);
  const hoveredAgentId = useOfficeStore(s => s.hoveredAgentId);
  const selectedAgentId = useOfficeStore(s => s.selectedAgentId);
  const agents = useOfficeStore(s => s.agents);

  // Convert display-space click → scene-space coordinates
  const displayToScene = useCallback((clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();

    // Display-space position relative to canvas element
    const displayX = clientX - rect.left;
    const displayY = clientY - rect.top;

    // Compute scale and letterbox offset
    const scaleX = rect.width / SCENE_WIDTH;
    const scaleY = rect.height / SCENE_HEIGHT;
    const scale = Math.min(scaleX, scaleY);
    if (scale <= 0) return null;  // collapsed container guard (Codex review)
    const offsetX = (rect.width - SCENE_WIDTH * scale) / 2;
    const offsetY = (rect.height - SCENE_HEIGHT * scale) / 2;

    // Inverse map to scene-space
    const sceneX = (displayX - offsetX) / scale;
    const sceneY = (displayY - offsetY) / scale;

    // Out of bounds check
    if (sceneX < 0 || sceneX > SCENE_WIDTH || sceneY < 0 || sceneY > SCENE_HEIGHT) {
      return null;
    }

    return { x: sceneX, y: sceneY };
  }, []);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const scenePos = displayToScene(e.clientX, e.clientY);
    if (!scenePos) {
      selectAgent(null);
      return;
    }
    // Check cat click first (fun interaction — cat runs away)
    if (hitTestCat(scenePos.x, scenePos.y)) {
      scareCat(scenePos.x, scenePos.y);
    }

    const agentId = rendererRef.current.hitTest(scenePos.x, scenePos.y);
    selectAgent(agentId);

    // Double-click on primary agent → focus terminal
    if (agentId && e.detail === 2) {
      const agents = useOfficeStore.getState().agents;
      const agent = agents.active[agentId];
      if (agent?.kind === 'primary') {
        fetch(`/api/focus/${agentId}`, { method: 'POST' })
          .then(r => r.json())
          .then(d => {
            if (d.error) console.warn(`[focus] ${d.error}`);
          })
          .catch(() => {});
      }
    }
  }, [selectAgent, displayToScene]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scenePos = displayToScene(e.clientX, e.clientY);
    if (!scenePos) {
      canvas.style.cursor = 'default';
      setHoveredAgent(null);
      return;
    }
    const agentId = rendererRef.current.hitTest(scenePos.x, scenePos.y);
    canvas.style.cursor = agentId ? 'pointer' : 'default';
    setHoveredAgent(agentId);
  }, [displayToScene, setHoveredAgent]);

  const handleMouseLeave = useCallback(() => {
    setHoveredAgent(null);
  }, [setHoveredAgent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const displayCtx = canvas.getContext('2d')!;
    const scene = sceneRef.current;
    scene.width = SCENE_WIDTH;
    scene.height = SCENE_HEIGHT;
    const sceneCtx = scene.getContext('2d')!;

    const resize = () => {
      const { width, height } = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      // Set backing store size for HiDPI
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      // CSS size matches container
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      // Update transform for overlay
      const scaleX = width / SCENE_WIDTH;
      const scaleY = height / SCENE_HEIGHT;
      const scale = Math.min(scaleX, scaleY);
      const offsetX = (width - SCENE_WIDTH * scale) / 2;
      const offsetY = (height - SCENE_HEIGHT * scale) / 2;
      const t = { scale, offsetX, offsetY };
      setTransform(t);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    // Initialize movement system (builds collision grid)
    initMovement();

    // Preload PNG assets; invalidate bg cache when all loaded
    preloadAssets(() => {
      rendererRef.current.invalidateBgCache();
    });

    // Throttle label updates to ~10fps (every 3rd render frame at 30fps)
    let labelCounter = 0;

    const clock = clockRef.current;
    clock.start((frame) => {
      const store = useOfficeStore.getState();

      // Advance walking animations (~33ms per frame at 30fps)
      tickMovement(33);

      // Tick walk animation for walking agents
      const walkingIds = getWalkingAgentIds();
      for (const id of walkingIds) {
        tickAgentAnim(id, 'walk', 33);
      }

      // Phase 12: Advance per-agent animation state
      for (const agent of Object.values(store.agents.active)) {
        if (agent.kind === 'primary') {
          tickAgentAnim(agent.id, agent.status, 33);
        }
      }

      // Periodic idle reconciliation (check couch threshold each frame)
      const now = Date.now();
      for (const agent of Object.values(store.agents.active)) {
        if (agent.kind === 'primary') {
          const vIdle = isVisuallyIdle(agent.id, agent.status, now, agent.lastEventAt);

          if (vIdle) {
            // Treat as idle for sofa/wander even if status is 'reading'/'typing'
            reconcileIdlePrimary(agent.id, 'idle', agent.lastEventAt);
            tickIdleLife(agent.id, 'idle', now);
          } else {
            if (agent.status === 'idle') {
              reconcileIdlePrimary(agent.id, agent.status, agent.lastEventAt);
              tickIdleLife(agent.id, agent.status, now);
            } else {
              tickIdleLife(agent.id, agent.status, now);
            }
          }
        }
      }

      // Compute global activity scalar (0-1) from working agents
      const activeAgents = Object.values(store.agents.active);
      const workingCount = activeAgents.filter(a => ['typing', 'reading', 'waiting'].includes(a.status)).length;
      const activityScalar = Math.min(1, workingCount / Math.max(1, activeAgents.length));

      // 1. Draw scene to off-DOM buffer at native scene resolution
      rendererRef.current.render(sceneCtx, SCENE_WIDTH, SCENE_HEIGHT, {
        agents: store.agents,
        selectedAgentId: store.selectedAgentId,
        transitionAgents: store.transitionAgents,
        handoffTransitions: store.handoffTransitions,
        activityScalar,
        attention: store.attention,
        tasks: store.tasks,
      }, frame);

      // Snapshot positions for archive transitions that need them
      store.snapshotRenderPos(rendererRef.current.lastAgentPositions);

      // Clean up expired transitions
      store.cleanupTransitions();

      // 2. Scale scene buffer to display canvas
      const dpr = window.devicePixelRatio || 1;
      const displayW = canvas.width / dpr;
      const displayH = canvas.height / dpr;

      // Compute scale preserving aspect ratio
      const scaleX = displayW / SCENE_WIDTH;
      const scaleY = displayH / SCENE_HEIGHT;
      const scale = Math.min(scaleX, scaleY);
      const drawW = SCENE_WIDTH * scale;
      const drawH = SCENE_HEIGHT * scale;
      const offsetX = (displayW - drawW) / 2;
      const offsetY = (displayH - drawH) / 2;

      // Clear and draw scaled scene
      displayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      displayCtx.fillStyle = '#0a0806';
      displayCtx.fillRect(0, 0, displayW, displayH);
      displayCtx.imageSmoothingEnabled = false;
      displayCtx.drawImage(scene, offsetX, offsetY, drawW, drawH);

      // 3. Update HTML overlay labels (throttled)
      labelCounter++;
      if (labelCounter % 3 === 0) {
        setLabels([...rendererRef.current.agentLabels]);
      }
    });

    return () => {
      clock.stop();
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%', position: 'absolute', top: 0, left: 0 }}>
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          display: 'block',
          imageRendering: 'pixelated',
        }}
      />
      {/* HTML overlay for readable labels */}
      <div className="canvas-overlay">
        {labels.map((label) => {
          const displayX = label.sceneX * transform.scale + transform.offsetX;
          const displayY = (label.sceneY + (label.kind === 'primary' ? 22 : 16)) * transform.scale + transform.offsetY;
          const isPrimary = label.kind === 'primary';
          const isHighlighted = label.agentId === hoveredAgentId || label.agentId === selectedAgentId;
          const showRole = isPrimary && label.currentRole && isHighlighted;

          // Hide name label when speech bubble is active (unless hovered/selected)
          const agent = agents.active[label.agentId];
          if (agent?.displayActivity && !isHighlighted) return null;

          return (
            <div
              key={label.agentId}
              className={`overlay-label ${label.identity}`}
              style={{
                left: `${displayX}px`,
                top: `${displayY}px`,
                fontSize: isPrimary ? `${Math.max(7, transform.scale * 3.8)}px` : `${Math.max(5, transform.scale * 3.0)}px`,
                opacity: isHighlighted ? 1 : 0.5,
              }}
            >
              <span className="overlay-name">{label.name}</span>
              {showRole && (
                <span className={`overlay-role ${label.identity}`}>{label.currentRole}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
