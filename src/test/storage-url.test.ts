import { describe, expect, it } from 'vitest';
import { publicStorageUrl } from '../../supabase/functions/_shared/storage-url';
import { shouldExtractDocument } from '../../supabase/functions/receive-rg/extraction-policy';

it('não solicita IA na VPS, mesmo com dados faltando; preserva o comportamento da prévia', () => {
  expect(shouldExtractDocument('true', null, null, null, null)).toBe(false);
  expect(shouldExtractDocument(undefined, 'Nome', null, null, null)).toBe(true);
  expect(shouldExtractDocument(undefined, 'Nome', '2000-01-01', 'Mãe', 'Cidade')).toBe(false);
});

describe('Links públicos de PDFs e fotos na VPS', () => {
  const internal = 'http://api-gw:8000';
  const external = 'https://api.meudocdigital.com';
  const path = '/storage/v1/object/sign/rg-images/example.pdf?token=test-token';

  it('entrega o domínio HTTPS público sem mudar o caminho nem o token', () => {
    expect(publicStorageUrl(internal + path, internal, external)).toBe(external + path);
  });
  it('preserva a prévia quando não há uma origem pública separada', () => {
    expect(publicStorageUrl(external + path, external)).toBe(external + path);
  });
  it('não altera links de outras origens nem de outras APIs', () => {
    expect(publicStorageUrl('https://example.com' + path, internal, external)).toBe('https://example.com' + path);
    expect(publicStorageUrl(internal + '/auth/v1/user', internal, external)).toBe(internal + '/auth/v1/user');
  });
  it('preserva um arquivo ausente e recusa configuração pública sem HTTPS', () => {
    expect(publicStorageUrl('', internal, external)).toBe('');
    expect(() => publicStorageUrl(internal + path, internal, 'http://api.meudocdigital.com')).toThrow('HTTPS');
  });
});