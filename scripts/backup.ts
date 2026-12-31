/**
 * Saves the whole database to one encrypted file, and writes it back.
 *
 *   node scripts/backup.ts export <file> [--project id]
 *   node scripts/backup.ts check <file>
 *   node scripts/backup.ts restore <file> [--trip id] [--project id --yes]
 *
 * The passphrase is read from BACKUP_PASSPHRASE. Without --project it uses the local emulator.
 * Restoring overwrites the documents in the file and leaves those added since.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { DocumentReference, GeoPoint, getFirestore, Timestamp, type CollectionReference } from 'firebase-admin/firestore';
import { decode, encode, onlyTrip, open, seal, type Backup, type Kinds } from './backup-format.ts';

const {
  values: args,
  positionals: [mode, file],
} = parseArgs({ allowPositionals: true, options: { project: { type: 'string' }, trip: { type: 'string' }, yes: { type: 'boolean' } } });
if (!['export', 'check', 'restore'].includes(mode) || !file) throw new Error('Usage: node scripts/backup.ts export|check|restore <file>');
const passphrase = process.env.BACKUP_PASSPHRASE ?? '';
if (!passphrase) throw new Error('Set BACKUP_PASSPHRASE.');

/** Counts only: this log is public. */
const summary = (b: Backup) => `${b.documents.length} documents, ${b.documents.filter((d) => /^trips\/[^/]+$/.test(d.path)).length} trips, saved ${b.at}`;

function database() {
  if (!args.project) process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
  initializeApp(args.project ? { projectId: args.project, credential: applicationDefault() } : { projectId: 'demo-journal' });
  const db = getFirestore();
  const kinds: Kinds = {
    isTimestamp: (v): v is Timestamp => v instanceof Timestamp,
    isPoint: (v): v is GeoPoint => v instanceof GeoPoint,
    isRef: (v): v is DocumentReference => v instanceof DocumentReference,
    timestamp: (s, n) => new Timestamp(s, n),
    point: (lat, lng) => new GeoPoint(lat, lng),
    ref: (path) => db.doc(path),
  };
  return { db, kinds };
}

if (mode === 'export') {
  const { db, kinds } = database();
  const documents: Backup['documents'] = [];
  const walk = async (collection: CollectionReference) => {
    // Also the ones that only hold collections of their own.
    for (const ref of await collection.listDocuments()) {
      const found = await ref.get();
      if (found.exists) documents.push({ path: ref.path, data: encode(found.data(), kinds) as Record<string, unknown> });
      for (const inner of await ref.listCollections()) await walk(inner);
    }
  };
  for (const collection of await db.listCollections()) await walk(collection);
  if (!documents.length) throw new Error('The database came back empty. That is no backup.');
  const backup = { project: args.project ?? 'emulator', at: new Date().toISOString(), documents };
  writeFileSync(file, seal(backup, passphrase));
  console.log(`Saved ${summary(backup)}.`);
} else if (mode === 'check') {
  console.log(`Readable: ${summary(open(readFileSync(file), passphrase))}.`);
} else {
  const backup = open(readFileSync(file), passphrase);
  const documents = onlyTrip(backup.documents, args.trip);
  if (!documents.length) throw new Error('Nothing in the backup matches.');
  if (args.project && !args.yes) throw new Error(`This overwrites ${documents.length} documents in ${args.project}. Add --yes if that is meant.`);
  const { db, kinds } = database();
  for (let i = 0; i < documents.length; i += 400) {
    const batch = db.batch();
    for (const d of documents.slice(i, i + 400)) batch.set(db.doc(d.path), decode(d.data, kinds) as Record<string, unknown>);
    await batch.commit();
  }
  console.log(`Restored ${documents.length} documents from ${backup.at}.`);
}
