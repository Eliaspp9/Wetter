/* ============ Eigene Kurzvorhersage für Österreich (neu, sobald das Europa-Radar ein neues Bild hat, alle 5 Minuten;
   Bilder im 5-Minuten-Abstand bis 60 Minuten voraus, 1 km) ============
   Aus dem Europa-Radar (seit 12.12.2026 direkt von EUMETNET OPERA, siehe site/opera.js; als Ersatz LibreWXR, Zoom 7,
   Grauwert = dBZ + 32) auf das Raster der App (site/pack.js):
   1. Messbilder: das neueste und eines etwa 15 Minuten davor.
   2. Angleichung an GeoSphere (Faktor bf aus grBias), bei Gewittern andere Umrechnung (Blitze von EUMETSAT MTG),
      dann die Regenmesser (TAWES, alle 10 Minuten): wo eine Station mehr oder weniger misst als das Radar, wird das Bild
      in der Umgebung (etwa 20 km) angepasst; regnet es an einer Station, wo das Radar nichts sieht (Berge), kommt dort
      Regen dazu.
   3. Zugbahn: Blöcke von etwa 50 km werden zwischen den beiden Bildern verglichen (beste Verschiebung) → Zuggeschwindigkeit
      und -richtung je Gegend, dazu ob der Regen dort stärker oder schwächer wird (gedämpft).
   4. Weiterschieben: alle 5 Minuten bis 60 Minuten, mit der Zeit etwas weicher (je weiter voraus, desto ungenauer der Ort).
   Ergebnis gepackt wie die Bilder von GeoSphere (gr:p:sn:<t0>), die App mischt es je nach Trefferquote (Bewertung skRun)
   mit der Vorhersage von GeoSphere. */
import { G, AT_CS, RC_MIN, RC_L, merc, unpackSrv, convert } from "./pack.js";
import { opDecode, opLatest, opCover, opBroken, OP_STEP, OP_COV } from "./opera.js";

const W = G.W, H = G.H, WH = W * H;
export const SN_STEP = 300, SN_N = 13;
const code = (r) => (r < RC_MIN ? 1 : Math.min(255, 2 + Math.round((253 * Math.log(r / RC_MIN)) / RC_L)));
export const DEC = new Float32Array(256);
for (let q = 2; q < 256; q++) DEC[q] = RC_MIN * Math.exp(((q - 2) / 253) * RC_L);
const GREY = new Float32Array(256);
for (let g = 0; g < 256; g++) { const z = g - 32; GREY[g] = z >= 5 ? Math.pow(Math.pow(10, z / 10) / 200, 0.625) : 0; }

/* Lage jeder Zelle in den Kacheln (Zoom 7, 512 Punkte): Spalten und Zeilen getrennt, das Raster ist in Mercator gleichmäßig */
const Z = 7, NT = 1 << Z, TP = 512;
const CX = new Int32Array(W), CY = new Int32Array(H), CTX = new Int32Array(W), CTY = new Int32Array(H);
for (let x = 0; x < W; x++) { const f = ((G.lo0 + (x + 0.5) * AT_CS + 180) / 360) * NT; CTX[x] = Math.floor(f); CX[x] = Math.min(TP - 1, Math.floor((f - CTX[x]) * TP)); }
for (let y = 0; y < H; y++) { const f = ((180 - (G.yT - (y + 0.5) * AT_CS)) / 360) * NT; CTY[y] = Math.floor(f); CY[y] = Math.min(TP - 1, Math.floor((f - CTY[y]) * TP)); }
const TX0 = CTX[0], TX1 = CTX[W - 1], TY0 = CTY[0], TY1 = CTY[H - 1];

/* ein Messbild des Europa-Radars → mm/h je Zelle (Mittel aus 3 x 3 Kachelpunkten, eine Zelle sind etwa 2,6 Punkte) */
export async function snDecode(h, base) {
  const T = [];
  for (let ty = TY0; ty <= TY1; ty++) for (let tx = TX0; tx <= TX1; tx++) T.push([tx, ty]);
  const tiles = new Map();
  await Promise.all(T.map(async ([tx, ty]) => {
    try { const r = await h.tfetch(base + "/512/" + Z + "/" + tx + "/" + ty + "/0/1_0.png", 15000); if (r.ok) tiles.set(tx + "_" + ty, await h.pngRGBA(await r.arrayBuffer())); } catch (e) {}
  }));
  if (tiles.size < T.length * 0.8) return null;
  const R = new Float32Array(WH), has = new Uint8Array(WH);
  for (let y = 0; y < H; y++) {
    const py = CY[y];
    for (let x = 0; x < W; x++) {
      const t = tiles.get(CTX[x] + "_" + CTY[y]);
      if (!t) continue;
      const px = CX[x], d = t.d, tw = t.W;
      let s = 0;
      for (let j = -1; j <= 1; j++) {
        const yy = Math.min(t.H - 1, Math.max(0, py + j));
        for (let i = -1; i <= 1; i++) {
          const o = (yy * tw + Math.min(tw - 1, Math.max(0, px + i))) * 4, r = d[o];
          if (d[o + 3] > 90 && r === d[o + 1] && r === d[o + 2]) s += GREY[r];
        }
      }
      const k = y * W + x;
      R[k] = s / 9;
      has[k] = 1;
    }
  }
  return { R, has };
}

/* Zelle zu Ort */
export const cellOf = (la, lo) => [Math.floor((lo - G.lo0) / AT_CS), Math.floor((G.yT - merc(la)) / AT_CS)];

/* grobes Raster (4 x 4 Zellen, etwa 4,3 km) */
const C = 4, CW = Math.ceil(W / C), CH = Math.ceil(H / C);
function coarse(R) {
  const out = new Float32Array(CW * CH), n = new Uint8Array(CW * CH);
  for (let y = 0; y < H; y++) { const cy = (y / C) | 0; for (let x = 0; x < W; x++) { const o = cy * CW + ((x / C) | 0); out[o] += R[y * W + x]; n[o]++; } }
  for (let i = 0; i < out.length; i++) out[i] = n[i] ? out[i] / n[i] : 0;
  return out;
}
const tr = (v) => (v > 0.1 ? 1 + Math.log(v / 0.1) : 0);
/* beide Messbilder grob, einmal für alle Feinheiten der Zugbahn (snMotion) */
export function snCoarse(Ra, Rb) { const ca = coarse(Ra), cb = coarse(Rb); return { ca, cb, A: ca.map(tr), B: cb.map(tr) }; }

/* Zugbahn: beste Verschiebung je Block (12 x 12 grobe Zellen, alle 6 Zellen ein Block). Ergebnis: Liste der Blöcke mit
   Mitte (grob), Verschiebung (grobe Zellen je Sekunde) und Wachstum (je Sekunde, Logarithmus) */
export function snMotion(Ra, Rb, dt, BS = 12, ST = 6, pre = null) {
  const { ca, cb, A, B } = pre || snCoarse(Ra, Rb);
  const D = Math.max(3, Math.min(14, Math.ceil(((170 / 3.6) * dt) / (C * 1080)))), DW = 2 * D + 1;
  const out = [], cs = new Float64Array(DW * DW);
  let gx = 0, gy = 0;
  for (let by = 0; by + BS <= CH; by += ST) for (let bx = 0; bx + BS <= CW; bx += ST) {
    let wet = 0;
    for (let y = by; y < by + BS; y++) for (let x = bx; x < bx + BS; x++) if (B[y * CW + x] > 0) wet++;
    if (wet < Math.max(6, (BS * BS) / 12)) continue;
    /* Unterschied beider Bilder bei dieser Verschiebung; ist er schon größer als lim, wird abgebrochen (-1): dann ist es
       sicher nicht die beste (die Summe wächst nur) */
    const cost = (dx, dy, lim) => {
      const x0 = Math.max(bx, dx), x1 = Math.min(bx + BS, CW + dx), y0 = Math.max(by, dy), y1 = Math.min(by + BS, CH + dy), n = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
      if (!(n > BS * BS * 0.6)) return 1e9;
      const sm = lim * n;
      let s = 0;
      for (let y = y0; y < y1; y++) {
        const ob = y * CW, oa = (y - dy) * CW - dx;
        for (let x = x0; x < x1; x++) s += Math.abs(B[ob + x] - A[oa + x]);
        if (s > sm) return -1;
      }
      return s / n;
    };
    let best = 1e9, bdx = 0, bdy = 0;
    /* zuerst die Verschiebung des letzten Blocks (Nachbarn ziehen fast gleich): damit sind die meisten anderen schnell als
       schlechter erkannt. Gewählt wird wie immer die erste mit dem kleinsten Unterschied. */
    let lim = cost(gx, gy, Infinity) * (1 + 1e-9);
    for (let dy = -D; dy <= D; dy++) for (let dx = -D; dx <= D; dx++) { const c = cost(dx, dy, lim); cs[(dy + D) * DW + dx + D] = c; if (c >= 0 && c < best) { best = c; bdx = dx; bdy = dy; lim = Math.min(lim, c * (1 + 1e-9)); } }
    if (best >= 1e9) continue;
    gx = bdx; gy = bdy;
    const at = (dx, dy) => { if (dx < -D || dx > D || dy < -D || dy > D) return null; const c = cs[(dy + D) * DW + dx + D]; return c < 0 ? cost(dx, dy, Infinity) : c; };
    const c0 = at(0, 0);
    /* Verschiebung unter einer Zelle genauer (Parabel durch die Nachbarn) */
    const sub = (m, p) => { if (m == null || p == null || m >= 1e9 || p >= 1e9) return 0; const den = m - 2 * best + p; return den > 1e-6 ? Math.max(-0.5, Math.min(0.5, (0.5 * (m - p)) / den)) : 0; };
    const fx = bdx + sub(at(bdx - 1, bdy), at(bdx + 1, bdy)), fy = bdy + sub(at(bdx, bdy - 1), at(bdx, bdy + 1));
    /* am Rand der Suche: unsicher, weglassen */
    if (Math.abs(bdx) === D || Math.abs(bdy) === D) continue;
    /* Wachstum: Regen im Block jetzt gegen den verschobenen Regen davor */
    let mb = 0, ma = 0, n = 0;
    for (let y = by; y < by + BS; y++) for (let x = bx; x < bx + BS; x++) {
      const xa = Math.round(x - fx), ya = Math.round(y - fy);
      if (xa < 0 || ya < 0 || xa >= CW || ya >= CH) continue;
      mb += cb[y * CW + x]; ma += ca[ya * CW + xa]; n++;
    }
    const g = n ? Math.max(-Math.log(2) / 1800, Math.min(Math.log(2) / 1800, Math.log((mb / n + 0.05) / (ma / n + 0.05)) / dt)) : 0;
    out.push({ x: bx + BS / 2, y: by + BS / 2, u: fx / dt, v: fy / dt, g, q: c0 > 0 ? Math.max(0, 1 - best / c0) : 0 });
  }
  return out;
}

/* Felder je Zelle aus den Blöcken (gewichtet nach Abstand, etwa 65 km; ohne Blöcke in der Nähe: Mittel aller) */
export function snField(B, SIG = 15) {
  const U = new Float32Array(CW * CH), V = new Float32Array(CW * CH), Gr = new Float32Array(CW * CH);
  if (!B.length) return { U, V, Gr };
  let mu = 0, mv = 0, sw = 0;
  for (const b of B) { const w = b.w || 1; mu += b.u * w; mv += b.v * w; sw += w; }
  mu /= sw; mv /= sw;
  const s2 = 2 * SIG * SIG, w0 = 0.05, R = Math.ceil(Math.sqrt(9 * s2)), NX = Math.ceil(CW / R) + 1, NY = Math.ceil(CH / R) + 1;
  /* Blöcke in Fächer (Kantenlänge = Reichweite), damit jede Zelle nur die Blöcke in der Nähe ansieht */
  const bin = Array.from({ length: NX * NY }, () => []);
  for (const b of B) { const bx = Math.max(0, Math.min(NX - 1, Math.floor(b.x / R))), by = Math.max(0, Math.min(NY - 1, Math.floor(b.y / R))); bin[by * NX + bx].push(b); }
  /* Summen je Zelle in derselben Reihenfolge wie bis 23.12.2026 (Fach für Fach), nur werden je Block gleich alle Zellen in
     Reichweite bedient und das Gewicht kommt aus einer Tabelle (Abstände zum Quadrat sind fast immer ganze Zahlen) */
  const N = CW * CH, su = new Float64Array(N).fill(mu * w0), sv = new Float64Array(N).fill(mv * w0), sg = new Float64Array(N), ww = new Float64Array(N).fill(w0);
  const D9 = 9 * s2, LUT = new Float64Array(Math.floor(D9) + 1);
  for (let i = 0; i < LUT.length; i++) LUT[i] = Math.exp(-i / s2);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const ya = Math.max(0, (j - 1) * R), yb = Math.min(CH, (j + 2) * R), xa = Math.max(0, (i - 1) * R), xb = Math.min(CW, (i + 2) * R);
    for (const b of bin[j * NX + i]) {
      const q = b.w || 1, bu = b.u, bv = b.v, bg = b.g, int = Number.isInteger(b.x) && Number.isInteger(b.y);
      for (let y = Math.max(ya, Math.ceil(b.y - R)); y < yb && y <= b.y + R; y++) {
        const dy2 = (b.y - y) ** 2;
        if (dy2 > D9) continue;
        for (let x = Math.max(xa, Math.ceil(b.x - R)); x < xb && x <= b.x + R; x++) {
          const d2 = (b.x - x) ** 2 + dy2;
          if (d2 > D9) continue;
          const w = (int ? LUT[d2] : Math.exp(-d2 / s2)) * q, o = y * CW + x;
          su[o] += bu * w; sv[o] += bv * w; sg[o] += bg * w; ww[o] += w;
        }
      }
    }
  }
  for (let o = 0; o < N; o++) { U[o] = su[o] / ww[o]; V[o] = sv[o] / ww[o]; Gr[o] = sg[o] / ww[o]; }
  return { U, V, Gr };
}
const bil = (F, cx, cy) => {
  cx = Math.max(0, Math.min(CW - 1.001, cx)); cy = Math.max(0, Math.min(CH - 1.001, cy));
  const x0 = cx | 0, y0 = cy | 0, fx = cx - x0, fy = cy - y0, o = y0 * CW + x0, x1 = x0 + 1 < CW ? 1 : 0, y1 = y0 + 1 < CH ? CW : 0;
  return (F[o] * (1 - fx) + F[o + x1] * fx) * (1 - fy) + (F[o + y1] * (1 - fx) + F[o + y1 + x1] * fx) * fy;
};

/* Gewitter: wo es in den letzten Minuten geblitzt hat (EUMETSAT MTG, Blitzfläche), ab 4 mm/h mit der Umrechnung für
   Gewitterregen (Z = 300 R^1,4 statt 200 R^1,6). Das ergibt bei starkem Regen bis etwa ein Drittel mehr. */
export async function snLightning(h, R) {
  const Rm = 6378137, xm = (lo) => (lo * Math.PI / 180) * Rm;
  /* das Raster ist in Mercator gleichmäßig: Ecken direkt in Metern */
  const w = Math.ceil(W / 3), hh = Math.ceil(H / 3), my = (d) => (d * Math.PI / 180) * Rm;
  const u = "https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&layers=mtg_fd:li_afa&styles=&crs=EPSG:3857&bbox=" +
    [xm(G.lo0), my(G.yT - H * AT_CS), xm(G.lo0 + W * AT_CS), my(G.yT)].map((v) => v.toFixed(0)).join(",") + "&width=" + w + "&height=" + hh + "&format=image/png&transparent=true&v=" + Math.floor(Date.now() / 60000);
  const r = await h.tfetch(u, 15000);
  if (!r.ok) return 0;
  const p = await h.pngRGBA(await r.arrayBuffer());
  let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x, v = R[k];
    if (v < 4) continue;
    let hit = false;
    const px = Math.floor((x / W) * p.W), py = Math.floor((y / H) * p.H);
    for (let j = -1; j <= 1 && !hit; j++) for (let i = -1; i <= 1; i++) { const xx = px + i, yy = py + j; if (xx < 0 || yy < 0 || xx >= p.W || yy >= p.H) continue; if (p.d[(yy * p.W + xx) * 4 + 3] >= 40) { hit = true; break; } }
    if (!hit) continue;
    const z = 200 * Math.pow(v, 1.6), rc = Math.pow(z / 300, 1 / 1.4);
    if (rc > v) { R[k] = rc; n++; }
  }
  return n;
}

/* Regenmesser: Verhältnis Station / Radar (3 x 3 Zellen um die Station), daraus ein Feld (etwa 20 km), weit weg von
   Stationen bleibt es beim Radar. Bei Frost (Schnee) nur nach oben, weil Messer Schnee oft zu wenig auffangen.
   Wo eine Station Regen misst (ab 0,3 mm/h), das Radar aber nichts sieht: dort bis 4 km Regen dazu. */
export function snGauges(R, Rcmp, obs, sh, ec, ea) {
  const Fq = new Float32Array(CW * CH), Fw = new Float32Array(CW * CH), add = [];
  let used = 0, sl = 0;
  for (const s of obs) {
    const [x0, y0] = cellOf(s.la, s.lo);
    /* Regen zieht: im Vergleichsbild dort ablesen, wo der Regen über der Station zu dessen Zeit war (ec), und die Korrektur
       dort anbringen, wo er jetzt ist (ea) */
    const [cx0, cy0] = sh ? sh(x0, y0, ec || 0) : [0, 0], [ex, ey] = sh ? sh(x0, y0, ea || 0) : [0, 0];
    const x = Math.round(x0 + cx0), y = Math.round(y0 + cy0), X = Math.round(x0 + ex), Y = Math.round(y0 + ey);
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
    let r = 0, mx = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const v = Rcmp[(y + j) * W + x + i]; r += v; mx = Math.max(mx, v); }
    r /= 9;
    const g = s.rr;
    if (g < 0.2 && r < 0.2) continue;
    if (g >= 0.3 && mx < 0.1) { add.push({ x: X, y: Y, g }); used++; continue; }
    let q = Math.log((g + 0.15) / (r + 0.15));
    q = Math.max(-Math.log(3), Math.min(Math.log(3), q));
    if (s.tl != null && s.tl <= 1 && q < 0) continue;
    const cx = X / C, cy = Y / C, s2 = 2 * 4.6 * 4.6;
    for (let yy = Math.max(0, Math.floor(cy - 14)); yy <= Math.min(CH - 1, Math.ceil(cy + 14)); yy++) for (let xx = Math.max(0, Math.floor(cx - 14)); xx <= Math.min(CW - 1, Math.ceil(cx + 14)); xx++) {
      const w = Math.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / s2); if (w < 0.01) continue;
      const o = yy * CW + xx; Fq[o] += w * q; Fw[o] += w;
    }
    used++; sl += q;
  }
  const w0 = 0.6, F = new Float32Array(CW * CH);
  for (let i = 0; i < F.length; i++) F[i] = Math.exp(Fq[i] / (Fw[i] + w0));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = y * W + x; if (R[k] > 0) R[k] *= bil(F, x / C, y / C); }
  for (const a of add) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
    const xx = a.x + i, yy = a.y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
    const d2 = i * i + j * j; if (d2 > 16) continue;
    const k = yy * W + xx, v = a.g * Math.exp(-d2 / (2 * 2.5 * 2.5)); if (v > R[k]) R[k] = v;
  }
  return { used, add: add.length, mf: used ? Math.round(Math.exp(sl / Math.max(1, used - add.length)) * 100) / 100 : 1 };
}

/* weiterschieben: τ = 0, 5 … 60 Minuten → Codes je Bild (0 = keine Daten, 1 = trocken) */
const FFC = new WeakMap(), FB = { x0: new Int32Array(W), fx: new Float64Array(W), x1: new Uint8Array(W) };
for (let x = 0; x < W; x++) { const cx = Math.max(0, Math.min(CW - 1.001, x / C)); FB.x0[x] = cx | 0; FB.fx[x] = cx - FB.x0[x]; FB.x1[x] = FB.x0[x] + 1 < CW ? 1 : 0; }
/* bil für alle Zellen: Verschiebung (Zellen je Sekunde) und Wachstum, je Feld nur einmal gerechnet */
function fineFields(f, only) {
  const c0 = FFC.get(f);
  if (c0) return c0;
  const U = new Float32Array(WH), V = new Float32Array(WH), Gr = new Float32Array(WH), A = f.U, B = f.V, D = f.Gr;
  for (let y = 0; y < H; y++) {
    const cy = Math.max(0, Math.min(CH - 1.001, y / C)), y0 = cy | 0, fy = cy - y0, gy = 1 - fy, y1 = y0 + 1 < CH ? CW : 0;
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (only && !only[k]) continue;
      const fx = FB.fx[x], gx = 1 - fx, o = y0 * CW + FB.x0[x], p = o + FB.x1[x], q = o + y1, r = p + y1;
      U[k] = ((A[o] * gx + A[p] * fx) * gy + (A[q] * gx + A[r] * fx) * fy) * C;
      V[k] = ((B[o] * gx + B[p] * fx) * gy + (B[q] * gx + B[r] * fx) * fy) * C;
      Gr[k] = (D[o] * gx + D[p] * fx) * gy + (D[q] * gx + D[r] * fx) * fy;
    }
  }
  const r = { U, V, Gr };
  FFC.set(f, r);
  return r;
}
/* Wo im Umkreis von r Zellen gar kein Regen ist, muss nichts abgetastet werden (spart etwa die Hälfte der Rechenzeit, das Ergebnis
   ist dasselbe): je Fach von 8 x 8 Zellen 1, wenn eine Abtaststelle darin Regen treffen kann */
const BB = 3, BW = (W >> BB) + 2, BH = (H >> BB) + 2;
function wetBlocks(R, r) {
  const M = new Uint8Array(BW * BH);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (R[y * W + x] > 0) {
    const x0 = Math.max(0, x - r - 1) >> BB, x1 = Math.min(W - 1, x + r) >> BB, y0 = Math.max(0, y - r - 1) >> BB, y1 = Math.min(H - 1, y + r) >> BB;
    for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) M[b * BW + a] = 1;
  }
  return M;
}
const samp = (A, x, y) => {
  if (x < 0 || y < 0 || x > W - 1 || y > H - 1) return -1;
  const x0 = Math.min(W - 2, x | 0), y0 = Math.min(H - 2, y | 0), fx = x - x0, fy = y - y0, o = y0 * W + x0;
  return (A[o] * (1 - fx) + A[o + 1] * fx) * (1 - fy) + (A[o + W] * (1 - fx) + A[o + W + 1] * fx) * fy;
};
/* ein Messbild um tau Sekunden weiterschieben (WB = wetBlocks(R, 4); only: nur diese Zellen werden gebraucht) */
function snShift(R, has, f, tau, lim, WB, only) {
  const { U, V, Gr } = fineFields(f, only), T0 = 1200, te = T0 * (1 - Math.exp(-tau / T0)), sm = tau / 1200, O = new Uint8Array(WH);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (only && !only[i]) continue;
    const sx = x - U[i] * tau, sy = y - V[i] * tau;
    if (sx < 0 || sy < 0 || sx > W - 1 || sy > H - 1) continue;
    if (!has[Math.round(sy) * W + Math.round(sx)]) continue;
    if (!WB[((sy | 0) >> BB) * BW + ((sx | 0) >> BB)]) { O[i] = 1; continue; }
    let v = samp(R, sx, sy);
    if (sm >= 0.5) {
      let s = v, n = 1, q = samp(R, sx + sm, sy);
      if (q >= 0) { s += q; n++; }
      q = samp(R, sx - sm, sy); if (q >= 0) { s += q; n++; }
      q = samp(R, sx, sy + sm); if (q >= 0) { s += q; n++; }
      q = samp(R, sx, sy - sm); if (q >= 0) { s += q; n++; }
      v = s / n;
    }
    if (v > 0 && tau) v *= Math.exp(Gr[i] * te);
    O[i] = v >= lim ? code(v) : 1;
  }
  return O;
}
export function snExtrapolate(R, has, f) {
  const WB = wetBlocks(R, 4), out = [];
  for (let k = 0; k < SN_N; k++) out.push(snShift(R, has, f, k * SN_STEP, k ? 0.2 : 0.1, WB));
  return out;
}

/* 20 Varianten: Zugrichtung (±11°), Geschwindigkeit (±15 %), Stärker-/Schwächerwerden (±35 % je Stunde) und ein großräumiges
   Zufallsfeld der Zugbahn (je etwa 150 km eine Abweichung, ±20 % der Zuggeschwindigkeit) werden je Variante leicht
   verändert. Ergebnis je Bild: in wie vielen Varianten es dort regnet (ab 0,2 mm/h), 0 bis 100 %. Zufall fest je Lauf
   (gleiche Eingabe, gleiches Ergebnis). */
export function snEnsemble(R, has, f, t0, N = 20) {
  const { U, V, Gr } = fineFields(f);
  let seed = (t0 | 0) % 2147483647 || 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gauss = () => { let u = 0, v = 0; while (u === 0) u = rnd(); while (v === 0) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  let ms = 0, mn = 0;
  for (let i = 0; i < WH; i += 37) { ms += Math.hypot(U[i], V[i]); mn++; }
  ms = mn ? ms / mn : 0;
  /* Gleiche Rechnung und gleiches Ergebnis wie bis 23.12.2026, nur sparsamer (etwa ein Fünftel der Zeit): gerechnet wird in
     Fächern von 8 x 8 Zellen. Kommt eine Variante auf ihrem Weg an keinem Regen vorbei, wird sie für das Fach übersprungen;
     sonst entscheidet je Zeitschritt meist schon der größte oder kleinste Wert der Gegend, aus der das Fach seinen Regen
     bekommt, ob es überall über oder überall unter 0,2 mm/h ist. Zelle für Zelle nur am Rand der Regengebiete. */
  const NX = 6, NY = 4, cnt = Array.from({ length: SN_N }, () => new Uint8Array(WH)), VA = [], T0 = 1200, TE = new Float64Array(SN_N);
  for (let k = 1; k < SN_N; k++) TE[k] = T0 * (1 - Math.exp((-k * SN_STEP) / T0));
  for (let m = 0; m < N; m++) {
    const th = Math.max(-0.4, Math.min(0.4, gauss() * 0.2)), sp = Math.max(0.6, Math.min(1.4, 1 + gauss() * 0.15)), gb = gauss() * (Math.log(1.35) / 3600);
    const cs = Math.cos(th) * sp, sn = Math.sin(th) * sp, NU = new Float32Array(NX * NY), NV = new Float32Array(NX * NY);
    for (let i = 0; i < NX * NY; i++) { NU[i] = gauss() * 0.2 * ms; NV[i] = gauss() * 0.2 * ms; }
    VA.push({ cs, sn, NU, NV, fm: TE.map((e) => Math.exp(gb * e)), nu: [Math.min(...NU), Math.max(...NU)], nv: [Math.min(...NV), Math.max(...NV)] });
  }
  /* größter und kleinster Wert je Fach von 4 x 4 Zellen (mit der nächsten Spalte und Zeile, die beim Ablesen mitzählen) */
  const QB = 2, QW = ((W - 1) >> QB) + 1, QH = ((H - 1) >> QB) + 1, MX = new Float32Array(QW * QH), MN = new Float32Array(QW * QH);
  for (let q = 0; q < QH; q++) for (let p = 0; p < QW; p++) {
    let hi = 0, lo = 1e9;
    for (let y = q << QB, ye = Math.min(H - 1, (q + 1) << QB); y <= ye; y++) for (let x = p << QB, xe = Math.min(W - 1, (p + 1) << QB); x <= xe; x++) { const v = R[y * W + x]; if (v > hi) hi = v; if (v < lo) lo = v; }
    MX[q * QW + p] = hi; MN[q * QW + p] = lo;
  }
  /* wie viele Fächer mit Regen links oberhalb (Summentabelle), damit „gibt es im Rechteck Regen?“ mit vier Zahlen geht */
  const SQ = new Int32Array((QW + 1) * (QH + 1));
  for (let q = 0; q < QH; q++) for (let p = 0, z = 0; p < QW; p++) { z += MX[q * QW + p] > 0 ? 1 : 0; SQ[(q + 1) * (QW + 1) + p + 1] = SQ[q * (QW + 1) + p + 1] + z; }
  const wetIn = (xa, ya, xb, yb) => {
    if (xb < 0 || yb < 0 || xa > W - 1 || ya > H - 1) return false;
    const a = Math.max(0, Math.floor(xa)) >> QB, b = (Math.min(W - 1, Math.ceil(xb)) >> QB) + 1, c = Math.max(0, Math.floor(ya)) >> QB, d = (Math.min(H - 1, Math.ceil(yb)) >> QB) + 1, S = QW + 1;
    return SQ[d * S + b] - SQ[c * S + b] - SQ[d * S + a] + SQ[c * S + a] > 0;
  };
  const TB = 8, tE = (SN_N - 1) * SN_STEP, mm = (a, b, f) => (f >= 0 ? [a * f, b * f] : [b * f, a * f]);
  const TU = new Float64Array(TB * TB), TV = new Float64Array(TB * TB), EG = new Float64Array(SN_N * TB * TB), ek = new Uint8Array(SN_N), E0 = new Float64Array(SN_N), E1 = new Float64Array(SN_N);
  /* Lage jeder Spalte im Zufallsfeld (6 x 4 Stützstellen) */
  const NA = new Float64Array(W), NO = new Uint8Array(W);
  for (let x = 0; x < W; x++) { const fx = (x / (W - 1)) * (NX - 1); NO[x] = Math.min(NX - 2, fx | 0); NA[x] = fx - NO[x]; }
  for (let ty = 0; ty < H; ty += TB) for (let tx = 0; tx < W; tx += TB) {
    const xe = Math.min(W, tx + TB), ye = Math.min(H, ty + TB);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, g0 = 1e9, g1 = -1e9;
    for (let y = ty; y < ye; y++) for (let x = tx, i = y * W + tx; x < xe; x++, i++) { const u = U[i], v = V[i], g = Gr[i]; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; if (g < g0) g0 = g; if (g > g1) g1 = g; }
    ek.fill(0);
    let eG = false;
    for (const q of VA) {
      /* kommt diese Variante auf dem Weg zu diesem Fach überhaupt an Regen vorbei? (1 Zelle Spielraum) */
      const a = mm(u0, u1, q.cs), b = mm(v0, v1, -q.sn), c = mm(u0, u1, q.sn), d = mm(v0, v1, q.cs);
      if (!wetIn(tx - Math.max(0, a[1] + b[1] + q.nu[1]) * tE - 1, ty - Math.max(0, c[1] + d[1] + q.nv[1]) * tE - 1, xe - Math.min(0, a[0] + b[0] + q.nu[0]) * tE + 1, ye - Math.min(0, c[0] + d[0] + q.nv[0]) * tE + 1)) continue;
      if (!eG) { eG = true; for (let k = 1; k < SN_N; k++) { E0[k] = Math.exp(g0 * TE[k]); E1[k] = Math.exp(g1 * TE[k]); } }
      const A = q.NU, B = q.NV;
      let ua = 1e9, ub = -1e9, va = 1e9, vb = -1e9;
      for (let y = ty, z = 0; y < ye; y++) {
        const fy = (y / (H - 1)) * (NY - 1), y0 = Math.min(NY - 2, fy | 0), h = fy - y0, h1 = 1 - h;
        for (let x = tx, i = y * W + tx; x < xe; x++, i++, z++) {
          const e = NA[x], e1 = 1 - e, o = y0 * NX + NO[x], Ui = U[i], Vi = V[i];
          const u = Ui * q.cs - Vi * q.sn + ((A[o] * e1 + A[o + 1] * e) * h1 + (A[o + NX] * e1 + A[o + NX + 1] * e) * h);
          const v = Ui * q.sn + Vi * q.cs + ((B[o] * e1 + B[o + 1] * e) * h1 + (B[o + NX] * e1 + B[o + NX + 1] * e) * h);
          TU[z] = u; TV[z] = v;
          if (u < ua) ua = u; if (u > ub) ub = u; if (v < va) va = v; if (v > vb) vb = v;
        }
      }
      for (let k = 1; k < SN_N; k++) {
        const tau = k * SN_STEP, xl = tx - ub * tau, xh = xe - 1 - ua * tau, yl = ty - vb * tau, yh = ye - 1 - va * tau;
        if (xh < 0 || yh < 0 || xl > W - 1 || yl > H - 1) break;
        const fm = q.fm[k], K = cnt[k], eh = E1[k] * fm, el = E0[k] * fm;
        /* ganze Gegend auf einmal: überall zu wenig (weiter) oder überall genug (alle Zellen zählen)? */
        const p0 = xl > 0 ? xl >> QB : 0, p1 = xh < W - 1 ? xh >> QB : QW - 1, q0 = yl > 0 ? yl >> QB : 0, q1 = yh < H - 1 ? yh >> QB : QH - 1;
        let hi = 0, lo = xl >= 0 && yl >= 0 && xh <= W - 1 && yh <= H - 1 ? 1e9 : 0;
        for (let r = q0; r <= q1; r++) for (let p = p0, w = r * QW + p0; p <= p1; p++, w++) { if (MX[w] > hi) hi = MX[w]; if (MN[w] < lo) lo = MN[w]; }
        if (hi * eh < 0.199999) continue;
        if (lo * el > 0.200001) { for (let y = ty; y < ye; y++) for (let x = tx, i = y * W + tx; x < xe; x++, i++) K[i]++; continue; }
        const E = k * TB * TB;
        if (!ek[k]) { ek[k] = 1; for (let y = ty, z = E; y < ye; y++) for (let x = tx, i = y * W + tx; x < xe; x++, i++, z++) EG[z] = Math.exp(Gr[i] * TE[k]); }
        for (let y = ty, z = 0; y < ye; y++) for (let x = tx, i = y * W + tx; x < xe; x++, i++, z++) {
          const xs = x - TU[z] * tau, ys = y - TV[z] * tau;
          if (!(xs >= 0 && ys >= 0 && xs <= W - 1 && ys <= H - 1)) continue;
          const xi = xs | 0, yi = ys | 0, w = (yi >> QB) * QW + (xi >> QB), e = EG[E + z] * fm;
          if (MX[w] * e < 0.199999) continue;
          if (MN[w] * e > 0.200001) { K[i]++; continue; }
          const cx = xi > W - 2 ? W - 2 : xi, cy = yi > H - 2 ? H - 2 : yi, gx = xs - cx, gy = ys - cy, c = cy * W + cx;
          const val = (R[c] * (1 - gx) + R[c + 1] * gx) * (1 - gy) + (R[c + W] * (1 - gx) + R[c + W + 1] * gx) * gy;
          if (val > 0 && val * EG[E + z] * fm >= 0.2) K[i]++;
        }
      }
    }
  }
  /* Bild 0 ist die Messung: dort 0 oder 100 % */
  const out = cnt.map((c, k) => { const o = new Uint8Array(WH); if (!k) { for (let i = 0; i < WH; i++) o[i] = R[i] >= 0.2 ? 100 : 0; } else for (let i = 0; i < WH; i++) o[i] = Math.round((c[i] * 100) / N); return o; });
  return out;
}
async function gz(parts, head) {
  const hb = new TextEncoder().encode(JSON.stringify(head)), out = new Uint8Array(4 + hb.length + parts.length * WH);
  new DataView(out.buffer).setUint32(0, hb.length);
  out.set(hb, 4);
  let o = 4 + hb.length;
  for (const p of parts) { out.set(p, o); o += WH; }
  return new Response(new Blob([out]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
}

/* Stationen (TAWES): Liste mit Lage (7 Tage gemerkt) und die neuesten 10-Minuten-Werte */
export async function tawesMeta(h, kv) {
  let meta = kv ? JSON.parse((await kv.get("rq:meta")) || "null") : null;
  if (!meta) {
    const m = await (await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min/metadata", 20000)).json();
    meta = (m.stations || []).filter((x) => x.is_active !== false).map((x) => [x.id, x.name, +x.lat, +x.lon]);
    if (kv) await kv.put("rq:meta", JSON.stringify(meta), { expirationTtl: 7 * 86400 });
  }
  return meta;
}
async function tawesNow(h, kv) {
  const meta = await tawesMeta(h, kv), by = new Map(meta.map((m) => [String(m[0]), m]));
  /* die letzten 40 Minuten, je Station der letzte vorhandene Wert: beim „current“-Abruf fehlte der letzte Wert oft bei allen
     Stationen (noch nicht gemeldet), dann wurde kein einziger Regenmesser verwendet (17.12.2026: 0 statt sonst etwa 50) */
  const iso = (ms) => new Date(ms).toISOString().slice(0, 16);
  const j = await (await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min?parameters=RR,TL&station_ids=" + meta.map((m) => m[0]).join(",") + "&start=" + iso(Date.now() - 40 * 60000) + "&end=" + iso(Date.now()), 20000)).json();
  const ts = (j.timestamps || []).map((t) => Date.parse(t) / 1000), out = [];
  for (const f of j.features || []) {
    const p = f.properties || {}, P = p.parameters || {}, m = by.get(String(p.station));
    if (!m) continue;
    const d = P.RR && P.RR.data;
    let i = d ? d.length - 1 : -1;
    while (i >= 0 && d[i] == null) i--;
    if (i < 0 || !(ts[i] > Date.now() / 1000 - 40 * 60)) continue;
    const tl = P.TL && P.TL.data ? P.TL.data[i] : null;
    /* dazu der Wert davor (für gcRun: Mittel über 20 Minuten) */
    const rp = i > 0 && d[i - 1] != null && ts[i] - ts[i - 1] === 600 ? +d[i - 1] * 6 : null;
    out.push({ la: m[2], lo: m[3], rr: +d[i] * 6, rp, tl: tl == null ? null : +tl, t: ts[i] });
  }
  return out;
}

/* ============ Menge der Radar-Vorhersage von GeoSphere an den Regenmessern nachmessen (seit 8.12.2026) ============
   Bei jedem Durchgang: die neuesten 10-Minuten-Werte aller TAWES-Stationen gegen die Vorhersage von GeoSphere für genau
   diese Viertelstunde (Vorlauf 15–30, 35–60 und 65–120 Minuten), getrennt nach Schnee (Station bis 0,5 °C) und Regen
   (ab 2 °C). Summen über die letzten Tage (langsam vergessend). Daraus ein Faktor je Art und Vorlauf, mit dem die
   Regenwahrscheinlichkeit am Ort (ptServe) die Menge ausgleicht. Anlass: am 8.12.2026 zeigte die Vorhersage Schnee an
   78 Stationen 12 bis 30 % zu schwach (und Messer fangen Schnee eher zu wenig auf). */
const GB_B = [[15, 30], [35, 60], [65, 120]];
export async function gbLearn(kv, obs) {
  const gx = JSON.parse((await kv.get("gr:idx")) || "null");
  if (!gx || !gx.ref || !obs.length) return 0;
  const gb = JSON.parse((await kv.get("nc:gb")) || "null") || { at: 0, s: {}, r: {} };
  const tObs = obs.map((o) => o.t).sort((p, q) => p - q)[obs.length >> 1];
  if (!(tObs > gb.at)) return 0;
  const tf = Math.ceil(tObs / 900) * 900;
  let n = 0;
  for (let bi = 0; bi < GB_B.length; bi++) {
    const [l0, l1] = GB_B[bi];
    let r = Math.floor((tf - l0 * 60) / 900) * 900;
    if (r > gx.ref) r = gx.ref;
    if ((tf - r) / 60 > l1) continue;
    const b = await kv.get("gr:p:rr:" + r, { type: "arrayBuffer" }), u = b && (await unpackSrv(b));
    if (!u) continue;
    const k = u.t.findIndex((t) => Math.abs(t - tf) < 60);
    if (k < 0) continue;
    const V = u.V[k];
    for (const o of obs) {
      if (o.tl == null || Math.abs(o.t - tObs) > 300 || (o.tl > 0.5 && o.tl < 2)) continue;
      const [x, y] = cellOf(o.la, o.lo);
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const c = y * W + x;
      if (!u.has[c]) continue;
      const fc = V[c] >= 2 ? DEC[V[c]] : 0, ob = o.rr;
      if (fc < 0.3 && ob < 0.3) continue;
      const tab = o.tl <= 0.5 ? gb.s : gb.r, e = tab[bi] || (tab[bi] = [0, 0, 0]);
      e[0] = e[0] * 0.999 + Math.min(fc, 30); e[1] = e[1] * 0.999 + Math.min(ob, 30); e[2] = e[2] * 0.999 + 1;
      n++;
    }
  }
  for (const tab of [gb.s, gb.r]) for (const e of Object.values(tab)) for (let i = 0; i < 3; i++) e[i] = Math.round(e[i] * 1000) / 1000;
  gb.at = tObs;
  await kv.put("nc:gb", JSON.stringify(gb));
  return n;
}
/* Faktor für die Menge von GeoSphere am Ort: Art (Schnee/Regen) und Vorlauf in Minuten; 1 ohne genug Vergleiche */
export function gbFactor(gb, snow, L) {
  const tab = gb && (snow ? gb.s : gb.r);
  if (!tab) return 1;
  const bi = L <= 32 ? 0 : L <= 62 ? 1 : 2, e = tab[bi];
  if (!e || e[2] < 200) return 1;
  return Math.max(0.8, Math.min(1.5, (e[1] + 20) / (e[0] + 20)));
}

/* ============ Radar-Vorhersage von GeoSphere an den Regenmessern angleichen (seit 20.12.2026) ============
   GeoSphere rechnet seine Radar-Vorhersage etwa alle 15 Minuten, sie ist in der App 20 bis 35 Minuten alt, bevor die
   nächste kommt. Die Regenmesser (TAWES, alle 10 Minuten, nur etwa 4 Minuten Verzögerung) zeigen, was davon gerade
   wirklich fällt. Wie in snGauges: je Station das Verhältnis Messung zu Vorhersage für die letzten 20 Minuten (log,
   höchstens Faktor 3), in der Umgebung gewichtet (Gauß, 20 km, plus 0,3 „ohne Änderung“) → Faktor je Feld zu 4,3 km.
   Die App rechnet damit die Bilder der Vorhersage nach (bis 90 Minuten nach der Messung voll, dann bis 3 Stunden
   auslaufend); die Regenwahrscheinlichkeit am Ort (ptServe) ebenso.
   Test vom 20.12.2026 (12 Läufe, Regen und Schnee in ganz Österreich, an jeder Station mit dem Faktor aus den anderen
   Stationen, Fehler der Menge log((Vorhersage + 0,15) / (Messung + 0,15))): mittlerer Fehler zur selben Zeit
   15 Minuten nach Laufbeginn 0,80 → 0,71, 30 Minuten 1,07 → 0,85; mit dem Faktor von vor 30 Minuten 1,26 → 1,13,
   von vor 60 Minuten 1,57 → 1,49, von vor 90 Minuten 1,69 → 1,64. Treffer für Regen ja/nein gleich oder leicht besser.
   Die Vorhersage war vor allem zu nass (im Mittel Faktor 1,3 nach 15 und 1,8 nach 30 Minuten), das gleicht der Faktor
   größtenteils aus. Getestet und verworfen: an Schnee-Stationen nur nach oben angleichen (Messer fangen Schnee schlechter
   auf) – lag weiter daneben, auch gegen das Messbild von GeoSphere, das die Messer selbst verwendet. */
export const GC_C = 4, GC_SIG = 20 / 1.08 / GC_C, GC_W0 = 0.3, GC_Q = 40;
/* run: { ref, u } eines eben geladenen Laufs (grRun), sonst der aktuelle aus dem Speicher. Das Feld liegt unter
   gr:gc:<Lauf>:<Messzeit>, gr:gc zeigt nur darauf (KV liefert überschriebene Werte bis zu einer Minute lang alt) */
export async function gcRun(kv, obs, run) {
  const gx = run || JSON.parse((await kv.get("gr:idx")) || "null");
  if (!gx || !gx.ref || !obs.length) return 0;
  const tg = obs.map((o) => o.t).sort((p, q) => p - q)[obs.length >> 1];
  const old = JSON.parse((await kv.get("gr:gc")) || "null");
  if (old && old.ref === gx.ref && old.tg >= tg) return 0;
  let u = run && run.u;
  if (!u) { const b = await kv.get("gr:p:rr:" + gx.ref, { type: "arrayBuffer" }); u = b && (await unpackSrv(b)); }
  if (!u || tg < u.t[0] - 300) return 0;
  let k = 0;
  while (k < u.t.length - 2 && u.t[k + 1] < tg) k++;
  const f = Math.max(0, Math.min(1, (tg - u.t[k]) / (u.t[k + 1] - u.t[k]))), A = u.V[k], B = u.V[k + 1];
  const rate = (o) => { const a = A[o], c = B[o]; return (a >= 2 ? DEC[a] : 0) * (1 - f) + (c >= 2 ? DEC[c] : 0) * f; };
  const P = [];
  for (const s of obs) {
    if (s.t !== tg || s.rp == null) continue;
    const [x, y] = cellOf(s.la, s.lo);
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
    let r = 0, mx = 0, ok = true;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const o = (y + j) * W + x + i; if (!u.has[o]) ok = false; const v = rate(o); r += v; mx = Math.max(mx, v); }
    if (!ok) continue;
    P.push({ x, y, g: (s.rr + s.rp) / 2, r: r / 9, mx });
  }
  const LQ = (g, r) => Math.max(-Math.log(3), Math.min(Math.log(3), Math.log((g + 0.15) / (r + 0.15))));
  /* Kontrolle: der Faktor vom letzten Mal (gleicher Lauf, 10 bis 30 Minuten alt) an den neuen Messungen, gegen ohne */
  const st = JSON.parse((await kv.get("gc:st")) || "null") || { raw: 0, gc: 0, n: 0 };
  const oldF = old && old.ref === gx.ref && tg - old.tg <= 1800 ? old.f || (JSON.parse((await kv.get("gr:gc:" + old.ref + ":" + old.tg)) || "{}")).f : null;
  if (oldF) {
    const F = Int8Array.from(atob(oldF), (c) => c.charCodeAt(0) << 24 >> 24);
    for (const p of P) {
      if (p.g < 0.1 && p.r < 0.1) continue;
      const lf = bil(F, p.x / GC_C, p.y / GC_C) / GC_Q, e = p.r * Math.exp(lf), d0 = Math.log((p.r + 0.15) / (p.g + 0.15)), d1 = Math.log((e + 0.15) / (p.g + 0.15));
      st.raw = st.raw * 0.998 + d0 * d0; st.gc = st.gc * 0.998 + d1 * d1; st.n = st.n * 0.998 + 1;
    }
  }
  const valid = P.filter((p) => (p.g >= 0.2 || p.r >= 0.2) && !(p.g >= 0.3 && p.mx < 0.1));
  const CWg = Math.ceil(W / GC_C), CHg = Math.ceil(H / GC_C), Fq = new Float32Array(CWg * CHg), Fw = new Float32Array(CWg * CHg), s2 = 2 * GC_SIG * GC_SIG, rr = Math.ceil(3 * GC_SIG);
  for (const p of valid) {
    const q = LQ(p.g, p.r), cx = p.x / GC_C, cy = p.y / GC_C;
    for (let yy = Math.max(0, Math.floor(cy - rr)); yy <= Math.min(CHg - 1, Math.ceil(cy + rr)); yy++) for (let xx = Math.max(0, Math.floor(cx - rr)); xx <= Math.min(CWg - 1, Math.ceil(cx + rr)); xx++) {
      const w = Math.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / s2); if (w < 0.01) continue;
      const o = yy * CWg + xx; Fq[o] += w * q; Fw[o] += w;
    }
  }
  const F = new Int8Array(CWg * CHg);
  for (let i = 0; i < F.length; i++) F[i] = Math.max(-127, Math.min(127, Math.round((Fq[i] / (Fw[i] + GC_W0)) * GC_Q)));
  let bin = ""; for (let i = 0; i < F.length; i++) bin += String.fromCharCode(F[i] & 255);
  const n = valid.length;
  await kv.put("gr:gc:" + gx.ref + ":" + tg, JSON.stringify({ ref: gx.ref, tg, n, C: GC_C, CW: CWg, CH: CHg, Q: GC_Q, f: btoa(bin) }), { expirationTtl: 3 * 3600 });
  await kv.put("gr:gc", JSON.stringify({ ref: gx.ref, tg, n }), { expirationTtl: 3 * 3600 });
  for (const k2 of ["raw", "gc", "n"]) st[k2] = Math.round(st[k2] * 1000) / 1000;
  await kv.put("gc:st", JSON.stringify(st));
  if (run) run.tg = tg;
  return n;
}
/* gleich mit einem neuen Lauf (grRun), bevor die App ihn sieht (seit 23.12.2026; vorher erst mit dem nächsten Bild des
   Europa-Radars, also bis zu 5 Minuten später: so lange zeigte die App die neue Vorhersage ohne Angleichung) */
export async function gcFirst(kv, h, ref, buf) {
  const run = { ref, u: await unpackSrv(buf) };
  if (!run.u) return null;
  const n = await gcRun(kv, await tawesNow(h, kv), run);
  return run.tg ? { ref, tg: run.tg, n } : null;
}
/* Ersatz, wenn das Europa-Radar länger ausfällt (dann läuft snRun nicht, das sonst alle 5 Minuten nachmisst) */
export async function gcTick(env, h) {
  const kv = env.GM;
  if (!kv) return;
  const [gx, g] = (await Promise.all([kv.get("gr:idx"), kv.get("gr:gc")])).map((v) => JSON.parse(v || "null")), now = Date.now() / 1000;
  if (!gx || !gx.ref || now - gx.ref > 2 * 3600 || (g && g.ref === gx.ref && now - g.tg < 16 * 60)) return;
  await gcRun(kv, await tawesNow(h, kv));
}
/* Gewicht des Faktors für ein Bild zur Zeit t (Messung zur Zeit tg): bis 90 Minuten danach voll, bis 3 Stunden auslaufend */
export const gcW = (t, tg) => { const d = t - tg; return d <= 5400 ? 1 : Math.max(0, 1 - (d - 5400) / 5400); };
let gcCache = null;
async function gcGet(kv, ref) {
  const p = JSON.parse((await kv.get("gr:gc")) || "null");
  if (!p || p.ref !== ref) return null;
  const k = p.ref + ":" + p.tg;
  if (gcCache && gcCache.k === k) return gcCache.g;
  const g = p.f ? p : JSON.parse((await kv.get("gr:gc:" + k)) || "null");
  if (!g || !g.f) return null;
  g.F = Int8Array.from(atob(g.f), (c) => c.charCodeAt(0) << 24 >> 24);
  gcCache = { k, g };
  return g;
}

/* Feinheiten der Zugbahn (Blockgröße und Glättung des Felds in groben Zellen zu etwa 4,3 km) */
export const MV = [{ k: "52", BS: 12, ST: 6, SIG: 15 }, { k: "35", BS: 8, ST: 4, SIG: 10 }, { k: "26", BS: 6, ST: 3, SIG: 7 }, { k: "17", BS: 4, ST: 2, SIG: 5 }];
/* die zuletzt beste Feinheit für diese Lage (mindestens 20 Bewertungen und besser als 52 km), sonst 52 km wie bisher */
export function mvPick(sk, cls) {
  const t = sk && sk.mv && sk.mv[cls], b0 = t && t[MV[0].k];
  if (!t || !b0 || b0.n < 20) return MV[0];
  let best = MV[0], bs = b0.s + 0.005;
  for (const m of MV.slice(1)) { const e = t[m.k]; if (e && e.n >= 20 && e.s > bs) { bs = e.s; best = m; } }
  return best;
}
/* Messbild von OPERA auf unserem Raster. Jedes wird noch zweimal gebraucht (als Bild von vor 15 Minuten für die Zugbahn und für
   den Vergleich mit GeoSphere): seit 23.12.2026 einmal gelesen und eine Stunde gemerkt, statt es jedes Mal neu zu holen */
export async function opImg(kv, h, t) {
  try {
    const b = await kv.get("sn:im:" + t, { type: "arrayBuffer" });
    if (b && b.byteLength === WH * 5) { const R = new Float32Array(b, 0, WH), has = new Uint8Array(b, WH * 4, WH); let n = 0; for (let i = 0; i < WH; i++) n += has[i]; return { R, has, t, sh: n / WH }; }
  } catch (e) {}
  return opDecode(h, t);
}
async function opKeep(kv, o) {
  const b = new Uint8Array(WH * 5);
  b.set(new Uint8Array(o.R.buffer, o.R.byteOffset, WH * 4)); b.set(o.has, WH * 4);
  try { await kv.put("sn:im:" + o.t, b, { expirationTtl: 3600 }); } catch (e) {}
}

export async function snRun(env, h) {
  const kv = env.GM;
  if (!kv) return;
  const ix = JSON.parse((await kv.get("sn:idx")) || "null") || { l: [] }, now = Date.now() / 1000;
  /* seit 12.12.2026: das Europa-Radar direkt von OPERA (alle 5 Minuten, siehe site/opera.js); jede Minute wird nachgesehen.
     Das Bild davor: 15 Minuten früher (sonst 10 oder 20). Nur wenn OPERA länger nichts liefert, wie früher LibreWXR. */
  let t0 = 0, ta = 0, a = null, b = null, src = "op";
  const tL = await opLatest(h, now, ix.t0).catch(() => null);
  if (tL && tL === ix.t0) return;
  /* seit 23.12.2026: Bilder, in denen die meisten Radare fehlen, erkennen (opCover), merken (bad) und auslassen. Die App
     lässt sie im Radar „Weltweit“ weg und nimmt bei einem längeren Ausfall RainViewer (siehe /op/maps.json). LibreWXR
     hilft dabei nicht: es nimmt dieselben Bilder, und ein leeres Bild sähe hier wie „überall trocken“ aus. */
  const bad = (ix.bad || []).filter((x) => x > now - 4 * 3600);
  let cv = ix.cv || [], ck = ix.ck || 0;
  if (tL) {
    if (bad.includes(tL)) return;
    /* läuft dieses Bild noch vom Durchgang der Minute davor? */
    if ((await kv.get("sn:lock")) === String(tL)) return;
    await kv.put("sn:lock", String(tL), { expirationTtl: 600 });
    for (let t = Math.max(ck + OP_STEP, tL - 1800); t <= tL; t += OP_STEP) {
      const cov = await opCover(h, t).catch(() => null);
      if (cov == null) continue;
      if (opBroken(cov, cv)) { if (!bad.includes(t)) bad.push(t); console.warn("OPERA unvollständig", new Date(t * 1000).toISOString().slice(11, 16), Math.round(cov * 100) + " % statt " + Math.round(OP_COV * 100) + " %"); }
      cv = [...cv, Math.round(cov * 1000) / 1000].slice(-288);
    }
    ck = tL;
    if (bad.includes(tL)) { await kv.put("sn:idx", JSON.stringify(Object.assign({}, ix, { cv, bad, ck }))); return; }
    b = await opDecode(h, tL).catch((e) => { console.warn("OPERA", e && e.message); return null; });
    if (b) await opKeep(kv, b);
    if (b) for (const d of [900, 600, 1200]) { if (bad.includes(tL - d)) continue; a = await opImg(kv, h, tL - d).catch(() => null); if (a && a.sh >= 0.9 * b.sh) { ta = tL - d; break; } a = null; }
    if (b && a) t0 = tL;
    /* gleich nach einem Ausfall fehlt noch das Bild von vor 10 Minuten: auf das nächste warten */
    else if (bad.some((x) => x > tL - 3600)) return;
  }
  if (!t0) {
    /* Ersatz: LibreWXR (alle 10 Minuten), wie vor dem 12.12.2026, nur alle 5 Minuten nachsehen */
    if (Math.floor(now / 60) % 5 !== 4) return;
    src = "lx";
    const mp = await (await h.tfetch("https://api.librewxr.net/public/weather-maps.json", 10000)).json();
    const past = ((mp.radar && mp.radar.past) || []).slice().sort((p, q) => p.time - q.time);
    if (past.length < 2) return;
    const fb = past[past.length - 1];
    if (ix.t0 && fb.time <= ix.t0) return;
    let fa = null, bd = 1e9;
    for (const f of past) { const d = fb.time - f.time; if (d >= 600 && d <= 1800 && Math.abs(d - 900) < bd) { bd = Math.abs(d - 900); fa = f; } }
    if (!fa) return;
    [b, a] = await Promise.all([snDecode(h, mp.host + fb.path), snDecode(h, mp.host + fa.path)]);
    if (!b || !a) return;
    t0 = fb.time; ta = fa.time;
  }
  const dt = t0 - ta;
  const gi = JSON.parse((await kv.get("gr:idx")) || "null"), bf = gi && gi.bf && gi.bf.f > 0 && t0 - gi.bf.t < 3 * 3600 ? gi.bf.f : 1;
  for (const R of [a.R, b.R]) for (let i = 0; i < WH; i++) R[i] *= bf;
  const st = { bf, src };
  /* Zugbahn vor den Korrekturen (gleiche Grundlage für beide Bilder). Seit 8.12.2026 in mehreren Feinheiten (Blöcke von
     etwa 52, 35, 26 und 17 km); welche zuletzt am besten traf, lernt die Bewertung (skRun, getrennt für Gewitterlagen und
     sonst). Gerechnet wird mit der besten; die anderen werden nur für die Bewertung gemerkt. Feiner als etwa 15 km geht
     nicht sinnvoll: in kleineren Blöcken steckt zu wenig Regen, um die Zugrichtung zu erkennen (Test vom 8.12.2026:
     35 km war schon schlechter als 52 km, bei Schnee). */
  const cls = ix.st && ix.st.ltg > 0 ? "c" : "s", pick = mvPick(JSON.parse((await kv.get("sk:v")) || "null"), cls), MVB = {};
  const pre = snCoarse(a.R, b.R);
  for (const m of MV) { try { MVB[m.k] = snMotion(a.R, b.R, dt, m.BS, m.ST, pre); } catch (e) {} }
  let blocks = MVB[pick.k] || snMotion(a.R, b.R, dt);
  st.mv = pick.k; st.cls = cls;
  try { await kv.put("sn:mvv:" + t0, JSON.stringify({ c: cls, v: Object.fromEntries(Object.entries(MVB).map(([k, B]) => [k, B.map((q) => [q.x, q.y, +q.u.toFixed(6), +q.v.toFixed(6), +q.g.toExponential(3)])])) }), { expirationTtl: 3 * 3600 }); } catch (e) {}
  /* mit dem letzten Durchgang glätten (Wind ändert sich langsam): dessen Blöcke mit halbem Gewicht dazu */
  const old = JSON.parse((await kv.get("sn:mv")) || "null");
  if (old && t0 - old.t <= 1500 && Array.isArray(old.b)) blocks = blocks.concat(old.b.map((q) => ({ x: q[0], y: q[1], u: q[2], v: q[3], g: q[4], w: 0.5 })));
  st.blk = blocks.filter((q) => !q.w).length;
  const fld = snField(blocks, pick.SIG);
  try { st.ltg = await snLightning(h, b.R); } catch (e) { st.ltg = -1; }
  try {
    const obs = await tawesNow(h, kv);
    /* Vergleich mit dem Messbild, das zur Mitte der 10 Minuten der Station am besten passt; was seither weitergezogen ist,
       wird mit der Zugbahn verschoben */
    const ts = obs.length ? obs.map((o) => o.t).sort((p, q) => p - q)[obs.length >> 1] - 300 : t0;
    const useB = Math.abs(ts - t0) <= Math.abs(ts - ta), tc = useB ? t0 : ta;
    const sh = (x, y, e) => [bil(fld.U, x / C, y / C) * C * e, bil(fld.V, x / C, y / C) * C * e];
    if (Math.abs(ts - tc) <= 600 && t0 - ts < 1800) Object.assign(st, snGauges(b.R, useB ? b.R : a.R, obs, sh, tc - ts, t0 - ts));
    try { st.gb = await gbLearn(kv, obs); } catch (e) { st.gb = -1; }
    try { st.gc = await gcRun(kv, obs); } catch (e) { st.gc = -1; console.warn("gcRun", e && e.message); }
  } catch (e) { st.gerr = String((e && e.message) || e).slice(0, 60); }
  const fr = snExtrapolate(b.R, b.has, fld), t = fr.map((_, k) => t0 + k * SN_STEP);
  let n = 0;
  for (let i = 0; i < WH; i++) if (b.has[i]) n++;
  const buf = await gz([b.has, ...fr], { v: 1, t, base: t0, n, W, H, nV: fr.length, S: false, SM: 0, CC: 0, src: "sn" });
  await kv.put("gr:p:sn:" + t0, buf, { expirationTtl: 3 * 3600 });
  /* das Messbild allein (Europa-Radar mit Regenmessern, klein): zeigt die App im Radar „Österreich“ als Rückblick, wenn
     GeoSphere länger nichts Neues liefert (gesehen am 9.12.2026: von 11 Uhr bis nach Mittag nichts) */
  try { await kv.put("gr:p:so:" + t0, await gz([b.has, fr[0]], { v: 1, t: [t0], base: t0, n, W, H, nV: 1, S: false, SM: 0, CC: 0, src: "so" }), { expirationTtl: 3 * 3600 }); } catch (e) {}
  /* Wahrscheinlichkeit aus 20 Varianten (für „Nächste 2 Stunden“ und die Regen-Hinweise) */
  try {
    const t1 = Date.now(), P = snEnsemble(b.R, b.has, fld, t0);
    await kv.put("gr:p:snp:" + t0, await gz([b.has, ...P], { v: 1, t, base: t0, n, W, H, nV: P.length, S: false, SM: 0, CC: 0, src: "snp" }), { expirationTtl: 3 * 3600 });
    st.ens = 20; st.ems = Date.now() - t1;
  } catch (e) { st.eerr = String((e && e.message) || e).slice(0, 60); }
  const own = blocks.filter((q) => !q.w).map((q) => [q.x, q.y, +q.u.toFixed(6), +q.v.toFixed(6), +q.g.toExponential(3)]);
  await kv.put("sn:mv", JSON.stringify({ t: t0, b: own }), { expirationTtl: 3600 });
  const l = [...(ix.l || []), t0].filter((x) => x > t0 - 3 * 3600).slice(-40);
  await kv.put("sn:idx", JSON.stringify({ t0, at: Math.round(Date.now() / 1000), l, st, cv, bad, ck }));
}

/* ============ Bewertung (selbstlernend) ============
   Bei jedem neuen Messbild von GeoSphere (INCA, mit Regenmessern, gilt als Wahrheit) werden die Vorhersagen verglichen,
   die für genau diese Zeit gemacht wurden: unsere Kurzvorhersage, die Radar-Vorhersage von GeoSphere und das Wettermodell.
   Maß: FSS (Fractions Skill Score) für „Regen ab 0,3 mm/h“ in Feldern von 5 x 5 km; 1 = perfekt, 0 = wertlos. Gemittelt über
   die letzten Wochen (gleitend), je Vorlauf. Die App gewichtet damit, wem sie wann mehr glaubt. */
const THR = code(0.3);
export function fss(F, T, has, thr) {
  const TH = thr || THR;
  const B = 5;
  let num = 0, den = 0;
  for (let by = 0; by + B <= H; by += B) for (let bx = 0; bx + B <= W; bx += B) {
    let n = 0, nf = 0, no = 0;
    for (let y = by; y < by + B; y++) for (let x = bx; x < bx + B; x++) { const k = y * W + x; if (!has[k] || !F[k] || !T[k]) continue; n++; if (F[k] >= TH) nf++; if (T[k] >= TH) no++; }
    if (n < 10) continue;
    const ff = nf / n, fo = no / n;
    num += (ff - fo) ** 2; den += ff * ff + fo * fo;
  }
  return den >= 8 ? 1 - num / den : null;
}
const MW = [0, 0.15, 0.3, 0.5, 0.7, 1], THR1 = code(1);
/* gelerntes Gewicht je Vorlauf (nur mit mindestens 12 Vergleichen), sonst null */
export function mwPub(sk) {
  const o = {};
  for (const [L, e] of Object.entries((sk && sk.mw) || {})) if (e && e.n >= 12 && e.s && e.s.length === MW.length) o[L] = MW[e.s.indexOf(Math.max(...e.s))];
  return Object.keys(o).length ? o : null;
}
/* Bewertung nur in Österreich (seit 17.12.2026): GeoSphere (INCA) ist nur dort verlässlich, wo es österreichische Radare und
   Messstationen gibt. Am Rand des Gebiets zeigte INCA am 17.12.2026 abends kein Regen, während es in Norditalien und im
   Tessin regnete (Flughäfen Mailand, Lugano: Regen); das Europa-Radar sah den Regen richtig und wurde dafür als „falsch“
   gewertet (Trefferquote 0,03 statt sonst 0,7 bis 0,8). Gebiet: Zellen bis 12 km um eine Station von GeoSphere (TAWES). */
let ATM = null;
async function atMask(kv) {
  if (ATM) return ATM;
  const meta = JSON.parse((await kv.get("rq:meta")) || "null");
  if (!meta || meta.length < 100) return null;
  const M = new Uint8Array(WH), r = Math.ceil(12 / 1.08);
  for (const m of meta) {
    const [x0, y0] = cellOf(m[2], m[3]);
    if (x0 < -r || y0 < -r || x0 >= W + r || y0 >= H + r) continue;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (i * i + j * j > r * r) continue; const x = x0 + i, y = y0 + j; if (x >= 0 && y >= 0 && x < W && y < H) M[y * W + x] = 1; }
  }
  ATM = M;
  return M;
}
export async function skRun(env, ref, d, ncBytes) {
  const kv = env.GM, T = d.V[0], sk = JSON.parse((await kv.get("sk:v")) || "null") || { sn: {}, gs: {}, gm: {} }, done = [];
  /* derselbe Lauf schon bewertet (zwei Durchgänge gleichzeitig): nicht doppelt zählen */
  const pubOf = () => { const pub = {}; for (const s of ["sn", "gs", "gm"]) { pub[s] = {}; for (const [L, e] of Object.entries(sk[s] || {})) if (e[1] >= 4) pub[s][L] = e[0]; } const mw = mwPub(sk); if (mw) pub.mw = mw; return pub; };
  if (sk.at >= ref) return pubOf();
  let has = d.has;
  try { const M = await atMask(kv); if (M) { has = new Uint8Array(d.has.length); for (let i = 0; i < has.length; i++) has[i] = d.has[i] && M[i] ? 1 : 0; } } catch (e) {}
  /* einmalig nach der Umstellung: die alten Werte (mit dem Rand bewertet) zählen nur noch wenig, damit die neuen schnell gelten */
  if (!sk.m1) { for (const s0 of ["sn", "gs", "gm"]) for (const e of Object.values(sk[s0] || {})) e[1] = Math.min(e[1], 4); for (const e of Object.values(sk.mw || {})) if (e && e.n != null) e.n = Math.min(e.n, 12); sk.m1 = 1; }
  const upd = (src, L, x) => { if (x == null) return; const e = sk[src][L] || [0.5, 0]; const a = Math.max(0.03, 1 / (e[1] + 1)); e[0] = Math.round((e[0] + a * (x - e[0])) * 10000) / 10000; e[1] = Math.min(9999, e[1] + 1); sk[src][L] = e; done.push(src + L + ":" + x.toFixed(2)); };
  const sx = JSON.parse((await kv.get("sn:idx")) || "null");
  /* jede Vorhersage nur einmal lesen und nur merken, was gebraucht wird (alle Bilder zusammen wären zu viel für den Speicher):
     von unserer das Bild für genau diese Zeit, ihr Messbild und wo sie Daten hat, von GeoSphere das Bild für diese Zeit */
  const SNC = new Map(), RRC = new Map(), rd = async (k) => { const b = await kv.get(k, { type: "arrayBuffer" }); return b && (await unpackSrv(b)); };
  const snAt = async (t0) => { if (!SNC.has(t0)) { let r = null; try { const u = await rd("gr:p:sn:" + t0); if (u) r = { F: u.V[(ref - t0) / SN_STEP].slice(), V0: u.V[0].slice(), has: u.has.slice() }; } catch (e) {} SNC.set(t0, r); } return SNC.get(t0); };
  const rrAt = async (r0) => { if (!RRC.has(r0)) { let r = null; try { const u = await rd("gr:p:rr:" + r0), k = u ? u.t.findIndex((t) => Math.abs(t - ref) < 60) : -1; if (k >= 0) r = u.V[k].slice(); } catch (e) {} RRC.set(r0, r); } return RRC.get(r0); };
  if (sx && sx.l) for (const L of [0, 15, 30, 45, 60]) {
    let best = null;
    for (const t0 of sx.l) { const lead = ref - t0; if (lead < 0 || lead > 3600 || lead % SN_STEP) continue; if (Math.abs(lead - L * 60) <= 300 && (!best || Math.abs(lead - L * 60) < Math.abs(ref - best - L * 60))) best = t0; }
    if (best == null) continue;
    try { const u = await snAt(best); if (u) upd("sn", L, fss(u.F, T, has)); } catch (e) {}
  }
  for (const L of [15, 30, 45, 60, 90, 120, 150, 180]) {
    try { const F = await rrAt(ref - L * 60); if (F) upd("gs", L, fss(F, T, has)); } catch (e) {}
  }
  if (ref % 3600 === 0) {
    try {
      const gi = JSON.parse((await kv.get("gm:idx")) || "null");
      if (gi && gi.ref && ref > gi.ref && (gi.t || []).indexOf(ref) >= 0) {
        const nc = await ncBytes(kv, ["gm", String(gi.ref), String(ref)]);
        if (nc) { const m = await convert(nc, "tp", null); upd("gm", Math.min(12, Math.round((ref - gi.ref) / 3600)) * 60, fss(m.V[0], T, has)); }
      }
    } catch (e) {}
  }
  /* Mischung lernen (seit 8.12.2026): statt eines festen Gewichts wird je Vorlauf (15, 30, 45, 60 Minuten) gemessen, welche
     Mischung aus unserer Kurzvorhersage und der Radar-Vorhersage von GeoSphere am besten trifft. GeoSphere wie in der App:
     der Lauf, der zur Zeit unserer Kurzvorhersage schon da war (er kommt etwa 20 Minuten nach seiner Bezugszeit).
     Maß: Mittel aus FSS ab 0,3 mm/h und ab 1 mm/h (leichter und kräftiger Niederschlag). Test am 8.12.2026 (Schnee in
     Österreich, 3 Stunden): ab 0,3 mm/h war GeoSphere allein am besten, ab 1 mm/h eine Mischung mit 50 bis 70 % von uns. */
  if (sx && sx.l) {
    sk.mw = sk.mw || {};
    for (const L of [15, 30, 45, 60]) {
      try {
        let t0 = null;
        for (const x of sx.l) { const ld = ref - x; if (ld % SN_STEP || Math.abs(ld - L * 60) > 300) continue; if (t0 == null || Math.abs(ld - L * 60) < Math.abs(ref - t0 - L * 60)) t0 = x; }
        if (t0 == null) continue;
        const u = await snAt(t0), S = u && u.F;
        if (!S) continue;
        let Gv = null;
        for (let r = Math.floor((t0 - 1200) / 900) * 900, n = 0; n < 3 && !Gv; r -= 900, n++) Gv = await rrAt(r);
        if (!Gv) continue;
        const M = new Uint8Array(S.length), e = sk.mw[L] || (sk.mw[L] = { s: MW.map(() => 0.5), n: 0 });
        let got = false;
        const sc = MW.map((w) => {
          for (let o = 0; o < M.length; o++) { if (!has[o]) continue; const a = S[o], c = Gv[o]; if (!a || !c) { M[o] = a || c; continue; } if (a === 1 && c === 1) { M[o] = 1; continue; } M[o] = code(DEC[a] * w + DEC[c] * (1 - w)); }
          const f1 = fss(M, T, has, THR), f2 = fss(M, T, has, THR1);
          if (f1 == null) return null; got = true;
          return f2 == null ? f1 : (f1 + f2) / 2;
        });
        if (!got || sc.some((x) => x == null)) continue;
        const a = Math.max(0.03, 1 / (e.n + 1));
        e.s = e.s.map((v, i) => Math.round((v + a * (sc[i] - v)) * 10000) / 10000); e.n = Math.min(9999, e.n + 1);
        done.push("mw" + L + ":" + MW[sc.indexOf(Math.max(...sc))]);
      } catch (e) {}
    }
  }
  /* Feinheit der Zugbahn lernen: dasselbe Messbild unserer Kurzvorhersage mit jeder gemerkten Zugbahn weiterschieben und
     gegen dieses Messbild prüfen (Vorlauf 15 bis 60 Minuten, Mittel aus FSS ab 0,3 und ab 1 mm/h), getrennt nach Lage */
  if (sx && sx.l) {
    sk.mv = sk.mv || {};
    for (const L of [15, 30, 45, 60]) {
      try {
        let t0 = null;
        for (const x of sx.l) { const ld = ref - x; if (ld % SN_STEP || Math.abs(ld - L * 60) > 300) continue; if (t0 == null || Math.abs(ld - L * 60) < Math.abs(ref - t0 - L * 60)) t0 = x; }
        if (t0 == null) continue;
        const mvv = JSON.parse((await kv.get("sn:mvv:" + t0)) || "null");
        if (!mvv || !mvv.v) continue;
        const u = await snAt(t0);
        if (!u) continue;
        const R0 = new Float32Array(WH), V0 = u.V0;
        for (let i = 0; i < WH; i++) R0[i] = V0[i] >= 2 ? DEC[V0[i]] : 0;
        const WB0 = wetBlocks(R0, 4);
        const tab = (sk.mv[mvv.c] = sk.mv[mvv.c] || {});
        for (const m of MV) {
          const B = mvv.v[m.k];
          if (!B) continue;
          const F = snShift(R0, u.has, snField(B.map((q) => ({ x: q[0], y: q[1], u: q[2], v: q[3], g: q[4] })), m.SIG), ref - t0, 0.2, WB0, has);
          const f1 = fss(F, T, has, THR), f2 = fss(F, T, has, THR1);
          if (f1 == null) continue;
          const x = f2 == null ? f1 : (f1 + f2) / 2, e = tab[m.k] || (tab[m.k] = { s: 0.5, n: 0 }), a = Math.max(0.02, 1 / (e.n + 1));
          e.s = Math.round((e.s + a * (x - e.s)) * 10000) / 10000; e.n = Math.min(99999, e.n + 1);
        }
      } catch (e) {}
    }
    for (const c of Object.keys(sk.mv)) done.push("mv" + c + ":" + mvPick(sk, c).k);
  }
  sk.at = ref;
  await kv.put("sk:v", JSON.stringify(sk));
  console.log("Bewertung", ref, done.join(" "));
  /* für die App: nur Werte mit genug Vergleichen */
  return pubOf();
}

/* Gewicht unserer Kurzvorhersage gegen GeoSphere (0 bis 1) aus der Bewertung; ohne Bewertung Startwerte */
const SK0 = { sn: (L) => 0.82 - 0.005 * L, gs: (L) => 0.74 - 0.0022 * L, gm: (L) => 0.45 };
export function skAt(tab, src, L) {
  const ks = tab && tab[src] ? Object.keys(tab[src]).map(Number).sort((a, b) => a - b) : [];
  if (!ks.length) return SK0[src](L);
  if (L <= ks[0]) return tab[src][ks[0]];
  for (let i = 1; i < ks.length; i++) if (L <= ks[i]) { const f = (L - ks[i - 1]) / (ks[i] - ks[i - 1]); return tab[src][ks[i - 1]] * (1 - f) + tab[src][ks[i]] * f; }
  return tab[src][ks[ks.length - 1]];
}
function mwAt(mw, L) {
  const ks = Object.keys(mw).map(Number).sort((a, b) => a - b);
  if (L <= ks[0]) return mw[ks[0]];
  for (let i = 1; i < ks.length; i++) if (L <= ks[i]) { const f = (L - ks[i - 1]) / (ks[i] - ks[i - 1]); return mw[ks[i - 1]] * (1 - f) + mw[ks[i]] * f; }
  return mw[ks[ks.length - 1]];
}
export function snWeight(tab, leadSn, leadGs, t, t0) {
  const end = Math.max(0, Math.min(1, (t0 + 3600 - t) / 1200));
  /* gelernte Mischung (siehe skRun), sonst nach der Trefferquote beider */
  if (tab && tab.mw) return mwAt(tab.mw, leadSn / 60) * end;
  const a = Math.max(0.05, skAt(tab, "sn", leadSn / 60)), b = Math.max(0.05, skAt(tab, "gs", leadGs / 60));
  return ((a * a) / (a * a + b * b)) * end;
}

/* ============ Regenwahrscheinlichkeit am Ort (nächste 2 Stunden, alle 5 Minuten) ============
   Anteil der Zellen mit Regen (ab 0,2 mm/h) in einem Kreis um den Ort, der mit dem Vorlauf wächst (1,5 km + 0,12 km je
   Minute): so wird aus „genau hier ja oder nein“ eine ehrliche Wahrscheinlichkeit, weil der Ort einer Regenzelle mit
   der Zeit unsicherer wird. Unsere Kurzvorhersage und GeoSphere gemischt wie in der App. */
const cache = { sn: null, gs: null, t: null, sp: null };
async function getPk(kv, key, slot) {
  if (cache[slot] && cache[slot].key === key) return cache[slot].u;
  const b = await kv.get(key, { type: "arrayBuffer" });
  const u = b ? await unpackSrv(b) : null;
  cache[slot] = { key, u };
  return u;
}
const WET = code(0.2);
function around(Vk, has, x, y, km) {
  const r = Math.max(1, km / 1.08), r2 = r * r, ri = Math.ceil(r);
  let n = 0, w = 0, s = 0;
  for (let j = -ri; j <= ri; j++) for (let i = -ri; i <= ri; i++) {
    if (i * i + j * j > r2) continue;
    const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
    const k = yy * W + xx, v = Vk[k]; if (!has[k] || !v) continue;
    n++; if (v >= WET) { w++; s += DEC[v]; }
  }
  if (n < 3) return null;
  const c = Vk[y * W + x];
  return { p: w / n, r: c >= WET ? DEC[c] : w ? s / w : 0 };
}
export async function ptServe(env, la, lo) {
  const kv = env.GM, [x, y] = cellOf(la, lo);
  if (x < 0 || y < 0 || x >= W || y >= H) return { ok: 0 };
  const [sx, gx, sk, gb] = await Promise.all([kv.get("sn:idx"), kv.get("gr:idx"), kv.get("sk:v"), kv.get("nc:gb")]).then((a) => a.map((v) => JSON.parse(v || "null")));
  const now = Date.now() / 1000;
  /* alle Pakete gleichzeitig holen (bis 24.12.2026 nacheinander: beim Öffnen im Mittel 0,6 Sekunden, manchmal 1,5) */
  const nil = () => null, sF = sx && now - sx.t0 < 40 * 60, [sn, sp0, gs, tt, gc] = await Promise.all([
    sF ? getPk(kv, "gr:p:sn:" + sx.t0, "sn") : null, sF ? getPk(kv, "gr:p:snp:" + sx.t0, "sp").catch(nil) : null, gx && gx.ref ? getPk(kv, "gr:p:rr:" + gx.ref, "gs") : null,
    gx && gx.t2 ? getPk(kv, "gr:p:t:" + gx.t2, "t").catch(nil) : null, gx && gx.ref ? gcGet(kv, gx.ref).catch(nil) : null]);
  /* Wahrscheinlichkeit aus den 20 Varianten (wenn vorhanden): Mittel in einem kleinen Kreis um den Ort */
  const sp = sn ? sp0 : null;
  const pAround = (Pk, km) => { const r = Math.max(1, km / 1.08), ri = Math.ceil(r); let s2 = 0, n = 0; for (let j = -ri; j <= ri; j++) for (let i = -ri; i <= ri; i++) { if (i * i + j * j > r * r) continue; const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const k = yy * W + xx; if (!sp.has[k]) continue; s2 += Pk[k]; n++; } return n ? s2 / n / 100 : null; };
  if (!sn && !gs) return { ok: 0 };
  const tab = {};
  if (sk) { for (const s of ["sn", "gs"]) { tab[s] = {}; for (const [L, e] of Object.entries(sk[s] || {})) if (e[1] >= 4) tab[s][L] = e[0]; } const mw = mwPub(sk); if (mw) tab.mw = mw; }
  const out = { ok: 1, t: [], p: [], r: [], t0: sn ? sx.t0 : null, ref: gs ? gx.ref : null, ens: sp ? 20 : 0 };
  /* Schnee oder Regen am Ort: Temperatur von GeoSphere (INCA, höchstens 1 °C = Schnee) */
  if (tt && tt.S) out.s = tt.S[y * W + x] ? 1 : 0;
  const rad = (lead) => 1.5 + 0.12 * Math.max(0, lead) / 60;
  /* an den Regenmessern angeglichen (gcRun); ohne frischen Faktor wie bisher mit gbFactor */
  const gcL = gs && gc ? bil(gc.F, x / gc.C, y / gc.C) / gc.Q : 0;
  const gsAt = (t) => {
    if (!gs) return null;
    let k = -1;
    for (let i = 0; i < gs.t.length - 1; i++) if (gs.t[i] <= t && gs.t[i + 1] >= t) { k = i; break; }
    if (k < 0) return null;
    const f = (t - gs.t[k]) / (gs.t[k + 1] - gs.t[k]), A = around(gs.V[k], gs.has, x, y, rad(gs.t[k] - gx.ref)), B = around(gs.V[k + 1], gs.has, x, y, rad(gs.t[k + 1] - gx.ref));
    /* Menge an den Regenmessern nachgemessen (gbLearn), getrennt nach Schnee und Regen */
    const q = gc ? Math.exp(gcL * gcW(t, gc.tg)) : out.s != null ? gbFactor(gb, out.s === 1, (t - gx.ref) / 60) : 1;
    if (!A || !B) { const z = A || B; return z ? { p: z.p, r: z.r * q } : null; }
    return { p: A.p * (1 - f) + B.p * f, r: (A.r * (1 - f) + B.r * f) * q };
  };
  for (let t = Math.ceil(now / 300) * 300; t <= now + 7200; t += 300) {
    let s = null;
    if (sn && t >= sx.t0 && t <= sx.t0 + 3600) {
      const k = Math.round((t - sx.t0) / SN_STEP);
      s = around(sn.V[k], sn.has, x, y, rad(t - sx.t0));
      const pe = sp && sp.V[k] ? pAround(sp.V[k], 1.5 + 0.04 * (t - sx.t0) / 60) : null;
      if (s && pe != null) s = { p: pe, r: s.r };
    }
    const g = gsAt(t);
    let v = null;
    if (s && g) { const w = snWeight(tab, t - sx.t0, t - gx.ref, t, sx.t0); v = { p: w * s.p + (1 - w) * g.p, r: w * s.r + (1 - w) * g.r }; }
    else v = s || g;
    if (!v) continue;
    out.t.push(t); out.p.push(Math.round(v.p * 100) / 100); out.r.push(Math.round(v.r * 100) / 100);
  }
  return out;
}
