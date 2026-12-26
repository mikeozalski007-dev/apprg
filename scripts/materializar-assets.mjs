// Copia os modelos locais para o pacote final. Produção/Android não usam a CDN em tempo de execução.
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function downloadAsset(asset, origins, fetcher = fetch) {
  if (!/^\/__l5e\/assets-v1\/[a-f0-9-]+\/[^/]+$/.test(asset.url) || asset.url.includes('..')) {
    throw new Error('Caminho de arquivo inválido');
  }
  for (const origin of origins) {
    try {
      const response = await fetcher(new URL(asset.url, origin), { signal: AbortSignal.timeout(60000) });
      if (!response.ok) continue;
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length !== asset.size) continue;
      return bytes;
    } catch { /* Tenta a próxima origem de compilação; nunca ignora arquivo ausente. */ }
  }
  throw new Error(`Não foi possível empacotar ${asset.original_filename}`);
}

// Fontes que não dependem do DNS de quem compila nem da Lovable:
// os arquivos do motor vêm do próprio pacote instalado pelo npm e o modelo vem do Google.
const LOCAL_DIRS = ['node_modules/@mediapipe/tasks-vision/wasm'];
const PUBLIC_URLS = {
  'face_landmarker.task': 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
};

export async function readLocalAsset(asset, dirs = LOCAL_DIRS) {
  for (const dir of dirs) {
    try {
      const bytes = new Uint8Array(await readFile(join(resolve(dir), asset.original_filename)));
      if (bytes.length === asset.size) return bytes;
    } catch { /* tenta a próxima fonte */ }
  }
  return null;
}

export async function fetchPublicAsset(asset, fetcher = fetch) {
  const url = PUBLIC_URLS[asset.original_filename];
  if (!url) return null;
  try {
    const response = await fetcher(url, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.length === asset.size ? bytes : null;
  } catch { return null; }
}

async function bundleAssets() {
  const folder = resolve('src/assets/face');
  const origins = ['https://meudocdigital.com', 'https://api.meudocdigital.com'];
  for (const file of await readdir(folder)) {
    if (!file.endsWith('.asset.json')) continue;
    const asset = JSON.parse(await readFile(join(folder, file), 'utf8'));
    const bytes = (await readLocalAsset(asset)) ?? (await fetchPublicAsset(asset)) ?? (await downloadAsset(asset, origins));
    const target = join(resolve('dist'), asset.url.slice(1));
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes);
    console.log(`Empacotado: ${asset.original_filename} (${bytes.length} bytes)`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  bundleAssets().catch(error => { console.error(error.message); process.exitCode = 1; });
}