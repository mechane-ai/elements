import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { emitStylexExtendArtifacts } from './stylex-extend-artifacts.mts';

const root = join(import.meta.dirname, '..');
const bin = join(root, 'node_modules/.bin');

async function runCommand(command: string, args: ReadonlyArray<string>): Promise<void> {
  const child = spawn(join(bin, command), args, { cwd: root, stdio: 'inherit' });
  await once(child, 'exit');
  if (child.exitCode !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed (${String(child.signalCode ?? child.exitCode)})`);
  }
}

rmSync(join(root, 'dist'), { recursive: true, force: true });
// Each producer reads source and writes distinct files. Only this entry point clears dist.
await Promise.all([
  runCommand('vite', ['build']),
  // Leave cores for the concurrent Vite and Babel transforms.
  runCommand('tsc', ['-p', 'tsconfig.build.json', '--singleThreaded']),
  emitStylexExtendArtifacts(root),
]);
