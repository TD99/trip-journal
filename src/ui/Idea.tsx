import { Link, useParams } from 'react-router-dom';
import { useTrip } from '../data/trip.tsx';
import { castVote, clearVote } from '../data/actions.ts';
import { categoryLabel, type Choice } from '../domain/types.ts';
import { AnswerBar, Art, CHOICE_LABEL, FactBlocks, Icon, Modal, Seats, SourceLinks } from './bits.tsx';
import { AwayNotice, useAway } from './Away.tsx';
import { decisionLabel, GroupDecision } from './Decision.tsx';
import { isThere } from '../domain/availability.ts';
import { missing } from './IdeaForm.tsx';
import { Person } from './Person.tsx';
import { NoteEditor, NoteList } from './Notes.tsx';

/** `answers` shows how the group answered: from Results, never while discovering. */
export function IdeaPage({ onClose, answers }: { onClose: () => void; answers: boolean }) {
  const { ideaId } = useParams();
  const { trip, me, members, allMembers, ideas, ballots, names, notes, decisions, canEdit, availability } = useTrip();
  const away = useAway();
  const idea = ideas.find((i) => i.id === ideaId);
  if (!idea) return missing(onClose);

  const mine = ballots[me.id]?.[idea.id]?.c;
  const there = isThere(availability[me.id], trip.route, idea.region);
  const ids = members.filter((m) => m.rsvp !== 'none' && isThere(availability[m.id], trip.route, idea.region)).map((m) => m.id);
  const about = notes.filter((n) => n.target === `idea:${idea.id}`);
  const decision = decisions[idea.id];
  const archived = idea.status === 'archived';
  const pick = (c: Choice) => (mine === c ? clearVote(trip.id, me.id, idea) : castVote(trip.id, idea, me.id, c));
  return (
    <Modal
      label={idea.title}
      onClose={onClose}
      footer={
        !archived &&
        !away && (
          <>
            {!there && <p className="small soft center">You’re not in {idea.region}, so this one isn’t yours to answer.</p>}
            <AnswerBar value={there ? mine : undefined} onPick={pick} disabled={!there} />
            {there && (
              <button className="link small" aria-pressed={mine === 'skip'} onClick={() => pick('skip')}>
                {mine === 'skip' ? 'Skipped' : 'Skip this one'}
              </button>
            )}
          </>
        )
      }
    >
      <Art idea={idea} className="hero" />
      {away && <AwayNotice />}
      <div className="stack tight">
        <h1>{idea.title}</h1>
        <div className="chips">
          {idea.region && <span className="tag">{idea.region}</span>}
          <span className="tag">{categoryLabel(idea.category)}</span>
          {idea.tags.map((t) => (
            <span className="tag" key={t}>
              {t}
            </span>
          ))}
          {idea.provenance === 'ai' && <span className="tag warn">AI-suggested</span>}
          {decision && <span className={`tag ${decision === 'rejected' ? 'bad' : 'good'}`}>{decisionLabel(decision)}</span>}
          {archived && <span className="tag bad">Removed from the list</span>}
        </div>
        <p>{idea.summary}</p>
      </div>
      <FactBlocks idea={idea} />
      <section className="stack tight">
        <SourceLinks idea={idea} />
      </section>

      {!archived && answers && (
        <section className="stack tight">
          <Seats
            ids={ids}
            names={names}
            people={allMembers}
            state={(m) => ballots[m]?.[idea.id]?.c ?? null}
            label={CHOICE_LABEL}
            wrap={(id, face, text) => {
              const c = ballots[id]?.[idea.id]?.c;
              return (
                <Person
                  id={id}
                  label={text}
                  face={face}
                  fact={{ label: 'This idea', value: c ? CHOICE_LABEL[c] : 'No answer yet', tone: c === 'yes' ? 'coming' : c === 'must' ? 'maybe' : c === 'no' ? 'no' : 'none' }}
                />
              );
            }}
          />
        </section>
      )}

      {(!away || about.length > 0) && (
        <section className="panel stack">
          <h2>Notes</h2>
          {about.some((n) => n.memberId !== me.id || away) && <NoteList notes={about.filter((n) => n.memberId !== me.id || away)} showTarget={false} />}
          <NoteEditor key={idea.id} target={`idea:${idea.id}`} />
        </section>
      )}

      {canEdit && !archived && trip.decisionsOpen && <GroupDecision idea={idea} />}
      {canEdit && (
        <Link className="btn quiet" to={`/t/${trip.id}/idea/${idea.id}/edit`} replace>
          <Icon name="pen" size={18} />
          Edit this idea
        </Link>
      )}
    </Modal>
  );
}
