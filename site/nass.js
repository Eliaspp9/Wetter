/* ============ Fällt rund um den Ort gerade etwas? (seit 26.12.2026) ============
   Anlass: Am 25.12.2026 nieselte es bei Linz stundenlang, oben in der App stand nur „Bewölkt“. Feinen Nieselregen aus tiefen
   Wolken sieht das Radar nicht (die Strahlen gehen darüber hinweg), und die Regenmesser zählen erst ab 0,1 mm. Gemeldet haben
   ihn aber der Flughafen Linz und die Niederschlagsmelder in Wels und Kremsmünster.
   Darum zählen für „jetzt“ alle Messungen bis 60 km rund um den Ort:
   - Flughäfen der ganzen Welt: gemeldetes Wetter (Niesel, Regen, Schnee, gefrierend). Automatische Stationen, die Niederschlag
     gar nicht erkennen können (AO1, „//“, PWINO), zählen nicht (geprüft: 0 von 1282 solcher Meldungen nannten Niederschlag),
   - Österreich: Niederschlagsmelder aller GeoSphere-Stationen (RRM, Minuten mit Niederschlag je 10 Minuten),
   - Deutschland: Stationen des DWD (gemeldetes Wetter oder Regenmesser),
   - andere Stationen: nur der Regenmesser.
   Je näher und je ähnlicher in der Höhe, desto mehr zählt eine Messung. Ein nasser Melder ist ein sicheres Zeichen, ein
   trockener nur ein halbes (er übersieht feinen Niesel in 10 bis 60 % der Fälle), ein leerer Regenmesser noch weniger.
   Die App rechnet damit zusammen mit Radar und allen Wettermodellen aus, wie wahrscheinlich es gerade nass ist (nsP in
   index.html; dort stehen auch die Prüfergebnisse). */
const S = 15, HS = 450, R = 60, W0 = 0.3, DRY = 0.6, DRYG = 0.35, FG = 1.3, TAU = 45;
const km = (a, b, c, d) => Math.hypot((c - a) * 111.2, ((((d - b) % 360) + 540) % 360 - 180) * 111.2 * Math.cos((a * Math.PI) / 180));

/* Wetter in der Meldung eines Flughafens als Zahl: 0 trocken, 1 Niesel, 2 Regen, 3 Schnee, 4 Schneeregen, 5 gefrierend,
   6 Gewitter mit Regen; null: diese Station kann Niederschlag nicht melden. „In der Nähe“ (VC), „vorhin“ (RE) und vom Wind
   aufgewirbelter Schnee (BL, DR) zählen nicht. */
export function wxCode(wx, raw) {
  const t = String(wx || "").trim().split(/\s+/).filter((x) => x && !/^[-+]?(VC|RE|BL|DR)/.test(x)).join(" ");
  if (!/RA|DZ|SN|SG|PL|GR|GS|UP/.test(t)) return /\b(AO1|PWINO)\b|\sAUTO\s(.*\s)?\/\/\s/.test(String(raw || "")) ? null : 0;
  if (/FZ(RA|DZ|UP)/.test(t)) return 5;
  const s = /SN|SG|PL|GS/.test(t), n = /RA|DZ|UP|GR/.test(t);
  if (/TS/.test(t) && n) return 6;
  return s && n ? 4 : s ? 3 : /RA|UP|GR/.test(t) ? 2 : 1;
}
/* Niederschlagsmelder als Zahl: 10 + Minuten (10 bis 20) */
export const melder = (m) => (m == null || !(m >= 0) ? null : 10 + Math.min(10, Math.round(m)));

/* L: Stationen wie in xmap:now ([Kennung, Name, Breite, Länge, °C, Zeit, Quelle, Höhe, mm/h, Schnee, W]); W siehe wxCode und
   melder. he: Höhe des Orts. Ergebnis: a und b (nasser und trockener Anteil der Messungen, zusammen unter 1; ohne nahe Messung
   beide klein), dz/sn/fz (Anteil Niesel, Schnee, gefrierend an den nassen), N: die nächsten nassen Stationen
   [Name, km, Art f/m/r, W oder mm/h, Minuten alt] */
export function nass(la, lo, he, L, now = Date.now() / 1000) {
  let w = 0, v = 0, dz = 0, sn = 0, fz = 0, n = 0, t = 0;
  const N = [];
  for (const o of L) {
    const d = km(la, lo, o[2], o[3]);
    if (!(d <= R)) continue;
    const age = (now - o[5]) / 60, W = o[10], P = o[8];
    if (!(age < 75) || age < -15) continue;
    let y, g, k, c;
    if (W != null && W < 10) {
      y = W >= 1 || P > 0; g = FG; k = "f";
      c = W === 1 || (W === 2 && P === 0) ? "dz" : W === 5 ? "fz" : W === 3 ? "sn" : "";
    } else if (W != null) {
      const m = W - 10;
      y = m > 0 || P > 0; g = !y ? DRY : m >= 5 || P > 0 ? 1 : 0.8; k = "m";
      c = !(P > 0) ? "dz" : o[4] != null && o[4] <= 0.5 ? "sn" : "";
    } else if (P != null) {
      y = P > 0; g = y ? 1 : DRYG; k = "r"; c = o[4] != null && o[4] <= 0.5 ? "sn" : "";
    } else continue;
    const dh = he != null && o[7] != null ? he - o[7] : 0;
    g *= Math.exp(-d / S) * Math.exp(-((dh / HS) ** 2)) * Math.exp(-Math.max(0, age - 10) / TAU);
    if (g < 0.002) continue;
    w += g; n++; if (o[5] > t) t = o[5];
    if (!y) continue;
    v += g;
    if (c === "dz") dz += g; else if (c === "sn") sn += g; else if (c === "fz") fz += g;
    N.push([g, o[1], d, k, k === "r" ? P : W, age]);
  }
  if (!n) return null;
  const r3 = (x) => Math.round(x * 1000) / 1000;
  N.sort((p, q) => q[0] - p[0]);
  return { a: r3(v / (w + W0)), b: r3((w - v) / (w + W0)), n, t: Math.round(t), dz: v ? r3(dz / v) : 0, sn: v ? r3(sn / v) : 0, fz: v ? r3(fz / v) : 0,
    N: N.slice(0, 3).map((x) => [x[1], Math.round(x[2]), x[3], x[4], Math.max(0, Math.round(x[5]))]) };
}
