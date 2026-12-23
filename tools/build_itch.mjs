import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8').replace(/^\uFEFF/, ''));
const version = pkg.version || '1.0.0';

const outDir = path.join(root, 'release', 'itch-io');
const stageDir = path.join(outDir, '_stage');
const zipPath = path.join(outDir, `MagicStudio98-v${version}-itch-web.zip`);

fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(stageDir, { recursive: true, force: true });
fs.rmSync(zipPath, { force: true });
fs.mkdirSync(stageDir, { recursive: true });

const rootFiles = ['index.html', 'styles.css', 'manifest.webmanifest', 'sw.js', 'LICENSE'];
const dirs = ['src', 'vendor', 'assets'];

let fileCount = 0;
function copyRecursive(src, dst) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dst, entry));
    }
  } else {
    fs.copyFileSync(src, dst);
    fileCount++;
  }
}

for (const f of rootFiles) {
  const src = path.join(root, f);
  if (fs.existsSync(src)) copyRecursive(src, path.join(stageDir, f));
}
for (const d of dirs) {
  const src = path.join(root, d);
  if (fs.existsSync(src)) copyRecursive(src, path.join(stageDir, d));
}

if (process.platform === 'win32') {
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${stageDir.replace(/'/g, "''")}\\*' -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`,
    ],
    { stdio: 'inherit' }
  );
} else {
  execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: stageDir, stdio: 'inherit' });
}

fs.rmSync(stageDir, { recursive: true, force: true });

const sizeMB = (fs.statSync(zipPath).size / (1024 * 1024)).toFixed(2);
console.log(`ITCH_ZIP=${zipPath}`);
console.log(`FILES=${fileCount} SIZE_MB=${sizeMB}`);
