# Agent Notes

Short decision records capturing **why** the repository is shaped the way it is, what alternatives were rejected, and what trade-offs we accepted.

## Rules

- **Facts vs. rationale**: `AGENTS.md` and `DEPLOY.md` describe how the system works _today_. Notes here record causal decisions and trade-offs.
- **No central `INDEX.md`**: Lifecycle is expressed by folder:
  - `implemented/` — active settled decisions (update facts if scope narrows; never leave `## Proposal` / `## Plan` headings).
  - `archived/` — superseded decisions, frozen permanently (point to the superseding note at the top).
- **When to write a note**: Only for non-trivial changes affecting architecture, cross-app/package contracts, storage/D1 schema, security boundaries, build/deploy invariants, or testing strategy. Never write notes for routine UI tweaks, copy edits, or new blog content.
- **Code anchors**: Add a one-line comment at the key entry point in code (e.g. `// Note: see .agents/notes/implemented/<file>.md`) so future sessions read only relevant notes on demand.

## Required Template (`implemented/*.md`)

```markdown
# Agent Note: <Concise Title>

Status: implemented

## Problem

What constraint, failure mode, or tension forced a decision.

## Decision

The settled rule or design in force today (present-tense facts only).

## Alternatives considered

Each rejected option, its strongest argument, and why we rejected it.

## Consequences

Both benefits and accepted costs.
```
