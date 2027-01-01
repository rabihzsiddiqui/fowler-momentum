// Runs next to the page, in the browser, and keeps the whole game on the device so that it also starts without a
// connection. tools/offline.ts puts BUILD above this at every build: the page itself, the names of all its files, and an
// id that changes with them. The names of the files change with what is in them, so a file that is kept is never old.

const CACHE = `momentum-${BUILD.id}`;
const HOME = new URL('./', self.location.href).href;
const FILES = new Set(BUILD.files.map((file) => HOME + file));
/** How long a slow connection gets to bring the newest page before the kept one opens (ms). */
const PATIENCE = 3000;
/** How many files are fetched at a time. */
const HANDS = 6;

const keep = () => caches.open(CACHE);

/** Everything has to arrive, or the browser drops this version and tries again on the next visit. */
async function stock() {
  const cache = await keep();
  const missing = [...FILES];
  const carry = async () => {
    for (let file = missing.pop(); file; file = missing.pop()) {
      if (await cache.match(file, { ignoreVary: true })) continue;
      // An update only downloads what has changed. The rest is still there from the version before.
      const answer = (await caches.match(file, { ignoreVary: true })) ?? (await fetch(file));
      if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
      await cache.put(file, answer);
    }
  };
  await Promise.all(Array.from({ length: HANDS }, carry));
  await cache.put(HOME, new Response(BUILD.page, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
}

/** The newest page while there is a connection, so an update shows at once. Otherwise the one that fits the kept files. */
async function page(request) {
  const kept = await (await keep()).match(HOME);
  if (!kept) return fetch(request);
  const newest = fetch(request).then(
    // A redirect is for the browser to follow.
    (answer) => (answer.ok || answer.type === 'opaqueredirect' ? answer : kept),
    () => kept,
  );
  return Promise.race([newest, new Promise((done) => setTimeout(done, PATIENCE, kept))]);
}

async function file(request) {
  return (await (await keep()).match(request, { ignoreVary: true })) ?? fetch(request);
}

// A new version waits until every window of the old one is closed, so nobody loses a file in the middle of a run.
self.addEventListener('install', (e) => e.waitUntil(stock()));

self.addEventListener('activate', (e) => {
  const old = async () => (await caches.keys()).filter((name) => name.startsWith('momentum-') && name !== CACHE);
  e.waitUntil(old().then((names) => Promise.all(names.map((name) => caches.delete(name)))));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const { origin, pathname } = new URL(request.url);
  const address = origin + pathname;
  if (request.mode === 'navigate') {
    if (address === HOME || address === `${HOME}index.html`) e.respondWith(page(request));
  } else if (FILES.has(address) && !request.headers.has('range')) e.respondWith(file(request));
});
