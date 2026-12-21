export class Pager {
  // Pages differ in length, so going back needs the exact places visited.
  private visited: number[] = [];
  start = 0;

  get canGoBack() {
    return this.visited.length > 0;
  }

  next(shown: number) {
    this.visited.push(this.start);
    this.start += shown;
  }

  back() {
    this.start = this.visited.pop() ?? 0;
  }

  keepWithin(total: number) {
    if (this.start < total) return;
    this.visited = [];
    this.start = 0;
  }
}
