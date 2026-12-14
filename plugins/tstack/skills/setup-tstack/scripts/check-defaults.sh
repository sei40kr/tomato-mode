#!/bin/sh
# SessionStart hook: asks the user to rerun /setup-tstack when an older setup wrote ~/.claude/tstack-models.md.
# Says nothing when setup has not run (no budget) or the rule is at the current defaults version.
set -eu

model=$(dirname "$0")/model.sh
[ "$("$model" "# budget" none)" = none ] && exit 0
[ "$("$model" "# defaults" none)" = 3 ] && exit 0
printf '%s\n' '{"systemMessage":"An older /tstack:setup-tstack wrote ~/.claude/tstack-models.md. tstack still honors its lines; rerun /tstack:setup-tstack to update them."}'
