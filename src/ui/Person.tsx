import type { ReactNode } from 'react';
import { useTrip } from '../data/trip.tsx';
import { ROLES } from '../domain/types.ts';
import { Avatar, Popover } from './bits.tsx';

const ANSWER = { coming: 'Coming', maybe: 'Maybe', no: 'Not coming', none: 'Not said yet' };

/** Something this person said or did about whatever the avatar sits next to. */
export interface PersonFact { label: string; value: string; tone?: 'good' | 'bad' | 'warn' }

/** Someone's avatar, which opens who they are. `face` replaces the picture. */
export function Person({ id, size = 32, fact, label, face, className = '' }: { id: string; size?: number; fact?: PersonFact; label?: string; face?: ReactNode; className?: string }) {
  const { allMembers, me } = useTrip();
  const m = allMembers[id];
  const name = m?.name ?? 'Website admin';
  return (
    <Popover hover className={`person-pop ${className}`} label={label ?? name} button={face ?? <Avatar name={name} photo={m?.photo} size={size} />}>
      <div className="person-card">
        <div className="person-head">
          <Avatar name={name} photo={m?.photo} size={48} />
          <div>
            <strong>{name}</strong>
            <span className="soft">{m ? `${ROLES.find((r) => r.id === m.role)?.label}${m.id === me.id ? ', you' : ''}` : 'Not a traveller'}</span>
          </div>
          {m && <span className={`rsvp ${m.rsvp}`}>{ANSWER[m.rsvp]}</span>}
        </div>
        {m && fact && (
          <dl>
            <div><dt>{fact.label}</dt><dd><span className={`tag ${fact.tone ?? ''}`}>{fact.value}</span></dd></div>
          </dl>
        )}
      </div>
    </Popover>
  );
}
