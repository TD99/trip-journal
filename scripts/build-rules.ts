// Firestore takes a single rules file. This puts firestore.rules together from the parts in rules/,
// which are what to edit. The assembled file is committed, so that deploying it or an older tag needs
// no step; a test fails when it no longer matches the parts.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** In the order they appear. The parts under `trips` sit inside one trip's block. */
const SHARED = ['helpers', 'admins'];
const TRIPS = ['trip', 'history', 'people', 'calendar', 'ideas', 'ballots'];

const TOP = `// Generated from rules/ by scripts/build-rules.ts. Edit there, then run \`npm run build:rules\`.
rules_version = '2';
// Deny by default. Access = verified Google email that is on the trip's allowlist, or a website admin.
service cloud.firestore {
  match /databases/{db}/documents {

`;

const read = (name: string) => readFileSync(new URL(`../rules/${name}.rules`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

export const assembled = () => `${TOP}${SHARED.map(read).join('')}    match /trips/{t} {\n${TRIPS.map((name) => read(`trips/${name}`)).join('')}    }\n  }\n}\n`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(new URL('../firestore.rules', import.meta.url), assembled());
