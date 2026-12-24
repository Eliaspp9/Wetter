/* ============ Lernen aus den letzten Wochen: Sonnenschein, Temperatur bei Wetterwechsel, Regenstunden ============
   Neu am 25.12.2026. Hier stehen nur die Rechnungen (ohne Abfragen); benutzt von site/skprev.js (heute und morgen) und
   site/ki.js (ab übermorgen). Gelernt wird immer aus „Vorhersage vom Vortag gegen Messung“ der letzten 4 bis 6 Wochen.
   Geprüft an 207 Tagen (1. Juni bis 24. Dezember 2026: Sommer, Herbst, Winter), 26 Stationen in Österreich und 45 Flughäfen auf
   allen Kontinenten, jeweils nur mit den Tagen davor gelernt. Zahlen: siehe die einzelnen Teile. */

/* symmetrisches Gleichungssystem H·x = g (Cholesky); in H zählt nur die untere Hälfte, k×k */
export function solve(H, g, k) {
  const L = new Float64Array(k * k), u = new Float64Array(k), x = new Float64Array(k);
  for (let i = 0; i < k; i++) for (let j = 0; j <= i; j++) {
    let s = H[i * k + j];
    for (let l = 0; l < j; l++) s -= L[i * k + l] * L[j * k + l];
    L[i * k + j] = i === j ? Math.sqrt(Math.max(1e-9, s)) : s / L[j * k + j];
  }
  for (let i = 0; i < k; i++) { let s = g[i]; for (let l = 0; l < i; l++) s -= L[i * k + l] * u[l]; u[i] = s / L[i * k + i]; }
  for (let i = k - 1; i >= 0; i--) { let s = u[i]; for (let l = i + 1; l < k; l++) s -= L[l * k + i] * x[l]; x[i] = s / L[i * k + i]; }
  return x;
}

/* ---------- Reihen von Open-Meteo ---------- */
/* Reihe eines Werts, wie Open-Meteo sie nennt (M: abgefragte Modelle; bei nur einem ohne Endung) */
export const colOf = (H, n, m, M) => H[M.length === 1 ? n : n + "_" + m];
/* Modelle, die einen Wert wirklich liefern (für mindestens die Hälfte der ersten N Stunden) */
export const hat = (H, n, M, N) => M.filter((m) => { const a = colOf(H, n, m, M); if (!a) return false; let c = 0; for (let i = 0; i < N; i++) if (a[i] != null) c++; return c >= N / 2; });
/* Mittel über die Reihen je Stunde (NaN: keine hat einen Wert) */
export const mitte = (X, n) => { const o = new Float64Array(n); for (let i = 0; i < n; i++) { let a = 0, c = 0; for (const x of X) if (x[i] != null) { a += x[i]; c++; } o[i] = c ? a / c : NaN; } return o; };
/* Stunden je Ortstag: Map(Datum → [Stellen]) */
export const tage = (T) => { const by = new Map(); T.forEach((t, i) => { const d = t.slice(0, 10); if (!by.has(d)) by.set(d, []); by.get(d).push(i); }); return by; };

/* ---------- Sonnenschein ----------
   Bis 24.12.2026: die 3 besten Modelle, je mit einem Faktor für alle Tage. Im Hochnebel sagen aber alle viel zu viel Sonne, an
   anderen Tagen nicht; ein Faktor kann das nicht. Jetzt je Stunde: wie viel Sonne es hier bei solchen Vorhersagen wirklich gab.
   Merkmale: Sonnenschein und Wolken im Mittel aller Modelle, Wolken über den ganzen Tag, Spanne der Temperatur (klein: trüb),
   Sonnenstand und Tageszeit. Gelernt mit Ridge-Regression, ausgehend vom einfachen Mittel aller Modelle; eine Kreuzprobe über die
   letzten Wochen entscheidet, wie viel das Gelernte zählt (a: 0 bis 1).
   Ergebnis für morgen, Tagessumme (Sommer / Herbst / Winter): Österreich 1,5 / 1,3 / 1,1 statt 2,1 / 1,8 / 1,3 Stunden daneben, das
   Tagessymbol stimmt an 64 bis 66 % der Tage statt an 51 bis 59 %. Im Hochnebel (8 Stationen im Donauraum, Dezember) war die alte
   Rechnung schon gut, dort ist der Gewinn klein: 0,94 statt 0,98 Stunden, Symbol an 75 statt 68 % der Tage richtig. Nur an 65 bis 120 km entfernten Stationen gelernt ist es
   fast genauso gut (1,6 / 1,4 / 1,2). Ohne Messstation lernt es am Satelliten (Open-Meteo, Sonnenscheindauer): weltweit 1,19 / 1,08 /
   1,03 statt 1,37 / 1,24 / 1,16, am meisten in Nordeuropa (Oslo 1,3 statt 2,6). Feste Werte aus Österreich gelten woanders nicht
   (geprüft: 3,3 Stunden daneben), darum lernt jeder Ort selbst.
   Dieselben Merkmale rechnet die App (sunF in index.html); beides muss gleich bleiben. */
export const SUNK = 13;
/* Sinus der Sonnenhöhe zur Mitte der Stunde, die bei t (s) endet */
export function sunH(la, lo, t) {
  const x = new Date((t - 1800) * 1000), n = (x - Date.UTC(x.getUTCFullYear(), 0, 0)) / 864e5, r = Math.PI / 180;
  const de = -23.44 * Math.cos((2 * Math.PI * (n + 10)) / 365.25) * r, h = (x.getUTCHours() + x.getUTCMinutes() / 60 + lo / 15 - 12) * 15 * r;
  return Math.sin(la * r) * Math.sin(de) + Math.cos(la * r) * Math.cos(de) * Math.cos(h);
}
/* Merkmale einer Stunde ab f[o]. s: Sonnenschein (0 bis 1), c: Wolken (0 bis 1), cd: Wolken im Tagesmittel (0 bis 1), r: Spanne der
   Temperatur am Tag (°C), el: Sonnenhöhe (Sinus), t: Ende der Stunde (s), lo: Länge. false: zu dunkel oder Werte fehlen */
export function sunF(f, o, s, c, cd, r, el, t, lo) {
  if (!(el >= 0.03) || !(s >= 0) || !(c >= 0) || !(cd >= 0) || !(r >= 0)) return false;
  const h = ((((t / 3600 + lo / 15) % 24) + 24) % 24 - 12.5) / 4, k = 1 - c, e = Math.min(1, el * 2.5);
  f[o] = 1; f[o + 1] = s; f[o + 2] = k; f[o + 3] = 1 - cd; f[o + 4] = r / 10; f[o + 5] = h; f[o + 6] = h * h; f[o + 7] = e;
  f[o + 8] = (s * r) / 10; f[o + 9] = k * k; f[o + 10] = s * k; f[o + 11] = s * e; f[o + 12] = k * e;
  return true;
}
const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
/* Sonnenschein der Stunde (0 bis 1) aus den Merkmalen; u: {b, a} oder null (dann das einfache Mittel) */
export function sunVal(u, f, o) {
  const s = c01(f[o + 1]);
  if (!u || !(u.a > 0)) return s;
  let v = f[o + 1];
  for (let x = 0; x < SUNK; x++) v += u.b[x] * f[o + x];
  return u.a * c01(v) + (1 - u.a) * s;
}
/* R: {n Zeilen, f: Merkmale, y: gemessen (0 bis 1), d: Tag (fortlaufende Zahl), g: Gruppe (Station), w: Gewicht}; l2: Vorsicht
   (0,7 an Messstationen, 5 am Satelliten). Ergebnis {b, a, n: Tage} oder null */
export function sunFit(R, l2) {
  const k = SUNK, F = 4, H = [], G = [], D = new Set();
  for (let q = 0; q < F; q++) { H.push(new Float64Array(k * k)); G.push(new Float64Array(k)); }
  for (let i = 0; i < R.n; i++) {
    const o = i * k, q = ((R.d[i] % F) + F) % F, w = R.w[i], e = R.y[i] - R.f[o + 1], h = H[q], g = G[q];
    D.add(R.d[i]);
    for (let x = 0; x < k; x++) { const v = w * R.f[o + x]; if (!v) continue; g[x] += v * e; for (let l = 0; l <= x; l++) h[x * k + l] += v * R.f[o + l]; }
  }
  if (D.size < 7 || R.n < 40) return null;
  const fit = (skip) => {
    const h = new Float64Array(k * k), g = new Float64Array(k);
    for (let q = 0; q < F; q++) if (q !== skip) { for (let x = 0; x < k * k; x++) h[x] += H[q][x]; for (let x = 0; x < k; x++) g[x] += G[q][x]; }
    for (let x = 0; x < k; x++) h[x * k + x] += l2;
    return { b: solve(h, g, k), a: 1 };
  };
  /* Kreuzprobe: Fehler der Tagessumme, gelernt ohne diesen Tag, gegen das einfache Mittel */
  const T = new Map(), B = [0, 1, 2, 3].map(fit);
  for (let i = 0; i < R.n; i++) {
    const q = ((R.d[i] % F) + F) % F, key = R.g[i] * 1e6 + R.d[i];
    let t = T.get(key); if (!t) T.set(key, (t = [0, 0, 0, R.w[i]]));
    t[0] += R.y[i]; t[1] += c01(R.f[i * k + 1]); t[2] += sunVal(B[q], R.f, i * k);
  }
  let er = 0, el = 0, sw = 0;
  for (const t of T.values()) { er += t[3] * Math.abs(t[1] - t[0]); el += t[3] * Math.abs(t[2] - t[0]); sw += t[3]; }
  const q = el / (er + 0.3 * (sw / T.size)), a = Math.max(0, Math.min(1, (1.1 - q) / 0.3));
  return { b: Array.from(fit(-1).b, (v) => Math.round(v * 1e4) / 1e4), a: Math.round(a * 100) / 100, n: D.size, e: Math.round((el / sw) * 100) / 100, e0: Math.round((er / sw) * 100) / 100 };
}

/* Reihen für den Sonnenschein: n: {s, c, t} Namen der Werte (Sonnenschein, Wolken, Temperatur), M: abgefragte Modelle, B: {Modell: 1 Sonnenschein
   + 2 Wolken + 4 Temperatur} oder null (dann alle, die in den ersten N Stunden Werte haben). {s, c, G: Map(Datum → Tageswerte), B} oder null */
export function sunSer(H, n, M, B, N) {
  const T = H.time || [], L = [[n.s, 1], [n.c, 2], [n.t, 4]].map(([v, k]) => (B ? M.filter((m) => B[m] & k && colOf(H, v, m, M)) : hat(H, v, M, N)));
  if (L.some((x) => !x.length)) return null;
  const [X, C, K] = [[n.s, L[0]], [n.c, L[1]], [n.t, L[2]]].map(([v, l]) => l.map((m) => colOf(H, v, m, M))), s = mitte(X, T.length), c = mitte(C, T.length), G = new Map();
  for (const [d, ix] of tage(T)) G.set(d, Object.assign(dayOf(K, c, ix), { ix }));
  const o = {};
  L.forEach((l, k) => { for (const m of l) o[m] = (o[m] || 0) + (1 << k); });
  return { s, c, G, B: o };
}
/* Zeilen zum Lernen anhängen. S: aus sunSer, U: Zeit je Stunde (s), ob: Messung (Zeit → Sekunden Sonnenschein der Stunde), g: Nummer und w: Gewicht
   der Station, von/bis: Zeitraum (s) */
export function sunRows(R, S, U, ob, la, lo, g, w, von, bis) {
  const f = new Float64Array(SUNK);
  for (const [d, q] of S.G) {
    const dn = Math.round(Date.parse(d + "T12:00:00Z") / 864e5);
    for (const i of q.ix) {
      const y = U[i] > von && U[i] <= bis ? ob.get(U[i]) : null;
      if (y == null || !sunF(f, 0, S.s[i] / 3600, S.c[i] / 100, q.c / 100, q.r, sunH(la, lo, U[i]), U[i], lo)) continue;
      for (let x = 0; x < SUNK; x++) R.f.push(f[x]);
      R.y.push(Math.min(1, y / 3600)); R.d.push(dn); R.g.push(g); R.w.push(w); R.n++;
    }
  }
}
export const sunNeu = () => ({ n: 0, f: [], y: [], d: [], g: [], w: [] });

/* ---------- Temperatur: ähnliche Tage zählen mehr ----------
   Der typische Fehler eines Modells hängt vom Wetter ab: in klaren Nächten ein anderer als bei Wolken. Bis 24.12.2026 zählten alle
   Tage der letzten 4 Wochen gleich, und 40 % des Fehlers der letzten 2 Tage kamen dazu, auch wenn das Wetter gerade wechselte.
   Jetzt: 1. Tage mit ähnlichen Wolken und ähnlicher Spanne wie der gesuchte zählen mehr, 2. der Fehler der letzten 2 Tage zählt
   umso weniger, je mehr sich die Temperatur ändert, 3. was von den besten 5 zusammen übrig bleibt, wird nach Wolken, Spanne und
   Tageszeit ausgebessert (Ridge-Regression).
   Ergebnis für morgen: an 26 Messstationen in Österreich 1,13 / 0,93 / 1,02 statt 1,18 / 0,98 / 1,07 °C daneben (5 %; bei Wetterwechsel 5 bis
   11 %), an 45 Flughäfen weltweit 0,89 / 0,88 / 0,86 statt 0,92 / 0,90 / 0,89. An Orten ohne eigene Station (22 Orte in Österreich, gelernt nur
   aus den Stationen rundherum, 20.11. bis 23.12.2026) ist der Gewinn klein: 1,20 statt 1,22, bei Wetterwechsel 1,15 statt 1,19. */
const TK = 11;
function tempF(f, o, c, r, ch, h, dT) {
  const a = (c - 60) / 30, b = (r - 8) / 4, q = (h * Math.PI) / 12, C = Math.cos(q), S = Math.sin(q);
  f[o] = 1; f[o + 1] = a; f[o + 2] = b; f[o + 3] = (ch - 60) / 30; f[o + 4] = C; f[o + 5] = S; f[o + 6] = C * a; f[o + 7] = S * a; f[o + 8] = C * b; f[o + 9] = S * b;
  f[o + 10] = Math.max(-2, Math.min(2, dT / 3)) || 0;
}
/* Tageswerte einer Vorhersage: X: [Reihe je Modell], C: Wolken je Stunde (Mittel der Modelle, %), ix: Stunden des Tages →
   {m: Mittel, r: Spanne, c: Wolken} */
export function dayOf(X, C, ix) {
  let sm = 0, nm = 0, sr = 0, nr = 0, sc = 0, nc = 0;
  for (const x of X) {
    let hi = -99, lo = 99, n = 0;
    for (const i of ix) { const v = x[i]; if (v == null || v !== v) continue; sm += v; nm++; n++; if (v > hi) hi = v; if (v < lo) lo = v; }
    if (n >= 23) { sr += hi - lo; nr++; }
  }
  for (const i of ix) { const v = C[i]; if (v != null && v === v) { sc += v; nc++; } }
  return { m: nm ? sm / nm : NaN, r: nr ? sr / nr : NaN, c: nc >= 20 ? sc / nc : NaN };
}
/* T: gemessen je Stunde (NaN: fehlt), M: {Modell: Vorhersage vom Vortag je Stunde}, C: Wolken je Stunde (%), hh: Ortsstunde, D: [Stunden je Tag],
   now: letzte Stunde mit Messung, Z: Zieltage [{m, r, c (siehe dayOf), v: Mittel der zwei Tage davor, C: [24 Wolken]}].
   Ergebnis je Zieltag {m: {Modell: [24 typische Fehler, Fehler danach]}, g: [24 Ausbesserung danach]} */
export function tempFit(T, M, C, hh, D, now, Z) {
  const names = Object.keys(M), nd = D.length, G = D.map((ix) => dayOf(names.map((m) => M[m]), C, ix)), dayI = new Int16Array(T.length).fill(-1);
  D.forEach((ix, d) => { for (const i of ix) dayI[i] = d; });
  /* Fehler je Modell, Tag und Stunde einmal auflisten */
  const E = names.map((m) => { const x = M[m], L = []; for (let i = 0; i <= now; i++) { const z = x[i] - T[i]; if (z === z && x[i] != null && dayI[i] >= 0) L.push([dayI[i], hh[i], z, i]); } return L; });
  const z2 = (a, b, s) => (a === a && b === b ? ((a - b) / s) ** 2 : 0);
  /* typische Fehler und Güte je Modell für einen Zieltag; ohne: Tag, der nicht zählen darf (Kreuzprobe); bis: letzte bekannte Stunde */
  const fit = (z, ohne, bis) => {
    const W = G.map((g, d) => (d === ohne ? 0 : 0.05 + 0.95 * Math.exp(-0.5 * (z2(g.c, z.c, 25) + z2(g.r, z.r, 3.5)))));
    const ch = z.v === z.v && z.m === z.m ? z.m - z.v : 0, fr = 0.3 * Math.exp(-((ch / 3) ** 2)), R = [];
    names.forEach((m, k) => {
      const L = E[k];
      if (L.length < 72) return;
      const S = new Float64Array(24), K = new Float64Array(24), b = new Float64Array(24);
      for (const [d, h, e] of L) { const w = W[d]; S[h] += w * e; K[h] += w; }
      for (let h = 0; h < 24; h++) { let q = 0, c = 0; for (const j of [h + 23, h, h + 1]) { q += S[j % 24]; c += K[j % 24]; } b[h] = q / (c + 6); }
      let e2 = 0, sw = 0, r = 0, rn = 0;
      for (const [d, h, e, i] of L) { const x = e - b[h], w = W[d]; e2 += w * x * x; sw += w; if (d !== ohne && i <= bis && i > bis - 48) { r += x; rn++; } }
      const rr = rn >= 12 ? (fr * r) / rn : 0;
      if (!(sw > 0)) return;
      for (let h = 0; h < 24; h++) b[h] = Math.max(-6, Math.min(6, b[h] + rr));
      R.push({ m, b, e: Math.sqrt(e2 / sw) });
    });
    return R.sort((p, q) => p.e - q.e);
  };
  /* Rest der Mischung an den vergangenen Tagen (jeder Tag ohne sich selbst gerechnet), danach Ridge-Regression darauf */
  const H = new Float64Array(TK * TK), g = new Float64Array(TK), f = new Float64Array(TK);
  let n = 0;
  for (let d = 2; d < nd; d++) {
    const ix = D[d];
    if (ix[0] > now || !(G[d].c >= 0) || !(G[d].r >= 0)) continue;
    const v = (G[d - 1].m + G[d - 2].m) / 2, R = fit({ m: G[d].m, r: G[d].r, c: G[d].c, v }, d, ix[0] - 12).slice(0, 5);
    if (R.length < 2) continue;
    for (const i of ix) {
      if (i > now || T[i] !== T[i] || !(C[i] >= 0)) continue;
      let sw = 0, sv = 0;
      for (const q of R) { const x = M[q.m][i]; if (x == null || x !== x) continue; const w = 1 / (q.e * q.e); sw += w; sv += w * (x - q.b[hh[i]]); }
      if (!sw) continue;
      const y = T[i] - sv / sw;
      tempF(f, 0, G[d].c, G[d].r, C[i], hh[i], G[d].m - v);
      n++;
      for (let x = 0; x < TK; x++) { g[x] += f[x] * y; for (let l = 0; l <= x; l++) H[x * TK + l] += f[x] * f[l]; }
    }
  }
  let b = null;
  if (n >= 240) { for (let x = 0; x < TK; x++) H[x * TK + x] += 300; b = solve(H, g, TK); }
  return Z.map((z) => {
    const R = fit(z, -1, now), o = {}, G2 = new Array(24).fill(0);
    for (const q of R.slice(0, 8)) o[q.m] = [Array.from(q.b, (v) => Math.round(v * 100) / 100), Math.round(q.e * 100) / 100];
    if (b && z.c >= 0 && z.r >= 0) for (let h = 0; h < 24; h++) {
      const c = z.C && z.C[h];
      if (!(c >= 0)) continue;
      tempF(f, 0, z.c, z.r, c, h, z.m - z.v);
      let v = 0; for (let x = 0; x < TK; x++) v += b[x] * f[x];
      G2[h] = Math.round(Math.max(-4, Math.min(4, v)) * 100) / 100;
    }
    return { m: o, g: G2 };
  });
}

/* ---------- Regenstunden ----------
   Bis 24.12.2026: nass, wenn mindestens die Hälfte des Gewichts dafür sprach, jede Stunde für sich. Jetzt zählen die Nachbarstunden mit
   (die Modelle verschieben denselben Regen gern um eine Stunde), und jeder Ort lernt, ab welchem Anteil es wirklich regnet. Geprüft über
   179 Tage (Sommer / Herbst / Winter): 45 Flughäfen weltweit: Beginn 3,9 / 3,1 / 2,8 statt 3,9 / 3,4 / 3,0 Stunden daneben, Ende 4,1 / 3,5 / 3,2
   statt 4,3 / 3,8 / 3,4, Trefferwert der Regenstunden 3 bis 8 % höher; 26 Stationen in Österreich: Beginn 4,5 / 2,1 / 2,0 statt 4,6 / 2,2 / 2,1,
   Ende 3,2 / 2,1 / 2,1 statt 3,5 / 2,2 / 2,1. Gemeinsam gelernte Gewichte aller Modelle (auch mit Menge und Nachbarstunden je Modell) und eine
   eigene Nass-Grenze je Modell brachten nicht mehr. */
export const RF = 10;
/* Stimmenanteil über 5 Stunden geglättet (selbst 1, Nachbarn je 0,5, übernächste je 0,25); P: Anteil je Stunde oder null */
export function rainSmooth(P) {
  return P.map((p, i) => {
    if (p == null) return null;
    let s = p, w = 1;
    for (const [d, k] of [[1, 0.5], [2, 0.25]]) for (const j of [i - d, i + d]) if (P[j] != null) { s += k * P[j]; w += k; }
    return s / w;
  });
}
/* S: [{w: Gewicht, y: [1 nass, 0 trocken, null], X: {Modell: [mm je Stunde]}}]; ergibt {r: {Modell: Trefferquote}, t: Schwelle} */
export function rainFit(S) {
  const q = {}, r = {};
  for (const s of S) for (const m of Object.keys(s.X)) {
    const x = s.X[m], a = (q[m] = q[m] || [0, 0, 0]);
    for (let i = 0; i < s.y.length; i++) { if (s.y[i] == null || x[i] == null) continue; a[2]++; a[1] += s.w; if (x[i] >= 0.1 === (s.y[i] === 1)) a[0] += s.w; }
  }
  for (const m of Object.keys(q)) if (q[m][2] >= 120) r[m] = Math.round((q[m][0] / q[m][1]) * 1e4) / 1e4;
  const N = Object.keys(r);
  if (N.length < 2) return { r, t: null };
  const mx = Math.max(...N.map((m) => r[m])), W = N.map((m) => Math.exp((r[m] - mx) * RF)), TH = [];
  for (let k = 0; k < 14; k++) TH.push(0.24 + 0.04 * k);
  const a = TH.map(() => 0), b = TH.map(() => 0);
  for (const s of S) {
    const P = s.y.map((_, i) => { let sw = 0, sp = 0; N.forEach((m, k) => { const v = s.X[m] && s.X[m][i]; if (v == null) return; sw += W[k]; if (v >= 0.1) sp += W[k]; }); return sw ? sp / sw : null; }), Q = rainSmooth(P);
    for (let i = 0; i < s.y.length; i++) { const y = s.y[i], p = Q[i]; if (y == null || p == null) continue; for (let k = 0; k < TH.length; k++) { const w = p >= TH[k] - 1e-9; if (w && y) a[k] += s.w; else if (w || y) b[k] += s.w; } }
  }
  /* beste Schwelle (Trefferwert der Regenstunden), vorsichtig: 150 gedachte Stunden mit dem Verlauf aller geprüften Orte */
  let t = 0.46, bv = -1;
  TH.forEach((h, k) => { const pr = 0.4 * (1 - 0.25 * ((h - 0.46) / 0.35) ** 2), v = (a[k] + 150 * pr) / (a[k] + b[k] + 150); if (v > bv + 1e-9) { bv = v; t = h; } });
  return { r, t: Math.round(t * 100) / 100 };
}
