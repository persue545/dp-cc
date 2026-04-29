// Syntax checker for all project JS files
// Usage: node scripts/check-syntax.js
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');

function findJSFiles(dir) {
  const files = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules') {
      files.push(...findJSFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      files.push(fullPath);
    }
  }
  return files;
}

// Find all JS files in server/, public/js/, shared/, scripts/, and root server.js
const targets = [
  path.join(ROOT, 'server.js'),
  ...findJSFiles(path.join(ROOT, 'server')),
  ...findJSFiles(path.join(ROOT, 'public', 'js')),
  ...findJSFiles(path.join(ROOT, 'shared')),
  ...findJSFiles(path.join(ROOT, 'electron')),
  ...findJSFiles(path.join(ROOT, 'scripts')),
];

let passed = 0;
let failed = 0;

console.log('Checking syntax...\n');

for (const file of targets) {
  const relPath = path.relative(ROOT, file);
  try {
    const cmd = `"${process.execPath}" --check "${file}"`;

    execSync(cmd, {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    console.log(`  OK  ${relPath}`);
    passed++;
  } catch (e) {
    console.log(`  FAIL  ${relPath}`);
    // Print just the error message, not full stack
    const stderr = e.stderr || e.message || '';
    const lines = stderr.split('\n').filter(l => l.trim());
    for (const line of lines.slice(0, 3)) {
      console.log(`       ${line.trim()}`);
    }
    failed++;
  }
}

console.log(`\n${passed + failed} files checked: ${passed} passed, ${failed} failed`);

if (failed > 0) {
  process.exit(1);
}
