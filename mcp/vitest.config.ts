import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The site's files are read without the site's tsconfig, which needs the site's packages installed.
  esbuild: { tsconfigRaw: '{}' },
  // What they import is taken from this package, for the same reason.
  resolve: { dedupe: ['@vitrified/typescript-opentimestamps', '@noble/hashes'] },
  test: { include: ['src/**/*.test.ts'] },
});
