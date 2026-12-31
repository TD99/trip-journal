// The backup file: every document as JSON, compressed, then encrypted. The repository is public, so
// the file can be downloaded by anyone with a GitHub account; only the passphrase opens it.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';

export interface Backup {
  project: string;
  at: string;
  /** Every document by its path, with its values as `encode` writes them. */
  documents: { path: string; data: Record<string, unknown> }[];
}

const MARK = Buffer.from('TJB1');
const MIN_PASSPHRASE = 20;

const key = (passphrase: string, salt: Buffer) => {
  if (passphrase.length < MIN_PASSPHRASE) throw new Error(`The passphrase needs at least ${MIN_PASSPHRASE} characters.`);
  return scryptSync(passphrase, salt, 32);
};

export function seal(backup: Backup, passphrase: string): Buffer {
  const salt = randomBytes(16),
    iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(passphrase, salt), iv);
  const body = Buffer.concat([cipher.update(gzipSync(JSON.stringify(backup))), cipher.final()]);
  return Buffer.concat([MARK, salt, iv, cipher.getAuthTag(), body]);
}

export function open(file: Buffer, passphrase: string): Backup {
  if (!file.subarray(0, 4).equals(MARK)) throw new Error('This is not a backup file.');
  const salt = file.subarray(4, 20),
    iv = file.subarray(20, 32),
    tag = file.subarray(32, 48);
  const cipher = createDecipheriv('aes-256-gcm', key(passphrase, salt), iv);
  cipher.setAuthTag(tag);
  try {
    return JSON.parse(gunzipSync(Buffer.concat([cipher.update(file.subarray(48)), cipher.final()])).toString('utf8')) as Backup;
  } catch {
    throw new Error('Wrong passphrase, or the file is damaged.');
  }
}

/** What Firestore holds beyond JSON, told apart by the key `$fs`. The classes are handed in, so this needs no Firebase. */
export interface Kinds {
  isTimestamp(v: unknown): v is { seconds: number; nanoseconds: number };
  isPoint(v: unknown): v is { latitude: number; longitude: number };
  isRef(v: unknown): v is { path: string };
  timestamp(seconds: number, nanoseconds: number): unknown;
  point(latitude: number, longitude: number): unknown;
  ref(path: string): unknown;
}

export function encode(v: unknown, is: Kinds): unknown {
  if (is.isTimestamp(v)) return { $fs: 'time', s: v.seconds, n: v.nanoseconds };
  if (is.isPoint(v)) return { $fs: 'point', lat: v.latitude, lng: v.longitude };
  if (is.isRef(v)) return { $fs: 'ref', path: v.path };
  if (v instanceof Uint8Array) return { $fs: 'bytes', base64: Buffer.from(v).toString('base64') };
  if (typeof v === 'number' && !Number.isFinite(v)) return { $fs: 'number', value: String(v) };
  if (Array.isArray(v)) return v.map((x) => encode(x, is));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x, is)]));
  return v;
}

export function decode(v: unknown, is: Kinds): unknown {
  if (Array.isArray(v)) return v.map((x) => decode(x, is));
  if (!v || typeof v !== 'object') return v;
  const o = v as Record<string, never>;
  if (o.$fs === 'time') return is.timestamp(o.s, o.n);
  if (o.$fs === 'point') return is.point(o.lat, o.lng);
  if (o.$fs === 'ref') return is.ref(o.path);
  if (o.$fs === 'bytes') return Buffer.from(o.base64, 'base64');
  if (o.$fs === 'number') return Number(o.value);
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, decode(x, is)]));
}

/** The documents of one trip, or all of them. */
export const onlyTrip = (documents: Backup['documents'], trip?: string) => (trip ? documents.filter((d) => d.path === `trips/${trip}` || d.path.startsWith(`trips/${trip}/`)) : documents);
