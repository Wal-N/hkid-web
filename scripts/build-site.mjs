import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { normalizeMeasurementId } from './measurement-id.mjs';
import { publicFiles } from './site-files.mjs';

const root = new URL('../', import.meta.url);
const output = resolve(process.argv[2] || 'dist');
const configuredId = process.env.GA4_MEASUREMENT_ID;
const measurementId = normalizeMeasurementId(configuredId);
if (configuredId?.trim() && !measurementId) {
  const warning = 'Google Analytics is disabled because GA4_MEASUREMENT_ID does not match the linked stream.';
  console.warn(process.env.GITHUB_ACTIONS === 'true' ? '::warning::' + warning : warning);
}

// Version the checker together with its UI and WASM so a new entry page cannot
// start with a core or stylesheet cached from a different release.
const version = createHash('sha256');
for (const file of publicFiles.filter(file => /\.(?:html|css|js|wasm)$/.test(file))) {
  const bytes = await readFile(new URL(file, root));
  version.update(createHash('sha256').update(bytes).digest());
}
const versionQuery = '?v=' + version.digest('hex').slice(0, 16);
const versionedReferences = new Set(['index.html', 'zh-hk/index.html', 'app.js', 'generation-history.js']);

for (const file of publicFiles) {
  const destination = join(output, file);
  await mkdir(dirname(destination), { recursive: true });
  if (file === 'analytics-config.json') {
    const config = JSON.parse(await readFile(new URL(file, root), 'utf8'));
    await writeFile(destination, JSON.stringify({ ...config, measurementId }, null, 2) + '\n');
  } else if (versionedReferences.has(file)) {
    const source = await readFile(new URL(file, root), 'utf8');
    await writeFile(destination, source.replaceAll('?v=site', versionQuery));
  } else {
    await copyFile(new URL(file, root), destination);
  }
}
