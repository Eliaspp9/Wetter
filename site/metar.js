/* Wettermeldungen der Flughäfen (METAR) von aviationweather.gov, je Flughafen einzeln.
   Wichtig (gefunden am 9.12.2026): eine Abfrage liefert höchstens 400 Meldungen. Fragt man ein ganzes Gebiet über
   mehrere Tage ab, teilen sich alle Flughäfen darin diese 400 – um Rom bekam der beste Flughafen statt 7 Tagen nur
   3,7 Tage, um Madrid 2 Tage, um New York gut 1 Tag. Deshalb: zuerst das Gebiet nur für die letzten Stunden (welche
   Flughäfen gibt es), dann die Geschichte je Flughafen einzeln (7 Tage halbstündlich sind 336 Meldungen). */
export async function metarArea(tf, bb, hours = 3, ms = 12000) {
  const r = await tf("https://aviationweather.gov/api/data/metar?format=json&hours=" + hours + "&bbox=" + bb, ms);
  const a = r.ok && r.status !== 204 ? await r.json() : [];
  return Array.isArray(a) ? a : [];
}
export async function metarHist(tf, ids, hours, ms = 15000) {
  const one = async (id) => {
    try {
      const r = await tf("https://aviationweather.gov/api/data/metar?format=json&hours=" + hours + "&ids=" + encodeURIComponent(id), ms);
      const a = r.ok && r.status !== 204 ? await r.json() : [];
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  };
  return (await Promise.all(ids.map(one))).flat();
}
/* Archiv der Wettermeldungen, weltweit und mehrere Wochen zurück: Iowa Environmental Mesonet der Iowa State University (frei,
   ohne Anmeldung; geprüft am 23.12.2026 an 42 Flughäfen auf allen Kontinenten: 4 Wochen in unter 1 Sekunde, aktuell bis auf wenige
   Minuten). aviationweather.gov hat nur 7 Tage. Kennung: in den USA ohne das K am Anfang.
   Ergebnis: Map ICAO → {T: Map(Stunde → °C, Meldung höchstens 20 Minuten daneben), W: Map(Stunde → km/h), N: Map(Stunde, die mit
   diesem Zeitpunkt endet → Zahl der Meldungen mit Niederschlag, 0: trocken), P: Map(ebenso → mm) oder null}. Mengen stehen nur in Meldungen aus den USA
   (sonst steht überall 0, das heißt dort nicht „trocken“). */
let iemAt = 0;
export async function iemHist(tf, icao, days, ms = 25000) {
  const id = (k) => (/^K[A-Z0-9]{3}$/.test(k) ? k.slice(1) : k), back = new Map(icao.map((k) => [id(k), k])), out = new Map();
  const a = new Date(Date.now() - days * 86400000), b = new Date(Date.now() + 86400000), p = (x, n) => "&year" + n + "=" + x.getUTCFullYear() + "&month" + n + "=" + (x.getUTCMonth() + 1) + "&day" + n + "=" + x.getUTCDate();
  const u = "https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?" + [...back.keys()].map((k) => "station=" + encodeURIComponent(k)).join("&") + "&data=tmpc&data=sknt&data=p01m&data=wxcodes" + p(a, 1) + p(b, 2) +
    "&tz=Etc%2FUTC&format=onlycomma&latlon=no&elev=no&missing=empty&trace=0.0001&direct=no&report_type=3&report_type=4";
  /* das Archiv lehnt Abfragen ab, die zu dicht aufeinander folgen (429; beim ersten Öffnen eines Orts fragen skprev.js und ki.js
     gleichzeitig): 2 Sekunden Abstand, bei Ablehnung nach 3 und nach 7 Sekunden noch einmal */
  let r = null;
  for (const w of [0, 3000, 7000]) {
    const now = Date.now(), at = Math.max(now + w, iemAt);
    iemAt = at + 2000;
    if (at > now) await new Promise((z) => setTimeout(z, at - now));
    r = await tf(u, ms);
    if (r.status !== 429 && r.status !== 503) break;
  }
  if (!r.ok) throw new Error("IEM " + r.status);
  const best = new Map();
  for (const l of (await r.text()).split("\n")) {
    const c = l.split(",");
    if (c.length < 6 || !back.has(c[0])) continue;
    const k = back.get(c[0]), t = Date.parse(c[1].replace(" ", "T") + ":00Z") / 1000;
    if (!isFinite(t)) continue;
    let o = out.get(k);
    if (!o) out.set(k, (o = { T: new Map(), W: new Map(), N: new Map(), P: /^(K|PA|PH|PG|TJ)/.test(k) ? new Map() : null }));
    const hr = Math.round(t / 3600) * 3600, he = Math.ceil(t / 3600) * 3600, dt = Math.abs(hr - t);
    if (dt <= 1200 && c[2] !== "" && isFinite(+c[2]) && dt < (best.has(k + hr) ? best.get(k + hr) : 9999)) { best.set(k + hr, dt); o.T.set(hr, +c[2]); if (c[3] !== "" && isFinite(+c[3])) o.W.set(hr, +c[3] * 1.852); }
    const wet = /(^|\s)[-+]?(SH|TS|FZ|BL|DR)*(RA|DZ|SN|SG|PL|GR|GS|UP)/.test(c.slice(5).join(" ")) ? 1 : 0;
    o.N.set(he, (o.N.get(he) || 0) + wet);
    if (o.P && c[4] !== "" && isFinite(+c[4])) o.P.set(he, Math.max(o.P.get(he) || 0, +c[4]));
  }
  return out;
}
