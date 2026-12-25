/** Puts code into a link and reads it back. The code stays in the part after #, which is never sent. */
const LIMIT = 100_000;

async function through(data: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
}

export async function toHash(code: string): Promise<string> {
  const bytes = await through(new TextEncoder().encode(code), new CompressionStream('deflate-raw'));
  const text = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  return `#code=${btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`;
}

/** The code in a link, or null if there is none or it cannot be read. */
export async function fromHash(hash: string): Promise<string | null> {
  const text = hash.match(/^#code=([\w-]+)$/)?.[1];
  if (!text) return null;
  try {
    const raw = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = await through(
      Uint8Array.from(raw, (c) => c.charCodeAt(0)),
      new DecompressionStream('deflate-raw'),
    );
    return new TextDecoder().decode(bytes).slice(0, LIMIT);
  } catch {
    return null;
  }
}
