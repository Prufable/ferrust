/** Results saved by tools/record.ts, so an unedited example shows its output at once. */

export interface Recorded {
  compiled: boolean;
  /** The compiler's messages, without colours. */
  messages: string;
  stdout: string;
  stderr: string;
  code: number;
}

/** A short, stable name for a program (FNV-1a, 64 bits). */
export function keyOf(code: string, tests = false): string {
  let h = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(`${tests ? 'test' : 'run'}\n${code}`)) {
    h = ((h ^ BigInt(byte)) * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

/** An exercise as the compiler sees it: the reader's code, then the tests. */
export function withTests(code: string, tests: string): string {
  return `${code}\n\n#[cfg(test)]\nmod tests {\n    use super::*;\n${tests}\n}\n`;
}
