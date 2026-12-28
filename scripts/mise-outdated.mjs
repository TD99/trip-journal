// Moves the versions in mise.toml up to the newest releases and says what moved. Dependabot cannot read
// mise.toml, so the Tool updates workflow runs this and opens the pull request.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const outdated = JSON.parse(execFileSync('mise', ['outdated', '--bump', '--json'], { encoding: 'utf8' }) || '{}');
let file = readFileSync('mise.toml', 'utf8');
/** Text as a pattern that matches exactly that text. */
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

for (const [name, { requested, bump }] of Object.entries(outdated)) {
  if (!bump || bump === requested) continue;
  // Only the number changes, so the comment on the line stays.
  const line = new RegExp(`^("?${literal(name)}"?\\s*=\\s*")${literal(requested)}(")`, 'm');
  if (!line.test(file)) continue;
  file = file.replace(line, (_, before, after) => `${before}${bump}${after}`);
  console.log(`- \`${name}\` ${requested} → ${bump}`);
}
writeFileSync('mise.toml', file);
