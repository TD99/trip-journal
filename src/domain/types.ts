// Schema for everything stored in Firestore. Security rules mirror these shapes (firestore.rules).

/** Calendar date "YYYY-MM-DD" in the destination's timezone. Never convert through local time. */
export type Day = string;

export type Role = 'organizer' | 'helper' | 'editor' | 'viewer';
export const ROLES: { id: Role; label: string; can: string }[] = [
  { id: 'organizer', label: 'Organizer', can: 'Everything, including people, roles and trip details.' },
  { id: 'helper', label: 'Helper', can: 'Everything an organizer can, without travelling: not asked and not counted.' },
  { id: 'editor', label: 'Editor', can: 'Takes part and edits the route, ideas and notes.' },
  { id: 'viewer', label: 'Viewer', can: 'Takes part, but changes nothing shared.' },
];
/** Organizers and helpers run a trip. */
export const manages = (role: Role) => role === 'organizer' || role === 'helper';
export type Rsvp = 'coming' | 'maybe' | 'no' | 'none';

export interface RouteBlock {
  id: string;
  name: string;
  start: Day;
  end: Day;
  color?: string;
}

/** Used until someone picks a colour for a stop. */
const STOP_COLORS = ['#d9472f', '#8fbf26', '#27b96b', '#2b87d1', '#8a3fd1', '#d12f6b', '#d98a1f', '#1f9e9e'];
export const stopColor = (b: RouteBlock, i: number) => b.color ?? STOP_COLORS[i % STOP_COLORS.length];

export interface Folder {
  id: string;
  name: string;
  link: string;
}

export interface Trip {
  id: string;
  name: string;
  description: string;
  countries: string[];
  timezone: string;
  cover: { image: string; credit: string; creditUrl: string; accent: string };
  windowStart: Day;
  windowEnd: Day;
  /** Days before and after the trip for early arrivals and late departures. Missing on older trips, which use the usual. */
  extraDays?: number;
  confirmedStart: Day | null;
  confirmedEnd: Day | null;
  /** Tentative destination blocks. start = arrival day, end = departure day. */
  route: RouteBlock[];
  /** Off until an organizer switches it on. */
  decisionsOpen?: boolean;
  /** Nothing is removed: the trip moves to Deleted, where organizers can bring it back. */
  deleted?: boolean | null;
  /** Google Drive folders, named and arranged for the Files page. */
  folders?: Folder[] | null;
  /** Whether the Files page is shown. Off until an organizer turns it on. */
  showFiles?: boolean | null;
  createdBy: string;
}

/** trips/{t}/access/{email} — the allowlist. Only organizers can list these. A member without one cannot sign in. */
export interface Access {
  email: string;
  memberId: string;
  role: Role;
  tripId: string;
}

/** trips/{t}/members/{memberId} — visible to all members, holds no email address. */
export interface Member {
  id: string;
  name: string;
  role: Role;
  rsvp: Rsvp;
  joined: boolean;
  removed: boolean;
  /** Google profile picture, set by the member themselves on sign-in. */
  photo?: string;
  /** An admin who added themselves to the trip. */
  admin?: boolean;
}

export type DayStatus = 'yes' | 'maybe' | 'no';
export type EffectiveStatus = DayStatus | 'unknown';

export interface Availability {
  days: Record<Day, DayStatus>;
  arriveFrom: Day | null;
  arriveTo: Day | null;
  leaveFrom: Day | null;
  leaveTo: Day | null;
  origin: string;
}

export const emptyAvailability = (): Availability => ({
  days: {},
  arriveFrom: null,
  arriveTo: null,
  leaveFrom: null,
  leaveTo: null,
  origin: '',
});

/** Every note is visible to everyone on the trip. */
export interface Note {
  id: string;
  memberId: string;
  /** "trip", "day:2027-08-22", "range:2027-08-22:2027-08-25" or "idea:{ideaId}" */
  target: string;
  text: string;
}

export const CATEGORIES = [
  { id: 'places', label: 'Places' },
  { id: 'activities', label: 'Tours & activities' },
  { id: 'food', label: 'Food & drinks' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'nature', label: 'Nature & beaches' },
  { id: 'culture', label: 'Culture & museums' },
  { id: 'other', label: 'Other' },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]['id'];
export const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? 'Other';

export interface Facts {
  priceMin?: number;
  priceMax?: number;
  currency?: string;
  priceBasis?: 'person' | 'group';
  durationHours?: number;
  booking?: 'required' | 'recommended';
  setting?: 'indoor' | 'outdoor' | 'mixed';
  season?: string;
  accessibility?: string;
  groupSize?: string;
  bestTime?: 'morning' | 'afternoon' | 'evening' | 'night';
  effort?: 'easy' | 'moderate' | 'hard';
  payment?: 'cash' | 'card' | 'both';
  openingHours?: string;
  station?: string;
  bookAhead?: string;
  tip?: string;
}

/** The facts that are one of a few answers, with how each reads. */
export const FACT_CHOICES = {
  priceBasis: { person: 'Person', group: 'Group' },
  booking: { required: 'Required', recommended: 'Recommended' },
  setting: { indoor: 'Indoors', outdoor: 'Outdoors', mixed: 'Both' },
  bestTime: { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night' },
  effort: { easy: 'Easy', moderate: 'Some walking', hard: 'Strenuous' },
  payment: { cash: 'Cash only', card: 'Cards fine', both: 'Cash or card' },
} as const;

export interface IdeaContent {
  title: string;
  summary: string;
  category: CategoryId;
  tags: string[];
  region: string;
  facts: Facts;
  sources: string[];
  verification: 'checked' | 'unchecked' | 'estimate' | 'conflicting';
  lastChecked: Day | null;
  image: { url: string; page: string; credit: string; illustrative: boolean } | null;
  provenance: 'member' | 'ai' | 'research';
}

/** trips/{t}/ideas/{id}. Any traveller can add and edit; history lives in ideas/{id}/versions. */
export interface Idea extends IdeaContent {
  id: string;
  /** Goes up when a material fact changes, which puts the card back in people's decks. */
  version: number;
  status: 'published' | 'archived';
  createdBy: string;
  updatedBy: string;
}

export type Choice = 'yes' | 'must' | 'no' | 'skip';
export interface Vote {
  c: Choice;
  v: number;
  t: number;
}
export type Ballot = Record<string, Vote>;
export type Ballots = Record<string, Ballot>;

export type Decision = 'shortlist' | 'accepted' | 'rejected';
