# mcvideo

**Ruhige Blockwelt-Kurzfilme aus Story-Skripten – mit MCP-Server für Claude.**
*Calm, story-driven block-world short films from JSON scripts – with an MCP server so Claude can write, preview and render them.*

![Vorschau](docs/preview.jpg)

Viele KI-Videos im Blockspiel-Look entstehen mit generativen Videomodellen und sind voller „Brainrot“: Schock-Hooks,
Meme-Sounds, hektische Schnitte. mcvideo geht einen anderen Weg: **Claude schreibt eine Geschichte als Drehbuch,
eine echte 3D-Engine dreht sie.** Das Ergebnis ist reproduzierbar, sieht in jedem Bild gleich aus und bleibt ruhig
und erzählerisch.

> Nicht mit Mojang oder Microsoft verbunden. „Minecraft“ ist eine Marke von Mojang Synergies AB.
> mcvideo nutzt eigene, prozedural erzeugte Pixeltexturen im Blockstil.

## Was es kann

| | |
|---|---|
| **Welt** | 11 Drehorte (Dorf, Wald, See, Strand, Berge, Schnee, Wüste, Flachland, Höhle, Innenraum …), 59 Blocktypen, 18 Bauwerke, Tageszeiten, Regen/Schnee, Wolken, Schatten, Ambient Occlusion, flackerndes Fackellicht |
| **Figuren** | Menschen mit 11 Presets oder frei einstellbarem Aussehen, 6 Tierarten, Laufen/Rennen, 23 Gesten, 8 Gesichtsausdrücke, Lippenbewegung zur echten Stimme, Blinzeln, Gegenstände in der Hand |
| **Regie** | Automatische Kamera (Schuss/Gegenschuss, Über-die-Schulter, Folgen, Totale, Kran …), die Wänden und Bäumen ausweicht; Zuhörende schauen zur sprechenden Figur; Bau-Zeitraffer Block für Block |
| **Ton** | Stimmen via edge-tts oder lokal via Chatterbox (mit Emotionen), ruhige generierte Klaviermusik mit Ducking, Wind/Vögel/Grillen/Regen/Höhle, Schritte |
| **Stil** | Ruhige Untertitel mit Sprechernamen, Titel-, Kapitel- und Endkarten, Überblendungen; Hochformat (Shorts/Reels), Querformat, Quadrat |
| **MCP** | `get_guide`, `validate_script`, `preview` (Kontaktbogen als Bild), `render_video`, `render_status`, `list_videos` |

## Installation

Voraussetzungen: Node.js ≥ 20, ffmpeg, Google Chrome oder Chromium, [uv](https://docs.astral.sh/uv/) (für die Stimmen).
Eine GPU ist nicht nötig, macht das Rendern aber deutlich schneller.

```bash
git clone https://github.com/bonbon08/mcvideo.git
cd mcvideo
./scripts/setup.sh                # Node-Pakete + edge-tts
./scripts/setup.sh --chatterbox   # optional: lokale Chatterbox-Stimmen (~3 GB)
npm test                          # prüft die Beispielskripte
```

Chrome wird automatisch gesucht (`/usr/bin/google-chrome-stable`, `chromium` …), sonst `MCVIDEO_CHROME=/pfad/zu/chrome` setzen.

## Benutzung

### Mit Claude (MCP)

Im Projektordner ist der Server über `.mcp.json` schon eingetragen. Global für Claude Code:

```bash
claude mcp add mcvideo -s user -- node /pfad/zu/mcvideo/src/mcp-server.js
```

Dann einfach fragen, z. B.:
*„Mach ein 60-Sekunden-Video im Hochformat über zwei Geschwister, die im Winter eine verlassene Hütte finden.“*
Claude liest die Anleitung, schreibt das Skript, schaut sich die Vorschau an, korrigiert und rendert.
Details: [docs/MCP.md](docs/MCP.md)

### Kommandozeile

```bash
npm run check   -- examples/der-verlorene-kompass.json            # Skript prüfen
npm run preview -- examples/der-verlorene-kompass.json            # Kontaktbogen: 1 Bild pro Kameraeinstellung
npm run render  -- examples/der-verlorene-kompass.json --draft    # schneller Test (540p, 24 fps)
npm run render  -- examples/der-verlorene-kompass.json            # 1080×1920, 30 fps
npm run render  -- examples/der-verlorene-kompass.json --tts chatterbox
```

Fertige Videos landen in `output/` (zusammen mit dem verwendeten Skript).

## Ein Skript in Kürze

```json
{
  "title": "Der erste Schnee",
  "format": "vertical",
  "music": "calm",
  "cast": {
    "lena": { "preset": "forscherin", "gender": "f" },
    "ben":  { "preset": "kind", "gender": "m", "pitch": "+20Hz" }
  },
  "scenes": [{
    "set": "snow", "time": "morning", "weather": "snow",
    "actors": { "lena": { "at": [-1.2, 0] }, "ben": { "at": [1.2, 0.5] } },
    "beats": [
      { "narrate": "Über Nacht war das ganze Tal weiß geworden." },
      { "say": "ben", "text": "Lena! Schau mal, alles ist voller Schnee!", "emotion": "happy",
        "actions": [{ "who": "ben", "do": "jump" }] },
      { "say": "lena", "text": "Dann lass uns ein Iglu bauen, bevor die Sonne höher steht." },
      { "actions": [{ "who": "lena", "do": "walk", "to": [4, -2] },
                    { "who": "ben", "do": "run", "to": [5, -1], "delay": 0.3 }] }
    ]
  }]
}
```

Vollständige Referenz: [docs/SCRIPT_FORMAT.md](docs/SCRIPT_FORMAT.md) · Beispiele: [examples/](examples/)

| Beispiel | Inhalt |
|---|---|
| `der-verlorene-kompass.json` | Eigene Geschichte, Hochformat: Dorf → Innenraum → Höhle |
| `das-haus-am-see.json` | Querformat: Bau-Zeitraffer, Lagerfeuer bei Sonnenuntergang, Regennacht |
| `harry-potter-1-zusammenfassung.json` | Testvideo: Fan-Zusammenfassung des ersten Bandes in eigenen Worten (7 Szenen, ~3 min) |

## Stimmen

| Engine | Qualität | Geschwindigkeit | Hinweise |
|---|---|---|---|
| `edge` (Standard) | sehr natürlich | schnell | Microsoft-Neural-Stimmen über das Netz, kein API-Key |
| `chatterbox` | ausdrucksstark, Emotionen steuern die Betonung | ~10× langsamer als Echtzeit auf CPU | lokal; klont pro Figur die zugewiesene edge-Stimme |
| `espeak` | robotisch | sofort | Offline-Notlösung |

Mehr dazu: [docs/VOICES.md](docs/VOICES.md)

## Echte Minecraft-Texturen (optional, nur privat)

Mit `"texture_pack": "~/.minecraft/versions/1.21.4/1.21.4.jar"` (oder einem Resourcepack als ZIP/Ordner) lädt die Engine
die Block-Texturen aus **deiner eigenen** Installation. Es werden keine Spieldateien mitgeliefert. Für Veröffentlichungen
gelten die [Nutzungsrichtlinien von Mojang](https://www.minecraft.net/usage-guidelines).

## Wie es funktioniert

```
Story-Skript (JSON) ─► Compiler ─► Zeitleiste ─► Three.js-Engine in headless Chrome ─► Bilder ─┐
         │                ▲                                                                    ├─► ffmpeg ─► MP4
         └─► TTS ─► Dauer + Lippen-Hüllkurve        Musik + Ambience + Schritte ─► Tonspur ──┘
```

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Lizenz

Code: [MIT](LICENSE). Drittanbieter-Komponenten: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
Das Harry-Potter-Beispiel ist eine nichtkommerzielle Fan-Zusammenfassung in eigenen Worten. Harry Potter und alle
zugehörigen Namen sind Marken von Warner Bros. Entertainment Inc. bzw. Eigentum von J. K. Rowling; das Projekt steht in
keiner Verbindung zu ihnen.

---

### English summary

mcvideo turns a JSON story script into a finished block-world short film: a Three.js voxel engine renders
deterministically in headless Chrome, characters walk, gesture and lip-sync to TTS voices (edge-tts or local
Chatterbox), an automatic director picks camera shots, and a procedural soundtrack adds calm piano music and ambience.
An MCP server lets Claude read the format guide, validate scripts, look at preview contact sheets and render videos.
The format reference is in German but the engine supports `"language": "en"` voices too. MIT licensed.
