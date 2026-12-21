import { describe, expect, it } from 'vitest';
import { uptimeView } from '../src/view-model';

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

  it.each([[50, 0], [75, 0.5], [100, 1], [30, 0], [104, 1]])('fills the thermometer from 50%% to 100%%: %d%% is %d full', (pct, level) => {
    expect(uptimeView({ ...snapshot, pct }).level).toBeCloseTo(level);
  });

  it('waits for a pull when there is no reading', () => {
    expect(uptimeView(null)).toEqual({ value: '—', heat: 'idle', detail: 'waiting for a pull', level: 0 });
    expect(uptimeView({ ...snapshot, pct: null, heat: null })).toMatchObject({ value: '—', heat: 'idle' });
  });
});
