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
