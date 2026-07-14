<!--
SPDX-FileCopyrightText: 2026 TOL PokeRogue contributors

SPDX-License-Identifier: CC-BY-NC-SA-4.0
-->

# Codex Contribution Guide for the TOL Fork

This repository is the TOL fork of PokeRogue. If you are an automated coding agent or a contributor arriving from only the GitHub link, use this guide before making a proposal.

Main repository:

- `https://github.com/leeeeeeeeujin-ctrl/tol-pokerogue`

Related submodule repositories:

- `https://github.com/leeeeeeeeujin-ctrl/tol-pokerogue-assets`
- `https://github.com/leeeeeeeeujin-ctrl/tol-pokerogue-locales`

## First Rules

- Make pull requests against `leeeeeeeeujin-ctrl/tol-pokerogue:main`, not the upstream Pagefault Games repository.
- Public repository access means you can read, fork, and open pull requests. It does not mean you can push directly to `leeeeeeeeujin-ctrl/tol-pokerogue`.
- Keep changes focused. Do not mix unrelated UI experiments, multiplayer work, character data, and infrastructure changes in one PR.
- Do not commit generated or local-only files such as `dist/`, `logs/`, `tmp/`, `node_modules/`, `.env*`, local save data, or debug dumps.
- Do not revert existing local changes unless the maintainer explicitly asks for that.
- Prefer a small, reviewable PR with clear notes over a broad rewrite.

## Clone and Setup

Use submodules. Assets and locales are separate repositories.

```bash
git clone --recurse-submodules https://github.com/leeeeeeeeujin-ctrl/tol-pokerogue.git
cd tol-pokerogue
git submodule update --init --recursive
corepack enable
pnpm install
```

Recommended runtime:

- Node.js `>=24.9.0`
- pnpm `10.x`

The project may run on older Node versions, but builds can warn. Prefer the declared engine when preparing a PR.

## If You Cannot Push

If `git push` fails with `403`, `Permission denied`, `Repository not found`, or a message saying you do not have write access, that is expected for outside contributors and outside Codex sessions. Do not stop there. Fork the repository and open a pull request.

If you are using GitHub CLI:

```bash
gh auth status
gh repo fork leeeeeeeeujin-ctrl/tol-pokerogue --remote --remote-name fork
git switch -c codex/short-change-name
git add <changed-files>
git commit -m "Describe the change"
git push -u fork codex/short-change-name
gh pr create --repo leeeeeeeeujin-ctrl/tol-pokerogue --base main --head <your-github-user>:codex/short-change-name
```

If `gh repo fork --remote` does not create a usable fork remote, create a fork in the GitHub web UI, then run:

```bash
git remote add fork https://github.com/<your-github-user>/tol-pokerogue.git
git push -u fork codex/short-change-name
gh pr create --repo leeeeeeeeujin-ctrl/tol-pokerogue --base main --head <your-github-user>:codex/short-change-name
```

If you are already on a fork and need to keep it current:

```bash
git remote add upstream https://github.com/leeeeeeeeujin-ctrl/tol-pokerogue.git
git fetch upstream
git rebase upstream/main
```

If you do not have GitHub credentials in the environment at all, you cannot upload a branch from that environment. Produce a patch instead and report it clearly:

```bash
git diff --binary > proposal.patch
git status --short
```

Then tell the maintainer that a PR could not be created because no GitHub-authenticated push target was available.

## Running Locally

Client:

```bash
pnpm start:dev
```

The client normally runs at `http://localhost:8000/`.

Optional local API server:

```bash
cd server
npm install
npm start
```

The local API normally runs at `http://localhost:8001/`.

## Validation Before a PR

Run these from the repository root:

```bash
pnpm exec tsc --noEmit
pnpm run build
```

Known note: the build can report existing JSON minification warnings for files with BOM bytes. Treat the command exit code as authoritative unless your PR changes those files.

## Submodule Workflow

The root repository pins exact commits for `assets/` and `locales/`.

If your PR changes only TypeScript/game code:

1. Commit only in the main repository.
2. Do not touch `assets` or `locales` submodule pointers.

If your PR changes assets:

1. Commit the asset changes in `assets/`.
2. Push a branch or open a PR against `tol-pokerogue-assets`.
3. After the asset commit is available in that repository, update the root repository submodule pointer and include it in the main PR.

If your PR changes locales:

1. Commit the locale changes in `locales/`.
2. Push a branch or open a PR against `tol-pokerogue-locales`.
3. After the locale commit is available in that repository, update the root repository submodule pointer and include it in the main PR.

Do not point a root submodule update at a commit that exists only in your private fork. Reviewers and deployments must be able to fetch it from the public submodule repository.

If you do not have write access to `tol-pokerogue-assets` or `tol-pokerogue-locales`, open companion PRs against those repositories first. The root repository PR should either wait for those submodule PRs to merge or explicitly explain that the submodule pointer is blocked on a maintainer-accessible commit.

## Custom Character Checklist

When adding or changing a custom character, check the relevant files. Not every character needs every file, but missing one often causes broken select screens, missing names, or invalid saves.

Core data:

- `src/enums/species-id.ts`
- `src/enums/ability-id.ts`
- `src/data/balance/pokemon-species.ts`
- `src/data/balance/pokemon-evolutions.ts`
- `src/data/balance/starters.ts`
- `src/data/balance/species-egg-tiers.ts`
- `src/data/balance/passives.ts`
- `src/data/balance/pokemon-level-moves.ts`
- `src/data/balance/moves/egg-moves.ts`
- `src/data/balance/moves/signature-moves.ts`
- `src/data/balance/tm-species-map.ts`
- `src/utils/pokemon-utils.ts` for custom dex numbers

Ability behavior:

- `src/data/abilities/init-abilities.ts`
- `src/data/abilities/ab-attrs.ts`
- `src/data/pokemon/pokemon-data.ts` only when persistent or per-turn state is required

Sprites and icons:

- `assets/images/pokemon/<speciesId>.png`
- `assets/images/pokemon/<speciesId>.json`
- matching `back/`, `shiny/`, and `exp/` variants when required
- icon atlas JSON and PNG, such as `assets/images/pokemon_icons_1.json` and `.png`

Locales:

- `locales/ko/pokemon.json`
- `locales/en/pokemon.json`
- `locales/ko/pokemon-category.json`
- `locales/en/pokemon-category.json`
- `locales/ko/ability.json`
- `locales/en/ability.json`
- modifier locale files if you add an item/manual

Local test select:

- `src/data/ascension-test.ts` can be used to expose unfinished custom species in local ascension/select testing. Do not enable unfinished modes globally without maintainer approval.

## Pull Request Notes

Include these in the PR description:

- What changed.
- Why the change is needed.
- Whether assets or locales submodule commits are included.
- The validation commands you ran.
- Any known limitations or intentionally temporary parts.

For custom characters, include:

- Type, role, base stat intent, abilities, passive, and evolution plan.
- Whether art is final or placeholder.
- Whether the species is meant to appear as a starter, in ascension testing, or only through another unlock path.

## Safety Review

Before submitting, check:

- No secrets or local credentials were committed.
- No unrelated generated files were committed.
- No large binary file was added without a reason.
- Save-data migration risk is explained if you changed species IDs, enum order, battle data, or serialized data.
- UI changes were checked with keyboard navigation, not only mouse clicks.
