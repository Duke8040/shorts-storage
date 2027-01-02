"""Copies the exported channel code into ~/htww-studio/work/src and adapts it to this Windows PC.

Run again after every new export. The export itself is never changed, and files you added to work/src
(new video scenes) are left alone. Only paths and the browser are changed; it stops if the export
no longer looks the way these changes expect, so that they can be checked by hand.
"""
import os
import shutil
import sys
from pathlib import Path

import imageio_ffmpeg

studio = Path(os.environ.get("HTWW_STUDIO", Path.home() / "htww-studio"))
found = sorted((studio / "channel").glob("**/shorts/source"))
if len(found) != 1:
    sys.exit(f"Expected one shorts/source folder under {studio / 'channel'}, found {len(found)}.")
source, work = found[0], studio / "work"
for d in ("src", "b2", "bin", "out"):
    (work / d).mkdir(parents=True, exist_ok=True)
shutil.copy(imageio_ffmpeg.get_ffmpeg_exe(), work / "bin/ffmpeg.exe")

w, s = work.as_posix(), studio.as_posix()
python = f"{s}/venv/Scripts/python.exe"
changes = [  # order matters: longer paths first
    ("/tmp/work/venv/bin/python", python),
    ("/tmp/work/models/k.onnx", f"{s}/models/kokoro-v1.0.onnx"),
    ("/tmp/work/models/v.bin", f"{s}/models/voices-v1.0.bin"),
    ("/tmp/work", w),
    ("executablePath:'/usr/bin/google-chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']",
     "channel:'msedge'"),
    ("python3 -c", f'"{python}" -c'),
    ("ffprobe -v error -show_entries format=duration,size -of csv $2", 'ls -l "$2"'),
]
used = set()
for f in source.iterdir():
    if f.suffix not in (".js", ".mjs", ".py", ".sh"):
        continue
    text = f.read_text(encoding="utf-8").replace("\r\n", "\n")
    for old, new in changes:
        if old in text:
            used.add(old)
            text = text.replace(old, new)
    (work / "src" / f.name).write_text(text, encoding="utf-8", newline="\n")
missed = [old for old, _ in changes if old not in used]
if missed:
    sys.exit("The export has changed; check these by hand: " + "; ".join(missed))
print(f"Adapted {source} into {work / 'src'}")
