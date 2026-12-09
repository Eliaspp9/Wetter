import { metarArea, metarHist } from "./metar.js";
/* ============ Welche Modelle treffen hier die Temperatur am besten – mit der Vorhersage vom Vortag ============
   Bisher wurde nur mit den letzten 2 Tagen bewertet, und zwar mit den Werten, die Open-Meteo für die Vergangenheit liefert:
   das sind meist ganz frische Rechenläufe. Modelle, die jede Stunde neu rechnen (ICON-D2), sahen dadurch besser aus,
   und der Fehler, den die Vorhersage am Vortag wirklich hatte, blieb unsichtbar.
   Hier: die Vorhersage vom Vortag jedes Modells (Open-Meteo „Previous Runs“, temperature_2m_previous_day1) gegen die
   Messung an den Stationen in der Nähe, die letzten 10 Tage:
   - je Modell und Tageszeit (8 Blöcke zu 3 Stunden, Ortszeit) der typische Fehler (vorsichtig: Summe / (Anzahl + 6)),
   - je Modell der Fehler, der danach übrig bleibt (Wurzel aus dem mittleren Fehlerquadrat).
   Die App nimmt heute und morgen die 2 Modelle mit dem kleinsten übrigen Fehler, zieht ihren typischen Fehler ab und
   gewichtet sie nach 1 / Fehler².
   Geprüft am 6.12.2026 an 25 Stationen in Österreich (Tal und Flachland), jeweils nur mit den Tagen davor gelernt:
   im Mittel 1,39 °C daneben, ICON allein 1,53 °C, alle Modelle nach Trefferquote gemischt 1,76 °C (die weltweiten Modelle
   sind am Nachmittag oft deutlich zu warm, z. B. JMA +2,7, GFS +1,8 °C).
   Stationen: Österreich GeoSphere TAWES (die 3 besten bis 35 km, höchstens 250 m Höhenunterschied), Deutschland DWD über
   Bright Sky (die nächste bis 40 km), sonst überall auf der Welt der beste Flughafen bis 40 km (METAR, 7 Tage; siehe
   metarStations). Gemerkt 12 Stunden je Ort (KV skp:). */
const DAYS = 10;
const isoM = (t) => new Date(t * 1000).toISOString().slice(0, 16);

async function stations(h, kv, la, lo, el) {
  let S = [];
  try { S = await stationsAtDe(h, kv, la, lo, el); } catch (e) { S = []; }
  if (S.length) return S;
  return metarStations(h, la, lo, el);
}
/* weltweit (seit 8.12.2026): der beste Flughafen bis 40 km (höchstens 250 m Höhenunterschied), Wettermeldungen (METAR) der
   letzten 7 Tage von aviationweather.gov (je Flughafen einzeln geholt, siehe site/metar.js). Temperatur meist auf ganze Grad, Wind in Knoten; Regen ja/nein aus der Meldung
   (Regen, Schnee, Niesel in der Stunde gemeldet). Sonnenschein und Böen gibt es dort nicht. */
async function metarStations(h, la, lo, el) {
  const dlo = 0.4 / Math.max(0.2, Math.cos((la * Math.PI) / 180)), bb = [la - 0.38, lo - dlo, la + 0.38, lo + dlo].map((x) => x.toFixed(2)).join(",");
  const a = await metarArea(h.tfetch, bb, 3, 15000), kmf = (x) => Math.hypot((x.lat - la) * 111, (x.lon - lo) * 111 * Math.cos((la * Math.PI) / 180)), by = new Map();
  for (const x of a) {
    if (!x || typeof x.lat !== "number" || typeof x.elev !== "number" || by.has(x.icaoId)) continue;
    const d = kmf(x);
    if (d > 40 || (el != null && Math.abs(x.elev - el) > 250)) continue;
    by.set(x.icaoId, { id: x.icaoId, n: String(x.name || x.icaoId).split(",")[0], la: x.lat, lo: x.lon, h: x.elev, d });
  }
  const C = [...by.values()].sort((p, q) => p.d + (el == null ? 0 : Math.abs(p.h - el) / 15) - (q.d + (el == null ? 0 : Math.abs(q.h - el) / 15)));
  /* die besten zwei gleichzeitig holen, den ersten mit genug Tagen nehmen */
  const L = await metarHist(h.tfetch, C.slice(0, 2).map((o) => o.id), 168, 20000);
  for (const o of C.slice(0, 2)) {
    const ob = new Map(), ww = new Map(), rr = new Map();
    for (const x of L) {
      if (x.icaoId !== o.id || typeof x.obsTime !== "number") continue;
      const t = x.obsTime, hr = Math.round(t / 3600) * 3600, he = Math.ceil(t / 3600) * 3600;
      if (Math.abs(hr - t) <= 1200 && typeof x.temp === "number" && !ob.has(hr)) ob.set(hr, x.temp);
      if (Math.abs(hr - t) <= 1200 && typeof x.wspd === "number" && !ww.has(hr)) ww.set(hr, x.wspd * 1.852);
      const wet = /(^|\s)[-+]?(SH|TS|FZ)?(RA|DZ|SN|SG|PL|GR|GS|UP)/.test(String(x.wxString || ""));
      rr.set(he, Math.max(rr.get(he) || 0, wet ? 0.2 : 0));
    }
    if (ob.size >= 72) return [{ n: "Flughafen " + o.n, la: o.la, lo: o.lo, h: o.h, ob, so: new Map(), ww, wx: new Map(), rr }];
  }
  return [];
}
async function stationsAtDe(h, kv, la, lo, el) {
  const end = Math.floor(Date.now() / 3600000) * 3600, start = end - (DAYS + 1) * 86400;
  if (la >= 46.3 && la <= 49.1 && lo >= 9.4 && lo <= 17.2) {
    let meta = kv ? JSON.parse((await kv.get("ki:meta")) || "null") : null;
    if (!meta) {
      const m = await (await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min/metadata", 20000)).json();
      meta = (m.stations || []).filter((x) => x.is_active !== false && x.altitude != null).map((x) => [x.id, x.name, +x.lat, +x.lon, +x.altitude]);
      if (kv) await kv.put("ki:meta", JSON.stringify(meta), { expirationTtl: 7 * 86400 });
    }
    const kmf = (a, b) => Math.hypot((a - la) * 111, (b - lo) * 111 * Math.cos((la * Math.PI) / 180));
    const C = meta.map((x) => ({ x, d: kmf(x[2], x[3]) })).filter((o) => o.d <= 35 && (el == null || Math.abs(o.x[4] - el) <= 250))
      .sort((a, b) => a.d + (el == null ? 0 : Math.abs(a.x[4] - el) / 15) - (b.d + (el == null ? 0 : Math.abs(b.x[4] - el) / 15))).slice(0, 3);
    const r = C.length ? await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min?parameters=TL,SO,FF,FFX,RR&station_ids=" + C.map((o) => o.x[0]).join(",") + "&start=" + isoM(start) + "&end=" + isoM(end), 30000) : null;
    const j = r && r.ok ? await r.json() : {}, ts = (j.timestamps || []).map((t) => Date.parse(t) / 1000);
    const res = (j.features || []).map((f) => {
      const o = C.find((c) => String(c.x[0]) === String(f.properties.station));
      if (!o) return null;
      const P = f.properties.parameters, TL = (P.TL && P.TL.data) || [], SO = (P.SO && P.SO.data) || [], FF = (P.FF && P.FF.data) || [], FX = (P.FFX && P.FFX.data) || [], RR = (P.RR && P.RR.data) || [], ob = new Map(), so = new Map(), sc = new Map(), wf = new Map(), wx = new Map(), rr = new Map(), rc = new Map();
      ts.forEach((t, i) => {
        /* Wind (Mittel der Stunde) und Böen (größte Windspitze der Stunde), in km/h */
        const hw = Math.ceil(t / 3600) * 3600;
        if (FF[i] != null) { const a = wf.get(hw) || [0, 0]; a[0] += FF[i] * 3.6; a[1]++; wf.set(hw, a); }
        if (FX[i] != null) wx.set(hw, Math.max(wx.get(hw) || 0, FX[i] * 3.6));
        /* Niederschlag der Stunde, die mit diesem Zeitpunkt endet (so zählt auch Open-Meteo; geprüft: passt am besten) */
        if (RR[i] != null && RR[i] >= 0) { rr.set(hw, (rr.get(hw) || 0) + RR[i]); rc.set(hw, (rc.get(hw) || 0) + 1); }
        if (t % 3600 === 0 && TL[i] != null) ob.set(t, TL[i]);
        /* Sonnenscheindauer (Sekunden je 10 Minuten) zur Stunde, die mit diesem Wert endet */
        if (SO[i] != null) { const hr = Math.ceil(t / 3600) * 3600; so.set(hr, (so.get(hr) || 0) + SO[i]); sc.set(hr, (sc.get(hr) || 0) + 1); }
      });
      for (const [hr, c] of sc) if (c < 5) so.delete(hr);
      const ww = new Map();
      for (const [hr, a] of wf) if (a[1] >= 5) ww.set(hr, a[0] / a[1]);
      for (const [hr, c] of rc) if (c < 5) rr.delete(hr);
      return { n: o.x[1], la: o.x[2], lo: o.x[3], h: o.x[4], ob, so, ww, wx, rr };
    }).filter((o) => o && o.ob.size >= 72);
    /* keine passende GeoSphere-Station (z. B. Bayern oder Südtirol im selben Rechteck): weiter mit Deutschland bzw. Flughafen */
    if (res.length) return res;
  }
  if (la >= 47.2 && la <= 55.1 && lo >= 5.8 && lo <= 15.1) {
    const r = await h.tfetch("https://api.brightsky.dev/weather?lat=" + la.toFixed(3) + "&lon=" + lo.toFixed(3) + "&max_dist=40000&date=" + new Date(start * 1000).toISOString() + "&last_date=" + new Date(end * 1000).toISOString() + "&tz=Etc/UTC", 25000);
    if (!r.ok) return [];
    const j = await r.json(), SR = (j.sources || []).filter((x) => x.observation_type !== "forecast" && x.height != null && (el == null || Math.abs(x.height - el) <= 250)).sort((a, b) => (a.distance || 0) - (b.distance || 0)), src = SR[0];
    if (!src) return [];
    /* dieselbe Station hat bei Bright Sky mehrere Quellen (ältere Tage „historical“, die letzten Tage „recent“/„synop“) */
    const ids = new Set(SR.filter((x) => (src.dwd_station_id && x.dwd_station_id === src.dwd_station_id) || (src.wmo_station_id && x.wmo_station_id === src.wmo_station_id) || x.id === src.id).map((x) => x.id));
    const ob = new Map(), so = new Map(), ww = new Map(), wx = new Map(), rr = new Map();
    for (const x of j.weather || []) if (ids.has(x.source_id)) {
      const t = Date.parse(x.timestamp) / 1000; if (t % 3600) continue;
      if (x.temperature != null && !ob.has(t)) ob.set(t, x.temperature);
      if (x.sunshine != null && !so.has(t)) so.set(t, x.sunshine * 60);
      if (x.wind_speed != null && !ww.has(t)) ww.set(t, x.wind_speed);
      if (x.wind_gust_speed != null && !wx.has(t)) wx.set(t, x.wind_gust_speed);
      if (x.precipitation != null && !rr.has(t)) rr.set(t, x.precipitation);
    }
    return ob.size >= 72 ? [{ n: "DWD " + src.station_name, la: src.lat, lo: src.lon, h: src.height, ob, so, ww, wx, rr }] : [];
  }
  return [];
}

/* {m: {b: [8 Fehler je 3-Stunden-Block, Ortszeit], e: übriger Fehler (°C), n}} oder null */
export async function skPrev(h, kv, la, lo, el, models) {
  const ck = "skp4:" + la.toFixed(2) + ":" + lo.toFixed(2);
  if (kv) { const c = await kv.get(ck); if (c) { const o = JSON.parse(c); return o && o.m ? o : null; } }
  let out = null;
  try {
    const S = await stations(h, kv, la, lo, el);
    const M = models.filter((m) => m !== "geosphere_1km" && m !== "best_match");
    if (S.length && M.length) {
      const r = await h.tfetch("https://previous-runs-api.open-meteo.com/v1/forecast?latitude=" + S.map((o) => o.la.toFixed(4)).join(",") + "&longitude=" + S.map((o) => o.lo.toFixed(4)).join(",") + "&elevation=" + S.map((o) => Math.round(o.h)).join(",") +
        "&hourly=temperature_2m_previous_day1,sunshine_duration_previous_day1,wind_speed_10m_previous_day1,wind_gusts_10m_previous_day1,precipitation_previous_day1&past_days=" + DAYS + "&forecast_days=1&timezone=auto&models=" + M.join(","), 30000);
      if (r.ok) {
        let A = await r.json();
        if (!Array.isArray(A)) A = [A];
        const now = Date.now() / 1000, acc = {}, sun = {}, wnd = {}, gst = {}, rain = {};
        const col = (H, n, m) => H[M.length === 1 ? n : n + "_" + m];
        S.forEach((o, si) => {
          const H = A[si] && A[si].hourly, off = (A[si] && +A[si].utc_offset_seconds) || 0;
          if (!H || !H.time) return;
          H.time.forEach((t, i) => {
            const u = Date.parse(t + "Z") / 1000 - off, ob = o.ob.get(u);
            if (ob == null || u > now) return;
            const blk = Math.floor(+t.slice(11, 13) / 3), so = o.so && o.so.get(u);
            /* Sonnenstunden der letzten 7 Tage: Summe Vorhersage gegen Summe Messung, je Modell */
            if (so != null && u > now - 7 * 86400) for (const m of M) {
              const a = H[M.length === 1 ? "sunshine_duration_previous_day1" : "sunshine_duration_previous_day1_" + m], v = a && a[i];
              if (v == null) continue;
              const q = (sun[m] = sun[m] || { f: 0, o: 0, n: 0 });
              q.f += v; q.o += so; q.n++;
            }
            /* Wind und Böen: Summe Vorhersage gegen Summe Messung (Verhältnis) und Fehler je Modell */
            const wo = o.ww && o.ww.get(u), xo = o.wx && o.wx.get(u), ro = o.rr && o.rr.get(u);
            /* Regen ja/nein je Stunde (ab 0,1 mm): Trefferquote je Modell */
            if (ro != null) for (const m of M) {
              const a = col(H, "precipitation_previous_day1", m);
              if (!a || a[i] == null) continue;
              const q = (rain[m] = rain[m] || { hit: 0, n: 0 });
              q.n++; if ((a[i] >= 0.1) === (ro >= 0.1)) q.hit++;
            }
            for (const m of M) {
              const a = col(H, "wind_speed_10m_previous_day1", m), b = col(H, "wind_gusts_10m_previous_day1", m);
              if (wo != null && a && a[i] != null) { const q = (wnd[m] = wnd[m] || { f: 0, o: 0, n: 0, E: [] }); q.f += a[i]; q.o += wo; q.n++; q.E.push([a[i], wo]); }
              if (xo != null && xo > 0 && b && b[i] != null) { const q = (gst[m] = gst[m] || { f: 0, o: 0, n: 0 }); q.f += b[i]; q.o += xo; q.n++; }
            }
            for (const m of M) {
              const a = H[M.length === 1 ? "temperature_2m_previous_day1" : "temperature_2m_previous_day1_" + m], v = a && a[i];
              if (v == null) continue;
              const q = (acc[m] = acc[m] || { s: [0, 0, 0, 0, 0, 0, 0, 0], c: [0, 0, 0, 0, 0, 0, 0, 0], E: [] });
              q.s[blk] += v - ob; q.c[blk]++; q.E.push([blk, v - ob]);
            }
          });
        });
        const res = {};
        for (const [m, q] of Object.entries(acc)) {
          if (q.E.length < 72) continue;
          const b = q.s.map((s, k) => Math.round((s / (q.c[k] + 6)) * 100) / 100);
          const e = Math.sqrt(q.E.reduce((a, [k, x]) => a + (x - b[k]) ** 2, 0) / q.E.length);
          res[m] = { b, e: Math.round(e * 100) / 100, n: q.E.length };
        }
        /* ein Faktor für die Sonnenstunden am Ort: Mitte der Modelle, (Messung + 1 h) / (Vorhersage + 1 h), 0,15 bis 1,5
           (geprüft am 6.12.2026 an 25 Stationen: Fehler je Tag 1,6 bis 1,7 statt 3,1 bis 3,6 Stunden; im Hochnebel sagen alle
           Modelle viel zu viel Sonne) */
        const F = Object.values(sun).filter((q) => q.n >= 96).map((q) => Math.max(0.15, Math.min(1.5, (q.o + 3600) / (q.f + 3600)))).sort((a, b) => a - b);
        const sf = F.length ? Math.round((F.length % 2 ? F[F.length >> 1] : (F[F.length / 2 - 1] + F[F.length / 2]) / 2) * 100) / 100 : null;
        /* Wind (geprüft am 6.12.2026 an 25 Stationen: die 2 besten, angeglichen 1,71 statt 2,14 km/h daneben) und Böen (alle
           Modelle angeglichen: 3,34 statt 3,95 km/h): Faktor (Messung + n) / (Vorhersage + n), 0,3 bis 2 */
        const fac = (q) => Math.max(0.3, Math.min(2, (q.o + q.n) / (q.f + q.n)));
        const wm = {};
        for (const [m, q] of Object.entries(wnd)) if (q.n >= 72) { const f = fac(q); wm[m] = { f: Math.round(f * 100) / 100, e: Math.round((q.E.reduce((x, [v, ob]) => x + Math.abs(v * f - ob), 0) / q.n) * 100) / 100 }; }
        const gm = {};
        for (const [m, q] of Object.entries(gst)) if (q.n >= 48) gm[m] = Math.round(fac(q) * 100) / 100;
        /* Niederschlag: Trefferquote je Stunde mit der Vorhersage vom Vortag (geprüft am 7.12.2026 an 19 Stationen über 75 Tage:
           Regenstunden-Trefferwert 0,502 statt 0,481, Regenmenge 0,65 statt 0,70 mm je Tag daneben, zusammen mit der 50-%-Regel) */
        const rh = {};
        for (const [m, q] of Object.entries(rain)) if (q.n >= 120) rh[m] = Math.round((q.hit / q.n) * 10000) / 10000;
        if (Object.keys(res).length >= 2 || sf != null || Object.keys(wm).length >= 2 || Object.keys(rh).length >= 2) out = { m: res, st: S.map((o) => o.n), sf, w: wm, g: gm, r: rh };
      }
    }
  } catch (e) { console.error("skPrev", e && e.message); }
  if (kv) await kv.put(ck, JSON.stringify(out || { none: 1 }), { expirationTtl: out ? 12 * 3600 : 3 * 3600 });
  return out;
}
