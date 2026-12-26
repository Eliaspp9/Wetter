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
