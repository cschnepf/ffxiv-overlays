export const nextPageStart = (start: number, shown: number, total: number) => (start + shown < total ? start + shown : 0);
