export const SESSION_CHUNK_BYTES = 1800;

/** UTF-8 byte size without depending on a runtime TextEncoder. */
export function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const point = char.codePointAt(0) ?? 0;
    if (point <= 0x7f) bytes += 1;
    else if (point <= 0x7ff) bytes += 2;
    else if (point <= 0xffff) bytes += 3;
    else bytes += 4;
  }
  return bytes;
}

/**
 * SecureStore imposes a platform value-size limit that a full Supabase session
 * can exceed. Split by UTF-8 bytes, never by UTF-16 code units, so a multibyte
 * name/avatar URL is not cut in half.
 */
export function chunkSessionValue(value: string, maxBytes = SESSION_CHUNK_BYTES): string[] {
  if (!value) return [];
  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const char of value) {
    const charBytes = utf8ByteLength(char);
    if (current && currentBytes + charBytes > maxBytes) {
      chunks.push(current);
      current = '';
      currentBytes = 0;
    }
    current += char;
    currentBytes += charBytes;
  }
  if (current) chunks.push(current);
  return chunks;
}
