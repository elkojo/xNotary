/** Bundles the Worker into dist/worker.js: one file, with the site's rules of this release inside. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const { version } = JSON.parse(readFileSync(at('../app/package.json'), 'utf8'));
let label = version;
try {
  label = execFileSync('git', ['describe', '--tags', '--always', '--dirty'], { cwd: at('.'), encoding: 'utf8' }).trim();
} catch {
  // Not a git checkout: the release number still says which rules these are.
}

await build({
  entryPoints: [at('src/worker.ts')],
  outfile: at('dist/worker.js'),
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  // What the site's files import is looked up here too: the site's packages may not be installed.
  nodePaths: [at('node_modules')],
  // Not the site's tsconfig, which needs the site's packages installed.
  tsconfigRaw: '{}',
  mainFields: ['module', 'main'],
  conditions: ['workerd', 'worker', 'import', 'default'],
  define: { __VERSION__: JSON.stringify(version), __BUILD__: JSON.stringify(label) },
  legalComments: 'eof',
  logLevel: 'info',
});
