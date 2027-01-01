import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { VERSION } from '../src/version';

it('has a line in the changelog for the version it shows', () => {
  const versions = [...readFileSync('CHANGELOG.md', 'utf8').matchAll(/^## (\d+\.\d\d) /gm)].map((m) => m[1]);
  expect(versions[0]).toBe(VERSION);
  expect(versions.map(Number)).toEqual([...versions].map(Number).sort((a, b) => b - a));
});
