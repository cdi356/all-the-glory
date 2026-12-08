// Writes build-info.json at the repo root (commit hash, commit date, commit count) so bundled builds, which have no git history,
// still know their version (the launcher shows it). Run by electron-builder's beforePack hook and packaged with the app.
'use strict';
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const g = a => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
function write() {
  const info = { hash: g(['rev-parse', '--short=7', 'HEAD']), date: g(['log', '-1', '--format=%cs']).replace(/-/g, '.'), count: +g(['rev-list', '--count', 'HEAD']) || 0 };
  fs.writeFileSync(path.join(root, 'build-info.json'), JSON.stringify(info) + '\n');
  console.log('build-info', info);
}
if (require.main === module) write();
exports.default = async () => write();   // beforePack hook
