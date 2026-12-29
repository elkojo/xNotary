import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The site's files are read without the site's tsconfig, which needs the site's packages installed.
  esbuild: { tsconfigRaw: '{}' },
  test: { include: ['src/**/*.test.ts'] },
});
