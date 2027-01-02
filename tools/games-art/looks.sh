#!/bin/bash
# Every look's pictures, from the models to assets/img/games/<look>/ :  bash tools/games-art/looks.sh [look …]
# (what its words stand in is a frame, chosen on its own: frames.sh)
cd "$(dirname "$0")/../.."
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"; O="$(cygpath -m "$PWD")/tools/.cache/looks"; mkdir -p "$O"
declare -A C=( [family]='#04182f,#1f5f9e,#f0b64c' [church]='#3a0a22,#a3284f,#f0b64c' [desert]='#32170a,#944c1e,#f0b070' [ark]='#2a1408,#8a5226,#f0b64c' [christmas]='#0a2f24,#2a8a5c,#f0b64c' [easter]='#3f2452,#9a68c4,#f0b64c' [nile]='#0a2d4a,#2a8fb0,#e8935a' [sea]='#03293f,#1899a8,#cfe0ea' [space]='#1b1b30,#7c7cb4,#d5dae6' [stadium]='#2a0f5a,#8a3ff0,#ffb52e' [eden]='#0d2f12,#3c7a28,#f0b64c' )
pic() { ffmpeg -y -loglevel error -i "$1" -vf "scale=$3:flags=lanczos" -quality "${4:-82}" "$2"; }
for k in ${@:-family church desert ark christmas easter nile sea space stadium eden}; do
  D="assets/img/games/$k"; mkdir -p "$D"
  "$B" -b -P tools/games-art/looks.py -- $k mark "$O" 74 2>&1 | grep -E "FIRE|Error"; "$B" -b -P tools/games-art/looks.py -- $k far "$O" 94 2>&1 | grep Error; "$B" -b -P tools/games-art/looks.py -- $k ride "$O" 76 2>&1 | grep Error
  pic "$O/$k-mark.png" "$D/mark.webp" 860:1290; pic "$O/$k-far.png" "$D/far.webp" 2400:332; for i in 0 1 2 3 4 5 6 7; do pic "$O/$k-ride-$i.png" "$D/ride-$i.webp" 420:420; done
  for p in door:900:946 digit:260:344; do IFS=: read n w h <<< "$p"; LOOK="${C[$k]}" "$B" -b -P tools/games-art/plaques.py -- $n "$O/$k-$n.png" x 2>&1 | grep Error; pic "$O/$k-$n.png" "$D/$n.webp" $w:$h; done
  echo "done $k"
done
