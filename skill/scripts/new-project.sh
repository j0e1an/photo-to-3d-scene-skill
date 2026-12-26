#!/bin/sh
# Usage: sh new-project.sh /absolute/path/to/new-project     Copies the starter, installs packages, downloads the scans.
set -eu
here=$(cd "$(dirname "$0")/.." && pwd); to=${1:?give the folder for the new project}
if [ -e "$to" ] && [ -n "$(ls -A "$to" 2>/dev/null)" ]; then echo "STOP: $to exists and is not empty. Choose another folder." >&2; exit 1; fi
mkdir -p "$to"; cp -R "$here/starter/." "$to/"; cd "$to"
npm install --no-audit --no-fund
node -e "const{chromium}=require('playwright'),{existsSync:e}=require('fs');process.exit([process.env.CHROME,chromium.executablePath(),'/usr/bin/chromium','/usr/bin/google-chrome'].some(p=>p&&e(p))?0:1)" || npx playwright install chromium
npm run assets
echo "READY: cd $to && npm run bake:draft && npm run build && npm run check && npm run capture"
