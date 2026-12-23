const CACHE_NAME = 'magic-studio-98-v1.2.0';

const PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css?v=1.2.0',
  './manifest.webmanifest',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon.svg',
  './src/dexoIntro.js?v=1.2.0',
  './src/app.js?v=1.2.0',
  './src/animations.js?v=1.2.0',
  './src/casting.js?v=1.2.0',
  './src/arcaneFX.js?v=1.2.0',
  './src/assets.js?v=1.2.0',
  './src/characterLoader.js?v=1.2.0',
  './src/skeleton.js',
  './vendor/three/build/three.module.js',
  './vendor/three/build/three.core.js',
  './vendor/three/examples/jsm/controls/OrbitControls.js',
  './vendor/three/examples/jsm/loaders/GLTFLoader.js',
  './vendor/three/examples/jsm/exporters/GLTFExporter.js',
  './vendor/three/examples/jsm/utils/BufferGeometryUtils.js',
  './vendor/three/examples/jsm/utils/SkeletonUtils.js',
  './assets/Ch36_Character.glb',
  './assets/textures/arcane_01_moss.jpg',
  './assets/textures/arcane_02_arctic.jpg',
  './assets/textures/arcane_03_sandstone.jpg',
  './assets/textures/arcane_04_volcanic.jpg',
  './assets/textures/arcane_05_arcane.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('magic-studio-98-') && k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isStaticBinary = /\.(glb|jpg|jpeg|png|svg|webp)$/i.test(url.pathname) || url.pathname.includes('/vendor/three/');

  if (isStaticBinary) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-first for navigation, HTML, JS, CSS, and manifest so updates land immediately online.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
