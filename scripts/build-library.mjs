import { build } from 'esbuild';
import { mkdir, copyFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const root = new URL('../', import.meta.url);
await rm('packages/board/dist', { recursive: true, force: true });
execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.library.json'], { cwd: root, stdio: 'inherit' });
await build({ entryPoints: { index: 'packages/board/src/index.ts', 'core/index': 'packages/board/src/core/index.ts', 'agent/index': 'packages/board/src/agent/index.ts', 'rich-text/index': 'packages/board/src/rich-text/index.tsx' }, outdir: 'packages/board/dist', bundle: true, splitting: true, format: 'esm', target: 'es2022', jsx: 'automatic', external: ['react', 'react-dom', 'react/jsx-runtime', 'lexical', '@lexical/*'], sourcemap: true });
await copyFile('packages/board/src/styles.css', 'packages/board/dist/styles.css');
// Node code (the board server, CLI, MCP and tests) bundles the library from source: no React, no DOM.
const source = { '@franklin-board/react/agent': './packages/board/src/agent/index.ts', '@franklin-board/react/core': './packages/board/src/core/index.ts' };
await mkdir('output/library-tests', { recursive: true });
await build({ entryPoints: ['library-tests/core.test.ts', 'library-tests/agent.test.ts', 'library-tests/server.test.ts'], outdir: 'output/library-tests', outExtension: { '.js': '.mjs' }, bundle: true, platform: 'node', format: 'esm', alias: source });
await mkdir('dist/server', { recursive: true });
await build({ entryPoints: ['apps/server/index.ts'], outfile: 'dist/server/franklin.mjs', bundle: true, platform: 'node', format: 'esm', target: 'node20', alias: source });
await mkdir('dist/playground', { recursive: true });
await build({ entryPoints: ['apps/playground/main.tsx'], outfile: 'dist/playground/main.js', external: ['/assets/*'], bundle: true, format: 'esm', jsx: 'automatic', sourcemap: true, alias: { '@franklin-board/react/rich-text': './packages/board/dist/rich-text/index.js', '@franklin-board/react/styles.css': './packages/board/dist/styles.css', '@franklin-board/react/agent': './packages/board/dist/agent/index.js', '@franklin-board/react/core': './packages/board/dist/core/index.js', '@franklin-board/react': './packages/board/dist/index.js' } });
console.log('Built library declarations, ESM, playground, board server and tests.');
