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
import { wxCode, melder } from "./nass.js";
const NOE = "https://www.noel.gv.at/wasserstand/kidata/maplist/MapList.json";
const OOE = "https://hydro.ooe.gv.at/daten/internet/layers/6/index.json";
const TIR = "https://static.avalanche.report/weather_stations/stations.geojson";
/* Nachbarn und weitere Länder mit offenen, kostenlosen Daten ohne Anmeldung (geprüft am 1.12.2026):
   - Schweiz: MeteoSchweiz SwissMetNet (opendata, data.geo.admin.ch), etwa 160 Stationen, alle 10 Minuten, mit Höhe
   - Slowenien: ARSO (meteo.arso.gov.si), etwa 50 Stationen, alle 30 Minuten, mit Höhe
   - Dänemark: DMI Open Data (opendataapi.dmi.dk, seit 2025 ohne Schlüssel), alle 10 Minuten, ohne Höhe
   - Finnland: FMI Open Data (opendata.fmi.fi), alle 10 Minuten, ohne Höhe */
const CH = "https://data.geo.admin.ch/ch.meteoschweiz.messwerte-aktuell/VQHA80.csv";
const CHM = "https://data.geo.admin.ch/ch.meteoschweiz.messnetz-automatisch/ch.meteoschweiz.messnetz-automatisch_de.csv";
const SI = "https://meteo.arso.gov.si/uploads/probase/www/observ/surface/text/sl/observationAms_si_latest.xml";
const DK = "https://opendataapi.dmi.dk/v2/metObs/collections/observation/items?parameterId=temp_dry&period=latest-hour&limit=5000";
const FI = () => "https://opendata.fmi.fi/wfs?service=WFS&version=2.0.0&request=getFeature&storedquery_id=fmi::observations::weather::simple&bbox=19,59,32,71&parameters=t2m&starttime=" + new Date(Date.now() - 30 * 60000).toISOString().slice(0, 19) + "Z";
/* dazu seit 8.12.2026 (geprüft am 8.12.2026, ohne Anmeldung):
   - Schweden: SMHI Open Data (opendata-download-metobs.smhi.se), etwa 180 Stationen, stündlich, mit Höhe
   - Polen: IMGW-PIB (danepubliczne.imgw.pl), etwa 300 Stationen mit Lufttemperatur, alle 10 Minuten (Zeit in UTC), mit Höhe */
const SE = "https://opendata-download-metobs.smhi.se/api/version/1.0/parameter/1/station-set/all/period/latest-hour/data.json";
const PL = "https://danepubliczne.imgw.pl/api/data/meteo/";
export function parseSE(j) {
  const out = [];
  for (const s of (j && j.station) || []) {
    const v = (s.value || []).filter((x) => x && x.value != null && x.quality !== "R").slice(-1)[0];
    const T = v ? parseFloat(v.value) : NaN, la = +s.latitude, lo = +s.longitude;
    if (!v || !isFinite(T) || !isFinite(la) || !isFinite(lo)) continue;
    out.push({ id: "se:" + s.key, n: String(s.name || s.key).replace(/ (Aut|A|D|Mo)$/, ""), la, lo, h: isFinite(+s.height) ? +s.height : null, T, t: v.date / 1000, src: "SMHI" });
  }
  return out;
}
export function parsePL(j) {
  const out = [];
  for (const s of Array.isArray(j) ? j : []) {
    const T = parseFloat(s.temperatura_powietrza), la = parseFloat(s.lat), lo = parseFloat(s.lon), d = s.temperatura_powietrza_data;
    if (!isFinite(T) || !isFinite(la) || !isFinite(lo) || !d) continue;
    const t = Date.parse(String(d).replace(" ", "T") + "Z") / 1000, U = parseFloat(s.wilgotnosc_wzgledna), hu = s.wilgotnosc_wzgledna_data;
    if (!isFinite(t)) continue;
    const h = parseFloat(s.wysokosc_npm);
    out.push({ id: "pl:" + s.kod_stacji, n: String(s.nazwa_stacji || s.kod_stacji).replace(/(^|[\s-])([^\s-])([^\s-]*)/g, (m, a, b, c) => a + b + c.toLowerCase()), la, lo, h: isFinite(h) ? h : null, T, RH: isFinite(U) && hu === d ? U : undefined, t, src: "IMGW" });
  }
  return out;
}
const csvRow = (l) => l.split(";").map((x) => x.replace(/^"|"$/g, ""));
/* MeteoSchweiz: Messwerte (Kürzel, Zeit JJJJMMTThhmm UTC, tre200s0 = Temperatur, ure200s0 = Feuchte) + Stationsliste */
export function parseCH(now, meta) {
  const M = {}, out = [];
  const ml = meta.split(/\r?\n/), mh = csvRow(ml[0]), iA = mh.findIndex((x) => /^Abk/.test(x)), iH = mh.findIndex((x) => /Stationsh/.test(x)), iLa = mh.findIndex((x) => /Breitengrad/.test(x)), iLo = mh.findIndex((x) => /ngengrad/.test(x) && !/Breiten/.test(x));
  for (const l of ml.slice(1)) { const r = csvRow(l); if (r[iA]) M[r[iA]] = { n: r[0], h: +r[iH], la: +r[iLa], lo: +r[iLo] }; }
  const nl = now.split(/\r?\n/), nh = csvRow(nl[0]), iT = nh.indexOf("tre200s0"), iU = nh.indexOf("ure200s0"), iR = nh.indexOf("rre150z0");
  for (const l of nl.slice(1)) {
    const r = csvRow(l), m = M[r[0]], T = parseFloat(r[iT]);
    if (!m || !isFinite(T) || !isFinite(m.la)) continue;
    const d = r[1], t = Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), +d.slice(8, 10), +d.slice(10, 12)) / 1000, U = parseFloat(r[iU]), P = iR >= 0 ? parseFloat(r[iR]) : NaN;
    out.push({ id: "ch:" + r[0], n: m.n, la: m.la, lo: m.lo, h: isFinite(m.h) ? m.h : null, T, RH: isFinite(U) ? U : undefined, P: isFinite(P) && P >= 0 ? P * 6 : undefined, t, src: "MeteoSchweiz" });
  }
  return out;
}
/* ARSO: je Station ein <metData> mit Name, Lage, Höhe, Zeit (UTC) und Temperatur */
export function parseSI(xml) {
  const out = [], g = (b, k) => { const m = new RegExp("<" + k + ">([^<]*)</" + k + ">").exec(b); return m ? m[1].trim() : ""; };
  for (const b of xml.split("<metData>").slice(1)) {
    const T = parseFloat(g(b, "t")), la = parseFloat(g(b, "domain_lat")), lo = parseFloat(g(b, "domain_lon")), h = parseFloat(g(b, "domain_altitude")), id = g(b, "domain_meteosiId") || g(b, "domain_title");
    const ts = g(b, "tsValid_issued_RFC822"), t = Date.parse(ts) / 1000, RH = parseFloat(g(b, "rh"));
    if (!isFinite(T) || !isFinite(la) || !isFinite(t)) continue;
    out.push({ id: "si:" + id, n: g(b, "domain_longTitle") || g(b, "domain_title"), la, lo, h: isFinite(h) ? h : null, T, RH: isFinite(RH) ? RH : undefined, t, src: "ARSO" });
  }
  return out;
}
/* DMI: GeoJSON, jüngster Wert je Station */
export function parseDK(j) {
  const by = {};
  for (const f of (j && j.features) || []) {
    const p = f.properties || {}, c = (f.geometry && f.geometry.coordinates) || [], t = Date.parse(p.observed) / 1000;
    if (typeof p.value !== "number" || !isFinite(t) || c.length < 2) continue;
    if (!by[p.stationId] || by[p.stationId].t < t) by[p.stationId] = { id: "dk:" + p.stationId, n: "DMI " + p.stationId, la: +c[1], lo: +c[0], h: null, T: p.value, t, src: "DMI" };
  }
  return Object.values(by);
}
/* FMI: einfache WFS-Antwort, jüngster Wert je Ort */
export function parseFI(xml) {
  const by = {};
  for (const b of xml.split("<BsWfs:BsWfsElement").slice(1)) {
    const pos = /<gml:pos>([^<]+)<\/gml:pos>/.exec(b), tm = /<BsWfs:Time>([^<]+)</.exec(b), v = /<BsWfs:ParameterValue>([^<]+)</.exec(b);
    if (!pos || !tm || !v) continue;
    const [la, lo] = pos[1].trim().split(/\s+/).map(Number), T = parseFloat(v[1]), t = Date.parse(tm[1]) / 1000, k = la.toFixed(4) + "," + lo.toFixed(4);
    if (!isFinite(T) || !isFinite(la)) continue;
    if (!by[k] || by[k].t < t) by[k] = { id: "fi:" + k, n: "FMI " + k, la, lo, h: null, T, t, src: "FMI" };
  }
  return Object.values(by);
}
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
  const soft = (p, n) => p.catch((e) => { console.error("xst " + n, e && e.message); return null; });
  const txt = async (u, enc) => { const r = await h.tfetch(u, 20000); if (!r.ok) throw new Error(u.split("/")[2] + " " + r.status); return enc ? new TextDecoder(enc).decode(await r.arrayBuffer()) : r.text(); };
  const [noe, ooe, tir, chN, chM, si, dk, fi, se, pl] = await Promise.all([soft(getJson(h, NOE), "NÖ"), soft(getJson(h, OOE), "OÖ"), soft(getJson(h, TIR), "Tirol"), soft(txt(CH), "CH"), soft(txt(CHM, "windows-1252"), "CH-Liste"), soft(txt(SI), "SI"), soft(getJson(h, DK), "DK"), soft(txt(FI()), "FI"), soft(getJson(h, SE), "SE"), soft(getJson(h, PL), "PL")]);
  for (const [f, a, b] of [[parseCH, chN, chM], [parseSI, si], [parseDK, dk], [parseFI, fi], [parseSE, se], [parsePL, pl]]) {
    if (a == null || (f === parseCH && b == null)) continue;
    try { out.push(...(f === parseCH ? f(a, b) : f(a))); } catch (e) { console.error("xst Auswertung", e && e.message); }
  }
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
  const miss = L.filter((o) => o.h == null && E[o.id] == null).slice(0, 500);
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
  const now = L.map((o) => ({ id: o.id, n: o.n, la: Math.round(o.la * 1e4) / 1e4, lo: Math.round(o.lo * 1e4) / 1e4, h: o.h, T: r1(o.T), RH: r1(o.RH), HS: o.HS, P: r1(o.P), t: Math.round(o.t), src: o.src }));
  await kv.put("xst:now", JSON.stringify({ at: Math.round(t0 / 1000), st: now }), { expirationTtl: 3 * 3600 });
  /* für die Temperaturen auf der Radarkarte zusätzlich alle GeoSphere-Stationen und alle Flughäfen der Welt */
  /* GeoSphere antwortet manchmal zu langsam: dann die Werte vom letzten Durchlauf nehmen (höchstens 30 Minuten alt) */
  let geo = await tawesAll(h, kv).catch((e) => { console.warn("xmap GeoSphere", e && e.message); return null; });
  if (geo && geo.length) await kv.put("xmap:geo", JSON.stringify({ at: Math.round(t0 / 1000), st: geo }), { expirationTtl: 3600 });
  else { const o = JSON.parse((await kv.get("xmap:geo")) || "null"); geo = o && t0 / 1000 - o.at < 1800 ? o.st : []; }
  /* Flughäfen: bei einem Fehler (z. B. abgebrochene Datei, 3-mal in 3 Tagen im Dezember 2026) nach 2 Sekunden noch einmal,
     sonst die Flughäfen vom letzten Durchlauf (höchstens 30 Minuten alt), damit sie nicht für eine Minute von der Karte fehlen */
  let met = await metarAll(h).catch(() => null);
  if (!met) { await new Promise((r) => setTimeout(r, 2000)); met = await metarAll(h).catch((e) => { console.warn("xmap METAR", e && e.message); return null; }); }
  if (!met) {
    try {
      const o = JSON.parse((await kv.get("xmap:now")) || "null");
      met = o && t0 / 1000 - o.at < 1800 ? o.st.concat(o.ap || []).filter((a) => a[6] === "Flughafen").map((a) => ({ id: a[0], n: a[1], la: a[2], lo: a[3], T: a[4], t: a[5], src: a[6], h: a[7], P: a[8] == null ? undefined : a[8], S: a[9], W: a[10] })) : [];
      console.warn("xmap METAR: Flughäfen vom letzten Durchlauf", met.length);
    } catch (e) { met = []; }
  }
  const M = now.concat(geo);
  const seen = new Set(M.map((x) => Math.round(x.la * 50) + ":" + Math.round(x.lo * 35)));
  /* ap: Flughäfen direkt neben einer anderen Station; auf der Karte wären sie doppelt, ihre Wettermeldung zählt aber für „fällt
     gerade etwas?“ (am 25.12.2026 meldete der Flughafen Linz Niesel, der Melder der Station daneben nichts; site/nass.js) */
  const ap = [];
  for (const o of met) if (!seen.has(Math.round(o.la * 50) + ":" + Math.round(o.lo * 35))) M.push(o); else if (o.W != null) ap.push(o);
  /* seit 20.12.2026 dazu: Niederschlag jetzt (mm/h aus den letzten 10 Minuten, null = misst keinen) und ob Schnee
     (Stationen: nach der Temperatur, bis 1 °C; Flughäfen: aus der Wettermeldung), für die Punkte auf der Radarkarte */
  const snowOf = (o) => (o.S != null ? o.S : o.P > 0 && o.T != null && o.T <= 1 ? 1 : 0);
  /* letzter Wert (seit 26.12.2026): gemeldetes Wetter oder Niederschlagsmelder, siehe site/nass.js; null, wo es das nicht gibt */
  const row = (o) => [o.id, o.n, o.la, o.lo, o.T, o.t, o.src, o.h == null ? null : o.h, o.P == null ? null : Math.round(o.P * 10) / 10, snowOf(o), o.W == null ? null : o.W];
  await kv.put("xmap:now", JSON.stringify({ at: Math.round(t0 / 1000), st: M.map(row), ap: ap.map(row) }), { expirationTtl: 3 * 3600 });
  now.push(...geo);
  /* Verlauf: Temperatur zu jeder vollen Stunde der letzten 3 Tage. Jeder Wert kommt in die Stunde, zu der er gemessen
     wurde (höchstens 15 Minuten daneben), egal bei welchem Durchlauf er ankommt (manche Quellen liefern mit 20 bis 40
     Minuten Verspätung; früher wurde nur beim ersten Durchlauf je Stunde gespeichert, dadurch fehlten die meisten). */
  const H = JSON.parse((await kv.get("xst:hist")) || '{"ts":[],"v":{}}'), cur = Math.floor(t0 / 3600000) * 3600;
  let last = H.ts.length ? H.ts[H.ts.length - 1] : cur - 3600;
  while (last < cur) { last += 3600; H.ts.push(last); }
  const keep = H.ts.length - 72;
  if (keep > 0) { H.ts.splice(0, keep); for (const id of Object.keys(H.v)) H.v[id].splice(0, keep); }
  const ix = new Map(H.ts.map((t, i) => [t, i]));
  let put = 0;
  for (const o of now) {
    const slot = Math.round(o.t / 3600) * 3600, i = ix.get(slot);
    if (i == null || Math.abs(o.t - slot) > 15 * 60 || o.T == null) continue;
    const a = (H.v[o.id] = H.v[o.id] || []);
    while (a.length < H.ts.length) a.push(null);
    if (a[i] == null) { a[i] = o.T; put++; }
  }
  for (const id of Object.keys(H.v)) { const a = H.v[id]; while (a.length < H.ts.length) a.push(null); if (a.length > H.ts.length) a.splice(0, a.length - H.ts.length); if (a.every((v) => v == null)) delete H.v[id]; }
  await kv.put("xst:hist", JSON.stringify(H), { expirationTtl: 4 * 86400 });
  const cnt = {};
  for (const o of now) cnt[o.src] = (cnt[o.src] || 0) + 1;
  console.log("Zusatzstationen:", now.length, JSON.stringify(cnt), "Verlauf neu:", put, Date.now() - t0, "ms");
}

/* alle GeoSphere-Stationen (TAWES) mit dem neuesten Wert */
async function tawesAll(h, kv) {
  const meta = JSON.parse((await kv.get("ki:meta")) || "null");
  if (!meta) return [];
  /* ohne Zwischenspeicher abrufen: sonst lieferte Cloudflare stundenlang denselben alten Stand (gesehen am 3.12.2026) */
  const r = await fetch("https://dataset.api.hub.geosphere.at/v1/station/current/tawes-v1-10min?parameters=TL,RR,RRM&station_ids=" + meta.map((x) => x[0]).join(","), { signal: AbortSignal.timeout(40000), cache: "no-store" });
  if (!r.ok) throw new Error("GeoSphere " + r.status);
  const j = await r.json(), ts = j.timestamps || [], t = Date.parse(ts[ts.length - 1]) / 1000, out = [];
  for (const f of j.features || []) {
    const id = String(f.properties.station), m = meta.find((x) => String(x[0]) === id), d = f.properties.parameters.TL && f.properties.parameters.TL.data, v = d && d[d.length - 1];
    if (!m || v == null || !isFinite(t)) continue;
    const rd = f.properties.parameters.RR && f.properties.parameters.RR.data, rr = rd && rd[rd.length - 1];
    /* RRM: Minuten mit Niederschlag in den 10 Minuten (auch feiner Niesel, den der Regenmesser nicht zählt; siehe site/nass.js) */
    const md = f.properties.parameters.RRM && f.properties.parameters.RRM.data, mm = md && md[md.length - 1];
    out.push({ id: "geo:" + id, n: m[1], la: m[2], lo: m[3], h: m[4], T: Math.round(v * 10) / 10, P: rr != null && rr >= 0 ? rr * 6 : undefined, t, src: "GeoSphere", W: melder(mm) });
  }
  return out;
}
/* Niederschlag aus der Wettermeldung eines Flughafens (z. B. „-RA“, „+SHSN“, „FZDZ“): ungefähre Stärke in mm/h für die Farbe
   (leicht 0,5, mäßig 2, stark 6; Niesel ein Viertel davon) und ob Schnee (SN, SG, PL, GS, GR, IC) */
export function metarWx(s) {
  const t = String(s || "").split(/\s+/).find((x) => /(RA|SN|DZ|SG|PL|GS|GR|IC|UP)/.test(x) && !/^(VC|RE)/.test(x));
  if (!t) return null;
  const S = /(SN|SG|PL|GS|GR|IC)/.test(t) ? 1 : 0, base = t[0] === "-" ? 0.5 : t[0] === "+" ? 6 : 2;
  return { P: /DZ/.test(t) && !/(RA|SN)/.test(t) ? base / 4 : base, S };
}
/* alle Flughäfen der Welt (aviationweather.gov, eine Datei, alle paar Minuten neu) */
async function metarAll(h) {
  const r = await h.tfetch("https://aviationweather.gov/data/cache/metars.cache.csv.gz", 25000);
  if (!r.ok) throw new Error("METAR " + r.status);
  const txt = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).text();
  const L = txt.split("\n"), hi = L.findIndex((l) => l.startsWith("raw_text"));
  if (hi < 0) throw new Error("METAR Kopf");
  const H = L[hi].split(","), iS = H.indexOf("station_id"), iT = H.indexOf("observation_time"), iLa = H.indexOf("latitude"), iLo = H.indexOf("longitude"), iC = H.indexOf("temp_c"), iE = H.indexOf("elevation_m"), iW = H.indexOf("wx_string"), now = Date.now() / 1000, out = [];
  for (const l of L.slice(hi + 1)) {
    const c = l.split(","), T = parseFloat(c[iC]), la = +c[iLa], lo = +c[iLo], t = Date.parse(c[iT]) / 1000;
    if (!isFinite(T) || !isFinite(la) || !isFinite(lo) || !isFinite(t) || now - t > 7200) continue;
    const w = metarWx(iW >= 0 ? c[iW] : "");
    out.push({ id: "mt:" + c[iS], n: c[iS], la: Math.round(la * 1e4) / 1e4, lo: Math.round(lo * 1e4) / 1e4, h: iE >= 0 && c[iE] !== "" && isFinite(+c[iE]) ? +c[iE] : null, T, t, src: "Flughafen", P: w ? w.P : iW >= 0 ? 0 : undefined, S: w ? w.S : undefined, W: iW >= 0 ? wxCode(c[iW], c[0]) : null });
  }
  return out;
}

/* Temperaturen für die Radarkarte in einem Ausschnitt: jetzt (xmap:now) oder zu einer vollen Stunde der letzten 3 Tage (xst:hist) */
export async function bfXmap(url, kv) {
  const b = String(url.searchParams.get("b") || "").split(",").map(Number), hr = +url.searchParams.get("h") || 0;
  if (b.length !== 4 || b.some((x) => !isFinite(x))) return JSON.stringify({ ok: 0 });
  const [S, W, N, E] = b, J = JSON.parse((await kv.get("xmap:now")) || "null");
  if (!J) return JSON.stringify({ ok: 0 });
  let st = J.st.filter((o) => o[2] >= S && o[2] <= N && o[3] >= W && o[3] <= E);
  if (hr) {
    const H = JSON.parse((await kv.get("xst:hist")) || "null"), i = H ? H.ts.indexOf(hr) : -1;
    if (i < 0) return JSON.stringify({ ok: 1, h: hr, st: [] });
    st = st.filter((o) => H.v[o[0]] && H.v[o[0]][i] != null).map((o) => [o[0], o[1], o[2], o[3], H.v[o[0]][i], hr, o[6]]);
  }
  /* höchstens 600 Stationen, gleichmäßig verteilt (Raster) */
  if (st.length > 600) {
    const g = new Map(), cs = Math.sqrt(((N - S) * (E - W)) / 600);
    /* Stationen, die gerade Niederschlag messen, zuerst (sie sollen beim Ausdünnen bleiben) */
    if (!hr) st = st.filter((o) => o[8] > 0).concat(st.filter((o) => !(o[8] > 0)));
    for (const o of st) { const k = Math.floor(o[2] / cs) + ":" + Math.floor(o[3] / cs); if (!g.has(k)) g.set(k, o); }
    st = [...g.values()];
  }
  return JSON.stringify({ ok: 1, at: J.at, h: hr || null, st });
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
