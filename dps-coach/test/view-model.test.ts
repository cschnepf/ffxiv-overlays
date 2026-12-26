import { describe, expect, it } from 'vitest';
import { bestRunView, uptimeView } from '../src/view-model';

const snapshot = { pct: 91.24, heat: 'warm' as const, activeSec: 75, gcdCount: 30, cancels: 2, speedFactor: 0.96 };

describe('uptimeView', () => {
  it('shows rounded uptime with its heat', () => {
    expect(uptimeView(snapshot)).toMatchObject({ value: '91%', heat: 'warm' });
  });

  it('shows active time, GCD count and cancels as detail', () => {
    expect(uptimeView(snapshot).detail).toBe('1:15 active\n30 GCDs · 2 cancels');
  });

  it('leaves cancels out when there are none', () => {
    expect(uptimeView({ ...snapshot, cancels: 0 }).detail).toBe('1:15 active\n30 GCDs');
  });

  it('says one cancel in the singular', () => {
    expect(uptimeView({ ...snapshot, cancels: 1 }).detail).toBe('1:15 active\n30 GCDs · 1 cancel');
  });

  it.each([[50, 0], [75, 0.5], [100, 1], [30, 0], [104, 1]])('at %d uptime the thermometer is %d full', (pct, level) => {
    expect(uptimeView({ ...snapshot, pct }).level).toBeCloseTo(level);
  });

  it('waits for a pull when there is no reading', () => {
    expect(uptimeView(null)).toEqual({ value: '—', heat: 'idle', detail: 'waiting for a pull', level: 0 });
    expect(uptimeView({ ...snapshot, pct: null, heat: null })).toMatchObject({ value: '—', heat: 'idle' });
  });
});

describe('bestRunView', () => {
  const racing = { result: 'racing' as const, bestPct: 92.4, previousPct: null, ghostPct: 75, gap: 3.2 };

  it('shows the best run, the gap and where the best run was', () => {
    expect(bestRunView(racing)).toEqual({ text: 'Best run 92% · 3% ahead so far', tone: 'ahead', ghostLevel: 0.5 });
  });

  it.each([[-2, 'Best run 92% · 2% behind so far', 'behind'], [0.4, 'Best run 92% · even so far', 'even'], [-0.4, 'Best run 92% · even so far', 'even']])(
    'at a gap of %d says "%s"', (gap, text, tone) => {
      expect(bestRunView({ ...racing, gap })).toMatchObject({ text, tone });
    });

  it('drops "so far" once the boss is dead', () => {
    expect(bestRunView({ ...racing, result: 'missed', gap: -2 }).text).toBe('Best run 92% · 2% behind');
  });

  it('shows only the best run before there is a gap', () => {
    expect(bestRunView({ ...racing, ghostPct: null, gap: null })).toEqual({ text: 'Best run 92%', tone: 'even', ghostLevel: null });
  });

  it('celebrates a new best run and says when the first one is saved', () => {
    expect(bestRunView({ ...racing, result: 'beaten', previousPct: 88 })).toMatchObject({ text: 'New best run! Was 88%', tone: 'ahead' });
    expect(bestRunView({ ...racing, result: 'first', ghostPct: null, gap: null })).toMatchObject({ text: 'First best run saved', tone: 'even' });
  });

  it('is empty without a boss to race', () => {
    expect(bestRunView(null)).toEqual({ text: '', tone: 'even', ghostLevel: null });
  });
});
