// Refuses a tree that carries something private, or one of the ways malware
// has been planted in this account's repositories before. Plain node and git,
// nothing installed: it runs before `pnpm install` in CI and in the image
// build, and as the pre-push hook (.githooks/pre-push), which checks the
// commit being pushed.
//   node scripts/repo-guard.mjs          the tracked files of this checkout
//   node scripts/repo-guard.mjs <dir>    a tree exported to <dir>
// ponytail: it knows the shapes below and no others. It is a second lock, not
// a scanner: GitHub's secret scanning and push protection stay switched on.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

// What differs between the repositories this file is copied to
const config = {
  // Lifecycle scripts run on every install: none but these, word for word
  scripts: {
    'package.json': {
      'postinstall': 'pnpm run prisma-generate'
    },
    'apps/frontend/package.json': {
      'postinstall': 'node scripts/fetch-gtm.mjs && node scripts/fetch-pixels.mjs'
    },
    'apps/sdk/package.json': {
      'publish': 'tsup && pnpm publish --access public'
    }
  },
  // Paths (prefixes) whose long lines and key-like strings are expected
  skip: ['pnpm-lock.yaml', 'scripts/repo-guard.mjs', 'apps/frontend/src/components/launches/menu/menu.tsx'],
};

const dir = process.argv[2] ? resolve(process.argv[2]) : '';
const root = dir || process.cwd();
const files = dir
  ? readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(dir.length + 1))
  : execFileSync('git', ['ls-files', '-z'], { maxBuffer: 256e6 }).toString().split('\0').filter(Boolean);

const problems = [];
const bad = (file, why) => problems.push(`  ${file}: ${why}`);

// Files that hold secrets or private notes, and are never committed
const privateFile = /(^|\/)(\.env(\.[^/]*)?|[^/]*\.pem|id_(rsa|ed25519)|data\.db|PRODUCTION-TODO\.md|KEYS\.md)$/;
const exampleEnv = /(^|\/)\.env\.example$/;

// Keys by their shape
const keys = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\bsk-ant-[A-Za-z0-9_-]{20,}/, 'an Anthropic API key'],
  [/\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{16,}/, 'a Resend API key'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS access key'],
  [/\b(ghp|gho|ghs|ghu)_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{40,}/, 'a GitHub token'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, 'a Slack token'],
  [/\bWPL_AP1\.[A-Za-z0-9]{10,}/, 'a LinkedIn client secret'],
  [/\brzp_(live|test)_[A-Za-z0-9]{10,}/, 'a Razorpay key'],
];

// The values in the local env files, when this machine has them (the hook
// does, CI does not): none of them may appear anywhere, whatever their shape.
// Addresses and short values are not secrets.
const local = [];
for (let up = process.cwd(), i = 0; i < 4; i++, up = dirname(up)) {
  for (const name of ['.env', '.env.resend']) {
    const file = join(up, 'local', name);
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const value = line.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '');
      if (/^[A-Z_]+=/.test(line) && value.length >= 16 && !/^[a-z]+:\/\/|localhost|@/.test(value)) local.push(value);
    }
  }
}

// How the loader was planted in other repositories of this account in 2026:
// a file named `init` run from a package script, code after hundreds of
// spaces on a line of a config file, fake fonts run by an editor task on
// opening the folder, and a workflow sending secrets to a bare address.
const markers = ['M260630A', '.npm-ws-runner', '0x1eEf0849EDa15d87f64e51C73C8442Cf3c8bCEF3', '/0x/cls'];
const runsCode = /child_process|\beval\s*\(|\batob\s*\(|fromCharCode|new Function\s*\(/;
const isConfig = /(^|\/)([^/]*\.config\.(js|cjs|mjs|ts)|\.eslintrc[^/]*)$/;
const isText = /\.(js|cjs|mjs|ts|tsx|jsx|json|ya?ml|css|scss|md|html|sh|toml|txt|example)$|(^|\/)(Dockerfile[^/]*|Caddyfile|\.[a-z]+rc|\.gitignore)$/;

for (const file of files) {
  if (privateFile.test(file) && !exampleEnv.test(file)) bad(file, 'a private file, it must not be committed');
  if (basename(file) === 'init') bad(file, 'a file named "init" (the malware loader used that name)');
  if (/(^|\/)public\/fonts\//.test(file) || /\.orc$/.test(file)) bad(file, 'a local font file (fonts come from next/font; fake fonts carried malware)');
  if (!isText.test(file) || config.skip.some((prefix) => file.startsWith(prefix))) continue;

  const text = readFileSync(join(root, file), 'utf8');
  for (const [shape, what] of keys) if (shape.test(text)) bad(file, `looks like ${what}`);
  if (local.some((value) => text.includes(value))) bad(file, 'contains a value from the local env files');
  for (const marker of markers) if (text.includes(marker)) bad(file, `contains a marker of the known malware (${marker})`);
  text.split('\n').forEach((line, i) => {
    if (/[ \t]{200,}\S/.test(line)) bad(`${file}:${i + 1}`, 'code after 200 or more spaces on one line');
    else if (line.length > 5000) bad(`${file}:${i + 1}`, `a line of ${line.length} characters`);
  });
  if (isConfig.test(file) && runsCode.test(text)) bad(file, 'a config file that runs code (child_process, eval, atob)');
  if (/(^|\/)\.vscode\/tasks\.json$/.test(file) && /runOn/.test(text)) bad(file, 'an editor task that runs on opening the folder');
  if (/(^|\/)\.github\/workflows\//.test(file) && /\b\d{1,3}(\.\d{1,3}){3}\b/.test(text)) bad(file, 'a workflow that names a bare IP address');
  if (basename(file) === 'package.json') {
    const scripts = JSON.parse(text).scripts ?? {};
    for (const [name, command] of Object.entries(scripts)) {
      if (/\bnode\s+(\.\/)?init\b/.test(command)) bad(file, `script "${name}" runs a file named init`);
      if (/^(pre|post)?(install|prepare|publish)$|^prepublishOnly$/.test(name) && config.scripts[file]?.[name] !== command) {
        bad(file, `lifecycle script "${name}" is not on the allowed list`);
      }
    }
  }
}

// The attack also took `.env` out of .gitignore
const ignored = files.includes('.gitignore') ? readFileSync(join(root, '.gitignore'), 'utf8').split('\n') : [];
if (!ignored.some((line) => /^\.env\*?$/.test(line.trim()))) bad('.gitignore', 'no longer ignores .env files');

if (problems.length) {
  console.error(`repo guard: refused\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(`repo guard: ${files.length} files clean${local.length ? `, ${local.length} local secrets checked` : ''}`);
