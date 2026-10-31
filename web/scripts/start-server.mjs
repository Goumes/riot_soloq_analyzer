import './runtime-env.mjs';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const cli = fileURLToPath(new URL(process.env.SOLOQ_DATA_DIR
  ? '../node_modules/wrangler/wrangler-dist/cli.js'
  : '../node_modules/wrangler/bin/wrangler.js', import.meta.url));
// Wrangler resolves .dev.vars relative to the generated config by default.
// Point it at the same private file used by Vite, without copying secrets into dist.
const secrets = process.env.SOLOQ_DATA_DIR
  ? join(process.env.SOLOQ_DATA_DIR, 'web/.dev.vars')
  : fileURLToPath(new URL('../.dev.vars', import.meta.url));
const state = process.env.SOLOQ_DATA_DIR
  ? join(process.env.SOLOQ_DATA_DIR, 'web/.wrangler/state') : '.wrangler/state';
const args = [
  cli, 'dev',
  '--config', process.env.SOLOQ_WRANGLER_CONFIG || 'dist/server/wrangler.json', '--local',
  '--persist-to', state, '--ip', '127.0.0.1', '--inspector-port', '0',
  ...(existsSync(secrets) ? ['--env-file', secrets] : []),
  ...process.argv.slice(2),
];
const child = spawn(process.execPath, args, { stdio: 'inherit', windowsHide: true });
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
child.on('error', error => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', (code, signal) => process.exit(code ?? (signal === 'SIGINT' ? 130 : 1)));
