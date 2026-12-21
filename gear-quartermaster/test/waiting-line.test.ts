import { describe, expect, it } from 'vitest';
import { WaitingLine } from '../src/waiting-line';

describe('WaitingLine', () => {
  it('holds everything behind a job whose gear is missing, then runs it in order', () => {
    const ready = new Set([20]);
    const ran: string[] = [];
    const line = new WaitingLine((jobId) => ready.has(jobId));
    line.add(20, () => ran.push('monk'));
    line.add(21, () => ran.push('warrior'));
    line.add(null, () => ran.push('axe equipped'));
    expect(ran).toEqual(['monk']);
    expect(line.waitingFor).toBe(21);
    ready.add(21);
    line.run();
    expect(ran).toEqual(['monk', 'warrior', 'axe equipped']);
    expect(line.waitingFor).toBeNull();
  });
});
