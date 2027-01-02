#!/usr/bin/env bash
# Installs the free local video tools into ~/htww-studio (or $HTWW_STUDIO). Run in Git Bash; safe to run again.
# Needs: Python 3, Node, git, and Microsoft Edge (comes with Windows).
set -euo pipefail
S=${HTWW_STUDIO:-$HOME/htww-studio}
mkdir -p "$S/models" "$S/out" "$S/channel"; cd "$S"
[ -d boot ] || python -m venv boot
boot/Scripts/python -m pip -q install uv
# The voice libraries need Python 3.12; uv downloads it if the PC has only a newer one.
[ -d venv ] || boot/Scripts/uv venv -q -p 3.12 venv
boot/Scripts/uv pip install -q -p venv kokoro-onnx soundfile faster-whisper imageio-ffmpeg scipy
[ -f package.json ] || npm init -y >/dev/null
npm i --silent playwright-core @fontsource/nunito
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  [ -f "models/$f" ] || { curl -fsSL -o "models/$f.part" "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$f"; mv "models/$f.part" "models/$f"; }
done
echo "Ready in $S"
