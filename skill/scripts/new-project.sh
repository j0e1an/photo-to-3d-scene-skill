#!/bin/sh
# Usage: sh new-project.sh /absolute/path/to/new-project     Copies the starter, installs packages, downloads the scans.
set -eu
here=$(cd "$(dirname "$0")/.." && pwd); to=${1:?give the folder for the new project}
# A folder with notes or a .git in it is fine; nothing that is already there may be overwritten.
for f in $(ls -A "$here/starter"); do if [ -e "$to/$f" ]; then echo "STOP: $to already has $f, which the starter would overwrite. Choose another folder." >&2; exit 1; fi; done
mkdir -p "$to"; cp -R "$here/starter/." "$to/"; cd "$to"
node scripts/tools.mjs --save
npm install --no-audit --no-fund
node -e "const{chromium}=require('playwright'),{existsSync:e}=require('fs');process.exit([process.env.CHROME,chromium.executablePath(),'/usr/bin/chromium','/usr/bin/google-chrome'].some(p=>p&&e(p))?0:1)" || npx playwright install chromium
npm run assets
echo "READY. Now run:  cd $to && npm run -s next"
