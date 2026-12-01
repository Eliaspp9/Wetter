# Notfall-Upload der App (ohne Workers Builds)

Wenn das automatische Bauen bei Cloudflare ausfällt (z. B. ungültiger Build-Token wie am 1.12.2026), kann die App direkt
über die Cloudflare-API hochgeladen werden. Geprüft am 1.12.2026: Version 82 als Probe hochgeladen (nicht aktiviert).

Ablauf (im Cloudflare-API-Werkzeug, Code wie am 1.12.2026):
1. Alle Dateien der Seite (alles außer `.assetsignore`) und die Module `site/*.js`, `site/hdf5.mjs` vom gewünschten
   Commit holen: Browser Rendering lädt `raw.githubusercontent.com/Eliaspp9/Wetter/<commit>/<datei>` und gibt sie als
   Base64 zurück (die API-Umgebung selbst darf GitHub nicht abrufen).
2. Für jede Datei den Namen wie wrangler bilden: `blake3(base64(Inhalt) + Endung ohne Punkt)`, die ersten 32 Hex-Zeichen
   (`tools/blake3.js`, geprüft: alle 55 Dateien stimmten mit den schon gespeicherten überein).
3. `POST /accounts/{id}/workers/scripts/wetter/assets-upload-session` mit `{manifest: {"/pfad": {hash, size}}}`.
   Fehlende Dateien (Antwort `buckets`) mit dem `jwt` an `POST /accounts/{id}/workers/assets/upload?base64=true` hochladen;
   der letzte Upload liefert den Abschluss-`jwt`. Ohne fehlende Dateien gilt der `jwt` der Sitzung.
4. `POST /accounts/{id}/workers/scripts/wetter/versions` (multipart): `metadata` mit `main_module: "worker.js"`,
   `compatibility_date: "2026-11-07"`, Bindungen AI, ASSETS, GM (KV cff44aa6d92b4c548d1eb1c33423bd98), PROXY (Service
   wetter-proxy), `assets: {jwt, config: {run_worker_first: true, not_found_handling: "404-page",
   html_handling: "auto-trailing-slash"}}`; dazu jede Moduldatei unter ihrem Namen (`application/javascript+module`).
5. Erst nach Prüfung aktivieren: `POST /accounts/{id}/workers/scripts/wetter/deployments` mit
   `{strategy: "percentage", versions: [{version_id, percentage: 100}]}`. Cron und Einstellungen bleiben erhalten.
