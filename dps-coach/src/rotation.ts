import { type Interval, type LogEvent, clip, intersect, totalLength, union } from '@ffxiv/core';
import { PullState } from './pull';
import type { Pause } from './uptime-tracker';

export interface Upkeep { name: string; statusIds: number[]; level: number; onEnemy?: boolean }
export interface Stage { level: number; name: string; recastSec: number; charges?: number }
export interface Cooldown { stages: Stage[]; actionIds: number[] }
export interface JobRotation { upkeep: Upkeep[]; cooldowns: Cooldown[] }

export interface CooldownCount { name: string; used: number; possible: number; recastSec: number }
export interface RotationSnapshot {
  activeSec: number;
  upkeep: { name: string; pct: number }[];
  cooldowns: CooldownCount[];
}

interface Job { id: number; level: number }
interface StatusTime { statusId: number; targetId: string; start: number; end: number }

const JOB_OF_CLASS: Record<number, number> = { 1: 19, 2: 20, 3: 21, 4: 22, 5: 23, 6: 24, 7: 25, 26: 27, 29: 30 };
const REACTION_SEC = 5;
const PACK_SIZE = 3;
const PACK_SHARE = 0.25;
const MEMORY_SEC = 600;

export class RotationTracker {
  private readonly pullState = new PullState();
  private pull: { start: number; end: number; job: Job | null } | null = null;
  private job: Job | null = null;
  private uses: { t: number; actionId: number }[] = [];
  private statuses: StatusTime[] = [];
  private attacks = { total: 0, onPacks: 0 };

  constructor(
    private readonly meId: string,
    private readonly table: Record<number, JobRotation>,
    private readonly activeAt: (now: number) => Interval[],
  ) {}

  setJob(jobId: number, level: number): void {
    this.job = { id: JOB_OF_CLASS[jobId] ?? jobId, level };
    if (this.pull) this.pull.job ??= this.job;
  }

  handle(event: LogEvent): void {
    switch (event.type) {
      case 'combatant':
        if (event.id === this.meId) this.setJob(event.jobId, event.level);
        return;
      case 'inCombat': {
        const change = this.pullState.change(event);
        if (change === 'start') this.startPull(event.t);
        if (change === 'end' && this.pull) this.pull.end = event.t;
        return;
      }
      case 'statusGain':
        if (event.sourceId !== this.meId) return;
        this.endStatus(event);
        this.statuses.push({ statusId: event.statusId, targetId: event.targetId, start: event.t, end: event.t + event.durationSec });
        return;
      case 'statusLose':
        if (event.sourceId === this.meId) this.endStatus(event);
        return;
      case 'ability':
        if (event.sourceId !== this.meId || event.targetIndex !== 0) return;
        this.uses.push({ t: event.t, actionId: event.actionId });
        if (event.damage > 0) {
          this.attacks.total++;
          if (event.targetCount >= PACK_SIZE) this.attacks.onPacks++;
        }
    }
  }

  snapshot(now: number): RotationSnapshot | null {
    const { pull } = this;
    const rotation = pull?.job && this.table[pull.job.id];
    if (!pull?.job || !rotation) return null;
    const { level } = pull.job;
    const active = clip(this.activeAt(now), pull.start, Math.min(now, pull.end));
    const activeSec = totalLength(active);
    const onPacks = this.attacks.onPacks > this.attacks.total * PACK_SHARE;
    return {
      activeSec,
      upkeep: rotation.upkeep
        .filter((u) => level >= u.level && !(u.onEnemy && onPacks))
        .map((u) => ({ name: u.name, pct: activeSec === 0 ? 0 : (totalLength(intersect(this.timeUp(u), active)) / activeSec) * 100 })),
      cooldowns: rotation.cooldowns.flatMap((c) => {
        const stage = c.stages.filter((s) => level >= s.level).at(-1);
        return stage ? [this.count(stage, c.actionIds, active, pull)] : [];
      }),
    };
  }

  private startPull(t: number): void {
    this.pull = { start: t, end: Infinity, job: this.job };
    this.uses = this.uses.filter((u) => u.t > t - MEMORY_SEC);
    this.statuses = this.statuses.filter((s) => s.end > t);
    this.attacks = { total: 0, onPacks: 0 };
  }

  private endStatus({ statusId, targetId, t }: { statusId: number; targetId: string; t: number }): void {
    const last = this.statuses.filter((s) => s.statusId === statusId && s.targetId === targetId).at(-1);
    if (last) last.end = Math.min(last.end, t);
  }

  private timeUp({ statusIds }: Upkeep): Interval[] {
    return union(this.statuses.filter((s) => statusIds.includes(s.statusId)).map((s) => [s.start, s.end] as const));
  }

  private count({ name, recastSec, charges = 1 }: Stage, actionIds: number[], active: Interval[], pull: { start: number; end: number }): CooldownCount {
    const uses = this.uses.filter((u) => actionIds.includes(u.actionId));
    const used = uses.filter((u) => u.t >= pull.start && u.t <= pull.end).length;
    // One number holds the whole charge state: the moment every charge would be back.
    let fullAt = -Infinity;
    for (const { t } of uses) if (t < pull.start) fullAt = Math.max(fullAt, t) + recastSec;
    let possible = 0;
    for (const [start, end] of active) {
      for (;;) {
        const readyAt = Math.max(start, fullAt - (charges - 1) * recastSec);
        if (readyAt > end - REACTION_SEC) break;
        fullAt = Math.max(fullAt, readyAt) + recastSec;
        possible++;
      }
    }
    return { name, used, possible: Math.max(used, possible), recastSec };
  }
}

const MIN_PULL_SEC = 30;
const GOOD_UPKEEP_PCT = 85;
const GOOD_USE_SHARE = 0.85;
const LONG_PULL_SEC = 90;
const LONG_PAUSE_SEC = 5;
const MAX_COOLDOWNS = 3;

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export function rotationView(rotation: (RotationSnapshot & { pause: Pause | null }) | null): string[] {
  if (!rotation || rotation.activeSec < MIN_PULL_SEC) return [];
  const { activeSec, upkeep, cooldowns, pause } = rotation;
  const missed = (c: CooldownCount) => c.possible - c.used;
  const worthSaying = (c: CooldownCount) =>
    (missed(c) >= 2 && c.used < c.possible * GOOD_USE_SHARE) || (c.used === 0 && c.possible > 0 && activeSec >= LONG_PULL_SEC);
  return [
    ...upkeep.filter((u) => u.pct < GOOD_UPKEEP_PCT).map((u) => `${u.name} up ${Math.round(u.pct)}%`),
    // Skills with longer recasts hit harder, so time left unused is a fair stand-in for damage lost.
    ...cooldowns.filter(worthSaying).sort((a, b) => missed(b) * b.recastSec - missed(a) * a.recastSec).slice(0, MAX_COOLDOWNS)
      .map((c) => `${c.name} ${c.used} of ${c.possible}`),
    ...(pause && pause.sec >= LONG_PAUSE_SEC ? [`${Math.round(pause.sec)}s pause at ${clock(pause.atSec)}`] : []),
  ];
}
