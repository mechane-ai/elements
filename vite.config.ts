import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import manifest from './package.json' with { type: 'json' };
import { stylexLibrary } from './scripts/stylex-extend-artifacts.mts';

const NON_LIBRARY_EXPORTS: ReadonlySet<string> = new Set([
  './check',
  './catalog',
  './extend/stylex-rules.json',
  './extend/base.css',
  './styles.css',
  './catalog.json',
]);

const manifestEntries = Object.fromEntries(
  Object.entries(manifest.exports)
    .filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === 'string' &&
        /\.tsx?$/.test(entry[1]) &&
        !entry[0].endsWith('.stylex') &&
        !NON_LIBRARY_EXPORTS.has(entry[0]),
    )
    .map(([name, source]) => [name === '.' ? 'index' : name.replace(/^[.]\//, ''), source]),
);

const entries: Record<string, string> = {
  ...manifestEntries,
  extend: manifestEntries['extend'] ?? './packages/extend/src/index.ts',
};

const runtimeDependencies: ReadonlySet<string> = new Set([
  ...Object.keys(manifest.dependencies),
  ...Object.keys(manifest.peerDependencies),
]);

export default defineConfig({
  plugins: [stylexLibrary(), react()],
  build: {
    emptyOutDir: false,
    reportCompressedSize: false,
    lib: {
      entry: { ...entries, styles: `${manifest.exports['./styles.css']}?url` },
      formats: ['es'],
      fileName: (_format, entry) => `${entry}.js`,
    },
    rolldownOptions: { external: (id) => runtimeDependencies.has(/^(?:@[^/]+\/)?[^/]+/.exec(id)?.[0] ?? '') },
  },
});
