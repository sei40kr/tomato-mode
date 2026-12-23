# tomato-mode

A fork of pstack from cursor/plugins, published as the tstack plugin and rewritten in place so its skills speak Claude Code's terms.

## Language

**Upstream**:
What tomato-mode tracks: the source of the pstack plugin in cursor/plugins, plus the **Imported skills**.
_Avoid_: origin, pstack-claude, the generated Claude Code tree

**Imported skill**:
A cursor-team-kit skill that pstack depends on, directly or through another **Imported skill**. tomato-mode carries no other cursor-team-kit skill.
_Avoid_: dependency, team-kit skill

**Mode**:
The state, entered and left by the user, in which every new task goes through the tomato-mode skill. It stands in for Cursor's Custom Mode.
_Avoid_: Custom Mode, output style

**Upstream pin**:
The cursor/plugins commit the last **Sync** imported. The next **Sync** takes the **Upstream** diff from it.
_Avoid_: base, last sync, version

**Review PR**:
The pull request a **Sync** opens instead of merging, after Claude has fixed what blocked the automatic merge. A person merges it.
_Avoid_: sync PR, fix PR

**Cursor term**:
A word in skill text that names a Cursor tool, field, path, model slug, or product feature.
_Avoid_: Cursor name

**Sync**:
One import of the **Upstream** diff since the **Upstream pin**. It ends in an automatic merge or a **Review PR**.
_Avoid_: pull, update

**Substitution**:
A mechanical one-to-one replacement of a path, a name, or an identifier, applied to every **Sync** after the **Patches**: a Cursor path or identifier with its Claude Code counterpart, or an **Upstream** name with its tstack name. A change to a sentence is a **Patch**, never a **Substitution**.
_Avoid_: translation, mapping

**Patch**:
A change to the wording of an **Upstream** sentence or to an **Upstream** script, kept as a diff against the **Upstream** text and applied before **Substitution** on every **Sync**. When **Upstream** changes the lines it touches, it stops applying and the **Sync** becomes a **Review PR**, so the change is never lost silently.
_Avoid_: hand edit, local edit

**Residual term**:
A **Cursor term** still present after the **Patches** and **Substitution**. One is enough to turn a **Sync** into a **Review PR**.

**Gap**:
A Cursor feature with no one-to-one Claude Code counterpart, so no **Substitution** can cover it.
_Avoid_: missing feature, Cursor-only feature

**Skip line**:
A sentence that tells the agent a step needs a **Gap** and to move on to the next step.

**Setup**:
The one-time step, run by the user, that records their per-machine choices for each **Gap** that has more than one Claude Code answer, and the model for each role.
_Avoid_: config, install

**Read-only agent**:
A subagent that may read and run commands but must not change files. It stands in for Cursor's `readonly` subagent.
_Avoid_: readonly, Explore
