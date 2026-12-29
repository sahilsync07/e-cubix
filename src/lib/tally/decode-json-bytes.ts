/**
 * Decodes TallyPrime JSON exports cleanly whether encoded as UTF-8, UTF-8 with BOM,
 * UTF-16 LE (TallyPrime's default Windows export encoding), or UTF-16 BE.
 */
export function decodeJsonBuffer(input: ArrayBuffer | Uint8Array): string {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2)).replace(/^\uFEFF/, '');
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2)).replace(/^\uFEFF/, '');
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  // Heuristic for BOM-less UTF-16 LE JSON (e.g. "{\0\r\0\n")
  if (bytes.length >= 4 && bytes[1] === 0 && bytes[3] === 0) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  return new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
}

export function decodeAndParseStockJsonBytes(input: ArrayBuffer | Uint8Array): unknown {
  const text = decodeJsonBuffer(input).trim();
  return JSON.parse(text) as unknown;
}
