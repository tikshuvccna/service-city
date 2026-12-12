#!/bin/bash
# runs islands given as args one after another (default 2..10), results in tmp/run<n>.txt
for n in ${@:-2 3 4 5 6 7 8 9 10}; do bash tools/runisl.sh $n > /dev/null 2>&1; echo "island $n done"; done
