/* ============ KI-Vorhersage: alle Wettermodelle, selbstlernend zusammengesetzt (7 und 14 Tage) ============
   Für einen Ort:
   1. Vorhersage von 8 Wettermodellen aus aller Welt (über Open-Meteo, Tageswerte bis 16 Tage): ECMWF IFS, das KI-Modell
      ECMWF AIFS, DWD ICON, NOAA GFS, Météo-France, UK Met Office, Kanada GEM, Japan JMA.
   2. Lernen aus den letzten 3 Wochen an der nächsten Messstation (Österreich: GeoSphere TAWES bis 30 km, sonst DWD über
      Bright Sky bis 30 km): was jedes Modell 1, 2 … 7 Tage vorher für diese Tage gesagt hat (Open-Meteo „Previous Runs“,
      für die Lage und Höhe der Station), gegen die Messung. Je Modell, Vorlauf und Wert (Höchst-, Tiefstwert, Niederschlag):
      - der typische Fehler (z. B. „immer 1,2 °C zu warm“) → wird abgezogen (bei wenigen Tagen vorsichtig, gestutzt),
      - wie stark es sonst streut → je kleiner, desto mehr zählt das Modell (Gewicht 1 / Streuung²).
   3. Zusammensetzen je Tag: gewichteter Mittelwert der ausgebesserten Modelle. Ab Tag 8 (dafür gibt es keine Prüfung) mit
      den Gewichten von Tag 7, aber abgeschwächt (Modelle zählen gleicher), Fehler nur zur Hälfte abgezogen.
   Ohne Messstation in der Nähe: alle Modelle gleich, ohne Ausbessern (Mittel aus 8 Modellen ist trotzdem meist besser
   als eines allein). Ergebnis gemerkt: Lernen 12 Stunden, Vorhersage 3 Stunden. */
export const KI_M = ["ecmwf_ifs", "ecmwf_aifs025_single", "icon_seamless", "gfs_seamless", "meteofrance_seamless", "ukmo_seamless", "gem_seamless", "jma_seamless"];
export const KI_N = { ecmwf_ifs: "ECMWF IFS", ecmwf_aifs025_single: "ECMWF AIFS (KI-Modell)", icon_seamless: "DWD ICON", gfs_seamless: "NOAA GFS", meteofrance_seamless: "Météo-France", ukmo_seamless: "UK Met Office", gem_seamless: "Kanada GEM", jma_seamless: "Japan JMA" };
/* Ensembles (viele Rechenläufe je Modell, jeweils leicht verändert gestartet): ab übermorgen zusätzlich deren Mittelwert,
   ausgebessert mit dem gelernten Fehler des passenden Einzelmodells. Ab Tag 4 zählt ein Ensemble-Mittel 1,5-mal so viel wie
   ein Einzellauf (es ist dann meist genauer). Die Streuung der Läufe macht die Spanne (±) und die Regenwahrscheinlichkeit
   ehrlicher. Geprüft am 29.11.2026: alle liefern Tageswerte je Lauf über die Ensemble-API von Open-Meteo. */
const ENS = { ecmwf_ifs025: "ecmwf_ifs", gfs025: "gfs_seamless", icon_seamless: "icon_seamless", gem_global: "gem_seamless", ukmo_global_ensemble_20km: "ukmo_seamless", ecmwf_aifs025: "ecmwf_aifs025_single" };
const ENS_N = { ecmwf_ifs025: "ECMWF-Ensemble", gfs025: "NOAA-GFS-Ensemble", icon_seamless: "DWD-ICON-Ensemble", gem_global: "Kanada-GEM-Ensemble", ukmo_global_ensemble_20km: "UK-Met-Office-Ensemble", ecmwf_aifs025: "ECMWF-KI-Ensemble (AIFS)" };
async function ensDaily(h, la, lo) {
  const r = await h.tfetch("https://ensemble-api.open-meteo.com/v1/ensemble?latitude=" + la + "&longitude=" + lo + "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&forecast_days=16&timezone=auto&models=" + Object.keys(ENS).join(","), 25000);
  if (!r.ok) throw new Error("ensemble " + r.status);
  const J = await r.json(), D = J.daily || {}, E = {};
  for (const k of Object.keys(D)) {
    const m = /^(temperature_2m_max|temperature_2m_min|precipitation_sum)(?:_member\d+)?_(.+?)(?:_ensemble)?$/.exec(k);
    /* die Antwort nennt manche Ensembles anders als die Anfrage */
    const id = m && ({ ncep_gefs025: "gfs025", icon_seamless_eps: "icon_seamless" }[m[2]] || m[2]);
    if (!m || !ENS[id] || !Array.isArray(D[k])) continue;
    m[2] = id;
    const e = (E[m[2]] = E[m[2]] || { time: D.time || [], hi: [], lo: [], p: [] }), f = m[1] === "temperature_2m_max" ? "hi" : m[1] === "temperature_2m_min" ? "lo" : "p";
    e[f].push(D[k]);
  }
  return E;
}
const OM = "https://api.open-meteo.com/v1/forecast", PR = "https://previous-runs-api.open-meteo.com/v1/forecast";
const km = (a, b, c, d) => { const r = Math.PI / 180; return 6371 * Math.hypot((d - b) * r * Math.cos(((a + c) / 2) * r), (c - a) * r); };
const r1 = (v) => Math.round(v * 10) / 10;

/* Messstation in der Nähe und ihre Tageswerte (Datum in Ortszeit → {hi, lo, rr}) */
async function obsDays(h, kv, la, lo, days) {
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
      const j = await (await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min?parameters=TL,RR&station_ids=" + best.id + "&start=" + iso(start) + "&end=" + iso(end), 30000)).json();
      const P = j.features && j.features[0] && j.features[0].properties.parameters, TL = (P && P.TL && P.TL.data) || [], RR = (P && P.RR && P.RR.data) || [];
      return { st: best, pts: (j.timestamps || []).map((t, i) => ({ t: Date.parse(t) / 1000, T: TL[i], R: RR[i] })), per: 144 };
    }
  }
  /* Deutschland und Umgebung: DWD-Stationen über Bright Sky (stündlich) */
  try {
    const j = await (await h.tfetch("https://api.brightsky.dev/weather?lat=" + la.toFixed(3) + "&lon=" + lo.toFixed(3) + "&max_dist=30000&date=" + start.toISOString() + "&last_date=" + end.toISOString() + "&tz=Etc/UTC", 25000)).json();
    const W = j.weather || [], src = (j.sources || []).sort((a, b) => (a.distance || 0) - (b.distance || 0))[0];
    if (src && W.length > 100) {
      const pts = W.filter((x) => x.source_id === src.id).map((x) => ({ t: Date.parse(x.timestamp) / 1000, T: x.temperature, R: x.precipitation }));
      return { st: { name: src.station_name, la: src.lat, lo: src.lon, h: src.height, d: (src.distance || 0) / 1000 }, pts, per: 24 };
    }
  } catch (e) {}
  return null;
}

/* Lernen: Fehler je Modell und Vorlauf (1 bis 7 Tage) */
async function kiLearn(h, kv, la, lo) {
  const ob = await obsDays(h, kv, la, lo, 22);
  if (!ob || !ob.pts.length) return null;
  const hv = [];
  for (let d = 1; d <= 7; d++) hv.push("temperature_2m_previous_day" + d, "precipitation_previous_day" + d);
  const u = PR + "?latitude=" + ob.st.la.toFixed(4) + "&longitude=" + ob.st.lo.toFixed(4) + (ob.st.h != null ? "&elevation=" + Math.round(ob.st.h) : "") + "&hourly=" + hv.join(",") + "&past_days=21&forecast_days=1&timezone=auto&models=" + KI_M.join(",");
  const r = await h.tfetch(u, 30000);
  if (!r.ok) throw new Error("previous-runs " + r.status);
  const J = await r.json(), H = J.hourly || {}, T = H.time || [], off = +J.utc_offset_seconds || 0;
  /* Messung je Ortstag (vollständig: mindestens 90 % der Werte) */
  const O = new Map();
  for (const p of ob.pts) {
    if (p.T == null) continue;
    const day = new Date((p.t + off - (ob.per === 144 ? 300 : 1800)) * 1000).toISOString().slice(0, 10);
    let o = O.get(day);
    if (!o) O.set(day, (o = { hi: -99, lo: 99, rr: 0, n: 0, nr: 0 }));
    o.hi = Math.max(o.hi, p.T); o.lo = Math.min(o.lo, p.T); o.n++;
    if (p.R != null) { o.rr += +p.R; o.nr++; }
  }
  const today = new Date((Date.now() / 1000 + off) * 1000).toISOString().slice(0, 10);
  const byDay = new Map();
  T.forEach((t, i) => { const d = t.slice(0, 10); if (d < today) { if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(i); } });
  const S = {};
  for (const m of KI_M) {
    S[m] = [];
    for (let d = 1; d <= 7; d++) {
      const TA = H["temperature_2m_previous_day" + d + "_" + m], PA = H["precipitation_previous_day" + d + "_" + m], eh = [], el = [], ep = [];
      if (TA) for (const [day, ix] of byDay) {
        const o = O.get(day);
        if (!o || o.n < ob.per * 0.9 || ix.length < 23) continue;
        const v = ix.map((i) => TA[i]);
        if (v.some((x) => x == null)) continue;
        eh.push(Math.max(...v) - o.hi); el.push(Math.min(...v) - o.lo);
        if (PA && o.nr >= ob.per * 0.9) { const p = ix.map((i) => PA[i]); if (p.every((x) => x != null)) ep.push(p.reduce((a, b) => a + b, 0) - o.rr); }
      }
      const st = (E) => {
        if (E.length < 4) return null;
        const b = (E.reduce((a, x) => a + x, 0) / E.length) * (E.length / (E.length + 4));
        const s = Math.sqrt(E.reduce((a, x) => a + (x - b) ** 2, 0) / E.length);
        return [Math.max(-4, Math.min(4, Math.round(b * 100) / 100)), Math.round(s * 100) / 100, E.length];
      };
      const pm = ep.length >= 4 ? Math.round((ep.reduce((a, x) => a + Math.abs(x), 0) / ep.length) * 100) / 100 : null;
      S[m].push({ hi: st(eh), lo: st(el), p: pm });
    }
  }
  return { st: { name: ob.st.name, d: r1(ob.st.d) }, S, nd: O.size };
}

export async function bfKI(la, lo, h, kv) {
  /* Vorhersage je Ort (1 km), Gelerntes je Gegend (etwa 5 km, hängt nur an der Messstation) */
  const g5 = (v) => (Math.round(v * 20) / 20).toFixed(2), key = "ki3:" + la.toFixed(2) + ":" + lo.toFixed(2), lk = "kil:" + g5(la) + ":" + g5(lo);
  if (kv) { const c = await kv.get(key); if (c) return c; }
  let L = kv ? JSON.parse((await kv.get(lk)) || "null") : null;
  if (!L) {
    try { L = await kiLearn(h, kv, +g5(la), +g5(lo)); } catch (e) { console.error("KI lernen", e && e.message); L = null; }
    if (kv) await kv.put(lk, JSON.stringify(L || { none: 1 }), { expirationTtl: L ? 12 * 3600 : 3 * 3600 });
  }
  if (L && L.none) L = null;
  const dv = "temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,weather_code,sunshine_duration";
  const ensP = ensDaily(h, la, lo).catch((e) => { console.error("Ensembles", e && e.message); return null; });
  const r = await h.tfetch(OM + "?latitude=" + la + "&longitude=" + lo + "&daily=" + dv + "&forecast_days=16&timezone=auto&models=" + KI_M.join(","), 25000);
  if (!r.ok) throw new Error("forecast " + r.status);
  const F = await r.json(), D = F.daily || {}, days = [], used = new Set(), usedE = new Set(), EN = (await ensP) || {};
  /* Läufe eines Ensembles für einen Tag (nur vollständige Werte) */
  const ensDay = (e, f, date) => { const i = e.time.indexOf(date); if (i < 0) return []; return e[f].map((a) => a[i]).filter((v) => v != null); };
  (D.time || []).forEach((date, k) => {
    const lead = Math.max(1, Math.min(7, k)), far = k > 7;
    const row = { d: date };
    const comb = (fld, sk) => {
      let sw = 0, sv = 0, n = 0;
      const vals = [];
      for (const m of KI_M) {
        const a = D[fld + "_" + m], v = a && a[k];
        if (v == null) continue;
        const s = L && L.S[m] && L.S[m][lead - 1] && L.S[m][lead - 1][sk];
        let w = s ? 1 / (s[1] * s[1] + 0.3) : null, b = s ? s[0] : 0;
        if (far) { b *= 0.5; if (w != null) w = Math.sqrt(w); }
        vals.push({ m, v: v - b, w });
      }
      if (!vals.length) return null;
      const known = vals.filter((x) => x.w != null).map((x) => x.w).sort((a, b) => a - b), wm = known.length ? known[known.length >> 1] : 1;
      for (const x of vals) { const w = x.w != null ? x.w : wm; sw += w; sv += w * x.v; n++; used.add(x.m); }
      /* Ensembles ab übermorgen: Mittel der Läufe, Fehler und Gewicht vom passenden Einzelmodell */
      const es = [];
      if (k >= 2) for (const em of Object.keys(EN)) {
        const L2 = ensDay(EN[em], sk === "hi" ? "hi" : "lo", date);
        if (L2.length < 5) continue;
        const cp = ENS[em], s = L && L.S[cp] && L.S[cp][lead - 1] && L.S[cp][lead - 1][sk];
        let w = s ? 1 / (s[1] * s[1] + 0.3) : wm, b = s ? s[0] : 0;
        if (far) { b *= 0.5; if (s) w = Math.sqrt(w); }
        w *= k >= 4 ? 1.5 : 1;
        const mu = L2.reduce((a, x) => a + x, 0) / L2.length - b;
        sw += w; sv += w * mu; usedE.add(em + ":" + L2.length);
        es.push(Math.sqrt(L2.reduce((a, x) => a + (x - b - mu) ** 2, 0) / L2.length));
      }
      const mean = sv / sw;
      let sq = 0, sq2 = 0;
      for (const x of vals) sq += (x.w != null ? x.w : wm) * (x.v - mean) ** 2;
      for (const x of vals) sq2 += x.w != null ? x.w : wm;
      const ms = Math.sqrt(sq / sq2), ens = es.length ? es.reduce((a, x) => a + x, 0) / es.length : 0;
      /* Spanne: die größere aus „Modelle untereinander“ und „Läufe der Ensembles“ */
      return { v: mean, s: Math.max(ms, ens), n };
    };
    const hi = comb("temperature_2m_max", "hi"), lo2 = comb("temperature_2m_min", "lo");
    if (!hi || !lo2) return;
    row.hi = r1(hi.v); row.lo = r1(Math.min(lo2.v, hi.v)); row.s = r1((hi.s + lo2.s) / 2); row.n = hi.n;
    /* Niederschlag: Menge gewichtet nach dem mittleren Mengenfehler, Wahrscheinlichkeit = gewichteter Anteil der Modelle ab 0,5 mm */
    let sw = 0, sp = 0, swet = 0, ssd = 0, nsd = 0, ssn = 0, np = 0;
    const codes = {};
    for (const m of KI_M) {
      const p = D["precipitation_sum_" + m] && D["precipitation_sum_" + m][k];
      if (p == null) continue;
      const s = L && L.S[m] && L.S[m][lead - 1], pm = s && s.p != null ? s.p : null;
      let w = pm != null ? 1 / (pm + 0.5) ** 2 : 1;
      if (far) w = Math.sqrt(w);
      sw += w; sp += w * p; np++; if (p >= 0.5) swet += w;
      const sn = D["snowfall_sum_" + m] && D["snowfall_sum_" + m][k]; if (sn != null) ssn += w * sn;
      const sd = D["sunshine_duration_" + m] && D["sunshine_duration_" + m][k]; if (sd != null) { ssd += sd; nsd++; }
      const c = D["weather_code_" + m] && D["weather_code_" + m][k]; if (c != null) codes[c] = (codes[c] || 0) + w;
    }
    /* Ensembles: Menge als weiteres Modell, Wahrscheinlichkeit = Anteil der Läufe ab 0,5 mm (halb Modelle, halb Läufe) */
    let ep = 0, en = 0, ewet = 0, epw = 0;
    if (k >= 2 && sw) for (const em of Object.keys(EN)) {
      const P2 = ensDay(EN[em], "p", date);
      if (P2.length < 5) continue;
      const s = L && L.S[ENS[em]] && L.S[ENS[em]][lead - 1], pm = s && s.p != null ? s.p : null;
      let w = pm != null ? 1 / (pm + 0.5) ** 2 : sw / Math.max(1, np);
      if (far) w = Math.sqrt(w);
      w *= k >= 4 ? 1.5 : 1;
      ep += w * (P2.reduce((a, x) => a + x, 0) / P2.length); epw += w;
      ewet += P2.filter((x) => x >= 0.5).length; en += P2.length;
    }
    if (sw) {
      const pw0 = swet / sw;
      row.p = r1((sp + ep) / (sw + epw)); row.pw = Math.round((en ? (pw0 + ewet / en) / 2 : pw0) * 100); row.sn = r1(ssn / sw);
      /* Wetter-Symbol: passend zur Wahrscheinlichkeit aus den Modellen mit bzw. ohne Niederschlag, das meistgewichtete */
      const wetC = Object.keys(codes).filter((c) => +c >= 51), dryC = Object.keys(codes).filter((c) => +c < 51), pick = (L2) => L2.sort((a, b) => codes[b] - codes[a] || b - a)[0];
      const c = row.pw >= 50 && wetC.length ? pick(wetC) : dryC.length ? pick(dryC) : pick(Object.keys(codes));
      if (c != null) row.c = +c;
    }
    if (nsd) row.sd = Math.round(ssd / nsd);
    days.push(row);
  });
  const eN = {};
  for (const x of usedE) { const [em, c] = x.split(":"); eN[em] = Math.max(eN[em] || 0, +c); }
  const out = JSON.stringify({ at: Math.round(Date.now() / 1000), days, m: [...used].map((m) => KI_N[m] || m), e: Object.keys(eN).map((em) => ENS_N[em] + " (" + eN[em] + " Läufe)"), st: L ? L.st : null, nd: L ? L.nd : 0 });
  if (kv) await kv.put(key, out, { expirationTtl: 3 * 3600 });
  return out;
}
