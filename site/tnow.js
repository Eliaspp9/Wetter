/* ============ Temperatur jetzt, auf dem Server berechnet (schnell) ============
   Dasselbe Verfahren wie in der App (loadTn), aber hier mit den Stationen, die der Server ohnehin alle 10 Minuten
   sammelt (xmap:now: GeoSphere, Landesstationen, MeteoSchweiz, ARSO, DMI, FMI, Flughäfen), und im Voraus berechnet:
   - Grundwert: in Österreich INCA von GeoSphere (1 km, alle 15 Minuten) am Ort, auf die genaue Höhe des Orts umgerechnet
     (0,65 °C je 100 m gegenüber dem Mittel des 1-km-Feldes, höchstens ±1 °C); sonst die Wettermodelle von Open-Meteo.
     In Deutschland dazu bis zu 7 Stationen des DWD, die gerade melden (über Bright Sky, siehe site/dwdst.js).
   - Abweichung an den höchstens 8 nächsten Stationen bis 50 km (Messung höchstens 45 Minuten alt), gewichtet nach
     Entfernung und Höhenunterschied, wird auf den Ort übertragen (höchstens ±6 °C).
   - dazu W: ob rund um den Ort gerade Niederschlag gemessen oder gemeldet wird (site/nass.js), für „Die nächsten 2 Stunden“.
   Ergebnis je Ort 5 Minuten gemerkt (KV tn:<Ort>). Orte, die in den letzten 12 Stunden gefragt wurden, rechnet der Cron
   alle 5 Minuten neu, damit die App die Temperatur sofort bekommt. */
import { dwdNow, inDE } from "./dwdst.js";
import { omNote } from "./omk.js";
import { nass } from "./nass.js";
const km = (a, b, c, d) => Math.hypot((c - a) * 111.2, (d - b) * 111.2 * Math.cos((a * Math.PI) / 180));
const pk = (la, lo) => la.toFixed(2) + ":" + lo.toFixed(2);
const inAT = (la, lo) => la >= 46.3 && la <= 49.1 && lo >= 9.5 && lo <= 17.2;

async function compute(la, lo, kv, h) {
  const now = Date.now();
  /* Geländehöhe: 3×3 Punkte rund um den Ort (wie in der App), dauerhaft gemerkt */
  const ek = "el9:" + pk(la, lo);
  let E = JSON.parse((await kv.get(ek)) || "null");
  if (!E) {
    const dl = 0.0045, dn = 0.0067, GL = [], GO = [];
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { GL.push((la + a * dl).toFixed(4)); GO.push((lo + b * dn).toFixed(4)); }
    let j = null;
    try { const r = await h.tfetch("https://api.open-meteo.com/v1/elevation?latitude=" + GL.join(",") + "&longitude=" + GO.join(","), 8000); j = r.ok ? await r.json() : null; } catch (e) {}
    E = j && Array.isArray(j.elevation) ? j.elevation : [];
    if (E.length === 9) await kv.put(ek, JSON.stringify(E), { expirationTtl: 60 * 86400 });
  }
  const he = E.length === 9 && isFinite(E[4]) ? +E[4] : null;
  /* Stationen */
  const J = JSON.parse((await kv.get("xmap:now")) || "null");
  let st = [];
  for (const o of (J && J.st) || []) {
    const [id, n, sla, slo, T, t, src, sh] = o;
    if (sh == null || !isFinite(T) || now / 1000 - t > 45 * 60 || t - now / 1000 > 600) continue;
    const d = km(la, lo, sla, slo);
    if (d > 50) continue;
    st.push({ id, n, la: sla, lo: slo, T, t, src, h: sh, d });
  }
  st.sort((a, b) => a.d - b.d);
  /* Deutschland: die DWD-Stationen dazu, die zu den 8 nächsten gehören (sie sind nicht in der Sammlung; bis 23.12.2026 zählten
     dort nur Flughäfen, in Berlin z. B. ein einziger, 18 km weg) */
  let dwd = [];
  if (inDE(la, lo)) {
    const mx = st.length >= 8 ? st[7].d : 50;
    /* bis zu 14: die meisten Stationen messen nur Regen (zählen unten für „fällt gerade etwas?“), nicht die Temperatur */
    try { dwd = await dwdNow(h, kv, la, lo, 14, 50); } catch (e) { console.warn("Temperatur jetzt, DWD", e && e.message); }
    for (const x of dwd) if (x.T != null && x.d < mx && now / 1000 - x.t <= 45 * 60 && !st.some((y) => km(x.la, x.lo, y.la, y.lo) < 1.5 && now / 1000 - y.t <= 1800)) st.push(Object.assign({ src: "DWD" }, x));
  }
  /* fällt rund um den Ort gerade etwas? (siehe site/nass.js) */
  let W = null;
  try { W = nass(la, lo, he, ((J && J.st) || []).concat((J && J.ap) || [], dwd.map((x) => [x.id, x.n, x.la, x.lo, x.T, x.t, "DWD", x.h, x.P, 0, x.W])), now / 1000); } catch (e) { console.error("nass", e && e.message); }
  st.sort((a, b) => a.d - b.d);
  const S = [];
  for (const x of st) { if (S.some((y) => km(x.la, x.lo, y.la, y.lo) < 1)) continue; S.push(x); if (S.length >= 8) break; }
  st = S;
  let base = null, bs = [], src = "", hk = 0;
  if (inAT(la, lo)) {
    const pts = [[la, lo]].concat(st.map((x) => [x.la, x.lo]));
    /* antwortet INCA nicht in 8 Sekunden, weiter mit Open-Meteo (unten) statt ganz ohne Wert */
    let r = null;
    try { r = await h.tfetch("https://dataset.api.hub.geosphere.at/v1/timeseries/forecast/nowcast-v1-15min-1km?parameters=t2m&output_format=geojson&" + pts.map((p) => "lat_lon=" + p[0].toFixed(4) + "," + p[1].toFixed(4)).join("&"), 8000); } catch (e) { r = null; }
    if (r && r.ok) {
      const j = await r.json(), ts = (j.timestamps || []).map((x) => Date.parse(x));
      const v = (j.features || []).map((f) => {
        const d = f.properties && f.properties.parameters && f.properties.parameters.t2m && f.properties.parameters.t2m.data;
        if (!d) return null;
        let k = 0;
        while (k + 1 < ts.length && ts[k + 1] <= now) k++;
        const fr = k + 1 < ts.length && now > ts[k] ? (now - ts[k]) / (ts[k + 1] - ts[k]) : 0, a = d[k], b = d[k + 1];
        return a == null ? null : b != null && fr > 0 ? a + (b - a) * fr : a;
      });
      if (v[0] != null) {
        base = v[0]; bs = v.slice(1); src = "GeoSphere INCA";
        if (he != null && E.length >= 7) { const m = E.reduce((a, b) => a + b, 0) / E.length; hk = Math.max(-1, Math.min(1, -0.0065 * (he - m))); if (Math.abs(hk) < 0.05) hk = 0; else base += hk; }
      }
    }
  }
  if (base == null) {
    const pts = [{ la, lo, h: he }].concat(st);
    let r = null;
    try { r = await h.tfetch("https://api.open-meteo.com/v1/forecast?latitude=" + pts.map((p) => p.la.toFixed(4)).join(",") + "&longitude=" + pts.map((p) => p.lo.toFixed(4)).join(",") + "&elevation=" + pts.map((p) => (p.h == null ? "nan" : Math.round(p.h))).join(",") + "&minutely_15=temperature_2m&past_minutely_15=4&forecast_minutely_15=4&timezone=GMT", 15000); } catch (e) { r = null; }
    if (r && r.ok) {
      const jj = await r.json(), A = Array.isArray(jj) ? jj : [jj];
      /* an den Stationen der Wert zur Zeit der Messung (bis 45 Minuten alt), am Ort der von jetzt */
      const v = A.map((x, i) => {
        const m = x && x.minutely_15, now = i ? st[i - 1].t * 1000 : Date.now();
        if (!m) return null;
        const ts = m.time.map((t) => Date.parse(t + ":00Z")), d = m.temperature_2m;
        let k = 0;
        while (k + 1 < ts.length && ts[k + 1] <= now) k++;
        const fr = k + 1 < ts.length && now > ts[k] ? (now - ts[k]) / (ts[k + 1] - ts[k]) : 0;
        return d[k] == null ? null : d[k + 1] != null ? d[k] + (d[k + 1] - d[k]) * fr : d[k];
      });
      base = v[0]; bs = v.slice(1); src = "Open-Meteo";
    }
  }
  if (base == null) return { ok: 0, W };
  /* Messungen in der Nähe zählen am meisten: Mittel der Stationen (auf die Höhe des Orts umgerechnet, höchstens ±1,5 °C),
     dazu nur ein Teil dessen, was INCA bzw. das Modell am Ort anders sieht als an den Stationen (z. B. kalte Senke).
     Nahe Station (unter 5 km): 30 % davon, je weiter die nächste Station, desto mehr (ab 35 km ganz).
     Grund: Am 3.12.2026 früh zeigte INCA am Ort −9,6 °C, die Stationen rundherum aber −6 bis −8 °C. */
  let sw = 0, sT = 0, sI = 0, sD = 0, n = 0, dmin = 99;
  st.forEach((x, i) => {
    if (bs[i] == null) return;
    const dh = he != null ? Math.abs(x.h - he) : 0, w = 1 / Math.pow(x.d + 5, 2) * Math.exp(-Math.pow(dh / 250, 2));
    const lap = he != null ? Math.max(-1.5, Math.min(1.5, 0.0065 * (x.h - he))) : 0;
    sw += w; sT += w * (x.T + lap); sI += w * bs[i]; sD += w * (x.T - bs[i]); n++; dmin = Math.min(dmin, x.d);
  });
  let T = base, bias = 0;
  if (sw && src === "Open-Meteo") {
    /* außerhalb Österreichs (kein INCA): das Modell am Ort plus das, was es an den Stationen gerade danebenliegt; sind sie weit weg,
       nur ein Teil davon. Das Mittel der Stationen (unten) passt dort schlechter, sie liegen oft weit auseinander. Geprüft am
       23.12.2026, jede Station aus den anderen berechnet: 167 Orte in der Schweiz, Slowenien, Dänemark, Schweden, Finnland und
       Polen über 3 Tage 0,54 statt 0,70 °C daneben, Deutschland (92 Stationen) 0,25 statt 0,49, USA 0,74 statt 0,92 */
    bias = Math.max(-6, Math.min(6, sD / (sw + 1 / 900))); T = base + bias;
  } else if (sw) {
    const Tst = sT / sw, A = Math.max(-4, Math.min(4, base - sI / sw)), f = 0.3 + 0.7 * Math.max(0, Math.min(1, (dmin - 5) / 30));
    T = Tst + f * A; bias = T - base;
  }
  return { ok: 1, at: Math.round(now / 1000), W, T: Math.round(T * 100) / 100, n, src, hk: Math.round(hk * 10) / 10, bias: Math.round(bias * 100) / 100, st: st.filter((x, i) => bs[i] != null).map((x) => x.n + " (" + x.src + ", " + Math.round(x.d) + " km)") };
}

export async function bfTn(la, lo, kv, h) {
  const k = "tn:" + pk(la, lo);
  /* Ort merken, damit der Cron ihn im Voraus rechnet */
  try {
    const P = JSON.parse((await kv.get("tn:places")) || "{}"), now = Date.now() / 1000;
    if (!P[pk(la, lo)] || now - P[pk(la, lo)].last > 1800) {
      P[pk(la, lo)] = { la, lo, last: Math.round(now) };
      for (const [x, v] of Object.entries(P)) if (now - v.last > 12 * 3600) delete P[x];
      const keys = Object.keys(P).sort((a, b) => P[b].last - P[a].last);
      for (const x of keys.slice(30)) delete P[x];
      await kv.put("tn:places", JSON.stringify(P), { expirationTtl: 86400 });
    }
  } catch (e) {}
  const c = JSON.parse((await kv.get(k)) || "null");
  if (c && Date.now() / 1000 - c.at < 300) return JSON.stringify(c);
  const out = await compute(la, lo, kv, h);
  if (out.ok) await kv.put(k, JSON.stringify(out), { expirationTtl: 1800 });
  else if (c) return JSON.stringify(c);
  return JSON.stringify(out);
}

/* Cron: gefragte Orte im Voraus rechnen */
export async function tnPrewarm(env) {
  const kv = env.GM, h = { tfetch: async (u, ms) => omNote(u, await fetch(u, { signal: AbortSignal.timeout(ms || 15000) })) };
  const P = JSON.parse((await kv.get("tn:places")) || "{}"), now = Date.now() / 1000;
  let n = 0;
  for (const v of Object.values(P)) {
    if (now - v.last > 12 * 3600) continue;
    const k = "tn:" + pk(v.la, v.lo), c = JSON.parse((await kv.get(k)) || "null");
    if (c && now - c.at < 240) continue;
    try { const o = await compute(v.la, v.lo, kv, h); if (o.ok) { await kv.put(k, JSON.stringify(o), { expirationTtl: 1800 }); n++; } } catch (e) { console.error("tnPrewarm", e && e.message); }
  }
  if (n) console.log("Temperatur jetzt vorab:", n, "Orte");
}
