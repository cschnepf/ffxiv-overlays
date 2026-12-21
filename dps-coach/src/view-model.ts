import type { Heat } from './uptime';
import type { UptimeSnapshot } from './uptime-tracker';

export interface UptimeView {
  value: string;
  heat: Heat | 'idle';
  detail: string;
  fill: number;
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export function uptimeView(snapshot: UptimeSnapshot | null): UptimeView {
  if (!snapshot || snapshot.pct === null || snapshot.heat === null) {
    return { value: '—', heat: 'idle', detail: 'waiting for a pull', fill: 0 };
  }
  const parts = [`${clock(snapshot.activeSec)} active`, `${snapshot.gcdCount} GCDs`];
  if (snapshot.cancels > 0) parts.push(`${snapshot.cancels} ${snapshot.cancels === 1 ? 'cancel' : 'cancels'}`);
  return {
    value: `${Math.round(snapshot.pct)}%`,
    heat: snapshot.heat,
    detail: parts.join(' · '),
    fill: Math.min(100, snapshot.pct),
  };
}
