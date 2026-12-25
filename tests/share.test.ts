import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromHash, toHash } from '../src/runner/share.ts';

test('code survives a link', async () => {
  const code = 'fn main() {\n    println!("größe → 🦀 {}", 1 + 2);\n}\n';
  const hash = await toHash(code);
  assert.match(hash, /^#code=[\w-]+$/);
  assert.equal(await fromHash(hash), code);
});

test('a broken link gives nothing', async () => {
  assert.equal(await fromHash('#code=abc'), null);
  assert.equal(await fromHash('#other'), null);
  assert.equal(await fromHash(''), null);
});
