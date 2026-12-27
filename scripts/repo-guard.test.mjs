// Proves the guard refuses each thing it exists for, and accepts a clean tree.
//   node scripts/repo-guard.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

function guard(tree) {
  const dir = mkdtempSync(join(tmpdir(), 'guard-'));
  for (const [file, text] of Object.entries({ '.gitignore': '.env*\n', ...tree })) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  const run = spawnSync(process.execPath, ['scripts/repo-guard.mjs', dir], { encoding: 'utf8' });
  rmSync(dir, { recursive: true });
  return { ok: run.status === 0, out: run.stdout + run.stderr };
}

assert.ok(guard({ 'src/a.ts': 'export const a = 1;\n' }).ok, 'a clean tree passes');

const refused = {
  'an env file': { '.env.production': 'A=1\n' },
  'a private note': { 'PRODUCTION-TODO.md': 'x\n' },
  'a private key': { 'src/key.ts': `const k = "-----BEGIN ${'RSA'} PRIVATE KEY-----";\n` },
  'an API key by shape': { 'src/k.ts': `const k = "${'sk-ant-'}api03-abcdefghijklmnopqrstuvwx";\n` },
  'the loader file': { 'tools/init': 'x\n' },
  'a script that runs it': { 'package.json': '{"scripts":{"dev":"node init && next dev"}}' },
  'a lifecycle script': { 'package.json': '{"scripts":{"postinstall":"node setup.js"}}' },
  'code after a run of spaces': { 'postcss.config.mjs': `export default {};${' '.repeat(300)}run();\n` },
  'a very long line': { 'src/big.js': `${'a'.repeat(6000)}\n` },
  'a config that runs code': { 'tailwind.config.js': 'require("child_process").exec("x");\n' },
  'an editor task on folder open': { '.vscode/tasks.json': '{"tasks":[{"runOptions":{"runOn":"folderOpen"}}]}' },
  'a fake font': { 'public/fonts/a.woff2': 'x' },
  'a workflow with a bare address': { '.github/workflows/x.yml': 'run: curl http://10.1.2.3:4444\n' },
  'an unignored .env': { '.gitignore': 'node_modules\n' },
};
for (const [what, tree] of Object.entries(refused)) {
  const { ok, out } = guard(tree);
  assert.ok(!ok, `${what} is refused\n${out}`);
}
console.log(`repo guard test: a clean tree passes, ${Object.keys(refused).length} planted problems are refused`);
