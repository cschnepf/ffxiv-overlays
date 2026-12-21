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

  it('gives up on a job once another one is played, keeping what is not about gear', () => {
    const done: string[] = [];
    const line = new WaitingLine((jobId) => jobId === 20);
    line.add(19, () => done.push('paladin stats'));
    line.add(null, () => done.push('paladin gear'));
    line.add(null, () => done.push('entered duty'), true);
    line.play(19);
    expect(line.waitingFor).toBe(19);
    line.play(20);
    line.add(20, () => done.push('monk stats'));
    expect(done).toEqual(['entered duty', 'monk stats']);
    expect(line.waitingFor).toBeNull();
  });
});
