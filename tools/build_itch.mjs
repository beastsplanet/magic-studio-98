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
const blenderStageDir = path.join(outDir, '_stage_blender');
const zipPath = path.join(outDir, `MagicStudio98-v${version}-itch-web.zip`);
const blenderZipPath = path.join(outDir, `MagicStudio98-v${version}-Blender-GLB-Pack.zip`);

fs.mkdirSync(outDir, { recursive: true });

// Remove older versioned ZIPs so release/itch-io stays in sync with package.json version
for (const entry of fs.readdirSync(outDir)) {
  if (/^MagicStudio98-v.*-(itch-web|Blender-GLB-Pack)\.zip$/.test(entry)) {
    fs.rmSync(path.join(outDir, entry), { force: true });
  }
}

fs.rmSync(stageDir, { recursive: true, force: true });
fs.rmSync(blenderStageDir, { recursive: true, force: true });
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

function createZip(srcDir, dstZip) {
  if (process.platform === 'win32') {
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `Compress-Archive -Path '${srcDir.replace(/'/g, "''")}\\*' -DestinationPath '${dstZip.replace(/'/g, "''")}' -Force`,
      ],
      { stdio: 'inherit' }
    );
  } else {
    execFileSync('zip', ['-r', '-q', dstZip, '.'], { cwd: srcDir, stdio: 'inherit' });
  }
}

createZip(stageDir, zipPath);
fs.rmSync(stageDir, { recursive: true, force: true });

const sizeMB = (fs.statSync(zipPath).size / (1024 * 1024)).toFixed(2);
console.log(`ITCH_ZIP=${zipPath}`);
console.log(`FILES=${fileCount} SIZE_MB=${sizeMB}`);

// Build versioned Blender-GLB-Pack.zip from the latest timestamped Blender export folder
const blenderRoot = path.join(root, 'Blender');
const packRequired = ['Magic-Studio.glb', 'Magic-Studio.blend', 'Magic-Studio.checks.txt'];
if (fs.existsSync(blenderRoot)) {
  const candidates = fs
    .readdirSync(blenderRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
    .reverse();

  const latestExport = candidates.find((name) =>
    packRequired.every((f) => fs.existsSync(path.join(blenderRoot, name, f)))
  );

  if (latestExport) {
    fs.mkdirSync(blenderStageDir, { recursive: true });
    let blenderFileCount = 0;
    for (const f of packRequired) {
      fs.copyFileSync(path.join(blenderRoot, latestExport, f), path.join(blenderStageDir, f));
      blenderFileCount++;
    }
    for (const f of ['LICENSE', 'README.md']) {
      const src = path.join(root, f);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(blenderStageDir, f));
        blenderFileCount++;
      }
    }
    createZip(blenderStageDir, blenderZipPath);
    fs.rmSync(blenderStageDir, { recursive: true, force: true });

    const blenderSizeMB = (fs.statSync(blenderZipPath).size / (1024 * 1024)).toFixed(2);
    console.log(`BLENDER_ZIP=${blenderZipPath}`);
    console.log(`EXPORT_SRC=${latestExport} FILES=${blenderFileCount} SIZE_MB=${blenderSizeMB}`);
  } else {
    console.warn('WARN: No Blender export folder containing Magic-Studio.{glb,blend,checks.txt} found.');
  }
} else {
  console.warn('WARN: Blender/ directory not found; skipped Blender-GLB-Pack.zip.');
}
