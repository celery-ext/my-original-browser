# Project Agent Guide

## Purpose
- Audience: only myself.
- Goal: build a browser that fits my own workflow and preferences.
- Current phase: small and practical implementation over large-scale product development.

## Non-goals
- Do not optimize for mass user growth at this stage.

## Architecture and Design Policy
- Prefer object-oriented design and modular packaging.
- Keep features detachable/attachable with low coupling.
- Prioritize user-customizable behavior via settings.
- Organize folders with Clean Architecture awareness (domain/application/infrastructure/presentation separation when scope grows).
- If variable-based implementation is more practical than class-based in a specific case, explicitly explain why before applying it.

## Git Workflow
- Use feature branches for functional development, bug fixes, and refactors.
- Merge back to the base branch after the scoped work is completed.
- Push to GitHub at merge timing or when ending a work session.
- Propose commit timing and commit message together whenever changes are ready.

## Branch Naming
- Use `feature/gui` as the GUI integration branch.
- For GUI sub-features, branch from `feature/gui` using `feature/gui/<topic>`.
- Use this pattern consistently for GUI tasks (example: `feature/gui/tab-settings`).

## Commit Message Convention
- Format: `<type>: <summary>`
- Allowed types:
  - `feat`: new feature
  - `fix`: bug fix
  - `refactor`: code refactor without behavior change
  - `docs`: documentation only
  - `style`: formatting only, no behavior change
  - `test`: tests added/updated
  - `chore`: maintenance/dependency/tooling tasks
  - `config`: configuration changes
  - `api`: API changes
  - `db`: database changes
  - `wip`: work in progress (prefer local only)

## Naming Convention
- Variables: `camelCase`
- Functions: `camelCase`
- Methods: `camelCase`
- Classes: `PascalCase`
- Constants: `UPPER_SNAKE_CASE`
- File names: `camelCase`
- CSS classes: `kebab-case`
- DB identifiers: `snake_case`

