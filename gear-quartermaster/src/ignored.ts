export type SavedIgnores = Record<string, { level: number; ids: number[] }>;

// Choices only hold for the level they were made at, because the next level brings other gear.
export class IgnoreList {
  private jobs: SavedIgnores;

  constructor(saved: SavedIgnores = {}) {
    this.jobs = { ...saved };
  }

  at(jobId: number, level: number): Set<number> {
    const job = this.jobs[jobId];
    return new Set(job?.level === level ? job.ids : []);
  }

  toggle(jobId: number, level: number, id: number) {
    const ids = this.at(jobId, level);
    if (!ids.delete(id)) ids.add(id);
    this.jobs[jobId] = { level, ids: [...ids] };
  }

  save = (): SavedIgnores => this.jobs;
}
