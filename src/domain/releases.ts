import type { Release } from '../releases.ts';

const parts = (version: string) => version.split('.').map(Number);
export const compare = (a: string, b: string) => {
  const [x, y] = [parts(a), parts(b)];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

/** The releases someone has not been told about yet, newest first. */
export const unseen = (releases: Release[], seen: string, running: string) => releases
  .filter((r) => compare(r.version, seen) > 0 && compare(r.version, running) <= 0)
  .sort((a, b) => compare(b.version, a.version));

/** The entry a version cannot go without: the one for its x.y.0. The first release had nothing before it. */
export const required = (version: string) => {
  const [major, minor] = parts(version);
  return major === 1 && minor === 0 ? null : `${major}.${minor}.0`;
};
