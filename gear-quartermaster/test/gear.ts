import type { Piece } from '../src/items';
import { findItem } from '../src/items';

export const piece = (logName: string, hq = false): Piece => {
  const item = findItem(logName);
  if (!item) throw new Error(`no item called ${logName}`);
  return { item, hq };
};

export const claws = piece('pair of dreadwyrm claws');
export const jamadhars = piece('pair of titanium jamadhars', true);
