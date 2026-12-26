#!/usr/bin/env node
// Runs the test suite on Node.js 18, which Vitest 4 doesn't support.
//
// The test files are the same ones Vitest runs. They are bundled with their
// `vitest` import answered by Node's own test runner and Jest's `expect`. A
// test that imports anything else from `vitest` fails the bundling step, so it
// can't be skipped by accident.
import { spawnSync } from 'node:child_process';
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import * as esbuild from 'esbuild';

const outdir = join('dist', 'tests-node18');

const vitestOnNodeTest = {
  name: 'vitest-on-node-test',
  setup(build) {
    build.onResolve({ filter: /^vitest$/ }, () => ({ path: 'vitest', namespace: 'shim' }));
    build.onLoad({ filter: /.*/, namespace: 'shim' }, () => ({
      contents: `
        export { describe, it, beforeEach, afterEach } from 'node:test';
        export { expect } from 'expect';
      `,
      resolveDir: process.cwd(),
    }));
  },
};

const tests = readdirSync('tests', { recursive: true })
  .filter((file) => file.endsWith('.test.ts'))
  .map((file) => join('tests', file));

if (tests.length === 0) {
  console.error('No test files found.');
  process.exit(1);
}

rmSync(outdir, { recursive: true, force: true });

const { metafile } = await esbuild.build({
  entryPoints: tests,
  outdir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  packages: 'external',
  platform: 'node',
  target: 'node18',
  format: 'esm',
  sourcemap: 'inline',
  metafile: true,
  plugins: [vitestOnNodeTest],
});

const { status } = spawnSync(
  process.execPath,
  ['--enable-source-maps', '--test', ...Object.keys(metafile.outputs)],
  { stdio: 'inherit' }
);
process.exit(status ?? 1);
