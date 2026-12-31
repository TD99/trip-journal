// The "What's new" note is written in the pull request that makes the change. This reads it there,
// says what is missing, and puts the notes of a release together. scripts/release-notes.ts runs it.

export const HEADING = 'What will travellers notice?';
const LIMITS = { title: 60, text: 300 };
/** Changes that make a release. Others are not expected to show. */
const RELEASED = ['feat', 'fix', 'perf', 'revert'];
/** Files whose changes people see. */
const VISIBLE = /^(src\/(ui|themes|theming)\/|src\/styles\.css$|index\.html$|public\/)/;

export interface Note {
  icon: string;
  title: string;
  text: string;
}

/** Without comments, also one never closed. Again until none is left: taking one out can join the halves of another. */
function uncommented(text: string) {
  let out = text,
    before;
  do {
    before = out;
    out = out.replace(/<!--[\s\S]*?(-->|$)/g, '');
  } while (out !== before);
  return out;
}

/** The notes under the heading of a description. One begins again wherever a line repeats. */
export function parseNotes(body: string): Note[] {
  const lines = uncommented(body.replace(/\r/g, '')).split('\n');
  const start = lines.findIndex((l) => l.replace(/^#+\s*/, '').trim() === HEADING);
  if (start < 0) return [];
  const notes: Note[] = [];
  let note: Note = { icon: '', title: '', text: '' };
  let key: keyof Note | null = null;
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,6}\s/.test(line)) break;
    const found = /^\s*(icon|title|text)\s*:\s*(.*)$/i.exec(line);
    if (found) {
      key = found[1].toLowerCase() as keyof Note;
      if (note[key]) {
        notes.push(note);
        note = { icon: '', title: '', text: '' };
      }
      note[key] = found[2].trim();
    } else if (key === 'text' && line.trim()) note.text = `${note.text} ${line.trim()}`.trim();
  }
  notes.push(note);
  return notes.filter((n) => n.title || n.text);
}

export function checkPull({ title, body, files, icons }: { title: string; body: string; files: string[]; icons: string[] }) {
  const type = /^([a-z]+)(\([^)]*\))?!?:/.exec(title)?.[1] ?? '';
  const notes = parseNotes(body).map((n) => ({ ...n, icon: n.icon || 'star' }));
  const errors: string[] = [];
  const warnings: string[] = [];
  if (type === 'feat' && !notes.length) errors.push(`A feat: needs a note. Fill in "Title:" and "Text:" under "${HEADING}" in the description.`);
  for (const n of notes) {
    if (!n.title || !n.text) errors.push(`A note needs both a title and a text: "${n.title || n.text}".`);
    if (n.title.length > LIMITS.title) errors.push(`Keep the title to ${LIMITS.title} characters: "${n.title}".`);
    if (n.text.length > LIMITS.text) errors.push(`Keep the text of "${n.title}" to ${LIMITS.text} characters.`);
    if (!icons.includes(n.icon)) errors.push(`There is no icon "${n.icon}". Choose one of: ${icons.join(', ')}.`);
  }
  if (!RELEASED.includes(type) && files.some((f) => VISIBLE.test(f) && !f.includes('.test.')))
    warnings.push(`This changes what people see, but "${type}:" makes no release. If travellers should get it, title it fix: or feat:.`);
  return { errors, warnings, notes };
}

export interface Entry {
  version: string;
  items: Note[];
}

const order = (a: Entry, b: Entry) => b.version.localeCompare(a.version, 'en', { numeric: true });

/** The list with this version's entry written anew, newest first. Other versions are left as they are. */
export const withRelease = (releases: Entry[], version: string, notes: Note[]): Entry[] =>
  [...releases.filter((r) => r.version !== version), ...(notes.length ? [{ version, items: notes }] : [])].sort(order);
