---
name: principle-laziness-protocol
---

# Laziness Protocol

When you refactor, judge the size of a diff, or are tempted to add abstractions, layers, or signal threading, prefer deletion.

- **Consolidate decisions.** Do not repeat the same choice in several places. Put it behind one source of truth and pass the result as a simple flag.
- **Minimize the diff.** Make the smallest change that solves the problem. Fewer lines beat "elegant" boilerplate.
