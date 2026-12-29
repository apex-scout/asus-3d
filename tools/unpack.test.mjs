import assert from 'node:assert/strict';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { inflate } from '../src/unpack.ts';

// What phones without DecompressionStream use for the packed car. Every kind of block: stored, fixed codes, codes of its own.
const words = Buffer.from(Array.from({ length: 60000 }, (_, i) => 'door sill wheel glass '.charCodeAt((i * i) % 22)));
const noise = Buffer.from(Array.from({ length: 150000 }, (_, i) => Math.imul(i + 1, 2654435761) >>> 23));
for (const [name, data] of Object.entries({ nothing: Buffer.alloc(0), short: Buffer.from('AS 33 US'), one: Buffer.alloc(70000, 7), words, noise })) {
  test('unpacks ' + name, () => {
    for (const level of [0, 1, 9]) assert.ok(Buffer.from(inflate(new Uint8Array(zlib.gzipSync(data, { level })))).equals(data), 'level ' + level);
  });
}
