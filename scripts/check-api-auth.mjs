import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const result = spawnSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  [
    'vitest',
    'run',
    'tests/authorization.matrix.test.ts',
    'tests/club.visibility.service.test.ts',
    'tests/club.membership.service.test.ts',
    'tests/realtime.authorization.test.ts',
    'tests/conversation.messages.test.ts',
  ],
  {
    cwd: path.join(rootDir, 'server'),
    stdio: 'inherit',
    shell: process.platform === 'win32',
  }
);

if (result.status !== 0) {
  console.error('[check:api-auth] FAILED: Authorization test suite failed.');
  process.exit(result.status ?? 1);
}

console.log('[check:api-auth] PASSED: API & realtime authorization suite passed.');
