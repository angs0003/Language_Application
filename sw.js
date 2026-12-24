/* Offline support. Do not change CACHE by hand: the Deploy workflow (.github/workflows/deploy.yml)
   replaces it with "ls-" plus the commit ID on every release, so phones download the new version.
   The value below is only used when you open the app from your own computer. */
const CACHE = "ls-v13";
const CORE = ["./", "./index.html", "./js/core.js", "./js/exercises.js", "./js/lessons.js", "./js/sections.js", "./js/exercise-types.js", "./js/path.js", "./js/listen.js", "./js/kanji.js", "./js/sync.js", "./js/episodes.js", "./js/today.js", "./js/today-screen.js", "./js/ui.js", "./js/loader.js", "./js/content-rows.js",
  "./config.js", "./manifest.json", "./icon-192.png", "./icon-512.png"];
// Files from other hosts, the same addresses as in index.html. The app cannot start offline without the first one. A failure here does not stop the installation.
const OTHER = ["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.39.3/dist/umd/supabase.js",
  "https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Noto+Sans+JP:wght@400;700&family=Noto+Sans+SC:wght@400;700&display=swap"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE).then(() => Promise.all(OTHER.map(u => c.add(u).catch(() => {})))))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (/supabase\.co$/.test(u.hostname) || /youtube/.test(u.hostname)) return; // database and video: always online
  const cacheable = u.origin === location.origin || /jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com/.test(u.hostname);
  if (!cacheable) return;
  e.respondWith(caches.match(e.request).then(hit => {
    const net = fetch(e.request).then(res => {
      if (res && res.status === 200) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
