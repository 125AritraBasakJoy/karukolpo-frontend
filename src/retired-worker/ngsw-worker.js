// Replaces the Angular service worker, which this site no longer uses.
//
// Browsers that installed the old worker keep checking this URL for a new version. This one
// removes itself and the old caches. Do not delete the file or rename it: if the URL stops
// answering with a script, those browsers keep the old worker, and its broken images.

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('ngsw:')).map(name => caches.delete(name)));
    await self.registration.unregister();
  })());
});
