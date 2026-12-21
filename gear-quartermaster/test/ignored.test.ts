import { describe, expect, it } from 'vitest';
import { IgnoreList, type SavedIgnores } from '../src/ignored';

const [MNK, PLD] = [20, 19];

describe('IgnoreList', () => {
  it('ignores a piece and brings it back', () => {
    const list = new IgnoreList();
    list.toggle(MNK, 56, 7);
    expect([...list.at(MNK, 56)]).toEqual([7]);
    list.toggle(MNK, 56, 7);
    expect([...list.at(MNK, 56)]).toEqual([]);
  });

  it('keeps each job apart', () => {
    const list = new IgnoreList();
    list.toggle(MNK, 56, 7);
    expect(list.at(PLD, 100).size).toBe(0);
    list.toggle(PLD, 100, 8);
    expect([...list.at(MNK, 56)]).toEqual([7]);
  });

  it('starts over when the job levels up', () => {
    const list = new IgnoreList();
    list.toggle(MNK, 56, 7);
    expect(list.at(MNK, 57).size).toBe(0);
    list.toggle(MNK, 57, 9);
    expect([...list.at(MNK, 57)]).toEqual([9]);
  });

  it('survives a reload', () => {
    const list = new IgnoreList();
    list.toggle(MNK, 56, 7);
    const saved = JSON.parse(JSON.stringify(list.save())) as SavedIgnores;
    expect([...new IgnoreList(saved).at(MNK, 56)]).toEqual([7]);
  });
});
