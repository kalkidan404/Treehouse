import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

const DIRS_TO_SCAN = ['client/src', 'server/src'];

// Patterns to detect real secret leaks (ignores placeholders like "secret" or "placeholder")
const SECRET_PATTERNS = [
  /-----BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY-----/,
  /eyJ[A-Za-z0-9-_]{20,}\.[A-Za-z0-9-_]{20,}\.[A-Za-z0-9-_]{20,}/, // JWT token literal
  /(?:service_role|supabase_key|jwt_secret)\s*[:=]\s*["'](?!(?:placeholder|change-in-production|your-|test-|dev-))[a-zA-Z0-9_\-\.]{32,}["']/i
];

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
      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        for (const pattern of SECRET_PATTERNS) {
          if (pattern.test(lines[i])) {
            matches.push({ file: fullPath, line: i + 1 });
            break;
          }
        }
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
    console.error('[check:secrets] FAILED: Potential secrets detected in:');
    for (const v of violations) {
      console.error(`  - ${v.file}:${v.line}`);
    }
    process.exit(1);
  }
  console.log('[check:secrets] PASSED: No exposed secrets detected.');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
