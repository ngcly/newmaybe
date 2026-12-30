# Shared repository instructions

Status: implemented

## Problem

The root guide asked some coding tools to open a second file. The four local guides had only Claude-specific filenames. A tool could miss workspace rules even when it discovered the root guide.

## Decision

Keep shared instructions in each scope's AGENTS.md. Each CLAUDE.md contains just the same-directory import `@AGENTS.md`. The architecture check verifies both files and applies the existing size, command and path checks to the shared guide.

## Alternatives considered

Two copies let each tool read its own file directly, but edits can diverge. Removing CLAUDE.md entirely is simpler, but loses the explicit entry point for Claude Code sessions that only load that filename.

## Consequences

Each rule has one authoritative location. A new scope needs a guide, a one-line import and an entry in the architecture checks. The root guide points readers to local instructions even when their tool starts at the repository root.
