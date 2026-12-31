// Writes the permanent admins into firestore.rules just before they are deployed. The addresses come
// from PERMANENT_ADMINS (comma separated), a setting of the deployment, so none is kept in the code.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const PLACE = 'function permanentAdmins() { return []; }';

/** The rules with these addresses as permanent admins. Refuses anything that is not a plain address. */
export function withPermanentAdmins(rules: string, list: string) {
  const addresses = list
    .split(',')
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);
  // The addresses end up inside quotes in the rules, so nothing that could leave them gets through.
  const wrong = addresses.find((a) => !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(a));
  // The address itself stays out of the message: deploy logs are public.
  if (wrong !== undefined) throw new Error('PERMANENT_ADMINS holds something that is not an email address.');
  if (!rules.includes(PLACE)) throw new Error('firestore.rules has no place for the permanent admins.');
  return rules.replace(PLACE, `function permanentAdmins() { return [${addresses.map((a) => `'${a}'`).join(', ')}]; }`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const list = process.env.PERMANENT_ADMINS ?? '';
  if (!list.trim()) console.log('::warning::PERMANENT_ADMINS is not set. Only the admins already in the database remain.');
  writeFileSync('firestore.rules', withPermanentAdmins(readFileSync('firestore.rules', 'utf8'), list));
  console.log('Permanent admins written into the rules.');
}
