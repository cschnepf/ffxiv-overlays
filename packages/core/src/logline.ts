export interface PlayerStats {
  strength: number; dexterity: number; vitality: number; intelligence: number; mind: number; piety: number;
  attackPower: number; directHit: number; criticalHit: number; attackMagicPotency: number; healMagicPotency: number;
  determination: number; skillSpeed: number; spellSpeed: number; tenacity: number;
}

export type LogEvent =
  | {
      type: 'ability'; t: number; sourceId: string; actionId: number; actionName: string; targetId: string; targetName: string;
      damage: number; bonusPct: number; targetCurrentHp: number; targetMaxHp: number; targetIndex: number; targetCount: number;
    }
  | { type: 'castStart'; t: number; sourceId: string; actionId: number; castSec: number }
  | { type: 'cancel'; t: number; sourceId: string; actionId: number; reason: string }
  | { type: 'statusGain'; t: number; statusId: number; durationSec: number; sourceId: string; targetId: string }
  | { type: 'statusLose'; t: number; statusId: number; sourceId: string; targetId: string }
  | { type: 'combatant'; t: number; id: string; jobId: number; level: number }
  | { type: 'death'; t: number; targetId: string; sourceId: string }
  | { type: 'inCombat'; t: number; inActCombat: boolean; inGameCombat: boolean }
  | { type: 'dutySignal'; t: number; signal: 'music' | 'victory' }
  | { type: 'playerStats'; t: number; jobId: number; stats: PlayerStats }
  | { type: 'systemMessage'; t: number; text: string }
  | { type: 'contentFinder'; t: number; zoneId: number; inContentFinder: boolean; levelSync: number };

const DAMAGE_EFFECTS = new Set([0x03, 0x05, 0x06]);
const SYSTEM_CHANNELS = new Set(['0039', '0839']);
const DUTY_SIGNALS: Record<string, 'music' | 'victory'> = { '80000001': 'music', '40000003': 'victory' };
const EFFECT_SLOTS = 8;
const FIRST_EFFECT_INDEX = 8;

const STAT_ORDER = [
  'strength', 'dexterity', 'vitality', 'intelligence', 'mind', 'piety', 'attackPower', 'directHit',
  'criticalHit', 'attackMagicPotency', 'healMagicPotency', 'determination', 'skillSpeed', 'spellSpeed',
] as const;

// ACT writes 7 fractional digits; trim to milliseconds so every JS engine parses it.
function parseTime(timestamp: string): number {
  return Date.parse(timestamp.replace(/(\.\d{3})\d+/, '$1')) / 1000;
}

const hex = (field: string | undefined) => parseInt(field || '0', 16);
const num = (field: string | undefined) => Number(field || 0);

export function decodeDamage(field: string): number {
  const value = field.padStart(8, '0');
  const [a, b, c, d] = [0, 2, 4, 6].map((i) => parseInt(value.slice(i, i + 2), 16)) as [number, number, number, number];
  if (c & 0x40) return (d << 16) + (a << 8) + (b - d);
  return (a << 8) + b;
}

function damageEffect(line: string[]): { damage: number; bonusPct: number } {
  for (let slot = 0; slot < EFFECT_SLOTS; slot++) {
    const flags = hex(line[FIRST_EFFECT_INDEX + slot * 2]);
    if (DAMAGE_EFFECTS.has(flags & 0xff)) {
      return { damage: decodeDamage(line[FIRST_EFFECT_INDEX + slot * 2 + 1] ?? '0'), bonusPct: (flags >>> 24) & 0xff };
    }
  }
  return { damage: 0, bonusPct: 0 };
}

function parseStats(line: string[]): PlayerStats {
  const stats = Object.fromEntries(STAT_ORDER.map((name, i) => [name, num(line[3 + i])])) as Omit<PlayerStats, 'tenacity'>;
  // Newer ACT builds dropped an unknown field before tenacity, so count back from the content id instead.
  return { ...stats, tenacity: num(line[line.length - 3]) };
}

export function parseLogLine(line: string[]): LogEvent | null {
  const [type, timestamp = ''] = line;
  const t = parseTime(timestamp);
  switch (type) {
    case '00':
      return SYSTEM_CHANNELS.has(line[2] ?? '') && !line[3] ? { type: 'systemMessage', t, text: line[4] ?? '' } : null;
    case '21':
    case '22':
      return {
        type: 'ability', t, sourceId: line[2] ?? '', actionId: hex(line[4]), actionName: line[5] ?? '', targetId: line[6] ?? '', targetName: line[7] ?? '',
        ...damageEffect(line),
        targetCurrentHp: num(line[24]), targetMaxHp: num(line[25]), targetIndex: num(line[45]), targetCount: num(line[46]),
      };
    case '20':
      return { type: 'castStart', t, sourceId: line[2] ?? '', actionId: hex(line[4]), castSec: num(line[8]) };
    case '23':
      return { type: 'cancel', t, sourceId: line[2] ?? '', actionId: hex(line[4]), reason: line[6] ?? '' };
    case '25':
      return { type: 'death', t, targetId: line[2] ?? '', sourceId: line[4] ?? '' };
    case '26':
      return { type: 'statusGain', t, statusId: hex(line[2]), durationSec: num(line[4]), sourceId: line[5] ?? '', targetId: line[7] ?? '' };
    case '30':
      return { type: 'statusLose', t, statusId: hex(line[2]), sourceId: line[5] ?? '', targetId: line[7] ?? '' };
    case '03':
      return { type: 'combatant', t, id: line[2] ?? '', jobId: hex(line[4]), level: hex(line[5]) };
    case '33': {
      const signal = DUTY_SIGNALS[line[3] ?? ''];
      return signal ? { type: 'dutySignal', t, signal } : null;
    }
    case '260':
      return { type: 'inCombat', t, inActCombat: line[2] === '1', inGameCombat: line[3] === '1' };
    case '12':
      return { type: 'playerStats', t, jobId: num(line[2]), stats: parseStats(line) };
    case '265':
      return { type: 'contentFinder', t, zoneId: hex(line[2]), inContentFinder: line[4] === 'True', levelSync: num(line[9]) };
    default:
      return null;
  }
}
