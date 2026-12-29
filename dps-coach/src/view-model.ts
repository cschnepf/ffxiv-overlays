import type { RaceSnapshot } from './best-run';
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

const levelOf = (pct: number) => Math.min(1, Math.max(0, (pct - SCALE_START) / (100 - SCALE_START)));

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

const FIRST_CRAFTER = 8;
const LAST_GATHERER = 18;
export const isCombatJob = (jobId: number | null) => jobId === null || jobId < FIRST_CRAFTER || jobId > LAST_GATHERER;

export function uptimeView(snapshot: UptimeSnapshot | null, jobId: number | null = null): UptimeView {
  if (!isCombatJob(jobId)) return { value: '—', heat: 'idle', detail: 'combat jobs only', level: 0 };
  if (!snapshot || snapshot.pct === null || snapshot.heat === null) {
    return { value: '—', heat: 'idle', detail: 'waiting for a pull', level: 0 };
  }
  const counts = [`${snapshot.gcdCount} GCDs`];
  if (snapshot.cancels > 0) counts.push(`${snapshot.cancels} ${snapshot.cancels === 1 ? 'cancel' : 'cancels'}`);
  return {
    value: `${Math.round(snapshot.pct)}%`,
    heat: snapshot.heat,
    detail: `${clock(snapshot.activeSec)} active\n${counts.join(' · ')}`,
    level: levelOf(snapshot.pct),
  };
}

export interface BestRunView {
  text: string;
  tone: 'ahead' | 'behind' | 'even';
  ghostLevel: number | null;
}

export function bestRunView(race: RaceSnapshot | null): BestRunView {
  if (!race) return { text: '', tone: 'even', ghostLevel: null };
  const gap = Math.round(race.gap ?? 0);
  const tone = gap > 0 ? 'ahead' : gap < 0 ? 'behind' : 'even';
  const ghostLevel = race.ghostPct === null ? null : levelOf(race.ghostPct);
  if (race.result === 'first') return { text: 'First best run saved', tone: 'even', ghostLevel };
  if (race.result === 'beaten') return { text: `New best run! Was ${Math.round(race.previousPct ?? 0)}%`, tone: 'ahead', ghostLevel };
  const best = `Best run ${Math.round(race.bestPct)}%`;
  if (race.gap === null) return { text: best, tone, ghostLevel };
  // Mid-fight the gap is against the same moment, so showing the final best beside it would look like bad maths.
  if (race.result === 'racing') {
    const text = { ahead: `${gap}% ahead of your best run`, behind: `${-gap}% behind your best run`, even: 'Even with your best run' }[tone];
    return { text, tone, ghostLevel };
  }
  return { text: `${best} · ${gap === 0 ? 'even' : `${Math.abs(gap)}% ${tone}`}`, tone, ghostLevel };
}
