/* ============ Messstationen des Deutschen Wetterdienstes mit Temperatur ============
   Bright Sky nimmt für einen Ort die nächste Station, egal was sie misst. Viele messen nur Regen (in Berlin allein rund 40); die
   Temperatur kommt dann still von einer anderen Station weiter weg (fallback_source_ids). Bis 23.12.2026 hielt der Server deren
   Werte für die der Regenstation: Lage und Höhe stimmten nicht, und das Lernen fand oft gar keine Temperatur.
   Darum hier:
   - dwdNear: Stationen, die wirklich Temperatur messen (Verzeichnis des DWD, rund 500 aktive, eine Woche gemerkt),
   - dwdRows: ihre Stundenwerte über Bright Sky, je Wert mit Blick darauf, von welcher Station er kommt,
   - dwdNow:  die Werte von jetzt der Stationen rundherum (alle 10 bis 30 Minuten neu), für die Temperatur jetzt. */
const TU = "https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/hourly/air_temperature/recent/TU_Stundenwerte_Beschreibung_Stationen.txt";
const BS = "https://api.brightsky.dev/";
export const inDE = (la, lo) => la >= 47.2 && la <= 55.1 && lo >= 5.8 && lo <= 15.1;
const km = (a, b, c, d) => { const r = Math.PI / 180; return 6371 * Math.hypot((d - b) * r * Math.cos(((a + c) / 2) * r), (c - a) * r); };

/* [[Kennung, Name, Breite, Länge, Höhe]] */
async function dwdList(h, kv) {
  const c = kv ? JSON.parse((await kv.get("dwd:tu")) || "null") : null;
  if (c) return c;
  const r = await h.tfetch(TU, 15000);
  if (!r.ok) throw new Error("DWD Stationsliste " + r.status);
  const b = await r.arrayBuffer();
  let t = new TextDecoder("utf-8").decode(b);
  if (t.includes("\ufffd")) t = new TextDecoder("windows-1252").decode(b);
  const min = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10).replace(/-/g, ""), out = [];
  for (const l of t.split("\n")) {
    const m = /^(\d{5}) \d{8} (\d{8})\s+(-?\d+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(.+?)\s{2,}/.exec(l);
    if (m && m[2] >= min) out.push([m[1], m[6].trim(), +m[4], +m[5], +m[3]]);
  }
  if (out.length < 100) throw new Error("DWD Stationsliste leer");
  if (kv) await kv.put("dwd:tu", JSON.stringify(out), { expirationTtl: 7 * 86400 });
  return out;
}
/* Stationen bis max km und höchstens dhm Meter höher oder tiefer; 100 m Höhenunterschied zählen wie per km */
export async function dwdNear(h, kv, la, lo, el, max, dhm, per) {
  if (!inDE(la, lo)) return [];
  const dh = (x) => (el == null ? 0 : Math.abs(x.h - el)), sc = (x) => x.d + (dh(x) * per) / 100;
  return (await dwdList(h, kv)).map((x) => ({ id: x[0], name: x[1], la: x[2], lo: x[3], h: x[4], d: km(la, lo, x[2], x[3]) })).filter((x) => x.d <= max && dh(x) <= dhm).sort((p, q) => sc(p) - sc(q));
}
/* Stationen, die gerade melden (rund 200), aus dem Verzeichnis von Bright Sky; 6 Stunden gemerkt */
export async function dwdFresh(h, kv, la, lo) {
  if (!inDE(la, lo)) return [];
  const ck = "dwf:" + la.toFixed(1) + ":" + lo.toFixed(1), c = kv ? JSON.parse((await kv.get(ck)) || "null") : null;
  let L = c;
  if (!L) {
    const r = await h.tfetch(BS + "sources?lat=" + la.toFixed(1) + "&lon=" + lo.toFixed(1) + "&max_dist=60000", 12000);
    if (!r.ok) return [];
    const by = new Map();
    for (const x of (await r.json()).sources || []) {
      if ((x.observation_type !== "synop" && x.observation_type !== "current") || !x.dwd_station_id || x.height == null || !(Date.now() - Date.parse(x.last_record) < 3 * 3600000)) continue;
      if (!by.has(x.dwd_station_id)) by.set(x.dwd_station_id, { id: x.dwd_station_id, name: x.station_name, la: +x.lat, lo: +x.lon, h: +x.height });
    }
    L = [...by.values()];
    if (kv) await kv.put(ck, JSON.stringify(L), { expirationTtl: 6 * 3600 });
  }
  return L.map((x) => Object.assign({}, x, { d: km(la, lo, x.la, x.lo) })).sort((p, q) => p.d - q.d);
}
/* Stundenwerte einer Station: [{t, T, W, G, R, S (Sekunden), RH, C}]. Temperatur und Feuchte nur von ihr selbst, Wind und Böen von
   höchstens 3 km daneben, Regen 10 km, Sonnenschein 40 km (den misst nur etwa jede dritte) */
export async function dwdRows(h, st, start, end) {
  const r = await h.tfetch(BS + "weather?lat=" + st.la.toFixed(4) + "&lon=" + st.lo.toFixed(4) + "&max_dist=40000&date=" + new Date(start * 1000).toISOString() + "&last_date=" + new Date(end * 1000).toISOString() + "&tz=Etc/UTC", 25000);
  if (!r.ok) throw new Error("Bright Sky " + r.status);
  const j = await r.json(), S = new Map((j.sources || []).map((s) => [s.id, s])), out = [], seen = new Set();
  const from = (x, v) => S.get((x.fallback_source_ids && x.fallback_source_ids[v]) || x.source_id);
  for (const x of j.weather || []) {
    const t = Date.parse(x.timestamp) / 1000;
    if (!isFinite(t) || seen.has(t)) continue;
    const g = (v, m) => { if (x[v] == null) return null; const s = from(x, v); return s && s.observation_type !== "forecast" && (m ? (s.distance || 0) <= m : s.dwd_station_id === st.id) ? x[v] : null; };
    const o = { t, T: g("temperature"), W: g("wind_speed", 3000), G: g("wind_gust_speed", 3000), R: g("precipitation", 10000), S: g("sunshine", 40000), RH: g("relative_humidity"), C: g("cloud_cover", 40000) };
    if (o.S != null) o.S *= 60;
    seen.add(t); out.push(o);
  }
  return out;
}
/* Werte von jetzt an den n nächsten Stationen bis max km, die gerade melden: [{id, n, la, lo, h, d, T, t, P, W}]. T ist null, wo
   nur Regen gemessen wird; P: mm/h aus den letzten 10 Minuten; W: gemeldetes Wetter als Zahl (siehe site/nass.js), null, wo die
   Station keines meldet (das tut nur etwa jede siebte) */
const COND = { dry: 0, fog: 0, rain: 2, sleet: 4, snow: 3, hail: 2, thunderstorm: 6 };
export async function dwdNow(h, kv, la, lo, n, max) {
  const L = (await dwdFresh(h, kv, la, lo)).filter((x) => x.d < max).slice(0, n);
  const A = await Promise.all(L.map(async (x) => {
    try {
      const r = await h.tfetch(BS + "current_weather?dwd_station_id=" + x.id, 8000), w = r.ok ? (await r.json()).weather : null;
      return w ? { id: "dwd:" + x.id, n: x.name, la: x.la, lo: x.lo, h: x.h, d: x.d, T: w.temperature == null ? null : +w.temperature, t: Date.parse(w.timestamp) / 1000,
        P: w.precipitation_10 == null ? null : Math.round(w.precipitation_10 * 60) / 10, W: w.condition in COND ? COND[w.condition] : null } : null;
    } catch (e) { return null; }
  }));
  return A.filter(Boolean);
}
