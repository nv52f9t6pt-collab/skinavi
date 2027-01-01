# Skinavi

Pisten-Navigation für den Skicircus Saalbach Hinterglemm Leogang Fieberbrunn und für die Schmittenhöhe in Zell am See und für Kitzsteinhorn und Maiskogel in Kaprun, als Web-App fürs iPhone.

- App: https://nv52f9t6pt-collab.github.io/skinavi/
- Aufs iPhone: in Safari öffnen, Teilen, „Zum Home-Bildschirm“.

## Was sie kann

- Weg zu Lift, Piste, Hütte, WC, Bus oder Parkplatz, mit Ansage und sofortiger Neuberechnung
- Alle Gebiete sind ein Netz: Route von jedem Ort zu jedem Ort, zwischen den Gebieten mit den Bussen 660, 680, 71 und dem Skibus (Abfahrten in `LINIEN` in `js/core.js`)
- Umkehrzeit und Warnung, bevor der letzte nötige Lift schließt
- Lift- und Pistenstatus, Wetter, Schnee, Lawinenlage und Webcams
- Runden nach verfügbarer Zeit, eigene Sperren, Treffpunkt
- Hütten mit Link zur offiziellen Speisekarte, Preisrahmen und Telefon
- Ohne GPS im Lift geht die Führung oben richtig weiter, alte Live-Daten sind mit Uhrzeit gekennzeichnet
- Viel Platz für die Karte: unten nur eine Zeile, ein Tipp auf die Karte blendet alles aus
- Spur, Tagebuch und Sterne für Pisten. Alles bleibt auf dem Handy, es gibt keinen Server und keine Anmeldung.
- Funktioniert nach dem ersten Start auch ohne Netz, Kartenbilder lassen sich vorab laden

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `js/core.js`, `js/data.js` | Wegenetz, Wegsuche, Pistendaten |
| `js/huts.js` | Hütten: Webseite, Speisekarte, Telefon |
| `js/menu.js` | Hütten: Auswahl an Gerichten und Preisen, von Hand gepflegt |
| `js/nav.js`, `js/plan.js` | Führung, Zeiten, Umkehrzeit, Runden |
| `js/live.js` | Lift- und Pistenstatus, Wetter, Lawinenlage |
| `js/map.js`, `js/ui.js`, `js/app.js`, `js/pages.js` | Karte und Oberfläche |
| `sw.js` | Offline-Speicher. Bei jeder Änderung den Namen `skinavi-…` hochzählen. |
| `data/ski.json` | Lifte, Pisten und Orte, erzeugt mit `tools/build.js` |
| `tools/kitz.js` | hängt Kitzsteinhorn und Maiskogel (`reg: 'K'`) hinten an `data/ski.json` an. Vorhandene Nummern bleiben, weil das Handy sie speichert |

## Quellen

- Pisten, Lifte, Orte: © OpenStreetMap-Mitwirkende (ODbL)
- Karte, Gelände, Luftbild: basemap.at (CC BY 4.0)
- Höhen: Terrain Tiles auf AWS (Mapzen, unter anderem SRTM und Daten der Länder)
- Betriebsstatus und Webcams: Live-Karten des Skicircus und des Kitzsteinhorns
- Busfahrpläne Winter 2026/27: Salzburg Verkehr, schmitten.at und kitzsteinhorn.at, gelesen am 1.1.2027. Betriebszeiten der Schmittenhöhe: schmitten.at. Live-Daten gibt es für die Schmittenhöhe nicht
- Wetter: Open-Meteo (CC BY 4.0)
- Lawinenlage: Lawinenwarndienste Salzburg und Tirol
- Kartendarstellung: MapLibre GL JS (BSD-3-Clause)

Privates Hobbyprojekt, kein Angebot des Skigebiets. Schilder, Sperren und Anweisungen vor Ort gehen immer vor. Status und Zeiten können falsch oder veraltet sein.
