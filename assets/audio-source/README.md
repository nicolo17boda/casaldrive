# Engine sample provenance

- Author: domasx2.
- Work: “racing car engine sound loops”, published 24 July 2011.
- Page: https://opengameart.org/content/racing-car-engine-sound-loops
- Download: https://opengameart.org/sites/default/files/loop_0.wav
- License: CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/
- Retrieved: 1 December 2026.
- Original stored here as `engine-loop-domasx2.wav`.

The author describes cutting and processing a public-domain car recording from
PDSounds and confirms replacing the earlier sample with a public-domain one in
the page comments. This is a generic car recording, NOT a Mercedes-AMG A45 S.
The six files on that page differ in pitch only; only the original-pitch loop is
needed. No sound from YouTube or a commercial game is included.

Rebuild with `python3 scripts/prepareEngineAudio.py`. The output is a mono PCM16
WAV with DC removal, a 25 ms wrap crossfade and -6 dBFS peak normalization.
`public/audio/engine-texture.json` records checksums and objective levels.
Playback is pitched relative to an estimated 1200 RPM reference and mixed with
four-cylinder combustion/turbo synthesis. This adaptation is not an authentic
recording or acoustic calibration of the M139 engine.
