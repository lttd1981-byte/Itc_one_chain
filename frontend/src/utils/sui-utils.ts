/**
 * Utility to decode Sui values that might be byte arrays or strings.
 */
export function decodeSuiString(value: any): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'url' in value) return decodeSuiString(value.url);
  if (Array.isArray(value)) {
    try {
      return new TextDecoder().decode(Uint8Array.from(value));
    } catch (e) {
      return value.join('');
    }
  }
  return String(value || '');
}
