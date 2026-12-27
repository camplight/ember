while pgrep -x flame >/dev/null; do sleep 3; done
python3 -W ignore bed.py 2048 24 > bed.log 2>&1
