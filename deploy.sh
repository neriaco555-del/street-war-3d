#!/usr/bin/env bash
# Publishes the current game to GitHub Pages (https://neriaco555-del.github.io/street-war-3d/)
set -e
cd "$(dirname "$0")"
git add -A
git -c core.pager=cat commit -m "${1:-Update game}" || echo "nothing to commit"
git push origin main
echo "Live in ~1 minute: https://neriaco555-del.github.io/street-war-3d/"
