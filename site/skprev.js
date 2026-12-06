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
   Bright Sky (die nächste bis 40 km). Gemerkt 12 Stunden je Ort (KV skp:). */
const DAYS = 10;
const isoM = (t) => new Date(t * 1000).toISOString().slice(0, 16);

async function stations(h, kv, la, lo, el) {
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
    if (!C.length) return [];
    const r = await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min?parameters=TL&station_ids=" + C.map((o) => o.x[0]).join(",") + "&start=" + isoM(start) + "&end=" + isoM(end), 30000);
    if (!r.ok) return [];
    const j = await r.json(), ts = (j.timestamps || []).map((t) => Date.parse(t) / 1000);
    return (j.features || []).map((f) => {
      const o = C.find((c) => String(c.x[0]) === String(f.properties.station));
      if (!o) return null;
      const TL = (f.properties.parameters.TL && f.properties.parameters.TL.data) || [], ob = new Map();
      ts.forEach((t, i) => { if (t % 3600 === 0 && TL[i] != null) ob.set(t, TL[i]); });
      return { n: o.x[1], la: o.x[2], lo: o.x[3], h: o.x[4], ob };
    }).filter((o) => o && o.ob.size >= 72);
  }
  if (la >= 47.2 && la <= 55.1 && lo >= 5.8 && lo <= 15.1) {
    const r = await h.tfetch("https://api.brightsky.dev/weather?lat=" + la.toFixed(3) + "&lon=" + lo.toFixed(3) + "&max_dist=40000&date=" + new Date(start * 1000).toISOString() + "&last_date=" + new Date(end * 1000).toISOString() + "&tz=Etc/UTC", 25000);
    if (!r.ok) return [];
    const j = await r.json(), SR = (j.sources || []).filter((x) => x.observation_type !== "forecast" && x.height != null && (el == null || Math.abs(x.height - el) <= 250)).sort((a, b) => (a.distance || 0) - (b.distance || 0)), src = SR[0];
    if (!src) return [];
    /* dieselbe Station hat bei Bright Sky mehrere Quellen (ältere Tage „historical“, die letzten Tage „recent“/„synop“) */
    const ids = new Set(SR.filter((x) => (src.dwd_station_id && x.dwd_station_id === src.dwd_station_id) || (src.wmo_station_id && x.wmo_station_id === src.wmo_station_id) || x.id === src.id).map((x) => x.id));
    const ob = new Map();
    for (const x of j.weather || []) if (ids.has(x.source_id) && x.temperature != null) { const t = Date.parse(x.timestamp) / 1000; if (t % 3600 === 0 && !ob.has(t)) ob.set(t, x.temperature); }
    return ob.size >= 72 ? [{ n: "DWD " + src.station_name, la: src.lat, lo: src.lon, h: src.height, ob }] : [];
  }
  return [];
}

/* {m: {b: [8 Fehler je 3-Stunden-Block, Ortszeit], e: übriger Fehler (°C), n}} oder null */
export async function skPrev(h, kv, la, lo, el, models) {
  const ck = "skp:" + la.toFixed(2) + ":" + lo.toFixed(2);
  if (kv) { const c = await kv.get(ck); if (c) { const o = JSON.parse(c); return o && o.m ? o : null; } }
  let out = null;
  try {
    const S = await stations(h, kv, la, lo, el);
    const M = models.filter((m) => m !== "geosphere_1km" && m !== "best_match");
    if (S.length && M.length) {
      const r = await h.tfetch("https://previous-runs-api.open-meteo.com/v1/forecast?latitude=" + S.map((o) => o.la.toFixed(4)).join(",") + "&longitude=" + S.map((o) => o.lo.toFixed(4)).join(",") + "&elevation=" + S.map((o) => Math.round(o.h)).join(",") +
        "&hourly=temperature_2m_previous_day1&past_days=" + DAYS + "&forecast_days=1&timezone=auto&models=" + M.join(","), 30000);
      if (r.ok) {
        let A = await r.json();
        if (!Array.isArray(A)) A = [A];
        const now = Date.now() / 1000, acc = {};
        S.forEach((o, si) => {
          const H = A[si] && A[si].hourly, off = (A[si] && +A[si].utc_offset_seconds) || 0;
          if (!H || !H.time) return;
          H.time.forEach((t, i) => {
            const u = Date.parse(t + "Z") / 1000 - off, ob = o.ob.get(u);
            if (ob == null || u > now) return;
            const blk = Math.floor(+t.slice(11, 13) / 3);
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
        if (Object.keys(res).length >= 2) out = { m: res, st: S.map((o) => o.n) };
      }
    }
  } catch (e) { console.error("skPrev", e && e.message); }
  if (kv) await kv.put(ck, JSON.stringify(out || { none: 1 }), { expirationTtl: out ? 12 * 3600 : 3 * 3600 });
  return out;
}
