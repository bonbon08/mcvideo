"""Chatterbox-Multilingual-Worker: liest Jobs als JSON von stdin, lädt das Modell einmal, schreibt WAVs.

Eingabe: [{"text": "...", "lang": "de", "ref": "vorlage.wav", "exaggeration": 0.5, "cfg": 0.5, "out": "ziel.wav"}, ...]
Ausgabe: eine Zeile pro fertigem Job auf stdout ("done <out>").
"""
import json
import sys
import warnings

warnings.filterwarnings("ignore")

import torch  # noqa: E402
import torchaudio  # noqa: E402
from chatterbox.mtl_tts import ChatterboxMultilingualTTS  # noqa: E402


def main():
    jobs = json.load(sys.stdin)
    torch.set_num_threads(max(1, torch.get_num_threads()))
    model = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
    for job in jobs:
        torch.manual_seed(job.get("seed", 1))
        wav = model.generate(
            job["text"],
            language_id=job.get("lang", "de"),
            audio_prompt_path=job["ref"],
            exaggeration=job.get("exaggeration", 0.5),
            cfg_weight=job.get("cfg", 0.5),
        )
        torchaudio.save(job["out"], wav, model.sr)
        print("done " + job["out"], flush=True)


if __name__ == "__main__":
    main()
