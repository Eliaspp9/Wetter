import { metarArea, metarHist, iemHist } from "./metar.js";
import { dwdNear, dwdRows } from "./dwdst.js";
import { umkreis, umkreisT, umkreisH } from "./umkreis.js";
import { colOf, hat, mitte, tage, sunSer, sunRows, sunNeu, sunFit, dayOf, tempFit, rainFit } from "./lernen.js";
/* ============ Welche Modelle treffen hier am besten – mit der Vorhersage vom Vortag ============
   Die Vorhersage vom Vortag jedes Modells (Open-Meteo „Previous Runs“, …_previous_day1) gegen die Messung an den Stationen in
   der Nähe, seit 23.12.2026 über die letzten 4 Wochen (vorher 10 Tage):
   - Temperatur: je Modell und Stunde (Ortszeit) der typische Fehler (über 3 Stunden geglättet, vorsichtig: Summe / (Anzahl + 6)),
     dazu 40 % von dem, was es in den letzten 2 Tagen im Schnitt noch danebenlag (so passt es sich dem Wetter schnell an, z. B.
     Hochnebel), und der Fehler, der danach übrig bleibt. Die App nimmt morgen die 5 Modelle mit dem kleinsten übrigen Fehler,
     zieht ihren typischen Fehler ab und gewichtet sie nach 1 / Fehler².
   - Wind und Böen: Faktor Messung zu Vorhersage und Fehler danach (die App nimmt die 6 besten).
   - Sonnenstunden: Faktor und Fehler der Tagessumme danach, letzte 3 Wochen (die App nimmt die 3 besten; seit 25.12.2026 nur noch,
     wenn „su“ fehlt).
   - Regen: Trefferquote nass/trocken je Stunde.
   Seit 25.12.2026 dazu (Rechnungen und Prüfung in site/lernen.js):
   - su: Sonnenschein je Stunde aus allen Modellen, an der Messung gelernt. Misst keine Station in der Nähe Sonnenschein, am
     Satelliten (Open-Meteo Satellite Radiation, weltweit; für Ostasien und Australien kommen seit Ende November 2026 keine Werte,
     dort bleibt das einfache Mittel).
   - td: Temperatur für heute, morgen und übermorgen: ähnliche Tage zählen mehr, bei Wetterwechsel zählen die letzten 2 Tage weniger.
   - rt: ab welchem Anteil der Modelle es in einer Stunde regnet.
   Geprüft am 23.12.2026 an 30 Stationen in Österreich, 91 Tage (Ende September bis Dezember), jeweils nur mit den Tagen davor
   gelernt. Fehler der Temperatur für morgen im Mittel: 1,11 °C; vorher 1,22 °C (2 beste, 10 Tage), in der App durch einen
   Rechenfehler sogar 1,37 °C (der typische Fehler wurde zweimal abgezogen, siehe _pre in index.html). Wind 2,47 statt
   2,74 km/h, Böen 4,6 statt 5,8 km/h, Sonne 0,9 statt 1,1 Stunden je Tag (21 Tage im Dezember an 22 Stationen).
   Beim Regen brachte nichts etwas (mehr Tage, andere Gewichte, KI-Modelle): bleibt, wie es war.
   Wie weit gilt das neben der Station? Geprüft an 7 Stationen zwischen Linz, Wels und Enns, gelernt nur an den Nachbarstationen
   (10 bis 35 km): welches Modell gut ist, gilt auch dort, der typische Fehler nur zum Teil (am besten 50 bis 75 %), der Faktor bei
   Wind und Böen gar nicht (Wind 3,6 statt 3,9 km/h, wenn man ihn weglässt; Böen 5,1 statt 5,5), der bei der Sonne ganz
   (0,8 statt 1,4 Stunden). Darum gilt je nach Entfernung ein Anteil (nah, siehe unten). Zusammen dort: Temperatur für morgen
   0,92 statt 1,20 °C daneben.
   Stationen: Österreich GeoSphere TAWES (die 3 besten bis 35 km, höchstens 250 m Höhenunterschied), Deutschland DWD über
   Bright Sky (die nächste bis 40 km), sonst überall auf der Welt der beste Flughafen bis 40 km (METAR, 7 Tage; siehe
   metarStations). Gemerkt 12 Stunden je Ort (KV skp7:). */
/* DAYW: an Flughäfen (nur eine Station, also billig) 6 Wochen: Temperatur weltweit damit 2,8 statt 2,1 % genauer als vorher */
const DAYS = 28, DAYW = 42, SUND = 21;
const isoM = (t) => new Date(t * 1000).toISOString().slice(0, 16);

async function stations(h, kv, la, lo, el) {
  let S = [];
  try { S = await stationsAtDe(h, kv, la, lo, el); } catch (e) { S = []; }
  if (S.length) return S;
  return metarStations(h, la, lo, el);
}
/* weltweit: der beste Flughafen bis 40 km (höchstens 250 m Höhenunterschied), Wettermeldungen (METAR) der letzten 4 Wochen aus
   dem Archiv der Iowa State University (seit 23.12.2026; vorher und als Ersatz 7 Tage von aviationweather.gov). Temperatur meist
   auf ganze Grad, Wind in Knoten; Regen ja/nein aus der Meldung (Regen, Schnee, Niesel in der Stunde gemeldet). Sonnenschein und
   Böen gibt es dort nicht. Geprüft an 42 Flughäfen auf allen Kontinenten, 58 Tage: Temperatur für morgen 0,91 statt 1,05 °C
   daneben, an allen 42 besser. */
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
  if (!C.length) return [];
  /* die besten zwei gleichzeitig holen, den ersten mit genug Tagen nehmen */
  try {
    const I = await iemHist(h.tfetch, C.slice(0, 2).map((o) => o.id), DAYW + 1);
    for (const o of C.slice(0, 2)) {
      const x = I.get(o.id);
      if (x && x.T.size >= 200) return [{ n: "Flughafen " + o.n, la: o.la, lo: o.lo, h: o.h, d: o.d, dn: DAYW, ob: x.T, so: new Map(), ww: x.W, wx: new Map(), rr: x.P || new Map([...x.N].map(([t, w]) => [t, w ? 0.2 : 0])) }];
    }
  } catch (e) { console.warn("Archiv der Flughäfen", e && e.message); }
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
    if (ob.size >= 72) return [{ n: "Flughafen " + o.n, la: o.la, lo: o.lo, h: o.h, d: o.d, ob, so: new Map(), ww, wx: new Map(), rr }];
  }
  return [];
}
/* Österreich und Deutschland: das Land, dessen beste Station besser passt, zuerst (sonst bekam z. B. Garmisch Stationen in Tirol bis
   35 km weg statt der eigenen) */
async function stationsAtDe(h, kv, la, lo, el) {
  const end = Math.floor(Date.now() / 3600000) * 3600, start = end - (DAYS + 1) * 86400, sc = (o) => o.d + (el == null ? 0 : Math.abs(o.h - el) / 15);
  let AT = [], DE = [];
  if (la >= 46.3 && la <= 49.1 && lo >= 9.4 && lo <= 17.2) {
    let meta = kv ? JSON.parse((await kv.get("ki:meta")) || "null") : null;
    if (!meta) {
      const m = await (await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min/metadata", 20000)).json();
      meta = (m.stations || []).filter((x) => x.is_active !== false && x.altitude != null).map((x) => [x.id, x.name, +x.lat, +x.lon, +x.altitude]);
      if (kv) await kv.put("ki:meta", JSON.stringify(meta), { expirationTtl: 7 * 86400 });
    }
    const kmf = (a, b) => Math.hypot((a - la) * 111, (b - lo) * 111 * Math.cos((la * Math.PI) / 180));
    AT = meta.map((x) => ({ x, h: x[4], d: kmf(x[2], x[3]) })).filter((o) => o.d <= 35 && (el == null || Math.abs(o.h - el) <= 250)).sort((a, b) => sc(a) - sc(b)).slice(0, 3);
  }
  try { DE = (await dwdNear(h, kv, la, lo, el, 40, 250, 6.7)).slice(0, 2); } catch (e) { console.warn("skPrev DWD", e && e.message); }
  const Q = [() => fromAT(h, AT, start, end), () => fromDE(h, DE, start, end)];
  if (DE.length && (!AT.length || sc(DE[0]) + 3 < sc(AT[0]))) Q.reverse();
  for (const f of Q) { const S = await f().catch((e) => { console.warn("skPrev Stationen", e && e.message); return []; }); if (S.length) return S; }
  return [];
}
async function fromAT(h, C, start, end) {
  const r = C.length ? await h.tfetch("https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min?parameters=TL,SO,FF,FFX,RR&station_ids=" + C.map((o) => o.x[0]).join(",") + "&start=" + isoM(start) + "&end=" + isoM(end), 30000) : null;
  const j = r && r.ok ? await r.json() : {}, ts = (j.timestamps || []).map((t) => Date.parse(t) / 1000);
  return (j.features || []).map((f) => {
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
    return { n: o.x[1], la: o.x[2], lo: o.x[3], h: o.x[4], d: o.d, ob, so, ww, wx, rr };
  }).filter((o) => o && o.ob.size >= 72);
}
/* die nächste DWD-Station, die Temperatur misst (siehe site/dwdst.js); hat sie zu wenige Werte, die zweite */
async function fromDE(h, C, start, end) {
  for (const st of C) {
    const M = { ob: new Map(), so: new Map(), ww: new Map(), wx: new Map(), rr: new Map() };
    for (const x of await dwdRows(h, st, start, end)) for (const [k, v] of [["ob", x.T], ["so", x.S], ["ww", x.W], ["wx", x.G], ["rr", x.R]]) if (v != null) M[k].set(x.t, v);
    if (M.ob.size >= 72) return [Object.assign({ n: "DWD " + st.name, la: st.la, lo: st.lo, h: st.h, d: st.d }, M)];
  }
  return [];
}

/* {m: {Modell: {b: [24 typische Fehler je Stunde, Ortszeit], e: übriger Fehler (°C), n}}, w: Wind, g: Böen, ts: Sonne (je
   {f: Faktor, e: Fehler danach}), r: Trefferquote Regen, sf: Mitte der Sonnen-Faktoren, st: Stationen} oder null */
/* Österreich: typische Fehler der Temperatur am Ort selbst, gemessen an allen Stationen rundherum (site/umkreis.js, dort steht
   auch die Prüfung). Abgezogen werden sie zu 60 % (nächste Station ab 8 km) bis 80 % (bis 1 km). Gleiche Form wie acc/res in skPrev:
   {m: {Modell: {b, e, n}}, n: Zahl der Stationen, st: Name der nächsten} oder null */
async function amOrt(h, kv, la, lo, el, M) {
  const C = await umkreis(h, kv, la, lo, el);
  if (!C) return null;
  const end = Math.floor(Date.now() / 3600000) * 3600, now = Date.now() / 1000, zP = zielTage(h, la, lo, el, M);
  zP.catch(() => {});
  const P = umkreisH(await umkreisT(h, C, end - (DAYS + 1) * 86400, end));
  if (P.size < 300) return null;
  const r = await h.tfetch("https://previous-runs-api.open-meteo.com/v1/forecast?latitude=" + la.toFixed(4) + "&longitude=" + lo.toFixed(4) + "&elevation=" + Math.round(el) +
    "&hourly=temperature_2m_previous_day1,cloud_cover_previous_day1&past_days=" + DAYS + "&forecast_days=1&timezone=auto&models=" + M.join(","), 30000);
  if (!r.ok) throw new Error("previous-runs " + r.status);
  const A = await r.json(), H = A.hourly || {}, T = H.time || [], off = Math.trunc((+A.utc_offset_seconds || 0) / 3600) * 3600;
  const U = T.map((t) => Date.parse(t + "Z") / 1000 - off), hh = T.map((t) => +t.slice(11, 13)), sh = 0.6 + 0.2 * Math.max(0, Math.min(1, 1 - (C[0].d - 1) / 7)), res = {};
  for (const m of M) {
    const a = H["temperature_2m_previous_day1" + (M.length === 1 ? "" : "_" + m)];
    if (!a) continue;
    const s = new Array(24).fill(0), c = new Array(24).fill(0), E = [];
    for (let i = 0; i < T.length; i++) { const o = U[i] <= now ? P.get(U[i]) : null; if (o == null || a[i] == null) continue; const x = a[i] - o; s[hh[i]] += x; c[hh[i]]++; E.push([hh[i], x, U[i]]); }
    if (E.length < 72) continue;
    const b = s.map((_, k) => { let x = 0, n = 0; for (const j of [k + 23, k, k + 1]) { x += s[j % 24]; n += c[j % 24]; } return x / (n + 6); });
    let e2 = 0, r = 0, rn = 0;
    for (const [k, x, u] of E) { const d = x - b[k]; e2 += d * d; if (u > now - 2 * 86400) { r += d; rn++; } }
    const R = rn >= 12 ? (0.4 * r) / rn : 0;
    res[m] = { b: b.map((x) => Math.round(sh * Math.max(-6, Math.min(6, x + R)) * 100) / 100), e: Math.round(Math.sqrt(e2 / E.length) * 100) / 100, n: E.length };
  }
  if (Object.keys(res).length < 2) return null;
  let td = null;
  try { td = tagTemp(H, M, T, U, P, now, await zP, sh); } catch (e) { console.warn("skPrev ähnliche Tage", e && e.message); }
  return { m: res, n: C.length, st: C[0].n, td };
}
/* Vorhersage für heute, morgen und übermorgen (und die 2 Tage davor): Temperatur und Wolken aller Modelle, um Tage mit ähnlichem
   Wetter zu finden. Funktion (Modelle mit Temperatur, mit Wolken) → Zieltage für tempFit */
async function zielTage(h, la, lo, el, M) {
  const r = await h.tfetch("https://api.open-meteo.com/v1/forecast?latitude=" + la.toFixed(4) + "&longitude=" + lo.toFixed(4) + "&elevation=" + (el == null ? "nan" : Math.round(el)) +
    "&hourly=temperature_2m,cloud_cover&past_days=2&forecast_days=3&timezone=auto&models=" + M.join(","), 25000);
  if (!r.ok) throw new Error("forecast " + r.status);
  const H = (await r.json()).hourly || {}, T = H.time || [];
  return (MT, MC) => {
    const X = MT.map((m) => colOf(H, "temperature_2m", m, M)).filter(Boolean), C = mitte(MC.map((m) => colOf(H, "cloud_cover", m, M)).filter(Boolean), T.length), by = tage(T), D = [...by.keys()].sort(), G = D.map((d) => dayOf(X, C, by.get(d)));
    return D.slice(2).map((d, q) => { const c = new Array(24).fill(NaN); for (const i of by.get(d)) c[+T[i].slice(11, 13)] = C[i]; return { d, m: G[q + 2].m, r: G[q + 2].r, c: G[q + 2].c, v: (G[q + 1].m + G[q].m) / 2, C: c }; });
  };
}
/* Temperatur je Zieltag (siehe tempFit): {Datum: {m: {Modell: [24 typische Fehler, Fehler danach]}, g: [24]}}; ob: Messung (Zeit → °C),
   sh: Anteil, zu dem das Gelernte am Ort gilt */
function tagTemp(H, M, T, U, ob, now, ziel, sh) {
  let N = 0;
  while (N < U.length && U[N] <= now) N++;
  const MT = hat(H, "temperature_2m_previous_day1", M, N), MC = hat(H, "cloud_cover_previous_day1", M, N);
  if (MT.length < 2 || !MC.length) return null;
  const Z = ziel(MT, MC), X = {}, C = mitte(MC.map((m) => colOf(H, "cloud_cover_previous_day1", m, M)), T.length);
  for (const m of MT) X[m] = colOf(H, "temperature_2m_previous_day1", m, M);
  const O = U.map((u) => { const v = u <= now ? ob.get(u) : null; return v == null ? NaN : v; });
  let last = N - 1;
  while (last >= 0 && O[last] !== O[last]) last--;
  if (last < 72 || !Z.length) return null;
  const R = tempFit(O, X, C, T.map((t) => +t.slice(11, 13)), [...tage(T).values()], last, Z), out = {}, r2 = (v) => Math.round(sh * v * 100) / 100;
  R.forEach((x, i) => {
    if (Object.keys(x.m).length < 2) return;
    const m = {};
    for (const k of Object.keys(x.m)) m[k] = [x.m[k][0].map(r2), x.m[k][1]];
    out[Z[i].d] = { m, g: x.g.map(r2) };
  });
  return Object.keys(out).length ? out : null;
}
/* Sonnenscheindauer am Satelliten je Stunde (Sekunden, Ende der Stunde): Open-Meteo Satellite Radiation, rund 20 Minuten bis 2 Stunden
   alt. Geprüft an 26 Stationen in Österreich: Tagessumme 0,7 bis 1,7 Stunden neben der Messung, meist etwas zu viel.
   Der Dienst antwortet meist sofort, manchmal aber erst nach 20 Sekunden (gesehen am 24.12.2026). Darum: ms begrenzt das Warten, und
   ganze Wochen werden je Ort 12 Stunden gemerkt (KV sat:) */
export async function satSun(h, la, lo, days, ms, kv) {
  const ck = "sat:" + la.toFixed(2) + ":" + lo.toFixed(2) + ":" + days, c = kv ? JSON.parse((await kv.get(ck)) || "null") : null;
  if (c) return new Map(c.v.map((v, i) => [c.t0 + i * 3600, v]).filter((x) => x[1] != null));
  const r = await h.tfetch("https://satellite-api.open-meteo.com/v1/archive?latitude=" + la.toFixed(4) + "&longitude=" + lo.toFixed(4) + "&hourly=sunshine_duration&models=satellite_radiation_seamless&past_days=" + days + "&forecast_days=1&timezone=GMT&timeformat=unixtime", ms || 20000);
  if (!r.ok) throw new Error("satellite " + r.status);
  const H = (await r.json()).hourly || {}, now = Date.now() / 1000, out = new Map();
  (H.time || []).forEach((t, i) => { const v = H.sunshine_duration && H.sunshine_duration[i]; if (v != null && t <= now) out.set(t, Math.round(v)); });
  if (kv && out.size) { const t0 = H.time[0], n = H.time.length; await kv.put(ck, JSON.stringify({ t0, v: Array.from({ length: n }, (_, i) => (out.has(t0 + i * 3600) ? out.get(t0 + i * 3600) : null)) }), { expirationTtl: 12 * 3600 }); }
  return out;
}
/* Sonnenschein (siehe sunFit): {b, a, n, m: {Modell: 1 Sonnenschein + 2 Wolken + 4 Temperatur}, q: 1 am Satelliten gelernt} */
const SUNV = { s: "sunshine_duration_previous_day1", c: "cloud_cover_previous_day1", t: "temperature_2m_previous_day1" };
function sonneFit(S, A, M, W, now, q) {
  const R = sunNeu();
  let B = null;
  S.forEach((o, si) => {
    const H = A[si] && A[si].hourly, T = H && H.time;
    if (!T || !o.so || !o.so.size) return;
    const off = Math.trunc((+A[si].utc_offset_seconds || 0) / 3600) * 3600, U = T.map((t) => Date.parse(t + "Z") / 1000 - off), x = sunSer(H, SUNV, M, B, U.filter((u) => u <= now).length);
    if (!x) return;
    B = B || x.B;
    sunRows(R, x, U, o.so, o.la, o.lo, si, W[si], now - DAYS * 86400, now);
  });
  const u = R.n ? sunFit(R, q ? 5 : 0.7) : null;
  return u ? Object.assign(u, { m: B, q: q ? 1 : 0 }) : null;
}
export async function skPrev(h, kv, la, lo, el, models) {
  const ck = "skp7:" + la.toFixed(2) + ":" + lo.toFixed(2);
  if (kv) { const c = await kv.get(ck); if (c) { const o = JSON.parse(c); return o && o.m ? o : null; } }
  /* ohne: der Satellit hat nicht geantwortet (dann bald wieder versuchen) */
  let out = null, fail = false, ohne = false;
  try {
    const S = await stations(h, kv, la, lo, el);
    const M = models.filter((m) => m !== "geosphere_1km" && m !== "best_match");
    /* keine Station weit und breit: wenigstens den Sonnenschein am Satelliten lernen */
    if (!S.length) S.push({ n: "", la, lo, h: el, d: 0, ob: new Map(), so: new Map(), ww: new Map(), wx: new Map(), rr: new Map() });
    if (M.length) {
      /* Entfernung je Station, 100 m Höhenunterschied zählen wie 2,5 km. Mehrere Stationen: Gewicht nach der Entfernung (die
         nächste 1); der typische Fehler der Temperatur kommt nur von der nächsten (gemittelt aus dreien war er 3 % schlechter,
         wenn eine davon am Ort steht, und 9 %, wenn keine am Ort steht). Anteil, zu dem das Gelernte am Ort gilt: bis 1 km
         ganz, ab 8 km Temperatur zu 60 %, Wind und Böen zu 15 % */
      const dd = S.map((o) => (o.d || 0) + (el == null || o.h == null ? 0 : Math.abs(o.h - el) / 40)), dmin = Math.min(...dd), w0 = dd.map((x) => 1 / (1 + (x / 4) ** 2)), W = w0.map((x) => x / Math.max(...w0));
      const near = S.map((_, i) => i).sort((p, q) => dd[p] - dd[q]), N0 = S[near[0]], days = N0.dn || DAYS;
      const am = amOrt(h, kv, la, lo, el, M).catch((e) => { console.warn("skPrev Umkreis", e && e.message); return null; });
      /* misst keine der Stationen Sonnenschein (mindestens 10 Tage): Satellit am Ort der nächsten */
      const noSun = S.reduce((a, o) => a + (o.so ? o.so.size : 0), 0) < 240, satP = noSun ? satSun(h, N0.la, N0.lo, DAYS, h.lang ? 25000 : 6000, kv).catch((e) => { console.warn("skPrev Satellit", e && e.message); ohne = true; return null; }) : null;
      /* Zieltage an der nächsten Station; in Österreich nur, wenn es aus den Stationen rundherum (amOrt) nicht klappt */
      const zF = () => zielTage(h, N0.la, N0.lo, N0.h, M), inA = la >= 46.3 && la <= 49.1 && lo >= 9.4 && lo <= 17.2, zP = N0.ob.size && !inA ? zF() : null;
      if (zP) zP.catch(() => {});
      const r = await h.tfetch("https://previous-runs-api.open-meteo.com/v1/forecast?latitude=" + S.map((o) => o.la.toFixed(4)).join(",") + "&longitude=" + S.map((o) => o.lo.toFixed(4)).join(",") + "&elevation=" + S.map((o) => (o.h == null ? "nan" : Math.round(o.h))).join(",") +
        "&hourly=temperature_2m_previous_day1,sunshine_duration_previous_day1,cloud_cover_previous_day1,wind_speed_10m_previous_day1,wind_gusts_10m_previous_day1,precipitation_previous_day1&past_days=" + days + "&forecast_days=1&timezone=auto&models=" + M.join(","), 30000);
      if (!r.ok) throw new Error("previous-runs " + r.status);
      {
        let A = await r.json();
        if (!Array.isArray(A)) A = [A];
        const nah = (min) => Math.max(min, Math.min(1, 1 - ((dmin - 1) * (1 - min)) / 7)), nT = nah(0.6), nW = nah(0.15);
        const now = Date.now() / 1000, acc = {}, sun = {}, wnd = {}, gst = {}, RS = [];
        const col = (H, n, m) => colOf(H, n, m, M);
        S.forEach((o, si) => {
          const H = A[si] && A[si].hourly, off = Math.trunc(((A[si] && +A[si].utc_offset_seconds) || 0) / 3600) * 3600; /* halbe Stunden (z. B. Indien): siehe ki.js */
          if (!H || !H.time) return;
          /* Regen ja/nein je Stunde (ab 0,1 mm), siehe rainFit in site/lernen.js */
          if (o.rr && o.rr.size) {
            const y = H.time.map((t) => { const u = Date.parse(t + "Z") / 1000 - off, v = u <= now ? o.rr.get(u) : null; return v == null ? null : v >= 0.1 ? 1 : 0; }), X = {};
            for (const m of M) { const a = col(H, "precipitation_previous_day1", m); if (a) X[m] = a; }
            RS.push({ w: W[si], y, X });
          }
          H.time.forEach((t, i) => {
            const u = Date.parse(t + "Z") / 1000 - off, ob = o.ob.get(u);
            if (ob == null || u > now) return;
            const hb = +t.slice(11, 13), so = o.so && o.so.get(u);
            /* Sonnenstunden der letzten 3 Wochen: je Tag und Station Summe Vorhersage gegen Summe Messung, je Modell */
            if (so != null && u > now - SUND * 86400) for (const m of M) {
              const a = col(H, "sunshine_duration_previous_day1", m), v = a && a[i];
              if (v == null) continue;
              const q = (sun[m] = sun[m] || new Map()), k = si + "|" + t.slice(0, 10), z = q.get(k) || [0, 0, 0, W[si]];
              z[0] += v; z[1] += so; z[2]++; q.set(k, z);
            }
            /* Wind und Böen: Summe Vorhersage gegen Summe Messung (Verhältnis) und Fehler je Modell */
            const wo = o.ww && o.ww.get(u), xo = o.wx && o.wx.get(u);
            for (const m of M) {
              const a = col(H, "wind_speed_10m_previous_day1", m), b = col(H, "wind_gusts_10m_previous_day1", m);
              if (wo != null && a && a[i] != null) { const q = (wnd[m] = wnd[m] || { f: 0, o: 0, w: 0, n: 0, E: [] }), w = W[si]; q.f += w * a[i]; q.o += w * wo; q.w += w; q.n++; q.E.push([a[i], wo, w]); }
              if (xo != null && xo > 0 && b && b[i] != null) { const q = (gst[m] = gst[m] || { f: 0, o: 0, w: 0, n: 0, E: [] }), w = W[si]; q.f += w * b[i]; q.o += w * xo; q.w += w; q.n++; q.E.push([b[i], xo, w]); }
            }
            for (const m of M) {
              const a = col(H, "temperature_2m_previous_day1", m), v = a && a[i];
              if (v == null) continue;
              const A2 = (acc[m] = acc[m] || {}), q = (A2[si] = A2[si] || { s: new Array(24).fill(0), c: new Array(24).fill(0), E: [] });
              q.s[hb] += v - ob; q.c[hb]++; q.E.push([hb, v - ob, u]);
            }
          });
        });
        const res = {};
        for (const [m, Q] of Object.entries(acc)) {
          let B = null, R = 0, sw = 0, se = 0, n = 0;
          for (const si of near) {
            const q = Q[si];
            if (!q || q.E.length < 72) continue;
            const b = q.s.map((_, k) => { let x = 0, c = 0; for (const j of [k + 23, k, k + 1]) { x += q.s[j % 24]; c += q.c[j % 24]; } return x / (c + 6); });
            let e2 = 0, r = 0, rn = 0;
            for (const [k, x, u] of q.E) { const d = x - b[k]; e2 += d * d; if (u > now - 2 * 86400) { r += d; rn++; } }
            if (!B) { B = b; R = rn >= 12 ? (0.4 * r) / rn : 0; }
            se += (W[si] * e2) / q.E.length; sw += W[si]; n += q.E.length;
          }
          if (B) res[m] = { b: B.map((x) => Math.round(nT * Math.max(-6, Math.min(6, x + R)) * 100) / 100), e: Math.round(Math.sqrt(se / sw) * 100) / 100, n };
        }
        /* Sonnenstunden: Faktor (Messung + 1 h) / (Vorhersage + 1 h) je Modell, 0,15 bis 1,5, und der mittlere Fehler der
           Tagessumme danach in Stunden (im Hochnebel sagen alle Modelle viel zu viel Sonne) */
        const ts = {};
        for (const [m, q] of Object.entries(sun)) {
          const Z = [...q.values()].filter((z) => z[2] >= 22);
          if (Z.length < 5) continue;
          const sum = (g) => Z.reduce((x, z) => x + z[3] * g(z), 0), v = 3600 * W.reduce((x, y) => x + y, 0), f = Math.max(0.15, Math.min(1.5, (sum((z) => z[1]) + v) / (sum((z) => z[0]) + v)));
          ts[m] = { f: Math.round(f * 100) / 100, e: Math.round(sum((z) => Math.abs(z[0] * f - z[1])) / sum(() => 1) / 36) / 100 };
        }
        /* Österreich: die Temperatur aus allen Stationen rundherum; klappt das nicht, bleibt die der nächsten Station */
        const o = await am;
        let td = o && o.td;
        if (o) { for (const m of Object.keys(res)) delete res[m]; Object.assign(res, o.m); }
        /* sonst: Tage mit ähnlichem Wetter an der nächsten Station */
        else if (N0.ob.size) try {
          const H = A[near[0]].hourly, off = Math.trunc((+A[near[0]].utc_offset_seconds || 0) / 3600) * 3600;
          td = tagTemp(H, M, H.time, H.time.map((t) => Date.parse(t + "Z") / 1000 - off), N0.ob, now, await (zP || zF()), nT);
        } catch (e) { console.warn("skPrev ähnliche Tage", e && e.message); }
        /* Sonnenschein je Stunde */
        let su = null;
        try { if (noSun) N0.so = (await satP) || new Map(); su = sonneFit(noSun ? S.map((x, i) => (i === near[0] ? x : { so: null })) : S, A, M, W, now, noSun); } catch (e) { console.warn("skPrev Sonne", e && e.message); }
        const F = Object.values(ts).map((x) => x.f).sort((x, y) => x - y);
        const sf = F.length ? Math.round((F.length % 2 ? F[F.length >> 1] : (F[F.length / 2 - 1] + F[F.length / 2]) / 2) * 100) / 100 : null;
        /* Wind und Böen: Faktor (Messung + n) / (Vorhersage + n), 0,3 bis 2, und der mittlere Fehler danach (km/h) */
        const fac = (q) => Math.max(0.3, Math.min(2, (q.o + q.w) / (q.f + q.w)));
        const fit = (A, min) => { const o = {}; for (const [m, q] of Object.entries(A)) if (q.n >= min) { const f = fac(q); o[m] = { f: Math.round(Math.pow(f, nW) * 100) / 100, e: Math.round((q.E.reduce((x, [v, ob, w]) => x + w * Math.abs(v * f - ob), 0) / q.w) * 100) / 100 }; } return o; };
        const wm = fit(wnd, 72), gm = fit(gst, 48);
        /* Niederschlag: Trefferquote je Modell und ab welchem Anteil es regnet (siehe rainFit in site/lernen.js) */
        const rf = RS.length ? rainFit(RS) : { r: {}, t: null }, rh = rf.r;
        if (Object.keys(res).length >= 2 || sf != null || su || Object.keys(wm).length >= 2 || Object.keys(rh).length >= 2) out = { m: res, st: S.map((o) => o.n).filter(Boolean), sf, ts, w: wm, g: gm, r: rh, rt: rf.t, td: td || null, su, d: Math.round(dmin * 10) / 10 };
      }
    }
  } catch (e) { fail = true; console.error("skPrev", e && e.message); }
  /* Abfrage gescheitert (nicht: keine Station in der Nähe): nach 10 Minuten wieder versuchen */
  if (kv) await kv.put(ck, JSON.stringify(out || { none: 1 }), { expirationTtl: out ? (ohne ? 3600 : 12 * 3600) : fail ? 600 : 3 * 3600 });
  return out;
}
