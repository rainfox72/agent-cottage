import { useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { AgentDetail } from './components/AgentDetail';
import { AttentionQueue } from './components/AttentionQueue';
import { OpsDigest } from './components/OpsDigest';
import { TaskBoard } from './components/TaskBoard';
import { EventLog } from './components/EventLog';
import { OfficeCanvas } from './canvas/OfficeCanvas';
import { TranscriptDrawer } from './components/TranscriptDrawer';
import { CompactCompanion } from './components/CompactCompanion';
import { connectWebSocket, disconnectWebSocket } from './store/connection';
import './styles.css';

// Check for compact view mode
const isCompact = new URLSearchParams(window.location.search).get('view') === 'compact';

export function App() {
  useEffect(() => {
    if (!isCompact) {
      connectWebSocket();
      return () => disconnectWebSocket();
    }
  }, []);

  // Compact companion — glanceable-only mini-view
  if (isCompact) {
    return <CompactCompanion />;
  }

  return (
    <div className="app-layout">
      <TopBar />
      <div className="app-main">
        <div className="canvas-area">
          <OfficeCanvas />
        </div>
        <div className="side-panels">
          <AgentDetail />
          <AttentionQueue />
          <OpsDigest />
          <TaskBoard />
          <EventLog />
        </div>
        <TranscriptDrawer />
      </div>
    </div>
  );
}
