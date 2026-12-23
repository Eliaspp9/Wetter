/* ============ KI-Vorhersage: alle Wettermodelle und Ensembles, selbstlernend zusammengesetzt (morgen bis Tag 16) ============
   Neu gemacht am 23.12.2026. Für einen Ort:
   1. Vorhersage von 13 Einzelmodellen (die weltweiten, die 2-km-Modelle für Mitteleuropa, die KI-Modelle AIFS und AICON) und
      von rund 9 Ensembles (jeweils das Mittel vieler Rechenläufe, darunter die KI-Ensembles von ECMWF und Google), stündlich,
      über Open-Meteo.
   2. Lernen aus den letzten 4 Wochen an der nächsten Messstation (Österreich: GeoSphere TAWES bis 30 km, sonst DWD über
      Bright Sky bis 30 km): was jedes Modell und jedes Ensemble 1, 2 … 7 Tage vorher gesagt hat (Open-Meteo „Previous Runs“),
      gegen die Messung. Je Modell und Vorlauf: typischer Fehler von Höchst- und Tiefstwert und je Tageszeit (wird abgezogen),
      wie stark es sonst streut, wie weit die Regenmenge und wie weit die Sonnenstunden danebenlagen.
   3. Zusammensetzen je Tag: Temperatur aus den 8 besten (Gewicht 1 / Streuung²), Höchst- und Tiefstwert aus Tageswerten und
      Stundenverlauf gemittelt; dazu der Stundenverlauf selbst. Regen aus allen Einzelmodellen, Sonnenstunden aus den 3 besten,
      je an die Messung angeglichen. Ab Tag 8 (dafür gibt es keine Prüfung) mit den Werten von Tag 7, abgeschwächt.
   Geprüft am 23.12.2026 an 30 Stationen in Österreich, 84 bis 86 Tage (Ende September bis Dezember), jeweils nur mit den Tagen
   davor gelernt; vorher waren es 8 Modelle, dazu 6 Ensembles, die fälschlich mit dem Fehler des Einzelmodells ausgebessert
   wurden (die Mittel laufen aber viel gröber, das machte die Vorhersage schlechter als ganz ohne Ensembles):
      Höchst-/Tiefstwert, Fehler im Mittel:  Tag 2: 1,27 statt 1,55 °C, Tag 3: 1,38 statt 1,64, Tag 4: 1,53 statt 1,88,
                                             Tag 5: 1,75 statt 2,00, Tag 6: 1,97 statt 2,16, Tag 7: 2,21 statt 2,41 °C
      Stundenwerte: 9 bis 10 % genauer als der gestreckte Verlauf von ECMWF
      Regen je Tag: Tag 2: 1,10 statt 1,18 mm, Tag 3: 1,21 statt 1,30 (ohne Ensemble-Mittel; die sind zu oft ein bisschen nass)
      Sonnenstunden: Tag 2: 1,6 statt 3,0 Stunden, Tag 4: 1,8 statt 3,1, Tag 6: 2,1 statt 3,4 (im Hochnebel sagen alle zu viel Sonne)
   Google WeatherNext 3 (seit September 2026) hat noch kein Archiv älterer Vorhersagen: der Server merkt sich seine Vorhersage
   einmal am Tag je Station (KV w3:) und nimmt es dazu, sobald es dort 8 Tage geprüft ist.
   Ohne Messstation in der Nähe: die 8 im Allgemeinen besten, ohne Ausbessern. */
/* [Kennung bei Open-Meteo, Name, üblicher Fehler in °C 4 Tage vorher (für Orte ohne Messstation), 1: nur Europa, 2: nur außerhalb] */
const DET = [
  ["ecmwf_ifs", "ECMWF IFS", 1.91], ["ecmwf_aifs025_single", "ECMWF AIFS (KI-Modell)", 1.62], ["icon_seamless", "DWD ICON", 1.78],
  ["gfs_seamless", "NOAA GFS", 2.14], ["meteofrance_seamless", "Météo-France", 1.95], ["ukmo_seamless", "UK Met Office", 1.95],
  ["gem_seamless", "Kanada GEM", 2.08], ["jma_seamless", "Japan JMA", 2.13], ["dwd_aicon_global_native", "DWD AICON (KI-Modell)", 1.85],
  ["icon_eu", "DWD ICON-EU", 1.78, 1], ["meteoswiss_icon_ch2", "MeteoSchweiz ICON-CH2", 1.72, 1],
  ["chmi_aladin_central_europe_2km", "ČHMÚ Aladin", 1.8, 1], ["italia_meteo_arpae_icon_2i", "ItaliaMeteo ICON-2I", 1.8, 1]];
const WN3 = "google_weathernext3_ensemble_mean";
const ENM = [
  ["ecmwf_aifs_europe_ensemble_mean", "ECMWF AIFS-Ensemble (KI)", 1.61, 1], ["ecmwf_ifs_europe_ensemble_mean", "ECMWF-Ensemble", 1.81, 1],
  ["ecmwf_aifs025_ensemble_mean", "ECMWF AIFS-Ensemble (KI)", 1.63, 2], ["ecmwf_ifs025_ensemble_mean", "ECMWF-Ensemble", 1.85, 2],
  ["google_weathernext2_ensemble_mean", "Google WeatherNext 2 (KI)", 1.71], [WN3, "Google WeatherNext 3 (KI)", null],
  ["meteoswiss_icon_ch2_ensemble_mean", "MeteoSchweiz-Ensemble", 1.69, 1], ["dwd_icon_eu_eps_ensemble_mean", "DWD-ICON-EU-Ensemble", 1.82, 1],
  ["dwd_icon_eps_ensemble_mean", "DWD-ICON-Ensemble", 1.78], ["ncep_gefs025_ensemble_mean", "NOAA-Ensemble", 2.06],
  ["cmc_gem_geps_ensemble_mean", "Kanada-Ensemble", 2.04], ["ukmo_global_ensemble_mean_20km", "UK-Met-Office-Ensemble", 2.04]];
/* Sonnenscheindauer liefern bei den Ensembles nur diese */
const SUNE = new Set(["ecmwf_aifs_europe_ensemble_mean", "ecmwf_ifs_europe_ensemble_mean"]);
const isEU = (la, lo) => la > 30 && la < 72 && lo > -25 && lo < 45;
const pickM = (L, eu) => L.filter((x) => !x[3] || (x[3] === 1) === eu);
const TOP = 8, LW = 28;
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
const OM = "https://api.open-meteo.com/v1/forecast", OE = "https://ensemble-api.open-meteo.com/v1/ensemble", PR = "https://previous-runs-api.open-meteo.com/v1/forecast";
const km = (a, b, c, d) => { const r = Math.PI / 180; return 6371 * Math.hypot((d - b) * r * Math.cos(((a + c) / 2) * r), (c - a) * r); };
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const g5 = (v) => (Math.round(v * 20) / 20).toFixed(2);
const dPlus = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);

/* Messstation in der Nähe: Werte alle 10 Minuten (GeoSphere) bzw. stündlich (DWD): t (Ende), T, R (mm), S (Sonne in Sekunden) */
async function obsPts(h, kv, la, lo, days) {
  const end = new Date(Math.floor(Date.now() / 3600000) * 3600000), start = new Date(end.getTime() - days * 86400000), iso = (d) => d.toISOString().slice(0, 16);
  if (la >= 46.3 && la <= 49.1 && lo >= 9.4 && lo <= 17.2) {
    let meta = kv ? JSON.parse((await kv.get("ki:meta")) || "null") : null;
    if (!meta) {
      const m = await (await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min/metadata", 20000)).json();
      meta = (m.stations || []).filter((x) => x.is_active !== false && x.altitude != null).map((x) => [x.id, x.name, +x.lat, +x.lon, +x.altitude]);
      if (kv) await kv.put("ki:meta", JSON.stringify(meta), { expirationTtl: 7 * 86400 });
    }
    let best = null;
    for (const x of meta) { const d = km(la, lo, x[2], x[3]); if (d <= 30 && (!best || d < best.d)) best = { id: x[0], name: x[1], la: x[2], lo: x[3], h: x[4], d }; }
    if (best) {
      const j = await (await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min?parameters=TL,RR,SO&station_ids=" + best.id + "&start=" + iso(start) + "&end=" + iso(end), 30000)).json();
      const P = (j.features && j.features[0] && j.features[0].properties.parameters) || {}, g = (k) => (P[k] && P[k].data) || [], TL = g("TL"), RR = g("RR"), SO = g("SO");
      return { st: best, pts: (j.timestamps || []).map((t, i) => ({ t: Date.parse(t) / 1000, T: TL[i], R: RR[i] != null && RR[i] >= 0 ? RR[i] : null, S: SO[i] })), per: 6 };
    }
  }
  /* Deutschland und Umgebung: DWD-Stationen über Bright Sky (stündlich). Eine Station hat dort mehrere Quellen (ältere Tage
     „historical“, die letzten „recent“ bzw. „synop“): alle nehmen, sonst fehlt ein Teil der Tage */
  try {
    const j = await (await h.tfetch("https://api.brightsky.dev/weather?lat=" + la.toFixed(3) + "&lon=" + lo.toFixed(3) + "&max_dist=30000&date=" + start.toISOString() + "&last_date=" + end.toISOString() + "&tz=Etc/UTC", 25000)).json();
    const W = j.weather || [], SR = (j.sources || []).filter((x) => x.observation_type !== "forecast" && x.height != null).sort((a, b) => (a.distance || 0) - (b.distance || 0)), src = SR[0];
    if (src && W.length > 100) {
      const ids = new Set(SR.filter((x) => (src.dwd_station_id && x.dwd_station_id === src.dwd_station_id) || (src.wmo_station_id && x.wmo_station_id === src.wmo_station_id) || x.id === src.id).map((x) => x.id)), seen = new Set(), pts = [];
      for (const x of W) { const t = Date.parse(x.timestamp) / 1000; if (!ids.has(x.source_id) || x.temperature == null || seen.has(t)) continue; seen.add(t); pts.push({ t, T: x.temperature, R: x.precipitation, S: x.sunshine != null ? x.sunshine * 60 : null }); }
      return { st: { id: src.dwd_station_id || src.id, name: src.station_name, la: src.lat, lo: src.lon, h: src.height, d: (src.distance || 0) / 1000 }, pts, per: 1 };
    }
  } catch (e) {}
  return null;
}

/* Lernen für eine Gegend (Station). quick: nur die Einzelmodelle (schnell, beim ersten Öffnen eines neuen Orts); die Ensembles
   dauern beim Archiv bis zu einer Minute und kommen kurz danach vom Minuten-Lauf dazu (kiTick) */
export async function kiLearn(h, kv, la, lo, quick) {
  const ob = await obsPts(h, kv, la, lo, LW + 1);
  if (!ob || !ob.pts.length) return null;
  /* Lage auf 4 Stellen gerundet (überall gleich, sonst fände sich das eigene Archiv der Station nicht wieder) */
  ob.st.la = Math.round(ob.st.la * 1e4) / 1e4; ob.st.lo = Math.round(ob.st.lo * 1e4) / 1e4;
  const eu = isEU(ob.st.la, ob.st.lo), LD = [1, 2, 3, 4, 5, 6, 7], SL = [1, 2, 4, 6];
  const D = pickM(DET, eu).map((x) => x[0]), E = pickM(ENM, eu).map((x) => x[0]).filter((m) => m !== WN3);
  const base = PR + "?latitude=" + ob.st.la.toFixed(4) + "&longitude=" + ob.st.lo.toFixed(4) + (ob.st.h != null ? "&elevation=" + Math.round(ob.st.h) : "") + "&past_days=" + LW + "&forecast_days=1&timezone=auto";
  const get = async (vars, models, ms) => { const r = await h.tfetch(base + "&hourly=" + vars.join(",") + "&models=" + models.join(","), ms); if (!r.ok) throw new Error("previous-runs " + r.status); return r.json(); };
  const vT = LD.map((d) => "temperature_2m_previous_day" + d), vP = LD.map((d) => "precipitation_previous_day" + d), vS = SL.map((d) => "sunshine_duration_previous_day" + d);
  const [J, JE, W3] = await Promise.all([
    get(vT.concat(vP, vS), D, 40000),
    quick ? null : get(vT.concat(vS), E, 110000).catch(() => get(vT.concat(vS), E, 110000)).catch((e) => { console.warn("KI lernen, Ensembles", e && e.message); return null; }),
    kv ? kv.get(w3Key(ob.st)).then((x) => JSON.parse(x || "null")).catch(() => null) : null]);
  const H = J.hourly || {}, T = H.time || [], off = +J.utc_offset_seconds || 0, now = Date.now() / 1000;
  const U = T.map((t) => Date.parse(t + "Z") / 1000 - off), day = T.map((t) => t.slice(0, 10)), hh = T.map((t) => +t.slice(11, 13));
  const today = new Date((now + off) * 1000).toISOString().slice(0, 10);
  /* Messung: Temperatur zur vollen Stunde; Höchst- und Tiefstwert, Regen und Sonne je Ortstag (vollständig: mindestens 90 %) */
  const OT = new Map(), OD = new Map();
  for (const p of ob.pts) {
    if (p.T != null && p.t % 3600 === 0) OT.set(p.t, p.T);
    const d1 = new Date((p.t + off - (ob.per === 6 ? 300 : 1800)) * 1000).toISOString().slice(0, 10), hr = Math.ceil(p.t / 3600) * 3600, d2 = new Date((hr + off) * 1000).toISOString().slice(0, 10);
    const get2 = (d) => { let o = OD.get(d); if (!o) OD.set(d, (o = { hi: -99, lo: 99, n: 0, rr: 0, nr: 0, so: 0, ns: 0 })); return o; };
    if (p.T != null) { const o = get2(d1); o.hi = Math.max(o.hi, p.T); o.lo = Math.min(o.lo, p.T); o.n++; }
    if (p.R != null) { const o = get2(d2); o.rr += +p.R; o.nr++; }
    if (p.S != null) { const o = get2(d2); o.so += +p.S; o.ns++; }
  }
  const full = 24 * ob.per * 0.9, by = new Map();
  T.forEach((t, i) => { if (day[i] < today) { if (!by.has(day[i])) by.set(day[i], []); by.get(day[i]).push(i); } });
  const obT = U.map((u) => { const v = u <= now ? OT.get(u) : null; return v == null ? NaN : v; });
  const stat = (A) => { if (A.length < 8) return null; const b = Math.max(-4, Math.min(4, A.reduce((a, x) => a + x, 0) / (A.length + 4))); return [r2(b), r2(Math.sqrt(A.reduce((a, x) => a + (x - b) ** 2, 0) / A.length))]; };
  const temp = (A) => {
    if (!A) return null;
    const eh = [], el = [];
    for (const [d, ix] of by) { const o = OD.get(d); if (!o || o.n < full || ix.length < 23) continue; let a = -99, b = 99, ok = true; for (const i of ix) { const v = A[i]; if (v == null) { ok = false; break; } if (v > a) a = v; if (v < b) b = v; } if (ok) { eh.push(a - o.hi); el.push(b - o.lo); } }
    const sh = stat(eh), sl = stat(el);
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
  const rain = (A) => { if (!A) return null; let a = 0, n = 0; for (const [d, ix] of by) { const o = OD.get(d); if (!o || o.nr < full || ix.length < 23) continue; const v = dsum(A, ix); if (v == null) continue; a += Math.abs(v - o.rr); n++; } return n >= 8 ? r2(a / n) : null; };
  /* Sonne: Faktor (Messung + 1 h) / (Vorhersage + 1 h) und mittlerer Fehler der Tagessumme danach (Stunden) */
  const sun = (A) => { if (!A) return null; const X = []; let f = 0, o = 0; for (const [d, ix] of by) { const q = OD.get(d); if (!q || q.ns < full || ix.length < 23) continue; const v = dsum(A, ix); if (v == null) continue; X.push([v, q.so]); f += v; o += q.so; } if (X.length < 8) return null; const k = Math.max(0.15, Math.min(1.5, (o + 3600) / (f + 3600))); return [r2(k), r2(X.reduce((a, [v, q]) => a + Math.abs(v * k - q), 0) / X.length / 3600)]; };
  const S = {};
  const add = (HH, m) => {
    const R = LD.map((d) => { const t = temp(HH["temperature_2m_previous_day" + d + "_" + m]), p = rain(HH["precipitation_previous_day" + d + "_" + m]); if (!t && p == null) return null; const o = t || {}; if (p != null) o.p = p; return o; });
    const u = SL.map((d) => sun(HH["sunshine_duration_previous_day" + d + "_" + m]));
    if (R.some(Boolean) || u.some(Boolean)) S[m] = { d: R, u };
  };
  for (const m of D) add(H, m);
  /* die zweite Antwort hat dieselben Zeiten (gleiche Station, gleicher Zeitraum) */
  if (JE && JE.hourly && JE.hourly.time && JE.hourly.time[0] === T[0]) for (const m of E) add(JE.hourly, m);
  /* WeatherNext 3 aus dem eigenen Archiv: Vorhersage, die am Tag d − L gemerkt wurde */
  if (W3 && Array.isArray(W3.S) && W3.S.length >= 8) {
    const M = new Map(W3.S.map((x) => [x.d, x]));
    const R = LD.map((L) => temp(U.map((u, i) => { const x = M.get(dPlus(day[i], -L)); if (!x) return null; const v = x.T[Math.round((u - x.h0) / 3600)]; return v == null ? null : v / 10; })));
    if (R.some(Boolean)) S[WN3] = { d: R, u: [null, null, null, null] };
  }
  if (!Object.keys(S).length) return null;
  return { at: Math.round(now), q: quick || !JE ? 1 : 0, st: { id: ob.st.id, name: ob.st.name, d: r1(ob.st.d), la: ob.st.la, lo: ob.st.lo, h: ob.st.h }, S, nd: [...OD.values()].filter((o) => o.n >= full).length };
}
const w3Key = (st) => "w3:" + (+st.la).toFixed(3) + ":" + (+st.lo).toFixed(3);
const klPut = (kv, k, L) => kv.put("kl5:" + k, JSON.stringify(L), { expirationTtl: L.none ? 3 * 3600 : 8 * 86400, metadata: { at: L.at || Math.round(Date.now() / 1000), q: L.q || 0, none: L.none ? 1 : 0 } });

/* Verzeichnis der benutzten Gegenden (für den Minuten-Lauf) */
async function kiUse(kv, k, st) {
  try {
    const U = JSON.parse((await kv.get("kl:use")) || "{}"), now = Math.round(Date.now() / 1000), o = U[k];
    if (o && now - o.u < 3 * 3600 && (o.st || !st)) return;
    U[k] = { u: now, st: st ? [st.la, st.lo, st.h] : (o && o.st) || null };
    for (const q of Object.keys(U)) if (now - U[q].u > 14 * 86400) delete U[q];
    await kv.put("kl:use", JSON.stringify(U));
  } catch (e) {}
}
/* Minuten-Lauf (alle 5 Minuten): 1. WeatherNext 3 einmal am Tag je Station merken, 2. für eine Gegend neu lernen, wenn das
   Gelernte älter als 12 Stunden ist oder die Ensembles noch fehlen */
export async function kiTick(env, h) {
  const kv = env.GM;
  if (!kv) return;
  const U = JSON.parse((await kv.get("kl:use")) || "{}"), now = Date.now() / 1000;
  const K = Object.keys(U).filter((k) => now - U[k].u < 10 * 86400).sort((a, b) => U[b].u - U[a].u).slice(0, 8);
  if (!K.length) return;
  const D = new Date();
  if (D.getUTCHours() >= 11) await w3Snap(kv, h, K.map((k) => U[k].st).filter(Boolean)).catch((e) => console.warn("WeatherNext 3", e && e.message));
  let pick = null;
  for (const k of K) {
    const m = await kv.getWithMetadata("kl5:" + k, { type: "stream" });
    try { if (m.value) await m.value.cancel(); } catch (e) {}
    const md = m.metadata, age = md ? now - md.at : 1e9;
    if (md && md.none) continue;
    /* ohne Ensembles: höchstens jede Stunde ein neuer Versuch */
    if (age > (md && md.q ? (md.q > 1 ? 3600 : 0) : 12 * 3600)) { pick = k; break; }
  }
  if (!pick) return;
  const [la, lo] = pick.split(":").map(Number), L = await kiLearn(h, kv, la, lo, false);
  if (!L) return;
  if (L.q) L.q = 2;
  await klPut(kv, pick, L);
  U[pick].st = [L.st.la, L.st.lo, L.st.h];
  await kv.put("kl:use", JSON.stringify(U));
}
/* Vorhersage von WeatherNext 3 für heute und die nächsten 8 Tage merken (Zehntelgrad je Stunde ab 0 Uhr UTC), 37 Tage lang */
async function w3Snap(kv, h, ST) {
  const d = new Date().toISOString().slice(0, 10), h0 = Date.parse(d + "T00:00:00Z") / 1000, todo = [], seen = new Set();
  for (const s of ST) {
    const st = { la: s[0], lo: s[1], h: s[2] }, k = w3Key(st);
    if (seen.has(k)) continue;
    seen.add(k);
    const m = await kv.getWithMetadata(k, { type: "stream" });
    try { if (m.value) await m.value.cancel(); } catch (e) {}
    if (!m.metadata || m.metadata.d !== d) todo.push([k, st]);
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

export async function bfKI(la, lo, h, kv) {
  /* Vorhersage je Ort (1 km), Gelerntes je Gegend (etwa 5 km, hängt nur an der Messstation) */
  const key = "ki4:" + la.toFixed(2) + ":" + lo.toFixed(2), gk = g5(la) + ":" + g5(lo);
  if (kv) { const c = await kv.get(key); if (c) return c; }
  let L = kv ? JSON.parse((await kv.get("kl5:" + gk)) || "null") : null;
  if (!L) {
    try { L = await kiLearn(h, kv, +g5(la), +g5(lo), true); } catch (e) { console.error("KI lernen", e && e.message); L = null; }
    if (kv) await klPut(kv, gk, L || { none: 1 });
  }
  if (L && L.none) L = null;
  if (kv && L) await kiUse(kv, gk, L.st);
  const eu = isEU(la, lo), D = pickM(DET, eu), E = pickM(ENM, eu).filter((x) => x[0] !== WN3 || (L && L.S[WN3])), nm = {}, pri = {};
  for (const x of D.concat(E)) { nm[x[0]] = x[1]; pri[x[0]] = x[2]; }
  const at = "latitude=" + la + "&longitude=" + lo + "&forecast_days=16&timezone=auto";
  const memP = ensDaily(h, la, lo).catch((e) => { console.error("Ensembles", e && e.message); return null; });
  const enP = h.tfetch(OE + "?" + at + "&hourly=temperature_2m,sunshine_duration&models=" + E.map((x) => x[0]).join(","), 25000).then((r) => { if (!r.ok) throw new Error("" + r.status); return r.json(); }).catch((e) => { console.error("Ensemble-Mittel", e && e.message); return null; });
  const r = await h.tfetch(OM + "?" + at + "&hourly=temperature_2m,precipitation,snowfall,sunshine_duration&daily=weather_code,daylight_duration&models=" + D.map((x) => x[0]).join(","), 25000);
  if (!r.ok) throw new Error("forecast " + r.status);
  const F = await r.json(), H = F.hourly || {}, HE = ((await enP) || {}).hourly || {}, DD = F.daily || {}, EN = (await memP) || {}, T = H.time || [];
  const same = HE.time && HE.time[0] === T[0];
  const ser = (v, m) => H[v + "_" + m] || (same ? HE[v + "_" + m] : null) || null;
  const by = new Map(), hh = T.map((t) => +t.slice(11, 13));
  T.forEach((t, i) => { const d = t.slice(0, 10); if (!by.has(d)) by.set(d, []); by.get(d).push(i); });
  const ids = D.map((x) => x[0]).concat(same ? E.map((x) => x[0]) : []), isE = new Set(E.map((x) => x[0])), detI = D.map((x) => x[0]);
  const days = [], used = new Set(), curve = [];
  const ensDay = (e, f, date) => { const i = e.time.indexOf(date); if (i < 0) return []; return e[f].map((a) => a[i]).filter((v) => v != null); };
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
      const s = L && L.S[m] && L.S[m].d[lead - 1];
      /* mit Gelerntem zählt nur, was geprüft ist */
      if (L ? !(s && s.h) : pri[m] == null) continue;
      C.push({ m, A, hi: a, lo: b, s });
    }
    if (!C.length) return;
    const comb = (f, sk) => {
      let V = C.map((x) => ({ m: x.m, v: x[f] - (x.s ? x.s[sk][0] * (far ? 0.5 : 1) : 0), sd: x.s ? x.s[sk][1] : pri[x.m] })).sort((p, q) => p.sd - q.sd);
      if (!far) V = V.slice(0, TOP);
      let sw = 0, sv = 0;
      for (const x of V) { let w = 1 / (x.sd * x.sd + 0.3); if (far) w = Math.sqrt(w) * (isE.has(x.m) ? 1.5 : 1); x.w = w; sw += w; sv += w * x.v; used.add(x.m); }
      const mean = sv / sw; let sq = 0;
      for (const x of V) sq += x.w * (x.v - mean) ** 2;
      /* Spanne: die größere aus „Modelle untereinander“ und „Läufe der Ensembles“ */
      let es = 0, en = 0;
      if (k >= 2) for (const em of Object.keys(EN)) { const Q = ensDay(EN[em], f, date); if (Q.length < 5) continue; const mu = Q.reduce((a, x) => a + x, 0) / Q.length; es += Math.sqrt(Q.reduce((a, x) => a + (x - mu) ** 2, 0) / Q.length); en++; }
      return { v: mean, s: Math.max(Math.sqrt(sq / sw), en ? es / en : 0), n: V.length };
    };
    const hi = comb("hi", "h"), lo2 = comb("lo", "l");
    let vh = hi.v, vl = Math.min(lo2.v, hi.v);
    /* Stundenverlauf (bis Tag 7): die 8 besten je Stunde, je Tageszeit ausgebessert. Höchst- und Tiefstwert: Mitte aus der
       Tagesmischung und dem Verlauf; der Verlauf wird nur an seinen Spitzen sanft dorthin gezogen */
    if (!far) {
      const V = C.map((x) => ({ A: x.A, B: x.s ? x.s.B : null, e: x.s ? x.s.e : pri[x.m] })).sort((p, q) => p.e - q.e).slice(0, TOP), Z = [];
      let mx = -99, mn = 99;
      for (const i of ix) { let sw = 0, sv = 0; for (const x of V) { const w = 1 / (x.e * x.e + 0.3); sw += w; sv += w * (x.A[i] - (x.B ? x.B[hh[i]] : 0)); } const t = sv / sw; Z.push(t); if (t > mx) mx = t; if (t < mn) mn = t; }
      vh = (vh + mx) / 2; vl = Math.min(vh, (vl + mn) / 2);
      const mid = (mx + mn) / 2, hf = Math.max(0.5, (mx - mn) / 2);
      ix.forEach((i, q) => { const u = (Z[q] - mid) / hf; curve.push([T[i], r1(Math.max(vl, Math.min(vh, u >= 0 ? Z[q] + (vh - mx) * Math.min(1, u) ** 3 : Z[q] + (vl - mn) * Math.min(1, -u) ** 3)))]); });
    }
    row.hi = r1(vh); row.lo = r1(vl); row.s = r1((hi.s + lo2.s) / 2); row.n = hi.n;
    /* Niederschlag aus den Einzelmodellen: Menge gewichtet nach dem mittleren Mengenfehler, Wahrscheinlichkeit = gewichteter
       Anteil der Modelle ab 0,5 mm (zur Hälfte mit dem Anteil der Ensemble-Läufe gemischt) */
    let sw = 0, sp = 0, swet = 0, ssn = 0, np = 0;
    const anyP = L && detI.some((m) => L.S[m] && L.S[m].d[lead - 1] && L.S[m].d[lead - 1].p != null);
    const codes = {}, sumOf = (v, m) => { const A = ser(v, m); if (!A) return null; let a = 0; for (const i of ix) { if (A[i] == null) return null; a += A[i]; } return a; };
    for (const m of detI) {
      const p = sumOf("precipitation", m);
      if (p == null) continue;
      const s = L && L.S[m] && L.S[m].d[lead - 1], pm = s && s.p != null ? s.p : null;
      /* mit Gelerntem zählt nur, was geprüft ist (misst die Station keinen Regen: alle gleich) */
      if (anyP && pm == null && !far) continue;
      let w = pm != null ? 1 / (pm + 0.5) ** 2 : anyP ? 0.15 : 1;
      if (far) w = Math.sqrt(w);
      sw += w; sp += w * p; np++; if (p >= 0.5) swet += w;
      const sn = sumOf("snowfall", m); if (sn != null) ssn += w * sn;
      const c = DD["weather_code_" + m] && DD["weather_code_" + m][k]; if (c != null) codes[c] = (codes[c] || 0) + w;
    }
    /* Ensembles: Anteil der Läufe ab 0,5 mm; ab Tag 8 auch ihre Menge */
    let ep = 0, epw = 0, en = 0, ewet = 0;
    if (k >= 2 && sw) for (const em of Object.keys(EN)) {
      const P2 = ensDay(EN[em], "p", date);
      if (P2.length < 5) continue;
      if (far) { const w = (sw / Math.max(1, np)) * 1.5; ep += w * (P2.reduce((a, x) => a + x, 0) / P2.length); epw += w; }
      ewet += P2.filter((x) => x >= 0.5).length; en += P2.length;
    }
    if (sw) {
      const pw0 = swet / sw;
      row.p = r1((sp + ep) / (sw + epw)); row.pw = Math.round((en ? (pw0 + ewet / en) / 2 : pw0) * 100); row.sn = r1(ssn / sw);
    }
    /* Sonnenstunden: die 3 besten, je an die gemessene Sonnenscheindauer angeglichen */
    const ui = k <= 1 ? 0 : k <= 3 ? 1 : k <= 5 ? 2 : 3, SU = [], SQ = [];
    for (const m of ids) {
      if (isE.has(m) && !SUNE.has(m)) continue;
      const x = sumOf("sunshine_duration", m);
      if (x == null) continue;
      const u = L && L.S[m] && L.S[m].u[ui];
      if (u) { SU.push([x * u[0], u[1]]); SQ.push(u[0]); } else if (!isE.has(m)) SU.push([x, 99]);
    }
    let dl = null; for (const q of ["daylight_duration"].concat(detI.map((m) => "daylight_duration_" + m))) if (DD[q] && DD[q][k] != null) { dl = +DD[q][k]; break; }
    if (SU.length) {
      SU.sort((a, b) => a[1] - b[1]);
      const good = SU.filter((x) => x[1] < 99), take = far && good.length ? good : good.length ? good.slice(0, 3) : SU;
      let v = take.reduce((a, x) => a + x[0], 0) / take.length;
      if (dl > 0) v = Math.min(v, dl);
      row.sd = Math.round(v);
    }
    /* Wetter-Symbol: nass aus den Codes der Modelle; trocken nach dem Anteil Sonne am Tageslicht (wie in der App für heute und
       morgen), wenn die Sonnenstunden an der Messung geprüft sind, sonst das meistgewichtete Modell */
    if (Object.keys(codes).length) {
      const wetC = Object.keys(codes).filter((c) => +c >= 51), dryC = Object.keys(codes).filter((c) => +c < 51), pick = (Q) => Q.sort((a, b) => codes[b] - codes[a] || b - a)[0];
      const wet = row.pw >= 50 && wetC.length, c = wet ? pick(wetC) : dryC.length ? pick(dryC) : pick(Object.keys(codes));
      if (c != null) row.c = +c;
      if (!wet && row.c < 51 && SQ.length && dl > 0 && row.sd != null) { const f = row.sd / dl; if (!((row.c === 45 || row.c === 48) && f < 0.2)) row.c = f >= 0.75 ? 0 : f >= 0.5 ? 1 : f >= 0.2 ? 2 : 3; }
    }
    days.push(row);
  });
  const out = JSON.stringify({
    at: Math.round(Date.now() / 1000), days, T: curve.length ? { t: curve[0][0], v: curve.map((x) => x[1]) } : null,
    m: [...used].filter((m) => !isE.has(m)).map((m) => nm[m]), e: [...used].filter((m) => isE.has(m)).map((m) => nm[m]),
    st: L ? { name: L.st.name, d: L.st.d } : null, nd: L ? L.nd : 0, q: L && L.q === 1 ? 1 : 0 });
  if (kv) await kv.put(key, out, { expirationTtl: L && L.q === 1 ? 900 : 3 * 3600 });
  return out;
}
