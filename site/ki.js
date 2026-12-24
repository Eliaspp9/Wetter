import { iemHist, metarHist } from "./metar.js";
import { elev } from "./verify.js";
import { dwdNear, dwdRows, inDE } from "./dwdst.js";
import { brGet, brPut, BRV } from "./vor.js";
import { umkreis, umkreisT, umkreisH, umkreisD } from "./umkreis.js";
import { SUNK, sunH, sunF, sunVal, sunSer, sunRows, sunNeu, sunFit } from "./lernen.js";
import { satSun } from "./skprev.js";
/* ============ KI-Vorhersage: alle Wettermodelle und Ensembles, selbstlernend zusammengesetzt (morgen bis Tag 16, weltweit) ============
   Neu gemacht am 23.12.2026. Für einen Ort:
   1. Vorhersage von 13 Einzelmodellen (die weltweiten, die 2-km-Modelle für Mitteleuropa, die KI-Modelle AIFS und AICON) und
      von rund 9 Ensembles (jeweils das Mittel vieler Rechenläufe, darunter die KI-Ensembles von ECMWF und Google), stündlich,
      über Open-Meteo.
   2. Lernen aus den letzten 4 Wochen an der passendsten Messstation (Entfernung und Höhe): Österreich GeoSphere TAWES,
      Deutschland DWD über Bright Sky, überall sonst auf der Welt der nächste Flughafen bis 60 km (Archiv der Wettermeldungen der
      Iowa State University). Gelernt wird, was jedes Modell und jedes Ensemble 1, 2 … 7 Tage vorher gesagt hat (Open-Meteo
      „Previous Runs“), gegen die Messung. Je Modell und Vorlauf: typischer Fehler von Höchst- und Tiefstwert und je Tageszeit,
      wie stark es sonst streut, wie weit die Regenmenge (oder nass/trocken) und die Sonnenstunden danebenlagen.
   3. Zusammensetzen je Tag: Temperatur aus den 8 bis 14 besten (Gewicht 1 / Streuung²), Höchst- und Tiefstwert aus Tageswerten und
      Stundenverlauf gemittelt; dazu der Stundenverlauf selbst. Regen aus allen Einzelmodellen, Sonnenstunden aus den 3 besten,
      je an die Messung angeglichen. Ab Tag 8 (dafür gibt es keine Prüfung) mit den Werten von Tag 7, abgeschwächt.
   Geprüft am 23.12.2026, jeweils nur mit den Tagen davor gelernt (Höchst-/Tiefstwert, Fehler im Mittel in °C):
   - 30 Stationen in Österreich, 84 Tage. Vorher: 8 Modelle, dazu 6 Ensembles, die fälschlich mit dem Fehler des Einzelmodells
     ausgebessert wurden (die Mittel rechnen viel gröber; das war schlechter als ganz ohne Ensembles).
        Tag 2: 1,27 statt 1,55, Tag 3: 1,38 statt 1,64, Tag 4: 1,53 statt 1,88, Tag 5: 1,75 statt 2,00, Tag 6: 1,97 statt 2,16,
        Tag 7: 2,21 statt 2,41. Stundenwerte 9 bis 10 % genauer als der gestreckte Verlauf von ECMWF. Regen je Tag: Tag 2: 1,10
        statt 1,18 mm, Tag 3: 1,21 statt 1,30 (ohne Ensemble-Mittel, die sind zu oft ein bisschen nass). Sonnenstunden: Tag 2:
        1,6 statt 3,0, Tag 4: 1,8 statt 3,1, Tag 6: 2,1 statt 3,4 (im Hochnebel sagen alle zu viel Sonne).
   - 42 Flughäfen auf allen Kontinenten, 53 Tage. Vorher zählten dort alle gleich, ohne Lernen.
        Tag 1: 0,83 statt 1,09, Tag 2: 0,90 statt 1,17, Tag 3: 0,98 statt 1,25, Tag 4: 1,09 statt 1,36, Tag 5: 1,24 statt 1,51,
        Tag 6: 1,40 statt 1,67, Tag 7: 1,60 statt 1,83.
   - Orte neben der Station (24 Orte, gelernt nur an der nächsten anderen Station, 10 bis 70 km weg): der typische Fehler gilt dort
     nur noch zum Teil und wird mit der Entfernung immer weniger abgezogen, dafür zählen mehr Modelle (nah, siehe bfKI).
        Tag 2: 1,42 statt 1,62, Tag 3: 1,49 statt 1,69, Tag 4: 1,64 statt 1,90, Tag 5: 1,81 statt 2,03, Tag 6: 2,03 statt 2,17,
        Tag 7: 2,23 statt 2,41.
   Geprüft und nicht genommen, weil es nichts brachte (42 Flughäfen, Unterschied unter 1 %): die KI-Modelle von NOAA (AIGFS, AIGEFS,
   HGEFS), andere Gewichte, Vorwissen über die Modelle von anderen Orten.
   Google WeatherNext 3 (seit September 2026) hat noch kein Archiv älterer Vorhersagen: der Server merkt sich seine Vorhersage
   einmal am Tag je Station (KV w3:) und nimmt es dazu, sobald es dort 8 Tage geprüft ist.
   Sonnenschein seit 25.12.2026 je Stunde aus allen Modellen, an der Messung gelernt (site/lernen.js), bis Tag 7; ohne Messung am
   Satelliten, also fast weltweit. Geprüft an 26 Stationen in Österreich, 207 Tage (Sommer / Herbst / Winter), Tagessumme gegen „die 3
   besten mit Faktor“: 3 Tage vorher 1,8 / 1,7 / 1,4 statt 2,3 / 2,0 / 1,6 Stunden daneben, 5 Tage vorher 2,2 / 2,3 / 1,8 statt 2,6 / 2,4 /
   1,9. Das Tagessymbol stimmt 3 Tage vorher an 55 bis 58 % der Tage statt an 42 bis 52 %.
   Ohne Messstation in der Nähe: alle weltweiten Modelle, mit ihrem üblichen Fehler auf der ganzen Welt (PRI; an der jeweils
   anderen Hälfte der 42 Flughäfen geprüft: Tag 2: 1,06 statt 1,17, Tag 4: 1,22 statt 1,36, Tag 7: 1,66 statt 1,83). */
/* [Kennung bei Open-Meteo, Name, 1: nur Europa, 2: nur außerhalb] */
const DET = [
  ["ecmwf_ifs", "ECMWF IFS"], ["ecmwf_aifs025_single", "ECMWF AIFS (KI-Modell)"], ["icon_seamless", "DWD ICON"], ["gfs_seamless", "NOAA GFS"],
  ["meteofrance_seamless", "Météo-France"], ["ukmo_seamless", "UK Met Office"], ["gem_seamless", "Kanada GEM"], ["jma_seamless", "Japan JMA"],
  ["dwd_aicon_global_native", "DWD AICON (KI-Modell)"], ["icon_eu", "DWD ICON-EU", 1], ["meteoswiss_icon_ch2", "MeteoSchweiz ICON-CH2", 1],
  ["chmi_aladin_central_europe_2km", "ČHMÚ Aladin", 1], ["italia_meteo_arpae_icon_2i", "ItaliaMeteo ICON-2I", 1]];
const WN3 = "google_weathernext3_ensemble_mean";
const ENM = [
  ["ecmwf_aifs_europe_ensemble_mean", "ECMWF AIFS-Ensemble (KI)", 1], ["ecmwf_ifs_europe_ensemble_mean", "ECMWF-Ensemble", 1],
  ["ecmwf_aifs025_ensemble_mean", "ECMWF AIFS-Ensemble (KI)", 2], ["ecmwf_ifs025_ensemble_mean", "ECMWF-Ensemble", 2],
  ["google_weathernext2_ensemble_mean", "Google WeatherNext 2 (KI)"], [WN3, "Google WeatherNext 3 (KI)"],
  ["meteoswiss_icon_ch2_ensemble_mean", "MeteoSchweiz-Ensemble", 1], ["dwd_icon_eu_eps_ensemble_mean", "DWD-ICON-EU-Ensemble", 1],
  ["dwd_icon_eps_ensemble_mean", "DWD-ICON-Ensemble"], ["ncep_gefs025_ensemble_mean", "NOAA-Ensemble"],
  ["cmc_gem_geps_ensemble_mean", "Kanada-Ensemble"], ["ukmo_global_ensemble_mean_20km", "UK-Met-Office-Ensemble"]];
/* üblicher Fehler auf der ganzen Welt (42 Flughäfen, 90 Tage): [Höchstwert: typischer Fehler, Streuung, Tiefstwert: ebenso] für
   1, 3, 5 und 7 Tage vorher. Nur für Orte ohne Messstation in der Nähe; an der jeweils anderen Hälfte der Orte geprüft: Tag 2: 1,06
   statt 1,17 °C, Tag 4: 1,22 statt 1,36, Tag 7: 1,66 statt 1,83 daneben */
const AIE = [[-0.96, 1.5, 0.21, 1.82], [-1.02, 1.63, 0.31, 1.93], [-1.08, 1.89, 0.42, 2.17], [-1.18, 2.3, 0.49, 2.45]], IFE = [[-0.77, 1.49, -0.2, 1.9], [-0.88, 1.69, -0.19, 2.04], [-0.99, 1.98, -0.15, 2.28], [-1.49, 2.43, 0.04, 2.59]];
const PRI = {
  ecmwf_ifs: [[-0.55, 1.37, -0.2, 1.69], [-0.59, 1.58, -0.28, 1.83], [-0.66, 1.96, -0.39, 2.16], [-1.02, 2.74, -0.35, 2.7]],
  ecmwf_aifs025_single: [[-0.76, 1.41, 0.37, 1.77], [-0.86, 1.55, 0.35, 1.85], [-0.88, 1.83, 0.33, 2.12], [-0.86, 2.33, 0.22, 2.45]],
  icon_seamless: [[-0.33, 1.24, 0.07, 1.71], [-0.31, 1.54, 0.03, 1.93], [-0.32, 2.05, -0.1, 2.31]],
  gfs_seamless: [[-0.17, 1.71, 0.74, 2.51], [-0.04, 1.94, 1.23, 2.46], [-0.11, 2.33, 1.09, 2.75], [-0.01, 2.93, 0.81, 3.11]],
  meteofrance_seamless: [[-0.66, 1.81, 0.49, 1.96], [-0.78, 2.08, 0.54, 2.21]],
  ukmo_seamless: [[-0.61, 1.51, 0.22, 2.15], [-0.73, 1.8, 0.32, 2.32], [-0.64, 2.25, 0.19, 2.6]],
  gem_seamless: [[-0.43, 1.6, -1.67, 2.5], [-0.55, 1.91, -1.62, 2.65], [-0.57, 2.27, -1.74, 2.95], [-0.44, 2.74, -1.94, 3.36]],
  jma_seamless: [[-0.96, 1.89, 1.1, 2.31], [-0.92, 2.1, 1.14, 2.4], [-0.94, 2.44, 1.08, 2.67], [-0.84, 2.96, 0.96, 3.08]],
  dwd_aicon_global_native: [[-0.4, 1.15, 0.14, 1.68], [-0.24, 1.51, 0.2, 1.94], [-0.12, 2.15, 0.15, 2.42]],
  google_weathernext2_ensemble_mean: [[-1.37, 1.46, -0.07, 1.83], [-1.41, 1.59, 0.01, 1.93], [-1.43, 1.84, 0.13, 2.14], [-1.47, 2.24, 0.21, 2.43]],
  ecmwf_aifs025_ensemble_mean: AIE, ecmwf_aifs_europe_ensemble_mean: AIE, ecmwf_ifs025_ensemble_mean: IFE, ecmwf_ifs_europe_ensemble_mean: IFE,
  dwd_icon_eps_ensemble_mean: [[-0.63, 1.33, 0.26, 1.72], [-1.08, 1.72, 0.46, 1.98]],
  ncep_gefs025_ensemble_mean: [[-0.83, 1.84, 0.96, 2.4], [-0.91, 2.03, 0.96, 2.5], [-1.03, 2.31, 0.97, 2.69], [-1.09, 2.75, 0.96, 2.94]],
  cmc_gem_geps_ensemble_mean: [[-0.77, 1.77, -1.13, 2.44], [-0.88, 1.96, -1.1, 2.61], [-1.04, 2.26, -1.09, 2.81], [-1.16, 2.67, -1.04, 3.06]],
  ukmo_global_ensemble_mean_20km: [[-0.87, 1.55, -0.25, 2.19], [-0.9, 1.74, -0.13, 2.3], [-0.91, 2.02, -0.07, 2.46], [-0.95, 2.48, 0.13, 2.76]]};
/* üblicher Fehler für einen Vorlauf (Tage), dazwischen gemittelt; Form wie beim Gelernten: {h: [Fehler, Streuung], l, e, B} */
function priOf(m, lead) {
  const P = PRI[m];
  if (!P) return null;
  const x = (Math.max(1, Math.min(7, lead)) - 1) / 2, i = Math.floor(x), a = P[Math.min(i, P.length - 1)], b = P[Math.min(i + 1, P.length - 1)], q = a.map((v, k) => v + (b[k] - v) * (x - i));
  return { h: [q[0], q[1]], l: [q[2], q[3]], e: (q[1] + q[3]) / 2, B: Array.from({ length: 24 }, (_, h) => (q[0] + q[2]) / 2 + ((q[0] - q[2]) / 2) * Math.cos(((h - 15) / 12) * Math.PI)) };
}
const isEU = (la, lo) => la > 30 && la < 72 && lo > -25 && lo < 45;
const pickM = (L, eu) => L.filter((x) => !x[2] || (x[2] === 1) === eu);
const LW = 28;
/* Ensembles mit allen Läufen: für die Spanne (±) und die Regenwahrscheinlichkeit */
const ENS = { ecmwf_ifs025: 1, gfs025: 1, icon_seamless: 1, gem_global: 1, ukmo_global_ensemble_20km: 1, ecmwf_aifs025: 1 };
async function ensDaily(h, la, lo) {
  const r = await h.tfetch("https://ensemble-api.open-meteo.com/v1/ensemble?latitude=" + la + "&longitude=" + lo + "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&forecast_days=16&timezone=auto&models=" + Object.keys(ENS).join(","), 25000);
  if (!r.ok) throw new Error("ensemble " + r.status);
  const J = await r.json(), D = J.daily || {}, E = {};
  for (const k of Object.keys(D)) {
    const m = /^(temperature_2m_max|temperature_2m_min|precipitation_sum)(?:_member\d+)?_(.+?)(?:_ensemble)?$/.exec(k);
    /* die Antwort nennt manche Ensembles anders als die Anfrage */
    const id = m && ({ ncep_gefs025: "gfs025", icon_seamless_eps: "icon_seamless" }[m[2]] || m[2]);
    if (!m || !ENS[id] || !Array.isArray(D[k])) continue;
    const e = (E[id] = E[id] || { time: D.time || [], hi: [], lo: [], p: [] }), f = m[1] === "temperature_2m_max" ? "hi" : m[1] === "temperature_2m_min" ? "lo" : "p";
    e[f].push(D[k]);
  }
  return E;
}
/* Diese eine Abfrage zählt bei Open-Meteo wie 73 (siehe site/omk.js). Neue Läufe gibt es alle 6 bis 12 Stunden: je Ort 8 Stunden
   merken (gebraucht für die Spanne ± ab übermorgen und die Regenwahrscheinlichkeit ab Tag 8, beides nach Datum abgelesen) */
async function ensMem(h, kv, la, lo) {
  const k = "kie:" + la.toFixed(2) + ":" + lo.toFixed(2);
  if (kv) { const c = await kv.get(k); if (c) return JSON.parse(c); }
  const E = await ensDaily(h, la, lo);
  if (kv && Object.keys(E).length >= 3) await kv.put(k, JSON.stringify(E), { expirationTtl: 8 * 3600 });
  return E;
}
const OM = "https://api.open-meteo.com/v1/forecast", OE = "https://ensemble-api.open-meteo.com/v1/ensemble", PR = "https://previous-runs-api.open-meteo.com/v1/forecast";
const km = (a, b, c, d) => { const r = Math.PI / 180; return 6371 * Math.hypot((d - b) * r * Math.cos(((a + c) / 2) * r), (c - a) * r); };
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const g5 = (v) => (Math.round(v * 20) / 20).toFixed(2);
const dPlus = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);

/* Messstationen für einen Ort, die passendste zuerst (höchstens 3): Entfernung, 100 m Höhenunterschied zählen wie 10 km, ein
   Flughafen gilt wie 5 km weiter weg (nur ganze Grad, keine Sonnenstunden, Regenmengen nur in den USA). [{src, id, name, la, lo, h, d}] */
async function pickSt(h, kv, la, lo, el) {
  const L = [];
  /* Österreich: zuerst der Ort selbst mit allen Stationen rundherum (src „am“, siehe site/umkreis.js); d: die nächste davon */
  let am = null;
  try { const C = await umkreis(h, kv, la, lo, el); if (C) am = { src: "am", id: la.toFixed(2) + "_" + lo.toFixed(2), name: C[0].n, la, lo, h: el, d: C[0].d, km: C[0].km, k: C.length, C: C.map((x) => [x.id, x.w, x.dh]) }; } catch (e) { console.warn("KI Umkreis", e && e.message); }
  if (la >= 46.3 && la <= 49.1 && lo >= 9.4 && lo <= 17.2) {
    try {
      let meta = kv ? JSON.parse((await kv.get("ki:meta")) || "null") : null;
      if (!meta) {
        const m = await (await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min/metadata", 20000)).json();
        meta = (m.stations || []).filter((x) => x.is_active !== false && x.altitude != null).map((x) => [x.id, x.name, +x.lat, +x.lon, +x.altitude]);
        if (kv) await kv.put("ki:meta", JSON.stringify(meta), { expirationTtl: 7 * 86400 });
      }
      for (const x of meta) { const d = km(la, lo, x[2], x[3]); if (d <= 30) L.push({ src: "at", id: String(x[0]), name: x[1], la: x[2], lo: x[3], h: x[4], d }); }
    } catch (e) { console.warn("KI Stationen AT", e && e.message); }
  }
  if (inDE(la, lo)) {
    try { for (const x of await dwdNear(h, kv, la, lo, el, 40, 500, 10)) L.push(Object.assign({ src: "de" }, x)); } catch (e) { console.warn("KI Stationen DE", e && e.message); }
  }
  /* weltweit: Flughäfen, die zuletzt gemeldet haben (alle 10 Minuten gesammelt, siehe site/xst.js) */
  try {
    const X = kv ? JSON.parse((await kv.get("xmap:now")) || "null") : null;
    for (const o of (X && X.st) || []) {
      if (!/^mt:[A-Z][A-Z0-9]{3}$/.test(o[0]) || Math.abs(o[2] - la) > 0.6) continue;
      const d = km(la, lo, o[2], o[3]);
      if (d <= 60) L.push({ src: "mt", id: o[0].slice(3), name: "Flughafen " + o[0].slice(3), la: o[2], lo: o[3], h: o[7], d });
    }
  } catch (e) { console.warn("KI Stationen weltweit", e && e.message); }
  const dh = (o) => (el == null || o.h == null ? 0 : Math.abs(o.h - el)), sc = (o) => o.d + dh(o) / 10 + (o.src === "mt" ? 5 : 0), near = L.filter((o) => dh(o) <= 500);
  return (near.length ? near : L.filter((o) => o.d <= 15)).sort((p, q) => sc(p) - sc(q)).slice(0, am ? 2 : 3).reduce((a, x) => (a.push(x), a), am ? [am] : []);
}
/* Messwerte der Station: {pts: [{t (Ende), T, R (mm), N (Meldungen mit Niederschlag, wenn es keine Mengen gibt), S (Sonne in
   Sekunden)}], per: Werte je Stunde} */
async function obsPts(h, st, days) {
  const end = new Date(Math.floor(Date.now() / 3600000) * 3600000), start = new Date(end.getTime() - days * 86400000), iso = (d) => d.toISOString().slice(0, 16);
  if (st.src === "am") {
    /* Temperatur aus allen Stationen, Regen und Sonne von der nächsten */
    const C = st.C.map((x) => ({ id: x[0], w: x[1], dh: x[2] })), Q = await umkreisT(h, C, start.getTime() / 1000, end.getTime() / 1000);
    if (Q.length < 2) return null;
    const o = await obsPts(h, { src: "at", id: C[0].id }, days).catch(() => null);
    return { pts: ((o && o.pts) || []).map((p) => ({ t: p.t, T: null, R: p.R, S: p.S })), per: 6, Q };
  }
  if (st.src === "at") {
    const j = await (await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min?parameters=TL,RR,SO&station_ids=" + st.id + "&start=" + iso(start) + "&end=" + iso(end), 30000)).json();
    const P = (j.features && j.features[0] && j.features[0].properties.parameters) || {}, g = (k) => (P[k] && P[k].data) || [], TL = g("TL"), RR = g("RR"), SO = g("SO");
    return { pts: (j.timestamps || []).map((t, i) => ({ t: Date.parse(t) / 1000, T: TL[i], R: RR[i] != null && RR[i] >= 0 ? RR[i] : null, S: SO[i] })), per: 6 };
  }
  if (st.src === "de") {
    const pts = await dwdRows(h, st, start.getTime() / 1000, end.getTime() / 1000);
    return pts.filter((x) => x.T != null).length >= 200 ? { pts, per: 1 } : null;
  }
  const o = (await iemHist(h.tfetch, [st.id], days)).get(st.id);
  if (!o || o.T.size < 200) return null;
  return { pts: [...new Set([...o.T.keys(), ...o.N.keys(), ...(o.P ? o.P.keys() : [])])].sort((a, b) => a - b).map((t) => ({ t, T: o.T.has(t) ? o.T.get(t) : null, R: o.P && o.P.has(t) ? o.P.get(t) : null, N: !o.P && o.N.has(t) ? o.N.get(t) : null, S: null })), per: 1 };
}

/* Lernen für eine Station. quick: nur die Einzelmodelle (schnell, beim ersten Öffnen eines neuen Orts); die Ensembles
   dauern beim Archiv bis zu einer Minute und kommen kurz danach vom Minuten-Lauf dazu (kiTick) */
export async function kiLearn(h, kv, st, quick) {
  /* Flughafen: den Namen dazu holen (bekannt ist nur das Kürzel) */
  const nmP = st.src === "mt" ? metarHist(h.tfetch, [st.id], 6, 8000).then((a) => (a[0] && a[0].name ? "Flughafen " + String(a[0].name).split(",")[0] : null)).catch(() => null) : null;
  const ob = await obsPts(h, st, LW + 1);
  if (!ob || (!ob.pts.length && !ob.Q)) return null;
  const eu = isEU(st.la, st.lo), LD = [1, 2, 3, 4, 5, 6, 7], SL = [1, 2, 4, 6];
  const D = pickM(DET, eu).map((x) => x[0]), E = pickM(ENM, eu).map((x) => x[0]).filter((m) => m !== WN3);
  const base = PR + "?latitude=" + (+st.la).toFixed(4) + "&longitude=" + (+st.lo).toFixed(4) + (st.h != null ? "&elevation=" + Math.round(st.h) : "") + "&past_days=" + LW + "&forecast_days=1&timezone=auto";
  const get = async (vars, models, ms) => { const r = await h.tfetch(base + "&hourly=" + vars.join(",") + "&models=" + models.join(","), ms); if (!r.ok) throw new Error("previous-runs " + r.status); return r.json(); };
  const vT = LD.map((d) => "temperature_2m_previous_day" + d), vP = LD.map((d) => "precipitation_previous_day" + d), vS = SL.map((d) => "sunshine_duration_previous_day" + d), vC = SL.map((d) => "cloud_cover_previous_day" + d);
  /* misst die Station keinen Sonnenschein (jeder Flughafen, manche andere): am Satelliten lernen */
  const noSun = ob.pts.filter((p) => p.S != null).length < 240 * ob.per;
  const satP = noSun ? satSun(h, st.la, st.lo, LW, quick ? 6000 : 25000, kv).catch((e) => { console.warn("KI Satellit", e && e.message); return null; }) : null;
  const [J, JE, W3] = await Promise.all([
    get(vT.concat(vP, vS, vC), D, 40000),
    quick ? null : get(vT.concat(vS), E, 110000).catch(() => get(vT.concat(vS), E, 110000)).catch((e) => { console.warn("KI lernen, Ensembles", e && e.message); return null; }),
    kv ? kv.get(w3Key(st)).then((x) => JSON.parse(x || "null")).catch(() => null) : null]);
  /* Indien, Iran, Nepal, Neufundland und andere haben Zeitzonen mit halben Stunden. Open-Meteo gibt dort die Werte der vollen Stunde
     (UTC) aus und rundet den Unterschied zur Null hin (nachgeprüft am 23.12.2026: 5,5 h wie 5, −3,5 wie −3). Ohne das passte dort
     keine Messung zu einer Vorhersage, und es wurde nichts gelernt. */
  const H = J.hourly || {}, T = H.time || [], off = Math.trunc((+J.utc_offset_seconds || 0) / 3600) * 3600, now = Date.now() / 1000;
  const U = T.map((t) => Date.parse(t + "Z") / 1000 - off), day = T.map((t) => t.slice(0, 10)), hh = T.map((t) => +t.slice(11, 13));
  const today = new Date((now + (+J.utc_offset_seconds || 0)) * 1000).toISOString().slice(0, 10);
  /* Messung: Temperatur zur vollen Stunde; Höchst- und Tiefstwert, Regen und Sonne je Ortstag (vollständig: mindestens 90 %) */
  const OT = new Map(), OD = new Map(), OH = new Map();
  const day1 = (t) => new Date((t + off - (ob.per === 6 ? 300 : 1800)) * 1000).toISOString().slice(0, 10);
  /* Sonnenschein je Stunde (Sekunden, Ende der Stunde) */
  const OS = new Map(), sn = new Map();
  if (!noSun) for (const p of ob.pts) if (p.S != null) { const hr = Math.ceil(p.t / 3600) * 3600; OS.set(hr, (OS.get(hr) || 0) + +p.S); sn.set(hr, (sn.get(hr) || 0) + 1); }
  for (const [hr, c] of sn) if (c < ob.per * 0.8) OS.delete(hr);
  const get2 = (d) => { let o = OD.get(d); if (!o) OD.set(d, (o = { hi: -99, lo: 99, n: 0, rr: 0, nr: 0, nw: 0, nn: 0, so: 0, ns: 0 })); return o; };
  if (ob.Q) {
    for (const [t, T] of umkreisH(ob.Q)) OT.set(t, T);
    for (const [d, x] of umkreisD(ob.Q, day1)) { const o = get2(d); o.hi = x[0]; o.lo = x[1]; o.n = 24 * ob.per; }
  }
  for (const p of ob.pts) {
    if (p.T != null && p.t % 3600 === 0) OT.set(p.t, p.T);
    const d1 = day1(p.t), hr = Math.ceil(p.t / 3600) * 3600, d2 = new Date((hr + off) * 1000).toISOString().slice(0, 10);
    if (p.T != null) { const o = get2(d1); o.hi = Math.max(o.hi, p.T); o.lo = Math.min(o.lo, p.T); o.n++; }
    if (p.R != null) { const o = get2(d2), q = OH.get(hr) || [0, 0]; o.rr += +p.R; o.nr++; q[0] += +p.R; q[1]++; OH.set(hr, q); }
    else if (p.N != null) { const o = get2(d2); o.nw += p.N; o.nn++; OH.set(hr, [p.N, ob.per]); }
    if (p.S != null) { const o = get2(d2); o.so += +p.S; o.ns++; }
  }
  const full = 24 * ob.per * 0.9, by = new Map();
  T.forEach((t, i) => { if (day[i] < today) { if (!by.has(day[i])) by.set(day[i], []); by.get(day[i]).push(i); } });
  const obT = U.map((u) => { const v = u <= now ? OT.get(u) : null; return v == null ? NaN : v; });
  const stat = (A) => { if (A.length < 8) return null; const b = Math.max(-4, Math.min(4, A.reduce((a, x) => a + x, 0) / (A.length + 4))); return [r2(b), r2(Math.sqrt(A.reduce((a, x) => a + (x - b) ** 2, 0) / A.length))]; };
  const temp = (A, m, L) => {
    if (!A) return null;
    const eh = [], el = [];
    for (const [d, ix] of by) {
      const o = OD.get(d);
      if (!o || ix.length < 23 || (o.n < full && ob.per > 1)) continue;
      /* Stunden mit Messung (für lückenhafte Flughäfen); Nachmittag 11 bis 17 Uhr, früher Morgen 3 bis 8 Uhr */
      let a = -99, b = 99, ok = true, a2 = -99, oa = -99, b2 = 99, ob2 = 99, na = 0, nb = 0;
      for (const i of ix) {
        const v = A[i], q = obT[i];
        if (v == null) { ok = false; break; }
        if (v > a) a = v; if (v < b) b = v;
        if (q !== q) continue;
        if (v > a2) a2 = v; if (q > oa) oa = q; if (v < b2) b2 = v; if (q < ob2) ob2 = q;
        if (hh[i] >= 11 && hh[i] <= 17) na++; else if (hh[i] >= 3 && hh[i] <= 8) nb++;
      }
      if (!ok) continue;
      if (o.n >= full) { eh.push(a - o.hi); el.push(b - o.lo); } else { if (na >= 5) eh.push(a2 - oa); if (nb >= 4) el.push(b2 - ob2); }
    }
    let sh = stat(eh), sl = stat(el);
    /* etwa jeder achte Flughafen meldet nicht rund um die Uhr: fehlt dadurch der Höchst- oder der Tiefstwert, gilt dort der übliche
       Fehler auf der ganzen Welt, der andere wird gelernt */
    if (ob.per === 1 && !sh !== !sl) { const p = priOf(m, L); if (p) { sh = sh || p.h; sl = sl || p.l; } }
    if (!sh || !sl) return null;
    /* je Tageszeit (Ortszeit), über 3 Stunden geglättet, vorsichtig bei wenigen Werten */
    const s = new Float64Array(24), c = new Float64Array(24); let n = 0;
    for (let i = 0; i < A.length; i++) { const v = A[i], o = obT[i]; if (v == null || o !== o) continue; s[hh[i]] += v - o; c[hh[i]]++; n++; }
    if (n < 150) return null;
    const B = []; for (let q = 0; q < 24; q++) { let a = 0, b = 0; for (const j of [q + 23, q, q + 1]) { a += s[j % 24]; b += c[j % 24]; } B[q] = r2(Math.max(-4, Math.min(4, a / (b + 12)))); }
    let se = 0; for (let i = 0; i < A.length; i++) { const v = A[i], o = obT[i]; if (v == null || o !== o) continue; se += (v - o - B[hh[i]]) ** 2; }
    return { h: sh, l: sl, n: eh.length, e: r2(Math.sqrt(se / n)), B };
  };
  const dsum = (A, ix) => { let a = 0; for (const i of ix) { if (A[i] == null) return null; a += A[i]; } return a; };
  /* Regen: mittlerer Mengenfehler je Tag (mm); Flughäfen außerhalb der USA melden keine Mengen, dort zählen beim Regen alle gleich */
  const rain = (A) => { if (!A) return null; let a = 0, n = 0; for (const [d, ix] of by) { const o = OD.get(d); if (!o || o.nr < full || ix.length < 23) continue; const v = dsum(A, ix); if (v == null) continue; a += Math.abs(v - o.rr); n++; } return n >= 8 ? r2(a / n) : null; };
  /* Sonne: Faktor (Messung + 1 h) / (Vorhersage + 1 h) und mittlerer Fehler der Tagessumme danach (Stunden) */
  const sun = (A) => { if (!A) return null; const X = []; let f = 0, o = 0; for (const [d, ix] of by) { const q = OD.get(d); if (!q || q.ns < full || ix.length < 23) continue; const v = dsum(A, ix); if (v == null) continue; X.push([v, q.so]); f += v; o += q.so; } if (X.length < 8) return null; const k = Math.max(0.15, Math.min(1.5, (o + 3600) / (f + 3600))); return [r2(k), r2(X.reduce((a, [v, q]) => a + Math.abs(v * k - q), 0) / X.length / 3600)]; };
  const S = {};
  const add = (HH, m) => {
    const R = LD.map((d) => { const t = temp(HH["temperature_2m_previous_day" + d + "_" + m], m, d), p = rain(HH["precipitation_previous_day" + d + "_" + m]); if (!t && p == null) return null; const o = t || {}; if (p != null) o.p = p; return o; });
    const u = SL.map((d) => sun(HH["sunshine_duration_previous_day" + d + "_" + m]));
    if (R.some(Boolean) || u.some(Boolean)) S[m] = { d: R, u };
  };
  for (const m of D) add(H, m);
  /* die zweite Antwort hat dieselben Zeiten (gleiche Station, gleicher Zeitraum) */
  if (JE && JE.hourly && JE.hourly.time && JE.hourly.time[0] === T[0]) for (const m of E) add(JE.hourly, m);
  /* WeatherNext 3 aus dem eigenen Archiv: Vorhersage, die am Tag d − L gemerkt wurde */
  if (W3 && Array.isArray(W3.S) && W3.S.length >= 8) {
    const M = new Map(W3.S.map((x) => [x.d, x]));
    const R = LD.map((L) => temp(U.map((u, i) => { const x = M.get(dPlus(day[i], -L)); if (!x) return null; const v = x.T[Math.round((u - x.h0) / 3600)]; return v == null ? null : v / 10; }), WN3, L));
    if (R.some(Boolean)) S[WN3] = { d: R, u: [null, null, null, null] };
  }
  if (!Object.keys(S).length) return null;
  /* Sonnenschein je Stunde, für 1, 2, 4 und 6 Tage vorher: {b, a, m} je Vorlauf (siehe sunFit) */
  const so = noSun ? await satP : OS, su = {};
  if (so && so.size) for (const L of SL) {
    try {
      const x = sunSer(H, { s: "sunshine_duration_previous_day" + L, c: "cloud_cover_previous_day" + L, t: "temperature_2m_previous_day" + L }, D, null, U.filter((u) => u <= now).length), R = sunNeu();
      if (!x) continue;
      sunRows(R, x, U, so, st.la, st.lo, 0, 1, now - LW * 86400, now);
      const u = R.n ? sunFit(R, noSun ? 5 : 0.7) : null;
      if (u) su[L] = { b: u.b, a: u.a, m: x.B };
    } catch (e) { console.warn("KI Sonne", L, e && e.message); }
  }
  /* Regenwahrscheinlichkeit: wie stark die Modelle hier zu oft oder zu selten Regen sagen (siehe „Regenwahrscheinlichkeit“ unten) */
  const PW = D.map((m) => [1, 2, 3].map((d) => H["precipitation_previous_day" + d + "_" + m] || null)), dayX = [], hourX = [];
  for (const L of [0, 1, 2]) {
    const A = PW.map((x) => x[L]).filter(Boolean);
    if (A.length < 4) continue;
    for (const [d, ix] of by) {
      const o = OD.get(d);
      if (!o || ix.length < 23 || (o.nr < full && o.nn < 20)) continue;
      const V = A.map((a) => dsum(a, ix)).filter((v) => v != null);
      if (V.length >= 4) dayX.push([lgt(V.reduce((a, v) => a + softW(v), 0) / V.length), (o.nr >= full ? o.rr >= 0.2 : o.nw >= 2) ? 1 : 0]);
    }
    for (let i = 1; i + 1 < T.length; i++) {
      const o = U[i] <= now ? OH.get(U[i]) : null;
      if (!o || o[1] < ob.per) continue;
      let s = 0, n = 0;
      for (const a of A) { if (a[i] == null || a[i - 1] == null || a[i + 1] == null) continue; n++; s += ((a[i] >= 0.1 ? 1 : 0) + ((a[i - 1] >= 0.1 ? 1 : 0) + (a[i + 1] >= 0.1 ? 1 : 0)) / 2) / 2; }
      if (n >= 4) hourX.push([lgt(s / n), o[0] >= 0.1 ? 1 : 0]);
    }
  }
  const rz = dayX.length >= 24 ? r2(shiftOf(dayX, 0, 0.7, 0.33)) : 0, rh = hourX.length >= 500 ? r2(shiftOf(hourX, RH0, 0.4, 0.05)) : RH0;
  return { at: Math.round(now), v: KLV, q: quick || !JE ? 1 : 0, rz, rh, su: Object.keys(su).length ? su : null, st: { src: st.src, id: st.id, name: (await nmP) || st.name, la: st.la, lo: st.lo, h: st.h, k: st.k }, S, nd: [...OD.values()].filter((o) => o.n >= full || (ob.per === 1 && o.n >= 10)).length };
}
/* ============ Regenwahrscheinlichkeit (neu am 24.12.2026) ============
   Geprüft an 90 Tagen (25.9. bis 22.12.2026), 30 Stationen in Österreich und 41 Flughäfen weltweit, gelernt immer nur aus den
   Tagen davor. Fehlermaß: Brier (mittleres Quadrat aus Wahrscheinlichkeit minus eingetroffen ja/nein).
   Je Stunde: Anteil der Ensemble-Läufe mit mindestens 0,1 mm (/bf/pp). Der ist überall viel zu hoch: Stand dort 65 bis 70 %, hat
   es nur in 31 bis 45 % der Fälle geregnet. Eine feste Verschiebung (RH0 im Logit) macht das fast genau richtig: für morgen
   Österreich 0,049 statt 0,060, weltweit 0,062 statt 0,071, bei 3 und 5 Tagen ebenso; an der Station vorsichtig nachgelernt (rh)
   weltweit 0,057, in Österreich gleich gut.
   Je Tag (mindestens 0,2 mm): bisher die höchste Stunde der Ensembles. Ab Tag 3 viel zu niedrig (in unsicheren Fällen im Schnitt
   34 %, geregnet hat es an rund 50 % solcher Tage), weil jeder Lauf den Regen zu einer anderen Stunde bringt. Jetzt aus den
   Tagessummen der Einzelmodelle, mit weicher Schwelle statt „ab 0,5 mm ja, sonst nein“ (softW), an der Station nachgelernt (rz):
   über 7 Tage Österreich 6 %, weltweit 11 % kleinerer Fehler. RSC dämpft: weltweit waren die Prozente ab Tag 3, in Österreich ab
   Tag 7 etwas zu sicher.
   Ab Tag 8 sagen einzelne Modelle fast nichts mehr (24 Läufe geprüft: Fehler 0,26 bis 0,31, die bloße Häufigkeit der letzten
   Wochen 0,23 bis 0,29): dort zählen nur noch die rund 100 Läufe der Ensembles, ohne sie die Modelle stark gedämpft. */
const RH0 = -1.1, RSC = [1, 1, 1, 0.95, 0.95, 0.95, 0.9, 0.8];
const lgt = (p) => { const q = Math.max(0.01, Math.min(0.99, p)); return Math.log(q / (1 - q)); }, sig = (z) => 1 / (1 + Math.exp(-z));
const softW = (x) => (x > 0 ? 1 / (1 + Math.pow(0.5 / x, 1.5)) : 0);
/* Verschiebung z, sodass sig(x + z) am besten zu nass/trocken passt; vorsichtig: Vorwissen z0 mit Breite tau, jeder Wert zählt w
   (Stunden und Vorläufe hängen stark zusammen). X: [[Logit, 1/0]] */
function shiftOf(X, z0, tau, w) {
  let z = z0;
  for (let k = 0; k < 10; k++) {
    let g = -(z - z0) / (tau * tau), h = 1 / (tau * tau);
    for (const [x, y] of X) { const p = sig(x + z); g += w * (y - p); h += w * p * (1 - p); }
    const d = Math.max(-1, Math.min(1, g / h));
    z += d;
    if (Math.abs(d) < 1e-3) break;
  }
  return z;
}
const w3Key = (st) => "w3:" + (+st.la).toFixed(3) + ":" + (+st.lo).toFixed(3);
/* Gelerntes je Messstation (kl6:<Quelle>:<Kennung>), 8 Tage. v: Fassung; hat sich das Lernen geändert, lernt der Minuten-Lauf
   neu, bis dahin gilt das bisher Gelernte weiter */
const KLV = 3;
const klPut = (kv, k, L) => kv.put("kl6:" + k, JSON.stringify(L), { expirationTtl: L.none ? 3 * 3600 : 8 * 86400, metadata: { at: L.at || Math.round(Date.now() / 1000), q: L.q || 0, none: L.none ? 1 : 0, v: KLV } });

/* Verzeichnis der benutzten Stationen (für den Minuten-Lauf) */
async function kiUse(kv, k, st) {
  try {
    const U = JSON.parse((await kv.get("kl:us2")) || "{}"), now = Math.round(Date.now() / 1000), o = U[k];
    if (o && now - o.u < 3 * 3600) return;
    U[k] = { u: now, f: (o && o.f) || 0, st: { src: st.src, id: st.id, name: st.name, la: st.la, lo: st.lo, h: st.h, d: st.d, km: st.km, k: st.k, C: st.C } };
    for (const q of Object.keys(U)) if (now - U[q].u > 14 * 86400) delete U[q];
    await kv.put("kl:us2", JSON.stringify(U));
  } catch (e) {}
}
/* Minuten-Lauf (alle 5 Minuten): 1. WeatherNext 3 einmal am Tag je Station merken, 2. an einer Station neu lernen, wenn das
   Gelernte älter als 12 Stunden ist oder die Ensembles noch fehlen */
export async function kiTick(env, h) {
  const kv = env.GM;
  if (!kv) return;
  const U = JSON.parse((await kv.get("kl:us2")) || "{}"), now = Date.now() / 1000;
  const K = Object.keys(U).filter((k) => now - U[k].u < 10 * 86400).sort((a, b) => U[b].u - U[a].u).slice(0, 12);
  if (!K.length) return;
  if (new Date().getUTCHours() >= 11) await w3Snap(kv, h, K.map((k) => U[k].st)).catch((e) => console.warn("WeatherNext 3", e && e.message));
  let pick = null;
  for (const k of K) {
    const m = await kv.getWithMetadata("kl6:" + k, { type: "stream" });
    try { if (m.value) await m.value.cancel(); } catch (e) {}
    /* seit 3 Tagen nicht gebraucht: nicht weiter lernen (WeatherNext 3 oben merkt er sich noch bis Tag 10) */
    if (now - U[k].u > 3 * 86400) continue;
    const md = m.metadata, age = md && (md.none || md.v === KLV) ? now - md.at : 1e9;
    if ((md && md.none) || now - (U[k].f || 0) < 3600) continue;
    /* ohne Ensembles: höchstens jede Stunde ein neuer Versuch */
    if (age > (md && md.q ? (md.q > 1 ? 3600 : 0) : 12 * 3600)) { pick = k; break; }
  }
  if (!pick) return;
  let L = null;
  try { L = await kiLearn(h, kv, U[pick].st, false); } catch (e) { console.warn("KI lernen", pick, e && e.message); }
  /* nicht gelungen: diese Station eine Stunde auslassen, damit die anderen drankommen */
  if (!L) { U[pick].f = Math.round(now); await kv.put("kl:us2", JSON.stringify(U)); return; }
  if (L.q) L.q = 2;
  await klPut(kv, pick, L);
}
/* Vorhersage von WeatherNext 3 für heute und die nächsten 8 Tage merken (Zehntelgrad je Stunde ab 0 Uhr UTC), 37 Tage lang */
async function w3Snap(kv, h, ST) {
  const d = new Date().toISOString().slice(0, 10), h0 = Date.parse(d + "T00:00:00Z") / 1000, todo = [], seen = new Set();
  for (const s of ST) {
    const k = w3Key(s);
    if (seen.has(k)) continue;
    seen.add(k);
    const m = await kv.getWithMetadata(k, { type: "stream" });
    try { if (m.value) await m.value.cancel(); } catch (e) {}
    if (!m.metadata || m.metadata.d !== d) todo.push([k, s]);
  }
  if (!todo.length) return;
  const q = (f) => todo.map((x) => f(x[1])).join(",");
  const r = await h.tfetch(OE + "?latitude=" + q((s) => s.la) + "&longitude=" + q((s) => s.lo) + "&elevation=" + q((s) => (s.h != null ? Math.round(s.h) : "nan")) + "&hourly=temperature_2m&models=" + WN3 + "&forecast_days=9&timezone=GMT&timeformat=unixtime", 40000);
  if (!r.ok) throw new Error("ensemble " + r.status);
  let A = await r.json();
  if (!Array.isArray(A)) A = [A];
  for (let i = 0; i < todo.length; i++) {
    const H = A[i] && A[i].hourly, t = H && H.time, v = H && (H.temperature_2m || H["temperature_2m_" + WN3]);
    if (!t || !v || t[0] !== h0 || v.filter((x) => x != null).length < 150) continue;
    const o = JSON.parse((await kv.get(todo[i][0])) || "null") || { S: [] };
    o.S = o.S.filter((x) => x.d !== d && x.d > dPlus(d, -38));
    o.S.push({ d, h0, T: v.map((x) => (x == null ? null : Math.round(x * 10))) });
    await kv.put(todo[i][0], JSON.stringify(o), { expirationTtl: 45 * 86400, metadata: { d, n: o.S.length } });
  }
}

/* neu: auf jeden Fall neu rechnen (Vorrechnen, siehe site/vor.js) */
export async function bfKI(la, lo, h, kv, neu) {
  /* Vorhersage je Ort (1 km), Gelerntes je Messstation */
  const at2 = la.toFixed(2) + ":" + lo.toFixed(2), key = "ki6:" + at2;
  if (kv && !neu) { const c = await brGet(kv, key, 6 * 3600); if (c) return c; }
  const el = await elev(h, kv, la, lo).catch(() => null);
  let ST = kv ? JSON.parse((await kv.get("kst2:" + at2)) || "null") : null, L = null, st = null, fail = 0;
  if (!ST) { ST = await pickSt(h, kv, la, lo, el); if (kv && ST.length) await kv.put("kst2:" + at2, JSON.stringify(ST), { expirationTtl: 2 * 86400 }); }
  for (const s of ST) {
    const k = s.src + ":" + s.id;
    let x = kv ? JSON.parse((await kv.get("kl6:" + k)) || "null") : null, bad = false;
    if (!x) {
      try { x = await kiLearn(h, kv, s, true); } catch (e) { console.error("KI lernen", k, e && e.message); bad = true; fail = 1; }
      if (kv && !bad) await klPut(kv, k, x || { none: 1 });
    }
    if (x && !x.none) { L = x; st = s; if (kv) await kiUse(kv, k, s); break; }
    /* Abfrage gescheitert (nicht: Station ohne Werte): nicht auch noch die nächste Station versuchen, das dauert zu lange; der
       Minuten-Lauf holt es nach, das Ergebnis ohne Gelerntes hält nur 15 Minuten */
    if (bad) { if (kv) await kiUse(kv, k, s); break; }
  }
  /* Wie nah ist die Station? 1 bis 1 km, 0 ab 8 km; 100 m Höhenunterschied zählen wie 2,5 km. Geprüft an 24 Orten, gelernt an der
     nächsten anderen Station (10 bis 70 km weg): die typischen Fehler gelten dort nur zu etwa einem Viertel (ganz abgezogen 3 bis
     5 % schlechter), und mehr Modelle sind besser (14 statt 8: 1 bis 4 %) */
  const dd = st ? st.d + (el == null || st.h == null ? 0 : Math.abs(st.h - el) / 40) : 99, nah = Math.max(0, Math.min(1, 1 - (dd - 1) / 7));
  /* aus den Stationen rundherum gelernt (st.k): die 8 besten Modelle, Fehler zu 55 bis 75 % abgezogen (geprüft, siehe umkreis.js) */
  const am = st && st.src === "am", sh = !L ? 1 : am ? 0.55 + 0.2 * nah : 0.25 + 0.75 * nah, topN = !L ? 99 : am ? 8 : Math.round(14 - 6 * nah);
  /* Gewicht aus der Streuung; ohne Messstation zählen die besseren stärker (dort geprüft) */
  const wOf = (sd) => (L ? 1 / (sd * sd + 0.3) : 1 / (sd * sd + 0.3) ** 2);
  const eu = isEU(la, lo), D = pickM(DET, eu), E = pickM(ENM, eu).filter((x) => x[0] !== WN3 || (L && L.S[WN3])), nm = {};
  for (const x of D.concat(E)) nm[x[0]] = x[1];
  const at = "latitude=" + la + "&longitude=" + lo + "&forecast_days=16&timezone=auto";
  const memP = ensMem(h, kv, la, lo).catch((e) => { console.error("Ensembles", e && e.message); return null; });
  const enP = h.tfetch(OE + "?" + at + "&hourly=temperature_2m,sunshine_duration&models=" + E.map((x) => x[0]).join(","), 25000).then((r) => { if (!r.ok) throw new Error("" + r.status); return r.json(); }).catch((e) => { console.error("Ensemble-Mittel", e && e.message); return null; });
  const r = await h.tfetch(OM + "?" + at + "&hourly=temperature_2m,precipitation,snowfall,sunshine_duration,cloud_cover&daily=weather_code,daylight_duration&models=" + D.map((x) => x[0]).join(","), 25000);
  if (!r.ok) throw new Error("forecast " + r.status);
  const F = await r.json(), H = F.hourly || {}, HE = ((await enP) || {}).hourly || {}, DD = F.daily || {}, EN = (await memP) || {}, T = H.time || [];
  const same = HE.time && HE.time[0] === T[0];
  const ser = (v, m) => H[v + "_" + m] || (same ? HE[v + "_" + m] : null) || null;
  const by = new Map(), hh = T.map((t) => +t.slice(11, 13));
  T.forEach((t, i) => { const d = t.slice(0, 10); if (!by.has(d)) by.set(d, []); by.get(d).push(i); });
  const ids = D.map((x) => x[0]).concat(same ? E.map((x) => x[0]) : []), isE = new Set(E.map((x) => x[0])), detI = D.map((x) => x[0]);
  const days = [], used = new Set(), curve = [];
  const ensDay = (e, f, date) => { const i = e.time.indexOf(date); if (i < 0) return []; return e[f].map((a) => a[i]).filter((v) => v != null); };
  /* Sonnenschein je Stunde bis Tag 7 (siehe site/lernen.js): was für 1, 2, 4 und 6 Tage vorher gelernt wurde, dazwischen gemittelt.
     Tag k → [Anteil Sonne je Stunde des Tages (null: Werte fehlen)] oder null */
  const off = Math.trunc((+F.utc_offset_seconds || 0) / 3600) * 3600, SV = {}, sunL = [], SN = { s: "sunshine_duration", c: "cloud_cover", t: "temperature_2m" };
  const sunDay = (k, date, ix) => {
    if (!L || !L.su || k > 7) return null;
    const lead = Math.max(1, Math.min(6, k)), P = [];
    for (const [q, w] of lead === 3 ? [[2, 0.5], [4, 0.5]] : lead === 5 ? [[4, 0.5], [6, 0.5]] : [[lead, 1]]) {
      const u = L.su[q];
      if (!u) return null;
      if (!(q in SV)) SV[q] = sunSer(H, SN, detI, u.m, 0);
      const x = SV[q], g = x && x.G.get(date);
      if (!g) return null;
      const f = new Float64Array(SUNK);
      P.push([w, ix.map((i) => { const t = Date.parse(T[i] + "Z") / 1000 - off, el = sunH(la, lo, t); if (!(x.s[i] >= 0)) return null; if (el < 0.03) return 0; return sunF(f, 0, x.s[i] / 3600, x.c[i] / 100, g.c / 100, g.r, el, t, lo) ? sunVal(u, f, 0) : null; })]);
    }
    const o = ix.map((_, j) => (P.some((p) => p[1][j] == null) ? null : P.reduce((a, p) => a + p[0] * p[1][j], 0)));
    return o.every((v) => v != null) ? o : null;
  };
  const med = (A) => { const a = A.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };
  (DD.time || [...by.keys()]).forEach((date, k) => {
    const ix = by.get(date) || [];
    if (ix.length < 23) return;
    const lead = Math.max(1, Math.min(7, k)), far = k > 7, row = { d: date };
    /* Tageswerte je Modell aus den Stunden (nur vollständige Tage) */
    const C = [];
    for (const m of ids) {
      const A = ser("temperature_2m", m);
      if (!A) continue;
      let a = -99, b = 99, ok = true;
      for (const i of ix) { const v = A[i]; if (v == null) { ok = false; break; } if (v > a) a = v; if (v < b) b = v; }
      if (!ok) continue;
      /* mit Gelerntem zählt nur, was geprüft ist; ohne: der übliche Fehler auf der ganzen Welt */
      const s = L ? L.S[m] && L.S[m].d[lead - 1] : priOf(m, lead);
      if (!s || !s.h) continue;
      C.push({ m, A, hi: a, lo: b, s });
    }
    /* ganz hinten liefert oft nur noch ein Modell Werte: dann lieber kein Tag */
    if (!C.length || (far && C.length < 2)) return;
    const comb = (f, sk) => {
      let V = C.map((x) => ({ m: x.m, v: x[f] - x.s[sk][0] * sh * (far ? 0.5 : 1), sd: x.s[sk][1] })).sort((p, q) => p.sd - q.sd);
      if (!far) V = V.slice(0, topN);
      let sw = 0, sv = 0;
      for (const x of V) { let w = wOf(x.sd); if (far) w = Math.sqrt(w) * (isE.has(x.m) ? 1.5 : 1); x.w = w; sw += w; sv += w * x.v; used.add(x.m); }
      const mean = sv / sw; let sq = 0;
      for (const x of V) sq += x.w * (x.v - mean) ** 2;
      /* Spanne: die größere aus „Modelle untereinander“ und „Läufe der Ensembles“ */
      let es = 0, en = 0;
      if (k >= 2) for (const em of Object.keys(EN)) { const Q = ensDay(EN[em], f, date); if (Q.length < 5) continue; const mu = Q.reduce((a, x) => a + x, 0) / Q.length; es += Math.sqrt(Q.reduce((a, x) => a + (x - mu) ** 2, 0) / Q.length); en++; }
      return { v: mean, s: Math.max(Math.sqrt(sq / sw), en ? es / en : 0), n: V.length };
    };
    const hi = comb("hi", "h"), lo2 = comb("lo", "l");
    let vh = hi.v, vl = Math.min(lo2.v, hi.v);
    /* Stundenverlauf (bis Tag 7): die besten (wie oben), je Tageszeit ausgebessert. Höchst- und Tiefstwert: Mitte aus der
       Tagesmischung und dem Verlauf; der Verlauf wird nur an seinen Spitzen sanft dorthin gezogen */
    if (!far) {
      const V = C.map((x) => ({ A: x.A, B: x.s.B, w: wOf(x.s.e), e: x.s.e })).sort((p, q) => p.e - q.e).slice(0, topN), Z = [];
      let mx = -99, mn = 99;
      for (const i of ix) { let sw = 0, sv = 0; for (const x of V) { sw += x.w; sv += x.w * (x.A[i] - x.B[hh[i]] * sh); } const t = sv / sw; Z.push(t); if (t > mx) mx = t; if (t < mn) mn = t; }
      vh = (vh + mx) / 2; vl = Math.min(vh, (vl + mn) / 2);
      const mid = (mx + mn) / 2, hf = Math.max(0.5, (mx - mn) / 2);
      ix.forEach((i, q) => { const u = (Z[q] - mid) / hf; curve.push([T[i], r1(Math.max(vl, Math.min(vh, u >= 0 ? Z[q] + (vh - mx) * Math.min(1, u) ** 3 : Z[q] + (vl - mn) * Math.min(1, -u) ** 3)))]); });
    }
    row.hi = r1(vh); row.lo = r1(vl); row.s = r1((hi.s + lo2.s) / 2); row.n = hi.n;
    /* Niederschlag aus den Einzelmodellen: Menge gewichtet nach dem mittleren Mengenfehler; Wahrscheinlichkeit siehe „Regenwahrscheinlichkeit“ oben */
    let sw = 0, sp = 0, ssn = 0, np = 0;
    const WQ = [];
    const anyP = L && detI.some((m) => L.S[m] && L.S[m].d[lead - 1] && L.S[m].d[lead - 1].p != null);
    const codes = {}, sumOf = (v, m) => { const A = ser(v, m); if (!A) return null; let a = 0; for (const i of ix) { if (A[i] == null) return null; a += A[i]; } return a; };
    for (const m of detI) {
      const p = sumOf("precipitation", m);
      if (p == null) continue;
      WQ.push(softW(p));
      const s = L && L.S[m] && L.S[m].d[lead - 1], pm = s && s.p != null ? s.p : null;
      /* mit Gelerntem zählt nur, was geprüft ist (misst die Station keinen Regen: alle gleich) */
      if (anyP && pm == null && !far) continue;
      let w = pm != null ? 1 / (pm + 0.5) ** 2 : anyP ? 0.15 : 1;
      if (far) w = Math.sqrt(w);
      sw += w; sp += w * p; np++;
      const sn = sumOf("snowfall", m); if (sn != null) ssn += w * sn;
      const c = DD["weather_code_" + m] && DD["weather_code_" + m][k]; if (c != null) codes[c] = (codes[c] || 0) + w;
    }
    /* Ensembles ab Tag 8: ihre Menge und der Anteil der Läufe mit Regen */
    let ep = 0, epw = 0, en = 0, ewet = 0;
    if (far && sw) for (const em of Object.keys(EN)) {
      const P2 = ensDay(EN[em], "p", date);
      if (P2.length < 5) continue;
      const w = (sw / Math.max(1, np)) * 1.5; ep += w * (P2.reduce((a, x) => a + x, 0) / P2.length); epw += w;
      ewet += P2.reduce((a, x) => a + softW(x), 0); en += P2.length;
    }
    if (sw) {
      const pw0 = WQ.reduce((a, x) => a + x, 0) / WQ.length;
      row.p = r1((sp + ep) / (sw + epw)); row.sn = r1(ssn / sw);
      let z = lgt(pw0);
      if (!far) z = z * RSC[k] + (L && L.rz ? L.rz * sh * 0.93 ** (lead - 1) : 0);
      else if (en >= 20) z = 0.8 * lgt(ewet / en);
      else { const Q = days.slice(1, 8).map((x) => x.pw).filter((x) => x != null), c = Q.length ? lgt(Q.reduce((a, x) => a + x, 0) / Q.length / 100) : 0; z = c + (z - c) * 0.4; }
      row.pw = Math.round(100 * sig(z));
    }
    /* Sonnenstunden: die 3 besten, je an die gemessene Sonnenscheindauer angeglichen */
    const ui = k <= 1 ? 0 : k <= 3 ? 1 : k <= 5 ? 2 : 3, SU = [];
    for (const m of ids) {
      const x = sumOf("sunshine_duration", m);
      if (x == null) continue;
      const u = L && L.S[m] && L.S[m].u[ui];
      if (u) SU.push([x * u[0], u[1]]); else if (!isE.has(m)) SU.push([x, 99]);
    }
    let dl = null; for (const q of ["daylight_duration"].concat(detI.map((m) => "daylight_duration_" + m))) if (DD[q] && DD[q][k] != null) { dl = +DD[q][k]; break; }
    const sd2 = sunDay(k, date, ix);
    if (sd2) { row.sd = Math.round(3600 * sd2.reduce((a, v) => a + v, 0)); if (dl > 0) row.sd = Math.min(row.sd, Math.round(dl)); ix.forEach((i, j) => sunL.push([T[i], Math.round(100 * sd2[j])])); }
    else if (SU.length) {
      SU.sort((a, b) => a[1] - b[1]);
      const good = SU.filter((x) => x[1] < 99), take = far && good.length ? good : good.length ? good.slice(0, 3) : SU;
      let v = take.reduce((a, x) => a + x[0], 0) / take.length;
      if (dl > 0) v = Math.min(v, dl);
      row.sd = Math.round(v);
    }
    /* Wetter-Symbol: nass aus den Codes der Modelle; trocken nach dem Anteil Sonne am Tageslicht (wie in der App für heute und
       morgen; der Code eines Tages ist sonst immer der schlechteste der 24 Stunden, z. B. „bedeckt“ bei 8 von 9 Sonnenstunden) */
    if (Object.keys(codes).length) {
      const wetC = Object.keys(codes).filter((c) => +c >= 51), dryC = Object.keys(codes).filter((c) => +c < 51), pick = (Q) => Q.sort((a, b) => codes[b] - codes[a] || b - a)[0];
      const wet = row.pw >= 50 && wetC.length, c = wet ? pick(wetC) : dryC.length ? pick(dryC) : pick(Object.keys(codes));
      if (c != null) row.c = +c;
      if (!wet && row.c < 51 && dl > 0 && row.sd != null) { const f = row.sd / dl; if (!((row.c === 45 || row.c === 48) && f < 0.2)) row.c = f >= 0.75 ? 0 : f >= 0.5 ? 1 : f >= 0.2 ? 2 : 3; }
    }
    days.push(row);
  });
  const ver = !L || L.v === KLV ? BRV["ki6:"] : 1;
  const out = JSON.stringify({
    v: ver, at: Math.round(Date.now() / 1000), days, T: curve.length ? { t: curve[0][0], v: curve.map((x) => x[1]) } : null,
    /* Sonnenschein je Stunde in % (Ende der Stunde); Tage ohne Werte dazwischen gibt es nicht, sonst endet die Reihe dort */
    S: sunL.length ? { t: sunL[0][0], v: sunL.filter((x, i) => Date.parse(x[0] + "Z") - Date.parse(sunL[0][0] + "Z") === i * 3600000).map((x) => x[1]) } : null,
    m: [...used].filter((m) => !isE.has(m)).map((m) => nm[m]), e: [...used].filter((m) => isE.has(m)).map((m) => nm[m]),
    rh: r2(RH0 + (L && L.rh != null ? (L.rh - RH0) * sh : 0)), st: st ? { name: L.st.name, d: r1(am ? st.km : st.d), k: am ? st.k : undefined } : null, nd: L ? L.nd : 0, q: fail || (L && L.q === 1) ? 1 : 0 });
  if (kv) await brPut(kv, key, out, { p: { la, lo }, q: fail || (L && L.q === 1) ? 1 : 0, v: ver }, neu);
  return out;
}
