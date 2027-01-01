/* ============ Jetzt-Korrektur und eigene Treffer-Kontrolle (Temperatur) ============
   1. Messung am Ort: die passendste Station in der Nähe und ähnlicher Höhe (höchstens 150 m Unterschied):
      - Österreich: GeoSphere TAWES bis 25 km (alle 10 Minuten),
      - Deutschland: DWD über Bright Sky bis 30 km (stündlich; nur Stationen, die Temperatur messen, siehe site/dwdst.js),
      - sonst weltweit: Flughafen (METAR) bis 40 km.
      Der Höhenunterschied wird mit 0,65 °C je 100 m ausgeglichen.
   2. /bf/vf: Die App schickt höchstens alle 3 Stunden ihre fertige Stundenvorhersage (Temperatur, 48 Stunden, vor den
      Korrekturen) für den Ort. Gemerkt 4 Tage (KV vf3:<Ort>; neu begonnen am 23.12.2026, weil die Vorhersage ab da anders
      gemischt wird – die alten Fehler hätten sonst die neue Mischung ein zweites Mal ausgebessert).
   3. /bf/now: liefert die letzte Messung (für die Jetzt-Korrektur in der App) und den gelernten typischen Fehler der eigenen
      Vorhersage je Vorlauf (0–5, 6–17, 18–29, 30–47 Stunden), aus dem Vergleich der gemerkten Vorhersagen mit der Messung.
      Vorsichtig: bei wenigen Vergleichen nur ein Teil (n / (n + 24)), höchstens 2,5 °C.
      Seit 23.12.2026 zählt, wie nah die Station ist (c: 1 bis 1 km, 0 ab 8 km; 100 m Höhenunterschied wie 2,5 km). Geprüft an
      7 Orten in Oberösterreich, deren eigene Station nicht verwendet wurde (nächste andere 10 bis 31 km weg): die Vorhersage an
      diese eine Station anzugleichen machte sie schlechter als gar nicht (1 bis 2 Stunden voraus 0,70 statt 0,62 °C daneben).
      Mit der Temperatur aus allen Stationen rundherum (site/tnow.js, dieselbe wie oben in der App) wird es besser: 0,52 °C.
      Also: Station am Ort und frisch → ihr Wert, sonst der aus tnow.js; fehlt der, die Station weiter weg nur im Anteil q.
      Eigener typischer Fehler und Wind nur im Anteil c.
      Seit 23.12.2026 zieht die App davon nur die Hälfte ab und nur bis 30 Stunden voraus: die neue Mischung passt sich selbst
      schon an die letzten 2 Tage an (geprüft an 30 Stationen, 3 Wochen: ganz abgezogen wird es am nächsten Tag schlechter,
      1,40 statt 1,30 °C; halb am besten). Dazu ae: wie weit die eigene Vorhersage je Vorlauf wirklich danebenlag (°C, mit der
      halben Ausbesserung) – danach richtet sich, wie viel Kachelmann in den nächsten 24 Stunden zählt.
      Seit 25.12.2026 auch der Sonnenschein der letzten Stunde (S: Anteil 0 bis 1, ts: ihr Ende, sw: wie stark er zählt): von der Station,
      wenn sie ihn misst, sonst vom Satelliten. Damit sieht die App, ob sich der Hochnebel hält oder die Sonne früher durchkommt als
      gedacht. Geprüft an 26 Stationen, 175 Tage: Sonnenschein der nächsten Stunde 14 statt 20 % daneben, zwei Stunden voraus 17 statt
      20 %, drei Stunden 18 statt 19 %, danach nichts mehr. Eine Station rund 85 km weg zählt noch halb so viel, der Satellit etwas
      mehr als die Hälfte.
      Seit 1.1.2027 dazu der gemessene Sonnenschein jeder schon vergangenen Stunde des Tages (sd: {t0: Ende der ersten Stunde, v: Sekunden
      je Stunde oder null, q: Quellen}) und der laufenden (sp: [Zeit, Sekunden seit der vollen Stunde]), siehe sunDay. Vorher zählte die
      App auch für vergangene Stunden die Vorhersage: bei unerwartet sonnigem Wetter standen mittags 2 statt rund 5 Sonnenstunden da. */
import { xstNear, xstSeries } from "./xst.js";
import { metarArea, metarHist } from "./metar.js";
import { bfTn } from "./tnow.js";
import { dwdFresh, dwdRows, inDE } from "./dwdst.js";
import { satSun } from "./skprev.js";
import { sunH } from "./lernen.js";
const km = (a, b, c, d) => Math.hypot((c - a) * 111, (d - b) * 111 * Math.cos((a * Math.PI) / 180));
const isoM = (t) => new Date(t * 1000).toISOString().slice(0, 16);
const BK = [6, 18, 30, 48];
const bucket = (lead) => BK.findIndex((x) => lead < x);

export async function elev(h, kv, la, lo) {
  const k = "el:" + la.toFixed(2) + ":" + lo.toFixed(2);
  const c = kv ? await kv.get(k) : null;
  if (c != null) return +c;
  const r = await h.tfetch("https://api.open-meteo.com/v1/elevation?latitude=" + la.toFixed(4) + "&longitude=" + lo.toFixed(4), 8000);
  const j = r.ok ? await r.json() : null, v = j && Array.isArray(j.elevation) ? +j.elevation[0] : null;
  if (v != null && isFinite(v) && kv) await kv.put(k, String(v), { expirationTtl: 30 * 86400 });
  return v;
}

/* Stundenwerte der letzten 72 Stunden an der passendsten Station: {st:{n,d,h,src}, pts: Map(unix-Stunde → °C, auf die Höhe des Orts umgerechnet), last:{t,T}} */
async function stationSeries(h, kv, la, lo, el) {
  const end = Math.floor(Date.now() / 600000) * 600, start = end - 72 * 3600, adj = (T, hs) => T + 0.0065 * (hs - el), sc = (o) => o.d + Math.abs(o.h - el) / 15;
  /* DWD-Stationen in ähnlicher Höhe, die gerade melden (siehe site/dwdst.js), die passendste zuerst */
  const DE = inDE(la, lo) ? (await dwdFresh(h, kv, la, lo).catch(() => [])).filter((x) => x.d <= 30 && Math.abs(x.h - el) <= 150).sort((p, q) => sc(p) - sc(q)) : [];
  const fromDE = async () => {
    for (const s of DE.slice(0, 2)) {
      const pts = new Map();
      let last = null, sun = null;
      const so = new Map();
      for (const x of (await dwdRows(h, s, start, end)).sort((p, q) => p.t - q.t)) if (x.T != null) { const v = adj(x.T, s.h); pts.set(x.t, v); last = { t: x.t, T: v, RH: x.RH, W: x.W }; if (x.S != null) { sun = { t: x.t, S: Math.min(1, x.S / 3600) }; so.set(x.t, Math.min(3600, x.S)); } }
      if (pts.size >= 12 && last && last.t > Date.now() / 1000 - 4 * 3600) return { st: { n: s.name, d: s.d, h: s.h, src: "DWD" }, pts, last, sun, so };
    }
    return null;
  };
  if (la >= 46.3 && la <= 49.1 && lo >= 9.4 && lo <= 17.2) {
    /* Landes-Stationen (NÖ, OÖ, Tirol): wenn eine näher und in ähnlicherer Höhe liegt als die beste GeoSphere-Station
       und schon genug Stundenwerte gesammelt sind, wird sie genommen (siehe unten) */
    const XS = kv ? (await xstNear(kv, la, lo, 25).catch(() => [])).filter((o) => o.h != null && Math.abs(o.h - el) <= 150) : [];
    const xb = XS.sort((p, q) => p.d + Math.abs(p.h - el) / 15 - (q.d + Math.abs(q.h - el) / 15))[0];
    let meta = kv ? JSON.parse((await kv.get("ki:meta")) || "null") : null;
    if (!meta) {
      const m = await (await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min/metadata", 20000)).json();
      meta = (m.stations || []).filter((x) => x.is_active !== false && x.altitude != null).map((x) => [x.id, x.name, +x.lat, +x.lon, +x.altitude]);
      if (kv) await kv.put("ki:meta", JSON.stringify(meta), { expirationTtl: 7 * 86400 });
    }
    const b = meta.map((x) => ({ x, d: km(la, lo, x[2], x[3]) })).filter((o) => o.d <= 25 && Math.abs(o.x[4] - el) <= 150).sort((p, q) => p.d + Math.abs(p.x[4] - el) / 15 - (q.d + Math.abs(q.x[4] - el) / 15))[0];
    /* an der Grenze zu Deutschland: passt eine DWD-Station deutlich besser, zuerst die */
    if (DE.length && sc(DE[0]) + 3 < Math.min(xb ? sc(xb) : 99, b ? sc({ d: b.d, h: b.x[4] }) : 99)) { const S = await fromDE().catch(() => null); if (S) return S; }
    if (xb && (!b || xb.d + Math.abs(xb.h - el) / 15 < b.d + Math.abs(b.x[4] - el) / 15)) {
      const raw = await xstSeries(kv, xb.id), pts = new Map();
      for (const [u, v] of raw) pts.set(u, adj(v, xb.h));
      if (pts.size >= 12) return { st: { n: xb.n, d: xb.d, h: xb.h, src: xb.src }, pts, last: { t: xb.t, T: adj(xb.T, xb.h), RH: xb.RH != null ? xb.RH : null } };
    }
    if (b) {
      const j = await (await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min?parameters=TL,RF,FF,SO&station_ids=" + b.x[0] + "&start=" + isoM(start) + "&end=" + isoM(end), 25000)).json();
      const P = (j.features && j.features[0] && j.features[0].properties.parameters) || {}, TL = (P.TL && P.TL.data) || [], RF = (P.RF && P.RF.data) || [], FF = (P.FF && P.FF.data) || [], pts = new Map();
      let last = null;
      /* zur letzten Temperatur auch Luftfeuchte und Wind (Mittel der letzten 30 Minuten, km/h) */
      (j.timestamps || []).forEach((t, i) => { const u = Date.parse(t) / 1000; if (TL[i] == null) return; const v = adj(TL[i], b.x[4]); const ff = [i, i - 1, i - 2].map((k) => FF[k]).filter((x) => x != null); last = { t: u, T: v, RH: RF[i] != null ? RF[i] : null, W: ff.length ? (ff.reduce((a, x) => a + x, 0) / ff.length) * 3.6 : null }; if (u % 3600 === 0) pts.set(u, v); });
      /* Sonnenschein der letzten 60 Minuten */
      const SO = (P.SO && P.SO.data) || [];
      let k = SO.length - 1, sun = null;
      while (k >= 5 && SO[k] == null) k--;
      if (k >= 5) { const Q = SO.slice(k - 5, k + 1); if (Q.every((v) => v != null)) sun = { t: Date.parse(j.timestamps[k]) / 1000, S: Math.min(1, Q.reduce((a, v) => a + v, 0) / 3600) }; }
      if (pts.size >= 12) return { st: { n: b.x[1], d: b.d, h: b.x[4], src: "GeoSphere" }, pts, last, sun };
    }
  }
  /* außerhalb Österreichs: Zusatzstationen (Schweiz, Slowenien, Dänemark, Finnland), wenn eine passt und genug Stundenwerte da sind */
  if (kv && !(la >= 46.3 && la <= 49.1 && lo >= 9.4 && lo <= 17.2)) {
    const XS = (await xstNear(kv, la, lo, 25).catch(() => [])).filter((o) => o.h != null && Math.abs(o.h - el) <= 150).sort((p, q) => p.d + Math.abs(p.h - el) / 15 - (q.d + Math.abs(q.h - el) / 15));
    for (const xb of XS.slice(0, 2)) {
      const raw = await xstSeries(kv, xb.id), pts = new Map();
      for (const [u, v] of raw) pts.set(u, adj(v, xb.h));
      if (pts.size >= 12) return { st: { n: xb.n, d: xb.d, h: xb.h, src: xb.src }, pts, last: { t: xb.t, T: adj(xb.T, xb.h) } };
    }
  }
  if (DE.length) { const S = await fromDE().catch((e) => { console.warn("Messung DWD", e && e.message); return null; }); if (S) return S; }
  /* Flughafen: erst welche es gibt (letzte Stunden), dann die besten zwei einzeln über 3 Tage (siehe site/metar.js) */
  const bb = [la - 0.4, lo - 0.6, la + 0.4, lo + 0.6].map((x) => x.toFixed(2)).join(",");
  const by = new Map();
  for (const x of await metarArea(h.tfetch, bb, 3, 12000)) {
    if (!x || typeof x.elev !== "number" || typeof x.lat !== "number" || by.has(x.icaoId)) continue;
    const d = km(la, lo, x.lat, x.lon);
    if (d > 40 || Math.abs(x.elev - el) > 150) continue;
    by.set(x.icaoId, { id: x.icaoId, n: x.name || x.icaoId, d, h: x.elev, ob: [] });
  }
  const C = [...by.values()].sort((p, q) => p.d + Math.abs(p.h - el) / 15 - (q.d + Math.abs(q.h - el) / 15)).slice(0, 2);
  for (const x of await metarHist(h.tfetch, C.map((o) => o.id), 72, 12000)) { const o = by.get(x.icaoId); if (o && typeof x.temp === "number" && typeof x.obsTime === "number") o.ob.push([x.obsTime, x.temp]); }
  const b = C.filter((o) => o.ob.length >= 24)[0];
  if (!b) return null;
  const pts = new Map();
  let last = null;
  b.ob.sort((p, q) => p[0] - q[0]).forEach(([t, T]) => { const v = adj(T, b.h), hr = Math.round(t / 3600) * 3600; if (Math.abs(hr - t) <= 1200) pts.set(hr, v); last = { t, T: v }; });
  return { st: { n: String(b.n).replace(/,.*$/, ""), d: b.d, h: b.h, src: "Flughafen" }, pts, last };
}

/* Sonnenschein je Stunde seit Mitternacht (Ortszeit) an der nächsten GeoSphere-Station, die ihn misst (bis 30 km, höchstens 150 m
   Höhenunterschied: im Winter liegt die eine oft unter dem Hochnebel und die andere darüber). {n, d, so: Map(Ende der Stunde → Sekunden),
   sp: [Zeit, Sekunden seit der vollen Stunde] oder null, sun: die letzten 60 Minuten} */
async function sunAT(h, kv, la, lo, el, start) {
  if (!(la >= 46.3 && la <= 49.1 && lo >= 9.4 && lo <= 17.2)) return null;
  const meta = kv ? JSON.parse((await kv.get("ki:meta")) || "null") : null;
  if (!meta) return null;
  const sc = (o) => o.d + Math.abs(o.x[4] - el) / 15, C = meta.map((x) => ({ x, d: km(la, lo, x[2], x[3]) })).filter((o) => o.d <= 30 && Math.abs(o.x[4] - el) <= 150).sort((p, q) => sc(p) - sc(q)).slice(0, 4);
  if (!C.length) return null;
  const end = Math.floor(Date.now() / 600000) * 600;
  const r = await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min?parameters=SO&station_ids=" + C.map((o) => o.x[0]).join(",") + "&start=" + isoM(start + 600) + "&end=" + isoM(end), 8000);
  if (!r.ok) throw new Error("GeoSphere " + r.status);
  return sunTen(await r.json(), C);
}
/* aus den 10-Minuten-Werten (Sekunden, Ende des Abschnitts) die Stunden; die erste Station in der Reihe C, die wirklich meldet */
export function sunTen(j, C) {
  const T = (j.timestamps || []).map((t) => Date.parse(t) / 1000), by = new Map((j.features || []).map((f) => [String(f.properties.station), (f.properties.parameters.SO || {}).data || []]));
  for (const o of C) {
    const D = by.get(String(o.x[0]));
    if (!D) continue;
    const M = new Map();
    D.forEach((v, i) => { if (v != null && v >= 0) M.set(T[i], Math.min(600, v)); });
    const last = Math.max(0, ...M.keys()), so = new Map();
    /* meldet sie gerade nicht oder fehlt viel, die nächste */
    if (M.size < 0.7 * T.length || last < Date.now() / 1000 - 5400) continue;
    const sum = (a, b) => { let s = 0, n = 0; for (let t = a + 600; t <= b; t += 600) if (M.has(t)) { s += M.get(t); n++; } return [s, n]; };
    for (let u = Math.ceil(T[0] / 3600) * 3600; u <= last; u += 3600) { const [s, n] = sum(u - 3600, u); if (n >= 5) so.set(u, Math.min(3600, Math.round((s * 6) / n))); }
    const h0 = Math.floor(last / 3600) * 3600, [ps, pn] = sum(h0, last), [ls, ln] = sum(last - 3600, last);
    return { n: o.x[1], d: o.d, so, sp: last > h0 && pn === (last - h0) / 600 ? [last, Math.round(ps)] : null, sun: ln === 6 ? { t: last, S: Math.min(1, ls / 3600) } : null };
  }
  return null;
}
/* Station und Satellit je Stunde zusammen: bis 3 km zählt nur die Station, weiter weg beide, die Station nach ihrer Entfernung
   (0,62 bis 0,3; der Satellit 0,4, wie oben); fehlt eines, das andere. ergibt {t0, v, q: 1 Station + 2 Satellit} oder null */
export function sunDay(A, M, start, now) {
  const v = [], t0 = Math.ceil((start + 1) / 3600) * 3600;
  let q = 0;
  for (let u = t0; u <= now; u += 3600) {
    const a = A && A.so.has(u) ? A.so.get(u) : null, b = M && M.has(u) ? M.get(u) : null, w = A ? 0.62 - 0.32 * Math.min(1, A.d / 30) : 0;
    if (a != null && (b == null || A.d <= 3)) { v.push(Math.round(a)); q |= 1; }
    else if (a != null) { v.push(Math.round((w * a + 0.4 * b) / (w + 0.4))); q |= 3; }
    else if (b != null) { v.push(Math.min(3600, Math.round(b))); q |= 2; }
    else v.push(null);
  }
  while (v.length && v[v.length - 1] == null) v.pop();
  return v.length ? { t0, v, q } : null;
}

const pk = (la, lo) => la.toFixed(2) + ":" + lo.toFixed(2);

export async function bfNow(la, lo, h, kv) {
  const ck = "now:" + pk(la, lo);
  if (kv) { const c = await kv.get(ck); if (c) return c; }
  const el = await elev(h, kv, la, lo);
  let out = { ok: 0 };
  const nowS = Date.now() / 1000;
  /* Temperatur jetzt aus allen Stationen rundherum (höchstens 15 Minuten alt), wenn es welche gibt */
  let sun = null, dist = 99;
  /* Sonnenschein heute: nur ab Sonnenaufgang (sonst gibt es nichts zu zählen); Mitternacht nach der Ortszeit aus der Länge, mit 2 Stunden Luft */
  const d0 = Math.floor((nowS + lo * 240) / 86400) * 86400 - lo * 240, start = Math.floor(d0 / 3600) * 3600 - 7200;
  let light = false;
  for (let t = d0; t <= nowS && !light; t += 1800) light = sunH(la, lo, t) > 0;
  const satP = light ? satSun(h, la, lo, 1, 5000).catch((e) => { console.warn("Satellit jetzt", e && e.message); return null; }) : Promise.resolve(null);
  const atP = light && el != null ? sunAT(h, kv, la, lo, el, start).catch((e) => { console.warn("Sonne Station", e && e.message); return null; }) : Promise.resolve(null);
  let so = null;
  const around = async () => { try { const o = JSON.parse(await bfTn(la, lo, kv, h)); return o && o.ok && o.n && Date.now() / 1000 - o.at < 900 ? o : null; } catch (e) { return null; } };
  if (el != null) {
    const S = await stationSeries(h, kv, la, lo, el).catch((e) => { console.error("Messung", e && e.message); return null; });
    if (S && S.sun) { sun = S.sun; dist = S.st.d; }
    /* DWD: die Sonne kann von einer Station bis 40 km weiter kommen, darum zählt sie etwas weniger */
    if (S && S.so && S.so.size) so = { n: S.st.n, d: S.st.d + 10, so: S.so, sp: null };
    if (S && S.last) {
      /* eigene Treffer-Kontrolle: gemerkte Vorhersagen gegen die Messung */
      const V = kv ? JSON.parse((await kv.get("vf3:" + pk(la, lo))) || "[]") : [], now = Date.now() / 1000;
      /* zusätzlich nach Tageszeit getrennt (tagsüber 8 bis 18 Uhr Ortszeit oder nachts): im Winter liegt die Vorhersage
         z. B. am Nachmittag oft zu warm, in der Nacht weniger (gesehen Ende November 2026: nachmittags +1 °C) */
      const tz = Math.round(lo / 15) * 3600, part = (u) => { const hh = new Date((u + tz) * 1000).getUTCHours(); return hh >= 8 && hh < 18 ? 1 : 0; };
      const se = BK.map(() => 0), sn = BK.map(() => 0), pe = [0, 0, 0, 0, 0, 0, 0, 0], pn = [0, 0, 0, 0, 0, 0, 0, 0];
      for (const s of V) s.T.forEach((v, i) => { const u = s.h0 + i * 3600, o = S.pts.get(u); if (v == null || o == null || u > now) return; const b = bucket(i); if (b < 0) return; se[b] += v - o; sn[b]++; const k = b * 2 + part(u); pe[k] += v - o; pn[k]++; });
      const c = Math.max(0, Math.min(1, 1 - (S.st.d + Math.abs(S.st.h - el) / 40 - 1) / 7)), shrink = (e, n) => (n >= 12 ? Math.round(c * Math.max(-2.5, Math.min(2.5, e / (n + 24))) * 100) / 100 : 0);
      const bias = se.map((e, b) => shrink(e, sn[b])), bp = pe.map((e, k) => (pn[k] >= 12 ? shrink(e, pn[k]) : bias[k >> 1]));
      const ae = BK.map(() => 0);
      for (const s of V) s.T.forEach((v, i) => { const u = s.h0 + i * 3600, o = S.pts.get(u); if (v == null || o == null || u > now) return; const b = bucket(i); if (b < 0) return; ae[b] += Math.abs(v - o - (i < 30 ? bp[b * 2 + part(u)] / 2 : 0)); });
      out = { ok: 1, ae: ae.map((x, b) => (sn[b] >= 12 ? Math.round((x / sn[b]) * 100) / 100 : null)), st: { n: S.st.n, d: Math.round(S.st.d * 10) / 10, h: S.st.h, src: S.st.src }, el, T: Math.round(S.last.T * 10) / 10, t: S.last.t, b: bias, nb: sn, bk: BK, bp, tz, c: Math.round(c * 100) / 100 };
      const o = c < 0.5 || now - S.last.t > 2700 ? await around() : null;
      if (o) { out.T = Math.round(o.T * 10) / 10; out.t = o.at; out.tn = o.n; }
      out.q = o || c >= 0.5 ? 1 : Math.round(c * 100) / 100;
      /* Luftfeuchte und Wind an derselben Station (für die Jetzt-Korrektur in der App), wenn gemessen */
      if (S.last.RH != null && S.last.RH > 0 && S.last.RH <= 100) out.RH = Math.round(S.last.RH);
      if (S.last.W != null && S.last.W >= 0 && S.last.W < 200) out.W = Math.round(S.last.W * 10) / 10;
      if (out.RH != null || out.W != null) out.t2 = S.last.t;
    } else {
      /* keine Station in ähnlicher Höhe: wenigstens die Temperatur aus den Stationen rundherum */
      const o = await around();
      if (o) out = { ok: 1, st: null, el, T: Math.round(o.T * 10) / 10, t: o.at, tn: o.n, b: [0, 0, 0, 0], nb: [0, 0, 0, 0], bk: BK, bp: [0, 0, 0, 0, 0, 0, 0, 0], ae: [null, null, null, null], c: 0, q: 1 };
    }
  }
  /* auch dort, wo es keine Messstation gibt (out.ok 0): der Satellit reicht dafür */
  if (light) {
    const A = (await atP) || so, D = sunDay(A, await satP, start, nowS);
    if (A && A.sun && !sun) { sun = A.sun; dist = A.d; }
    if (D) { out.sd = D; if (D.q & 1) D.n = A.n; }
    if (A && A.sp && A.d <= 20 && nowS - A.sp[0] < 3600) out.sp = A.sp;
  }
  /* nur, wenn die Sonne hoch genug steht (jetzt oder in der letzten Stunde) */
  if (out.ok && sunH(la, lo, nowS + 1800) >= 0.12) {
    /* die Station zählt am Ort 0,62, 30 km weiter noch 0,3; der Satellit 0,4 */
    if (sun && nowS - sun.t < 7200 && dist < 30) { out.S = Math.round(sun.S * 100) / 100; out.ts = sun.t; out.sw = Math.round((0.62 - 0.32 * Math.min(1, dist / 30)) * 100) / 100; }
    else {
      const M = await satP;
      let t = 0;
      if (M) for (const k of M.keys()) if (k > t) t = k;
      if (t && nowS - t < 7200) { out.S = Math.round(Math.min(1, M.get(t) / 3600) * 100) / 100; out.ts = t; out.sw = 0.4; }
    }
  }
  const txt = JSON.stringify(out);
  if (kv) await kv.put(ck, txt, { expirationTtl: 600 });
  return txt;
}

export async function bfVf(la, lo, url, kv) {
  const h0 = +url.searchParams.get("h0"), T = String(url.searchParams.get("T") || "").split(",").slice(0, 48).map((x) => (x === "" ? null : Math.round(+x * 10) / 10));
  const now = Date.now() / 1000;
  if (!kv || !(h0 % 3600 === 0 && Math.abs(h0 - now) < 2 * 3600) || T.length < 12 || T.some((x) => x != null && !(x > -80 && x < 60))) return JSON.stringify({ ok: 0 });
  const k = "vf3:" + pk(la, lo), V = JSON.parse((await kv.get(k)) || "[]");
  if (V.length && V[V.length - 1].h0 > h0 - 3 * 3600) return JSON.stringify({ ok: 1, skip: 1 });
  const keep = V.filter((s) => s.h0 > now - 4 * 86400);
  keep.push({ h0, T });
  await kv.put(k, JSON.stringify(keep), { expirationTtl: 5 * 86400 });
  return JSON.stringify({ ok: 1 });
}
