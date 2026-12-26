// O cliente do servidor usa a rede interna; links entregues ao aparelho usam a origem pública.
export function publicStorageUrl(signedUrl: string, internalBase: string, publicBase?: string): string {
  if (!signedUrl || !publicBase) return signedUrl;
  const internal = new URL(internalBase);
  const external = new URL(publicBase);
  if (external.protocol !== 'https:') throw new Error('A URL pública dos arquivos precisa usar HTTPS');
  const url = new URL(signedUrl);
  if (url.origin !== internal.origin || !url.pathname.startsWith('/storage/v1/')) return signedUrl;
  return external.origin + url.pathname + url.search + url.hash;
}