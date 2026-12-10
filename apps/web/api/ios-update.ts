// GET /api/ios-update?runtime=<runtime version: native fingerprint + IPA build script, 40 hex>
//
// The over-the-air update manifest for one native build of the iOS app (main's SideStore build
// asks here on launch, see scripts/build-sidestore-ipa.sh). CI publishes the manifest and its
// files to the ios-updates GitHub release (.github/workflows/sidestore.yml). Files are fetched
// from there directly, but expo-updates only accepts a manifest response carrying the
// expo-protocol-version header, which GitHub can't send, so this Vercel Function relays it.

const release = 'https://github.com/louismollick/kashi-koi/releases/download/ios-updates';

export async function GET(request: Request) {
  const runtime = new URL(request.url).searchParams.get('runtime') ?? '';
  if (!/^[0-9a-f]{40}$/.test(runtime)) return new Response('Unknown runtime', { status: 400 });
  const manifest = await fetch(`${release}/${runtime}.json`);
  const headers = { 'expo-protocol-version': '1', 'cache-control': 'no-store' };
  // 204 is the protocol's "no update": nothing is published for this native build anymore.
  if (manifest.status === 404) return new Response(null, { status: 204, headers });
  if (!manifest.ok) return new Response('Release unavailable', { status: 502 });
  return new Response(manifest.body, { headers: { ...headers, 'content-type': 'application/json' } });
}
