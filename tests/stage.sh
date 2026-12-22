#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
files=(index.html styles.css app.js assets/helpdesk-{desktop,mobile}.png
       {enquiry-recovery,jarvis-control-center}/{docs/{desktop,mobile}.png,workflow.webm})
if [[ ${1:-} == --manifest ]]; then
  sha256sum "${files[@]}" > public.sha256
  exit
fi
mkdir dist
cp --parents "${files[@]}" dist/
cd dist
sha256sum "${files[@]}" | diff -u ../public.sha256 -
