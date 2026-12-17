import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildUpdate } from './ota-update';

const bundleMd5 = createHash('md5').update('bundle').digest('hex');

test('an export becomes a manifest pointing at flat, content-addressed release files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ota-update-'));
  mkdirSync(join(dir, '_expo/static/js/ios'), { recursive: true });
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, '_expo/static/js/ios/entry-abc.hbc'), 'bundle');
  writeFileSync(join(dir, 'assets/5d41402abc4b2a76b9719d911017c592'), 'hello');
  writeFileSync(
    join(dir, 'metadata.json'),
    JSON.stringify({
      version: 0,
      bundler: 'metro',
      fileMetadata: {
        ios: {
          bundle: '_expo/static/js/ios/entry-abc.hbc',
          assets: [{ path: 'assets/5d41402abc4b2a76b9719d911017c592', ext: 'png' }],
        },
      },
    }),
  );

  const { manifest, files } = buildUpdate({
    exportDir: dir,
    runtimeVersion: 'abc123',
    baseUrl: 'https://example.com/download/ios-updates',
    expoClient: { scheme: 'kashikoi' },
    commit: 'b487c56abbdd10cb452dad8ecd8c8312a2d4f1cf',
    createdAt: '2026-12-01T00:00:00.000Z',
    id: '00000000-0000-4000-8000-000000000000',
  });

  assert.deepEqual(files, [
    { path: '_expo/static/js/ios/entry-abc.hbc', name: `${bundleMd5}.hbc` },
    { path: 'assets/5d41402abc4b2a76b9719d911017c592', name: '5d41402abc4b2a76b9719d911017c592.png' },
  ]);
  assert.equal(manifest.runtimeVersion, 'abc123');
  assert.deepEqual(manifest.launchAsset, {
    hash: createHash('sha256').update('bundle').digest('base64url'),
    key: bundleMd5,
    contentType: 'application/javascript',
    fileExtension: '.bundle',
    url: `https://example.com/download/ios-updates/${bundleMd5}.hbc`,
  });
  // The md5 key matches the asset's export name, so the app reuses the copy embedded in the IPA.
  assert.equal(manifest.assets[0]?.key, '5d41402abc4b2a76b9719d911017c592');
  assert.equal(
    manifest.assets[0]?.url,
    'https://example.com/download/ios-updates/5d41402abc4b2a76b9719d911017c592.png',
  );
  assert.deepEqual(manifest.extra, {
    expoClient: { scheme: 'kashikoi' },
    commit: 'b487c56abbdd10cb452dad8ecd8c8312a2d4f1cf',
  });
});
