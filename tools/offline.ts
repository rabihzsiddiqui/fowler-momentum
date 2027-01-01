import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

const WORKER = new URL('../src/offline/worker.js', import.meta.url);

/** What src/offline/worker.js needs to know about a build, followed by the worker itself. */
export function workerFor(page: string, files: string[]): string {
  const id = createHash('sha256').update([page, ...files].join('\n')).digest('hex').slice(0, 12);
  return `const BUILD = ${JSON.stringify({ id, page, files })};\n${readFileSync(WORKER, 'utf8')}`;
}

/** Writes dist/sw.js, which keeps the finished game on the device. */
export function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    // After the page is finished.
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html'];
      if (page?.type !== 'asset') this.error('index.html is missing from the build');
      const files = Object.keys(bundle).filter((file) => file.startsWith('assets/')).sort();
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: workerFor(String(page.source), files) });
    },
  };
}
