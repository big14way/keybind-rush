import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        game: resolve(import.meta.dirname, 'index.html'),
        board: resolve(import.meta.dirname, 'board.html'),
        staff: resolve(import.meta.dirname, 'staff.html'),
        card: resolve(import.meta.dirname, 'card.html'),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
