// `check` judges the description of a pull request; `collect` writes the notes of everything merged
// since the last release into the open release pull request. Both run in GitHub Actions.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { checkPull, parseNotes, withRelease, type Entry } from '../src/domain/releaseNotes.ts';

const run = (cmd: string, ...args: string[]) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();
const git = (...args: string[]) => run('git', ...args);

/** The names the app can draw. */
const icons = () => {
  const paths = /const PATHS = \{([\s\S]*?)\n\};/.exec(readFileSync('src/ui/bits.tsx', 'utf8'))?.[1];
  if (!paths) throw new Error('The icons were not found in src/ui/bits.tsx.');
  return [...paths.matchAll(/^\s*'?([\w-]+)'?:/gm)].map((m) => m[1]);
};

function check() {
  const { TITLE = '', BODY = '', BASE = 'origin/main', HEAD = 'HEAD' } = process.env;
  const files = git('diff', '--name-only', `${BASE}...${HEAD}`).split('\n');
  const { errors, warnings, notes } = checkPull({ title: TITLE, body: BODY, files, icons: icons() });
  for (const w of warnings) console.log(`::warning::${w}`);
  for (const e of errors) console.log(`::error::${e}`);
  const preview = notes.length ? notes.map((n) => `- **${n.title}** (${n.icon}): ${n.text}`).join('\n') : 'No note. Nothing is added to “What’s new”.';
  const summary = `## What’s new, as travellers will read it\n\n${preview}\n${[...errors, ...warnings].map((m) => `\n> ${m}`).join('')}\n`;
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  else console.log(summary);
  if (errors.length) process.exit(1);
}

function collect() {
  const open = JSON.parse(run('gh', 'pr', 'list', '--state', 'open', '--base', 'main', '--json', 'headRefName,isCrossRepository')) as { headRefName: string; isCrossRepository: boolean }[];
  const branch = open.find((p) => !p.isCrossRepository && p.headRefName.startsWith('release-please--'))?.headRefName;
  if (!branch) return console.log('No release is waiting.');
  const last = JSON.parse(readFileSync('.release-please-manifest.json', 'utf8'))['.'] as string;
  // Each squashed pull request ends its subject with its number.
  const numbers = git('log', '--reverse', '--format=%s', `v${last}..HEAD`)
    .split('\n')
    .flatMap((s) => /\(#(\d+)\)$/.exec(s)?.[1] ?? []);
  const known = icons();
  const notes = numbers
    .flatMap((n) => parseNotes(run('gh', 'api', `repos/{owner}/{repo}/pulls/${n}`, '--jq', '.body // ""')))
    .filter((n) => n.title && n.text)
    .map((n) => ({ ...n, icon: known.includes(n.icon) ? n.icon : 'star' }));

  git('fetch', 'origin', branch);
  git('checkout', '-B', branch, `origin/${branch}`);
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version as string;
  const releases = JSON.parse(readFileSync('src/releases.json', 'utf8')) as Entry[];
  writeFileSync('src/releases.json', `${JSON.stringify(withRelease(releases, version, notes), null, 2)}\n`);
  if (!git('diff', '--name-only', '--', 'src/releases.json')) return console.log('The notes are up to date.');
  git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit', '-m', `chore: add what's new in ${version}`, 'src/releases.json');
  git('push', 'origin', `HEAD:${branch}`);
  console.log(`Added ${notes.length} notes for ${version}.`);
}

const mode = process.argv[2];
if (mode === 'check') check();
else if (mode === 'collect') collect();
else throw new Error('Say "check" or "collect".');
