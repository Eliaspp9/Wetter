/* ============ Lawinenwarnstufe bei den Gipfeln ============
   Quelle: die amtlichen Lawinenwarndienste, gesammelt von der EAWS (European Avalanche Warning Services) auf
   static.avalanche.report: je Kleinregion die höchste Warnstufe des Tages, getrennt für oberhalb (high) und unterhalb (low)
   der Höhengrenze aus dem Lagebericht. Die Grenzen der Kleinregionen kommen von regions.avalanches.org.
   - Gebiete: alle österreichischen Bundesländer mit Lawinenwarndienst, Bayern, Südtirol, Schweiz, Slowenien.
   - Welche Kleinregion ein Gipfel hat, wird einmal ausgerechnet und gemerkt (30 Tage), die Warnstufen 30 Minuten.
   - Der neue Lagebericht für morgen erscheint meist um 17 Uhr; ab dann wird auch der für morgen mitgeschickt. */
const LW_REG = ["AT-02", "AT-03", "AT-04", "AT-05", "AT-06", "AT-07", "AT-08", "DE-BY", "IT-32-BZ", "CH", "SI"];
const LW_BOX = [45.3, 49.2, 5.8, 17.2];

function inRing(x, y, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function inPoly(lo, la, polys) {
  for (const p of polys) { if (!inRing(lo, la, p[0])) continue; let hole = false; for (let k = 1; k < p.length; k++) if (inRing(lo, la, p[k])) { hole = true; break; } if (!hole) return true; }
  return false;
}
/* Grenzen der Kleinregionen eines Gebiets: gerundet (etwa 10 m) und mit Rahmen, 30 Tage gemerkt */
async function lwGeo(kv, h, id) {
  const k = "lw:geo:" + id;
  const c = await kv.get(k, { type: "json" });
  if (c) return c;
  const r = await h.tfetch("https://regions.avalanches.org/micro-regions/" + id + "_micro-regions.geojson.json", 20000);
  if (!r.ok) throw new Error("Regionen " + id + " " + r.status);
  const j = await r.json(), today = new Date().toISOString().slice(0, 10), out = [];
  for (const f of j.features || []) {
    const p = f.properties || {}, g = f.geometry;
    if (!g || !p.id || (p.end_date && p.end_date < today) || (p.start_date && p.start_date > today)) continue;
    const polys = (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []).map((P) => P.map((R) => R.map((q) => [Math.round(q[0] * 1e4) / 1e4, Math.round(q[1] * 1e4) / 1e4])));
    let a = 180, b = 90, c2 = -180, d = -90;
    for (const P of polys) for (const q of P[0]) { if (q[0] < a) a = q[0]; if (q[0] > c2) c2 = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; }
    out.push({ id: p.id, bb: [a, b, c2, d], p: polys });
  }
  await kv.put(k, JSON.stringify(out), { expirationTtl: 30 * 86400 });
  return out;
}
async function lwRegion(kv, h, la, lo) {
  const k = "lw:pt:" + la.toFixed(3) + "," + lo.toFixed(3);
  const c = await kv.get(k);
  if (c != null) return c || null;
  let hit = "";
  for (const id of LW_REG) {
    let G;
    try { G = await lwGeo(kv, h, id); } catch (e) { continue; }
    for (const f of G) if (lo >= f.bb[0] && lo <= f.bb[2] && la >= f.bb[1] && la <= f.bb[3] && inPoly(lo, la, f.p)) { hit = f.id; break; }
    if (hit) break;
  }
  await kv.put(k, hit, { expirationTtl: 30 * 86400 });
  return hit || null;
}
async function lwRatings(kv, h, date) {
  const k = "lw:r:" + date;
  const c = await kv.get(k, { type: "json" });
  if (c && Date.now() / 1000 - c.at < 1800) return c.r;
  try {
    const r = await h.tfetch("https://static.avalanche.report/eaws_bulletins/" + date + "/" + date + ".ratings.json", 20000);
    if (!r.ok) { if (c) return c.r; return null; }
    const j = await r.json(), m = j.maxDangerRatings || {}, out = {};
    /* nur die Gebiete hier, nur Tageswert oben und unten (spart Speicher) */
    for (const [key, v] of Object.entries(m)) {
      const x = /^((?:AT|DE-BY|IT-32-BZ|CH|SI)[A-Z0-9-]*?)(?::(high|low))?$/.exec(key);
      if (!x || typeof v !== "number") continue;
      (out[x[1]] = out[x[1]] || {})[x[2] === "high" ? "h" : x[2] === "low" ? "l" : "m"] = v;
    }
    await kv.put(k, JSON.stringify({ at: Math.round(Date.now() / 1000), r: out }), { expirationTtl: 3 * 86400 });
    return out;
  } catch (e) { return c ? c.r : null; }
}
/* /bf/lw?p=la,lo;la,lo;… → {d:[heute, morgen?], r:[{id, t:{m,h,l}, n:{…}}]} */
export async function bfLw(url, kv, h) {
  const P = String(url.searchParams.get("p") || "").split(";").slice(0, 40).map((s) => s.split(",").map(Number)).filter((q) => q.length === 2 && isFinite(q[0]) && isFinite(q[1]));
  const F = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  const now = Date.now(), a = F.format(new Date(now)), d0 = a.slice(0, 10), d1 = F.format(new Date(now + 86400000)).slice(0, 10);
  const late = +a.slice(11, 13) >= 17;
  const [r0, r1] = await Promise.all([lwRatings(kv, h, d0), late ? lwRatings(kv, h, d1) : Promise.resolve(null)]);
  const out = { d: [d0, r1 ? d1 : null], r: [] };
  for (const [la, lo] of P) {
    if (la < LW_BOX[0] || la > LW_BOX[1] || lo < LW_BOX[2] || lo > LW_BOX[3]) { out.r.push(null); continue; }
    let id = null;
    try { id = await lwRegion(kv, h, la, lo); } catch (e) {}
    const g = (R) => (R && id && R[id] ? R[id] : null);
    out.r.push(id ? { id, t: g(r0), n: g(r1) } : null);
  }
  return JSON.stringify(out);
}
