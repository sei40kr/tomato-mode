# Track the pstack source, not the generated Claude Code tree

cursor/plugins ships a generated copy for Claude Code at `harness/pstack/claude-code/`, and its marketplace points there. tomato-mode tracks `pstack/` instead, because the generated copy differs from the source mainly by the adapter lines that ADR 0001 removes. tomato-mode therefore excludes `automations/` and `assets/` itself, and reuses the generator's `TERMS` list only to detect **Residual terms**.
