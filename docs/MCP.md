# MCP-Server

Start: `node src/mcp-server.js` (stdio). In Claude Code:

```bash
claude mcp add mcvideo -s user -- node /pfad/zu/mcvideo/src/mcp-server.js
```

Andere MCP-Clients (z. B. Claude Desktop) – `claude_desktop_config.json`:

```json
{ "mcpServers": { "mcvideo": { "command": "node", "args": ["/pfad/zu/mcvideo/src/mcp-server.js"] } } }
```

## Tools

| Tool | Zweck |
|---|---|
| `get_guide` | Vollständige Formatreferenz + Stilregeln. Sollte vor dem ersten Skript gelesen werden. |
| `validate_script` | Prüft ein Skript (`script` als Objekt oder `script_path`), liefert geschätzte Länge und Kameraplan. |
| `preview` | Rendert Standbilder ohne Stimmen: Kontaktbogen (1 Bild pro Einstellung), optional `scene` oder `at: [Sekunden]`. Gibt ein Bild zurück. |
| `render_video` | Startet einen Renderjob (`quality`: `draft`/`hd`, `tts`: `edge`/`chatterbox`/`espeak`, `name`). Gibt `job_id` zurück; mit `wait_seconds` wartet der Aufruf. |
| `render_status` | Fortschritt (Phase, %, Restzeit) und Ergebnis (Pfad zum MP4, Stimmen, Warnungen). |
| `list_videos` | Fertige Videos im Ausgabeordner. |

Renderjobs laufen nacheinander im Serverprozess. Der Browser bleibt zwischen Aufrufen offen, deshalb sind Vorschauen schnell.

## Empfohlener Ablauf für Agenten

1. `get_guide` lesen.
2. Skript schreiben → `validate_script`.
3. `preview` ansehen: Stehen Figuren sinnvoll? Ist das Wichtige im Bild? Korrigieren.
4. `render_video` mit `quality: "draft"` → kurz prüfen → `hd`.

## Umgebungsvariablen

| Variable | Bedeutung |
|---|---|
| `MCVIDEO_OUTPUT` | Ausgabeordner (Standard `output/`) |
| `MCVIDEO_CHROME` | Pfad zu Chrome/Chromium |
| `MCVIDEO_TTS` | Standard-Stimm-Engine (`edge`, `chatterbox`, `espeak`) |
| `MCVIDEO_EDGE_TTS` | Pfad zum `edge-tts`-Programm |
| `MCVIDEO_CHATTERBOX_PY` | Python mit installiertem `chatterbox-tts` |
