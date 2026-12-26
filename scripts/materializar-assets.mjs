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

async function bundleAssets() {
  const folder = resolve('src/assets/face');
  const origins = ['https://meudocdigital.com', 'https://first-sprout-owner.lovable.app'];
  for (const file of await readdir(folder)) {
    if (!file.endsWith('.asset.json')) continue;
    const asset = JSON.parse(await readFile(join(folder, file), 'utf8'));
    const bytes = await downloadAsset(asset, origins);
    const target = join(resolve('dist'), asset.url.slice(1));
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes);
    console.log(`Empacotado: ${asset.original_filename} (${bytes.length} bytes)`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  bundleAssets().catch(error => { console.error(error.message); process.exitCode = 1; });
}