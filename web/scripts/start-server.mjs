import './runtime-env.mjs';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
// Wrangler resolves .dev.vars relative to the generated config by default.
// Point it at the same private file used by Vite, without copying secrets into dist.
const secrets = fileURLToPath(new URL('../.dev.vars', import.meta.url));
const args = [
  cli, 'dev',
  '--config', 'dist/server/wrangler.json', '--local',
  '--persist-to', '.wrangler/state', '--ip', '127.0.0.1', '--inspector-port', '0',
  ...(existsSync(secrets) ? ['--env-file', secrets] : []),
  ...process.argv.slice(2),
];
const child = spawn(process.execPath, args, { stdio: 'inherit' });
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
child.on('error', error => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', (code, signal) => process.exit(code ?? (signal === 'SIGINT' ? 130 : 1)));
