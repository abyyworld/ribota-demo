#!/bin/bash
# Starts Ribota on this computer. Big screen: http://localhost:8767   Phone: scan the code, or press F to open the phone on the big screen.
# Started twice? The new one takes over from the old one.
cd "$(dirname "$0")"; [ -x .venv/bin/python ] || { python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt; }
P=${PORT:-8767}; old=$(lsof -nP -tiTCP:"$P" -sTCP:LISTEN 2>/dev/null | head -1)
if [ -n "$old" ]; then
  ps -ww -o command= -p "$old" | grep -q "handup.server:app" || { echo "Another program uses port $P. Try: PORT=8768 ./run.sh"; exit 1; }
  echo "Ribota was already running. Closing it and starting the new one."
  kill -INT "$old"; for i in $(seq 8); do sleep .5; kill -0 "$old" 2>/dev/null || break; done; kill -9 "$old" 2>/dev/null   # an open page could keep an older copy waiting for ever. Every answer is already saved
fi
(for i in $(seq 60); do curl -s -o /dev/null "http://localhost:$P/" && { open "http://localhost:$P"; break; }; sleep .5; done) &
exec .venv/bin/python -m uvicorn handup.server:app --host 0.0.0.0 --port "$P" --log-level warning --timeout-graceful-shutdown 2
