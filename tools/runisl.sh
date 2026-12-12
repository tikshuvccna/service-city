#!/bin/bash
# usage: tools/runisl.sh <island> [level] [extra query]  -> tmp/i<island>/  (auto-play on the preview build, port 5217, 4x sim speed)
n=$1; lv=${2:-0}; extra=$3
export PORT=5217
S='js:[SC.app.phase, SC.app.shift && SC.app.shift.score, SC.app.shift && Math.round(SC.app.shift.left), SC.app.log.slice(-3)]'
python -I -u tools/shot.py tmp/i$n "?crew=kbA&bots=1&island=$n&level=$lv&auto&speed=4$extra" 1280x720 wait:40 shot:a1 "$S" wait:40 shot:a2 "$S" wait:40 shot:a3 "$S" wait:40 shot:a4 "$S" wait:40 shot:a5 "$S" wait:40 shot:a6 "$S" wait:40 shot:a7 "$S" wait:40 shot:a8 "$S" wait:40 shot:a9 "$S" wait:40 shot:a10 "$S" > tmp/run$n.txt 2>&1
grep -v "warning\|GL Driver" tmp/run$n.txt
