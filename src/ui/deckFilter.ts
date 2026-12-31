import { type Idea } from '../domain/types.ts';

export type Filter = { categories: string[]; regions: string[] };

export const passes = (i: Idea, f: Filter) => (!f.categories.length || f.categories.includes(i.category)) && (!f.regions.length || f.regions.includes(i.region));
