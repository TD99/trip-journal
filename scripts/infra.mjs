// `node scripts/infra.mjs plan|apply`: OpenTofu on infra/, with the state on the Terrastate server.
import { execFileSync } from 'node:child_process';

// The names the server and Cloudflare use, handed on under the names OpenTofu reads.
const need = (name) => process.env[name] || (console.error(`${name} is not set (mise.local.toml, or the secrets on GitHub).`), process.exit(1));
const address = need('TERRASTATE_ADDRESS');
Object.assign(process.env, {
  TF_HTTP_ADDRESS: address, TF_HTTP_LOCK_ADDRESS: address, TF_HTTP_UNLOCK_ADDRESS: address,
  TF_HTTP_USERNAME: need('TERRASTATE_ACCESS_USERNAME'), TF_HTTP_PASSWORD: need('TERRASTATE_ACCESS_PASSWORD'),
  TF_VAR_cf_access_client_id: need('CF_ACCESS_CLIENT_ID'), TF_VAR_cf_access_client_secret: need('CF_ACCESS_CLIENT_SECRET'),
  TF_VAR_terrastate_address: address,
});

const tofu = (args, stdio = 'inherit') => execFileSync('tofu', ['-chdir=infra', ...args], { encoding: 'utf8', stdio, maxBuffer: 64 * 1024 * 1024 });

const step = process.argv[2];
if (step === 'plan') {
  tofu(['init', '-input=false']);
  tofu(['plan', '-input=false', '-out=next.tfplan']);
} else if (step === 'apply') {
  const plan = JSON.parse(tofu(['show', '-json', 'next.tfplan'], 'pipe'));
  const lost = (plan.resource_changes ?? []).filter((r) => r.change.actions.includes('delete'));
  if (lost.length) {
    console.error(`This plan destroys ${lost.map((r) => r.address).join(', ')}. Apply it by hand if that is meant.`);
    process.exit(1);
  }
  tofu(['apply', '-input=false', 'next.tfplan']);
} else {
  throw new Error('Usage: node scripts/infra.mjs plan|apply');
}
