#!/bin/sh
set -eu
exec node "$(dirname "$0")/new-project.mjs" "${1:?give the folder for the new project}"
