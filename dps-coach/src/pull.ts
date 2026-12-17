import type { LogEvent } from '@ffxiv/core';

export type PullChange = 'start' | 'end' | null;

export class PullState {
  private inPull = false;

  // Striking dummies keep the game's combat flag on indefinitely; ACT's encounter flag drops after idle time.
  change(event: Extract<LogEvent, { type: 'inCombat' }>): PullChange {
    const fighting = event.inActCombat && event.inGameCombat;
    if (fighting === this.inPull) return null;
    this.inPull = fighting;
    return fighting ? 'start' : 'end';
  }
}
