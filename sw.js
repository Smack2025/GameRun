const ASSETS = ['./','./index.html','./parkour.js','./manifest.json'];
self.addEventListener('install', e=> e.waitUntil(caches.open('parkourmini-v1').then(c=>c.addAll(ASSETS))));
self.addEventListener('fetch', e=> e.respondWith(caches.match(e.request).then(r=> r || fetch(e.request))));