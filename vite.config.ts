import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const here = import.meta.dirname;

/**
 * Writes sw.js into the build: the worker in src/offline-worker.js with the list of every built
 * file filled in, so a booth that has opened the game once keeps all four pages without a network.
 */
function offlineWorker(): Plugin {
  return {
    name: 'keybind-rush-offline-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((name) => !name.endsWith('.map'));
      const copied = readdirSync(resolve(here, 'public'));
      const files = ['./', ...built, ...copied].sort();
      const source = readFileSync(resolve(here, 'src/offline-worker.js'), 'utf8')
        .replace("const BUILD = '';", `const BUILD = ${JSON.stringify(new Date().toISOString())};`)
        .replace('const FILES = [];', `const FILES = ${JSON.stringify(files)};`);
      if (!source.includes('index.html')) this.error('The offline worker did not get its file list.');
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [offlineWorker()],
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        game: resolve(here, 'index.html'),
        board: resolve(here, 'board.html'),
        staff: resolve(here, 'staff.html'),
        card: resolve(here, 'card.html'),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
