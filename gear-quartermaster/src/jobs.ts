import data from '../data/jobs.json';

export interface Job {
  name: string;
  main: 'strength' | 'dexterity' | 'intelligence' | 'mind';
  modifier: number;
  start: number;
  tank?: boolean;
  baseClass?: number;
}

type Names = [output: string, finesse: string, points: string];

export interface Trade {
  name: string;
  stats: Names;
  short: Names;
}

const jobs = data as Record<string, Job>;

export const JOB_IDS = Object.keys(jobs).map(Number);
export const jobOf = (jobId: number): Job | undefined => jobs[jobId];
const CRAFTERS = ['CRP', 'BSM', 'ARM', 'GSM', 'LTW', 'WVR', 'ALC', 'CUL'];
const GATHERERS = ['MIN', 'BTN', 'FSH'];
const FIRST_TRADE = 8;
const trades: Trade[] = [
  ...CRAFTERS.map((name): Trade => ({ name, stats: ['Craftsmanship', 'Control', 'CP'], short: ['craft', 'control', 'CP'] })),
  ...GATHERERS.map((name): Trade => ({ name, stats: ['Gathering', 'Perception', 'GP'], short: ['gather', 'perception', 'GP'] })),
];
export const tradeOf = (jobId: number): Trade | undefined => trades[jobId - FIRST_TRADE];
export const nameOf = (jobId: number) => (jobOf(jobId) ?? tradeOf(jobId))?.name;
// Arcanist leads to two jobs; the first is used until its soul crystal is on.
export const jobIdOf = (id: number) => JOB_IDS.find((jobId) => jobs[jobId]!.baseClass === id) ?? id;
export const isMagic = (job?: Job) => job?.main === 'intelligence' || job?.main === 'mind';
