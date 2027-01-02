#!/usr/bin/env bash
# Runs the channel's own video code on this PC. Nothing here posts anything.
#   channel.sh port              adapt the export (after setup.sh, and after every new export)
#   channel.sh voice  <name>     narration and word timings from work/b2/<name>/script.json
#   channel.sh stills <name> [n] n evenly spaced frames as sheets g_*.jpg (default 30)
#   channel.sh render <name>     work/out/<name>.mp4, a contact sheet, loudness and a speech check
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
S=${HTWW_STUDIO:-$HOME/htww-studio}
command -v cygpath >/dev/null && { S=$(cygpath -m "$S"); here=$(cygpath -m "$here"); }
export HTWW_STUDIO=$S PYTHONUTF8=1 PYTHONDONTWRITEBYTECODE=1 HF_HUB_DISABLE_XET=1 HF_HUB_DISABLE_SYMLINKS_WARNING=1
W=$S/work PY=$S/venv/Scripts/python.exe
export PATH="$(command -v cygpath >/dev/null && cygpath -u "$W/bin" || echo "$W/bin"):$PATH"

case ${1:-} in
  port)
    "$PY" "$here/port.py"
    cd "$W/src"
    [ -f package.json ] || npm init -y >/dev/null
    npm i --silent playwright-core@1.66 esbuild@0.28 @fontsource/{lilita-one,nunito,jetbrains-mono,archivo-black,patrick-hand,press-start-2p,anton}@6 ;;
  voice)
    cd "$W/src"; "$PY" tts3.py "$W/b2/$2/script.json" "$W/b2/$2" >/dev/null
    "$PY" align.py "$W/b2/$2" ;;  # prints only where the voice differs from the script
  stills)
    cd "$W/src"; bash gp.sh "$2" "${3:-30}" ;;
  render)
    cd "$W/src"; out=$W/out/$2.mp4
    npx esbuild "$2.js" --bundle --format=iife --outfile="$2.b.js" --log-level=error
    bash fin.sh "$2" "$W/out/$2.raw.mp4"
    ffmpeg -y -loglevel error -i "$W/out/$2.raw.mp4" -vf scale=in_range=pc:out_range=tv,format=yuv420p -c:v libx264 -preset medium -crf 21 -c:a copy -movflags +faststart "$out"
    rm "$W/out/$2.raw.mp4"
    len=$("$PY" -c "import json;print(json.load(open(r'$W/b2/$2/info.json'))['D'])" | tr -d '\r')
    ffmpeg -y -loglevel error -i "$out" -vf "fps=12/$len,scale=270:-1,tile=6x2" -frames:v 1 "$W/out/$2.sheet.jpg"
    ffmpeg -y -loglevel error -i "$out" -frames:v 1 "$W/out/$2.first.jpg"
    ffmpeg -hide_banner -i "$out" -af loudnorm=print_format=summary -f null - 2>&1 | grep -E "Duration|Video:|Input Integrated|Input True Peak"
    "$PY" asr.py "$out" "$W/out/$2.asr.json"
    ls -l "$out" ;;
  *) sed -n '2,7p' "$0"; exit 1 ;;
esac
