/* ============ Temperatur am Ort aus allen Messstationen rundherum (Österreich) ============
   Zum Lernen, wie weit die Wettermodelle am Ort danebenliegen, braucht es eine Messung am Ort. Die gibt es fast nie; bis
   23.12.2026 stand dafür die nächste Station (z. B. Linz-Hörsching, 9 km weg). Jetzt: die bis zu 8 besten Stationen von GeoSphere
   (TAWES) bis 45 km und höchstens 300 m höher oder tiefer, auf die Höhe des Orts umgerechnet (Höchstwert und Stunden 0,65 °C,
   Tiefstwert 0,45 °C je 100 m) und gemittelt; Gewicht 1 / (1 + (Entfernung / 4 km)²), 100 m Höhenunterschied zählen wie 2,5 km.
   Verglichen wird mit der Vorhersage genau für den Ort. Die Eigenheiten einer einzelnen Station (Kaltluftsee, freies Feld) mitteln
   sich so heraus.
   Geprüft am 23.12.2026 über 60 Tage (20.10. bis 22.12.), jeweils so, als gäbe es am Ort keine Station:
   - 105 Orte in Oberösterreich: Höchst- und Tiefstwert (1 und 3 Tage vorher) 1,39 statt 1,46 °C daneben.
   - 40 Orte im übrigen Österreich (117 bis 3109 m): 1,61 statt 1,66 °C; bis 700 m 1,47 statt 1,53.
   - 45 Orte, Stunden von morgen: 1,21 statt 1,26 °C. Steht am Ort selbst eine Station, bleibt es gleich gut.
   Weltweit mit Flughäfen (54 geprüft, 15 bis 60 km auseinander) brachte dasselbe nichts, dort bleibt es bei der nächsten. */
const LAP = 0.0065, LAPN = 0.0045;
const inAT = (la, lo) => la >= 46.3 && la <= 49.1 && lo >= 9.4 && lo <= 17.2;
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 16);
const TW = "https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min";

/* die Stationen: [{id, n, km, d (Entfernung samt Höhe), w, dh (Station minus Ort, m)}], beste zuerst; null, wenn es weniger als 2 gibt */
export async function umkreis(h, kv, la, lo, el) {
  if (el == null || !inAT(la, lo)) return null;
  let meta = kv ? JSON.parse((await kv.get("ki:meta")) || "null") : null;
  if (!meta) {
    const m = await (await h.tfetch(TW + "/metadata", 20000)).json();
    meta = (m.stations || []).filter((x) => x.is_active !== false && x.altitude != null).map((x) => [x.id, x.name, +x.lat, +x.lon, +x.altitude]);
    if (kv) await kv.put("ki:meta", JSON.stringify(meta), { expirationTtl: 7 * 86400 });
  }
  const c = Math.cos((la * Math.PI) / 180), C = [];
  for (const x of meta) {
    const km = Math.hypot((x[2] - la) * 111.2, (x[3] - lo) * 111.2 * c), dh = x[4] - el;
    if (km > 45 || Math.abs(dh) > 300) continue;
    const d = km + Math.abs(dh) / 40;
    C.push({ id: x[0], n: x[1], km: Math.round(km * 10) / 10, d: Math.round(d * 10) / 10, w: Math.round(1e4 / (1 + (d / 4) ** 2)) / 1e4, dh: Math.round(dh) });
  }
  return C.length < 2 ? null : C.sort((a, b) => a.d - b.d).slice(0, 8);
}
/* Messwerte dazu, alle 10 Minuten: [{w, dh, T: Map(Zeit → °C)}] */
export async function umkreisT(h, C, start, end) {
  const r = await h.tfetch(TW + "?parameters=TL&station_ids=" + C.map((x) => x.id).join(",") + "&start=" + iso(start) + "&end=" + iso(end), 30000);
  if (!r.ok) throw new Error("TAWES " + r.status);
  const j = await r.json(), ts = (j.timestamps || []).map((t) => Date.parse(t) / 1000), out = [];
  for (const f of j.features || []) {
    const c = C.find((x) => String(x.id) === String(f.properties.station)), v = f.properties.parameters.TL && f.properties.parameters.TL.data;
    if (!c || !v) continue;
    const T = new Map();
    ts.forEach((t, i) => { if (v[i] != null) T.set(t, v[i]); });
    if (T.size) out.push({ w: c.w, dh: c.dh, T });
  }
  return out;
}
/* zur vollen Stunde gemittelt, auf die Höhe des Orts: Map(Zeit → °C); nur, wenn mindestens das halbe Gewicht gemessen hat */
export function umkreisH(Q) {
  const W = Q.reduce((a, q) => a + q.w, 0), S = new Map(), out = new Map();
  for (const q of Q) for (const [t, T] of q.T) { if (t % 3600) continue; const e = S.get(t) || [0, 0]; e[0] += q.w; e[1] += q.w * (T + LAP * q.dh); S.set(t, e); }
  for (const [t, e] of S) if (e[0] >= W / 2) out.set(t, e[1] / e[0]);
  return out;
}
/* Höchst- und Tiefstwert je Ortstag: Map(Tag → [hoch, tief]); day(t): Ortstag der Messung zur Zeit t */
export function umkreisD(Q, day) {
  const W = Q.reduce((a, q) => a + q.w, 0), S = new Map(), out = new Map();
  for (const q of Q) {
    const D = new Map();
    for (const [t, T] of q.T) { const d = day(t); let e = D.get(d); if (!e) D.set(d, (e = [-99, 99, 0])); if (T > e[0]) e[0] = T; if (T < e[1]) e[1] = T; e[2]++; }
    for (const [d, e] of D) if (e[2] >= 130) { const x = S.get(d) || [0, 0, 0]; x[0] += q.w; x[1] += q.w * (e[0] + LAP * q.dh); x[2] += q.w * (e[1] + LAPN * q.dh); S.set(d, x); }
  }
  for (const [d, x] of S) if (x[0] >= W / 2) out.set(d, [x[1] / x[0], x[2] / x[0]]);
  return out;
}
