import type { CategoryId } from '../domain/types.ts';
import type { IconName } from './bits.tsx';

export const CATEGORY_ICON: Record<CategoryId, IconName> = {
  places: 'pin',
  activities: 'bolt',
  food: 'food',
  shopping: 'bag',
  nature: 'leaf',
  culture: 'temple',
  other: 'dots',
};
