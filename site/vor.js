/* ============ Vorrechnen: Güte der Modelle am Ort (/bf/sk) und KI-Vorhersage (/bf/ki) ============
   Neu am 24.12.2026. Beide Antworten brauchen viele Abfragen: /bf/sk im Mittel 10 Sekunden (manchmal über 30), /bf/ki 1 bis 7.
   Bis sie da waren, zeigte die App nach dem Öffnen eine einfachere Mischung und sprang dann um. Jetzt merkt sich der Server die
   letzte Antwort je Ort und rechnet sie selbst neu, solange der Ort in den letzten 2 Tagen angesehen wurde (die 4 zuletzt
   angesehenen, je Lauf höchstens eine). So ist beim Öffnen gleich alles da.
   Metadaten je Eintrag: at gerechnet um, u zuletzt gebraucht, q nur vorläufig (noch nicht fertig gelernt), f letzter
   gescheiterter Versuch, p was gerechnet wird. Alles löscht sich 3 Tage nach dem letzten Schreiben von selbst. */
const TTL = 3 * 86400, sek = () => Math.round(Date.now() / 1000);
/* höchstens so alt (Sekunden), bis neu gerechnet wird: die zwei zuletzt angesehenen Orte, der dritte und vierte. Jede Rechnung
   verbraucht Abfragen bei Open-Meteo (KI etwa 11, dazu alle 8 Stunden die Ensembles mit 73; Güte 36 bis 54), siehe site/omk.js */
const NEU = { "ki6:": [3 * 3600, 5 * 3600], "sk1:": [4 * 3600, 8 * 3600] };
/* Fassung der Rechnung: wird sie geändert, rechnet der Minuten-Lauf die gemerkten Antworten der Reihe nach neu (alle 5 Minuten eine,
   jede höchstens alle 30 Minuten: die KI-Vorhersage braucht zuerst das neu Gelernte ihrer Station); bis dahin gilt die alte weiter */
export const BRV = { "ki6:": 2, "sk1:": 2 };

/* gemerkte Antwort, höchstens max Sekunden alt (vorläufige: 15 Minuten); „zuletzt gebraucht“ höchstens alle 3 Stunden */
export async function brGet(kv, key, max) {
  const c = await kv.getWithMetadata(key), m = c && c.metadata, now = sek();
  if (!c || !c.value || !m || now - m.at > (m.q ? 900 : max)) return null;
  if (now - (m.u || 0) > 3 * 3600) { try { await kv.put(key, c.value, { expirationTtl: TTL, metadata: { ...m, u: now } }); } catch (e) {} }
  return c.value;
}
/* m: {p, q}; neu: vom Minuten-Lauf (dann bleibt „zuletzt gebraucht“ stehen) */
export async function brPut(kv, key, body, m, neu) {
  const now = sek();
  try { await kv.put(key, body, { expirationTtl: TTL, metadata: { ...m, at: now, u: neu && neu.u ? neu.u : now } }); } catch (e) { console.warn("Vorrechnen merken", e && e.message); }
}
/* Minuten-Lauf (alle 5 Minuten): den Eintrag neu rechnen, der es am nötigsten hat. R: {Vorsilbe: Funktion(p, m)} */
export async function brTick(kv, R) {
  const now = sek(), W = [];
  for (const pre of Object.keys(R)) {
    const L = (await kv.list({ prefix: pre })).keys.filter((k) => k.metadata && k.metadata.p && now - k.metadata.u < 2 * 86400);
    L.sort((a, b) => b.metadata.u - a.metadata.u);
    for (const [i, k] of L.slice(0, 4).entries()) {
      const m = k.metadata, r = (now - m.at) / (m.q ? 600 : NEU[pre][i < 2 ? 0 : 1]) + ((m.v || 1) < BRV[pre] && now - m.at > 1800 ? 1 : 0);
      if (r >= 1 && now - (m.f || 0) > 1800) W.push({ key: k.name, pre, m, r });
    }
  }
  if (!W.length) return null;
  const x = W.sort((a, b) => b.r - a.r)[0];
  try { await R[x.pre](x.m.p, x.m); return x.key; } catch (e) {
    /* nicht gelungen: der alte Stand bleibt, in einer halben Stunde der nächste Versuch */
    console.warn("Vorrechnen", x.key, e && e.message);
    const v = await kv.get(x.key);
    if (v) await kv.put(x.key, v, { expirationTtl: TTL, metadata: { ...x.m, f: now } });
    return null;
  }
}
