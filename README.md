# Magic Studio 98

**Stylized 3D Spell Animation & Procedural Rock Asset Studio** by **DEXoART** — packaged as a zero-build Windows 98–themed web studio and installable PWA.

## Features
- **10 Stylized 30 FPS Animations** on the **Ch36 (65-bone)** rig (`InPlace` & `RootMotion`, body masks & upper/lower layering):
  1. Arcane Bolt
  2. Fireball Throw
  3. Arcane Nova
  4. Staff Walk (Left / Right)
  5. Stylized Walk
  6. Stylized Sprint
  7. Tome Cast (Left / Right)
  8. Stylized Death
  9. Solar Aegis
  10. Stylized Jump
- **Game Assets (Beta) — Procedural Stylized Rocks & Cliffs** (`Assets BETA` tab) with 5 painterly Arcane biomes, Smart UV unwrap, Auto Seams, live Normal Map controls, and 4× PNG PBR map export (`Albedo`, `Normal`, `Roughness`, `Curvature`).
- **One-click glTF 2.0 Export** (`.glb` single clip or full pack).
- **Zero-build PWA**: vendored Three.js modules under `vendor/three/`, offline-ready Service Worker (`sw.js`), `manifest.webmanifest`, and **DEXoART** splash intro.
- **Deep links**: jump directly to any clip & frame (e.g. `?spell=09&frame=49` or `?spell=10&frame=11`); `?skipIntro=1` bypasses the intro.

## Run Locally
```bash
python -m http.server 8787 --bind 127.0.0.1
```
Open `http://127.0.0.1:8787/`.

## Automated Animation Check
```bash
npm run audit
# Runs: node tools/bake.mjs --check --audit (48 full body variants)
```

## Deploy to GitHub Pages
Push this repository to `main` on GitHub and enable **Settings → Pages → Build and deployment → Source: GitHub Actions**. The included workflow (`.github/workflows/pages.yml`) publishes the static PWA automatically.

You can also use the helper script:
```powershell
.\tools\publish_github.ps1 -RepoUrl "https://github.com/<USERNAME>/magic-studio-98.git"
```

## Package for itch.io (HTML5)
```bash
npm run pack:itch
```
Generates `release/itch-io/MagicStudio98-v<version>-itch-web.zip` with `index.html` at the archive root, ready to upload to itch.io.

## License & Contact
- **License**: [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/) (see [LICENSE](./LICENSE))
- **Author / Studio**: DEXoART
- **Contact**: [zbynekbal97@gmail.com](mailto:zbynekbal97@gmail.com)
