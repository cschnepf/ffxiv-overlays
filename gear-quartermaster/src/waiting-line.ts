interface Step {
  jobId: number | null;
  act: () => void;
}

// Gear messages mean nothing until the job's gear list is in, so they wait here in order.
export class WaitingLine {
  private steps: Step[] = [];
  private isReady: (jobId: number) => boolean;

  constructor(isReady: (jobId: number) => boolean) {
    this.isReady = isReady;
  }

  get waitingFor(): number | null {
    const jobId = this.steps[0]?.jobId ?? null;
    return jobId !== null && !this.isReady(jobId) ? jobId : null;
  }

  add(jobId: number | null, act: () => void) {
    this.steps.push({ jobId, act });
    this.run();
  }

  run() {
    while (this.steps.length > 0 && this.waitingFor === null) this.steps.shift()!.act();
  }
}
