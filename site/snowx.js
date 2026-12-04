/* ============ Schneehöhe außerhalb Österreichs: gemessen, mit Wettermodellen dazwischen ============
   Messungen:
   - Schweiz: MeteoSchweiz, Schneehöhe von Hand gemessen um 7 Uhr (rund 250 Stationen, data.geo.admin.ch), 1 Stunde gemerkt;
   - Deutschland: DWD-Wetterstationen, stündliche Beobachtungen (opendata.dwd.de, nur die nächsten Stationen, 30 Minuten
     gemerkt).
   Rechnung wie in Österreich, nur mit der Mitte aus mehreren Wettermodellen statt dem Schneemodell von GeoSphere:
   - Station ganz in der Nähe (bis 5 km, höchstens 100 m höher oder tiefer): deren Messwert.
   - sonst: Mitte der Wettermodelle am Ort mal dem Verhältnis Messung zu Modell an bis zu 6 Stationen (bis 60 km, höchstens
     300 m höher oder tiefer; je +1 cm, höchstens doppelt so viel).
   Geprüft am 4.12.2026 an 175 Schweizer Stationen unter 2000 m, jeweils ohne die Station selbst: im Mittel 2,5 cm daneben
   (Wettermodelle allein 4,3 cm, die nächste Station allein 3,1 cm). */
import { DWD_POI } from "./dwdpoi.js";
const SN_M = ["icon_d2", "icon_eu", "icon_global", "ecmwf_ifs025", "gfs_seamless", "metno_seamless", "knmi_seamless", "dmi_seamless", "meteoswiss_icon_ch1", "gem_seamless", "jma_seamless"];
const km = (a, b, c, d) => { const r = Math.PI / 180; return 6371 * Math.hypot((d - b) * r * Math.cos(((a + c) / 2) * r), (c - a) * r); };

/* Schweizer Landeskoordinaten (LV95) in Breite und Länge (Näherung von swisstopo, auf etwa 1 m genau) */
export function lv95(E, N) {
  const y = (E - 2600000) / 1e6, x = (N - 1200000) / 1e6;
  const lo = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y * y * y;
  const la = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.014 * x * x * x;
  return [(la * 100) / 36, (lo * 100) / 36];
}
async function chStations(kv, h) {
  const c = await kv.get("snx:ch", { type: "json" });
  if (c && Date.now() / 1000 - c.at < 3600) return c.s;
  try {
    const r = await h.tfetch("https://data.geo.admin.ch/ch.meteoschweiz.messwerte-gesamtschnee-1d/ch.meteoschweiz.messwerte-gesamtschnee-1d_de.json", 15000);
    if (!r.ok) throw new Error("CH " + r.status);
    const j = await r.json(), s = [];
    for (const f of j.features || []) {
      const p = f.properties || {}, g = f.geometry && f.geometry.coordinates, v = +p.value, t = Date.parse(p.reference_ts);
      if (!g || !isFinite(v) || v < 0 || v >= 5000 || !(Date.now() - t < 36 * 3600000)) continue; // 99999 = keine Messung
      const [la, lo] = lv95(g[0], g[1]);
      s.push({ n: p.station_name, la: Math.round(la * 1e4) / 1e4, lo: Math.round(lo * 1e4) / 1e4, h: +p.altitude || null, cm: v, t: Math.round(t / 1000), src: "MeteoSchweiz" });
    }
    await kv.put("snx:ch", JSON.stringify({ at: Math.round(Date.now() / 1000), s }), { expirationTtl: 6 * 3600 });
    return s;
  } catch (e) { return c ? c.s : []; }
}
/* eine DWD-Beobachtungsdatei lesen: Spalte „Schneehöhe“ suchen (nicht Neuschnee), neuester Wert der letzten 36 Stunden */
export function dwdSnow(csv) {
  const L = String(csv).split(/\r?\n/).filter((x) => x.trim());
  if (L.length < 4) return null;
  const H = L.slice(0, 3).map((x) => x.split(";"));
  let col = -1;
  for (let i = 0; i < H[0].length && col < 0; i++) {
    const names = H.map((r) => String(r[i] || "").toLowerCase());
    if (names.some((n) => /(schnee|snow)/.test(n)) && !names.some((n) => /(neu|new|fresh|fall|wasser|water)/.test(n))) col = i;
  }
  if (col < 0) return { col: -1, head: L[0].slice(0, 300) };
  for (const line of L.slice(3)) {
    const c = line.split(";"), d = /^(\d\d)\.(\d\d)\.(\d\d)$/.exec(c[0] || ""), tm = /^(\d\d):(\d\d)$/.exec(c[1] || "");
    if (!d || !tm) continue;
    const v = String(c[col] || "").replace(",", ".").trim();
    if (!v || v === "---" || !isFinite(+v)) continue;
    const t = Date.UTC(2000 + +d[3], +d[2] - 1, +d[1], +tm[1], +tm[2]) / 1000;
    if (Date.now() / 1000 - t > 36 * 3600) return null;
    return { cm: +v, t };
  }
  return null;
}
async function deStations(kv, h, la, lo, el) {
  const near = DWD_POI.map((s) => ({ s, d: km(la, lo, s[2], s[3]) })).filter((o) => o.d <= 60 && (el == null || Math.abs(o.s[4] - el) <= 300)).sort((a, b) => a.d - b.d).slice(0, 6);
  const out = await Promise.all(near.map(async ({ s }) => {
    const k = "snx:dwd:" + s[0];
    let c = await kv.get(k, { type: "json" });
    if (!c || Date.now() / 1000 - c.at > 1800) {
      try {
        const r = await h.tfetch("https://opendata.dwd.de/weather/weather_reports/poi/" + s[0] + "-BEOB.csv", 10000);
        const x = r.ok ? dwdSnow(await r.text()) : null;
        if (x && x.col === -1) { console.log("DWD ohne Schneespalte", s[0], x.head); c = { at: Math.round(Date.now() / 1000), v: null }; }
        else c = { at: Math.round(Date.now() / 1000), v: x };
        await kv.put(k, JSON.stringify(c), { expirationTtl: 6 * 3600 });
      } catch (e) { if (!c) return null; }
    }
    return c && c.v ? { n: s[1], la: s[2], lo: s[3], h: s[4], cm: c.v.cm, t: c.v.t, src: "DWD" } : null;
  }));
  return out.filter(Boolean);
}
export async function bfSnowX(la, lo, el, kv, h) {
  const ck = "snx:o:" + la.toFixed(2) + ":" + lo.toFixed(2);
  const c = await kv.get(ck);
  if (c) return c;
  const inCH = la > 45.7 && la < 47.9 && lo > 5.8 && lo < 10.6, inDE = la > 47.2 && la < 55.2 && lo > 5.8 && lo < 15.2;
  let S = [];
  if (inCH || (la > 45.5 && la < 48.2 && lo > 5.5 && lo < 11)) S = S.concat(await chStations(kv, h));
  if (inDE) S = S.concat(await deStations(kv, h, la, lo, el));
  const near = S.map((s) => ({ s, d: km(la, lo, s.la, s.lo) })).filter((o) => o.d <= 60 && (el == null || o.s.h == null || Math.abs(o.s.h - el) <= 300)).sort((a, b) => a.d - b.d).slice(0, 6);
  let out = { ok: 0 };
  if (near.length) {
    const b = near[0];
    if (b.d <= 5 && (el == null || b.s.h == null || Math.abs(b.s.h - el) <= 100)) {
      out = { ok: 1, cm: b.s.cm, how: "st", st: b.s.n, d: Math.round(b.d * 10) / 10, t: b.s.t, src: b.s.src };
    } else {
      /* Mitte der Wettermodelle am Ort und an den Stationen (jetzt) */
      const P = [{ la, lo, h: el }].concat(near.map((o) => o.s));
      const u = "https://api.open-meteo.com/v1/forecast?latitude=" + P.map((p) => p.la.toFixed(4)).join(",") + "&longitude=" + P.map((p) => p.lo.toFixed(4)).join(",") + "&elevation=" + P.map((p) => (p.h == null ? "nan" : Math.round(p.h))).join(",") + "&hourly=snow_depth&past_days=1&forecast_days=1&timezone=GMT&models=" + SN_M.join(",");
      const r = await h.tfetch(u, 15000);
      if (r.ok) {
        const jj = await r.json(), A = Array.isArray(jj) ? jj : [jj], now = new Date().toISOString().slice(0, 13);
        const med = (x) => {
          const H = x && x.hourly; if (!H) return null;
          const i = H.time.findIndex((t) => t.slice(0, 13) === now); if (i < 0) return null;
          const v = SN_M.map((m) => H["snow_depth_" + m] && H["snow_depth_" + m][i]).filter((q) => q != null && q >= 0).sort((a, b2) => a - b2);
          return v.length ? (v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) * 100 : null;
        };
        const m0 = med(A[0]);
        let sp = 0, sm = 0, n = 0;
        near.forEach((o, i) => { const m = med(A[i + 1]); if (m != null) { sp += m; sm += o.s.cm; n++; } });
        if (m0 != null && n) out = { ok: 1, cm: Math.round(m0 * Math.min(2, (sm + 1) / (sp + 1)) * 10) / 10, how: "mix", n, m0: Math.round(m0 * 10) / 10, src: [...new Set(near.map((o) => o.s.src))].join(" und ") };
      }
    }
  }
  const txt = JSON.stringify(out);
  await kv.put(ck, txt, { expirationTtl: 1800 });
  return txt;
}
