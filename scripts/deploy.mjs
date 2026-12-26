// One command from a finished change to the live site:
//   npm run deploy -- "What changed"
// Tests, builds, commits and pushes what is there, deploys, then checks that each site serves the new build.
// The message is only needed when there is something to commit.
import { execFileSync, execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PROJECT = 'holiday-planner-589e9';
const SITES = [`https://${PROJECT}.web.app`, 'https://holiday-planner.timduerr.dev'];

const run = (command) => execSync(command, { stdio: 'inherit' });
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const fail = (why) => { console.error(`\n${why}`); process.exit(1); };

const message = process.argv.slice(2).join(' ').trim();
const changes = git('status', '--short');
if (changes && !message) fail(`Uncommitted changes. Say what changed:\n  npm run deploy -- "What changed"\n\n${changes}`);

run('npm test');
// The database rules go out too, so they are tested whenever they have changed since the last push.
if (/firestore\.|tests\//.test(changes + git('diff', '--name-only', '@{upstream}'))) run('npm run test:rules');
run('npm run build');

if (changes) {
  console.log(`\nCommitting:\n${changes}`);
  git('add', '-A');
  git('commit', '-m', message);
}
run('git push');
run(`npx --no-install firebase deploy --project ${PROJECT}`);

const bundle = /assets\/index-[\w-]+\.js/.exec(readFileSync('dist/index.html', 'utf8'))?.[0];
for (const site of SITES) {
  const served = await fetch(site, { cache: 'no-store' }).then((r) => r.text()).catch(() => '');
  if (!bundle || !served.includes(bundle)) fail(`${site} is not serving the new build yet.`);
  console.log(`Live: ${site}`);
}
