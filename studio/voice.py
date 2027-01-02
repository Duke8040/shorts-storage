"""voice.py script.json outdir : Kokoro narration, then a speech-to-text check with word timings.

script.json: {"voice": "am_michael", "speed": 1.05, "lines": ["...", "..."]}
Writes outdir/voice.wav and outdir/meta.json. Models are read from $HTWW_STUDIO/models.
"""
import json
import os
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from faster_whisper import WhisperModel
from kokoro_onnx import Kokoro

studio = Path(os.environ.get("HTWW_STUDIO", Path.home() / "htww-studio"))
script = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

kokoro = Kokoro(str(studio / "models/kokoro-v1.0.onnx"), str(studio / "models/voices-v1.0.bin"))
audio, lines, at, rate = [], [], 0.0, 24000
for text in script["lines"]:
    samples, rate = kokoro.create(text, voice=script.get("voice", "am_michael"),
                                  speed=script.get("speed", 1.05), lang="en-us")
    dur = len(samples) / rate
    lines.append({"text": text, "start": round(at, 3), "dur": round(dur, 3)})
    gap = np.zeros(int(rate * 0.18), dtype=samples.dtype)
    audio += [samples, gap]
    at += dur + len(gap) / rate
wav = out / "voice.wav"
track = np.concatenate(audio)
sf.write(wav, track, rate)
# Handed over as 16 kHz samples: faster-whisper's own file reader breaks with newer PyAV.
heard = np.interp(np.arange(0, len(track), rate / 16000), np.arange(len(track)), track).astype(np.float32)

asr = WhisperModel("small.en", device="cpu", compute_type="int8", download_root=str(studio / "models/whisper"))
words = [{"w": w.word.strip(), "s": round(w.start, 2), "e": round(w.end, 2)}
         for seg in asr.transcribe(heard, word_timestamps=True)[0] for w in seg.words]
(out / "meta.json").write_text(json.dumps({"duration": round(at + 0.6, 3), "lines": lines, "words": words}, indent=1),
                               encoding="utf-8")
print(f"{at:.1f}s of narration. Heard: " + " ".join(w["w"] for w in words))
