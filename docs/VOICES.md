# Stimmen

## Zuordnung

Jede sprechende Figur bekommt eine feste Stimme. Das passiert entweder explizit über `"voice"` oder automatisch nach
`"gender"` aus einem Pool. Sind alle Stimmen eines Pools vergeben, wird eine Stimme mit deutlich anderer Tonhöhe
wiederverwendet. Kinder klingen gut mit `"pitch": "+18Hz", "rate": "+5%"`.

Deutsche Stimmen (edge): `de-DE-ConradNeural`, `de-DE-KillianNeural`, `de-AT-JonasNeural`, `de-CH-JanNeural`,
`de-DE-KatjaNeural`, `de-DE-AmalaNeural`, `de-DE-SeraphinaMultilingualNeural`, `de-AT-IngridNeural`, `de-CH-LeniNeural`,
Erzähler: `de-DE-FlorianMultilingualNeural`. Mehrsprachige Stimmen wie `en-US-AndrewMultilingualNeural` sprechen
auch Deutsch, mit leichtem Akzent. Das ist praktisch für Figuren, die fremd klingen sollen.

Alle Stimmen: `.venv/bin/edge-tts --list-voices`

## Engines

### edge-tts (Standard)
Nutzt die Neural-Stimmen des Microsoft-Edge-Vorlesedienstes. Natürlich, schnell, braucht Internet, aber keinen
API-Key. Es handelt sich um einen inoffiziellen Zugang; für kommerzielle Nutzung die Bedingungen von Microsoft beachten.

### Chatterbox Multilingual (lokal)
[Resemble AI Chatterbox](https://github.com/resemble-ai/chatterbox), MIT-Lizenz, unterstützt Deutsch. mcvideo erzeugt
pro Figur einen kurzen Referenzclip mit ihrer edge-Stimme und lässt Chatterbox diese Stimme klonen. Die `emotion` eines
Beats steuert die Ausdrucksstärke (`exaggeration`): ruhig bei `thinking`/`sleepy`, lebhaft bei `surprised`/`angry`.
Auf einer 6-Kern-CPU braucht das etwa 10 s Rechenzeit pro Sekunde Sprache; Ergebnisse werden gecacht.
Chatterbox versieht seine Audioausgabe mit einem unhörbaren Wasserzeichen (Perth).

Installation: `./scripts/setup.sh --chatterbox`

### espeak-ng
Offline-Notlösung (robotisch). Wird automatisch genutzt, wenn edge-tts nicht erreichbar ist.

## Andere Modelle

Weitere Kandidaten (recherchiert, nicht eingebaut, Stand Ende 2026): Kokoro-82M (schnell, CPU, aber wenige deutsche Stimmen), Piper/Thorsten
(leicht, eine Stimme), F5-TTS-German und Qwen3-TTS (Voice-Cloning, auf CPU sehr langsam). Für deutschsprachige
Geschichten mit mehreren unterscheidbaren Figuren liefert edge-tts das beste Verhältnis aus Qualität und Tempo,
Chatterbox die lebendigste Betonung. Neue Engines lassen sich in `src/tts.js` (`synthesizeAll`) ergänzen.
