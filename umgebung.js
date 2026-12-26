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
uniform mat4 VP,LP;uniform mat4 M;uniform vec3 lack;out vec3 P,N;out vec2 U;flat out vec4 K;out vec3 C;flat out float art;out vec4 S;out float zl;
void main(){vec3 q=p,m=n;C=c.rgb;art=floor(c.a*255.+.5);K=floor(k*255.+.5);
#ifdef INST
float s=sin(i1.x),o=cos(i1.x);q*=i0.w;q.xy=vec2(q.x*o-q.y*s,q.x*s+q.y*o);m.xy=vec2(m.x*o-m.y*s,m.x*s+m.y*o);q+=i0.xyz;C*=i1.yzw;
#endif
#ifdef MOD
q=(M*vec4(p,1.)).xyz;m=mat3(M)*n;if(art==20.)C=lack;
#endif
P=q;N=m;U=uv;gl_Position=VP*vec4(q,1.);zl=q.z;S=LP*vec4(q,1.);}`;
const FS3=`#version 300 es
precision highp float;precision highp sampler2DShadow;in vec3 P,N;in vec2 U;flat in vec4 K;in vec3 C;flat in float art;in vec4 S;in float zl;out vec4 aus;
uniform sampler2D tB,tM,tB2,tM2,tN,tF;uniform sampler2DShadow tS;uniform vec3 aug,sonne,sonL,p3,p10,licht,dst,himmel,warm;uniform float saum,V,tag,nacht,schnee,nass,t,an,schatten,wolk,nebT,dunkel,modell,blau,scheinw,innen,blitz,sgr,la,nahD;uniform vec2 zug;uniform vec4 ziel;
float h1(vec3 q){return fract(sin(dot(q,vec3(12.9898,78.233,37.719)))*43758.5453);}
float bay(vec2 p){ivec2 q=ivec2(p)&3;int i=q.x+q.y*4;int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);return (float(m[i])+.5)/16.;}
void main(){
#ifndef BODEN
#ifndef MOD
/* Häuser und Bäume direkt vor der Kamera werden durchsichtig */
float na=distance(aug,P)/nahD;if(na<1.&&smoothstep(.50,1.,na)<bay(gl_FragCoord.xy))discard;
/* beim Zuschauen bekommt ein Haus, das vor dem Ereignis steht, ein Fenster */
if(ziel.w>.02){vec3 zv=ziel.xyz-aug,zq=P-aug;float zd=length(zv),zt=dot(zq,zv)/zd;if(zt/zd<.94&&(1.-smoothstep(.13,.23,length(zq-zv/zd*zt)/max(zt,1.)))*ziel.w>bay(gl_FragCoord.xy))discard;}
#endif
#endif
vec3 n=normalize(N),b=C;float str=0.,lam=0.,was=0.,glut=0.,glanz=0.;vec3 gl=vec3(0.);
#ifdef BODEN
float r=length(P.xy);
#ifdef NAH
if(r>1010.)discard;
#endif
vec2 a=(P.xy+${W3S}.)/${2*W3S}.,a2=(P.xy+${W3G}.)/${2*W3G}.;a.y=1.-a.y;a2.y=1.-a2.y;
#ifdef NAH
vec3 g2=texture(tB2,a2).rgb;vec4 m2=texture(tM2,a2);vec2 q=abs(P.xy)/${W3S}.;float f=1.-smoothstep(.90,.985,max(q.x,q.y));if(f>0.){vec4 m1=texture(tM,a);b=mix(g2,texture(tB,a).rgb,f);m2=mix(m2,m1,f);}else b=g2;str=m2.r;lam=m2.g;was=m2.b;
float fr=texture(tF,a).r*f;
#else
float fr=0.;if(art==4.)was=1.;b*=.90+.22*texture(tN,P.xy/900.).r+.10*texture(tN,P.xy/190.).r;
#endif
#else
float fr=0.;
if(art>=1.&&art<=4.){float s=K.z,cw=K.w*.1;vec2 q=vec2(fract(U.x),fract(U.y)),z=floor(U),fw=fwidth(U)+1e-5;float ww=art==1.?1.15:art==2.?1.55:art==3.?cw*.80:cw*.62,hw=min(.42,.5*ww/cw),hh=art==1.?.23:art==2.?.25:art==3.?.38:.12,my=art==4.?.74:.55;vec2 d=abs(q-vec2(.5,my))-vec2(hw,hh);float m=clamp(.5-d.x/fw.x,0.,1.)*clamp(.5-d.y/fw.y,0.,1.),ra=clamp(.5-(d.x-.13/cw)/fw.x,0.,1.)*clamp(.5-(d.y-.045)/fw.y,0.,1.),av=4.*hw*hh,l=clamp(max(fw.x,fw.y)*1.7-.35,0.,1.);float ok=step(0.,U.y)*step(U.y,s);if(art==4.)ok*=step(s-1.,U.y);m=mix(m,av,l)*ok;ra=mix(ra,av,l)*ok;
b=mix(b,art==3.?b:mix(b,vec3(1.),.45),ra*(1.-m)*.8);vec3 gg=mix(vec3(.20,.25,.35),himmel,art==3.?.50:.26);b=mix(b,gg,m*(art==3.?.92:.86));float e=h1(vec3(z,K.y+K.x*7.));float an1=art==3.?.40:art==4.?.16:art==2.?.44:.50;float lit=step(e,an1*an);lit=mix(lit,an1*an,l);vec3 lf=e*31.-floor(e*31.)>.86?vec3(.86,.92,1.):vec3(1.,.80,.47);gl=lf*m*lit*(.62+.38*fract(e*97.));glut=1.;
if(art==1.&&K.x>.5&&U.y<1.&&z.x==floor(K.y/100.*max(1.,floor(K.x)))){vec2 e2=abs(vec2(q.x-.5,U.y-.36))-vec2(.5/cw,.36);float tu=step(e2.x,0.)*step(e2.y,0.)*(1.-l);b=mix(b,vec3(.42,.27,.19),tu);gl*=1.-tu;}}
else if(art==10.){float f=fwidth(U.y),l=clamp(1.-f*2.6,0.,1.);b*=1.-.13*l*smoothstep(.72,.95,fract(U.y/.42));b*=.95+.10*h1(vec3(floor(U.x/.9),floor(U.y/.42),1.))*l;}
else if(art==12.){vec2 q=fract(U/vec2(1.05,1.7));float l=clamp(1.-fwidth(U.x)*2.,0.,1.);b=mix(vec3(.10,.16,.32),himmel,.18);b=mix(b,vec3(.55,.62,.72),l*max(step(.95,q.x),step(.97,q.y)));glanz=.5;}
else if(art==21.){b=mix(vec3(.13,.17,.24),himmel,.30);gl=vec3(1.,.86,.62)*innen;glut=1.;glanz=.6;}
#ifdef MOD
if(art==22.){gl=vec3(1.,.95,.80)*max(scheinw,.25);glut=1.;b=vec3(.95);}else if(art==23.){gl=vec3(1.,.10,.06)*max(scheinw*.8,.10)*(1.+K.x);glut=1.;b=vec3(.62,.08,.08);}else if(art==25.){float q=step(.5,fract(t*2.4+K.x*.5));gl=vec3(.12,.34,1.)*blau*q*1.6;b=vec3(.12,.24,.72);glut=1.;}else if(art==26.){float q=step(.5,fract(t*1.5+K.x*.5));gl=vec3(1.,.56,.08)*blau*q*1.4;b=vec3(.92,.52,.10);glut=1.;}else if(art==20.)glanz=.25;
#endif
#endif
float s1=1.;
#ifndef FERN
if(schatten>0.){vec3 q=S.xyz/S.w*.5+.5;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.){float e=1./2048.,z=q.z-.0012;s1=(texture(tS,vec3(q.xy+vec2(-e,-e)*.7,z))+texture(tS,vec3(q.xy+vec2(e,-e)*.7,z))+texture(tS,vec3(q.xy+vec2(-e,e)*.7,z))+texture(tS,vec3(q.xy+vec2(e,e)*.7,z)))*.25;float ra=smoothstep(.42,.5,max(abs(q.x-.5),abs(q.y-.5)));s1=mix(s1,1.,ra);}}
#ifdef BODEN
if(ziel.w>.02&&schatten>0.){vec3 zv=ziel.xyz-aug,zq=P-aug;float zd=length(zv),zt=dot(zq,zv)/zd;s1=mix(s1,1.,(1.-smoothstep(.10,.24,length(zq-zv/zd*zt)/max(zt,1.)))*ziel.w*.55);}
#endif
#endif
float lam1=max(0.,dot(n,sonL)),cs=wolk>0.?smoothstep(1.-wolk*.95,1.25-wolk*.85,texture(tN,(P.xy+zug)/1500.).r*1.35):0.;float l=mix(.42+.30*n.z,mix(.13+.10*n.z,.20+lam1*1.02,s1*(1.-cs*.72)),schatten);
vec3 v=normalize(aug-P);float oben=smoothstep(.30,.75,n.z);
#ifdef BODEN
float hs=smoothstep(sgr-160.,sgr+330.,P.z+r*r*6.83e-8+(texture(tN,P.xy/2600.).r-.5)*900.-(1.-n.z)*420.)*.94;float sn=max(schnee*oben*(1.-str*.42),hs*smoothstep(.15,.5,n.z))*(1.-fr*.95)*(1.-was);
#else
float sn=schnee*oben*(art==21.||art==22.||art==23.||art==25.||modell>.5?0.18:1.);if(art==30.)sn=schnee*smoothstep(.12,.55,n.z)*.85;
#endif
if(sn>0.)b=mix(b,vec3(.93,.95,1.),sn*(.80+.20*step(.35,sn)));
if(nass>0.&&str>.05)b*=1.-.38*nass*str*(1.-sn);
vec3 T=mix(mix(p10,p3,.30),b*licht*mix(.56,1.20,clamp(l,0.,1.2)),.86);vec3 X=mix(mix(p10,p3,.40),b*vec3(.62,.64,.90)*(.72+.42*n.z),.30);vec3 c=mix(T,X,nacht);c*=1.-.34*dunkel*(1.-nacht);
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
float d=distance(aug,P);float hz=nebT>0.?mix(1.-exp(-d/330.),1.-exp(-d/60000.),smoothstep(nebT-120.,nebT+160.,P.z)):1.-exp(-d/V);c=mix(c,dst,hz);aus=vec4(c,1.);if(saum>0.)aus*=smoothstep(0.,1.,gl_FragCoord.y/saum);}`;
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
   for(const s of ST)if(s[0]<=4)zieh(s,s[1]/10+(s[0]===4?.5:s[0]<=0?1.4:stadt||s[0]===3?2.6:1),s[0]===0||!stadt&&s[0]<3?"rgb(150,152,140)":s[0]===4?"rgb(150,150,146)":"rgb(182,180,172)");
   for(const s of ST)if(s[0]<=4)zieh(s,s[1]/10,s[0]===4?"rgb(132,133,134)":s[0]===3?"rgb(112,115,120)":"rgb(98,102,109)");
   if(fein){c.lineCap="butt";for(const s of ST)if(s[0]<=2&&!s[2])zieh(s,s[0]<2?.20:.15,"rgba(240,240,236,.92)",[3*k,s[0]<2?4.5*k:5*k]);for(const s of ST)if(s[0]===0)zieh(s,.2,"rgba(240,240,236,.9)",[5*k,7*k]);c.setLineDash([]);c.lineCap="round"}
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
  yield;this.g1=eine(W3S,this.leicht?1536:2048,1);yield;this.g2=eine(W3G,this.leicht?1024:2048,0);yield;for(const G of[this.g1,this.g2]){const m=G.m;for(const l of this.lampen){const x=G.X2(l[0]*.7+l[3]*.3),y=G.Y2(l[1]*.7+l[4]*.3),r=13*G.q;if(x<-r||y<-r||x>1024+r||y>1024+r)continue;const g=m.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,"rgb(0,210,0)");g.addColorStop(.4,"rgb(0,88,0)");g.addColorStop(1,"rgb(0,0,0)");m.fillStyle=g;m.fillRect(x-r,y-r,2*r,2*r)}}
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
  if(walm){n.d(E[1],E[2],R2,G,10,0,[[0,0],[2*Y,0],[Y,sl]]);n.d(E[3],E[0],R1,G,10,0,[[0,0],[2*Y,0],[Y,sl]])}else{n.d(Q(X,-Y,z1),Q(X,Y,z1),Q(X,0,zf),F);n.d(Q(-X,Y,z1),Q(-X,-Y,z1),Q(-X,0,zf),F);/* Unterseite am Rand */const f2=[G[0]*.7,G[1]*.7,G[2]*.7],dz=.22;for(const[a,b]of[[E[0],E[1]],[E[2],E[3]]])n.v([a[0],a[1],a[2]-dz],[b[0],b[1],b[2]-dz],b,a,f2)}return{zf,rh,z1}};
 /* leichte Fassung: die nächsten Häuser, nach Himmelsrichtung geordnet (this.hs: ab welcher Ecke welches Zwölftel anfängt) */
 let HH=D.H,sek=-1;if(this.leicht){const R=h=>Math.hypot(h[5],h[6]);HH=D.H.slice().sort((a,b)=>R(a)-R(b)).slice(0,2200);this.hs=[];const Z=h=>R(h)<SEKNAH*10?-1:sektor(h[5],h[6]);HH=HH.map((h,i)=>[Z(h),i,h]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(q=>{q[2].sk=q[0];return q[2]})}
 let hnr=0;for(const h of HH){if(!(++hnr%350))yield;if(this.leicht)while(sek<h.sk){sek++;this.hs.push(n.n)}const[a,dach,z100,H10,h010,u,v,r1,w10,d10,nah]=h,x=u/10,y=v/10,ro=r1/1000,w=w10/10,d=d10/10,z=z100/100,rn=k=>{const q=Math.sin((z100+1)*12.9898+k*78.233+u*.013)*43758.5453;return q-Math.floor(q)},H0=h010/10,Ho=H10/10,seed=Math.floor(rn(3)*255);let P=[];for(let i=0;i<h[11].length;i+=2)P.push([x+h[11][i]/10,y+h[11][i+1]/10]);let ar=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];ar+=p[0]*q[1]-q[0]*p[1]}if(ar<0){P.reverse();ar=-ar}ar/=2;let zb=1e9,zt=-1e9;for(const p of P){const q=T.H(p[0],p[1]);zb=Math.min(zb,q);zt=Math.max(zt,q)}zb+=Math.min(1.2,(zt-zb)*.35);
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
  /* Sonnenkollektoren auf der Sonnenseite */
  if(rn(15)<.24&&dach===1&&X>3.5&&Y>2.6&&/mittel|frank|brit|austral|amerika|japan|medi|nord/.test(D.r)){const ny=-Math.cos(rr)*1,sd=ny*sued>=0?-1:1,seite=(Math.cos(rr)*sd)*sued>0?sd:-sd,f=(e,k)=>q2(e,seite*Y*(1-k),g.z1+g.rh*k+.12),l=Math.min(X*.8,5.5),A=[f(-l*seite*-1*-1,.18),f(l*seite*-1*-1,.18),f(l*seite*-1*-1,.86),f(-l*seite*-1*-1,.86)],le=Math.hypot(Y,g.rh)*.68;if(seite<0)n.v(A[1],A[0],A[3],A[2],[26,40,80],12,0,[[0,0],[2*l,0],[2*l,le],[0,le]]);else n.v(A[1],A[0],A[3],A[2],[26,40,80],12,0,[[0,0],[2*l,0],[2*l,le],[0,le]])}}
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
const baumNetz=(t,s)=>{const n=new Netz(300),G=[96,78,62],W=[255,255,255];if(t==="tanne"){n.s(0,0,-.3,1.5,.22,.18,4,[84,64,50]);for(const[z,r,h]of[[.9,2.5,4.2],[3.4,2.0,4.0],[6.2,1.4,3.8]])n.s(0,0,z,z+h,r,.001,7,W,30)}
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
Welt3.prototype.baeume=function(){const T=this,D=this.D,art=this.kl.art,A={},R=rng(31),hoch=this.kl.hoch||20,setz=(x,y,h,k)=>{if(Math.abs(x)<470&&Math.abs(y)<470){if(T.hausab(x,y)<1.5||T.bahn(x,y))return;T.baumda(x,y)}const s=R(),t=art(s,k),v=R();let n=t;if(t==="kahl")n="kahl"+Math.floor(v*3);const L=A[n]=A[n]||[],z=T.H(x,y);const f=t==="tanne"?[(38+v*16)*1.25/255,(76+v*20)*1.25/255,(52+v*8)*1.25/255]:t==="kahl"?[(112+v*18)/255,(96+v*14)/255,(84+v*10)/255]:t==="palme"?[.40,.58,.31]:t==="zypresse"?[.20,.34,.22]:t==="busch"?[(98+v*20)/255,(112+v*16)/255,.27]:t==="akazie"?[(108+v*20)/255,(128+v*14)/255,.27]:k?[(62+v*24)/255,(106+v*22)/255,(52+v*10)/255]:[(86+v*40)/255,(130+v*26)/255,(60+v*12)/255];const mass={tanne:10,palme:9,zypresse:9.3,busch:1.6,akazie:6,laub:8}[t]||7.4;L.push(x,y,z,Math.min(k?h:h,t==="busch"?2.2:h)/mass,R()*6.28,f[0],f[1],f[2])};
 /* Wald */
 const st=[[0,420,8],[420,1060,14]];for(const[r0,r1,d]of st)for(let y=-r1;y<r1;y+=d)for(let x=-r1;x<r1;x+=d){const a=x+(R()-.5)*d*.9,b=y+(R()-.5)*d*.9,r=Math.hypot(a,b);if(r<r0||r>=r1)continue;const k=T.klasse(a,b);if(k===10)setz(a,b,hoch*(.62+R()*.5)*(d>10?1.15:1),1);else if(k===150&&R()<.35)setz(a,b,4+R()*2,0);else if((k===120||k===140)&&R()<(k===120?.10:.05))setz(a,b,6+R()*8,0);else if((k===30||k===0)&&R()<.004)setz(a,b,8+R()*7,0);else if((k===80)&&R()<.012)setz(a,b,6+R()*6,0)}
 /* Gärten und Alleen */
 for(const h of D.H){if(!h[10])continue;const x=h[5]/10,y=h[6]/10;if(Math.hypot(x,y)>560||h[0]===5||h[0]===6)continue;const k=h[0]===4||h[0]===10?1:3;for(let j=0;j<k;j++){if(R()>this.kl.garten*.85)continue;const w=R()*6.28,q=h[8]/20+3+R()*9,a=x+Math.cos(w)*q,b=y+Math.sin(w)*q,c=T.klasse(a,b);if(c===210||c===220||c===40)continue;setz(a,b,R()<.35?2.2+R()*1.6:4+R()*6,0)}}
 if(this.dicht>.12)for(const l of this.lampen){const x=l[0]+(l[0]-l[3])*.25,y=l[1]+(l[1]-l[4])*.25;if(R()<.45*this.kl.garten*1.6&&Math.hypot(x,y)<600&&T.klasse(x+3,y+3)!==220)setz(x+2,y+2,6+R()*4,0)}
 if(this.leicht){/* höchstens 3600 Bäume, die nächsten; geordnet wie die Häuser */let B=[];for(const[t,L]of Object.entries(A))for(let i=0;i<L.length;i+=8)B.push([Math.hypot(L[i],L[i+1]),t,L.slice(i,i+8)]);B.sort((a,b)=>a[0]-b[0]);B=B.slice(0,3600);
  this.bn=Object.keys(A).map(t=>{const Q=B.filter(b=>b[1]===t).map(b=>[b[0]<SEKNAH?-1:sektor(b[2][0],b[2][1]),b[2]]).sort((a,b)=>a[0]-b[0]),L=new Float32Array(Q.length*8),hs=[];let k=-1;Q.forEach((q,i)=>{while(k<q[0]){k++;hs.push(i)}L.set(q[1],i*8)});while(k<11){k++;hs.push(Q.length)}hs.push(Q.length);return{n:baumLeicht(t.replace(/\d$/,""),+(/\d$/.exec(t)||[0])[0]),L,z:Q.length,hs}}).filter(b=>b.z);return}
 this.bn=Object.entries(A).map(([t,L])=>({n:baumNetz(t.replace(/\d$/,""),+(/\d$/.exec(t)||[0])[0]),L:new Float32Array(L),z:L.length/8}))};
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
  if(le){this.pn=pr(VSL,FSL,["BODEN"]);this.pf=pr(VSL,FSL,["FERN"]);this.ph=pr(VSL,FSL,["HAUS"]);this.pb=pr(VSL,FSL,["INST"]);this.pm=pr(VSL,FSL,["MOD"])}
  else{this.pn=pr(VS3,FS3,["BODEN","NAH"]);this.pf=pr(VS3,FS3,["BODEN","FERN"]);this.ph=pr(VS3,FS3);this.pb=pr(VS3,FS3,["INST"]);this.pm=pr(VS3,FS3,["MOD"]);this.ps=pr(VSS,FSS);this.psi=pr(VSS,FSS,["INST"])}this.pp=pr(VSP,FSP);
  if(PX)for(let k=0;k<1500&&!g.isContextLost()&&AL.some(o=>!g.getProgramParameter(o.p,PX.COMPLETION_STATUS_KHR));k++)yield"warte";
  for(const o of AL){if(!g.getProgramParameter(o.p,g.LINK_STATUS))throw new Error("Grafik: "+(o.S.map(s=>g.getShaderInfoLog(s)).join(" ")+" "+g.getProgramInfoLog(o.p)).trim().slice(0,300));for(let i=0;i<g.getProgramParameter(o.p,g.ACTIVE_UNIFORMS);i++){const n=g.getActiveUniform(o.p,i).name;o.u[n]=g.getUniformLocation(o.p,n)}o.S.forEach(s=>g.deleteShader(s));o.S=null;yield}
  this.dreiecke=(w.nh.n+w.nb.n+w.nf.n+w.bn.reduce((s,b)=>s+b.n.n*b.z,0))/3;
  /* was in der Grafikeinheit liegt, braucht der Arbeitsspeicher nicht noch einmal */
  const leer=n=>{n.b=n.f=n.i=n.u=null},weg=c=>{c.width=c.height=0};
  this.vh=this.netz(w.nh);leer(w.nh);yield;this.vb=this.netz(w.nb);leer(w.nb);this.vf=this.netz(w.nf);leer(w.nf);yield;this.vt=w.bn.map(b=>{const v=this.netz(b.n),q=v.q=g.createBuffer();leer(b.n);v.hs=b.hs;g.bindVertexArray(v.a);g.bindBuffer(g.ARRAY_BUFFER,q);g.bufferData(g.ARRAY_BUFFER,b.L,g.STATIC_DRAW);for(const[l,o]of[[5,0],[6,16]]){g.enableVertexAttribArray(l);g.vertexAttribPointer(l,4,g.FLOAT,false,32,o);g.vertexAttribDivisor(l,1)}v.z=b.z;b.L=null;return v});yield;
  for(const[n,G]of[["tB",w.g1],["tB2",w.g2]]){this[n]=this.tex(G.cv);weg(G.cv);yield;this[n==="tB"?"tM":"tM2"]=this.tex(G.mv);weg(G.mv);yield}w.g1=w.g2=null;
  const N=new Uint8Array(65536);for(let i=0;i<65536;i++)N[i]=Math.max(0,Math.min(255,(NOI[i]-.5)*430+128));this.tN=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.tN);g.texImage2D(g.TEXTURE_2D,0,g.R8,256,256,0,g.RED,g.UNSIGNED_BYTE,N);g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  this.fr=new Uint8Array(512*512);this.tF=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.tF);g.texImage2D(g.TEXTURE_2D,0,g.R8,512,512,0,g.RED,g.UNSIGNED_BYTE,this.fr);for(const[a,b]of[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,a,b);
  if(!le){this.tS=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.tS);g.texStorage2D(g.TEXTURE_2D,1,g.DEPTH_COMPONENT24,2048,2048);for(const[a,b]of[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE],[g.TEXTURE_COMPARE_MODE,g.COMPARE_REF_TO_TEXTURE],[g.TEXTURE_COMPARE_FUNC,g.LEQUAL]])g.texParameteri(g.TEXTURE_2D,a,b);this.fS=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,this.fS);g.framebufferTexture2D(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.TEXTURE_2D,this.tS,0);g.bindFramebuffer(g.FRAMEBUFFER,null)}this.sk="";
  this.mo={};this.pv=g.createVertexArray();g.bindVertexArray(this.pv);const e=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,e);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);this.pq=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.pq);for(const l of[1,2,3]){g.enableVertexAttribArray(l);g.vertexAttribPointer(l,4,g.FLOAT,false,48,(l-1)*16);g.vertexAttribDivisor(l,1)}g.bindVertexArray(null)}
 netz(n){const g=this.g,a=g.createVertexArray(),b=g.createBuffer();g.bindVertexArray(a);g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,new Uint8Array(n.b,0,n.n*32),g.STATIC_DRAW);for(const[l,z,t,o,nr]of[[0,3,g.FLOAT,0,0],[1,3,g.BYTE,12,1],[2,2,g.FLOAT,16,0],[3,4,g.UNSIGNED_BYTE,24,1],[4,4,g.UNSIGNED_BYTE,28,1]]){g.enableVertexAttribArray(l);g.vertexAttribPointer(l,z,t,!!nr,32,o)}g.bindVertexArray(null);return{a,b,n:n.n}}
 /* Ampeln und geparkte Autos: ein festes Netz, wird wie die Häuser gezeichnet */
 zusatz(n){this.vm=n&&n.n?this.netz(n):null;this.sk=""}
 tex(c){const g=this.g,t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,c);g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);const x=this.leicht?null:g.getExtension("EXT_texture_filter_anisotropic");if(x)g.texParameterf(g.TEXTURE_2D,x.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,g.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));return t}
 /* geräumte Straße: weicher Fleck in die Karte */
 raeume(x,y,r,w=255){const k=512/(2*W3S),cx=(x+W3S)*k,cy=(W3S-y)*k,q=r*k;for(let j=Math.max(0,Math.floor(cy-q-1));j<=Math.min(511,cy+q+1);j++)for(let i=Math.max(0,Math.floor(cx-q-1));i<=Math.min(511,cx+q+1);i++){const a=Math.max(0,Math.min(1,q+.5-Math.hypot(i-cx,j-cy)))*w;if(a>this.fr[j*512+i])this.fr[j*512+i]=a}this.frn=1}
 kamera(k,W,H){const ca=Math.cos(k.az),sa=Math.sin(k.az),cp=Math.cos(k.ne),sp=Math.sin(k.ne),f=[sa*cp,ca*cp,-sp],r=[ca,-sa,0],u=[sa*sp,ca*sp,cp],c=[k.x-f[0]*k.d,k.y-f[1]*k.d,k.z-f[2]*k.d],mi=this.w.H(c[0],c[1])+6;if(c[2]<mi)c[2]=mi;const F=k.F,n=Math.max(2,k.d*.02),fr=260000,V=new Float32Array([r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-(r[0]*c[0]+r[1]*c[1]+r[2]*c[2]),-(u[0]*c[0]+u[1]*c[1]+u[2]*c[2]),f[0]*c[0]+f[1]*c[1]+f[2]*c[2],1]),P=new Float32Array([2*F/W,0,0,0,0,2*F/H,0,0,-(2*k.cx/W-1),-(1-2*k.cy/H),-(fr+n)/(fr-n),-1,0,0,-2*fr*n/(fr-n),0]);this.VP=mal4(P,V);this.c=c;this.re=r;this.ho=u;this.W=W;this.Hh=H;return this.VP}
 /* Punkt der Welt im Bild: [x, y, Tiefe] oder null, wenn hinter der Kamera */
 punkt(x,y,z){const m=this.VP,w=m[3]*x+m[7]*y+m[11]*z+m[15];if(w<=.1)return null;return[(( m[0]*x+m[4]*y+m[8]*z+m[12])/w*.5+.5)*this.W,(.5-(m[1]*x+m[5]*y+m[9]*z+m[13])/w*.5)*this.Hh,w]}
 schatten(k,s){const g=this.g,R=k.d*1.05+60,x=Math.round(k.x/20)*20,y=Math.round(k.y/20)*20,z=k.z,l=Math.hypot(s[0],s[1])||1,r=[s[1]/l,-s[0]/l,0],u=[r[1]*s[2]*-1,r[0]*s[2],0];u[0]=s[1]*r[2]-s[2]*r[1];u[1]=s[2]*r[0]-s[0]*r[2];u[2]=s[0]*r[1]-s[1]*r[0];const Z=900,L=new Float32Array([r[0]/R,u[0]/R,-s[0]/Z,0,r[1]/R,u[1]/R,-s[1]/Z,0,r[2]/R,u[2]/R,-s[2]/Z,0,-(r[0]*x+r[1]*y+r[2]*z)/R,-(u[0]*x+u[1]*y+u[2]*z)/R,(s[0]*x+s[1]*y+s[2]*z)/Z,1]),key=[x,y,Math.round(R/25),s.map(v=>v.toFixed(3))].join();this.LP=L;if(key===this.sk)return;this.sk=key;g.bindFramebuffer(g.FRAMEBUFFER,this.fS);g.viewport(0,0,2048,2048);g.clear(g.DEPTH_BUFFER_BIT);g.enable(g.POLYGON_OFFSET_FILL);g.polygonOffset(1.6,3);g.useProgram(this.ps.p);g.uniformMatrix4fv(this.ps.u.LP,false,L);for(const v of[this.vh,this.vm])if(v){g.bindVertexArray(v.a);g.drawArrays(g.TRIANGLES,0,v.n)}g.useProgram(this.psi.p);g.uniformMatrix4fv(this.psi.u.LP,false,L);for(const v of this.vt){g.bindVertexArray(v.a);g.drawArraysInstanced(g.TRIANGLES,0,v.n,v.z)}g.disable(g.POLYGON_OFFSET_FILL);g.bindFramebuffer(g.FRAMEBUFFER,null)}
 /* L: Licht und Wetter; dy: {modelle: [[Name, Matrix, Lack, blau, licht, innen]], punkte: Float32Array, n} */
 zeichne(k,L,dy){L.nahD=k.d*.44;const g=this.g,w=this.cv.width,h=this.cv.height;g.enable(g.DEPTH_TEST);g.disable(g.BLEND);g.depthMask(true);this.kamera(k,k.W,k.H);if(L.schatten>.02&&!this.leicht)this.schatten(k,L.sonne);else this.LP=this.LP||new Float32Array(16);
  if(this.frn){this.frn=0;g.bindTexture(g.TEXTURE_2D,this.tF);g.pixelStorei(g.UNPACK_ALIGNMENT,1);g.texSubImage2D(g.TEXTURE_2D,0,0,0,512,512,g.RED,g.UNSIGNED_BYTE,this.fr);g.pixelStorei(g.UNPACK_ALIGNMENT,4)}
  g.viewport(0,0,w,h);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);[this.tB,this.tM,this.tB2,this.tM2,this.tN,this.tF,this.tS].forEach((t,i)=>{if(!t)return;g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,t)});g.activeTexture(g.TEXTURE0);
  const setz=q=>{const u=q.u;g.useProgram(q.p);if(u.VP)g.uniformMatrix4fv(u.VP,false,this.VP);if(u.LP)g.uniformMatrix4fv(u.LP,false,this.LP);["tB","tM","tB2","tM2","tN","tF","tS"].forEach((n,i)=>{if(u[n])g.uniform1i(u[n],i)});if(u.aug)g.uniform3fv(u.aug,this.c);for(const n of["sonne","sonL","p3","p10","licht","dst","himmel","warm"])if(u[n])g.uniform3fv(u[n],L[n]);for(const n of["V","tag","nacht","schnee","nass","t","an","schatten","wolk","nebT","dunkel","blitz","sgr","la","nahD","saum"])if(u[n])g.uniform1f(u[n],L[n]||0);if(u.zug)g.uniform2fv(u.zug,L.zug);if(u.ziel)g.uniform4fv(u.ziel,L.ziel||[0,0,0,0]);if(u.modell)g.uniform1f(u.modell,0);return u};
  if(this.leicht)this.teile(k,setz);else{setz(this.pf);g.bindVertexArray(this.vf.a);g.drawArrays(g.TRIANGLES,0,this.vf.n);setz(this.pn);g.bindVertexArray(this.vb.a);g.drawArrays(g.TRIANGLES,0,this.vb.n);setz(this.ph);for(const v of[this.vh,this.vm])if(v){/* geparkte Autos bleiben ganz, nur Häuser werden vor einem Einsatz durchsichtig */if(v===this.vm&&this.ph.u.ziel)g.uniform4f(this.ph.u.ziel,0,0,0,0);g.bindVertexArray(v.a);g.drawArrays(g.TRIANGLES,0,v.n)}setz(this.pb);for(const v of this.vt){g.bindVertexArray(v.a);g.drawArraysInstanced(g.TRIANGLES,0,v.n,v.z)}}
  if(!dy)return;const pk=(A,add)=>{if(!A.length)return;g.useProgram(this.pp.p);g.uniformMatrix4fv(this.pp.u.VP,false,this.VP);g.uniform3fv(this.pp.u.re,this.re);g.uniform3fv(this.pp.u.ho,this.ho);g.uniform1f(this.pp.u.saum,L.saum||0);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.depthMask(false);g.bindVertexArray(this.pv);g.bindBuffer(g.ARRAY_BUFFER,this.pq);g.bufferData(g.ARRAY_BUFFER,new Float32Array(A),g.DYNAMIC_DRAW);if(add)g.enable(g.POLYGON_OFFSET_FILL),g.polygonOffset(-2,-4);g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,A.length/12);g.disable(g.POLYGON_OFFSET_FILL);g.disable(g.BLEND);g.depthMask(true)};
  pk(dy.boden,1);if(dy.modelle.length){const u=setz(this.pm);g.uniform1f(u.modell,1);for(const m of dy.modelle){const v=this.mo[m[0]]||(this.mo[m[0]]=this.netz(modell(m[0])));g.uniformMatrix4fv(u.M,false,m[1]);g.uniform3fv(u.lack,m[2]);if(u.blau)g.uniform1f(u.blau,m[3]);if(u.scheinw)g.uniform1f(u.scheinw,m[4]);if(u.innen)g.uniform1f(u.innen,m[5]||0);g.bindVertexArray(v.a);g.drawArrays(g.TRIANGLES,0,v.n)}}pk(dy.luft,0)}
 /* leichte Fassung: von vorne nach hinten und nur die Kreisausschnitte um den Ort, die im Blickfeld liegen (geprüft an Punkten darin, mit Zugabe in Metern) */
 proben(V,R,q,z){const L=[];for(let v=0;v<V;v++){const P=[];for(let i=0;i<=360/V/5;i++){const a=(v*360/V+i*5)/57.29578;for(const r of R){const x=Math.sin(a)*r,y=Math.cos(a)*r,h=this.w.H(x,y);P.push(x,y,h,r*q+z);if(r<1100)P.push(x,y,h+22,r*q+z)}}L.push(P)}return L}
 sichtbar(L,k){const m=this.VP,a=2*k.F/k.W,b=2*k.F/k.H,O=[];L.forEach((P,v)=>{for(let i=0;i<P.length;i+=4){const x=P[i],y=P[i+1],z=P[i+2],p=P[i+3],w=m[3]*x+m[7]*y+m[11]*z+m[15];if(w>-p&&Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])<Math.max(0,w)+p*a&&Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])<Math.max(0,w)+p*b){O.push(v);return}}});return O}
 teile(k,setz){const g=this.g,w=this.w,H=w.hs,lauf=(L,H,f)=>{/* benachbarte Stücke zusammenfassen */for(let i=0;i<L.length;i++){const a=L[i];let e=a;while(i+1<L.length&&L[i+1]===e+1){e++;i++}if(H[e+1]>H[a])f(H[a],H[e+1]-H[a])}};let z=0;const mal=(a,n)=>{if(n>0){g.drawArrays(g.TRIANGLES,a,n);z+=n}};
  if(!this.pnah){this.pnah=this.proben(12,[SEKNAH,260,380,540,740,980],.09,30);this.pfern=this.proben(24,[960,1400,2300,4000,8000,20000,50000],.05,60)}const N=this.sichtbar(this.pnah,k);
  setz(this.ph);g.bindVertexArray(this.vh.a);mal(0,H[0]);lauf(N,H,mal);mal(H[12],this.vh.n-H[12]);if(this.vm){g.bindVertexArray(this.vm.a);mal(0,this.vm.n)}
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
/* ---------- Fahrzeuge, Flugzeuge und Leute, gezeichnet wie die Häuser. Vorne = +x, links = +y ---------- */
const LK=[255,255,255],GL3=[52,66,88],DU=[36,38,44],REI=[30,31,35],HL=[250,250,244],RL=[190,30,30],BL=[40,90,230],AL=[240,150,30];
const rad3=(n,x,y,r,b=.24)=>{const K=8;for(let i=0;i<K;i++){const a=i/K*6.2832,c=(i+1)/K*6.2832,P=(w,s)=>[x+Math.cos(w)*r,y+s*b/2,r+Math.sin(w)*r];n.v(P(a,1),P(c,1),P(c,-1),P(a,-1),REI);n.d(P(a,1),[x,y+b/2,r],P(c,1),[96,98,104]);n.d(P(c,-1),[x,y-b/2,r],P(a,-1),[96,98,104])}};
const rohr3=(n,S,F,K=8,y=0,sy=1)=>{for(let q=0;q+1<S.length;q++){const[x0,r0,z0]=S[q],[x1,r1,z1]=S[q+1];for(let i=0;i<K;i++){const a=i/K*6.2832,c=(i+1)/K*6.2832,A=[x0,y+Math.cos(a)*r0*sy,z0+Math.sin(a)*r0],B=[x1,y+Math.cos(a)*r1*sy,z1+Math.sin(a)*r1],C=[x1,y+Math.cos(c)*r1*sy,z1+Math.sin(c)*r1],D=[x0,y+Math.cos(c)*r0*sy,z0+Math.sin(c)*r0];n.v(A,B,C,D,F[Math.min(q,F.length-1)][0]||F[0],F[Math.min(q,F.length-1)][1]||0)}}};
/* Auto: Länge, Breite, Gürtellinie, Höhe, Kabine [hinten, vorne, Schräge hinten, vorne], Haube [Schräge vorne] */
const auto3=(n,l,b,g,h,K,o={})=>{const r=o.r||.33,F=o.F||LK,a=o.F?0:20;n.k(-l/2,l/2,-b/2,b/2,.24,g*.72,F,a,[0,0,0]);n.k(-l/2,l/2,-b/2,b/2,g*.72,g,F,a,[.10,o.keil||.22,.05]);if(!o.offen){n.k(K[0],K[1],-b/2+.07,b/2-.07,g,h-.05,GL3,21,[K[2],K[3],.16]);n.k(K[0]+K[2]*.92,K[1]-K[3]*.92,-b/2+.20,b/2-.20,h-.06,h,F,a)}
 for(const s of[-1,1]){n.k(l/2-.10,l/2+.02,s*(b/2-.30)-.20,s*(b/2-.30)+.20,g*.62,g*.80,HL,22);n.k(-l/2-.02,-l/2+.08,s*(b/2-.28)-.20,s*(b/2-.28)+.20,g*.68,g*.86,RL,23);rad3(n,l*.31,s*(b/2-.10),r);rad3(n,-l*.31,s*(b/2-.10),r)}};
const balken3=(n,x,z,b,A=BL,art=25)=>{for(const s of[-1,1]){const o=n.n;n.k(x-.16,x+.16,s*b*.5-b*.42,s*b*.5+b*.42,z,z+.18,A,art);for(let i=o;i<n.n;i++)n.u[i*32+28]=s>0?1:0}};
const lkw3=(n,l,F,B,o={})=>{const b=2.4,kx=l/2-2.1;n.k(-l/2,l/2,-b*.42,b*.42,.45,.95,DU);n.k(kx,l/2,-b/2,b/2,.55,1.75,F,F===LK?20:0);n.k(kx,l/2-.02,-b/2+.02,b/2-.02,1.75,2.75,GL3,21,[0,.35,.06]);n.k(kx,l/2-.35,-b/2+.06,b/2-.06,2.72,2.86,F,F===LK?20:0);if(B)n.k(-l/2,kx-.15,-b/2,b/2,.95,o.h||3.4,B,0,o.e);for(const s of[-1,1]){n.k(l/2-.06,l/2+.03,s*.86-.22,s*.86+.22,.80,1.02,HL,22);n.k(-l/2-.03,-l/2+.06,s*.9-.18,s*.9+.18,.80,1.0,RL,23);for(const x of o.a||[l/2-1.1,-l/2+1.6])rad3(n,x,s*(b/2-.16),.5,.34)}};
const mensch3=(n,sch)=>{n.k(-.13,.13,-.17,.17,0,.82,[52,58,78]);n.k(-.15,.15,-.25,.25,.80,1.45,LK,20,[.02,.02,.05]);n.o(0,0,1.62,.15,.15,.18,6,4,[226,186,156]);if(sch){n.s(0,0,1.95,2.32,.92,.001,8,LK,20);n.s(.12,0,1.1,2.0,.02,.02,3,DU)}};
const heli3=(n,A,B,t)=>{if(t==="kampf"){rohr3(n,[[4.6,.25,1.9],[3.4,.62,1.9],[1,.80,2.0],[-1.6,.70,2.15],[-3,.30,2.4],[-8.2,.18,2.75]],[[A],[A],[A],[A],[A]],8);n.k(1.6,3.9,-.5,.5,2.15,2.95,GL3,21,[.2,1.3,.14]);n.k(-.5,1.6,-.55,.55,2.4,3.25,GL3,21,[.4,.4,.12]);n.k(-1.8,.9,-.62,.62,2.6,3.35,A,0,[.6,.2,.1]);for(const s of[-1,1]){n.k(-.9,.5,s>0?.6:-2.4,s>0?2.4:-.6,1.95,2.08,B);rohr3(n,[[.9,.02,1.72],[.6,.2,1.72],[-.9,.2,1.72],[-.95,.02,1.72]],[[B]],6,s*2.05);rohr3(n,[[.7,.02,1.78],[.5,.13,1.78],[-.8,.13,1.78]],[[B]],6,s*1.35);n.k(.6,1.6,s*.75-.07,s*.75+.07,.55,1.5,DU);rad3(n,1.1,s*.95,.32,.2)}rohr3(n,[[4.9,.07,1.35],[3.6,.09,1.42]],[[DU]],5);n.k(-8.6,-7.4,-.07,.07,2.6,4.1,A,0,[.1,.6,0]);n.k(-7.9,-7.1,-1.1,1.1,2.7,2.78,B)}
 else{rohr3(n,[[3.1,.12,1.55],[2.5,.72,1.62],[1.4,1.02,1.72],[-.6,1.02,1.78],[-2,.62,2.0],[-6.6,.17,2.35]],[[GL3,21],[GL3,21],[A],[A],[B]],10);n.k(-1.6,.9,-.6,.6,2.65,3.15,B,0,[.5,.3,.12]);n.k(-7.3,-6.2,-.06,.06,2.2,3.6,B,0,[0,.6,0]);n.k(-6.1,-5.5,-1,1,2.36,2.43,A);for(const s of[-1,1]){n.k(-1.7,1.9,s*1.05-.06,s*1.05+.06,.05,.16,DU);n.k(1,1.1,s*.95-.05,s*.95+.05,.1,1,DU);n.k(-1,-.9,s*.95-.05,s*.95+.05,.1,1,DU);n.k(-.8,.8,s*1.0-.05,s*1.0+.05,1.3,1.55,B)}n.k(2.6,2.75,-.1,.1,1,1.15,HL,22)}
 n.s(-.2,0,3.1,3.55,.1,.1,5,DU);n.k(-6.95,-6.8,-.05,.05,3.62,3.75,RL,26)};
const flueg3=(n,W,F,z,d=.12,art=0)=>{for(const s of[1,-1]){const P=W.map(p=>[p[0],p[1]*s,z+(p[2]||0)]),Q=P.map(p=>[p[0],p[1],p[2]-d]);if(s<0){P.reverse();Q.reverse()}n.v(P[0],P[1],P[2],P[3],F,art);n.v(Q[3],Q[2],Q[1],Q[0],F,art);for(let i=0;i<4;i++)n.v(Q[i],Q[(i+1)%4],P[(i+1)%4],P[i],F,art)}};
const MODELLE={
 klein:n=>auto3(n,3.7,1.7,.92,1.52,[-1.75,.95,.35,.75]),kombi:n=>auto3(n,4.7,1.82,.90,1.48,[-2.25,.95,.30,.90]),limo:n=>auto3(n,4.65,1.82,.88,1.44,[-1.75,.95,.75,.90]),suv:n=>auto3(n,4.7,1.95,1.08,1.78,[-2.2,.95,.35,.70],{r:.40}),
 sport:n=>{auto3(n,4.5,1.96,.68,1.14,[-1.75,.75,1.15,1.05],{keil:1.1,r:.35});n.k(-2.22,-1.92,-.85,.85,.90,.96,LK,20);for(const s of[-1,1])n.k(-2.12,-2.0,s*.6-.03,s*.6+.03,.66,.92,DU);n.k(-1.95,-1.0,-.5,.5,.68,.74,DU)},
 cabrio:n=>{auto3(n,4.3,1.82,.84,1.1,[0,0,0,0],{offen:1,keil:.4});n.k(-1.5,.75,-.72,.72,.85,.87,[120,72,48]);for(const s of[-1,1]){n.k(-.55,-.35,s*.36-.25,s*.36+.25,.85,1.25,[150,92,60]);n.o(-.25,s*.36,1.36,.13,.13,.16,6,4,[226,186,156])}n.v([.55,-.78,.86],[.55,.78,.86],[.25,.7,1.26],[.25,-.7,1.26],GL3,21)},
 pickup:n=>{auto3(n,5.3,1.98,1.05,1.86,[-.6,1.35,.12,.75],{r:.42});n.k(-2.55,-.7,-.82,.82,1.02,1.07,DU);for(const s of[-1,1])n.k(-2.6,-.7,s*.92-.06,s*.92+.06,1.05,1.32,LK,20);n.k(-2.62,-2.5,-.95,.95,1.05,1.32,LK,20)},
 taxi:n=>{auto3(n,4.65,1.82,.88,1.44,[-1.75,.95,.75,.90]);n.k(-.45,-.2,-.35,.35,1.44,1.62,[250,214,90],22)},
 van:n=>{const b=2;n.k(-2.75,1.7,-b/2,b/2,.32,2.35,LK,20,[.05,.05,.08]);n.k(1.65,2.75,-b/2,b/2,.32,1.2,LK,20,[0,.35,.06]);n.k(.95,2.35,-b/2-.01,b/2+.01,1.2,2.05,GL3,21,[0,.95,.07]);for(const s of[-1,1]){n.k(2.6,2.77,s*.75-.18,s*.75+.18,.72,.92,HL,22);n.k(-2.78,-2.7,s*.85-.1,s*.85+.1,.8,1.3,RL,23);rad3(n,1.75,s*.9,.36);rad3(n,-1.75,s*.9,.36)}},
 motorrad:n=>{rad3(n,.72,0,.33,.14);rad3(n,-.72,0,.33,.16);n.k(-.5,.55,-.16,.16,.45,.92,LK,20,[.1,.2,.03]);n.k(-.9,-.1,-.13,.13,.82,.95,DU);n.k(-.35,.05,-.22,.22,.9,1.5,[48,54,70],0,[0,.1,.05]);n.o(0,0,1.66,.16,.16,.18,6,4,LK,20);n.k(.62,.72,-.1,.1,.8,.98,HL,22);n.k(-.98,-.9,-.08,.08,.75,.85,RL,23)},
 bus:n=>{const l=11.8,b=2.5;n.k(-l/2,l/2,-b/2,b/2,.32,1.35,LK,20);n.k(-l/2+.05,l/2-.03,-b/2+.03,b/2-.03,1.35,2.45,GL3,21,[0,.12,.03]);n.k(-l/2,l/2-.12,-b/2+.02,b/2-.02,2.45,3.02,LK,20,[.05,.15,.10]);for(let i=0;i<6;i++)for(const s of[-1,1])n.k(-l/2+.9+i*1.85,-l/2+1.02+i*1.85,s*b/2-.03,s*b/2+.03,1.35,2.45,LK,20);n.k(l/2-.08,l/2+.02,-.8,.8,2.52,2.86,[255,190,70],22);for(const s of[-1,1]){n.k(l/2-.06,l/2+.03,s*.95-.2,s*.95+.2,.62,.82,HL,22);n.k(-l/2-.03,-l/2+.06,s*1.05-.1,s*1.05+.1,.8,1.3,RL,23);rad3(n,l*.27,s*1.14,.48,.3);rad3(n,-l*.28,s*1.14,.48,.3)}},
 lkw:n=>lkw3(n,9.2,LK,[232,234,236]),zugm:n=>lkw3(n,6,LK,null,{a:[1.9,-1.9]}),
 auflieger:n=>{n.k(-11.8,1.3,-1.25,1.25,1.05,3.85,[214,220,228]);n.k(-11.6,.9,-.9,.9,.72,1.05,DU);for(const s of[-1,1]){for(const x of[-6.6,-7.9,-9.2])rad3(n,x,s*1.06,.5,.34);n.k(-11.84,-11.74,s*.95-.2,s*.95+.2,.80,1.02,RL,23)}},
 traktor:n=>{n.k(-.4,2.1,-.45,.45,.75,1.55,LK,20,[0,.12,.05]);n.k(-1.5,.1,-.75,.75,1.05,1.6,LK,20);n.k(-1.35,.05,-.7,.7,1.6,2.65,GL3,21,[.08,.15,.05]);n.k(-1.45,.12,-.78,.78,2.62,2.78,LK,20);for(const s of[-1,1]){rad3(n,-.95,s*1.0,.86,.5);rad3(n,1.55,s*.82,.50,.34);n.k(2.08,2.14,s*.28-.1,s*.28+.1,1.15,1.35,HL,22);n.k(-1.56,-1.48,s*.6-.1,s*.6+.1,1.2,1.4,RL,23)}n.s(1.5,.3,1.5,2.3,.05,.05,5,DU);balken3(n,-.6,2.78,.3,AL,26)},
 muell:n=>{lkw3(n,8.8,[232,120,34],[236,238,238],{h:3.3,e:[.7,0,.12],a:[3.3,-1.9,-3.1]});n.k(-4.75,-4.1,-1.1,1.1,.75,2.6,[212,104,28],0,[.3,0,0]);balken3(n,2.9,2.86,.6,AL,26);for(const s of[-1,1])n.k(-4.95,-4.6,s*.6-.28,s*.6+.28,.4,1.45,s>0?[60,110,70]:[70,74,80])},
 pflug:n=>{lkw3(n,7.4,[240,128,30],null,{a:[2.5,-2.2]});n.k(-3.6,1.3,-1.1,1.1,1,1.25,DU);n.k(-3.5,1.1,-1.15,1.15,1.25,2.9,[250,160,50],0,[.5,.2,-.12]);n.k(-3.3,.9,-1.0,1.0,2.86,2.95,[238,244,250]);balken3(n,2.6,2.86,.6,AL,26);const A=[4.9,-1.75,.05],B=[4.1,1.75,.05],C=[3.85,1.75,1.15],D=[4.65,-1.75,1.15];n.v(A,B,C,D,[236,96,28]);n.v(D,C,B,A,[190,78,26]);n.v([4.95,-1.78,.05],[4.15,1.78,.05],[4.12,1.78,.28],[4.92,-1.78,.28],[245,245,245]);n.k(3.6,4.4,-.2,.2,.4,.7,DU)},
 polizei:n=>{auto3(n,4.75,1.85,.90,1.50,[-2.25,.95,.30,.90],{F:[226,230,236]});for(const s of[-1,1])n.k(-2.2,2.1,s*.915-.03,s*.915+.03,.46,.78,[32,74,168]);n.k(.9,2.2,-.7,.7,.895,.925,[32,74,168]);balken3(n,-.35,1.50,.62)},
 rettung:n=>{n.k(-2.9,1.35,-1.05,1.05,.36,2.6,[246,246,244],0,[.05,.05,.07]);n.k(1.3,2.95,-1,1,.36,1.25,[246,246,244],0,[0,.4,.06]);n.k(1.0,2.5,-1.01,1.01,1.25,2.1,GL3,21,[0,.95,.07]);for(const s of[-1,1]){n.k(-2.88,2.4,s*1.07-.03,s*1.07+.03,.92,1.28,[222,52,40]);n.k(-1.1,-.75,s*1.075-.03,s*1.075+.03,1.5,2.3,[222,52,40]);n.k(-1.35,-.5,s*1.075-.03,s*1.075+.03,1.75,2.05,[222,52,40]);n.k(2.8,2.97,s*.75-.18,s*.75+.18,.74,.94,HL,22);n.k(-2.93,-2.85,s*.9-.1,s*.9+.1,.8,1.3,RL,23);rad3(n,1.95,s*.95,.38);rad3(n,-1.75,s*.95,.38)}balken3(n,.9,2.58,.75);balken3(n,-2.6,2.6,.75)},
 feuer:n=>{lkw3(n,8.6,[206,34,30],[206,34,30],{h:3.0});for(const s of[-1,1]){n.k(-4.2,1.9,s*1.21-.03,s*1.21+.03,1.35,1.6,[245,245,240]);for(let i=0;i<3;i++)n.k(-3.8+i*1.9,-2.3+i*1.9,s*1.21-.02,s*1.21+.02,1.75,2.75,[176,180,186])}for(const s of[-1,1])n.k(-4.6,2.2,s*.32-.05,s*.32+.05,3.15,3.3,[196,200,206]);for(let i=0;i<9;i++)n.k(-4.4+i*.78,-4.32+i*.78,-.32,.32,3.17,3.27,[196,200,206]);balken3(n,3.1,2.86,.8);balken3(n,-4,3.0,.8)},
 abschlepp:n=>{lkw3(n,7.8,[246,196,40],null,{a:[2.7,-2.4]});n.k(-3.9,1.5,-1.18,1.18,.95,1.12,[120,124,130]);n.k(1.35,1.55,-1.1,1.1,1.12,2.2,[246,196,40]);balken3(n,2.6,2.86,.6,AL,26)},
 zug:n=>{const l=24;n.k(-l/2,l/2,-1.4,1.4,.9,1.9,[214,40,44],0,[0,.5,0]);n.k(-l/2+.02,l/2-.3,-1.37,1.37,1.9,3.0,GL3,21,[0,.7,.04]);n.k(-l/2,l/2-1,-1.33,1.33,3.0,3.9,[236,238,240],0,[.05,.8,.25]);n.k(-l/2,l/2-1,-1.1,1.1,.3,.9,DU);for(const s of[-1,1]){n.k(l/2-.4,l/2-.2,s*.9-.2,s*.9+.2,1.5,1.75,HL,22);n.k(-l/2-.02,-l/2+.05,s*.9-.2,s*.9+.2,1.5,1.75,RL,23)}},
 mensch:n=>mensch3(n,0),schirm:n=>mensch3(n,1),
 h_rettung:n=>heli3(n,[246,206,36],[214,40,36]),h_polizei:n=>heli3(n,[232,236,242],[30,70,160]),h_kampf:n=>heli3(n,[84,98,70],[66,78,58],"kampf"),
 rotor:n=>{for(let i=0;i<4;i++){const w=i*1.5708,c=Math.cos(w),s=Math.sin(w),P=(r,b)=>[c*r-s*b,s*r+c*b,0];n.v(P(.2,-.13),P(5.3,-.13),P(5.3,.13),P(.2,.13),[58,60,66])}},
 jet:n=>{const F=[136,146,158],G=[112,122,134];rohr3(n,[[7.6,.03,1.6],[5.6,.42,1.62],[3,.68,1.7],[-4,.85,1.7],[-7,.62,1.7]],[[F],[F],[F],[G]],8,0,1.25);n.k(2.2,5,-.42,.42,2.1,2.75,GL3,21,[.9,1.2,.2]);flueg3(n,[[1.8,.6],[-3.2,5.2],[-4.4,5.2],[-4.6,.6]],G,1.7);flueg3(n,[[-4.6,.6],[-6.4,2.9],[-7.3,2.9],[-7,.6]],G,1.75);for(const s of[-1,1])n.k(-7.2,-4.4,s*.75-.05,s*.75+.05,2.1,4.0,F,0,[.3,1.6,0]);n.k(-7.25,-7,-.5,.5,1.35,2.05,[255,170,80],22)},
 airliner:n=>{const F=[242,244,247];rohr3(n,[[18,.1,4.3],[16.4,1.2,4.5],[13,2,4.7],[-9,2,4.7],[-17,.5,5.6]],[[F]],10);n.k(16,17,-.9,.9,5.0,5.5,GL3,21,[0,.5,.2]);for(const s of[-1,1])n.k(-11,13,s*1.98-.04,s*1.98+.04,4.95,5.25,[70,84,110]);flueg3(n,[[4,1.6],[-4.5,17,1.2],[-6.6,17,1.2],[-4,1.6]],[206,212,220],3.9,.3);flueg3(n,[[-13,.5],[-16.2,6.2],[-17.6,6.2],[-16.6,.5]],[206,212,220],5.6,.2);n.k(-17.6,-12.6,-.16,.16,5.8,11.6,[36,92,170],0,[.4,3.4,0]);for(const s of[-1,1]){rohr3(n,[[3.4,.95,2.6],[3.1,1.15,2.6],[0,1.05,2.6],[-1,.6,2.6]],[[[60,70,90]],[F],[F]],8,s*5.8)}},
 klein_f:n=>{const F=[244,244,240],G=[206,60,48];rohr3(n,[[3.1,.12,1.3],[2.7,.5,1.35],[.8,.62,1.5],[-.8,.55,1.5],[-4.2,.14,1.7]],[[G],[F],[F],[F]],8);n.k(-.6,1.4,-.52,.52,1.6,2.25,GL3,21,[.5,.6,.1]);flueg3(n,[[1.1,0],[.9,5.4],[-.4,5.4],[-.5,0]],F,2.36);flueg3(n,[[-3.4,0],[-3.7,1.7],[-4.3,1.7],[-4.3,0]],F,1.8);n.k(-4.4,-3.4,-.05,.05,1.7,3.0,G,0,[0,.7,0]);for(const s of[-1,1]){n.k(.5,.6,s*.7-.05,s*.7+.05,.3,1.2,DU);rad3(n,.55,s*.9,.24,.15)}n.k(3.12,3.18,-1,1,1.22,1.38,DU)},
 segler:n=>{const F=[250,250,250];rohr3(n,[[3.4,.05,1],[2.4,.34,1.05],[.6,.40,1.1],[-1,.2,1.15],[-3.9,.08,1.3]],[[F],[GL3,21],[F],[F]],8);flueg3(n,[[.9,0],[.7,8.6,.7],[.3,8.6,.7],[-.1,0]],F,1.4,.08);flueg3(n,[[-3.4,0],[-3.5,1.3],[-3.9,1.3],[-3.95,0]],F,2.3,.06);n.k(-4.0,-3.2,-.04,.04,1.3,2.35,F,0,[0,.3,0]);for(const s of[-1,1])n.k(.3,.72,s*8.2-.4,s*8.2+.4,2.05,2.16,[214,50,44])},
 ballon:n=>{const F=[[232,70,52],[250,196,60],[52,120,200],[246,244,236]],K=16,P=[[.9,3.4],[3.4,5.2],[6.4,8.4],[7.6,12.2],[6.9,15.6],[4.4,18.2],[.01,19.4]];for(let q=0;q+1<P.length;q++)for(let i=0;i<K;i++){const a=i/K*6.2832,c=(i+1)/K*6.2832,[r0,z0]=P[q],[r1,z1]=P[q+1];n.v([Math.cos(a)*r0,Math.sin(a)*r0,z0],[Math.cos(c)*r0,Math.sin(c)*r0,z0],[Math.cos(c)*r1,Math.sin(c)*r1,z1],[Math.cos(a)*r1,Math.sin(a)*r1,z1],F[(i>>1)%4])}n.k(-.7,.7,-.6,.6,0,1.05,[150,104,62]);for(const[x,y]of[[.65,.55],[-.65,.55],[.65,-.55],[-.65,-.55]])n.k(x-.03,x+.03,y-.03,y+.03,1,3.5,DU);n.o(.2,0,1.35,.14,.14,.17,6,4,[226,186,156]);n.k(-.1,.1,-.1,.1,2.6,3.2,[255,180,80],22)}
};
const modell=k=>{const n=new Netz(1500);MODELLE[k](n);return n};
/* ---------- Verkehr auf dem echten Straßennetz ----------
   Jede Straße wird zu Fahrspuren, an Kreuzungen verbinden Bögen die Spuren. Die Vorderachse folgt der Linie, die Hinterachse läuft nach:
   darum drehen sich die Fahrzeuge wie in echt. Straßen durch Häuser, zu enge Gassen und zu enge Bögen werden vorher aussortiert.
   Neue Fahrzeuge kommen nur dort dazu, wo man gerade nicht hinschaut, und fahren dann über die Straße ins Bild. */
const FA3=[[232,234,236],[40,44,52],[172,178,186],[178,40,36],[40,84,150],[96,104,114],[240,240,238],[26,30,40],[58,92,72],[206,168,60],[122,60,44],[70,150,190]],BUNT=[[222,40,40],[250,196,30],[30,110,220],[250,120,20],[30,170,90],[240,240,240],[120,40,160]],V3=[22,14,11,8,4.2],NOT3=[1.40,1.64];
const mat3d=(x,y,z,w,ne=0,ro=0,s=1)=>{const c=Math.cos(w),q=Math.sin(w),cn=Math.cos(ne),sn=Math.sin(ne),cr=Math.cos(ro),sr=Math.sin(ro),f=[c*cn,q*cn,sn],l=[-q*cr-c*sn*sr,c*cr-q*sn*sr,cn*sr],u=[f[1]*l[2]-f[2]*l[1],f[2]*l[0]-f[0]*l[2],f[0]*l[1]-f[1]*l[0]];return new Float32Array([f[0]*s,f[1]*s,f[2]*s,0,l[0]*s,l[1]*s,l[2]*s,0,u[0]*s,u[1]*s,u[2]*s,0,x,y,z,1])};
const wdiff=(a,b)=>{let d=(a-b)%6.283185;if(d>3.141593)d-=6.283185;if(d<-3.141593)d+=6.283185;return d},klemm=(x,a,b)=>x<a?a:x>b?b:x;
/* Maße je Fahrzeug aus dem Modell: s Maßstab, v/h Länge vor/hinter der Mitte, b halbe Breite, va/ha Achsen, rad Radstand, ganz Länge, g 1 = großes Fahrzeug */
const WAGEN={},GROSS3=/^(bus|lkw|sattel|muell|pflug|feuer|abschlepp)$/,ACHSE={bus:[3.19,-3.3],lkw:[3.5,-3],sattel:[1.9,-1.9],muell:[3.3,-2.5],pflug:[2.5,-2.2],feuer:[3.2,-2.7],abschlepp:[2.7,-2.4],rettung:[1.95,-1.75],van:[1.75,-1.75],motorrad:[.72,-.72],traktor:[1.55,-.95]},TEMPO={traktor:.62,pflug:.65,muell:.65,bus:.88,lkw:.88,sattel:.85};
const wagen=t=>{if(WAGEN[t])return WAGEN[t];const n=modell(t==="sattel"?"zugm":t);let a=1e9,b=-1e9,c=0;for(let i=0;i<n.n;i++){const x=n.f[i*8],y=Math.abs(n.f[i*8+1]);if(x<a)a=x;if(x>b)b=x;if(y>c)c=y}const g=GROSS3.test(t)?1:0,s=t==="motorrad"?1.3:g?1.10:1.17,x=ACHSE[t]||[(b-a)*.31,(a-b)*.31];return WAGEN[t]={s,g,v:b*s,h:-a*s,b:Math.min(c,1.3)*s,va:x[0]*s,ha:x[1]*s,rad:(x[0]-x[1])*s,ganz:t==="sattel"?(b+13.5)*s:(b-a)*s,ov:(b-x[0])*s}};
/* Auflieger: Zapfen am Zugfahrzeug, Abstand Zapfen bis Achsen, Länge hinter und vor dem Zapfen */
const AUFL={k:-1.7,rad:7.9,h:11.8,v:1.3};
/* Punkt auf einer Linie {X,Y,n,ds}: [x, y, Richtung] */
const aufLinie=(l,s)=>{const q=klemm(s/l.ds,0,l.n-1e-6),i=q|0,f=q-i;return[l.X[i]+(l.X[i+1]-l.X[i])*f,l.Y[i]+(l.Y[i+1]-l.Y[i])*f,Math.atan2(l.Y[i+1]-l.Y[i],l.X[i+1]-l.X[i])]};
/* fertiges Modell gedreht in ein festes Netz setzen */
const setze3=(n,m,x,y,z,w,s,lack,ne=0)=>{const c=Math.cos(w),q=Math.sin(w);for(let i=0;i<m.n;i++){const o=i*8,b=i*32,a=m.u[b+27],X=m.f[o]*s,Y=m.f[o+1]*s,nx=m.i[b+12]/127,ny=m.i[b+13]/127;n.e(x+X*c-Y*q,y+X*q+Y*c,z+m.f[o+2]*s+X*ne,nx*c-ny*q,nx*q+ny*c,m.i[b+14]/127,m.f[o+4],m.f[o+5],a===20?lack:[m.u[b+24],m.u[b+25],m.u[b+26]],a===21?21:0)}};

class Leben3{
 constructor(w,b,o={}){Object.assign(this,{w,b,R:rng(o.saat||Math.floor(Math.random()*1e9)),links:w.D.links?-1:1,t:0,A:[],L:[],P:[],E:[],T:[],strom:1,nr:1,zufall:true,meld:null,mx:0,my:0,az:0,kz:90,kam:null,sperre:new Set(),halt:new Map(),haltT:0,kf:new Map()});this.pz=[13,20];this.naechst=7+this.R()*8}
 *bauen(){this.netz();yield;this.queren();yield;yield*this.spuren();yield;this.ampeln();this.fuelle(true);yield;if(this.b&&this.b.zusatz)this.b.zusatz(this.moebel())}

 /* ---------- Netz: Knoten und Kanten aus den Straßenlinien ---------- */
 netz(){const K=new Map(),E=this.e=[],N=this.n=[],key=(x,y)=>Math.round(x/8)+"/"+Math.round(y/8),D=this.w.D,nah=P=>{for(let i=0;i<P.length;i+=2)if(Math.abs(P[i])<1e4&&Math.abs(P[i+1])<1e4)return 1;return 0},S=D.S.concat(D.TU||[]).filter(s=>s[0]<=4&&nah(s[5]));
  for(const s of S){const P=s[5];for(let i=0;i<P.length;i+=2){const k=key(P[i],P[i+1]);K.set(k,(K.get(k)||0)+(i===0||i===P.length-2?2:1))}}
  const kn=(x,y)=>{const k="n"+key(x,y);if(!K.has(k)){K.set(k,N.length);N.push({x:x/10,y:y/10,r:Math.hypot(x,y)/10,e:[],aus:[],ein:[],cl:[]})}return K.get(k)};
  for(const s of S){const P=s[5];let a=0;for(let i=2;i<P.length;i+=2){if(i<P.length-2&&K.get(key(P[i],P[i+1]))<2)continue;const Q=[];for(let j=a;j<=i;j+=2)Q.push([P[j]/10,P[j+1]/10]);a=i;let L=0;const C=[0];for(let j=1;j<Q.length;j++){L+=Math.hypot(Q[j][0]-Q[j-1][0],Q[j][1]-Q[j-1][1]);C.push(L)}if(L<1)continue;const A=kn(Q[0][0]*10,Q[0][1]*10),B=kn(Q[Q.length-1][0]*10,Q[Q.length-1][1]*10);if(Math.min(N[A].r,N[B].r)>1000)continue;const e={id:E.length,a:A,b:B,P:Q,C,L,c:s[0],w:s[1]/10,ow:s[2],tu:s[3]===2?1:0,sp:[null,null]};E.push(e);N[A].e.push(e.id);N[B].e.push(e.id)}}
  /* Tunnel: an welchem Ende kommt man wieder ans Licht */for(const e of E)if(e.tu){e.pa=N[e.a].e.some(i=>!E[i].tu)?1:0;e.pb=N[e.b].e.some(i=>!E[i].tu)?1:0}
  /* Rampen: ra/rb = Länge der offenen Rampe am Anfang/Ende einer Straße vor dem Tunnel; im Tunnel zählt sie schon mit */
  for(const p of this.w.portale){if(!p.aus)continue;for(const[x,y]of p.O)N.forEach((n,k)=>{if(Math.hypot(n.x-x,n.y-y)>1)return;for(const i of n.e){const e=E[i];if(e.a===k)e.ra=p.l;if(e.b===k)e.rb=p.l}})}
  this.gl=D.S.filter(s=>s[0]===7).map(s=>{const Q=[];for(let i=0;i<s[5].length;i+=2)Q.push([s[5][i]/10,s[5][i+1]/10]);return Q})}
 auf(e,s,r,o){const E=typeof e==="number"?this.e[e]:e,q=Math.max(0,Math.min(E.L,r>0?s:E.L-s));let i=1;while(i<E.C.length-1&&E.C[i]<q)i++;const a=E.P[i-1],b=E.P[i],l=E.C[i]-E.C[i-1]||1,f=(q-E.C[i-1])/l;let w=Math.atan2(b[1]-a[1],b[0]-a[0]);if(r<0)w+=3.141593;return[a[0]+(b[0]-a[0])*f+Math.sin(w)*o,a[1]+(b[1]-a[1])*f-Math.cos(w)*o,w]}

 /* Straßen, die einander ohne gemeinsamen Knoten queren (Brücken): auch dort fährt einer nach dem anderen */
 queren(){const G=new Map(),E=this.e,Z=24;this.quer=[];for(const e of E){e.qu=[];if(e.tu||Math.min(this.n[e.a].r,this.n[e.b].r)>560)continue;for(let i=1;i<e.P.length;i++){const a=e.P[i-1],b=e.P[i];for(let x=Math.floor(Math.min(a[0],b[0])/Z);x<=Math.floor(Math.max(a[0],b[0])/Z);x++)for(let y=Math.floor(Math.min(a[1],b[1])/Z);y<=Math.floor(Math.max(a[1],b[1])/Z);y++){const k=x+"/"+y;(G.get(k)||G.set(k,[]).get(k)).push([e,i])}}}
  const da=new Set();for(const L of G.values())for(let p=0;p<L.length;p++)for(let q=p+1;q<L.length;q++){const[e,i]=L[p],[f,j]=L[q];if(e===f||e.a===f.a||e.a===f.b||e.b===f.a||e.b===f.b)continue;const k=e.id+"/"+i+"/"+f.id+"/"+j;if(da.has(k))continue;da.add(k);const a=e.P[i-1],b=e.P[i],c=f.P[j-1],d=f.P[j],rx=b[0]-a[0],ry=b[1]-a[1],sx=d[0]-c[0],sy=d[1]-c[1],m=rx*sy-ry*sx;if(Math.abs(m)<1e-6)continue;const t=((c[0]-a[0])*sy-(c[1]-a[1])*sx)/m,u=((c[0]-a[0])*ry-(c[1]-a[1])*rx)/m;if(t<0||t>1||u<0||u>1)continue;const w=this.quer.length,si=Math.abs(m)/(Math.hypot(rx,ry)*Math.hypot(sx,sy)||1);this.quer.push({x:a[0]+rx*t,y:a[1]+ry*t,cl:[]});e.qu.push({w,s:e.C[i-1]+t*(e.C[i]-e.C[i-1]),r:klemm((f.w/2+1.5)/Math.max(.35,si),4,14)});f.qu.push({w,s:f.C[j-1]+u*(f.C[j]-f.C[j-1]),r:klemm((e.w/2+1.5)/Math.max(.35,si),4,14)})}}
 /* Linie von den Hauswänden wegdrücken und wieder glätten; liefert den kleinsten Abstand */
 druck(X,Y,need,fest=0){const ab=this.w.hausab,n=X.length;for(let k=0;k<5;k++){let weg=0;for(let i=fest;i<n-fest;i++){const d=ab(X[i],Y[i]);if(d>=need)continue;const gx=ab(X[i]+.7,Y[i])-ab(X[i]-.7,Y[i]),gy=ab(X[i],Y[i]+.7)-ab(X[i],Y[i]-.7),l=Math.hypot(gx,gy);if(l<.01)continue;const m=Math.min(1.2,need-d+.08)/l;X[i]+=gx*m;Y[i]+=gy*m;weg=1}if(!weg)break;for(let i=1;i+1<n;i++){X[i]=(X[i-1]+2*X[i]+X[i+1])/4;Y[i]=(Y[i-1]+2*Y[i]+Y[i+1])/4}}let m=99;for(let i=0;i<n;i++)m=Math.min(m,ab(X[i],Y[i]));return m}

 /* ---------- Fahrspuren, Bögen und welche Wege wirklich durchführen ---------- */
 *spuren(){const ab=this.w.hausab,li=this.links,S=this.s=[],N=this.n;
  let enr=0;for(const e of this.e){if(!(++enr%220))yield;const n=Math.max(2,Math.ceil(e.L/2)),ds=e.L/n,cx=[],cy=[],cw=[];let frei=99;
   for(let i=0;i<=n;i++){const s=i*ds,h=Math.min(3,s,e.L-s),q=this.auf(e,s,1,0),p=h>.1?this.auf(e,s-h,1,0):q,u=h>.1?this.auf(e,s+h,1,0):q,a=this.auf(e,Math.max(0,s-1.8),1,0),b=this.auf(e,Math.min(e.L,s+1.8),1,0);cx.push((p[0]+2*q[0]+u[0])/4);cy.push((p[1]+2*q[1]+u[1])/4);cw.push(Math.atan2(b[1]-a[1],b[0]-a[0]));if(!e.tu||e.pa&&!e.ra&&s<17||e.pb&&!e.rb&&e.L-s<17)frei=Math.min(frei,ab(q[0],q[1]))}
   if(e.tu){if(frei<Math.max(1.6,e.w*.25)+NOT3[1])continue;frei=99}
   const bau=(r,o,need=NOT3[0])=>{const X=new Float32Array(n+1),Y=new Float32Array(n+1);for(let i=0;i<=n;i++){const k=r>0?i:n-i,w=cw[k]+(r>0?0:3.141593);X[i]=cx[k]+Math.sin(w)*o;Y[i]=cy[k]-Math.cos(w)*o}const m=frei<Math.abs(o)+need+.6?this.druck(X,Y,need):9;return{X,Y,n,ds,L:e.L,ok:m>=need-.10}},gut=q=>q.ok?q:null;
   const neu=(r,V,G,eng)=>{const s={id:S.length,e,r,c:e.c,L:e.L,von:r>0?e.a:e.b,nach:r>0?e.b:e.a,V,G,eng,w:[[],[]],z:[[],[]],durch:[0,0],zu:0,sack:0};S.push(s);e.sp[r>0?0:1]=s;N[s.von].aus.push(s);N[s.nach].ein.push(s)};
   const o=Math.max(1.38,e.w*.25)*li,og=Math.max(1.6,e.w*.25)*li;
   if(e.ow){let V=e.w>=6.4?[bau(e.ow,e.w*.25*li),bau(e.ow,-e.w*.25*li)].filter(q=>q.ok):[];if(!V.length)V=[bau(e.ow,0)].filter(q=>q.ok);if(V.length)neu(e.ow,V,e.c<=3?gut(bau(e.ow,V.length>1?e.w*.25*li:0,NOT3[1])):null,0);continue}
   if(e.c<4){const A=bau(1,o),B=bau(-1,o);let ok=A.ok&&B.ok;if(ok&&frei<4)for(let i=0;i<=n;i++)if(Math.hypot(A.X[i]-B.X[n-i],A.Y[i]-B.Y[n-i])<2.35){ok=false;break}if(ok){neu(1,[A],gut(bau(1,og,NOT3[1])),0);neu(-1,[B],gut(bau(-1,og,NOT3[1])),0);continue}}
   /* zu schmal für zwei: eine Spur in der Mitte, die Richtung wird unten festgelegt */
   const A=bau(1,0),B=bau(-1,0);if(A.ok&&B.ok){neu(1,[A],e.c<4?gut(bau(1,0,NOT3[1])):null,1);neu(-1,[B],e.c<4?gut(bau(-1,0,NOT3[1])):null,1)}}
  yield;enr=0;for(const A of S)for(const B of N[A.nach].aus){if(!(++enr%700))yield;if(B.e===A.e)continue;for(const g of[0,1]){const K=this.kurve(A,B,g,0,0);if(K){A.w[g].push({B,K});B.z[g].push(A)}}}
  /* Durchgangswege: von einem Rand zum anderen, ohne umdrehen zu müssen */
  const ende=this.ende=k=>N[k].r>980||N[k].e.length===1&&N[k].r>(this.insel?0:this.e[N[k].e[0]].c>=3?330:640);
  const lauf=g=>{const da=s=>!s.zu&&(g?s.G:1);for(const s of S)s.vo=s.hi=0;for(const[f,l,m]of[["vo","w","von"],["hi","z","nach"]]){const Q=S.filter(s=>da(s)&&ende(s[m]));for(const s of Q)s[f]=1;while(Q.length){const s=Q.pop();for(const o of s[l][g]){const q=f==="vo"?o.B:o;if(!q[f]&&da(q)){q[f]=1;Q.push(q)}}}}let L=0;for(const s of S){s.durch[g]=s.vo&&s.hi&&da(s)?1:0;if(s.durch[g]&&N[s.von].r<520)L+=s.L}return L};
  yield;this.insel=false;if(lauf(0)<250){this.insel=true;lauf(0)}
  const ri=s=>{const l=s.V[0];return Math.atan2(l.Y[l.n]-l.Y[0],l.X[l.n]-l.X[0])},K=[];
  for(const e of this.e){const a=e.sp[0],b=e.sp[1];if(!a||!b||!a.eng||e.ket||!a.durch[0]||!b.durch[0])continue;const k=[];let s=(e.id*7919)%5<3?a:b;const nimm=s=>{s.e.ket=1;k.push(s);s.e.sp[s.r>0?1:0].zu=1};nimm(s);for(const vor of[1,0]){let q=s,w=0;while(w++<60){const o=(vor?q.w[0].map(o=>[o.B,Math.abs(o.K.th)]):q.z[0].map(p=>[p,Math.abs(wdiff(ri(q),ri(p)))])).filter(o=>o[0].eng&&!o[0].e.ket&&!o[0].zu&&o[0].e.sp[o[0].r>0?1:0]).sort((x,y)=>x[1]-y[1])[0];if(!o||o[1]>1)break;q=o[0];nimm(q)}}K.push(k)}
  this.laenge=lauf(0);if(K.length&&K.length<26)for(const k of K){if(k.every(s=>s.durch[0]))continue;const um=()=>{for(const s of k){const q=s.e.sp[s.r>0?1:0];const z=s.zu;s.zu=q.zu;q.zu=z}};um();const l=lauf(0);if(l>this.laenge+5)this.laenge=l;else{um();lauf(0)}}
  this.laenge1=lauf(1);
  /* kurze Sackgassen: dort fährt ab und zu jemand hinein und parkt */
  const Q=[];for(const s of S)if(!s.zu&&!s.durch[0]&&s.c>=3&&!s.e.tu&&!s.e.qu.length&&N[s.nach].e.length===1&&s.L>16&&N[s.nach].r<330){s.sack=1;Q.push(s)}while(Q.length){const s=Q.pop();for(const p of s.z[0])if(!p.zu&&!p.durch[0]&&!p.sack){p.sack=1;Q.push(p)}}
  this.topf=[0,1].map(g=>{const L=[],C=[];let s=0;for(const q of S){if(!q.durch[g]||N[q.von].r>700)continue;s+=q.L*[5,4,2.6,1,.10][q.c];L.push(q);C.push(s)}return{L,C,S:s}});
  this.geh=this.e.filter(e=>!e.tu&&e.c>=2&&e.c<=4&&e.L>12&&Math.min(N[e.a].r,N[e.b].r)<300)}
 geo(s,g,bn=0){return g?s.G:s.V[bn%s.V.length]}
 /* Bogen von Spur A in Spur B; null, wenn er zu scharf ist oder ein Haus im Weg steht */
 kurve(A,B,g,ba,bb,egal){const a=this.geo(A,g,ba),b=this.geo(B,g,bb);if(!a||!b)return null;const n=a.n,n2=Math.max(0,n-2),m2=Math.min(2,b.n),wa=Math.atan2(a.Y[n]-a.Y[n2],a.X[n]-a.X[n2]),wb=Math.atan2(b.Y[m2]-b.Y[0],b.X[m2]-b.X[0]),th=wdiff(wb,wa),at=Math.abs(th);if(at>(g?2.05:2.5)&&!egal)return null;const ta=Math.min(14,a.L*.5),tb=Math.min(14,b.L*.5);let da,db;
  if(at<.30){da=-Math.min(3.5,ta);db=Math.min(3.5,tb)}else{const nah=th*this.links<0,R=g?(nah?10:12.5):(nah?5.8:8),t=R*Math.tan(Math.min(at,2.4)/2),ca=Math.cos(wa),sa=Math.sin(wa),cb=Math.cos(wb),sb=Math.sin(wb),dx=b.X[0]-a.X[n],dy=b.Y[0]-a.Y[n],q=ca*sb-sa*cb,u=(dx*sb-dy*cb)/q,v=(dx*sa-dy*ca)/q;da=klemm(u-t,-ta,0);db=klemm(v+t,0,tb)}
  const sa=a.L+da,p=aufLinie(a,sa),q=aufLinie(b,db),l=Math.hypot(q[0]-p[0],q[1]-p[1]),w=Math.abs(wdiff(q[2],p[2])),h=l*(w<.05?.3333:.6667*Math.tan(w/4)/Math.max(.02,Math.sin(w/2))),m=Math.max(2,Math.ceil(l*(1+w*w*.05)/1.3)),X=[],Y=[],x1=p[0]+Math.cos(p[2])*h,y1=p[1]+Math.sin(p[2])*h,x2=q[0]-Math.cos(q[2])*h,y2=q[1]-Math.sin(q[2])*h;
  for(let i=0;i<=m;i++){const t=i/m,u=1-t,c0=u*u*u,c1=3*u*u*t,c2=3*u*t*t,c3=t*t*t;X.push(c0*p[0]+c1*x1+c2*x2+c3*q[0]);Y.push(c0*p[1]+c1*y1+c2*y2+c3*q[1])}
  if(!egal&&!(A.e.tu&&B.e.tu)){const need=NOT3[g],ab=this.w.hausab;let eng=99;for(let i=0;i<=m;i+=1)eng=Math.min(eng,ab(X[i],Y[i]));if(eng<need+1.8){if(!A.e.tu&&!B.e.tu&&this.druck(X,Y,need,1)<need-.12)return null;
   if(at>.45){const rad=g?6.9:3.5,br=g?1.36:1.08;let rx=p[0]-Math.cos(p[2])*rad,ry=p[1]-Math.sin(p[2])*rad;const Z=[];for(let i=1;i<=m;i++)Z.push([X[i],Y[i]]);for(let s=db+1.5;s<Math.min(b.L,db+rad*1.3);s+=1.5)Z.push(aufLinie(b,s));for(const z of Z){const dx=rx-z[0],dy=ry-z[1],d=Math.hypot(dx,dy)||1;rx=z[0]+dx/d*rad;ry=z[1]+dy/d*rad;if(!A.e.tu&&!B.e.tu&&ab(rx,ry)<br)return null}}}}
  return{A,B,sa,sb:db,X,Y,th}}

 /* ---------- Ampeln: nur an großen Kreuzungen in dichten Orten, benachbarte schalten gemeinsam ---------- */
 ampeln(){this.amp=[];if(this.w.dicht<.09)return;const st=this.w.dicht>.24,G=[];for(const n of this.n){if(n.r>430||n.e.length<3)continue;const c=n.e.map(i=>this.e[i]),h=c.filter(e=>e.c<=2).length;if(!(h>=3||st&&h>=2&&c.filter(e=>e.c<=3).length>=3))continue;/* Knoten derselben Kreuzung zusammenfassen, auch über mehrere Schritte */const T=G.filter(k=>k.N.some(m=>Math.hypot(m.x-n.x,m.y-n.y)<42)&&k.N.every(m=>Math.hypot(m.x-n.x,m.y-n.y)<120));let k=T[0];if(!k){k={N:[],off:this.R()*32,ax:0,c:9,w:0};G.push(k)}for(const q of T.slice(1)){if(!q.N.every(m=>k.N.every(o=>Math.hypot(o.x-m.x,o.y-m.y)<130)))continue;for(const m of q.N){m.amp=k;k.N.push(m)}if(q.c<k.c||q.c===k.c&&q.w>k.w){k.c=q.c;k.w=q.w;k.ax=q.ax}G.splice(G.indexOf(q),1)}k.N.push(n);n.amp=k;for(const e of c)if(e.c<k.c||e.c===k.c&&e.w>k.w){k.c=e.c;k.w=e.w;const p=this.auf(e,e.L/2,1,0);k.ax=p[2]}}
  for(const s of this.s){const n=this.n[s.nach];if(!n.amp||s.L<18||s.zu||!s.w[0].length||!s.durch[0]||n.r>330)continue;const l=s.V[0],p=aufLinie(l,Math.max(2,Math.min(l.L-this.nahbei(s,0,0),...s.w[0].map(o=>o.K.sa))-1)),q=this.li2(s,p,.75);if(q)this.amp.push({s,n:s.nach,x:q[0],y:q[1],w:p[2],z:this.w.H(q[0],q[1])})}}
 /* Platz am Fahrbahnrand rechts (bei Linksverkehr links) neben einem Punkt der Spur */
 li2(s,p,d){const li=this.links;for(let o=1.4;o<9;o+=.4){const x=p[0]+Math.sin(p[2])*(o+d)*li,y=p[1]-Math.cos(p[2])*(o+d)*li;if(this.w.bahn(x,y)<2)return this.w.hausab(x,y)>.35?[x,y]:null}return null}
 /* 2 grün, 1 gelb, 0 rot */
 phase(k,w){const t=(this.t+k.off)%32;return Math.abs(Math.cos(w-k.ax))>.707?(t<13?2:t<15.5?1:0):t>=17.5&&t<27.5?2:t>=27.5&&t<30?1:0}

 /* ---------- Fahrzeuge ---------- */
 art(){const D=this.w.D,q=this.R(),land=this.w.dicht<.10,st=this.w.dicht>.2,hh=(this.licht||{}).std??12;const Z=land?[["klein",15],["kombi",22],["limo",13],["suv",18],["van",8],["pickup",4],["traktor",5],["sport",3],["motorrad",3],["lkw",5],["cabrio",2],["bus",3],["sattel",2]]:[["klein",20],["kombi",15],["limo",17],["suv",15],["van",10],["taxi",st?12:5],["bus",7],["lkw",5],["sport",4],["cabrio",3],["motorrad",7],["sattel",2],["pickup",D.r==="amerika"||D.r==="austral"?10:2]];const L=this.licht||{};let S=0;for(const z of Z){if(z[0]==="traktor")z[1]*=hh>6&&hh<20?1.4:.1;if((z[0]==="lkw"||z[0]==="sattel")&&(hh<5||hh>21))z[1]*=.4;if((z[0]==="motorrad"||z[0]==="cabrio")&&(L.schnee>.3||L.nass>.4||this.w.w>.6&&z[0]==="cabrio"))z[1]*=.12;S+=z[1]}let a=q*S;for(const z of Z){a-=z[1];if(a<=0)return z[0]}return"kombi"}
 lackVon(t){const R=this.R,D=this.w.D;return t==="taxi"?(D.r==="amerika"?[250,190,30]:D.r==="brit"?[24,26,32]:D.r==="mittel"?[236,228,200]:D.r==="japan"?[40,60,60]:[250,205,50]):t==="sport"||t==="cabrio"||t==="motorrad"?BUNT[Math.floor(R()*BUNT.length)]:t==="bus"?(D.r==="brit"?[200,30,34]:[[214,48,44],[240,190,40],[60,130,190],[90,160,90]][Math.floor(R()*4)]):t==="traktor"?[[50,130,60],[190,40,36],[40,90,160]][Math.floor(R()*3)]:t==="van"?[[240,240,238],[230,190,60],[90,60,40],[60,90,140]][Math.floor(R()*4)]:t==="lkw"||t==="sattel"?[[40,90,160],[200,50,40],[240,240,238],[60,120,80]][Math.floor(R()*4)]:FA3[Math.floor(R()*FA3.length)]}
 /* neues Fahrzeug auf Spur sp, Vorderachse bei u Metern */
 fz(t,sp,u,o){const W=wagen(t),v=Object.assign({t,W,nr:this.nr++,sp,bis:u,bn:sp.V.length>1&&!W.g&&this.R()<.5?1:0,s:0,q:0,i:0,v:0,a:0,ne:0,ro:0,dr:0,K:[],P:{X:[],Y:[],S:[],SP:[],U:[],R:[]},lack:FA3[Math.floor(this.R()*FA3.length)],bl:0,br:0,ged:0},o),l=this.geo(sp,W.g,v.bn),p=aufLinie(l,u);this.punkt3(v,p[0],p[1],sp,u);const bis=l.L-Math.min(14,l.L*.5);if(bis>u+.3){this.stueck(v,sp,u,bis);v.bis=bis}this.bau(v);
  /* Hinterachse: schon auf der Spur hinter der Vorderachse */const h=u-W.rad>=0?aufLinie(l,u-W.rad):[p[0]-Math.cos(p[2])*W.rad,p[1]-Math.sin(p[2])*W.rad];v.rx=h[0];v.ry=h[1];if(t==="sattel"){v.tx=p[0]-Math.cos(p[2])*14;v.ty=p[1]-Math.sin(p[2])*14}this.stell(v);this.A.push(v);return v}
 /* Weg anhängen: Punkte mit Strecke, Spur, Stelle auf der Spur und Kurvenradius */
 punkt3(v,x,y,sp,u){const P=v.P,n=P.X.length;if(n){const d=Math.hypot(x-P.X[n-1],y-P.Y[n-1]);if(d<.3){P.SP[n-1]=sp;P.U[n-1]=u;return}P.S.push(P.S[n-1]+d)}else P.S.push(v.s);P.X.push(x);P.Y.push(y);P.SP.push(sp);P.U.push(u);P.R.push(0)}
 stueck(v,sp,a,b){const l=this.geo(sp,v.W.g,v.bn);for(const q of sp.e.qu){const s=sp.r>0?q.s:sp.L-q.s;if(s>a&&s<=b){const S=v.P.S[v.P.S.length-1]+s-a;v.K.push({q:q.w,e:sp.e,s0:S-q.r,s1:S+q.r,ok:0,kr:1,K:{th:0}})}}for(let i=Math.floor(a/l.ds)+1;i*l.ds<b-.3&&i<=l.n;i++)this.punkt3(v,l.X[i],l.Y[i],sp,i*l.ds);const p=aufLinie(l,b);this.punkt3(v,p[0],p[1],sp,b)}
 /* Weg für die nächsten 80 m planen */
 bau(v){const P=v.P,g=v.W.g;let w=0;const voraus=Math.max(80,v.v*v.v/(v.flink?10:4.8)+30);while(!v.schluss&&P.S[P.S.length-1]-v.s<voraus&&w++<60){const A=v.sp,o=this.naechste(v);if(o===undefined)break;if(!o){this.stueck(v,A,v.bis,this.geo(A,g,v.bn).L);v.bis=1e9;v.schluss=1;this.n[A.nach].belegt=v;break}
   let K=o.K,bn=0;if(!g&&(A.V.length>1||o.B.V.length>1)){const ba=v.bn%A.V.length,M=o.M||(o.M={});K=null;for(const b of o.B.V.length>1?[v.bn,1-v.bn]:[0]){const k=ba+"/"+b;if(M[k]===undefined)M[k]=this.kurve(A,o.B,0,ba,b);if(M[k]){K=M[k];bn=b;break}}if(!K){K=this.kurve(A,o.B,0,ba,0,1);bn=0}}
   this.stueck(v,A,v.bis,K.sa);const s0=P.S[P.S.length-1];for(const q of A.e.qu){const s=A.r>0?q.s:A.L-q.s;if(s>K.sa)v.K.push({q:q.w,e:A.e,s0:s0+s-K.sa-q.r,s1:s0+s-K.sa+q.r,ok:0,kr:1,K:{th:0}})}const m=K.X.length-1,l=this.geo(A,g,v.bn).L;for(let i=1;i<=m;i++){const f=i/m;f<.5?this.punkt3(v,K.X[i],K.Y[i],A,K.sa+(l-K.sa)*f*2):this.punkt3(v,K.X[i],K.Y[i],o.B,K.sb*(f*2-1))}
   {const Z=this.zone(K,g),kr=this.n[A.nach].e.length>2;v.K.push({n:A.nach,s0:s0-(kr?Z.va:0),s1:P.S[P.S.length-1]+(kr?Z.nb:0),K,A,B:o.B,g:v.t==="sattel"?2:g,ok:0,kr})}if(o.B.V.length>1||A.V.length>1)v.bn=bn;for(const q of o.B.e.qu){const s=o.B.r>0?q.s:o.B.L-q.s;if(s<=K.sb)v.K.push({q:q.w,e:o.B.e,s0:P.S[P.S.length-1]-K.sb+s-q.r,s1:P.S[P.S.length-1]-K.sb+s+q.r,ok:0,kr:1,K:{th:0}})}v.K.sort((a,b)=>a.s0-b.s0);v.sp=o.B;v.bis=K.sb;if(v.log)v.log.push(o.B);const b=this.geo(o.B,g,v.bn),bis=b.L-Math.min(14,b.L*.5);if(bis>v.bis+.3){this.stueck(v,o.B,v.bis,bis);v.bis=bis}}
  /* Radius aus drei Punkten */for(let i=Math.max(0,v.ri||0);i<P.S.length;i++){if(i<2||i+2>=P.S.length){P.R[i]=P.R[i]||999;continue}const ax=P.X[i-2],ay=P.Y[i-2],bx=P.X[i],by=P.Y[i],cx=P.X[i+2],cy=P.Y[i+2],k=Math.abs((bx-ax)*(cy-ay)-(by-ay)*(cx-ax));P.R[i]=k<.02?999:Math.min(999,Math.hypot(bx-ax,by-ay)*Math.hypot(cx-bx,cy-by)*Math.hypot(ax-cx,ay-cy)/(2*k))}v.ri=P.S.length-3;
  if(v.zz&&v.stopp==null)for(let i=v.i;i<P.S.length;i++)if(P.SP[i]===v.zz.sp&&P.U[i]>=v.zz.s-1){v.stopp=P.S[i]-(v.vor||0);break}
  if(v.i>50){const k=v.i-22;for(const n in P)P[n].splice(0,k);v.i-=k;v.ri-=k}}
 /* Stelle auf dem Weg: [x, y, Richtung, Index] */
 pfad(v,S){const P=v.P,n=P.S.length;let i=v.i;while(i>0&&P.S[i]>S)i--;while(i<n-2&&P.S[i+1]<=S)i++;if(n<2)return[P.X[0],P.Y[0],0,0];const l=P.S[i+1]-P.S[i],f=klemm((S-P.S[i])/l,-3,1),wi=k=>{const a=Math.max(0,k-1),b=Math.min(n-1,k+1);return Math.atan2(P.Y[b]-P.Y[a],P.X[b]-P.X[a])},a=wi(i),b=wi(i+1);return[P.X[i]+(P.X[i+1]-P.X[i])*f,P.Y[i]+(P.Y[i+1]-P.Y[i])*f,a+wdiff(b,a)*klemm(f,0,1),i]}
 /* wie tief liegt diese Stelle des Wegs unter der Erde (m): 0 oben, 6 im Tunnel */
 tief(v,S){const P=v.P;let i=v.i;while(i>0&&P.S[i]>S)i--;while(i<P.S.length-1&&P.S[i+1]<S)i++;const sp=P.SP[i],e=sp.e;if(!e.tu&&!e.ra&&!e.rb)return 0;const u=klemm(P.U[i]+(S-P.S[i]),0,sp.L),va=sp.r>0?u:sp.L-u,ve=sp.L-va;if(!e.tu)return klemm((Math.max(e.ra?e.ra-va:0,e.rb?e.rb-ve:0)-1.5)*.36,0,6);return klemm((Math.min(e.pa?va+(e.ra||0):1e3,e.pb?ve+(e.rb||0):1e3)-1.5)*.36,0,6)}
 /* Lage aus dem Weg: Vorderachse auf der Linie (q = seitlich nach rechts), Hinterachse läuft nach */
 stell(v){const W=v.W,p=this.pfad(v,v.s),fx=p[0]+Math.sin(p[2])*v.q,fy=p[1]-Math.cos(p[2])*v.q;v.i=p[3];let dx=v.rx-fx,dy=v.ry-fy,l=Math.hypot(dx,dy)||1;v.rx=fx+dx/l*W.rad;v.ry=fy+dy/l*W.rad;const w=Math.atan2(fy-v.ry,fx-v.rx),c=Math.cos(w),s=Math.sin(w);v.x=v.rx-c*W.ha;v.y=v.ry-s*W.ha;v.w0=w;v.w=w+v.dr;v.tv=this.tief(v,v.s+W.ov);v.th=this.tief(v,v.s+W.ov-W.ganz);v.tz=(v.tv+v.th)/2;v.unten=Math.min(v.tv,v.th)>4.4;
  const m=(W.v-W.h)/2,cc=Math.cos(v.w),ss=Math.sin(v.w);v.T=[[v.x+cc*m,v.y+ss*m,cc,ss,(W.v+W.h)/2,W.b]];if(v.kipp){/* liegt auf der Seite, zur Straßenmitte hin */const k=v.kipp*1.6*this.links;v.T[0][0]-=ss*k;v.T[0][1]+=cc*k;v.T[0][5]+=v.kipp*.8}if(v.t==="sattel"){const k=AUFL,kx=v.x+c*k.k*W.s,ky=v.y+s*k.k*W.s,r=k.rad*W.s;dx=v.tx-kx;dy=v.ty-ky;l=Math.hypot(dx,dy)||1;v.tx=kx+dx/l*r;v.ty=ky+dy/l*r;v.aw=Math.atan2(ky-v.ty,kx-v.tx);v.kx=kx;v.ky=ky;const a=Math.cos(v.aw),b=Math.sin(v.aw),mm=(k.v-k.h)/2*W.s;v.T.push([kx+a*mm,ky+b*mm,a,b,(k.v+k.h)/2*W.s,W.b])}}
 /* nächste Spur wählen; null = hier ist Schluss, undefined = noch nicht bekannt */
 naechste(v){const g=v.W.g,A=v.sp,O=A.w[g],N=this.n;if(this.ende(A.nach)&&(N[A.nach].r>980||N[A.nach].e.length===1))return null;if(v.weg&&v.weg.length){const o=O.find(o=>o.B===v.weg[0]);if(o){v.weg.shift();return o}v.weg=null}
  if(v.folge){const l=v.folge.log,i=l.indexOf(A,v.li||0);if(i>=0){v.li=i;if(i+1>=l.length)return v.folge.weg3?this.wahl(v,O,g):undefined;const o=O.find(o=>o.B===l[i+1]);if(o)return o}}return this.wahl(v,O,g)}
 wahl(v,O,g){const N=this.n,K=[];let S=0;for(const o of O){const B=o.B;if(!B.durch[g]||B.zu)continue;const n=N[B.nach],m=N[B.von];let q=[6,5,4,2.6,.25][B.c]*(1.25+Math.cos(o.K.th))*(this.halt.has(B.id)?(this.t<this.haltT?.5:.003):this.sperre.has(B.id)?.02:1);if(n.r<m.r-2)q*=m.r>240?1.9:1.1;if(v.innen)q*=n.r<m.r?5:n.r>160?.2:1;K.push([o,q]);S+=q}
  if(!g&&!v.dienst&&(!K.length||this.R()<.05)){const s=O.filter(o=>o.B.sack&&!o.B.zu&&!(N[o.B.nach].belegt&&this.A.includes(N[o.B.nach].belegt)));if(s.length)return s[Math.floor(this.R()*s.length)]}
  if(!K.length)return null;let a=this.R()*S;for(const k of K){a-=k[1];if(a<=0)return k[0]}return K[0][0]}

 /* sieht die Kamera diese Stelle gerade? rand = so viele Meter dazu */
 sichtbar(x,y,rand=14,weit=1150){const k=this.kam;if(!k)return Math.hypot(x-this.mx,y-this.my)<430;const dx=x-k.x,dy=y-k.y,f=dx*k.s+dy*k.c;return f>-8&&f<weit&&Math.abs(dx*k.c-dy*k.s)<f*k.tan+rand}
 ziel(){/* mehr Verkehr am Tag, am meisten im Berufsverkehr, wenig in der Nacht */const L=this.licht||{},h=L.std??12,werk=(L.wt??3)>=1&&(L.wt??3)<=5,q=h<5||h>=23?.35:h<6.3?.6:werk&&(h<9||h>=15.5&&h<18.7)?1.22:h>=20.5?.65:werk?1:.88,g=this.w.dicht>.2?64:this.w.dicht>.10?48:30;return Math.round(Math.min(g*q,(3+this.laenge/110)*q)*(this.w.leicht?.5:1))}
 fuelle(erst){const n=this.ziel();let z=0,w=0;for(const v of this.A)if(!v.dienst&&!v.parkt)z++;
  while(z<n&&w++<(erst?600:16)){const t=this.art(),g=wagen(t).g,T=this.topf[g];if(!T.S)continue;const a=this.R()*T.S;let i=0,j=T.C.length-1;while(i<j){const m=(i+j)>>1;T.C[m]<a?i=m+1:j=m}const s=T.L[i],l=this.geo(s,g),u=this.R()*Math.min(l.L-Math.min(14,l.L*.5),l.L-this.nahbei(s,0,g)-1),p=u<this.nahbei(s,1,g)?[1e4,1e4]:aufLinie(l,u),r=Math.hypot(p[0]-this.mx,p[1]-this.my);const im=s.e.tu&&Math.min((s.r>0?s.e.pa:s.e.pb)?u:99,(s.r>0?s.e.pb:s.e.pa)?s.L-u:99)>34;if(r>(erst?540:640)||!erst&&!im&&this.sichtbar(p[0],p[1],g?28:18))continue;if(this.A.some(v=>Math.hypot(v.x-p[0],v.y-p[1])<(g||v.W.g?26:15)))continue;const v=this.fz(t,s,u,{lack:this.lackVon(t)});v.v=V3[s.c]*.6;z++}
  /* Fußgänger: tauchen auch nur außerhalb des Bildes auf */
  const m=(this.w.dicht>.15?22:11)*(this.w.leicht?.4:1);w=0;while(this.P.length<m&&this.geh.length&&w++<(erst?300:20)){const e=this.geh[Math.floor(this.R()*this.geh.length)],s=this.R()*e.L,r=this.R()<.5?1:-1,sd=this.R()<.5?1:-1,p={e,s,r,sd,v:1+this.R()*.6,lack:BUNT[Math.floor(this.R()*BUNT.length)],ph:this.R()*6},q=this.gehweg(p);if(!q||Math.hypot(q[0]-this.mx,q[1]-this.my)>280||!erst&&this.sichtbar(q[0],q[1],8))continue;p.x=q[0];p.y=q[1];p.w=q[2];this.P.push(p)}}
 /* Gehweg neben der Straße, nie im Haus: notfalls näher an der Fahrbahn */
 gehweg(p){for(let o=p.e.w/2+1.1;o>.3;o-=.4){const q=this.auf(p.e,p.s,p.r,p.sd*o);if(this.w.hausab(q[0],q[1])>.45)return q}return null}

 /* ---------- Wer fährt zuerst ---------- */
 /* wie weit vor ihrem Ende (vorn 0) oder nach ihrem Anfang (vorn 1) kommt eine Spur den anderen am selben Knoten zu nahe */
 nahbei(s,vorn,g){const c=s.nb||(s.nb={}),k=vorn*2+g;if(c[k]!==undefined)return c[k];const l=this.geo(s,g)||s.V[0],N=this.n[vorn?s.von:s.nach],P=[];for(const[A,an]of[[N.aus,1],[N.ein,0]])for(const x of A){if(x.e===s.e)continue;for(const q of g&&x.G?[...x.V,x.G]:x.V)for(let i=0;i<=q.n;i++){const j=an?i:q.n-i;if(i*q.ds>64)break;P.push(q.X[j],q.Y[j]);if(i<q.n){const m=an?j+1:j-1;P.push((q.X[j]+q.X[m])/2,(q.Y[j]+q.Y[m])/2)}}}
  const w=2.5+g*.4;let d=0;for(let a=0;a<=Math.min(62,l.L);a+=1.5){const p=aufLinie(l,vorn?a:l.L-a);let nah=0;for(let i=0;i<P.length&&!nah;i+=2)if(Math.abs(P[i]-p[0])<w&&Math.hypot(P[i]-p[0],P[i+1]-p[1])<w)nah=1;if(nah)d=a+1.5;else if(a-d>4)break}return c[k]=Math.min(d,l.L)}
 zone(K,g){if(K.Z)return K.Z;const a=this.geo(K.A,g)||K.A.V[0],b=this.geo(K.B,g)||K.B.V[0],va=Math.max(0,K.sa-(a.L-this.nahbei(K.A,0,g))),nb=Math.max(0,this.nahbei(K.B,1,g)-K.sb),X=[],Y=[];for(let s=K.sa-va;s<K.sa;s+=1.5){const p=aufLinie(a,s);X.push(p[0]);Y.push(p[1])}for(let i=0;i<K.X.length;i++){X.push(K.X[i]);Y.push(K.Y[i])}for(let s=K.sb+1.5;s<K.sb+nb;s+=1.5){const p=aufLinie(b,s);X.push(p[0]);Y.push(p[1])}return K.Z={va,nb,X,Y}}
 /* Liste, wer eine Kreuzung oder Querung gerade belegt */
 beleg(k){return k.q!=null?this.quer[k.q].cl:this.n[k.n].cl}
 konflikt(a,b){if(a.q!=null)return a.e===b.e?0:1;if(a.A===b.A)return 0;if(a.B===b.B)return 1;const k=a.A.id+"/"+a.B.id+"/"+b.A.id+"/"+b.B.id+"/"+a.g+b.g;let c=this.kf.get(k);if(c===undefined){c=0;const w=2.5+.4*(a.g+b.g),X=a.K.Z.X,Y=a.K.Z.Y,U=b.K.Z.X,V=b.K.Z.Y;for(let i=0;i<X.length&&!c;i++)for(let j=0;j<U.length;j++)if(Math.hypot(X[i]-U[j],Y[i]-V[j])<w){c=1;break}if(this.kf.size>6000)this.kf.clear();this.kf.set(k,c)}return c}
 /* wer schon länger wartet, hat Vorrang */
 reserviert(v,k,w){const o=k.q!=null?this.quer[k.q]:this.n[k.n],R=o.res;if(!R||!R.length)return false;o.res=R.filter(r=>r.bis>this.t&&!r.v.weg3);return o.res.some(r=>r.v!==v&&r.w>w&&this.konflikt(k,r.k))}
 darf(v,k,d,vo,vor0){const w=v.wk||0;if(!v.blau&&!(v.zwang>0)&&this.reserviert(v,k,w))return false;if(k.q!=null){for(const c of this.beleg(k))if(c[0]!==v&&this.konflikt(k,c[1])&&!(v.zwang>0)){v.wo=c[0];return w>25&&c[0].v<.2}if(vo&&vo.v<1.5&&v.s+v.W.ov+vo.g<k.s1+v.W.ganz+1&&vo.g+v.s+v.W.ov>k.s0&&w<30&&!v.blau)return false;return true}const n=this.n[k.n];for(const c of n.cl)if(c[0]!==v&&this.konflikt(k,c[1])&&!(v.zwang>0)){v.wo=c[0];return w>25&&c[0].v<.2}if(v.blau||v.zwang>0)return true;
  if(n.amp&&!vor0&&!v.eilig){const f=this.phase(n.amp,Math.atan2(k.K.Y[1]-k.K.Y[0],k.K.X[1]-k.K.X[0]));if(f===0||f===1&&d>v.v*v.v/7){v.rot=1;return false}}
  if(vo&&vo.v<1.5&&v.s+v.W.ov+vo.g<k.s1+v.W.ganz*.9+1.5&&w<22&&vo.g+v.s+v.W.ov>k.s0)return false;
  for(const u of this.A){if(u===v||u.fest||u.parkt)continue;if(u.blau&&!u.da&&u.v>2&&Math.hypot(u.x-n.x,u.y-n.y)<48)return false;const q=u.K.find(q=>!q.ok&&q.q==null);if(!q||q.n!==k.n||n.amp&&Math.abs(k.K.th)<.6)continue;const zeit=(q.s0-u.s-u.W.ov)/Math.max(1.5,u.v),vor=n.amp?this.phase(n.amp,Math.atan2(q.K.Y[1]-q.K.Y[0],q.K.X[1]-q.K.X[0]))===2&&Math.abs(q.K.th)<.6:q.A.c<k.A.c;if(vor&&zeit<(w>9?1.4:3.2)&&this.konflikt(k,q))return false}return true}
 /* das Nächste auf dem eigenen Weg: {g Abstand ab Stoßstange, v Tempo, u} */
 vorne(v,weit){const W=v.W,N=[];for(const u of this.A){if(u===v||u===v.blind||u===v.ohne||v.geist>0&&u.v<.6&&!u.fest&&!u.da&&!u.parkt||u.oben||(u.tz>1||v.tz>1)&&Math.abs(u.tz-v.tz)>2&&!v.P.SP.includes(u.P.SP[u.i]))continue;const d=Math.hypot(u.x-v.x,u.y-v.y);if(d<weit+W.ov+16+(u.W.g?8:0)&&(u.x-v.x)*Math.cos(v.w0)+(u.y-v.y)*Math.sin(v.w0)>-3)N.push(u)}if(!N.length)return null;
  const b=W.b+.12,q=v.qz??v.q;for(let t=0;t<weit+W.ov;t+=1.3){const p=this.pfad(v,v.s+t);if(v.s+t>v.P.S[v.P.S.length-1]+2)break;const k=t<4?v.q:q,x=p[0]+Math.sin(p[2])*k,y=p[1]-Math.cos(p[2])*k;for(const u of N)for(const r of u.T){const dx=x-r[0],dy=y-r[1],a=Math.abs(dx*r[2]+dy*r[3]),c=Math.abs(-dx*r[3]+dy*r[2]);if(a<r[4]+.3&&c<r[5]+b||a<r[4]+b&&c<r[5]+.3)return{g:t-W.ov-.4,v:Math.max(0,u.v*Math.cos(u.w0-p[2])),u}}}return null}

 fahre(dt){const L=this.licht||{},A=this.A,glatt=1-.35*(L.schnee||0)-.12*(L.nass||0),BL=A.filter(v=>v.blau&&!v.da),ab=this.w.hausab;
  for(const v of A){const W=v.W,P=v.P;if(v.drz!=null)v.dr+=(v.drz-v.dr)*Math.min(1,dt*7);
   if(v.oben)continue;if(v.fest){v.v=Math.max(0,v.v-9*dt);v.s+=v.v*dt;v.br=1;v.a=0;v.ne+=(0-v.ne)*Math.min(1,dt*4);this.stell(v);continue}
   this.bau(v);const fl=v.flink,alat=(fl?5.5:v.blau?3.6:W.g?1.5:v.t==="sport"?3.3:2.5)*glatt,bb=fl||v.hart?6:2.5,f=(v.schnell||1)*glatt*(TEMPO[v.t]||1);
   /* Tempo: Straße, Kurven voraus */
   let vt=99;const weit=v.v*v.v/(2*bb)+10;for(let i=v.i;i<P.S.length&&P.S[i]-v.s<weit;i++){const q=Math.min(V3[P.SP[i].c]*f,Math.sqrt(alat*P.R[i])),d=Math.max(0,P.S[i]-v.s);vt=Math.min(vt,Math.sqrt(q*q+2*bb*d))}
   /* nie schneller, als man auf dem bekannten Weg noch anhalten kann */if(!v.schluss)vt=Math.min(vt,Math.sqrt(2*bb*Math.max(0,P.S[P.S.length-1]-v.s-1)));if(v.dienst)vt=Math.min(vt,fl?27:24);
   let g=1e9,vl=0;const sperr=x=>{if(x<g){g=x;vl=0}};
   if(v.schluss){const e=P.S[P.S.length-1]-v.s;if(this.n[v.sp.nach].r>980){if(e<.5){v.weg3=1;continue}}else{sperr(e-W.ov+.6);if(e<W.ov+2.2&&v.v<.2)v.parkt=(v.parkt||0)+dt}}
   if(v.stopp!=null){const e=v.stopp-v.s-W.ov;sperr(e+1.5);if(e<1&&v.v<.25)v.da=1}
   if(v.halt>0){v.halt-=dt;vt=Math.min(vt,.01)}
   /* Straßensperre: davor stehen bleiben; Einsatzfahrzeuge fahren langsam durch */let hs=null;if(this.halt.size){hs=this.haltVor(v,64);if(hs!=null){if(v.dienst){if(hs<16)vt=Math.min(vt,6);hs=null}else sperr(hs+1.2)}}
   v.wo=hs!=null&&hs<5?STOPP3:null;if(v.zwang>0)v.zwang-=dt;if(v.geist>0)v.geist-=dt;if(v.ohne&&(v.ohne.weg3||Math.hypot(v.ohne.x-v.x,v.ohne.y-v.y)>W.ganz+v.ohne.W.ganz*.5+3))v.ohne=null;
   const vo=this.vorne(v,Math.min(60,v.v*v.v/5+v.v*1.3+9));if(vo){if(vo.g<g){g=vo.g;vl=vo.v}if(vo.g<4)v.wo=vo.u;else if(hs!=null&&hs<5)v.wo=STOPP3;if((v.zz||v.blau)&&v.v<.3&&vo.v<.3&&v.zz&&Math.hypot(v.x-v.zz.x,v.y-v.zz.y)<58){v.wa=(v.wa||0)+dt;if(v.wa>1.2)v.da=1}}
   for(const k of v.K){if(k.ok)continue;if(!k.kr){k.ok=1;continue}const d=k.s0-v.s-W.ov;if(d>v.v*v.v/4.4+v.v*.8+7)break;const R=[k];for(let i=v.K.indexOf(k)+1;i<v.K.length&&R.length<6;i++){const m=v.K[i];if(m.s0-R[R.length-1].s1>W.ganz+2.5)break;if(m.kr)R.push(m)}v.rot=0;if(d<-1.5||R.every((m,i)=>this.darf(v,m,i?0:d,vo,i?k:null))){for(const m of R){m.ok=1;this.beleg(m).push([v,m])}v.wk=0}else{sperr(d+1.3);if(v.v<.5)v.wk=(v.wk||0)+dt;if(v.wk>4&&!v.rot)for(const m of R){const o=m.q!=null?this.quer[m.q]:this.n[m.n],q=(o.res||(o.res=[])).find(r=>r.v===v&&r.k===m);if(q){q.bis=this.t+.4;q.w=v.wk}else o.res.push({v,k:m,w:v.wk,bis:this.t+.4})}}break}
   while(v.K.length&&v.s+W.ov-W.ganz>v.K[0].s1-1){const k=v.K.shift(),c=this.beleg(k),i=c.findIndex(q=>q[1]===k);if(i>=0)c.splice(i,1)}
   /* Steht etwas auf der Spur (Unfall, Müllwagen), fährt man über die freie Gegenspur vorbei */
   const spA=P.SP[v.i],zwei=spA.V.length>1&&!W.g,aus=zwei?spA.e.w*.5*this.links*(v.bn%2?-1:1):2*Math.max(1.38,spA.e.w*.25)*this.links;if(v.vb!=null&&(v.s>v.vb||v.schluss))v.vb=null;
   if(v.vb==null&&vo&&vo.g<(v.blau?26:13)&&vo.v<.25&&(vo.u.fest||vo.u.da||vo.u.halt>0||vo.u.parkt>1||v.blau&&vo.u.v<.2)&&!(v.zz&&Math.hypot(v.x-v.zz.x,v.y-v.zz.y)<48)&&!spA.eng&&(!spA.e.ow||zwei)&&!v.blind&&(v.dienst||!this.halt.has(spA.id))){let e=null;for(let t=0;t<46;t+=2){const p=this.pfad(v,v.s+t);for(const u of A)if(u!==v&&!u.oben&&u.v<.25)for(const r of u.T){const dx=p[0]-r[0],dy=p[1]-r[1];if(Math.abs(dx*r[2]+dy*r[3])<r[4]+.8&&Math.abs(-dx*r[3]+dy*r[2])<r[5]+W.b+.1)e=v.s+t}if(e!=null&&v.s+t>e+14)break}
    if(e!=null){e+=W.ganz-W.ov+3;let frei=!v.K.some(k=>k.kr&&k.s0<e+3&&k.s1>v.s-2);for(let t=zwei?-9:2;t<e-v.s+(zwei?5:v.blau?16:44)&&frei;t+=2.4){const p=this.pfad(v,v.s+t),x=p[0]-Math.sin(p[2])*aus,y=p[1]+Math.cos(p[2])*aus;for(const u of A)if(u!==v&&!u.oben)for(const r of u.T){const dx=x-r[0],dy=y-r[1];if(Math.abs(dx*r[2]+dy*r[3])<r[4]+1&&Math.abs(-dx*r[3]+dy*r[2])<r[5]+W.b+.15){frei=false;break}}}if(frei)v.vb=e}}
   /* zur Seite für Blaulicht; Blaulicht selbst nimmt die Mitte */
   let qz=0;if(v.vb!=null){qz=-aus;vt=Math.min(vt,v.blau?7.5:4.6)}else if(v.blau&&!v.da){qz=vo&&vo.g<45&&!vo.u.blau||v.mitte>0?-Math.max(1.38,v.sp.e.w*.25)*this.links*.95:0;if(vo&&vo.g<45&&!vo.u.blau)v.mitte=2.5;else v.mitte=(v.mitte||0)-dt}
   else if(!v.dienst||v.t==="abschlepp"||v.t==="muell"){let nah=0;for(const u of BL){const dx=u.x-v.x,dy=u.y-v.y;if(Math.hypot(dx,dy)<52&&u!==v&&(Math.abs(wdiff(u.w0,v.w0))<1||Math.abs(wdiff(u.w0,v.w0))>2.1)&&Math.abs(-dx*Math.sin(v.w0)+dy*Math.cos(v.w0))<9)nah=1}if(nah&&!v.K.some(k=>k.ok&&k.kr&&v.s+W.ov>k.s0-1)){qz=1*this.links;vt=Math.min(vt,2.4)}}
   else if(v.seite&&v.da)qz=v.seite;
   if(qz){const c=Math.cos(v.w0),s=Math.sin(v.w0),z=Math.sign(qz);while(Math.abs(qz)>.1){const x=v.x+s*(qz-v.q),y=v.y-c*(qz-v.q);if(Math.min(ab(x,y),ab(x+c*W.v*.8,y+s*W.v*.8),ab(x-c*W.h*.8,y-s*W.h*.8))>W.b+.22)break;qz-=z*.2}if(Math.abs(qz)<=.1)qz=0}
   v.qz=qz;v.q+=klemm(qz-v.q,-1,1)*Math.max(v.ged>.8&&qz?.30:0,Math.min(1,v.v*.30))*dt*1.7;
   /* Beschleunigung: wie Menschen fahren, mit Abstand zum Vordermann */
   const a0=fl?5:v.blau?3.2:W.g?1.2:v.t==="sport"?3.4:v.t==="motorrad"?3:2;let a=v.v<vt?a0*(1-Math.pow(v.v/Math.max(.1,vt),4)):-Math.min(fl||v.hart?7:4.5,(v.v-vt)*2.6+.3);if(g<90){const st=1.5+Math.max(0,v.v*(v.blau||fl?.6:1.05)+v.v*(v.v-vl)/(2*Math.sqrt(a0*2.6)));a-=a0*Math.pow(st/Math.max(.2,g),2)}if(v.blind&&v.v>5){const d=Math.hypot(v.blind.x-v.x,v.blind.y-v.y)-W.v-v.blind.W.h;if(d<7)a=-6.5}
   a=klemm(a,-8,a0);v.a+=(a-v.a)*Math.min(1,dt*(a<-3?14:6));v.v=Math.max(0,v.v+v.a*dt);if(v.v<.06&&a<.08)v.v=0;v.br=v.a<-.55||v.v<.3?1:0;v.s+=v.v*dt;const w1=v.w0;this.stell(v);
   /* Karosserie: nickt beim Bremsen, neigt sich in der Kurve */const qa=v.v*wdiff(v.w0,w1)/Math.max(.001,dt),k=Math.min(1,dt*5);v.ne+=(klemm(v.v>.1?v.a*.011:0,-.05,.035)-v.ne)*k;v.ro+=(klemm(qa*(v.t==="motorrad"?-.11:.016),-.45,.45)-v.ro)*k;
   /* Blinker */v.bk=0;for(const k of v.K){if(!k.kr||v.s>k.s1)continue;if(k.s0-v.s>34)break;if(Math.abs(k.K.th)>.6){v.bk=k.K.th>0?1:-1}break}if(v.qz&&!v.blau)v.bk=-this.links;
   if(v.v<.3&&!v.da&&!v.parkt&&!(v.halt>0))v.ged+=dt;else v.ged=0;
   /* Warten mehrere im Kreis aufeinander, fährt einer los */if(v.ged>2.5&&v.wo){let u=v.wo,n=0,mn=v.nr;while(u&&u!==v&&n++<9){mn=Math.min(mn,u.nr);u=u.v<.3&&!u.fest&&!u.da?u.wo:null}if(u===v&&mn===v.nr){if(vo&&vo.u===v.wo)v.ohne=vo.u;v.zwang=2.5}}
   /* Sicherung gegen Dauerstau: steht einer lange, ohne dass vorn ein Unfall, ein geparktes Auto oder eine rote Ampel der Grund ist, fährt er los */
   if(v.ged>(v.blau?12:v.rot?75:38)&&!(v.zwang>0)){const grund=u=>u.fest||u.da||u.parkt||u.halt>0;let u=v.wo||vo&&vo.g<4&&vo.u,n=0;while(u&&u!==v&&n++<12&&!grund(u)&&u.v<.3&&u.wo)u=u.wo;if(!u||!grund(u))v.zwang=v.geist=5}
   const r=Math.hypot(v.x-this.mx,v.y-this.my);if((!v.dienst||v.heim)&&(r>690||v.parkt>8||v.ged>45||v.schluss&&r>300||v.heim&&r>330)&&(v.unten||!this.sichtbar(v.x,v.y,W.ganz+14)))v.weg3=1}
  if(A.some(v=>v.weg3))this.weg3();
  /* Fußgänger */
  for(const p of this.P){p.s+=p.v*dt;if(p.s>p.e.L){const k=p.r>0?p.e.b:p.e.a,O=this.n[k].e.map(i=>this.e[i]).filter(e=>e!==p.e&&e.c>=2&&!e.tu);if(!O.length){p.s=0;p.r=-p.r;p.sd=-p.sd}else{const e=O[Math.floor(this.R()*O.length)];p.e=e;p.r=e.a===k?1:-1;p.s=0}}const q=this.gehweg(p);if(!q){p.s=0;p.r=-p.r;p.sd=-p.sd;continue}const k=Math.min(1,dt*2.2),x=p.x+(q[0]-p.x)*k,y=p.y+(q[1]-p.y)*k;if(ab(x,y)<.3){p.x=q[0];p.y=q[1]}else{if(Math.hypot(x-p.x,y-p.y)>.004)p.w+=wdiff(Math.atan2(y-p.y,x-p.x),p.w)*Math.min(1,dt*6);p.x=x;p.y=y}if(Math.hypot(p.x-this.mx,p.y-this.my)>290&&!this.sichtbar(p.x,p.y,8))p.tot=1}this.P=this.P.filter(p=>!p.tot)}

 /* entfernte Fahrzeuge geben ihre Kreuzungen frei */
 weg3(){for(const v of this.A)if(v.weg3)for(const k of v.K){const c=this.beleg(k),i=c.findIndex(q=>q[1]===k);if(i>=0)c.splice(i,1)}this.A=this.A.filter(v=>!v.weg3)}
 /* ---------- Einsätze: Fahrzeug dort starten, wo man es nicht sieht, und auf dem kürzesten Weg hinschicken ---------- */
 /* Spurstellen nahe einem Punkt: [{sp, s, d, x, y}], die nächste zuerst */
 spurBei(x,y,max,g,c=3){const B=[];for(const s of this.s){if(!s.durch[g]||s.zu||s.c>c||s.e.tu)continue;const l=this.geo(s,g);if(Math.hypot(l.X[0]-x,l.Y[0]-y)>max+s.L)continue;let b=null;for(let i=0;i<=l.n;i++){const d=Math.hypot(l.X[i]-x,l.Y[i]-y);if(d<max&&(!b||d<b.d))b={sp:s,s:i*l.ds,d,x:l.X[i],y:l.Y[i]}}if(b)B.push(b)}return B.sort((a,b)=>a.d-b.d)}
 schicke(t,Z,o={}){const W=wagen(t),g=W.g,S=this.s;Z=Z.filter(z=>this.geo(z.sp,g)&&z.sp.durch[g]&&!z.sp.zu);if(!Z.length)return null;const D=new Float32Array(S.length).fill(1e9),M=new Float32Array(S.length),F=new Int32Array(S.length).fill(-1),zu=new Map(),H=[],rein=(d,i)=>{let k=H.length;H.push([d,i]);while(k){const p=(k-1)>>1;if(H[p][0]<=H[k][0])break;[H[p],H[k]]=[H[k],H[p]];k=p}},raus=()=>{const r=H[0],l=H.pop();if(H.length){H[0]=l;let k=0;for(;;){let a=2*k+1;if(a>=H.length)break;if(a+1<H.length&&H[a+1][0]<H[a][0])a++;if(H[k][0]<=H[a][0])break;[H[a],H[k]]=[H[k],H[a]];k=a}}return r};
  for(const z of Z){const i=z.sp.id,d=z.s/V3[z.sp.c];if(d<D[i]){D[i]=d;M[i]=z.s;F[i]=-1;zu.set(i,z);rein(d,i)}}
  while(H.length){const[d,i]=raus();if(d>D[i]+.01)continue;for(const A of S[i].z[g]){if(A.zu||!A.durch[g])continue;const c=d+A.L/V3[A.c]*(A.c===4?3:1)+.6;if(c<D[A.id]&&M[i]+A.L<900){D[A.id]=c;M[A.id]=M[i]+A.L;F[A.id]=i;rein(c,A.id)}}}
  let b=null;const wo=o.fern||150;for(const s of S){if(D[s.id]>1e8)continue;const l=this.geo(s,g),bis=Math.min(l.L-Math.min(14,l.L*.5),l.L-this.nahbei(s,0,g)-1);for(let u=this.nahbei(s,1,g);u<=bis;u+=14){const m=M[s.id]-u;if(m<(o.min||60))break;const w=Math.abs(m-wo)+this.R()*30;if(b&&w>=b.w)continue;const p=aufLinie(l,u);if(!(s.e.tu&&Math.min((s.r>0?s.e.pa:s.e.pb)?u:99,(s.r>0?s.e.pb:s.e.pa)?s.L-u:99)>34)&&this.sichtbar(p[0],p[1],g?26:16))continue;if(this.A.some(v=>Math.hypot(v.x-p[0],v.y-p[1])<(g||v.W.g?24:14)))continue;b={w,s,u}}}
  if(!b)return null;const weg=[];let i=b.s.id;while(F[i]>=0){i=F[i];weg.push(S[i])}const W0=weg.slice(),z=zu.get(i),v=this.fz(t,b.s,b.u,Object.assign({weg,dienst:1,zz:o.durch?null:z,vor:o.vor||0,lack:LK},o.v||{}));v.v=V3[b.s.c]*.9;v.zl=z;v.weg0=W0;return v}
 /* wieder normal weiterfahren */
 fort(v,blau){if(!v)return;Object.assign(v,{zz:null,stopp:null,da:0,seite:0,wa:0,warn:0,fest:0,blind:null,hart:0,drz:0,folge:null,flink:0,eilig:0,weg:null,schnell:blau?1.8:1,blau:blau?1:0,dienst:blau?1:0,heim:blau?1:0,innen:0});if(!blau&&v.t!=="muell"&&v.t!=="pflug"&&v.t!=="abschlepp")v.bl=0;if(blau)v.bl=1}
 /* Strecke, bis der Weg von u an einem Punkt vorbeikommt, sonst null */
 wegZu(u,x,y){const P=u.P;for(let i=u.i;i<P.S.length;i++)if(Math.hypot(P.X[i]-x,P.Y[i]-y)<1.6)return P.S[i]-u.s;return null}

 /* ---------- Ampelmasten und geparkte Autos ---------- */
 moebel(){const n=new Netz(20000),W=this.w,H=W.H,R=rng(77),frei=(x,y,w,l,b)=>{const c=Math.cos(w),s=Math.sin(w);for(const a of[-l,-l/2,0,l/2,l])for(const q of[-b,0,b]){const u=x+c*a-s*q,v=y+s*a+c*q;if(W.hausab(u,v)<.25||W.bahn(u,v)>1||W.baum(u,v))return false}return true};
  for(const a of this.amp){n.s(a.x,a.y,a.z-.4,a.z+3.5,.08,.07,5,[70,74,82]);const k=new Netz(72);k.k(-.14,.14,-.17,.17,2.65,3.65,[34,38,44]);k.k(-.17,-.13,-.23,.23,2.6,3.7,[60,64,72]);setze3(n,k,a.x,a.y,a.z,a.w,1.15,LK)}
  const T=["klein","kombi","limo","suv","kombi","klein","van","pickup"],M={},da=[],neu=(x,y,w)=>{let t=T[Math.floor(R()*(W.dicht<.1?8:7))];const m=M[t]||(M[t]=modell(t)),q=wagen(t),z0=H(x-Math.cos(w)*1.5,y-Math.sin(w)*1.5),z1=H(x+Math.cos(w)*1.5,y+Math.sin(w)*1.5);setze3(n,m,x,y,(z0+z1)/2+.03,w,q.s,this.lackVon(t),(z1-z0)/3);da.push([x,y])};this.geparkt=da;
  /* am Straßenrand */
  const max=W.leicht?14:W.dicht>.1?90:55,p=W.dicht>.2?.40:W.dicht>.1?.30:.10,E=this.e.filter(e=>!e.tu&&e.c===3&&e.L>26&&Math.min(this.n[e.a].r,this.n[e.b].r)<270).sort((a,b)=>Math.min(this.n[a.a].r,this.n[a.b].r)-Math.min(this.n[b.a].r,this.n[b.b].r));
  for(const e of E){if(da.length>max*.6)break;if(e.sp[0]&&e.sp[0].eng||e.sp[1]&&e.sp[1].eng)continue;for(const r of[1,-1])for(let s=11;s<e.L-11;s+=6.8){if(R()>p)continue;const o=(e.ow?1.2:Math.max(1.38,e.w*.25)+1.15)+1.45,q=this.auf(e,s,r,Math.max(o,e.w/2+1.1)*this.links);if(frei(q[0],q[1],q[2],2.9,1.05)&&W.beimHaus(q[0],q[1]))neu(q[0],q[1],q[2])}}
  /* neben den Häusern */
  for(const f of W.fuss){if(da.length>max)break;if(Math.hypot(f.a,f.b)>300||f.P.length!==4||R()>.34)continue;const i=Math.floor(R()*4),A=f.P[i],B=f.P[(i+1)%4],l=Math.hypot(B[0]-A[0],B[1]-A[1]);if(l<5)continue;const w=Math.atan2(B[1]-A[1],B[0]-A[0]);for(const s of[1,-1]){const t=.3+R()*.4,x=A[0]+(B[0]-A[0])*t+Math.sin(w)*1.75*s,y=A[1]+(B[1]-A[1])*t-Math.cos(w)*1.75*s,k=W.klasse(x,y);if(k===10||k===40||k===20||!frei(x,y,w,2.7,1.05)||da.some(d=>Math.hypot(d[0]-x,d[1]-y)<6)||!this.geh.some(e=>{const m=e.P[e.P.length>>1];return Math.hypot(m[0]-x,m[1]-y)<40}))continue;neu(x,y,w+(R()<.5?3.141593:0));break}}
  return n}

 teil(x,y,z,vx,vy,vz,d,g,g2,c,a,k=1,s=0){if(this.T.length<420)this.T.push({x,y,z,vx,vy,vz,t:0,d,g,g2,c,a,k,s})}
}
/* ---------- Ereignisse, Flieger und was gerade zu zeichnen ist ----------
   Nichts taucht im Bild auf: Unfälle passieren mit Autos, die schon unterwegs sind, Einsatzfahrzeuge und Flieger kommen von außerhalb. */
const EREIGNISSE={feuerwerk:"Feuerwerk",unfall:"Unfall",karambol:"Massenkarambolage",lkw:"Lkw umgekippt",autobrand:"Auto brennt",verfolgung:"Verfolgungsjagd",feuer:"Feuer",grossbrand:"Großbrand",baum:"Baum fällt um",rutsch:"Auto rutscht",pumpen:"Keller auspumpen",baustelle:"Baustelle",schulbus:"Schulbus",fussball:"Fußball",schneemann:"Schneemann",h_rettung:"Rettungshubschrauber",h_kampf:"Kampfhubschrauber",jet:"Kampfjets",pflug:"Schneepflug",streu:"Streuwagen",muell:"Müllabfuhr",strom:"Stromausfall",flugzeug:"Flugzeug",ballon:"Heißluftballon",segler:"Segelflieger",zug:"Zug"};
Object.assign(Leben3.prototype,{
 ereignis(art){const f=this["e_"+art];if(!f)return null;const e=f.call(this);if(!e)return null;e.art=art;e.t=0;this.E.push(e);this.meld={t:this.t,n:EREIGNISSE[art],e};return e},
 /* Leute neben der Straße, nie im Haus */
 leute(x,y,n){const a=[];for(let i=0;i<n;i++){let u=x,v=y,ok=0;for(let k=0;k<16;k++){u=x+(this.R()-.5)*(5+k*.4);v=y+(this.R()-.5)*(5+k*.4);if(this.w.hausab(u,v)>.5&&!this.A.some(q=>q.T&&q.T.some(r=>Math.abs((u-r[0])*r[2]+(v-r[1])*r[3])<r[4]+.4&&Math.abs(-(u-r[0])*r[3]+(v-r[1])*r[2])<r[5]+.4))){ok=1;break}}if(ok)a.push({x:u,y:v,w:this.R()*6,lack:BUNT[Math.floor(this.R()*BUNT.length)],ph:this.R()*6,steht:1})}return a},
 ziele(sp,s){const Z=[{sp,s,x:0,y:0}],g=sp.e.sp[sp.r>0?1:0];if(g&&!g.zu)Z.push({sp:g,s:Math.max(1,g.L-s)});for(const z of Z){const p=aufLinie(z.sp.V[0],z.s);z.x=p[0];z.y=p[1]}return Z},

 /* ---------- Unfall: ein Auto bleibt stehen, das nächste passt nicht auf ---------- */
 /* zwei Autos hintereinander, bei denen es gleich krachen kann: das vordere bremst, das hintere fährt auf */
 paar(){const mx=this.mx,my=this.my,pkw=v=>!v.dienst&&!v.parkt&&!v.fest&&!v.W.g&&!/motorrad|traktor/.test(v.t)&&v.stopp==null&&v.vb==null&&!v.tz;let b=null;for(const v of this.A){if(!pkw(v)||v.v<2)continue;for(const w of[v.v*v.v/9+4,v.v*v.v/7+12,v.v*v.v/7+24]){const S=v.s+v.W.ov+w;if(S>v.P.S[v.P.S.length-1]-3)break;const p=this.pfad(v,S),sp=v.P.SP[p[3]],d=Math.hypot(p[0]-mx,p[1]-my);if(d>200||!this.platz(sp)||v.K.some(k=>k.kr&&S+5>k.s0&&S-v.W.ganz-6<k.s1))continue;let h=null;for(const u of this.A){if(u===v)continue;const m=this.wegZu(u,p[0],p[1]);if(m!=null&&m>w&&(!h||m<h.m))h={u,m}}if(!h||!pkw(h.u)||h.u.v<2.5||h.m>w+v.W.ganz+34)continue;const g=d*.5+h.m*.5+(sp.durch[1]?0:50);if(!b||g<b.g)b={g,v,S,sp,u:v.P.U[p[3]],h:h.u};break}}return b},
 platz(sp){return sp.durch[0]&&sp.c<=3&&!sp.eng&&!sp.e.tu&&!sp.e.ra&&!sp.e.rb&&sp.L>=20},
 e_unfall(){let b=this.paar(),A,B=null,Z;if(b){A=b.v;B=b.h;Object.assign(A,{dienst:1,stopp:b.S,hart:1});Object.assign(B,{dienst:1,blind:A,schnell:1.1})}
  else{/* sonst kommen zwei gemeinsam von außerhalb, eins dicht hinter dem anderen */const Q=this.spurBei(this.mx,this.my,300,0).filter(q=>this.platz(q.sp)&&q.sp.L>32&&q.s>12&&q.s<q.sp.L-10).sort((x,y)=>x.d-y.d+(x.sp.durch[1]?0:60)-(y.sp.durch[1]?0:60)).slice(0,8);for(const q of Q){const v=this.schicke(this.R()<.5?"limo":"kombi",[{sp:q.sp,s:q.s}],{fern:120,min:78,v:{lack:FA3[5],eilig:1}});if(!v)continue;const sp=v.P.SP[0],u=v.P.U[0],w=v.weg0;this.vorruecken(v,15);if(this.sichtbar(v.x,v.y,6)){v.weg3=1;this.weg3();continue}A=v;B=this.fz(this.R()<.5?"suv":"limo",sp,u,{weg:w.slice(),dienst:1,blind:A,eilig:1,lack:FA3[3]});B.v=A.v;b={sp:q.sp,u:q.s};break}if(!A)return null}
  Z=this.ziele(b.sp,b.u);const E={x:A.x,y:A.y,ph:0,V:[],menschen:[],A,B};
  for(const z of Z)this.sperre.add(z.sp.id);const frei=()=>{for(const z of Z)this.sperre.delete(z.sp.id)},ruf=(t,o)=>{const v=this.schicke(t,Z,o);if(v)E.V.push(v);else E.offen=(E.offen||[]).concat([[t,o,0]]);return v};
  E.schritt=dt=>{let{A,B}=E;if(E.ph===0){E.x=A.x;E.y=A.y;if(A.v<.3&&A.stopp!=null&&A.stopp-A.s-A.W.ov<2){A.warn=1;if(E.st==null)E.st=E.t}
    /* solange noch nichts passiert ist: jedes passende Paar im Verkehr nehmen */
    if((E.vs=(E.vs||0)+dt)>.7&&E.st==null&&A.eilig){E.vs=0;const p=this.paar();if(p&&p.g<70&&p.v!==A){this.fort(A);this.fort(B);frei();E.A=A=p.v;E.B=B=p.h;Object.assign(A,{dienst:1,stopp:p.S,hart:1});Object.assign(B,{dienst:1,blind:A,schnell:1.1});b=p;Z=this.ziele(p.sp,p.u);for(const z of Z)this.sperre.add(z.sp.id);return true}}
    {const c=Math.cos(B.w0),s=Math.sin(B.w0),x=B.x+c*B.W.v,y=B.y+s*B.W.v,r=A.T[0],hit=Math.abs((x-r[0])*r[2]+(y-r[1])*r[3])<r[4]+.15&&Math.abs(-(x-r[0])*r[3]+(y-r[1])*r[2])<r[5]+B.W.b;if(hit||A.v<.3&&B.v<.4&&Math.hypot(A.x-B.x,A.y-B.y)<A.W.h+B.W.v+1.2){E.ph=1;E.t1=E.t;const z=this.w.H(x,y)+1;A.fest=B.fest=1;A.v=Math.min(4,B.v*.6);B.v*=.25;A.drz=-.07*this.links;B.drz=-.20*this.links;A.warn=B.warn=1;A.stopp=null;for(let i=0;i<26;i++)this.teil(x,y,z,(this.R()-.5)*9,(this.R()-.5)*9,2+this.R()*5,.9,.16,.1,[.75,.78,.82],1,1,9);for(let i=0;i<7;i++)this.teil(x,y,z,(this.R()-.5)*2,(this.R()-.5)*2,1.2,1.6,.8,2.4,[.72,.70,.66],.4)}}
    if(E.ph===0&&(A.weg3||B.weg3||E.t>40||E.st!=null&&E.t>E.st+9)){/* hat nicht geklappt: weiterfahren und es mit einem anderen Paar versuchen */this.fort(A);this.fort(B);frei();const p=this.paar();if(p&&(E.nr=(E.nr||0)+1)<6){E.A=p.v;E.B=p.h;E.st=null;E.t=2;Object.assign(p.v,{dienst:1,stopp:p.S,hart:1});Object.assign(p.h,{dienst:1,blind:p.v,schnell:1.1});b=p;Z=this.ziele(p.sp,p.u);for(const z of Z)this.sperre.add(z.sp.id);return true}E.A=A;E.B=B;return E.t<=40&&!A.weg3&&!B.weg3?(E.st=null,true):false}return true}
   /* wer noch keinen Startplatz außerhalb des Bildes hatte, versucht es gleich wieder */
   if(E.offen&&(E.ov=(E.ov||0)+dt)>1.5){E.ov=0;const L=E.offen;E.offen=null;for(const o of L){const v=this.schicke(o[0],Z,o[1]);if(v){E.V.push(v);if(o[0]==="rettung")E.re=v}else if(o[2]<12)(E.offen||(E.offen=[])).push([o[0],o[1],o[2]+1])}}
   const t=E.t-E.t1;E.x=(A.x+B.x)/2;E.y=(A.y+B.y)/2;if(E.ph<5&&!B.oben&&this.R()<dt*7)this.teil(B.x+Math.cos(B.w)*B.W.v*.8,B.y+Math.sin(B.w)*B.W.v*.8,this.w.H(B.x,B.y)+1.4,this.wx+(this.R()-.5)*.5,this.wy+(this.R()-.5)*.5,1.5,3.4,.5,2.6,[.42,.44,.48],.42);
   const seit=k=>[E.x+Math.sin(A.w0)*k*this.links,E.y-Math.cos(A.w0)*k*this.links];
   if(E.ph===1&&t>1.6){E.ph=2;E.menschen=this.leute(...seit(4),2);ruf("polizei",{vor:12,fern:130,v:{blau:1,bl:1,schnell:1.9}})}else if(E.ph===2&&t>4){E.ph=3;E.re=ruf("rettung",{vor:17,fern:170,v:{blau:1,bl:1,schnell:1.9}})}else if(E.ph===3&&t>8){E.ph=4;ruf("polizei",{vor:24,fern:240,v:{blau:1,bl:1,schnell:1.9}})}
   if(E.re&&E.re.da&&!E.rt){E.rt=t;E.menschen=E.menschen.concat(this.leute(...seit(3.4),2).map(m=>(m.lack=[230,60,40],m)))}if(E.re&&E.rt&&t>E.rt+9&&!E.rf){E.rf=1;this.fort(E.re,1);E.menschen=E.menschen.slice(0,2)}
   if(E.ph===4&&t>13&&(E.ab=this.schicke("abschlepp",Z,{vor:9,fern:170,v:{bl:1,schnell:1.4,eilig:1}})||(t>34?(E.gel=t,null):null),E.ab||E.gel))E.ph=5;
   if(E.ab&&!E.gel&&(E.ab.da&&t>18||t>62)){E.gel=t;if(E.ab.da){B.oben=E.ab;B.ot=0;B.o0=[B.x,B.y,B.w]}}
   if(B.oben&&B.ot<1)B.ot=Math.min(1,B.ot+dt/3.6);
   if(E.gel&&t>E.gel+5&&!E.fr){E.fr=1;this.fort(A);if(!B.oben)this.fort(B);else{E.ab.last=B;B.weg3=1}for(const v of E.V)if(v!==E.re||!E.rf)this.fort(v);if(E.ab)this.fort(E.ab);E.menschen=[];frei();return false}
   return true};return E},

 /* ---------- Verfolgungsjagd: beide Streifen fahren genau denselben Weg ---------- */
 e_verfolgung(){const Z=this.spurBei(this.mx,this.my,120,0).filter(q=>!q.sp.eng).slice(0,14);if(!Z.length)return null;let A=null,start,u0,vor=0;for(let k=0;k<7&&!A;k++){vor=k<5?48:28;const v=this.schicke(this.R()<.75?"sport":"limo",Z.slice(k%4),{fern:200+k*30,min:vor+50,durch:1,v:{lack:[222,30,34],flink:1,schnell:2,innen:1,log:[]}});if(!v)continue;start=v.P.SP[0];u0=v.P.U[0];v.log.unshift(...v.P.SP.filter((s,i,a)=>s!==a[i-1]).filter(s=>!v.log.includes(s)));this.vorruecken(v,vor);if(this.sichtbar(v.x,v.y,8)){v.weg3=1;this.weg3();continue}A=v}if(!A)return null;const E={x:A.x,y:A.y,V:[],A,menschen:[]};
  /* Vorsprung: der Raser ist schon ein Stück voraus, dahinter kommen die Streifen */
  for(const[i,m]of[[0,vor/2],[1,0]]){const v=this.fz("polizei",start,u0,{folge:A,li:0,dienst:1,flink:1,schnell:2.08,blau:1,bl:1,lack:LK});v.v=12;if(m)this.vorruecken(v,m);E.V[i]=v}A.v=13;
  E.schritt=dt=>{const t=E.t;E.x=A.x;E.y=A.y;if(!E.he&&t>.5){let x=A.x-160,y=A.y-120;for(let i=0;i<24;i++){const w=i*.9,d=190+i*9;x=A.x+Math.cos(w)*d;y=A.y+Math.sin(w)*d;if(!this.sichtbar(x,y,30,9e9))break}E.he=this.flieger("h_polizei",{x,y,z:Math.max(this.w.H(x,y)+60,this.strecke(x,y,Math.atan2(A.y-y,A.x-x),260,30)+18),v:26,folgt:A})}
   if(A.weg3){for(const v of E.V)this.fort(v);if(E.he)E.he.folgt=null;return false}
   if(!E.st&&(t>32&&Math.hypot(A.x-this.w0x,A.y-this.w0y)<170||t>52)&&(t>66||!A.K.some(k=>k.ok&&k.kr))){E.st=t;A.fest=1}
   if(E.st&&!E.ar&&(E.V.some(v=>Math.hypot(v.x-A.x,v.y-A.y)<22)||t>E.st+9)&&A.v<.1){E.ar=t;E.menschen=this.leute(A.x+Math.sin(A.w0)*2.8,A.y-Math.cos(A.w0)*2.8,3)}
   if(E.ar&&t>E.ar+9){A.log=null;A.flink=0;this.fort(A);for(const v of E.V){v.folge=null;v.flink=0;this.fort(v)}if(E.he)E.he.folgt=null;E.menschen=[];return false}return true};return E},
 vorruecken(v,m){for(let k=0;k<m;k+=.5){this.bau(v);v.s+=.5;this.stell(v)}},

 /* ---------- Feuer ---------- */
 e_feuer(){let b=null;const Z0=this.spurBei(this.mx,this.my,190,1),Z1=Z0.length?Z0:this.spurBei(this.mx,this.my,190,0);if(!Z1.length)return null;for(const h of this.w.D.H){if(!h[10]||![0,1,3,4,6,10].includes(h[0])||h[4]>0)continue;const x=h[5]/10,y=h[6]/10,d=Math.hypot(x-this.mx,y-this.my);if(d<14||d>150)continue;let n=null;for(const q of Z1){const l=this.geo(q.sp,Z0.length?1:0);if(Math.hypot(l.X[0]-x,l.Y[0]-y)>q.sp.L+34)continue;for(let i=0;i<=l.n;i++){const e=Math.hypot(l.X[i]-x,l.Y[i]-y);if(e<32&&(!n||e<n.d))n={sp:q.sp,s:i*l.ds,d:e,x:l.X[i],y:l.Y[i]}}}if(!n)continue;const g=this.R()*70+d*.4+n.d;if(!b||g<b.g)b={g,h,x,y,n}}
  if(!b)return null;const h=b.h,z=this.w.H(b.x,b.y)+h[3]/10+(h[1]?2.2:.5),Z=this.ziele(b.n.sp,b.n.s),E={x:b.x,y:b.y,Z,V:[],kr:0,menschen:this.leute(b.n.x+(b.x-b.n.x)*.2,b.n.y+(b.y-b.n.y)*.2,4)},r=Math.min(6,h[9]/20),q=()=>(this.R()-.5)*r*1.6,plan=[[1.5,"feuer",{vor:-1,fern:120}],[3,"feuer",{vor:10,fern:190}],[5,"polizei",{vor:22,fern:170}]];for(const s of Z)this.sperre.add(s.sp.id);
  E.schritt=dt=>{const t=E.t;if(!E.lo)E.kr=Math.min(1,E.kr+dt*.22);let n=E.kr*dt*46;while(this.R()<n){n--;const x=b.x+q(),y=b.y+q();this.teil(x,y,z-1+this.R(),this.wx*.3,this.wy*.3,2.6+this.R()*2,.7+this.R()*.4,1.1+E.kr,.15,[1,.45+this.R()*.3,.10],.85,0)}if(this.R()<dt*(E.lo?10:13)*(E.lo?Math.max(0,1-(t-E.lo)/9):1)){const g=E.lo?.80:.24+this.R()*.10;this.teil(b.x+q(),b.y+q(),z+1.5,this.wx+(this.R()-.5)*1.5,this.wy+(this.R()-.5)*1.5,2.6+this.R()*1.9,7.5,1.3,8+this.R()*4,[g,g,g*1.06],E.lo?.42:.36)}
   while(plan.length&&t>plan[0][0]){const p=plan.shift();let v=null;const o={vor:p[2].vor,fern:p[2].fern,v:{blau:1,bl:1,schnell:1.8,fw:p[1]==="feuer"?1:0}};if(p[1]!=="feuer"||Z0.length)v=this.schicke(p[1],Z,o);if(!v&&p[1]==="feuer"){o.v.lack=[206,34,30];v=this.schicke("van",Z,o)}if(v)E.V.push(v);else if((p[3]=(p[3]||0)+1)<4){p[0]=t+2.5;plan.unshift(p)}}
   let da=0;for(const v of E.V)if(v.fw&&v.da){da=1;if(E.lo&&t>E.lo+3)continue;const x0=v.x,y0=v.y,z0=this.w.H(x0,y0)+4.2,d=Math.hypot(b.x-x0,b.y-y0),T=.9+d*.016;let m=dt*42;while(this.R()<m){m--;const tx=b.x+q()*.7,ty=b.y+q()*.7;this.teil(x0,y0,z0,(tx-x0)/T,(ty-y0)/T,(z-z0+4.9*T*T)/T,T,.22,.75,[.80,.90,1],.62,1,9.8)}}
   if(da&&!E.dt)E.dt=t;if(E.dt&&!E.lo&&!E.halten&&t>E.dt+8)E.lo=t;if(!E.lo&&t>62)E.lo=t;if(E.lo)E.kr=Math.max(0,E.kr-dt*.4);if(E.lo&&t>E.lo+9){for(const v of E.V)this.fort(v);for(const s of Z)this.sperre.delete(s.sp.id);E.menschen=[];return false}return true};return E},

 /* ---------- Müllabfuhr und Schneepflug kommen aus der Umgebung und arbeiten sich durch ---------- */
 runde(t,o,tun){const Z=this.spurBei(this.mx,this.my,260,1);if(!Z.length)return null;const k=Z.filter(q=>q.sp.c===3);const v=this.schicke(t,(k.length?k:Z).slice(0,10),{fern:110,min:40,durch:1,v:Object.assign({bl:1,innen:1},o)});if(!v)return null;const E={x:v.x,y:v.y,V:[v],menschen:[]};E.schritt=dt=>{E.x=v.x;E.y=v.y;return tun(E,v,dt)};return E},
 e_muell(){return this.runde("muell",{sk:16},(E,v,dt)=>{if(v.halt>0)return true;v.sk-=v.v*dt;if(v.sk<0&&this.w.beimHaus(v.x,v.y)&&!v.K.some(k=>k.ok&&k.kr)){v.halt=3.4;v.sk=30}if(E.t>95||v.weg3){v.bl=0;v.dienst=0;v.innen=0;return false}return true})},
 e_pflug(){return this.runde("pflug",{},(E,v,dt)=>{const f=v.W.v-.3,c=Math.cos(v.w),s=Math.sin(v.w);if(this.b){this.b.raeume(v.x+c*f,v.y+s*f,2.3);this.b.raeume(v.x+c*(f-2),v.y+s*(f-2),2.3)}if((this.licht||{}).schnee>.2&&v.v>1&&this.R()<dt*26){const r=-this.links;this.teil(v.x+c*5+s*1.6*-r,v.y+s*5-c*1.6*-r,this.w.H(v.x,v.y)+.6,c*v.v*.5-s*4.2*r,s*v.v*.5+c*4.2*r,2.6,.8,.5,1.7,[.95,.97,1],.6,1,7)}if(E.t>140||v.weg3){v.bl=0;v.dienst=0;v.innen=0;return false}return true})},
 e_strom(){const E={x:this.mx,y:this.my};this.blitz=1;E.schritt=()=>{const t=E.t;this.strom=t<.5?(this.R()<.5?.2:.9):t<7?0:t<8.2?(this.R()<.4?0:1):1;return t<8.6||(this.strom=1,false)};return E},

 /* ---------- Zug: jeder Wagen steht mit beiden Drehgestellen auf dem Gleis ---------- */
 kette(){if(this.gk!==undefined)return this.gk;let b=null;const G=this.gl.map(q=>q.slice());for(let i=0;i<G.length;i++){if(!G[i])continue;let c=G[i];G[i]=null;let w=1;while(w){w=0;for(let j=0;j<G.length;j++){const g=G[j];if(!g)continue;const e=c[c.length-1],a=c[0],n=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])<2.5;if(n(e,g[0]))c=c.concat(g.slice(1));else if(n(e,g[g.length-1]))c=c.concat(g.slice(0,-1).reverse());else if(n(a,g[g.length-1]))c=g.concat(c.slice(1));else if(n(a,g[0]))c=g.slice().reverse().concat(c.slice(1));else continue;G[j]=null;w=1}}let l=0,mn=1e9;const C=[0];for(let k=1;k<c.length;k++){l+=Math.hypot(c[k][0]-c[k-1][0],c[k][1]-c[k-1][1]);C.push(l);mn=Math.min(mn,Math.hypot(c[k][0],c[k][1]))}if(l>260&&mn<420&&(!b||mn<b.mn))b={P:c,C,L:l,mn,c:7,w:3,id:-1}}return this.gk=b},
 e_zug(){const K=this.kette();if(!K)return null;const E={x:0,y:0,s:0,r:this.R()<.5?1:-1};/* nicht minutenlang warten: höchstens 420 m vor der nächsten Stelle losfahren, aber außerhalb des Bildes */let n=0,d=1e9;for(let s=0;s<K.L;s+=10){const p=this.auf(K,s,E.r,0),q=Math.hypot(p[0]-this.mx,p[1]-this.my);if(q<d){d=q;n=s}}for(let s=n-150;s>0;s-=20){const p=this.auf(K,s,E.r,0),q=this.auf(K,Math.max(0,s-90),E.r,0);if(!this.sichtbar(p[0],p[1],30,9e9)&&!this.sichtbar(q[0],q[1],30,9e9)){E.s=s;break}}const s0=E.s;E.wagen=[0,25.4,50.8,76.2];E.zug=1;E.schritt=dt=>{E.s+=24*dt;const p=this.auf(K,E.s,E.r,0);E.x=p[0];E.y=p[1];if(E.s>K.L+90)return false;if(E.s>n+160){const h=this.auf(K,E.s-90,E.r,0);if(!this.sichtbar(p[0],p[1],40,9e9)&&!this.sichtbar(h[0],h[1],40,9e9))return false}return E.s-s0<4000};return E},

 /* ---------- Flieger: immer über den Dächern, in Kurven geneigt ---------- */
 flieger(t,o){const f=Object.assign({t,nr:this.nr++,x:0,y:0,z:90,w:0,v:30,rot:this.R()*6,sm:1.25,nei:0,ro:0},o);this.L.push(f);return f},
 /* quer durch den Blick: d m hinter der Mitte, h m über der Kamera */
 vorn(d,h,v,l){const a=1.5708-this.az,c=Math.cos(a),s=Math.sin(a),r=this.R()<.5?1:-1;return{x:this.mx+c*d-s*l*r,y:this.my+s*d+c*l*r,w:Math.atan2(-c*r,s*r)+(this.R()-.5)*.3,z:this.kz+h,v,weit:l*1.3+d}},
 e_h_rettung(){let p=null;const ok=k=>[0,20,30,120,140,160,80].includes(k),nah=this.R()*6;for(let i=0;i<260&&!p;i++){const w=nah+i*.41,d=20+i*.62,x=this.mx+Math.cos(w)*d,y=this.my+Math.sin(w)*d;if(this.w.hausab(x,y)>11&&[[0,0],[8,0],[-8,0],[0,8],[0,-8],[5,5],[-5,-5]].every(q=>ok(this.w.klasse(x+q[0],y+q[1]))&&!this.w.bahn(x+q[0],y+q[1])&&!this.w.baum(x+q[0]*.6,y+q[1]*.6)))p=[x,y]}
  let a=0,am=1e9;for(let i=0;i<26;i++){const w=this.R()*6.283,q=p||[this.mx,this.my],x=q[0]-Math.cos(w)*520,y=q[1]-Math.sin(w)*520;if(this.sichtbar(x,y,40,9e9))continue;const m=this.strecke(q[0]-Math.cos(w)*230,q[1]-Math.sin(w)*230,w,215,8);if(m<am){am=m;a=w}}const f=this.flieger("h_rettung",{hand:1});if(!p){f.x=this.mx-Math.cos(a)*520;f.y=this.my-Math.sin(a)*520;f.w=a;f.v=40;f.hand=0;f.z=Math.max(this.hz+60,this.w.dach(this.mx,this.my)+30);f.boden=1;f.weit=900;return{x:this.mx,y:this.my,f,schritt:()=>!f.weg}}
  const zb=this.w.H(p[0],p[1]);f.x=p[0]-Math.cos(a)*520;f.y=p[1]-Math.sin(a)*520;f.w=a;f.v=44;f.z=Math.max(zb+100,this.hoch(f)+20);const E={x:p[0],y:p[1],f,menschen:[]};
  E.schritt=dt=>{const d=Math.hypot(p[0]-f.x,p[1]-f.y);if(!E.ld&&E.t>120)E.ld=E.t-9;if(!E.ld){f.v=Math.min(44,3+d*.40);const w=Math.atan2(p[1]-f.y,p[0]-f.x);if(d>1.2){f.w+=wdiff(w,f.w)*Math.min(1,dt*2);f.x+=Math.cos(w)*Math.min(d,f.v*dt);f.y+=Math.sin(w)*Math.min(d,f.v*dt)}let zz=zb+(d>24?26+d*.15:d<1.4?0:d*1.1);if(d>13)zz=Math.max(zz,this.hoch(f)+9);if(d>60)zz=Math.max(zz,Math.min(am+12,zb+30+d*.8));f.z+=klemm(zz-f.z,(d<1.4?-1.6:-13)*dt,14*dt);f.nei+=(klemm((f.v-14)*-.004+(d<120?.10:0),-.14,.12)*(d>4?1:0)-f.nei)*Math.min(1,dt*2);if(d<1.4&&f.z<zb+.5){E.ld=E.t;f.v=0;E.menschen=this.leute(p[0]+6,p[1]+5,3).map(m=>(m.lack=[230,60,40],m))}if(f.z<zb+9&&this.R()<dt*22){const q=this.R()*6.28;this.teil(f.x+Math.cos(q)*4,f.y+Math.sin(q)*4,zb+.4,Math.cos(q)*8,Math.sin(q)*8,.5,1.3,1,3.2,(this.licht||{}).schnee>.3?[.95,.97,1]:[.70,.68,.60],.28)}}
   else if(E.t>E.ld+9){E.menschen=[];f.z+=Math.min(9,(E.t-E.ld-9)*4)*dt;if(f.z>zb+24&&f.z>this.hoch(f)+6){f.v=Math.min(46,f.v+12*dt);f.x+=Math.cos(f.w)*f.v*dt;f.y+=Math.sin(f.w)*f.v*dt;f.nei+=(-.12-f.nei)*Math.min(1,dt)}else f.v=0;if(Math.hypot(f.x-p[0],f.y-p[1])>380&&!this.sichtbar(f.x,f.y,40,9e9)||Math.hypot(f.x,f.y)>1600){f.weg=1;return false}}return true};return E},
 /* höchstes Dach entlang einer Geraden */
 strecke(x,y,w,l,b=22){let m=-1e9;const c=Math.cos(w),s=Math.sin(w);for(let t=0;t<=l;t+=9)for(const q of[-b,0,b])m=Math.max(m,this.w.dach(x+c*t-s*q,y+s*t+c*q));return m},
 /* höchstes Dach auf den nächsten Metern des Flugwegs */
 hoch(f){let m=-1e9;for(const t of[0,1.2,2.4,3.8,5.2]){const x=f.x+Math.cos(f.w)*f.v*t,y=f.y+Math.sin(f.w)*f.v*t;m=Math.max(m,this.w.dach(x,y),this.w.H(x,y))}return m},
 e_h_kampf(){const q=this.vorn(30+this.R()*60,-38,48,560),c=Math.cos(q.w),s=Math.sin(q.w);q.z=Math.max(q.z,this.strecke(q.x,q.y,q.w,1200,34)+17);const F=[[0,0,0],[-24,17,5],[-30,-19,2]].map(o=>this.flieger("h_kampf",Object.assign({},q,{x:q.x+c*o[0]-s*o[1],y:q.y+s*o[0]+c*o[1],z:q.z+o[2],nei:-.13,boden:1,z0:q.z+o[2]})));return{x:this.mx,y:this.my,schritt:()=>F.some(f=>!f.weg)}},
 e_jet(){const q=this.vorn(120,34,165,1500),c=Math.cos(q.w),s=Math.sin(q.w);q.z=Math.max(q.z,this.w.dachMax+45);const F=[[0,0,0],[-26,22,3]].map(o=>this.flieger("jet",Object.assign({},q,{x:q.x+c*o[0]-s*o[1],y:q.y+s*o[0]+c*o[1],z:q.z+o[2],spurN:1,sm:1.6})));return{x:this.mx,y:this.my,schritt:()=>F.some(f=>!f.weg)}},
 e_flugzeug(){const q=this.vorn(4200,330,210,3600);q.z=Math.max(q.z,this.w.dachMax+200);const f=this.flieger("airliner",Object.assign(q,{sm:4.6,spurN:1}));f.weit=9000;return{schritt:()=>!f.weg}},
 e_klein_f(){const q=this.vorn(230,26,34,620);q.z=Math.max(q.z,this.w.dachMax+25);const f=this.flieger("klein_f",Object.assign(q,{sm:1.6}));return{schritt:()=>!f.weg}},
 /* Ballon: wird auf einer Wiese aufgeblasen und steigt; ohne Wiese kommt er von der Seite */
 e_ballon(){const a=1.5708-this.az,w=Math.atan2(this.wy||0,this.wx||1);let p=null;for(let i=0;i<160&&!p;i++){const b=a+(this.R()-.5)*.42,d=120+this.R()*280,x=this.mx+Math.cos(b)*d,y=this.my+Math.sin(b)*d;if(this.w.hausab(x,y)>16&&[[0,0],[9,0],[-9,0],[0,9],[0,-9]].every(q=>[0,20,30,120,160].includes(this.w.klasse(x+q[0],y+q[1]))&&!this.w.baum(x+q[0],y+q[1])&&!this.w.bahn(x+q[0],y+q[1])))p=[x,y]}
  const oben=Math.max(this.kz+10,this.w.dachMax+12);if(p){const z=this.w.H(p[0],p[1]);const f=this.flieger("ballon",{x:p[0],y:p[1],z,w,v:0,hand:1,sm:.2});return{schritt:()=>{const dt=this.dt,t=(f.t3=(f.t3||0)+dt);f.sm=.2+1.3*(1-Math.pow(1-Math.min(1,t/7),2));if(t>8){f.vz=Math.min(4,(f.vz||0)+dt*.7);f.z+=f.vz*dt*klemm((oben+8-f.z)/20,0,1);f.v=Math.min(4.2,Math.max(0,(f.z-z-this.w.dachMax*0-18)*.12));f.x+=Math.cos(w)*f.v*dt;f.y+=Math.sin(w)*f.v*dt}if(t>60&&!this.sichtbar(f.x,f.y,30,9e9)||t>400)f.weg=1;return!f.weg}}}
  const q=this.vorn(320,6,7,300);q.z=oben;const f=this.flieger("ballon",Object.assign(q,{sm:1.5,weit:700}));return{schritt:()=>!f.weg}},
 e_segler(){const a=1.5708-this.az+(this.R()-.5)*.4,q=this.vorn(380,40,24,560);q.z=Math.max(q.z,this.w.dachMax+30);const f=this.flieger("segler",Object.assign(q,{sm:1.7,kreis:[this.mx+Math.cos(a)*400,this.my+Math.sin(a)*400,85],weit:900}));return{schritt:()=>!f.weg}}
});

/* Sicherung: kommt ein Ereignis nicht zum Ende (z. B. im Stau), fahren nach 5 Minuten alle einfach weiter */
Leben3.prototype.loese=function(e){for(const v of[e.A,e.B,...(e.V||[])])if(v){this.fort(v);v.log=null}if(e.he)e.he.folgt=null;for(const v of e.X||[])this.fort(v);this.freigabe(e);if(e.A)e.A.ro=e.A.hz=e.A.kipp=0;e.menschen=[];e.dinge=[];e.aus=1;if(!this.E.some(q=>q!==e&&!q.aus&&GROSSE.includes(q.art)))this.sperre.clear()};
/* ---------- ein Schritt: dt Sekunden, L Licht und Wetter, k Kamera ---------- */
Leben3.prototype.schritt=function(dt,L,k){this.licht=L;this.dt=dt;this.t+=dt;this.mx=k?k.x:0;this.my=k?k.y:0;this.az=k?k.az:0;this.w0x=0;this.w0y=0;this.hz=this.w.H(this.mx,this.my);this.kz=this.b&&this.b.c?this.b.c[2]:this.hz+85;
 if(k&&k.d){const s=Math.sin(k.az),c=Math.cos(k.az),r=Math.cos(k.ne)*k.d;this.kam={x:k.x-s*r,y:k.y-c*r,s,c,tan:Math.max(k.cx,k.W-k.cx)/k.F*1.05}}else this.kam=null;
 const wi=Math.max(.4,(L.wind||4)*.22);this.wx=Math.cos(this.windw||.4)*wi*1.5;this.wy=Math.sin(this.windw||.4)*wi*1.5;this.blitz=Math.max(0,(this.blitz||0)-dt*2.2);if((this.fz2=(this.fz2||0)+dt)>.5){this.fz2=0;this.fuelle()}this.fahre(dt);this.fwSchritt(dt,L);for(const e of this.E){e.t+=dt;if(!e.schritt(dt))e.aus=1;else if(e.t>300&&(e.A||e.V&&e.V.length))this.loese(e)}this.E=this.E.filter(e=>!e.aus);
 for(const f of this.L){f.t2=(f.t2||0)+dt;f.rot+=dt*27;const w0=f.w;if(f.folgt){const d=Math.hypot(f.folgt.x-f.x,f.folgt.y-f.y);f.w+=klemm(wdiff(Math.atan2(f.folgt.y-f.y,f.folgt.x-f.x),f.w),-1.3*dt,1.3*dt)*(d>16?1:.2);const v=Math.min(38,Math.max(0,d-24)*.9);f.v+=(v-f.v)*Math.min(1,dt*1.5);f.x+=Math.cos(f.w)*f.v*dt;f.y+=Math.sin(f.w)*f.v*dt;let z=Math.max(this.w.H(f.x,f.y)+46,this.hoch(f)+16);for(let i=0;i<16;i++)z=Math.max(z,this.w.dach(f.x+Math.cos(i*.785)*(i<8?55:105),f.y+Math.sin(i*.785)*(i<8?55:105))+14);f.z+=klemm((z-f.z)*.8,-7,16)*dt;f.nei+=(-.010*f.v-f.nei)*Math.min(1,dt*2)}
  else if(f.kreis){const dx=f.x-f.kreis[0],dy=f.y-f.kreis[1],d=Math.hypot(dx,dy),R=f.kreis[2],runde=f.t2>30&&(f.wi=(f.wi||0)+f.v*dt/R)>9.4;const z=runde?w0:Math.atan2(dy,dx)+1.5708+klemm((d-R)/70,-1.2,1.45);f.w+=klemm(wdiff(z,f.w),-.42*dt,.42*dt);f.x+=Math.cos(f.w)*f.v*dt;f.y+=Math.sin(f.w)*f.v*dt;f.z+=dt*.35}
  else if(!f.hand){f.x+=Math.cos(f.w)*f.v*dt;f.y+=Math.sin(f.w)*f.v*dt;if(f.boden){const z=Math.max(f.z0??f.z,this.hoch(f)+15);f.z+=klemm(z-f.z,-6*dt,17*dt)}}
  if(!f.hand){const q=wdiff(f.w,w0)/Math.max(.001,dt);f.ro+=(klemm(-q*(f.t==="segler"?1.4:.55),-.7,.7)-f.ro)*Math.min(1,dt*2.5)}
  if(f.t==="h_polizei"&&!f.folgt)f.v=Math.min(42,f.v+8*dt);if(!f.hand&&!f.folgt&&f.t2>4&&Math.hypot(f.x-this.mx,f.y-this.my)>(f.weit||900)&&!this.sichtbar(f.x,f.y,30,9e9))f.weg=1;if(Math.hypot(f.x,f.y)>14000)f.weg=1}this.L=this.L.filter(f=>!f.weg);
 for(const p of this.T){p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vz-=p.s*dt;p.z+=p.vz*dt}this.T=this.T.filter(p=>p.t<p.d);
 /* Rauch aus Kaminen */
 if((L.kalt??1)&&this.w.rauch.length&&this.R()<dt*3.2){const r=this.w.rauch[Math.floor(this.R()*Math.min(this.w.rauch.length,14))];if(r)this.teil(r[0],r[1],r[2]+.3,this.wx*.7,this.wy*.7,.9+r[3]*.3,4.5,.35*r[3]+.1,1.5*r[3]+.6,[.86,.88,.92],.22)}
 if(this.zufall&&(this.naechst-=dt)<0){const W=this.passend(L),B=this.E.some(e=>GROSSE.includes(e.art));let S=0;for(const w of W){if(B&&GROSSE.includes(w[0])||this.letzt===w[0]||this.E.some(e=>e.art===w[0]))w[1]=0;S+=w[1]}let a=this.R()*S;for(const w of W){a-=w[1];if(a<=0){this.letzt=w[0];this.ereignis(w[0]);break}}this.naechst=this.pz[0]+this.R()*this.pz[1]}};

/* ---------- was gerade zu zeichnen ist ---------- */
Leben3.prototype.bilder=function(L,k){const M=[],B=[],U=[],H=this.w.H,n=L.nacht||0,li=Math.max(n>.25?1:0,L.neb?1:0,(L.nass||0)>.5?.8:0,(L.dunkel||0)>.4?1:0),T=this.t,add=(m,x,y,z,w,ne,ro,s,la,bl,sc,inn)=>M.push([m,mat3d(x,y,z,w,ne,ro,s),(la||LK).map(v=>v/255),bl||0,sc||0,inn||0]),sch=(x,y,z,l,w,b,nk,a)=>B.push(x,y,z+.07,l,w,b,nk,2,.02,.03,.07,a),leucht=(x,y,z,r,c,a)=>U.push(x,y,z,r,0,0,0,0,c[0],c[1],c[2],a);
 const lage=(x,y,w,l)=>{const c=Math.cos(w),s=Math.sin(w),a=H(x-c*l,y-s*l),b=H(x+c*l,y+s*l);return[(a+b)/2+.04,Math.atan2(b-a,2*l),(b-a)/(2*l)]};
 for(const v of this.A){if(v.unten||!this.sichtbar(v.x,v.y,26))continue;const W=v.W,S=W.s;if(v.oben){/* wird gerade auf den Abschleppwagen gehoben */const u=v.oben,t=v.ot,e=t*t*(3-2*t),c=Math.cos(u.w),s=Math.sin(u.w),x1=u.x-c*1.3*u.W.s,y1=u.y-s*1.3*u.W.s,z0=H(v.o0[0],v.o0[1]),z1=H(x1,y1)+1.12*u.W.s,q=klemm((t-.25)/.5,0,1);add(v.t,v.o0[0]+(x1-v.o0[0])*q,v.o0[1]+(y1-v.o0[1])*q,z0+(z1-z0)*e+Math.sin(t*3.1416)*2.4,v.o0[2]+wdiff(u.w,v.o0[2])*e,0,0,S,v.lack,0,0,0);continue}
  const c=Math.cos(v.w),s=Math.sin(v.w),[z9,g9,nk9]=lage(v.x,v.y,v.w,W.rad*.5),tn=v.tz>0?(v.th-v.tv)/W.ganz:0,z=z9-v.tz+(v.hz||0),g=g9+Math.atan(tn),nk=nk9+tn,m=(W.v-W.h)/2,l=(W.v+W.h)/2;sch(v.x+c*m,v.y+s*m,z,l*1.08,v.w,W.b*1.12,nk,.42*(1-.55*n));add(v.t==="sattel"?"zugm":v.t,v.x,v.y,z,v.w,g+v.ne,v.ro,S,v.lack,v.bl,li,n*.10);
  let hx=v.x-c*W.h,hy=v.y-s*W.h,hw=v.w;if(v.t==="sattel"){const a=Math.cos(v.aw),b=Math.sin(v.aw),r=AUFL.rad*S/2,[z2,g2,nk2]=lage(v.kx-a*r,v.ky-b*r,v.aw,r),mm=(AUFL.v-AUFL.h)/2*S;sch(v.kx+a*mm,v.ky+b*mm,z2,(AUFL.v+AUFL.h)/2*S*1.04,v.aw,W.b*1.1,nk2,.42*(1-.55*n));add("auflieger",v.kx,v.ky,z2+nk2*r,v.aw,g2,v.ro*.5,S,LK,0,li,0);hx=v.kx-a*AUFL.h*S;hy=v.ky-b*AUFL.h*S;hw=v.aw}
  if(v.last){const u=v.last;add(u.t,v.x-c*1.3*S,v.y-s*1.3*S,z+1.12*S,v.w,g,0,u.W.s,u.lack,0,0,0)}
  const vx=v.x+c*W.v,vy=v.y+s*W.v,hc=Math.cos(hw),hs=Math.sin(hw),zv=H(vx,vy),zh=H(hx,hy),b=W.b;
  if(li&&n>.2&&!(v.parkt>1)){B.push(vx+c*8.2,vy+s*8.2,z+.10+nk*(W.v+8.2),8.2,v.w,4.2,nk,3,1,.92,.72,.50*n);for(const q of[-1,1])leucht(vx-s*q*b*.72,vy+c*q*b*.72,zv+.85,.75,[1,.93,.75],.55*n);leucht(hx,hy,zh+.95,v.br?1.7:.95,[1,.12,.08],(v.br?.75:.40)*n)}else if(v.br&&!(v.parkt>1))for(const q of[-1,1])leucht(hx-hs*q*b*.72,hy+hc*q*b*.72,zh+.95,.55,[1,.14,.10],.8);
  const blink=(T*1.45+v.nr*.13)%1<.5;if(v.bk&&blink&&!v.warn)for(const[x,y,a,d,z0]of[[vx,vy,c,s,zv],[hx,hy,hc,hs,zh]])leucht(x-d*v.bk*b*.95,y+a*v.bk*b*.95,z0+.85,.62,[1,.55,.06],.95);
  if(v.warn&&blink)for(const q of[-1,1])for(const[x,y,a,d,z0]of[[vx,vy,c,s,zv],[hx,hy,hc,hs,zh]])leucht(x-d*q*b*.95,y+a*q*b*.95,z0+.9,1.0,[1,.55,.08],.9);
  if(v.bl){const am=!/^(polizei|rettung|feuer|van)$/.test(v.t),f=am?Math.sin(T*9.4+v.nr)>.1:(T*2.4+v.nr*.37)%1<.5,hh=W.g?3.2*S:1.8*S,q=((T*2.4+v.nr*.37)%1<.25?1:-1)*.55;if(am){if(f)leucht(v.x+c*W.v*.6,v.y+s*W.v*.6,z+hh,2.6+2*n,[1,.55,.08],.34+.36*n)}else{leucht(v.x-s*q,v.y+c*q,z+hh,3.0+3.4*n,f?[.12,.34,1]:[.2,.45,1],(f?.62:.16)*(.75+.5*n));if(f)leucht(v.x,v.y,z+1,8+4*n,[.10,.26,1],.10+.20*n)}}
  if(v.t==="taxi"&&n>.2)leucht(v.x,v.y,z+2.1,.9,[1,.8,.3],.5)}
 for(const a of this.amp)if(this.sichtbar(a.x,a.y,8,700)){const f=this.phase(this.n[a.n].amp,a.w),h=[[3.62,[1,.12,.08],f===0],[3.32,[1,.72,.10],f===1],[3.02,[.16,1,.42],f===2]];for(const[z,q,an]of h)if(an)leucht(a.x-Math.cos(a.w)*.24,a.y-Math.sin(a.w)*.24,a.z+z,.55+.5*n,q,.95)}
 const nassS=(L.nass||0)>.25||(L.schneit||0)>.2,mm=(p)=>{if(!this.sichtbar(p.x,p.y,4,700))return;const z=H(p.x,p.y),hu=p.ju>0&&p.ju>(p.et||0)?Math.abs(Math.sin(T*8+p.ph))*.35:p.steht?0:Math.abs(Math.sin(T*7+p.ph))*.06;add(nassS?"schirm":"mensch",p.x,p.y,z+hu,p.steht?p.w+Math.sin(T*.6+p.ph)*.5:p.w,0,0,p.gr||1.35,p.lack);sch(p.x,p.y,z,.42,0,.42,0,.30*(1-.5*n))};for(const p of this.P)if(p.x!=null)mm(p);for(const e of this.E){for(const p of e.menschen||[]){p.et=e.t;mm(p)}
  for(const d of e.dinge||[]){let x=d.x,y=d.y,w=d.w;if(d.sp===1){x+=Math.sin(d.w)*d.q*this.links;y-=Math.cos(d.w)*d.q*this.links}else if(d.sp===2){const o=d.q*this.links;x+=Math.sin(d.w0)*o;y-=Math.cos(d.w0)*o}if(!this.sichtbar(x,y,12))continue;const z=H(x,y);add(d.m,x,y,z+(d.z||0)+.03,w,d.ne||0,0,d.s||1,d.lack,d.sp===1?1:0,0,0);if(!d.baum)sch(x,y,z,d.m==="schranke"?.4:.5*(d.s||1),w,d.m==="schranke"?1.5:.5*(d.s||1),0,.28*(1-.5*n));else if(d.ne<-1)sch(x+Math.cos(w)*5,y+Math.sin(w)*5,z,5.6,w,1.7,0,.26*(1-.5*n));if(d.sp===1&&(T*1.6+x*.1)%1<.5)for(const k of[-1,1])leucht(x-Math.sin(w)*k*1.15,y+Math.cos(w)*k*1.15,z+1.35,.7+1.2*n,[1,.60,.10],.85)}}
 for(const e of this.E)if(e.zug){const K=this.kette();for(const d of e.wagen){const s=e.s-d;if(s<9||s>K.L-9)continue;const a=this.auf(K,s-8.6,e.r,0),b=this.auf(K,s+8.6,e.r,0),x=(a[0]+b[0])/2,y=(a[1]+b[1])/2,w=Math.atan2(b[1]-a[1],b[0]-a[0]),za=H(a[0],a[1]),zb=H(b[0],b[1]),z=(za+zb)/2+.25;add("zug",x,y,z,w+(d>70?3.14159:0),Math.atan2(zb-za,17.2)*(d>70?-1:1),0,1.04,LK,0,d?0:li,n);sch(x,y,z-.2,12.6,w,1.8,0,.4)}}
 for(const f of this.L){const s=f.sm,h=f.t.startsWith("h_"),b=H(f.x,f.y);add(f.t,f.x,f.y,f.z,f.w,f.nei||0,f.ro||0,s,LK,1,Math.max(li,.4),n*.3);if(h){const c=Math.cos(f.w),q=Math.sin(f.w);M.push(["rotor",mat3d(f.x-c*.2*s,f.y-q*.2*s,f.z+3.6*s,f.rot,0,0,s),[.2,.2,.22],0,0,0]);M.push(["rotor",mat3d(f.x-c*.2*s,f.y-q*.2*s,f.z+3.58*s,f.rot+.39,0,0,s*.99),[.3,.3,.33],0,0,0]);const d=f.z-b;if(d<160)sch(f.x+(L.sonne[0]/Math.max(.35,L.sonne[2]))*-d*.5*(1-n),f.y+(L.sonne[1]/Math.max(.35,L.sonne[2]))*-d*.5*(1-n),b,5.4*s,f.w,2.4*s,0,.30*(1-.6*n));if((T*1.3+f.nr*.3)%1<.12)leucht(f.x-c*8*s,f.y-q*8*s,f.z+3.4*s,2.2,[1,.15,.1],.9);if(n>.3||f.t==="h_polizei"&&n>.15){leucht(f.x+c*3*s,f.y+q*3*s,f.z+1.2*s,2,[1,.96,.85],.8*n);if(f.folgt)B.push(f.folgt.x,f.folgt.y,H(f.folgt.x,f.folgt.y)+.3,9,0,9,0,3,1,.98,.9,.7*n)}}
  else if((T*.9+f.nr*.4)%1<.10)leucht(f.x,f.y,f.z+3*s,(f.t==="airliner"?16:3)*(1+n),[1,1,1],.9);if(f.t==="ballon"&&((T*.23)%1<.22||f.sm<1.45))leucht(f.x,f.y,f.z+2.6*s,3+6*n,[1,.62,.2],.55+.4*n);if(f.spurN){const c=Math.cos(f.w),q=Math.sin(f.w),N=f.t==="jet"?16:30,d=f.t==="jet"?9:62;for(let i=1;i<N;i++){const a=(1-i/N)*(f.t==="jet"?.34:.55);U.push(f.x-c*(i*d+6*s),f.y-q*(i*d+6*s),f.z+1.7*s,(f.t==="jet"?1.6:15)*(1+i*.10),0,0,0,1,.96*(1-n*.6),.97*(1-n*.6),1*(1-n*.45),a*(1-n*.5))}}}
 for(const p of this.T){const f=p.t/p.d,g=p.g+(p.g2-p.g)*Math.sqrt(f),a=p.a*Math.min(1,p.t*8)*(1-f)*(1-f*.4),q=p.k?1-.62*n:1;U.push(p.x,p.y,p.z,g,0,0,0,p.k?1:0,p.c[0]*q,p.c[1]*q,p.c[2]*Math.min(1,q+.06),a)}
 this.fwBilder(U,L);
 if(n>.15&&this.strom>.5){for(const l of this.w.lampen)if(l[5])leucht(l[5][0],l[5][1],l[5][2],1.5,[1,.80,.50],.62*n)}if((T%2.2)<1.1)for(const r of this.w.rot)leucht(r[0],r[1],r[2],4,[1,.12,.08],.35+.5*n);
 /* leichte Fassung: höchstens 20 Teile, die nächsten zur Bildmitte */
 if(this.w.leicht&&M.length>20){const d=q=>Math.hypot(q[1][12]-this.mx,q[1][13]-this.my);M.sort((a,b)=>d(a)-d(b)).length=20}
 return{modelle:M,boden:B,luft:U}};
/* ---------- Große Einsätze und Ereignisse passend zu Wetter und Uhrzeit ----------
   Straßensperre: this.halt merkt je Spur, ab welcher Stelle niemand mehr weiterfährt. Wer schon auf dem Weg ist, steht davor im Stau,
   alle anderen biegen vorher ab (Umleitung in wahl()). Einsatzfahrzeuge dürfen durch, der Balken geht für sie zur Seite. */
const STOPP3 = { fest: 1, v: 0, nr: 0, x: 0, y: 0 }, GROSSE = ["unfall", "verfolgung", "feuer", "karambol", "lkw", "autobrand", "grossbrand", "baum"];
Object.assign(MODELLE, {
  schranke: (n) => { for (const s of [-1, 1]) { n.k(-0.35, 0.35, s * 1.1 - 0.06, s * 1.1 + 0.06, 0, 0.1, DU); n.k(-0.05, 0.05, s * 1.1 - 0.05, s * 1.1 + 0.05, 0.1, 1.15, [220, 220, 220]); n.k(-0.1, 0.1, s * 1.1 - 0.1, s * 1.1 + 0.1, 1.15, 1.38, AL, 26); } for (let i = 0; i < 7; i++) n.k(-0.04, 0.04, -1.4 + i * 0.4, -1 + i * 0.4, 0.72, 1.02, i % 2 ? [245, 245, 245] : [214, 40, 36]); },
  kegel: (n) => { n.k(-0.24, 0.24, -0.24, 0.24, 0, 0.06, [40, 42, 48]); n.s(0, 0, 0.06, 0.4, 0.18, 0.1, 6, [240, 96, 30]); n.s(0, 0, 0.4, 0.55, 0.1, 0.07, 6, [248, 248, 248]); n.s(0, 0, 0.55, 0.78, 0.07, 0.02, 6, [240, 96, 30]); },
  kiste: (n) => { n.k(-0.5, 0.5, -0.5, 0.5, 0, 0.9, LK, 20); n.k(-0.51, 0.51, -0.08, 0.08, 0.01, 0.91, [232, 214, 170]); },
  ball: (n) => n.o(0, 0, 0.18, 0.18, 0.18, 0.18, 6, 5, [250, 250, 250]),
  kugel: (n) => n.o(0, 0, 0, 1, 1, 1, 9, 6, [244, 248, 255]),
  smann: (n) => { n.k(0.18, 0.62, -0.04, 0.04, 1.56, 1.64, [240, 120, 30]); for (const s of [-1, 1]) { n.k(0.2, 0.27, s * 0.11 - 0.035, s * 0.11 + 0.035, 1.7, 1.78, [26, 28, 32]); n.k(-0.04, 0.04, s * 0.75 - 0.38, s * 0.75 + 0.38, 1.12, 1.18, [96, 70, 48]); } n.s(0, 0, 1.86, 1.92, 0.36, 0.36, 8, [30, 32, 38]); n.s(0, 0, 1.92, 2.3, 0.23, 0.23, 8, [30, 32, 38]); n.o(0, 0, 2.3, 0.23, 0.23, 0.02, 8, 3, [40, 42, 50]); },
  b_tanne: (n) => { n.s(0, 0, -0.3, 2, 0.24, 0.2, 5, [84, 64, 50]); for (const [z, r, h] of [[1, 2.5, 4.2], [3.6, 2, 4], [6.4, 1.4, 3.8]]) n.s(0, 0, z, z + h, r, 0.001, 8, [58, 104, 72]); },
  b_kahl: (n) => { n.s(0, 0, -0.3, 5, 0.42, 0.24, 6, [96, 80, 68]); n.s(0, 0, 5, 8.6, 0.24, 0.03, 4, [96, 80, 68]); for (let i = 0; i < 16; i++) { const w = i * 2.4, z = 2.4 + i * 0.34, l = 3.6 - i * 0.13, c = Math.cos(w), s = Math.sin(w), e = [c * l * 0.75, s * l * 0.75, z + l * 0.7]; n.d([-s * 0.2, c * 0.2, z], [s * 0.2, -c * 0.2, z], e, [104, 88, 76]); n.d([s * 0.2, -c * 0.2, z], [-s * 0.2, c * 0.2, z], e, [104, 88, 76]); n.d([0, 0, z + 0.2], [0, 0, z - 0.2], e, [92, 78, 66]); n.d([0, 0, z - 0.2], [0, 0, z + 0.2], e, [92, 78, 66]); } },
  b_laub: (n) => { n.s(0, 0, -0.3, 3, 0.26, 0.18, 5, [96, 78, 62]); n.o(-0.9, 0.3, 4.2, 1.9, 1.8, 1.8, 7, 4, [84, 132, 66]); n.o(1, -0.3, 4.4, 1.8, 1.9, 1.7, 7, 4, [92, 140, 70]); n.o(0.1, 0.2, 6.1, 2, 2, 1.9, 7, 4, [98, 148, 76]); },
  b_palme: (n) => { n.s(0, 0, -0.3, 8, 0.26, 0.17, 6, [134, 110, 84]); for (let i = 0; i < 9; i++) { const w = i / 9 * 6.2832, c = Math.cos(w), s = Math.sin(w), a = [0, 0, 8], b = [c * 1.7 - s * 0.42, s * 1.7 + c * 0.42, 8.6], d = [c * 1.7 + s * 0.42, s * 1.7 - c * 0.42, 8.6], e = [c * 3.3, s * 3.3, 7.3]; n.v(a, d, e, b, [96, 148, 78]); n.v(b, e, d, a, [82, 130, 68]); } }
});
Object.assign(Leben3.prototype, {
  /* ---------- Straßensperre ---------- */
  /* wie weit bis zur nächsten gesperrten Stelle auf dem eigenen Weg (ab Stoßstange), sonst null */
  haltVor(v, weit) { const P = v.P; for (let i = v.i + 1; i < P.S.length; i++) { const d = P.S[i] - v.s - v.W.ov; if (d > weit) return null; const h = this.halt.get(P.SP[i].id); if (h != null && P.U[i] >= h && (P.SP[i - 1] !== P.SP[i] || P.U[i - 1] < h) && d > -1.2) return d; } return null; },
  /* beide Richtungen rund um die Stelle Z sperren; d = Abstand davor. Balken kommen nur dorthin, wo gerade kein Auto steht */
  sperren(E, Z, d = 17) {
    if (E.zu) return; E.zu = []; E.dinge = E.dinge || []; this.haltT = this.t + 9;
    for (const z of Z) {
      let u = z.s - d; if (u < 5) u = Math.min(5, z.s * 0.5); this.halt.set(z.sp.id, u); E.zu.push(z.sp.id); const p = aufLinie(this.geo(z.sp, 0) || z.sp.V[0], u + 1.6);
      E.dinge.push({ m: "schranke", x: p[0], y: p[1], w: p[2], q: 2.6, zq: 0, sp: 1, s: 1.05 }); for (const k of [-1, 1]) E.dinge.push({ m: "kegel", x: p[0] - Math.cos(p[2]) * 2.2 + Math.sin(p[2]) * k * 1.1, y: p[1] - Math.sin(p[2]) * 2.2 - Math.cos(p[2]) * k * 1.1, w: 0, x0: p[0], y0: p[1], w0: p[2], k, q: 2.6, zq: 0, sp: 2, s: 1.1 });
    }
  },
  freigabe(E) { if (E.zu0) for (const i of E.zu0) this.halt.delete(i); E.zu0 = null; if (E.zu) for (const i of E.zu) this.halt.delete(i); E.zu = null; if (E.dinge) E.dinge = E.dinge.filter((d) => !d.sp); },
  /* Balken zur Seite, wenn ein Einsatzfahrzeug durch muss */
  schranken(E, dt) { for (const d of E.dinge || []) { if (!d.sp) continue; let auf = 0; for (const v of this.A) if (v.dienst && v.v > 0.4 && Math.hypot(v.x - d.x, v.y - d.y) < 22) auf = 1; d.zq = auf ? 2.7 : 0; d.q += klemm(d.zq - d.q, -3.4 * dt, 3.4 * dt); } },
  /* ---------- Leute, die gehen ---------- */
  laufen(M, dt) { for (const m of M) { if (!m.z) { m.steht = 1; continue; } const dx = m.z[0] - m.x, dy = m.z[1] - m.y, d = Math.hypot(dx, dy); if (d < 0.25) { m.z = null; m.steht = 1; if (m.dann) { const f = m.dann; m.dann = null; f(m); } continue; } m.steht = 0; m.w += wdiff(Math.atan2(dy, dx), m.w) * Math.min(1, dt * 9); const k = Math.min(d, (m.v || 1.6) * dt); m.x += dx / d * k; m.y += dy / d * k; } },
  /* woher jemand kommt: aus dem nächsten Haus mit freiem Weg, sonst von dort, wo man nicht hinsieht */
  herkunft(x, y, weit = 60) {
    const ab = this.w.hausab, w0 = this.R() * 6.28; let b = null;
    for (let i = 0; i < 26; i++) { const w = w0 + i * 0.2417, c = Math.cos(w), s = Math.sin(w); for (let d = 1.5; d < weit; d += 1) { const h = ab(x + c * d, y + s * d); if (h < 0.35) { if (d > 4 && (!b || d < b.d)) b = { d, x: x + c * (d - 0.4), y: y + s * (d - 0.4) }; break; } } }
    if (b) return [b.x, b.y]; for (let d = 12; d < 130; d += 9) for (let i = 0; i < 12; i++) { const u = x + Math.cos(w0 + i * 0.52) * d, v = y + Math.sin(w0 + i * 0.52) * d; if (!this.sichtbar(u, v, 3) && ab(u, v) > 0.5) return [u, v]; } return [x, y];
  },
  mann(x, y, o) { return Object.assign({ x, y, w: this.R() * 6.28, ph: this.R() * 6, lack: BUNT[Math.floor(this.R() * BUNT.length)], steht: 1 }, o); },
  /* Wasserstrahl vom Fahrzeug v zum Ziel */
  strahl3(v, x, y, z, dt, r = 1) { const z0 = this.w.H(v.x, v.y) + (v.W.g ? 4.2 : 2.6), d = Math.hypot(x - v.x, y - v.y), T = 0.7 + d * 0.016; let m = dt * 40; while (this.R() < m) { m--; const tx = x + (this.R() - 0.5) * r, ty = y + (this.R() - 0.5) * r; this.teil(v.x, v.y, z0, (tx - v.x) / T, (ty - v.y) / T, (z - z0 + 4.9 * T * T) / T, T, 0.2, 0.7, [0.8, 0.9, 1], 0.62, 1, 9.8); } },
  flammen(x, y, z, r, k, dt) { let n = k * dt * 40; while (this.R() < n) { n--; this.teil(x + (this.R() - 0.5) * r, y + (this.R() - 0.5) * r, z + this.R() * 0.5, this.wx * 0.3, this.wy * 0.3, 2.2 + this.R() * 1.8, 0.6 + this.R() * 0.4, 0.55 + k * r * 0.22, 0.12, [1, 0.45 + this.R() * 0.3, 0.1], 0.85, 0); } },
  qualm(x, y, z, r, k, dt, hell) { if (this.R() < dt * 11 * k) { const g = hell ? 0.8 : 0.2 + this.R() * 0.1; this.teil(x + (this.R() - 0.5) * r, y + (this.R() - 0.5) * r, z + 0.8, this.wx + (this.R() - 0.5) * 1.2, this.wy + (this.R() - 0.5) * 1.2, 2.2 + this.R() * 1.6, 6, 0.5 + r * 0.25, 2.6 + r * 1.3, [g, g, g * 1.06], 0.38); } },
  /* Einsatzfahrzeug rufen; geht es gerade nicht, wird es alle 2 s wieder versucht. Ohne breite Straße kommt die Feuerwehr mit dem kleinen Wagen */
  rufe(E, t, Z, vor, fern, wer) { E.V = E.V || []; (E.offen3 = E.offen3 || []).push({ t, Z, vor, fern, wer, n: 0, w: 0 }); },
  rufen(E, dt) { const L = E.offen3; if (!L) return; for (const r of L) { if ((r.w -= dt) > 0) continue; r.w = 2; r.n++; const bl = r.t !== "abschlepp", o = { vor: r.vor, fern: r.fern, v: { blau: bl ? 1 : 0, bl: 1, schnell: bl ? 1.85 : 1.4, eilig: 1, fw: r.t === "feuer" ? 1 : 0 } }; let v = this.schicke(r.t, r.Z, o); if (!v && r.t === "feuer" && r.n > 1) { o.v.lack = [206, 34, 30]; v = this.schicke("van", r.Z, o); } if (v) { E.V.push(v); if (r.wer) E[r.wer] = v; r.fertig = 1; } else if (r.n > 26) r.fertig = 1; } E.offen3 = L.filter((r) => !r.fertig); },
  /* Straßenstelle für einen großen Einsatz: lang genug, dass davor und danach Platz für die Sperre ist; am liebsten in der Nähe */
  stelle(g, max = 230, platz = 24) { const Z = this.spurBei(this.mx, this.my, max, g).filter((q) => this.platz(q.sp) && q.sp.L > platz * 2 + 6).map((q) => { const s = klemm(q.s, platz, q.sp.L - platz), p = aufLinie(this.geo(q.sp, g), s); return { sp: q.sp, s, x: p[0], y: p[1], d: Math.hypot(p[0] - this.mx, p[1] - this.my) }; }).filter((q) => q.d < max + 40).sort((a, b) => a.d - b.d); return Z.slice(0, 10); },
  schluss3(E) { this.freigabe(E); for (const v of E.V || []) this.fort(v); for (const v of E.X || []) this.fort(v); for (const i of E.sp || []) this.sperre.delete(i); E.menschen = []; E.dinge = []; return false; },

  art3() { const T = ["kombi", "klein", "limo", "suv", "van"]; return T[Math.floor(this.R() * T.length)]; },
  /* ---------- Massenkarambolage: vier Autos fahren hintereinander her, das erste bremst scharf, die anderen fahren der Reihe nach auf ---------- */
  e_karambol() {
    let L = [], z = null; const mehr = this.w.leicht ? 2 : 3;
    for (const q of this.stelle(0, 230, 34)) {
      const A = this.schicke(this.art3(), [q], { fern: 125, min: 100, v: { lack: FA3[Math.floor(this.R() * FA3.length)], eilig: 1, hart: 1, schnell: 1.25 } }); if (!A) continue; const sp = A.P.SP[0], u = A.P.U[0], w = A.weg0; L = [A]; let geht = 1;
      for (let k = 0; k < mehr && geht; k++) { for (const v of L) this.vorruecken(v, 12.5); if (L.some((v) => this.sichtbar(v.x, v.y, 5)) || A.stopp != null && A.stopp - A.s < 34) { geht = 0; break; } const v = this.fz(this.art3(), sp, u, { weg: w.slice(), dienst: 1, eilig: 1, hart: 1, schnell: 1.25, lack: FA3[Math.floor(this.R() * FA3.length)] }); v.v = A.v; L.push(v); }
      if (L.length > 2) { z = q; break; } for (const v of L) v.weg3 = 1; this.weg3(); L = [];
    }
    if (!z) return null; const A = L[0], Z = this.ziele(z.sp, z.s), li = this.links, E = { x: A.x, y: A.y, V: [], X: L, menschen: [], dinge: [], n: 1, sp: Z.map((q) => q.sp.id) }; for (const i of E.sp) this.sperre.add(i);
    const krach = (v, u) => { const c = Math.cos(v.w0), s = Math.sin(v.w0), x = v.x + c * v.W.v, y = v.y + s * v.W.v, z = this.w.H(x, y) + 1; v.fest = 1; v.v *= 0.3; v.warn = 1; v.stopp = null; v.blind = null; v.drz = (0.12 + this.R() * 0.3) * (this.R() < 0.5 ? -1 : 1); if (!u.fest) { u.fest = 1; u.stopp = null; u.warn = 1; } u.v = Math.min(2.4, u.v + 1.8); u.drz = (u.drz || 0) + (this.R() - 0.5) * 0.24; for (let i = 0; i < 22; i++) this.teil(x, y, z, (this.R() - 0.5) * 9, (this.R() - 0.5) * 9, 2 + this.R() * 5, 0.9, 0.16, 0.1, [0.75, 0.78, 0.82], 1, 1, 9); for (let i = 0; i < 5; i++) this.teil(x, y, z, (this.R() - 0.5) * 2, (this.R() - 0.5) * 2, 1.2, 1.6, 0.8, 2.4, [0.72, 0.70, 0.66], 0.4); };
    E.schritt = (dt) => {
      this.rufen(E, dt); this.schranken(E, dt); this.laufen(E.menschen, dt); const t = E.t;
      if (E.n < L.length && !E.aus3) { /* auffahren */
        const v = L[E.n], u = L[E.n - 1]; if (E.n === 1) { E.x = A.x; E.y = A.y; if (A.weg3 || t > 55) return this.schluss3(E); }
        if (A.stopp != null && A.stopp - A.s - A.W.ov < 22 || A.fest) L.forEach((q, i) => { if (i && !q.fest) { q.blind = L[i - 1]; q.schnell = 1.4; } });
        const c = Math.cos(v.w0), s = Math.sin(v.w0), r = u.T[0], x = v.x + c * v.W.v, y = v.y + s * v.W.v, hit = Math.abs((x - r[0]) * r[2] + (y - r[1]) * r[3]) < r[4] + 0.2 && Math.abs(-(x - r[0]) * r[3] + (y - r[1]) * r[2]) < r[5] + v.W.b;
        if (hit || (u.fest || u.da) && v.v < 0.4 && Math.hypot(v.x - u.x, v.y - u.y) < u.W.h + v.W.v + 1.8) { krach(v, u); if (E.t1 == null) E.t1 = t; E.tl = t; E.n++; } else if (t > (E.tl || 1e9) + 7 || A.da && t > (E.td = E.td || t) + 9) { /* der Rest bleibt rechtzeitig stehen */ E.aus3 = 1; if (E.t1 == null) { for (const q of L) this.fort(q); return this.schluss3(E); } }
        if (E.t1 == null) return true;
      }
      const q = t - E.t1, B = L[E.n - 1], m = Math.floor((E.n - 1) / 2); if (B.oben && !L[0].oben) { E.x = L[0].x; E.y = L[0].y; } else { E.x = L[m].x; E.y = L[m].y; }
      for (const v of L) if (v.fest && !v.oben && this.R() < 0.6) this.qualm(v.x + Math.cos(v.w) * v.W.v * 0.8, v.y + Math.sin(v.w) * v.W.v * 0.8, this.w.H(v.x, v.y) + 0.4, 0.5, 0.3, dt, 1);
      if (!E.m && q > 2.4) { E.m = 1; L.slice(0, E.n).forEach((v, i) => { const s = Math.sin(v.w0), c = Math.cos(v.w0), a = v.W.b + 1.6 + this.R() * 1.4, zi = [v.x + s * a * li, v.y - c * a * li]; if (this.w.hausab(zi[0], zi[1]) > 0.5) E.menschen.push(this.mann(v.x + s * v.W.b * li, v.y - c * v.W.b * li, { z: zi, v: 1.3 })); }); }
      if (q > 5 && !E.zu) { this.sperren(E, Z, 16 + E.n * 6); this.rufe(E, "polizei", Z, 10 + E.n * 5.5, 130); this.rufe(E, "rettung", Z, 17 + E.n * 5.5, 170, "re"); this.rufe(E, "feuer", Z, 26 + E.n * 5.5, 210); this.rufe(E, "rettung", Z, 36 + E.n * 5.5, 250); this.rufe(E, "polizei", Z, 44 + E.n * 5.5, 300); }
      if (E.re && E.re.da && !E.rt) { E.rt = t; E.menschen = E.menschen.concat(this.leute(L[m].x + Math.sin(L[m].w0) * 3 * li, L[m].y - Math.cos(L[m].w0) * 3 * li, 3).map((p) => Object.assign(p, { lack: [230, 60, 40] }))); }
      if (q > 20 && !E.ar) { E.ar = 1; this.rufe(E, "abschlepp", Z, 8 + E.n * 5, 170, "ab"); } if (E.ab && E.ab.da && !B.oben && q > 30) { B.oben = E.ab; B.ot = 0; B.o0 = [B.x, B.y, B.w]; E.ot = t; } if (B.oben && B.ot < 1) B.ot = Math.min(1, B.ot + dt / 3.6);
      if (E.ot && t > E.ot + 7) { E.ab.last = B; B.weg3 = 1; E.X = L.filter((v) => v !== B); return this.schluss3(E); } return q < 85 || this.schluss3(E);
    }; return E;
  },

  /* ---------- Lkw kippt um und verliert die Ladung; ein Kran stellt ihn wieder auf ---------- */
  e_lkw() {
    const Q = this.stelle(1, 240, 26); let A = null, z = null; for (const q of Q) { A = this.schicke("lkw", [q], { fern: 130, min: 75, v: { lack: [[40, 90, 160], [200, 50, 40], [60, 120, 80]][Math.floor(this.R() * 3)], schnell: 1.3, eilig: 1, hart: 1 } }); if (A) { z = q; break; } } if (!A) return null;
    let Z = this.ziele(z.sp, z.s); const li = this.links, E = { x: A.x, y: A.y, V: [], A, menschen: [], dinge: [], ph: 0, sp: Z.map((q) => q.sp.id) }; for (const i of E.sp) this.sperre.add(i); const F = [[186, 142, 92], [206, 60, 48], [60, 120, 190], [232, 186, 60]];
    E.schritt = (dt) => {
      this.rufen(E, dt); this.schranken(E, dt); this.laufen(E.menschen, dt); const t = E.t; if (E.ph === 0) { E.x = A.x; E.y = A.y; if (A.weg3 || t > 75) return this.schluss3(Object.assign(E, { X: [A] })); if (A.stopp != null && A.stopp - A.s < 60 && !E.zu0 && Z[1]) { /* der Gegenverkehr bleibt schon stehen */ this.halt.set(Z[1].sp.id, Math.max(4, Z[1].s - 15)); E.zu0 = [Z[1].sp.id]; } if (A.stopp != null && A.stopp - A.s - A.W.ov < 9 && A.v > 2.5 || A.da) { E.ph = 1; E.t1 = t; A.fest = 1; A.stopp = null; A.warn = 1; A.v = Math.max(A.v, 4.5); } return true; }
      const q = t - E.t1, um = E.auf ? Math.max(0, 1 - (t - E.auf) / 5) : Math.min(1, q / 0.95), e = E.auf ? um * um * (3 - 2 * um) : um * um; A.ro = -li * 1.5 * e; A.hz = A.W.b * Math.sin(1.5 * e); A.kipp = e; if (!E.auf) A.drz = -li * 0.16 * e;
      if (q < 1.7 && e > 0.8) for (let i = 0; i < 2; i++) { const k = (this.R() - 0.5) * 7; this.teil(A.x + Math.cos(A.w) * k - Math.sin(A.w) * 2 * li, A.y + Math.sin(A.w) * k + Math.cos(A.w) * 2 * li, this.w.H(A.x, A.y) + 0.3, (this.R() - 0.5) * 6, (this.R() - 0.5) * 6, 1.5 + this.R() * 3, 0.7, 0.14, 0.05, [1, 0.8, 0.4], 1, 0, 8); }
      if (!E.k && e > 0.55) { E.k = 1; const c = Math.cos(A.w), s = Math.sin(A.w); for (let i = 0; i < (this.w.leicht ? 6 : 11); i++) { const hi = i % 2, k = hi ? -5.6 - this.R() * 1.2 : -4 + this.R() * 5, o = hi ? 0.6 + this.R() * 2.8 : 4.1, x = A.x + c * k - s * o * li, y = A.y + s * k + c * o * li, vor = hi ? -(0.6 + this.R() * 3.4) : 1 + this.R() * 4; E.dinge.push({ m: "kiste", x, y, z: 1.8, vz: 1 + this.R() * 2.5, vx: c * vor - s * li * (0.3 + this.R() * 1.8), vy: s * vor + c * li * (0.3 + this.R() * 1.8), w: this.R() * 6, dw: (this.R() - 0.5) * 7, ne: 0, dn: (this.R() - 0.5) * 8, s: 0.8 + this.R() * 0.35, lack: F[Math.floor(this.R() * F.length)], fl: 1 }); } }
      for (const d of E.dinge) if (d.fl) { d.vz -= 9.8 * dt; const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt; if (this.w.hausab(nx, ny) > 0.7) { d.x = nx; d.y = ny; } else d.vx = d.vy = 0; d.z += d.vz * dt; d.w += d.dw * dt; d.ne += d.dn * dt; if (d.z < 0) { d.z = 0; d.vz = d.vz < -1.6 ? -d.vz * 0.3 : 0; d.vx *= 0.55; d.vy *= 0.55; d.dw *= 0.5; d.dn = 0; d.ne = 0; if (!d.vz && Math.hypot(d.vx, d.vy) < 0.2) d.fl = 0; } }
      if (q > 1.6 && E.ph === 1) { E.ph = 2; Z = this.ziele(z.sp, Math.max(8, z.s - Math.hypot(A.x - z.x, A.y - z.y))); this.sperren(E, Z, 17); const s = Math.sin(A.w), c = Math.cos(A.w); E.menschen.push(this.mann(A.x + c * 5.4 + s * 1.2 * li, A.y + s * 5.4 - c * 1.2 * li, { z: [A.x + c * 7.5 + s * 2.6 * li, A.y + s * 7.5 - c * 2.6 * li], lack: [240, 150, 40] })); this.rufe(E, "polizei", Z, 11, 130); this.rufe(E, "feuer", Z, 19, 170, "fe"); this.rufe(E, "rettung", Z, 34, 220); this.rufe(E, "polizei", Z, 42, 260); }
      if (q > 14 && E.ph === 2) { E.ph = 3; this.rufe(E, "abschlepp", Z, 10, 180, "kr"); }
      if (E.fe && E.fe.da && !E.he) { E.he = t; const m = this.leute(E.fe.x + Math.sin(E.fe.w) * 2.6 * li, E.fe.y - Math.cos(E.fe.w) * 2.6 * li, 3).map((p) => Object.assign(p, { lack: [196, 40, 34], hf: 1 })); E.menschen = E.menschen.concat(m); }
      /* aufräumen: jeder Helfer geht zur nächsten Kiste und trägt sie weg */
      if (E.he) for (const m of E.menschen) if (m.hf && !m.z) { if (m.kiste) { m.kiste = null; } const d = E.dinge.filter((k) => k.m === "kiste" && !k.fl && !k.wer).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0]; if (d && this.frei3(m.x, m.y, d.x, d.y)) { d.wer = m; m.z = [d.x, d.y]; m.v = 1.9; m.dann = (p) => { d.weg = 1; }; } }
      E.dinge = E.dinge.filter((d) => !d.weg);
      if (!E.auf && (E.kr && E.kr.da && q > 24 || q > 75)) E.auf = t;
      if (E.auf && t > E.auf + 8) { A.ro = A.hz = A.kipp = 0; E.X = [A]; return this.schluss3(E); } return true;
    }; return E;
  },
  /* freie gerade Linie zwischen zwei Stellen, ohne Haus dazwischen */
  frei3(x, y, u, v) { const d = Math.hypot(u - x, v - y); for (let k = 0; k <= d; k += 0.8) if (this.w.hausab(x + (u - x) * k / d, y + (v - y) * k / d) < 0.3) return false; return true; },

  /* ---------- Auto brennt am Straßenrand ---------- */
  e_autobrand() {
    const Q = this.stelle(0, 230, 20); let A = null, z = null; for (const q of Q) { A = this.schicke(this.art3(), [q], { fern: 110, min: 60, v: { lack: FA3[Math.floor(this.R() * FA3.length)], eilig: 1 } }); if (A) { z = q; break; } } if (!A) return null;
    const Z = this.ziele(z.sp, z.s), E = { x: A.x, y: A.y, V: [], A, menschen: [], dinge: [], kr: 0, sp: Z.map((q) => q.sp.id) }; for (const i of E.sp) this.sperre.add(i);
    E.schritt = (dt) => {
      this.rufen(E, dt); this.schranken(E, dt); this.laufen(E.menschen, dt); const t = E.t, c = Math.cos(A.w), s = Math.sin(A.w), x = A.x + c * A.W.v * 0.6, y = A.y + s * A.W.v * 0.6, z0 = this.w.H(x, y) + 1; if (!A.oben) { E.x = A.x; E.y = A.y; }
      if (!E.t1) { if (A.weg3 || t > 80) return this.schluss3(Object.assign(E, { X: [A] })); if (A.stopp != null && A.stopp - A.s < 40) { A.warn = 1; this.qualm(x, y, z0 - 0.6, 0.7, 0.7, dt); } if (A.da) { E.t1 = t; A.fest = 1; const o = this.leute(A.x + s * 4.6 * this.links, A.y - c * 4.6 * this.links, 2); E.menschen = o.map((p) => this.mann(A.x + s * 1.3 * this.links, A.y - c * 1.3 * this.links, { z: [p.x, p.y], v: 2.6 })); this.sperren(E, Z, 16); this.rufe(E, "feuer", Z, 11, 130, "fe"); this.rufe(E, "polizei", Z, 21, 180); } return true; }
      const q = t - E.t1; if (!E.lo) E.kr = Math.min(1, E.kr + dt * 0.13); else E.kr = Math.max(0, E.kr - dt * 0.22); if (E.kr > 0.05) this.flammen(x, y, z0 - 0.2, 1.7, E.kr * 0.8, dt); if (q < 70 && !A.oben) this.qualm(x, y, z0, 1.4, E.lo ? Math.max(0, 1 - (t - E.lo) / 14) : 0.3 + E.kr, dt, E.lo); A.lack = A.lack.map((v) => v + (34 - v) * Math.min(1, dt * 0.1 * E.kr));
      for (const v of E.V) if (v.fw && v.da) { if (!E.da) E.da = t; if (!E.lo || t < E.lo + 4) this.strahl3(v, x, y, z0, dt); } if (E.da && !E.lo && t > E.da + 7 || !E.lo && q > 60) E.lo = t;
      if (E.lo && !E.ruf && t > E.lo + 3) { E.ruf = 1; this.rufe(E, "abschlepp", Z, 9, 150, "ab"); } if (E.ab && E.ab.da && !A.oben && t > E.lo + 8) { A.oben = E.ab; A.ot = 0; A.o0 = [A.x, A.y, A.w]; A.warn = 0; E.ot = t; } if (A.oben && A.ot < 1) A.ot = Math.min(1, A.ot + dt / 3.6);
      if (E.ot && t > E.ot + 5) { E.ab.last = A; A.weg3 = 1; return this.schluss3(E); } if (E.lo && t > E.lo + 45) { if (!A.oben) E.X = [A]; else A.weg3 = 1; return this.schluss3(E); } return true;
    }; return E;
  },

  /* ---------- Großbrand: wie Feuer, aber mit vielen Fahrzeugen und gesperrter Straße ---------- */
  e_grossbrand() {
    const E = this.e_feuer(); if (!E) return null; const s0 = E.schritt, z = this.w.dach(E.x, E.y) - 1.2, Z = E.Z; E.dinge = [];
    E.schritt = (dt) => { const l = s0(dt); this.rufen(E, dt); this.schranken(E, dt); const t = E.t; if (!E.lo) { this.flammen(E.x, E.y, z, 6, E.kr * 0.8, dt); this.qualm(E.x, E.y, z + 2, 6, E.kr, dt); } if (!E.g3 && t > 6) { E.g3 = 1; this.sperren(E, Z, 20); this.rufe(E, "feuer", Z, 21, 200); this.rufe(E, "rettung", Z, 34, 230); this.rufe(E, "feuer", Z, 32, 280); this.rufe(E, "polizei", Z, 42, 300); } if (E.dt && !E.lo && t < E.dt + 22) E.halten = 1; else E.halten = 0; return l || this.schluss3(E); }; return E;
  },

  /* ---------- Sturm: ein Baum fällt auf die Straße, die Feuerwehr zersägt ihn und zieht ihn weg ---------- */
  e_baum() {
    const Q = this.stelle(0, 230, 22), li = this.links; let b = null; for (const q of Q) for (const d of [-8, 0, 8]) { const s = klemm(q.s + d, 18, q.sp.L - 18), p = aufLinie(this.geo(q.sp, 0), s), o = q.sp.e.w * 0.5 + 1.6, x = p[0] + Math.sin(p[2]) * o * li, y = p[1] - Math.cos(p[2]) * o * li, w = Math.atan2(p[1] - y, p[0] - x); if (this.w.hausab(x, y) < 1.6 || this.w.bahn(x, y) > 1 || this.w.hausab(x + Math.cos(w) * 9, y + Math.sin(w) * 9) < 1.2) continue; const g = Math.hypot(x - this.mx, y - this.my) + (this.sichtbar(x, y, 6) ? 400 : 0); if (!b || g < b.g) b = { g, q, s, x, y, w }; }
    if (!b) return null; const a = this.w.kl.art(0.3 + this.R() * 0.6, 1), B = { m: a === "tanne" ? "b_tanne" : a === "kahl" ? "b_kahl" : a === "palme" ? "b_palme" : "b_laub", x: b.x, y: b.y, w: b.w, z: 0, ne: 0, s: 1.25, baum: 1 }, Z = this.ziele(b.q.sp, b.s), E = { x: (b.x + Z[0].x) / 2, y: (b.y + Z[0].y) / 2, V: [], menschen: [], dinge: [B], sp: Z.map((q) => q.sp.id) }; for (const i of E.sp) this.sperre.add(i);
    E.schritt = (dt) => {
      this.rufen(E, dt); this.schranken(E, dt); this.laufen(E.menschen, dt); const t = E.t, c = Math.cos(b.w), s = Math.sin(b.w);
      if (!E.t1) { B.ne = Math.sin(t * 3.1) * 0.05 - 0.03; if (t > 3.5 && !E.zu0) { /* der Baum neigt sich schon, die Autos bleiben stehen */ for (const z of Z) this.halt.set(z.sp.id, Math.max(3, z.s - 10)); E.zu0 = Z.map((z) => z.sp.id); } if (t > 5 && !this.A.some((v) => Math.hypot(v.x - E.x, v.y - E.y) < 6 + v.W.v)) E.t1 = t; if (t > 60) return this.schluss3(E); return true; }
      const q = t - E.t1, f = Math.min(1, q / 1.7), e = f * f * f; if (!E.weg) B.ne = -1.52 * e; if (f === 1 && !E.st) { E.st = 1; for (let i = 0; i < 40; i++) { const k = this.R() * 9; this.teil(b.x + c * k + (this.R() - 0.5) * 3, b.y + s * k + (this.R() - 0.5) * 3, this.w.H(b.x, b.y) + 0.6, (this.R() - 0.5) * 4, (this.R() - 0.5) * 4, 1 + this.R() * 2.5, 1.6, 0.3, 0.9, a === "kahl" ? [0.5, 0.44, 0.38] : [0.42, 0.52, 0.32], 0.6, 1, 2); } }
      if (q > 3 && !E.zu) { this.sperren(E, Z, 15); this.rufe(E, "feuer", Z, 13, 130, "fe"); this.rufe(E, "polizei", Z, 24, 190); }
      if (E.fe && E.fe.da && !E.da) { E.da = t; const w = E.fe.w; E.menschen = [0, 1, 2].map((i) => this.mann(E.fe.x + Math.sin(w) * 1.7 * li, E.fe.y - Math.cos(w) * 1.7 * li, { lack: [196, 40, 34], v: 2, z: [b.x + c * (2 + i * 2.4) - s * 1.9, b.y + s * (2 + i * 2.4) + c * 1.9] })); }
      if (E.da && t < E.da + 15 && t > E.da + 4 && this.R() < dt * 30) { const k = 2 + Math.floor((t - E.da - 4) / 4) * 2.4; this.teil(b.x + c * k, b.y + s * k, this.w.H(E.x, E.y) + 0.7, -s * 2.4 + (this.R() - 0.5), c * 2.4 + (this.R() - 0.5), 1.4, 0.8, 0.12, 0.3, [0.86, 0.74, 0.52], 0.9, 1, 6); }
      if ((E.da && t > E.da + 16 || q > 80) && !E.weg) E.weg = t; if (E.weg) { /* wird neben die Straße gezogen */ const g = Math.min(1, (t - E.weg) / 6), h = g * g * (3 - 2 * g); B.w = b.w + h * 1.5; B.x = b.x - c * h * 1.4; B.y = b.y - s * h * 1.4; if (g === 1 && !E.auf3) { E.auf3 = t; this.freigabe(E); for (const v of E.V) this.fort(v); E.V = []; E.offen3 = null; E.menschen = []; for (const i of E.sp) this.sperre.delete(i); } }
      if (E.auf3) { E.dinge = [B]; if (t > E.auf3 + 6 && !this.sichtbar(B.x, B.y, 12) || t > 280) return this.schluss3(E); } return true;
    }; return E;
  },

  /* ---------- Baustelle: ein Lkw steht, Arbeiter und Kegel; der Verkehr fährt abwechselnd vorbei ---------- */
  e_baustelle() {
    const Q = this.stelle(1, 200, 18).filter((q) => q.sp.c >= 2 && !q.sp.e.ow); let A = null; for (const q of Q) { A = this.schicke("lkw", [q], { fern: 120, min: 60, v: { lack: [240, 140, 36], bl: 1 } }); if (A) break; } if (!A) return null; const E = { x: A.x, y: A.y, V: [A], menschen: [], dinge: [] }, li = this.links;
    E.schritt = (dt) => { this.laufen(E.menschen, dt); const t = E.t, c = Math.cos(A.w), s = Math.sin(A.w); if (!E.t1) { E.x = A.x; E.y = A.y; if (A.weg3 || t > 95) return this.schluss3(E); if (A.da) { E.t1 = t; const P = (k, q) => [A.x + c * k + s * q * li, A.y + s * k - c * q * li]; E.x = P(7, 0)[0]; E.y = P(7, 0)[1]; for (const [k, q] of [[-6.6, -1.2], [-3, -1.45], [1, -1.45], [5, -1.45], [8.5, -1.45], [11.5, -1.2]]) { const p = P(k, q); E.dinge.push({ m: "kegel", x: p[0], y: p[1], w: 0, s: 1.1 }); } for (let i = 0; i < 3; i++) { const p = P(7 + i * 1.7, 0.2 + (i % 2) * 0.9), a = P(4.6, 1.3); E.menschen.push(this.mann(a[0], a[1], { z: p, lack: [250, 140, 30] })); } } return true; }
      if (t < E.t1 + 34 && t > E.t1 + 3 && this.R() < dt * 9) this.teil(E.x + (this.R() - 0.5) * 2, E.y + (this.R() - 0.5) * 2, this.w.H(E.x, E.y) + 0.2, this.wx * 0.4, this.wy * 0.4, 0.8 + this.R(), 1.8, 0.25, 1.1, [0.74, 0.70, 0.64], 0.45); if (t > E.t1 + 38 && !E.e) { E.e = t; for (const m of E.menschen) m.z = [A.x + c * 4.2 + s * 1.3 * li, A.y + s * 4.2 - c * 1.3 * li]; } if (E.e && t > E.e + 7) return this.schluss3(E); return true; }; return E;
  },

  /* ---------- Schulbus: Kinder kommen aus den Häusern, warten und steigen ein ---------- */
  e_schulbus() {
    const Q = this.stelle(1, 220, 16).filter((q) => this.w.beimHaus(q.x, q.y)), li = this.links; let A = null, z = null; for (const q of Q) { A = this.schicke("bus", [q], { fern: 210, min: 110, v: { lack: [250, 190, 30] } }); if (A) { z = q; break; } } if (!A) return null;
    const p = aufLinie(this.geo(z.sp, 1), z.s), rand = z.sp.e.w * 0.5 + 0.9, E = { x: z.x, y: z.y, V: [A], menschen: [], dinge: [] }, S = (k, q) => [p[0] + Math.cos(p[2]) * k + Math.sin(p[2]) * q * li, p[1] + Math.sin(p[2]) * k - Math.cos(p[2]) * q * li];
    for (let i = 0; i < 6; i++) { const a = S(-3 - i * 0.9, rand + (i % 2) * 0.7), h = this.herkunft(a[0], a[1]); E.menschen.push(this.mann(h[0], h[1], { z: a, v: 1.5 + this.R() * 0.8, gr: 1.02 })); }
    E.schritt = (dt) => { this.laufen(E.menschen, dt); const t = E.t; if (A.weg3) return this.schluss3(E); if (A.da && !E.da) { E.da = t; A.bk = 0; A.warn = 1; } if (E.da) { E.menschen.forEach((m, i) => { if (!m.ein && t > E.da + 1 + i * 0.9) { m.ein = 1; const d = [A.x + Math.cos(A.w) * 4.6 + Math.sin(A.w) * 1.2 * li, A.y + Math.sin(A.w) * 4.6 - Math.cos(A.w) * 1.2 * li]; m.z = d; m.v = 2.2; m.dann = () => { m.weg = 1; }; } }); E.menschen = E.menschen.filter((m) => !m.weg); if (!E.menschen.length && t > E.da + 3 || t > E.da + 22) { A.lack = [250, 190, 30]; return this.schluss3(E); } } return t < 110 || this.schluss3(E); }; return E;
  },

  /* ---------- Fußball: am Sportplatz, sonst auf einer freien Wiese ---------- */
  wiese(r, max, K) { let b = null; for (let i = 0; i < 420; i++) { const w = i * 2.39996, d = Math.sqrt(i / 420) * max, x = this.mx + Math.cos(w) * d, y = this.my + Math.sin(w) * d, k = this.w.klasse(x, y); if (!K.includes(k)) continue; let ok = this.w.hausab(x, y) > r + 0.6; for (let a = 0; a < 8 && ok; a++) for (const q of [0.5, 1]) { const u = x + Math.cos(a * 0.785) * r * q, v = y + Math.sin(a * 0.785) * r * q; if (this.w.bahn(u, v) || this.w.baum(u, v) || !K.includes(this.w.klasse(u, v))) ok = false; } if (!ok || Math.abs(this.w.H(x + r, y) - this.w.H(x - r, y)) + Math.abs(this.w.H(x, y + r) - this.w.H(x, y - r)) > r * 0.35) continue; const g = d - (k === 160 ? 200 : 0); if (!b || g < b.g) b = { g, x, y }; } return b; },
  e_fussball() {
    const b = this.wiese(9, 230, [160]) || this.wiese(8, 170, [120, 30, 0, 80, 160]); if (!b) return null; const E = { x: b.x, y: b.y, menschen: [], dinge: [] }, w0 = this.R() * 3.1, c = Math.cos(w0), s = Math.sin(w0), P = (u, v) => [b.x + c * u - s * v, b.y + s * u + c * v], B = { m: "ball", x: b.x, y: b.y, w: 0, z: 0, s: 1.5, vx: 0, vy: 0, vz: 0 };
    for (let i = 0; i < 10; i++) { const te = i % 2, a = P((te ? 1 : -1) * (2 + (i >> 1) * 1.5), ((i >> 1) - 2) * 2.6), h = this.herkunft(a[0], a[1], 90); E.menschen.push(this.mann(h[0], h[1], { te, z: a, v: 4.2, ur: a, lack: te ? [214, 44, 40] : [40, 96, 214], gr: 1.25 })); }
    E.schritt = (dt) => { this.laufen(E.menschen, dt); const t = E.t; if (!E.los) { if (E.menschen.every((m) => !m.z) || t > 24) { E.los = t; for (const [u, v] of [[-8, -1.6], [-8, 1.6], [8, -1.6], [8, 1.6]]) { const p = P(u, v); E.dinge.push({ m: "kegel", x: p[0], y: p[1], w: 0, s: 0.8 }); } E.dinge.push(B); } return true; }
      B.vz -= 9.8 * dt; B.z = Math.max(0, B.z + B.vz * dt); if (B.z === 0 && B.vz < 0) B.vz = B.vz < -1.5 ? -B.vz * 0.45 : 0; const rb = Math.exp(-dt * (B.z > 0 ? 0.15 : 0.9)); B.vx *= rb; B.vy *= rb; B.x += B.vx * dt; B.y += B.vy * dt; const dx = B.x - b.x, dy = B.y - b.y, u = dx * c + dy * s, v = -dx * s + dy * c; if (Math.abs(u) > 9 || Math.abs(v) > 7) { B.x = b.x; B.y = b.y; B.vx = B.vy = 0; if (Math.abs(u) > 8 && Math.abs(v) < 2) for (const m of E.menschen) m.ju = t + 2.4; }
      const N = E.menschen.map((m) => [Math.hypot(m.x - B.x, m.y - B.y), m]).sort((a, q) => a[0] - q[0]); for (const te of [0, 1]) { const n = N.find((q) => q[1].te === te); if (n && t < E.los + 48) { n[1].z = [B.x + B.vx * 0.25, B.y + B.vy * 0.25]; n[1].v = 4.6; } } for (const [, m] of N.slice(2)) if (!m.z && this.R() < dt * 0.8) { m.v = 2.4; m.z = [klemm(m.ur[0] + (B.x - b.x) * 0.45 + (this.R() - 0.5) * 3, b.x - 9, b.x + 9), klemm(m.ur[1] + (B.y - b.y) * 0.45 + (this.R() - 0.5) * 3, b.y - 9, b.y + 9)]; }
      if (N[0][0] < 0.9 && B.z < 0.8 && t > (E.sch || 0)) { const m = N[0][1], zi = P(m.te ? -8.6 : 8.6, (this.R() - 0.5) * 3), schuss = this.R() < 0.35, w = Math.atan2(zi[1] - B.y, zi[0] - B.x) + (this.R() - 0.5) * (schuss ? 0.3 : 1.7), vv = schuss ? 11 : 4 + this.R() * 4; B.vx = Math.cos(w) * vv; B.vy = Math.sin(w) * vv; B.vz = schuss ? 2 + this.R() * 2 : this.R() * 2; E.sch = t + 0.45; }
      if (t > E.los + 48 && !E.heim) { E.heim = t; for (const m of E.menschen) { const h = this.herkunft(m.x, m.y, 90); m.z = h; m.v = 1.9; m.dann = () => { m.weg = 1; }; } } if (E.heim) E.menschen = E.menschen.filter((m) => !m.weg); if (E.heim && (!E.menschen.length || t > E.heim + 45)) return this.schluss3(E); return true; }; return E;
  },

  /* ---------- Kinder bauen einen Schneemann ---------- */
  e_schneemann() {
    let b = null; for (let i = 0; i < 320; i++) { const w = i * 2.39996, d = 10 + Math.sqrt(i / 320) * 150, x = this.mx + Math.cos(w) * d, y = this.my + Math.sin(w) * d, h = this.w.hausab(x, y); if (h < 3 || h > 13 || this.w.bahn(x, y) || this.w.bahn(x + 2.5, y) || this.w.bahn(x, y + 2.5) || this.w.bahn(x - 2.5, y) || this.w.bahn(x, y - 2.5) || this.w.baum(x, y) || this.w.klasse(x, y) === 40) continue; b = { x, y }; break; } if (!b) return null;
    const K = [0.72, 0.52, 0.36].map((r) => ({ m: "kugel", x: b.x, y: b.y, z: 0, w: 0, s: 0.001, r })), E = { x: b.x, y: b.y, menschen: [], dinge: [] }, G = [0.62, 1.52, 2.12]; for (let i = 0; i < 3; i++) { const a = [b.x + Math.cos(i * 2.1) * 1.5, b.y + Math.sin(i * 2.1) * 1.5], h = this.herkunft(a[0], a[1]); E.menschen.push(this.mann(h[0], h[1], { z: a, v: 2.4, gr: 0.92 })); }
    E.schritt = (dt) => { this.laufen(E.menschen, dt); const t = E.t; if (!E.los) { if (E.menschen.every((m) => !m.z) || t > 24) E.los = t; return true; } const q = t - E.los; K.forEach((k, i) => { const f = klemm((q - i * 7) / 6, 0, 1); if (f > 0 && !E.dinge.includes(k)) E.dinge.push(k); if (f > 0) { /* die Kugel wird im Schnee gerollt und dabei größer, dann aufgesetzt */ const r = k.r * Math.sqrt(f), w = f * 9 + i, d = (1 - f) * 3.2, h = klemm((f - 0.85) / 0.15, 0, 1); k.s = r; k.x = b.x + Math.cos(w) * d; k.y = b.y + Math.sin(w) * d; k.z = r * 0.9 * (1 - h) + G[i] * h; } });
      for (const [i, m] of E.menschen.entries()) if (!m.z && q < 23 && this.R() < dt * 1.1) { const k = K[Math.min(2, Math.floor(q / 7))], w = this.R() * 6.28; m.v = 2; m.z = i ? [b.x + Math.cos(w) * 1.5, b.y + Math.sin(w) * 1.5] : [k.x + Math.cos(w) * (k.s + 0.4), k.y + Math.sin(w) * (k.s + 0.4)]; }
      if (q > 23 && !E.fe) { E.fe = 1; E.dinge.push({ m: "smann", x: b.x, y: b.y, z: 0.4, w: Math.atan2(this.kam ? this.kam.y - b.y : 1, this.kam ? this.kam.x - b.x : 1), s: 1.05 }); for (const m of E.menschen) m.ju = t + 5; } if (q > 34 && !E.heim) { E.heim = 1; for (const m of E.menschen) { m.z = this.herkunft(m.x, m.y); m.v = 1.7; m.dann = () => { m.weg = 1; }; } } if (E.heim) E.menschen = E.menschen.filter((m) => !m.weg); return !(q > 45 && !this.sichtbar(b.x, b.y, 6) || q > 240) || this.schluss3(E); }; return E;
  },

  /* ---------- Starkregen: die Feuerwehr pumpt einen Keller aus ---------- */
  e_pumpen() {
    const Q = this.stelle(1, 220, 14).concat(this.stelle(0, 220, 14)), li = this.links; let A = null, z = null, h = null; for (const q of Q) { const p = aufLinie(this.geo(q.sp, 1) || q.sp.V[0], q.s); h = null; for (const sd of [1, -1]) for (let d = 3; d < 22 && !h; d += 0.5) { const x = p[0] + Math.sin(p[2]) * d * sd * li, y = p[1] - Math.cos(p[2]) * d * sd * li; if (this.w.hausab(x, y) < 0.3) h = d > 4 ? [x, y] : null; if (h || this.w.hausab(x, y) < 0.3) break; } if (!h) continue; const o = { fern: 120, min: 60, vor: 0, v: { blau: 1, bl: 1, schnell: 1.7 } }; A = this.schicke("feuer", [q], o) || (o.v.lack = [206, 34, 30], this.schicke("van", [q], o)); if (A) { z = q; break; } } if (!A) return null;
    const E = { x: z.x, y: z.y, V: [A], menschen: [], dinge: [] }; E.schritt = (dt) => { this.laufen(E.menschen, dt); const t = E.t, c = Math.cos(A.w), s = Math.sin(A.w); if (A.weg3 || t > 100) return this.schluss3(E); if (!A.da) return true; if (!E.da) { E.da = t; const a = [A.x + s * 1.7 * li, A.y - c * 1.7 * li], w = Math.atan2(h[1] - a[1], h[0] - a[0]); for (let i = 0; i < 3; i++) E.menschen.push(this.mann(a[0], a[1], { lack: [196, 40, 34], v: 1.8, z: i < 2 ? [h[0] - Math.cos(w) * (1.2 + i * 1.3), h[1] - Math.sin(w) * (1.2 + i * 1.3)] : [A.x - c * 5.6, A.y - s * 5.6] })); }
      if (t > E.da + 6 && t < E.da + 34) { /* Wasser schießt hinten heraus und rinnt über die Straße */ const x = A.x - c * (A.W.h - 0.2), y = A.y - s * (A.W.h - 0.2); let m = dt * 34; while (this.R() < m) { m--; this.teil(x, y, this.w.H(x, y) + 0.9, -c * (3 + this.R() * 1.6) + (this.R() - 0.5) * 0.7, -s * (3 + this.R() * 1.6) + (this.R() - 0.5) * 0.7, 1 + this.R() * 0.6, 0.85, 0.22, 0.6, [0.70, 0.80, 0.88], 0.6, 1, 6); } } if (t > E.da + 38) return this.schluss3(E); return true; }; return E;
  },

  /* ---------- Glätte: ein Auto kommt ins Rutschen ---------- */
  e_rutsch() {
    let A = null; const passt = (v) => { if (v.dienst || v.parkt || v.fest || v.W.g || v.v < 5 || /motorrad|traktor/.test(v.t) || v.vb != null || v.tz) return false; for (let k = 0; k < 34; k += 3) { const p = this.pfad(v, v.s + k); if (this.w.hausab(p[0], p[1]) < 3.1) return false; } if (v.K.some((k) => k.kr && k.s0 < v.s + 36 && k.s1 > v.s - 4)) return false; return !this.A.some((u) => u !== v && Math.hypot(u.x - v.x, u.y - v.y) < 24); };
    for (const v of this.A) if (Math.hypot(v.x - this.mx, v.y - this.my) < 190 && passt(v) && (!A || Math.hypot(v.x - this.mx, v.y - this.my) < Math.hypot(A.x - this.mx, A.y - this.my))) A = v; let E = null; if (!A) { for (const q of this.stelle(0, 220, 20)) { A = this.schicke("kombi", [q], { fern: 110, min: 70, v: { eilig: 1, schnell: 1.1 } }); if (A) break; } if (!A) return null; E = { x: A.x, y: A.y, V: [A], menschen: [], komm: 1 }; } else E = { x: A.x, y: A.y, V: [A], menschen: [] };
    E.schritt = (dt) => { E.x = A.x; E.y = A.y; const t = E.t; if (A.weg3 || t > 70) return this.schluss3(E); if (!E.t1) { if (E.komm ? A.stopp != null && A.stopp - A.s - A.W.ov < 19 : true) { E.t1 = t; A.dienst = 1; A.stopp = A.s + A.W.ov + Math.max(14, A.v * 2.2); A.zz = null; } return true; } const q = t - E.t1, L = this.licht || {}; if (q < 4.2 && A.v > 0.4) { A.drz = Math.sin(q * 2.6) * (0.5 + q * 0.16) * (E.r = E.r || (this.R() < 0.5 ? 1 : -1)); if (this.R() < dt * 34) this.teil(A.x + (this.R() - 0.5) * 3, A.y + (this.R() - 0.5) * 3, this.w.H(A.x, A.y) + 0.2, (this.R() - 0.5) * 3, (this.R() - 0.5) * 3, 0.9, 1, 0.3, 1.1, (L.schnee || 0) > 0.2 ? [0.95, 0.97, 1] : [0.78, 0.84, 0.92], 0.5); } else if (!E.st) { E.st = t; A.warn = 1; } if (E.st && t > E.st + 3.4) { A.warn = 0; A.drz = 0; if (t > E.st + 5) return this.schluss3(E); } return true; }; return E;
  },
  /* ---------- Streuwagen gegen Glatteis ---------- */
  e_streu() { return this.runde("pflug", {}, (E, v, dt) => { if (v.v > 1) { let m = dt * 26; while (this.R() < m) { m--; const w = v.w + 3.1416 + (this.R() - 0.5) * 2.2, x = v.x - Math.cos(v.w) * v.W.h, y = v.y - Math.sin(v.w) * v.W.h; this.teil(x, y, this.w.H(x, y) + 0.7, Math.cos(w) * 3.4, Math.sin(w) * 3.4, 0.7, 0.55, 0.09, 0.12, [0.96, 0.96, 0.98], 0.9, 1, 9); } } if (E.t > 110 || v.weg3) { v.bl = 0; v.dienst = 0; v.innen = 0; return false; } return true; }); },

  /* ---------- Was passt gerade: Gewicht je Ereignis nach Wetter, Uhrzeit und Wochentag ---------- */
  passend(L) {
    const std = L.std ?? 12, werk = (L.wt ?? 3) >= 1 && (L.wt ?? 3) <= 5, tag = !L.nacht || L.nacht < 0.3, nass = L.nass || 0, sn = L.schnee || 0, eis = (L.T ?? 9) <= 1 || sn > 0.2 && (L.T ?? 9) <= 2, ok = !L.neb && (L.wind || 0) < 55 && !L.dunkel, so = (L.wolken ?? 1) < 0.5 && !L.nacht, frueh = std >= 5.5 && std < 9.5, stadt = this.w.dicht > 0.1;
    return [["unfall", 2.4 + 2 * sn + 1.5 * nass], ["karambol", 1.2 + (L.neb ? 3 : 0) + 1.5 * sn + 0.6 * nass], ["lkw", (std > 5 && std < 21 ? 1.4 : 0.4) + ((L.wind || 0) > 60 ? 2 : 0)], ["autobrand", 1], ["grossbrand", 0.8], ["feuer", 1.2], ["verfolgung", 1.5], ["h_rettung", ok ? 1.3 : 0], ["h_kampf", ok ? 0.7 : 0], ["jet", ok && (L.wolken ?? 1) < 0.8 ? 0.5 : 0], ["flugzeug", (L.wolken ?? 1) < 0.75 ? 2.4 : 0], ["klein_f", ok && !L.nacht && nass < 0.2 ? 1.6 : 0], ["ballon", so && (L.wind || 0) < 14 ? 2 : 0], ["segler", so && (L.T ?? 9) > 8 ? 1.4 : 0],
      ["muell", werk && std >= 5.5 && std < 13 ? (frueh ? 3.4 : 1.6) : 0], ["schulbus", werk && (std >= 6.3 && std < 8.3 || std >= 12 && std < 14.5) ? 4.5 : 0], ["baustelle", werk && std >= 7 && std < 17 && nass < 0.6 && sn < 0.4 ? 2 : 0], ["fussball", tag && ok && nass < 0.15 && sn < 0.15 && std >= 10 && std < 20 ? (werk ? (std > 14 ? 1.4 : 0) : 3.4) : 0], ["schneemann", sn > 0.35 && tag && !L.dunkel && std > 8.5 && std < 18 ? 4.5 : 0], ["pflug", sn > 0.3 ? 7 : 0], ["streu", eis && sn <= 0.45 ? 5 : 0], ["rutsch", eis || sn > 0.3 ? 4 : 0], ["baum", (L.wind || 0) > 58 ? 9 : L.dunkel && (L.wind || 0) > 38 ? 4 : 0], ["pumpen", (L.stark || 0) > 0.5 ? 8 : L.dunkel && nass > 0.8 ? 4 : 0], ["strom", L.dunkel ? 4 : 0], ["zug", 3]].map((w) => { if (!stadt && w[0] === "verfolgung") w[1] *= 0.6; return w; });
  }
});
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
    const n = L.fw || 0; if (n && !this.insel0) { this.fwz = (this.fwz || 0) + dt * n * (this.w.leicht ? 0.8 : 1); while (this.fwz > 1) { this.fwz -= 0.55 + this.R() * 0.9; this.rakete(); } }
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
  /* Standbild: ein paar Raketen, die gerade offen sind */
  fwStand(L) { if (!((L && L.fw) > 0.5)) return; this.fw = []; for (let i = 0; i < Math.min(7, 2 + L.fw * 1.4); i++) this.rakete(); for (const f of this.fw) f.t = f.art === "fontaene" ? 1.5 : 0.35 + this.R() * 0.75; },
  /* auf Knopfdruck im großen Bild */
  e_feuerwerk() { const E = { x: this.mx, y: this.my }; if (!this.fwPlatz()) return null; for (let i = 0; i < 3; i++) this.rakete(); E.schritt = (dt) => { const t = E.t; this.fwz = (this.fwz || 0) + dt * (t < 18 ? 2.2 : t < 24 ? 5 : 0); if (this.fwz > 1) { this.fwz = 0; this.rakete(); } return t < 27; }; return E; }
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
let O = null, art = "kopf", U = null, HI = null, fest = false, nr = 0, soll = null, qual = 1, spar = 0, lahm = 0, qs = 0, qn = 0, verl = 0, rg = 1, sichtbar = true, nacht = 0, letzte = null, wd = null, zeitv = null, weitb = false;
/* Stufe: 0 voll, 1 leicht (weniger Dreiecke, kein Schattenwurf, höchstens 20 Bilder je Sekunde), 2 ruhig (Standbilder, die weich ineinander übergehen) */
let stufe = 0;
/* Größe: BB × BH Einheiten, MS Pixel je Einheit, CX/CY: hier liegt der Ort im Bild, BF Brennweite, BU Unterkante des Himmels */
let BB = 390, BH = 520, MS = 1, CX = 195, CY = 370, BF = 620, BU = 200;
const buehne = document.createElement("div"), cHim = document.createElement("canvas"), cVor = document.createElement("canvas"); buehne.className = "umgb"; cHim.className = "umgh"; cVor.className = "umgv0"; buehne.append(cHim, cVor);
/* Kamera: az Richtung, ne Neigung, zo Abstand, folge: Ereignis, dem sie zusieht */
const K = { az: 0.6, dr: 0.02, sw: 0, ruhe: 0, nx: 0, zo: 1, x: 0, y: 0, tx: 0, ty: 0, tz: 1, folge: null, t: 0, zu: 0 };
const STEHT3 = ["unfall", "karambol", "lkw", "autobrand", "feuer", "grossbrand", "h_rettung", "baum", "baustelle", "schulbus", "fussball", "schneemann", "pumpen"], AMBODEN = [...STEHT3, "verfolgung", "rutsch", "pflug", "streu", "muell", "zug"], winkel = (a) => ((a + Math.PI) % 6.283185 + 6.283185) % 6.283185 - Math.PI;
const mitte = (a) => { const z = U.bl.zone; if (!z) return a; const m = z[0] + z[1] / 2; return Math.abs(winkel(a - m)) < z[1] / 2 ? a : m; };
const nahDran = () => (art === "kopf" ? Math.max(0.24, Math.min(0.74, 178 / U.bl.d)) : Math.max(0.2, Math.min(0.62, 150 / U.bl.d)));
const folge = (e, selbst) => { const b = AMBODEN.includes(e.art); K.folge = e; K.fz = 0; K.fs = selbst ? 1 : 0; K.zt = -9; K.hand = 0; if (b) K.tz = nahDran(); else { K.tz = 1; K.tx = K.ty = 0; K.nx = Math.min(K.nx, e.art === "h_kampf" ? 0 : -0.12); } text(); };
const loslassen = () => { K.folge = null; K.tx = K.ty = 0; K.tz = 1; K.nx = 0; text(); if (UI) UI.k.querySelectorAll("button").forEach((q) => q.setAttribute("aria-pressed", "false")); };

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
  return { de, ci: hi * (1 - de * 0.7), trueb: ar && ar !== "niesel" ? 0.85 : mi > 0.6 && lo > 0.6 && de > 0.8 ? 0.4 : 0, dunkel: ar === "gewitter" || ar === "stark" ? 1 : 0, wi, wd: d.wd == null ? 270 : d.wd, art: ar, T, neb, to: D.h + 450, sn, sl,
    me: d.it === "l" ? 0.55 : d.it === "h" ? 1.6 : 1, si: Math.log({ niesel: 9000, regen: 13000, stark: 4800, gewitter: 9500, schnee: 3600 }[ar] || (neb ? 1500 : de > 0.8 ? 42000 : 95000)), off: d.off || 0 };
};
/* Monat 0 bis 12 mit Bruchteil, von Monatsmitte zu Monatsmitte */
const monat = () => { const n = new Date(), t = n.getMonth() + (n.getDate() - 15) / 30.4; return (t + 12) % 12; };
const gleite = (z, dt) => { if (!wd) { wd = Object.assign({}, z); return wd; } const f = 1 - Math.exp(-dt / 420); for (const k in z) wd[k] = typeof z[k] === "number" && k !== "wd" && k !== "off" && k !== "neb" && k !== "dunkel" ? wd[k] + (z[k] - wd[k]) * f : z[k]; return wd; };

/* ---------- Größe und Ausschnitt ---------- */
/* flacher Blick bis zum Horizont: Weitblick, oder das große Feuerwerk läuft (dann auch an der Wand) */
let fwan = false; const flach = () => weitb && art === "kopf" || fwan && art !== "gross";
const mass = () => {
  if (!O) return; const w = buehne.clientWidth, h = buehne.clientHeight; if (w < 40 || h < 40) return;
  const s = Math.min(w / 390, h / 480), dp = window.devicePixelRatio || 1; MS = s; BB = w / s; BH = h / s; BF = Math.max(620, Math.min(BB, BH * 2.1) * 0.84); CX = BB / 2; CY = BH * 0.56;
  if (art === "kopf") { const f = O.fen.getBoundingClientRect(), b = buehne.getBoundingClientRect(); if (f.height > 20) { CY = Math.max(BH * 0.42, Math.min(BH * 0.86, (f.top - b.top + f.height * 0.56) / s)); if (w > 760) CX = Math.min(BB * 0.68, BB / 2 + 170); O.box.style.setProperty("--uf", Math.round(f.top - b.top) + "px"); } }
  else if (art === "wand") { const r = O.wfrei ? O.wfrei() : null; if (r) { CX = (r[0] + r[2]) / 2 / s; CY = Math.max(BH * 0.4, Math.min(BH * 0.7, (r[1] + (r[3] - r[1]) * 0.52) / s)); } else { CX = BB * 0.62; CY = BH * 0.5; } }
  const d = Math.min(2, dp) * (stufe === 2 ? (still2() ? 0.85 : 0.5) : qual), set = (c, q) => { const x = Math.max(2, Math.round(w * q)), y = Math.max(2, Math.round(h * q)); if (c.width !== x || c.height !== y) { c.width = x; c.height = y; } };
  if (U) set(U.cv, d); set(cVor, stufe ? Math.min(0.75, d) : Math.min(1.5, d)); cVor.d = cVor.width / BB; rg = 0; stehNeu(0);
  /* flachster Blick, der vorkommt: so weit muss der Himmel hinunterreichen (im großen Bild lässt sich die Kamera noch heben) */
  const n0 = flach() ? 0.15 : Math.max(0.13, (U ? U.bl.n0 : 0.335) - (art === "gross" ? 0.3 : 0)), bu = Math.round(Math.max(90, Math.min(BH, CY - Math.tan(n0) * BF + 46))); if (!HI || HI.m !== [Math.round(BB), Math.round(BH), bu, s.toFixed(3), stufe === 1].join()) { if (HI) HI.frei(); BU = bu; HI = new Himmel(cHim, BB, BH, BU, s * Math.min(stufe === 1 ? 1 : 1.5, dp), stufe === 1); HI.m = [Math.round(BB), Math.round(BH), bu, s.toFixed(3), stufe === 1].join(); cHim.style.height = Math.min(BH, BU + 4) * s + "px"; K.ht = -1e9; }
};

/* ---------- Licht ---------- */
const grau = (c, q) => { const m = c[0] * 0.30 + c[1] * 0.50 + c[2] * 0.20; return c.map((v) => v + (m - v) * q); };
/* Silvester: Raketen je Sekunde zur gezeigten Uhrzeit am Ort */
const D0 = (z) => (U.D.H.length > 5 ? silvester((zeitv == null ? Date.now() : zeitv) + (z.off || 0) * 1000) : 0);
const licht = (z, S, tt, s) => {
  const al = S.al, P = pal(al), nc = 1 - sst(-7, 3, al), tr = z.trueb, dk = z.dunkel, wo = sst(0.55, 1, z.de), klar = (1 - tr) * (1 - z.ci * 0.5) * (1 - sst(0.55, 0.97, z.neb ? 0 : z.de)), P2 = dk ? P.map((x, k) => (k ? mix(x, [22, 28, 52], 0.42 * dk) : x)) : P;
  const dst = z.neb ? mix(mix(P[3], P[5], 0.35), P[4], 0.25) : mix(mix(P2[3], P2[5], Math.max(wo, tr) * 0.8), P2[2], 0.12), f = (v) => v.map((x) => x / 255), na = { niesel: 0.4, regen: 0.85, stark: 1, gewitter: 1 }[z.art] || 0, L = U.l;
  const lg = 1 - Math.exp(-s * 1.2); K.sn = (K.sn ?? z.sn) + (z.sn - (K.sn ?? z.sn)) * lg; K.na = (K.na ?? na) + (na - (K.na ?? na)) * lg; const hz = U.hz[Math.round(S.az) % 360] || 0, zu = (z.wd + 180) * GRAD, wv = 2 + z.wi * 0.22; K.zx = (K.zx || 0) + Math.sin(zu) * wv * s; K.zy = (K.zy || 0) + Math.cos(zu) * wv * s;
  return { sonne: strahl(S.az, Math.max(0.6, al)), sonL: strahl(S.az, Math.max(34, al)), p3: f(P2[3]), p10: f(P2[10]), licht: f(grau(mix([255, 255, 255], P[7], 0.85), 0.78 * tr)), dst: f(dst), himmel: f(mix(P2[2], P2[5], Math.max(wo, tr) * 0.6)), warm: [1, 0.72, 0.40], V: art !== "kopf" ? Math.exp(z.si) : Math.min(4200, Math.exp(z.si)),
    tag: 1 - nc, nacht: nc, schnee: K.sn, nass: K.na, t: K.t % 1000, an: L.strom * (tt >= 23 || tt < 5.3 ? (U.bl.hoch > 24 ? 0.66 : 0.36) : tt < 7 ? 0.8 : 1), la: L.strom, schatten: spar && !stufe ? 0 : klar * sst(-0.4, 4, al - hz * 0.8), wolk: z.de > 0.2 && z.de < 0.85 && !z.neb ? z.de : 0, nebT: z.neb ? Math.max(60, z.to - U.D.h) : 0, neb: z.neb, dunkel: dk, blitz: Math.max(L.blitz || 0, HI.hell || 0, L.fwhell || 0), fw: D0(z), std: tt, wt: new Date((zeitv == null ? Date.now() : zeitv) + (z.off || 0) * 1000).getUTCDay(), T: z.T, stark: z.art === "stark" || z.art === "gewitter" ? 1 : 0,
    sgr: z.sl - U.D.h, zug: [-K.zx, -K.zy], wind: z.wi, wolken: z.de, schneit: z.art === "schnee" ? 1 : 0, kalt: z.T < 12 ? 1 : 0, saum: art === "kopf" ? Math.min(120, BH * 0.2) * MS * (U.cv.height / Math.max(1, BH * MS)) : 0 };
};

/* ---------- Ein Bild ---------- */
const bild = (t, dt) => {
  const s = Math.min(0.12, dt / 1000), k = K, u = U, D = u.D, steht = still2(), still = steht || ruhe.matches && art === "kopf", jetzt = zeitv == null ? Date.now() : zeitv; k.t += s;
  if (!u.S || jetzt - u.St > 4000 || jetzt < u.St) { u.S = gestirn(jetzt, D.la, D.lo); u.St = jetzt; } const S = u.S, z = gleite(soll || lage({ k: S.al > 0 ? "sun" : "moon" }, D), rg ? dt : 1e9); rg = 1;
  z.al = S.al; const tt = (((jetzt / 36e5 + z.off / 3600) % 24) + 24) % 24;
  /* langsam weiterdrehen; wo Häuser oder ein Hang im Weg stehen, im freien Bereich hin und her */
  if (k.ruhe > 0) k.ruhe -= s; let zi = k.ruhe > 0 || still ? 0 : k.folge ? 0 : art === "gross" ? 0.022 : 0.026;
  if (zi && u.bl.zone) { const m = u.bl.zone[0] + u.bl.zone[1] / 2, o = winkel(k.az - m); if (Math.abs(o) > Math.max(0.05, u.bl.zone[1] / 2 - 0.12)) k.ri = o > 0 ? -1 : 1; zi *= k.ri * Math.min(1, 0.35 + Math.max(0, u.bl.zone[1] / 2 - Math.abs(o)) * 2.2); }
  const az0 = k.az; k.dr += (zi - k.dr) * Math.min(1, s * 1.4); k.az += (k.dr + k.sw) * s; k.sw *= Math.exp(-s * 3.2);
  /* von selbst zusehen, wenn etwas passiert */
  if (!k.folge && art !== "gross" && k.ruhe <= 0 || !k.folge && k.ruhe <= -9) { const m = u.l.meld; if (m && m !== k.mg && u.l.t - m.t < 4 && AMBODEN.includes(m.e.art)) { k.mg = m; folge(m.e, 1); } } else if (k.ruhe <= 0) k.ruhe -= s;
  /* Weitblick: flach über den Ort bis zum Horizont, mit viel Himmel; bei Ereignissen geht die Kamera wie sonst hin */
  if (U && fwan !== D0(z) > 0.5) { fwan = !fwan; mass(); } const wb = flach() && !k.folge, wo = k.wb || 0; if (flach() && !u.bw) u.bw = u.w.blick(0.15, 1.45); k.wb = wo + ((wb ? 1 : 0) - wo) * (1 - Math.exp(-s * 2.2)); if (Math.abs(k.wb - (wb ? 1 : 0)) < 0.002) k.wb = wb ? 1 : 0;
  let nz = k.wb && u.bw ? lin(u.bl.ne(k.az), u.bw.ne(k.az), k.wb) : u.bl.ne(k.az); if (k.folge) { const e = k.folge, b = AMBODEN.includes(e.art); if (e.aus && (k.fz = (k.fz || 0) + s) > 3 || k.fs && e.t > (GROSSE.includes(e.art) ? 66 : 42)) loslassen(); else if (b && e.x != null) { k.tx = e.x; k.ty = e.y; if (!k.hand) { if (k.t - k.zt > (STEHT3.includes(e.art) ? 6 : 1.6)) { k.zt = k.t; k.zi = u.w.hin(e.x, e.y, u.bl.d * k.tz, k.az, 0.42); } const o = winkel(k.zi.az + Math.sin(k.t * 0.16) * 0.07 - k.az); k.az += o * (1 - Math.exp(-s * 1.1)); } nz = k.zi ? k.zi.ne : nz; } }
  const g = 1 - Math.exp(-s * 1.7); k.x += (k.tx - k.x) * g; k.y += (k.ty - k.y) * g; k.zo += (k.tz - k.zo) * g; k.ne3 = k.ne3 == null ? nz : k.ne3 + (nz - k.ne3) * (1 - Math.exp(-s * 1.3));
  const cam = { az: k.az, ne: Math.max(0.13, Math.min(1.35, k.ne3 + k.nx + Math.sin(k.t * 0.09) * 0.012)), d: (k.wb && u.bw ? lin(u.bl.d, u.bw.d, k.wb) : u.bl.d) * k.zo, x: k.x, y: k.y, z: u.w.H(k.x, k.y) + 3 + u.bl.zh * Math.min(1, k.zo * 1.4 - 0.4), F: BF, cx: CX, cy: CY, W: BB, H: BH }, L = licht(z, S, tt, s);
  k.zw = (k.zw || 0) + ((k.folge && AMBODEN.includes(k.folge.art) && !k.hand ? 1 : 0) - (k.zw || 0)) * (1 - Math.exp(-s * 1.6)); L.ziel = [k.x, k.y, u.w.H(k.x, k.y) + 1.5, k.zw]; u.b.kamera(cam, BB, BH);
  z.s3 = u.b.richtung(strahl(S.az, S.al)); z.still = still; z.hor = CY - Math.tan(cam.ne) * BF; z.dst = L.dst.map((v) => v * 255); z.saum = art === "kopf" ? Math.min(120, BH * 0.2) : 0;
  if (S.mal > (u.hz[Math.round(S.maz) % 360] || 0) - 1) { const m = strahl(S.maz, S.mal), so = strahl(S.az, S.al), q = m[0] * so[0] + m[1] * so[1] + m[2] * so[2], e = so.map((v, i) => v - m[i] * q), r = u.b.re, o = u.b.ho; z.m3 = u.b.richtung(m); z.mf = S.mf; z.mw = Math.atan2(-(e[0] * o[0] + e[1] * o[1] + e[2] * o[2]), e[0] * r[0] + e[1] * r[1] + e[2] * r[2]); } else z.m3 = null;
  /* Wind quer zum Bild: treibt Wolken und Tropfen nach links oder rechts */
  const quer = Math.sin((z.wd + 180) * GRAD - k.az); k.wq = (k.wq ?? quer) + (quer - (k.wq ?? quer)) * (1 - Math.exp(-s * 1.5)); z.wq = k.wq; k.zu -= s * (0.35 + z.wi * 0.085) * (Math.sign(k.wq) * (0.25 + 0.75 * Math.abs(k.wq))) - winkel(k.az - az0) * 380; z.zugx = k.zu; u.l.windw = Math.atan2(Math.cos((z.wd + 180) * GRAD), Math.sin((z.wd + 180) * GRAD));
  if (t - k.ht > (stufe ? 420 : 62) || steht || HI.hell > 0.02 || k.ruhe > 0 || t < k.ht) { k.ht = t; HI.zeichne(t, z); }
  if (!still) for (let q = s, w = stufe ? 0.065 : 0.045; q > 0; q -= w) u.l.schritt(Math.min(w, q), L, cam); k.L = L; k.cam = cam; u.b.zeichne(cam, L, u.l.bilder(L, cam));
  if (z.art && (!still || steht)) { HI.niederschlag(cVor, cVor.d, t, z); u.reg = 1; } else if (u.reg) { u.reg = 0; const c = cVor.getContext("2d"); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cVor.width, cVor.height); }
};

/* ---------- Taktgeber ---------- */
let raf = 0, vor = 0, zeitg = 0; const laeuft = () => !!U && !!O && !umbau && !document.hidden && nacht !== 1 && (art !== "kopf" || sichtbar) && !U.b.g.isContextLost();
const takt = () => (ruhe.matches && art === "kopf" ? 0.05 : nacht === 2 ? 8 : K.ruhe > 0 || art === "gross" ? (stufe ? 30 : 60) : spar || stufe ? 20 : 30);

/* ---------- Ruhiges Bild (Stufe 2) für Geräte, denen auch die leichte Fassung zu viel ist ----------
   Alle paar Sekunden entsteht ein neues Standbild aus etwas anderer Richtung und wird weich über das alte geblendet; dazwischen fahren nur
   die Autos unsichtbar weiter, und Regen oder Schnee fällt. Beim Drehen mit dem Finger und im großen Bild wird wie sonst gezeichnet. */
const cSt = [0, 1].map(() => { const c = document.createElement("canvas"); c.className = "umgs"; return c; }); let stehT = 0, stehB = 0, stehA = 0, stehD = 0, stehG = 0, stehL = 0, tropf = 0, rollT = 0;
const still2 = () => stufe === 2 && art !== "gross" && !(K.ruhe > 0);
/* bald ein neues Standbild: ms = Dauer der Überblendung (0: gleich) */
const stehNeu = (ms) => { if (stufe === 2) { stehT = 0; stehD = ms; } };
const stehbild = (t) => {
  const jetzt = performance.now(), k = K, ab = k.L && k.L.fw > 0.5 ? 3600 : art === "wand" ? 9000 : 12000, an = still2(); if (buehne.classList.contains("umgst") !== an) { buehne.classList.toggle("umgst", an); stehT = 0; stehD = 0; if (an) mass(); }
  if (!an) return false;
  /* höchstens alle 0,7 Sekunden (Zeitraffer), und nicht mitten im Weiterscrollen */
  const alt = !stehT, warte = alt ? 700 : ab * (nacht === 2 ? 4 : 1); if (jetzt - stehL > warte && (alt || jetzt - rollT > 1200) || !stehL) {
    const erst = !stehL, dauer = erst || !cSt[stehB].width ? 0 : alt ? stehD : 2600; if (!alt && !erst) { const z = U.bl.zone; if (z && Math.abs(winkel(k.az + 0.11 * k.ri - z[0] - z[1] / 2)) > z[1] / 2 - 0.06) k.ri = -k.ri; k.az += 0.11 * k.ri; }
    stehT = stehL = jetzt; k.folge = null; k.x = k.tx = k.y = k.ty = 0; k.zo = k.tz = 1; k.nx = k.sw = k.dr = 0; k.ne3 = null; k.zw = 0; rg = 0; k.wb = flach() ? 1 : 0; if (k.wb && !U.bw) U.bw = U.w.blick(0.15, 1.45);
    U.l.fwStand(k.L); bild(t, 40); const c = cSt[stehB ^= 1], a = cSt[stehB ^ 1], g = c.getContext("2d"), w = U.cv.width, h = U.cv.height; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } g.clearRect(0, 0, w, h); g.drawImage(cHim, 0, 0, w, Math.min(BH, BU + 4) * h / BH); g.drawImage(U.cv, 0, 0);
    c.style.transition = "none"; c.style.opacity = dauer ? 0 : 1; c.style.zIndex = 1; a.style.zIndex = 0; if (dauer) { void c.offsetWidth; c.style.transition = "opacity " + dauer + "ms ease-in-out"; c.style.opacity = 1; } clearTimeout(stehA); stehA = setTimeout(() => { a.style.opacity = 0; }, dauer + 80);
    /* dauert selbst ein Standbild ewig, bleibt der gezeichnete Himmel */
    requestAnimationFrame(() => { const d = performance.now() - jetzt; bz += (Math.min(d, 4000) - bz) * 0.3; bn++; if (!fest && d > 3500 && ++stehG > 2) aufgeben("langsam"); });
    return true;
  }
  /* dazwischen: Verkehr weiterrechnen und Niederschlag, der höchstens ein Fünftel der Zeit kosten darf */
  if (k.L) { const a = performance.now(); if (t - (k.st || 0) > 90) { k.st = t; U.l.schritt(0.065, k.L, k.cam); } const z = wd; if (z && z.art && tropf < 18) { K.t += 0.05; HI.niederschlag(cVor, cVor.d, t, z); } tropf += (performance.now() - a - tropf) * 0.1; }
  return true;
};
addEventListener("scroll", () => { rollT = performance.now(); }, { passive: true });
const lauf = (t) => {
  raf = 0; if (!laeuft()) return; const f = takt(); if (f < 1) { bild(t, 33); clearTimeout(zeitg); zeitg = setTimeout(weiter, 20000); return; }
  raf = requestAnimationFrame(lauf); if (vor && t - vor < 1000 / (still2() ? 12 : f) - 4) return; const dt = vor ? t - vor : 33; vor = t; try { if (stufe === 2 && stehbild(t)) return; bild(t, Math.min(100, dt)); } catch (e) { console.error(e); if (++fehler > 3) return aufgeben("Fehler: " + (e && e.message)); }
  /* zu langsam (unter etwa 22 Bildern je Sekunde)? Erst gröber zeichnen, dann ohne Schatten und seltener, und wenn das nicht reicht, eine Fassung leichter (leichter). Läuft es wieder gut, einmal versuchsweise feiner.
     Die ersten Sekunden (die App lädt noch) und einzelne Aussetzer zählen nicht */
  bz += (Math.min(dt, 400) - bz) * 0.03; bn++; if (fest || t - lz < 4500) return; if (dt > 400) { if (stufe < 2 && ++hak > 5) leichter(); return; } hak = 0; qs += dt; qn++; if (qn < 45 && (qs < 2500 || qn < 8)) return; const m = qs / qn; qs = qn = 0; if (stufe === 2) return;
  /* deutlich zu langsam (unter 14 Bildern): gleich auf die leichte Fassung; ist die leichte Fassung am unteren Ende immer noch unter 10 Bildern: Standbilder */
  if (m > 72 && !stufe && ++sehr > 1) return leichter();
  if (m > Math.max(stufe ? 66 : 46, 1400 / f)) { gut = 0; if (hoch) hoch = 2; if (qual > (stufe ? 0.42 : 0.5)) { qual = Math.max(stufe ? 0.42 : 0.5, qual * Math.max(0.65, Math.min(0.84, Math.sqrt(36 / m)))); mass(); bild(t, 1); } else if (stufe) { if (m > 100 && ++lahm > 1) leichter(); } else if (!spar) spar = 1; else if (m > 60 && ++lahm > 1) leichter(); }
  else { lahm = 0; if (++gut > 16 && (qual < 1 || spar) && hoch < 2) { gut = 0; hoch = 1; if (spar) spar = 0; else { qual = Math.min(1, qual / 0.8); mass(); bild(t, 1); } } }
};
/* eine Stufe leichter; die App merkt sie sich (O.stufeNeu), damit das Gerät beim nächsten Öffnen gleich richtig anfängt.
   Leicht: die Welt wird neu gebaut, bis dahin bleibt das letzte Bild stehen. Ruhig: dieselbe leichte Welt, nur anders gezeigt */
const leichter = () => { stufe++; lahm = sehr = gut = hoch = 0; spar = hak = 0; lz = performance.now(); if (O && O.stufeNeu) O.stufeNeu(stufe); if (stufe === 1) { qual = 0.7; const u = U; umbau = true; cancelAnimationFrame(raf); raf = 0; auf(u.txt, ++nr).then(() => { umbau = false; }, (e) => { umbau = false; meldung(e); }); } else { stehL = 0; mass(); } };
let umbau = false, sehr = 0, hak = 0, lz = 0, fehler = 0, gut = 0, hoch = 0, bz = 33, bn = 0, bau = 0, neuT = 0; const weiter = () => { if (!raf && laeuft()) { vor = 0; raf = requestAnimationFrame(lauf); } };
const aufgeben = (grund) => { const o = O; ab(); if (o && o.aus) o.aus(grund); };

/* ---------- Aufbauen ---------- */
const ABBRUCH = "anderer Ort", inRuhe = async (G, n) => { for (;;) { const t = performance.now(); let r; do r = G.next(); while (!r.done && r.value !== "warte" && performance.now() - t < 7); if (n !== nr) throw new Error(ABBRUCH); if (r.done) return; await (r.value === "warte" ? pause(16) : luft()); if (n !== nr) throw new Error(ABBRUCH); } };
const wegmit = (u) => { if (!u) return; if (u.cv.parentNode) u.cv.remove(); u.weg = 1; if (u.b) u.b.frei(); u.cv.width = u.cv.height = 1; };
const baue = async (txt, n) => {
  const D = await ladeWelt(JSON.parse(txt)); if (n !== nr) throw new Error(ABBRUCH); await luft(); const kl = klimaVon(D, monat()), w = new Welt3(D, kl, stufe > 0); await inRuhe(w.bauen(), n); const bl = w.blick(); w.blick0 = bl.d / 232; await luft(); if (n !== nr) throw new Error(ABBRUCH);
  const u = { D, w, bl, hz: horizont(D), cv: document.createElement("canvas"), txt }; u.cv.className = "umgw0"; u.cv.width = u.cv.height = 2;
  try { u.b = new Bild3(u.cv, w); u.b.g.getExtension("WEBGL_lose_context"); await inRuhe(u.b.bauen(), n); u.l = new Leben3(w, u.b); { const d = new Date(Date.now() + (letzte && letzte.off || 0) * 1000); u.l.licht = { std: d.getUTCHours() + d.getUTCMinutes() / 60, wt: d.getUTCDay() }; } await inRuhe(u.l.bauen(), n); } catch (e) { wegmit(u); throw e; }
  return u;
};
const zeige = (u) => {
  const alt = U; umbau = false; U = u; wegmit(alt); stehL = 0; lz = performance.now(); hak = qs = qn = 0; buehne.insertBefore(u.cv, cVor); if (stufe && !cSt[0].parentNode) cSt.forEach((c) => buehne.insertBefore(c, cVor)); soll = letzte ? lage(letzte, u.D) : null; wd = null; K.sn = K.na = undefined; fehler = 0;
  Object.assign(K, { x: 0, y: 0, tx: 0, ty: 0, tz: 1, zo: 1, nx: 0, sw: 0, folge: null, mg: null, ne3: null, ri: 1, t: 0, zw: 0, zi: null, hand: 0 }); K.az = mitte((u.D.th || 0) * GRAD); u.l.pz = [22, 34]; u.l.naechst = 14 + Math.random() * 12;
  /* das Handy hat den Grafikspeicher geholt: neu aufbauen, sobald man wieder da ist */
  u.cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (u.weg) return; const neu = () => { if (u.weg || U !== u || !O) return; if (document.hidden) return document.addEventListener("visibilitychange", neu, { once: true }); if (++verl > 4) return aufgeben("Grafik"); auf(u.txt, ++nr).catch(meldung); }; setTimeout(neu, 400); });
  if (UI) knoepfe(); mass(); cancelAnimationFrame(raf); raf = 0; bild(performance.now(), 33); weiter(); bau = Math.round(performance.now() - neuT); if (O.da) O.da(true); text();
};
const auf = async (txt, n) => zeige(await baue(txt, n));
const meldung = (e) => { const m = String(e && e.message || e); if (m === ABBRUCH) return; console.warn("Umgebung:", m); if (/WebGL|Grafik/.test(m)) aufgeben("Grafik"); else if (O && O.fehlt) O.fehlt(m); };
let wo = null, wdh = 0, lade = null;
/* Ort anzeigen: gemerkt oder neu gerechnet. sparen: keinen neuen Ort laden (Datensparmodus). weich: das alte Bild bleibt, bis das neue fertig ist
   (gleiches Wetter, nur genauerer Standort) */
const ort = (la, lo, o = {}) => {
  la = +la; lo = +lo; if (!O || !isFinite(la) || !isFinite(lo) || Math.abs(la) > 84) { verstecke(); wo = null; if (O && O.fehlt) O.fehlt("Pol"); return Promise.resolve(false); }
  if (wo && abstand(la, lo, wo[0], wo[1]) < (U || lade ? NAHBEI : 1) && (U || lade) && !o.neu) return lade || Promise.resolve(true);
  if (!o.weich && wo && abstand(la, lo, wo[0], wo[1]) >= NAHBEI) { verstecke(); letzte = null; } wo = [la, lo]; const n = ++nr; clearTimeout(wdh); neuT = performance.now();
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
    weg += Math.abs(dx) + Math.abs(dy); if (weg < 7) return; if (!P.get(e.pointerId)[2]) { try { el.setPointerCapture(e.pointerId); } catch (x) {} } P.set(e.pointerId, [e.clientX, e.clientY, 1]); K.az -= dx * 0.0052; K.sw = -dx * 0.0052 * 24; K.ruhe = 3.5; K.hand = 1; if (zoom()) K.nx = Math.max(-0.30, Math.min(0.85, K.nx + dy * 0.0042)); weiter();
  });
  const los = (e) => { if (!P.delete(e.pointerId)) return; if (e.type === "pointerup" && weg < 7 && art === "kopf") gross(true); }; el.addEventListener("pointerup", los); el.addEventListener("pointercancel", los);
  el.addEventListener("wheel", (e) => { if (!zoom() || !U) return; e.preventDefault(); K.tz = K.zo = Math.max(0.28, Math.min(2.6, K.zo * Math.exp(e.deltaY * 0.0011))); K.ruhe = Math.max(K.ruhe, 1.5); }, { passive: false });
};

/* ---------- Großes Bild mit Ereignissen ---------- */
let UI = null; const KREUZ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const NEU = (n, k, h) => { const e = document.createElement(n); if (k) e.className = k; if (h != null) e.innerHTML = h; return e; };
const oberflaeche = () => {
  if (UI) return UI; const v = NEU("div", "umgg"), b = NEU("div", "umggb"), o = NEU("div", "umggo"), n = NEU("div"), x = NEU("button", "iconbtn", KREUZ), u = NEU("div", "umggu"), t = NEU("p"), k = NEU("div", "umggk"), q = NEU("small", "", "Karte: © OpenStreetMap-Mitwirkende, © OpenMapTiles, OpenFreeMap. Höhen: © Mapterhorn. Verkehr und Ereignisse sind erfunden.");
  v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", "Umgebung groß"); v.hidden = true; x.type = "button"; x.setAttribute("aria-label", "Schließen"); t.setAttribute("aria-live", "polite"); o.append(n, x); u.append(t, k, q); v.append(b, o, u); document.body.append(v); UI = { v, b, n, x, t, k };
  x.onclick = () => gross(false); griff(b);
  k.addEventListener("click", (e) => { const q = e.target.closest("button"); if (!q || !U) return; const E = U.l.ereignis(q.dataset.e); k.querySelectorAll("button").forEach((y) => y.setAttribute("aria-pressed", y === q && !!E ? "true" : "false")); if (!E) { t.innerHTML = "<b>Geht hier nicht</b><br>In der Nähe ist kein passender Platz dafür."; return; } K.mg = U.l.meld; folge(E); U.l.naechst = Math.max(U.l.naechst, 25); });
  knoepfe(); return UI;
};
const knoepfe = () => { if (U) UI.k.innerHTML = Object.keys(EREIGNISSE).filter((e) => (e !== "zug" || U.l.kette()) && (e !== "schneemann" || (K.sn || 0) > 0.2)).map((e) => '<button type="button" aria-pressed="false" data-e="' + e + '">' + EREIGNISSE[e] + "</button>").join(""); };
const text = () => { if (!UI || art !== "gross") return; UI.t.innerHTML = K.folge ? "<b>" + EREIGNISSE[K.folge.art] + "</b>, nur gespielt" : "<b>Was soll passieren?</b><br>Nur gespielt. Mit den Fingern drehen und zoomen."; };
const kopfzeile = () => { if (!UI || !O || !O.titel) return; const [a, b] = O.titel(); UI.n.textContent = ""; const x = NEU("b"), y = NEU("span"); x.textContent = a; y.textContent = b; UI.n.append(x, y); };
const setz = (a, wohin) => { art = a; wohin.prepend(buehne); Object.assign(K, { nx: 0, tz: 1, tx: 0, ty: 0, folge: null }); mass(); if (U) { cancelAnimationFrame(raf); raf = 0; if (laeuft()) bild(performance.now(), 33); } weiter(); };
let vorher = null, amScroll = "";
const gross = (an) => {
  if (an && (!U || art !== "kopf") || !an && art !== "gross") return; oberflaeche(); UI.v.hidden = !an;
  if (an) { knoepfe(); vorher = document.activeElement; amScroll = document.documentElement.style.overflow; document.documentElement.style.overflow = "hidden"; kopfzeile(); U.l.pz = [13, 20]; setz("gross", UI.b); text(); UI.x.focus({ preventScroll: true }); }
  else { document.documentElement.style.overflow = amScroll; if (U) U.l.pz = [22, 34]; K.ruhe = 0; setz("kopf", O.box); loslassen(); if (vorher && vorher.focus) vorher.focus({ preventScroll: true }); }
  if (O.gross) O.gross(an);
};

/* ---------- Anschluss an die App ---------- */
let wetterK = "";
let RO = null, IO = null, rt = 0; const nachmessen = () => { clearTimeout(rt); rt = setTimeout(() => { if (!O) return; mass(); if (U && laeuft()) { cancelAnimationFrame(raf); raf = 0; bild(performance.now(), 16); } weiter(); }, 90); };
document.addEventListener("visibilitychange", weiter); document.addEventListener("keydown", (e) => { if (e.key === "Escape" && art === "gross") gross(false); }); ruhe.addEventListener && ruhe.addEventListener("change", weiter);
/* geht es auf diesem Gerät überhaupt? */
const kann = () => { try { if (!window.Worker || !window.indexedDB || typeof ResizeObserver === "undefined") return false; const c = document.createElement("canvas"), g = c.getContext("webgl2"); if (!g) return false; const e = g.getExtension("WEBGL_lose_context"), ok = g.getParameter(g.MAX_TEXTURE_SIZE) >= 2048; if (e) e.loseContext(); return ok; } catch (e) { return false; } };
const ab = () => { if (!O) return; if (art === "gross") gross(false); nr++; wkAus("aus"); clearTimeout(wdh); cancelAnimationFrame(raf); raf = 0; if (U) { wegmit(U); U = null; } buehne.remove(); if (RO) RO.disconnect(); if (IO) IO.disconnect(); if (HI) { HI.frei(); HI = null; } const o = O; O = null; wo = null; lade = null; art = "kopf"; if (o.da) o.da(false); };
return {
  v: 1, kann,
  /* o: box (Platz im Kopf), fen (freies Fenster darin), da(an), aus(grund), titel() -> [Ort, Zeile darunter], wfrei() -> freier Bereich der Wandanzeige [x0, y0, x1, y1] */
  start(o) { if (O) return; O = o; art = "kopf"; stufe = Math.max(0, Math.min(2, o.stufe | 0)); qual = stufe ? 0.7 : 1; spar = lahm = sehr = stehG = stehL = 0; umbau = false; buehne.classList.remove("umgst"); o.box.prepend(buehne); const gr = o.griff || o.fen; if (!gr.umg) { gr.umg = 1; griff(gr); } RO = new ResizeObserver(nachmessen); RO.observe(buehne); RO.observe(o.fen); if (window.IntersectionObserver) { IO = new IntersectionObserver((e) => { sichtbar = e[e.length - 1].isIntersecting; weiter(); }, { rootMargin: "-40px 0px 0px 0px" }); IO.observe(o.box); } mass(); },
  ort, ab, gross,
  wetter(d) { const k = JSON.stringify(d); letzte = d; if (U) { soll = lage(d, U.D); if (k !== wetterK) stehNeu(1800); wetterK = k; if (ruhe.matches) { cancelAnimationFrame(raf); raf = 0; weiter(); } } if (art === "gross") kopfzeile(); },
  /* andere Uhrzeit zeigen (Stundenleiste, Zeitraffer): Zeitpunkt in ms, null: jetzt */
  zeit(t) { zeitv = t == null ? null : +t; stehNeu(500); if (ruhe.matches) { cancelAnimationFrame(raf); raf = 0; } weiter(); },
  /* Weitblick im Kopf der Startseite an oder aus */
  weit(an) { weitb = !!an; K.ruhe = 0; K.az = U ? mitte(K.az) : K.az; mass(); if (ruhe.matches && U) { K.wb = weitb ? 1 : 0; K.ne3 = null; cancelAnimationFrame(raf); raf = 0; } if (laeuft()) bild(performance.now(), 1); weiter(); return weitb; },
  /* das Bild, wie es gerade zu sehen ist, als eine Zeichenfläche (zum Teilen), dazu die Stelle des Orts darin */
  foto() { if (!U || !HI) return null; bild(performance.now(), 16); const q = U.cv, c = document.createElement("canvas"), k = q.height / BH; c.width = q.width; c.height = q.height; const g = c.getContext("2d"); g.drawImage(cHim, 0, 0, c.width, Math.min(BH, BU + 4) * k); g.drawImage(q, 0, 0); g.drawImage(cVor, 0, 0, c.width, c.height); return { c, x: CX / BB * c.width, y: CY / BH * c.height }; },
  /* Horizont rundum am Ort (Grad je Himmelsrichtung, 0 = Norden) oder null, solange kein Bild da ist */
  get horizont() { return U ? U.hz : null; }, berg,
  /* Wandanzeige: el = Hintergrund der Wandanzeige oder null */
  wand(el) { if (!O) return; if (art === "gross") gross(false); if (el) { if (!el.umg) { el.umg = 1; griff(el); } setz("wand", el); if (U) U.l.pz = [35, 60]; } else if (art === "wand") { setz("kopf", O.box); if (U) U.l.pz = [22, 34]; } },
  /* 1: Nachtanzeige (steht still), 2: gedimmt (langsam), 0: normal */
  nacht(n) { nacht = +n || 0; weiter(); }, neumessen: nachmessen,
  get da() { return !!U; }, get art() { return art; },
  /* wie flüssig läuft es: ms je Bild im Mittel, Zahl der Bilder, Feinheit, sparsam, Aufbau in ms, Dreiecke in Tausend */
  get stufe() { return stufe; },
  mess: () => ({ st: stufe, ms: Math.round(bz), n: bn, q: +qual.toFixed(2), sp: spar, bau, d: U ? Math.round((U.b.gez || U.b.dreiecke) / 1000) : 0, v: verl }),
  /* für Tests */
  fest(n) { fest = !!n; }, leichter: () => leichter(), pruef: () => ({ U, K, HI, BB, BH, MS, CX, CY, BF, BU, qual, spar, wd, soll, takt: takt(), lauf: !!raf }), bild: (t, dt) => bild(t, dt), lage, gestirn
};
})();
