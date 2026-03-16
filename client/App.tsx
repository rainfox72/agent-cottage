import { useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { AgentDetail } from './components/AgentDetail';
import { AttentionQueue } from './components/AttentionQueue';
import { TaskBoard } from './components/TaskBoard';
import { EventLog } from './components/EventLog';
import { OfficeCanvas } from './canvas/OfficeCanvas';
import { connectWebSocket, disconnectWebSocket } from './store/connection';
import './styles.css';

export function App() {
  useEffect(() => {
    connectWebSocket();
    return () => disconnectWebSocket();
  }, []);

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
          <TaskBoard />
          <EventLog />
        </div>
      </div>
    </div>
  );
}
