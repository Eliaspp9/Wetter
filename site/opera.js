/* ============ Europa-Radar direkt von EUMETNET OPERA (seit 12.12.2026) ============
   Das gemeinsame Radarbild der europäischen Wetterdienste (CIRRUS, größte Reflektivität, 1 km, alle 5 Minuten), frei und
   ohne Anmeldung als Cloud-Optimized GeoTIFF in einem öffentlichen Speicher (openradar-24h, die letzten 24 Stunden,
   Lizenz CC BY 4.0). Ein neues Bild ist etwa 4 Minuten nach seiner Zeit da (gemessen am 12.12.2026); LibreWXR, das bisher
   verwendet wurde, nimmt dieselben Daten, bietet sie aber nur alle 10 Minuten und später an.
   Gelesen werden nur die Kacheln (512 x 512 Punkte) über dem Raster der App (site/pack.js), mit Bereichsabfragen: etwa
   0,2 bis 0,5 MB statt 2,5 MB je Bild.
   Aufbau der Datei: Lambert-flächentreu (Mitte 55° N, 10° O, WGS84), 3800 x 4400 Punkte zu 1 km, je Punkt zwei Zahlen
   (float32): dBZ (NaN = gemessen, aber kein Echo; -9999000 = außerhalb der Radare) und eine Güte (0 bis 1), die hier
   nicht gebraucht wird.
   Ergebnis wie snDecode (site/nowcast.js): Regen in mm/h je Zelle (Z = 200 R^1,6, ab 5 dBZ) und ob die Zelle Daten hat. */
import { G, AT_CS } from "./pack.js";

const S3 = "https://s3.r1.cloud.eumetsat.int/openradar-24h/";
export const OP_STEP = 300;
const p2 = (n) => (n < 10 ? "0" : "") + n;
export function opUrl(t) {
  const d = new Date(t * 1000), Y = d.getUTCFullYear(), M = p2(d.getUTCMonth() + 1), D = p2(d.getUTCDate());
  return S3 + Y + "/" + M + "/" + D + "/OPERA/COMP/OPERA@" + Y + M + D + "T" + p2(d.getUTCHours()) + p2(d.getUTCMinutes()) + "@0@DBZH.tiff";
}

/* Lambert-flächentreu auf dem Ellipsoid (Snyder 1987, S. 187), Ergebnis in Metern mit Verschiebung wie in der Datei */
const A = 6378137, F = 1 / 298.257223563, E2 = 2 * F - F * F, E = Math.sqrt(E2), RAD = Math.PI / 180;
const qf = (s) => (1 - E2) * (s / (1 - E2 * s * s) - (1 / (2 * E)) * Math.log((1 - E * s) / (1 + E * s)));
const QP = qf(1), RQ = A * Math.sqrt(QP / 2);
function laeaInit(la0, lo0) {
  const s1 = Math.sin(la0 * RAD), b1 = Math.asin(qf(s1) / QP), m1 = Math.cos(la0 * RAD) / Math.sqrt(1 - E2 * s1 * s1);
  return { lo0, sb1: Math.sin(b1), cb1: Math.cos(b1), D: (A * m1) / (RQ * Math.cos(b1)) };
}
function laea(P, la, lo) {
  const b = Math.asin(qf(Math.sin(la * RAD)) / QP), sb = Math.sin(b), cb = Math.cos(b), dl = (lo - P.lo0) * RAD;
  const B = RQ * Math.sqrt(2 / (1 + P.sb1 * sb + P.cb1 * cb * Math.cos(dl)));
  return [B * P.D * cb * Math.sin(dl), (B / P.D) * (P.cb1 * sb - P.sb1 * cb * Math.cos(dl))];
}
export const opLaea = (la, lo, h) => { const P = laeaInit(h.la0, h.lo0), [x, y] = laea(P, la, lo); return [h.fe + x, h.fn + y]; };

/* Kopf der Datei lesen (die ersten 16 KB): Größe, Kacheln, Lage */
async function head(h, url) {
  const r = await h.tfetch(url, 12000, { Range: "bytes=0-16383" }, true);
  if (r.status === 404 || r.status === 403) return null;
  if (!r.ok) throw new Error("OPERA " + r.status);
  const b = new Uint8Array(await r.arrayBuffer()), dv = new DataView(b.buffer), le = b[0] === 0x49;
  if (!le && b[0] !== 0x4d) throw new Error("OPERA kein TIFF");
  const g16 = (o) => dv.getUint16(o, le), g32 = (o) => dv.getUint32(o, le);
  let T = {};
  const rd = (ifd) => { const n = g16(ifd), X = {}; for (let i = 0; i < n; i++) { const o = ifd + 2 + i * 12; X[g16(o)] = { typ: g16(o + 2), cnt: g32(o + 4), off: o + 8 }; } return [X, g32(ifd + 2 + n * 12)]; };
  const arr = (t) => {
    const x = T[t];
    if (!x) return null;
    const sz = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 }[x.typ], base = x.cnt * sz <= 4 ? x.off : g32(x.off);
    if (base + x.cnt * sz > b.length) throw new Error("OPERA Kopf zu groß");
    const out = [];
    for (let i = 0; i < x.cnt; i++) { const o = base + i * sz; out.push(x.typ === 3 ? g16(o) : x.typ === 4 ? g32(o) : x.typ === 12 ? dv.getFloat64(o, le) : b[o]); }
    return out;
  };
  let [T0, nxt] = rd(g32(4));
  T = T0;
  const W = arr(256)[0], H = arr(257)[0], tw = arr(322)[0], th = arr(323)[0], spp = (arr(277) || [1])[0], comp = arr(259)[0];
  const bps = arr(258), sf = arr(339) || [1], scale = arr(33550), tie = arr(33922), keys = arr(34735), dbl = arr(34736) || [];
  if (comp !== 8 || bps[0] !== 32 || sf[0] !== 3 || (arr(284) || [1])[0] !== 1) throw new Error("OPERA Format");
  /* Mitte und Verschiebung der Projektion aus den GeoTIFF-Schlüsseln */
  const gk = {};
  for (let i = 4; i + 3 < keys.length; i += 4) gk[keys[i]] = keys[i + 1] === 34736 ? dbl[keys[i + 3]] : keys[i + 3];
  /* 3088 = Länge der Mitte, 3089 = Breite der Mitte (GeoTIFF), 3082/3083 = Verschiebung */
  const lo0 = gk[3088], la0 = gk[3089], fe = gk[3082] || 0, fn = gk[3083] || 0;
  if (gk[3075] !== 10 || !isFinite(la0) || !isFinite(lo0)) throw new Error("OPERA Projektion");
  /* Stufen: volle Auflösung (1 km) und die Übersichten der Datei (2, 4, 8, 16 km), für die Karte herausgezoomt */
  const L = [{ W, H, tw, th, off: arr(324), cnt: arr(325), nx: Math.ceil(W / tw), f: 1 }];
  for (let k = 0; nxt && nxt + 2 < b.length && k < 6; k++) {
    try {
      [T, nxt] = rd(nxt);
      const w = arr(256)[0], hh = arr(257)[0], t2 = arr(322)[0], t3 = arr(323)[0];
      if (t2 !== tw || t3 !== th || (arr(277) || [1])[0] !== spp) break;
      L.push({ W: w, H: hh, tw, th, off: arr(324), cnt: arr(325), nx: Math.ceil(w / tw), f: W / w });
    } catch (e) { break; }
  }
  return { W, H, tw, th, spp, off: L[0].off, cnt: L[0].cnt, sx: scale[0], sy: scale[1], x0: tie[3], y0: tie[4], la0, lo0, fe, fn, nx: L[0].nx, L };
}

/* Lage der Zellen der App in der Datei (einmal je Lage der Datei gerechnet): je Zelle 4 Punkte (Viertel der Zelle) */
let MAP = null;
function cellMap(hd) {
  const k = [hd.la0, hd.lo0, hd.fe, hd.fn, hd.sx, hd.sy, hd.x0, hd.y0, hd.W, hd.H, hd.tw].join();
  if (MAP && MAP.k === k) return MAP;
  const P = laeaInit(hd.la0, hd.lo0), W = G.W, H = G.H, idx = new Int32Array(W * H * 4), tiles = new Set();
  const im = (my) => (Math.atan(Math.exp((my * Math.PI) / 180)) * 360) / Math.PI - 90;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let q = 0; q < 4; q++) {
    const lo = G.lo0 + (x + 0.25 + 0.5 * (q & 1)) * AT_CS, la = im(G.yT - (y + 0.25 + 0.5 * (q >> 1)) * AT_CS);
    const [X, Y] = laea(P, la, lo), c = Math.floor((hd.fe + X - hd.x0) / hd.sx), r = Math.floor((hd.y0 - (hd.fn + Y)) / hd.sy);
    const o = (y * W + x) * 4 + q;
    if (c < 0 || r < 0 || c >= hd.W || r >= hd.H) { idx[o] = -1; continue; }
    idx[o] = r * hd.W + c;
    tiles.add(Math.floor(r / hd.th) * hd.nx + Math.floor(c / hd.tw));
  }
  MAP = { k, idx, tiles: [...tiles].sort((a, b) => a - b) };
  return MAP;
}
const GRZ = (z) => Math.pow(Math.pow(10, z / 10) / 200, 0.625);
/* ab 8 dBZ (etwa 0,12 mm/h) als Niederschlag: im Vergleich mit GeoSphere (INCA, mit Regenmessern) am 11./12.12.2026 an 6
   Zeitpunkten am besten getroffen (5, 8, 10 und 13 dBZ verglichen; Unterschiede klein). LibreWXR traf schlechter
   (Regen ab 0,5 mm/h: CSI 0,32 bis 0,41 gegen 0,34 bis 0,42 direkt) und zeigte zu wenig Fläche. */
const ZMIN = 8;

/* ein Bild (Zeit t, Sekunden) lesen; null, wenn es (noch) nicht da ist */
export async function opDecode(h, t) {
  const url = opUrl(t), hd = await head(h, url);
  if (!hd) return null;
  const M = cellMap(hd), bytes = hd.tw * hd.th * hd.spp * 4;
  /* Kacheln holen: nebeneinander liegende in einer Abfrage */
  const runs = [];
  for (const k of M.tiles) { const a = hd.off[k], n = hd.cnt[k], L = runs[runs.length - 1]; if (L && a === L.e && a + n - L.a < 2e6) { L.e = a + n; L.k.push(k); } else runs.push({ a, e: a + n, k: [k] }); }
  const T = new Map();
  await Promise.all(runs.map(async (u) => {
    const r = await h.tfetch(url, 20000, { Range: "bytes=" + u.a + "-" + (u.e - 1) }, true);
    if (r.status !== 206 && r.status !== 200) throw new Error("OPERA Kachel " + r.status);
    const all = new Uint8Array(await r.arrayBuffer());
    if (all.length < u.e - u.a) throw new Error("OPERA Kachel kurz");
    await Promise.all(u.k.map(async (k) => {
      const s = hd.off[k] - u.a, raw = all.subarray(s, s + hd.cnt[k]);
      const d = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
      if (d.length < bytes) throw new Error("OPERA Kachel kaputt");
      T.set(k, new Float32Array(d.buffer, d.byteOffset, bytes / 4));
    }));
  }));
  const WH = G.W * G.H, R = new Float32Array(WH), has = new Uint8Array(WH), nx = hd.nx, tw = hd.tw, th = hd.th, sp = hd.spp, Wd = hd.W;
  let nData = 0;
  for (let i = 0; i < WH; i++) {
    let s = 0, c = 0;
    for (let q = 0; q < 4; q++) {
      const p = M.idx[i * 4 + q];
      if (p < 0) continue;
      const r = (p / Wd) | 0, cc = p - r * Wd, tl = T.get(((r / th) | 0) * nx + ((cc / tw) | 0));
      if (!tl) continue;
      const z = tl[((r % th) * tw + (cc % tw)) * sp];
      /* -9999000: außerhalb der Radare (keine Daten); NaN: gemessen, aber kein Echo (trocken); sonst dBZ */
      if (z < -1e5) continue;
      c++;
      if (z >= ZMIN) s += GRZ(z);
    }
    if (c >= 2) { R[i] = s / c; has[i] = 1; nData++; }
  }
  if (nData < WH * 0.3) return null;
  /* sh: Anteil des Rasters mit Radardaten (im Normalfall 1) */
  return { R, has, t, sh: nData / WH };
}

/* ============ Kaputte Bilder erkennen (seit 23.12.2026) ============
   Manchmal fehlen im gemeinsamen Bild die meisten Radare, obwohl die Datei pünktlich da ist: am 23.12.2026 von 8:35 bis
   9:35 Uhr UTC hatten nur 16 % der sonst abgedeckten Fläche Daten, und die Karte sah aus, als würde es fast nirgends regnen
   (LibreWXR nimmt dieselben Bilder und war genauso leer). Geprüft wird der Anteil der Punkte mit Radardaten in ganz
   Europa, aus der gröbsten Übersicht der Datei (16 km, eine Kachel). Er ist sonst sehr gleichmäßig: in 23 Stunden
   (276 Bilder) 0,51 bis 0,52, nur die 13 Bilder des Ausfalls lagen darunter (höchstens 0,44). */
export const OP_COV = 0.52;
export async function opCover(h, t) {
  const hd = await opHead(h, t);
  if (!hd || hd.L.length < 2) return null;
  const li = hd.L.length - 1, L = hd.L[li], nt = L.nx * Math.ceil(L.H / hd.th);
  let n = 0, c = 0;
  for (let k = 0; k < nt; k++) {
    const T = await lvTile(h, t, hd, li, k), tx = k % L.nx, ty = (k / L.nx) | 0;
    for (let y = 0; y < hd.th && ty * hd.th + y < L.H; y++) for (let x = 0; x < hd.tw && tx * hd.tw + x < L.W; x++) { n++; if (T && !(T[(y * hd.tw + x) * hd.spp] < -1e5)) c++; }
  }
  return n ? c / n : null;
}
/* Ist das Bild kaputt? cv = Anteile der letzten 24 Stunden (Mittelwert der Mitte, darum ändert ein kurzer Ausfall den
   Maßstab nicht; fehlt ein Land dauerhaft, gewöhnt er sich nach etwa 12 Stunden daran). */
export function opBroken(cov, cv) {
  if (cov == null) return false;
  const a = (cv || []).filter((x) => x > 0).sort((p, q) => p - q), ref = a.length >= 24 ? a[a.length >> 1] : OP_COV;
  return cov < 0.9 * ref || cov < 0.5 * OP_COV;
}

/* neuestes vorhandenes Bild suchen (Zeit, ohne es zu lesen): ab jetzt in 5-Minuten-Schritten zurück, höchstens 30 Minuten
   und nicht weiter als bis nach „after“ (das schon verarbeitete Bild; meist ist dann nur eine Abfrage nötig).
   Ergebnis: Zeit, after (nichts Neues) oder null (gar nichts da, OPERA gestört) */
export async function opLatest(h, now, after) {
  const t1 = Math.floor(now / OP_STEP) * OP_STEP, lo = Math.max(t1 - 1800, after ? after + OP_STEP : -Infinity);
  for (let t = t1; t >= lo; t -= OP_STEP) {
    try {
      const r = await h.tfetch(opUrl(t), 8000, { Range: "bytes=0-0" }, true);
      try { await r.arrayBuffer(); } catch (e) {}
      if (r.status === 206 || r.status === 200) return t;
    } catch (e) {}
  }
  return after && now - after <= 1800 ? after : null;
}

/* ============ Kartenbilder für das Radar „Weltweit“ (seit 12.12.2026) ============
   Eine Kachel der Karte (Web-Mercator, 256 oder 512 Punkte) aus dem OPERA-Bild, im selben Format wie LibreWXR (Grauwert =
   dBZ + 32, sonst durchsichtig), damit die App sie genau gleich einfärbt. Je nach Zoomstufe aus der passenden Stufe der
   Datei (1 bis 16 km). Lage: auf einem Gitter alle 16 Punkte genau gerechnet, dazwischen geradlinig (Fehler unter 10 m).
   Ergebnis: Bildpunkte (RGBA) und wie viele Punkte keine Radardaten haben (außerhalb Europas, die füllt der Server aus
   LibreWXR). */
const HEADS = new Map(), TILES = new Map();
const lru = (M, k, v, n) => { M.delete(k); M.set(k, v); while (M.size > n) M.delete(M.keys().next().value); };
export async function opHead(h, t) {
  if (HEADS.has(t)) return HEADS.get(t);
  const hd = await head(h, opUrl(t));
  if (hd) lru(HEADS, t, hd, 40);
  return hd;
}
async function lvTile(h, t, hd, li, k) {
  const key = t + "|" + li + "|" + k;
  if (TILES.has(key)) { const v = TILES.get(key); lru(TILES, key, v, 18); return v; }
  const L = hd.L[li], a = L.off[k], n = L.cnt[k];
  if (!n) return null;
  const r = await h.tfetch(opUrl(t), 20000, { Range: "bytes=" + a + "-" + (a + n - 1) }, true);
  if (r.status !== 206 && r.status !== 200) throw new Error("OPERA Kachel " + r.status);
  const raw = new Uint8Array(await r.arrayBuffer());
  const d = new Uint8Array(await new Response(new Blob([raw.subarray(0, n)]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
  const v = new Float32Array(d.buffer, d.byteOffset, (hd.tw * hd.th * hd.spp));
  lru(TILES, key, v, 18);
  return v;
}
export async function opRender(h, t, z, x, y, S) {
  const hd = await opHead(h, t);
  if (!hd) return null;
  const n = Math.pow(2, z), N = n * S, P = laeaInit(hd.la0, hd.lo0), STP = 16, GN = S / STP + 1;
  const latOf = (py) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * py) / N))) * 180) / Math.PI;
  /* Gitter: Lage in der Datei (Meter mit Verschiebung) */
  const GX = new Float64Array(GN * GN), GY = new Float64Array(GN * GN);
  for (let j = 0; j < GN; j++) {
    const la = latOf(y * S + j * STP);
    for (let i = 0; i < GN; i++) {
      const lo = ((x * S + i * STP) / N) * 360 - 180, [X, Y] = laea(P, Math.max(-85, Math.min(85, la)), lo);
      GX[j * GN + i] = hd.fe + X; GY[j * GN + i] = hd.fn + Y;
    }
  }
  /* Stufe: so grob wie möglich, aber nicht gröber als ein Bildpunkt der Karte */
  const latC = latOf(y * S + S / 2), pk = (40075016 * Math.cos((latC * Math.PI) / 180)) / N;
  let li = 0;
  while (li + 1 < hd.L.length && hd.sx * hd.L[li + 1].f <= pk) li++;
  /* gebrauchte Kacheln der Datei (Rechteck um alle Gitterpunkte); zu viele: eine Stufe gröber */
  let need;
  for (;;) {
    const L = hd.L[li], f = L.f;
    let c0 = 1e9, c1 = -1e9, r0 = 1e9, r1 = -1e9;
    for (let q = 0; q < GX.length; q++) { const c = (GX[q] - hd.x0) / (hd.sx * f), r = (hd.y0 - GY[q]) / (hd.sy * f); if (c < c0) c0 = c; if (c > c1) c1 = c; if (r < r0) r0 = r; if (r > r1) r1 = r; }
    c0 = Math.max(0, Math.floor(c0)); r0 = Math.max(0, Math.floor(r0)); c1 = Math.min(L.W - 1, Math.floor(c1)); r1 = Math.min(L.H - 1, Math.floor(r1));
    need = [];
    if (c0 <= c1 && r0 <= r1) for (let ty = Math.floor(r0 / hd.th); ty <= Math.floor(r1 / hd.th); ty++) for (let tx = Math.floor(c0 / hd.tw); tx <= Math.floor(c1 / hd.tw); tx++) need.push(ty * L.nx + tx);
    if (need.length <= 9 || li + 1 >= hd.L.length) break;
    li++;
  }
  const L = hd.L[li], f = L.f, T = new Map();
  await Promise.all(need.map(async (k) => { T.set(k, await lvTile(h, t, hd, li, k)); }));
  const out = new Uint8Array(S * S * 4), tw = hd.tw, th = hd.th, sp = hd.spp, isx = 1 / (hd.sx * f), isy = 1 / (hd.sy * f);
  let nod = 0, cov = 0;
  for (let py = 0; py < S; py++) {
    const gj = Math.min(GN - 2, (py / STP) | 0), v = (py + 0.5 - gj * STP) / STP;
    for (let px = 0; px < S; px++) {
      const gi = Math.min(GN - 2, (px / STP) | 0), u = (px + 0.5 - gi * STP) / STP, q = gj * GN + gi;
      const X = (GX[q] * (1 - u) + GX[q + 1] * u) * (1 - v) + (GX[q + GN] * (1 - u) + GX[q + GN + 1] * u) * v;
      const Y = (GY[q] * (1 - u) + GY[q + 1] * u) * (1 - v) + (GY[q + GN] * (1 - u) + GY[q + GN + 1] * u) * v;
      const c = Math.floor((X - hd.x0) * isx), r = Math.floor((hd.y0 - Y) * isy), o = (py * S + px) * 4;
      if (c < 0 || r < 0 || c >= L.W || r >= L.H) { nod++; out[o + 3] = 1; continue; }
      const tl = T.get(((r / th) | 0) * L.nx + ((c / tw) | 0));
      if (!tl) { nod++; out[o + 3] = 1; continue; }
      const zv = tl[((r % th) * tw + (c % tw)) * sp];
      if (zv < -1e5) { nod++; out[o + 3] = 1; continue; }
      cov++;
      if (zv >= ZMIN) { const g = Math.max(0, Math.min(255, Math.round(zv + 32))); out[o] = out[o + 1] = out[o + 2] = g; out[o + 3] = 255; }
    }
  }
  return { px: out, nod, cov, li };
}

/* PNG schreiben (RGBA, 8 Bit) */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
export async function pngEncode(px, S) {
  const raw = new Uint8Array(S * (S * 4 + 1));
  for (let y = 0; y < S; y++) { raw[y * (S * 4 + 1)] = 0; raw.set(px.subarray(y * S * 4, (y + 1) * S * 4), y * (S * 4 + 1) + 1); }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const ih = new Uint8Array(13), dv = new DataView(ih.buffer);
  dv.setUint32(0, S); dv.setUint32(4, S); ih[8] = 8; ih[9] = 6;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", z), chunk("IEND", new Uint8Array(0))];
  const len = parts.reduce((a, p) => a + p.length, 0), o = new Uint8Array(len);
  let q = 0;
  for (const p of parts) { o.set(p, q); q += p.length; }
  return o;
}
