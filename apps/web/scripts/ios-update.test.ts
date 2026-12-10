import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { GET } from '../api/ios-update.ts';

const runtime = '3c8a702e10d3f40af06d997a95569a9d0939c25b';
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Answers the release download with `response`, recording the URL asked for. */
function stubRelease(response: Response) {
  const asked: string[] = [];
  globalThis.fetch = async (input) => {
    asked.push(String(input));
    return response;
  };
  return asked;
}

test('relays the release manifest with the header expo-updates requires', async () => {
  const asked = stubRelease(new Response('{"id":"x"}'));
  const response = await GET(new Request(`https://kashi.test/api/ios-update?runtime=${runtime}`));
  assert.deepEqual(asked, [`https://github.com/louismollick/kashi-koi/releases/download/ios-updates/${runtime}.json`]);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('expo-protocol-version'), '1');
  assert.equal(response.headers.get('content-type'), 'application/json');
  assert.equal(await response.text(), '{"id":"x"}');
});

test('a native build with nothing published gets "no update"', async () => {
  stubRelease(new Response('Not Found', { status: 404 }));
  const response = await GET(new Request(`https://kashi.test/api/ios-update?runtime=${runtime}`));
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('expo-protocol-version'), '1');
});

test('only fingerprints reach the release', async () => {
  const asked = stubRelease(new Response('{}'));
  const response = await GET(new Request('https://kashi.test/api/ios-update?runtime=../ios-source/source'));
  assert.equal(response.status, 400);
  assert.deepEqual(asked, []);
});
