// `node scripts/infra.mjs plan|apply`: OpenTofu on infra/, with the state on the Terrastate server.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// The names the server and Cloudflare use, handed on under the names OpenTofu reads.
const need = (name) => process.env[name] || (console.error(`${name} is not set (mise.local.toml, or the secrets on GitHub).`), process.exit(1));
const address = need('TERRASTATE_ADDRESS');
// The log is public. The whole address is masked as a secret; an error may still name the server alone.
if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${new URL(address).host}`);
Object.assign(process.env, {
  TF_HTTP_ADDRESS: address,
  TF_HTTP_LOCK_ADDRESS: address,
  TF_HTTP_UNLOCK_ADDRESS: address,
  TF_HTTP_USERNAME: need('TERRASTATE_ACCESS_USERNAME'),
  TF_HTTP_PASSWORD: need('TERRASTATE_ACCESS_PASSWORD'),
  TF_VAR_cf_access_client_id: need('CF_ACCESS_CLIENT_ID'),
  TF_VAR_cf_access_client_secret: need('CF_ACCESS_CLIENT_SECRET'),
});

const tofu = (args, stdio = 'inherit') => execFileSync('tofu', ['-chdir=infra', ...args], { encoding: 'utf8', stdio, maxBuffer: 64 * 1024 * 1024 });

const step = process.argv[2];

/** The repository settings OpenTofu has no resource for. `plan` says what differs, `apply` sets it. */
function settings(write) {
  const gh = (args, input) => execFileSync('gh', ['api', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
  // On GitHub the workflow names the repository; elsewhere gh reads it from the checkout.
  const repo = `repos/${process.env.GITHUB_REPOSITORY ?? '{owner}/{repo}'}`;
  const open = JSON.parse(gh([repo])).visibility === 'public';
  // Whether everything wanted is already so; GitHub answers with more than was asked about.
  const matches = (now, want) => (want && typeof want === 'object' ? Object.entries(want).every(([key, inner]) => matches(now?.[key], inner)) : now === want);
  for (const { name, path, method, value, public: publicOnly, switch: toggle } of JSON.parse(readFileSync('infra/github-settings.json', 'utf8'))) {
    if (publicOnly && !open) {
      console.log(`${name}: waits until the repository is public.`);
      continue;
    }
    const url = path ? `${repo}/${path}` : repo;
    const now = JSON.parse(gh([url]));
    if (matches(now, value)) continue;
    console.log(`${name}: ${write ? 'setting' : 'will be set to'} ${JSON.stringify(value)}`);
    if (!write) continue;
    if (toggle) gh(['-X', value.enabled ? 'PUT' : 'DELETE', url]);
    else gh(['-X', method, url, '--input', '-'], JSON.stringify(value));
  }
  labels(write, repo);
  if (open) policies(write, gh, repo);
}

/**
 * Actions policies, matched by name and made to match. GitHub blocks `pull_request_target` in a public
 * repository unless a policy allows it, and the plan on pull requests needs it: for that one workflow only.
 */
function policies(write, gh, repo) {
  const api = ['-H', 'X-GitHub-Api-Version: 2026-03-10'];
  const read = (url) => JSON.parse(gh([...api, url]));
  const now = read(`${repo}/actions/policies`).policies;
  // The same content whatever order GitHub names the keys in.
  const content = ({ enforcement, conditions, rules }) =>
    JSON.stringify([enforcement, conditions, rules], (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
  for (const want of JSON.parse(readFileSync('infra/github-policies.json', 'utf8'))) {
    const is = now.find((p) => p.name === want.name);
    if (is && content(read(`${repo}/actions/policies/${is.id}`)) === content(want)) continue;
    console.log(`Actions policy "${want.name}": ${write ? (is ? 'updating' : 'creating') : 'will be ' + (is ? 'updated' : 'created')}.`);
    const url = `${repo}/actions/policies${is ? `/${is.id}` : ''}`;
    if (write) gh([...api, '-X', is ? 'PUT' : 'POST', url, '--input', '-'], JSON.stringify(want));
  }
}

/** Issue labels. Those listed are made to match; others are left alone. */
function labels(write, repo) {
  // The infrastructure app may not touch issues. On GitHub the workflow's own token does this part.
  const env = process.env.LABELS_TOKEN ? { ...process.env, GH_TOKEN: process.env.LABELS_TOKEN } : process.env;
  const run = (args) => execFileSync('gh', args, { env, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  const now = new Map(JSON.parse(run(['api', `${repo}/labels?per_page=100`])).map((l) => [l.name, l]));
  for (const want of JSON.parse(readFileSync('infra/github-labels.json', 'utf8'))) {
    const is = now.get(want.name);
    if (is && is.color === want.color && is.description === want.description) continue;
    console.log(`Label ${want.name}: ${write ? 'setting' : 'will be set'}.`);
    // gh fills `{owner}/{repo}` in for `api` only, so the label command is left to find the repository itself.
    if (write) run(['label', 'create', want.name, '--force', '--color', want.color, '--description', want.description]);
  }
}

/** OpenTofu only says "invalid auth". This says who said no: Cloudflare, or the server behind it. */
async function reach() {
  const basic = Buffer.from(`${process.env.TF_HTTP_USERNAME}:${process.env.TF_HTTP_PASSWORD}`).toString('base64');
  let answer;
  // Cloudflare has now and then refused a runner it lets through a minute later.
  for (let attempt = 1; ; attempt++) {
    answer = await fetch(address, {
      redirect: 'manual',
      headers: {
        'CF-Access-Client-Id': process.env.CF_ACCESS_CLIENT_ID,
        'CF-Access-Client-Secret': process.env.CF_ACCESS_CLIENT_SECRET,
        Authorization: `Basic ${basic}`,
      },
    });
    if (answer.status !== 403 || attempt === 4) break;
    console.log(`The state server's door said 403; trying again (${attempt}/3).`);
    await new Promise((done) => setTimeout(done, attempt * 15_000));
  }
  if (answer.ok || answer.status === 404) return; // 404: nothing stored yet
  const behind = [...answer.headers.keys()].some((name) => name.startsWith('x-terrastate'));
  console.error(
    behind
      ? `The state server refused the sign-in (${answer.status}): check TERRASTATE_ACCESS_USERNAME and TERRASTATE_ACCESS_PASSWORD.`
      : `Cloudflare refused the request (${answer.status}): check CF_ACCESS_CLIENT_ID, CF_ACCESS_CLIENT_SECRET and the Access policies.`,
  );
  process.exit(1);
}
await reach();
if (step === 'plan') {
  tofu(['init', '-input=false']);
  tofu(['plan', '-input=false', `-lock=${process.env.PLAN_LOCK ?? 'true'}`, '-out=next.tfplan']);
  settings(false);
} else if (step === 'apply') {
  const plan = JSON.parse(tofu(['show', '-json', 'next.tfplan'], 'pipe'));
  const lost = (plan.resource_changes ?? []).filter((r) => r.change.actions.includes('delete'));
  if (lost.length) {
    console.error(`This plan destroys ${lost.map((r) => r.address).join(', ')}. Apply it by hand if that is meant.`);
    process.exit(1);
  }
  tofu(['apply', '-input=false', 'next.tfplan']);
  settings(true);
} else {
  throw new Error('Usage: node scripts/infra.mjs plan|apply');
}
