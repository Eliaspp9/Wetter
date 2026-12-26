/* Lebendige Umgebung: der Ort, der gerade angezeigt wird, gezeichnet schräg von oben, mit seinen echten Häusern, Straßen, Wäldern,
   Gewässern und Bergen, dazu Licht, Sonne, Mond, Wolken, Regen, Schnee und Nebel wie gerade in echt. Oben auf der Startseite und als
   Hintergrund der Wandanzeige. Verkehr, Flugzeuge und Ereignisse (Unfall, Feuerwehr, Schneepflug …) sind nur gespielt.
   - index.html lädt diese Datei erst, wenn die App steht, und meldet Ort (UMG.ort), Wetter (UMG.wetter) und Anzeige (UMG.wand).
     Bis das Bild fertig ist (und auf Geräten, die es nicht können), bleibt der bisherige gezeichnete Himmel.
   - umgebung-daten.js rechnet die Umgebung eines neuen Orts im Hintergrund aus freien Karten- und Höhendaten aus. Das Ergebnis der
     letzten Orte (höchstens 8) liegt am Gerät (IndexedDB), ältere löscht die App selbst.
   - Akku: höchstens 30 Bilder je Sekunde (beim Anfassen und im großen Bild 60), Pause, sobald man weiterscrollt oder die App im
     Hintergrund ist. Ist das Gerät zu langsam, wird das Bild gröber, dann kommt die leichte Fassung
     (weniger Dreiecke, kein Schattenwurf) und zuletzt die ruhige (Standbilder, die weich ineinander übergehen).
   Aufbau: Zeichenhilfen, Baustile, Himmel (2D), Umgebung (WebGL 2), Modelle, Verkehr, Ereignisse, Steuerung (ganz unten). */
"use strict";
window.UMG = (function () {
