/* ============ DWD-Radar in den Kacheln des Radars „Weltweit“ (seit 12.12.2026) ============
   In Deutschland und rundherum (bis 150 km um die DWD-Radare) statt OPERA das Radar des Deutschen Wetterdienstes (RADOLAN RV,
   1 km, alle 5 Minuten, über Bright Sky). Geprüft am 12.12.2026 an 30 deutschen Orten mit DWD-Messstation (84 Stunden): die
   Stundensumme lag mit dem DWD-Radar im Mittel 0,034 mm daneben, mit OPERA 0,075 mm (OPERA zeigt die größte Reflektivität
   über der ganzen Säule und überschätzt leichten Niederschlag); der DWD ist außerdem etwa 1 Minute früher fertig.
   Umrechnung in das Format der Kacheln (Grauwert = dBZ + 32) mit Z = 200 R^1,6, wie überall in der App; zwischen 120 und
   150 km um das nächste DWD-Radar fließend in OPERA übergeblendet (keine Kante). */
const RS = 6370.04, SP0 = Math.PI / 3, SL0 = Math.PI / 18;
function stereo(la, lo) {
  const f = (la * Math.PI) / 180, l = (lo * Math.PI) / 180, k = (1 + Math.sin(SP0)) / (1 + Math.sin(f));
  return [RS * k * Math.cos(f) * Math.sin(l - SL0), -RS * k * Math.cos(f) * Math.cos(l - SL0)];
}
const DWD_RADARS = [[53.56, 6.75], [54.0, 10.05], [51.13, 13.77], [49.54, 12.40], [53.34, 7.02], [51.41, 6.97], [47.87, 8.0], [51.31, 8.80], [52.46, 9.69], [48.17, 12.10], [48.04, 10.22], [50.50, 11.14], [50.11, 6.55], [49.98, 8.71], [52.65, 13.86], [54.18, 12.06], [48.59, 9.78], [52.16, 11.18]];
const kmTo = (la, lo, a, b) => { const x = ((b - lo) * Math.PI / 180) * Math.cos(((la + a) * Math.PI) / 360), y = ((a - la) * Math.PI) / 180; return 6371 * Math.hypot(x, y); };
const dMin = (la, lo) => { let m = 1e9; for (const r of DWD_RADARS) { const d = kmTo(la, lo, r[0], r[1]); if (d < m) m = d; } return m; };
const R_IN = 120, R_OUT = 150;

/* Kachel (z, x, y, Größe S) liegt ganz oder teilweise im DWD-Gebiet? */
export function dwdTouches(z, x, y) {
  const n = 2 ** z, lo0 = (x / n) * 360 - 180, lo1 = ((x + 1) / n) * 360 - 180;
  const la = (v) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / n))) * 180) / Math.PI, la0 = la(y + 1), la1 = la(y);
  if (la1 < 45.5 || la0 > 56.5 || lo1 < 3 || lo0 > 17.5) return false;
  /* nächster Punkt der Kachel zu irgendeinem DWD-Radar */
  for (const r of DWD_RADARS) { const cla = Math.max(la0, Math.min(la1, r[0])), clo = Math.max(lo0, Math.min(lo1, r[1])); if (kmTo(cla, clo, r[0], r[1]) < R_OUT) return true; }
  return false;
}

/* DWD-Werte in die Kachel mischen. px: RGBA der OPERA-Kachel (Grauwert = dBZ + 32, Alpha 255 = Echo, 0 = trocken,
   1 = keine Daten). Ergebnis: true, wenn das DWD-Bild für diese Zeit da war. */
export async function dwdMerge(tfetch, px, t, z, x, y, S) {
  const n = 2 ** z, N = n * S;
  const lonOf = (p) => (p / N) * 360 - 180, latOf = (p) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * p) / N))) * 180) / Math.PI;
  const la0 = latOf(y * S + S), la1 = latOf(y * S), lo0 = lonOf(x * S), lo1 = lonOf(x * S + S);
  const cla = (la0 + la1) / 2, clo = (lo0 + lo1) / 2;
  const half = Math.max(kmTo(cla, clo, la1, lo0), kmTo(cla, clo, la0, lo1), kmTo(cla, clo, la1, lo1), kmTo(cla, clo, la0, lo0)) + 3;
  const iso = new Date(t * 1000).toISOString().slice(0, 19) + "Z";
  const u = "https://api.brightsky.dev/radar?lat=" + cla.toFixed(4) + "&lon=" + clo.toFixed(4) + "&distance=" + Math.min(700000, Math.round(half * 1000)) + "&format=compressed&date=" + iso + "&last_date=" + iso;
  const r = await tfetch(u, 10000);
  if (!r.ok) return false;
  const j = await r.json(), fr = (j.radar || []).find((q) => Date.parse(q.timestamp) / 1000 === t);
  if (!fr || !fr.precipitation_5) return false;
  const bin = Uint8Array.from(atob(fr.precipitation_5), (c) => c.charCodeAt(0));
  const v = new Uint16Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
  /* Lage des Ausschnitts (wie in der App, dwGeometry): Ecken in der stereographischen Projektion */
  let pts = j.geometry && (j.geometry.coordinates || j.geometry);
  while (Array.isArray(pts) && Array.isArray(pts[0]) && Array.isArray(pts[0][0])) pts = pts[0];
  if (!Array.isArray(pts) || pts.length < 4) return false;
  const P = pts.slice(0, 4).map((c) => ({ xy: stereo(+c[1], +c[0]) }));
  const by = (f) => P.slice().sort((a, b) => f(a) - f(b));
  const TL = by((p) => p.xy[0] - p.xy[1])[0], BL = by((p) => p.xy[0] + p.xy[1])[0], TR = by((p) => p.xy[0] + p.xy[1])[3];
  const wkm = Math.hypot(TR.xy[0] - TL.xy[0], TR.xy[1] - TL.xy[1]), hkm = Math.hypot(BL.xy[0] - TL.xy[0], BL.xy[1] - TL.xy[1]), cnt = v.length;
  let W = Math.round(Math.sqrt((cnt * wkm) / (hkm || 1))), H = Math.round(cnt / W);
  for (let d = -3; d <= 3 && W * H !== cnt; d++) { const w = W + d; if (w > 0 && cnt % w === 0) { W = w; H = cnt / w; } }
  if (W * H !== cnt) return false;
  const ax = TR.xy[0] - TL.xy[0], ay = TR.xy[1] - TL.xy[1], bx = BL.xy[0] - TL.xy[0], by2 = BL.xy[1] - TL.xy[1], det = ax * by2 - ay * bx;
  /* Gitter alle 16 Punkte: Lage im Ausschnitt und Entfernung zum nächsten DWD-Radar */
  const STP = 16, GN = S / STP + 1, GU = new Float64Array(GN * GN), GW = new Float64Array(GN * GN), GD = new Float64Array(GN * GN);
  for (let jj = 0; jj < GN; jj++) {
    const la = latOf(y * S + jj * STP);
    for (let ii = 0; ii < GN; ii++) {
      const lo = lonOf(x * S + ii * STP), q = stereo(la, lo), vx = q[0] - TL.xy[0], vy = q[1] - TL.xy[1], o = jj * GN + ii;
      GU[o] = (vx * by2 - vy * bx) / det; GW[o] = (ax * vy - ay * vx) / det; GD[o] = dMin(la, lo);
    }
  }
  const ip = (A, q, uu, ww) => (A[q] * (1 - uu) + A[q + 1] * uu) * (1 - ww) + (A[q + GN] * (1 - uu) + A[q + GN + 1] * uu) * ww;
  for (let py = 0; py < S; py++) {
    const gj = Math.min(GN - 2, (py / STP) | 0), ww = (py + 0.5 - gj * STP) / STP;
    for (let pxx = 0; pxx < S; pxx++) {
      const gi = Math.min(GN - 2, (pxx / STP) | 0), uu = (pxx + 0.5 - gi * STP) / STP, q = gj * GN + gi;
      const dk = ip(GD, q, uu, ww);
      if (dk >= R_OUT) continue;
      const U = ip(GU, q, uu, ww), Wv = ip(GW, q, uu, ww);
      if (U < 0 || U > 1 || Wv < 0 || Wv > 1) continue;
      const raw = v[Math.round(Wv * (H - 1)) * W + Math.round(U * (W - 1))];
      if (raw >= 60000) continue;
      const o = (py * S + pxx) * 4, Rd = raw * 0.12;
      /* OPERA an dieser Stelle als Regen (mm/h) */
      const a = px[o + 3], Ro = a === 255 ? Math.pow(Math.pow(10, (px[o] - 32) / 10) / 200, 0.625) : 0;
      const wD = dk <= R_IN ? 1 : (R_OUT - dk) / (R_OUT - R_IN), Rm = wD * Rd + (1 - wD) * (a === 1 ? Rd : Ro);
      const dbz = Rm > 0 ? 10 * Math.log10(200 * Math.pow(Rm, 1.6)) : -99;
      if (dbz >= 8) { const g = Math.max(0, Math.min(255, Math.round(dbz + 32))); px[o] = px[o + 1] = px[o + 2] = g; px[o + 3] = 255; }
      else { px[o] = px[o + 1] = px[o + 2] = 0; px[o + 3] = 0; }
    }
  }
  return true;
}
