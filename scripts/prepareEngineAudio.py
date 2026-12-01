"""Rebuild the CC0 engine texture with Python's standard library.

Source/provenance: assets/audio-source/README.md. No network or third-party DSP.
Removes DC, smooths the wrap over 25 ms and normalizes to -6 dBFS peak.
"""
from pathlib import Path
import array
import hashlib
import json
import math
import sys
import wave

root = Path(__file__).resolve().parents[1]
source = root / 'assets/audio-source/engine-loop-domasx2.wav'
target = root / 'public/audio/engine-texture.wav'
with wave.open(str(source), 'rb') as wav:
    assert wav.getsampwidth() == 2 and wav.getnchannels() == 1
    rate = wav.getframerate()
    pcm = array.array('h', wav.readframes(wav.getnframes()))
    if sys.byteorder != 'little':
        pcm.byteswap()
samples = [v / 32768 for v in pcm]
mean = sum(samples) / len(samples)
samples = [v - mean for v in samples]
overlap = round(rate * 0.025)
# Blend the old tail into the head; wrap to the next original head sample.
blended = [(1 - i / (overlap - 1)) * samples[-overlap + i] +
           i / (overlap - 1) * samples[i] for i in range(overlap)]
samples = blended + samples[overlap:-overlap]
gain = 10 ** (-6 / 20) / max(abs(v) for v in samples)
encoded = array.array('h', (round(v * gain * 32767) for v in samples))
if sys.byteorder != 'little':
    encoded.byteswap()
target.parent.mkdir(parents=True, exist_ok=True)
with wave.open(str(target), 'wb') as wav:
    wav.setparams((1, 2, rate, 0, 'NONE', 'not compressed'))
    wav.writeframes(encoded.tobytes())
report = {
    'sourceSha256': hashlib.sha256(source.read_bytes()).hexdigest(),
    'outputSha256': hashlib.sha256(target.read_bytes()).hexdigest(),
    'sampleRate': rate,
    'seconds': len(samples) / rate,
    'peak': max(abs(v * gain) for v in samples),
    'rms': math.sqrt(sum((v * gain) ** 2 for v in samples) / len(samples)),
    'wrapJump': abs(samples[0] - samples[-1]) * gain,
    'processing': 'DC removal; 25 ms wrap crossfade; -6 dBFS peak; mono PCM16',
    'referenceRpm': 1200,
    'referenceRpmNote': 'Auditory design reference, not measured engine RPM; generic recording, not AMG.',
}
(target.parent / 'engine-texture.json').write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps(report, indent=2))
