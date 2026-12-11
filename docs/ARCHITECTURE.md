# Architektur

```
src/
  compile.js        Skript → Zeitleiste (Validierung, Positionen, Dauer, Auto-Kamera, Untertitel)
  tts.js            Stimmen: edge-tts / Chatterbox / espeak-ng, Cache, Lautstärke-Hüllkurve für Lippen
  chatterbox_worker.py  Python-Worker, lädt Chatterbox Multilingual einmal und arbeitet Jobs ab
  audio.js          Tonspur: Stimmen + prozedurale Musik + Ambience + Schritte, Ducking, WAV
  renderer.js       Lokaler Webserver + puppeteer-core (headless Chrome), Bild für Bild
  pipeline.js       Gesamtablauf, Texture-Packs, Vorschau, MP4 via ffmpeg
  cli.js            Kommandozeile (check / preview / render)
  mcp-server.js     MCP-Server (stdio)
  guide.js          Formatreferenz (für MCP und docs/SCRIPT_FORMAT.md)
web/
  index.html        Seite, die im headless Chrome läuft
  engine/
    main.js         Szenenaufbau, Licht/Himmel/Wetter, Figurenzustand zur Zeit t, Kamera, MC.frame(t)
    world.js        Voxelspeicher, Geländegenerierung pro Set, Mesher mit Ambient Occlusion, Bau-Zeitraffer
    structures.js   Bauwerke (Haus, Turm, Brunnen, Feld, Lagerfeuer …)
    characters.js   Blockfiguren und Tiere, Pixeltexturen, Gesichtsausdrücke, Gegenstände, Posen
    textures.js     Prozedurale 16×16-Texturen, Blockdefinitionen, optionale Resourcepack-Texturen
    overlay.js      Untertitel, Titel-/Kapitel-/Endkarte, Überblendungen
    rng.js          Deterministische Zufallszahlen und Rauschen
```

## Ablauf eines Renders

1. **Stimmen zuerst.** Alle Sätze werden synthetisiert (mit Cache in `cache/tts`). Ihre echte Länge bestimmt das Timing,
   ihre Lautstärke-Hüllkurve (RMS pro Videobild) steuert später den Mund.
2. **Compiler.** Jede Szene ist eine Folge von *Beats*. Ein Beat dauert so lange wie sein Satz plus Pause oder seine
   längste Aktion. Positionen werden mitgeführt (z. B. „geh zu Figur X“ → Zielpunkt vor X), Kameras ohne Angabe
   wählt eine einfache Regie (Gegenschuss, Folgen, Orbit beim Bauen …).
3. **Tonspur.** Musik wird je Stimmungsblock prozedural erzeugt (Pad, Bass, Klavier, Hall) und beim Sprechen
   abgesenkt. Dazu Ambience je Set/Wetter/Tageszeit und Schritte, die aus den Laufwegen berechnet werden.
4. **Bilder.** Die Engine ist rein zeitbasiert: `MC.frame(t)` berechnet den kompletten Zustand zur Zeit *t*
   (keine Simulation, kein Zufall), rendert mit Three.js und legt Untertitel darüber. Die JPEGs gehen direkt in
   ffmpeg (`libx264`, `yuv420p`, AAC).

## Kamera ohne Wackler

Für jede Einstellung wird einmal geprüft, ob Motiv und alle Figuren (Kopf und Füße) aus der Kameraposition
frei sichtbar sind. Wenn nicht, wird die Kamera um das Motiv gedreht, angehoben oder näher herangeholt, und zwar
für die ganze Einstellung gleich, damit nichts springt. Als letzte Sicherung zieht `avoidWalls` die Kamera vor eine Wand.

## Determinismus

Gleiches Skript + gleiche Stimmen = gleiches Video. Alle Zufallswerte kommen aus Seeds (`scene.seed`).
