#!/bin/bash
# The frames (what the question, the choices and the scores stand in) to assets/img/games/frames/<frame>/ :  bash tools/games-art/frames.sh [frame …]
# PIECES="tile-0,panel" draws those alone.
cd "$(dirname "$0")/../.."
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"; O="$(cygpath -m "$PWD")/tools/.cache/frames"; mkdir -p "$O"; [ -f "$O/signs.json" ] || node tools/games-art/signs.mjs "$O/signs.json"
"$B" -b -P tools/games-art/frames.py -- "$O" "$O/signs.json" 100 ${PIECES:-all} ${@:-glass neon gem balloon papyrus ribbon wood stone stained mosaic ice metal race leaf pearl bricks bulbs marble chalk leather pixel} 2>&1 | grep --line-buffered -E "^done|FAIL" | while read -r ok k rest; do
  [ "$ok" = done ] || { echo "$ok $k $rest"; continue; }
  D="assets/img/games/frames/$k"; mkdir -p "$D"; for f in panel row dial tile-0 tile-1 tile-2 tile-3 sign-0 sign-1 sign-2 sign-3; do ffmpeg -nostdin -y -loglevel error -i "$O/$k-$f.png" -quality 84 "$D/$f.webp"; done; echo "done $k"
done
