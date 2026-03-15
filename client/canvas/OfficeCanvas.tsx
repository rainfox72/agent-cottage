import { useEffect, useRef, useCallback } from 'react';
import { useOfficeStore } from '../store/state';
import { OfficeRenderer } from './renderer';
import { AnimationClock } from './animation';

export function OfficeCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef(new OfficeRenderer());
  const clockRef = useRef(new AnimationClock());

  const selectAgent = useOfficeStore(s => s.selectAgent);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const agentId = rendererRef.current.hitTest(x, y);
    selectAgent(agentId);
  }, [selectAgent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d')!;

    const resize = () => {
      const { width, height } = container.getBoundingClientRect();
      canvas.width = width;
      canvas.height = height;
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    const clock = clockRef.current;
    clock.start((frame) => {
      const store = useOfficeStore.getState();
      rendererRef.current.render(ctx, canvas.width, canvas.height, {
        agents: store.agents,
        selectedAgentId: store.selectedAgentId,
      }, frame);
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
        style={{ display: 'block', cursor: 'pointer' }}
      />
    </div>
  );
}
