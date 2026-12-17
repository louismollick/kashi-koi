// Turns `expo export --platform ios` output into a static expo-updates update: a manifest plus
// flat files that sit side by side in one GitHub release. Called by .github/workflows/sidestore.yml.
//
//   tsx scripts/ota-update.ts <export dir> <runtime version> <base url> <out dir>
//
// Writes <out dir>/<runtime version>.json (the manifest; the app requests it through
// apps/web/api/ios-update.ts) and every file it points at, named as they should be uploaded.
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The part of `expo export`'s metadata.json this reads. */
type ExportMetadata = {
  fileMetadata: { ios: { bundle: string; assets: { path: string; ext: string }[] } };
};

/** One file of an update: where it is in the export, and the release asset name it is served as. */
export type UpdateFile = { path: string; name: string };

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('base64url');
const md5 = (data: Buffer) => createHash('md5').update(data).digest('hex');

/**
 * Builds the manifest (Expo Updates protocol, https://docs.expo.dev/technical-specs/expo-updates-1/)
 * for one export. Files are named by the md5 of their bytes, so an unchanged font keeps its name
 * across updates and a name never points at different bytes. Phones only take an update created
 * after the JS they run, the IPA's included, so `createdAt` is the publish time.
 */
export function buildUpdate({
  exportDir,
  runtimeVersion,
  baseUrl,
  expoClient,
  commit,
  createdAt = new Date().toISOString(),
  id = randomUUID(),
}: {
  exportDir: string;
  runtimeVersion: string;
  baseUrl: string;
  expoClient: unknown;
  /** The commit the update was built from, shown in Settings before restarting into it. */
  commit?: string;
  createdAt?: string;
  id?: string;
}) {
  const metadata: ExportMetadata = JSON.parse(readFileSync(join(exportDir, 'metadata.json'), 'utf8'));
  const { bundle, assets } = metadata.fileMetadata.ios;
  const files: UpdateFile[] = [];
  const describe = (path: string, extension: string, contentType: string, fileExtension: string) => {
    const data = readFileSync(join(exportDir, path));
    const key = md5(data);
    const name = `${key}${extension}`;
    files.push({ path, name });
    return { hash: sha256(data), key, contentType, fileExtension, url: `${baseUrl}/${name}` };
  };
  const manifest = {
    id,
    createdAt,
    runtimeVersion,
    launchAsset: describe(bundle, extname(bundle), 'application/javascript', '.bundle'),
    assets: assets.map((asset) => describe(asset.path, `.${asset.ext}`, 'application/octet-stream', `.${asset.ext}`)),
    metadata: {},
    // Constants.expoConfig reads expoClient while an update is running; Settings reads commit (src/updates.ts).
    extra: { expoClient, commit },
  };
  return { manifest, files };
}

// Run as a script, not imported by the test.
if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  const [exportDir, runtimeVersion, baseUrl, outDir] = process.argv.slice(2);
  if (!exportDir || !runtimeVersion || !baseUrl || !outDir)
    throw new Error('Usage: ota-update.ts <export dir> <runtime version> <base url> <out dir>');
  const expoClient = JSON.parse(
    execFileSync('npx', ['expo', 'config', '--type', 'public', '--json'], { encoding: 'utf8' }),
  );
  // The workflow sets EXPO_PUBLIC_COMMIT_SHA for the export, so the manifest names the same commit as the JS.
  const commit = process.env.EXPO_PUBLIC_COMMIT_SHA;
  const { manifest, files } = buildUpdate({ exportDir, runtimeVersion, baseUrl, expoClient, commit });
  mkdirSync(outDir, { recursive: true });
  for (const file of files) copyFileSync(join(exportDir, file.path), join(outDir, file.name));
  writeFileSync(join(outDir, `${runtimeVersion}.json`), JSON.stringify(manifest));
  console.log(`Update ${manifest.id} for runtime ${runtimeVersion}: ${files.length} files`);
}
