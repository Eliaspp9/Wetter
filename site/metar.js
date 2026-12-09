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
