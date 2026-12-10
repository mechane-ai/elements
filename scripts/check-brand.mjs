import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const grep = spawnSync('git', ['grep', '--untracked', '--no-color', '-InziwE', 'mechane|elements'], {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 16 * 1024 * 1024,
  stdio: ['ignore', 'pipe', 'inherit'],
});

if (grep.error) throw grep.error;
if (grep.status === 1) process.exit(0);
if (grep.status !== 0) throw new Error(`git grep failed (${grep.signal ?? grep.status})`);

// The NUL-delimited fields keep filenames unambiguous even when they contain colons or newlines.
for (const [, path, line, source] of grep.stdout.matchAll(/([^\0]+)\0(\d+)\0([^\n]*)\n/g)) {
  if (path === 'NOTICE' && /^Copyright 2026 [M]echane contributors\r?$/.test(source)) continue;
  for (const [brand] of source.matchAll(/\b(?:mechane|elements)\b/gi)) {
    const lowercase = brand.toLowerCase();
    if (brand === lowercase) continue;
    console.error(`${path}:${line}: spell "${brand}" as "${lowercase}".`);
    process.exitCode = 1;
  }
}
