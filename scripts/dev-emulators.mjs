// Run by `npm run emulators:demo` once the emulators are up. They start empty every time,
// so this fills them with the demo trip, then stays alive to keep them running.
import { execSync } from 'node:child_process';

execSync('npm run seed -- --organizer boss@example.com --name Boss --demo', { stdio: 'inherit' });
setInterval(() => {}, 1 << 30);
