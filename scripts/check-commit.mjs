// Run by .githooks/commit-msg: versions and the changelog are built from commit messages.
import { readFileSync } from 'node:fs';

const subject = readFileSync(process.argv[2], 'utf8').split('\n')[0];
if (!/^(Merge |Revert ")|^(feat|fix|perf|refactor|docs|style|test|build|ci|chore|revert)(\([a-z0-9-]+\))?!?: ./.test(subject)) {
  console.error(`Not a conventional commit: ${subject}\nUse for example "feat: add a map" or "fix(calendar): keep the chosen day".`);
  process.exit(1);
}
