#!/bin/sh
# Double-click on a Mac, or run in a terminal, to play. Needs Node.js from https://nodejs.org
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Please install Node.js from https://nodejs.org and try again."; exit 1; }
exec node play.mjs "$@"
