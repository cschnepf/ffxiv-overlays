import type { Piece } from '../src/items';
import { findItem, type Item, setGear } from '../src/items';
import gear from './fixtures/gear.json';

export const JOBS = { PLD: 19, MNK: 20, WAR: 21, WHM: 24, BLM: 25, MCH: 31, RPR: 39 };

// A sample of real gear: the best pieces and runners-up at the levels the tests use.
for (const [name, items] of Object.entries(gear)) setGear(JOBS[name as keyof typeof gear], items as unknown as Item[]);

export const piece = (logName: string, hq = false, jobId = JOBS.MNK): Piece => {
  const item = findItem(logName, jobId);
  if (!item) throw new Error(`no item called ${logName}`);
  return { item, hq };
};

export const claws = piece('pair of dreadwyrm claws');
export const jamadhars = piece('pair of titanium jamadhars', true);
