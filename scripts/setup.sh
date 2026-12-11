#!/usr/bin/env bash
# Installiert alle Abhängigkeiten. Optional: ./scripts/setup.sh --chatterbox
set -euo pipefail
cd "$(dirname "$0")/.."

command -v node >/dev/null || { echo "Node.js >= 20 wird benötigt"; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg wird benötigt"; exit 1; }
command -v uv >/dev/null || { echo "uv wird benötigt (https://docs.astral.sh/uv/)"; exit 1; }

npm install

# edge-tts (Standard-Stimmen)
uv venv .venv -q
uv pip install -q --python .venv/bin/python -r requirements-tts.txt

if [[ "${1:-}" == "--chatterbox" ]]; then
  # Chatterbox Multilingual (lokal, CPU, ~3 GB Modell-Download beim ersten Lauf)
  uv venv .venv-cb --python 3.11 -q
  uv pip install -q --python .venv-cb/bin/python --index-strategy unsafe-best-match \
    --extra-index-url https://download.pytorch.org/whl/cpu -r requirements-chatterbox.txt
fi

command -v espeak-ng >/dev/null || echo "Hinweis: espeak-ng nicht gefunden (nur Offline-Notlösung, optional)."
echo "Fertig. Test: npm test && npm run preview -- examples/der-verlorene-kompass.json"
