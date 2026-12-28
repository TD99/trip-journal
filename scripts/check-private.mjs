// Fails if anything that belongs on one machine only has found its way into git.
import { execSync } from 'node:child_process';

const PRIVATE = [/^data\//, /^\.emulator-data\//, /(^|\/)\.env(?!\.example$)/, /serviceaccount|firebase-adminsdk/i, /\.(docx|bundle|pem|p12)$/i];
const tracked = execSync('git ls-files', { encoding: 'utf8' })
  .split('\n')
  .filter((f) => PRIVATE.some((p) => p.test(f)));
if (tracked.length) {
  console.error(`These files must stay out of the repository:\n  ${tracked.join('\n  ')}`);
  process.exit(1);
}
