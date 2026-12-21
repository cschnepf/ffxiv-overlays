export type GetJson = (url: string, signal: AbortSignal) => Promise<any>;

export const getJson: GetJson = async (url, signal) => {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};
