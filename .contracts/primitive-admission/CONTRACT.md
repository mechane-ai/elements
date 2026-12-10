---
name: primitive-admission
description: Require a reference-first proposal, side-by-side Storybook proof, and independent owner approval before admitting any new public visual primitive.
governs:
  - packages/**
  - skills/**
  - .github/**
---

# Primitive Admission

## Require a Reference-First Proposal on the pull request before implementing any new public visual primitive.

Stated by Scott on 2026-12-10.

Every new public visual primitive (component, layout archetype, surface kind, or chart mark) starts with a written proposal in the PR description before implementation code lands. Include all five required sections:

- **User job:** The concrete reader or operator task the primitive serves.
- **Reference:** The exact product screen, canonical URL, and dated screenshot from a reference product (Linear, Vercel, Stripe, GitHub Actions, or Tinker). Vague claims such as "inspired by Linear" do not qualify.
- **Existing composition that fails:** The exact composition of current `@mechane-ai/elements` surfaces and primitives tried first, and the concrete failure (geometry, accessibility, interaction ownership, or information hierarchy) it cannot solve.
- **Smallest API:** The minimal closed prop or descriptor signature with bounded slots and compile-time invalid-state prevention.
- **Rejected alternative:** At least one alternative design or composition considered and the concrete reason it was rejected.

## Compose existing surfaces before introducing bespoke single-purpose widgets.

Stated by Scott on 2026-12-10.

Reject bespoke widgets when an existing closed-surface composition already handles the user job cleanly. For example, live run and job progress uses the calm Linear, Vercel, and GitHub Actions pattern (`RecordPage` `status` + inline `facts` for Completed and Elapsed + `collectionSurface` of jobs or matches with nullable `rowAction.href` + `detailsSurface` `rawPayload`, keeping execution state separate from win/loss outcomes) rather than a dedicated stage-pipeline widget.

## Require a representative rendered Storybook story beside the reference screenshot before merge.

Stated by Scott on 2026-12-10.

Before merge, add a deterministic Storybook story rendering realistic data across ready, pending, empty, failed, narrow (`360px`), and dark-theme states, and place its rendered screenshot beside the dated reference screenshot in the pull request so reviewers can compare hierarchy, density, and chrome directly.

## Require independent owner approval through CODEOWNERS and branch protection.

Stated by Scott on 2026-12-10.

Changes under `/packages/`, `/bin/`, `/.contracts/`, `/skills/`, and `/.github/` require review from the owners listed in `.github/CODEOWNERS` enforced by repository branch protection before merging or releasing.
