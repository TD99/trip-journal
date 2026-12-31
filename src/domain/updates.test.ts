import { describe, expect, it } from 'vitest';
import { APP, announcementId, current, PUBLIC, readApp, readPublic } from './settings.ts';
import { nextStep, readLatest, required, type Situation } from './updates.ts';

const latest = { version: '1.5.0', build: 'b', worker: 'sw-b.js', releases: [] };
const start: Situation = { settings: PUBLIC, running: { version: '1.4.0', build: 'a' }, latest, quietUntil: 0, now: 100, launching: true, launchScreen: true };
const ask = { ...PUBLIC, updates: 'ask' as const };

describe('when a newer version is taken', () => {
  it('does nothing without one', () => {
    expect(nextStep({ ...start, latest: null })).toBe('none');
    expect(nextStep({ ...start, latest: { ...latest, build: 'a' } })).toBe('none');
  });
  it('installs on launch behind the launch screen, and otherwise only offers', () => {
    expect(nextStep(start)).toBe('install');
    expect(nextStep({ ...start, launchScreen: false })).toBe('offer');
    expect(nextStep({ ...start, launching: false })).toBe('offer');
  });
  it('asks first when set to, on a computer too, and stays quiet after Later', () => {
    expect(nextStep({ ...start, settings: ask })).toBe('ask');
    expect(nextStep({ ...start, settings: ask, launchScreen: false })).toBe('ask');
    expect(nextStep({ ...start, settings: ask, quietUntil: 101 })).toBe('none');
    expect(nextStep({ ...start, settings: ask, quietUntil: 100 })).toBe('ask');
  });
  it('installs a version that is too old at launch, whatever was chosen', () => {
    const settings = { ...ask, minVersion: '1.5.0' };
    expect(nextStep({ ...start, settings, quietUntil: 1000 })).toBe('install');
    expect(nextStep({ ...start, settings, launchScreen: false })).toBe('install');
    // Nothing is reloaded under someone's hands.
    expect(nextStep({ ...start, settings, launching: false })).toBe('ask');
  });
  it('never forces an update that would not get far enough, which would loop', () => {
    expect(required('2.0.0', '1.4.0', '1.5.0')).toBe(false);
    expect(required('1.5.0', '1.5.0', '1.5.1')).toBe(false);
    expect(required('', '1.0.0', '1.5.0')).toBe(false);
  });
  it('reads only a version file that names a worker of ours', () => {
    expect(readLatest(latest)).toEqual(latest);
    expect(readLatest({ ...latest, worker: '../other.js' })).toBeNull();
    expect(readLatest({ ...latest, worker: 'https://elsewhere.test/sw-b.js' })).toBeNull();
    expect(readLatest('<!doctype html>')).toBeNull();
  });
});

describe('settings', () => {
  it('fall back to their defaults for anything missing or unreadable', () => {
    expect(readPublic(undefined)).toEqual(PUBLIC);
    expect(readPublic({ updates: 'never', minVersion: 'new', requests: 'no' })).toEqual(PUBLIC);
    expect(readApp({ announcement: { text: 'Hi', until: 'soon' }, maintenance: 'yes', createTrips: 'all' })).toEqual(APP);
  });
  it('show an announcement through its last day', () => {
    const a = { text: 'Hi', until: '2027-01-05' };
    expect(current(a, '2027-01-05')).toBe(a);
    expect(current(a, '2027-01-06')).toBeNull();
    expect(announcementId(a)).not.toBe(announcementId({ ...a, text: 'Bye' }));
  });
});
