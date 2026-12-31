// What people paste is rarely a bare link: a capital H from the keyboard, a space, no https://, or a
// whole shared message. Every typed link is tidied here; the database only takes lower-case https://.

/** Room for long file names, which grow ninefold per character when percent encoded. */
export const LINK_LIMIT = 2000;

export type LinkProblem = 'none' | 'insecure' | 'long';

/** Punctuation that belongs to the sentence around a link, not to the link. */
function trimEnd(link: string) {
  let out = link.replace(/[.,;:!?'"<>\]]+$/, '');
  // File names often end in a bracket of their own.
  while (out.endsWith(')') && out.split(')').length > out.split('(').length) out = out.slice(0, -1).replace(/[.,;:!?'"<>\]]+$/, '');
  return out;
}

export function cleanLink(input: unknown): { url: string; problem?: undefined } | { url?: undefined; problem: LinkProblem } {
  const text = typeof input === 'string' ? input.trim() : '';
  let found = /https?:\/\/\S+/i.exec(text)?.[0];
  // Without a scheme it has to be the whole text and look like an address: a name, a dot, a place.
  if (!found && /^(www\.\S+|[\p{L}\d-]+(\.[\p{L}\d-]+)*\.\p{L}{2,}\/\S*)$/iu.test(text)) found = `https://${text}`;
  if (!found) return { problem: 'none' };
  try {
    const url = new URL(trimEnd(found));
    if (url.protocol === 'http:') return { problem: 'insecure' };
    return url.href.length > LINK_LIMIT ? { problem: 'long' } : { url: url.href };
  } catch {
    return { problem: 'none' };
  }
}

const SAYS: Record<LinkProblem, string> = {
  none: 'is not a link.',
  insecure: 'is not secure: it has to start with https://, not http://.',
  long: `is too long: ${LINK_LIMIT} characters at most.`,
};

/** What is wrong with a link typed into the named field, or nothing. An empty field is fine. */
export function linkProblem(input: string, field: string) {
  if (!input.trim()) return null;
  const { problem } = cleanLink(input);
  return problem ? `The ${field} ${SAYS[problem]}` : null;
}

/** The tidied link, or the text as it was where it cannot be one, so that nothing typed is lost. */
export const tidyLink = (input: string) => (input.trim() ? (cleanLink(input).url ?? input) : '');
