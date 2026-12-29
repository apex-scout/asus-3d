/**
 * The files of the phone car are packed with gzip when they are made, because web servers send .glb as it is.
 * A server that packs or unpacks them by itself changes nothing here: the first two bytes say what has arrived.
 */
export async function load(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const bytes = await response.arrayBuffer();
  const [a, b] = new Uint8Array(bytes, 0, 2);
  if (a !== 0x1f || b !== 0x8b) return bytes;
  if (typeof DecompressionStream === 'undefined') return inflate(new Uint8Array(bytes)).buffer;
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** Where each length and distance starts, and how many bits follow it (RFC 1951). */
const steps = (first: number, groups: number, count: number) => {
  const extra = Array.from({ length: count }, (_, i) => Math.max(0, Math.floor(i / groups) - 1));
  const from = [first];
  for (let i = 0; i < count - 1; i++) from.push(from[i] + 2 ** extra[i]);
  return { extra, from };
};
const LENGTH = steps(3, 4, 29);
LENGTH.from[28] = 258;
LENGTH.extra[28] = 0;
const DISTANCE = steps(1, 2, 30);

/** For iPhones before iOS 16.4, which cannot do it by themselves. */
export function inflate(gzip: Uint8Array): Uint8Array<ArrayBuffer> {
  // Our own files have the plain head of ten bytes. The last four say how long the result is.
  if (gzip[3]) throw new Error('This gzip has a head that is not ours');
  const out = new Uint8Array(new DataView(gzip.buffer, gzip.byteOffset).getUint32(gzip.length - 4, true));
  let [at, to, hold, held] = [10, 0, 0, 0];
  const bits = (count: number) => {
    while (held < count) { hold |= gzip[at++] << held; held += 8; }
    const value = hold & ((1 << count) - 1);
    hold >>>= count;
    held -= count;
    return value;
  };
  /** How many codes there are of each length, and what they stand for, in order. */
  const table = (lengths: number[]) => {
    const count = new Array<number>(16).fill(0);
    for (const length of lengths) if (length) count[length]++;
    const values = lengths.map((length, value) => ({ length, value })).filter(({ length }) => length).sort((a, b) => a.length - b.length || a.value - b.value).map(({ value }) => value);
    return { count, values };
  };
  const read = ({ count, values }: ReturnType<typeof table>) => {
    let [code, first, index] = [0, 0, 0];
    for (let length = 1; length < 16; length++) {
      code |= bits(1);
      if (code - first < count[length]) return values[index + code - first];
      index += count[length];
      first = (first + count[length]) << 1;
      code <<= 1;
    }
    throw new Error('Broken file');
  };
  for (let last = 0; !last;) {
    last = bits(1);
    const kind = bits(2);
    if (kind === 0) {
      hold = held = 0;
      const length = gzip[at] | (gzip[at + 1] << 8);
      out.set(gzip.subarray(at + 4, at + 4 + length), to);
      at += 4 + length;
      to += length;
      continue;
    }
    let letters: number[] = Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8));
    let far = new Array<number>(30).fill(5);
    if (kind === 2) {
      const [many, some, few] = [bits(5) + 257, bits(5) + 1, bits(4) + 4];
      const small = new Array<number>(19).fill(0);
      for (const place of [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15].slice(0, few)) small[place] = bits(3);
      const code = table(small);
      const all: number[] = [];
      while (all.length < many + some) {
        const value = read(code);
        if (value < 16) all.push(value);
        else {
          const what = value === 16 ? all[all.length - 1] : 0;
          for (let again = value === 16 ? 3 + bits(2) : value === 17 ? 3 + bits(3) : 11 + bits(7); again; again--) all.push(what);
        }
      }
      letters = all.slice(0, many);
      far = all.slice(many);
    }
    const [letter, distance] = [table(letters), table(far)];
    for (let value = read(letter); value !== 256; value = read(letter)) {
      if (value < 256) { out[to++] = value; continue; }
      const length = LENGTH.from[value - 257] + bits(LENGTH.extra[value - 257]);
      const back = read(distance);
      const from = to - DISTANCE.from[back] - bits(DISTANCE.extra[back]);
      for (let i = 0; i < length; i++) out[to++] = out[from + i];
    }
  }
  return out;
}
