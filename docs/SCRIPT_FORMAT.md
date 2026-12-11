<!-- automatisch erzeugt mit: node scripts/gen-docs.js -->

# mcvideo – Skriptformat

Du schreibst eine Geschichte als JSON-Skript. Die Engine baut daraus eine Blockwelt, bewegt die Figuren,
wählt Kameraeinstellungen, erzeugt Stimmen (edge-tts), Untertitel, ruhige Musik und Geräusche und rendert ein MP4.

## Stil (wichtig)
Ziel sind ruhige, erzählerische Kurzfilme: eine echte kleine Geschichte mit Anfang, Konflikt und Auflösung.
- Kein "Brainrot": keine Meme-Sprüche, keine Schock-Hooks ("DU WIRST NICHT GLAUBEN…"), keine Zufallswitze ohne Zusammenhang,
  kein Dauer-Geschrei, keine sinnlosen Szenenwechsel, kein Emoji-Spam.
- Natürliche Dialoge in ganzen Sätzen; Figuren haben Motive und reagieren aufeinander.
- Tempo: lieber 3–6 Szenen mit 4–10 Beats als 30 hektische Schnitte. Ruhige Pausen (wait) sind erlaubt.
- Typische Länge: 45–120 s (Hochformat für Shorts/Reels/TikTok, Querformat für YouTube).

## Aufbau

```jsonc
{
  "title": "Titel (wird als Titelkarte gezeigt)",  "subtitle": "optional",
  "format": "vertical" | "horizontal" | "square"   (Standard vertical = 1080x1920),
  "language": "de" | "en",
  "tts": "edge" | "chatterbox" | "espeak"  (Standard edge; chatterbox = lokal, mit Emotionen, langsamer),
  "music": "calm" | "warm" | "mysterious" | "adventurous" | "sad" | "night" | "none"   oder {"mood": "...", "volume": 0.6},
  "subtitles": true, "speaker_names": true, "title_card": true, "end_card": "Ende" (optional),
  "narrator": {"voice": "de-DE-FlorianMultilingualNeural", "rate": "-5%"} (optional),
  "texture_pack": "~/.minecraft/versions/1.21.4/1.21.4.jar" (optional: eigene Minecraft-Texturen, siehe unten),
  "cast": { "<id>": Figur, ... },
  "scenes": [ Szene, ... ]
}

```

## Figur (cast)
{ "name": "Mia", "preset": "<preset>", "gender": "f"|"m", "voice": "<edge-tts Stimme>", "rate": "-10%", "pitch": "+15Hz",
  "look": { "skin": "#e0ac86", "hair": "#b5652b", "hair_style": "short|long|bob|bald|cap", "cap": "#c8a040",
            "shirt": "#5c9e3f", "shirt2": "#ffffff", "shirt_style": "plain|stripes|jacket|overall", "long_sleeves": true,
            "pants": "#6b4a2b", "shoes": "#3b2a1a", "eyes": "#2e8b57", "accessory": "none|glasses|beard|helmet|crown", "small": true, "scale": 1.3 (Größe) } }
- Presets (Menschen): forscher, baumeisterin, oma, opa, kind, ritterin, haendler, koenig, bauer, forscherin, zauberer  ("kind" ist kleiner)
- Tiere: {"type": "pig" | "sheep" | "cow" | "chicken" | "dog" | "cat", "look": {"color": "#..."}} – Tiere sprechen nicht (außer mit "voice").
- Kinderstimme: Frauen-/Männerstimme mit "pitch": "+20Hz" und "rate": "+5%".
- Stimmen de: de-DE-ConradNeural, de-DE-KillianNeural, de-AT-JonasNeural, de-CH-JanNeural, de-DE-KatjaNeural, de-DE-AmalaNeural, de-DE-SeraphinaMultilingualNeural, de-AT-IngridNeural, de-CH-LeniNeural | en: en-US-AndrewNeural, en-US-GuyNeural, en-GB-RyanNeural, en-US-ChristopherNeural, en-US-EmmaNeural, en-US-JennyNeural, en-GB-SoniaNeural, en-US-AriaNeural
  (ohne Angabe werden passende Stimmen nach gender verteilt; jede Figur behält ihre Stimme)

## Szene
{ "set": "plains" | "forest" | "village" | "beach" | "lake" | "mountains" | "snow" | "desert" | "flat" | "cave" | "interior",
  "time": "day" | "morning" | "sunset" | "evening" | "night" | "noon",  "weather": "clear" | "rain" | "snow",
  "seed": 12 (andere Landschaft),  "vegetation": "none|sparse|normal|dense",  "chapter": "Kapitel-/Ortstext oben (optional)",
  "music": "mood nur für diese Szene", "transition": "fade" | "cut", "auto_village": false (village ohne Auto-Häuser),
  "build": [ Bauwerk, ... ],
  "actors": { "<id>": { "at": [x, z], "facing": Grad | "<id>" | [x, z], "pose": "stand|sit|lie", "emotion": "...", "item": "...", "hidden": true } },
  "beats": [ Beat, ... ] }
- Koordinaten: [x, z] in Blöcken relativ zur Bühnenmitte (0,0). Bühne ±8 Blöcke ist flach. 1 Block ≈ 1 m.
  Figuren im Gespräch 2–3 Blöcke auseinander stellen. facing 0 = Richtung +z.
- Nicht angegebenes facing: Figuren schauen sich automatisch an.
- set "interior": Holzraum ca. x -6..6, z -4..4, Tür bei [-7, 0]. "cave": Höhle ca. x -12..12, z -9..9 mit Fackeln, Erzen, Lava bei [9, 5].
  "village": Wege entlang x=0 und z=0; Auto-Häuser bei [-11,-9], [10,-10], [-12,10], Brunnen [0,-6], Feld [11,9] – Figuren nicht hineinstellen.

## Bauwerk (build)
{ "structure": "<name>", "at": [x, z], "rot": 0-3, "style": "oak|stone|brick|birch", "id": "haus1", "hidden": true }
{ "block": "<block>", "pos": [x, y, z] }   { "fill": [x1, y1, z1, x2, y2, z2], "block": "<block>", "hollow": true }
- y relativ zum Bühnenboden (0 = Boden, auf dem die Figuren stehen).
- "hidden": true + Aktion {"who": "<id>", "do": "build", "target": "haus1", "duration": 6} = Bauwerk wächst Block für Block (Zeitraffer).
- Strukturen: house (Kleines Haus mit Satteldach, Tür (Richtung +z bei rot 0), Fenstern. style: oak|stone|brick|birch); tower (Steinturm mit Zinnen, ca. 12 Blöcke hoch); well (Dorfbrunnen mit Wasser und Dach); farm (Weizenfeld mit Wasserrinne und Zaun aus Holzstämmen); campfire (Lagerfeuer mit Sitzstämmen (leuchtet nachts)); lamp (Laternenpfahl); tree (Einzelner Baum. kind: oak|birch|spruce); big_tree (Großer alter Baum); tent (Zelt aus Wolle. color: red|blue|yellow|green|white); bridge (Holzbrücke entlang x. length (Standard 9)); portal_frame (Dunkler Steinrahmen (Tor), innen leer); statue (Kleine Goldstatue auf Sockel); ruins (Bemooste Ruinenmauern); pond (Kleiner Teich); table (Werkbank/Tisch-Block); chest_pile (Ein paar Kisten/Heuballen als Deko); pillar (Säule, height (Standard 4), block); wall (Mauer entlang x, length/height/block)
- Blöcke: grass, dirt, snowy_grass, snow, stone, cobblestone, mossy_cobblestone, sand, gravel, path, oak_log, birch_log, spruce_log, oak_planks, spruce_planks, birch_planks, oak_leaves, birch_leaves, spruce_leaves, glass, bricks, stone_bricks, water, lava, glowstone, lantern, white_wool, red_wool, blue_wool, yellow_wool, green_wool, black_wool, orange_wool, purple_wool, pink_wool, bookshelf, workbench, cactus, coal_ore, iron_ore, gold_ore, diamond_ore, emerald_ore, iron_block, gold_block, diamond_block, hay, pumpkin, obsidian, ice, farmland, tall_grass, red_flower, yellow_flower, blue_flower, white_flower, wheat, fire, torch

## Beat (ein Moment der Geschichte, läuft nacheinander ab)
{ "say": "<id>", "text": "Gesprochener Satz.", "emotion": "...", "to": "<id> (wen sie anschaut)" }
{ "narrate": "Erzählertext." }
{ "actions": [Aktion, ...], "wait": 2 }      (Aktionen in einem Beat laufen gleichzeitig)
Optional in jedem Beat: "camera", "actions", "wait" (Mindestdauer), "duration", "pause" (Pause nach dem Satz, Standard 0.45 s).
Die Dauer eines Beats ergibt sich automatisch aus Sprachlänge und Aktionen.

## Aktionen
{ "who": "<id>", "do": "<aktion>", ... , "delay": 0.5 (Start relativ zum Beat), "duration": 2, "wait": false (Beat wartet nicht) }
- Bewegung: walk/run {"to": [x, z] | "<id>", "distance": 1.5, "face": "<id>"|Grad, "speed": 2.3}, turn {"to": "<id>"|[x,z]|Grad},
  teleport {"at": [x,z]}, appear {"at": [x,z]}, disappear, sit, stand, lie, sleep
- Ausdruck: emote {"emotion": "neutral|happy|sad|surprised|angry|worried|thinking|sleepy"}, look_at {"target": "<id>"|[x,z]|null}
- Gegenstand: hold {"item": "sword|pickaxe|axe|shovel|torch|apple|bread|book|flower|diamond|map|fishing_rod|bucket|cake" | null}
- Gesten: wave, point, nod, shake, jump, celebrate, swing, mine, chop, think, shrug, bow, clap, eat, dance, look_around, look_down, look_up, hug, cry, give, offer, place  ("repeat": 2 möglich)
- Bauen: build {"target": "<id des hidden Bauwerks>", "duration": 6} (who = Figur, die baut; kombiniere mit place/swing)
Sprechende Figuren bewegen Mund und Kopf automatisch; Zuhörende schauen automatisch zur sprechenden Figur.

## Kamera (optional – ohne Angabe wählt die Regie automatisch passende Einstellungen)
"camera": "<shot>" oder {"shot": "<shot>", "on": "<id>" | ["<id>", "<id>"], "from": "<id>", "side": "left|right",
                         "dist": 4, "height": 2, "angle": Grad, "degrees": 60, "orbit": 12, "fov": 50, "front": true}
- Shots: establishing, aerial, wide, two_shot, medium, closeup, over_shoulder, follow, tracking, front_tracking, pov, low_angle, orbit, crane, dolly_in, custom
  establishing/aerial: Überblick · wide: Totale · two_shot: zwei Figuren · medium: halbnah · closeup: Gesicht ·
  over_shoulder: über die Schulter von "from" auf "on" · follow/tracking/front_tracking: begleitet laufende Figur ·
  pov: Blick aus den Augen · low_angle: heldenhaft von unten · orbit: Kreisfahrt (auch {"at": [x,z]}) ·
  crane: steigt nach oben (gut als Schluss) · dolly_in: fährt langsam heran ·
  custom: {"from": [x,y,z], "to": [x,y,z], "look": [x,y,z] | "<id>"}
- "camera": "same" setzt die vorige Einstellung fort (kein Schnitt).
- Die Kamera weicht Wänden/Bäumen automatisch aus.

## Eigene Minecraft-Texturen
Standardmäßig nutzt die Engine eigene, prozedural erzeugte Pixeltexturen im Blockstil. Mit "texture_pack" können die echten
Texturen aus deiner eigenen Minecraft-Installation (Client-.jar) oder einem Resourcepack (.zip/Ordner) geladen werden –
nur lokal, für den privaten Gebrauch. Beim Veröffentlichen gelten die Minecraft-Nutzungsrichtlinien von Mojang.

## Arbeitsweise
1. Skript schreiben → validate_script (schnell, findet Fehler).
2. preview → Kontaktbogen (ein Bild je Kameraeinstellung) ansehen, Positionen/Kamera korrigieren.
3. render_video (quality "draft" für schnellen Test, "hd" fürs Endergebnis) → render_status abfragen.

## Mini-Beispiel
{ "title": "Der erste Schnee", "format": "vertical", "music": "calm",
  "cast": { "lena": {"preset": "forscherin", "gender": "f"}, "ben": {"preset": "kind", "gender": "m", "pitch": "+20Hz"} },
  "scenes": [ { "set": "snow", "time": "morning", "weather": "snow",
    "actors": { "lena": {"at": [-1.2, 0]}, "ben": {"at": [1.2, 0.5]} },
    "beats": [
      { "narrate": "Über Nacht war das ganze Tal weiß geworden." },
      { "say": "ben", "text": "Lena! Schau mal, alles ist voller Schnee!", "emotion": "happy", "actions": [{"who": "ben", "do": "jump"}] },
      { "say": "lena", "text": "Dann lass uns ein Iglu bauen, bevor die Sonne höher steht.", "emotion": "happy" },
      { "actions": [{"who": "lena", "do": "walk", "to": [4, -2]}, {"who": "ben", "do": "run", "to": [5, -1], "delay": 0.3}] }
    ] } ] }
