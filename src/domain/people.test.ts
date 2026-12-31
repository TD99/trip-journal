import { describe, expect, it } from 'vitest';
import { listPeople, listTrips, readEmails } from './people.ts';

const access = (email: string, tripId: string, role = 'editor' as const) => ({ email, tripId, role, memberId: `m-${email}` });
const none = { admins: [], people: [], bans: [], seen: [], access: [] };

describe('the admin center’s people', () => {
  it('lists everyone invited, blocked or on a guest list, once', () => {
    const list = listPeople({
      ...none,
      admins: [{ id: 'root@x.org', permanent: true }],
      people: [
        { id: 'col@x.org', role: 'collaborator' },
        { id: 'root@x.org', role: 'user' },
      ],
      bans: [{ id: 'bad@x.org' }],
      seen: [{ id: 'ana@x.org', name: 'Ana', at: 5 }],
      access: [access('ana@x.org', 'a'), access('ana@x.org', 'b')],
    });
    expect(list.map((p) => [p.email, p.role, p.permanent, p.banned, p.trips.length])).toEqual([
      ['ana@x.org', 'user', false, false, 2],
      ['bad@x.org', 'user', false, true, 0],
      ['col@x.org', 'collaborator', false, false, 0],
      ['root@x.org', 'admin', true, false, 0],
    ]);
    expect(list[0]).toMatchObject({ name: 'Ana', seenAt: 5 });
  });

  it('lists trips from the directory and, for those not in it yet, from the guest lists', () => {
    const rows = listTrips(
      [{ id: 'a', name: 'Alps', organizers: ['Ana'], people: 3, activeAt: 7 }],
      [access('ana@x.org', 'a'), { ...access('oli@x.org', 'b'), role: 'organizer' }, access('eve@x.org', 'b')],
    );
    expect(rows).toEqual([
      { id: 'a', name: 'Alps', organizers: ['Ana'], people: 3, activeAt: 7, deleted: false },
      { id: 'b', name: 'Unnamed trip', organizers: ['oli@x.org'], people: 2, activeAt: 0, deleted: false },
    ]);
  });

  it('reads several addresses from what was pasted', () => {
    expect(readEmails('Ana <ANA@x.org>, ben@x.org; ana@x.org\nnope@ x')).toEqual({ emails: ['ana@x.org', 'ben@x.org'], wrong: ['nope@'] });
  });
});
