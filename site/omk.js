/* ============ Verbrauch bei Open-Meteo ============
   Kostenlos sind höchstens 10.000 Abfragen am Tag, 5.000 je Stunde und 600 je Minute, für alles zusammen, was über unseren
   Server läuft. Gezählt wird nicht jede Abfrage einfach: bis 10 Werte (mal Modelle, bei Ensembles mal Rechenläufe) und bis 14 Tage
   zählen 1, alles darüber anteilig, und das je Ort. Die große Abfrage der App (36 Werte aus 19 Modellen) zählt so 68, die
   Ensembles der KI-Vorhersage 73 (nachgemessen am 23.12.2026: der Dienst schreibt es in jede Antwort, X-RateLimit-Cost).
   Bis dahin holte der Server die große Abfrage für die zwei letzten Orte rund um die Uhr alle 15 Minuten, das waren je Ort etwa
   6.500 am Tag. Jetzt:
   - große Abfragen werden seltener vorgerechnet und beim Öffnen sofort gezeigt, während im Hintergrund die neue kommt (omServe)
   - jede Abfrage schreibt ihre Kosten ins Protokoll („OMK …“), damit man nachzählen kann
   - geht das Kontingent zur Neige oder kommt eine Ablehnung (429), macht das Vorrechnen Pause; was man selbst öffnet, hat Vorrang */
export const omW = (u) => {
  try {
    const q = new URL(u).searchParams, n = (k) => (q.get(k) || "").split(",").filter(Boolean).length;
    const v = ((n("hourly") + n("daily") + n("current") + n("minutely_15")) * Math.max(1, n("models"))) / 10, d = (+q.get("forecast_days") || 7) + (+q.get("past_days") || 0);
    return Math.max(1, n("latitude")) * Math.max(1, v, (v * d) / 14);
  } catch (e) { return 1; }
};
/* ab hier gilt eine Abfrage als groß */
export const OM_BIG = 20;
const HOST = /^https:\/\/(?:[a-z]+-)*api\.open-meteo\.com\//;
let stop = 0;
export function omNote(u, r) {
  if (!HOST.test(u)) return r;
  try {
    const g = (k) => +(r.headers.get("X-RateLimit-" + k) || 0), now = Date.now() / 1000, U = new URL(u);
    console.log("OMK", Math.round(g("Cost") * 10) / 10 || Math.round(omW(u) * 10) / 10, U.host.split(".")[0] + U.pathname.replace("/v1", ""), r.status === 200 ? "" : r.status);
    if (r.status === 429) stop = Math.max(stop, now + 900);
    else if (g("Window") >= 3600 && g("Limit") > 0 && g("Remaining") < 0.15 * g("Limit")) stop = Math.max(stop, now + (g("Window") > 3600 ? 3600 : 900));
  } catch (e) {}
  return r;
}
/* darf vorgerechnet werden? (die Pause gilt auch für andere Läufe des Servers, darum im KV) */
export async function omOk(kv) {
  const now = Date.now() / 1000;
  if (stop > now) { try { await kv.put("om:stop", String(Math.round(stop)), { expirationTtl: 3700 }); } catch (e) {} return false; }
  return !(+(await kv.get("om:stop")) > now);
}
