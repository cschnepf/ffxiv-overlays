interface Step {
  jobId: number | null;
  act: () => void;
  lasting: boolean;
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

  // Otherwise a job whose list can't be fetched would block the ones that are saved.
  play(jobId: number) {
    const { waitingFor } = this;
    if (waitingFor === null || waitingFor === jobId) return;
    this.steps = this.steps.filter(({ lasting }) => lasting);
    this.run();
  }

  add(jobId: number | null, act: () => void, lasting = false) {
    this.steps.push({ jobId, act, lasting });
    this.run();
  }

  run() {
    while (this.steps.length > 0 && this.waitingFor === null) this.steps.shift()!.act();
  }
}
