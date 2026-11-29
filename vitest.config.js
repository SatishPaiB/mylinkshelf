import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    setupFiles: ['./tests/helpers/chrome-mock.js'],
    include: ['tests/lib/**/*.test.js'],
  },
});
