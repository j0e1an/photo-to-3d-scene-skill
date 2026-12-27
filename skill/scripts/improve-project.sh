#!/bin/sh
# Usage: sh improve-project.sh /absolute/path/to/project     Brings a scene that was made with an older version of this skill up to date, WITHOUT rebuilding it.
# The scene (scene.ts, own files, photographs, plan, check.mjs) stays. Engine, helpers and test tools are replaced. A copy of the state before is kept.
set -eu
here=$(cd "$(dirname "$0")/.." && pwd); to=$(cd "${1:?give the folder of the project}" && pwd)
for f in src/engine src/scene.ts src/config.ts scripts/next.mjs package.json; do [ -e "$to/$f" ] || { echo "STOP: $to has no $f. This command is only for projects made with this skill." >&2; exit 1; }; done
# A project that is still being planned (nothing built) just gets newer tools and goes on where it was.
# Run a second time it only brings newer tools: answers, judgements and results stay.
before="$to-before"; n=2; while [ -e "$before" ]; do before="$to-before-$n"; n=$((n+1)); done
mkdir "$before"; (cd "$to" && tar cf - --exclude=./node_modules --exclude=./.git .) | (cd "$before" && tar xf -)
node "$here/scripts/improve-project.mjs" "$here/starter" "$to" "$before"
cd "$to"; node scripts/tools.mjs --save
npm install --no-audit --no-fund
npm run assets
npx tsc --noEmit || echo "The lines above are places in your own files that need a small change for the new engine. Repair them first."
echo "READY. The state before is kept in $before. Now run:  cd $to && npm run -s next"
