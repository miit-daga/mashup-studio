// Retires the offline cache the site used before /serwist/sw.js. Browsers that still have
// the old worker fetch this file when they check for an update: it takes over at once,
// deletes the old caches and answers no requests, so everything goes to the network until
// the page installs the current worker.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => name.startsWith("mashup-")).map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
