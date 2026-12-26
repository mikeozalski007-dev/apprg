// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { downloadAsset } from '../../scripts/materializar-assets.mjs';

const asset = { url: '/__l5e/assets-v1/abc-123/model.task', original_filename: 'model.task', size: 3 };

describe('Arquivos locais do reconhecimento na VPS e no Android', () => {
  it('empacota o arquivo completo pela VPS sem depender da Lovable', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
    expect(await downloadAsset(asset, ['https://meudocdigital.com', 'https://first-sprout-owner.lovable.app'], fetcher)).toEqual(new Uint8Array([1, 2, 3]));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String(fetcher.mock.calls[0][0])).toBe(`https://meudocdigital.com${asset.url}`);
  });

  it('não aceita uma página de erro ou download incompleto como modelo', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response('erro')).mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3])));
    expect(await downloadAsset(asset, ['https://meudocdigital.com', 'https://first-sprout-owner.lovable.app'], fetcher)).toHaveLength(3);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('interrompe a geração em vez de entregar um aplicativo sem os modelos', async () => {
    await expect(downloadAsset(asset, ['https://meudocdigital.com'], vi.fn().mockResolvedValue(new Response('ausente', { status: 404 })))).rejects.toThrow('Não foi possível empacotar model.task');
  });
});
describe('Modelos do reconhecimento sem depender do domínio', () => {
  it('usa a cópia instalada pelo npm quando o tamanho confere', async () => {
    const { readLocalAsset } = await import('../../scripts/materializar-assets.mjs');
    const wasm = { url: '/__l5e/assets-v1/x/vision_wasm_internal.js', original_filename: 'vision_wasm_internal.js', size: 345233 };
    expect((await readLocalAsset(wasm))?.length).toBe(345233);
    expect(await readLocalAsset({ ...wasm, size: 1 })).toBeNull();
  });
});
