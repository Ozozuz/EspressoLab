const CACHE = "espresso-lab-v13.1";
const ASSETS = [
  "./",
  "./index.html",
  "./app.js",
  "./ai.js",
  "./brew.js",
  "./ui.js",
  "./it.js",
  "./store.js",
  "./engine.js",
  "./history.js",
  "./tools.js",
  "./guide.js",
  "./coffee.js",
  "./fonts.css",
  "./fraunces-latin-wght-normal.woff2",
  "./fraunces-latin-wght-italic.woff2",
  "./dm-sans-latin-wght-normal.woff2",
  "./styles.css",
  "./history.css",
  "./tools.css",
  "./coffee.css",
  "./espresso.svg",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
];
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("espresso-lab-") && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (event) => {
  if (
    event.request.method !== "GET" ||
    new URL(event.request.url).origin !== self.location.origin
  )
    return;
  event.respondWith(
    caches.match(event.request).then((hit) => hit || fetch(event.request)),
  );
});
