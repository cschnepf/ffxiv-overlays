import { describe, expect, it } from 'vitest';
import { uptimeView } from '../src/view-model';

const snapshot = { pct: 91.24, heat: 'warm' as const, activeSec: 75, gcdCount: 30, cancels: 2, speedFactor: 0.96 };

describe('uptimeView', () => {
  it('shows rounded uptime with its heat', () => {
    expect(uptimeView(snapshot)).toMatchObject({ value: '91%', heat: 'warm' });
  });

  it('shows active time, GCD count and cancels as detail', () => {
    expect(uptimeView(snapshot).detail).toBe('1:15 active · 30 GCDs · 2 cancels');
  });

  it('leaves cancels out when there are none', () => {
    expect(uptimeView({ ...snapshot, cancels: 0 }).detail).toBe('1:15 active · 30 GCDs');
  });

  it('says one cancel in the singular', () => {
    expect(uptimeView({ ...snapshot, cancels: 1 }).detail).toBe('1:15 active · 30 GCDs · 1 cancel');
  });

  it('fills the bar to the uptime, never past the end', () => {
    expect(uptimeView(snapshot).fill).toBeCloseTo(91.24);
    expect(uptimeView({ ...snapshot, pct: 104 }).fill).toBe(100);
  });

  it('waits for a pull when there is no reading', () => {
    expect(uptimeView(null)).toEqual({ value: '—', heat: 'idle', detail: 'waiting for a pull', fill: 0 });
    expect(uptimeView({ ...snapshot, pct: null, heat: null })).toMatchObject({ value: '—', heat: 'idle' });
  });
});
