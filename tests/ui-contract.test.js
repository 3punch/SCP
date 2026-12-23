import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, main] = await Promise.all([
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../src/main.js', import.meta.url), 'utf8'),
]);

test('every JavaScript UI selector exists in the page markup', () => {
  const htmlIds = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]));
  const queriedIds = new Set([...main.matchAll(/document\.querySelector\('#([^']+)'\)/g)].map((match) => match[1]));
  const missing = [...queriedIds].filter((id) => !htmlIds.has(id));
  assert.deepEqual(missing, [], `Missing UI ids: ${missing.join(', ')}`);
});

test('map includes markers for every objective pickup and the seven-stage counter', () => {
  for (const id of ['map-card', 'map-fuse-1', 'map-fuse-2', 'map-relay', 'map-beacon', 'map-objective', 'map-threat', 'map-player']) {
    assert.match(html, new RegExp(`id=["']${id}["']`));
  }
  assert.match(html, /id="directive-stage">01 \/ 07/);
});
