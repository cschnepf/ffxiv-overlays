import { describe, expect, it } from 'vitest';
import { decodeDamage, parseLogLine } from '../src/logline';

const split = (raw: string) => raw.split('|');

describe('decodeDamage', () => {
  it('reads the top 16 bits as damage', () => {
    expect(decodeDamage('B90000')).toBe(0xb9);
  });

  it('handles the 0x4000 large-damage encoding', () => {
    expect(decodeDamage('426B4001')).toBe(82538);
  });
});

describe('parseLogLine', () => {
  it('parses an ability hit with damage, positional bonus and target index', () => {
    const line = split(
      '21|2026-12-17T12:08:18.0000000-07:00|10AAAAAA|Test Player|42|Demolish|40000AE0|Striking Dummy|11730003|B90000|0|0|0|0|0|0|0|0|0|0|0|0|0|0|5180|7482|0|10000|||1|2|3|4|5885|5885|10000|10000|||1|2|3|4|0010583F|0|1|00||01|42|42|0.100|8063|hash',
    );
    expect(parseLogLine(line)).toEqual({
      type: 'ability',
      t: Date.parse('2026-12-17T12:08:18.000-07:00') / 1000,
      sourceId: '10AAAAAA',
      actionId: 0x42,
      actionName: 'Demolish',
      targetId: '40000AE0',
      targetName: 'Striking Dummy',
      damage: 0xb9,
      bonusPct: 0x11,
      targetCurrentHp: 5180,
      targetMaxHp: 7482,
      targetIndex: 0,
      targetCount: 1,
    });
  });

  it('reports zero damage and zero bonus when the ability has no damage effect', () => {
    const line = split(
      '21|2026-12-17T12:00:00.0000000-07:00|10AAAAAA|Test Player|03|Sprint|10AAAAAA|Test Player|1E00000E|320000|0|0|0|0|0|0|0|0|0|0|0|0|0|0|1|1|0|0|||1|2|3|4|1|1|0|0|||1|2|3|4|0000DB68|0|1|00||01|03|03|0.100|34BC|hash',
    );
    expect(parseLogLine(line)).toMatchObject({ type: 'ability', damage: 0, bonusPct: 0 });
  });

  it('finds damage in a later effect slot', () => {
    const line = split(
      '22|2026-12-17T12:00:00.0000000-07:00|10AAAAAA|Test Player|8CF|Aeolian Edge|40000001|Mob|104|AA68000|44714003|37120000|0|0|0|0|0|0|0|0|0|0|0|0|100|200|0|0|||1|2|3|4|1|1|0|0|||1|2|3|4|0000DB68|1|3|00||01|8CF|8CF|0.100|34BC|hash',
    );
    expect(parseLogLine(line)).toMatchObject({ damage: 0x3712, bonusPct: 0x44, targetIndex: 1, targetCount: 3 });
  });

  it('parses a cast start', () => {
    const line = split('20|2026-12-17T12:00:00.5000000-07:00|10AAAAAA|Test Player|DF0|Stone III|40000001|Mob|2.35|0|0|0|0|hash');
    expect(parseLogLine(line)).toEqual({
      type: 'castStart',
      t: Date.parse('2026-12-17T12:00:00.500-07:00') / 1000,
      sourceId: '10AAAAAA',
      actionId: 0xdf0,
      castSec: 2.35,
    });
  });

  it('parses a cancelled cast', () => {
    const line = split('23|2026-12-17T12:00:01.0000000-07:00|10AAAAAA|Test Player|DF0|Stone III|Cancelled|hash');
    expect(parseLogLine(line)).toMatchObject({ type: 'cancel', sourceId: '10AAAAAA', actionId: 0xdf0 });
  });

  it('parses a death', () => {
    const line = split('25|2026-12-17T12:00:01.0000000-07:00|40000001|Mob|10AAAAAA|Test Player|hash');
    expect(parseLogLine(line)).toMatchObject({ type: 'death', targetId: '40000001', sourceId: '10AAAAAA' });
  });

  it('parses the ACT and in-game combat flags', () => {
    const line = split('260|2026-12-17T12:10:40.3780000-07:00|0|1|1|0|hash');
    expect(parseLogLine(line)).toMatchObject({ type: 'inCombat', inActCombat: false, inGameCombat: true });
  });

  it('parses player stats without keeping the content id', () => {
    const line = split('12|2026-12-17T09:45:05.2870000-07:00|20|586|251|590|101|183|202|586|488|438|101|183|365|542|341|341|4000FAKE000000|hash');
    const event = parseLogLine(line);
    expect(event).toEqual({
      type: 'playerStats',
      t: Date.parse('2026-12-17T09:45:05.287-07:00') / 1000,
      jobId: 20,
      stats: {
        strength: 586, dexterity: 251, vitality: 590, intelligence: 101, mind: 183, piety: 202,
        attackPower: 586, directHit: 488, criticalHit: 438, attackMagicPotency: 101, healMagicPotency: 183,
        determination: 365, skillSpeed: 542, spellSpeed: 341, tenacity: 341,
      },
    });
    expect(JSON.stringify(event)).not.toContain('4000FAKE');
  });

  it('reads tenacity from the older layout with an extra unknown field', () => {
    const line = split('12|2021-04-26T14:30:07.4910000-04:00|21|5456|326|6259|135|186|340|5456|380|3863|135|186|2628|1530|380|0|1260|4000FAKE000000|hash');
    expect(parseLogLine(line)).toMatchObject({ stats: { spellSpeed: 380, tenacity: 1260 } });
  });

  it('parses content finder settings', () => {
    const line = split('265|2024-01-04T21:12:02.4720000-05:00|40C|Sastasha|True|0|0|0|1|0|hash');
    expect(parseLogLine(line)).toMatchObject({ type: 'contentFinder', zoneId: 0x40c, inContentFinder: true, levelSync: 0 });
  });

  it('ignores line types it does not use', () => {
    expect(parseLogLine(split('01|2026-12-17T12:00:00.0000000-07:00|0039||chat|hash'))).toBeNull();
  });
});

describe('system messages', () => {
  const chat = (code: string, speaker: string, text: string) => ['00', '2026-12-21T14:36:58.0000000-07:00', code, speaker, text, 'hash'];

  it.each(['0039', '0839'])('reads game messages on channel %s', (code) => {
    expect(parseLogLine(chat(code, '', 'Hello.'))).toMatchObject({ type: 'systemMessage', text: 'Hello.' });
  });

  it('ignores what characters say', () => {
    expect(parseLogLine(chat('0039', 'Someone', 'I am equipped.'))).toBeNull();
    expect(parseLogLine(chat('000A', '', 'I am equipped.'))).toBeNull();
  });

  it.each([['80000001', 'music'], ['40000003', 'victory']])('reads duty command %s as %s', (command, signal) => {
    const line = split(`33|2026-12-17T13:04:00.0000000-07:00|800375AA|${command}|96|00|00|00|hash`);
    expect(parseLogLine(line)).toEqual({ type: 'dutySignal', t: Date.parse('2026-12-17T13:04:00.000-07:00') / 1000, signal });
  });

  it('skips other duty commands', () => {
    expect(parseLogLine(split('33|2026-12-17T13:04:00.0000000-07:00|800375AA|40000007|96|00|00|00|hash'))).toBeNull();
  });

  it('reads statuses gained and lost', () => {
    expect(parseLogLine('26|2026-12-28T19:38:23.8850000-07:00|A75|Surging Tempest|55.55|10AAAAAA|Someone|40000001|Boss|00|1|1|x'.split('|')))
      .toMatchObject({ type: 'statusGain', statusId: 0xa75, durationSec: 55.55, sourceId: '10AAAAAA', targetId: '40000001' });
    expect(parseLogLine('30|2026-12-28T19:41:42.2270000-07:00|A75|Surging Tempest|0.00|10AAAAAA|Someone|40000001|Boss|00|1|1|x'.split('|')))
      .toMatchObject({ type: 'statusLose', statusId: 0xa75, sourceId: '10AAAAAA', targetId: '40000001' });
  });

  it('reads the job and synced level of a combatant, without their name', () => {
    const event = parseLogLine('03|2026-12-30T14:46:59.2160000-07:00|10AAAAAA|Someone|15|5A|0000|4A|World|0|0|1|1'.split('|'));
    expect(event).toMatchObject({ type: 'combatant', id: '10AAAAAA', jobId: 21, level: 90 });
    expect(JSON.stringify(event)).not.toContain('Someone');
  });
});
