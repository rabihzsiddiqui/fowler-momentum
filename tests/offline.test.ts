import { readFileSync } from 'node:fs';
import { beforeEach, expect, it } from 'vitest';
import { workerFor } from '../tools/offline';

const SITE = 'https://game.test/';

/** A browser as far as the worker can tell: its caches, its connection, and what it says to the worker. */
class Browser {
  readonly stores = new Map<string, Map<string, Response>>();
  readonly online = new Map<string, string>();
  asked: string[] = [];

  /** The worker of a build, installed and in charge. */
  async run(page: string, files: string[]) {
    const heard = new Map<string, (e: object) => void>();
    const find = (store: Map<string, Response>, what: string | { url: string }) => store.get(typeof what === 'string' ? what : what.url)?.clone();
    const caches = {
      open: async (name: string) => {
        const store = this.stores.get(name) ?? new Map<string, Response>();
        this.stores.set(name, store);
        return { match: async (what: string) => find(store, what), put: async (what: string, answer: Response) => void store.set(what, answer) };
      },
      match: async (what: string) => [...this.stores.values()].map((store) => find(store, what)).find(Boolean),
      keys: async () => [...this.stores.keys()],
      delete: async (name: string) => this.stores.delete(name),
    };
    const fetch = async (what: string | { url: string }) => {
      const url = typeof what === 'string' ? what : what.url;
      this.asked.push(url.slice(SITE.length));
      if (!this.online.size) throw new TypeError('no connection');
      const body = this.online.get(url.slice(SITE.length));
      return new Response(body ?? '', { status: body === undefined ? 404 : 200 });
    };
    const self = { location: { href: `${SITE}sw.js` }, addEventListener: (type: string, listen: (e: object) => void) => heard.set(type, listen) };
    new Function('self', 'caches', 'fetch', workerFor(page, files))(self, caches, fetch);
    const tell = async (type: string) => {
      let done: Promise<unknown> = Promise.resolve();
      heard.get(type)!({ waitUntil: (work: Promise<unknown>) => (done = work) });
      await done;
    };
    await tell('install');
    return {
      activate: () => tell('activate'),
      /** What the page gets, or null when the worker stays out of it. */
      open: async (path: string, mode = 'cors'): Promise<string | null> => {
        let answer: Promise<Response> | null = null;
        const request = { url: SITE + path, method: 'GET', mode, headers: new Headers() };
        heard.get('fetch')!({ request, respondWith: (a: Promise<Response>) => (answer = a) });
        return answer && (await (answer as Promise<Response>)).text();
      },
    };
  }
}

let browser: Browser;
const publish = (files: Record<string, string>) => {
  browser.online.clear();
  for (const [name, body] of Object.entries(files)) browser.online.set(name, body);
};
beforeEach(() => {
  browser = new Browser();
  publish({ '': 'page 1', 'assets/a-1.js': 'code 1', 'assets/k.glb': 'kestrel' });
});
const FIRST = ['assets/a-1.js', 'assets/k.glb'];

it('starts without a connection, whatever the address asks for', async () => {
  const worker = await browser.run('page 1', FIRST);
  await worker.activate();
  browser.online.clear();
  expect(await worker.open('?map=citadel', 'navigate')).toBe('page 1');
  expect(await worker.open('assets/k.glb')).toBe('kestrel');
});

it('shows a new version at once, downloads only what changed, and lets go of the old one', async () => {
  const before = await browser.run('page 1', FIRST);
  await before.activate();
  publish({ '': 'page 2', 'assets/a-2.js': 'code 2', 'assets/k.glb': 'kestrel' });
  expect(await before.open('', 'navigate')).toBe('page 2');
  browser.asked = [];
  const after = await browser.run('page 2', ['assets/a-2.js', 'assets/k.glb']);
  expect(browser.asked).toEqual(['assets/a-2.js']);
  // Until it takes over, the old one still has all it needs.
  browser.online.clear();
  expect(await before.open('', 'navigate')).toBe('page 1');
  expect(await before.open('assets/a-1.js')).toBe('code 1');
  await after.activate();
  expect(browser.stores.size).toBe(1);
  expect(await after.open('', 'navigate')).toBe('page 2');
});

it('does not take a build of which a file is missing', async () => {
  await expect(browser.run('page 2', [...FIRST, 'assets/gone.wav'])).rejects.toThrow('gone.wav: 404');
});

it('keeps the game open when the site answers with an error, and leaves everything else alone', async () => {
  const worker = await browser.run('page 1', FIRST);
  await worker.activate();
  publish({ other: '' });
  expect(await worker.open('', 'navigate')).toBe('page 1');
  expect(await worker.open('icon.svg')).toBeNull();
  expect(await worker.open('somewhere', 'navigate')).toBeNull();
});

it('names icons in the manifest that are there, in the size it says', () => {
  const { icons } = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { icons: { src: string; sizes: string }[] };
  for (const { src, sizes } of icons) {
    const png = readFileSync(`public/${src}`);
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
  }
});
