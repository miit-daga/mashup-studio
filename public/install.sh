#!/bin/sh
# Installs the Mashup Studio helper, which downloads YouTube audio on this computer for
# https://mashup.miitdaga.in. Works on macOS and Linux. Re-run it to update.
set -eu

say() { printf '\n==> %s\n' "$1"; }

if ! command -v ffmpeg >/dev/null 2>&1; then
  say "Installing ffmpeg (converts the downloaded audio)"
  if command -v brew >/dev/null 2>&1; then brew install ffmpeg
  elif command -v apt-get >/dev/null 2>&1; then sudo apt-get install -y ffmpeg
  elif command -v dnf >/dev/null 2>&1; then sudo dnf install -y ffmpeg
  else echo "Please install ffmpeg (https://ffmpeg.org/download.html) and run this again."; exit 1
  fi
fi

if ! command -v deno >/dev/null 2>&1 && ! command -v node >/dev/null 2>&1 && ! command -v bun >/dev/null 2>&1; then
  say "Installing Deno (YouTube needs a JavaScript runtime)"
  curl -fsSL https://deno.land/install.sh | sh -s -- -y
fi

if ! command -v uv >/dev/null 2>&1; then
  say "Installing uv (runs the helper in its own Python)"
  curl -LsSf https://astral.sh/uv/install.sh | sh
  PATH="$HOME/.local/bin:$PATH"
fi

say "Installing the helper"
uv tool install --force --python 3.12 "git+https://github.com/miit-daga/mashup-studio"

say "Done. Start it with:  mashup-helper"
echo "Keep that window open while you use https://mashup.miitdaga.in/studio/"
