import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

const FORBIDDEN = 'commonleaf';
const DIRS_TO_SCAN = ['server/src', 'client/src', 'server/prisma'];

async function scanDir(dir) {
  let entries;
  try {
    entries = await readdir(dir);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }

  const matches = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const s = await stat(fullPath);
    if (s.isDirectory()) {
      if (entry !== 'node_modules' && entry !== 'dist' && entry !== '.git') {
        matches.push(...(await scanDir(fullPath)));
      }
    } else if (s.isFile()) {
      const content = await readFile(fullPath, 'utf8');
      if (content.toLowerCase().includes(FORBIDDEN)) {
        matches.push(fullPath);
      }
    }
  }
  return matches;
}

async function main() {
  const violations = [];
  for (const d of DIRS_TO_SCAN) {
    violations.push(...(await scanDir(d)));
  }

  if (violations.length > 0) {
    console.error(`[check:brand] FAILED: Found forbidden brand '${FORBIDDEN}' in:`);
    for (const v of violations) {
      console.error(`  - ${v}`);
    }
    process.exit(1);
  }
  console.log('[check:brand] PASSED: No forbidden brand names detected.');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
