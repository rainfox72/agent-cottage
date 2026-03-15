/** Format timestamp as HH:MM:SS */
export function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/** Format relative time like "2m ago", "just now" */
export function formatRelativeTime(ts: number): string {
  const ago = Math.floor((Date.now() - ts) / 1000);
  if (ago < 5) return 'just now';
  if (ago < 60) return `${ago}s ago`;
  const m = Math.floor(ago / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m ago`;
}

/** Format elapsed duration as "Xm Ys" or "Xh Ym" */
export function formatDuration(startMs: number, endMs?: number): string {
  const elapsed = Math.floor(((endMs || Date.now()) - startMs) / 1000);
  if (elapsed < 0) return '0s';
  if (elapsed < 60) return `${elapsed}s`;
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/** Calculate time in current status from lastEventAt */
export function timeInStatus(lastEventAt: number): string {
  return formatDuration(lastEventAt);
}
