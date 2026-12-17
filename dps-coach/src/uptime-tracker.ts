import type { Interval, LogEvent } from '@ffxiv/core';
import { type GcdUse, type Heat, activeIntervals, gcdIntervals, heat, speedFactor, uptimePct } from './uptime';

export type RecastLookup = (actionId: number) => number | undefined;

export interface UptimeSnapshot {
  pct: number | null;
  heat: Heat | null;
  activeSec: number;
  gcdCount: number;
  cancels: number;
  speedFactor: number;
}

const BASE_RECAST_SEC = 2.5;
const isEnemy = (id: string) => id.startsWith('4');

export class UptimeTracker {
  private combatStart: number | null = null;
  private combatEnd = Infinity;
  private deadSince: number | null = null;
  private dead: Interval[] = [];
  private enemyDamageTimes: number[] = [];
  private uses: GcdUse[] = [];
  private instantTimes: number[] = [];
  private pendingCast: { t: number; actionId: number; castSec: number } | null = null;
  private cancels = 0;

  constructor(
    private readonly meId: string,
    private readonly recastOf: RecastLookup,
    private readonly options: { graceSec?: number } = {},
  ) {}

  handle(event: LogEvent): void {
    switch (event.type) {
      case 'inCombat':
        // Striking dummies keep the game's combat flag on indefinitely; ACT's encounter flag drops after idle time.
        return this.onCombat(event.t, event.inActCombat && event.inGameCombat);
      case 'castStart':
        if (event.sourceId === this.meId && event.castSec > 0 && this.recastOf(event.actionId) !== undefined) {
          this.pendingCast = { t: event.t, actionId: event.actionId, castSec: event.castSec };
        }
        return;
      case 'cancel':
        if (event.sourceId === this.meId && this.pendingCast) {
          this.pendingCast = null;
          this.cancels++;
        }
        return;
      case 'death':
        if (event.targetId === this.meId && this.deadSince === null) this.deadSince = event.t;
        return;
      case 'ability':
        return this.onAbility(event);
    }
  }

  snapshot(now: number): UptimeSnapshot | null {
    if (this.combatStart === null) return null;
    const until = Math.min(now, this.combatEnd);
    const dead = this.deadSince === null ? this.dead : [...this.dead, [this.deadSince, until] as const];
    const active = activeIntervals({
      combat: [[this.combatStart, this.combatEnd]],
      dead,
      enemyDamageTimes: this.enemyDamageTimes,
      now: until,
      graceSec: this.options.graceSec,
    });
    const factor = speedFactor(this.instantTimes, BASE_RECAST_SEC);
    const pct = uptimePct(active, gcdIntervals(this.uses, factor));
    return {
      pct,
      heat: pct === null ? null : heat(pct),
      activeSec: active.reduce((sum, [s, e]) => sum + (e - s), 0),
      gcdCount: this.uses.length,
      cancels: this.cancels,
      speedFactor: factor,
    };
  }

  private onCombat(t: number, inCombat: boolean): void {
    if (inCombat && (this.combatStart === null || this.combatEnd !== Infinity)) this.startPull(t);
    else if (!inCombat && this.combatStart !== null && this.combatEnd === Infinity) this.combatEnd = t;
  }

  private startPull(t: number): void {
    this.combatStart = t;
    this.combatEnd = Infinity;
    this.dead = [];
    this.deadSince = null;
    this.enemyDamageTimes = [];
    this.uses = [];
    this.instantTimes = [];
    this.pendingCast = null;
    this.cancels = 0;
  }

  private onAbility(event: Extract<LogEvent, { type: 'ability' }>): void {
    if (event.damage > 0 && isEnemy(event.targetId)) this.enemyDamageTimes.push(event.t);
    if (event.sourceId !== this.meId || event.targetIndex !== 0) return;

    if (this.deadSince !== null) {
      this.dead.push([this.deadSince, event.t]);
      this.deadSince = null;
    }

    const recastSec = this.recastOf(event.actionId);
    if (recastSec === undefined) return;

    const cast = this.pendingCast?.actionId === event.actionId ? this.pendingCast : null;
    this.pendingCast = null;
    if (cast) {
      this.uses.push({ t: cast.t, castSec: cast.castSec, recastSec });
    } else {
      this.uses.push({ t: event.t, castSec: 0, recastSec });
      this.instantTimes.push(event.t);
    }
  }
}
