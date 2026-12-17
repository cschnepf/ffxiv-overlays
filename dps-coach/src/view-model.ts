import type { Heat } from './uptime';
import type { UptimeSnapshot } from './uptime-tracker';

export interface UptimeView {
  value: string;
  heat: Heat | 'idle';
  detail: string;
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export function uptimeView(snapshot: UptimeSnapshot | null): UptimeView {
  if (!snapshot || snapshot.pct === null || snapshot.heat === null) {
    return { value: '—', heat: 'idle', detail: 'waiting for a pull' };
  }
  const parts = [`${clock(snapshot.activeSec)} active`, `${snapshot.gcdCount} GCDs`];
  if (snapshot.cancels > 0) parts.push(`${snapshot.cancels} cancels`);
  return { value: `${Math.round(snapshot.pct)}%`, heat: snapshot.heat, detail: parts.join(' · ') };
}
