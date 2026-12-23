import * as THREE from 'three';

/**
 * Deterministic PRNG (Mulberry32) so every asset seed reproduces identically.
 */
function createRng(seed = 1337) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(x, y, z, seed) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(seed, 1274126177);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function noise3(x, y, z, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = smoothstep(x - xi);
  const yf = smoothstep(y - yi);
  const zf = smoothstep(z - zi);

  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(
      l(hash3(xi, yi, zi, seed), hash3(xi + 1, yi, zi, seed), xf),
      l(hash3(xi, yi + 1, zi, seed), hash3(xi + 1, yi + 1, zi, seed), xf),
      yf
    ),
    l(
      l(hash3(xi, yi, zi + 1, seed), hash3(xi + 1, yi, zi + 1, seed), xf),
      l(hash3(xi, yi + 1, zi + 1, seed), hash3(xi + 1, yi + 1, zi + 1, seed), xf),
      yf
    ),
    zf
  );
}

function fbm3(x, y, z, seed, octaves = 3) {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * (noise3(x * freq, y * freq, z * freq, seed + i * 97) * 2 - 1);
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return value / norm;
}

/**
 * Curated painterly stylized biomes inspired by reference curvature rock packs.
 */
export const ROCK_BIOMES = {
  moss: {
    id: 'moss',
    label: 'Granite + Moss',
    arcaneFile: './assets/textures/arcane_01_moss.jpg',
    baseLow: '#2b3440',
    baseMid: '#5a6673',
    baseHigh: '#98a6b0',
    topCap: '#5a8f49',
    topRim: '#9ac77f',
    edgeHighlight: '#e8f1eb',
    crevice: '#181f27',
    accent: '#202832',
    emissive: '#38d9ff',
    roughness: 0.78,
    metalness: 0.06,
  },
  arctic: {
    id: 'arctic',
    label: 'Arctic Snow',
    arcaneFile: './assets/textures/arcane_02_arctic.jpg',
    baseLow: '#2a3d5a',
    baseMid: '#5d7698',
    baseHigh: '#c7d6e6',
    topCap: '#eef4fa',
    topRim: '#ffffff',
    edgeHighlight: '#ffffff',
    crevice: '#182438',
    accent: '#1d2b40',
    emissive: '#7ce8ff',
    roughness: 0.58,
    metalness: 0.08,
  },
  sandstone: {
    id: 'sandstone',
    label: 'Sandstone',
    arcaneFile: './assets/textures/arcane_03_sandstone.jpg',
    baseLow: '#5e3424',
    baseMid: '#a86942',
    baseHigh: '#dbb07e',
    topCap: '#ebd0a2',
    topRim: '#fff0cf',
    edgeHighlight: '#fff4dc',
    crevice: '#361b12',
    accent: '#422216',
    emissive: '#ffaa3b',
    roughness: 0.84,
    metalness: 0.03,
  },
  volcanic: {
    id: 'volcanic',
    label: 'Volcanic',
    arcaneFile: './assets/textures/arcane_04_volcanic.jpg',
    baseLow: '#18161d',
    baseMid: '#34303e',
    baseHigh: '#635c70',
    topCap: '#4c4456',
    topRim: '#ff8a4a',
    edgeHighlight: '#c6bdd4',
    crevice: '#0b090f',
    accent: '#121017',
    emissive: '#ff5d2e',
    roughness: 0.76,
    metalness: 0.12,
  },
  arcane: {
    id: 'arcane',
    label: 'Arcane Slate',
    arcaneFile: './assets/textures/arcane_05_arcane.jpg',
    baseLow: '#1b223a',
    baseMid: '#38466e',
    baseHigh: '#7a8fc2',
    topCap: '#4f789c',
    topRim: '#9cf2ff',
    edgeHighlight: '#c9f6ff',
    crevice: '#0e1324',
    accent: '#141a2e',
    emissive: '#38d9ff',
    roughness: 0.62,
    metalness: 0.18,
  },
};

export const ASSET_SPECS = [
  {
    id: 'Asset_01_Boulder',
    key: 'boulder',
    label: '01 · Stylized Boulder',
    subtitle: 'Layered blocky boulder with facets and wedges',
    color: '#98a6b0',
  },
  {
    id: 'Asset_02_FlatRock',
    key: 'flatRock',
    label: '02 · Stacked Stepping Slabs',
    subtitle: 'Three-tier stacked stone slabs with crisp bevels',
    color: '#c7d6e6',
  },
  {
    id: 'Asset_03_SharpCrag',
    key: 'sharpCrag',
    label: '03 · Basalt Spire Cluster',
    subtitle: 'Cluster of tall angular basalt spires',
    color: '#60a5fa',
  },
  {
    id: 'Asset_04_CliffWall',
    key: 'cliffWall',
    label: '04 · Layered Wedge Cliff',
    subtitle: 'Angled layered cliff wall with side ribs',
    color: '#b8764a',
  },
  {
    id: 'Asset_05_RockArch',
    key: 'rockArch',
    label: '05 · Monolith Arch Spire',
    subtitle: 'Vertical fluted monolith tower with carved arch',
    color: '#a78bfa',
  },
  {
    id: 'Asset_06_RockCluster',
    key: 'cluster',
    label: '06 · Slab & Wedge Cluster',
    subtitle: 'Arrangement of stacked slabs and split stones',
    color: '#5a8f49',
  },
  {
    id: 'Asset_07_ArcaneMonolith',
    key: 'monolith',
    label: '07 · Arcane Pillar Monolith',
    subtitle: 'Angular rune pillars with floating crystal',
    color: '#38d9ff',
  },
  {
    id: 'Asset_08_CliffPlateau',
    key: 'plateau',
    label: '08 · Tiered Mesa Plateau',
    subtitle: 'Stepped mesa blocks with carved fissures',
    color: '#eab308',
  },
  {
    id: 'Asset_09_ShowcaseKit',
    key: 'kit',
    label: '09 · Full Pack (Kit)',
    subtitle: 'Showcase arrangement of all 8 stylized rocks',
    color: '#f472b6',
  },
];

export const DEFAULT_ASSET_PARAMS = {
  scale: 1.0,
  roughness: 0.55,
  detail: 1,            // 0 = ultra low-poly, 1 = stylized standard, 2 = rich bevels
  capAmount: 0.58,      // moss / snow / top layer coverage (0..1)
  curvature: 0.85,      // baked curvature convex edge highlights & concave crevices (0..1)
  texStrength: 0.82,    // painterly rock texture mottling / normal relief strength (0..1)
  normalIntensity: 0.85, // live Normal Map strength (0.00..2.00)
  normalInvert: false,  // invert raised/recessed relief (flips X & Y in baked normal map)
  normalFlipY: false,   // OpenGL (+Y, false) vs DirectX (-Y, true) green-channel flip
  useArcaneTex: true,   // sample Nano Banana hand-painted Arcane/LoL textures in triplanar 3D space!
  arcaneScale: 0.55,    // tiling frequency of the painted Arcane texture in meters^-1
  texSize: 512,         // UV baked PBR map resolution: 256 | 512 | 1024 | 2048 (2K)
  smoothMode: 'auto',   // 'flat' | 'auto' | 'smooth' (Blender-style shading)
  smoothAngle: 52,      // slightly tighter default preserves sharp chiseled prism ridges!
  uvAngle: 66,          // Blender Auto Seam & Smart UV Project angle limit (default 66°)
  uvMargin: 0.018,      // island margin inside [0..1] UV atlas
  showSeams: true,      // display Blender-style red Auto Seam edges directly on the 3D model
  uvChecker: false,     // overlay crisp UV checkerboard to inspect texel density & seams
  biome: 'moss',        // showcase warm-cool Arcane granite + moss right out of the box!
  seed: 42,
};

// Cached decoded pixel buffers for the 5 Nano Banana Arcane/LoL textures
const _arcaneBuffers = {}; // biomeId -> { w, h, data: Uint8ClampedArray }
let _arcanePreloadPromise = null;

/**
 * Asynchronously preload all 5 Nano Banana Arcane/LoL biome textures into fast CPU pixel buffers
 * so triplanar PBR baking stays instantaneous and completely seam-free across Smart UV islands.
 */
export function preloadArcaneTextures() {
  if (_arcanePreloadPromise) return _arcanePreloadPromise;
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    _arcanePreloadPromise = Promise.resolve({});
    return _arcanePreloadPromise;
  }
  const entries = Object.values(ROCK_BIOMES);
  _arcanePreloadPromise = Promise.all(
    entries.map(
      (b) =>
        new Promise((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            try {
              const s = 512;
              const c = document.createElement('canvas');
              c.width = s;
              c.height = s;
              const ctx = c.getContext('2d');
              ctx.drawImage(img, 0, 0, s, s);
              const imgData = ctx.getImageData(0, 0, s, s);
              _arcaneBuffers[b.id] = { w: s, h: s, data: imgData.data };
            } catch (e) {
              console.warn('Arcane texture decode failed:', b.id, e);
            }
            resolve();
          };
          img.onerror = () => {
            console.warn('Arcane texture load failed:', b.arcaneFile);
            resolve();
          };
          img.src = b.arcaneFile;
        })
    )
  ).then(() => _arcaneBuffers);
  return _arcanePreloadPromise;
}

export function isArcaneTextureLoaded(biomeId) {
  return !!_arcaneBuffers[biomeId];
}

// Wrap-around mirrored bilinear sample so even non-perfect edges never show hard tile seams!
function sampleArcaneMirrored(buf, u, v) {
  const w = buf.w, h = buf.h, data = buf.data;
  const wrapMirror = (t) => {
    const m = ((t % 2) + 2) % 2;
    return m <= 1 ? m : 2 - m;
  };
  const fu = wrapMirror(u) * (w - 1);
  const fv = wrapMirror(v) * (h - 1);
  const x0 = Math.floor(fu), y0 = Math.floor(fv);
  const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
  const tx = fu - x0, ty = fv - y0;

  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;

  const inv = 1 / 255;
  const w00 = (1 - tx) * (1 - ty) * inv;
  const w10 = tx * (1 - ty) * inv;
  const w01 = (1 - tx) * ty * inv;
  const w11 = tx * ty * inv;

  return [
    data[i00] * w00 + data[i10] * w10 + data[i01] * w01 + data[i11] * w11,
    data[i00 + 1] * w00 + data[i10 + 1] * w10 + data[i01 + 1] * w01 + data[i11 + 1] * w11,
    data[i00 + 2] * w00 + data[i10 + 2] * w10 + data[i01 + 2] * w01 + data[i11 + 2] * w11,
  ];
}

// Seamless 3D triplanar sample of a Nano Banana Arcane texture (eliminates UV island seams & stretching!)
function sampleTriplanarArcane(buf, wx, wy, wz, nx, ny, nz, freq) {
  let ax = Math.pow(Math.abs(nx), 4);
  let ay = Math.pow(Math.abs(ny), 4);
  let az = Math.pow(Math.abs(nz), 4);
  const sum = Math.max(1e-5, ax + ay + az);
  ax /= sum; ay /= sum; az /= sum;

  const sx = sampleArcaneMirrored(buf, wz * freq, wy * freq);
  const sy = sampleArcaneMirrored(buf, wx * freq, wz * freq);
  const sz = sampleArcaneMirrored(buf, wx * freq, wy * freq);

  return [
    sx[0] * ax + sy[0] * ay + sz[0] * az,
    sx[1] * ax + sy[1] * ay + sz[1] * az,
    sx[2] * ax + sy[2] * ay + sz[2] * az,
  ];
}

/**
 * Blender-style shading normals on non-indexed BufferGeometry.
 */
function applyShadingNormals(geo, smoothMode = 'auto', smoothAngleDeg = 52) {
  if (smoothMode === 'flat') {
    geo.computeVertexNormals();
    return;
  }

  const posAttr = geo.attributes.position;
  const count = posAttr.count;
  const triCount = Math.floor(count / 3);
  const faceNormals = new Float32Array(triCount * 3);
  const faceAreas = new Float32Array(triCount);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const fn = new THREE.Vector3();

  const buckets = new Map();
  const quant = 10000;
  const keyOf = (x, y, z) => `${Math.round(x * quant)},${Math.round(y * quant)},${Math.round(z * quant)}`;

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    a.fromBufferAttribute(posAttr, i0);
    b.fromBufferAttribute(posAttr, i0 + 1);
    c.fromBufferAttribute(posAttr, i0 + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    fn.crossVectors(ab, ac);
    const len = fn.length();
    faceAreas[t] = Math.max(len * 0.5, 1e-6);
    if (len > 1e-8) fn.multiplyScalar(1 / len);
    else fn.set(0, 1, 0);
    faceNormals[t * 3] = fn.x;
    faceNormals[t * 3 + 1] = fn.y;
    faceNormals[t * 3 + 2] = fn.z;

    for (let k = 0; k < 3; k++) {
      const vi = i0 + k;
      const key = keyOf(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
      let list = buckets.get(key);
      if (!list) { list = []; buckets.set(key, list); }
      list.push(t);
    }
  }

  const outNormals = new Float32Array(count * 3);
  const cosThreshold = smoothMode === 'smooth' ? -2.0 : Math.cos(THREE.MathUtils.degToRad(smoothAngleDeg));

  for (let t = 0; t < triCount; t++) {
    const n0x = faceNormals[t * 3];
    const n0y = faceNormals[t * 3 + 1];
    const n0z = faceNormals[t * 3 + 2];
    for (let k = 0; k < 3; k++) {
      const vi = t * 3 + k;
      const key = keyOf(posAttr.getX(vi), posAttr.getY(vi), posAttr.getZ(vi));
      const neighbors = buckets.get(key);
      let sx = 0, sy = 0, sz = 0;
      for (let j = 0; j < neighbors.length; j++) {
        const nt = neighbors[j];
        const nx = faceNormals[nt * 3];
        const ny = faceNormals[nt * 3 + 1];
        const nz = faceNormals[nt * 3 + 2];
        if (n0x * nx + n0y * ny + n0z * nz >= cosThreshold) {
          const w = faceAreas[nt];
          sx += nx * w; sy += ny * w; sz += nz * w;
        }
      }
      const slen = Math.hypot(sx, sy, sz);
      if (slen > 1e-8) {
        outNormals[vi * 3] = sx / slen;
        outNormals[vi * 3 + 1] = sy / slen;
        outNormals[vi * 3 + 2] = sz / slen;
      } else {
        outNormals[vi * 3] = n0x;
        outNormals[vi * 3 + 1] = n0y;
        outNormals[vi * 3 + 2] = n0z;
      }
    }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(outNormals, 3));
}

/**
 * Seamless painterly vertex colors driven by height, smooth corner normals, AO, and top cap.
 */
function applyVertexColors(geo, {
  biome = ROCK_BIOMES.arctic,
  seed = 42,
  capAmount = 0.58,
  smoothMode = 'auto',
} = {}) {
  const pArr = geo.attributes.position;
  const nArr = geo.attributes.normal;
  geo.computeBoundingBox();
  const minY = geo.boundingBox.min.y;
  const finalH = Math.max(0.001, geo.boundingBox.max.y - minY);
  const colors = new Float32Array(pArr.count * 3);

  const cLow = new THREE.Color(biome.baseLow);
  const cMid = new THREE.Color(biome.baseMid);
  const cHigh = new THREE.Color(biome.baseHigh);
  const cTop = new THREE.Color(biome.topCap);
  const cRim = new THREE.Color(biome.topRim);
  const cAccent = new THREE.Color(biome.accent);
  const tmpColor = new THREE.Color();
  const vColor = new THREE.Color();
  const capThreshold = THREE.MathUtils.lerp(0.92, 0.36, capAmount);
  const rng = createRng(seed + 777);

  if (smoothMode === 'flat') {
    const fNormal = new THREE.Vector3();
    const fCenter = new THREE.Vector3();
    for (let i = 0; i < pArr.count; i += 3) {
      fNormal.set(
        (nArr.getX(i) + nArr.getX(i + 1) + nArr.getX(i + 2)) / 3,
        (nArr.getY(i) + nArr.getY(i + 1) + nArr.getY(i + 2)) / 3,
        (nArr.getZ(i) + nArr.getZ(i + 1) + nArr.getZ(i + 2)) / 3
      ).normalize();
      fCenter.set(
        (pArr.getX(i) + pArr.getX(i + 1) + pArr.getX(i + 2)) / 3,
        (pArr.getY(i) + pArr.getY(i + 1) + pArr.getY(i + 2)) / 3,
        (pArr.getZ(i) + pArr.getZ(i + 1) + pArr.getZ(i + 2)) / 3
      );
      const hFrac = THREE.MathUtils.clamp((fCenter.y - minY) / finalH, 0, 1);
      const strataTone = Math.sin(fCenter.y * 4.8 + seed * 0.13) * 0.04;
      const jitter = (rng() - 0.5) * 0.07;
      if (hFrac < 0.42) tmpColor.lerpColors(cLow, cMid, hFrac / 0.42);
      else tmpColor.lerpColors(cMid, cHigh, (hFrac - 0.42) / 0.58);
      tmpColor.offsetHSL(0, 0, strataTone + jitter);
      if (fNormal.y < -0.15) tmpColor.lerp(cAccent, THREE.MathUtils.clamp((-fNormal.y - 0.15) * 0.65, 0, 0.52));
      if (hFrac < 0.24) tmpColor.lerp(cAccent, (1 - hFrac / 0.24) * 0.48);
      if (capAmount > 0.02) {
        const capScore = fNormal.y + (hFrac - 0.32) * 0.22;
        if (capScore > capThreshold) {
          const blend = THREE.MathUtils.clamp((capScore - capThreshold) / 0.18, 0, 1);
          tmpColor.lerp(cTop, blend * 0.90);
          if (hFrac > 0.52 && fNormal.y > 0.68) tmpColor.lerp(cRim, (fNormal.y - 0.68) * 0.8 * blend);
        }
      }
      for (let k = 0; k < 3; k++) {
        colors[(i + k) * 3] = tmpColor.r;
        colors[(i + k) * 3 + 1] = tmpColor.g;
        colors[(i + k) * 3 + 2] = tmpColor.b;
      }
    }
  } else {
    for (let i = 0; i < pArr.count; i++) {
      const px = pArr.getX(i);
      const py = pArr.getY(i);
      const pz = pArr.getZ(i);
      const nx = nArr.getX(i);
      const ny = nArr.getY(i);
      const nz = nArr.getZ(i);
      const hFrac = THREE.MathUtils.clamp((py - minY) / finalH, 0, 1);
      const strata = Math.sin(py * 4.2 + fbm3(px * 0.9, py * 0.6, pz * 0.9, seed + 91, 2) * 1.1) * 0.032;
      const micro = fbm3(px * 1.9, py * 1.6, pz * 1.9, seed + 401, 2) * 0.032;

      if (hFrac < 0.42) vColor.lerpColors(cLow, cMid, hFrac / 0.42);
      else vColor.lerpColors(cMid, cHigh, (hFrac - 0.42) / 0.58);

      vColor.offsetHSL(0, 0, strata + micro + (ny * 0.08 + nx * 0.02 + nz * 0.02));
      if (ny < -0.15) vColor.lerp(cAccent, THREE.MathUtils.clamp((-ny - 0.15) * 0.62, 0, 0.50));
      if (hFrac < 0.24) vColor.lerp(cAccent, (1 - hFrac / 0.24) * 0.46);

      if (capAmount > 0.02) {
        const capNoise = fbm3(px * 1.25, py * 0.9, pz * 1.25, seed + 303, 2) * 0.08;
        const capScore = ny + capNoise + (hFrac - 0.30) * 0.24;
        if (capScore > capThreshold) {
          const blend = THREE.MathUtils.clamp((capScore - capThreshold) / 0.26, 0, 1);
          const sBlend = blend * blend * (3 - 2 * blend);
          vColor.lerp(cTop, sBlend * 0.90);
          if (hFrac > 0.50 && ny > 0.64) vColor.lerp(cRim, (ny - 0.64) * 0.85 * sBlend);
        }
      }
      colors[i * 3] = vColor.r;
      colors[i * 3 + 1] = vColor.g;
      colors[i * 3 + 2] = vColor.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * Blender-style Auto Seams + Area-Density-Balanced Smart UV Unwrap:
 * 1. Detects Auto Seam edges where dihedral angle > uvAngleDeg (recorded for 3D red seam overlay).
 * 2. Clusters connected faces across non-seam edges into continuous UV islands.
 * 3. Projects each island onto its area-weighted mean tangent frame (T, B).
 * 4. Equalizes every island via exact surface-area density math:
 *      k_i = sqrt(A_3D_i / A_2D_i)   =>   A_UV_i / A_3D_i = rho^2  (constant texel density!)
 * 5. Binary-searches maximum rho that shelf-packs all islands cleanly into [0..1]^2 with zero overlap.
 */
export function applySmartUVUnwrap(geo, uvAngleDeg = 66, islandMargin = 0.018, texSize = 512) {
  const posAttr = geo.attributes.position;
  const count = posAttr.count;
  const triCount = Math.floor(count / 3);
  if (triCount === 0) return { islands: 0, coverage: 0, seams: 0, texelDensity: 0, densityVarPct: 0, rho: 0 };

  const faceNormals = new Array(triCount);
  const faceAreas = new Float32Array(triCount);
  const quant = 10000;
  const vKey = (i) => `${Math.round(posAttr.getX(i) * quant)},${Math.round(posAttr.getY(i) * quant)},${Math.round(posAttr.getZ(i) * quant)}`;

  const edgeMap = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    a.fromBufferAttribute(posAttr, i0);
    b.fromBufferAttribute(posAttr, i0 + 1);
    c.fromBufferAttribute(posAttr, i0 + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    const fn = new THREE.Vector3().crossVectors(ab, ac);
    const len = fn.length();
    faceAreas[t] = Math.max(len * 0.5, 1e-6);
    if (len > 1e-8) fn.multiplyScalar(1 / len);
    else fn.set(0, 1, 0);
    faceNormals[t] = fn;

    const ks = [vKey(i0), vKey(i0 + 1), vKey(i0 + 2)];
    for (let e = 0; e < 3; e++) {
      const ia = i0 + e;
      const ib = i0 + ((e + 1) % 3);
      const k1 = ks[e], k2 = ks[(e + 1) % 3];
      const ek = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      let list = edgeMap.get(ek);
      if (!list) { list = []; edgeMap.set(ek, list); }
      list.push({ t, ia, ib });
    }
  }

  const adj = Array.from({ length: triCount }, () => []);
  const sharedEdges = [];
  for (const entries of edgeMap.values()) {
    if (entries.length === 2) {
      adj[entries[0].t].push(entries[1].t);
      adj[entries[1].t].push(entries[0].t);
      sharedEdges.push(entries);
    }
  }

  const cosEdge = Math.cos(THREE.MathUtils.degToRad(uvAngleDeg));
  const cosSeed = Math.cos(THREE.MathUtils.degToRad(Math.min(uvAngleDeg * 1.05, 82)));
  const visited = new Uint8Array(triCount);
  const islandOfTri = new Int32Array(triCount);
  islandOfTri.fill(-1);
  const islands = [];

  for (let t = 0; t < triCount; t++) {
    if (visited[t]) continue;
    const islandIdx = islands.length;
    visited[t] = 1;
    islandOfTri[t] = islandIdx;
    const queue = [t];
    const seedN = faceNormals[t];
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const curN = faceNormals[cur];
      const nbs = adj[cur];
      for (let j = 0; j < nbs.length; j++) {
        const nb = nbs[j];
        if (visited[nb]) continue;
        if (curN.dot(faceNormals[nb]) >= cosEdge && seedN.dot(faceNormals[nb]) >= cosSeed) {
          visited[nb] = 1;
          islandOfTri[nb] = islandIdx;
          queue.push(nb);
        }
      }
    }
    islands.push(queue);
  }

  // Record EXACT cut Auto Seam edges (every shared edge separating two different UV islands)
  const seamPosList = [];
  for (let i = 0; i < sharedEdges.length; i++) {
    const e0 = sharedEdges[i][0];
    const e1 = sharedEdges[i][1];
    if (islandOfTri[e0.t] !== islandOfTri[e1.t]) {
      const pa = new THREE.Vector3().fromBufferAttribute(posAttr, e0.ia);
      const pb = new THREE.Vector3().fromBufferAttribute(posAttr, e0.ib);
      // Slight outward nudge along average adjacent normal prevents z-fighting on the 3D overlay
      const avgEdgeN = faceNormals[e0.t].clone().add(faceNormals[e1.t]).normalize().multiplyScalar(0.0045);
      pa.add(avgEdgeN);
      pb.add(avgEdgeN);
      seamPosList.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
    }
  }
  geo.userData.seamPositions = new Float32Array(seamPosList);
  const seamCount = seamPosList.length / 6;

  // Project each island onto its area-weighted mean normal plane and compute EXACT area-density scale k_i
  const upRef = new THREE.Vector3(0, 1, 0);
  const altRef = new THREE.Vector3(1, 0, 0);
  let totalArea3D = 0;
  const projected = islands.map((tris) => {
    const avgN = new THREE.Vector3();
    let area3D = 0;
    for (let i = 0; i < tris.length; i++) {
      const ti = tris[i];
      avgN.addScaledVector(faceNormals[ti], faceAreas[ti]);
      area3D += faceAreas[ti];
    }
    totalArea3D += area3D;
    if (avgN.lengthSq() < 1e-8) avgN.set(0, 1, 0);
    else avgN.normalize();

    const ref = Math.abs(avgN.dot(upRef)) > 0.9 ? altRef : upRef;
    const tangent = new THREE.Vector3().crossVectors(ref, avgN).normalize();
    const bitangent = new THREE.Vector3().crossVectors(avgN, tangent).normalize();

    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    let area2D = 0;
    const coords = [];
    for (let i = 0; i < tris.length; i++) {
      const ti = tris[i];
      const triPts = [];
      for (let k = 0; k < 3; k++) {
        const vi = ti * 3 + k;
        a.fromBufferAttribute(posAttr, vi);
        const u = a.dot(tangent);
        const v = a.dot(bitangent);
        triPts.push(u, v);
        coords.push({ vi, u, v });
      }
      const triA2 = Math.abs(
        (triPts[2] - triPts[0]) * (triPts[5] - triPts[1]) -
        (triPts[4] - triPts[0]) * (triPts[3] - triPts[1])
      ) * 0.5;
      area2D += triA2;
      for (let k = 0; k < 6; k += 2) {
        if (triPts[k] < minU) minU = triPts[k];
        if (triPts[k] > maxU) maxU = triPts[k];
        if (triPts[k + 1] < minV) minV = triPts[k + 1];
        if (triPts[k + 1] > maxV) maxV = triPts[k + 1];
      }
    }

    // Area-density equalization equation:
    //   k_i = sqrt(A_3D_i / A_2D_i)   =>   normalized island area === A_3D_i exactly!
    const kDensity = area2D > 1e-8 ? THREE.MathUtils.clamp(Math.sqrt(area3D / area2D), 0.75, 1.85) : 1.0;
    const wNorm = Math.max(maxU - minU, 1e-4) * kDensity;
    const hNorm = Math.max(maxV - minV, 1e-4) * kDensity;
    return { coords, minU, minV, kDensity, area3D, area2D, w: wNorm, h: hNorm };
  });

  projected.sort((p, q) => q.h - p.h);

  const pad = THREE.MathUtils.clamp(islandMargin, 0.002, 0.05);
  let maxIslandDim = 0;
  let totalBoxArea = 0;
  for (const p of projected) {
    totalBoxArea += p.w * p.h;
    if (p.w > maxIslandDim) maxIslandDim = p.w;
    if (p.h > maxIslandDim) maxIslandDim = p.h;
  }

  const tryPack = (rho) => {
    const out = [];
    let curX = pad, curY = pad, shelfH = 0;
    for (const p of projected) {
      const sw = p.w * rho;
      const sh = p.h * rho;
      if (sw > 1 - 2 * pad || sh > 1 - 2 * pad) return null;
      if (curX + sw + pad > 1.0) { curX = pad; curY += shelfH + pad; shelfH = 0; }
      if (curY + sh + pad > 1.0) return null;
      out.push({ p, x: curX, y: curY });
      curX += sw + pad;
      if (sh > shelfH) shelfH = sh;
    }
    return out;
  };

  // Binary search maximum uniform texel density rho such that every island fits with ZERO overlap
  let hi = 1 / Math.max(maxIslandDim, 1e-4);
  let lo = 1 / Math.max(Math.sqrt(totalBoxArea) * 2.8, maxIslandDim * 2.0, 1e-4);
  let bestRho = lo;
  let placed = tryPack(lo) || [];
  for (let iter = 0; iter < 18; iter++) {
    const mid = (lo + hi) * 0.5;
    const res = tryPack(mid);
    if (res) {
      bestRho = mid;
      placed = res;
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const uvArray = new Float32Array(count * 2);
  let usedArea = 0;
  let minRatio = Infinity;
  let maxRatio = 0;
  for (const item of placed) {
    const { p, x, y } = item;
    const s = bestRho * p.kDensity;
    const islandUvArea = p.area2D * s * s;
    usedArea += islandUvArea;
    if (p.area3D > 1e-5) {
      const r = Math.sqrt(islandUvArea / p.area3D);
      if (r < minRatio) minRatio = r;
      if (r > maxRatio) maxRatio = r;
    }
    for (let i = 0; i < p.coords.length; i++) {
      const ci = p.coords[i];
      uvArray[ci.vi * 2] = x + (ci.u - p.minU) * s;
      uvArray[ci.vi * 2 + 1] = y + (ci.v - p.minV) * s;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));

  const densityVarPct = bestRho > 1e-6 && maxRatio > 0
    ? ((maxRatio - minRatio) / bestRho) * 100
    : 0;
  const texelDensity = bestRho * texSize; // exact pixels per meter!

  return {
    islands: placed.length,
    coverage: Math.min(1, usedArea),
    seams: seamCount,
    rho: bestRho,
    texelDensity,
    densityVarPct,
    area3D: totalArea3D,
  };
}

/**
 * Fast deterministic 3D value-noise helper tuned for per-pixel PBR UV baking (zero GC allocations).
 */
function fastHash3(ix, iy, iz, seed) {
  let n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1274126177)) | 0;
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) * (1 / 4294967296);
}

function fastNoise3(x, y, z, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let xf = x - xi, yf = y - yi, zf = z - zi;
  xf = xf * xf * (3 - 2 * xf);
  yf = yf * yf * (3 - 2 * yf);
  zf = zf * zf * (3 - 2 * zf);

  const n000 = fastHash3(xi, yi, zi, seed);
  const n100 = fastHash3(xi + 1, yi, zi, seed);
  const n010 = fastHash3(xi, yi + 1, zi, seed);
  const n110 = fastHash3(xi + 1, yi + 1, zi, seed);
  const n001 = fastHash3(xi, yi, zi + 1, seed);
  const n101 = fastHash3(xi + 1, yi, zi + 1, seed);
  const n011 = fastHash3(xi, yi + 1, zi + 1, seed);
  const n111 = fastHash3(xi + 1, yi + 1, zi + 1, seed);

  const nx00 = n000 + (n100 - n000) * xf;
  const nx10 = n010 + (n110 - n010) * xf;
  const nx01 = n001 + (n101 - n001) * xf;
  const nx11 = n011 + (n111 - n011) * xf;
  const nxy0 = nx00 + (nx10 - nx00) * yf;
  const nxy1 = nx01 + (nx11 - nx01) * yf;
  return nxy0 + (nxy1 - nxy0) * zf;
}

function fastStoneNoise(x, y, z, seed) {
  const b1 = fastNoise3(x * 2.2, y * 1.9, z * 2.2, seed);
  const b2 = fastNoise3(x * 5.1 + 7.3, y * 4.4 - 3.1, z * 5.1 + 2.7, seed + 53);
  const strata = fastNoise3(x * 1.35, y * 7.8 + b1 * 0.9, z * 1.35, seed + 109);
  const speck = fastNoise3(x * 11.5, y * 11.5, z * 11.5, seed + 211);
  return { b1, b2, strata, speck };
}

/**
 * Dilate filled UV island pixels into empty atlas margin pixels (eliminates black mipmap seams).
 */
function dilateAtlasBuffers(mask, size, passes, rBuf, gBuf, bBuf, roughBuf, heightBuf, curvBuf) {
  const nextMask = new Uint8Array(size * size);
  const offsets = [-1, 1, -size, size];
  for (let p = 0; p < passes; p++) {
    nextMask.set(mask);
    for (let y = 1; y < size - 1; y++) {
      const row = y * size;
      for (let x = 1; x < size - 1; x++) {
        const idx = row + x;
        if (mask[idx]) continue;
        let cnt = 0, sr = 0, sg = 0, sb = 0, sro = 0, sh = 0, scu = 0;
        for (let k = 0; k < 4; k++) {
          const ni = idx + offsets[k];
          if (mask[ni]) {
            sr += rBuf[ni]; sg += gBuf[ni]; sb += bBuf[ni];
            sro += roughBuf[ni]; sh += heightBuf[ni]; scu += curvBuf[ni];
            cnt++;
          }
        }
        if (cnt > 0) {
          const inv = 1 / cnt;
          rBuf[idx] = sr * inv; gBuf[idx] = sg * inv; bBuf[idx] = sb * inv;
          roughBuf[idx] = sro * inv; heightBuf[idx] = sh * inv; curvBuf[idx] = scu * inv;
          nextMask[idx] = 1;
        }
      }
    }
    mask.set(nextMask);
  }
}

/**
 * Generate a complete synchronized set of stylized PBR CanvasTextures directly onto the Smart UV atlas:
 * - albedoMap  (SRGBColorSpace): painted 3D-seamless stone mottling, strata, cracks, convex bevel highlights & crevice AO
 * - normalMap  (NoColorSpace):   tangent-space stylized stone relief normal map derived from continuous 3D height field
 * - roughMap   (NoColorSpace):   matte stone/moss crevices vs satin worn bevel ridges / arctic ice sheen
 * - curvMap    (NoColorSpace):   clean grayscale curvature/AO map (0.5 neutral, bright ridges, dark crevices)
 */
function bakeStylizedPBRMaps(geo, biome, {
  curvatureAmount = 0.85,
  texStrength = 0.82,
  normalInvert = false,
  normalFlipY = false,
  useArcaneTex = true,
  arcaneScale = 0.55,
  seed = 42,
  size = 512,
} = {}) {
  if (typeof document === 'undefined') return null;
  const posAttr = geo.attributes.position;
  const nrmAttr = geo.attributes.normal;
  const colAttr = geo.attributes.color;
  const uvAttr = geo.attributes.uv;
  if (!posAttr || !uvAttr || !colAttr || !nrmAttr) return null;

  const arcaneBuf = useArcaneTex ? _arcaneBuffers[biome.id] || null : null;
  const rngOff = createRng(seed + 13);
  const offX = (rngOff() - 0.5) * 4.0;
  const offY = (rngOff() - 0.5) * 2.0;
  const offZ = (rngOff() - 0.5) * 4.0;
  geo.computeBoundingBox();
  const minY = geo.boundingBox ? geo.boundingBox.min.y : 0;
  const spanY = Math.max(0.001, geo.boundingBox ? geo.boundingBox.max.y - minY : 1);

  const pxCount = size * size;
  const mask = new Uint8Array(pxCount);
  const rBuf = new Float32Array(pxCount);
  const gBuf = new Float32Array(pxCount);
  const bBuf = new Float32Array(pxCount);
  const roughBuf = new Float32Array(pxCount);
  const heightBuf = new Float32Array(pxCount);
  const curvBuf = new Float32Array(pxCount);

  // Fill baseline buffers with neutral rock tones
  const cMid = new THREE.Color(biome.baseMid).convertLinearToSRGB();
  const cEdge = new THREE.Color(biome.edgeHighlight).convertLinearToSRGB();
  const cCrev = new THREE.Color(biome.crevice).convertLinearToSRGB();
  const cTop = new THREE.Color(biome.topCap).convertLinearToSRGB();
  const cTmp = new THREE.Color();

  rBuf.fill(cMid.r);
  gBuf.fill(cMid.g);
  bBuf.fill(cMid.b);
  roughBuf.fill(biome.roughness);
  heightBuf.fill(0.5);
  curvBuf.fill(0.5);

  const triCount = Math.floor(posAttr.count / 3);

  // Pass 1: Continuous 3D-space painterly rasterization across every UV triangle (ZERO seam breaks!)
  const linR = new Float32Array(posAttr.count);
  const linG = new Float32Array(posAttr.count);
  const linB = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    cTmp.setRGB(colAttr.getX(i), colAttr.getY(i), colAttr.getZ(i)).convertLinearToSRGB();
    linR[i] = cTmp.r; linG[i] = cTmp.g; linB[i] = cTmp.b;
  }

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3, i1 = i0 + 1, i2 = i0 + 2;
    const x0 = uvAttr.getX(i0) * size, y0 = (1 - uvAttr.getY(i0)) * size;
    const x1 = uvAttr.getX(i1) * size, y1 = (1 - uvAttr.getY(i1)) * size;
    const x2 = uvAttr.getX(i2) * size, y2 = (1 - uvAttr.getY(i2)) * size;

    const denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(denom) < 1e-4) continue;
    const invDenom = 1 / denom;

    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)) - 0);
    const maxX = Math.min(size - 1, Math.ceil(Math.max(x0, x1, x2)) + 0);
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)) - 0);
    const maxY = Math.min(size - 1, Math.ceil(Math.max(y0, y1, y2)) + 0);

    const p0x = posAttr.getX(i0), p0y = posAttr.getY(i0), p0z = posAttr.getZ(i0);
    const p1x = posAttr.getX(i1), p1y = posAttr.getY(i1), p1z = posAttr.getZ(i1);
    const p2x = posAttr.getX(i2), p2y = posAttr.getY(i2), p2z = posAttr.getZ(i2);
    const n0x = nrmAttr.getX(i0), n0y = nrmAttr.getY(i0), n0z = nrmAttr.getZ(i0);
    const n1x = nrmAttr.getX(i1), n1y = nrmAttr.getY(i1), n1z = nrmAttr.getZ(i1);
    const n2x = nrmAttr.getX(i2), n2y = nrmAttr.getY(i2), n2z = nrmAttr.getZ(i2);

    const r0 = linR[i0], g0 = linG[i0], b0 = linB[i0];
    const r1 = linR[i1], g1 = linG[i1], b1 = linB[i1];
    const r2 = linR[i2], g2 = linG[i2], b2 = linB[i2];

    for (let iy = minY; iy <= maxY; iy++) {
      const pyUv = iy + 0.5;
      const row = iy * size;
      for (let ix = minX; ix <= maxX; ix++) {
        const pxUv = ix + 0.5;
        const w0 = ((y1 - y2) * (pxUv - x2) + (x2 - x1) * (pyUv - y2)) * invDenom;
        const w1 = ((y2 - y0) * (pxUv - x2) + (x0 - x2) * (pyUv - y2)) * invDenom;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;

        const cw0 = Math.max(0, w0), cw1 = Math.max(0, w1), cw2 = Math.max(0, w2);
        const ws = cw0 + cw1 + cw2;
        const b_0 = cw0 / ws, b_1 = cw1 / ws, b_2 = cw2 / ws;

        // Continuous 3D position + normal -> seamless brushwork & triplanar Nano Banana Arcane texture!
        const wx = p0x * b_0 + p1x * b_1 + p2x * b_2;
        const wy = p0y * b_0 + p1y * b_1 + p2y * b_2;
        const wz = p0z * b_0 + p1z * b_1 + p2z * b_2;
        const nx = n0x * b_0 + n1x * b_1 + n2x * b_2;
        const ny = n0y * b_0 + n1y * b_1 + n2y * b_2;
        const nz = n0z * b_0 + n1z * b_1 + n2z * b_2;

        let rr = r0 * b_0 + r1 * b_1 + r2 * b_2;
        let gg = g0 * b_0 + g1 * b_1 + g2 * b_2;
        let bb = b0 * b_0 + b1 * b_1 + b2 * b_2;
        let hVal;
        let roVal;

        if (arcaneBuf) {
          const arc = sampleTriplanarArcane(arcaneBuf, wx + offX, wy + offY, wz + offZ, nx, ny, nz, arcaneScale);
          const luma = arc[0] * 0.299 + arc[1] * 0.587 + arc[2] * 0.114;
          const hFrac = THREE.MathUtils.clamp((wy - minY) / spanY, 0, 1);
          // Subtle grounded contact AO at the bottom + gentle sunlit top warmth so 3D volumes pop!
          const aoHeight = 0.72 + Math.pow(hFrac, 0.7) * 0.36;
          const blend = THREE.MathUtils.clamp(texStrength, 0, 1);
          const aR = Math.min(1, arc[0] * aoHeight);
          const aG = Math.min(1, arc[1] * aoHeight);
          const aB = Math.min(1, arc[2] * aoHeight);

          rr = rr * (1 - blend) + aR * blend;
          gg = gg * (1 - blend) + aG * blend;
          bb = bb * (1 - blend) + aB * blend;

          // Derive real Normal relief & Roughness contrast straight from the Arcane painted brushwork!
          hVal = THREE.MathUtils.clamp(luma * (0.65 + texStrength * 0.65) + 0.15, 0, 1);
          roVal = THREE.MathUtils.clamp(biome.roughness + (0.5 - luma) * 0.36 * texStrength - (ny > 0.6 ? 0.06 : 0), 0.26, 0.98);
        } else {
          const st = fastStoneNoise(wx, wy, wz, seed);
          const brush = (st.b1 - 0.5) * 0.24 + (st.b2 - 0.5) * 0.14;
          const strata = (st.strata - 0.5) * 0.18;
          const fleck = st.speck > 0.78 ? 0.08 : (st.speck < 0.18 ? -0.07 : 0);
          const lumaShift = (brush + strata + fleck) * texStrength;

          rr = Math.min(1, Math.max(0, rr + lumaShift * 0.92 + (st.b2 - 0.5) * 0.03 * texStrength));
          gg = Math.min(1, Math.max(0, gg + lumaShift * 0.98));
          bb = Math.min(1, Math.max(0, bb + lumaShift * 1.06 - (st.b1 - 0.5) * 0.03 * texStrength));

          if (ny > 0.52 && st.b1 * 0.6 + st.b2 * 0.4 > 0.60) {
            const patch = THREE.MathUtils.clamp((ny - 0.52) * 1.6 * texStrength * 0.42, 0, 0.45);
            rr += (cTop.r - rr) * patch;
            gg += (cTop.g - gg) * patch;
            bb += (cTop.b - bb) * patch;
          }

          hVal = 0.5 + (brush * 0.55 + strata * 0.75 + fleck * 0.45) * texStrength;
          roVal = THREE.MathUtils.clamp(
            biome.roughness + (0.5 - st.b2) * 0.28 * texStrength + (0.5 - st.strata) * 0.20 * texStrength - (ny > 0.6 ? 0.08 : 0),
            0.26,
            0.98
          );
        }

        const idx = row + ix;
        rBuf[idx] = rr;
        gBuf[idx] = gg;
        bBuf[idx] = bb;
        roughBuf[idx] = roVal;
        heightBuf[idx] = Math.min(1, Math.max(0, hVal));
        curvBuf[idx] = 0.5;
        mask[idx] = 1;
      }
    }
  }

  // Pass 2: Dilate island borders (capped cleanly at 6 passes so 2K textures bake fast!)
  const dilatePasses = Math.min(6, Math.max(3, Math.round(size * 0.005)));
  dilateAtlasBuffers(mask, size, dilatePasses, rBuf, gBuf, bBuf, roughBuf, heightBuf, curvBuf);

  // Build Albedo & Curvature canvases so we can paint razor-sharp stylized edge strokes & cracks on top!
  const makeCanvas = () => {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    return c;
  };
  const albedoCanvas = makeCanvas();
  const aCtx = albedoCanvas.getContext('2d');
  const aImg = aCtx.createImageData(size, size);

  const curvCanvas = makeCanvas();
  const cCtx = curvCanvas.getContext('2d');
  const cImg = cCtx.createImageData(size, size);

  for (let i = 0; i < pxCount; i++) {
    const o = i * 4;
    aImg.data[o] = Math.round(Math.min(1, Math.max(0, rBuf[i])) * 255);
    aImg.data[o + 1] = Math.round(Math.min(1, Math.max(0, gBuf[i])) * 255);
    aImg.data[o + 2] = Math.round(Math.min(1, Math.max(0, bBuf[i])) * 255);
    aImg.data[o + 3] = 255;

    cImg.data[o] = 128; cImg.data[o + 1] = 128; cImg.data[o + 2] = 128; cImg.data[o + 3] = 255;
  }
  aCtx.putImageData(aImg, 0, 0);
  cCtx.putImageData(cImg, 0, 0);

  // Paint crisp convex highlights, concave crevice AO & carved cracks onto BOTH Albedo + Curvature (+ height/rough!)
  const crackCanvas = makeCanvas();
  const kCtx = crackCanvas.getContext('2d');
  kCtx.fillStyle = '#808080';
  kCtx.fillRect(0, 0, size, size);

  const quant = 10000;
  const vPos = (i) => new THREE.Vector3(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
  const vKey = (p) => `${Math.round(p.x * quant)},${Math.round(p.y * quant)},${Math.round(p.z * quant)}`;
  const faceNormals = new Array(triCount);
  const faceCenters = new Array(triCount);
  const edgeMap = new Map();

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const p0 = vPos(i0), p1 = vPos(i0 + 1), p2 = vPos(i0 + 2);
    faceNormals[t] = new THREE.Vector3().subVectors(p1, p0).cross(new THREE.Vector3().subVectors(p2, p0)).normalize();
    faceCenters[t] = p0.clone().add(p1).add(p2).multiplyScalar(1 / 3);
    const pts = [p0, p1, p2];
    const idxs = [i0, i0 + 1, i0 + 2];
    const ks = pts.map(vKey);
    for (let e = 0; e < 3; e++) {
      const a = e, b = (e + 1) % 3, opp = (e + 2) % 3;
      const ka = ks[a], kb = ks[b];
      const ek = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      let list = edgeMap.get(ek);
      if (!list) { list = []; edgeMap.set(ek, list); }
      list.push({ t, ia: idxs[a], ib: idxs[b], oppPos: pts[opp] });
    }
  }

  const edgeRgb = `${Math.round(cEdge.r * 255)},${Math.round(cEdge.g * 255)},${Math.round(cEdge.b * 255)}`;
  const crevRgb = `${Math.round(cCrev.r * 255)},${Math.round(cCrev.g * 255)},${Math.round(cCrev.b * 255)}`;
  const s = size / 512;

  aCtx.lineCap = 'round'; cCtx.lineCap = 'round'; kCtx.lineCap = 'round';
  const strokePair = (ctx, x0, y0, x1, y1, color, width) => {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  };

  if (curvatureAmount > 0.02 || texStrength > 0.02) {
    // 2A. Painted surface fracture cracks across flat upper slabs & side walls
    const rng = createRng(seed + 505);
    const crackAlpha = 0.55 * Math.max(curvatureAmount, texStrength * 0.7);
    for (let t = 0; t < triCount; t++) {
      if (faceNormals[t].y < 0.65 || rng() > 0.22) continue;
      const i0 = t * 3;
      const x0 = uvAttr.getX(i0) * size, y0 = (1 - uvAttr.getY(i0)) * size;
      const x1 = uvAttr.getX(i0 + 1) * size, y1 = (1 - uvAttr.getY(i0 + 1)) * size;
      const x2 = uvAttr.getX(i0 + 2) * size, y2 = (1 - uvAttr.getY(i0 + 2)) * size;
      const cx = (x0 + x1 + x2) / 3, cy = (y0 + y1 + y2) / 3;
      const tx = x0 + (x1 - x0) * (0.2 + rng() * 0.6);
      const ty = y0 + (y1 - y0) * (0.2 + rng() * 0.6);
      const mx = (cx + tx) * 0.5 + (rng() - 0.5) * 7 * s;
      const my = (cy + ty) * 0.5 + (rng() - 0.5) * 7 * s;

      // Dark crack + tiny bright chip lip beside it
      for (const [ctx, col, w] of [
        [aCtx, `rgba(${crevRgb}, ${crackAlpha.toFixed(2)})`, Math.max(1.2, 1.8 * s)],
        [cCtx, `rgba(25,25,25, ${crackAlpha.toFixed(2)})`, Math.max(1.2, 1.8 * s)],
        [kCtx, `rgba(20,20,20, ${(crackAlpha * 0.9).toFixed(2)})`, Math.max(1.4, 2.4 * s)],
      ]) {
        ctx.strokeStyle = col; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(mx, my); ctx.lineTo(tx, ty); ctx.stroke();
      }
      strokePair(aCtx, cx + 1.5 * s, cy + 1.0 * s, mx + 1.2 * s, my + 0.8 * s, `rgba(${edgeRgb}, ${(crackAlpha * 0.35).toFixed(2)})`, 1.0 * s);
    }

    // 2B. True geometric convex ridges & concave crevice AO strokes
    for (const entries of edgeMap.values()) {
      if (entries.length !== 2) continue;
      const e0 = entries[0], e1 = entries[1];
      const n0 = faceNormals[e0.t], n1 = faceNormals[e1.t];
      const angleDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(n0.dot(n1), -1, 1)));
      if (angleDeg < 14) continue;
      const strength = THREE.MathUtils.clamp((angleDeg - 14) / 56, 0, 1) * curvatureAmount;
      const isConvex = n0.dot(new THREE.Vector3().subVectors(e1.oppPos, faceCenters[e0.t])) < 0;

      for (const ent of [e0, e1]) {
        const xa = uvAttr.getX(ent.ia) * size, ya = (1 - uvAttr.getY(ent.ia)) * size;
        const xb = uvAttr.getX(ent.ib) * size, yb = (1 - uvAttr.getY(ent.ib)) * size;
        if (isConvex) {
          strokePair(aCtx, xa, ya, xb, yb, `rgba(${edgeRgb}, ${(strength * 0.32).toFixed(2)})`, 5.4 * s);
          strokePair(aCtx, xa, ya, xb, yb, `rgba(${edgeRgb}, ${(Math.min(1, strength * 0.90)).toFixed(2)})`, 1.9 * s);
          strokePair(cCtx, xa, ya, xb, yb, `rgba(255,255,255, ${(strength * 0.90).toFixed(2)})`, 2.6 * s);
          strokePair(kCtx, xa, ya, xb, yb, `rgba(220,220,220, ${(strength * 0.55).toFixed(2)})`, 2.6 * s);
        } else {
          strokePair(aCtx, xa, ya, xb, yb, `rgba(${crevRgb}, ${(Math.min(0.92, strength * 0.70)).toFixed(2)})`, 5.0 * s);
          strokePair(aCtx, xa, ya, xb, yb, `rgba(${crevRgb}, ${(Math.min(0.98, strength * 0.92)).toFixed(2)})`, 2.0 * s);
          strokePair(cCtx, xa, ya, xb, yb, `rgba(18,18,18, ${(strength * 0.95).toFixed(2)})`, 3.0 * s);
          strokePair(kCtx, xa, ya, xb, yb, `rgba(16,16,16, ${(strength * 0.75).toFixed(2)})`, 3.2 * s);
        }
      }
    }
  }

  // Merge painted cracks & curvature ridge relief into heightBuf + roughBuf for crisp Normal & Roughness maps!
  const kData = kCtx.getImageData(0, 0, size, size).data;
  const roughCanvas = makeCanvas();
  const rCtx = roughCanvas.getContext('2d');
  const rImg = rCtx.createImageData(size, size);

  for (let i = 0; i < pxCount; i++) {
    const kShift = (kData[i * 4] / 255 - 0.5) * 0.85;
    heightBuf[i] = Math.min(1, Math.max(0, heightBuf[i] + kShift * 0.55));
    // Worn bright convex ridges get slightly shinier satin feel; dark crevices become deeply matte!
    const ro = Math.min(0.98, Math.max(0.24, roughBuf[i] - kShift * 0.34));
    const rv = Math.round(ro * 255);
    const o = i * 4;
    rImg.data[o] = rv; rImg.data[o + 1] = rv; rImg.data[o + 2] = rv; rImg.data[o + 3] = 255;
  }
  rCtx.putImageData(rImg, 0, 0);

  // Pass 3: Derive crisp Sobel tangent-space Normal Map directly from heightBuf!
  const normalCanvas = makeCanvas();
  const nCtx = normalCanvas.getContext('2d');
  const nImg = nCtx.createImageData(size, size);
  const bumpStrength = (1.6 + texStrength * 2.8) * (size / 512);

  for (let y = 0; y < size; y++) {
    const ym = Math.max(0, y - 1) * size;
    const yc = y * size;
    const yp = Math.min(size - 1, y + 1) * size;
    for (let x = 0; x < size; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(size - 1, x + 1);
      const tl = heightBuf[ym + xm], tc = heightBuf[ym + x], tr = heightBuf[ym + xp];
      const ml = heightBuf[yc + xm],                          mr = heightBuf[yc + xp];
      const bl = heightBuf[yp + xm], bc = heightBuf[yp + x], br = heightBuf[yp + xp];

      const dX = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * bumpStrength;
      const dY = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * bumpStrength;
      let nx = -dX;
      let ny = dY; // OpenGL tangent-space +Y up
      if (normalInvert) { nx = -nx; ny = -ny; }
      if (normalFlipY) { ny = -ny; }
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const o = (yc + x) * 4;
      nImg.data[o] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      nImg.data[o + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      nImg.data[o + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      nImg.data[o + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = 4;
  albedoTex.needsUpdate = true;

  const normalTex = new THREE.CanvasTexture(normalCanvas);
  normalTex.colorSpace = THREE.NoColorSpace;
  normalTex.anisotropy = 4;
  normalTex.needsUpdate = true;

  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.colorSpace = THREE.NoColorSpace;
  roughTex.anisotropy = 4;
  roughTex.needsUpdate = true;

  return {
    albedoTex,
    normalTex,
    roughTex,
    canvases: {
      albedo: albedoCanvas,
      normal: normalCanvas,
      roughness: roughCanvas,
      curvature: curvCanvas,
    },
  };
}

let _cachedCheckerTex = null;
export function getUVCheckerTexture() {
  if (_cachedCheckerTex) return _cachedCheckerTex;
  if (typeof document === 'undefined') return null;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const cells = 8, cell = size / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const even = (x + y) % 2 === 0;
      ctx.fillStyle = even ? '#d8e4f2' : '#2a3a58';
      ctx.fillRect(x * cell, y * cell, cell, cell);
      ctx.fillStyle = even ? '#2a3a58' : '#7dd3fc';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${String.fromCharCode(65 + x)}${cells - y}`, x * cell + cell / 2, y * cell + cell / 2);
    }
  }
  ctx.strokeStyle = '#38d9ff';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  _cachedCheckerTex = tex;
  return tex;
}

// =========================================================================
// SCULPTED PRIMITIVES — Beveled Prisms, Stacked Slabs, Wedges, Keyhole Arch
// =========================================================================

/**
 * Create a clean non-indexed angular rock prism (basalt column / spire / block) with chamfered top
 * bevel and crisp polygonal facets — ZERO blobby spheres!
 */
function makeBeveledPrism({
  sides = 6,
  radiusBottom = 0.55,
  radiusTop = 0.38,
  height = 1.6,
  bevelHeight = 0.24,
  bevelInset = 0.62,
  seed = 1,
  roughness = 0.55,
  scaleX = 1.0,
  scaleZ = 1.0,
  leanX = 0,
  leanZ = 0,
  twistY = 0,
  topTiltX = 0,
  topTiltZ = 0,
  pos = [0, 0, 0],
  rot = [0, 0, 0],
  flatBottom = true,
  ridgePinch = 0.0,
} = {}) {
  const rng = createRng(seed);
  // Build custom 4-ring angular prism: bottom -> mid-lower -> shoulder -> chamfered crown
  const rAngles = [];
  for (let i = 0; i < sides; i++) {
    rAngles.push((i / sides) * Math.PI * 2 + (rng() - 0.5) * (Math.PI * 0.42 / sides) * (0.5 + roughness * 0.8));
  }
  const rJitter = rAngles.map(() => 0.82 + rng() * 0.36 * (0.55 + roughness * 0.65));

  const yLevels = [0, height * 0.42, height - bevelHeight, height];
  const rMult = [1.0, THREE.MathUtils.lerp(1.0, radiusTop / radiusBottom, 0.42), radiusTop / radiusBottom, (radiusTop / radiusBottom) * bevelInset];

  const rings = yLevels.map((yl, li) => {
    const hNorm = yl / Math.max(height, 0.001);
    const twist = hNorm * twistY;
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const ang = rAngles[i] + twist;
      let rad = radiusBottom * rMult[li] * rJitter[i];
      if (ridgePinch > 0 && li >= 1) rad *= 1 + Math.cos(ang * 2) * ridgePinch;
      let x = Math.cos(ang) * rad * scaleX + hNorm * leanX;
      let z = Math.sin(ang) * rad * scaleZ + hNorm * leanZ;
      let y = yl;
      if (li === 3) {
        y += x * topTiltX + z * topTiltZ;
      } else if (li === 2) {
        y += (x * topTiltX + z * topTiltZ) * 0.55;
      }
      // Subtle planar facet push on mid ring
      if (li === 1) {
        const n = fbm3(x * 1.4, y * 1.1, z * 1.4, seed + 17, 2) * 0.14 * roughness;
        x *= 1 + n; z *= 1 + n;
      }
      pts.push(new THREE.Vector3(x, y, z));
    }
    return pts;
  });

  // Compute crown & base center vertices
  const topCenter = new THREE.Vector3();
  rings[3].forEach((p) => topCenter.add(p));
  topCenter.multiplyScalar(1 / sides);
  topCenter.y += (height * 0.025) * (0.4 + roughness * 0.8);

  const botCenter = new THREE.Vector3(0, flatBottom ? 0 : -0.04, 0);

  const verts = [];
  const pushTri = (p0, p1, p2) => {
    verts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
  };

  // Side quads (CCW outward)
  for (let li = 0; li < rings.length - 1; li++) {
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      const a = rings[li][i];
      const b = rings[li][next];
      const c = rings[li + 1][next];
      const d = rings[li + 1][i];
      pushTri(a, c, b);
      pushTri(a, d, c);
    }
  }
  // Top cap
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    pushTri(rings[3][i], topCenter, rings[3][next]);
  }
  // Bottom cap
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    pushTri(rings[0][i], rings[0][next], botCenter);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));

  const mat4 = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')),
    new THREE.Vector3(1, 1, 1)
  );
  geo.applyMatrix4(mat4);
  return geo;
}

/**
 * Create a clean chamfered rock slab (wide horizontal plate with beveled lip & tapered skirt).
 */
function makeBeveledSlab({
  sides = 7,
  rx = 1.1,
  rz = 0.85,
  height = 0.34,
  bevel = 0.08,
  seed = 1,
  roughness = 0.5,
  pos = [0, 0, 0],
  rot = [0, 0, 0],
} = {}) {
  return makeBeveledPrism({
    sides,
    radiusBottom: 1.0,
    radiusTop: 0.96,
    height,
    bevelHeight: Math.min(height * 0.38, bevel),
    bevelInset: 0.82,
    seed,
    roughness,
    scaleX: rx,
    scaleZ: rz,
    pos,
    rot,
  });
}

/**
 * Merge multiple non-indexed rock BufferGeometries into ONE single clean rock mesh!
 */
function mergeRockGeos(geos) {
  let totalVerts = 0;
  for (const g of geos) totalVerts += g.attributes.position.count;
  const posArr = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of geos) {
    const p = g.attributes.position.array;
    posArr.set(p, offset);
    offset += p.length;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.computeBoundingBox();
  if (Number.isFinite(merged.boundingBox.min.y)) {
    merged.translate(0, -merged.boundingBox.min.y, 0);
  }
  merged.computeBoundingBox();
  return merged;
}

// =========================================================================
// 9 ART-DIRECTED STYLIZED ROCK & CLIFF ARCHETYPES (matching reference packs!)
// =========================================================================

/**
 * 01 · Stylized Boulder — blocky beveled hero rock surrounded by interlocking chunks (Image 2 top-2!)
 */
function buildBoulderGeos(params) {
  const rng = createRng(params.seed);
  const sides = params.detail === 0 ? 5 : params.detail === 1 ? 6 : 7;
  const geos = [
    // Bold angular hero prism
    makeBeveledPrism({
      sides, radiusBottom: 0.92, radiusTop: 0.72, height: 1.48, bevelHeight: 0.34, bevelInset: 0.62,
      seed: params.seed, roughness: params.roughness, scaleX: 1.15, scaleZ: 0.92,
      leanX: -0.08, topTiltX: 0.14, topTiltZ: -0.10, pos: [-0.08, 0, -0.08],
    }),
    // Interlocking shoulder block (right)
    makeBeveledPrism({
      sides: 5, radiusBottom: 0.62, radiusTop: 0.48, height: 0.92, bevelHeight: 0.20, bevelInset: 0.68,
      seed: params.seed + 19, roughness: params.roughness, scaleX: 1.05, scaleZ: 0.90,
      topTiltX: -0.18, pos: [0.68, 0, 0.12], rot: [0.06, 0.6, -0.12],
    }),
    // Front low chunky block
    makeBeveledPrism({
      sides: 5, radiusBottom: 0.46, radiusTop: 0.38, height: 0.56, bevelHeight: 0.14, bevelInset: 0.72,
      seed: params.seed + 37, roughness: params.roughness, scaleX: 1.15, scaleZ: 0.88,
      pos: [0.22, 0, 0.68], rot: [0.05, -0.35, 0.04],
    }),
    // Left buttress wedge
    makeBeveledPrism({
      sides: 5, radiusBottom: 0.48, radiusTop: 0.32, height: 0.74, bevelHeight: 0.18, bevelInset: 0.62,
      seed: params.seed + 53, roughness: params.roughness, scaleX: 0.95, scaleZ: 1.05,
      pos: [-0.72, 0, 0.24], rot: [-0.08, 0.9, 0.20],
    }),
    // Small base scree wedges tucked snugly at the foot
    makeBeveledSlab({ sides: 5, rx: 0.34, rz: 0.28, height: 0.28, seed: params.seed + 71, pos: [-0.52, 0, 0.66], rot: [0, 0.8, 0] }),
    makeBeveledSlab({ sides: 5, rx: 0.28, rz: 0.24, height: 0.24, seed: params.seed + 89, pos: [0.88, 0, -0.28 + rng() * 0.2], rot: [0, -0.5, 0] }),
  ];
  return geos;
}

/**
 * 02 · Stacked Stepping Slabs — 3-tier smooth beveled stone plates (Image 1 bottom-left & Image 2 mid-right!)
 */
function buildFlatRockGeos(params) {
  const s = params.detail === 0 ? 6 : params.detail === 1 ? 7 : 8;
  return [
    makeBeveledSlab({ sides: s + 1, rx: 1.48, rz: 1.08, height: 0.30, bevel: 0.09, seed: params.seed, roughness: params.roughness * 0.85, pos: [0.0, 0, 0.0], rot: [0, 0.12, 0] }),
    makeBeveledSlab({ sides: s, rx: 1.04, rz: 0.82, height: 0.30, bevel: 0.09, seed: params.seed + 23, roughness: params.roughness * 0.85, pos: [-0.14, 0.25, -0.06], rot: [0.02, 0.55, -0.02] }),
    makeBeveledSlab({ sides: s - 1, rx: 0.66, rz: 0.54, height: 0.26, bevel: 0.08, seed: params.seed + 47, roughness: params.roughness * 0.85, pos: [-0.22, 0.50, -0.08], rot: [-0.02, -0.35, 0.03] }),
    makeBeveledSlab({ sides: 5, rx: 0.56, rz: 0.42, height: 0.20, bevel: 0.06, seed: params.seed + 67, roughness: params.roughness, pos: [0.96, 0, 0.48], rot: [0, -0.45, 0] }),
  ];
}

/**
 * 03 · Basalt Spire Cluster — dramatic cluster of vertical beveled columns (Image 2 top-row #3 & #4!)
 */
function buildSharpCragGeos(params) {
  const rng = createRng(params.seed);
  const cols = [
    // Tall hero spire
    { s: 6, rb: 0.62, rt: 0.42, h: 2.55, bv: 0.58, bi: 0.48, pos: [0.0, 0, -0.10], leanX: 0.06, ttx: 0.16, ttz: -0.08 },
    // Left stepped pillar
    { s: 5, rb: 0.50, rt: 0.34, h: 1.92, bv: 0.42, bi: 0.52, pos: [-0.62, 0, 0.08], leanX: -0.06, ttx: -0.22, ttz: 0.06 },
    // Right bold twin pillar
    { s: 6, rb: 0.54, rt: 0.36, h: 2.10, bv: 0.46, bi: 0.52, pos: [0.64, 0, 0.10], leanX: 0.08, ttx: 0.20, ttz: -0.05 },
    // Far left secondary tooth
    { s: 5, rb: 0.38, rt: 0.22, h: 1.24, bv: 0.32, bi: 0.46, pos: [-1.05, 0, 0.26], leanX: -0.12, ttx: -0.18, ttz: 0.10 },
    // Far right buttress
    { s: 5, rb: 0.40, rt: 0.26, h: 1.38, bv: 0.30, bi: 0.55, pos: [1.08, 0, -0.08], leanX: 0.10, ttx: 0.14, ttz: 0.0 },
    // Foreground angular base wedges
    { s: 5, rb: 0.36, rt: 0.20, h: 0.68, bv: 0.18, bi: 0.45, pos: [-0.28, 0, 0.58], leanX: -0.04, ttx: 0.2, ttz: 0.22 },
    { s: 5, rb: 0.32, rt: 0.18, h: 0.54, bv: 0.16, bi: 0.45, pos: [0.42, 0, 0.62], leanX: 0.06, ttx: -0.15, ttz: 0.18 },
  ];
  return cols.map((c, idx) =>
    makeBeveledPrism({
      sides: params.detail === 0 ? 5 : c.s,
      radiusBottom: c.rb,
      radiusTop: c.rt,
      height: c.h * (0.94 + rng() * 0.12),
      bevelHeight: c.bv,
      bevelInset: c.bi,
      seed: params.seed + idx * 29,
      roughness: params.roughness,
      scaleZ: 0.82,
      leanX: c.leanX,
      topTiltX: c.ttx,
      topTiltZ: c.ttz,
      pos: c.pos,
      rot: [0, (rng() - 0.5) * 0.28, 0],
    })
  );
}

/**
 * 04 · Layered Wedge Cliff — dramatic leaning cliff ramp & vertical buttress ribs (Image 1 middle-left + Image 2 top-1!)
 */
function buildCliffWallGeos(params) {
  return [
    // Sweeping dramatic leaning main slab wedge
    makeBeveledPrism({
      sides: 6, radiusBottom: 1.05, radiusTop: 0.72, height: 2.35, bevelHeight: 0.44, bevelInset: 0.56,
      seed: params.seed, roughness: params.roughness, scaleX: 1.48, scaleZ: 0.78,
      leanX: 0.35, topTiltX: 0.22, pos: [-0.25, 0, -0.10], rot: [0.04, 0.12, -0.14],
    }),
    // Layered angled rib tucked tightly in front-left
    makeBeveledPrism({
      sides: 5, radiusBottom: 0.82, radiusTop: 0.54, height: 1.68, bevelHeight: 0.32, bevelInset: 0.58,
      seed: params.seed + 23, roughness: params.roughness, scaleX: 1.12, scaleZ: 0.72,
      leanX: 0.22, topTiltX: 0.28, pos: [-0.95, 0, 0.28], rot: [0.06, -0.15, -0.18],
    }),
    // Vertical cliff shoulder pillar on right
    makeBeveledPrism({
      sides: 6, radiusBottom: 0.76, radiusTop: 0.52, height: 1.85, bevelHeight: 0.34, bevelInset: 0.62,
      seed: params.seed + 41, roughness: params.roughness, scaleX: 0.96, scaleZ: 0.88,
      topTiltX: -0.16, pos: [1.05, 0, 0.16], rot: [0, 0.45, 0.06],
    }),
    // Stacked horizontal ledge slab anchoring right side
    makeBeveledSlab({
      sides: 6, rx: 0.92, rz: 0.62, height: 0.48, bevel: 0.12, seed: params.seed + 61,
      pos: [0.22, 0.0, 0.64], rot: [0.04, 0.22, -0.05],
    }),
    makeBeveledSlab({
      sides: 5, rx: 0.54, rz: 0.40, height: 0.34, bevel: 0.10, seed: params.seed + 83,
      pos: [-0.62, 0.0, 0.78], rot: [0, -0.3, 0.04],
    }),
    makeBeveledSlab({
      sides: 5, rx: 0.42, rz: 0.32, height: 0.26, bevel: 0.08, seed: params.seed + 97,
      pos: [1.55, 0.0, 0.58], rot: [0, 0.5, 0],
    }),
  ];
}

/**
 * 05 · Monolith Arch Spire — monumental vertical fluted spire WITH carved keyhole arch hole (Image 1 RIGHT hero!)
 */
function buildRockArchGeos(params) {
  const rng = createRng(params.seed);

  // Outer silhouette: bold flared vertical monolith tapering gently up toward crown
  const shape = new THREE.Shape();
  shape.moveTo(-1.38, 0);
  shape.lineTo(-1.18, 0.95);
  shape.lineTo(-0.88, 1.95);
  shape.lineTo(-0.56, 2.75);
  shape.lineTo(0.02, 2.98);
  shape.lineTo(0.62, 2.72);
  shape.lineTo(0.96, 1.88);
  shape.lineTo(1.24, 0.85);
  shape.lineTo(1.42, 0);
  shape.closePath();

  // Carved oval / keyhole arch hole in the upper center
  const hole = new THREE.Path();
  hole.moveTo(-0.32, 1.56);
  hole.lineTo(-0.42, 1.96);
  hole.lineTo(-0.28, 2.38);
  hole.lineTo(0.02, 2.52);
  hole.lineTo(0.32, 2.36);
  hole.lineTo(0.44, 1.94);
  hole.lineTo(0.34, 1.54);
  hole.lineTo(0.0, 1.46);
  hole.closePath();
  shape.holes.push(hole);

  const depth = 0.72;
  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.10,
    bevelSegments: params.detail === 0 ? 1 : 2,
    curveSegments: 6,
  });
  extrude.translate(0, 0, -depth * 0.5);

  // Sculpt clean flared vertical silhouette (keep front/back faces planar so ExtrudeGeometry
  // never folds along long hole-to-corner diagonal triangles; vertical ribs carry the fluting!)
  const pAttr = extrude.attributes.position;
  for (let i = 0; i < pAttr.count; i++) {
    let x = pAttr.getX(i);
    let y = pAttr.getY(i);
    let z = pAttr.getZ(i);
    const hNorm = THREE.MathUtils.clamp(y / 3.0, 0, 1);
    const flare = 1 + (1 - hNorm) * 0.28;
    z *= flare;
    const wobble = fbm3(x * 0.9, y * 0.8, 0.5, params.seed, 2) * 0.04 * params.roughness;
    x += wobble;
    if (y < 0.08) y = 0;
    pAttr.setXYZ(i, x, y, z);
  }
  const coreGeo = extrude.index ? extrude.toNonIndexed() : extrude;
  if (coreGeo !== extrude) extrude.dispose();

  // Add bold vertical buttress ribs hugging front & sides (exact Image 1 silhouette!)
  const ribs = [
    coreGeo,
    makeBeveledPrism({
      sides: 5, radiusBottom: 0.48, radiusTop: 0.28, height: 1.54, bevelHeight: 0.28, bevelInset: 0.58,
      seed: params.seed + 19, roughness: params.roughness, scaleX: 1.0, scaleZ: 0.72,
      leanX: -0.04, leanZ: -0.12, pos: [-0.88, 0, 0.48],
    }),
    makeBeveledPrism({
      sides: 5, radiusBottom: 0.54, radiusTop: 0.32, height: 1.32, bevelHeight: 0.24, bevelInset: 0.62,
      seed: params.seed + 37, roughness: params.roughness, scaleX: 1.12, scaleZ: 0.72,
      leanX: 0.04, leanZ: -0.10, pos: [0.64, 0, 0.50],
    }),
    makeBeveledPrism({
      sides: 5, radiusBottom: 0.38, radiusTop: 0.22, height: 0.92, bevelHeight: 0.20, bevelInset: 0.58,
      seed: params.seed + 53, roughness: params.roughness, scaleX: 0.92, scaleZ: 0.70,
      pos: [1.18, 0, -0.08], rot: [0, 0.3, 0.14],
    }),
    makeBeveledPrism({
      sides: 5, radiusBottom: 0.42, radiusTop: 0.24, height: 1.16, bevelHeight: 0.24, bevelInset: 0.58,
      seed: params.seed + 71, roughness: params.roughness, scaleX: 0.92, scaleZ: 0.70,
      pos: [-1.18, 0, -0.12], rot: [0, -0.25 + rng() * 0.2, -0.14],
    }),
  ];
  return ribs;
}

/**
 * 06 · Slab & Wedge Cluster — tight pile of beveled plates & chunky stones (Image 2 mid-left!)
 */
function buildRockClusterGeos(params) {
  const rng = createRng(params.seed);
  const items = [
    { rx: 0.86, rz: 0.66, h: 0.46, pos: [0.0, 0, -0.10], rot: [0.06, 0.2, -0.04], s: 6 },
    { rx: 0.62, rz: 0.52, h: 0.38, pos: [0.78, 0, 0.22], rot: [-0.04, 0.75, 0.06], s: 5 },
    { rx: 0.56, rz: 0.48, h: 0.34, pos: [-0.74, 0, 0.18], rot: [0.04, -0.45, -0.06], s: 6 },
    { rx: 0.46, rz: 0.38, h: 0.28, pos: [-0.18, 0, 0.62], rot: [0, 0.5, 0], s: 5 },
    { rx: 0.36, rz: 0.30, h: 0.24, pos: [0.46, 0, 0.68], rot: [0, -0.8, 0], s: 5 },
    { rx: 0.52, rz: 0.42, h: 0.56, pos: [-0.28, 0, -0.58], rot: [-0.08, 0.3, 0.05], s: 5 },
    { rx: 0.44, rz: 0.36, h: 0.42, pos: [0.54, 0, -0.54], rot: [0.05, -0.25, -0.04], s: 5 },
  ];
  return items.map((it, idx) =>
    makeBeveledSlab({
      sides: it.s, rx: it.rx, rz: it.rz, height: it.h * (0.9 + rng() * 0.2), bevel: 0.10,
      seed: params.seed + idx * 31, roughness: params.roughness, pos: it.pos, rot: it.rot,
    })
  );
}

/**
 * 07 · Arcane Pillar Monolith — hexagonal carved obelisk flanked by angled shards + glowing rune bands
 */
function buildArcaneMonolithRockGeos(params) {
  const rng = createRng(params.seed);
  const geos = [
    // Sharp beveled hexagonal obelisk
    makeBeveledPrism({
      sides: 6, radiusBottom: 0.58, radiusTop: 0.38, height: 2.75, bevelHeight: 0.55, bevelInset: 0.50,
      seed: params.seed, roughness: params.roughness * 0.65, scaleX: 1.0, scaleZ: 0.72,
      leanX: 0.04, pos: [0, 0, 0],
    }),
    // Flanking angular rune shards
    makeBeveledPrism({
      sides: 5, radiusBottom: 0.34, radiusTop: 0.20, height: 1.15, bevelHeight: 0.28, bevelInset: 0.48,
      seed: params.seed + 29, roughness: params.roughness, pos: [-0.62, 0, 0.18], rot: [0.06, 0.4, 0.16],
    }),
    makeBeveledPrism({
      sides: 5, radiusBottom: 0.30, radiusTop: 0.18, height: 0.92, bevelHeight: 0.24, bevelInset: 0.50,
      seed: params.seed + 47, roughness: params.roughness, pos: [0.64, 0, -0.10], rot: [-0.05, -0.5, -0.18],
    }),
  ];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.45 + rng() * 0.25;
    geos.push(makeBeveledSlab({
      sides: 5, rx: 0.32 + rng() * 0.08, rz: 0.26, height: 0.24, bevel: 0.08,
      seed: params.seed + 91 + i * 19, pos: [Math.cos(a) * 0.76, 0, Math.sin(a) * 0.62], rot: [0, a, 0],
    }));
  }
  return geos;
}

/**
 * 08 · Tiered Mesa Plateau — stacked angular rock blocks (Image 1 top-left & Image 2 bottom-right!)
 */
function buildCliffPlateauGeos(params) {
  return [
    // Massive bottom stepped base slab
    makeBeveledSlab({ sides: 6, rx: 1.92, rz: 1.32, height: 0.68, bevel: 0.14, seed: params.seed, roughness: params.roughness, pos: [0.0, 0, 0.0], rot: [0, 0.08, 0] }),
    // Heavy upper mesa slab (offset cleanly for stepped overhang silhouette!)
    makeBeveledSlab({ sides: 6, rx: 1.38, rz: 1.02, height: 0.62, bevel: 0.14, seed: params.seed + 29, roughness: params.roughness, pos: [-0.36, 0.56, -0.12], rot: [0, 0.22, 0] }),
    // Cap ledge stone on upper left
    makeBeveledSlab({ sides: 5, rx: 0.88, rz: 0.62, height: 0.34, bevel: 0.09, seed: params.seed + 53, roughness: params.roughness, pos: [-0.52, 1.08, -0.16], rot: [0, -0.18, 0] }),
    // Chunky corner block anchored on front right
    makeBeveledPrism({
      sides: 5, radiusBottom: 0.62, radiusTop: 0.56, height: 0.88, bevelHeight: 0.18, bevelInset: 0.78,
      seed: params.seed + 79, roughness: params.roughness, scaleX: 1.18, scaleZ: 0.92,
      pos: [1.08, 0, 0.42], rot: [0, -0.25, 0],
    }),
  ];
}

// =========================================================================
// ASSEMBLY, SMART UV, CURVATURE TEXTURE BAKE & DISPOSAL
// =========================================================================

function buildRockMeshFromGeos(name, geos, params, biome, uvTexSize = 512) {
  const geo = mergeRockGeos(geos);
  applyShadingNormals(geo, params.smoothMode, params.smoothAngle);
  applyVertexColors(geo, { biome, seed: params.seed, capAmount: params.capAmount, smoothMode: params.smoothMode });
  const uvInfo = applySmartUVUnwrap(geo, params.uvAngle, params.uvMargin, uvTexSize);

  let mapTex = null;
  let normalTex = null;
  let roughTex = null;
  let pbrMaps = null;
  let useVertexColors = true;

  if (params.uvChecker) {
    mapTex = getUVCheckerTexture();
    useVertexColors = false;
  } else if (params.curvature > 0.02 || params.texStrength > 0.02) {
    pbrMaps = bakeStylizedPBRMaps(geo, biome, {
      curvatureAmount: params.curvature,
      texStrength: params.texStrength,
      normalInvert: params.normalInvert,
      normalFlipY: params.normalFlipY,
      useArcaneTex: params.useArcaneTex,
      arcaneScale: params.arcaneScale,
      seed: params.seed,
      size: uvTexSize,
    });
    if (pbrMaps) {
      mapTex = pbrMaps.albedoTex;
      normalTex = pbrMaps.normalTex;
      roughTex = pbrMaps.roughTex;
      useVertexColors = false; // PBR Albedo texture already carries smooth gradients + painted stone + curvature!
    }
  }

  const matOpts = {
    vertexColors: useVertexColors,
    map: mapTex,
    normalMap: normalTex,
    roughnessMap: roughTex,
    roughness: roughTex ? 1.0 : (params.uvChecker ? 0.65 : biome.roughness),
    metalness: params.uvChecker ? 0.0 : biome.metalness,
    flatShading: params.smoothMode === 'flat',
  };
  if (normalTex) matOpts.normalScale = new THREE.Vector2(params.normalIntensity, params.normalIntensity);
  const mat = new THREE.MeshStandardMaterial(matOpts);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, geo, uvInfo, pbrMaps };
}

function buildSingleAsset(specKey, params, biome, uvTexSize = 512) {
  const g = new THREE.Group();
  let rockGeos;
  let name = specKey;
  switch (specKey) {
    case 'boulder': name = 'Asset_01_Boulder'; rockGeos = buildBoulderGeos(params); break;
    case 'flatRock': name = 'Asset_02_FlatRock'; rockGeos = buildFlatRockGeos(params); break;
    case 'sharpCrag': name = 'Asset_03_SharpCrag'; rockGeos = buildSharpCragGeos(params); break;
    case 'cliffWall': name = 'Asset_04_CliffWall'; rockGeos = buildCliffWallGeos(params); break;
    case 'rockArch': name = 'Asset_05_RockArch'; rockGeos = buildRockArchGeos(params); break;
    case 'cluster': name = 'Asset_06_RockCluster'; rockGeos = buildRockClusterGeos(params); break;
    case 'monolith': name = 'Asset_07_ArcaneMonolith'; rockGeos = buildArcaneMonolithRockGeos(params); break;
    case 'plateau': name = 'Asset_08_CliffPlateau'; rockGeos = buildCliffPlateauGeos(params); break;
    default: name = 'Asset_01_Boulder'; rockGeos = buildBoulderGeos(params); break;
  }
  g.name = name;

  const built = buildRockMeshFromGeos(`${name}_Mesh`, rockGeos, params, biome, uvTexSize);
  g.add(built.mesh);

  // Blender-style red Auto Seam 3D edge overlay matching exact UV island cuts (excluded from GLB export!)
  if (built.geo.userData.seamPositions && built.geo.userData.seamPositions.length > 0) {
    const seamGeo = new THREE.BufferGeometry();
    seamGeo.setAttribute('position', new THREE.BufferAttribute(built.geo.userData.seamPositions, 3));
    const seamMat = new THREE.LineBasicMaterial({
      color: 0xff3b30,
      transparent: true,
      opacity: 0.92,
      depthTest: true,
    });
    const seamLines = new THREE.LineSegments(seamGeo, seamMat);
    seamLines.name = `${name}_AutoSeams`;
    seamLines.userData.isSeamOverlay = true;
    seamLines.visible = !!params.showSeams;
    g.add(seamLines);
  }

  // Add glowing arcane runes + floating crystal for 07 · Arcane Monolith
  if (specKey === 'monolith') {
    const glowMat = new THREE.MeshStandardMaterial({
      color: biome.emissive,
      emissive: biome.emissive,
      emissiveIntensity: 2.1,
      roughness: 0.25,
      metalness: 0.15,
      flatShading: true,
    });
    const posAttr = built.geo.attributes.position;
    [0.82, 1.38, 1.88].forEach((h, i) => {
      let maxR = 0, cnt = 0;
      for (let k = 0; k < posAttr.count; k++) {
        const py = posAttr.getY(k);
        if (Math.abs(py - h) < 0.24 && Math.hypot(posAttr.getX(k), posAttr.getZ(k)) < 0.65) {
          maxR = Math.max(maxR, Math.hypot(posAttr.getX(k), posAttr.getZ(k) / 0.72));
          cnt++;
        }
      }
      const rFit = (cnt > 0 ? Math.min(maxR, 0.58) : THREE.MathUtils.lerp(0.49, 0.33, i / 2)) * 1.03;
      const band = new THREE.Mesh(new THREE.TorusGeometry(rFit, 0.025, 5, 6), glowMat);
      band.name = `Monolith_Rune_${i + 1}`;
      band.rotation.x = Math.PI / 2;
      band.rotation.z = Math.PI / 6;
      band.scale.set(1.0, 0.72, 1.0);
      band.position.set(0.02 * i, h, 0);
      g.add(band);
    });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), glowMat);
    crystal.name = 'Monolith_Crystal';
    crystal.scale.set(0.75, 1.6, 0.75);
    crystal.position.set(0.04, 3.05, 0);
    crystal.userData.floatBaseY = 3.05;
    g.add(crystal);
  }

  return {
    group: g,
    previewGeo: built.geo,
    previewCanvases: built.pbrMaps?.canvases || null,
    uvInfo: built.uvInfo,
  };
}

function groundGroup(group) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (Number.isFinite(box.min.y)) {
    group.position.y -= box.min.y;
    group.updateMatrixWorld(true);
  }
}

export function buildStylizedAsset(assetKey, rawParams = {}) {
  const params = { ...DEFAULT_ASSET_PARAMS, ...rawParams };
  const spec = ASSET_SPECS.find((s) => s.key === assetKey) || ASSET_SPECS[0];
  const biome = ROCK_BIOMES[params.biome] || ROCK_BIOMES.arctic;
  const heroTexSize = Math.max(256, Math.min(2048, Math.round(params.texSize || 512)));
  const kitTexSize = Math.min(heroTexSize, 512);

  let group;
  let previewGeo = null;
  let previewCanvases = null;
  let totalIslands = 0;
  let totalSeams = 0;
  let uvCoverageSum = 0;
  let tdSum = 0;
  let densityVarMax = 0;
  let uvCount = 0;

  if (spec.key === 'kit') {
    group = new THREE.Group();
    group.name = 'Asset_09_ShowcaseKit';
    const layout = [
      { k: 'rockArch', pos: [2.45, 0, -1.55], rot: -0.40, sc: 0.90, off: 37 },
      { k: 'cliffWall', pos: [-0.35, 0, -2.05], rot: 0.14, sc: 0.88, off: 11 },
      { k: 'plateau', pos: [-3.15, 0, -0.55], rot: 0.35, sc: 0.82, off: 23 },
      { k: 'monolith', pos: [0.25, 0, 0.25], rot: 0.18, sc: 0.92, off: 49 },
      { k: 'sharpCrag', pos: [-1.85, 0, 1.35], rot: 0.26, sc: 0.88, off: 61 },
      { k: 'boulder', pos: [1.95, 0, 1.35], rot: -0.35, sc: 0.88, off: 73 },
      { k: 'cluster', pos: [-0.15, 0, 2.25], rot: 0.10, sc: 0.82, off: 85 },
      { k: 'flatRock', pos: [-1.85, 0, 2.85], rot: 0.42, sc: 0.68, off: 97 },
    ];
    for (const e of layout) {
      const built = buildSingleAsset(e.k, { ...params, seed: params.seed + e.off }, biome, kitTexSize);
      groundGroup(built.group);
      built.group.position.set(e.pos[0], 0, e.pos[2]);
      built.group.rotation.y = e.rot;
      built.group.scale.setScalar(e.sc);
      group.add(built.group);
      totalIslands += built.uvInfo.islands;
      totalSeams += built.uvInfo.seams || 0;
      uvCoverageSum += built.uvInfo.coverage;
      tdSum += built.uvInfo.texelDensity || 0;
      if ((built.uvInfo.densityVarPct || 0) > densityVarMax) densityVarMax = built.uvInfo.densityVarPct || 0;
      uvCount++;
      if (e.k === 'rockArch') {
        previewGeo = built.previewGeo;
        previewCanvases = built.previewCanvases;
      }
    }
  } else {
    const built = buildSingleAsset(spec.key, params, biome, heroTexSize);
    group = built.group;
    previewGeo = built.previewGeo;
    previewCanvases = built.previewCanvases;
    totalIslands = built.uvInfo.islands;
    totalSeams = built.uvInfo.seams || 0;
    uvCoverageSum = built.uvInfo.coverage;
    tdSum = built.uvInfo.texelDensity || 0;
    densityVarMax = built.uvInfo.densityVarPct || 0;
    uvCount = 1;
  }

  group.scale.setScalar(params.scale);
  groundGroup(group);

  let tris = 0;
  let verts = 0;
  group.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      const p = obj.geometry.attributes.position;
      verts += p ? p.count : 0;
      tris += obj.geometry.index ? obj.geometry.index.count / 3 : (p ? p.count / 3 : 0);
    }
  });

  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());

  return {
    group,
    spec,
    previewGeo,
    previewCanvases,
    stats: {
      tris: Math.round(tris),
      verts: Math.round(verts),
      size: [size.x, size.y, size.z],
      minY: box.min.y,
      uvIslands: totalIslands,
      uvSeams: totalSeams,
      uvCoverage: uvCount > 0 ? uvCoverageSum / uvCount : 0,
      texelDensity: uvCount > 0 ? tdSum / uvCount : 0,
      densityVarPct: densityVarMax,
      bakedSize: spec.key === 'kit' ? kitTexSize : heroTexSize,
    },
  };
}

/**
 * Cleanly dispose geometries, materials & non-cached baked PBR textures.
 */
export function disposeAssetGroup(group) {
  if (!group) return;
  const mats = new Set();
  const texs = new Set();
  group.traverse((obj) => {
    if (obj.isMesh || obj.isLineSegments) {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        list.forEach((m) => {
          mats.add(m);
          for (const t of [m.map, m.normalMap, m.roughnessMap]) {
            if (t && t !== _cachedCheckerTex) texs.add(t);
          }
        });
      }
    }
  });
  mats.forEach((m) => m.dispose());
  texs.forEach((t) => t.dispose());
}
