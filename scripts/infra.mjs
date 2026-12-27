// `node scripts/infra.mjs plan|apply`: OpenTofu on infra/, with the state shared through the `tfstate`
// branch. The state is already encrypted when it gets here (infra/state.tf).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const FILE = '.tfstate/terraform.tfstate';
const PARENT = '.tfstate/parent';
const git = (args, options) => execFileSync('git', args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...options }).trim();
const tofu = (args, stdio = 'inherit') => execFileSync('tofu', ['-chdir=infra', ...args], { encoding: 'utf8', stdio, maxBuffer: 64 * 1024 * 1024 });

function pull() {
  mkdirSync('.tfstate', { recursive: true });
  // No branch yet means nothing has been shared so far. Any other failure must stop here.
  if (!git(['ls-remote', 'origin', 'refs/heads/tfstate'])) return writeFileSync(PARENT, '');
  git(['fetch', '--quiet', 'origin', 'tfstate']);
  writeFileSync(FILE, execFileSync('git', ['show', 'FETCH_HEAD:terraform.tfstate']));
  writeFileSync(PARENT, git(['rev-parse', 'FETCH_HEAD']));
}

/** Refused by the server if someone else has applied since `pull`. */
function push() {
  if (!existsSync(FILE)) return;
  if (!JSON.parse(readFileSync(FILE, 'utf8')).encrypted_data) throw new Error('The state is not encrypted: not sending it.');
  const parent = readFileSync(PARENT, 'utf8');
  const blob = git(['hash-object', '-w', FILE]);
  const tree = git(['mktree'], { input: `100644 blob ${blob}\tterraform.tfstate\n` });
  if (parent && git(['rev-parse', `${parent}^{tree}`]) === tree) return;
  const commit = git(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', 'chore(state): apply']);
  git(['push', '--quiet', 'origin', `${commit}:refs/heads/tfstate`]);
  writeFileSync(PARENT, commit);
}

const step = process.argv[2];
if (step === 'plan') {
  pull();
  tofu(['init', '-input=false']);
  tofu(['plan', '-input=false', '-out=next.tfplan']);
} else if (step === 'apply') {
  const plan = JSON.parse(tofu(['show', '-json', 'next.tfplan'], 'pipe'));
  const lost = (plan.resource_changes ?? []).filter((r) => r.change.actions.includes('delete'));
  if (lost.length) {
    console.error(`This plan destroys ${lost.map((r) => r.address).join(', ')}. Apply it by hand if that is meant.`);
    process.exit(1);
  }
  // Also after a failed apply: what did get made has to be remembered.
  try { tofu(['apply', '-input=false', 'next.tfplan']); } finally { push(); }
} else {
  throw new Error('Usage: node scripts/infra.mjs plan|apply');
}
