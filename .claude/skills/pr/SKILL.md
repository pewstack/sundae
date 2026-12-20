---
name: pr
description: "Use when writing a PR body."
metadata:
  credits:
    skill: show-me
    author: Dex Horthy
    organisation: Humanlayer
    url: "https://github.com/humanlayer/skills/blob/main/plugins/show-me/skills/show-me/SKILL.md"
---

A PR body orients a reviewer in under a minute. The diff carries the detail.

## Budget

Twenty lines or fewer, code blocks excluded: the body fits on one screen without scrolling.

Write sentences, not paragraphs. Cut whatever the reviewer reads off the diff, the commit message, or the CI run — a file-by-file tour, a list of the checks that passed, an account of how you got there.

## Shape

Fill `.github/pull_request_template.md` and delete its comments as you go.

Two things belong in **Approach** beyond what changed: a decision the reviewer would otherwise guess at — a default you picked, an alternative you rejected, a gap you left — and the risk, when the change is hard to reverse. Reversible changes say nothing about risk.

## Verification

Name the checks and the result together: `44 e2e, 252 unit, types and lint pass`. For a visual change, a screenshot; for a bug fix, the before and after in a line each. Transcripts, logs and console dumps stay out.

## Visuals

At most one, where it replaces prose that would run longer: a diff sketch, a short call tree, a shallow file tree. Most PRs need none. Shapes and examples: [`VISUALS.md`](VISUALS.md).
