import { describe, expect, it } from 'vitest';
import { rotationTable } from '../src/rotation-table';

const COMBAT_JOBS = [19, 20, 21, 22, 23, 24, 25, 27, 28, 30, 31, 32, 33, 34, 35, 37, 38, 39, 40, 41, 42];

describe('rotationTable', () => {
  it('covers every combat job except the limited ones', () => {
    expect(Object.keys(rotationTable).map(Number)).toEqual(COMBAT_JOBS);
  });

  it('lists the stages of each cooldown from low level to high', () => {
    for (const { cooldowns } of Object.values(rotationTable)) {
      for (const { stages } of cooldowns) expect(stages.map((s) => s.level)).toEqual(stages.map((s) => s.level).sort((a, b) => a - b));
    }
  });

  it('never lists an action twice for a job', () => {
    for (const { cooldowns } of Object.values(rotationTable)) {
      const ids = cooldowns.flatMap((c) => c.actionIds);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
