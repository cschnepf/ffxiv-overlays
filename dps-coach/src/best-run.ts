import type { LogEvent } from '@ffxiv/core';
import { PullState } from './pull';

export interface BestRun {
  pct: number;
  curve: (number | null)[];
}

export interface BestRuns {
  get(key: string): BestRun | undefined;
  set(key: string, run: BestRun): void;
}

export interface RaceSnapshot {
  result: 'racing' | 'missed' | 'first' | 'beaten';
  bestPct: number;
  previousPct: number | null;
  ghostPct: number | null;
  gap: number | null;
}

interface Enemy { name: string; maxHp: number; leftPct: number }
interface Pull { start: number; end: number | null; curve: (number | null)[]; enemies: Map<string, Enemy>; died: boolean; signal: DutySignal | null; settled: RaceSnapshot | null }
type DutySignal = Extract<LogEvent, { type: 'dutySignal' }>;

const CURVE_STEP_SEC = 5;
const MIN_BOSS_SEC = 30;
// The log rarely says that a boss died. Its music stopping, or the duty being won, lands within seconds of combat ending.
const SIGNAL_WINDOW_SEC = 5;
// Music also changes between phases, when the boss still has most of its health.
const NEARLY_DEAD_PCT = 15;

const isEnemy = (id: string) => id.startsWith('4');
const oneDecimal = (pct: number | null) => (pct === null ? null : Math.round(pct * 10) / 10);

export class BestRunTracker {
  private readonly pullState = new PullState();
  private pull: Pull | null = null;

  constructor(
    private readonly meId: string,
    private readonly deps: { runs: BestRuns; pctAt: (t: number) => number | null; where: () => string | null },
  ) {}

  handle(event: LogEvent): void {
    if (this.pull && this.pull.end === null) this.recordCurve(this.pull, event.t);
    if (event.type === 'inCombat') {
      const change = this.pullState.change(event);
      if (change === 'start') this.pull = { start: event.t, end: null, curve: [], enemies: new Map(), died: false, signal: null, settled: null };
      if (change === 'end' && this.pull) {
        this.pull.end = event.t;
        this.settle(this.pull);
      }
      return;
    }
    const { pull } = this;
    if (!pull) return;
    if (event.type === 'dutySignal') {
      pull.signal = event;
      this.settle(pull);
    }
    if (pull.end !== null) return;
    if (event.type === 'death' && event.targetId === this.meId) pull.died = true;
    if (event.type === 'ability' && event.damage > 0 && isEnemy(event.targetId) && event.targetMaxHp > 0) {
      const leftPct = ((event.targetCurrentHp - event.damage) / event.targetMaxHp) * 100;
      pull.enemies.set(event.targetId, { name: event.targetName, maxHp: event.targetMaxHp, leftPct });
    }
  }

  snapshot(now: number): RaceSnapshot | null {
    const { pull } = this;
    if (!pull) return null;
    if (pull.settled) return pull.settled;
    const key = this.keyOf(this.bossOf(pull));
    const best = key === null ? undefined : this.deps.runs.get(key);
    if (!best) return null;
    const t = Math.min(now, pull.end ?? now);
    const ghostPct = ghostAt(best, t - pull.start);
    const pct = this.deps.pctAt(t);
    return {
      result: 'racing', bestPct: best.pct, previousPct: null, ghostPct,
      gap: ghostPct === null || pct === null ? null : pct - ghostPct,
    };
  }

  private settle(pull: Pull): void {
    if (pull.settled || !this.isBossKill(pull)) return;
    const pct = oneDecimal(this.deps.pctAt(pull.end!));
    const key = this.keyOf(this.bossOf(pull));
    if (pct === null || key === null) return;

    const previous = this.deps.runs.get(key);
    const isBest = !pull.died && (!previous || pct > previous.pct);
    if (isBest) this.deps.runs.set(key, { pct, curve: pull.curve });
    if (previous) {
      pull.settled = {
        result: isBest ? 'beaten' : 'missed', bestPct: isBest ? pct : previous.pct, previousPct: isBest ? previous.pct : null,
        ghostPct: previous.pct, gap: pct - previous.pct,
      };
    } else if (isBest) {
      pull.settled = { result: 'first', bestPct: pct, previousPct: null, ghostPct: null, gap: null };
    }
  }

  private isBossKill({ start, end, signal, enemies }: Pull): boolean {
    if (end === null || !signal || end - start < MIN_BOSS_SEC || Math.abs(signal.t - end) > SIGNAL_WINDOW_SEC) return false;
    const boss = this.bossOf({ enemies });
    return !!boss && (signal.signal === 'victory' || boss.leftPct <= NEARLY_DEAD_PCT);
  }

  private bossOf({ enemies }: Pick<Pull, 'enemies'>): Enemy | null {
    // Twin bosses have equal health, so go by name to pick the same one every time.
    return [...enemies.values()].sort((a, b) => b.maxHp - a.maxHp || a.name.localeCompare(b.name))[0] ?? null;
  }

  private keyOf(enemy: Enemy | null): string | null {
    const where = this.deps.where();
    return where === null || enemy === null ? null : `${where}|${enemy.name}|${enemy.maxHp}`;
  }

  // Uptime learns your GCD speed as the fight goes on, so numbers worked out afterwards would not match what was on screen.
  private recordCurve({ start, curve }: Pull, now: number): void {
    for (let t = start + (curve.length + 1) * CURVE_STEP_SEC; t <= now; t += CURVE_STEP_SEC) curve.push(oneDecimal(this.deps.pctAt(t)));
  }
}

function ghostAt({ pct, curve }: BestRun, elapsedSec: number): number | null {
  const step = Math.floor(elapsedSec / CURVE_STEP_SEC) - 1;
  if (step < 0) return null;
  return step < curve.length ? curve[step]! : pct;
}
