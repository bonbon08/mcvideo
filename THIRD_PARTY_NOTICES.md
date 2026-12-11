# Third-party notices

mcvideo itself is MIT licensed (see `LICENSE`). It depends on the following components, which are **not** bundled in
this repository but installed by `npm install` / `scripts/setup.sh` or provided by the system:

| Component | License | Use |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) | MIT | 3D rendering |
| [puppeteer-core](https://github.com/puppeteer/puppeteer) | Apache-2.0 | Controls headless Chrome |
| [@modelcontextprotocol/sdk](https://github.com/modelcontextprotocol/typescript-sdk) | MIT | MCP server |
| [zod](https://github.com/colinhacks/zod) | MIT | Tool input schemas |
| [edge-tts](https://github.com/rany2/edge-tts) | LGPL-3.0 | Text-to-speech client (separate Python venv, invoked as a process) |
| [Chatterbox](https://github.com/resemble-ai/chatterbox) | MIT | Optional local TTS (separate Python venv, invoked as a process) |
| [PyTorch](https://pytorch.org) | BSD-3-Clause | Used by Chatterbox |
| [eSpeak NG](https://github.com/espeak-ng/espeak-ng) | GPL-3.0 | Optional offline fallback, system binary invoked as a process |
| [FFmpeg](https://ffmpeg.org) | LGPL/GPL | System binary invoked as a process |
| Google Chrome / Chromium | proprietary / BSD | System browser, headless |

## Content and trademarks

- All block textures, character skins, items, music and sound effects are generated procedurally by this project's code.
  No Minecraft assets are included. The optional `texture_pack` feature only reads files from the user's own local installation.
- Minecraft is a trademark of Mojang Synergies AB. This project is not affiliated with or endorsed by Mojang or Microsoft.
- Voices generated with edge-tts are subject to Microsoft's terms of service. Chatterbox output carries a Perth watermark.
- `examples/harry-potter-1-zusammenfassung.json` is a short, non-commercial fan summary written in original words.
  Harry Potter characters, names and related indicia are trademarks of and © Warner Bros. Entertainment Inc.;
  Harry Potter Publishing Rights © J. K. Rowling. Not affiliated with or endorsed by the rights holders.
