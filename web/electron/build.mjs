import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('..', import.meta.url));
for (const [script, args] of [['typescript/bin/tsc', ['--noEmit']], ['vite/bin/vite.js', ['build']]]) {
  const result = spawnSync(process.execPath, [`${cwd}/node_modules/${script}`, ...args], { cwd, stdio: 'inherit', env: { ...process.env, OVERDRIVE_DESKTOP: '1' } });
  if (result.status !== 0) process.exit(result.status || 1);
}
