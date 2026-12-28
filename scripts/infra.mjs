// `node scripts/infra.mjs plan|apply`: OpenTofu on infra/, with the state on the Terrastate server.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// The names the server and Cloudflare use, handed on under the names OpenTofu reads.
const need = (name) => process.env[name] || (console.error(`${name} is not set (mise.local.toml, or the secrets on GitHub).`), process.exit(1));
const address = need('TERRASTATE_ADDRESS');
// The log is public. The whole address is masked as a secret; an error may still name the server alone.
if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${new URL(address).host}`);
Object.assign(process.env, {
  TF_HTTP_ADDRESS: address, TF_HTTP_LOCK_ADDRESS: address, TF_HTTP_UNLOCK_ADDRESS: address,
  TF_HTTP_USERNAME: need('TERRASTATE_ACCESS_USERNAME'), TF_HTTP_PASSWORD: need('TERRASTATE_ACCESS_PASSWORD'),
  TF_VAR_cf_access_client_id: need('CF_ACCESS_CLIENT_ID'), TF_VAR_cf_access_client_secret: need('CF_ACCESS_CLIENT_SECRET'),
});

const tofu = (args, stdio = 'inherit') => execFileSync('tofu', ['-chdir=infra', ...args], { encoding: 'utf8', stdio, maxBuffer: 64 * 1024 * 1024 });

const step = process.argv[2];

/** The repository settings OpenTofu has no resource for. `plan` says what differs, `apply` sets it. */
function settings(write) {
  const gh = (args, input) => execFileSync('gh', ['api', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
  // On GitHub the workflow names the repository; elsewhere gh reads it from the checkout.
  const repo = `repos/${process.env.GITHUB_REPOSITORY ?? '{owner}/{repo}'}`;
  const open = JSON.parse(gh([repo])).visibility === 'public';
  for (const { name, path, method, value, public: publicOnly, switch: toggle } of JSON.parse(readFileSync('infra/github-settings.json', 'utf8'))) {
    if (publicOnly && !open) { console.log(`${name}: waits until the repository is public.`); continue; }
    const url = path ? `${repo}/${path}` : repo;
    const now = JSON.parse(gh([url]));
    if (Object.entries(value).every(([key, want]) => now[key] === want)) continue;
    console.log(`${name}: ${write ? 'setting' : 'will be set to'} ${JSON.stringify(value)}`);
    if (!write) continue;
    if (toggle) gh(['-X', value.enabled ? 'PUT' : 'DELETE', url]);
    else gh(['-X', method, url, '--input', '-'], JSON.stringify(value));
  }
}

/** OpenTofu only says "invalid auth". This says who said no: Cloudflare, or the server behind it. */
async function reach() {
  const basic = Buffer.from(`${process.env.TF_HTTP_USERNAME}:${process.env.TF_HTTP_PASSWORD}`).toString('base64');
  const answer = await fetch(address, { redirect: 'manual', headers: {
    'CF-Access-Client-Id': process.env.CF_ACCESS_CLIENT_ID, 'CF-Access-Client-Secret': process.env.CF_ACCESS_CLIENT_SECRET, Authorization: `Basic ${basic}`,
  } });
  if (answer.ok || answer.status === 404) return; // 404: nothing stored yet
  const behind = [...answer.headers.keys()].some((name) => name.startsWith('x-terrastate'));
  console.error(behind
    ? `The state server refused the sign-in (${answer.status}): check TERRASTATE_ACCESS_USERNAME and TERRASTATE_ACCESS_PASSWORD.`
    : `Cloudflare refused the request (${answer.status}): check CF_ACCESS_CLIENT_ID, CF_ACCESS_CLIENT_SECRET and the Access policies.`);
  process.exit(1);
}
await reach();
if (step === 'plan') {
  tofu(['init', '-input=false']);
  tofu(['plan', '-input=false', '-out=next.tfplan']);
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
