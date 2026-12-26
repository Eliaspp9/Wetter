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
