/* Lebendige Umgebung: der Ort, der gerade angezeigt wird, gezeichnet schräg von oben, mit seinen echten Häusern, Straßen, Wäldern,
   Gewässern und Bergen, dazu Licht, Sonne, Mond, Wolken, Regen, Schnee und Nebel wie gerade in echt. Oben auf der Startseite und als
   Hintergrund der Wandanzeige. Verkehr, Flugzeuge und Ereignisse (Unfall, Feuerwehr, Schneepflug …) sind nur gespielt.
   - index.html lädt diese Datei erst, wenn die App steht, und meldet Ort (UMG.ort), Wetter (UMG.wetter) und Anzeige (UMG.wand).
     Bis das Bild fertig ist (und auf Geräten, die es nicht können), bleibt der bisherige gezeichnete Himmel.
   - umgebung-daten.js rechnet die Umgebung eines neuen Orts im Hintergrund aus freien Karten- und Höhendaten aus. Das Ergebnis der
     letzten Orte (höchstens 8) liegt am Gerät (IndexedDB), ältere löscht die App selbst.
   - Akku: höchstens 30 Bilder je Sekunde (beim Anfassen und im großen Bild 60), Pause, sobald man weiterscrollt oder die App im
     Hintergrund ist. Ist das Gerät zu langsam, wird das Bild gröber, dann kommt die leichte Fassung
     (weniger Dreiecke, kein Schattenwurf) und zuletzt die ruhige (Standbilder, die weich ineinander übergehen).
   Aufbau: Zeichenhilfen, Baustile, Himmel (2D), Umgebung (WebGL 2), Modelle, Verkehr, Ereignisse, Steuerung (ganz unten). */
"use strict";
window.UMG = (function () {
/* ---------- Zeichenhilfen ---------- */
function lin(a, b, f) { return a + (b - a) * f; }
function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
function mix(a, b, f) { f = Math.max(0, Math.min(1, f)); return [lin(a[0], b[0], f), lin(a[1], b[1], f), lin(a[2], b[2], f)]; }
function css(c, a) { return "rgba(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + "," + (a == null ? 1 : a) + ")"; }
/* Farben je Sonnenhöhe: Himmel oben, Mitte, unten; Wolke Rand, innen, unten; Berg hell, mittel, dunkel; Boden */
var PAL = [
  [-14, "#0A1236", "#1A2A62", "#3B4F8F", "#B9C6EC", "#46547F", "#39446B", "#B4C3EA", "#5C6FA8", "#26346A", "#0C142F"],
  [-7, "#111D50", "#33509C", "#8E86B8", "#C3C6E6", "#525D88", "#454E77", "#C0C6EA", "#6878B4", "#2E3E7C", "#101A3A"],
  [-1.5, "#24428F", "#7C8AC6", "#F59E77", "#FFD9BE", "#6A6A92", "#5A5C82", "#FFC9AE", "#8C7FB2", "#3D4785", "#1A2446"],
  [4, "#24579F", "#5D8FCD", "#F7D3A6", "#FFF3E2", "#5D7292", "#526583", "#FFF0E0", "#8CA2CC", "#43609E", "#243B4E"],
  [16, "#1A5AAE", "#3D83D2", "#A9D0F0", "#FFFFFF", "#5B7192", "#526786", "#FFFFFF", "#9DB9DE", "#476FA8", "#2C4A48"]
].map(function (r) { return [r[0]].concat(r.slice(1).map(hex)); });
function pal(al) { var i = 0; while (i < PAL.length - 2 && al > PAL[i + 1][0]) i++; var a = PAL[i], b = PAL[i + 1], f = (al - a[0]) / (b[0] - a[0]); return a.map(function (x, k) { return k ? mix(x, b[k], f) : 0; }); }
/* Rauschen, kachelbar 256 × 256 */
function rng(s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
var NOI = (function () {
  var N = 256, o = new Float32Array(N * N), am = 1, tot = 0;
  for (var q = 0, g = 4; q < 6; q++, g *= 2) { var R = rng(11 + q), v = new Float32Array(g * g); for (var i = 0; i < g * g; i++) v[i] = R(); for (var y = 0; y < N; y++) { var fy = y / N * g, y0 = Math.floor(fy), ty = fy - y0; ty = ty * ty * (3 - 2 * ty); var a0 = y0 % g * g, a1 = (y0 + 1) % g * g; for (var x = 0; x < N; x++) { var fx = x / N * g, x0 = Math.floor(fx), tx = fx - x0; tx = tx * tx * (3 - 2 * tx); var b0 = x0 % g, b1 = (x0 + 1) % g; o[y * N + x] += am * lin(lin(v[a0 + b0], v[a0 + b1], tx), lin(v[a1 + b0], v[a1 + b1], tx), ty); } } tot += am; am *= 0.55; }
  for (var k = 0; k < N * N; k++) o[k] /= tot; return o;
})();
function noi(x, y) { x = x % 256; if (x < 0) x += 256; y = y % 256; if (y < 0) y += 256; var x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, x1 = x0 + 1 & 255, y1 = y0 + 1 & 255; return lin(lin(NOI[y0 * 256 + x0], NOI[y0 * 256 + x1], fx), lin(NOI[y1 * 256 + x0], NOI[y1 * 256 + x1], fx), fy); }
function sst(a, b, x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
/* Waldgrenze in m je Breitengrad */
function waldgrenze(la) { var T = [[0, 3900], [30, 3900], [38, 3300], [47, 2050], [55, 1450], [62, 950], [70, 250], [90, 0]], b = Math.abs(la), i = 0; while (i < T.length - 2 && b > T[i + 1][0]) i++; return lin(T[i][1], T[i + 1][1], (b - T[i][0]) / (T[i + 1][0] - T[i][0])) - (la < -30 ? 500 : 0); }
/* ---------- Baustile je Weltgegend: Wände, Dächer ---------- */
var hx = function (L) { return L.map(function (s) { return hex("#" + s); }); };
var STIL = {
  mittel: [hx(["F4EBDD", "EFE3CC", "F6F1E8", "F0DDB8", "E6D9C8", "DCE3DF", "F2D9C2"]), hx(["9A4F38", "86442F", "AE6043", "5F5552", "74493A", "8F4A35"])], medi: [hx(["F1DFC0", "EBCFA6", "F5EDE0", "E8BF98", "F3E3D0"]), hx(["B9684A", "A9583C", "C47A58"])], frank: [hx(["F0E6D4", "E5D6BE", "F5EFE6"]), hx(["5A5F6B", "6B5A54", "8C5A48"])],
  brit: [hx(["A86B52", "B97E60", "EDE4D6", "D8CDBB", "9C5E4A"]), hx(["4F545E", "5E5A5A", "6B5148"])], nord: [hx(["A23B32", "8E3029", "E2B65A", "F3EFE6", "D9D2C4", "5E7F8C"]), hx(["3F4248", "54403A", "6B3A30"])], island: [hx(["F2F0EA", "D8DCDD", "E9D9A8", "C8D4D8", "B94A3E"]), hx(["B23A32", "3F6E5A", "3F5F8C", "4A4E55", "8A8F94"])],
  ost: [hx(["C9A878", "8FA4A0", "D9C9A8", "7E9A88", "E6DDCB"]), hx(["5E7A68", "8A8F94", "8C4A3C", "4F6A8A"])], japan: [hx(["E9E4DA", "D7CFC2", "F2EFE9", "BFB6A8", "CFC9C0"]), hx(["454B57", "555A63", "3B4048", "5E5A58", "6B4A40"])], china: [hx(["E6DDD0", "D8CFC4", "EFE9E0", "CDB9A4"]), hx(["5E5F63", "7E4B3C", "6B6660"])],
  indien: [hx(["F0E2C8", "E8C9A0", "F4EFE6", "D9B9B0", "BFD3D0", "EFD48A"]), hx(["A5583C", "8A8F94"])], tropen: [hx(["F3ECDD", "E9DDBF", "F7F3EC", "CFE0DA", "F0CFA8"]), hx(["B4553C", "8C3F34", "5C6F7C", "9A9C9E", "A86A48"])], orient: [hx(["EAD9B8", "E0C79C", "F3E9D6", "D8BC94", "F6F1E6"]), hx(["B07A50", "9A6B48"])],
  afrika: [hx(["E8CDA4", "D9B588", "F1E6D2", "C99A6E", "EFE3CF"]), hx(["9AA0A4", "A5583C", "8A6A58", "B7BBBE", "5E7E98"])], latein: [hx(["F2D28C", "E89C7A", "8FBFC4", "F3EBDD", "E9B4A4", "B9CF9A", "F7F1E6"]), hx(["B7603F", "A6543A", "8C8F92"])], amerika: [hx(["EDE6D8", "D9D4C8", "B9C3C9", "C9B79C", "F3F0EA", "A8B4A4"]), hx(["55565A", "6A625C", "4A4B50", "7A6A5E"])], austral: [hx(["E9DCC4", "D9C7A8", "F1EBDF", "C79E7C", "D8D8D2"]), hx(["8C4A38", "6B6E73", "A35F48", "4E5359"])]
};
var TURM = hx(["C9CED6", "B5BEC9", "A9B7C6", "D8D3CA", "8FA3B8", "7E93AA", "C2B8AA", "9AA8B5"]), HALLE = hx(["D5D8DA", "C3C9CC", "B8C4CC", "E2E2DE", "A9B0B4"]), FLACHD = hx(["B9B4AC", "A8A6A2", "C6C0B6"]);
/* Farbe am Tag je Bodenart: Sommer, Winter */
var BODEN = [[[134, 160, 88], [120, 124, 88]], [[64, 102, 56], [74, 82, 58]], null, [[122, 164, 80], [120, 132, 84]], [[90, 130, 160], [90, 120, 150]], [[152, 148, 142], [146, 142, 138]], [[226, 236, 246], [226, 236, 246]], [[224, 204, 156], [212, 196, 156]], [[122, 150, 88], [114, 120, 90]], [[150, 148, 142], [140, 140, 136]], [[104, 108, 112], [100, 104, 108]], [[104, 128, 92], [112, 116, 88]], [[106, 158, 82], [112, 128, 84]], [[120, 112, 106], [112, 108, 104]], [[128, 140, 84], [122, 120, 88]], [[136, 148, 78], [122, 116, 88]]];
var ACKER = [[[204, 180, 104], [116, 98, 76]], [[150, 172, 80], [104, 126, 72]], [[122, 152, 72], [110, 128, 76]], [[182, 160, 96], [128, 112, 84]], [[98, 134, 62], [98, 118, 70]], [[214, 194, 122], [106, 90, 72]], [[140, 158, 78], [120, 116, 84]]];
/* Jahreszeit und Pflanzen aus dem Klima des Orts: O.mt Monatsmittel der letzten 12 Monate (°C), O.nj Niederschlag im Jahr (mm), m: Monat (0 bis 12, mit Bruchteil) */
function klimaVon(O, m) {
  var b = Math.abs(O.la), g = O.r, Ms = O.mt || [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10], TJ = Ms.reduce(function (a, b) { return a + b; }, 0) / 12, kalt = Math.min.apply(null, Ms), warm = Math.max.apply(null, Ms), arid = (O.nj == null ? 800 : O.nj) / Math.max(4, TJ + 10), trok = 1 - sst(5, 17, arid), mi = Math.floor(m) % 12, T = lin(Ms[mi], Ms[(mi + 1) % 12], m % 1), sai = kalt > 9 ? 0.9 : sst(5, 11, T) * 2 - 1, A;
  if (warm < 6.5) A = function () { return "busch"; };
  else if (kalt > 14) A = trok > 0.5 ? function (s) { return s < 0.62 ? "palme" : "akazie"; } : g === "afrika" ? function (s, w) { return s < 0.4 ? "akazie" : s < 0.5 ? "palme" : "laub"; } : function (s, w) { return s < (w ? 0.16 : 0.42) ? "palme" : "laub"; };
  else if (kalt > 7.5) A = function (s, w) { return g === "medi" || g === "orient" || g === "latein" ? (s < 0.20 ? "palme" : s < 0.5 ? "zypresse" : "laub") : g === "austral" || g === "afrika" ? (s < 0.10 ? "palme" : "laub") : s < 0.25 ? "tanne" : "laub"; };
  else if (g === "medi" || kalt > 4 && b < 45) A = function (s, w) { return s < 0.28 ? (g === "medi" ? "zypresse" : "tanne") : sai < -0.3 && s < 0.8 ? "kahl" : "laub"; };
  else { var ko = Math.max(0.24, Math.min(1, (11 - TJ) / 9)), ka = sai < -0.35 ? 1 : 0; A = function (s, w) { return s < (w ? ko : ko * 0.45) ? "tanne" : ka ? "kahl" : "laub"; }; }
  return { sai: sai, art: A, hoch: warm < 13 ? 10 : kalt > 14 ? 18 : 21, garten: trok > 0.5 ? 0.35 : warm < 13 ? 0.3 : 0.62, trok: trok };
}
/* ---------- Himmel dahinter und Niederschlag davor (2D) ----------
   BB × BH: Breite und Höhe des Bilds in Einheiten (Handy: 390 breit), BU: Unterkante des Himmels (etwas unter dem Horizont).
   z: Lage, siehe „Steuerung“ (al Sonnenhöhe, de Bewölkung, ci Schleierwolken, trueb, dunkel, wi Wind, art Niederschlag …) */
function Himmel(cv, BB, BH, BU, dpr, leicht) {
  var c = cv.getContext("2d"), R = rng(5), i, mk = function (w, h) { var q = document.createElement("canvas"); q.width = w; q.height = h; return q; }, BR = Math.max(1, BB / 390);
  cv.width = Math.round(BB * dpr); cv.height = Math.round(Math.min(BH, BU + 4) * dpr);
  var ST = [], TR = []; for (i = 0; i < 170 * BR; i++) ST.push([R() * BB, R() * (BU - 40), 0.35 + R() * R() * 1.25, R() * 6.28]); for (i = 0; i < (leicht ? 250 : 460) * BR; i++) TR.push({ x: R() * (BB + 90) - 45, y: R(), z: 0.3 + 0.7 * R(), p: R() * 6.28, s: R() });
  /* Wolken, gerechnet auf einem groben Raster und weich vergrößert */
  var cw = Math.round(Math.min(330, BB * 0.4) * (leicht ? 0.55 : 1)), ch = leicht ? 58 : 104, off = mk(cw, ch), oc = off.getContext("2d"), oi = oc.createImageData(cw, ch), blitz = null, nextB = 0, hell = 0;
  function wolken(P, nacht, zug, sx, dk, cov) {
    var d = oi.data, rim = P[4], inn = P[5], bot = P[6]; if (dk) { rim = mix(rim, [78, 86, 112], 0.72 * dk); inn = mix(inn, [38, 44, 68], 0.74 * dk); bot = mix(bot, [26, 31, 52], 0.76 * dk); }
    var fest = sst(0.78, 1, cov), k = 1 - cov, br = 210 * BB / 390;
    for (var y = 0; y < ch; y++) { var q = y / ch, w = 34 / (1.22 - q), zo = 1 / (1.36 - 0.92 * q);
      for (var x = 0; x < cw; x++) { var o = (y * cw + x) * 4, u = (x / cw - 0.5) * br * zo + 200 + zug * (0.55 + 0.75 * (1 - q)), n = noi(u, w * 2.3) * 0.6 + noi(u * 2.4 + 31, w * 5.1 + 17) * 0.4, m = (n - 0.5) * 2.15 + 0.5, a = lin(sst(k - 0.13, k + 0.17, m), 1, fest);
        if (a < 0.004) { d[o + 3] = 0; continue; }
        var li = (x / cw < sx ? 1 : -1) * 2.4, n2 = noi(u + li, w * 2.3 - 2.6) * 0.6 + noi(u * 2.4 + 31 + li * 2, w * 5.1 + 12) * 0.4, e = Math.max(0, Math.min(1, 0.42 + (n - n2) * lin(5.4, 3.0, fest) + (1 - a) * 0.5 * (1 - fest) - (m - 0.5) * lin(0.55, -0.25, fest))), C = mix(mix(mix(bot, inn, Math.min(1, e * 1.7)), rim, (1 - fest) * (1 - dk) * 0.58), rim, sst(0.34, 1.02, e) * lin(0.96, 0.34, fest));
        if (nacht > 0) { var gw = Math.exp(-Math.pow((x / cw - 0.30) / 0.26, 2)) * Math.pow(q, 3) * 0.30 * nacht * fest; C = mix(C, [255, 176, 108], gw); }
        if (hell > 0) { var hb = Math.exp(-Math.pow((x / cw * BB - (blitz ? blitz.x : BB / 2)) / 130, 2)) * hell; C = mix(C, [220, 226, 255], hb * (0.35 + n * 0.8)); }
        d[o] = C[0]; d[o + 1] = C[1]; d[o + 2] = C[2]; d[o + 3] = 255 * a * lin(0.93, 1, fest); } }
    oc.putImageData(oi, 0, 0);
  }
  function neuBlitz() { var x = 40 + R() * (BB - 80), P = [[x, -8]], y = -8, Z = []; while (y < BU - 40) { y += 7 + R() * 13; x += (R() - 0.5) * 25; P.push([x, y]); } P.forEach(function (p, i) { if (i > 1 && i < P.length - 2 && R() < 0.42) { var q = [p], a = p[0], b = p[1], s = R() < 0.5 ? -1 : 1; for (var k = 0; k < 2 + R() * 4; k++) { a += s * (5 + R() * 11); b += 5 + R() * 9; q.push([a, b]); } Z.push(q); } }); return { P: P, Z: Z, x: P[0][0] }; }
  /* Mond mit seiner Phase: f beleuchteter Anteil, w Richtung zur Sonne im Bild */
  function mond(x, y, r, f, w, a) {
    c.save(); c.translate(x, y); c.rotate(w); c.fillStyle = "rgba(214,224,252," + 0.16 * a + ")"; c.beginPath(); c.arc(0, 0, r, 0, 6.29); c.fill();
    var k = 1 - 2 * f; c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); c.ellipse(0, 0, Math.max(0.01, Math.abs(k) * r), r, 0, Math.PI / 2, -Math.PI / 2, k > 0); c.closePath(); c.fillStyle = "rgba(248,249,255," + a + ")"; c.fill();
    c.clip(); c.fillStyle = "rgba(156,170,208," + 0.42 * a + ")"; [[-5, -4, 4.4], [4, 3, 5], [-3, 7, 2.8], [6.5, -6.5, 2.4]].forEach(function (m) { c.beginPath(); c.arc(m[0], m[1], m[2], 0, 6.29); c.fill(); }); c.restore();
  }
  this.zeichne = function (t, z) {
    var al = z.al, P = pal(al), nacht = 1 - sst(-7, 3, al), neb = z.neb, cov = neb ? 0 : z.de, zug = z.zugx, tr = z.trueb, dk = z.dunkel, g, i, klar = (1 - tr) * (1 - z.ci * 0.55) * (1 - sst(0.55, 0.97, cov)) * (neb ? 0.15 : 1);
    if (z.art === "gewitter" && !z.still) { if (t > nextB) { blitz = neuBlitz(); blitz.t = t; nextB = t + 1500 + R() * 4600; } var b = blitz ? t - blitz.t : 9e9; hell = b < 60 ? 1 : b < 110 ? 0.25 : b < 190 ? 0.9 : b < 640 ? 0.9 * (1 - (b - 190) / 450) : 0; } else hell = 0;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; var grau = Math.max(tr * 0.7, sst(0.7, 1, cov) * 0.55), O = mix(P[1], P[5], grau), M = mix(P[2], P[5], grau), U = mix(P[3], P[5], grau * 0.8), GU = z.hor == null ? BU : Math.max(70, Math.min(BU, z.hor + 6)), HO = Math.min(BU - 34, GU);
    /* GU: wo der Horizont im Bild wirklich liegt; dort muss der Himmel dieselbe Farbe haben wie der Dunst über flachem Land */
    g = c.createLinearGradient(0, 0, 0, GU); g.addColorStop(0, css(O)); g.addColorStop(0.52, css(M)); g.addColorStop(1, css(U)); c.fillStyle = g; c.fillRect(0, 0, BB, BU + 4);
    if (nacht > 0.05 && klar > 0.05) ST.forEach(function (s) { c.fillStyle = "rgba(255,255,255," + (nacht * klar * (0.52 + 0.4 * Math.sin(t / 900 + s[3])) * (1 - s[1] / (BU + 60))).toFixed(3) + ")"; c.beginPath(); c.arc(s[0], s[1], s[2], 0, 6.29); c.fill(); });
    /* Sonne und Mond stehen dort, wo sie in echt gerade sind (s3, m3: Stelle im Bild) */
    var sx = z.s3[0], sy = z.s3[1];
    if (al > -11 && al < 11 && klar > 0.02) { var ab = (1 - Math.abs(al + 0.5) / 10.5) * Math.max(klar, 0.12); if (sx > -900) { g = c.createRadialGradient(sx, HO, 8, sx, HO, 330); g.addColorStop(0, "rgba(255,146,78," + (0.80 * ab).toFixed(3) + ")"); g.addColorStop(0.4, "rgba(255,120,116," + (0.40 * ab).toFixed(3) + ")"); g.addColorStop(1, "rgba(250,110,150,0)"); c.fillStyle = g; c.fillRect(0, 0, BB, BU + 4); } }
    if (z.m3 && klar > 0.03) { var mx = z.m3[0], my = z.m3[1], k2 = klar * (0.30 + 0.70 * nacht); if (mx > -120 && mx < BB + 120) { g = c.createRadialGradient(mx, my, 12, mx, my, 118); g.addColorStop(0, "rgba(226,234,255," + 0.36 * k2 * (0.25 + 0.75 * z.mf) + ")"); g.addColorStop(1, "rgba(226,234,255,0)"); c.fillStyle = g; c.fillRect(0, 0, BB, BU + 4); mond(mx, my, 16, z.mf, z.mw, k2); } }
    if (al > -4 && klar > 0.02 && sx > -900) { var wm = sst(12, 0, al); g = c.createRadialGradient(sx, sy, 5, sx, sy, 200); g.addColorStop(0, css(mix([255, 251, 236], [255, 218, 158], wm), 0.95 * klar)); g.addColorStop(0.13, css(mix([255, 242, 206], [255, 180, 112], wm), 0.50 * klar)); g.addColorStop(1, css(mix([255, 240, 200], [255, 160, 110], wm), 0)); c.fillStyle = g; c.fillRect(0, 0, BB, BU + 4); c.fillStyle = css(mix([255, 252, 240], [255, 200, 132], sst(7, 0, al)), klar); c.beginPath(); c.arc(sx, sy, 18, 0, 6.29); c.fill(); }
    if (z.ci > 0.03) { for (i = 0; i < 24 * BR; i++) { var cy = 34 + (i % 24) * 8.4 + (noi(i * 31, 7) - 0.5) * 24, br = BB + 170, cx = (((i * 83 + zug * 3.4) % br) + br) % br - 120, cl = 90 + noi(i * 17, 60) * 190, cc = mix(P[4], P[3], 0.25), ca = z.ci * 0.13 * (0.4 + noi(i * 9, 200)); g = c.createLinearGradient(cx, 0, cx + cl, 0); g.addColorStop(0, css(cc, 0)); g.addColorStop(0.45, css(cc, ca)); g.addColorStop(1, css(cc, 0)); c.fillStyle = g; c.beginPath(); c.ellipse(cx + cl / 2, cy, cl / 2, 4 + noi(i * 5, 30) * 11, -0.07, 0, 6.29); c.fill(); } }
    /* Sternschnuppe */
    if (nacht > 0.6 && klar > 0.75 && !z.still) { var sn = (t % 19000) / 700; if (sn < 1) { var s0 = [BB * 0.38 + (Math.floor(t / 19000) * 71) % (BB * 0.42), 46 + (Math.floor(t / 19000) * 37) % 60]; g = c.createLinearGradient(s0[0] + 90 * sn, s0[1] + 34 * sn, s0[0] + 90 * sn - 46, s0[1] + 34 * sn - 17); g.addColorStop(0, "rgba(255,255,255," + 0.95 * Math.sin(sn * 3.14) + ")"); g.addColorStop(1, "rgba(255,255,255,0)"); c.strokeStyle = g; c.lineWidth = 1.6; c.beginPath(); c.moveTo(s0[0] + 90 * sn, s0[1] + 34 * sn); c.lineTo(s0[0] + 90 * sn - 46, s0[1] + 34 * sn - 17); c.stroke(); } }
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    if (cov > 0.03) { wolken(P, nacht, zug, sx > -900 ? sx / BB : 0.5, dk, cov); c.drawImage(off, 0, 0, BB, BU - 30); if (cov > 0.6) { c.fillStyle = css(mix(P[5], P[3], 0.35), sst(0.6, 1, cov) * 0.9); c.fillRect(0, Math.min(BU - 31, GU), BB, BU + 4 - Math.min(BU - 31, GU)); } }
    /* unter Wolken: zum Horizont hin in den Dunst über dem Land übergehen */
    if (z.dst && cov > 0.2 && !neb) { var hd = sst(0.2, 0.7, cov); g = c.createLinearGradient(0, GU - 58, 0, GU); g.addColorStop(0, css(z.dst, 0)); g.addColorStop(1, css(z.dst, 0.96 * hd)); c.fillStyle = g; c.fillRect(0, GU - 58, BB, BU + 62 - GU); }
    if (neb) { c.fillStyle = css(mix(mix(P[3], P[5], 0.35), P[4], 0.25), 0.86); c.fillRect(0, 0, BB, BU + 4); }
    if (hell > 0.05 && blitz) { c.save(); c.lineCap = c.lineJoin = "round"; [[10, 0.15], [4, 0.42], [1.8, 1]].forEach(function (s) { c.strokeStyle = "rgba(228,234,255," + s[1] * hell + ")"; [blitz.P].concat(blitz.Z).forEach(function (q, k) { c.lineWidth = s[0] * (k ? 0.55 : 1); c.beginPath(); q.forEach(function (p, m) { m ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }); c.stroke(); }); }); c.restore(); c.fillStyle = "rgba(196,208,255," + 0.24 * hell + ")"; c.fillRect(0, 0, BB, BU + 4); }
    this.hell = hell;
  };
  /* Regen, Niesel und Schnee auf der Ebene ganz vorne; z.me: Menge (1 = mäßig), z.wq: Anteil des Winds quer zum Bild (−1 bis 1) */
  this.niederschlag = function (cv2, d2, t, z) {
    var c = cv2.getContext("2d"), P = pal(z.al), i, wd = z.wi * 0.012 * z.wq + (z.wq < 0 ? -0.05 : 0.05), lc = mix(P[4], [255, 255, 255], 0.5), me = z.me || 1, S = { niesel: [330, 0.075, 4.6, 0.8, 0.42], regen: [220 * me, 0.62, 17, 1.05, 0.44], stark: [450, 0.86, 28, 1.35, 0.42], gewitter: [390, 0.80, 25, 1.3, 0.42] }[z.art], Hh = BH - 6, X, Y, q;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv2.width, cv2.height); c.setTransform(d2, 0, 0, d2, 0, 0);
    if (S) { c.lineCap = "round"; for (var l = 0; l < 3; l++) { c.beginPath(); c.lineWidth = S[3] * (0.55 + l * 0.3); c.strokeStyle = css(lc, S[4] * (0.5 + l * 0.27)); for (i = l; i < Math.min(TR.length, S[0] * BR); i += 3) { q = TR[i]; var ve = S[1] * (0.7 + 0.5 * q.z), zy = (q.y + t * ve / 1000) % 1, ln = S[2] * (0.55 + 0.6 * q.z); Y = zy * Hh; X = q.x + zy * Hh * wd + (z.art === "niesel" ? Math.sin(t / 700 + q.p) * 4 : 0); if (Y + ln > BU + 10 + q.z * q.z * (BH - BU - 40)) continue; while (X > BB + 6) X -= BB + 50; while (X < -44) X += BB + 50; c.moveTo(X, Y); c.lineTo(X + ln * wd, Y + ln); } c.stroke(); } }
    if (z.art === "schnee") for (i = 0; i < Math.min(TR.length, 270 * BR * me); i++) { q = TR[i]; var vs = 0.045 + 0.06 * q.z, ys = (q.y + t * vs / 1000) % 1; Y = ys * Hh; if (Y > BU + 8 + q.z * (BH - BU - 40)) continue; X = q.x + ys * Hh * wd * 2 + Math.sin(t / (900 + 700 * q.s) + q.p) * (5 + 7 * q.s) + 40; X = ((X % (BB + 80)) + BB + 80) % (BB + 80) - 40; var rr = 0.7 + q.z * q.z * 2.2; c.fillStyle = "rgba(255,255,255," + (0.35 + 0.6 * q.z) + ")"; c.beginPath(); c.arc(X, Y, rr, 0, 6.29); c.fill(); }
    /* unten weich auslaufen */
    if (z.saum) { var g = c.createLinearGradient(0, BH - z.saum, 0, BH); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,1)"); c.globalCompositeOperation = "destination-out"; c.fillStyle = g; c.fillRect(0, BH - z.saum, BB, z.saum); c.globalCompositeOperation = "source-over"; }
  };
  this.hell = 0; this.frei = function () { off.width = off.height = 1; };
}
/* ---------- „Am Berg“ (Seite „Mehr“): gezeichnetes Massiv ----------
   cv: Zeichenfläche; o.al: Sonnenhöhe; o.u, o.o: Höhe (m) am unteren und oberen Rand des Bergs; o.sl: ab dieser Höhe liegt Schnee.
   Zurück kommen x(m) und y(m): wo die linke Flanke auf dieser Höhe liegt (390 × 250 Einheiten) */
let BERG = null;
const berg = (cv, o) => {
  const Wb = 390, Hb = 250, HA = 176, F = 1.18, X0 = -74, dpr = Math.min(3, window.devicePixelRatio || 1), w = Wb + 8, h = Math.ceil(HA * 1.2) + 4;
  if (!BERG) {
    const S = [[-4, 0.24], [28, 0.33], [62, 0.26], [96, 0.40], [122, 0.34], [150, 0.47], [172, 0.41], [194, 0.60], [208, 0.55], [228, 0.74], [243, 0.69], [262, 0.93], [276, 0.90], [284, 1.0], [298, 0.83], [312, 0.80], [328, 0.56], [340, 0.50], [356, 0.33], [372, 0.27], [394, 0.18]], K = new Float32Array(Wb + 9), N = new Float32Array(w * h), G = new Float32Array(w * h), gl = new Float32Array(w);
    for (let x = -4; x <= Wb + 4; x++) { let k = 0; while (k < S.length - 2 && x > S[k + 1][0]) k++; const f = Math.max(0, Math.min(1, (x - S[k][0]) / (S[k + 1][0] - S[k][0]))), y = lin(S[k][1], S[k + 1][1], f), n = (noi(x * 1.15 + 17, 17) - 0.5) * 1.7 + (noi(x * 3.7 + 17, 77) - 0.5) * 0.9 + (noi(x * 9 + 17, 107) - 0.5) * 0.4; K[x + 4] = Math.max(0, (y + n * 0.085 * (0.35 + y)) * HA); }
    for (let x = 0; x < w; x++) gl[x] = (K[Math.max(0, x - 7)] - K[Math.min(Wb + 8, x + 7)]) / 14;
    const rib = (x, d) => Math.max(1 - Math.abs(2 * noi(x * 1.55 + d * 0.72 + HA, d * 0.62 + 20) - 1), 1 - Math.abs(2 * noi(x * 1.4 - d * 0.78 + 70, d * 0.66 + 130) - 1));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = y - (h - K[x]); if (d < -1.5) continue; N[y * w + x] = Math.max(-1, Math.min(1, gl[x] * 1.25 * Math.exp(-Math.max(0, d) / 58) + (rib(x + 1.6, d) - rib(x - 1.6, d)) * 3.1)); G[y * w + x] = rib(x, d); }
    BERG = { K, N, G };
  }
  const { K, N, G } = BERG, P = pal(o.al), nacht = 1 - sst(-7, 3, o.al), sl = 560 + (o.sl - o.u) / Math.max(1, o.o - o.u) * 2440, c = cv.getContext("2d"), roh = document.createElement("canvas"); roh.width = w; roh.height = h;
  const q = roh.getContext("2d"), im = q.createImageData(w, h), D = im.data, hell = mix(mix(P[8], P[7], 0.42), [206, 196, 190], 0.30 * (1 - nacht)), dun = mix(P[9], [40, 52, 86], 0.35), snH = mix(P[7], [255, 255, 255], 0.42 * (1 - nacht)), snD = mix(P[8], P[7], 0.42), dst = mix(P[3], P[2], 0.12);
  for (let y = 0; y < h; y++) { const hz = lin(0.02, 0.34, y / h), m0 = 560 + (h - y) / HA * 2440;
    for (let x = 0; x < w; x++) { const i = y * w + x, d = y - (h - K[x]), a = i * 4; if (d < -1.5) continue; const l = Math.max(0, Math.min(1, 0.45 + N[i] * 0.75 * 0.86 + (G[i] - 0.5) * 0.34)), s = 0.96 * sst(sl - 260, sl + 330, m0 + (G[i] - 0.5) * 900 - Math.abs(N[i]) * 160); for (let k = 0; k < 3; k++) D[a + k] = lin(lin(lin(dun[k], hell[k], l), lin(snD[k], snH[k], l), s), dst[k], hz); D[a + 3] = 255; } }
  q.putImageData(im, 0, 0); cv.width = Math.round(Wb * dpr); cv.height = Math.round(Hb * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = c.createLinearGradient(0, 0, 0, Hb); g.addColorStop(0, css(mix(P[1], [9, 20, 46], 0.20), 0)); g.addColorStop(0.35, css(P[2], 0.75)); g.addColorStop(0.9, css(P[3])); g.addColorStop(1, css(P[3])); c.fillStyle = g; c.fillRect(0, 0, Wb, Hb);
  c.save(); c.translate(X0, Hb - (h - 2) * F); c.scale(F, F); c.beginPath(); c.moveTo(-4, h + 6); for (let x = -4; x <= Wb + 4; x++) c.lineTo(x, h - K[x + 4]); c.lineTo(Wb + 4, h + 6); c.closePath(); c.clip(); c.imageSmoothingQuality = "high"; c.drawImage(roh, -4, 0); c.restore();
  const e = (m) => 560 + (m - o.u) / Math.max(1, o.o - o.u) * 2440;
  return { c, y: (m) => Hb - (e(m) - 560) / 2440 * HA * F, x: (m) => { for (let x = 150; x < 290; x++) if (560 + K[x + 4] / HA * 2440 >= e(m)) return X0 + x * F; return X0 + 288 * F; } };
};
/* ---------- Wolken in 3D ----------
   Einmal rundherum als Panorama gerechnet (WB × WH, oben 42 Grad): je Richtung ein Strahl durch die Wolkenschicht, mit Sonnenlicht, das durch die Wolken scheint.
   Das Bild liest nur noch daraus; Drehen, Zoomen und das langsame Ziehen (zug) kosten so fast nichts. Neu gerechnet wird bei anderem Wetter, anderem Sonnenstand
   und nach einiger Zeit, in mehreren Durchgängen, dann weich übergeblendet.
   Schichten: tief (Haufen- bis geschlossene Schichtwolken, echte Dicke), mittel (Schäfchenwolken), hoch (Schleier). Dazu die Schauer aus dem Radar an ihrer echten
   Stelle: höhere Wolken mit Regenvorhang darunter. */
const ELM=.733,RKM=128000,LB=64,LH=40;
/* Richtung ↔ Stelle im Panorama: zum Horizont hin feiner */
const GLWO=`const float ELM=${ELM};
vec2 rzu(vec3 d){return vec2(atan(d.x,d.y)*.15915494+.5,pow(clamp(asin(clamp(d.z,-1.,1.))/ELM,0.,1.),.66667));}
vec3 zur(vec2 u){float a=(u.x-.5)*6.2831853,e=ELM*pow(u.y,1.5);return vec3(sin(a)*cos(e),cos(a)*cos(e),sin(e));}`;
/* wo Wolken sind: 0 bis 1, gleichmäßig verteilt (l: 0 frei, 1 dicht), für Himmel und Schatten am Boden dieselbe Formel */
const GLFE=`float feld(vec2 p){float a=textureLod(n3,vec3(p/23000.,.37),0.).b,b=textureLod(n3,vec3(vec2(p.x*.8-p.y*.6,p.x*.6+p.y*.8)/7300.,.71),0.).b;return 1./(1.+exp(-((a*.62+b*.38)-.5)*21.));}
float decke(vec2 p,float k){return k<.01?0.:smoothstep(.98-k*1.22,1.34-k*1.22,feld(p));}`;
const VSV=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
/* Rauschen 64³, kachelbar. R: rundliche Ballen, G und A: feine Zellen, B: weiches Rauschen */
const FSR=`#version 300 es
precision highp float;out vec4 aus;uniform float z;
vec3 h3(vec3 p,float n){p=mod(p,n);p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return fract(sin(p)*43758.5453);}
float pe(vec3 x,float n){x*=n;vec3 i=floor(x),f=x-i,u=f*f*f*(f*(f*6.-15.)+10.);float r=0.;for(int k=0;k<8;k++){vec3 o=vec3(k&1,(k>>1)&1,k>>2),g=h3(i+o,n)*2.-1.;vec3 w=mix(1.-u,u,o);r+=dot(g,f-o)*w.x*w.y*w.z;}return r;}
float wo(vec3 x,float n){x*=n;vec3 i=floor(x),f=x-i;float d=9.;for(int a=-1;a<2;a++)for(int b=-1;b<2;b++)for(int c=-1;c<2;c++){vec3 o=vec3(a,b,c),q=o+h3(i+o,n)-f;d=min(d,dot(q,q));}return 1.-min(1.,sqrt(d));}
void main(){vec3 p=vec3(gl_FragCoord.xy/64.,z);float f=0.,a=.5;for(float n=4.;n<33.;n*=2.){f+=pe(p,n)*a;a*=.5;}float w1=wo(p,4.),w2=wo(p,8.),w3=wo(p,16.),w=w1*.625+w2*.25+w3*.125,b=clamp(.5+f*.9,0.,1.);
aus=vec4(clamp((b-(w-1.)*.55-.38)/.92,0.,1.),w2*.55+w3*.45,b,w3);}`;
const FSW=`#version 300 es
precision highp float;precision highp sampler3D;out vec4 aus;uniform sampler3D n3;uniform sampler2D tP;uniform vec2 gr;uniform vec4 low,mh;uniform vec3 so,rim,inn,bot,O,sw;uniform vec2 zug,wr;uniform float ofs,V,rb;uniform sampler2D tL;
${GLWO}
${GLFE}
float reg(vec2 p){vec2 q=p/${RKM}.+.5;vec2 r=abs(q-.5);return mh.z<.5||max(r.x,r.y)>.5?0.:texture(tP,q).r*smoothstep(.5,.44,max(r.x,r.y));}
float dichte(vec3 p,float lod,bool fein,out float h){float r=reg(p.xy),l=max(decke(p.xy+zug,low.x),smoothstep(.03,.20,r));h=0.;if(l<.01)return 0.;
 float th=low.z*mix(.42,1.,l);if(r>.06){/* Schauer: je stärker, desto höher; einzelne Türme, oben ein Amboss */float tu=textureLod(n3,vec3((p.xy+zug)/9500.,.47),0.).r;th=mix(th,max(th,(1900.+7600.*smoothstep(.18,.70,r))*(.50+1.15*tu)),smoothstep(.06,.24,r));}h=(p.z-low.y)/th;if(h<=0.||h>=1.)return 0.;
 float pr=smoothstep(0.,.09,h)*(1.-smoothstep(mix(.30,.72,max(l*step(r,.06),smoothstep(.1,.5,r)*1.25)),1.,h));vec3 q=vec3(p.xy+zug,p.z*1.45)/3600.;vec4 n=textureLod(n3,q,lod);float s=clamp((n.r*.80+n.g*.20-.20)/.46,0.,1.),voll=max(smoothstep(.72,1.,low.x),smoothstep(.10,.45,r)),k=pr*mix(l*.80,l*.55+.55,voll);float d=clamp((s-(1.-k))/max(.10,k*.75),0.,1.);
 if(fein&&d>0.&&d<.95){vec4 m=textureLod(n3,q*4.7+.31,lod+1.6);d=clamp((d-(1.-(m.g*.62+m.a*.38))*.50*(1.-d*.6))/.72,0.,1.);}
 return d*mix(1.,.55,h);}
vec3 farbe(float e){return mix(mix(bot,inn,min(1.,e*1.7)),rim,smoothstep(.34,1.02,e));}
/* Regenbogen: 42 Grad um den Punkt gegenüber der Sonne, dort wo es regnet */
vec3 bogen(vec3 d){float w=acos(clamp(-dot(d,sw),-1.,1.))*57.29578;vec3 q=vec3(42.3,41.6,40.8),e=(vec3(w)-q)/vec3(.42,.45,.50);vec3 b=exp(-e*e)+.16*smoothstep(43.,40.,w);vec3 q2=(vec3(w)-vec3(50.6,51.6,53.))/vec3(.8,.9,1.);return b+exp(-q2*q2)*.28;}
void main(){vec2 u=gl_FragCoord.xy/gr;vec3 d=zur(u);float dl=length(d.xy)*length(sw.xy),dw=dl>1e-4?acos(clamp(dot(d.xy,sw.xy)/dl,-1.,1.))/3.14159265:.5;vec3 dst=textureLod(tL,vec2((dw*${LB-1}.+.5)/${LB}.,.075),0.).rgb;float rg=0.;float az=max(d.z,.0025);
 float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+ofs);
 /* geschlossene Decke: von unten Wülste und hellere Stellen, statt einer glatten Fläche */
 float vd=mix(.55*smoothstep(.15,.4,low.x),1.,smoothstep(.80,1.,low.x));float cs=dot(d,so),ph=.70+.55*pow(max(0.,cs),6.)+1.5*pow(max(0.,cs),60.);float T=1.;vec3 C=vec3(0.);float top=low.y+low.z;if(mh.z>.5)top=max(top,low.y+mh.w);
 float t0=max(400.,(low.y-O.z)/az),t1=min(90000.,(top-O.z)/az);
 /* Regenvorhang unter den Schauern */
 if(mh.z>.5){float te=min(t0,70000.),ds=te/14.;for(int i=0;i<14;i++){vec3 p=O+d*ds*(float(i)+j);float r=reg(p.xy);if(r<.02)continue;float a=1.-exp(-ds*2.6e-4*r*r*1.6);float hz=1.-exp(-length(p-O)/(V*.62));C+=T*a*mix(mix(bot,dst,.35),dst,hz);T*=1.-a;rg+=a*exp(-length(p-O)/14000.);}if(rb>0.)C+=bogen(d)*min(1.,rg*2.4)*rb*.42;}
 if(t0<t1&&(low.x>.01||mh.z>.5)){float k=pow(t1/t0,1./46.),t=t0*pow(k,j);
  for(int i=0;i<46;i++){float ds=t*(k-1.);vec3 p=O+d*t;float lod=clamp(log2(max(ds*.14,t*.0020)/58.),0.,5.),h;float q=dichte(p,lod,true,h);
   if(q>.004){float ta=0.,s=70.,g=35.,hh;for(int m=0;m<5;m++){ta+=dichte(p+so*g,lod+.6*float(m),false,hh)*s;g+=s*1.25;s*=1.9;}ta*=.0052;
    float li=exp(-ta)*.72+exp(-ta*.22)*.36,e=.16+.30*h+li*ph*mix(.70,.92,h);if(vd>0.){vec2 w=p.xy+zug;float g=textureLod(n3,vec3(w/5200.,.12),lod).b*.6+textureLod(n3,vec3(w/1700.,.63),lod+.5).r*.4;e=mix(e,.20+(g-.36)*1.9+.25*h+.12*li,vd*(1.-smoothstep(.25,.8,h)));}float a=1.-exp(-q*ds*.0125),hz=1.-exp(-pow(t/(V*.60),1.25));
    C+=T*a*mix(farbe(e),dst,hz);T*=1.-a;if(T<.015)break;}
   t*=k;}}
 /* Schäfchenwolken */
 if(mh.x>.02&&T>.02){float zm=low.y+2700.,t=(zm-O.z)/az;if(t<120000.){vec2 p=(O+d*t).xy+zug*1.25,s2=so.xy*160.;float k=mh.x,f=feld(p*.75+9000.),a=textureLod(n3,vec3(p/4300.,.18),clamp(log2(t*.002/60.),0.,5.)).r,b=textureLod(n3,vec3((p+s2)/4300.,.18),1.).r,w=smoothstep(.72-k*.62,1.02-k*.50,a*.62+f*.46);float e=clamp(.62+(a-b)*2.2+.25*ph*(1.-w),0.,1.1),hz=1.-exp(-pow(t/(V*.75),1.25)),al=w*.86*(1.-hz*.6);C+=T*al*mix(farbe(e),dst,hz);T*=1.-al;}}
 /* Schleierwolken: in Windrichtung ausgezogen */
 if(mh.y>.03&&T>.02){float t=(9000.-O.z)/az;if(t<170000.){vec2 p=(O+d*t).xy+zug*1.6;vec2 q=vec2(dot(p,wr),dot(p,vec2(-wr.y,wr.x)));float w0=textureLod(n3,vec3(q/vec2(36000.,16000.),.55),0.).b-.5;q.y+=w0*9000.;float a=textureLod(n3,vec3(q/vec2(26000.,4200.),.83),0.).b,b=textureLod(n3,vec3(q/vec2(9000.,1300.),.29),0.).b,f=feld(p*.4-7000.),w=smoothstep(.40,.78,a*.55+b*.25+f*.32*(.4+mh.y));float hz=1.-exp(-pow(t/(V*1.5),1.2)),al=w*mh.y*.62*(1.-hz*.75);C+=T*al*mix(mix(inn,rim,.86),dst,hz);T*=1.-al;}}
 aus=vec4(C,1.-T);}`;
class Wolken{
 /* null, wenn das Gerät keine Kommazahlen-Flächen kann (dann bleiben die gemalten Wolken) */
 static kann(g){return!!(g.getExtension("EXT_color_buffer_float")||g.getExtension("EXT_color_buffer_half_float"))&&g.getParameter(g.MAX_3D_TEXTURE_SIZE)>=64}
 constructor(g,gross){this.g=g;const n=Math.min(gross,g.getParameter(g.MAX_TEXTURE_SIZE));this.w=n;this.h=Math.round(n/7);this.n=0;this.N=16;this.mix=1;this.k="";this.zP=0;this.st=2;this.sn=0}
 flaeche(){const g=this.g,t=g.createTexture(),f=g.createFramebuffer();g.bindTexture(g.TEXTURE_2D,t);g.texStorage2D(g.TEXTURE_2D,1,g.RGBA16F,this.w,this.h);for(const[a,v]of[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.REPEAT],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,a,v);g.bindFramebuffer(g.FRAMEBUFFER,f);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,t,0);const ok=g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE;g.viewport(0,0,this.w,this.h);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);g.bindFramebuffer(g.FRAMEBUFFER,null);return{t,f,ok,zug:[0,0],voll:0}}
 /* Rauschen rechnen, Schicht für Schicht (in Schritten); pr: rauschen, p: Wolken (fertig übersetzte Programme), v: leere Ecken */
 *bauen(pr,p,v){const g=this.g;this.p=p;this.v=v;this.n3=g.createTexture();g.bindTexture(g.TEXTURE_3D,this.n3);g.texStorage3D(g.TEXTURE_3D,7,g.RGBA8,64,64,64);for(const a of[g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T,g.TEXTURE_WRAP_R])g.texParameteri(g.TEXTURE_3D,a,g.REPEAT);g.texParameteri(g.TEXTURE_3D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);g.texParameteri(g.TEXTURE_3D,g.TEXTURE_MAG_FILTER,g.LINEAR);
  const f=g.createFramebuffer();for(let z=0;z<64;z++){g.bindFramebuffer(g.FRAMEBUFFER,f);g.framebufferTextureLayer(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,this.n3,0,z);g.viewport(0,0,64,64);g.useProgram(pr.p);g.uniform1f(pr.u.z,(z+.5)/64);g.disable(g.DEPTH_TEST);g.disable(g.BLEND);g.bindVertexArray(v);g.drawArrays(g.TRIANGLES,0,3);if(z%8===7){g.bindFramebuffer(g.FRAMEBUFFER,null);yield}}
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.deleteFramebuffer(f);g.bindTexture(g.TEXTURE_3D,this.n3);g.generateMipmap(g.TEXTURE_3D);yield;
  this.tP=g.createTexture();this.radar(null);this.A=this.flaeche();this.B=this.flaeche();if(!this.A.ok)throw new Error("Wolken: Fläche");yield}
 /* Radar rund um den Ort: Uint8Array n × n (Zeile 0 im Süden), 0 trocken bis 255 stark; null: keines */
 radar(d,n=1){const g=this.g;g.bindTexture(g.TEXTURE_2D,this.tP);g.pixelStorei(g.UNPACK_ALIGNMENT,1);g.texImage2D(g.TEXTURE_2D,0,g.R8,n,n,0,g.RED,g.UNSIGNED_BYTE,d||new Uint8Array(1));g.pixelStorei(g.UNPACK_ALIGNMENT,4);for(const[a,v]of[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,a,v);let m=0;if(d)for(const x of d)if(x>m)m=x;this.rm=m/255;this.zP++}
 /* neue Lage: q = {tief, mittel, hoch, basis, dicke, so (Licht), sw (Sonne), rim, inn, bot, O, V, wr, tL, ld (Nummer der Himmelsfarben), rb (Regenbogen)}; gerechnet wird nur, wenn man einen Unterschied sähe */
 lage(q,zug,neu){const f=(v,n)=>v.map(x=>x.toFixed(n)).join(),k=[f([q.tief,q.mittel,q.hoch],2),Math.round(q.basis/60),Math.round(q.dicke/80),f(q.so,2),f(q.rim,2),f(q.bot,2),f(q.sw,1),q.ld,this.zP,Math.round(Math.log(q.V)*4)].join("|");if(k===this.k&&!neu)return false;
  this.k=k;this.q=q;if(this.n&&this.mix<1&&this.n<this.N&&this.mix>.5){const a=this.A;this.A=this.B;this.B=a}this.n=0;this.sn=0;this.mix=0;this.bm=0;this.B.zug=zug.slice();return true}
 /* noch etwas zu rechnen oder zu überblenden? */
 get offen(){return!!this.q&&(this.n<this.N||this.mix<1)}
 /* ein Durchgang; dt ms seit dem letzten Bild (für die Überblendung), dauer: so lange überblenden, lang: so lange braucht das Gerät gerade für ein Bild */
 schritt(dt,dauer=900,lang=dt){const g=this.g,q=this.q;if(!q)return;if(this.n<this.N){/* auf langsamen Geräten jeden Durchgang in mehrere Streifen teilen, damit alles bedienbar bleibt */if(!this.sn)this.st=lang>55?Math.min(12,this.st*2):lang<24?Math.max(1,this.st>>1):this.st;const u=this.p.u,i=this.n,y0=Math.round(this.h*this.sn/this.st),y1=Math.round(this.h*(this.sn+1)/this.st);g.useProgram(this.p.p);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_3D,this.n3);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.tP);g.activeTexture(g.TEXTURE2);g.bindTexture(g.TEXTURE_2D,q.tL);g.uniform1i(u.n3,0);g.uniform1i(u.tP,1);g.uniform1i(u.tL,2);g.uniform2f(u.gr,this.w,this.h);
   const ra=this.rm>.02?1:0;g.uniform4f(u.low,q.tief,q.basis,q.dicke,0);g.uniform4f(u.mh,q.mittel,q.hoch,ra,ra?(1900+7600*sst(.18,.70,this.rm))*1.35:0);for(const n of["so","rim","inn","bot","O","sw"])g.uniform3fv(u[n],q[n]);g.uniform2fv(u.zug,this.B.zug);if(u.wr)g.uniform2fv(u.wr,q.wr);g.uniform1f(u.ofs,(i*.6180339)%1);g.uniform1f(u.V,q.V);g.uniform1f(u.rb,q.rb);
   g.bindFramebuffer(g.FRAMEBUFFER,this.B.f);g.viewport(0,0,this.w,this.h);g.disable(g.DEPTH_TEST);g.enable(g.BLEND);g.blendColor(0,0,0,1/(i+1));g.blendFunc(g.CONSTANT_ALPHA,g.ONE_MINUS_CONSTANT_ALPHA);g.enable(g.SCISSOR_TEST);g.scissor(0,y0,this.w,y1-y0);g.bindVertexArray(this.v);g.drawArrays(g.TRIANGLES,0,3);g.disable(g.SCISSOR_TEST);g.disable(g.BLEND);g.bindFramebuffer(g.FRAMEBUFFER,null);g.enable(g.DEPTH_TEST);g.activeTexture(g.TEXTURE0);if(++this.sn>=this.st){this.sn=0;this.n++}}
  if(this.n>=Math.min(4,this.N)&&this.mix<1)this.mix=Math.min(1,this.mix+Math.min(dt,250)/dauer);if(this.mix>=1&&this.n>=this.N&&!this.bm){this.bm=1;const a=this.A;this.A=this.B;this.B=a}}
 /* was gerade zu sehen ist: [Karte 1, Karte 2, Anteil von 2] */
 get bild(){return this.bm||!this.q?[this.A,this.A,0]:[this.A,this.B,this.mix*this.mix*(3-2*this.mix)]}
}
/* ---------- Echter Himmel (volle Fassung) ----------
   Farben aus der Physik: Sonnenlicht, das an Luft (Rayleigh), Dunst (Mie) und Ozon gestreut und geschluckt wird, je Sonnenhöhe einmal gerechnet (luftbild).
   Dazu die Sonne in echter Größe mit Schein, der Mond mit Phase und Meeren, die Sterne bis 5,5 mag und die hellen Planeten an ihrer echten Stelle.
   Sternkatalog: d3-celestial, © 2015 Olaf Frohn, BSD-3-Lizenz (Daten nach XHIP). */

/* Himmelsfarben: je Spalte Winkel zur Sonne (0 bis 180 Grad), je Zeile Höhe (unten Horizont, oben Zenit; zum Horizont hin feiner). al Sonnenhöhe, tr Trübung (1 klar) */
const TH=32,TM=80,TAB={w:null},tabelle=()=>{if(TAB.w)return;const W=TAB.w=new Float32Array(TH*TM*3),R0=6371e3,RT=6451e3;for(let m=0;m<TM;m++)for(let i=0;i<TH;i++){const h=80000*Math.pow(i/(TH-1),2),mu=m/(TM-1)*1.30-.30,r=R0+h+1,b=r*mu,l=-b+Math.sqrt(b*b-r*r+RT*RT),q=b*b-r*r+R0*R0,k=(m*TH+i)*3;if(q>0&&-b-Math.sqrt(q)>0){W[k]=-1;continue}for(let n=0;n<24;n++){const ds=l/24,t=(n+.5)*ds,z=Math.max(0,Math.sqrt(r*r+t*t+2*b*t)-R0);W[k]+=Math.exp(-z/8000)*ds;W[k+1]+=Math.exp(-z/1300)*ds;W[k+2]+=Math.max(0,1-Math.abs(z-25000)/15000)*ds}}};
const luftbild=(al,tr)=>{const R0=6371e3,RT=6451e3,bR=[5.8e-6,13.5e-6,33.1e-6],bO=[.65e-6,1.881e-6,.085e-6],bM=4.2e-6*tr,a=Math.max(al,-13)*Math.PI/180,s=[Math.cos(a),0,Math.sin(a)],r0=R0+400,o=new Float32Array(LB*LH*3),
  /* Dichten: Luft, Dunst, Ozon */den=h=>[Math.exp(-h/8000),Math.exp(-h/1300),Math.max(0,1-Math.abs(h-25000)/15000)],
  r2=(h,mu,T)=>{/* Weg der Sonnenstrahlen durch die Luft, aus der Tabelle */const x=Math.min(TH-1.001,Math.sqrt(h/80000)*(TH-1)),y=Math.min(TM-1.001,(mu+.30)/1.30*(TM-1));if(y<0)return false;const a=x|0,b=y|0,f=x-a,g=y-b,W=TAB.w,k=(b*TH+a)*3;if(W[k]<0||W[k+3]<0)return false;const k2=k+TH*3;for(let c=0;c<3;c++)T[c]=(W[k+c]*(1-f)+W[k+3+c]*f)*(1-g)+(W[k2+c]*(1-f)+W[k2+3+c]*f)*g;return true},T=[0,0,0],mst=s[2]>-.02?Math.min(1,(s[2]+.10)/.32):.25*Math.exp((s[2]+.02)*42);tabelle();
 for(let j=0;j<LH;j++){const e=Math.max(.002,Math.PI/2*Math.pow(j/(LH-1),2)),ce=Math.cos(e),se=Math.sin(e);
  for(let i=0;i<LB;i++){const w=i/(LB-1)*Math.PI,dx=ce*Math.cos(w),dz=se,mu=dx*s[0]+dz*s[2],pR=.0596831*(1+mu*mu),g=.78,pM=.1193662*(1-g*g)*(1+mu*mu)/((2+g*g)*Math.pow(1+g*g-2*g*mu,1.5));
   const b=r0*dz,l=-b+Math.sqrt(b*b-r0*r0+RT*RT),N=14;let D0=0,D1=0,D2=0,A=[0,0,0],B=[0,0,0],M=[0,0,0],t0=0;
   for(let k=0;k<N;k++){const t1=l*Math.pow((k+1)/N,2.2),ds=t1-t0,t=(t0+t1)/2;t0=t1;const x=dx*t,z=r0+dz*t,rr=Math.sqrt(r0*r0+t*t+2*r0*dz*t),h=Math.max(0,rr-R0),d=den(h);D0+=d[0]*ds*.5;D1+=d[1]*ds*.5;D2+=d[2]*ds*.5;const ok=r2(h,(x*s[0]+z*s[2])/rr,T);
    for(let c=0;c<3;c++){const v=bR[c]*D0+bM*1.1*D1+bO[c]*D2,q=ok?Math.exp(-(v+bR[c]*T[0]+bM*1.1*T[1]+bO[c]*T[2]))*ds:0;A[c]+=q*d[0];B[c]+=q*d[1];/* mehrfach gestreutes Licht, grob: gleichmäßig aus allen Richtungen */M[c]+=Math.exp(-v)*ds*(d[0]*bR[c]+d[1]*bM)*Math.exp(-(bR[c]*8000+bO[c]*2e4)*(.5+1.4*Math.max(0,.35-s[2])))*mst}D0+=d[0]*ds*.5;D1+=d[1]*ds*.5;D2+=d[2]*ds*.5}
   for(let c=0;c<3;c++)o[(j*LB+i)*3+c]=A[c]*bR[c]*pR+B[c]*bM*pM+M[c]*.055}}
 return o};
/* auf Bildschirmfarben 0 bis 1 bringen: das Auge gewöhnt sich an die Dämmerung (Belichtung), nachts die gewohnten Nachtfarben; grau: unter dichter Wolkendecke */
const himmelsfarben=(al,tr,grau)=>{const L=luftbild(al,tr),P=pal(al),o=new Float32Array(LB*LH*4),na=1-sst(-12,-3,al),tw=sst(-.5,-4.5,al)*.62,be=al>8?17*lin(1.32,1,sst(8,30,al)):17*1.32*Math.pow(2,(8-al)*lin(.10,.36,sst(6,-7,al)));
 for(let j=0;j<LH;j++){const f=j/(LH-1),nf=mix(mix(P[3],P[2],sst(0,.36,f)),P[1],sst(.3,.95,f)),gr=mix(mix(P[5],P[3],.45),P[5],sst(0,.5,f));for(let i=0;i<LB;i++){const k=j*LB+i,c=[0,1,2].map(c=>1-Math.exp(-L[k*3+c]*be)),gm=(c[0]+c[2])/2,x0=c[1]=c[1]>gm?gm+(c[1]-gm)*.55:c[1],m=c[0]*.3+x0*.55+c[2]*.15;for(let q=0;q<3;q++){let v=Math.pow(Math.max(0,m+(c[q]-m)*1.12),.86);const nv=nf[q]/255*[.62,.66,.74][q];v+=nv*tw*(1-v);v=lin(v,nv,na);v=lin(v,gr[q]/255,grau);o[k*4+q]=v}o[k*4+3]=1}}
 return o};
/* Sterne: je 6 Byte Rektaszension, Deklination, Helligkeit, Farbe */
const STERNE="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";
/* Drehung vom Himmel (Rektaszension, Deklination) auf Ost, Nord, oben, als 3×3-Matrix (spaltenweise) */
const sternzeit=(ms,la,lo)=>{const d=ms/864e5-10957.5,t=(280.46062+360.98564737*d+lo)*GRAD,p=la*GRAD,c=Math.cos(t),s=Math.sin(t),q=Math.sin(p),k=Math.cos(p);return[-s,-q*c,k*c, c,-q*s,k*s, 0,k,q]};
const drehe=(m,v)=>[m[0]*v[0]+m[3]*v[1]+m[6]*v[2],m[1]*v[0]+m[4]*v[1]+m[7]*v[2],m[2]*v[0]+m[5]*v[1]+m[8]*v[2]];
/* Venus, Mars, Jupiter, Saturn, Merkur: [Richtung am Himmel, Helligkeit, Farbe], auf etwa ein Zehntel Grad (Bahnelemente der NASA/JPL, 1800 bis 2050) */
const planeten=(ms)=>{const T=(ms/864e5-10957.5)/36525,E=[[.38709927,.20563593,.00001906,7.00497902,252.2503235,149472.67411175,77.45779628,.16047689,48.33076593,-.12534081],[.72333566,.00677672,-.00004107,3.39467605,181.9790995,58517.81538729,131.60246718,.00268329,76.67984255,-.27769418],[1.00000261,.01671123,-.00004392,0,100.46457166,35999.37244981,102.93768193,.32327364,0,0],[1.52371034,.0933941,.00007882,1.84969142,-4.55343205,19140.30268499,-23.94362959,.44441088,49.55953891,-.29257343],[5.202887,.04838624,-.00013253,1.30439695,34.39644051,3034.74612775,14.72847983,.21252668,100.47390909,.20469106],[9.53667594,.05386179,-.00050991,2.48599187,49.95424423,1222.49362201,92.59887831,-.41897216,113.66242448,-.28867794]];
 const X=E.map(([a,e0,e1,i,L0,L1,w0,w1,n0,n1])=>{const e=e0+e1*T,w=w0+w1*T,n=(n0+n1*T)*GRAD,M=(((L0+L1*T-w)%360)+540)%360-180,m=M*GRAD;let u=m;for(let k=0;k<8;k++)u-=(u-e*Math.sin(u)-m)/(1-e*Math.cos(u));const x=a*(Math.cos(u)-e),y=a*Math.sqrt(1-e*e)*Math.sin(u),o=w*GRAD-n,c=Math.cos(o),s=Math.sin(o),q=x*c-y*s,r=x*s+y*c,I=i*GRAD;return[q*Math.cos(n)-r*Math.cos(I)*Math.sin(n),q*Math.sin(n)+r*Math.cos(I)*Math.cos(n),r*Math.sin(I)]}),S=X[2],ep=23.4393*GRAD;
 return[[0,-.4,[1,.95,.88]],[1,-4.4,[1,.98,.92]],[3,-1.5,[1,.72,.50]],[4,-9.4,[1,.95,.86]],[5,-8.9,[1,.93,.78]]].map(([k,H,f])=>{const p=X[k],d=[p[0]-S[0],p[1]-S[1],p[2]-S[2]],r=Math.hypot(...p),D=Math.hypot(...d),R=Math.hypot(...S),ph=Math.acos(Math.max(-1,Math.min(1,(r*r+D*D-R*R)/(2*r*D))))/GRAD,v=d.map(x=>x/D);return{v:[v[0],v[1]*Math.cos(ep)-v[2]*Math.sin(ep),v[1]*Math.sin(ep)+v[2]*Math.cos(ep)],mag:H+5*Math.log10(r*D)+(k===1?.009*ph+2.39e-4*ph*ph-6.5e-7*ph*ph*ph:k===3?.016*ph:k===0?.038*ph:0),f}})};

/* der ganze Himmel zu einem Bildpunkt: Farben, Sterne kommen extra (als Punkte), Milchstraße, Mond, Sonne mit Schein und Strahlen, Wolken, Blitz */
const GLHI=`uniform sampler2D tL,w1,w2;uniform vec3 kr,kh,kv,kc,O,so,mo,mn,sf,gp,gc;uniform vec4 wz;uniform float wm,hm,sk,mk,ste,hell,neb,bpx;uniform vec3 bl[26];uniform vec3 bli;
${GLWO}
vec2 luv(vec3 d){float a=length(d.xy)*length(so.xy);float w=a>1e-4?acos(clamp(dot(d.xy,so.xy)/a,-1.,1.))/3.14159265:.5;float v=sqrt(clamp(asin(clamp(d.z,0.,1.))/1.5707963,0.,1.));return vec2((w*${LB-1}.+.5)/${LB}.,(v*${LH-1}.+.5)/${LH}.);}
/* Wolke in Richtung d: die Karte ist von O aus gerechnet und etwas älter, darum über die mittlere Wolkenhöhe umgerechnet (Blickwinkel und Wind) */
vec4 kart(sampler2D s,vec3 d,vec2 z){if(d.z>.004){float t=min((hm-kc.z)/d.z,70000.);d=normalize(kc+d*t-vec3(z,0.)-O);}return textureLod(s,rzu(d),0.);}
vec4 wolke(vec3 d){vec4 a=kart(w1,d,wz.xy);return (wm>0.?mix(a,kart(w2,d,wz.zw),wm):a)*(1.-neb);}
float hr1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float nr1(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(hr1(i),hr1(i+vec2(1.,0.)),f.x),mix(hr1(i+vec2(0.,1.)),hr1(i+vec2(1.,1.)),f.x),f.y);}
float mond(vec3 d,out float rand){float r=.0088,c=dot(d,mo);rand=smoothstep(cos(r+bpx),cos(r-bpx),c);if(rand<=0.)return 0.;vec3 o=normalize(cross(mn,mo)),h=cross(mo,o);vec2 q=vec2(dot(d,o),dot(d,h))/r;float z=sqrt(max(0.,1.-dot(q,q)));vec3 n=normalize(o*q.x+h*q.y-mo*z);float l=smoothstep(-.04,.16,dot(n,so));
 /* Meere und helle Krater, wie man sie von der Erde sieht (links Westen am Mond) */
 float m=0.;vec3 M[12]=vec3[12](vec3(-.27,.55,.33),vec3(.27,.46,.20),vec3(.48,.14,.22),vec3(.82,.29,.12),vec3(.76,-.13,.17),vec3(.54,-.26,.10),vec3(-.66,.28,.36),vec3(-.60,-.41,.13),vec3(-.26,-.35,.20),vec3(.05,.22,.13),vec3(-.30,-.15,.16),vec3(-.05,.82,.13));for(int i=0;i<12;i++)m=max(m,smoothstep(M[i].z*1.25,M[i].z*.55,distance(q,M[i].xy)+(nr1(q*9.)-.5)*.10));
 float k=1.-.40*m+.10*(nr1(q*17.)-.5);k+=.22*smoothstep(.14,.0,distance(q,vec2(-.14,-.68)))+.14*smoothstep(.10,0.,distance(q,vec2(-.33,.16)));return (l*.97+.035)*k*(.86+.14*z);}
vec4 himmel(vec3 d,float land){vec3 h=texture(tL,luv(d)).rgb;
 vec4 w=wolke(d);float frei=1.-w.a;
 /* Milchstraße: heller zur Mitte unserer Galaxie hin, mit dunklen Staubbahnen */
 if(ste>.01&&frei>.02){float b=dot(d,gp),l=dot(d,gc);vec2 q=vec2(atan(dot(d,cross(gp,gc)),l)*5.,b*9.);float n=nr1(q)*.5+nr1(q*2.3)*.3+nr1(q*5.1)*.2;float m=exp(-b*b*(26.-12.*max(0.,l)))*(.35+.65*smoothstep(-.6,1.,l))*(.45+n)*(1.-.75*exp(-pow(b*11.+(n-.5)*2.6,2.))*smoothstep(-.4,.8,l));h+=vec3(.62,.66,.82)*m*ste*.26;}
 if(mk>.01){float r,c=dot(d,mo);float m=mond(d,r);h=mix(h,h*(1.-.55*mk)+vec3(1.,.985,.94)*m*mk,r);float g=(pow(max(0.,c),1400.)*.16+pow(max(0.,c),90.)*.09)*mk*ste*2.;h+=vec3(.72,.80,1.)*g*(1.-r);}
 h=h*frei+w.rgb;
 if(sk>.002){float c=dot(d,so),g=max(0.,c);
  /* Strahlen: wie frei ist der Weg am Himmel zur Sonne hin? */
  float st=1.;if(g>.55){float a=0.;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));for(int i=0;i<14;i++){float f=(float(i)+j)/14.;a+=(1.-smoothstep(.15,.85,wolke(normalize(mix(d,so,f*f*.96+.02))).a))*(1.-f*.5);}st=a/10.6;}
  float sch=smoothstep(cos(.0052+bpx),cos(.0052-bpx),c);float nah=pow(g,5200.)*.9+pow(g,700.)*.32,weit=pow(g,46.)*.15+pow(g,9.)*.085;
  float hs=mix(1.,.42,smoothstep(.06,.34,so.z));h+=(sf*(nah*mix(st,frei,.6)+weit*st)*hs+mix(sf,vec3(1.),.75)*sch*frei*1.6)*sk;}
 if(hell>0.){float q=max(0.,dot(normalize(vec3(d.xy,0.)+1e-5),vec3(bli.xy,0.)));float n=pow(q,60.)*exp(-max(0.,d.z)*7.);h+=vec3(.60,.68,1.)*hell*(.05*exp(-max(0.,d.z)*3.)+n*(.05+.15*w.a));
  float s=1e9,s2=1e9;vec2 p=vec2(dot(d,kr),dot(d,kh))/max(.05,dot(d,kv));for(int i=0;i<25;i++){if(bl[i+1].z<0.)continue;vec2 a=bl[i].xy,b=bl[i+1].xy-a,q=p-a;float t=clamp(dot(q,b)/max(1e-9,dot(b,b)),0.,1.),e=length(q-b*t);if(bl[i+1].z>.5)s=min(s,e);else s2=min(s2,e);}
  h+=vec3(.86,.90,1.)*hell*bli.z*(smoothstep(bpx*2.2,bpx*.6,s)*1.7+smoothstep(bpx*1.7,0.,s2)*.9+exp(-s/(bpx*8.))*.22);}
 h+=(hr1(gl_FragCoord.xy)-.5)/255.;return vec4(max(h,0.),1.)*smoothstep(-.05,-.012,d.z);}
vec3 strahl(vec2 u){vec2 n=u*2.-1.;return normalize(kv+kr*((n.x+pr.z)/pr.x)+kh*((n.y+pr.w)/pr.y));}
/* Himmel hinter das Land legen; ein wenig Sonnenschein liegt auch über den Kanten davor */
vec4 dahinter(vec4 c,vec2 u){if(da<.5)return c;vec3 d=strahl(u);if(c.a<.996&&d.z>-.055){vec4 h=himmel(d,c.a);c=vec4(c.rgb+h.rgb*(1.-c.a),c.a+h.a*(1.-c.a));}else if(sk>.002){float g=max(0.,dot(d,so));if(g>.9)c.rgb+=sf*sk*c.a*(pow(g,900.)*.22+pow(g,60.)*.06)*sfr;}return c;}`;
const VSST=`#version 300 es
precision highp float;layout(location=0)in vec3 p;layout(location=1)in vec2 m;uniform mat4 VP;uniform mat3 D;uniform vec3 kc;uniform float ste,px,mag;out vec4 F;
void main(){vec3 d=D*p;gl_Position=VP*vec4(kc+d*200000.,1.);float e=max(0.,d.z),h=(mag-m.x)/2.2;float a=pow(2.512,-(m.x-4.1)*.42)*smoothstep(0.,.5,h)*smoothstep(.005,.14,e);float s=clamp(pow(2.512,-(m.x-3.4)*.30),1.05,4.2);gl_PointSize=s*px;vec3 f=mix(vec3(.72,.82,1.),vec3(1.,.98,.95),smoothstep(-.2,.5,m.y));f=mix(f,vec3(1.,.80,.56),smoothstep(.7,1.6,m.y));F=vec4(f,min(1.,a)*ste);if(d.z<.005||F.a<.004)gl_Position=vec4(2.,2.,2.,1.);}`;
const FSST=`#version 300 es
precision highp float;precision highp sampler2D;in vec4 F;out vec4 aus;uniform sampler2D f;uniform vec2 gz,gi;uniform vec4 pr;uniform float da,sfr;
${GLHI}
void main(){float l=texelFetch(f,ivec2(gl_FragCoord.xy*gi/gz),0).a;if(l>.97)discard;float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.15,r)*F.a*(1.-l)*(1.-wolke(strahl(gl_FragCoord.xy/gz)).a);aus=vec4(F.rgb*a,0.);}`;
/* Stelle der Sterne als Einheitsvektoren (Rektaszension, Deklination), Helligkeit, Farbe */
const sternliste=()=>{const b=atob(STERNE),n=b.length/6,o=new Float32Array(n*5),B=i=>b.charCodeAt(i);for(let i=0;i<n;i++){const k=i*6,ra=(B(k)|B(k+1)<<8)/65535*6.2831853,q=B(k+2)|B(k+3)<<8,de=(q>32767?q-65536:q)/32767*1.5707963;o.set([Math.cos(de)*Math.cos(ra),Math.cos(de)*Math.sin(ra),Math.sin(de),B(k+4)/35-1.6,B(k+5)/100-.4],i*5)}return o};
/* Farbe der Sonnenscheibe je Höhe: tief stehend orange bis rot */
const sonnenfarbe=(al)=>{tabelle();const m=Math.sin(Math.max(-1,al)*Math.PI/180),y=Math.max(0,(m+.30)/1.30*(TM-1)),b=Math.min(TM-2,y|0),g=y-b,W=TAB.w,k=(b*TH+2)*3,k2=k+TH*3,q=c=>{const a=Math.max(0,W[k+c]),e=Math.max(0,W[k2+c]);return W[k]<0?e:a*(1-g)+e*g},R=q(0),M=q(1),O=q(2),c=[[5.8e-6,.65e-6],[13.5e-6,1.881e-6],[33.1e-6,.085e-6]].map(([r,o])=>Math.exp(-(r*R+4.6e-6*M+o*O))),x=Math.max(...c,1e-6);return c.map(v=>Math.pow(v/x,.72))};
/* ---------- Die Umgebung schräg von oben (WebGL 2): echte Häuser, Straßen, Flächen und Gelände, gezeichnet ----------
   Koordinaten in Metern: x Ost, y Nord, z hoch, Mitte = der Ort */
const W3S=330,W3G=1088;
/* Entpacken von Hand (deflate) für Browser, die es nicht selbst können (iPhone und iPad vor iOS 16.4) */
const entpacke=u=>{let o=new Uint8Array(u.length*4+1024),n=0,p=0,h=0,c=0;const bit=k=>{while(c<k){h|=u[p++]<<c;c+=8}const v=h&((1<<k)-1);h>>>=k;c-=k;return v},platz=k=>{if(n+k>o.length){const q=new Uint8Array(Math.max(o.length*2,n+k));q.set(o);o=q}},
 baum=L=>{const z=new Uint16Array(16),q=new Uint16Array(16),S=new Uint16Array(L.length);for(const l of L)z[l]++;z[0]=0;for(let i=1;i<16;i++)q[i]=q[i-1]+z[i-1];for(let i=0;i<L.length;i++)if(L[i])S[q[L[i]]++]=i;return[z,S]},
 lies=([z,S])=>{let k=0,f=0,i=0;for(let l=1;l<16;l++){k|=bit(1);const m=z[l];if(k-m<f)return S[i+k-f];i+=m;f=f+m<<1;k<<=1}throw new Error("Daten beschädigt")},
 LB=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],LX=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0],DB=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],DX=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
 let ende=0;while(!ende){ende=bit(1);const t=bit(2);if(t===0){h=c=0;const l=u[p]|u[p+1]<<8;p+=4;platz(l);o.set(u.subarray(p,p+l),n);p+=l;n+=l;continue}if(t===3)throw new Error("Daten beschädigt");let A,B;
  if(t===1){const l=new Uint8Array(288);l.fill(8,0,144);l.fill(9,144,256);l.fill(7,256,280);l.fill(8,280);A=baum(l);B=baum(new Uint8Array(30).fill(5))}else{const a=bit(5)+257,b=bit(5)+1,m=bit(4)+4,l=new Uint8Array(19);for(let i=0;i<m;i++)l[[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15][i]]=bit(3);const q=baum(l),L=new Uint8Array(a+b);let i=0;while(i<a+b){const x=lies(q);if(x<16)L[i++]=x;else{const v=x===16?L[i-1]:0;let k=x===16?3+bit(2):x===17?3+bit(3):11+bit(7);while(k--)L[i++]=v}}A=baum(L.subarray(0,a));B=baum(L.subarray(a))}
  for(;;){const x=lies(A);if(x<256){platz(1);o[n++]=x}else if(x===256)break;else{const l=LB[x-257]+bit(LX[x-257]),d=lies(B),w=DB[d]+bit(DX[d]);platz(l);for(let i=0;i<l;i++,n++)o[n]=o[n-w]}}}return o.slice(0,n)};
const inflate3=async s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<u.length;i++)u[i]=b.charCodeAt(i);if(typeof DecompressionStream==="undefined")return entpacke(u);return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer())};
const ladeWelt=async D=>{if(D.da)return D;const j=async s=>JSON.parse(new TextDecoder().decode(await inflate3(s))),[hg,fh,fk,H,S,F]=await Promise.all([inflate3(D.hg),inflate3(D.fh),inflate3(D.fk),j(D.H),j(D.S),j(D.F)]);D.hg=new Int16Array(hg.buffer);D.fh=new Int16Array(fh.buffer);D.fk=fk;D.H=H;D.S=S.filter(s=>s[3]!==2);D.TU=S.filter(s=>s[3]===2&&s[0]<=4);D.F=F[0];D.W=F[1];D.da=1;return D};
/* Netz aus Dreiecken: Ort, Richtung, uv, Farbe+Art, Zusatz; 32 Byte je Ecke */
class Netz{constructor(n=4096){this.n=0;this.gr(n)}gr(n){const b=new ArrayBuffer(n*32);if(this.b)new Uint8Array(b).set(new Uint8Array(this.b));this.b=b;this.c=n;this.f=new Float32Array(b);this.i=new Int8Array(b);this.u=new Uint8Array(b)}
 e(x,y,z,nx,ny,nz,u,v,c,art,k){if(this.n===this.c)this.gr(this.c*2);const o=this.n++,f=o*8,q=o*32,F=this.f,U=this.u,I=this.i;F[f]=x;F[f+1]=y;F[f+2]=z;I[q+12]=nx*127;I[q+13]=ny*127;I[q+14]=nz*127;F[f+4]=u;F[f+5]=v;U[q+24]=c[0];U[q+25]=c[1];U[q+26]=c[2];U[q+27]=art;if(k){U[q+28]=k[0];U[q+29]=k[1];U[q+30]=k[2];U[q+31]=k[3]}}
 /* Dreieck und Viereck, Richtung aus den Ecken (gegen den Uhrzeigersinn von außen) */
 d(a,b,c,F,art=0,k,U){const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;const l=Math.hypot(x,y,z)||1;x/=l;y/=l;z/=l;const u=U||[[0,0],[0,0],[0,0]];this.e(a[0],a[1],a[2],x,y,z,u[0][0],u[0][1],F,art,k);this.e(b[0],b[1],b[2],x,y,z,u[1][0],u[1][1],F,art,k);this.e(c[0],c[1],c[2],x,y,z,u[2][0],u[2][1],F,art,k)}
 v(a,b,c,d,F,art=0,k,U){this.d(a,b,c,F,art,k,U&&[U[0],U[1],U[2]]);this.d(a,c,d,F,art,k,U&&[U[0],U[2],U[3]])}
 /* Kasten, oben eingezogen (vorne +x): x0..x1, y0..y1, z0..z1, e = Einzug [hinten, vorne, seitlich] */
 k(x0,x1,y0,y1,z0,z1,F,art=0,e){const[h,o,s]=e||[0,0,0],A=[x0,y0,z0],B=[x1,y0,z0],C=[x1,y1,z0],D=[x0,y1,z0],a=[x0+h,y0+s,z1],b=[x1-o,y0+s,z1],c=[x1-o,y1-s,z1],d=[x0+h,y1-s,z1];this.v(A,B,b,a,F,art);this.v(B,C,c,b,F,art);this.v(C,D,d,c,F,art);this.v(D,A,a,d,F,art);this.v(a,b,c,d,F,art)}
 /* Säule oder Kegel entlang z */
 s(x,y,z0,z1,r0,r1,n,F,art=0){for(let i=0;i<n;i++){const a=i/n*6.2832,b=(i+1)/n*6.2832,A=[x+Math.cos(a)*r0,y+Math.sin(a)*r0,z0],B=[x+Math.cos(b)*r0,y+Math.sin(b)*r0,z0],C=[x+Math.cos(b)*r1,y+Math.sin(b)*r1,z1],D=[x+Math.cos(a)*r1,y+Math.sin(a)*r1,z1];if(r1>.001)this.v(A,B,C,D,F,art);else this.d(A,B,[x,y,z1],F,art);if(r1>.001)this.d(D,C,[x,y,z1],F,art)}}
 /* Kugel, grob */
 o(x,y,z,rx,ry,rz,n,m,F,art=0){const P=(i,j)=>{const a=i/n*6.2832,b=j/m*3.1416-1.5708;return[x+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(a)*Math.cos(b)*ry,z+Math.sin(b)*rz]};for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=P(i,j),b=P(i+1,j),c=P(i+1,j+1),d=P(i,j+1);if(j>0)this.d(a,b,c,F,art);if(j<m-1)this.d(a,c,d,F,art)}}}
const VS3=`#version 300 es
precision highp float;layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 uv;layout(location=3)in vec4 c;layout(location=4)in vec4 k;
#ifdef INST
layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;
#endif
uniform mat4 VP,LP;uniform mat4 M;uniform vec3 lack,aug;uniform float nahD;uniform vec4 ziel;out vec3 P,N;out vec2 U;flat out vec4 K;out vec3 C;flat out float art;out vec4 S;out float zl;
void main(){vec3 q=p,m=n;C=c.rgb;art=floor(c.a*255.+.5);K=floor(k*255.+.5);
#ifdef INST
{vec3 mi=i0.xyz+vec3(0.,0.,4.*i0.w);float gr=smoothstep(.34,.60,distance(aug,mi)/nahD);if(ziel.w>.02){vec3 zv=ziel.xyz-aug,zq=mi-aug;float zd=length(zv),zt=dot(zq,zv)/zd;if(zt/zd<.97)gr*=1.-(1.-smoothstep(.12,.20,length(zq-zv/zd*zt)/max(zt,1.)))*ziel.w;}q*=gr;}
float s=sin(i1.x),o=cos(i1.x);q*=i0.w;q.xy=vec2(q.x*o-q.y*s,q.x*s+q.y*o);m.xy=vec2(m.x*o-m.y*s,m.x*s+m.y*o);q+=i0.xyz;C*=i1.yzw;
#endif
#ifdef MOD
q=(M*vec4(p,1.)).xyz;m=mat3(M)*n;if(art==20.)C=lack;
#endif
P=q;N=m;U=uv;gl_Position=VP*vec4(q,1.);zl=q.z;S=LP*vec4(q,1.);}`;
const FS3=`#version 300 es
precision highp float;precision highp sampler2DShadow;precision highp sampler3D;in vec3 P,N;in vec2 U;flat in vec4 K;in vec3 C;flat in float art;in vec4 S;in float zl;out vec4 aus;
uniform sampler2D tB,tM,tB2,tM2,tN,tF;uniform sampler2DShadow tS;uniform vec3 aug,sonne,sonL,p3,p10,licht,dst,himmel,warm;uniform float saum,V,tag,nacht,schnee,nass,t,an,schatten,wolk,nebT,dunkel,modell,blau,scheinw,innen,blitz,sgr,la,nahD;uniform vec2 zug;uniform vec4 ziel;uniform float deck;uniform sampler2D tR,tW;const float stil=1.;uniform highp sampler2DShadow tH;uniform mat4 LH;uniform vec3 hr;uniform float hims,fe,dl;uniform highp sampler3D n3;uniform sampler2D tL;uniform vec4 wol;
${GLFE}
vec3 dunst(vec3 v){if(dl<.5)return dst;float a=length(v.xy)*length(sonne.xy),w=a>1e-4?acos(clamp(dot(v.xy,sonne.xy)/a,-1.,1.))/3.14159265:.5;return mix(textureLod(tL,vec2((w*${LB-1}.+.5)/${LB}.,.075),0.).rgb,dst,.42);}
float fwq(float x){return fwidth(x)*fe;}vec2 fwq(vec2 x){return fwidth(x)*fe;}
float h1(vec3 q){return fract(sin(dot(q,vec3(12.9898,78.233,37.719)))*43758.5453);}
float ns(vec2 p){return texture(tN,p).r;}
float vn(vec2 p){return texture(tR,p*(1./512.),fe<1.?-1.:0.).r;}
vec3 umw(vec3 r){vec3 hi=mix(p3*1.02,himmel*1.05,smoothstep(.04,.75,r.z));vec3 bo=vec3(.27,.30,.24)*(.35+.65*tag);float w=ns(vec2(atan(r.y,r.x)*.9,.3))*.16+.02;vec3 c=mix(bo,hi,smoothstep(w-.02,w+.03,r.z));c=mix(c,bo*.55,smoothstep(w+.02,w-.01,r.z)*smoothstep(-.06,.02,r.z)*.8);return c;}
vec3 satt(vec3 c,float k){float m=dot(c,vec3(.3,.55,.15));return mix(vec3(m),c,k);}
float bay(vec2 p){ivec2 q=ivec2(p)&3;int i=q.x+q.y*4;int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);return (float(m[i])+.5)/16.;}
void main(){
vec3 n=normalize(N),b=C;
#ifdef INST
if(art==30.&&distance(aug,P)<90.){float ra=abs(dot(n,normalize(aug-P)));float bl=ns(P.xy*.23+P.z*.17)*.6+ns(P.yz*.61+P.x*.2)*.4;if(ra<.62&&bl<.62-ra*.75)discard;}
#endif
float str=0.,lam=0.,was=0.,glut=0.,glanz=0.;vec3 gl=vec3(0.);
#ifdef BODEN
float r=length(P.xy);
#ifdef NAH
if(r>1010.)discard;
#endif
vec2 a=(P.xy+${W3S}.)/${2*W3S}.,a2=(P.xy+${W3G}.)/${2*W3G}.;a.y=1.-a.y;a2.y=1.-a2.y;
#ifdef NAH
vec3 g2=texture(tB2,a2).rgb;vec4 m2=texture(tM2,a2);vec2 q=abs(P.xy)/${W3S}.;float f=1.-smoothstep(.90,.985,max(q.x,q.y));if(f>0.){vec4 m1=texture(tM,a);b=mix(g2,texture(tB,a).rgb,f);m2=mix(m2,m1,f);}else b=g2;str=m2.r;lam=m2.g;was=m2.b;
float fr=texture(tF,a).r*f;vec4 W=texture(tW,vec2(a.x,1.-a.y));float dR=(W.r-.5)*8.,dP=(W.g-.5)*8.,fa=max(fwq(P.x),fwq(P.y)),aa=.5*fa+.015,road=(1.-smoothstep(-aa,aa,dR))*f,weg=(1.-smoothstep(-aa-.05,aa+.05,dP))*f*(1.-road),geh=(1.-smoothstep(-aa,aa,dR-mix(.55,1.45,W.b)))*f*(1.-road),bord=(1.-smoothstep(-aa,aa,dR-.17))*f*(1.-road)*step(.5,W.b),mit=(1.-smoothstep(.075,.075+fa*.8+.01,abs(W.a-.5)*8.))*road;str=max(str*(1.-f),max(road,weg*.75));
#else
float fr=0.;if(art==4.)was=1.;b*=.90+.22*texture(tN,P.xy/900.).r+.10*texture(tN,P.xy/190.).r;
#endif
if(stil==1.){float gs=smoothstep(.02,.10,b.g-max(b.r,b.b)*.98)*(1.-str),d0=distance(aug,P);vec2 X=P.xy;float a1=1.-smoothstep(25.,110.,d0),a2=1.-smoothstep(110.,480.,d0),a3=1.-smoothstep(500.,2200.,d0);
float g1=vn(X*7.)*.5+vn(X*17.)*.5,g2=vn(X*1.3)*.6+vn(X*3.1)*.4,g3=vn(X*.11)*.55+vn(X*.31)*.45,g4=vn(X*.035+7.);
vec3 gr2=satt(b,.66)*vec3(.93,.90,.74);float hb=vn(vec2(X.x*31.+X.y*6.,X.y*13.-X.x*5.))*.55+vn(vec2(X.x*11.-X.y*4.,X.y*27.+X.x*3.))*.45,a0=1.-smoothstep(18.,75.,d0);gr2*=1.+a0*(hb-.5)*1.15;gr2=mix(gr2,gr2*vec3(1.16,1.07,.72),a0*smoothstep(.58,.8,hb)*.6);gr2*=1.+a1*(g1-.5)*1.0+a2*(g2-.5)*.55+a3*(g3-.5)*.34;gr2=mix(gr2,gr2*vec3(1.22,1.08,.80),smoothstep(.45,.8,g3)*.5*a3);gr2=mix(gr2,gr2*vec3(.72,.86,.66),smoothstep(.5,.85,g4)*.6*a3);
vec3 as=vec3(dot(b,vec3(.33)))*vec3(.98,.97,.95)*.78;as*=1.+a1*(vn(X*23.)-.5)*.42+a2*(g2-.5)*.14;as*=1.-.22*smoothstep(.55,.75,g3)*a3;float ri=smoothstep(.035,.0,abs(vn(X*.45)-.5))*smoothstep(.45,.6,vn(X*.09+3.));as*=1.-.13*ri*a1;
vec3 so2=b*vec3(.80,.785,.75)*(1.+a1*(g1-.5)*.30+a2*(g2-.5)*.30+a3*(g3-.5)*.18);b=mix(so2,gr2,gs);
#ifdef NAH
vec3 aw=vec3(.355,.355,.352);aw*=1.+a1*(vn(X*23.)-.5)*.42+a2*(g2-.5)*.16;aw*=1.-.20*smoothstep(.55,.75,g3);aw*=1.-.13*ri*a1;aw*=1.-.10*smoothstep(-.7,-.05,dR);vec3 gw=mix(vec3(.50,.47,.40),vec3(.56,.555,.54),W.b)*(1.+a1*(g1-.5)*.30+a2*(g2-.5)*.22);vec3 pw=vec3(.50,.485,.455)*(1.+a1*(g1-.5)*.34+a2*(g2-.5)*.26);
b=mix(b,pw,weg);b=mix(b,gw,geh*mix(.55,1.,W.b));b=mix(b,vec3(.70,.69,.67)*(1.+(g1-.5)*.2*a1),bord);b=mix(b,mix(aw,vec3(.86),mit*.9),road);b=mix(b,as,smoothstep(.2,.7,m2.r)*(1.-f));
#else
b=mix(b,as,smoothstep(.2,.7,str));
#endif
}
#else
float fr=0.;
if(art>=1.&&art<=4.){float s=K.z,cw=K.w*.1;vec2 q=vec2(fract(U.x),fract(U.y)),z=floor(U),fw=fwq(U)+1e-5;float ww=art==1.?1.15:art==2.?1.55:art==3.?cw*.80:cw*.62,hw=min(.42,.5*ww/cw),hh=art==1.?.23:art==2.?.25:art==3.?.38:.12,my=art==4.?.74:.55;vec2 d=abs(q-vec2(.5,my))-vec2(hw,hh);float m=clamp(.5-d.x/fw.x,0.,1.)*clamp(.5-d.y/fw.y,0.,1.),ra=clamp(.5-(d.x-.13/cw)/fw.x,0.,1.)*clamp(.5-(d.y-.045)/fw.y,0.,1.),av=4.*hw*hh,l=clamp(max(fw.x,fw.y)*1.7-.35,0.,1.);float ok=step(0.,U.y)*step(U.y,s);if(art==4.)ok*=step(s-1.,U.y);m=mix(m,av,l)*ok;ra=mix(ra,av,l)*ok;
b=mix(b,art==3.?b:mix(b,vec3(1.),.45),ra*(1.-m)*.8);vec3 gg=mix(vec3(.20,.25,.35),himmel,art==3.?.50:.26);b=mix(b,gg,m*(art==3.?.92:.86));float e=h1(vec3(z,K.y+K.x*7.));float an1=art==3.?.40:art==4.?.16:art==2.?.44:.50;float lit=step(e,an1*an);lit=mix(lit,an1*an,l);vec3 lf=e*31.-floor(e*31.)>.86?vec3(.86,.92,1.):vec3(1.,.80,.47);gl=lf*m*lit*(.62+.38*fract(e*97.));glut=1.;
if(art==1.&&K.x>.5&&U.y<1.&&z.x==floor(K.y/100.*max(1.,floor(K.x)))){vec2 e2=abs(vec2(q.x-.5,U.y-.36))-vec2(.5/cw,.36);float tu=step(e2.x,0.)*step(e2.y,0.)*(1.-l);b=mix(b,vec3(.42,.27,.19),tu);gl*=1.-tu;if(stil==1.&&tu>.5){float t2=step(.86,fract(q.x*cw*2.2))+step(.9,fract(U.y*3.4));b*=1.-.22*min(1.,t2);}}
if(stil==1.){vec3 wp=C;float g0=1.-l;/* Putz: Körnung, Flecken, Schmutz unten und unter dem Dach */
float ko=ns(vec2(U.x*cw,P.z)*.11+K.y)*.6+ns(vec2(U.x*cw,P.z)*.027+K.y*.3)*.4;float un=smoothstep(.45,0.,U.y),ob=smoothstep(s-.30,s,U.y);
vec3 wb=satt(C,.62);float he=max(wb.r,max(wb.g,wb.b));wb*=min(1.,.80/he)*mix(.86,1.04,fract(K.y*.0713));wb=mix(wb,wb*(fract(K.y*.029)<.33?vec3(1.,.94,.82):fract(K.y*.029)<.6?vec3(.93,.95,.97):vec3(1.,.98,.94)),.8);vec3 wa=wb*(.88+.24*ko);wa=mix(wa,wa*vec3(.70,.68,.64),un*.55*(.5+ko));wa*=1.-.30*ob;if(U.y<.10)wa=mix(wa,vec3(.52,.51,.50)*(.9+.2*ko),.85);
float lad=step(.74,fract(K.y*.017+.3))*(art==1.?1.:0.);float rol=(1.-lad)*step(.35,fract(K.y*.053));vec3 lf2=mix(vec3(.24,.36,.27),vec3(.42,.27,.18),step(.5,fract(K.y*.037)));
vec2 p2=vec2((q.x-.5)*cw,(q.y-my)*3.);vec2 hf=vec2(hw*cw,hh*3.);
float gx=max(g0,.0);
if(art<4.&&ok>.5){vec2 a2=abs(p2);vec2 px=fw*vec2(cw,3.)*.6+.002;
#define KA(w,e,p) clamp(.5+((e)-(w))/(p),0.,1.)
float ra2=KA(a2.x,hf.x+.12,px.x)*KA(a2.y,hf.y+.12,px.y),gl2=KA(a2.x,hf.x-.03,px.x)*KA(a2.y,hf.y-.03,px.y);
 float bank=KA(a2.x,hf.x+.20,px.x)*KA(-p2.y,hf.y+.22,px.y)*KA(p2.y,-hf.y-.08,px.y);
 float la2=lad*KA(-a2.x,-hf.x-.13,px.x)*KA(a2.x,hf.x+.13+hf.x*.92,px.x)*KA(a2.y,hf.y+.06,px.y);
 float spr=max(KA(a2.x,.045,px.x),KA(abs(p2.y-hf.y*.25),.04,px.y));
 vec3 rv=reflect(-normalize(aug-P),normalize(N));vec3 spg=umw(normalize(rv+vec3(0.,0.,.22)+.05*(h1(vec3(z,K.y+9.))-.5)));float fr2=.22+.6*pow(1.-max(0.,dot(normalize(aug-P),normalize(N))),3.);
 vec3 gg2=mix(vec3(.09,.11,.15),spg,fr2);float e3=h1(vec3(z.yx,K.y+3.));float vor=step(.45,e3)*step(hf.x*(.34+.4*fract(e3*7.)),a2.x);gg2=mix(gg2,vec3(.80,.77,.70)*.72,vor*.75);gg2*=mix(1.,.62,smoothstep(hf.y-.28,hf.y,p2.y));gg2=mix(gg2,vec3(.93,.92,.88),spr);
 {/* Rollläden: meist offen, manche halb, manche zu */float rf=e3>.62?(e3>.90?1.:.28+.5*fract(e3*13.)):.10;float ru=step(hf.y-2.*hf.y*rf,p2.y)*rol*(art==1.?1.:0.);gg2=mix(gg2,vec3(.70,.70,.68)*(.78+.24*step(.28,fract(p2.y*17.))),ru);vor*=1.-ru;spr=max(spr,ru);}
 if(art==3.){wa=C*.95;gg2=mix(vec3(.10,.14,.20),spg,.35+.5*fr2);ra2=0.;bank=0.;la2=0.;}
 vec3 f2=wa;f2=mix(f2,f2*.72,step(a2.x,hf.x+.26)*step(-hf.y-.42,p2.y)*step(p2.y,-hf.y-.22)*.6);f2=mix(f2,lf2*(.82+.25*step(.5,fract(p2.y*7.))),la2);f2=mix(f2,vec3(.95,.94,.90),ra2);f2=mix(f2,vec3(.78,.77,.75),bank);f2=mix(f2,gg2,gl2);b=mix(b,f2,gx);gl*=mix(1.,gl2*(1.-spr*.8)*(1.18-vor*.30),gx);b=mix(b,wb*(.93+.14*ko),1.-gx);
}else b=mix(wb*(.93+.14*ko),wa,gx);}}
else if(art==10.){float f=fwq(U.y),l=clamp(1.-f*2.6,0.,1.);b*=1.-.13*l*smoothstep(.72,.95,fract(U.y/.42));b*=.95+.10*h1(vec3(floor(U.x/.9),floor(U.y/.42),1.))*l;
if(stil==1.){vec2 zi=vec2(U.x/.36,U.y/.40);zi.x+=.5*mod(floor(zi.y),2.);vec2 zf=fract(zi),zn=floor(zi);float l2=clamp(1.-max(fwq(zi.x),fwq(zi.y))*1.5,0.,1.);float hz2=h1(vec3(zn,2.));b=satt(C,.92)*(.74+.12*ns(P.xy*.011)+.16*ns(P.xy*.06));vec3 zz=b*(.84+.32*hz2);zz*=.66+.50*smoothstep(0.,.55,zf.y)*(1.-.35*smoothstep(.8,1.,zf.y));zz*=.78+.32*sin(zf.x*3.1416);b=mix(b*.96,zz,l2);b=mix(b,vec3(.34,.38,.24),smoothstep(.62,.86,ns(P.xy*.021+.4)*.7+ns(P.xy*.13)*.3)*.30);}}
else if(stil==1.&&(art==30.||art==31.||art==32.)){b*=.62+.70*(vn(P.xy*2.2+P.z*1.7)*.5+vn(P.yx*6.+P.z*5.)*.5);if(art==31.)b*=vec3(.56,.53,.50);if(art==32.){float q=vn(P.xy*3.1+P.z*2.3)*.55+vn(P.yx*8.+P.z*9.)*.45;b*=.45+1.0*q;}if(art==30.)b*=C.g>C.r*1.45?vec3(.80,.62,.52):vec3(.92,.88,.70);}
else if(art==11.){/* Flachdach: Kies und Bahnen, je nach Gegend heller oder dunkler, mit Wasserflecken */float d0=distance(aug,P),a1=1.-smoothstep(40.,190.,d0),g4=ns(P.xy*.0031+.7),fl=ns(P.xy*.019);b=satt(C,.8)*mix(.50,.80,smoothstep(.25,.75,g4));b*=1.+a1*((vn(P.xy*9.)*.6+vn(P.xy*23.)*.4)-.5)*.55;b*=1.-.26*smoothstep(.52,.80,fl);vec2 q=abs(fract(P.xy*.21)-.5);float l=clamp(1.-fwq(P.x+P.y)*1.4,0.,1.);b*=1.-.10*l*step(.488,q.y);}
else if(art==12.){vec2 q=fract(U/vec2(1.05,1.7));float l=clamp(1.-fwq(U.x)*2.,0.,1.);b=mix(vec3(.10,.16,.32),himmel,.18);vec2 lf=fwq(U/vec2(1.05,1.7));float li=max(smoothstep(.045+lf.x,.045,min(q.x,1.-q.x)),smoothstep(.03+lf.y,.03,min(q.y,1.-q.y)));b=mix(b,vec3(.55,.62,.72),li*clamp(1.4-max(lf.x,lf.y)*5.,.0,1.)*.8+.12*(1.-clamp(1.4-max(lf.x,lf.y)*5.,0.,1.)));glanz=.5;}
else if(art==21.){b=mix(vec3(.13,.17,.24),himmel,.30);gl=vec3(1.,.86,.62)*innen;glut=1.;glanz=.6;}
#ifdef MOD
if(art==22.){gl=vec3(1.,.95,.80)*max(scheinw,.25);glut=1.;b=vec3(.95);}else if(art==23.){gl=vec3(1.,.10,.06)*max(scheinw*.8,.10)*(1.+K.x);glut=1.;b=vec3(.62,.08,.08);}else if(art==25.){float q=step(.5,fract(t*2.4+K.x*.5));gl=vec3(.12,.34,1.)*blau*q*1.6;b=vec3(.12,.24,.72);glut=1.;}else if(art==26.){float q=step(.5,fract(t*1.5+K.x*.5));gl=vec3(1.,.56,.08)*blau*q*1.4;b=vec3(.92,.52,.10);glut=1.;}else if(art==20.)glanz=.25;
#endif
#endif
float s1=1.,hv=1.;
#ifndef FERN
if(hims>0.){/* stehendes Bild: je Durchgang ein Stück Himmel; gemittelt ergibt das echtes weiches Himmelslicht */vec4 q0=LH*vec4(P+n*.06,1.);vec3 q=q0.xyz*.5+.5;float si=1.;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.){si=texture(tH,vec3(q.xy,q.z-.0007));si=mix(si,1.,smoothstep(.42,.5,max(abs(q.x-.5),abs(q.y-.5))));}hv=dot(n,hr)>.02?si:.60;hv=mix(1.,.12+.98*hv,hims);}
if(schatten>0.){vec3 q=S.xyz/S.w*.5+.5;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.){float e=1./float(textureSize(tS,0).x),z=q.z-.0009;s1=(texture(tS,vec3(q.xy,z))*2.+texture(tS,vec3(q.xy+vec2(1.3,.5)*e,z))+texture(tS,vec3(q.xy+vec2(-.5,1.3)*e,z))+texture(tS,vec3(q.xy+vec2(-1.3,-.5)*e,z))+texture(tS,vec3(q.xy+vec2(.5,-1.3)*e,z)))/6.;float ra=smoothstep(.42,.5,max(abs(q.x-.5),abs(q.y-.5)));s1=mix(s1,1.,ra);}}
#ifdef BODEN
if(ziel.w>.02&&schatten>0.){vec3 zv=ziel.xyz-aug,zq=P-aug;float zd=length(zv),zt=dot(zq,zv)/zd;s1=mix(s1,1.,(1.-smoothstep(.10,.24,length(zq-zv/zd*zt)/max(zt,1.)))*ziel.w*.55);}
#endif
#endif
float lam1=max(0.,dot(n,sonL)),cs=wol.x>.02&&wol.w>.5?decke(P.xy+sonne.xy/max(.12,sonne.z)*max(0.,wol.y+wol.z*.3-P.z)+zug,wol.x):0.;float l=mix(.42+.30*n.z,mix(.13+.10*n.z,.20+lam1*1.02,s1*(1.-cs*.72)),schatten);
vec3 v=normalize(aug-P);float oben=smoothstep(.30,.75,n.z);
#ifdef BODEN
float hs=smoothstep(sgr-160.,sgr+330.,P.z+r*r*6.83e-8+(texture(tN,P.xy/2600.).r-.5)*900.-(1.-n.z)*420.)*.94;float sn=max(schnee*oben*(1.-str*.42),hs*smoothstep(.15,.5,n.z))*(1.-fr*.95)*(1.-was);
#else
float sn=schnee*oben*(art==21.||art==22.||art==23.||art==25.||modell>.5?0.18:1.);if(art==30.)sn=schnee*smoothstep(.12,.55,n.z)*.85;
#endif
if(sn>0.)b=mix(b,vec3(.93,.95,1.),sn*(.80+.20*step(.35,sn)));
if(nass>0.&&str>.05)b*=1.-.38*nass*str*(1.-sn);
vec3 T=mix(mix(p10,p3,.30),b*licht*mix(.56,1.20,clamp(l,0.,1.2)),.86);vec3 X=mix(mix(p10,p3,.40),b*vec3(.62,.64,.90)*(.72+.42*n.z),.30);vec3 c=mix(T,X,nacht);c*=1.-.34*dunkel*(1.-nacht);
if(stil==1.){float sl=schatten>.01?clamp(s1*(1.-cs*.72),0.,1.)*schatten:0.;float dl=max(0.,dot(n,sonL));
#ifdef INST
dl=mix(dl,.55+.45*dl,.5);
#endif
vec3 hem=mix(vec3(.40,.40,.33),mix(himmel,vec3(.86,.90,1.),.55),.5+.5*n.z);vec3 so=b*licht*(sl*dl*1.42+(1.-schatten)*(.40+.34*n.z)*hv)*mix(vec3(1.),vec3(1.06,1.,.90),sl)+b*hem*hv*mix(.70,.74,1.-schatten);
so*=1.02*mix(1.,.80,smoothstep(.55,1.,sonL.z)*schatten);so=(so*(2.35*so+.06))/(so*(2.12*so+.55)+.155);so=mix(vec3(dot(so,vec3(.3,.55,.15))),so,1.12);c=mix(so,c,nacht*.85);c*=1.-.18*dunkel*(1.-nacht);
float fr3=pow(1.-max(0.,dot(n,v)),4.);vec3 r3=reflect(-v,n);
if(art==21.){
#ifdef MOD
c=mix(vec3(.035,.045,.055)+gl*.0,umw(normalize(r3+vec3(0.,0.,-.12)))*mix(1.,.35,nacht),.26+.66*fr3);
#else
c=mix(c*.35,umw(r3)*mix(1.,.35,nacht),.30+.60*fr3);
#endif
c+=vec3(1.,.95,.86)*pow(max(0.,dot(r3,sonne)),220.)*sl*1.6;}
#ifdef MOD
else if(art==20.||art<.5){float gl3=art==20.?1.:.22;c=mix(c,umw(r3)*mix(1.,.3,nacht),(.07+.55*fr3)*gl3);c+=vec3(1.,.95,.86)*(pow(max(0.,dot(r3,sonne)),160.)*1.3+pow(max(0.,dot(r3,sonne)),18.)*.12)*sl*gl3;}
#endif
}
#ifdef BODEN
if(was>.01){vec2 w=P.xy;float q=sin(w.x*.55+w.y*.23+t*1.1)+sin(w.x*-.31+w.y*.62-t*.9)+sin(w.x*.12-w.y*.17+t*.5);vec3 nn=normalize(vec3(q*.020,cos(q*1.7+w.x*.2)*.020,1.));float fz=pow(1.-max(0.,dot(nn,v)),3.);vec3 tief=mix(vec3(.07,.27,.36),p10,.35+.4*nacht);vec3 wc=mix(tief,mix(p3,himmel,.45),.22+.62*fz);wc+=vec3(1.,.93,.78)*pow(max(0.,dot(reflect(-v,nn),sonne)),90.)*.9*schatten*s1;c=mix(c,wc,was);}
if(nass>0.&&str>.05){float fz=pow(1.-max(0.,v.z),2.);c=mix(c,mix(p3,himmel,.4),(.10+.55*fz)*nass*str*(1.-sn));}
c+=warm*lam*nacht*la*(b*1.1+.14)*1.10;
#else
if(glanz>0.){float g=pow(max(0.,dot(reflect(-v,n),sonne)),40.)*schatten*s1;c+=vec3(1.,.95,.85)*g*glanz;}
c+=warm*nacht*an*.10*(1.-smoothstep(0.,7.,P.z-0.))*0.;
#endif
if(glut>0.)c=mix(c,gl*1.02,clamp(max(gl.r,max(gl.g,gl.b))*max(nacht,.10+.75*dunkel+step(.5,modell)*.75),0.,1.));
c=mix(c,vec3(.86,.90,1.),blitz*.30*(.5+.5*n.z));
float d=distance(aug,P);float hz=nebT>0.?mix(1.-exp(-d/330.),1.-exp(-d/60000.),smoothstep(nebT-120.,nebT+160.,P.z)):1.-exp(-d/V);c=mix(c,dunst(P-aug),hz*(stil>1.5?.8:1.));aus=vec4(c,1.);
#ifdef GLAS
aus=vec4(c*deck,deck);
#endif
#ifdef BODEN
if(wol.w>.5&&P.z>wol.y-80.&&wol.x>.05){float g=smoothstep(wol.y-60.,wol.y+140.,P.z);float u=g*smoothstep(.25,.8,decke(P.xy+zug,wol.x))*(1.-smoothstep(wol.y+wol.z*.8,wol.y+wol.z*1.15,P.z));/* über einer geschlossenen Decke ist von unten nichts mehr zu sehen */g=max(u,g*smoothstep(.72,.95,wol.x));aus*=1.-g;}
#endif
if(saum>0.)aus*=smoothstep(0.,1.,gl_FragCoord.y/saum);}`;
const VSS=`#version 300 es
precision highp float;layout(location=0)in vec3 p;
#ifdef INST
layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;
#endif
uniform mat4 LP;void main(){vec3 q=p;
#ifdef INST
float s=sin(i1.x),o=cos(i1.x);q*=i0.w;q.xy=vec2(q.x*o-q.y*s,q.x*s+q.y*o);q+=i0.xyz;
#endif
gl_Position=LP*vec4(q,1.);}`,FSS=`#version 300 es
precision lowp float;void main(){}`;
const VSN=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
/* Nachbearbeitung: gang 1 = Verdeckung (halbe Auflösung), 2 = glätten, 0 = fertiges Bild mit Nachschärfen. gi = gezeichnete Größe, ga = Größe der Fläche */
const FSN=`#version 300 es
precision highp float;precision highp sampler2D;out vec4 aus;uniform sampler2D f,z,ao;uniform vec2 gi,ga,gz;uniform float gang,nacht,aos,dreh;uniform vec4 pr;uniform vec2 nf;uniform float da,sfr,roh;
#ifdef HIMMEL
${GLHI}
#else
vec4 dahinter(vec4 c,vec2 u){return c;}
#endif

float wt(ivec2 p){float d=texelFetch(z,clamp(p,ivec2(0),ivec2(gi)-1),0).r*2.-1.;return 2.*nf.x*nf.y/((nf.y+nf.x)-d*(nf.y-nf.x));}
vec3 po(ivec2 p){float q=wt(p);vec2 n=(vec2(p)+.5)/gi*2.-1.;return vec3((n.x+pr.z)*q/pr.x,(n.y+pr.w)*q/pr.y,-q);}
vec2 pk(float d){float x=clamp(log2(d+1.)/12.,0.,1.)*255.;return vec2(floor(x)/255.,fract(x));}
float up(vec2 v){return exp2((floor(v.x*255.+.5)+v.y)/255.*12.)-1.;}
void main(){
if(gang==3.){vec4 c=dahinter(texelFetch(f,ivec2(gl_FragCoord.xy),0),gl_FragCoord.xy/gz);float r=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));c.rgb=max(c.rgb+(r-.5)/255.*step(.004,c.a),0.);aus=c;return;}
if(gang==1.){ivec2 ip=ivec2(gl_FragCoord.xy),c=ip*2;float d=wt(c),o=0.;if(d<1600.){vec3 p=po(c),a=po(c+ivec2(1,0))-p,b=p-po(c-ivec2(1,0)),g=po(c+ivec2(0,1))-p,h=p-po(c-ivec2(0,1));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(g.z)<abs(h.z)?g:h));float ro=2.6;ip&=3;float ph=float((ip.x*5+ip.y*3+ip.x*ip.y*7)&15)/16.*6.28+dreh;vec2 rp=min(ro*pr.xy*.5/d*gi,gi*.12);
 for(int i=0;i<9;i++){float r=(float(i)+.5)/9.,k=float(i)*2.4+ph;vec3 q=po(c+ivec2(vec2(cos(k),sin(k))*r*rp))-p;float l=dot(q,q),dn=dot(n,q);o+=smoothstep(.14,.62,dn/sqrt(l+.01))*step(.07+d*.0016,dn)*smoothstep(ro*ro*3.,ro*ro*.8,l);}o/=9.;}
 aus=vec4(clamp(1.-o*1.75,0.,1.),pk(d),1.);return;}
if(gang==2.){ivec2 c=ivec2(gl_FragCoord.xy);vec3 m=texelFetch(ao,c,0).rgb;float d=up(m.gb),o=0.,g=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec3 q=texelFetch(ao,clamp(c+ivec2(x,y),ivec2(0),ivec2(gi*.5)-1),0).rgb;float ge=1./(1.+abs(up(q.gb)-d)*6./(.3+d*.012));o+=q.r*ge;g+=ge;}aus=vec4(o/g,m.gb,1.);return;}
vec2 u=gl_FragCoord.xy/gz,uv=u*gi/ga,e=1./ga,mx=(gi-.5)/ga;vec4 c=texture(f,min(uv,mx));
vec3 l=texture(f,min(uv-vec2(e.x,0.),mx)).rgb,r=texture(f,min(uv+vec2(e.x,0.),mx)).rgb,b=texture(f,min(uv-vec2(0.,e.y),mx)).rgb,t=texture(f,min(uv+vec2(0.,e.y),mx)).rgb;
float d=wt(ivec2(u*gi));if(d<1600.){vec2 q=u*gi*.5-.5;ivec2 i=ivec2(floor(q));vec2 w=q-vec2(i);float o=0.,g=0.;for(int k=0;k<4;k++){ivec2 v=ivec2(k&1,k>>1);vec3 m=texelFetch(ao,clamp(i+v,ivec2(0),ivec2(gi*.5)-1),0).rgb;float ge=(v.x==1?w.x:1.-w.x)*(v.y==1?w.y:1.-w.y)/(.02+abs(up(m.gb)-d)/(.4+d*.015))+1e-5;o+=m.r*ge;g+=ge;}o=mix(1.,o/g,aos);c.rgb*=mix(mix(vec3(.38,.40,.47),vec3(.5),nacht),vec3(1.),mix(o,1.,smoothstep(400.,1500.,d)));}
vec3 mi=min(min(l,r),min(b,t)),ma=max(max(l,r),max(b,t));/* Lichter am Himmel (Feuerwerk) sind heller als ihre Deckkraft: das bleibt */vec3 s0=c.rgb,s=c.rgb+(c.rgb-(l+r+b+t)*.25)*.42*c.a;c.rgb=clamp(s,min(mi,c.rgb)*.94,max(ma,c.rgb)*1.05+.004);c.rgb=min(c.rgb,max(s0,vec3(c.a)));aus=roh>.5?c:dahinter(c,u);}`;
/* ---------- Leichte Fassung für langsame Geräte ----------
   Licht, Schnee und Nebel werden je Ecke statt je Bildpunkt gerechnet, ohne Schattenwurf; dazu einfachere Bäume und nur, was im Blickfeld liegt */
const VSL=`#version 300 es
precision highp float;layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 uv;layout(location=3)in vec4 c;layout(location=4)in vec4 k;
#ifdef INST
layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;
#endif
uniform mat4 VP;uniform mat4 M;uniform vec3 lack,aug,sonL,p3,p10,licht,dst,himmel;uniform float V,nacht,schnee,schatten,nebT,dunkel,blitz,sgr,nahD,wolk,modell,blau,scheinw,innen,t;
#ifdef BODEN
out vec2 X;out vec3 Mu;out vec4 Ad;out vec2 sf;
#elif defined(HAUS)
out vec2 U;flat out vec4 K;flat out float art;out vec3 C,Mu,P;out vec4 Ad;out float sn;
#else
out vec3 F;
#endif
void main(){vec3 q=p,m=n,b=c.rgb;float ar=floor(c.a*255.+.5);
#ifdef INST
float s=sin(i1.x),o=cos(i1.x);q*=i0.w;q.xy=vec2(q.x*o-q.y*s,q.x*s+q.y*o);m.xy=vec2(m.x*o-m.y*s,m.x*s+m.y*o);q+=i0.xyz;b*=i1.yzw;
#endif
#ifdef MOD
q=(M*vec4(p,1.)).xyz;m=mat3(M)*n;if(ar==20.)b=lack;
#endif
gl_Position=VP*vec4(q,1.);
#ifdef INST
/* Bäume direkt vor der Kamera weglassen */
if(distance(aug,i0.xyz)<nahD*.95)gl_Position=vec4(0.,0.,-2.,1.);
#endif
vec3 N=normalize(m);float l=mix(.42+.30*N.z,(.20+max(0.,dot(N,sonL))*1.02)*(1.-.30*wolk),schatten),du=1.-.34*dunkel*(1.-nacht),bl=blitz*.30*(.5+.5*N.z),d=distance(aug,q);
vec3 mu=mix(.86*licht*mix(.56,1.20,clamp(l,0.,1.2)),.30*vec3(.62,.64,.90)*(.72+.42*N.z),nacht)*du,ad=mix(.14*mix(p10,p3,.30),.70*mix(p10,p3,.40),nacht)*du;
float hz=nebT>0.?mix(1.-exp(-d/330.),1.-exp(-d/60000.),smoothstep(nebT-120.,nebT+160.,q.z)):1.-exp(-d/V),kl=1.-hz,oben=smoothstep(.30,.75,N.z);
#ifdef BODEN
X=q.xy;Mu=mu*(1.-bl)*kl;Ad=vec4((ad*(1.-bl)+vec3(.86,.90,1.)*bl)*kl+dst*hz,kl);
sf=vec2(smoothstep(sgr-160.,sgr+330.,q.z-(1.-N.z)*420.)*.94*smoothstep(.15,.5,N.z),normalize(aug-q).z);
#elif defined(HAUS)
U=uv;K=floor(k*255.+.5);art=ar;C=b;P=q;sn=ar==21.?schnee*oben*.18:schnee*oben;Mu=mu*(1.-bl)*kl;Ad=vec4((ad*(1.-bl)+vec3(.86,.90,1.)*bl)*kl+dst*hz,kl);
#else
float sn=schnee*oben*(modell>.5?.18:1.);if(ar==30.)sn=schnee*smoothstep(.12,.55,N.z)*.85;
#ifdef FERN
float r=length(q.xy);b*=1.06;sn=max(sn,smoothstep(sgr-160.,sgr+330.,q.z+r*r*6.83e-8-(1.-N.z)*420.)*.94*smoothstep(.15,.5,N.z));
#endif
vec3 gl=vec3(0.);float gt=0.;
#ifdef MOD
if(ar==21.){b=mix(vec3(.13,.17,.24),himmel,.30);gl=vec3(1.,.86,.62)*innen;gt=1.;}else if(ar==22.){gl=vec3(1.,.95,.80)*max(scheinw,.25);gt=1.;b=vec3(.95);}else if(ar==23.){gl=vec3(1.,.10,.06)*max(scheinw*.8,.10)*(1.+floor(k.x*255.+.5));gt=1.;b=vec3(.62,.08,.08);}else if(ar==25.){gl=vec3(.12,.34,1.)*blau*step(.5,fract(t*2.4+floor(k.x*255.+.5)*.5))*1.6;b=vec3(.12,.24,.72);gt=1.;}else if(ar==26.){gl=vec3(1.,.56,.08)*blau*step(.5,fract(t*1.5+floor(k.x*255.+.5)*.5))*1.4;b=vec3(.92,.52,.10);gt=1.;}
#endif
b=mix(b,vec3(.93,.95,1.),sn*(.80+.20*step(.35,sn)));vec3 f=b*mu+ad;if(gt>0.)f=mix(f,gl*1.02,clamp(max(gl.r,max(gl.g,gl.b))*max(nacht,.85+.75*dunkel),0.,1.));F=mix(mix(f,vec3(.86,.90,1.),bl),dst,hz);
#endif
}`;
const FSL=`#version 300 es
precision highp float;out vec4 aus;uniform float saum;
#ifdef BODEN
in vec2 X;in vec3 Mu;in vec4 Ad;in vec2 sf;uniform sampler2D tB,tM,tB2,tM2,tF;uniform vec3 p3,p10,dst,himmel,warm;uniform float nacht,schnee,nass,t,la;
void main(){if(dot(X,X)>1020100.)discard;vec2 a=(X+${W3S}.)/${2*W3S}.,a2=(X+${W3G}.)/${2*W3G}.,q=abs(X)/${W3S}.;a.y=1.-a.y;a2.y=1.-a2.y;float f=1.-smoothstep(.90,.985,max(q.x,q.y));vec3 b=mix(texture(tB2,a2).rgb,texture(tB,a).rgb,f),m=mix(texture(tM2,a2).rgb,texture(tM,a).rgb,f);
float fr=0.;if(schnee>.2)fr=texture(tF,a).r*f;float s=max(schnee*(1.-m.r*.42),sf.x)*(1.-fr*.95)*(1.-m.b);b=mix(b,vec3(.93,.95,1.),s*(.80+.20*step(.35,s)));if(nass>0.)b*=1.-.38*nass*m.r*(1.-s);
vec3 c=b*Mu+Ad.rgb,gr=dst*(1.-Ad.a);float v=1.-max(0.,sf.y);
if(m.b>.01){float w=sin(X.x*.55+X.y*.23+t*1.1)+sin(X.x*-.31+X.y*.62-t*.9),fz=clamp(v*v*v+w*.025,0.,1.);c=mix(c,mix(mix(vec3(.07,.27,.36),p10,.35+.4*nacht),mix(p3,himmel,.45),.22+.62*fz)*Ad.a+gr,m.b);}
if(nass>0.)c=mix(c,mix(p3,himmel,.4)*Ad.a+gr,(.10+.55*v*v)*nass*m.r*(1.-s));
c+=warm*m.g*nacht*la*(b*1.1+.14)*1.10*Ad.a;aus=vec4(c,1.);
#elif defined(HAUS)
in vec2 U;flat in vec4 K;flat in float art;in vec3 C,Mu,P;in vec4 Ad;in float sn;uniform vec3 aug,himmel;uniform vec4 ziel;uniform float an,nacht,dunkel,nahD;
float h1(vec3 q){return fract(sin(dot(q,vec3(12.9898,78.233,37.719)))*43758.5453);}
void main(){vec2 fc=floor(gl_FragCoord.xy);float mu=fract((fc.x+fc.y*2.)*.25)+.125,na=distance(aug,P)/nahD;if(na<1.&&smoothstep(.50,1.,na)<mu)discard;
if(ziel.w>.02){vec3 zv=ziel.xyz-aug,zq=P-aug;float zd=length(zv),zt=dot(zq,zv)/zd;if(zt/zd<.94&&(1.-smoothstep(.13,.23,length(zq-zv/zd*zt)/max(zt,1.)))*ziel.w>mu)discard;}
vec3 b=C,gl=vec3(0.);
if(art>=1.&&art<=4.){float s=K.z,cw=K.w*.1;vec2 q=fract(U),z=floor(U),fw=fwidth(U)+1e-5;float ww=art==1.?1.15:art==2.?1.55:art==3.?cw*.80:cw*.62,hw=min(.42,.5*ww/cw),hh=art==1.?.23:art==2.?.25:art==3.?.38:.12;vec2 d=abs(q-vec2(.5,art==4.?.74:.55))-vec2(hw,hh);float m=clamp(.5-d.x/fw.x,0.,1.)*clamp(.5-d.y/fw.y,0.,1.),l=clamp(max(fw.x,fw.y)*1.7-.35,0.,1.),ok=step(0.,U.y)*step(U.y,s);if(art==4.)ok*=step(s-1.,U.y);m=mix(m,4.*hw*hh,l)*ok;
b=mix(b,mix(vec3(.20,.25,.35),himmel,art==3.?.50:.26),m*(art==3.?.92:.86));float an1=art==3.?.40:art==4.?.16:art==2.?.44:.50,e=h1(vec3(z,K.y+K.x*7.)),lit=mix(step(e,an1*an),an1*an,l);gl=(fract(e*31.)>.86?vec3(.86,.92,1.):vec3(1.,.80,.47))*m*lit*(.62+.38*fract(e*97.));}
else if(art==12.)b=mix(vec3(.10,.16,.32),himmel,.18);
b=mix(b,vec3(.93,.95,1.),sn*(.80+.20*step(.35,sn)));vec3 c=b*Mu+Ad.rgb;float g=max(gl.r,max(gl.g,gl.b));if(g>0.)c=mix(c,gl*1.02*Ad.a+Ad.rgb*(1.-Ad.a),clamp(g*max(nacht,.10+.75*dunkel),0.,1.));aus=vec4(c,1.);
#else
in vec3 F;
void main(){aus=vec4(F,1.);
#endif
if(saum>0.)aus*=smoothstep(0.,1.,gl_FragCoord.y/saum);}`;
/* Lichtscheine, Rauch, Wasser: Quadrate zum Betrachter; Art 0 leuchtet, 1 Rauch, 2 dunkler Fleck am Boden, 3 Lichtkegel am Boden */
const VSP=`#version 300 es
precision highp float;layout(location=0)in vec2 e;layout(location=1)in vec4 a;layout(location=2)in vec4 b;layout(location=3)in vec4 f;uniform mat4 VP;uniform vec3 re,ho;out vec2 q;out vec4 F;flat out float ar;void main(){q=e;F=f;ar=b.w;vec3 p=a.xyz;if(b.w<1.5)p+=(re*e.x+ho*e.y)*a.w;else{float s=sin(b.x),o=cos(b.x);vec2 r=e*vec2(a.w,b.y);p.xy+=vec2(r.x*o-r.y*s,r.x*s+r.y*o);p.z+=b.z*e.x*a.w;}gl_Position=VP*vec4(p,1.);}`,FSP=`#version 300 es
precision highp float;in vec2 q;in vec4 F;flat in float ar;uniform float saum;out vec4 aus;void main(){float r=length(q),a;if(ar<.5)a=exp(-r*r*5.)-.0067;else if(ar<1.5)a=smoothstep(1.,.25,r);else if(ar<2.5)a=smoothstep(1.,.45,max(abs(q.x),abs(q.y)))*.9;else{float x=q.x*.5+.5;a=smoothstep(0.,.12,x)*pow(1.-x,1.3)*smoothstep(1.,.2,abs(q.y)/(.25+.75*x))*1.2;}a=clamp(a*F.a,0.,1.);if(saum>0.)a*=smoothstep(0.,1.,gl_FragCoord.y/saum);aus=vec4(F.rgb*a,ar<.5||ar>2.5?0.:a);}`;
const mal4=(a,b)=>{const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s}return o};
/* Zufall je Zelle */
const z3=(a,b,s=0)=>{let h=Math.imul(Math.round(a*10)|0,374761393)^Math.imul(Math.round(b*10)|0,668265263)^Math.imul(s+11,1442695041);h=Math.imul(h^(h>>>13),1274126177);h^=h>>>16;return(h>>>0)/4294967296};
/* Vieleck in Dreiecke (Ohren abschneiden), P: [[x,y],…] gegen den Uhrzeigersinn */
const ohren=P=>{const I=P.map((_,i)=>i),T=[],kr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);let w=0;while(I.length>3&&w++<400){let gut=false;for(let i=0;i<I.length;i++){const a=P[I[(i+I.length-1)%I.length]],b=P[I[i]],c=P[I[(i+1)%I.length]];if(kr(a,b,c)<=1e-6)continue;let frei=true;for(const j of I){const p=P[j];if(p===a||p===b||p===c)continue;if(kr(a,b,p)>=0&&kr(b,c,p)>=0&&kr(c,a,p)>=0){frei=false;break}}if(!frei)continue;T.push([a,b,c]);I.splice(i,1);gut=true;break}if(!gut)break}if(I.length>=3)for(let i=1;i+1<I.length;i++)T.push([P[I[0]],P[I[i]],P[I[i+1]]]);return T};
const inP=(P,x,y)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
/* Umriss (in der Achse des Hauses) in höchstens vier Rechtecke teilen, das größte zuerst: daraus werden Haupthaus und Anbauten mit eigenem Dach */
const rechtecke=(P,A)=>{const eins=v=>{v=v.slice().sort((a,b)=>a-b);const o=[];for(const x of v)if(!o.length||x-o[o.length-1]>.9)o.push(x);return o},X=eins(P.map(p=>p[0])),Y=eins(P.map(p=>p[1])),nx=X.length-1,ny=Y.length-1;if(nx<1||ny<1||nx*ny>220)return null;const B=[];for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)B.push(inP(P,(X[i]+X[i+1])/2,(Y[j]+Y[j+1])/2)?1:0);const R=[];let s=0;for(let q=0;q<4;q++){let b=null;for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){if(B[j*nx+i]!==1)continue;let br=nx;for(let l=j;l<ny;l++){let k=i;while(k<br&&B[l*nx+k]===1)k++;br=k;if(br<=i)break;const w=X[br]-X[i],h=Y[l+1]-Y[j],a=w*h*(Math.min(w,h)<2.2?.3:1);if(!b||a>b[4])b=[X[i],X[br],Y[j],Y[l+1],a,i,br,j,l]}}if(!b||(b[1]-b[0])*(b[3]-b[2])<(q?9:4)||Math.min(b[1]-b[0],b[3]-b[2])<1.6)break;for(let l=b[7];l<=b[8];l++)for(let k=b[5];k<b[6];k++)B[l*nx+k]=2;s+=(b[1]-b[0])*(b[3]-b[2]);R.push(b.slice(0,4))}return R.length&&s>A*.80&&s<A*1.25?R:null};
const GL3=[52,66,88];/* dunkles Glas */
/* Blickfeld der leichten Fassung: was näher als SEKNAH Meter am Ort liegt, wird immer gezeichnet, alles andere nach Zwölfteln des Kreises */
const SEKNAH=170,sektor=(x,y)=>Math.floor(((Math.atan2(x,y)/6.283185+1)%1)*12)%12;
class Welt3{
 constructor(D,klima,leicht){this.D=D;this.leicht=!!leicht;this.kl=klima;this.sai=klima.sai;this.w=klima.sai<0?Math.min(1,-klima.sai*1.4):0;this.lampen=[];this.rauch=[];this.rot=[];this.hoehen();this.tunnel()}
 /* in Schritten bauen (Generator): dazwischen kann die App auf Berührungen reagieren */
 *bauen(){yield*this.male();yield;yield*this.haeuser();yield;this.baeume();yield;yield*this.gelaende()}
 hoehen(){const D=this.D,n=D.NG,d=D.DG,g=D.hg,m=(n-1)/2,R=D.ringe,S=D.NS,f=D.fh;this.H=(x,y)=>{const r=Math.hypot(x,y);if(r<W3G-40&&Math.abs(x)<m*d-1&&Math.abs(y)<m*d-1){const a=x/d+m,b=y/d+m,i=a|0,j=b|0,u=a-i,v=b-j,o=j*n+i;return((g[o]*(1-u)+g[o+1]*u)*(1-v)+(g[o+n]*(1-u)+g[o+n+1]*u)*v)/10}let k=0;while(k<R.length-2&&r>R[k+1])k++;const t=Math.max(0,Math.min(1,(r-R[k])/(R[k+1]-R[k]))),w=((Math.atan2(x,y)/6.283185+1)%1)*S,i=w|0,u=w-i,j=(i+1)%S;return(f[k*S+i]*(1-u)+f[k*S+j]*u)*(1-t)+(f[(k+1)*S+i]*(1-u)+f[(k+1)*S+j]*u)*t}}
 /* Tunnelmünder: Ende eines Tunnels, das an eine oberirdische Straße anschließt. x, y, Richtung in den Tunnel, halbe Breite, Länge der Rampe */
 tunnel(){const D=this.D,K=new Map(),key=(x,y)=>Math.round(x/8)+"/"+Math.round(y/8),A=new Map();this.portale=[];if(!D.TU||!D.TU.length)return;for(const s of D.S)if(s[0]<=4)for(let i=0;i<s[5].length;i+=2){const k=key(s[5][i],s[5][i+1]),e=i===0||i===s[5].length-2;K.set(k,(K.get(k)||0)+1);if(e)(A.get(k)||A.set(k,[]).get(k)).push([s,i===0])}
  /* Ende einer Linie: Richtung über die ersten 14 m, und ob das Stück gerade ist und keine Kreuzung hat */
  const stueck=(p,vor)=>{const n=p.length,o=vor?0:n-2,x=p[o]/10,y=p[o+1]/10;let r=0,a=x,b=y,frei=1;const Z=[];for(let i=vor?2:n-4;i>=0&&i<n&&r<14;i+=vor?2:-2){const u=p[i]/10,v=p[i+1]/10,l=Math.hypot(u-a,v-b);if(r+l>14){const f=(14-r)/l;a+=(u-a)*f;b+=(v-b)*f;r=14;break}r+=l;a=u;b=v;Z.push([u,v]);if(r<13.5&&(K.get(key(p[i],p[i+1]))||0)>1)frei=0}const w=Math.atan2(b-y,a-x);for(const z of Z)if(Math.abs(-(z[0]-x)*Math.sin(w)+(z[1]-y)*Math.cos(w))>1.1)frei=0;return{x,y,w,r,frei}};
  for(const s of D.TU){const p=s[5],n=p.length;for(const vor of[true,false]){const o=vor?0:n-2,k=key(p[o],p[o+1]);if(Math.hypot(p[o],p[o+1])>9500||!K.has(k))continue;const t=stueck(p,vor),V=(A.get(k)||[]).filter(q=>q[0][0]===s[0]||Math.abs(q[0][1]-s[1])<30);let w=t.w,aus=0;if(K.get(k)===1&&V.length===1){const u=stueck(V[0][0][5],V[0][1]);if(u.r>13.9&&u.frei&&Math.cos(u.w-t.w)<-.7){aus=1;w=u.w+3.141593}}if(!aus&&t.r<5)continue;
   const b=s[1]/20+.7,q=this.portale.find(q=>q.aus===aus&&Math.hypot(q.x-t.x,q.y-t.y)<9&&Math.cos(q.w-w)>.9);if(q){const d=(t.x-q.x)*-Math.sin(q.w)+(t.y-q.y)*Math.cos(q.w);q.li=Math.max(q.li,d+b);q.re=Math.max(q.re,-d+b);q.O.push([t.x,t.y]);continue}this.portale.push({x:t.x,y:t.y,w,li:b,re:b,l:14,aus,O:[[t.x,t.y]]})}}
  /* a0: Anfang der Rampe entlang der Richtung */for(const p of this.portale)p.a0=p.aus?-p.l:0}
 farbe(k,h=0){const w=this.w,A=k===2?ACKER[h%7]:k===16?[[112,160,86],[108,136,86]]:BODEN[k]||BODEN[0];let c=mix(A[0],A[1],w);if(this.kl.trok&&k!==4&&k!==9&&k!==10)c=mix(c,k===1?[128,122,76]:[214,184,134],this.kl.trok*(k===1?.5:.80));return c}
 /* Karte von oben malen: Farbe, dazu Maske (Rot Straße, Grün Laternenlicht, Blau Wasser) in zwei Auflösungen */
 *male(){const D=this.D,mk=n=>{const c=document.createElement("canvas");c.width=c.height=n;return c},T=this;this.dicht=0;let fl=0;for(const h of D.H)if(Math.hypot(h[5],h[6])<3000)fl+=h[8]*h[9]/100;this.dicht=fl/(Math.PI*9e4);
  const eine=(S,n,fein)=>{const cv=mk(n),c=cv.getContext("2d"),k=n/(2*S),X=x=>(x+S)*k,Y=y=>(S-y)*k,weg=(p,q=1)=>{c.beginPath();for(let i=0;i<p.length;i+=2)i?c.lineTo(X(p[i]/q),Y(p[i+1]/q)):c.moveTo(X(p[i]/q),Y(p[i+1]/q))};
   c.fillStyle=css(T.farbe(T.dicht>.12?8:0));c.fillRect(0,0,n,n);
   for(const f of D.F){const q=f[1],h=Math.floor(z3(q[0],q[1])*97);c.beginPath();for(let r=1;r<f.length;r++){const p=f[r];for(let i=0;i<p.length;i+=2)i?c.lineTo(X(p[i]),Y(p[i+1])):c.moveTo(X(p[i]),Y(p[i+1]));c.closePath()}let F=T.farbe(f[0],h);if(f[0]===3)F=mix(F,[150,168,88],(h%5)/14);c.fillStyle=css(F);c.fill("evenodd");
    if((f[0]===2||f[0]===15||f[0]===16)&&q.length>5){let b=0,w=0;for(let i=0;i+3<q.length;i+=2){const l=Math.hypot(q[i+2]-q[i],q[i+3]-q[i+1]);if(l>b){b=l;w=Math.atan2(q[i+3]-q[i+1],q[i+2]-q[i])}}let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(let i=0;i<q.length;i+=2){x0=Math.min(x0,q[i]);x1=Math.max(x1,q[i]);y0=Math.min(y0,q[i+1]);y1=Math.max(y1,q[i+1])}if(x1>-S&&x0<S&&y1>-S&&y0<S){c.save();c.clip("evenodd");c.translate(X((x0+x1)/2),Y((y0+y1)/2));c.rotate(-w);const l=Math.hypot(x1-x0,y1-y0)*k*.6,s=(f[0]===16?5:f[0]===15?4:7)*k;c.strokeStyle=f[0]===16?"rgba(255,255,255,.10)":"rgba(60,44,20,.13)";c.lineWidth=s*.42;c.beginPath();for(let y=-l;y<l;y+=s){c.moveTo(-l,y);c.lineTo(l,y)}c.stroke();c.restore()}}}
   /* leichte Flecken, damit Wiesen nicht wie Plastik aussehen */
   const no=T.nop||(T.nop=(()=>{const q=mk(256),g=q.getContext("2d"),im=g.createImageData(256,256);for(let i=0;i<65536;i++){const v=NOI[i];im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=v>.5?255:0;im.data[i*4+3]=Math.abs(v-.5)*250}g.putImageData(im,0,0);return q})());c.save();c.globalAlpha=.30;c.fillStyle=c.createPattern(no,"repeat");c.scale(fein?2.2:1,fein?2.2:1);c.fillRect(0,0,n,n);c.restore();
   for(const w of D.W){c.beginPath();for(let r=1;r<w.length;r++){const p=w[r];for(let i=0;i<p.length;i+=2)i?c.lineTo(X(p[i]),Y(p[i+1])):c.moveTo(X(p[i]),Y(p[i+1]));c.closePath()}c.fillStyle=w[0]?"rgb(96,190,214)":css(mix([92,136,158],[84,120,142],T.w));c.fill("evenodd");if(!w[0]&&fein){c.strokeStyle="rgba(190,178,140,.45)";c.lineWidth=1.6*k;c.stroke()}}
   /* Höfe und Vorplätze neben den Häusern */
   if(fein)for(const h of D.H){if(!h[10])continue;const x=h[5]/10,y=h[6]/10;if(Math.abs(x)>S+20||Math.abs(y)>S+20)continue;const a=h[0],w=h[8]/10,d=h[9]/10,q=h[2]/100;if(a>2&&a!==10||T.dicht>.32)continue;c.save();c.translate(X(x),Y(y));c.rotate(-h[7]/1000);const s=q<.5?1:-1;c.fillStyle=a===2?"rgba(158,154,146,.85)":q%.2<.12?"rgba(190,176,152,.80)":"rgba(168,164,156,.7)";c.fillRect(-w*.32*k,s>0?d*.42*k:-(d*.42+4.5)*k,w*(.38+q*.3)*k,4.5*k);c.restore()}
   c.lineCap="round";c.lineJoin="round";const ST=D.S.slice().sort((a,b)=>b[0]-a[0]),stadt=T.dicht>.10;const zieh=(s,b,f,dash)=>{weg(s[5],10);c.lineWidth=Math.max(b*k,.7);c.strokeStyle=f;c.setLineDash(dash||[]);c.stroke()};
   for(const s of ST)if(s[0]>=5&&s[0]<7)zieh(s,s[1]/10,s[0]===5?"rgba(172,150,116,.85)":"rgba(196,182,152,.9)");
   for(const s of ST)if(s[0]===7){zieh(s,s[1]/10+.6,"rgb(126,116,106)");if(fein){for(const d of[.75,-.75]){c.save();c.beginPath();const p=s[5];for(let i=0;i<p.length;i+=2){const a=Math.max(0,i-2),b=Math.min(p.length-2,i+2),l=Math.hypot(p[b]-p[a],p[b+1]-p[a+1])||1,x=p[i]/10-(p[b+1]-p[a+1])/l*d,y=p[i+1]/10+(p[b]-p[a])/l*d;i?c.lineTo(X(x),Y(y)):c.moveTo(X(x),Y(y))}c.lineWidth=.28*k;c.strokeStyle="rgb(74,72,76)";c.stroke();c.restore()}}}
   if(!(fein&&!T.leicht)){for(const s of ST)if(s[0]<=4)zieh(s,s[1]/10+(s[0]===4?.5:s[0]<=0?1.4:stadt||s[0]===3?2.6:1),s[0]===0||!stadt&&s[0]<3?"rgb(150,152,140)":s[0]===4?"rgb(150,150,146)":!T.leicht?"rgb(150,148,143)":"rgb(182,180,172)");
   for(const s of ST)if(s[0]<=4)zieh(s,s[1]/10+.42,s[0]===4?"rgb(150,148,142)":"rgb(206,204,198)");for(const s of ST)if(s[0]<=4)zieh(s,s[1]/10,s[0]===4?"rgb(132,133,134)":s[0]===3?"rgb(112,115,120)":"rgb(98,102,109)");
   }if(fein&&T.leicht){c.lineCap="butt";for(const s of ST)if(s[0]<=2&&!s[2])zieh(s,s[0]<2?.20:.15,"rgba(240,240,236,.92)",[3*k,s[0]<2?4.5*k:5*k]);for(const s of ST)if(s[0]===0)zieh(s,.2,"rgba(240,240,236,.9)",[5*k,7*k]);c.setLineDash([]);c.lineCap="round"}
   for(const p of this.portale){if(Math.abs(p.x)>S+20||Math.abs(p.y)>S+20)continue;c.save();c.translate(X(p.x),Y(p.y));c.rotate(-p.w);c.translate(p.a0*k,0);const g=c.createLinearGradient(0,0,p.l*k,0);g.addColorStop(0,"rgba(84,88,96,.0)");g.addColorStop(.18,"rgba(70,74,82,.9)");g.addColorStop(.62,"rgb(20,22,28)");g.addColorStop(1,"rgb(5,6,9)");c.fillStyle=g;c.fillRect(0,-p.li*k,p.l*k,(p.li+p.re)*k);c.restore()}
   /* weicher Schatten am Fuß der Häuser */
   c.save();c.shadowColor="rgba(16,20,34,.62)";c.shadowBlur=(fein?3.4:4)*k;c.fillStyle="rgb(96,94,92)";for(const h of D.H){const p=h[11],x=h[5]/10,y=h[6]/10;if(Math.abs(x)>S+30||Math.abs(y)>S+30)continue;c.beginPath();for(let i=0;i<p.length;i+=2)i?c.lineTo(X(x+p[i]/10),Y(y+p[i+1]/10)):c.moveTo(X(x+p[i]/10),Y(y+p[i+1]/10));c.closePath();c.fill();c.save();c.shadowColor="transparent";c.fillStyle="rgb(172,168,158)";c.fill();c.restore()}c.restore();
   /* Maske */
   const mv=mk(n>>1),m=mv.getContext("2d"),q=k/2,X2=x=>(x+S)*q,Y2=y=>(S-y)*q;m.fillStyle="#000";m.fillRect(0,0,n,n);m.globalCompositeOperation="lighter";m.lineCap=m.lineJoin="round";
   m.fillStyle="rgb(0,0,255)";for(const w of D.W){m.beginPath();for(let r=1;r<w.length;r++){const p=w[r];for(let i=0;i<p.length;i+=2)i?m.lineTo(X2(p[i]),Y2(p[i+1])):m.moveTo(X2(p[i]),Y2(p[i+1]));m.closePath()}m.fill("evenodd")}
   for(const s of ST)if(s[0]<=4){m.beginPath();const p=s[5];for(let i=0;i<p.length;i+=2)i?m.lineTo(X2(p[i]/10),Y2(p[i+1]/10)):m.moveTo(X2(p[i]/10),Y2(p[i+1]/10));m.lineWidth=s[1]/10*q;m.globalCompositeOperation="source-over";m.strokeStyle="rgb(255,0,0)";m.stroke();m.globalCompositeOperation="lighter"}
   return{cv,mv,X2,Y2,q,m}};
  /* Laternen entlang der Straßen, wo Häuser stehen */
  const HG={};for(const h of D.H)for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)HG[(Math.round(h[5]/450)+a)+","+(Math.round(h[6]/450)+b)]=1;this.beimHaus=(x,y)=>HG[Math.round(x/45)+","+Math.round(y/45)];
  D.S.forEach((s,nr)=>{if(s[0]>3)return;const p=s[5];let r=12+(nr*13)%17,sd=nr%2?1:-1;for(let i=0;i+3<p.length;i+=2){const ax=p[i]/10,ay=p[i+1]/10,dx=p[i+2]/10-ax,dy=p[i+3]/10-ay,l=Math.hypot(dx,dy);while(r<l){const x=ax+dx*r/l,y=ay+dy*r/l,o=s[1]/20+1;r+=34;sd=-sd;if(Math.hypot(x,y)<900&&this.beimHaus(x,y))this.lampen.push([x-dy/l*o*sd,y+dx/l*o*sd,Math.atan2(dy*0+ -dx*sd,dy*sd)+0,x,y])}r-=l}});
  yield;this.g1=eine(W3S,this.leicht?1536:2560,1);yield;this.g2=eine(W3G,this.leicht?1024:2048,0);yield;for(const G of[this.g1,this.g2]){const m=G.m;for(const l of this.lampen){const x=G.X2(l[0]*.7+l[3]*.3),y=G.Y2(l[1]*.7+l[4]*.3),r=13*G.q;if(x<-r||y<-r||x>1024+r||y>1024+r)continue;const g=m.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,"rgb(0,210,0)");g.addColorStop(.4,"rgb(0,88,0)");g.addColorStop(1,"rgb(0,0,0)");m.fillStyle=g;m.fillRect(x-r,y-r,2*r,2*r)}}
  if(!this.leicht){/* Abstand zum Straßenrand (R), zum Wegrand (G), Gehsteig ja/nein (B) und zur Mittellinie (A): daraus werden im Bild scharfe Kanten */
   const n=this.wegN=1536,k=n/(2*W3S),Z=new Uint8Array(n*n*4),stadt=this.dicht>.10,DR=new Float32Array(n*n).fill(4),DM=new Float32Array(n*n).fill(9);for(let i=0;i<n*n;i++){Z[i*4]=Z[i*4+1]=255;Z[i*4+3]=255}let z=0;
   for(const s of D.S){if(s[0]>4||s[3]===2)continue;if(!(++z%60))yield;const p=s[5],hw=s[1]/20,ge=stadt||s[0]===3?s[0]===0?0:255:0,mit=s[0]<=2&&!s[2],R=hw+4;let lang=0;for(let i=0;i+3<p.length;i+=2)lang+=Math.hypot(p[i+2]-p[i],p[i+3]-p[i+1])/10;let l0=0;
    for(let i=0;i+3<p.length;i+=2){const ax=p[i]/10,ay=p[i+1]/10,dx=p[i+2]/10-ax,dy=p[i+3]/10-ay,l=Math.hypot(dx,dy);if(l<.01)continue;const x0=Math.max(0,Math.floor((Math.min(ax,ax+dx)-R+W3S)*k)),x1=Math.min(n-1,Math.ceil((Math.max(ax,ax+dx)+R+W3S)*k)),y0=Math.max(0,Math.floor((Math.min(ay,ay+dy)-R+W3S)*k)),y1=Math.min(n-1,Math.ceil((Math.max(ay,ay+dy)+R+W3S)*k));
     for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const px=(x+.5)/k-W3S-ax,py=(y+.5)/k-W3S-ay,t0=(px*dx+py*dy)/(l*l),t=t0<0?0:t0>1?1:t0,q=Math.hypot(px-dx*t,py-dy*t)-hw;if(q>=4)continue;const o=y*n+x;if(s[0]===4){const v=Math.max(0,Math.round((q/8+.5)*255));if(v<Z[o*4+1])Z[o*4+1]=v}else{if(q<DR[o]){DR[o]=q;Z[o*4]=Math.max(0,Math.round((q/8+.5)*255));Z[o*4+2]=ge}
       if(mit){const c=(px*dy-py*dx)/l,a=l0+t0*l,an=t0>-.02&&t0<1.02&&a>7&&a<lang-7&&a%9<3.6;if(Math.abs(c)<2&&Math.abs(c)<DM[o]){DM[o]=Math.abs(c);Z[o*4+3]=an?Math.round((c/8+.5)*255):255}}}}l0+=l}}this.wege=Z}
  /* Klassenraster für Bäume: 4,25 m je Punkt */
  const N=512,kv=mk(N),g=kv.getContext("2d",{willReadFrequently:true}),k=N/(2*W3G),X=x=>(x+W3G)*k,Y=y=>(W3G-y)*k;g.fillStyle="rgb("+(this.dicht>.12?80:0)+",0,0)";g.fillRect(0,0,N,N);for(const f of D.F){g.beginPath();for(let r=1;r<f.length;r++){const p=f[r];for(let i=0;i<p.length;i+=2)i?g.lineTo(X(p[i]),Y(p[i+1])):g.moveTo(X(p[i]),Y(p[i+1]));g.closePath()}g.fillStyle="rgb("+f[0]*10+",0,0)";g.fill("evenodd")}g.fillStyle="rgb(40,0,0)";for(const w of D.W){g.beginPath();for(let r=1;r<w.length;r++){const p=w[r];for(let i=0;i<p.length;i+=2)i?g.lineTo(X(p[i]),Y(p[i+1])):g.moveTo(X(p[i]),Y(p[i+1]));g.closePath()}g.fill("evenodd")}g.lineCap="round";for(const s of D.S){const p=s[5];g.beginPath();for(let i=0;i<p.length;i+=2)i?g.lineTo(X(p[i]/10),Y(p[i+1]/10)):g.moveTo(X(p[i]/10),Y(p[i+1]/10));g.lineWidth=Math.max(1,(s[1]/10+3)*k);g.strokeStyle="rgb(210,0,0)";g.stroke()}
  g.fillStyle="rgb(220,0,0)";for(const h of D.H){const p=h[11],x=h[5]/10,y=h[6]/10;g.beginPath();for(let i=0;i<p.length;i+=2)i?g.lineTo(X(x+p[i]/10),Y(y+p[i+1]/10)):g.moveTo(X(x+p[i]/10),Y(y+p[i+1]/10));g.closePath();g.fill()}
  const kd=g.getImageData(0,0,N,N).data;this.klasse=(x,y)=>{const a=X(x)|0,b=Y(y)|0;return a<0||b<0||a>=N||b>=N?0:kd[(b*N+a)*4]}}
}
const NEIG={mittel:.78,frank:.72,brit:.72,nord:.80,island:.62,ost:.70,medi:.40,latein:.38,afrika:.34,austral:.42,amerika:.55,japan:.48,china:.45,tropen:.55,orient:.34,indien:.34};
Welt3.prototype.haeuser=function*(){const D=this.D,S=STIL[D.r]||STIL.mittel,n=this.nh=new Netz(90000),nei=NEIG[D.r]||.6,T=this,sued=D.la<0?1:-1;this.tueren=[];/* Grundrisse genau so, wie die Häuser gezeichnet werden: damit hält der Verkehr Abstand */this.fuss=[];const fu=(P,z0,t)=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const p of P){a=Math.min(a,p[0]);b=Math.min(b,p[1]);c=Math.max(c,p[0]);d=Math.max(d,p[1])}if(z0<T.H((a+c)/2,(b+d)/2)+3.4)T.fuss.push({P,a,b,c,d,t});else T.hoch3.push({P,a,b,c,d,t})};this.hoch3=[];
 const dreh=(cx,cy,r)=>{const c=Math.cos(r),s=Math.sin(r);return(x,y,z)=>[cx+x*c-y*s,cy+x*s+y*c,z]};
 const wand=(A,B,zb,z0,z1,F,art,seed,cw,tuer)=>{const l=Math.hypot(B[0]-A[0],B[1]-A[1]);if(l<.3)return;const H=z1-zb,st=Math.max(1,Math.round(H/3)),nf=Math.max(1,Math.floor(l/cw)),un=zb-3,vu=(un-zb)/H*st;if(z0>zb){n.v([A[0],A[1],z0],[B[0],B[1],z0],[B[0],B[1],z1],[A[0],A[1],z1],F,l<2.4?0:art,[0,seed,st,Math.min(255,l/nf*10)],[[0,(z0-zb)/H*st],[nf,(z0-zb)/H*st],[nf,st],[0,st]]);return}n.v([A[0],A[1],un],[B[0],B[1],un],[B[0],B[1],z1],[A[0],A[1],z1],F,l<2.4?0:art,[tuer?nf:0,seed,st,Math.min(255,l/nf*10)],[[0,vu],[nf,vu],[nf,st],[0,st]])};
 /* Haus auf einem Rechteck (halbe Länge X, halbe Breite Y, First entlang x) */
 const giebel=(Q,X,Y,zb,H,F,G,walm,seed,art,o)=>{const rh=Math.min(Y*nei,o.max||6.5),z1=zb+H,e=o.klein?.25:.55,he=z1-e*rh/Y,C=[Q(-X,-Y),Q(X,-Y),Q(X,Y),Q(-X,Y)];fu(C,zb,z1+rh);for(let i=0;i<4;i++)wand(C[i],C[(i+1)%4],zb,zb,z1,F,art,seed,3.1,i===o.tuer);
  const wi=walm?Math.min(X*.9,Y):0,g=walm?e:e*.7,E=[Q(-X-g,-Y-e,he),Q(X+g,-Y-e,he),Q(X+g,Y+e,he),Q(-X-g,Y+e,he)],zf=z1+rh,R1=Q(-X-(walm?0:g)+wi,0,zf),R2=Q(X+(walm?0:g)-wi,0,zf),sl=Math.hypot(Y+e,rh+e*rh/Y),L=2*X;n.v(E[0],E[1],R2,R1,G,10,0,[[0,0],[L,0],[L,sl],[0,sl]]);n.v(E[2],E[3],R1,R2,G,10,0,[[0,0],[L,0],[L,sl],[0,sl]]);
  if(!T.leicht&&!o.klein){const Rn=[150,152,156],ri=(A,B)=>{const l=Math.hypot(B[0]-A[0],B[1]-A[1])||1,e=[(B[0]-A[0])/l,(B[1]-A[1])/l],o2=[e[1]*.16,-e[0]*.16],z=he+.03,a=[A[0],A[1]],b=[B[0],B[1]],c=[b[0]+o2[0],b[1]+o2[1]],d=[a[0]+o2[0],a[1]+o2[1]];n.v([...a,z-.14],[...b,z-.14],[...c,z-.10],[...d,z-.10],Rn);n.v([...d,z-.12],[...c,z-.12],[...c,z+.02],[...d,z+.02],Rn);n.v([...d,z+.02],[...c,z+.02],[...b,z-.02],[...a,z-.02],[96,98,102]);};ri(E[0],E[1]);ri(E[2],E[3]);if(walm){ri(E[1],E[2]);ri(E[3],E[0])}for(const q of[[X-.12,-Y],[-X+.12,Y]]){const p=Q(q[0],q[1]+Math.sign(q[1])*.07);n.s(p[0],p[1],zb-1,z1-.05,.05,.05,5,Rn)}const f1=[G[0]*.86,G[1]*.86,G[2]*.86],a=[R1[0],R1[1],R1[2]+.10],b=[R2[0],R2[1],R2[2]+.10],w=Q(0,.16,0),w0=Q(0,0,0),q=[w[0]-w0[0],w[1]-w0[1]];n.v([a[0]-q[0],a[1]-q[1],zf-.06],[b[0]-q[0],b[1]-q[1],zf-.06],b,a,f1);n.v([b[0]+q[0],b[1]+q[1],zf-.06],[a[0]+q[0],a[1]+q[1],zf-.06],a,b,f1)}
  if(walm){n.d(E[1],E[2],R2,G,10,0,[[0,0],[2*Y,0],[Y,sl]]);n.d(E[3],E[0],R1,G,10,0,[[0,0],[2*Y,0],[Y,sl]])}else{n.d(Q(X,-Y,z1),Q(X,Y,z1),Q(X,0,zf),F);n.d(Q(-X,Y,z1),Q(-X,-Y,z1),Q(-X,0,zf),F);/* Unterseite am Rand */const f2=[G[0]*.7,G[1]*.7,G[2]*.7],dz=.22;for(const[a,b]of[[E[0],E[1]],[E[2],E[3]]])n.v([a[0],a[1],a[2]-dz],[b[0],b[1],b[2]-dz],b,a,f2)}return{zf,rh,z1}};
 /* leichte Fassung: die nächsten Häuser, nach Himmelsrichtung geordnet (this.hs: ab welcher Ecke welches Zwölftel anfängt) */
 let HH=D.H,sek=-1;if(this.leicht){const R=h=>Math.hypot(h[5],h[6]);HH=D.H.slice().sort((a,b)=>R(a)-R(b)).slice(0,2200);this.hs=[];const Z=h=>R(h)<SEKNAH*10?-1:sektor(h[5],h[6]);HH=HH.map((h,i)=>[Z(h),i,h]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(q=>{q[2].sk=q[0];return q[2]})}
 let hnr=0;this.hr=[];const hzu=()=>{const q=this.hr[this.hr.length-1];if(q&&q.e<0)q.e=n.n};for(const h of HH){if(!(++hnr%350))yield;hzu();if(!this.leicht)this.hr.push({a:n.n,e:-1,x:h[5]/10,y:h[6]/10,r:Math.hypot(h[8],h[9])/20,h:h[3]/10+4,al:1});if(this.leicht)while(sek<h.sk){sek++;this.hs.push(n.n)}const[a,dach,z100,H10,h010,u,v,r1,w10,d10,nah]=h,x=u/10,y=v/10,ro=r1/1000,w=w10/10,d=d10/10,z=z100/100,rn=k=>{const q=Math.sin((z100+1)*12.9898+k*78.233+u*.013)*43758.5453;return q-Math.floor(q)},H0=h010/10,Ho=H10/10,seed=(()=>{let q=Math.floor(rn(3)*255);if(!T.leicht&&Math.max(w,d)>19)while((q*.017+.3)%1>=.74)q=(q+7)%255;return q})();let P=[];for(let i=0;i<h[11].length;i+=2)P.push([x+h[11][i]/10,y+h[11][i+1]/10]);let ar=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];ar+=p[0]*q[1]-q[0]*p[1]}if(ar<0){P.reverse();ar=-ar}ar/=2;let zb=1e9,zt=-1e9;for(const p of P){const q=T.H(p[0],p[1]);zb=Math.min(zb,q);zt=Math.max(zt,q)}zb+=Math.min(1.2,(zt-zb)*.35);
  let F=a===5?TURM[Math.floor(z*7.99)]:a===6?HALLE[Math.floor(z*4.99)]:S[0][Math.floor((a===4?rn(3):z)*.999*S[0].length)],G=dach?S[1][Math.floor(rn(1)*.999*S[1].length)]:FLACHD[Math.floor(rn(2)*2.99)];const hl=.94+rn(8)*.1;F=[Math.min(255,F[0]*hl),Math.min(255,F[1]*hl),Math.min(255,F[2]*hl)];G=[G[0]*(.92+rn(9)*.16),G[1]*(.92+rn(9)*.16),G[2]*(.92+rn(9)*.16)];const hochteil=H0>24,art=a===5||hochteil?3:a===6?4:a===4?2:a===2||a===9||a===12||a===11?0:1,Q=dreh(x,y,ro);if(hochteil)F=TURM[Math.floor(z*7.99)];
  if(a===12){const r=Math.max(1.2,Math.min(w,d)/2);fu([[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]],zb,zb+Ho+2);n.s(x,y,zb-2,zb+Ho,r*1.1,r*.8,10,[206,202,196]);n.s(x,y,zb+Ho*.8,zb+Ho*.87,r*.92,r*.88,10,[186,62,52]);n.s(x,y,zb+Ho*.94,zb+Ho*1.005,r*.86,r*.84,10,[186,62,52]);T.rot.push([x,y,zb+Ho+1,z]);T.rauch.push([x,y,zb+Ho,2.2,1]);continue}
  if(a===3){const t=Math.min(11,d*.3);for(const[ax,ay,l,q]of[[0,d/2-t/2,w,0],[0,-d/2+t/2,w,0],[w/2-t/2,0,d-t,1],[-w/2+t/2,0,d-t,1]]){const c=Q(ax,ay);giebel(dreh(c[0],c[1],ro+(q?1.5708:0)),l/2,t/2,zb,Ho,F,S[1][Math.floor(rn(1)*2.99)],0,seed,1,{tuer:q?-1:0})}continue}
  if(a===11||a===7){const kl=ar<75,tw=a===11?Math.max(3.4,Math.min(8,d)):kl?2:Math.max(4,Math.min(7,d*.42)),th=a===11?Ho:kl?Ho+4:Math.max(15,Math.min(46,Ho*1.9+w*.34)),wf=mix(F,[255,252,244],.55),G2=S[1][0];let c=[x,y];if(a===7){giebel(Q,w/2,Math.max(2,d/2*(ar/(w*d)<.8?.72:1)),zb,Ho,wf,G2,0,seed,1,{tuer:3,max:9});c=Q(-w/2+tw*.35,0)}
   const q=dreh(c[0],c[1],ro),B=[[-tw/2,-tw/2],[tw/2,-tw/2],[tw/2,tw/2],[-tw/2,tw/2]].map(p=>q(p[0],p[1]));fu(B,zb,zb+th*1.4+4);for(let i=0;i<4;i++)n.v([B[i][0],B[i][1],zb-3],[B[(i+1)%4][0],B[(i+1)%4][1],zb-3],[B[(i+1)%4][0],B[(i+1)%4][1],zb+th],[B[i][0],B[i][1],zb+th],wf);for(let i=0;i<4;i++){const m=[(B[i][0]+B[(i+1)%4][0])/2,(B[i][1]+B[(i+1)%4][1])/2],e=[(B[(i+1)%4][0]-B[i][0])/tw,(B[(i+1)%4][1]-B[i][1])/tw],o=[e[1]*.06,-e[0]*.06];n.v([m[0]-e[0]*tw*.14+o[0],m[1]-e[1]*tw*.14+o[1],zb+th-tw*.75],[m[0]+e[0]*tw*.14+o[0],m[1]+e[1]*tw*.14+o[1],zb+th-tw*.75],[m[0]+e[0]*tw*.14+o[0],m[1]+e[1]*tw*.14+o[1],zb+th-tw*.2],[m[0]-e[0]*tw*.14+o[0],m[1]-e[1]*tw*.14+o[1],zb+th-tw*.2],[92,80,70])}
   const zw=D.r==="mittel"&&z100<55&&!kl,zz=zb+th;if(zw){const K=[84,142,128];let r0=tw*.72,zq=zz;for(const[r,dz]of[[.92,tw*.28],[.80,tw*.36],[.34,tw*.42],[.24,tw*.30]]){n.s(c[0],c[1],zq,zq+dz,r0,tw*r*.72,8,K);r0=tw*r*.72;zq+=dz}n.s(c[0],c[1],zq,zq+tw*1.1,r0,.01,8,K)}else{const f=D.r==="medi"||D.r==="latein"?.55:D.r==="brit"?.3:1.9;for(let i=0;i<4;i++){const A=B[i],C=B[(i+1)%4],s=1.12,m=p=>[c[0]+(p[0]-c[0])*s,c[1]+(p[1]-c[1])*s,zz];n.d(m(A),m(C),[c[0],c[1],zz+tw*f],G2,10,0,[[0,0],[tw,0],[tw/2,tw*f]])}}continue}
  if(a===8){fu(P,zb,zb+Ho*2.4+15);for(let i=0;i<P.length;i++)wand(P[i],P[(i+1)%P.length],zb,zb,zb+Ho,mix(F,[255,250,235],.4),1,seed,3.4,0);for(const t of ohren(P))n.d([...t[0],zb+Ho],[...t[1],zb+Ho],[...t[2],zb+Ho],[214,208,194]);const r=Math.max(3,Math.min(w,d)*.30);n.s(x,y,zb+Ho,zb+Ho+r*.3,r,r,12,[226,222,210]);for(let j=0;j<4;j++){const b=j/4*1.5708,b2=(j+1)/4*1.5708;n.s(x,y,zb+Ho+r*.3+Math.sin(b)*r,zb+Ho+r*.3+Math.sin(b2)*r,Math.cos(b)*r,Math.max(.01,Math.cos(b2)*r),12,[196,206,202])}for(const s of[-1,1]){const c=Q(s*w/2,d*.4),hh=Ho*2.4+10;n.s(c[0],c[1],zb-2,zb+hh,1.2,1,8,[238,232,216]);n.s(c[0],c[1],zb+hh*.78,zb+hh*.80,1.8,1.8,8,[220,212,194]);n.s(c[0],c[1],zb+hh,zb+hh+4.5,1.25,.01,8,[150,176,170])}continue}
  if(a===9){for(let k=0;k<2;k++){const s=1-k*.36,hh=Math.min(5,Ho*.55),z0=zb+k*hh*1.35;giebel(Q,w/2*s*.82,d/2*s*.82,z0,hh,[188,120,84],[88,60,58],1,seed,0,{max:3.4})}continue}
  if(H0>0||!dach||!nah&&dach===0){/* flach, mit niedriger Brüstung */const zo=zb+Ho,cw=a===5?(D.r==="amerika"&&z<.5?2.4:3.2):a===6?6.5:3,br=a===2?0:.5;fu(P,zb+H0,zo+(a===5&&Ho>70?Ho*.09:0)+2);for(let i=0;i<P.length;i++){wand(P[i],P[(i+1)%P.length],zb,H0>0?zb+H0:zb,zo+br,F,art,seed,cw,i===0&&a<3)}for(const t of ohren(P))n.d([...t[0],zo],[...t[1],zo],[...t[2],zo],G,11);
   if(ar>220&&nah){const m=Math.min(4,1+Math.floor(ar/700));for(let k=0;k<m;k++){const c=Q((rn(20+k)-.5)*w*.5,(rn(30+k)-.5)*d*.4),s=1.2+rn(40+k)*2;if(inP(P,c[0],c[1])){const q=dreh(c[0],c[1],ro),b=new Netz(36);b.k(-s,s,-s*.7,s*.7,0,1.3+rn(50+k)*1.2,[176,178,180]);for(let i=0;i<b.n;i+=3){const g=j=>{const o=(i+j)*8;return q(b.f[o],b.f[o+1],zo+b.f[o+2])};n.d(g(0),g(1),g(2),[182,184,186])}}}}
   if(a===5&&Ho>70){T.rot.push([x,y,zo+(Ho>150?Ho*.09:4),z]);if(Ho>150)n.s(x,y,zo,zo+Ho*.09,1.1,.3,5,[200,204,210])}if(a===2&&nah){/* Garagentor */const A=P[0],B=P[1],l=Math.hypot(B[0]-A[0],B[1]-A[1]),e=[(B[0]-A[0])/l,(B[1]-A[1])/l],o=[e[1]*.05,-e[0]*.05];if(l>2.8&&l<9){const g=s=>[A[0]+e[0]*l*s+o[0],A[1]+e[1]*l*s+o[1]],p=g(.5-1.25/l),q=g(.5+1.25/l);n.v([...p,zb],[...q,zb],[...q,zb+2.1],[...p,zb+2.1],[212,214,214])}}continue}
  /* Haus mit Dach: Umriss in Rechtecke, jedes mit eigenem First */
  let R=null;if(nah&&P.length>=4&&P.length<26){const c=Math.cos(-ro),s=Math.sin(-ro),L=P.map(p=>[(p[0]-x)*c-(p[1]-y)*s,(p[0]-x)*s+(p[1]-y)*c]);R=rechtecke(L,ar)}if(!R)R=[[-w/2,w/2,-d/2,d/2]];const M=R[0],mw=M[1]-M[0],md=M[3]-M[2],quer=mw<md;let gr=null;
  R.forEach((q,i)=>{let[x0,x1,y0,y1]=q,laengs=x1-x0>=y1-y0,hh=Ho,fl=false;if(i){const A=(x1-x0)*(y1-y0);if(A<34){hh=Math.min(Ho,2.8);fl=rn(60+i)<.45}const ti=Math.min(5,(quer?mw:md)/2);if(Math.abs(y1-M[2])<1){y1+=ti;laengs=quer?laengs:false}else if(Math.abs(y0-M[3])<1){y0-=ti;laengs=quer?laengs:false}else if(Math.abs(x1-M[0])<1){x1+=ti;laengs=quer?true:laengs}else if(Math.abs(x0-M[1])<1){x0-=ti;laengs=quer?true:laengs}}
   const c=Q((x0+x1)/2,(y0+y1)/2),X=(laengs?x1-x0:y1-y0)/2,Y=(laengs?y1-y0:x1-x0)/2,q2=dreh(c[0],c[1],ro+(laengs?0:1.5708));if(fl){const C=[q2(-X,-Y),q2(X,-Y),q2(X,Y),q2(-X,Y)];fu(C,zb,zb+hh);for(let k=0;k<4;k++)wand(C[k],C[(k+1)%4],zb,zb,zb+hh+.2,F,1,seed,3.1,0);n.v([...C[0].slice(0,2),zb+hh],[...C[1].slice(0,2),zb+hh],[...C[2].slice(0,2),zb+hh],[...C[3].slice(0,2),zb+hh],FLACHD[1],11);return}
   const g=giebel(q2,X,Y,zb,hh,F,G,dach===2,seed,a===2?0:a===4?2:1,{tuer:i?-1:seed%4,klein:a===2,max:a===4||a===6?4.5:6.2});if(!i)gr={q2,X,Y,g,rr:ro+(laengs?0:1.5708)}});
  if(!nah||a===2)continue;const{q2,X,Y,g,rr}=gr,kx=X*(.25+rn(12)*.3);if(a<2||a===10){const k=[[-.4,-.4],[.4,-.4],[.4,.4],[-.4,.4]].map(p=>q2(kx+p[0],Y*.18+p[1])),z0=g.z1+g.rh*.5,z1=g.zf+.8;for(let i=0;i<4;i++)n.v([...k[i].slice(0,2),z0],[...k[(i+1)%4].slice(0,2),z0],[...k[(i+1)%4].slice(0,2),z1],[...k[i].slice(0,2),z1],[158,120,104]);n.v([...k[0].slice(0,2),z1],[...k[1].slice(0,2),z1],[...k[2].slice(0,2),z1],[...k[3].slice(0,2),z1],[70,64,62]);if(rn(14)<.45&&Math.hypot(x,y)<330)T.rauch.push([...q2(kx,Y*.18,z1),.9,0])}
  if(!T.leicht&&(a<2||a===10)&&Math.hypot(x,y)<420){const FR=[232,230,224],HO=[[122,84,54],[96,64,42],[150,146,140]][Math.floor(rn(71)*2.99)],B=(x0,x1,y0,y1,z0,z1,F2,A2=0,K2)=>{const p=[q2(x0,y0),q2(x1,y0),q2(x1,y1),q2(x0,y1)].map(q=>[q[0],q[1]]);for(let i=0;i<4;i++)n.v([...p[i],z0],[...p[(i+1)%4],z0],[...p[(i+1)%4],z1],[...p[i],z1],F2,A2,K2);n.v([...p[0],z1],[...p[1],z1],[...p[2],z1],[...p[3],z1],F2);n.v([...p[3],z0],[...p[2],z0],[...p[1],z0],[...p[0],z0],F2)};
   const dz=q=>g.z1+g.rh*(1-Math.abs(q)/Y);
   /* Balkon mit Holzgeländer an der Längsseite */if(rn(72)<.36&&Ho>4.8&&X>4){const s=rn(73)<.5?1:-1,l=Math.min(X*.7,2.2+rn(74)*1.6),c0=(rn(75)-.5)*(X-l),z0=zb+Math.max(2.75,Ho/Math.max(2,Math.round(Ho/3))-.15),y0=s>0?Y:-Y-1.25,y1=s>0?Y+1.25:-Y,ya=s>0?y1:y0;B(c0-l,c0+l,y0,y1,z0,z0+.18,[176,172,164]);for(const zz of[.35,.62,.89])B(c0-l,c0+l,ya-.03,ya+.03,z0+zz,z0+zz+.19,HO);for(const e of[-l,l])for(const zz of[.35,.62,.89])B(c0+e-.03,c0+e+.03,y0,y1,z0+zz,z0+zz+.19,HO);B(c0-l,c0+l,ya-.05,ya+.05,z0+1.12,z0+1.19,HO)}
   /* Gauben */if(dach===1&&rn(76)<.34&&Y>3.6&&g.rh>2.4&&X>4.5){const m=X>9?2:1,s=rn(77)<.5?1:-1;for(let i=0;i<m;i++){const cx2=m>1?(i?1:-1)*X*.45:(rn(78)-.5)*X*.6,yf=s*Y*.66,zf2=dz(yf),h2=1.35,b2=.95,top=zf2+h2,yb=s*Y*Math.max(.04,1-(top-g.z1)/g.rh),yr=s*Y*Math.max(.02,1-(top+.55-g.z1)/g.rh),P=(u,v,zz)=>q2(cx2+u,v,zz),fl=(A,B2,C,D,F2,A2,K2,U2)=>s>0?n.v(B2,A,D,C,F2,A2,K2,U2&&[U2[1],U2[0],U2[3],U2[2]]):n.v(A,B2,C,D,F2,A2,K2,U2);fl(P(-b2,yf,zf2-.1),P(b2,yf,zf2-.1),P(b2,yf,top),P(-b2,yf,top),F,1,[0,seed,1,19],[[0,0],[1,0],[1,1],[0,1]]);s>0?n.d(P(b2,yf,top),P(-b2,yf,top),P(0,yf,top+.55),F):n.d(P(-b2,yf,top),P(b2,yf,top),P(0,yf,top+.55),F);for(const e of[-1,1]){const A=P(e*b2,yf,zf2-.1),C=P(e*b2,yf,top),D=P(e*b2,yb,top);e*s>0?n.d(C,A,D,F):n.d(A,C,D,F);const o1=P(e*(b2+.22),yf+s*.2,top-.13),o2=P(0,yf+s*.2,top+.58),o3=P(0,yr,top+.58),o4=P(e*(b2+.22),yb,top-.13);e*s>0?n.v(o1,o4,o3,o2,G,10,0,[[0,0],[2,0],[2,1.3],[0,1.3]]):n.v(o4,o1,o2,o3,G,10,0,[[0,0],[2,0],[2,1.3],[0,1.3]])}}}
   else if(dach===1&&rn(79)<.55&&Y>3&&g.rh>1.8){/* Dachfenster */const m=1+Math.floor(rn(80)*2.6),s=rn(81)<.5?1:-1;for(let i=0;i<m;i++){const u=(i-(m-1)/2)*2.1+(rn(82)-.5)*X*.5;if(Math.abs(u)>X-1)continue;const f=(e,k,o)=>q2(u+e,s*Y*(1-k),g.z1+g.rh*k+o);for(const[e,k0,k1,o,F2,A2]of[[.50,.40,.40+1.45/Math.hypot(Y,g.rh),.07,[70,74,80],0],[.40,.42,.38+1.45/Math.hypot(Y,g.rh),.10,GL3,21]]){const A=[f(-e,k0,o),f(e,k0,o),f(e,k1,o),f(-e,k1,o)];s>0?n.v(A[1],A[0],A[3],A[2],F2,A2):n.v(A[0],A[1],A[2],A[3],F2,A2)}}}
   /* Kaminkopf */B(kx-.52,kx+.52,Y*.18-.52,Y*.18+.52,g.zf+.78,g.zf+.90,[150,146,140]);B(kx-.2,kx+.2,Y*.18-.2,Y*.18+.2,g.zf+.9,g.zf+1.25,[120,96,84])}
  /* Sonnenkollektoren auf der Sonnenseite */
  if(rn(15)<.24&&dach===1&&X>3.5&&Y>2.6&&/mittel|frank|brit|austral|amerika|japan|medi|nord/.test(D.r)){const ny=-Math.cos(rr)*1,sd=ny*sued>=0?-1:1,seite=(Math.cos(rr)*sd)*sued>0?sd:-sd,f=(e,k)=>q2(e,seite*Y*(1-k),g.z1+g.rh*k+.12),l=Math.min(X*.8,5.5),A=[f(-l*seite*-1*-1,.18),f(l*seite*-1*-1,.18),f(l*seite*-1*-1,.86),f(-l*seite*-1*-1,.86)],le=Math.hypot(Y,g.rh)*.68;if(seite<0)n.v(A[1],A[0],A[3],A[2],[26,40,80],12,0,[[0,0],[2*l,0],[2*l,le],[0,le]]);else n.v(A[1],A[0],A[3],A[2],[26,40,80],12,0,[[0,0],[2*l,0],[2*l,le],[0,le]])}}
 hzu();for(const q of this.hr){q.z=T.H(q.x,q.y);q.o=q.z+q.h}
 if(this.leicht){while(sek<11){sek++;this.hs.push(n.n)}this.hs.push(n.n)}
 for(const p of this.portale){const Q=dreh(p.x,p.y,p.w),z=q=>{const o=Q(q[0],q[1]);return[o[0],o[1],T.H(p.x,p.y)+q[2]]},kasten=(x0,x1,y0,y1,z0,z1,F)=>{const b=new Netz(36);b.k(x0,x1,y0,y1,z0,z1,F);for(let i=0;i<b.n;i+=3){const g=j=>{const o=(i+j)*8;return z([b.f[o],b.f[o+1],b.f[o+2]])};n.d(g(0),g(1),g(2),[b.u[i*32+24],b.u[i*32+25],b.u[i*32+26]])}},M=[176,174,168];const a=p.a0;kasten(a+1.5,a+p.l+.9,p.li,p.li+.45,-1,1.0,M);kasten(a+1.5,a+p.l+.9,-p.re-.45,-p.re,-1,1.0,M);kasten(a+p.l,a+p.l+.9,-p.re-.45,p.li+.45,-1,1.35,[160,158,152])}
 yield;yield*this.felder();yield;this.lampen=this.lampen.filter(l=>Math.hypot(l[0],l[1])>470||this.hausab(l[0],l[1])>.35&&this.bahn(l[0],l[1])<2);
 /* Laternenmasten */
 for(const l of this.lampen){if(Math.hypot(l[0],l[1])>420)continue;const z=T.H(l[0],l[1]);n.s(l[0],l[1],z-.5,z+6,.11,.08,4,[92,98,108]);const dx=l[3]-l[0],dy=l[4]-l[1],e=Math.hypot(dx,dy)||1;l[5]=[l[0]+dx/e*1.3,l[1]+dy/e*1.3,z+6];n.v([l[0]-dy/e*.08,l[1]+dx/e*.08,z+6],[l[0]+dy/e*.08,l[1]-dx/e*.08,z+6],[l[5][0]+dy/e*.16,l[5][1]-dx/e*.16,z+6.05],[l[5][0]-dy/e*.16,l[5][1]+dx/e*.16,z+6.05],[92,98,108])}};
/* Abstände für alles, was sich bewegt: wie weit ist es zum nächsten Haus (0,5-m-Raster, 480 m rundum), wo ist Fahrbahn oder ein Baum (1 m), wie hoch sind die Dächer (10 m) */
Welt3.prototype.felder=function*(){const T=this,D=this.D,R=480,N=1920,d=new Uint8Array(N*N).fill(255);
 for(const f of this.fuss){if(f.c<-R||f.a>R||f.d<-R||f.b>R)continue;const P=f.P,n=P.length;for(let j=Math.max(0,Math.floor((f.b+R)*2));j<=Math.min(N-1,(f.d+R)*2);j++){const y=(j+.5)/2-R,X=[];for(let i=0,k=n-1;i<n;k=i++){const p=P[k],q=P[i];if((p[1]>y)!==(q[1]>y))X.push((q[0]-p[0])*(y-p[1])/(q[1]-p[1])+p[0])}X.sort((a,b)=>a-b);for(let i=0;i+1<X.length;i+=2){const a=Math.max(0,Math.ceil((X[i]+R)*2-.5)),b=Math.min(N-1,Math.floor((X[i+1]+R)*2-.5));if(b>=a)d.fill(0,j*N+a,j*N+b+1)}}}
 yield;for(let j=0,o=0;j<N;j++){if(!((j+1)%240))yield;for(let i=0;i<N;i++,o++){let v=d[o],q;if(!v)continue;if(i&&(q=d[o-1]+5)<v)v=q;if(j){if((q=d[o-N]+5)<v)v=q;if(i&&(q=d[o-N-1]+7)<v)v=q;if(i<N-1&&(q=d[o-N+1]+7)<v)v=q}d[o]=v}}yield;
 for(let j=N-1,o=N*N-1;j>=0;j--){if(!((j+1)%240))yield;for(let i=N-1;i>=0;i--,o--){let v=d[o],q;if(!v)continue;if(i<N-1&&(q=d[o+1]+5)<v)v=q;if(j<N-1){if((q=d[o+N]+5)<v)v=q;if(i<N-1&&(q=d[o+N+1]+7)<v)v=q;if(i&&(q=d[o+N-1]+7)<v)v=q}d[o]=v}}yield;
 this.hausab=(x,y)=>{const u=(x+R)*2-.5,v=(y+R)*2-.5;if(!(u>0&&v>0&&u<N-1&&v<N-1))return 25;const i=u|0,j=v|0,f=u-i,g=v-j,o=j*N+i;return((d[o]*(1-f)+d[o+1]*f)*(1-g)+(d[o+N]*(1-f)+d[o+N+1]*f)*g)*.1-.25};
 const M=960,b=new Uint8Array(M*M),rund=(x,y,r,w)=>{const a=x+R,c=y+R;for(let j=Math.max(0,Math.floor(c-r));j<=Math.min(M-1,c+r);j++)for(let i=Math.max(0,Math.floor(a-r));i<=Math.min(M-1,a+r);i++)if(b[j*M+i]<w&&Math.hypot(i+.5-a,j+.5-c)<=r)b[j*M+i]=w};
 for(const s of D.S){if(s[0]>4&&s[0]!==7)continue;const p=s[5],w=s[0]===7?1.9:s[1]/20;for(let i=0;i+3<p.length;i+=2){const ax=p[i]/10,ay=p[i+1]/10,dx=p[i+2]/10-ax,dy=p[i+3]/10-ay,l=Math.hypot(dx,dy);if(Math.min(Math.abs(ax),Math.abs(ax+dx))>R+20&&Math.sign(ax)===Math.sign(ax+dx)||Math.min(Math.abs(ay),Math.abs(ay+dy))>R+20&&Math.sign(ay)===Math.sign(ay+dy))continue;for(let r=0;r<=l;r+=.8){const x=ax+dx*r/l,y=ay+dy*r/l;if(Math.abs(x)>R+8||Math.abs(y)>R+8)continue;rund(x,y,w+1.4,1);rund(x,y,w+.1,2)}}}for(const p of this.portale)for(let r=p.a0;r<p.a0+p.l+1;r+=1)for(let q=-p.re;q<=p.li;q+=1)rund(p.x+Math.cos(p.w)*r-Math.sin(p.w)*q,p.y+Math.sin(p.w)*r+Math.cos(p.w)*q,1.2,2);
 this.bahn=(x,y)=>{const i=Math.floor(x+R),j=Math.floor(y+R);return i<0||j<0||i>=M||j>=M?0:b[j*M+i]&3};const bm=new Uint8Array(M*M);this.baumda=(x,y)=>{for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const a=Math.floor(x+R)+i,c=Math.floor(y+R)+j;if(a>=0&&c>=0&&a<M&&c<M)bm[c*M+a]=1}};this.baum=(x,y)=>{const i=Math.floor(x+R),j=Math.floor(y+R);return i<0||j<0||i>=M||j>=M?0:bm[j*M+i]};
 const K=140,h=new Float32Array(K*K).fill(-1e9);this.dachMax=-1e9;for(const f of this.fuss.concat(this.hoch3)){if(Math.hypot((f.a+f.c)/2,(f.b+f.d)/2)<700)this.dachMax=Math.max(this.dachMax,f.t);const P=f.P,g=7;for(let j=Math.max(0,Math.floor((f.b-g)/10+70));j<=Math.min(K-1,(f.d+g)/10+70);j++)for(let i=Math.max(0,Math.floor((f.a-g)/10+70));i<=Math.min(K-1,(f.c+g)/10+70);i++){if(h[j*K+i]>=f.t)continue;const x=(i-69.5)*10,y=(j-69.5)*10;let nah=inP(P,x,y);for(let q=0,l=P.length-1;q<P.length&&!nah;l=q++){const a=P[l],b=P[q],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));if(Math.hypot(a[0]+dx*t-x,a[1]+dy*t-y)<9.5)nah=true}if(nah)h[j*K+i]=f.t}}
 this.dach=(x,y)=>{const i=Math.floor(x/10+70),j=Math.floor(y/10+70);return i<0||j<0||i>=K||j>=K?T.H(x,y):Math.max(T.H(x,y),h[j*K+i])}};
/* ---------- Bäume ---------- */
const baumFein=(t,s,mittel)=>{const n=new Netz(900),G=[92,74,58],W=[255,255,255];let q=s*7+3;const R=()=>{q=(q*16807)%2147483647;return q/2147483647};
 if(t==="tanne"){n.s(0,0,-.3,8,.20,.05,6,G,31);const L=mittel?6:9;for(let k=0;k<L;k++){const z=.9+k*(mittel?1.45:.98),r=2.45*(1-k/L*.86),h=2.0-k*.07,m=(mittel?7:11)-Math.floor(k*.5);for(let i=0;i<m;i++){const w=(i+R()*.5)/m*6.2832+k*.7,d=6.2832/m*.62,rr=r*(.82+R()*.34),c=Math.cos(w),y=Math.sin(w),a=[0,0,z+h],b=[Math.cos(w-d)*rr*.72,Math.sin(w-d)*rr*.72,z+.28],e=[c*rr,y*rr,z-.18-R()*.25],f=[Math.cos(w+d)*rr*.72,Math.sin(w+d)*rr*.72,z+.28];n.d(a,b,e,W,30);n.d(a,e,f,W,30)}}n.s(0,0,9.2,10,.16,.001,5,W,30)}
 else if(t==="kahl"){n.s(0,0,-.4,2.6,.30,.22,7,W,31);n.s(0,0,2.6,5,.22,.12,6,W,31);const ast=(a,l,r,w,st,d)=>{const e=[a[0]+Math.cos(w)*Math.cos(st)*l,a[1]+Math.sin(w)*Math.cos(st)*l,a[2]+Math.sin(st)*l],p=[-Math.sin(w)*r,Math.cos(w)*r,0],o=[-Math.cos(w)*Math.sin(st)*r,-Math.sin(w)*Math.sin(st)*r,Math.cos(st)*r],k=.34,P=(c,f,m)=>[c[0]+(p[0]*Math.cos(f)+o[0]*Math.sin(f))*m,c[1]+(p[1]*Math.cos(f)+o[1]*Math.sin(f))*m,c[2]+(p[2]*Math.cos(f)+o[2]*Math.sin(f))*m];for(let i=0;i<3;i++){const f=i*2.0944,g=f+2.0944;n.v(P(a,g,1),P(a,f,1),P(e,f,k),P(e,g,k),W,31)}if(d)for(let i=0;i<(d>1?4:5);i++){const f=.35+.17*i+R()*.08;ast([a[0]+(e[0]-a[0])*Math.min(1,f),a[1]+(e[1]-a[1])*Math.min(1,f),a[2]+(e[2]-a[2])*Math.min(1,f)],l*(.62-.07*i)*(.8+R()*.4),r*(.62-.06*i),w+(i%2?1:-1)*(.5+R()*.7),Math.min(1.45,st+(R()-.35)*.6),d-1)}};for(let i=0;i<7;i++)ast([0,0,1.9+i*.42],3.3-i*.18+R()*.5,.125-.008*i,i*2.4+R()*.6,.62+R()*.45,mittel?1:2);ast([0,0,4.6],3.4,.12,1,1.4,mittel?1:2)}
 else if(t==="laub"){n.s(0,0,-.3,3.2,.24,.15,7,G,31);for(let i=0;i<13;i++){const w=i*2.4,h=i/12,r=1.75*Math.sin(.5+h*2.1);n.o(Math.cos(w)*r,Math.sin(w)*r,3+h*4.1,1.15+R()*.55,1.15+R()*.55,1.05+R()*.4,8,6,W,30)}}else return null;return n};
const nachAbstand=L=>{const n=L.length/8,O=Array.from({length:n},(_,i)=>i),D=O.map(i=>Math.hypot(L[i*8],L[i*8+1]));O.sort((a,b)=>D[a]-D[b]);const F=new Float32Array(L.length);O.forEach((i,k)=>{for(let j=0;j<8;j++)F[k*8+j]=L[i*8+j]});return{L:F,z:n,ab:Float32Array.from(O,i=>D[i])}};
const baumNetz=(t,s)=>{if(t==="hecke"){const n=new Netz(200),W=[255,255,255];const Q=[[-.38,-.1],[-.43,.55],[-.36,1.08],[-.18,1.24],[.18,1.24],[.36,1.08],[.43,.55],[.38,-.1]];for(let i=0;i<7;i++){const[a,b]=Q[i],[c,d]=Q[i+1],l=Math.hypot(c-a,d-b),ny=-(d-b)/l*-1,nz=(c-a)/l,P=(x,y,z)=>n.e(x,y,z,0,-Math.abs(ny)*(a+c<0?1:-1),Math.max(.05,nz),0,0,W,32);P(1.02,a,b);P(1.02,c,d);P(-1.02,c,d);P(1.02,a,b);P(-1.02,c,d);P(-1.02,a,b)}for(const s of[-1,1])for(let i=1;i<7;i++)n.d([s*1.02,Q[0][0],Q[0][1]],[s*1.02,Q[i+(s>0?1:0)][0],Q[i+(s>0?1:0)][1]],[s*1.02,Q[i+(s>0?0:1)][0],Q[i+(s>0?0:1)][1]],W,32);return n}if(t==="zaun"){const n=new Netz(300),W=[255,255,255];n.k(.95,1.05,-.05,.05,-.2,1.12,W,31);const q=(x0,x1,z0,z1,y)=>{n.v([x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1],W,31);n.v([x1,y+.03,z0],[x0,y+.03,z0],[x0,y+.03,z1],[x1,y+.03,z1],W,31)};for(const z of[.28,.86])q(-1,1,z,z+.08,-.02);for(let i=0;i<11;i++)q(-.97+i*.185,-.86+i*.185,.08,1.05,.015);return n}const n=new Netz(300),G=[96,78,62],W=[255,255,255];if(t==="tanne"){n.s(0,0,-.3,1.5,.22,.18,4,[84,64,50]);for(const[z,r,h]of[[.9,2.5,4.2],[3.4,2.0,4.0],[6.2,1.4,3.8]])n.s(0,0,z,z+h,r,.001,7,W,30)}
 else if(t==="kahl"){n.s(0,0,-.4,4,.30,.18,4,W,31);let q=s*7+3;const R=()=>{q=(q*16807)%2147483647;return q/2147483647},ast=(a,l,r,w,st,d)=>{const e=[a[0]+Math.cos(w)*Math.cos(st)*l,a[1]+Math.sin(w)*Math.cos(st)*l,a[2]+Math.sin(st)*l],p=[-Math.sin(w)*r,Math.cos(w)*r,0];n.d([a[0]+p[0],a[1]+p[1],a[2]],[a[0]-p[0],a[1]-p[1],a[2]],e,W,31);n.d([a[0],a[1],a[2]+r],[a[0],a[1],a[2]-r],e,W,31);if(d)for(let i=0;i<3;i++){const f=.45+.25*i;ast([a[0]+(e[0]-a[0])*f,a[1]+(e[1]-a[1])*f,a[2]+(e[2]-a[2])*f],l*(.62-.1*i),r*.6,w+(R()-.5)*2.2,st+(R()-.4)*.8,d-1)}};for(let i=0;i<7;i++)ast([0,0,2.6+i*.32],3.8-i*.14,.13,i*2.4+R(),.75+R()*.45,1);ast([0,0,3.6],4.4,.15,1,1.45,1)}
 else if(t==="palme"){for(let i=0;i<4;i++)n.s(i*.12,0,i*2.1-.3,i*2.1+2.1,.24-.02*i,.22-.02*i,5,[134,110,84]);for(let i=0;i<9;i++){const w=i/9*6.2832,c=Math.cos(w),s=Math.sin(w),z=8.2,a=[.4,0,z],b=[.4+c*1.7-s*.42,s*1.7+c*.42,z+.7],d=[.4+c*1.7+s*.42,s*1.7-c*.42,z+.7],e=[.4+c*3.3,s*3.3,z-.6];n.d(a,d,b,W,30);n.d(b,d,e,W,30)}}
 else if(t==="zypresse"){n.o(0,0,4.6,.95,.95,4.7,6,5,W,30)}else if(t==="busch"){n.o(0,0,.6,1.3,1.2,.9,6,4,W,30)}
 else if(t==="akazie"){n.s(0,0,-.3,3.6,.2,.14,4,G);for(let i=0;i<4;i++){const w=i*1.57;n.d([0,.08,2.6],[0,-.08,2.6],[Math.cos(w)*2,Math.sin(w)*2,4.6],G)}n.o(0,0,5,3.4,3.2,.9,8,4,W,30)}
 else{n.s(0,0,-.3,2.6,.24,.18,4,G);n.o(-.9,.3,4.2,1.9,1.8,1.8,6,4,W,30);n.o(1,-.3,4.4,1.8,1.9,1.7,6,4,W,30);n.o(.1,.2,6.1,2.0,2.0,1.9,6,4,W,30)}return n};
/* dieselben Bäume mit wenigen Dreiecken */
const baumLeicht=(t,s)=>{const n=new Netz(120),G=[96,78,62],W=[255,255,255],st=(h,r,F,a=0)=>{n.d([-r,0,-.4],[r,0,-.4],[0,0,h],F,a);n.d([0,r,-.4],[0,-r,-.4],[0,0,h],F,a)};if(t==="tanne"){for(const[z,r,h]of[[.8,2.4,5.2],[4.2,1.7,5.8]])n.s(0,0,z,z+h,r,.001,5,W,30)}
 else if(t==="kahl"){st(8.6,.30,W,31);let q=s*7+3;const R=()=>{q=(q*16807)%2147483647;return q/2147483647};for(let i=0;i<11;i++){const w=i*2.4+R(),e=.55+R()*.6,l=3.6-i*.12,z=2.4+i*.34,x=Math.cos(w)*Math.cos(e)*l,y=Math.sin(w)*Math.cos(e)*l,p=[-Math.sin(w)*.17,Math.cos(w)*.17];n.d([p[0],p[1],z],[-p[0],-p[1],z],[x,y,z+Math.sin(e)*l],W,31)}}
 else if(t==="palme"){st(8.4,.34,[134,110,84]);for(let i=0;i<9;i++){const w=i/9*6.2832,c=Math.cos(w),q=Math.sin(w),z=8.2,b=[c*1.7-q*.42,q*1.7+c*.42,z+.7],d=[c*1.7+q*.42,q*1.7-c*.42,z+.7],e=[c*3.3,q*3.3,z-.6];n.d([0,0,z],d,b,W,30);n.d(b,d,e,W,30)}}
 else if(t==="zypresse")n.o(0,0,4.6,.95,.95,4.7,5,4,W,30);else if(t==="busch")n.o(0,0,.6,1.3,1.2,.9,5,3,W,30);
 else if(t==="akazie"){st(5,.3,G);n.o(0,0,5,3.4,3.2,.9,7,3,W,30)}
 else{st(5,.34,G);n.o(-.7,.3,4.5,2.1,2.0,2.0,5,3,W,30);n.o(.7,-.2,5.6,2.1,2.1,2.2,5,3,W,30)}return n};
Welt3.prototype.baeume=function(){const T=this,D=this.D,art=this.kl.art,A={},R=rng(31),hoch=this.kl.hoch||20,setz=(x,y,h,k)=>{if(Math.abs(x)<470&&Math.abs(y)<470){if(T.hausab(x,y)<1.5||T.bahn(x,y))return;T.baumda(x,y)}const s=R(),t=art(s,k),v=R();let n=t;if(t==="kahl")n="kahl"+Math.floor(v*3);if(!T.leicht&&(t==="kahl"||t==="tanne"||t==="laub")&&Math.hypot(x,y)<250)n=n+(Math.hypot(x,y)<105?"+":"-");const L=A[n]=A[n]||[],z=T.H(x,y);const f=t==="tanne"?[(38+v*16)*1.25/255,(76+v*20)*1.25/255,(52+v*8)*1.25/255]:t==="kahl"?[(112+v*18)/255,(96+v*14)/255,(84+v*10)/255]:t==="palme"?[.40,.58,.31]:t==="zypresse"?[.20,.34,.22]:t==="busch"?[(98+v*20)/255,(112+v*16)/255,.27]:t==="akazie"?[(108+v*20)/255,(128+v*14)/255,.27]:k?[(62+v*24)/255,(106+v*22)/255,(52+v*10)/255]:[(86+v*40)/255,(130+v*26)/255,(60+v*12)/255];const mass={tanne:10,palme:9,zypresse:9.3,busch:1.6,akazie:6,laub:8}[t]||7.4;L.push(x,y,z,Math.min(k?h:h,t==="busch"?2.2:h)/mass,R()*6.28,f[0],f[1],f[2])};
 /* Wald */
 const st=[[0,420,8],[420,1060,14]];for(const[r0,r1,d]of st)for(let y=-r1;y<r1;y+=d)for(let x=-r1;x<r1;x+=d){const a=x+(R()-.5)*d*.9,b=y+(R()-.5)*d*.9,r=Math.hypot(a,b);if(r<r0||r>=r1)continue;const k=T.klasse(a,b);if(k===10)setz(a,b,hoch*(.62+R()*.5)*(d>10?1.15:1),1);else if(k===150&&R()<.35)setz(a,b,4+R()*2,0);else if((k===120||k===140)&&R()<(k===120?.10:.05))setz(a,b,6+R()*8,0);else if((k===30||k===0)&&R()<.004)setz(a,b,8+R()*7,0);else if((k===80)&&R()<.012)setz(a,b,6+R()*6,0)}
 /* Gärten und Alleen */
 for(const h of D.H){if(!h[10])continue;const x=h[5]/10,y=h[6]/10;if(Math.hypot(x,y)>560||h[0]===5||h[0]===6)continue;const k=h[0]===4||h[0]===10?1:3;for(let j=0;j<k;j++){if(R()>this.kl.garten*.85)continue;const w=R()*6.28,q=h[8]/20+3+R()*9,a=x+Math.cos(w)*q,b=y+Math.sin(w)*q,c=T.klasse(a,b);if(c===210||c===220||c===40)continue;setz(a,b,R()<.35?2.2+R()*1.6:4+R()*6,0)}}
 if(!this.leicht&&this.dicht<.3){const HE=A.hecke=[],ZA=A.zaun=[];for(const h of D.H){if(!h[10]||h[0]>1&&h[0]!==10)continue;const x=h[5]/10,y=h[6]/10;if(Math.hypot(x,y)>300||h[8]*h[9]>42000)continue;const q=R();if(q<.22)continue;const ro=h[7]/1000,c=Math.cos(ro),s=Math.sin(ro),a=h[8]/20+3.5+R()*4,b=h[9]/20+3.5+R()*5,li=q<.66?HE:ZA,tor=Math.floor(R()*4),f=.86+R()*.28;for(let k=0;k<4;k++){const l=k%2?b:a,o=k%2?a:b,m=Math.floor(l*2/2);for(let i=0;i<m;i++){if(k===tor&&Math.abs(i-m/2)<1.6)continue;const u=(i+.5)*2-m,e=k<2?1:-1,px=k%2?e*o:u,py=k%2?u:e*o,X=x+px*c-py*s,Y=y+px*s+py*c;if(T.hausab(X,Y)<1.5||T.bahn(X,Y)||T.bahn(X+1,Y)||T.bahn(X,Y+1)||T.bahn(X-1,Y)||T.bahn(X,Y-1))continue;const kl=T.klasse(X,Y);if(kl===210||kl===220||kl===40||kl===20)continue;T.baumda(X,Y);li.push(X,Y,T.H(X,Y),li===HE?.9+R()*.16:1,ro+(k%2?1.5708:0),...(li===HE?[.20*f,.29*f,.15*f]:f<1?[.44,.33,.24]:[.60,.60,.58]))}}}}
 if(this.dicht>.12)for(const l of this.lampen){const x=l[0]+(l[0]-l[3])*.25,y=l[1]+(l[1]-l[4])*.25;if(R()<.45*this.kl.garten*1.6&&Math.hypot(x,y)<600&&T.klasse(x+3,y+3)!==220)setz(x+2,y+2,6+R()*4,0)}
 if(this.leicht){/* höchstens 3600 Bäume, die nächsten; geordnet wie die Häuser */let B=[];for(const[t,L]of Object.entries(A))for(let i=0;i<L.length;i+=8)B.push([Math.hypot(L[i],L[i+1]),t,L.slice(i,i+8)]);B.sort((a,b)=>a[0]-b[0]);B=B.slice(0,3600);
  this.bn=Object.keys(A).map(t=>{const Q=B.filter(b=>b[1]===t).map(b=>[b[0]<SEKNAH?-1:sektor(b[2][0],b[2][1]),b[2]]).sort((a,b)=>a[0]-b[0]),L=new Float32Array(Q.length*8),hs=[];let k=-1;Q.forEach((q,i)=>{while(k<q[0]){k++;hs.push(i)}L.set(q[1],i*8)});while(k<11){k++;hs.push(Q.length)}hs.push(Q.length);return{n:baumLeicht(t.replace(/\d$/,""),+(/\d$/.exec(t)||[0])[0]),L,z:Q.length,hs}}).filter(b=>b.z);return}
 this.bn=Object.entries(A).map(([t,L])=>({n:(/[+-]$/.test(t)?baumFein(t.replace(/\d?[+-]$/,""),+(/\d/.exec(t)||[1])[0]+1,/-$/.test(t)):baumNetz(t.replace(/\d$/,""),+(/\d$/.exec(t)||[0])[0])),...nachAbstand(L)}))};
/* ---------- Gelände: feines Gitter um den Ort, dann Ringe bis zum Horizont ---------- */
Welt3.prototype.gelaende=function*(){const D=this.D,n=this.nb=new Netz(26000),g=D.NG,d=D.DG,m=(g-1)/2,T=this,hz=(i,j)=>D.hg[Math.max(0,Math.min(g-1,j))*g+Math.max(0,Math.min(g-1,i))]/10,E=(i,j)=>{const nx=-(hz(i+1,j)-hz(i-1,j))/(2*d),ny=-(hz(i,j+1)-hz(i,j-1))/(2*d),l=Math.hypot(nx,ny,1);n.e((i-m)*d,(j-m)*d,hz(i,j),nx/l,ny/l,1/l,0,0,[120,140,90],0)};for(let j=0;j<g-1;j++)for(let i=0;i<g-1;i++){E(i,j);E(i+1,j);E(i+1,j+1);E(i,j);E(i+1,j+1);E(i,j+1)}
 yield;const f=this.nf=new Netz(170000),R=D.ringe,S=D.NS,h=(k,a)=>D.fh[k*S+(a+S)%S],P=(k,a)=>{const w=a/S*6.283185;return[Math.sin(w)*R[k],Math.cos(w)*R[k],h(k,a)-R[k]*R[k]/12742000*.87]},bg=waldgrenze(D.la);const FE=[],NO=[];for(let k=0;k<R.length;k++)for(let a=0;a<S;a++){if(!a&&k%20===19)yield;const kl=D.fk[k*S+a],q=kl&15,mz=h(k,a)+D.h;let F;if(R[k]>5000){const wa=1-sst(bg-260,bg+160,mz);F=q===4?[104,130,148]:q===5||wa<.5?[150,150,152]:q===1?T.farbe(1):mix(T.farbe(q,kl>>4),[86,116,84],.35*sst(5000,20000,R[k]))}else F=q===4?[88,122,146]:T.farbe(q,kl>>4);FE.push(F);const o=P(Math.min(R.length-1,k+1),a),i=P(Math.max(0,k-1),a),l=P(k,a-1),r=P(k,a+1),ax=o[0]-i[0],ay=o[1]-i[1],az=o[2]-i[2],bx=r[0]-l[0],by=r[1]-l[1],bz=r[2]-l[2];let nx=by*az-bz*ay,ny=bz*ax-bx*az,nz=bx*ay-by*ax;const m=Math.hypot(nx,ny,nz)||1;NO.push([nx/m,ny/m,nz/m])}
 yield;const weich=(k,a)=>{const f=[0,0,0];let n=0;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const q=k+i;if(q<0||q>=R.length)continue;const w=i||j?1:3,c=FE[q*S+(a+j+S)%S];f[0]+=c[0]*w;f[1]+=c[1]*w;f[2]+=c[2]*w;n+=w}return[f[0]/n,f[1]/n,f[2]/n]},FW=FE.map((_,i)=>weich(Math.floor(i/S),i%S)),e=(k,a)=>{a=(a+S)%S;const p=P(k,a),i=k*S+a,n=NO[i];f.e(p[0],p[1],p[2],n[0],n[1],n[2],0,0,FW[i],0)};yield;if(this.leicht){/* nach Himmelsrichtung geordnet, damit nur das Blickfeld gezeichnet wird; weit draußen reicht jeder zweite Ring */this.fs=[];const V=24,RK=[];for(let k=0;k<R.length-1;){const q=Math.min(R.length-1,k+(R[k]>6000?2:1));RK.push([k,q]);k=q}for(let v=0;v<V;v++){if(v%6===5)yield;this.fs.push(f.n);for(const[k,q]of RK)for(let a=Math.floor(v*S/V);a<Math.floor((v+1)*S/V);a++){e(k,a);e(k,a+1);e(q,a+1);e(k,a);e(q,a+1);e(q,a)}}this.fs.push(f.n);return}
 for(let k=0;k<R.length-1;k++)for(let a=0;a<S;a++){if(!a&&k%20===19)yield;e(k,a);e(k,a+1);e(k+1,a+1);e(k,a);e(k+1,a+1);e(k+1,a)}};
/* ---------- Zeichnen ---------- */
class Bild3{
 constructor(cv,w){this.cv=cv;this.w=w;this.g=cv.getContext("webgl2",{alpha:true,antialias:true,premultipliedAlpha:true,depth:true});if(!this.g)throw new Error("kein WebGL 2")}
 /* in Schritten bauen; „warte“ heißt: die Grafikeinheit übersetzt noch die Programme */
 *bauen(){const g=this.g,w=this.w,PX=g.getExtension("KHR_parallel_shader_compile"),AL=[];
  const pr=(v,f,D=[])=>{const d=q=>q.replace("#version 300 es\n","#version 300 es\n"+D.map(x=>"#define "+x+"\n").join("")),p=g.createProgram(),S=[[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]].map(([t,q])=>{const s=g.createShader(t);g.shaderSource(s,d(q));g.compileShader(s);g.attachShader(p,s);return s});g.linkProgram(p);const o={p,u:{},S};AL.push(o);return o};
  const le=this.leicht=w.leicht;
  if(le){this.pn=pr(VSL,FSL,["BODEN"]);this.pf=pr(VSL,FSL,["FERN"]);this.ph=pr(VSL,FSL,["HAUS"]);this.pb=pr(VSL,FSL,["INST"])}
  else{this.pn=pr(VS3,FS3,["BODEN","NAH"]);this.pf=pr(VS3,FS3,["BODEN","FERN"]);this.ph=pr(VS3,FS3);this.pb=pr(VS3,FS3,["INST"]);this.ps=pr(VSS,FSS);this.psi=pr(VSS,FSS,["INST"])}this.pp=pr(VSP,FSP);this.drei=!le&&Wolken.kann(g);this.pz=pr(VSN,FSN,this.drei?["HIMMEL"]:[]);if(!le)this.pg=pr(VS3,FS3,["GLAS"]);if(this.drei){this.pw=pr(VSV,FSW);this.pr3=pr(VSV,FSR);this.pst=pr(VSST,FSST)}
  if(PX)for(let k=0;k<1500&&!g.isContextLost()&&AL.some(o=>!g.getProgramParameter(o.p,PX.COMPLETION_STATUS_KHR));k++)yield"warte";
  for(const o of AL){if(!g.getProgramParameter(o.p,g.LINK_STATUS))throw new Error("Grafik: "+(o.S.map(s=>g.getShaderInfoLog(s)).join(" ")+" "+g.getProgramInfoLog(o.p)).trim().slice(0,300));for(let i=0;i<g.getProgramParameter(o.p,g.ACTIVE_UNIFORMS);i++){const n=g.getActiveUniform(o.p,i).name;o.u[n]=g.getUniformLocation(o.p,n)}o.S.forEach(s=>g.deleteShader(s));o.S=null;yield}
  this.dreiecke=(w.nh.n+w.nb.n+w.nf.n+w.bn.reduce((s,b)=>s+b.n.n*b.z,0))/3;
  /* was in der Grafikeinheit liegt, braucht der Arbeitsspeicher nicht noch einmal */
  const leer=n=>{n.b=n.f=n.i=n.u=null},weg=c=>{c.width=c.height=0};
  this.vh=this.netz(w.nh);leer(w.nh);yield;this.vb=this.netz(w.nb);leer(w.nb);this.vf=this.netz(w.nf);leer(w.nf);yield;this.vt=w.bn.map(b=>{const v=this.netz(b.n),q=v.q=g.createBuffer();leer(b.n);v.hs=b.hs;g.bindVertexArray(v.a);g.bindBuffer(g.ARRAY_BUFFER,q);g.bufferData(g.ARRAY_BUFFER,b.L,g.STATIC_DRAW);for(const[l,o]of[[5,0],[6,16]]){g.enableVertexAttribArray(l);g.vertexAttribPointer(l,4,g.FLOAT,false,32,o);g.vertexAttribDivisor(l,1)}v.z=b.z;v.ab=b.ab;if(!this.leicht){v.L=b.L;v.M=new Float32Array(b.L.length);v.q2=g.createBuffer()}b.L=null;return v});yield;
  for(const[n,G]of[["tB",w.g1],["tB2",w.g2]]){this[n]=this.tex(G.cv);weg(G.cv);yield;this[n==="tB"?"tM":"tM2"]=this.tex(G.mv);weg(G.mv);yield}w.g1=w.g2=null;
  const N=new Uint8Array(65536);for(let i=0;i<65536;i++)N[i]=Math.max(0,Math.min(255,(NOI[i]-.5)*430+128));this.tN=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.tN);g.texImage2D(g.TEXTURE_2D,0,g.R8,256,256,0,g.RED,g.UNSIGNED_BYTE,N);g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  {/* feines Rauschen mit Verkleinerungen: flimmert in der Ferne nicht */const R=rng(5),Q=new Uint8Array(512*512*4);for(let i=0;i<Q.length;i++)Q[i]=R()*256;const te=(n,d,wr,mip)=>{const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,n,n,0,g.RGBA,g.UNSIGNED_BYTE,d);if(mip)g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,mip?g.LINEAR_MIPMAP_LINEAR:g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,wr);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,wr);const x=g.getExtension("EXT_texture_filter_anisotropic");if(x&&mip)g.texParameterf(g.TEXTURE_2D,x.TEXTURE_MAX_ANISOTROPY_EXT,4);return t};this.tR=te(512,Q,g.REPEAT,1);yield;if(w.wege){this.tW=te(w.wegN,w.wege,g.CLAMP_TO_EDGE,0);w.wege=null}yield}
  this.fr=new Uint8Array(512*512);this.tF=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.tF);g.texImage2D(g.TEXTURE_2D,0,g.R8,512,512,0,g.RED,g.UNSIGNED_BYTE,this.fr);for(const[a,b]of[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,a,b);
  if(!le)this.karte();this.sk="";
  if(this.drei){/* Wolken und Himmel in 3D */const v=g.createVertexArray();this.wo=new Wolken(g,matchMedia("(pointer: coarse)").matches?3072:4096);yield*this.wo.bauen(this.pr3,this.pw,v);this.tL=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.tL);g.texStorage2D(g.TEXTURE_2D,1,g.RGBA16F,LB,LH);for(const[a,b]of[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,a,b);
   const S=sternliste();this.sn=S.length/5;this.vs=g.createVertexArray();g.bindVertexArray(this.vs);this.qs=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.qs);const B=new Float32Array(S.length+25);B.set(S);g.bufferData(g.ARRAY_BUFFER,B,g.DYNAMIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,3,g.FLOAT,false,20,0);g.enableVertexAttribArray(1);g.vertexAttribPointer(1,2,g.FLOAT,false,20,12);g.bindVertexArray(null);yield}
  this.mo={};this.pv=g.createVertexArray();g.bindVertexArray(this.pv);const e=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,e);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);this.pq=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.pq);for(const l of[1,2,3]){g.enableVertexAttribArray(l);g.vertexAttribPointer(l,4,g.FLOAT,false,48,(l-1)*16);g.vertexAttribDivisor(l,1)}g.bindVertexArray(null)}
 netz(n){const g=this.g,a=g.createVertexArray(),b=g.createBuffer();g.bindVertexArray(a);g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,new Uint8Array(n.b,0,n.n*32),g.STATIC_DRAW);for(const[l,z,t,o,nr]of[[0,3,g.FLOAT,0,0],[1,3,g.BYTE,12,1],[2,2,g.FLOAT,16,0],[3,4,g.UNSIGNED_BYTE,24,1],[4,4,g.UNSIGNED_BYTE,28,1]]){g.enableVertexAttribArray(l);g.vertexAttribPointer(l,z,t,!!nr,32,o)}g.bindVertexArray(null);return{a,b,n:n.n}}
 tex(c){const g=this.g,t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,c);g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);const x=this.leicht?null:g.getExtension("EXT_texture_filter_anisotropic");if(x)g.texParameterf(g.TEXTURE_2D,x.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,g.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));return t}
 /* geräumte Straße: weicher Fleck in die Karte */
 kamera(k,W,H){const ca=Math.cos(k.az),sa=Math.sin(k.az),cp=Math.cos(k.ne),sp=Math.sin(k.ne),f=[sa*cp,ca*cp,-sp],r=[ca,-sa,0],u=[sa*sp,ca*sp,cp],c=[k.x-f[0]*k.d,k.y-f[1]*k.d,k.z-f[2]*k.d],mi=this.w.H(c[0],c[1])+6;if(c[2]<mi)c[2]=mi;const F=k.F,n=Math.max(2,k.d*.02),fr=260000,V=new Float32Array([r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-(r[0]*c[0]+r[1]*c[1]+r[2]*c[2]),-(u[0]*c[0]+u[1]*c[1]+u[2]*c[2]),f[0]*c[0]+f[1]*c[1]+f[2]*c[2],1]),P=new Float32Array([2*F/W,0,0,0,0,2*F/H,0,0,-(2*k.cx/W-1),-(1-2*k.cy/H),-(fr+n)/(fr-n),-1,0,0,-2*fr*n/(fr-n),0]);this.VP=mal4(P,V);this.c=c;this.re=r;this.ho=u;this.vo=f;this.W=W;this.Hh=H;return this.VP}
 /* Punkt der Welt im Bild: [x, y, Tiefe] oder null, wenn hinter der Kamera */
 punkt(x,y,z){const m=this.VP,w=m[3]*x+m[7]*y+m[11]*z+m[15];if(w<=.1)return null;return[(( m[0]*x+m[4]*y+m[8]*z+m[12])/w*.5+.5)*this.W,(.5-(m[1]*x+m[5]*y+m[9]*z+m[13])/w*.5)*this.Hh,w]}
 karte(){const g=this.g;this.tS=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.tS);g.texStorage2D(g.TEXTURE_2D,1,g.DEPTH_COMPONENT24,this.sN=Math.min(3072,g.getParameter(g.MAX_TEXTURE_SIZE)),this.sN);for(const[a,b]of[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE],[g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE],[g.TEXTURE_COMPARE_FUNC,g.LEQUAL]])g.texParameteri(g.TEXTURE_2D,a,b);this.fS=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.fS);g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,this.tS,0);g.bindFramebuffer(g.FRAMEBUFFER,null)}
 /* Schattenkarte: Ausschnitt in festen Stufen und auf ganze Punkte gerastet, damit beim Drehen und Zoomen nichts springt oder flimmert */
 schatten(k,s,h){if(h&&!this.fH){const f=this.fS,t=this.tS,n=this.sN;this.sN=Math.min(2048,n);this.karte();this.hN=this.sN;this.fH=this.fS;this.tH=this.tS;this.fS=f;this.tS=t;this.sN=n}const g=this.g,N=h?this.hN:this.sN,W=k.d*1.05+60;let st=this.sSt??-99;const w0=70*Math.pow(1.3,st);if(W>w0||W<w0/1.45)st=Math.ceil(Math.log(W*1.08/70)/Math.log(1.3));this.sSt=st;const R=70*Math.pow(1.3,st),l=Math.hypot(s[0],s[1])||1,r=[s[1]/l,-s[0]/l,0],u=[s[1]*r[2]-s[2]*r[1],s[2]*r[0]-s[0]*r[2],s[0]*r[1]-s[1]*r[0]],Z=900,z=Math.round(this.w.H(0,0)),gr=R/4,x=Math.round(k.x/gr)*gr,y=Math.round(k.y/gr)*gr,te=2*R/N,a=Math.round((r[0]*x+r[1]*y+r[2]*z)/te)*te,b=Math.round((u[0]*x+u[1]*y+u[2]*z)/te)*te;
  const L=new Float32Array([r[0]/R,u[0]/R,-s[0]/Z,0,r[1]/R,u[1]/R,-s[1]/Z,0,r[2]/R,u[2]/R,-s[2]/Z,0,-a/R,-b/R,(s[0]*x+s[1]*y+s[2]*z)/Z,1]),key=[x,y,st,s.map(v=>v.toFixed(3))].join();if(h)this.LH=L;else{if(key===this.sk)return;this.sk=key;this.LP=L}g.bindFramebuffer(g.FRAMEBUFFER,h?this.fH:this.fS);g.viewport(0,0,N,N);g.clear(g.DEPTH_BUFFER_BIT);g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(1.6,3);g.useProgram(this.ps.p);g.uniformMatrix4fv(this.ps.u.LP,false,L);g.bindVertexArray(this.vh.a);g.drawArrays(g.TRIANGLES,0,this.vh.n);g.useProgram(this.psi.p);g.uniformMatrix4fv(this.psi.u.LP,false,L);const bis=Math.hypot(x,y)+R*1.45+12;for(const v of this.vt){let n=v.z;if(v.ab){let lo=0,hi=v.z;while(lo<hi){const m=(lo+hi)>>1;v.ab[m]<bis?lo=m+1:hi=m}n=lo}if(!n)continue;g.bindVertexArray(v.a);g.bindBuffer(g.ARRAY_BUFFER,v.q);this.inst(0);g.drawArraysInstanced(g.TRIANGLES,0,v.n,n)}g.disable(g.POLYGON_OFFSET_FILL);g.bindFramebuffer(g.FRAMEBUFFER,null)}
 inst(a){const g=this.g;g.vertexAttribPointer(5,4,g.FLOAT,false,32,a);g.vertexAttribPointer(6,4,g.FLOAT,false,32,a+16)}
 /* Häuser, die im Weg stehen, werden wie Glas: ganz nah an der Kamera oder zwischen Kamera und Ereignis */
 glas(k,L){const c=this.c,jetzt=performance.now(),dt=Math.min(.1,(jetzt-(this.gt||jetzt))/1000);this.gt=jetzt;const G=[],z=L.ziel||[0,0,0,0],vx=z[0]-c[0],vy=z[1]-c[1],vz=z[2]-c[2],v2=vx*vx+vy*vy||1;for(const h of this.w.hr){const dx=h.x-c[0],dy=h.y-c[1],q=Math.hypot(dx,dy)-h.r;let soll=1;if(q<L.nahD){const a=Math.hypot(Math.max(0,q),Math.max(0,c[2]-h.o));if(a<L.nahD*(h.al<1?.60:.52))soll=.07}if(soll===1&&z[3]>.3){const t=(dx*vx+dy*vy)/v2,e=Math.abs(dx*vy-dy*vx)/Math.sqrt(v2),m=h.r/Math.sqrt(v2);if(t>.02&&t<.96&&e<h.r*.85+1.5&&c[2]+vz*Math.min(1,t+m*.8)<h.o+1)soll=.16}if(h.al!==soll){const d=dt*3.2;h.al=Math.abs(soll-h.al)<d?soll:h.al+Math.sign(soll-h.al)*d}if(h.al<.995)G.push(h)}return G}
 /* Flächen zum Zeichnen: ms-fach geglättet, danach Farbe und Tiefe für die Nachbearbeitung */
 flaechen(w,h){const g=this.g;if(this.fbw===w&&this.fbh===h)return;this.fbw=w;this.fbh=h;const weg=t=>t&&g.deleteTexture(t),te=(f,b,c,q)=>{const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texStorage2D(g.TEXTURE_2D,1,f,b,c);for(const[a,v]of[[g.TEXTURE_MIN_FILTER,q],[g.TEXTURE_MAG_FILTER,q],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,a,v);return t};[this.fc,this.fz,this.ta,this.tb].forEach(weg);const hw=(w>>1)+1,hh=(h>>1)+1;this.fc=te(g.RGBA8,w,h,g.LINEAR);this.fz=te(g.DEPTH_COMPONENT24,w,h,g.NEAREST);this.ta=te(g.RGBA8,hw,hh,g.NEAREST);this.tb=te(g.RGBA8,hw,hh,g.NEAREST);
  const fb=(n,L)=>{const f=this[n]||(this[n]=g.createFramebuffer());g.bindFramebuffer(g.FRAMEBUFFER,f);for(const[a,t]of L)g.framebufferTexture2D(g.FRAMEBUFFER,a,g.TEXTURE_2D,t,0)};fb("fb",[[g.COLOR_ATTACHMENT0,this.fc],[g.DEPTH_ATTACHMENT,this.fz]]);fb("fa",[[g.COLOR_ATTACHMENT0,this.ta]]);fb("fd",[[g.COLOR_ATTACHMENT0,this.tb]]);
  /* Speicher schonen: bei sehr vielen Bildpunkten reicht zweifache Glättung */const M=[...(g.getInternalformatParameter(g.RENDERBUFFER,g.RGBA8,g.SAMPLES)||[4])].sort((a,b)=>a-b),ziel=w*h>2.3e6?2:4;this.ms=M.find(m=>m>=ziel)||M[M.length-1]||0;for(const r of this.rb||[])g.deleteRenderbuffer(r);this.rb=[g.createRenderbuffer(),g.createRenderbuffer()];if(!this.fm)this.fm=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.fm);[[g.RGBA8,g.COLOR_ATTACHMENT0],[g.DEPTH_COMPONENT24,g.DEPTH_ATTACHMENT]].forEach(([f,a],i)=>{g.bindRenderbuffer(g.RENDERBUFFER,this.rb[i]);g.renderbufferStorageMultisample(g.RENDERBUFFER,this.ms,f,w,h);g.framebufferRenderbuffer(g.FRAMEBUFFER,a,g.RENDERBUFFER,this.rb[i])})}
 /* L: Licht und Wetter; U: Lichtpunkte und Rauch (12 Werte je Stück). this.sc = Anteil der vollen Auflösung (passt sich an, wie schnell das Gerät ist) */
 /* stehendes Bild in höchster Qualität: Durchgang i, jeder um einen Bruchteil eines Bildpunkts versetzt, mit etwas anderer Stelle der Sonnenscheibe und (weich) einem anderen Stück Himmel; der Mittelwert wird gezeigt */
 fein(k,L,U,i,weich=true){const g=this.g,w=this.cv.width,h=this.cv.height,hal=(n,b)=>{let f=1,r=0;while(n>0){f/=b;r+=f*(n%b);n=Math.floor(n/b)}return r};if(this.halb==null)this.halb=!!(g.getExtension("EXT_color_buffer_float")||g.getExtension("EXT_color_buffer_half_float"));
  if(this.halb&&(this.aw!==w||this.ah!==h)){this.flaechen(w,h);if(this.tA)g.deleteTexture(this.tA);this.tA=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.tA);g.texStorage2D(g.TEXTURE_2D,1,g.RGBA16F,w,h);for(const[a,v]of[[g.TEXTURE_MIN_FILTER,g.NEAREST],[g.TEXTURE_MAG_FILTER,g.NEAREST],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,a,v);if(!this.fA)this.fA=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.fA);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,this.tA,0);if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)this.halb=false;g.bindFramebuffer(g.FRAMEBUFFER,null);this.aw=w;this.ah=h}
  if(!this.halb){const q=this.sc;this.sc=1;this.zeichne(k,L,U);this.sc=q;return false}
  const n=i+1,jx=hal(n,2)-.5,jy=hal(n,3)-.5,u=hal(n,5),v=hal(n,7)*6.2832,ho=Math.sqrt(1-u*.93),ra=Math.sqrt(u*.93),r=Math.sqrt(hal(i>>1,3))*.011,p=hal(i>>1,2)*6.2832,S=L.sonne,l=Math.hypot(S[0],S[1])||1,o=[S[1]/l,-S[0]/l,0],q=[S[1]*o[2]-S[2]*o[1],S[2]*o[0]-S[0]*o[2],S[0]*o[1]-S[1]*o[0]],a=Math.cos(p)*r,b=Math.sin(p)*r,s=S.map((x,m)=>x+o[m]*a+q[m]*b),z=Math.hypot(...s);
  this.k0=k;this.F={i,weich,hr:[Math.sin(v)*ra,Math.cos(v)*ra,ho]};const sc=this.sc;this.sc=1;try{this.zeichne(Object.assign({},k,{cx:k.cx+jx*k.W/w,cy:k.cy+jy*k.H/h}),Object.assign({},L,{sonne:s.map(x=>x/z),hims:weich?1:0,fe:.55,hr:this.F.hr}),U)}finally{this.F=null;this.sc=sc}return true}
 /* das fertige Bild (Land) mit dem Himmel von jetzt dahinter auf die Fläche bringen: kostet fast nichts; false, wenn es keines gibt */
 zeig(k){if(!this.halb||this.leicht||!this.tA||this.aw!==this.cv.width||this.ah!==this.cv.height)return false;const g=this.g,u=this.pz.u;g.useProgram(this.pz.p);g.disable(g.DEPTH_TEST);g.disable(g.BLEND);g.bindVertexArray(this.pv);g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,this.aw,this.ah);g.uniform1i(u.f,0);g.uniform1f(u.gang,3);g.uniform2f(u.gz,this.aw,this.ah);if(this.drei&&this.h3)this.himmelU(u,k,0);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.tA);g.drawArrays(g.TRIANGLES,0,3);if(this.drei&&this.h3)this.sterne(k,this.tA,this.aw,this.ah);g.enable(g.DEPTH_TEST);return true}
 /* Himmelsfarben neu (LB × LH, je 4 Kommazahlen) */
 luft(d){const g=this.g;g.bindTexture(g.TEXTURE_2D,this.tL);g.texSubImage2D(g.TEXTURE_2D,0,0,0,LB,LH,g.RGBA,g.FLOAT,d)}
 himmelU(u,k,roh){const g=this.g,H=this.h3,W=this.wo,[A,B,m]=W.bild,z=H.zug;g.uniform1f(u.da,H.da);g.uniform1f(u.roh,roh);if(roh)return;g.uniform4f(u.pr,2*k.F/k.W,2*k.F/k.H,-(2*k.cx/k.W-1),-(1-2*k.cy/k.H));
  g.uniform3fv(u.kr,this.re);g.uniform3fv(u.kh,this.ho);g.uniform3fv(u.kv,this.vo);g.uniform3fv(u.kc,this.c);for(const n of["O","so","mo","mn","sf","gp","gc","bli"])if(u[n])g.uniform3fv(u[n],H[n]);for(const n of["hm","sk","mk","ste","hell","neb","sfr"])if(u[n])g.uniform1f(u[n],H[n]);g.uniform1f(u.wm,m);g.uniform1f(u.bpx,k.W/this.cv.width/k.F);if(u.wz)g.uniform4f(u.wz,A.zug[0]-z[0],A.zug[1]-z[1],B.zug[0]-z[0],B.zug[1]-z[1]);if(H.hell>0&&u["bl[0]"])g.uniform3fv(u["bl[0]"],H.bl);
  [this.tL,A.t,B.t].forEach((t,i)=>{g.activeTexture(g.TEXTURE3+i);g.bindTexture(g.TEXTURE_2D,t)});g.uniform1i(u.tL,3);g.uniform1i(u.w1,4);g.uniform1i(u.w2,5);g.activeTexture(g.TEXTURE0)}
 /* Sterne und Planeten als Punkte dahinter; t: Land mit Deckkraft, darin iw × ih gezeichnet */
 sterne(k,t,iw,ih){const g=this.g,H=this.h3;if(H.ste<.02||H.da<.5||H.neb>.5)return;const u=this.pst.u,w=this.cv.width,h=this.cv.height;g.useProgram(this.pst.p);this.himmelU(u,k,0);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,t);g.uniform1i(u.f,0);g.uniform2f(u.gz,w,h);g.uniform2f(u.gi,iw,ih);g.uniformMatrix4fv(u.VP,false,this.VP);g.uniformMatrix3fv(u.D,false,H.D);g.uniform1f(u.px,Math.max(1.3,w/k.W*1.05));g.uniform1f(u.mag,H.mag);
  if(H.pl){g.bindBuffer(g.ARRAY_BUFFER,this.qs);g.bufferSubData(g.ARRAY_BUFFER,this.sn*20,H.pl);H.pl=null}g.bindVertexArray(this.vs);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE);g.disable(g.DEPTH_TEST);g.drawArrays(g.POINTS,0,this.sn+5);g.disable(g.BLEND)}
 zeichne(k,L,U){L.nahD=k.d*.44;const g=this.g,F=this.F,w=this.cv.width,h=this.cv.height,le=this.leicht;g.enable(g.DEPTH_TEST);g.disable(g.BLEND);g.depthMask(true);this.kamera(k,k.W,k.H);if(L.schatten>.02&&!le)this.schatten(k,L.sonne);else this.LP=this.LP||new Float32Array(16);if(F&&F.weich)this.schatten(k,F.hr,1);
  if(this.frn){this.frn=0;g.bindTexture(g.TEXTURE_2D,this.tF);g.pixelStorei(g.UNPACK_ALIGNMENT,1);g.texSubImage2D(g.TEXTURE_2D,0,0,0,512,512,g.RED,g.UNSIGNED_BYTE,this.fr);g.pixelStorei(g.UNPACK_ALIGNMENT,4)}
  const S0=L.saum,sc=this.sc||1,iw=le?w:Math.max(2,Math.round(w*sc)),ih=le?h:Math.max(2,Math.round(h*sc));if(!le){this.flaechen(w,h);g.bindFramebuffer(g.FRAMEBUFFER,this.fm);L.saum=S0*ih/h}g.viewport(0,0,iw,ih);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  [this.tB,this.tM,this.tB2,this.tM2,this.tN,this.tF,this.tS,this.tR,this.tW,this.tH||this.tS,null,this.tL].forEach((t,i)=>{if(!t)return;g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,t)});g.activeTexture(g.TEXTURE0);
  const H3=this.drei?this.h3:null;if(H3){g.activeTexture(g.TEXTURE10);g.bindTexture(g.TEXTURE_3D,this.wo.n3);g.activeTexture(g.TEXTURE0)}
  const setz=q=>{const u=q.u;g.useProgram(q.p);if(u.VP)g.uniformMatrix4fv(u.VP,false,this.VP);if(u.LP)g.uniformMatrix4fv(u.LP,false,this.LP);["tB","tM","tB2","tM2","tN","tF","tS","tR","tW","tH","n3","tL"].forEach((n,i)=>{if(u[n])g.uniform1i(u[n],i)});if(u.aug)g.uniform3fv(u.aug,this.c);for(const n of["sonne","sonL","p3","p10","licht","dst","himmel","warm"])if(u[n])g.uniform3fv(u[n],L[n]);for(const n of["V","tag","nacht","schnee","nass","t","an","schatten","wolk","nebT","dunkel","blitz","sgr","la","nahD","saum","hims"])if(u[n])g.uniform1f(u[n],L[n]||0);if(u.fe)g.uniform1f(u.fe,L.fe||1);if(u.hr)g.uniform3fv(u.hr,L.hr||[0,0,1]);if(u.dl)g.uniform1f(u.dl,H3?1:0);if(u.wol)g.uniform4fv(u.wol,H3?H3.wol:[0,0,0,0]);if(u.LH)g.uniformMatrix4fv(u.LH,false,this.LH||this.LP);if(u.zug)g.uniform2fv(u.zug,L.zug);if(u.ziel)g.uniform4fv(u.ziel,L.ziel||[0,0,0,0]);if(u.modell)g.uniform1f(u.modell,0);return u};
  const pk=A=>{if(!A.length)return;g.useProgram(this.pp.p);g.uniformMatrix4fv(this.pp.u.VP,false,this.VP);g.uniform3fv(this.pp.u.re,this.re);g.uniform3fv(this.pp.u.ho,this.ho);g.uniform1f(this.pp.u.saum,L.saum||0);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.depthMask(false);g.bindVertexArray(this.pv);g.bindBuffer(g.ARRAY_BUFFER,this.pq);g.bufferData(g.ARRAY_BUFFER,new Float32Array(A),g.DYNAMIC_DRAW);g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,A.length/12);g.disable(g.BLEND);g.depthMask(true)};
  if(le){this.teile(k,setz);pk(U);return}
  /* von vorne nach hinten: Häuser, Fahrzeuge, Bäume, dann der Boden, der meist verdeckt ist */
  const G=this.glas(k,L);setz(this.ph);g.bindVertexArray(this.vh.a);
  const V=this.VP,E=[[1,0],[-1,0],[0,1],[0,-1]].map(([x,y])=>{const p=[0,1,2,3].map(i=>V[i*4+3]+x*V[i*4]+y*V[i*4+1]),l=Math.hypot(p[0],p[1],p[2])||1;return p.map(v=>v/l)}),im=(x,y,z,r)=>{for(let i=0;i<4;i++){const p=E[i];if(p[0]*x+p[1]*y+p[2]*z+p[3]<-r)return false}return true};
  {/* Häuser außerhalb des Bildes weglassen; kleine Lücken mitzeichnen, das ist billiger als viele Aufrufe */let a=0,e=0;const zu=()=>{if(e>a)g.drawArrays(g.TRIANGLES,a,e-a)};let vor=0;const nimm=(x,y)=>{if(y<=x)return;if(x===e)e=y;else{zu();a=x;e=y}};for(const q of this.w.hr){nimm(vor,q.a);vor=q.e;if(q.al<.995)continue;if(im(q.x,q.y,(q.z+q.o)/2,q.r+q.h/2+4))nimm(q.a,q.e)}nimm(vor,this.vh.n);zu()}
  setz(this.pb);for(const v of this.vt){/* nur Bäume und Zäune, die im Bild sind */let n=0;const l=v.L,M=v.M;for(let i=0;i<l.length;i+=8){const s=l[i+3];if(im(l[i],l[i+1],l[i+2]+5*s,9*s+1)){for(let j=0;j<8;j++)M[n+j]=l[i+j];n+=8}}if(!n)continue;g.bindVertexArray(v.a);g.bindBuffer(g.ARRAY_BUFFER,v.q2);g.bufferData(g.ARRAY_BUFFER,M.subarray(0,n),g.STREAM_DRAW);this.inst(0);g.drawArraysInstanced(g.TRIANGLES,0,v.n,n/8)}
  setz(this.pn);g.bindVertexArray(this.vb.a);g.drawArrays(g.TRIANGLES,0,this.vb.n);setz(this.pf);g.bindVertexArray(this.vf.a);g.drawArrays(g.TRIANGLES,0,this.vf.n);pk(U);
  if(G.length){const u=setz(this.pg);g.bindVertexArray(this.vh.a);for(const q of G){if(q.al<.02)continue;g.colorMask(false,false,false,false);g.drawArrays(g.TRIANGLES,q.a,q.e-q.a);g.colorMask(true,true,true,true);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.depthFunc(g.LEQUAL);g.depthMask(false);g.uniform1f(u.deck,q.al);g.drawArrays(g.TRIANGLES,q.a,q.e-q.a);g.disable(g.BLEND);g.depthMask(true);g.depthFunc(g.LESS)}}
  /* Nachbearbeitung */
  L.saum=S0;g.bindFramebuffer(g.READ_FRAMEBUFFER,this.fm);g.bindFramebuffer(g.DRAW_FRAMEBUFFER,this.fb);g.blitFramebuffer(0,0,iw,ih,0,0,iw,ih,g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT,g.NEAREST);g.invalidateFramebuffer(g.READ_FRAMEBUFFER,[g.COLOR_ATTACHMENT0,g.DEPTH_ATTACHMENT]);
  const u=this.pz.u;g.useProgram(this.pz.p);g.disable(g.DEPTH_TEST);g.bindVertexArray(this.pv);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.fc);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.fz);g.activeTexture(g.TEXTURE2);g.uniform1i(u.f,0);g.uniform1i(u.z,1);g.uniform1i(u.ao,2);g.uniform2f(u.gi,iw,ih);g.uniform2f(u.ga,w,h);g.uniform2f(u.gz,w,h);g.uniform4f(u.pr,2*k.F/k.W,2*k.F/k.H,-(2*k.cx/k.W-1),-(1-2*k.cy/k.H));g.uniform2f(u.nf,Math.max(2,k.d*.02),260000);g.uniform1f(u.nacht,L.nacht);g.uniform1f(u.aos,F&&F.weich?.42:1);g.uniform1f(u.dreh,F?F.i*2.399:0);if(H3){this.himmelU(u,k,F?1:0);g.activeTexture(g.TEXTURE2)}
  const hw=iw>>1,hh=ih>>1;g.viewport(0,0,hw,hh);g.bindTexture(g.TEXTURE_2D,this.tb);g.bindFramebuffer(g.FRAMEBUFFER,this.fa);g.uniform1f(u.gang,1);g.drawArrays(g.TRIANGLES,0,3);g.bindFramebuffer(g.FRAMEBUFFER,this.fd);g.bindTexture(g.TEXTURE_2D,this.ta);g.uniform1f(u.gang,2);g.drawArrays(g.TRIANGLES,0,3);g.bindFramebuffer(g.FRAMEBUFFER,F?this.fA:null);g.viewport(0,0,w,h);g.bindTexture(g.TEXTURE_2D,this.tb);g.uniform1f(u.gang,0);if(F){g.enable(g.BLEND);g.blendColor(0,0,0,1/(F.i+1));g.blendFunc(g.CONSTANT_ALPHA,g.ONE_MINUS_CONSTANT_ALPHA)}g.drawArrays(g.TRIANGLES,0,3);if(H3&&!F)this.sterne(k,this.fc,iw,ih);
  if(F)this.zeig(this.k0);g.enable(g.DEPTH_TEST);g.activeTexture(g.TEXTURE0)}
 /* leichte Fassung: von vorne nach hinten und nur die Kreisausschnitte um den Ort, die im Blickfeld liegen (geprüft an Punkten darin, mit Zugabe in Metern) */
 proben(V,R,q,z){const L=[];for(let v=0;v<V;v++){const P=[];for(let i=0;i<=360/V/5;i++){const a=(v*360/V+i*5)/57.29578;for(const r of R){const x=Math.sin(a)*r,y=Math.cos(a)*r,h=this.w.H(x,y);P.push(x,y,h,r*q+z);if(r<1100)P.push(x,y,h+22,r*q+z)}}L.push(P)}return L}
 sichtbar(L,k){const m=this.VP,a=2*k.F/k.W,b=2*k.F/k.H,O=[];L.forEach((P,v)=>{for(let i=0;i<P.length;i+=4){const x=P[i],y=P[i+1],z=P[i+2],p=P[i+3],w=m[3]*x+m[7]*y+m[11]*z+m[15];if(w>-p&&Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])<Math.max(0,w)+p*a&&Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])<Math.max(0,w)+p*b){O.push(v);return}}});return O}
 teile(k,setz){const g=this.g,w=this.w,H=w.hs,lauf=(L,H,f)=>{/* benachbarte Stücke zusammenfassen */for(let i=0;i<L.length;i++){const a=L[i];let e=a;while(i+1<L.length&&L[i+1]===e+1){e++;i++}if(H[e+1]>H[a])f(H[a],H[e+1]-H[a])}};let z=0;const mal=(a,n)=>{if(n>0){g.drawArrays(g.TRIANGLES,a,n);z+=n}};
  if(!this.pnah){this.pnah=this.proben(12,[SEKNAH,260,380,540,740,980],.09,30);this.pfern=this.proben(24,[960,1400,2300,4000,8000,20000,50000],.05,60)}const N=this.sichtbar(this.pnah,k);
  setz(this.ph);g.bindVertexArray(this.vh.a);mal(0,H[0]);lauf(N,H,mal);mal(H[12],this.vh.n-H[12]);
  setz(this.pb);for(const v of this.vt){g.bindVertexArray(v.a);g.bindBuffer(g.ARRAY_BUFFER,v.q);const ab=(a,n)=>{g.vertexAttribPointer(5,4,g.FLOAT,false,32,a*32);g.vertexAttribPointer(6,4,g.FLOAT,false,32,a*32+16);g.drawArraysInstanced(g.TRIANGLES,0,v.n,n);z+=v.n*n};if(v.hs[0])ab(0,v.hs[0]);lauf(N,v.hs,ab)}
  setz(this.pf);g.bindVertexArray(this.vf.a);lauf(this.sichtbar(this.pfern,k),w.fs,mal);setz(this.pn);g.bindVertexArray(this.vb.a);mal(0,this.vb.n);this.gez=z/3}
 frei(){try{const e=this.g.getExtension("WEBGL_lose_context");if(e)e.loseContext()}catch(e){}}
}

/* Blick rundherum: Abstand und Neigung je nach Höhe der Häuser; je Richtung so steil, dass kein Haus die Sicht nimmt */
/* Ist der Punkt (x,y,z) aus Richtung az, Neigung ne, Abstand d zu sehen? 0 = frei, sonst wie viel im Weg steht. Ganz nahe Häuser zählen nicht, die werden durchsichtig. */
Welt3.prototype.sicht=function(x,y,z,az,ne,d,ab=0){const w=d*Math.cos(ne),dx=-Math.sin(az)*w,dy=-Math.cos(az)*w,dz=d*Math.sin(ne),T=this;let n=0;for(let t=.06;t<=1.001;t+=.047){const o=T.H(x+dx*t,y+dy*t)-(z+dz*t);if(o>(t>.9?-12:0))n+=3}
 if(!T.kasten)T.kasten=T.D.H.map(h=>{const a=h[7]/1000,x=h[5]/10,y=h[6]/10,X=h[8]/20,Y=h[9]/20;return[x,y,Math.cos(a),Math.sin(a),X,Y,Math.hypot(X,Y),T.H(x,y)+(h[3]+(h[1]?16:0))/10,T.H(x,y)+h[4]/10]});
 for(const b of T.kasten){const px=b[0]-x,py=b[1]-y,q=(px*dx+py*dy)/(w*w);if(q<-.2||q>1||Math.abs(px*dy-py*dx)>b[6]*w)continue;const u=-(px*b[2]+py*b[3]),v=px*b[3]-py*b[2],ux=dx*b[2]+dy*b[3],vx=-dx*b[3]+dy*b[2];let a=0,e=1;for(const[p,r,g]of[[u,ux,b[4]],[v,vx,b[5]]]){if(Math.abs(r)<1e-6){if(Math.abs(p)>g)e=-1;continue}const m=(-g-p)/r,k=(g-p)/r;a=Math.max(a,Math.min(m,k));e=Math.min(e,Math.max(m,k))}if(e<=a||a>.62||e<ab)continue;if(a<ab)a=ab;if(z+dz*a<b[7]&&z+dz*e>b[8])n+=1+Math.min(1,(b[7]-z-dz*a)/12)}return n};
/* beste Richtung, um einen Punkt zu sehen: möglichst wenig drehen, möglichst flach */
Welt3.prototype.hin=function(x,y,d,az,n0){let b=null;const z=this.H(x,y)+1.6;for(let j=0;j<8;j++){const ne=n0+j*.085;for(let i=0;i<24;i++){const da=(i%2?1:-1)*Math.ceil(i/2)*.2618,k=Math.abs(da)*.20+j*.22;if(b&&k>=b.k)continue;let v=0;for(const q of[[0,0],[5,0],[-5,0],[0,5],[0,-5]])v+=Math.min(2,this.sicht(x+q[0],y+q[1],z,az+da,ne,d));const g=k+v*.30;if(!b||g<b.k)b={k:g,az:az+da,ne}}}return b};
/* n0: flachste Neigung, fd: Abstand (Weitblick: flacher und weiter weg) */
Welt3.prototype.blick=function(n0=.335,fd=1){const T=this,hh=[];for(const h of this.D.H)if(Math.hypot(h[5],h[6])<2200)hh.push([(h[3]+(h[1]?25:5))/10,h[8]*h[9]]);hh.sort((a,b)=>a[0]-b[0]);const S=hh.reduce((s,h)=>s+h[1],0);let q=0,hoch=6;for(const h of hh){q+=h[1];if(q>S*.72){hoch=h[0];break}}
 const d=Math.min(660,232+Math.max(0,hoch-8)*4.2)*fd,zh=Math.min(60,Math.max(0,hoch-8)*.35),z0=T.H(0,0)+3+zh,mx=hoch>24?.46:.86,N=[];
 for(let i=0;i<36;i++){const a=i/36*6.283185;let ne=n0;for(;ne<mx;ne+=.045){let v=0;for(const l of[-14,0,14])v+=T.sicht(Math.cos(a)*l,-Math.sin(a)*l,z0,a,ne,d,.17)>0;if(v<2)break}N.push(ne)}
 const um=(A,r)=>A.map((_,i)=>{let m=0;for(let j=-r;j<=r;j++)m=Math.max(m,A[(i+j+36)%36]);return m}),M=um(N,1),G=M.map((_,i)=>[-2,-1,0,1,2].reduce((s,j)=>s+M[(i+j+36)%36],0)/5),ne=a=>{const w=((a/6.283185%1)+1)%1*36,i=w|0,f=w-i;return G[i%36]*(1-f)+G[(i+1)%36]*f};
 /* Wo man nur steil hinunterschauen könnte (Hang, Hochhaus), pendelt die Kamera im guten Bereich, sonst dreht sie ganz herum. */
 let zone=null;const gut=G.map(v=>v<n0+.13);if(gut.some(v=>!v)){let b=null;for(let i=0;i<36;i++){if(!gut[i]||gut[(i+35)%36])continue;let l=0;while(l<36&&gut[(i+l)%36])l++;if(!b||l>b[1])b=[i,l]}if(!b||b[1]<5){const i=G.indexOf(Math.min(...G));b=[i-3,7]}zone=[b[0]/36*6.283185,(b[1]-1)/36*6.283185]}
 return{d,n0,hoch,zh,ne,zone}};

/* Richtung im Bild (für Sonne und Mond): [x, y] oder weit weg, wenn hinter der Kamera */
Bild3.prototype.richtung=function(v){const m=this.VP,w=m[3]*v[0]+m[7]*v[1]+m[11]*v[2];if(w<=.02)return[-9999,-9999];return[((m[0]*v[0]+m[4]*v[1]+m[8]*v[2])/w*.5+.5)*this.W,(.5-(m[1]*v[0]+m[5]*v[1]+m[9]*v[2])/w*.5)*this.Hh]};
/* ---------- Lichter und Feuerwerk ----------
   Verkehr, Leute und Einsätze gibt es seit 27.12.2026 nicht mehr im Bild (das Handy wurde heiß). Diese Fassung liegt vollständig im
   Zweig sicherung-verkehr. Hier bleiben Laternen, rote Warnlichter auf Türmen, Rauchwolken vom Feuerwerk und das Feuerwerk selbst (055). */
class Leben3{
 constructor(w,b){Object.assign(this,{w,b,R:rng(Math.floor(Math.random()*1e9)),t:0,T:[],mx:0,my:0,kam:null,wx:0,wy:0,windw:.4,fwhell:0,fwAn:0})}
 teil(x,y,z,vx,vy,vz,d,g,g2,c,a,k=1,s=0){if(this.T.length<420)this.T.push({x,y,z,vx,vy,vz,t:0,d,g,g2,c,a,k,s})}
 /* ein Schritt, nur solange Raketen fliegen: dt Sekunden, L Licht und Wetter, k Kamera */
 schritt(dt,L,k){this.t+=dt;const s=Math.sin(k.az),c=Math.cos(k.az),r=Math.cos(k.ne)*k.d;this.kam={x:k.x-s*r,y:k.y-c*r,s,c,tan:Math.max(k.cx,k.W-k.cx)/k.F*1.05};const wi=Math.max(.4,(L.wind||4)*.22);this.wx=Math.cos(this.windw)*wi*1.5;this.wy=Math.sin(this.windw)*wi*1.5;if(this.fwAn>0)this.fwAn=Math.max(0,this.fwAn-dt);this.fwSchritt(dt,L);
  for(const p of this.T){p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vz-=p.s*dt;p.z+=p.vz*dt}this.T=this.T.filter(p=>p.t<p.d)}
 /* fliegt oder raucht noch etwas? */
 get rege(){return this.fwAn>0||!!(this.fw&&this.fw.length)||this.T.length>0||this.fwhell>.01}
 /* was außer Häusern, Bäumen und Boden zu zeichnen ist: 12 Werte je Lichtpunkt oder Wolke */
 bilder(L){const U=[],n=L.nacht||0;for(const p of this.T){const f=p.t/p.d,g=p.g+(p.g2-p.g)*Math.sqrt(f),a=p.a*Math.min(1,p.t*8)*(1-f)*(1-f*.4),q=p.k?1-.62*n:1;U.push(p.x,p.y,p.z,g,0,0,0,p.k?1:0,p.c[0]*q,p.c[1]*q,p.c[2]*Math.min(1,q+.06),a)}
  this.fwBilder(U,L);if(n>.15)for(const l of this.w.lampen)if(l[5])U.push(l[5][0],l[5][1],l[5][2],1.5,0,0,0,0,1,.80,.50,.62*n);for(const r of this.w.rot)U.push(r[0],r[1],r[2],2.8,0,0,0,0,1,.12,.08,.30+.40*n);return U}
}

/* ---------- Feuerwerk ----------
   Zu Silvester über jedem bewohnten Ort der Welt, nach der Uhr dort: am 31. Dezember ab 17 Uhr vereinzelt, um Mitternacht das große
   Feuerwerk, bis 2 Uhr klingt es aus. Im großen Bild lässt es sich jederzeit abspielen. Alles in 3D, Häuser verdecken es richtig. */
/* wie viele Raketen je Sekunde zur Ortszeit ms (schon mit Zeitzone gerechnet) */
const silvester = (ms) => {
  const d = new Date(ms), mo = d.getUTCMonth(), t = d.getUTCDate(), m = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
  if (mo === 11 && t === 31) return m < 1020 ? 0 : m < 1410 ? lin(0.05, 0.22, (m - 1020) / 390) : lin(0.22, 0.8, (m - 1410) / 30);
  if (mo === 0 && t === 1) return m < 12 ? 3.4 : m < 45 ? lin(3.4, 0.7, (m - 12) / 33) : m < 120 ? lin(0.7, 0.06, (m - 45) / 75) : 0;
  return 0;
};
const FWF = [[1, 0.28, 0.22], [1, 0.72, 0.25], [0.35, 1, 0.45], [0.35, 0.62, 1], [0.86, 0.42, 1], [1, 0.45, 0.72], [0.55, 0.95, 1], [1, 0.92, 0.78]];
Object.assign(Leben3.prototype, {
  /* Startplatz: im Blickfeld, dort wo Häuser stehen */
  fwPlatz() {
    const k = this.kam, w = this.w, ma = (this.fwm = this.fwm || Math.max(1, Math.min(2.6, w.blick0 || 1)));
    if (!w.beimHaus) return null; let g = null;
    for (let i = 0; i < 14; i++) {
      let x, y; if (k) { const f = (150 + Math.pow(this.R(), 1.4) * 520) * ma, q = (this.R() * 2 - 1) * f * k.tan * 0.86; x = k.x + k.s * f + k.c * q; y = k.y + k.c * f - k.s * q; } else { x = (this.R() - 0.5) * 700; y = (this.R() - 0.5) * 700; }
      if (Math.hypot(x, y) > 1000 || !w.beimHaus(x, y)) continue; g = [x, y]; if (w.hausab(x, y) > 1.2 && !w.bahn(x, y)) break;
    }
    return g;
  },
  rakete() {
    const F = this.fw || (this.fw = []), le = this.w.leicht; if (F.length >= (le ? 10 : 20)) return; const p = this.fwPlatz(); if (!p) return;
    const R = this.R, ma = this.fwm, a = R(), art = a < 0.40 ? "kugel" : a < 0.56 ? "ring" : a < 0.76 ? "palme" : a < 0.92 ? "knister" : "fontaene", n = Math.round((le ? 36 : 62) * (art === "ring" ? 0.6 : art === "palme" ? 0.8 : 1)), S = new Float32Array(n * 4), f1 = FWF[Math.floor(R() * FWF.length)], f2 = R() < 0.45 ? FWF[Math.floor(R() * FWF.length)] : f1, sch = R() * 6.28, nei = 0.5 + R() * 0.7;
    for (let i = 0; i < n; i++) {
      let x, y, z; if (art === "ring") { const w = i / n * 6.283; x = Math.cos(w); y = Math.sin(w) * Math.cos(nei); z = Math.sin(w) * Math.sin(nei); const u = x * Math.cos(sch) - y * Math.sin(sch); y = x * Math.sin(sch) + y * Math.cos(sch); x = u; }
      else if (art === "fontaene") { const w = R() * 6.283, q = R() * 0.35; x = Math.cos(w) * q; y = Math.sin(w) * q; z = 0.6 + R() * 0.5; }
      else { z = 1 - 2 * (i + 0.5) / n; const w = i * 2.39996 + sch, q = Math.sqrt(1 - z * z), v = 0.86 + R() * 0.2; x = Math.cos(w) * q * v; y = Math.sin(w) * q * v; z *= v; }
      S[i * 4] = x; S[i * 4 + 1] = y; S[i * 4 + 2] = z; S[i * 4 + 3] = R();
    }
    const z0 = this.w.H(p[0], p[1]) + 1, bo = art === "fontaene", h = bo ? 0 : (52 + R() * 52) * ma + Math.max(0, Math.min(110, this.w.dach(p[0], p[1]) - z0));
    F.push({ x: p[0], y: p[1], z0, h, art, S, n, f1, f2: art === "palme" ? f1 : f2, gold: art === "palme" || bo, t: bo ? 0 : -(1 + R() * 0.5), d: art === "palme" ? 3.3 : bo ? 3.6 : art === "knister" ? 2.7 : 2.2, r: (bo ? 5 : (art === "palme" ? 40 : 30 + R() * 17) * ma), dx: (R() - 0.5) * 14 });
  },
  fwSchritt(dt, L) {
    const n = Math.max(L.fw || 0, this.fwAn > 9 ? 2.2 : this.fwAn > 3 ? 5 : 0); if (n) { this.fwz = (this.fwz || 0) + dt * n * (this.w.leicht ? 0.8 : 1); while (this.fwz > 1) { this.fwz -= 0.55 + this.R() * 0.9; this.rakete(); } }
    let h = 0; if (this.fw && this.fw.length) {
      for (const f of this.fw) { const a = f.t; f.t += dt; if (a < 0 && f.t >= 0 || f.art === "fontaene" && a === 0) { f.neu = 1; if (f.art !== "fontaene" && this.T.length < 380) for (let i = 0; i < (this.w.leicht ? 1 : 2); i++) this.teil(f.x + f.dx + (this.R() - 0.5) * 16, f.y + (this.R() - 0.5) * 16, f.z0 + f.h + (this.R() - 0.5) * 14, this.wx * 0.8, this.wy * 0.8, -0.3, 5.5, f.r * 0.45, f.r * 0.9, [0.62, 0.62, 0.70], 0.16); } if (f.t > 0 && !f.gold) h += Math.max(0, 1 - f.t / 0.9); }
      this.fw = this.fw.filter((f) => f.t < f.d);
    }
    /* Schein auf Dächern und Straßen: sanft, kein Flackern */
    this.fwhell = (this.fwhell || 0) + (Math.min(0.34, h * 0.11) - (this.fwhell || 0)) * (1 - Math.exp(-dt * 5));
  },
  fwBilder(U, L) {
    if (!this.fw) return; const hz = (0.35 + 0.65 * (L.nacht || 0)) * (L.neb ? 0.45 : 1), ma = this.fwm || 1, T = this.t;
    for (const f of this.fw) {
      const zb = f.z0 + f.h, xb = f.x + f.dx, kam = this.b && this.b.c, ab = kam ? Math.hypot(xb - kam[0], f.y - kam[1], zb - kam[2]) : 300, px = ab * 0.0088;
      if (f.t < 0) { /* steigt auf, mit kurzem Schweif */ for (let i = 0; i < (this.w.leicht ? 3 : 6); i++) { const q = Math.max(0, 1 + (f.t - i * 0.05) / 1.25), s = 1 - (1 - q) * (1 - q); U.push(f.x + f.dx * s, f.y, f.z0 + f.h * s, (1.3 - i * 0.14) * px, 0, 0, 0, 0, 1, 0.80, 0.50, (0.85 - i * 0.13) * hz); } continue; }
      const t = f.t, q = t / f.d, gr = f.gold ? (f.art === "palme" ? 5.2 : 3.2) : 3.4, fr = f.art === "palme" ? 1.7 : 2.7, aus = (1 - q) * Math.min(1, 1.5 - q), S = f.S, blitz = Math.max(0, 1 - t / 0.35);
      if (f.h) U.push(xb, f.y, zb, f.r * (1.7 + blitz), 0, 0, 0, 0, f.f1[0], f.f1[1], f.f1[2], (0.17 * aus + 0.34 * blitz) * hz * Math.min(1, ab / (f.r * 7)));
      const sp = this.w.leicht ? 1 : f.gold ? 4 : 2;
      for (let j = 0; j < sp; j++) {
        const u = Math.max(0, t - j * (f.gold ? 0.09 : 0.06)), e = f.r * (1 - Math.exp(-fr * u)), fa = gr * u * u * ma, gl = (f.gold ? 0.95 : 1.12) * px * (1 - 0.15 * j) * (this.w.leicht ? 1.3 : 1) * Math.min(1, 0.22 + t * 3.2);
        for (let i = 0; i < f.n; i++) {
          const o = i * 4, z = S[o + 3]; let a = Math.min(1, aus * 1.25) * (1 - 0.26 * j) * Math.min(1, 0.12 + t * 2.6); if (f.art === "knister" && q > 0.35) a *= Math.sin(T * (17 + z * 9) + z * 40) > 0.25 ? 1.25 : 0.12; else if (q > 0.6) a *= 0.72 + 0.28 * Math.sin(T * 11 + z * 30); if (a < 0.02) continue;
          const c = f.gold ? null : z < 0.5 ? f.f1 : f.f2, w = Math.max(0, 1 - t * 2.4), zz = zb + S[o + 2] * e - fa; if (zz < f.z0 - 1) continue;
          U.push(xb + S[o] * e + this.wx * u * 0.3, f.y + S[o + 1] * e + this.wy * u * 0.3, zz, gl, 0, 0, 0, 0, c ? c[0] + (1 - c[0]) * w : 1, c ? c[1] + (1 - c[1]) * w : 0.74 - 0.22 * q, c ? c[2] + (1 - c[2]) * w : 0.34 - 0.2 * q, a * hz);
        }
      }
    }
  },
  /* auf Knopfdruck im großen Bild: gut eine halbe Minute */
  fwStart() { if (!this.fwPlatz()) return false; this.fwAn = 27; for (let i = 0; i < 3; i++) this.rakete(); return true; }
});
/* ---------- Steuerung ---------- */
const GRAD = Math.PI / 180, ruhe = matchMedia("(prefers-reduced-motion: reduce)"), pause = (ms) => new Promise((r) => setTimeout(r, ms));
/* Pause zwischen zwei Arbeitsschritten: erst weiter, wenn der Browser Zeit hat, spätestens nach 0,12 Sekunden */
const luft = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 120 }) : setTimeout(r, 14)));
/* Sonne und Mond: Höhe und Himmelsrichtung (Grad, 0 Norden, 90 Osten) für Ort und Zeitpunkt, dazu der beleuchtete Teil des Monds. Sonne auf 0,1 Grad, Mond auf etwa 1 Grad genau */
const gestirn = (ms, la, lo) => {
  const d = ms / 864e5 - 10957.5, g = (357.529 + 0.98560028 * d) * GRAD, L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * GRAD, e = 23.439 * GRAD, st = (280.46062 + 360.98564737 * d + lo) * GRAD, p = la * GRAD;
  const ort = (ra, de) => { const H = st - ra; return [Math.asin(Math.sin(p) * Math.sin(de) + Math.cos(p) * Math.cos(de) * Math.cos(H)) / GRAD, (Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(p) - Math.tan(de) * Math.cos(p)) / GRAD + 540) % 360]; };
  const M = (134.963 + 13.064993 * d) * GRAD, F = (93.272 + 13.22935 * d) * GRAD, l = (218.316 + 13.176396 * d + 6.289 * Math.sin(M)) * GRAD, b = 5.128 * Math.sin(F) * GRAD;
  const s = ort(Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), Math.asin(Math.sin(e) * Math.sin(L))), m = ort(Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l)), Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l)));
  return { al: s[0], az: s[1], mal: m[0] - 0.95 * Math.cos(m[0] * GRAD), maz: m[1], mf: (1 - Math.cos(b) * Math.cos(l - L)) / 2 };
};
const strahl = (az, al) => [Math.sin(az * GRAD) * Math.cos(al * GRAD), Math.cos(az * GRAD) * Math.cos(al * GRAD), Math.sin(al * GRAD)];
/* wie hoch ringsum der echte Horizont steht (Grad, je Grad ein Wert) */
const horizont = (D) => { const o = new Float32Array(360), n = D.NS; for (let a = 0; a < 360; a++) { const j = Math.round(a / 360 * n) % n; let m = 0; for (let k = 0; k < D.ringe.length; k++) { const r = D.ringe[k], v = Math.atan((D.fh[k * n + j] - 8 - r * r / 12742000 * 0.87) / r) / GRAD; if (v > m) m = v; } o[a] = m; } return o; };

/* ---------- Gemerkte Orte (IndexedDB): Schlüssel „Breite,Länge“, wann zuletzt gebraucht steht in localStorage ---------- */
const MERK = "wetter-umg-zeit", VIELE = 8, NAHBEI = 250; let DB = null;
const db = () => DB || (DB = new Promise((ja, nein) => {
  /* am iPhone antwortet der Speicher selten einmal gar nicht: dann ohne ihn weiter */
  setTimeout(() => nein(new Error("Speicher antwortet nicht")), 5000);
  const q = indexedDB.open("wetter-umgebung", 1), zu = () => { DB = null; };
  q.onupgradeneeded = () => q.result.createObjectStore("welt", { keyPath: "k" });
  q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); zu(); }; q.result.onclose = zu; ja(q.result); };
  q.onerror = () => nein(q.error); q.onblocked = () => nein(new Error("Speicher gesperrt"));
}).catch((e) => { DB = null; throw e; }));
const frag1 = async (art, f) => { const d = await db(); return new Promise((ja, nein) => { const t = d.transaction("welt", art), q = f(t.objectStore("welt")); t.oncomplete = () => ja(q && q.result); t.onerror = t.onabort = () => nein(t.error || new Error("abgebrochen")); }); };
/* war die App länger im Hintergrund, kann die Verbindung getrennt sein: einmal neu verbinden */
const frag = async (art, f) => { try { return await frag1(art, f); } catch (e) { if (/antwortet/.test(e && e.message)) throw e; DB = null; return frag1(art, f); } };
const zeiten = () => { try { return JSON.parse(localStorage.getItem(MERK)) || {}; } catch (e) { return {}; } };
const zeitJetzt = (k) => { try { const z = zeiten(); z[k] = Date.now(); localStorage.setItem(MERK, JSON.stringify(z)); } catch (e) {} };
const abstand = (a, b, c, d) => Math.hypot((a - c) * 111200, (b - d) * 111320 * Math.cos(a * GRAD));
const hole = async (la, lo) => { const K = await frag("readonly", (s) => s.getAllKeys()); let b = null, bd = NAHBEI; for (const k of K || []) { const [x, y] = k.split(",").map(Number), d = abstand(la, lo, x, y); if (d < bd) { bd = d; b = k; } } if (!b) return null; const r = await frag("readonly", (s) => s.get(b)); if (r) zeitJetzt(b); return r || null; };
const merke = async (la, lo, t, vorl) => {
  const k = la.toFixed(5) + "," + lo.toFixed(5), Z = zeiten(), K = (await frag("readonly", (s) => s.getAllKeys())) || [];
  /* derselbe Ort in älterer Fassung und alles, was über die 8 zuletzt gesehenen hinausgeht, fliegt raus */
  const alt = K.filter((x) => { const [a, b] = x.split(",").map(Number); return x !== k && abstand(la, lo, a, b) < NAHBEI; }), rest = K.filter((x) => x !== k && !alt.includes(x)).sort((a, b) => (Z[b] || 0) - (Z[a] || 0)), weg = alt.concat(rest.slice(VIELE - 1));
  await frag("readwrite", (s) => { for (const x of weg) s.delete(x); return s.put({ k, t, z: Date.now(), vorl: vorl ? 1 : 0 }); });
  try { const n = {}; for (const x of [k, ...rest.slice(0, VIELE - 1)]) n[x] = x === k ? Date.now() : Z[x] || 0; localStorage.setItem(MERK, JSON.stringify(n)); } catch (e) {}
};

/* ---------- Neuen Ort im Hintergrund ausrechnen lassen ---------- */
let WK = null, wnr = 0, wend = 0; const WQ = new Map();
const wkAus = (err) => { if (WK) WK.terminate(); WK = null; for (const [, q] of [...WQ]) q[1](new Error(err)); WQ.clear(); };
const rechne = (la, lo) => new Promise((ja, nein) => {
  if (WQ.size) wkAus("anderer Ort"); clearTimeout(wend);
  if (!WK) { WK = new Worker("umgebung-daten.js"); WK.onmessage = (e) => { const m = e.data || {}, q = WQ.get(m.id); if (!q) return; WQ.delete(m.id); m.ok ? q[0](m.t) : q[1](new Error(m.err)); if (!WQ.size) wend = setTimeout(() => wkAus("Ende"), 15000); }; WK.onerror = (e) => { e.preventDefault && e.preventDefault(); wkAus("Hintergrund: " + (e.message || "Fehler")); }; }
  const id = ++wnr, tm = setTimeout(() => { if (WQ.has(id)) wkAus("Zeit"); }, 150000); WQ.set(id, [(t) => { clearTimeout(tm); ja(t); }, (x) => { clearTimeout(tm); nein(x); }]); WK.postMessage({ id, la, lo });
});

/* ---------- Zustand ---------- */
let O = null, art = "kopf", U = null, HI = null, fest = false, nr = 0, soll = null, qual = 1, qs = 0, qn = 0, verl = 0, sichtbar = true, nacht = 0, letzte = null, wd = null, zeitv = null, weitb = false;
/* Stufe: 0 voll, 1 leicht (weniger Dreiecke, kein Schattenwurf) */
let stufe = 0;
/* Größe: BB × BH Einheiten, MS Pixel je Einheit, CX/CY: hier liegt der Ort im Bild, BF Brennweite, BU Unterkante des Himmels */
let BB = 390, BH = 520, MS = 1, CX = 195, CY = 370, BF = 620, BU = 200;
const buehne = document.createElement("div"), cHim = document.createElement("canvas"), cVor = document.createElement("canvas"); buehne.className = "umgb"; cHim.className = "umgh"; cVor.className = "umgv0"; buehne.append(cHim, cVor);
/* Kamera: az Richtung, sw Schwung nach dem Drehen, ruhe Sekunden seit dem Anfassen, nx Neigung dazu, zo Abstand, tz wohin er soll, fw Raketen je Sekunde */
const K = { az: 0.6, sw: 0, ruhe: 0, nx: 0, zo: 1, tz: 1, t: 0, zu: 0, fw: 0 };
const winkel = (a) => ((a + Math.PI) % 6.283185 + 6.283185) % 6.283185 - Math.PI;
const mitte = (a) => { const z = U.bl.zone; if (!z) return a; const m = z[0] + z[1] / 2; return Math.abs(winkel(a - m)) < z[1] / 2 ? a : m; };

/* ---------- Wetter: was die App oben anzeigt, in Licht, Wolken und Niederschlag übersetzt ----------
   d.k: Symbol oben (sun, moon, pcd, pcn, cloud, fog, rain, dz, snow, storm), d.it: Stärke (d, l, m, h), d.T Temperatur, d.wi Wind (km/h), d.wd Windrichtung (Grad),
   d.cc, d.lo, d.mi, d.hi: Bewölkung gesamt, tief, mittel, hoch (%), d.mm: mm je Stunde, d.cm Schneehöhe (cm, null: unbekannt), d.off: Zeitzone (Sekunden) */
const lage = (d, D) => {
  const p = (v, x) => (v == null || !isFinite(v) ? x : v / 100), k = d.k, T = d.T == null ? 8 : d.T, wi = Math.max(0, Math.min(90, d.wi == null ? 8 : d.wi)), a = { dz: "niesel", rain: "regen", snow: "schnee", storm: "gewitter" }[k] || "", ar = a === "regen" && (d.it === "h" || d.mm >= 4) ? "stark" : a, cc = p(d.cc, 0.5);
  const lo = p(d.lo, cc), mi = p(d.mi, 0), hi = p(d.hi, 0), neb = k === "fog" ? 1 : 0, kl = (x, u, o) => Math.max(u, Math.min(o, x));
  const de = neb || ar ? 1 : k === "cloud" ? 0.86 + 0.14 * kl((cc - 0.7) / 0.25, 0, 1) : k === "pcd" || k === "pcn" ? 0.3 + 0.38 * kl((cc - 0.2) / 0.6, 0, 1) : 0.04 + 0.16 * kl(cc / 0.35, 0, 1);
  /* Schnee am Boden: gemessen oder gerechnet (cm); fällt er, ohne liegen zu bleiben, nur ein Hauch */
  const sn = d.cm != null ? (d.cm >= 0.5 ? kl(0.4 + d.cm / 5, 0, 1) : ar === "schnee" && T <= 0.6 ? 0.3 : 0) : ar === "schnee" ? (T <= 0.6 ? 0.7 : 0.25) : 0;
  /* Schneegrenze am Berg: Monatsmittel und jetzige Temperatur (0,6 Grad je 100 m) */
  const mt = D.mt, m = monat(D), mm = mt ? lin(mt[Math.floor(m) % 12], mt[(Math.floor(m) + 1) % 12], m % 1) : 8, sl = sn > 0.5 ? D.h - 400 : Math.max(D.h + 150, D.h + (Math.min(mm, (mm * 2 + T) / 3) + 3) * 160);
  /* Anteil der tiefen und mittelhohen Wolken, Untergrenze (aus der Luftfeuchte, wenn sie bekannt ist) und Dicke in Metern */
  const gr = Math.max(lo, mi, 0.01), dicht = ar && ar !== "niesel", tl = neb ? 0 : ar ? 1 : de * (0.22 + 0.78 * Math.min(1, lo / gr)), ml = neb || ar ? 0 : de * 0.92 * Math.min(1, mi / gr);
  const ba = ar === "niesel" ? 380 : ar === "schnee" ? 520 : ar === "gewitter" ? 850 : ar ? 620 : d.rf == null ? 1150 : kl(26 * (100 - d.rf), 380, 2300), di = ar === "gewitter" ? 6500 : dicht ? 2300 : tl > 0.9 ? 800 : 650 + 900 * kl(tl * 1.4, 0, 1) * kl((T + 4) / 18, 0.35, 1);
  return { de, tl, ml, hi, ba, di, ci: hi * (1 - de * 0.7), trueb: ar && ar !== "niesel" ? 0.85 : mi > 0.6 && lo > 0.6 && de > 0.8 ? 0.4 : 0, dunkel: ar === "gewitter" || ar === "stark" ? 1 : 0, wi, wd: d.wd == null ? 270 : d.wd, art: ar, T, neb, to: D.h + 450, sn, sl,
    me: d.it === "l" ? 0.55 : d.it === "h" ? 1.6 : 1, si: Math.log({ niesel: 9000, regen: 13000, stark: 4800, gewitter: 9500, schnee: 3600 }[ar] || (neb ? 1500 : de > 0.8 ? 42000 : 95000)), off: d.off || 0 };
};
/* so genau, wie man es im Bild sieht */
const aussehen = (s) => [s.de, s.ci, s.trueb, s.sn, s.me, s.si, s.tl, s.ml, s.hi, s.ba / 1500].map((v) => v.toFixed(1)).join() + [s.art, s.neb, s.dunkel, Math.round(s.wi / 15), Math.round(s.wd / 30), Math.round(s.sl / 200), s.off];
/* Monat 0 bis 12 mit Bruchteil, von Monatsmitte zu Monatsmitte */
const monat = () => { const n = new Date(), t = n.getMonth() + (n.getDate() - 15) / 30.4; return (t + 12) % 12; };

/* ---------- Größe und Ausschnitt ---------- */
/* flacher Blick bis zum Horizont: Weitblick, das große Feuerwerk läuft (dann auch an der Wand), oder ein Querformat, in dem sonst kaum Himmel zu sehen wäre */
const GROB = matchMedia("(pointer: coarse)").matches; let fwan = false; const flach = () => weitb && art === "kopf" || fwan && art !== "gross" || art !== "kopf" && BB > BH * 1.15 && !!U && !!U.b.drei;
const mass = () => {
  if (!O) return; const w = buehne.clientWidth, h = buehne.clientHeight; if (w < 40 || h < 40) return;
  const s = Math.min(w / 390, h / 480), dp = window.devicePixelRatio || 1; MS = s; BB = w / s; BH = h / s; BF = Math.max(620, Math.min(BB, BH * 2.1) * 0.84); CX = BB / 2; CY = BH * 0.56;
  if (art === "kopf") { const f = O.fen.getBoundingClientRect(), b = buehne.getBoundingClientRect(); if (f.height > 20) { CY = Math.max(BH * 0.42, Math.min(BH * 0.86, (f.top - b.top + f.height * 0.56) / s)); if (w > 760) CX = Math.min(BB * 0.68, BB / 2 + 170); O.box.style.setProperty("--uf", Math.round(f.top - b.top) + "px"); } }
  else if (art === "wand") { const r = O.wfrei ? O.wfrei() : null; if (r) { CX = (r[0] + r[2]) / 2 / s; CY = Math.max(BH * 0.4, Math.min(BH * 0.7, (r[1] + (r[3] - r[1]) * 0.52) / s)); } else { CX = BB * 0.62; CY = BH * 0.5; } }
  /* volle Auflösung des Bildschirms, auf großen Schirmen bis 4K (8,3 Millionen Punkte), am Handy und Tablet bis 4,5 Millionen (Grafikspeicher) */
  const d = Math.min(stufe ? 2 : 3, dp, Math.sqrt((GROB ? 4.5e6 : 8.3e6) / (w * h))) * (stufe ? qual : 1), set = (c, q) => { const x = Math.max(2, Math.round(w * q)), y = Math.max(2, Math.round(h * q)); if (c.width !== x || c.height !== y) { c.width = x; c.height = y; } };
  if (U) set(U.cv, d); set(cVor, stufe ? Math.min(0.75, d) : Math.min(1.5, d)); cVor.d = cVor.width / BB; wach = 1;
  /* flachster Blick, der vorkommt: so weit muss der Himmel hinunterreichen (im großen Bild lässt sich die Kamera noch heben) */
  const n0 = flach() ? 0.15 : Math.max(0.13, (U ? U.bl.n0 : 0.335) - (art === "gross" ? 0.3 : 0)), bu = Math.round(Math.max(90, Math.min(BH, CY - Math.tan(n0) * BF + 46))); if (!HI || HI.m !== [Math.round(BB), Math.round(BH), bu, s.toFixed(3), stufe === 1].join()) { if (HI) HI.frei(); BU = bu; HI = new Himmel(cHim, BB, BH, BU, s * Math.min(stufe === 1 ? 1 : 1.5, dp), stufe === 1); HI.m = [Math.round(BB), Math.round(BH), bu, s.toFixed(3), stufe === 1].join(); cHim.style.height = Math.min(BH, BU + 4) * s + "px"; K.ht = -1e9; K.leer = 0; }
};

/* ---------- Licht ---------- */
const grau = (c, q) => { const m = c[0] * 0.30 + c[1] * 0.50 + c[2] * 0.20; return c.map((v) => v + (m - v) * q); };
/* Silvester: Raketen je Sekunde zur gezeigten Uhrzeit am Ort */
const D0 = (z) => (U.D.H.length > 5 ? silvester((zeitv == null ? Date.now() : zeitv) + (z.off || 0) * 1000) : 0);
const licht = (z, S, tt, s) => {
  const al = S.al, P = pal(al), nc = 1 - sst(-7, 3, al), tr = z.trueb, dk = z.dunkel, wo = sst(0.55, 1, z.de), klar = (1 - tr) * (1 - z.ci * 0.5) * (1 - sst(0.55, 0.97, z.neb ? 0 : z.de)), P2 = dk ? P.map((x, k) => (k ? mix(x, [22, 28, 52], 0.42 * dk) : x)) : P;
  const dst = z.neb ? mix(mix(P[3], P[5], 0.35), P[4], 0.25) : mix(mix(P2[3], P2[5], Math.max(wo, tr) * 0.8), P2[2], 0.12), f = (v) => v.map((x) => x / 255), na = { niesel: 0.4, regen: 0.85, stark: 1, gewitter: 1 }[z.art] || 0, L = U.l;
  const hz = U.hz[Math.round(S.az) % 360] || 0, zu = (z.wd + 180) * GRAD, wv = 2 + z.wi * 0.22; K.zx = (K.zx || 0) + Math.sin(zu) * wv * s; K.zy = (K.zy || 0) + Math.cos(zu) * wv * s;
  return { sonne: strahl(S.az, Math.max(0.6, al)), sonL: strahl(S.az, Math.max(34, al)), p3: f(P2[3]), p10: f(P2[10]), licht: f(grau(mix([255, 255, 255], P[7], 0.85), 0.78 * tr)), dst: f(dst), himmel: f(mix(P2[2], P2[5], Math.max(wo, tr) * 0.6)), warm: [1, 0.72, 0.40], V: art !== "kopf" ? Math.exp(z.si) : Math.min(4200, Math.exp(z.si)),
    tag: 1 - nc, nacht: nc, schnee: z.sn, nass: na, t: K.t % 1000, an: (tt >= 23 || tt < 5.3 ? (U.bl.hoch > 24 ? 0.66 : 0.36) : tt < 7 ? 0.8 : 1), la: 1, schatten: klar * sst(-0.4, 4, al - hz * 0.8), wolk: z.de > 0.2 && z.de < 0.85 && !z.neb ? z.de : 0, nebT: z.neb ? Math.max(60, z.to - U.D.h) : 0, neb: z.neb, dunkel: dk, blitz: L.fwhell, fw: K.fw, std: tt, wt: new Date((zeitv == null ? Date.now() : zeitv) + (z.off || 0) * 1000).getUTCDay(), T: z.T, stark: z.art === "stark" || z.art === "gewitter" ? 1 : 0,
    sgr: z.sl - U.D.h, zug: [-K.zx, -K.zy], wind: z.wi, wolken: z.de, schneit: z.art === "schnee" ? 1 : 0, kalt: z.T < 12 ? 1 : 0, saum: art === "kopf" ? Math.min(120, BH * 0.2) * MS * (U.cv.height / Math.max(1, BH * MS)) : 0 };
};

/* ---------- Himmel in 3D: alles, was die Grafik dafür wissen muss ---------- */
const H3 = { ld: 0, lk: "", ps: "", dk: "", t: 0, zt: 0, st: 0 };
const himmel3 = (z, S, t, still) => {
  const b = U.b, D = U.D, ms = zeitv == null ? Date.now() : zeitv, al = S.al, z0 = U.w.H(0, 0), v = (c) => c.map((x) => x / 255), n3 = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
  const grau = z.neb ? 1 : Math.max(z.trueb * 0.75, sst(0.72, 1, z.tl) * 0.6), tr = z.neb ? 6 : lin(1, 3.2, z.trueb), ak = Math.round(al * (Math.abs(al) < 8 ? 3 : 1)) / (Math.abs(al) < 8 ? 3 : 1), lk = [ak, tr.toFixed(1), grau.toFixed(1), z.neb].join();
  if (lk !== H3.lk || H3.b !== b) { H3.lk = lk; H3.b = b; const F = himmelsfarben(ak, tr, grau); if (z.neb) { const d = L3dst(z, al); for (let i = 0; i < F.length; i += 4) for (let c = 0; c < 3; c++) F[i + c] = d[c] / 255; } b.luft(F); H3.ld++; }
  const nacht = 1 - sst(-13, -6, al), so = strahl(S.az, al), mo = strahl(S.maz, S.mal), la = D.la * GRAD, p = [0, Math.cos(la), Math.sin(la)], mp = mo[0] * p[0] + mo[1] * p[1] + mo[2] * p[2], mn = n3(p.map((x, i) => x - mo[i] * mp)), M = sternzeit(ms, D.la, D.lo), stadt = Math.min(1, (U.w.dicht || 0) / 0.32), mhell = S.mal > 0 ? S.mf * Math.min(1, S.mal / 25) : 0;
  const P = pal(al), dk = z.dunkel, f = (a, c, q) => v(dk ? mix(a, c, q * dk) : a), rim = f(P[4], [78, 86, 112], 0.66), inn = f(P[5], [38, 44, 68], 0.62), bot = f(P[6], [26, 31, 52], 0.62);
  const li = al > -5 ? [so[0], so[1], Math.max(0.035, so[2])] : S.mal > 3 ? mo : [0, 0, 1], V = z.neb ? 1500 : Math.exp(z.si);
  const q = { tief: z.tl, mittel: z.ml, hoch: z.ci, basis: z0 + z.ba, dicke: z.di, so: n3(li), sw: so, rim, inn, bot, O: [0, 0, z0 + 60], V: Math.max(9000, V), wr: [Math.sin((z.wd + 180) * GRAD), Math.cos((z.wd + 180) * GRAD)], tL: b.tL, ld: H3.ld, rb: al > 1.5 && al < 42 ? sst(1.5, 6, al) * (1 - z.trueb) * (1 - sst(0.6, 0.95, z.tl)) : 0 };
  const zug = [-(K.zx || 0), -(K.zy || 0)]; if (!z.neb) { if (b.wo.lage(q, zug)) H3.zt = t; else if (t - H3.zt > 30000 && !b.wo.offen) { H3.zt = t; b.wo.lage(q, zug, true); } }
  if (H3.dk !== Math.floor(ms / 36e5) + "" || H3.pb !== b) { H3.dk = Math.floor(ms / 36e5) + ""; H3.pb = b; const F = new Float32Array(25); planeten(ms).forEach((x, i) => F.set([...x.v, x.mag, i === 2 ? 1.5 : 0.75], i * 5)); H3.pl = F; }
  const pl = H3.pl; H3.pl = null; const sk = sst(-1.3, 0.6, al) * (1 - z.trueb) * (z.neb ? 0 : 1);
  b.h3 = { da: 1, O: q.O, so, mo, mn, sf: sonnenfarbe(al), sk, sfr: 0, mk: S.mal > -1 && !z.neb ? (1 - z.trueb) * (0.34 + 0.66 * nacht) : 0, ste: nacht * (1 - z.trueb) * (1 - 0.3 * mhell) * (1 - 0.25 * stadt), mag: lin(5.9, 4.5, Math.min(1, stadt * 0.75 + mhell * 0.3)), hell: 0, bl: null, bli: [0, 0, 0], neb: z.neb ? 1 : 0, hm: z0 + z.ba + z.di * 0.3, zug, D: M, gp: drehe(M, [-0.86766, -0.19808, 0.45598]), gc: drehe(M, [-0.05488, -0.87344, -0.48384]), pl, wol: [z.neb ? 0 : z.tl, z0 + z.ba, z.di, 1] };
  /* Scheint die Sonne gerade frei über den Horizont? Dann liegt auch auf den Kanten davor etwas Glanz */
  b.h3.sfr = sk * (al > (U.hz[Math.round(S.az) % 360] || 0) ? 1 : 0); return b.h3;
};
const L3dst = (z, al) => { const P = pal(al); return mix(mix(P[3], P[5], 0.35), P[4], 0.25); };
/* Blitz: an einer gemessenen Stelle (U.blz: [x, y, Stärke] in Metern), sonst im stärksten Schauer aus dem Radar, sonst irgendwo vor uns */
const blitzNeu = (t) => {
  const b = U.b, c = b.c, L = U.blz && U.blz.length ? U.blz : U.zell && U.zell.length ? U.zell : null, vor = (p) => { const x = p[0] - c[0], y = p[1] - c[1], l = Math.hypot(x, y) || 1, w = Math.hypot(b.vo[0], b.vo[1]) || 1; return (x * b.vo[0] + y * b.vo[1]) / l / w; };
  let p; if (L) { const da = L.filter((q) => vor(q) > 0.86), Q = da.length && Math.random() < 0.8 ? da : L; p = Q[Math.floor(Math.random() * Q.length)]; p = [p[0] + (Math.random() - 0.5) * 2500, p[1] + (Math.random() - 0.5) * 2500]; } else { const w = K.az + (Math.random() - 0.5) * 0.7, r = 3500 + Math.random() * 6000; p = [Math.sin(w) * r, Math.cos(w) * r]; }
  const r = Math.hypot(p[0], p[1]) || 1; if (r < 1200) p = [p[0] / r * 1200, p[1] / r * 1200]; const ba = U.w.H(0, 0) + (wd ? wd.ba : 900) + 1100, bo = U.w.H(p[0], p[1]), S = [], qu = [p[1] / r, -p[0] / r], N = 14, h = (ba - bo) / N;
  let a = 0; const pt = [[0, ba]]; for (let i = 1; i <= N; i++) { a += (Math.random() - 0.5) * h * 1.5; pt.push([a, ba - h * i]); } for (const q of pt) S.push([q[0], q[1], 1]); while (S.length < 25) { const i = 2 + Math.floor(Math.random() * (N - 4)), s = Math.random() < 0.5 ? -1 : 1; let x = pt[i][0], y = pt[i][1]; S.push([x, y, -1]); for (let k = 0; k < 3 && S.length < 25; k++) { x += s * h * (0.4 + Math.random()); y -= h * (0.5 + Math.random() * 0.6); S.push([x, y, 0]); } } S.push([0, ba, -1]);
  R.fl = { t, r: Math.max(1200, r), P: S.slice(0, 26).map((q) => [p[0] + qu[0] * q[0], p[1] + qu[1] * q[0], q[1], q[2]]), d: [p[0] / r, p[1] / r], n: Math.random() < 0.4 ? 2 : 1 };
};
const blitzBild = (t) => {
  const f = R.fl, H = U.b.h3; if (!f || !H) return 0; const b = t - f.t, h = b < 0 ? 0 : b < 70 ? 1 : b < 120 ? 0.3 : b < 210 ? 0.95 : b < 620 ? 0.95 * (1 - (b - 210) / 410) : 0; H.hell = h; if (h <= 0) { if (b > 620) R.fl = null; return 0; }
  const c = U.b.c, a = U.b.re, o = U.b.ho, w = U.b.vo; H.bl = new Float32Array(78); f.P.forEach((p, i) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], d = x * w[0] + y * w[1] + z * w[2]; H.bl[i * 3] = (x * a[0] + y * a[1] + z * a[2]) / Math.max(1, d); H.bl[i * 3 + 1] = (x * o[0] + y * o[1] + z * o[2]) / Math.max(1, d); H.bl[i * 3 + 2] = d < 1 ? -1 : p[3]; });
  H.bli = [f.d[0], f.d[1], 1 - 0.75 * sst(15000, 70000, f.r)]; H.hell = h * (1 - 0.55 * sst(12000, 80000, f.r)); return h;
};

/* ---------- Ein Bild: t Zeit, dt ms seit dem letzten ---------- */
const bild = (t, dt) => {
  const s = Math.min(0.12, dt / 1000), k = K, u = U, D = u.D, jetzt = zeitv == null ? Date.now() : zeitv;
  if (!u.S || jetzt - u.St > 4000 || jetzt < u.St) { u.S = gestirn(jetzt, D.la, D.lo); u.St = jetzt; } const S = u.S, z = wd = Object.assign({}, soll || lage({ k: S.al > 0 ? "sun" : "moon" }, D));
  k.fw = D0(z); const los = rege(); if (los) k.t += s; z.al = S.al; const tt = (((jetzt / 36e5 + z.off / 3600) % 24) + 24) % 24;
  /* Schwung nach dem Loslassen; nur beim Feuerwerk dreht sich das Bild langsam von selbst. Wo Häuser oder ein Hang im Weg stehen, im freien Bereich hin und her */
  if (k.ruhe > 0) k.ruhe -= s; let zi = los && k.ruhe <= 0 && !ruhe.matches ? 0.024 : 0;
  if (zi && u.bl.zone) { const m = u.bl.zone[0] + u.bl.zone[1] / 2, o = winkel(k.az - m); if (Math.abs(o) > Math.max(0.05, u.bl.zone[1] / 2 - 0.12)) k.ri = o > 0 ? -1 : 1; zi *= k.ri * Math.min(1, 0.35 + Math.max(0, u.bl.zone[1] / 2 - Math.abs(o)) * 2.2); }
  const az0 = k.az; if (Math.abs(k.sw) < 0.006) k.sw = 0; k.az += (zi + k.sw) * s; k.sw *= Math.exp(-s * 4.5);
  /* Weitblick: flach über den Ort bis zum Horizont, mit viel Himmel */
  if (fwan !== k.fw > 0.5) { fwan = !fwan; mass(); } const wb = flach() ? 1 : 0; if (wb && !u.bw) u.bw = u.w.blick(0.15, 1.45); k.wb = (k.wb || 0) + (wb - (k.wb || 0)) * (1 - Math.exp(-s * 3.5)); if (Math.abs(k.wb - wb) < 0.002) k.wb = wb;
  const nz = k.wb && u.bw ? lin(u.bl.ne(k.az), u.bw.ne(k.az), k.wb) : u.bl.ne(k.az); k.zo += (k.tz - k.zo) * (1 - Math.exp(-s * 3)); if (Math.abs(k.tz - k.zo) < 1e-3) k.zo = k.tz;
  k.ne3 = k.ne3 == null ? nz : k.ne3 + (nz - k.ne3) * (1 - Math.exp(-s * 7)); if (Math.abs(nz - k.ne3) < 2e-4) k.ne3 = nz;
  const cam = { az: k.az, ne: Math.max(0.13, Math.min(1.35, k.ne3 + k.nx)), d: (k.wb && u.bw ? lin(u.bl.d, u.bw.d, k.wb) : u.bl.d) * k.zo, x: 0, y: 0, z: u.w.H(0, 0) + 3 + u.bl.zh * Math.min(1, k.zo * 1.4 - 0.4), F: BF, cx: CX, cy: CY, W: BB, H: BH }, L = licht(z, S, tt, los ? s : 0); u.b.kamera(cam, BB, BH);
  z.s3 = u.b.richtung(strahl(S.az, S.al)); z.still = !los; z.hor = CY - Math.tan(cam.ne) * BF; z.dst = L.dst.map((v) => v * 255); z.saum = art === "kopf" ? Math.min(120, BH * 0.2) : 0;
  if (S.mal > (u.hz[Math.round(S.maz) % 360] || 0) - 1) { const m = strahl(S.maz, S.mal), so = strahl(S.az, S.al), q = m[0] * so[0] + m[1] * so[1] + m[2] * so[2], e = so.map((v, i) => v - m[i] * q), r = u.b.re, o = u.b.ho; z.m3 = u.b.richtung(m); z.mf = S.mf; z.mw = Math.atan2(-(e[0] * o[0] + e[1] * o[1] + e[2] * o[2]), e[0] * r[0] + e[1] * r[1] + e[2] * r[2]); } else z.m3 = null;
  /* Wind quer zum Bild: treibt Wolken und Tropfen nach links oder rechts */
  const quer = Math.sin((z.wd + 180) * GRAD - k.az); z.wq = quer; k.zu += winkel(k.az - az0) * 380 - (los ? s * (0.35 + z.wi * 0.085) * (Math.sign(quer) * (0.25 + 0.75 * Math.abs(quer))) : 0); z.zugx = k.zu; u.l.windw = Math.atan2(Math.cos((z.wd + 180) * GRAD), Math.sin((z.wd + 180) * GRAD));
  /* der Himmel braucht am längsten: beim Feuerwerk reicht er seltener */
  if (u.b.drei) { himmel3(z, S, t); u.b.wo.schritt(Math.min(200, dt)); if (!k.leer) { k.leer = 1; const c = cHim.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cHim.width, cHim.height); } }
  else if (!los || t - k.ht > (stufe ? 420 : 62) || k.ruhe > 0 || t < k.ht) { k.ht = t; k.leer = 0; HI.zeichne(t, z); }
  if (los) for (let q = s, w = stufe ? 0.065 : 0.045; q > 0; q -= w) u.l.schritt(Math.min(w, q), L, cam); k.L = L; k.cam = cam; k.U = u.l.bilder(L); u.b.zeichne(cam, L, k.U);
  if (z.art) { R.tr = t; HI.niederschlag(cVor, cVor.d, t, z); u.reg = 1; } else if (u.reg) { u.reg = 0; const c = cVor.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cVor.width, cVor.height); }
};

/* ---------- Taktgeber ---------- */
let raf = 0, vor = 0; const laeuft = () => !!U && !!O && !umbau && !document.hidden && nacht !== 1 && (art !== "kopf" || sichtbar) && !U.b.g.isContextLost();
const takt = () => (nacht === 2 ? 8 : K.ruhe > 0 || !rege() ? (stufe ? 30 : 60) : art === "gross" && !stufe ? 60 : stufe ? 20 : 30);

/* ---------- Nur zeichnen, wenn sich etwas ändert ----------
   Beim Drehen, Zoomen, anderem Wetter und beim Feuerwerk läuft das Bild. Sonst steht es: dann wird es in bis zu FEIN Durchgängen immer feiner und danach gar
   nicht mehr gezeichnet, das Gerät bleibt kühl. Langsame Geräte machen weniger Durchgänge, die leichte Fassung zeichnet einmal in voller Auflösung. */
const FEIN = 64, R = { n: 0, k: "", g: 0, tm: 0, tr: 0, tf: 0, soll: FEIN, lt: 0, ds: 0, dn: 0, weich: true, q: 0, bl: 0, lang: 0 }; let wach = 1, rollT = -1e9;
const rege = () => K.fw > 0.02 || !!U && U.l.rege;
const ruhigBild = (t) => {
  if (rege()) { wach = 1; if (R.q) { qual = R.q; R.q = 0; mass(); } return false; }
  /* geweckt: wieder in Bewegung */
  if (wach) { wach = 0; R.still = 0; R.n = R.g = 0; R.k = ""; clearTimeout(R.tm); if (R.q) { qual = R.q; R.q = 0; mass(); wach = 0; } return false; }
  if (!R.n) {
    const c = K.cam, L = K.L; if (!c || !L) return false; const k = [c.az, c.ne, c.d, c.cx, c.cy, L.schatten, L.nacht, L.schnee, L.nass, L.wolk, ...U.w.hr.filter((h) => h.al < 0.995).map((h) => h.al)].map((v) => (+v).toFixed(4)).join() + U.cv.width;
    if (k !== R.k) { R.k = k; R.g = 0; return false; } if (++R.g < 3) return false; R.n = 1; R.soll = FEIN; R.ds = R.dn = 0; R.lt = 0;
  }
  if (R.n <= R.soll) {
    /* nicht mitten im Weiterscrollen, und beim Öffnen erst, wenn die App fertig geladen hat */
    if (t - rollT < 260 || t - lz < 900 && art === "kopf") { R.lt = 0; regen3(t); return true; }
    if (stufe) { const a = performance.now(); if (qual < 1) { R.q = qual; qual = 1; mass(); wach = 0; } bild(t, 1); U.b.g.finish(); if (performance.now() - a > 3500 && !fest && ++R.lang > 2) { aufgeben("langsam"); return true; } R.n = R.soll + 1; R.tf = t; return true; }
    /* wie lange braucht ein Durchgang? Danach richtet sich, wie viele es werden */
    if (R.lt && R.n > 3) { R.ds += t - R.lt; R.dn++; if (R.dn >= 3 && fest !== 2) { const m = R.ds / R.dn; R.soll = Math.min(R.soll, m < 45 ? FEIN : m < 100 ? 32 : m < 220 ? 16 : 8);
      /* das weiche Himmelslicht braucht viele Durchgänge, mit wenigen gäbe es Flecken: dann ohne */if (R.weich && R.soll < 32) { R.weich = false; R.n = 1; R.lt = R.ds = R.dn = 0; } } } R.lt = t;
    if (U.b.drei) { himmel3(wd, U.S, t); U.b.wo.schritt(t - (R.wt || t)); R.wt = t; } if (U.b.fein(K.cam, K.L, K.U, R.n - 1, R.weich)) R.n++; else R.n = R.soll + 1; if (R.n > R.soll) R.tf = t; regen3(t); return true;
  }
  /* die Wolken werden noch gerechnet oder überblendet: gleich fertig machen; das Nachrechnen später läuft gemütlich im Schlaf mit */
  if (U.b.drei && U.b.wo.offen && !(wd && wd.neb) && (!R.still || !ziehen(t))) { zieh(t); regen3(t); return true; }
  /* fertig: schlafen. Regen und Schnee fallen weiter und Blitze zucken (sehr sparsam), sonst reicht ein Blick jede Minute: ist die Sonne weitergewandert (alle 4 Minuten), beginnt das Feuerwerk? */
  R.still = 1; if (zeitv == null && t - R.tf > 240000 || wd && D0(wd) > 0.02) { wach = 1; return false; }
  cancelAnimationFrame(raf); raf = 0; clearTimeout(R.tm); const re = wd && wd.art && !ruhe.matches, bz3 = !ruhe.matches && gewitter3(), zi = ziehen(t), an = re || bz3 || zi; if (re) regen3(t); if (bz3) blitze3(t); if (zi && t - (R.zt || 0) > 120) zieh(t, 1); R.tm = setTimeout(() => { if (!raf && laeuft()) { vor = 0; raf = requestAnimationFrame(lauf); } }, re || R.fl ? (nacht === 2 ? 120 : stufe ? 60 : 42) : an ? 125 : 60000); return true;
};
/* Wolken ziehen lassen: etwa 8-mal je Sekunde nur den Himmel hinter dem fertigen Land neu einsetzen. Am Handy nach 3 Minuten ohne Berührung Schluss */
const ziehen = (t) => !!U && U.b.drei && !ruhe.matches && nacht === 0 && zeitv == null && !!wd && !wd.neb && wd.tl + wd.ml + wd.ci > 0.05 && (art === "wand" || t - R.tf < 180000);
const zieh = (t, tick) => {
  const s = Math.min(0.5, (t - (R.zt || t)) / 1000), z = wd; R.zt = t; if (zeitv == null) { const zu = (z.wd + 180) * GRAD, v = 2 + z.wi * 0.34; K.zx = (K.zx || 0) + Math.sin(zu) * v * s; K.zy = (K.zy || 0) + Math.cos(zu) * v * s; }
  himmel3(z, U.S, t); U.b.wo.schritt(s * 1000, zeitv == null && R.n > R.soll ? 5000 : 900, tick ? 30 : s * 1000); blitzBild(t); U.b.zeig(K.cam);
};
/* blitzt es hier oder in der Umgebung? */
const gewitter3 = () => !!U && U.b.drei && nacht === 0 && !!wd && (wd.art === "gewitter" || zeitv == null && !!U.blz && U.blz.length > 0);
const blitze3 = (t) => { if (R.fl) { blitzBild(t); if (!R.fl) U.b.h3.hell = 0; U.b.zeig(K.cam); return; } if (!R.bl || t < R.bl - 2e4) R.bl = t + 2500; if (t < R.bl) return; blitzNeu(t); const n = U.blz && U.blz.length || 1; R.bl = t + (3500 + Math.random() * 7000) / Math.min(2, 0.7 + n * 0.1); blitzBild(t); U.b.zeig(K.cam); };
const regen3 = (t) => {
  const z = wd; if (!z || !z.art || t - R.tr < 38) return; R.tr = t; HI.niederschlag(cVor, cVor.d, t, z);
  if (z.art === "gewitter" && !ruhe.matches && !U.b.drei) { if (t > R.bl + 750 || t < R.bl - 2e4) R.bl = t + 5000 + Math.random() * 7000; if (t >= R.bl) { z.still = false; HI.zeichne(t, z); z.still = true; } }
};
addEventListener("scroll", () => { rollT = performance.now(); }, { passive: true });
const as = { n: 0, s: 0, gut: 0, auf: -1e9, warte: 2500 };
const lauf = (t) => {
  raf = 0; if (!laeuft()) return; const f = takt();
  raf = requestAnimationFrame(lauf); if (vor && t - vor < 1000 / f - 4) return; const dt = vor ? t - vor : 33; vor = t; try { if (ruhigBild(t)) return; bild(t, Math.min(100, dt)); } catch (e) { console.error(e); if (++fehler > 3) return aufgeben("Fehler: " + (e && e.message)); }
  bz += (Math.min(dt, 400) - bz) * 0.03; bn++; if (dt > 1500) return;
  /* Auflösung an das Gerät anpassen: bleibt es unter der gewünschten Bilderzahl, wird in Bewegung etwas gröber gezeichnet, läuft es länger gut, wieder feiner. Die ersten Sekunden (die App lädt noch) zählen nicht */
  if (!stufe) {
    if (t - lz < 1500) return; const b = U.b, m = as; m.n++; m.s += dt; if (m.n < 40 && !(m.n > 5 && m.s > 1500)) return; const z = m.n, q = m.s / z; m.n = m.s = 0; b.sc = b.sc || 1;
    if (q > 1150 / f && b.sc > 0.5) { if (t - m.auf < 5000) m.warte = Math.min(120000, m.warte * 2); b.sc = Math.max(0.5, b.sc * Math.max(0.8, Math.min(0.94, Math.sqrt(1000 / f / q) + 0.04))); m.gut = 0; }
    else if (q < 1060 / f && b.sc < 1) { m.gut += q * z; if (m.gut > m.warte) { b.sc = Math.min(1, b.sc * 1.07); m.gut = 0; m.auf = t; } }
    /* selbst mit halber Auflösung unter 8 Bildern je Sekunde: leichte Fassung */
    if (q > 125 && b.sc <= 0.5) { if (++sehr > 2 && !fest) leichter(); } else sehr = 0; return;
  }
  if (fest || t - lz < 4500) return; qs += dt; qn++; if (qn < 45 && (qs < 2500 || qn < 8)) return; const m = qs / qn; qs = qn = 0;
  if (m > Math.max(66, 1400 / f) && qual > 0.42) { qual = Math.max(0.42, qual * Math.max(0.65, Math.min(0.84, Math.sqrt(36 / m)))); mass(); bild(t, 1); }
};
/* leichte Fassung; die App merkt sie sich (O.stufeNeu), damit das Gerät beim nächsten Öffnen gleich richtig anfängt. Die Welt wird neu gebaut, bis dahin bleibt das letzte Bild stehen */
const leichter = () => { if (stufe) return; stufe = 1; sehr = 0; lz = performance.now(); if (O && O.stufeNeu) O.stufeNeu(1); qual = 0.7; const u = U; umbau = true; cancelAnimationFrame(raf); raf = 0; auf(u.txt, ++nr).then(() => { umbau = false; }, (e) => { umbau = false; meldung(e); }); };
let umbau = false, sehr = 0, lz = 0, fehler = 0, bz = 33, bn = 0, bau = 0, neuT = 0; /* neu = 0: nur weitermachen, wo es aufgehört hat (das fertige Bild steht noch) */
const weiter = (neu = 1) => { if (neu) wach = 1; if (!raf && laeuft()) { vor = 0; raf = requestAnimationFrame(lauf); } };
const aufgeben = (grund) => { const o = O; ab(); if (o && o.aus) o.aus(grund); };

/* ---------- Aufbauen ---------- */
const ABBRUCH = "anderer Ort", inRuhe = async (G, n) => { for (;;) { const t = performance.now(); let r; do r = G.next(); while (!r.done && r.value !== "warte" && performance.now() - t < 7); if (n !== nr) throw new Error(ABBRUCH); if (r.done) return; await (r.value === "warte" ? pause(16) : luft()); if (n !== nr) throw new Error(ABBRUCH); } };
const wegmit = (u) => { if (!u) return; if (u.cv.parentNode) u.cv.remove(); u.weg = 1; if (u.b) u.b.frei(); u.cv.width = u.cv.height = 1; };
const baue = async (txt, n) => {
  const D = await ladeWelt(JSON.parse(txt)); if (n !== nr) throw new Error(ABBRUCH); await luft(); const kl = klimaVon(D, monat()), w = new Welt3(D, kl, stufe > 0); await inRuhe(w.bauen(), n); const bl = w.blick(); w.blick0 = bl.d / 232; await luft(); if (n !== nr) throw new Error(ABBRUCH);
  const u = { D, w, bl, hz: horizont(D), cv: document.createElement("canvas"), txt }; u.cv.className = "umgw0"; u.cv.width = u.cv.height = 2;
  try { u.b = new Bild3(u.cv, w); u.b.g.getExtension("WEBGL_lose_context"); await inRuhe(u.b.bauen(), n); u.l = new Leben3(w, u.b); } catch (e) { wegmit(u); throw e; }
  return u;
};
const zeige = (u) => {
  const alt = U; umbau = false; U = u; wegmit(alt); lz = performance.now(); qs = qn = 0; R.q = 0; R.weich = true; buehne.insertBefore(u.cv, cVor); soll = letzte ? lage(letzte, u.D) : null; wetterK = soll ? aussehen(soll) : ""; u.blz = BLZ; u.zell = []; R.fl = null; H3.lk = ""; if (RA) setTimeout(radarEin, 0); wd = null; fehler = 0;
  Object.assign(K, { tz: 1, zo: 1, nx: 0, sw: 0, ne3: null, ri: 1, t: 0, ht: -1e9, L: null, cam: null }); K.az = mitte((u.D.th || 0) * GRAD);
  /* das Handy hat den Grafikspeicher geholt: neu aufbauen, sobald man wieder da ist */
  u.cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (u.weg) return; const neu = () => { if (u.weg || U !== u || !O) return; if (document.hidden) return document.addEventListener("visibilitychange", neu, { once: true }); if (++verl > 4) return aufgeben("Grafik"); auf(u.txt, ++nr).catch(meldung); }; setTimeout(neu, 400); });
  mass(); cancelAnimationFrame(raf); raf = 0; bild(performance.now(), 33); weiter(); bau = Math.round(performance.now() - neuT); if (O.da) O.da(true); text();
};
const auf = async (txt, n) => zeige(await baue(txt, n));
const meldung = (e) => { const m = String(e && e.message || e); if (m === ABBRUCH) return; console.warn("Umgebung:", m); if (/WebGL|Grafik/.test(m)) aufgeben("Grafik"); else if (O && O.fehlt) O.fehlt(m); };
let wo = null, wdh = 0, lade = null;
/* Ort anzeigen: gemerkt oder neu gerechnet. sparen: keinen neuen Ort laden (Datensparmodus). weich: das alte Bild bleibt, bis das neue fertig ist
   (gleiches Wetter, nur genauerer Standort) */
const ort = (la, lo, o = {}) => {
  la = +la; lo = +lo; if (!O || !isFinite(la) || !isFinite(lo) || Math.abs(la) > 84) { verstecke(); wo = null; if (O && O.fehlt) O.fehlt("Pol"); return Promise.resolve(false); }
  if (wo && abstand(la, lo, wo[0], wo[1]) < (U || lade ? NAHBEI : 1) && (U || lade) && !o.neu) return lade || Promise.resolve(true);
  if (!o.weich && wo && abstand(la, lo, wo[0], wo[1]) >= NAHBEI) { verstecke(); letzte = null; RA = null; BLZ = []; } wo = [la, lo]; const n = ++nr; clearTimeout(wdh); neuT = performance.now();
  const p = (async () => {
    let r = null; try { r = await hole(la, lo); } catch (e) { console.warn("Umgebung, Speicher:", e && e.message); } if (n !== nr) return false; const alt = r && Date.now() - r.z > (r.vorl ? 6 * 36e5 : 150 * 864e5);
    if (r) { await auf(r.t, n); if (!alt || o.sparen) return true; await pause(8000); if (n !== nr) return true; } else if (o.sparen) return false;
    const t = await rechne(la, lo); let v = 0; try { v = JSON.parse(t).luecke; } catch (e) {} merke(la, lo, t, v).catch((e) => console.warn("Umgebung, Speicher:", e && e.message)); if (n !== nr) return false; if (!r) await auf(t, n); return true;
  })();
  lade = p; p.then(() => { if (lade === p) lade = null; }, (e) => { if (lade === p) lade = null; meldung(e); /* kein Netz: nach einer Minute noch einmal, höchstens dreimal */ if (n === nr && O && !U && /Netz|Karte|Zeit|fetch/i.test(String(e && e.message)) && (o.mal || 0) < 3) wdh = setTimeout(() => { wo = null; ort(la, lo, Object.assign({}, o, { mal: (o.mal || 0) + 1 })); }, 60000); });
  return p.catch(() => false);
};
const verstecke = () => { nr++; lade = null; if (WQ.size) wkAus(ABBRUCH); if (art === "gross") gross(false); if (U) { wegmit(U); U = null; } if (O && O.da) O.da(false); };

/* ---------- Drehen, Zoomen, Antippen ---------- */
const griff = (el) => {
  const P = new Map(); let weg = 0; const zoom = () => art !== "kopf";
  el.addEventListener("pointerdown", (e) => { if (!U || e.button > 0) return; P.set(e.pointerId, [e.clientX, e.clientY]); weg = 0; if (zoom()) try { el.setPointerCapture(e.pointerId); } catch (x) {} });
  el.addEventListener("pointermove", (e) => {
    const q = P.get(e.pointerId); if (!q || !U) return; const dx = (e.clientX - q[0]) / MS, dy = (e.clientY - q[1]) / MS;
    if (P.size === 2) { const [a, b] = [...P.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); P.set(e.pointerId, [e.clientX, e.clientY]); const [c, d] = [...P.values()], d1 = Math.hypot(c[0] - d[0], c[1] - d[1]); if (zoom()) K.tz = K.zo = Math.max(0.28, Math.min(2.6, K.zo * d0 / Math.max(20, d1))); weg = 99; K.ruhe = 4; weiter(); return; }
    weg += Math.abs(dx) + Math.abs(dy); if (weg < 7) return; if (!P.get(e.pointerId)[2]) { try { el.setPointerCapture(e.pointerId); } catch (x) {} } P.set(e.pointerId, [e.clientX, e.clientY, 1]); K.az -= dx * 0.0052; K.sw = -dx * 0.0052 * 24; K.ruhe = 3.5; if (zoom()) K.nx = Math.max(-0.30, Math.min(0.85, K.nx + dy * 0.0042)); weiter();
  });
  const los = (e) => { if (!P.delete(e.pointerId)) return; if (e.type === "pointerup" && weg < 7 && art === "kopf") gross(true); }; el.addEventListener("pointerup", los); el.addEventListener("pointercancel", los);
  el.addEventListener("wheel", (e) => { if (!zoom() || !U) return; e.preventDefault(); K.tz = K.zo = Math.max(0.28, Math.min(2.6, K.zo * Math.exp(e.deltaY * 0.0011))); K.ruhe = Math.max(K.ruhe, 1.5); weiter(); }, { passive: false });
};

/* ---------- Großes Bild ---------- */
let UI = null; const KREUZ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const NEU = (n, k, h) => { const e = document.createElement(n); if (k) e.className = k; if (h != null) e.innerHTML = h; return e; };
const oberflaeche = () => {
  if (UI) return UI; const v = NEU("div", "umgg"), b = NEU("div", "umggb"), o = NEU("div", "umggo"), n = NEU("div"), x = NEU("button", "iconbtn", KREUZ), u = NEU("div", "umggu"), t = NEU("p"), k = NEU("div", "umggk"), q = NEU("small", "", "Karte: © OpenStreetMap-Mitwirkende, © OpenMapTiles, OpenFreeMap. Höhen: © Mapterhorn. Farben, Fenster und Gärten sind erfunden.");
  v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", "Umgebung groß"); v.hidden = true; x.type = "button"; x.setAttribute("aria-label", "Schließen"); t.setAttribute("aria-live", "polite"); o.append(n, x); u.append(t, k, q); v.append(b, o, u); document.body.append(v); UI = { v, b, n, x, t, k };
  x.onclick = () => gross(false); griff(b);
  k.addEventListener("click", (e) => { if (!e.target.closest("button") || !U) return; const an = U.l.fwStart(); if (an) { K.nx = Math.min(K.nx, -0.12); K.tz = 1; weiter(); } text(an ? "<b>Feuerwerk</b>, nur gespielt" : "<b>Geht hier nicht</b><br>In der Nähe steht kein Haus."); if (an) setTimeout(() => { if (UI) text(); }, 30000); });
  k.innerHTML = '<button type="button">Feuerwerk</button>'; return UI;
};
const text = (h) => { if (!UI || art !== "gross") return; UI.t.innerHTML = h || "Mit den Fingern drehen und zoomen. Hältst du kurz still, wird das Bild ganz fein."; };
const kopfzeile = () => { if (!UI || !O || !O.titel) return; const [a, b] = O.titel(); UI.n.textContent = ""; const x = NEU("b"), y = NEU("span"); x.textContent = a; y.textContent = b; UI.n.append(x, y); };
const setz = (a, wohin) => { art = a; wohin.prepend(buehne); Object.assign(K, { nx: 0, tz: 1 }); mass(); if (U) { cancelAnimationFrame(raf); raf = 0; if (laeuft()) bild(performance.now(), 33); } weiter(); };
let vorher = null, amScroll = "";
const gross = (an) => {
  if (an && (!U || art !== "kopf") || !an && art !== "gross") return; oberflaeche(); UI.v.hidden = !an;
  if (an) { vorher = document.activeElement; amScroll = document.documentElement.style.overflow; document.documentElement.style.overflow = "hidden"; kopfzeile(); setz("gross", UI.b); text(); UI.x.focus({ preventScroll: true }); }
  else { document.documentElement.style.overflow = amScroll; K.ruhe = K.nx = K.sw = 0; K.tz = 1; if (U) U.l.fwAn = 0; setz("kopf", O.box); if (vorher && vorher.focus) vorher.focus({ preventScroll: true }); }
  if (O.gross) O.gross(an);
};

/* ---------- Anschluss an die App ---------- */
let RA = null, BLZ = []; const radarEin = () => {
  if (!U || !U.b.drei) return; const r = zeitv == null ? RA : null; U.b.wo.radar(r && r.d, r ? r.n : 1); U.zell = [];
  if (r) { for (let y = 0; y < r.n; y++) for (let x = 0; x < r.n; x++) { const v = r.d[y * r.n + x]; if (v > 150) U.zell.push([(x + 0.5) / r.n * RKM - RKM / 2, (y + 0.5) / r.n * RKM - RKM / 2, v]); } U.zell.forEach((q) => { q[3] = q[2] + Math.random() * 20; }); U.zell.sort((a, b) => b[3] - a[3]).splice(12); }
  weiter();
};
let wetterK = "";
let RO = null, IO = null, rt = 0; const nachmessen = () => { clearTimeout(rt); rt = setTimeout(() => { if (!O) return; const v = U ? U.cv.width + "x" + U.cv.height + CX.toFixed(1) + CY.toFixed(1) : "", q = wach; mass(); if (U && !q && v === U.cv.width + "x" + U.cv.height + CX.toFixed(1) + CY.toFixed(1)) { wach = 0; return weiter(0); } if (U && laeuft()) { cancelAnimationFrame(raf); raf = 0; bild(performance.now(), 16); } weiter(); }, 90); };
document.addEventListener("visibilitychange", weiter); document.addEventListener("keydown", (e) => { if (e.key === "Escape" && art === "gross") gross(false); }); ruhe.addEventListener && ruhe.addEventListener("change", weiter);
/* geht es auf diesem Gerät überhaupt? */
const kann = () => { try { if (!window.Worker || !window.indexedDB || typeof ResizeObserver === "undefined") return false; const c = document.createElement("canvas"), g = c.getContext("webgl2"); if (!g) return false; const e = g.getExtension("WEBGL_lose_context"), ok = g.getParameter(g.MAX_TEXTURE_SIZE) >= 2048; if (e) e.loseContext(); return ok; } catch (e) { return false; } };
const ab = () => { if (!O) return; if (art === "gross") gross(false); nr++; wkAus("aus"); clearTimeout(wdh); cancelAnimationFrame(raf); raf = 0; if (U) { wegmit(U); U = null; } buehne.remove(); if (RO) RO.disconnect(); if (IO) IO.disconnect(); if (HI) { HI.frei(); HI = null; } const o = O; O = null; wo = null; lade = null; art = "kopf"; if (o.da) o.da(false); };
return {
  v: 1, kann,
  /* o: box (Platz im Kopf), fen (freies Fenster darin), da(an), aus(grund), titel() -> [Ort, Zeile darunter], wfrei() -> freier Bereich der Wandanzeige [x0, y0, x1, y1] */
  start(o) { if (O) return; O = o; art = "kopf"; stufe = o.stufe ? 1 : 0; qual = stufe ? 0.7 : 1; sehr = R.lang = R.q = 0; umbau = false; o.box.prepend(buehne); const gr = o.griff || o.fen; if (!gr.umg) { gr.umg = 1; griff(gr); } RO = new ResizeObserver(nachmessen); RO.observe(buehne); RO.observe(o.fen); if (window.IntersectionObserver) { IO = new IntersectionObserver((e) => { sichtbar = e[e.length - 1].isIntersecting; weiter(0); }, { rootMargin: "-40px 0px 0px 0px" }); IO.observe(o.box); } mass(); },
  ort, ab, gross,
  /* gleich aussehendes Wetter (nur die Temperatur ein Zehntel anders) zeichnet nichts neu */
  wetter(d) { letzte = d; if (U) { soll = lage(d, U.D); const k = aussehen(soll); weiter(k !== wetterK); wetterK = k; } if (art === "gross") kopfzeile(); },
  /* Regen rund um den Ort aus dem Radar: Uint8Array n × n über 128 km (Zeile 0 im Süden, 0 trocken, 255 ab 50 mm je Stunde), null: keiner. Nur „jetzt“ */
  radar(d, n) { RA = d ? { d, n } : null; radarEin(); },
  /* gemessene Blitze: [[Ost in m, Nord in m, Stärke], …] */
  blitze(L) { BLZ = L || []; if (U) { U.blz = BLZ; weiter(0); } },
  /* andere Uhrzeit zeigen (Stundenleiste, Zeitraffer): Zeitpunkt in ms, null: jetzt */
  zeit(t) { const n = t == null ? null : +t; if (n === zeitv) return; const j = zeitv == null || n == null; zeitv = n; if (j) radarEin(); weiter(); },
  /* Weitblick im Kopf der Startseite an oder aus */
  weit(an) { weitb = !!an; K.ruhe = 0; K.az = U ? mitte(K.az) : K.az; mass(); if (ruhe.matches && U) { K.wb = weitb ? 1 : 0; K.ne3 = null; } if (laeuft()) bild(performance.now(), 1); weiter(); return weitb; },
  /* das Bild, wie es gerade zu sehen ist, als eine Zeichenfläche (zum Teilen), dazu die Stelle des Orts darin */
  foto() { if (!U || !HI) return null; if (R.n > 8 && !wach && U.b.zeig(K.cam)) { if (wd && !U.b.drei) HI.zeichne(performance.now(), wd); } else { bild(performance.now(), 1); wach = 1; weiter(); } const q = U.cv, c = document.createElement("canvas"), k = q.height / BH; c.width = q.width; c.height = q.height; const g = c.getContext("2d"); g.drawImage(cHim, 0, 0, c.width, Math.min(BH, BU + 4) * k); g.drawImage(q, 0, 0); g.drawImage(cVor, 0, 0, c.width, c.height); return { c, x: CX / BB * c.width, y: CY / BH * c.height }; },
  /* Horizont rundum am Ort (Grad je Himmelsrichtung, 0 = Norden) oder null, solange kein Bild da ist */
  get horizont() { return U ? U.hz : null; }, berg,
  /* Wandanzeige: el = Hintergrund der Wandanzeige oder null */
  wand(el) { if (!O) return; if (art === "gross") gross(false); if (el) { if (!el.umg) { el.umg = 1; griff(el); } setz("wand", el); } else if (art === "wand") { setz("kopf", O.box); } },
  /* 1: Nachtanzeige (steht still), 2: gedimmt (langsam), 0: normal */
  nacht(n) { nacht = +n || 0; weiter(); }, neumessen: nachmessen,
  get da() { return !!U; }, get art() { return art; },
  /* wie flüssig läuft es: ms je Bild im Mittel, Zahl der Bilder, Feinheit, sparsam, Aufbau in ms, Dreiecke in Tausend */
  get stufe() { return stufe; },
  mess: () => ({ st: stufe, ms: Math.round(bz), n: bn, q: +(stufe ? qual : U && U.b.sc || 1).toFixed(2), f: R.n > R.soll ? R.soll : 0, fm: R.dn ? Math.round(R.ds / R.dn) : 0, bau, d: U ? Math.round((U.b.gez || U.b.dreiecke) / 1000) : 0, v: verl }),
  /* für Tests */
  fest(n) { fest = n; }, weiter: () => weiter(), leichter: () => leichter(), pruef: () => ({ U, K, HI, BB, BH, MS, CX, CY, BF, BU, qual, wd, soll, R, takt: takt(), lauf: !!raf }), bild: (t, dt) => bild(t, dt), lage, gestirn
};
})();
