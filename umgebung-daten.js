/* Die Umgebung eines Orts für die Ansicht oben auf der Startseite und in der Wandanzeige (umgebung.js), im Hintergrund gerechnet
   (Web Worker, damit die App dabei flüssig bleibt). Läuft für jeden Punkt der Erde, nur aus frei verfügbaren Karten- und Höhendaten:
   - Karte: OpenStreetMap über OpenFreeMap (Vektorkacheln, © OpenMapTiles, © OpenStreetMap-Mitwirkende): Häuser mit Umriss und Höhe,
     Straßen, Wege, Bahn, Wald, Felder, Wasser. Rund um den Ort bis 1,3 km genau (Stufe 14), dann gröber bis 42 km (12 und 10).
   - Höhen: Mapterhorn (Kacheln mit 512 × 512 Höhen), Stufe 11 bis 6 km, 9 bis 26 km, 7 bis 150 km. Ersatz: Mapzen bei Amazon.
   Geholt wird direkt vom Handy, nur für den Ort, der gerade angesehen wird, höchstens 4 Abfragen gleichzeitig je Anbieter
   (Vorgabe von OpenFreeMap). Ein neuer Ort braucht einmalig 3 bis 6 MB; das fertige Ergebnis (100 bis 500 KB) merkt sich die App.
   Nachricht an den Worker: {id, la, lo}; Antwort: {id, ok, t: fertiges Ergebnis als Text} oder {id, ok: false, err}. */
"use strict";
/* Vektorkachel (MVT) -> {Ebene: [{t: Art, p: {…}, g: [[x, y, x, y, …], …]}]}, Koordinaten 0..1 in der Kachel; Ringe behalten die Drehrichtung */
const TD = new TextDecoder();
function mvt(b, nur) {
  let p = 0; const vi = () => { let r = 0, s = 1, c; do { c = b[p++]; r += (c & 127) * s; s *= 128; } while (c > 127); return r; }, sk = (t) => { if (t === 0) vi(); else if (t === 2) { const l = vi(); p += l; } else if (t === 5) p += 4; else if (t === 1) p += 8; }, O = {};
  while (p < b.length) { const k = vi(); if (k !== 26) { sk(k & 7); continue; } const e = vi() + p; let name = "", ext = 4096; const K = [], V = [], F = [];
    while (p < e) { const q = vi(); if (q === 10) { const l = vi(); name = TD.decode(b.subarray(p, p + l)); p += l; } else if (q === 18) { const l = vi(); F.push([p, p + l]); p += l; } else if (q === 26) { const l = vi(); K.push(TD.decode(b.subarray(p, p + l))); p += l; } else if (q === 34) { const l = vi() + p; let v = null; while (p < l) { const m = vi(); if (m === 10) { const u = vi(); v = TD.decode(b.subarray(p, p + u)); p += u; } else if (m === 21) { v = new DataView(b.buffer, b.byteOffset + p, 4).getFloat32(0, true); p += 4; } else if (m === 25) { v = new DataView(b.buffer, b.byteOffset + p, 8).getFloat64(0, true); p += 8; } else if (m === 32 || m === 40) v = vi(); else if (m === 48) { const u = vi(); v = u % 2 ? -(u + 1) / 2 : u / 2; } else if (m === 56) v = !!vi(); else sk(m & 7); } V.push(v); } else if (q === 40) ext = vi(); else sk(q & 7); }
    if (nur && !nur.includes(name)) { p = e; continue; }
    const A = O[name] = O[name] || [];
    for (const [f0, f1] of F) { p = f0; const o = { t: 0, p: {}, g: [] }; while (p < f1) { const q = vi(); if (q === 18) { const l = vi() + p; while (p < l) { const a = vi(), c = vi(); o.p[K[a]] = V[c]; } } else if (q === 24) o.t = vi(); else if (q === 34) { const l = vi() + p; let x = 0, y = 0, R = null; while (p < l) { const c = vi(), id = c & 7, n = c >> 3; if (id === 7) { if (R && o.t === 3) R.push(R[0], R[1]); continue; } for (let i = 0; i < n; i++) { const a = vi(), d = vi(); x += a % 2 ? -(a + 1) / 2 : a / 2; y += d % 2 ? -(d + 1) / 2 : d / 2; if (id === 1) { R = []; o.g.push(R); } R.push(x / ext, y / ext); } } } else sk(q & 7); } A.push(o); }
    p = e; }
  return O;
}
const RAD = Math.PI / 180, ER = 6371000;
const kx = (lo, z) => (lo + 180) / 360 * 2 ** z, ky = (la, z) => (1 - Math.log(Math.tan(la * RAD) + 1 / Math.cos(la * RAD)) / Math.PI) / 2 * 2 ** z;
const kla = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / RAD, klo = (x, z) => x / 2 ** z * 360 - 180;
/* Punkt in Richtung az (Grad), Entfernung d (m) */
function ziel(la, lo, az, d) { const a = az * RAD, b = la * RAD, r = d / ER, s = Math.asin(Math.sin(b) * Math.cos(r) + Math.cos(b) * Math.sin(r) * Math.cos(a)); return [s / RAD, lo + Math.atan2(Math.sin(a) * Math.sin(r) * Math.cos(b), Math.cos(r) - Math.sin(b) * Math.sin(s)) / RAD]; }
/* ---------- Höhenkacheln: verlustfreies WebP (VP8L) selbst auspacken ----------
   Nicht über das Bild-Element des Browsers: manche Browser verfälschen ausgelesene Bilder absichtlich (Schutz vor Wiedererkennung),
   und schon kleinste Abweichungen wären hier Sprünge von 256 m. */
const WDK = [0x18, 0x07, 0x17, 0x19, 0x28, 0x06, 0x27, 0x29, 0x16, 0x1a, 0x26, 0x2a, 0x38, 0x05, 0x37, 0x39, 0x15, 0x1b, 0x36, 0x3a, 0x25, 0x2b, 0x48, 0x04, 0x47, 0x49, 0x14, 0x1c, 0x35, 0x3b, 0x46, 0x4a, 0x24, 0x2c, 0x58, 0x45, 0x4b, 0x34, 0x3c, 0x03, 0x57, 0x59, 0x13, 0x1d, 0x56, 0x5a, 0x23, 0x2d, 0x44, 0x4c, 0x55, 0x5b, 0x33, 0x3d, 0x68, 0x02, 0x67, 0x69, 0x12, 0x1e, 0x66, 0x6a, 0x22, 0x2e, 0x54, 0x5c, 0x43, 0x4d, 0x65, 0x6b, 0x32, 0x3e, 0x78, 0x01, 0x77, 0x79, 0x53, 0x5d, 0x11, 0x1f, 0x64, 0x6c, 0x42, 0x4e, 0x76, 0x7a, 0x21, 0x2f, 0x75, 0x7b, 0x31, 0x3f, 0x63, 0x6d, 0x52, 0x5e, 0x00, 0x74, 0x7c, 0x41, 0x4f, 0x10, 0x20, 0x62, 0x6e, 0x30, 0x73, 0x7d, 0x51, 0x5f, 0x40, 0x72, 0x7e, 0x61, 0x6f, 0x50, 0x71, 0x7f, 0x60, 0x70];
function webp(b) {
  const txt = (o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  if (b.length < 21 || txt(0) !== "RIFF" || txt(8) !== "WEBP") throw new Error("kein WebP");
  let p = 12; while (p + 8 < b.length && txt(p) !== "VP8L") { const l = b[p + 4] | b[p + 5] << 8 | b[p + 6] << 16 | b[p + 7] << 24; p += 8 + l + (l & 1); }
  if (p + 8 >= b.length || b[p + 8] !== 0x2f) throw new Error("WebP nicht verlustfrei");
  p += 9; let v = 0, n = 0; const voll = () => { while (n <= 24) { v |= (b[p++] || 0) << n; n += 8; } }, bit = (k) => { if (!k) return 0; if (n < k) voll(); const r = v & ((1 << k) - 1); v >>>= k; n -= k; return r; };
  const teil = (a, k) => (a + (1 << k) - 1) >> k, FB = 8;
  /* Huffman-Code: kurze Codes über eine Tabelle, lange Bit für Bit */
  const bau = (L, z) => {
    const C = new Uint16Array(17); let m = 0, letzt = 0; for (let i = 0; i < z; i++) if (L[i]) { C[L[i]]++; m++; letzt = i; }
    if (m < 2) return { e: letzt }; const o = new Uint16Array(17), S = new Uint16Array(m), T = new Uint16Array(1 << FB); for (let i = 1; i < 16; i++) o[i + 1] = o[i] + C[i];
    const nx = o.slice(); for (let i = 0; i < z; i++) if (L[i]) S[nx[L[i]]++] = i; let code = 0, k = 0;
    for (let l = 1; l <= FB; l++) { for (let i = 0; i < C[l]; i++, k++, code++) { let r = 0; for (let q = 0; q < l; q++) if (code >> q & 1) r |= 1 << (l - 1 - q); for (let q = r; q < 1 << FB; q += 1 << l) T[q] = S[k] << 4 | l; } code <<= 1; }
    return { e: -1, T, C, S };
  };
  const lies = (h) => { if (h.e >= 0) return h.e; if (n < 16) voll(); const t = h.T[v & 255]; if (t) { const l = t & 15; v >>>= l; n -= l; return t >> 4; }
    let c = 0, f = 0, x = 0; for (let l = 1; l < 16; l++) { c |= v & 1; v >>>= 1; n--; const z = h.C[l]; if (c - f < z) return h.S[x + c - f]; x += z; f = (f + z) << 1; c <<= 1; } throw new Error("WebP: Code"); };
  const REIHE = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const code = (z) => {
    const L = new Uint8Array(z); if (bit(1)) { const a = bit(1) + 1, w = bit(1); L[bit(w ? 8 : 1)] = 1; if (a === 2) L[bit(8)] = 1; return bau(L, z); }
    const K = new Uint8Array(19), a = 4 + bit(4); for (let i = 0; i < a; i++) K[REIHE[i]] = bit(3); const h = bau(K, 19); let mx = z; if (bit(1)) { const w = 2 + 2 * bit(3); mx = 2 + bit(w); }
    let vor = 8; for (let i = 0; i < z;) { if (!mx--) break; const s = lies(h); if (s < 16) { L[i++] = s; if (s) vor = s; } else { let r = s === 16 ? 3 + bit(2) : s === 17 ? 3 + bit(3) : 11 + bit(7); const w = s === 16 ? vor : 0; while (r-- && i < z) L[i++] = w; } } return bau(L, z);
  };
  const lang = (s) => { if (s < 4) return s + 1; const e = (s - 2) >> 1; return ((2 + (s & 1)) << e) + bit(e) + 1; };
  const bild = (W, H, oben) => {
    const cb = bit(1) ? bit(4) : 0, cg = cb ? 1 << cb : 0, CA = cb ? new Uint32Array(cg) : null, N = W * H, D = new Uint32Array(N); let gb = 0, M = null, gz = 1;
    if (oben && bit(1)) { gb = bit(3) + 2; M = bild(teil(W, gb), teil(H, gb), false); for (let i = 0; i < M.length; i++) { M[i] = M[i] >> 8 & 0xffff; if (M[i] >= gz) gz = M[i] + 1; } }
    const G = []; for (let i = 0; i < gz; i++) G.push([code(280 + cg), code(256), code(256), code(256), code(40)]);
    const mw = teil(W, gb), hs = 32 - cb; let i = 0, x = 0, y = 0, g = G[0], q = 0;
    while (i < N) { if (M && !(x & ((1 << gb) - 1)) || !x) g = M ? G[M[(y >> gb) * mw + (x >> gb)]] : g; const s = lies(g[0]);
      if (s < 256) { const r = lies(g[1]), bl = lies(g[2]), al = lies(g[3]); D[i++] = al << 24 | r << 16 | s << 8 | bl; if (++x === W) { x = 0; y++; } }
      else if (s < 280) { const l = lang(s - 256), dc = lang(lies(g[4])); let d; if (dc > 120) d = dc - 120; else { const k = WDK[dc - 1]; d = (k >> 4) * W + 8 - (k & 15); if (d < 1) d = 1; } if (d > i || i + l > N) throw new Error("WebP: Sprung"); for (let k = 0; k < l; k++, i++) D[i] = D[i - d]; x += l; while (x >= W) { x -= W; y++; } if (M && i < N) g = G[M[(y >> gb) * mw + (x >> gb)]]; }
      else { while (q < i) { const f = D[q++]; CA[Math.imul(0x1e35a7bd, f) >>> hs] = f; } D[i++] = CA[s - 280]; if (++x === W) { x = 0; y++; } }
      if (p > b.length + 8) throw new Error("WebP: zu kurz"); }
    return D;
  };
  const W = bit(14) + 1, H = bit(14) + 1; bit(1); if (bit(3)) throw new Error("WebP: Fassung"); const T = []; let w = W;
  while (bit(1)) { const t = bit(2); if (t < 2) { const k = bit(3) + 2; T.push([t, w, k, bild(teil(w, k), teil(H, k), false)]); } else if (t === 2) T.push([2, w]); else { const z = bit(8) + 1, F = bild(z, 1, false); for (let i = 1; i < z; i++) F[i] = plus(F[i], F[i - 1]); const k = z <= 2 ? 3 : z <= 4 ? 2 : z <= 16 ? 1 : 0; T.push([3, w, k, F]); w = teil(w, k); } }
  let D = bild(w, H, true);
  for (let j = T.length - 1; j >= 0; j--) { const [t, X, k, F] = T[j];
    if (t === 2) for (let i = 0; i < D.length; i++) { const c = D[i], g = c >> 8 & 255; D[i] = (c & 0xff00ff00 | ((c >> 16 & 255) + g & 255) << 16 | (c + g) & 255) >>> 0; }
    else if (t === 3) { const E = new Uint32Array(X * H), bp = 8 >> k, m = (1 << bp) - 1, zw = teil(X, k); for (let y = 0; y < H; y++) for (let x = 0; x < X; x++) { const c = D[y * zw + (x >> k)] >> 8 & 255; E[y * X + x] = F[k ? c >> (x & (1 << k) - 1) * bp & m : c] || 0; } D = E; }
    else if (t === 1) { const bw = teil(X, k); for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < X; x++, i++) { const e = F[(y >> k) * bw + (x >> k)], c = D[i], g = (c << 16) >> 24; let r = c >> 16 & 255, bl = c & 255; r = r + (((e << 24) >> 24) * g >> 5) & 255; bl = bl + (((e << 16) >> 24) * g >> 5) + (((e << 8) >> 24) * ((r << 24) >> 24) >> 5) & 255; D[i] = (c & 0xff00ff00 | r << 16 | bl) >>> 0; } }
    else voraus(D, X, H, k, F); }
  return { w: W, h: H, D };
}
/* Farben je Kanal zusammenzählen, ohne Übertrag */
const plus = (a, b) => (((a & 0xff00ff00) >>> 0) + ((b & 0xff00ff00) >>> 0) & 0xff00ff00 | (a & 0xff00ff) + (b & 0xff00ff) & 0xff00ff) >>> 0;
const halb = (a, b) => (((a ^ b) & 0xfefefefe) >>> 1) + (a & b) >>> 0;
const k8 = (x) => (x < 0 ? 0 : x > 255 ? 255 : x);
function voraus(D, W, H, k, F) {
  const bw = (W + (1 << k) - 1) >> k; D[0] = plus(D[0], 0xff000000); for (let x = 1; x < W; x++) D[x] = plus(D[x], D[x - 1]);
  for (let y = 1; y < H; y++) { const o = y * W; D[o] = plus(D[o], D[o - W]);
    for (let x = 1; x < W; x++) { const i = o + x, m = F[(y >> k) * bw + (x >> k)] >> 8 & 15; let q; const L = D[i - 1], T = D[i - W];
      switch (m) {
        case 0: q = 0xff000000; break; case 1: q = L; break; case 2: q = T; break; case 3: q = D[i - W + 1]; break; case 4: q = D[i - W - 1]; break;
        case 5: q = halb(halb(L, D[i - W + 1]), T); break; case 6: q = halb(L, D[i - W - 1]); break; case 7: q = halb(L, T); break; case 8: q = halb(D[i - W - 1], T); break; case 9: q = halb(T, D[i - W + 1]); break;
        case 10: q = halb(halb(L, D[i - W - 1]), halb(T, D[i - W + 1])); break;
        case 11: { const c = D[i - W - 1]; let s = 0; for (let b = 0; b < 32; b += 8) { const l = L >>> b & 255, t = T >>> b & 255, e = c >>> b & 255; s += Math.abs(t - e) - Math.abs(l - e); } q = s < 0 ? L : T; break; }
        case 12: { const c = D[i - W - 1]; q = 0; for (let b = 0; b < 32; b += 8) q |= k8((L >>> b & 255) + (T >>> b & 255) - (c >>> b & 255)) << b; q >>>= 0; break; }
        case 13: { const c = D[i - W - 1], a = halb(L, T); q = 0; for (let b = 0; b < 32; b += 8) { const u = a >>> b & 255, e = c >>> b & 255; q |= k8(u + ((u - e) / 2 | 0)) << b; } q >>>= 0; break; }
        default: q = 0xff000000; }
      D[i] = plus(D[i], q); } }
}
/* dasselbe Entpacken von Hand wie in umgebung.js (vor iOS 16.4); b beginnt mit zwei Byte Kopf */
const entpacke=u=>{let o=new Uint8Array(u.length*4+1024),n=0,p=0,h=0,c=0;const bit=k=>{while(c<k){h|=u[p++]<<c;c+=8}const v=h&((1<<k)-1);h>>>=k;c-=k;return v},platz=k=>{if(n+k>o.length){const q=new Uint8Array(Math.max(o.length*2,n+k));q.set(o);o=q}},
 baum=L=>{const z=new Uint16Array(16),q=new Uint16Array(16),S=new Uint16Array(L.length);for(const l of L)z[l]++;z[0]=0;for(let i=1;i<16;i++)q[i]=q[i-1]+z[i-1];for(let i=0;i<L.length;i++)if(L[i])S[q[L[i]]++]=i;return[z,S]},
 lies=([z,S])=>{let k=0,f=0,i=0;for(let l=1;l<16;l++){k|=bit(1);const m=z[l];if(k-m<f)return S[i+k-f];i+=m;f=f+m<<1;k<<=1}throw new Error("Daten beschädigt")},
 LB=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],LX=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0],DB=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],DX=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
 let ende=0;while(!ende){ende=bit(1);const t=bit(2);if(t===0){h=c=0;const l=u[p]|u[p+1]<<8;p+=4;platz(l);o.set(u.subarray(p,p+l),n);p+=l;n+=l;continue}if(t===3)throw new Error("Daten beschädigt");let A,B;
  if(t===1){const l=new Uint8Array(288);l.fill(8,0,144);l.fill(9,144,256);l.fill(7,256,280);l.fill(8,280);A=baum(l);B=baum(new Uint8Array(30).fill(5))}else{const a=bit(5)+257,b=bit(5)+1,m=bit(4)+4,l=new Uint8Array(19);for(let i=0;i<m;i++)l[[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15][i]]=bit(3);const q=baum(l),L=new Uint8Array(a+b);let i=0;while(i<a+b){const x=lies(q);if(x<16)L[i++]=x;else{const v=x===16?L[i-1]:0;let k=x===16?3+bit(2):x===17?3+bit(3):11+bit(7);while(k--)L[i++]=v}}A=baum(L.subarray(0,a));B=baum(L.subarray(a))}
  for(;;){const x=lies(A);if(x<256){platz(1);o[n++]=x}else if(x===256)break;else{const l=LB[x-257]+bit(LX[x-257]),d=lies(B),w=DB[d]+bit(DX[d]);platz(l);for(let i=0;i<l;i++,n++)o[n]=o[n-w]}}}return o.slice(0,n)};
async function inflate(b, art) { if (typeof DecompressionStream === "undefined") return entpacke(b.subarray(2)); const s = new Blob([b]).stream().pipeThrough(new DecompressionStream(art)); return new Uint8Array(await new Response(s).arrayBuffer()); }
/* PNG (8 Bit, RGB oder RGBA) -> {w, h, n, d} */
async function png(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let p = 8, w = 0, h = 0, n = 3, T = []; while (p < b.length) { const l = v.getUint32(p), t = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]); if (t === "IHDR") { w = v.getUint32(p + 8); h = v.getUint32(p + 12); n = { 2: 3, 6: 4, 0: 1 }[b[p + 17]]; } else if (t === "IDAT") T.push(b.subarray(p + 8, p + 8 + l)); else if (t === "IEND") break; p += 12 + l; }
  let L = 0; for (const x of T) L += x.length; const z = new Uint8Array(L); L = 0; for (const x of T) { z.set(x, L); L += x.length; } const r = await inflate(z, "deflate"), d = new Uint8Array(w * h * n), s = w * n;
  for (let y = 0, q = 0; y < h; y++) { const f = r[q++], o = y * s; for (let x = 0; x < s; x++) { const a = x >= n ? d[o + x - n] : 0, u = y ? d[o + x - s] : 0, c = x >= n && y ? d[o + x - s - n] : 0; let e = r[q++]; if (f === 1) e += a; else if (f === 2) e += u; else if (f === 3) e += (a + u) >> 1; else if (f === 4) { const g = a + u - c, i = Math.abs(g - a), j = Math.abs(g - u), k = Math.abs(g - c); e += i <= j && i <= k ? a : j <= k ? u : c; } d[o + x] = e; } }
  return { w, h, n, d };
}
/* Höhen der ganzen Erde (Terrarium-Kacheln): bilinear, je Entfernung die passende Auflösung */
/* lies(schlüssel) liefert ein Float32Array 512×512 (m) oder null; Stufe z hat 512 Punkte je Kachel */
function Hoehe(lies) {
  const M = new Map(), N = 512;
  const kachel = async (z, x, y) => { const n = 2 ** z; x = ((x % n) + n) % n; if (y < 0 || y >= n) return null; const k = z + "/" + x + "/" + y; if (!M.has(k)) M.set(k, await lies("m/" + k)); return M.get(k); };
  /* alle Kacheln laden, die die Punkte brauchen */
  const lade = async (z, P) => { const S = new Set(); for (const [la, lo] of P) { const X = kx(lo, z) * N - 0.5, Y = ky(la, z) * N - 0.5; for (const i of [0, 1]) for (const j of [0, 1]) S.add(Math.floor((X + i) / N) + "/" + Math.floor((Y + j) / N)); } await Promise.all([...S].map((s) => { const [x, y] = s.split("/").map(Number); return kachel(z, x, y); })); return S.size; };
  const px = (z, X, Y) => { const n = 2 ** z, x = Math.floor(X / N), y = Math.floor(Y / N), F = M.get(z + "/" + (((x % n) + n) % n) + "/" + y); return F ? F[(Y - y * N) * N + (X - x * N)] : NaN; };
  const H = (la, lo, z) => { const X = kx(lo, z) * N - 0.5, Y = ky(la, z) * N - 0.5, x = Math.floor(X), y = Math.floor(Y), f = X - x, g = Y - y, a = px(z, x, y), b = px(z, x + 1, y), c = px(z, x, y + 1), d = px(z, x + 1, y + 1); const v = (a + (b - a) * f) * (1 - g) + (c + (d - c) * f) * g; return v === v ? v : z <= 5 ? 0 : H(la, lo, z - 2); };
  return { H, lade, M };
}
const senk = (d) => d * d / (2 * ER) * 0.87;
/* gebraucht werden nur diese Ebenen der Karte */
const EBENEN = ["landuse", "landcover", "water", "building", "transportation", "poi"];
/* Bodenarten aus den Karten-Kacheln (OpenStreetMap über OpenFreeMap) als Raster */
/* Klassen: 0 offen, 1 Wald, 2 Acker, 3 Wiese, 4 Wasser, 5 Fels, 6 Eis, 7 Sand, 8 Wohngebiet, 9 Gewerbe, 10 Straße, 11 Sumpf, 12 Park, 13 Bahn, 14 Buschland, 15 Weingarten/Obst */
const LC = { wood: 1, forest: 1, farmland: 2, grass: 3, rock: 5, ice: 6, sand: 7, wetland: 11 };
const SUB = { scrub: 14, heath: 14, shrubbery: 14, orchard: 15, vineyard: 15, park: 12, garden: 12, village_green: 12, golf_course: 12, recreation_ground: 12, allotments: 12, tundra: 14, beach: 7, dune: 7, glacier: 6, scree: 5, bare_rock: 5, plant_nursery: 15 };
const LU = { residential: 8, suburb: 8, quarter: 8, neighbourhood: 8, industrial: 9, commercial: 9, retail: 9, railway: 9, military: 9, garages: 9, quarry: 5, cemetery: 12, pitch: 12, playground: 12, stadium: 9, school: 8, university: 8, college: 8, kindergarten: 8, hospital: 8, library: 8, bus_station: 9, dam: 9, zoo: 12, theme_park: 12, track: 12 };
const hash = (a, b) => { let h = Math.imul((a * 4096) | 0, 374761393) ^ Math.imul((b * 4096) | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0); };
/* Vieleck mit Löchern füllen (gerade/ungerade), R: N×N */
function fuelle(R, N, G, wert) {
  const E = []; let y0 = N, y1 = -1; for (const r of G) for (let i = 0; i + 3 < r.length; i += 2) { let ax = r[i] * N, ay = r[i + 1] * N, bx = r[i + 2] * N, by = r[i + 3] * N; if (ay === by) continue; if (ay > by) { [ax, bx] = [bx, ax]; [ay, by] = [by, ay]; } E.push([ay, by, ax, (bx - ax) / (by - ay)]); if (ay < y0) y0 = ay; if (by > y1) y1 = by; }
  if (!E.length) return; E.sort((a, b) => a[0] - b[0]); const a0 = Math.max(0, Math.floor(y0)), a1 = Math.min(N - 1, Math.ceil(y1)); let k = 0, A = [];
  for (let y = a0; y <= a1; y++) { const c = y + 0.5; while (k < E.length && E[k][0] <= c) A.push(E[k++]); A = A.filter((e) => e[1] > c); if (!A.length) continue; const X = A.filter((e) => e[0] <= c).map((e) => e[2] + (c - e[0]) * e[3]).sort((p, q) => p - q); for (let i = 0; i + 1 < X.length; i += 2) { const u = Math.max(0, Math.ceil(X[i] - 0.5)), v = Math.min(N - 1, Math.floor(X[i + 1] - 0.5)); if (v >= u) R.fill(wert, y * N + u, y * N + v + 1); } }
}
function flaecheRing(r) { let a = 0; for (let i = 0; i + 3 < r.length; i += 2) a += r[i] * r[i + 3] - r[i + 2] * r[i + 1]; return a / 2; }
/* Feature in Vielecke trennen: äußerer Ring (positiv, da y nach unten) und seine Löcher */
function vielecke(G) { const O = []; for (const r of G) { const a = flaecheRing(r); if (a > 0 || !O.length) O.push([r]); else O[O.length - 1].push(r); } return O; }
function Boden(hol) {
  const M = new Map();
  const kachel = async (z, x, y) => { const n = 2 ** z; x = ((x % n) + n) % n; if (y < 0 || y >= n) return null; const k = z + "/" + x + "/" + y; if (M.has(k)) return M.get(k); const b = await hol("o/" + k); let o = null;
    if (b) { const L = mvt(b, z >= 14 ? EBENEN : EBENEN.slice(0, 3)), N = z >= 14 ? 1024 : 512, R = new Uint8Array(N * N); 
      for (const f of L.landuse || []) if (f.t === 3) { const c = LU[f.p.class]; if (c) fuelle(R, N, f.g, c); }
      const lc = (L.landcover || []).filter((f) => f.t === 3).map((f) => [SUB[f.p.subclass] || LC[f.p.class] || 0, f]).filter((q) => q[0]); const rang = { 3: 1, 14: 1, 12: 2, 2: 2, 15: 3, 11: 3, 7: 4, 5: 4, 1: 5, 6: 6 };
      lc.sort((p, q) => (rang[p[0]] || 0) - (rang[q[0]] || 0)); for (const [c, f] of lc) for (const v of vielecke(f.g)) { const h = hash(v[0][0] + x, v[0][1] + y) % 15 + 1; fuelle(R, N, v, c | ((c === 2 || c === 3 || c === 15) ? h << 4 : 0)); }
      const S = new Uint8Array(N * N); for (const f of L.water || []) if (f.t === 3 && f.p.class !== "swimming_pool" && f.p.brunnel !== "tunnel") { fuelle(R, N, f.g, 4); fuelle(S, N, f.g, 1); }
      o = { L, N, R, S }; }
    M.set(k, o); return o; };
  const lade = async (z, P) => { const S = new Set(); for (const [la, lo] of P) S.add(Math.floor(kx(lo, z)) + "/" + Math.floor(ky(la, z))); await Promise.all([...S].map((s) => { const [x, y] = s.split("/").map(Number); return kachel(z, x, y); })); return S; };
  const klasse = (la, lo, z) => { const X = kx(lo, z), Y = ky(la, z), x = Math.floor(X), y = Math.floor(Y), n = 2 ** z, k = M.get(z + "/" + (((x % n) + n) % n) + "/" + y); if (!k) return 0; return k.R[Math.floor((Y - y) * k.N) * k.N + Math.floor((X - x) * k.N)]; };
  return { M, kachel, lade, klasse };
}
/* ---------- Häuser ---------- */
const flaeche = (R) => { let a = 0; for (let i = 0, n = R.length; i < n; i++) { const p = R[i], q = R[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
/* kleinstes umschließendes Rechteck: Mitte, lange und kurze Seite, Winkel der langen Seite */
function kasten(R) { let b = null; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1) continue; const c = (q[0] - p[0]) / l, s = (q[1] - p[1]) / l; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const r of R) { const x = r[0] * c + r[1] * s, y = -r[0] * s + r[1] * c; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } const A = (x1 - x0) * (y1 - y0); if (!b || A < b.A - 0.5) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; b = { A, u: mx * c - my * s, v: mx * s + my * c, w: x1 - x0, d: y1 - y0, r: Math.atan2(s, c) }; } } if (!b) return null; if (b.d > b.w) { const t = b.w; b.w = b.d; b.d = t; b.r += Math.PI / 2; } b.r = ((b.r % Math.PI) + Math.PI) % Math.PI; return b; }
const vereinfache = (R, tol) => { if (R.length < 5) return R; let o = R; for (let k = 0; k < 40; k++) { let m = tol, j = -1; for (let i = 0; i < o.length; i++) { const a = o[(i + o.length - 1) % o.length], b = o[i], c = o[(i + 1) % o.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-6, h = Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / L; if (h < m) { m = h; j = i; } } if (j < 0 || o.length <= 4) break; o = o.filter((_, i) => i !== j); } return o; };
/* Weltgegend für Bauweise und Farben */
function gegend(la, lo) {
  const in_ = (a, b, c, d) => la >= a && la <= b && lo >= c && lo <= d;
  if (in_(63, 67.5, -25, -13)) return "island"; if (in_(49.8, 61, -11, 2) && !in_(49.8, 51.2, 1.6, 2)) return "brit"; if (in_(55, 72, 4, 32)) return "nord"; if (in_(36, 46.35, 6.6, 13.9) && !(la > 45.8 && lo < 8.6)) return "medi"; if (in_(45.4, 55, 5.5, 24)) return "mittel"; if (in_(43, 51.5, -5.5, 8)) return "frank"; if (in_(34.8, 47, -10, 30)) return "medi";
  if (in_(43, 78, 24, 180)) return "ost"; if (in_(24, 46, 128, 146)) return "japan"; if (in_(33, 39, 125, 130)) return "china"; if (in_(20, 54, 97, 135)) return "china"; if (in_(5, 37, 62, 97)) return "indien"; if (in_(-11, 23, 92, 142)) return "tropen"; if (in_(14, 43, -18, 63)) return "orient"; if (in_(-36, 16, -19, 52)) return "afrika"; if (in_(-56, 33, -118, -34)) return "latein"; if (in_(24, 78, -170, -50)) return "amerika"; if (la < -9 && (lo > 110 || lo < -120)) return "austral"; return "mittel"; }
const zuf = (a, b, s = 0) => { let h = Math.imul(Math.round(a * 1e5) | 0, 374761393) ^ Math.imul(Math.round(b * 1e5) | 0, 668265263) ^ Math.imul(s + 11, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
/* Anteil flacher Dächer bei Wohnhäusern je Gegend, Anteil eingeschossiger Häuser */
const FLACH = { mittel: 0.08, medi: 0.14, orient: 0.95, indien: 0.9, china: 0.6, tropen: 0.12, afrika: 0.12, latein: 0.42, amerika: 0.03, austral: 0.03, japan: 0.12, nord: 0.03, island: 0.05, brit: 0.02, ost: 0.05, frank: 0.05 }, EIN = { mittel: 0.2, medi: 0.35, orient: 0.35, indien: 0.35, china: 0.3, tropen: 0.6, afrika: 0.92, latein: 0.6, amerika: 0.5, austral: 0.8, japan: 0.12, nord: 0.3, island: 0.45, brit: 0.1, ost: 0.6, frank: 0.3 };
/* Arten: 0 Haus, 1 Bungalow, 2 klein (Garage, Schuppen), 3 Hof mit Innenhof, 4 Wohnblock, 5 Hochhaus, 6 Halle, 7 Kirche, 8 Moschee, 9 Tempel, 10 Stadthaus; Dach: 0 flach, 1 Giebel, 2 Walm */
function art(g, k, dichte, r, tag) {
  const q = art0(g, k, dichte, r, tag), f = tag && tag["roof:shape"]; if (tag && tag.man_made === "chimney" && g.h > 20) return { a: 12, h: g.h, d: 0 };
  if (f && q.a !== 5 && q.a !== 7 && q.a !== 8 && q.a !== 9 && q.a !== 11 && q.a !== 12) { const d = f === "flat" ? 0 : /hip|pyramid|mansard/.test(f) ? 2 : /gabl|gambrel|saltbox|skillion/.test(f) ? 1 : q.d; if (d !== q.d) { if (q.d && !d) q.h += 1.5; q.d = d; } } return q; }
function art0(g, k, dichte, r, tag) {
  const { A, b } = g, z = zuf(g.la, g.lo), z2 = zuf(g.la, g.lo, 5), t = tag && tag.building, lv = tag && +tag["building:levels"], bek = g.h && Math.abs(g.h - 5) > 0.01, fl = z2 < (FLACH[r] ?? 0.1); let H = bek ? g.h : lv ? lv * 3.1 : 0;
  if (tag && !H && +tag.height) H = +tag.height;
  if (g.kult) { const c = g.kult; return { a: c === "muslim" ? 8 : /buddh|shinto|taois|hindu|jain|sikh|confuc/.test(c) ? 9 : 7, h: Math.max(6, Math.min(16, 3.5 + Math.sqrt(A) * 0.36)), d: 1 }; }
  if (/^(garages?|carport|shed|roof|hut|greenhouse|allotment_house|toilets|service|cabin|kiosk)$/.test(t || "") && A < 160) return { a: 2, h: H || 2.6, d: A > 40 && z < 0.4 && !fl ? 1 : 0 };
  if (!H) {
    if (g.P.length > 1 && A > 380 && A < 3600 && b.w > 22 && b.w < 80 && b.d > 18 && dichte < 0.3 && /mittel|frank|nord|ost|medi/.test(r)) return { a: 3, h: 6, d: 1 };
    if (A < 30) return { a: 2, h: 2.3, d: 0 }; if (A < 62 && t !== "house" && t !== "detached" && !/afrika|indien|orient|latein|tropen/.test(r)) return { a: 2, h: 2.7, d: z < 0.45 && !fl ? 1 : 0 };
    if (/^(industrial|warehouse|retail|supermarket|commercial|hangar|farm_auxiliary|barn|sports_hall|manufacture)$/.test(t || "") || ((k === 9 || (k !== 8 && dichte < 0.12)) && A > 620) || A > 2600) return { a: 6, h: 6.2 + Math.min(6, Math.sqrt(A) / 22), d: A < 1600 && k !== 9 ? 1 : 0 };
    if (/^(apartments|dormitory|hotel|hospital)$/.test(t || "")) return { a: 4, h: 3.05 * (A > 420 ? 4 : 3), d: A < 520 && !fl ? 2 : 0 };
    if (dichte > 0.34) { const n = 2 + Math.round(Math.min(4, (dichte - 0.3) * 9 + z * 1.6)); return A > 700 ? { a: 4, h: n * 3.2, d: 0 } : { a: 10, h: n * 3.1, d: fl || r === "china" ? 0 : 1 }; }
    if (dichte > 0.2 && A > 120) { const n = 2 + (z > 0.55 ? 1 : 0); return { a: 10, h: n * 3, d: fl ? 0 : 1 }; }
    if (k !== 8 && A > 250 && dichte < 0.12) return { a: 0, h: 5.8, d: fl ? 0 : 1 };
    if (A > 760) return { a: 4, h: 9.2, d: fl ? 0 : 2 };
    if (A > 300) return b.w / b.d > 2.4 ? { a: 10, h: 5.8, d: fl ? 0 : 1 } : { a: 4, h: 8.6, d: fl ? 0 : 2 };
    const eb = z2 * 0.999 < (EIN[r] ?? 0.25) * (A > 150 ? 1.5 : 0.75) || (A > 170 && A / b.A < 0.84); return { a: eb ? 1 : 0, h: eb ? 2.9 : 5.3, d: fl ? 0 : r === "austral" || r === "amerika" && z < 0.5 || r === "medi" && z < 0.4 || A > 200 && z < 0.5 ? 2 : 1 };
  }
  if (H > 14 && A < 260 && H / Math.sqrt(A) > 2.4) { if (/chimney|silo|storage_tank/.test(t || "") || (k === 9 && g.allein && !g.h0 && A < 200 && H > 40 && H / Math.sqrt(A) > 5)) return { a: 12, h: H, d: 0 }; if (g.allein && !g.h0 && A < 260 && H > 24 && H / Math.sqrt(A) > 4.4 && !/amerika|china|japan|tropen|austral/.test(r)) return { a: 11, h: H, d: 1 }; if (g.turm && !g.h0) return { a: 11, h: H, d: 1 }; }
  if (H >= 34) return { a: 5, h: H, d: 0 }; if (H < 3.3 && A < 90) return { a: 2, h: H, d: 0 };
  if (H < 4.6) return { a: A > 500 ? 6 : 1, h: Math.min(H, 3.2), d: A > 500 || fl ? 0 : 1 };
  if (H < 10) { if (A > 900) return { a: 6, h: H, d: 0 }; if (A > 420) return { a: 4, h: H, d: fl ? 0 : 2 }; return { a: dichte > 0.3 ? 10 : 0, h: fl ? H : H * 0.66, d: fl ? 0 : z < 0.3 ? 2 : 1 }; }
  if (H < 17 && A < 700 && /mittel|frank|nord|medi|brit|ost/.test(r)) return { a: 10, h: H * 0.78, d: z < 0.35 ? 2 : 1 };
  return { a: 4, h: H, d: 0 };
}
const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
async function packe(u) {
  /* ohne eingebautes Packen: unverdichtete Blöcke im selben Format (größer, aber überall lesbar) */
  if (typeof CompressionStream === "undefined") { const n = Math.max(1, Math.ceil(u.length / 65535)), o = new Uint8Array(u.length + n * 5); let p = 0; for (let i = 0; i < n; i++) { const t = u.subarray(i * 65535, (i + 1) * 65535), l = t.length; o[p++] = i === n - 1 ? 1 : 0; o[p++] = l & 255; o[p++] = l >> 8; o[p++] = ~l & 255; o[p++] = (~l >> 8) & 255; o.set(t, p); p += l; } return b64(o); }
  const s = new Blob([u]).stream().pipeThrough(new CompressionStream("deflate-raw")); return b64(new Uint8Array(await new Response(s).arrayBuffer())); }
/* ---------- Alles zusammen: in Metern Ost und Nord um den Ort ---------- */
/* Linksverkehr (grobe Kästen je Land) */
const LINKS = [[49.8, 61, -11, 1.9], [24, 46, 128, 146], [-48, -9, 110, 180], [5, 37, 60.5, 92.7], [5.5, 20.5, 97.3, 105.7], [-11, 7.5, 95, 141.1], [-35, -17, 11.5, 33], [-27, 5, 29.3, 42], [22.1, 22.6, 113.5, 114.5], [34.5, 35.8, 32.2, 34.7], [35.7, 36.1, 14.1, 14.6], [17.6, 18.6, -78.5, -76.1], [1.8, 8.6, -61.4, -54]];
const linksverkehr = (la, lo) => LINKS.some((k) => la >= k[0] && la <= k[1] && lo >= k[2] && lo <= k[3]) && !(la > 9.9 && la < 23.5 && lo > 101.2 && lo < 109.5 && !(la < 20.5 && lo < 105.7 && la > 12.3));
const R_NAH = 640, R_FLAECHE = 1350, RINGE = (() => { const r = []; for (let d = 1000; d < 150000; d *= 1.068) r.push(Math.round(d)); return r; })();
const SUBF = { scrub: 14, heath: 14, shrubbery: 14, orchard: 15, vineyard: 15, park: 12, garden: 12, village_green: 12, golf_course: 12, recreation_ground: 12, allotments: 12, tundra: 14, beach: 7, dune: 7, glacier: 6, scree: 5, bare_rock: 5, plant_nursery: 15, parking: 9 }, LUF = { residential: 8, suburb: 8, quarter: 8, neighbourhood: 8, industrial: 9, commercial: 9, retail: 9, railway: 9, military: 9, garages: 9, quarry: 5, cemetery: 12, pitch: 16, playground: 12, stadium: 16, school: 8, university: 8, college: 8, kindergarten: 8, hospital: 8, bus_station: 9, dam: 9, zoo: 12, theme_park: 12, track: 16 };
const BR = { motorway: 11, trunk: 10, primary: 8.5, secondary: 7.5, tertiary: 6.5, minor: 5.6, service: 3.8, track: 2.6, path: 1.6, rail: 4, busway: 6, transit: 3.4 }, SA = { motorway: 0, trunk: 0, primary: 1, secondary: 1, tertiary: 2, minor: 3, service: 4, track: 5, path: 6, rail: 7, transit: 7, busway: 3 };
/* Linie genau an der Kachelkante abschneiden: dann treffen sich die Straßen beider Kacheln im selben Punkt */
function schneide(g) { const O = []; let c = []; const aus = () => { if (c.length > 2) O.push(c); c = []; }; for (let i = 0; i + 3 < g.length; i += 2) { let ax = g[i], ay = g[i + 1], bx = g[i + 2], by = g[i + 3], t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay; let ok = true; for (const [p, q] of [[-dx, ax], [dx, 1 - ax], [-dy, ay], [dy, 1 - ay]]) { if (p === 0) { if (q < 0) ok = false; } else { const r = q / p; if (p < 0) { if (r > t0) t0 = r; } else if (r < t1) t1 = r; } } if (!ok || t0 >= t1) { aus(); continue; } if (!c.length) c.push(ax + dx * t0, ay + dy * t0); else if (t0 > 0) { aus(); c.push(ax + dx * t0, ay + dy * t0); } c.push(ax + dx * t1, ay + dy * t1); if (t1 < 1) aus(); } aus(); return O; }
const i16 = (A) => new Uint8Array(Int16Array.from(A, (v) => Math.max(-32000, Math.min(32000, Math.round(v)))).buffer);
/* Wohin die Kamera zuerst schaut (Grad, 0 Norden): auf Berge, Wasser, Türme und Häuser, möglichst mit der Sonnenseite vor sich,
   nicht gegen einen Hang oder Wald. Das Schönste rückt etwas nach rechts, links steht der Text */
function richtung(G, B, T, um, la, h0, fh, NS) {
  const F = 620, sst = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  let fl = 0; for (const g of G) if (g.d < 350) fl += g.A; const dicht = fl / (Math.PI * 350 * 350), hs = dicht > 0.34 ? 13 : dicht > 0.2 ? 9 : 6.5, Q = G.map((g) => [g.b.u, g.b.v, Math.sqrt(g.A), g.h && Math.abs(g.h - 5) > 0.01 ? g.h : g.A < 60 ? 3 : hs, g.A]);
  const S = Q.filter((q) => Math.hypot(q[0], q[1]) < 2200).sort((a, b) => a[3] - b[3]), su = S.reduce((s, q) => s + q[4], 0); let hoch = 6, s0 = 0; for (const q of S) { s0 += q[4]; if (s0 > su * 0.72) { hoch = q[3]; break; } }
  const d = Math.min(660, 232 + Math.max(0, hoch - 8) * 4.2), e = d * 0.33 + 3 + Math.min(60, Math.max(0, hoch - 8) * 0.35), w = d * 0.944, sonne = la >= 0 ? 180 : 0, sg = sst(4, 24, Math.abs(la));
  /* Horizont: je Grad der höchste Winkel */
  const R = []; for (let a = 0; a < 360; a++) { let m = -9; RINGE.forEach((r, k) => { const v = Math.atan((fh[k * NS + a] - e - senk(r)) / r) / RAD; if (v > m) m = v; }); R.push(m); }
  let b = null; for (let th = 0; th < 360; th += 10) {
    const st = Math.sin(th * RAD), ct = Math.cos(th * RAD), cx = -st * w, cy = -ct * w; let mx = -9, sm = 0; for (let q = -16; q <= 16; q++) { const r = R[(th + q + 360) % 360]; sm += Math.max(0, r); if (r > mx) mx = r; }
    const berg = 1 - Math.exp(-Math.max(0, 0.6 * mx + 0.4 * sm / 33 - 0.35) / 1.5), so = 0.5 + ((1 + Math.cos((th - sonne) * RAD)) / 2 - 0.5) * sg;
    let zu = 0; for (let f = 0; f < 0.95; f += 0.1) { const p = um(cx * (1 - f), cy * (1 - f)); if (T.H(p[0], p[1], 11) - h0 > e + (4 - e) * f) zu++; }
    let wa = 0, wd = 0, n = 0, nw = 0; for (let f = 0.34; f < 2.2; f *= 1.13) for (let q = -5; q <= 5; q++) { const a = (th + q * 2.8) * RAD, p = um(cx + Math.sin(a) * w * f, cy + Math.cos(a) * w * f), k = B.klasse(p[0], p[1], 14) & 15, g = f < 0.95 ? 1.4 : 0.8; n += g; if (k === 4) wa += g; if (f < 0.98) { nw++; if (k === 1) wd++; } } wa /= n; wd /= nw;
    let px = 0, tu = 0, vor = 0; for (const g of Q) { const v = (g[0] - cx) * st + (g[1] - cy) * ct, u = (g[0] - cx) * ct - (g[1] - cy) * st; if (v < w * 0.36 || v > w * 5 || Math.abs(u) > v * 0.29) continue; const p = F / v; px += Math.min(1200, g[2] * g[3] * p * p); if (v < w * 0.8 && g[3] > e * 0.9) vor += g[2] * p; tu = Math.max(tu, (g[3] - e) * p); }
    const sky = 1 - Math.exp(-Math.max(0, tu) / 45), W = 1.25 * berg + so + 0.75 * (wa > 0.7 ? 0.35 : 1 - Math.exp(-wa / 0.12)) + 0.8 * (1 - Math.exp(-px / 9000)) + 0.55 * sky - 1.1 * wd - 0.35 * zu - Math.min(0.8, vor / 260);
    if (!b || W > b.W) b = { W, th, berg, sky };
  }
  let az = null, m = 0; const st = Math.sin(b.th * RAD), ct = Math.cos(b.th * RAD);
  if (b.sky > 0.35) for (const g of Q) { const v = (g[0] + st * w) * st + (g[1] + ct * w) * ct, u = (g[0] + st * w) * ct - (g[1] + ct * w) * st; if (v < w * 0.36 || v > w * 2.5 || Math.abs(u) > v * 0.42) continue; const y = (g[3] - e) / v; if (y > m) { m = y; az = Math.atan2(u, v) / RAD; } }
  else if (b.berg > 0.3) for (let q = -20; q <= 20; q++) { const r = R[(b.th + q + 360) % 360]; if (r > m) { m = r; az = q; } }
  if (az == null) return b.th; const gr = b.sky > 0.35 ? 15 : 9; return Math.round((b.th + Math.max(-gr, Math.min(gr, az - 5.5)) + 360) % 360 * 10) / 10;
}
async function welt(hol, lies, la, lo) {
  const T = Hoehe(lies), B = Boden(hol), cl = Math.cos(la * RAD), r = gegend(la, lo), L = (a, b) => [(b - lo) * 111320 * cl, (a - la) * 111200], um = (x, y) => [la + y / 111200, lo + x / 111320 / cl];
  /* Höhen: fein rund um den Ort (Gitter), dann Ringe bis zum Horizont. Karte: rund um den Ort genau, weiter weg nur Flächen.
     Die beiden kommen von verschiedenen Anbietern, deshalb gleichzeitig */
  const NG = 65, DG = 34, hg = [], PG = [], P14 = []; for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) PG.push(um((i - (NG - 1) / 2) * DG, (j - (NG - 1) / 2) * DG)); for (let a = 0; a < 360; a += 10) for (let d = 0; d <= R_FLAECHE; d += 225) P14.push(ziel(la, lo, a, d));
  const NS = 360, fh = [], fk = new Uint8Array(NS * RINGE.length), Z = (d) => (d < 6000 ? 11 : d < 26000 ? 9 : 7), ZB = (d) => (d < 1500 ? 14 : d < 5200 ? 12 : 10), PF = { 11: [], 9: [], 7: [] }, PB = { 14: [], 12: [], 10: [] };
  for (const d of RINGE) for (let a = 0; a < NS; a++) { const p = ziel(la, lo, a, d); PF[Z(d)].push(p); if (d < 42000) PB[ZB(d)].push(p); }
  await Promise.all([(async () => { await B.lade(14, P14); await B.lade(12, PB[12]); await B.lade(10, PB[10]); })(), (async () => { await T.lade(11, PG.concat(PF[11])); await T.lade(9, PF[9]); await T.lade(7, PF[7]); })()]);
  const h0 = T.H(la, lo, 11); for (const p of PG) hg.push((T.H(p[0], p[1], 11) - h0) * 10);
  RINGE.forEach((d, k) => { for (let a = 0; a < NS; a++) { const p = ziel(la, lo, a, d); fh.push(T.H(p[0], p[1], Z(d)) - h0); if (d < 42000) fk[k * NS + a] = B.klasse(p[0], p[1], ZB(d)); } });
  /* Häuser */
  const G = []; let zahl = 0; const HU = []; for (const [k, t] of B.M) { if (!t || !k.startsWith("14/") || !t.L.building) continue; const [, X, Y] = k.split("/").map(Number); for (const f of t.L.building) { if (f.t !== 3) continue; for (const V of vielecke(f.g)) { const q = V[0]; let cx = 0, cy = 0, n = 0; for (let i = 0; i + 3 < q.length; i += 2) { cx += q[i]; cy += q[i + 1]; n++; } cx /= n; cy /= n; if (cx < 0 || cx >= 1 || cy < 0 || cy >= 1) continue; const m = L(kla(Y + cy, 14), klo(X + cx, 14)), d = Math.hypot(m[0], m[1]); if (d > 2400) continue; zahl++;
    const P = V.map((q) => { const o = []; for (let i = 0; i + 3 < q.length; i += 2) o.push(L(kla(Y + q[i + 1], 14), klo(X + q[i], 14))); return o; }); const A = Math.abs(flaeche(P[0])) - P.slice(1).reduce((s, q) => s + Math.abs(flaeche(q)), 0); if (A < 9) continue; const b = kasten(P[0]); if (!b) continue; (f.p.hide_3d ? HU : G).push({ P, A, b, h: f.p.render_height || 0, h0: f.p.render_min_height || 0, la: kla(Y + cy, 14), lo: klo(X + cx, 14), d }); } } }
  for (const h of HU) { let m = 1e9; const q = h.b.w * 0.5; for (const g of G) if (Math.abs(g.b.v - h.b.v) < q && Math.hypot(g.b.u - h.b.u, g.b.v - h.b.v) < q && g.h0 < m) m = g.h0; if (m > 4) { h.h = Math.min(h.h || 5, m); h.h0 = 0; G.push(h); } }
  const GK = 0.0022, gt = new Map(); for (const g of G) { const k = Math.floor(g.la / GK) + "/" + Math.floor(g.lo / GK * cl); gt.set(k, (gt.get(k) || 0) + g.A); } const zelle = (GK * 111200) ** 2, dicht = (g) => { let s = 0, n = 0; const y = Math.floor(g.la / GK), x = Math.floor(g.lo / GK * cl); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const w = i || j ? 1 : 2; s += w * (gt.get((y + i) + "/" + (x + j)) || 0); n += w; } return s / n / zelle; };
  const abst = (R, x, y) => { let d = 1e9, inn = false; for (let i = 0, n = R.length, j = n - 1; i < n; j = i++) { const a = R[j], b = R[i], dx = b[0] - a[0], dy = b[1] - a[1], q = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(a[0] + dx * q - x, a[1] + dy * q - y)); if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inn = !inn; } return inn ? 0 : d; };
  const PW = new Map(); for (const [k, t] of B.M) { if (!t || !k.startsWith("14/")) continue; const [, X, Y] = k.split("/").map(Number); for (const f of t.L.poi || []) if (f.p.class === "place_of_worship" && f.t === 1) { const x = f.g[0][0], y = f.g[0][1]; if (x < 0 || x >= 1 || y < 0 || y >= 1) continue; const p = L(kla(Y + y, 14), klo(X + x, 14)); PW.set(Math.round(p[0] / 4) + "/" + Math.round(p[1] / 4), [p, f.p]); } }
  for (const [p, q] of PW.values()) { let b = null, bq = 1e9; for (const g of G) { if (Math.abs(g.b.v - p[1]) > g.b.w + 6 || Math.abs(g.b.u - p[0]) > g.b.w + 6) continue; const d = abst(g.P[0], p[0], p[1]); if (d > 4) continue; const w = d * 1000 + g.A * (g.h0 ? 50 : 1); if (w < bq) { bq = w; b = g; } } if (b && !b.kult && !G.some((g) => g.kult && Math.hypot(g.b.u - b.b.u, g.b.v - b.b.v) < 30)) b.kult = q.subclass || "christian"; }
  for (const g of G) if (g.h > 24 && g.A < 260) g.allein = !G.some((q) => q !== g && q.h > g.h * 0.5 && Math.hypot(q.b.u - g.b.u, q.b.v - g.b.v) < 55); const KI = G.filter((g) => g.kult); for (const g of G) if (g.h > 14 && g.A < 230) g.turm = g.h / Math.sqrt(g.A) > 2.9 && KI.some((q) => q !== g && Math.hypot(q.b.u - g.b.u, q.b.v - g.b.v) < 45) && !G.some((q) => q !== g && q.h > g.h * 0.8 && Math.hypot(q.b.u - g.b.u, q.b.v - g.b.v) < 32);
  const HA = []; for (const g of G) { const q = art(g, B.klasse(g.la, g.lo, 14) & 15, dicht(g), r), nah = g.d < R_NAH; if (!nah && !(q.h > 21 || g.d < 1150 && g.A > 60)) continue; const { u, v } = g.b, P = (nah ? vereinfache(g.P[0], 0.7) : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const c = Math.cos(g.b.r), s = Math.sin(g.b.r), x = a * g.b.w / 2, y = b * g.b.d / 2; return [u + x * c - y * s, v + x * s + y * c]; })).map((p) => [Math.round((p[0] - u) * 10), Math.round((p[1] - v) * 10)]).flat(); HA.push([q.a, g.h0 > 0 ? 0 : q.d, Math.floor(zuf(g.la, g.lo, 9) * 100), Math.round(q.h * 10), Math.round((g.h0 || 0) * 10), Math.round(u * 10), Math.round(v * 10), Math.round((g.b.r * 1000)), Math.round(g.b.w * 10), Math.round(g.b.d * 10), nah ? 1 : 0, P]); }
  HA.sort((a, b) => Math.hypot(a[5], a[6]) - Math.hypot(b[5], b[6]));
  /* Straßen, Wege, Bahn: Linien mit Klasse, Breite, Einbahn, Brücke oder Tunnel */
  const ST = [], ein = (P, R) => { const O = []; let c = []; for (let i = 0; i < P.length; i++) { const inn = Math.hypot(P[i][0], P[i][1]) < R || (i && Math.hypot(P[i - 1][0], P[i - 1][1]) < R) || (i + 1 < P.length && Math.hypot(P[i + 1][0], P[i + 1][1]) < R); if (inn) c.push(P[i]); else { if (c.length > 1) O.push(c); c = []; } } if (c.length > 1) O.push(c); return O; };
  for (const [k, t] of B.M) { if (!t || !k.startsWith("14/")) continue; const [, X, Y] = k.split("/").map(Number), LL = (g) => { const p = []; for (let i = 0; i < g.length; i += 2) p.push(L(kla(Y + g[i + 1], 14), klo(X + g[i], 14))); return p; };
    for (const f of t.L.transportation || []) { if (f.t !== 2 || BR[f.p.class] == null) continue; const s = SA[f.p.class], tun = f.p.brunnel === "tunnel"; if (tun && (s > 4 && s !== 7 || f.p.class === "transit")) continue; const fern = s <= 2 || s === 7; for (const g0 of f.g) for (const g of schneide(g0)) for (const P of ein(LL(g), fern ? R_FLAECHE : 900)) ST.push([s, Math.round((f.p.ramp ? 5 : BR[f.p.class]) * (f.p.oneway && s < 3 ? 0.8 : 1) * 10), f.p.oneway || 0, tun ? 2 : f.p.brunnel === "bridge" ? 1 : 0, -1, P.flatMap((p) => [Math.round(p[0] * 10), Math.round(p[1] * 10)])]); } }
  /* Flächen */
  const FL = [], WA = [], drin = (P) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } return x0 < R_FLAECHE && x1 > -R_FLAECHE && y0 < R_FLAECHE && y1 > -R_FLAECHE; };
  for (const [k, t] of B.M) { if (!t || !k.startsWith("14/")) continue; const [, X, Y] = k.split("/").map(Number), RR = (V) => V.map((g) => { const p = []; for (let i = 0; i + 3 < g.length; i += 2) p.push(L(kla(Y + g[i + 1], 14), klo(X + g[i], 14))); return p; }), rein = (f, c, Z) => { for (const V of vielecke(f.g)) { const P = RR(V); if (!drin(P[0])) continue; Z.push([c, ...P.map((q) => vereinfache(q, 0.9)).filter((q) => q.length > 2).map((q) => q.flatMap((p) => [Math.round(p[0]), Math.round(p[1])]))]); } };
    for (const f of t.L.landuse || []) if (f.t === 3 && LUF[f.p.class]) rein(f, LUF[f.p.class], FL); for (const f of t.L.landcover || []) if (f.t === 3) { const c = SUBF[f.p.subclass] || LC[f.p.class]; if (c) rein(f, c, FL); } for (const f of t.L.water || []) if (f.t === 3 && f.p.brunnel !== "tunnel") rein(f, f.p.class === "swimming_pool" ? 1 : 0, WA); }
  const rang = { 8: 0, 9: 1, 3: 2, 14: 2, 2: 3, 12: 3, 15: 4, 11: 4, 7: 5, 5: 5, 16: 6, 1: 7, 6: 8 }; FL.sort((a, b) => (rang[a[0]] || 0) - (rang[b[0]] || 0));
  const te = new TextEncoder(), j = (x) => packe(te.encode(JSON.stringify(x))); const fd = i16(fh);
  return { la, lo, h: Math.round(h0), th: richtung(G, B, T, um, la, h0, fh, NS), r, links: linksverkehr(la, lo) ? 1 : 0, zahl, NG, DG, NS, ringe: RINGE, hg: await packe(i16(hg)), fh: await packe(fd), fk: await packe(fk), H: await j(HA), S: await j(ST), F: await j([FL, WA]), info: [HA.length, HA.filter((h) => h[10]).length, ST.length, FL.length, WA.length] };
}
/* ---------- Holen: höchstens 4 gleichzeitig je Anbieter, ein Fehlschlag wird einmal wiederholt ---------- */
const KARTE = "https://tiles.openfreemap.org/planet", HOEHEN = "https://tiles.mapterhorn.com/";
/* Ersatz, falls Mapterhorn nicht antwortet: die Höhen von Mapzen bei Amazon (Kacheln mit 256 × 256 Punkten, dafür eine Stufe feiner) */
const HOEHEN2 = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/";
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const reihe = (k) => { let an = 0; const Q = [], los = () => { while (an < k && Q.length) { const [f, ja, nein] = Q.shift(); an++; f().then(ja, nein).finally(() => { an--; los(); }); } }; return (f) => new Promise((ja, nein) => { Q.push([f, ja, nein]); los(); }); };
const RK = reihe(4), RH = reihe(4); let vorlage = null;
/* luecke: eine Kachel fehlte wegen eines Netzfehlers (nicht, weil es sie nicht gibt): dann wird das Ergebnis nicht für immer gemerkt */
async function holen(url, S) {
  for (let i = 0; ; i++) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 25000);
    try {
      const r = await fetch(url, { signal: ac.signal, credentials: "omit", referrerPolicy: "origin" }); if (r.status === 404 || r.status === 204 || r.status === 410) return null; if (!r.ok) throw new Error(String(r.status));
      const b = new Uint8Array(await r.arrayBuffer()); S.gut++; S.kb += b.length / 1024; return b.length ? b : null;
    } catch (e) { if (i || S.aus) { S.schlecht++; if (S.schlecht > 5 || !S.gut) throw new Error("Netz: " + (e && e.message || e)); S.luecke = 1; return null; } await warte(/^(429|5)/.test(e && e.message) ? 4000 : 1200); }
    finally { clearTimeout(tm); }
  }
}
const adresse = () => vorlage || (vorlage = RK(async () => { const r = await fetch(KARTE, { credentials: "omit" }); if (!r.ok) throw new Error("Karte " + r.status); const j = await r.json(), u = j && j.tiles && j.tiles[0]; if (!u || !/^https:\/\/tiles\.openfreemap\.org\//.test(u)) throw new Error("Karte: Adresse"); return u; }).catch((e) => { vorlage = null; throw e; }));
/* Klima der letzten 12 Monate am Ort (Open-Meteo): Monatsmittel und Niederschlag im Jahr, für Jahreszeit, Bäume und Schneegrenze. Ohne Antwort: grob aus Breitengrad und Höhe */
async function klima(la, lo, h, r) {
  const tag = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10), ac = new AbortController(), tm = setTimeout(() => ac.abort(), 15000);
  try {
    const q = await fetch("https://archive-api.open-meteo.com/v1/archive?latitude=" + la.toFixed(2) + "&longitude=" + lo.toFixed(2) + "&start_date=" + tag(371) + "&end_date=" + tag(7) + "&daily=temperature_2m_mean,precipitation_sum&timezone=GMT", { signal: ac.signal, credentials: "omit" }), j = q.ok ? await q.json() : null, D = j && j.daily, S = Array(12).fill(0), N = Array(12).fill(0); let p = 0;
    if (D && D.time) { D.time.forEach((t, i) => { const m = +t.slice(5, 7) - 1, T = D.temperature_2m_mean[i]; if (T != null) { S[m] += T; N[m]++; } p += D.precipitation_sum[i] || 0; }); if (N.every((n) => n > 5)) return { mt: S.map((s, i) => Math.round(s / N[i] * 10) / 10), nj: Math.round(p) }; }
  } catch (e) {} finally { clearTimeout(tm); }
  const an = (T) => { const b = Math.abs(la); let i = 0; while (i < T.length - 2 && b > T[i + 1][0]) i++; return T[i][1] + (T[i + 1][1] - T[i][1]) * (b - T[i][0]) / (T[i + 1][0] - T[i][0]); }, M = an([[0, 26.5], [15, 26.5], [25, 23.5], [35, 17], [45, 11], [55, 6], [65, -1], [75, -10], [90, -20]]) - 0.0058 * h, A = an([[0, 1], [10, 2], [23, 5], [35, 9], [45, 10], [55, 11], [65, 15], [90, 16]]) * (la < 0 ? 0.55 : 1);
  return { mt: Array.from({ length: 12 }, (_, i) => Math.round((M + A * Math.cos((i - (la < 0 ? 0.3 : 6.3)) / 12 * 2 * Math.PI)) * 10) / 10), nj: r === "orient" ? 150 : 800, ks: 1 };
}
async function rechne(la, lo) {
  const S = { gut: 0, schlecht: 0, luecke: 0, kb: 0 }, SH = { gut: 0, schlecht: 0, luecke: 0, kb: 0 }, u = await adresse(), t0 = Date.now();
  const hol = (k) => { const [, z, x, y] = k.split("/"); return RK(() => holen(u.replace("{z}", z).replace("{x}", x).replace("{y}", y), S)); };
  let ersatz = false; const lies = async (k) => {
    if (!ersatz) try { const b = await RH(() => holen(HOEHEN + k.slice(2) + ".webp", SH)); if (!b) return null; const w = webp(b); if (w.w !== 512 || w.h !== 512) throw new Error("Höhen: Größe"); const F = new Float32Array(262144), D = w.D; for (let i = 0; i < 262144; i++) { const c = D[i]; F[i] = (c >>> 16 & 255) * 256 + (c >>> 8 & 255) + (c & 255) / 256 - 32768; } return F; } catch (e) { ersatz = true; SH.gut = SH.schlecht = SH.luecke = 0; }
    const [, z, x, y] = k.split("/").map(Number), F = new Float32Array(262144); let da = 0;
    await Promise.all([0, 1, 2, 3].map(async (q) => { const u = q & 1, v = q >> 1, b = await RH(() => holen(HOEHEN2 + (z + 1) + "/" + (x * 2 + u) + "/" + (y * 2 + v) + ".png", SH)); if (!b) return; const p = await png(b), D = p.d; if (p.w !== 256 || p.n < 3) throw new Error("Höhen: Größe"); da++; for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const o = (j * 256 + i) * p.n; F[(j + v * 256) * 512 + i + u * 256] = Math.max(0, D[o] * 256 + D[o + 1] + D[o + 2] / 256 - 32768); } }));
    return da ? F : null;
  };
  const o = await welt(hol, lies, la, lo); Object.assign(o, await klima(la, lo, o.h, o.r)); o.v = 1; o.z = Date.now(); if (S.luecke || SH.luecke) o.luecke = 1; o.info.push(Math.round(S.kb + SH.kb), Date.now() - t0); return o;
}
self.onmessage = async (e) => {
  const m = e.data || {};
  try { const o = await rechne(+m.la, +m.lo); self.postMessage({ id: m.id, ok: true, t: JSON.stringify(o) }); }
  catch (x) { self.postMessage({ id: m.id, ok: false, err: String(x && x.message || x).slice(0, 200) }); }
};
