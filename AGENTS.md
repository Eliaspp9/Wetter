# Regeln für alle, die an dieser App arbeiten (Claude und ChatGPT/Codex)

Persönliche Wetter-App für einen Besitzer. Antworten, Kommentare im Code und Commit-Texte immer auf Deutsch, kurz und in
einfachen Worten.

## Ablauf

1. Zuerst den neuesten Stand von `main` holen.
2. Änderungen auf einem eigenen Zweig bauen und fertig testen (`test-mix` gehört Claude, `test-gpt` ChatGPT).
3. Auf `main` kommt nur, was der Besitzer mit „Einbauen“ bestätigt hat. Kein force-push auf `main`.
4. Cloudflare veröffentlicht `main` von selbst (etwa 1 Minute). Danach nachsehen: `version.json` online richtig, keine Fehler
   in den Protokollen.
5. Einer baut, der andere prüft. Nie beide gleichzeitig an derselben Stelle.

## Aufbau

- `index.html`: die ganze App (Oberfläche und Rechnungen). `sw.js`: Speicher am Handy. `radar-at.js`: Radar Österreich.
- `site/`: der Server (Cloudflare Worker `wetter`, Einstieg `site/worker.js`), Einstellungen in `wrangler.jsonc`.
- `worker/kachelmann-proxy.js`: zweiter Worker `wetter-proxy` (Anmeldung, Kachelmann, Benachrichtigungen). Wird getrennt
  veröffentlicht und nur auf ausdrücklichen Wunsch geändert. Geheimnisse, Variablen, Speicher und Zeitplan müssen erhalten bleiben.
- Die README ist teilweise veraltet. Am genauesten sind die Kommentare am Anfang der Dateien und Funktionen.

## Bei jeder Änderung

- Nach Änderungen an `index.html`: `python3 tools/build.py`. Es prüft den Code und schreibt die Sicherheitsregel (CSP),
  `version.json` und `wetter2.html`. Diese zwei Dateien und `site/hdf5.mjs` nie von Hand ändern.
- Bei jeder Veröffentlichung in `index.html`: `app-build` und `BUILD0` beide um 1 erhöhen (die Anzeige bleibt „1.0 (Build 1)“),
  in `app-notes` in einfachen Worten schreiben, was neu ist.
- Genauigkeit immer an echten Messungen vergleichen, alt gegen neu mit denselben Daten, weltweit und nicht nur an einem Ort.
  Eingebaut wird nur, was nachweislich etwas bringt.
- Neue Radarbilder müssen farblich genau zu den bisherigen passen.

## Grenzen der Dienste

- Cloudflare: 30 Millionen ms Rechenzeit im Monat, 1 GB KV-Speicher, 128 MB Arbeitsspeicher je Worker.
- Open-Meteo: 10.000 Abfragen am Tag, große zählen mehrfach (siehe `site/omk.js`). GeoSphere: 240 Abfragen je Stunde.
- Was etwas extra kosten würde, vorher sagen. Gespeicherte Bilder müssen sich von selbst löschen.

## Tabu

- Passwörter, Schlüssel und Tokens lesen, anzeigen, speichern oder danach fragen. Das Projekt ist öffentlich.
- Daten von WetterOnline abgreifen.
- Konten, das Projekt oder den Speicher bei Cloudflare löschen.

## Code Review Rules

- Auf Deutsch antworten, kurz, mit Datei und Zeile.
- Nur echte Fehler melden: falsche Werte oder Uhrzeiten, Abstürze, hängende Abfragen, Verbrauch über den Grenzen oben,
  Sicherheitslücken. Immer mit einem konkreten Beispiel (Eingabe und falsches Ergebnis).
- Besonders genau hinschauen bei:
  - Stunden und Zeitzonen. Bei Open-Meteo gelten Niederschlag, Schnee, Regenwahrscheinlichkeit, Böen und Sonnenschein zur Zeit t
    für die Stunde VOR t, Temperatur und Wind für den Zeitpunkt t. Es gibt halbe Zeitzonen (Indien, Nepal, Neufundland).
  - Speicher am Handy (`sw.js`): nichts darf unbegrenzt wachsen.
  - Cloudflare Workers: das Ergebnis einer Anfrage darf keine andere Anfrage abwarten.
- Nicht melden: Stil, Namen, lange Zeilen, fehlende Kommentare. Nicht prüfen: `wetter2.html` (Kopie von `index.html`),
  `site/hdf5.mjs` und `hdf5.min.js` (fremde Bibliothek).
