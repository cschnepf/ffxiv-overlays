import type { LogEvent } from '@ffxiv/core';
import { PullState } from './pull';

export type Side = 'rear' | 'flank';
export type PositionalTable = Record<number, { name: string; side: Side }>;

export interface PositionalCount {
  name: string;
  side: Side;
  hits: number;
  total: number;
}

export class PositionalTracker {
  private readonly pull = new PullState();
  private counts = new Map<number, PositionalCount>();

  constructor(
    private readonly meId: string,
    private readonly table: PositionalTable,
  ) {}

  handle(event: LogEvent): void {
    if (event.type === 'inCombat') {
      if (this.pull.change(event) === 'start') this.counts = new Map();
      return;
    }
    if (event.type !== 'ability' || event.sourceId !== this.meId || event.targetIndex !== 0 || event.damage === 0) return;
    const positional = this.table[event.actionId];
    if (!positional) return;
    const count = this.counts.get(event.actionId) ?? { ...positional, hits: 0, total: 0 };
    count.total++;
    if (event.bonusPct > 0) count.hits++;
    this.counts.set(event.actionId, count);
  }

  snapshot(): PositionalCount[] {
    return [...this.counts.values()].map((c) => ({ ...c }));
  }
}

export function positionalsView(counts: readonly PositionalCount[]): { text: string; missed: boolean }[] {
  return counts.map(({ name, side, hits, total }) => ({
    text: `${name} ${side === 'flank' ? 'side' : 'rear'} ${hits}/${total}`,
    missed: hits < total,
  }));
}
