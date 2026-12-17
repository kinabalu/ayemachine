#!/usr/bin/env bash
# Downloads both songs, isolates the vocals and runs the three checks.
# Needs yt-dlp, ffmpeg and uv. Audio goes in work/, which git ignores.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
work="$here/work"
mkdir -p "$work" && cd "$work"

[ -f metro.wav ] || yt-dlp --no-playlist -x --audio-format wav -o 'metro.%(ext)s' 'https://youtu.be/4ODmccgeQA4' >&2
[ -f gunna.wav ] || yt-dlp --no-playlist -x --audio-format wav -o 'gunna.%(ext)s' 'https://youtu.be/oTNZgtdVSrQ' >&2

[ -d stems/htdemucs/gunna ] || uv run --no-project --python 3.11 \
  --with 'demucs==4.0.1' --with 'torch==2.5.1' --with 'torchaudio==2.5.1' --with soundfile --with 'numpy<2' \
  python -m demucs --two-stems vocals -n htdemucs -o stems metro.wav gunna.wav >&2

s=stems/htdemucs
py() { uv run --no-project --python 3.11 --with librosa --with matplotlib python -W ignore "$@"; }
py "$here/1-find.py" $s/gunna/vocals.wav $s/metro/vocals.wav $s/metro/no_vocals.wav metro.wav
py "$here/2-compare.py" $s/gunna/vocals.wav $s/metro/vocals.wav gunna.wav metro.wav spectrogram.png
py "$here/3-pitch-matched-control.py" $s/gunna/vocals.wav $s/metro/vocals.wav $s/metro/no_vocals.wav metro.wav
