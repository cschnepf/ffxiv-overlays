import type { Heat } from './uptime';
import type { UptimeSnapshot } from './uptime-tracker';

export interface UptimeView {
  value: string;
  heat: Heat | 'idle';
  detail: string;
  level: number;
}

// Real pulls rarely drop below 50%, so starting there keeps 85% and 95% easy to tell apart.
const SCALE_START = 50;

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export function uptimeView(snapshot: UptimeSnapshot | null): UptimeView {
  if (!snapshot || snapshot.pct === null || snapshot.heat === null) {
    return { value: '—', heat: 'idle', detail: 'waiting for a pull', level: 0 };
  }
  const counts = [`${snapshot.gcdCount} GCDs`];
  if (snapshot.cancels > 0) counts.push(`${snapshot.cancels} ${snapshot.cancels === 1 ? 'cancel' : 'cancels'}`);
  return {
    value: `${Math.round(snapshot.pct)}%`,
    heat: snapshot.heat,
    detail: `${clock(snapshot.activeSec)} active\n${counts.join(' · ')}`,
    level: Math.min(1, Math.max(0, (snapshot.pct - SCALE_START) / (100 - SCALE_START))),
  };
}
