/* ============ Zusätzliche Messstationen in Österreich (öffentlich und kostenlos) ============
   Neben GeoSphere (TAWES) gibt es in Österreich viele weitere Stationen der Länder. Eingebunden (geprüft am 1.12.2026):
   - Niederösterreich: Hydrographischer Dienst NÖ (www.noel.gv.at/wasserstand), etwa 110 Stationen mit Lufttemperatur,
     Luftfeuchte und Niederschlag, alle 5 bis 15 Minuten. Mit Breite/Länge, ohne Höhe.
   - Oberösterreich: Hydrographischer Dienst OÖ (hydro.ooe.gv.at), etwa 65 Stationen mit Lufttemperatur, alle 15 Minuten.
     Lage in österreichischen Gauß-Krüger-Koordinaten (M31, Bessel), hier in Breite/Länge umgerechnet. Ohne Höhe.
   - Tirol: Lawinenwarndienst und Hydrographischer Dienst Tirol (static.avalanche.report, Open Data Tirol), etwa 270 Stationen
     mit Temperatur, Luftfeuchte, Wind, Niederschlag und Schneehöhe, alle 10 Minuten. Mit Höhe.
   Fehlende Höhen holt der Server einmal von Open-Meteo (Geländemodell) und merkt sie sich.
   Der Server holt alles alle 10 Minuten (Cron), speichert den aktuellen Stand (xst:now) und für jede volle Stunde die
   Temperatur der letzten 3 Tage (xst:hist). Die App fragt nur die Stationen in ihrer Nähe ab (/bf/xst). */
const NOE = "https://www.noel.gv.at/wasserstand/kidata/maplist/MapList.json";
const OOE = "https://hydro.ooe.gv.at/daten/internet/layers/6/index.json";
const TIR = "https://static.avalanche.report/weather_stations/stations.geojson";
const km = (a, b, c, d) => Math.hypot((c - a) * 111.2, (d - b) * 111.2 * Math.cos((a * Math.PI) / 180));

/* Gauß-Krüger M31 (MGI, Bessel 1841; Mittelmeridian 13°20' östlich, Rechtswert + 450 000 m, Hochwert − 5 000 000 m)
   → Breite/Länge. Der Unterschied MGI zu WGS84 (gut 100 m) wird mit einem festen Versatz für Österreich ausgeglichen. */
function gkM31(E, N) {
  const a = 6377397.155, f = 1 / 299.1528128, e2 = f * (2 - f), ep2 = e2 / (1 - e2), k0 = 1, l0 = (13 + 1 / 3) * Math.PI / 180;
  const x = E - 450000, y = N + 5000000;
  const n = f / (2 - f), A = (a / (1 + n)) * (1 + n * n / 4 + n ** 4 / 64);
  const mu = y / (k0 * A);
  const p = mu + (3 * n / 2 - 27 * n ** 3 / 32) * Math.sin(2 * mu) + (21 * n * n / 16 - 55 * n ** 4 / 32) * Math.sin(4 * mu) + (151 * n ** 3 / 96) * Math.sin(6 * mu) + (1097 * n ** 4 / 512) * Math.sin(8 * mu);
  const s = Math.sin(p), c = Math.cos(p), t = Math.tan(p), N1 = a / Math.sqrt(1 - e2 * s * s), R1 = (a * (1 - e2)) / (1 - e2 * s * s) ** 1.5, C1 = ep2 * c * c, D = x / (N1 * k0);
  const lat = p - ((N1 * t) / R1) * (D * D / 2 - (5 + 3 * t * t + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24 + (61 + 90 * t * t + 298 * C1 + 45 * t ** 4 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = l0 + (D - (1 + 2 * t * t + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * t * t - 3 * C1 * C1 + 8 * ep2 + 24 * t ** 4) * D ** 5 / 120) / c;
  return [(lat * 180) / Math.PI - 0.0002, (lon * 180) / Math.PI + 0.0011];
}

async function getJson(h, u, ms) {
  const r = await h.tfetch(u, ms || 20000);
  if (!r.ok) throw new Error(u.split("/")[2] + " " + r.status);
  return r.json();
}

/* alle Quellen holen und vereinheitlichen: {id, n, la, lo, h, T, RH, HS, t (Unix-Sekunden), src} */
async function fetchAll(h) {
  const out = [], now = Date.now() / 1000;
  const [noe, ooe, tir] = await Promise.all([getJson(h, NOE).catch((e) => { console.error("xst NÖ", e.message); return null; }), getJson(h, OOE).catch((e) => { console.error("xst OÖ", e.message); return null; }), getJson(h, TIR).catch((e) => { console.error("xst Tirol", e.message); return null; })]);
  if (Array.isArray(noe)) {
    const by = {};
    for (const x of noe) {
      if (!x || !x.Stationnumber || !(x.Parameter === "Lufttemperatur" || x.Parameter === "Luftfeuchtigkeit")) continue;
      const v = parseFloat(x.Value), t = Date.parse(x.Timestamp) / 1000, la = +x.Lat, lo = +x.Long;
      if (!isFinite(v) || !isFinite(t) || !(la > 46 && la < 49.2 && lo > 9 && lo < 17.3)) continue;
      const o = (by[x.Stationnumber] = by[x.Stationnumber] || { id: "noe:" + x.Stationnumber, n: x.Stationname, la, lo, h: null, t, src: "NÖ" });
      if (x.Parameter === "Lufttemperatur") { o.T = v; o.t = t; } else o.RH = v;
    }
    for (const o of Object.values(by)) if (o.T != null) out.push(o);
  }
  if (Array.isArray(ooe)) {
    for (const x of ooe) {
      const v = +x.ts_value, t = Date.parse(x.timestamp) / 1000;
      if (!isFinite(v) || !isFinite(t) || !(x.station_carteasting > 0)) continue;
      const [la, lo] = gkM31(+x.station_carteasting, +x.station_cartnorthing);
      if (!(la > 46 && la < 49.2 && lo > 9 && lo < 17.3)) continue;
      out.push({ id: "ooe:" + x.station_no, n: x.station_name, la, lo, h: null, T: v, t, src: "OÖ" });
    }
  }
  if (tir && Array.isArray(tir.features)) {
    for (const f of tir.features) {
      const p = f.properties || {}, c = (f.geometry && f.geometry.coordinates) || [], t = Date.parse(p.date) / 1000;
      if (typeof p.LT !== "number" || !isFinite(t) || !(c[1] > 45.5 && c[1] < 48)) continue;
      out.push({ id: "tir:" + f.id, n: p.name, la: +c[1], lo: +c[0], h: c[2] != null ? +c[2] : null, T: p.LT, RH: typeof p.RH === "number" ? p.RH : undefined, HS: typeof p.HS === "number" ? p.HS : undefined, t, src: "Tirol" });
    }
  }
  /* nur frische Werte (höchstens 2 Stunden alt) und plausible Temperaturen */
  return out.filter((o) => now - o.t < 7200 && o.t - now < 900 && o.T > -45 && o.T < 45);
}

/* fehlende Höhen von Open-Meteo (je Abfrage 100 Punkte), dauerhaft gemerkt */
async function fillElev(h, kv, L) {
  const E = JSON.parse((await kv.get("xst:el")) || "{}");
  const miss = L.filter((o) => o.h == null && E[o.id] == null).slice(0, 300);
  for (let i = 0; i < miss.length; i += 100) {
    const g = miss.slice(i, i + 100);
    try {
      const j = await getJson(h, "https://api.open-meteo.com/v1/elevation?latitude=" + g.map((o) => o.la.toFixed(4)).join(",") + "&longitude=" + g.map((o) => o.lo.toFixed(4)).join(","), 15000);
      (j.elevation || []).forEach((v, k) => { if (v != null && isFinite(v)) E[g[k].id] = Math.round(v); });
    } catch (e) { console.error("xst Höhe", e.message); }
  }
  if (miss.length) await kv.put("xst:el", JSON.stringify(E));
  for (const o of L) if (o.h == null && E[o.id] != null) o.h = E[o.id];
}

export async function xstRun(env) {
  const kv = env.GM, h = { tfetch: (u, ms) => fetch(u, { signal: AbortSignal.timeout(ms || 20000), headers: { "User-Agent": "wetter-app (privat)" } }) };
  const t0 = Date.now(), L = await fetchAll(h);
  if (!L.length) return;
  await fillElev(h, kv, L);
  const r1 = (v) => (v == null ? undefined : Math.round(v * 10) / 10);
  const now = L.map((o) => ({ id: o.id, n: o.n, la: Math.round(o.la * 1e4) / 1e4, lo: Math.round(o.lo * 1e4) / 1e4, h: o.h, T: r1(o.T), RH: r1(o.RH), HS: o.HS, t: Math.round(o.t), src: o.src }));
  await kv.put("xst:now", JSON.stringify({ at: Math.round(t0 / 1000), st: now }), { expirationTtl: 3 * 3600 });
  /* Verlauf: Temperatur zu jeder vollen Stunde (Wert, der höchstens 15 Minuten von der vollen Stunde entfernt gemessen wurde) */
  const H = JSON.parse((await kv.get("xst:hist")) || '{"ts":[],"v":{}}'), hr = Math.round(t0 / 3600000) * 3600;
  if (Math.abs(t0 / 1000 - hr) <= 15 * 60 && !H.ts.includes(hr)) {
    H.ts.push(hr);
    const keep = H.ts.length - 72;
    for (const o of now) { const a = (H.v[o.id] = H.v[o.id] || []); while (a.length < H.ts.length - 1) a.push(null); a.push(Math.abs(o.t - hr) <= 15 * 60 ? o.T : null); }
    for (const id of Object.keys(H.v)) { const a = H.v[id]; while (a.length < H.ts.length) a.push(null); if (keep > 0) a.splice(0, keep); if (a.every((v) => v == null)) delete H.v[id]; }
    if (keep > 0) H.ts.splice(0, keep);
    await kv.put("xst:hist", JSON.stringify(H), { expirationTtl: 4 * 86400 });
  }
  console.log("Zusatzstationen:", now.length, "(NÖ", now.filter((o) => o.src === "NÖ").length + ", OÖ", now.filter((o) => o.src === "OÖ").length + ", Tirol", now.filter((o) => o.src === "Tirol").length + ")", Date.now() - t0, "ms");
}

/* Stationen bis r km um einen Ort (für die App und andere Teile des Servers) */
export async function xstNear(kv, la, lo, r) {
  const j = JSON.parse((await kv.get("xst:now")) || "null");
  if (!j) return [];
  return j.st.map((o) => Object.assign({}, o, { d: km(la, lo, o.la, o.lo) })).filter((o) => o.d <= (r || 50)).sort((a, b) => a.d - b.d);
}

/* Stundenwerte der letzten 3 Tage für eine Station: Map(Unix-Stunde → °C) */
export async function xstSeries(kv, id) {
  const H = JSON.parse((await kv.get("xst:hist")) || "null"), m = new Map();
  if (!H || !H.v[id]) return m;
  H.ts.forEach((t, i) => { const v = H.v[id][i]; if (v != null) m.set(t, v); });
  return m;
}

export async function bfXst(la, lo, kv) {
  const L = await xstNear(kv, la, lo, 50);
  return JSON.stringify({ ok: 1, st: L.slice(0, 12).map((o) => ({ n: o.n, la: o.la, lo: o.lo, h: o.h, T: o.T, RH: o.RH, t: o.t, d: Math.round(o.d * 10) / 10, src: o.src, id: o.id })) });
}
