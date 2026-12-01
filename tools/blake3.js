/* BLAKE3 (nur Hash, ohne Schlüssel) in reinem JavaScript, für den Notfall-Upload der App ohne Workers Builds
   (Cloudflare benennt die Dateien der Seite nach ihrem BLAKE3-Wert, so wie wrangler: blake3(base64(Inhalt) + Endung),
   die ersten 32 Hex-Zeichen). Läuft in Node und im Browser/Worker. */
const IV = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
const PERM = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8];
const CHUNK_START = 1, CHUNK_END = 2, PARENT = 4, ROOT = 8;
const rotr = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;
function compress(cv, m, ctr, len, flags) {
  const s = new Uint32Array(16);
  s.set(cv, 0); s.set(IV.subarray(0, 4), 8);
  s[12] = ctr >>> 0; s[13] = Math.floor(ctr / 4294967296) >>> 0; s[14] = len; s[15] = flags;
  let w = Uint32Array.from(m);
  const g = (a, b, c, d, x, y) => {
    s[a] = (s[a] + s[b] + x) >>> 0; s[d] = rotr(s[d] ^ s[a], 16);
    s[c] = (s[c] + s[d]) >>> 0; s[b] = rotr(s[b] ^ s[c], 12);
    s[a] = (s[a] + s[b] + y) >>> 0; s[d] = rotr(s[d] ^ s[a], 8);
    s[c] = (s[c] + s[d]) >>> 0; s[b] = rotr(s[b] ^ s[c], 7);
  };
  for (let r = 0; r < 7; r++) {
    g(0, 4, 8, 12, w[0], w[1]); g(1, 5, 9, 13, w[2], w[3]); g(2, 6, 10, 14, w[4], w[5]); g(3, 7, 11, 15, w[6], w[7]);
    g(0, 5, 10, 15, w[8], w[9]); g(1, 6, 11, 12, w[10], w[11]); g(2, 7, 8, 13, w[12], w[13]); g(3, 4, 9, 14, w[14], w[15]);
    if (r < 6) { const n = new Uint32Array(16); for (let i = 0; i < 16; i++) n[i] = w[PERM[i]]; w = n; }
  }
  for (let i = 0; i < 8; i++) { s[i] ^= s[i + 8]; s[i + 8] ^= cv[i]; }
  return s;
}
function words(b, off, len) {
  const w = new Uint32Array(16);
  for (let i = 0; i < len; i++) w[i >> 2] |= b[off + i] << (8 * (i & 3));
  return w;
}
/* Ergebnis: Uint8Array mit 32 Bytes */
export function blake3(input) {
  const b = input instanceof Uint8Array ? input : new TextEncoder().encode(String(input));
  const nChunks = Math.max(1, Math.ceil(b.length / 1024)), stack = [];
  let out = null;
  for (let c = 0; c < nChunks; c++) {
    const start = c * 1024, end = Math.min(b.length, start + 1024), nb = Math.max(1, Math.ceil((end - start) / 64));
    let cv = IV;
    for (let k = 0; k < nb; k++) {
      const o = start + k * 64, len = Math.min(64, end - o), fl = (k === 0 ? CHUNK_START : 0) | (k === nb - 1 ? CHUNK_END : 0);
      if (k === nb - 1) { out = { cv, m: words(b, o, Math.max(0, len)), ctr: c, len: Math.max(0, len), fl }; break; }
      cv = compress(cv, words(b, o, len), c, len, fl).slice(0, 8);
    }
    if (c < nChunks - 1) {
      let ccv = compress(out.cv, out.m, out.ctr, out.len, out.fl).slice(0, 8), t = c + 1;
      while ((t & 1) === 0) { const l = stack.pop(), m = new Uint32Array(16); m.set(l, 0); m.set(ccv, 8); ccv = compress(IV, m, 0, 64, PARENT).slice(0, 8); t >>= 1; }
      stack.push(ccv);
    }
  }
  while (stack.length) {
    const r = compress(out.cv, out.m, out.ctr, out.len, out.fl).slice(0, 8), l = stack.pop(), m = new Uint32Array(16);
    m.set(l, 0); m.set(r, 8);
    out = { cv: IV, m, ctr: 0, len: 64, fl: PARENT };
  }
  const s = compress(out.cv, out.m, out.ctr, out.len, out.fl | ROOT), res = new Uint8Array(32);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) res[i * 4 + j] = (s[i] >>> (8 * j)) & 255;
  return res;
}
export const blake3hex = (x) => [...blake3(x)].map((v) => v.toString(16).padStart(2, "0")).join("");
