self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open('costelaria-cache').then(function(cache) {
      return cache.addAll([
        '/',
        '/index.html',
        '/admin.html',
        '/cliente.html',
        '/entregas.html',
        '/css/style.css',
        '/js/main.js',
        '/js/admin.js',
        '/js/cliente.js',
        '/js/entregas.js',
        '/js/firebase-init',
        '/assets/logo2.png'
      ]);
    })
  );
});

self.addEventListener('fetch', function(event) {
  event.respondWith(
    caches.match(event.request).then(function(response) {
      return response || fetch(event.request);
    })
  );
});