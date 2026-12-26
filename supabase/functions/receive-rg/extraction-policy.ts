export function shouldExtractDocument(disabled: string | undefined, ...fields: (string | null | undefined)[]): boolean {
  return disabled !== 'true' && fields.some(field => !field);
}