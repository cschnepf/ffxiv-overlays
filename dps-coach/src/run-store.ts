import type { BestRun, BestRuns } from './best-run';

function isRun(value: unknown): value is BestRun {
  const run = value as BestRun | null;
  return typeof run?.pct === 'number' && Array.isArray(run.curve);
}

export class RunStore implements BestRuns {
  private readonly runs: Map<string, BestRun>;

  constructor(private readonly open: () => Pick<Storage, 'getItem' | 'setItem'>, private readonly name: string) {
    this.runs = this.load();
  }

  get(key: string): BestRun | undefined {
    return this.runs.get(key);
  }

  set(key: string, run: BestRun): void {
    this.runs.set(key, run);
    try {
      this.open().setItem(this.name, JSON.stringify(Object.fromEntries(this.runs)));
    } catch (error) {
      console.warn('Best runs will be lost when the overlay closes', error);
    }
  }

  private load(): Map<string, BestRun> {
    try {
      const saved = JSON.parse(this.open().getItem(this.name) ?? '{}') ?? {};
      return new Map(Object.entries(saved).filter((entry): entry is [string, BestRun] => isRun(entry[1])));
    } catch {
      return new Map();
    }
  }
}
