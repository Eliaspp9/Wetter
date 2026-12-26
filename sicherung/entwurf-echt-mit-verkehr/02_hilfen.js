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
