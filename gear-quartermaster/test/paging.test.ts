import { describe, expect, it } from 'vitest';
import { Pager } from '../src/paging';

describe('Pager', () => {
  it('starts at the top with nowhere to go back to', () => {
    const pager = new Pager();
    expect(pager.start).toBe(0);
    expect(pager.canGoBack).toBe(false);
  });

  it('moves on by what was shown and back to the same places', () => {
    const pager = new Pager();
    pager.next(3);
    pager.next(2);
    expect(pager.start).toBe(5);
    pager.back();
    expect(pager.start).toBe(3);
    pager.back();
    expect(pager).toMatchObject({ start: 0, canGoBack: false });
  });

  it('stays at the top when going back from there', () => {
    const pager = new Pager();
    pager.back();
    expect(pager.start).toBe(0);
  });

  it('returns to the top when the list no longer reaches the page', () => {
    const pager = new Pager();
    pager.next(8);
    pager.keepWithin(10);
    expect(pager.start).toBe(8);
    pager.keepWithin(5);
    expect(pager).toMatchObject({ start: 0, canGoBack: false });
  });
});
