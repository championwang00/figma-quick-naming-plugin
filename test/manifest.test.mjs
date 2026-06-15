import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('declares Figma no-network access with the required none sentinel', async () => {
  const manifest = JSON.parse(
    await readFile(new URL('../manifest.json', import.meta.url), 'utf8'),
  );

  assert.deepEqual(manifest.networkAccess.allowedDomains, ['none']);
});
