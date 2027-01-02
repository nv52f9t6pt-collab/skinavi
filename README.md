# Skinavi

Pisten-Navigation für den Skicircus Saalbach Hinterglemm Leogang Fieberbrunn, die Schmittenhöhe in Zell am See, Kitzsteinhorn und Maiskogel in Kaprun sowie Ischgl und Samnaun (Silvretta Arena), als Web-App fürs iPhone.

- App: https://nv52f9t6pt-collab.github.io/skinavi/
- Aufs iPhone: in Safari öffnen, Teilen, „Zum Home-Bildschirm“.

## Was sie kann

- Piste wählen: Gebiet, Farbe oder Nummer antippen, die App führt zum Anfang der Piste und dann ganz hinunter (`pistenWahl` in `js/app.js`)
- Weg zu Lift, Piste, Hütte, WC, Bus oder Parkplatz, mit Ansage und sofortiger Neuberechnung
- Saalbach, Zell am See und Kaprun sind ein Netz: Route von jedem Ort zu jedem Ort, zwischen den Gebieten mit den Bussen 660, 680, 71 und dem Skibus (Abfahrten in `LINIEN` in `js/core.js`). Ischgl und Samnaun sind ein eigenes Netz mit dem Skibus Samnaun (Linie 952), auf Ski gibt es keine Verbindung nach Saalbach
- Auto oder Bus und Bahn zu jedem Ziel, auch zwischen Saalbach und Ischgl: Strecke auf der Karte, Fahrzeit und Parkplatz, bei Bus und Bahn Abfahrten und Umstiege. Die Ansagen fürs Auto übernimmt die Karten-App (`js/anfahrt.js`)
- Umkehrzeit und Warnung, bevor der letzte nötige Lift schließt
- Lift- und Pistenstatus, Wetter, Schnee, Lawinenlage und Webcams
- Kameras direkt auf der Karte in allen Gebieten: Ein Tipp zeigt Bild, Wetter genau am Standort, Lifte, Pisten und Hütten daneben (`js/kameras.js`)
- Runden nach verfügbarer Zeit, eigene Sperren, Treffpunkt
- Hütten mit Link zur offiziellen Speisekarte, Preisrahmen und Telefon
- Ohne GPS im Lift geht die Führung oben richtig weiter, alte Live-Daten sind mit Uhrzeit gekennzeichnet
- Viel Platz für die Karte: unten nur eine Zeile, ein Tipp auf die Karte blendet alles aus
- Spur, Tagebuch und Sterne für Pisten. Alles bleibt auf dem Handy, es gibt keinen Server und keine Anmeldung. Nur für Auto und Bus gehen Start und Ziel an den Routendienst von FOSSGIS.
- Funktioniert nach dem ersten Start auch ohne Netz, Kartenbilder lassen sich vorab laden

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `js/core.js`, `js/data.js` | Wegenetz, Wegsuche, Pistendaten |
| `js/huts.js` | Hütten: Webseite, Speisekarte, Telefon |
| `js/menu.js` | Hütten: Auswahl an Gerichten und Preisen, von Hand gepflegt |
| `js/nav.js`, `js/plan.js` | Führung, Zeiten, Umkehrzeit, Runden |
| `js/anfahrt.js` | Auto, Bus und Bahn zur Talstation. Züge, Bus 260 und Skibus Glemmtal stehen in `FERN`, das vierte Feld einer Fahrt ist ihr letzter Gültigkeitstag |
| `js/kameras.js` | Kameras auf der Karte und ihr Blatt. Standorte in `CAMPOS` als Lift und Berg- oder Talstation |
| `js/live.js` | Lift- und Pistenstatus, Wetter, Lawinenlage |
| `js/map.js`, `js/ui.js`, `js/app.js`, `js/pages.js` | Karte und Oberfläche |
| `sw.js` | Offline-Speicher. Bei jeder Änderung den Namen `skinavi-…` hochzählen. |
| `data/ski.json` | Lifte, Pisten und Orte, erzeugt mit `tools/build.js` |
| `tools/kitz.js` | hängt Kitzsteinhorn und Maiskogel (`reg: 'K'`) hinten an `data/ski.json` an. Vorhandene Nummern bleiben, weil das Handy sie speichert |
| `tools/ischgl.js` | hängt Ischgl und Samnaun (`reg: 'I'`, Liftkürzel mit `Y` davor, Pistenschlüssel mit `I` am Ende) hinten an `data/ski.json` an |

## Quellen

- Pisten, Lifte, Orte: © OpenStreetMap-Mitwirkende (ODbL)
- Ischgl und Samnaun: Liftnamen, Liftnummern, Pistennummern, Namen und Farben nach bergfex.at, gelesen am 2.1.2027. bergfex bietet keine Schnittstelle, darum kommt der laufende Status aus den Live-Karten, und die App verlinkt den Schneebericht
- Karte, Gelände, Luftbild: basemap.at (CC BY 4.0), Luftbild in Samnaun © swisstopo
- Höhen: Terrain Tiles auf AWS (Mapzen, unter anderem SRTM und Daten der Länder)
- Betriebsstatus und Webcams: Live-Karten des Skicircus, des Kitzsteinhorns und der Silvretta Arena. Webcams der Schmittenhöhe: schmitten.at (live-panorama.com und Feratel)
- Busfahrpläne Winter 2026/27: Salzburg Verkehr, schmitten.at und kitzsteinhorn.at, gelesen am 1.1.2027. Betriebszeiten der Schmittenhöhe: schmitten.at. Live-Daten gibt es für die Schmittenhöhe nicht. Skibus Samnaun und Betriebszeiten Ischgl: ischgl.com und samnaun.ch, gelesen am 2.1.2027
- Skibus Glemmtal: Aushang der Postbus AG, gültig 19.12.2026 bis 29.3.2027. Züge: Fahrplanbilder 201 und 400 der ÖBB, gültig ab 13.12.2026. Bus 260: Paznauntaler Verkehrsunternehmen, 26.11.2026 bis 2.5.2027. Alle gelesen am 2.1.2027
- Straßen: Routendienst [routing.openstreetmap.de](https://routing.openstreetmap.de/) von FOSSGIS mit OSRM, höchstens eine Anfrage pro Sekunde, Ergebnisse werden 30 Tage gespeichert
- Wetter: Open-Meteo (CC BY 4.0)
- Lawinenlage: Lawinenwarndienste Salzburg und Tirol. Für Samnaun gilt das Bulletin des SLF
- Kartendarstellung: MapLibre GL JS (BSD-3-Clause)

Privates Hobbyprojekt, kein Angebot des Skigebiets. Schilder, Sperren und Anweisungen vor Ort gehen immer vor. Status und Zeiten können falsch oder veraltet sein.
