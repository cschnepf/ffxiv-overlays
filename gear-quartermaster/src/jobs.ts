import data from '../data/jobs.json';

export interface Job {
  name: string;
  main: 'strength' | 'dexterity' | 'intelligence' | 'mind';
  modifier: number;
  start: number;
  tank?: boolean;
  baseClass?: number;
}

const jobs = data as Record<string, Job>;

export const JOB_IDS = Object.keys(jobs).map(Number);
export const jobOf = (jobId: number): Job | undefined => jobs[jobId];
// Arcanist leads to two jobs; the first is used until its soul crystal is on.
export const jobIdOf = (id: number) => JOB_IDS.find((jobId) => jobs[jobId]!.baseClass === id) ?? id;
export const isMagic = (job?: Job) => job?.main === 'intelligence' || job?.main === 'mind';
