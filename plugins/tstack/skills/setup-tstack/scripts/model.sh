#!/bin/sh
# Prints the model of role $1: the value of its line in ~/.claude/tstack-models.md, else the default $2. Skills
# inject it inline with `!`, so a role whose line the user deleted still gets its default.
#
# Usage: model.sh <role> <default>
set -eu

value=$2
rule=$HOME/.claude/tstack-models.md
if [ -f "$rule" ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    case $line in "$1:"* | "$1 :"*) value=${line#*:} ;; esac
  done < "$rule"
fi
printf '%s\n' "${value#"${value%%[![:space:]]*}"}"
