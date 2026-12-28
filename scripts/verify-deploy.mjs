// After a deploy: does each address serve the build just made?
//   node scripts/verify-deploy.mjs <url> [url...]
import { readFileSync } from 'node:fs';

const bundle = /assets\/index-[\w-]+\.js/.exec(readFileSync('dist/index.html', 'utf8'))?.[0];
// A new release takes a moment to reach the edge, so look a few times before giving up.
const serves = async (site) => {
  for (let attempt = 0; attempt < 12; attempt++) {
    const page = await fetch(site, { cache: 'no-store' })
      .then((r) => r.text())
      .catch(() => '');
    if (bundle && page.includes(bundle)) return true;
    await new Promise((r) => setTimeout(r, 5000));
  }
  return false;
};
for (const site of process.argv.slice(2)) {
  if (await serves(site)) console.log(`Live: ${site}`);
  else {
    console.error(`${site} is not serving the new build.`);
    process.exitCode = 1;
  }
}
