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
import { basename, join, resolve } from 'node:path';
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
 * for one export. Files are content-addressed, so an unchanged font keeps its name across updates.
 */
export function buildUpdate({
  exportDir,
  runtimeVersion,
  baseUrl,
  expoClient,
  id = randomUUID(),
  createdAt = new Date().toISOString(),
}: {
  exportDir: string;
  runtimeVersion: string;
  baseUrl: string;
  expoClient: unknown;
  id?: string;
  createdAt?: string;
}) {
  const metadata: ExportMetadata = JSON.parse(readFileSync(join(exportDir, 'metadata.json'), 'utf8'));
  const { bundle, assets } = metadata.fileMetadata.ios;
  const files: UpdateFile[] = [];
  const describe = (path: string, name: string, contentType: string, fileExtension: string) => {
    const data = readFileSync(join(exportDir, path));
    files.push({ path, name });
    return { hash: sha256(data), key: md5(data), contentType, fileExtension, url: `${baseUrl}/${name}` };
  };
  const manifest = {
    id,
    createdAt,
    runtimeVersion,
    launchAsset: describe(bundle, basename(bundle), 'application/javascript', '.bundle'),
    assets: assets.map((asset) =>
      describe(asset.path, `${basename(asset.path)}.${asset.ext}`, 'application/octet-stream', `.${asset.ext}`),
    ),
    metadata: {},
    // Constants.expoConfig reads this while an update is running.
    extra: { expoClient },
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
  const { manifest, files } = buildUpdate({ exportDir, runtimeVersion, baseUrl, expoClient });
  mkdirSync(outDir, { recursive: true });
  for (const file of files) copyFileSync(join(exportDir, file.path), join(outDir, file.name));
  writeFileSync(join(outDir, `${runtimeVersion}.json`), JSON.stringify(manifest));
  console.log(`Update ${manifest.id} for runtime ${runtimeVersion}: ${files.length} files`);
}
