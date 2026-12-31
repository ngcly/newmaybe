# Agent Note: Verify Workers Builds for each site

Status: implemented

## Problem

GitHub CI built all seven applications on the December 30 push, while only Main, Club and Study published through Workers Builds. The other four Workers still showed the expected repository name and branch in Settings. The production versions dated from July.

## Decision

Lab, Graph, Studio and AI each use a separate Cloudflare Git connection to the same repository, with production builds on main. Each command starts at the repository root and specifies the application's Wrangler configuration. Watch paths include the application's shared dependencies. Keep both Turnstile bindings on the AI Worker as runtime secrets so a fresh Git build retains them.

## Alternatives considered

A local Wrangler release restores service quickly but does not exercise Git delivery. A second deployment system in Actions would require another set of credentials and could race the existing Workers Builds integration.

## Consequences

Changing the Git connection requires checking the branch, paths and commands again. Verify the commit's per-Worker checks and the live assets after a matching push. A successful CI build alone cannot demonstrate that the production domain changed.
