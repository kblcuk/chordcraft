# Codeberg Migration — Design

**Status:** Draft for approval
**Date:** 2026-05-27
**Author:** Alex (with Claude)

## Goal

Move chordcraft hosting from `github.com/kblcuk/chordcraft` to `codeberg.org/kblcuk/chordcraft`, running CI on a self-hosted Forgejo runner registered against Codeberg. This document covers the **preparation work** (files to add/change inside the repo). The cutover itself (creating the remote, pushing, archiving GitHub) is captured in `MIGRATION.md` as a runbook.

## Non-Goals

- Migrating open issues / PRs (the repo has few; handled manually).
- Building a custom CI image (using `debian:bookworm-slim` with mise on top).
- Adding GitOps / automated deploys beyond what exists today.
- Restructuring `mise.toml` tasks (CI calls them as-is).

## Architecture

Add a parallel `.forgejo/workflows/` tree alongside the existing `.github/workflows/`. Both coexist during the cutover window so Codeberg CI can be verified green before deleting the GitHub workflow. Final repo state after the migration PR lands and the cutover completes:

```
.forgejo/
└── workflows/
    ├── ci.yml         # rust-checks, web-checks, build, deploy
    └── renovate.yml   # Saturday weekly + workflow_dispatch
MIGRATION.md           # manual-step runbook
Cargo.toml             # repository URL → Codeberg
README.md              # clone URL + CI badge → Codeberg
web/src/lib/components/shared/Footer.svelte  # repo link → Codeberg
mise.toml              # comment update
.github/                # DELETED in the cutover commit
```

Three independently-shaped layers:

1. **CI workflow files** — translated GitHub Actions → Forgejo Actions YAML.
2. **Repo metadata** — Cargo manifest, README, UI footer, mise comment.
3. **Runbook** — captures what code can't do: creating the remote repo, secrets, runner registration.

## Runner Setup

Self-hosted Forgejo runner registered against `codeberg.org/kblcuk/chordcraft`, configured with label `debian` mapped to image `debian:bookworm-slim`:

```yaml
# Runner config (lives on the runner host, NOT in this repo)
server:
  connections:
    codeberg_chordcraft:
      url: https://codeberg.org/
      uuid: "<runner-uuid>"
      token: "<runner-token>"
      labels:
        - debian:docker://debian:bookworm-slim
```

Workflows use `runs-on: debian` plus an explicit `container.image: debian:bookworm-slim` block — verbose but consistent with kopiika's pattern and survives runner label renames.

## CI Workflow (`.forgejo/workflows/ci.yml`)

### Triggers

Mirror current GitHub behavior: only run CI when a review is submitted-approved on a PR, or on push to `main`.

```yaml
on:
  pull_request_review:
    types: [submitted]
  push:
    branches: [main]

concurrency:
  group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true
```

**Risk:** Forgejo Actions has historically had uneven `pull_request_review` event support. Mitigation: validate in step 8 of the runbook (open a test PR, approve, watch the run). If unsupported, fall back to a label-based trigger on `pull_request` with `types: [labeled]` and a `ci-approved` label that maintainers apply post-review. This fallback YAML is sketched in MIGRATION.md so it's ready if needed.

### Toolchain provisioning

Driven by `mise.toml` (single source of truth, same as local dev). No custom image; cache mise installs to keep warm runs fast.

Shared setup steps (repeated across jobs — no composite action yet, can extract if it grows):

1. Install apt packages: `curl git ca-certificates unzip build-essential pkg-config libssl-dev` (needed for mise/bun installers and source-built `cargo:wasm-pack`).
2. `actions/checkout@v4` via Forgejo mirror.
3. Cache `~/.local/share/mise` (where tool installs live) keyed on `hashFiles('mise.toml')`.
4. Install mise binary via `curl https://mise.run | sh` and add `~/.local/bin` to `GITHUB_PATH`. The binary lives outside the cached data dir, so this step runs every time — but it's fast (~few seconds).
5. Run `mise install`. On cache hit, this is effectively a no-op (tools already in `~/.local/share/mise`). On cache miss, it installs the full toolchain (Rust ~1–2 min, bun ~seconds, wasm-pack ~30s).
6. Cache `~/.cargo/registry`, `~/.cargo/git`, and `target/` keyed on `hashFiles('Cargo.lock')` — replaces `Swatinem/rust-cache`.
7. Cache `web/node_modules` keyed on `hashFiles('bun.lock')` — like kopiika.

This drops the `rustup component add` workaround from the GitHub workflow: `mise.toml` already specifies `components = "clippy,rustfmt"`, and direct mise install obeys that.

### Jobs

Preserve the current 4-job shape:

- **`rust-checks`** — `mise run rust:checks` (fmt + clippy + tests).
- **`web-checks`** — `mise run web:checks` (type + lint + format-check + tests). Runs in parallel with `rust-checks`.
- **`build`** — `needs: [rust-checks, web-checks]`; `mise run build` produces `web/build`; uploads via `actions/upload-artifact@v4` (Forgejo mirror) with name `web-build`, retention 7 days.
- **`deploy`** — `needs: build`; `if: github.event_name == 'push' && github.ref == 'refs/heads/main'`; downloads `web-build` artifact; runs `mise run deploy main` with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets.

### Action sources

Use `https://code.forgejo.org/actions/*` for `checkout`, `cache`, `upload-artifact`, `download-artifact` (the Forgejo-hosted mirrors of the GH equivalents). Drop `jdx/mise-action` and `Swatinem/rust-cache` — replaced by manual mise install + plain `actions/cache`. This minimizes third-party action surface and avoids compatibility gaps.

### Full draft

The actual YAML will be produced in the implementation plan; this section captures the shape. Approximate structure per job:

```yaml
jobs:
  rust-checks:
    if: github.event_name == 'push' || github.event.review.state == 'approved'
    runs-on: debian
    container:
      image: debian:bookworm-slim
    steps:
      - name: Install system packages
        run: |
          apt-get update -qq
          apt-get install -y -qq --no-install-recommends \
            curl git ca-certificates unzip \
            build-essential pkg-config libssl-dev > /dev/null

      - uses: https://code.forgejo.org/actions/checkout@v4

      - name: Cache mise installs
        uses: https://code.forgejo.org/actions/cache@v4
        with:
          path: ~/.local/share/mise
          key: mise-${{ hashFiles('mise.toml') }}

      - name: Install mise
        run: |
          curl https://mise.run | sh
          echo "$HOME/.local/bin" >> $GITHUB_PATH

      - name: Install toolchain
        run: mise install

      - name: Cache cargo
        uses: https://code.forgejo.org/actions/cache@v4
        with:
          path: |
            ~/.cargo/registry
            ~/.cargo/git
            target
          key: cargo-${{ hashFiles('Cargo.lock') }}

      - name: Run Rust checks
        run: mise run rust:checks
```

`web-checks` adds a `web/node_modules` cache step keyed on `bun.lock`. `build` adds artifact upload. `deploy` skips Rust/web caches it doesn't need, adds artifact download + Cloudflare secret env vars.

## Renovate Workflow (`.forgejo/workflows/renovate.yml`)

Mirror kopiika's config verbatim, swap the repo name. No `renovate.json` in the repo — let Renovate auto-onboard on first run (opens a "Configure Renovate" PR with sane defaults).

```yaml
name: Renovate
on:
  schedule:
    - cron: '0 5 * * 6'   # Saturday 05:00 UTC
  workflow_dispatch:
    inputs:
      dry-run:
        description: 'Dry run (analyse only, no PRs created)'
        type: boolean
        default: false
      log-level:
        description: 'Renovate log level'
        type: choice
        options: [info, debug]
        default: info

jobs:
  renovate:
    runs-on: debian
    container:
      image: ghcr.io/renovatebot/renovate:latest
    steps:
      - name: Run Renovate
        run: renovate
        env:
          RENOVATE_PLATFORM: gitea
          RENOVATE_ENDPOINT: https://codeberg.org/
          RENOVATE_TOKEN: ${{ secrets.RENOVATE_TOKEN }}
          RENOVATE_REPOSITORIES: kblcuk/chordcraft
          RENOVATE_AUTODISCOVER: 'false'
          RENOVATE_BINARY_SOURCE: install
          RENOVATE_DRY_RUN: ${{ github.event.inputs.dry-run == 'true' && 'full' || '' }}
          RENOVATE_GITHUB_COM_TOKEN: ${{ secrets.RENOVATE_GITHUB_COM_TOKEN }}
          LOG_LEVEL: ${{ github.event.inputs.log-level || 'info' }}
```

Note: `runs-on: debian` is the runner label, but `container.image` overrides to the Renovate image. The label only routes the job to the right runner; the container is what actually executes.

Secrets required (set in Codeberg → Repo Settings → Actions → Secrets):

- `RENOVATE_TOKEN` — Codeberg PAT with `repo`, `issue`, `pr` scopes.
- `RENOVATE_GITHUB_COM_TOKEN` — GitHub PAT for fetching release notes (avoids unauthenticated rate limit).

## Repo Metadata Updates

Four small edits:

1. **`Cargo.toml`** line 15 — `repository = "https://codeberg.org/kblcuk/chordcraft"`.
2. **`README.md`** line 23 — change clone URL to `https://codeberg.org/kblcuk/chordcraft.git`. Add a CI badge near the top: `[![CI](https://codeberg.org/kblcuk/chordcraft/actions/workflows/ci.yml/badge.svg)](https://codeberg.org/kblcuk/chordcraft/actions)`. (Verify badge URL format at implementation time — Forgejo serves badges at this path but version may matter.)
3. **`web/src/lib/components/shared/Footer.svelte`** line 23 — repo link `href` → `https://codeberg.org/kblcuk/chordcraft` (user-visible UI link).
4. **`mise.toml`** line 162 — update task description from `"Run all CI checks and build (like GitHub Actions)"` to `"Run all CI checks and build (like Forgejo Actions)"`.

Out-of-scope GitHub URLs that stay: third-party issue refs in `web/src/lib/utils/url-state.ts`, `web/TESTING_NOTES.md`, `SHAREABLE_URLS_IMPLEMENTATION.md` (link to `sveltejs/kit` and `testing-library` repos).

## MIGRATION.md Runbook

Lives in repo root. Documents what code can't automate. Sections:

### Pre-migration (before the migration PR merges)

1. Create empty `kblcuk/chordcraft` on Codeberg (no init, no README).
2. Register self-hosted Forgejo runner against the repo with label `debian` mapped to `debian:bookworm-slim` (include the runner config snippet for reference).
3. Add secrets in Codeberg → Repo Settings → Actions → Secrets:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
   - `RENOVATE_TOKEN`
   - `RENOVATE_GITHUB_COM_TOKEN`

### Cutover

4. Add Codeberg remote: `git remote add codeberg ssh://git@codeberg.org/kblcuk/chordcraft.git`.
5. Push main + tags: `git push codeberg main && git push codeberg --tags`.
6. Watch first CI run on Codeberg — verify all 4 jobs green on push.
7. Open a test PR, approve it, verify `pull_request_review` event fires the workflow. **If it doesn't fire**, apply the label-based fallback (sketch below) and re-test.
8. Trigger Renovate workflow manually with `dry-run: true` to validate config; merge the onboarding PR Renovate opens.
9. Repoint `origin`: `git remote set-url origin ssh://git@codeberg.org/kblcuk/chordcraft.git`.

### Post-cutover cleanup

10. Delete the `.github/` directory (contains only `workflows/ci.yml`; remove the whole tree). Commit in same PR as cutover or follow-up.
11. Archive GitHub repo (Settings → Archive). Preserves history; signals the move.
12. Update GitHub repo description: `Moved to https://codeberg.org/kblcuk/chordcraft`.
13. Migrate any open issues/PRs manually (expected: few).

### `pull_request_review` fallback

If the review-gated trigger doesn't fire on Forgejo, replace the `pull_request_review` trigger with:

```yaml
on:
  pull_request:
    types: [labeled, synchronize]
  push:
    branches: [main]

jobs:
  rust-checks:
    if: >
      github.event_name == 'push' ||
      (github.event_name == 'pull_request' &&
       contains(github.event.pull_request.labels.*.name, 'ci-approved'))
```

Workflow runs when a maintainer applies the `ci-approved` label after reviewing. Re-runs on subsequent pushes to the PR as long as the label persists.

### Rollback

If Codeberg CI is broken and you need to revert mid-cutover:

- Re-point `origin` back to GitHub.
- Restore `.github/workflows/ci.yml` from git history (`git checkout HEAD~N -- .github/`).
- Unarchive GitHub repo.

## Risks & Open Questions

- **`pull_request_review` event support on Forgejo Actions** — verified empirically in runbook step 7; fallback documented.
- **Badge URL format** — Codeberg badge endpoint may differ slightly from Forgejo upstream; verify at implementation.
- **Cold-cache CI time** — first CI run on a new mise.toml or Cargo.lock pays full toolchain install (~1–2 min Rust toolchain + cargo deps). Warm runs should match current GH timings. Acceptable; revisit only if painful.
- **Renovate auto-onboard timing** — first scheduled run is the following Saturday; trigger manually post-cutover to onboard sooner.

## Implementation Sequence

Suggested order for the implementation plan (writing-plans skill will refine):

1. Add `.forgejo/workflows/ci.yml`.
2. Add `.forgejo/workflows/renovate.yml`.
3. Update repo metadata files (Cargo.toml, README.md, Footer.svelte, mise.toml).
4. Add `MIGRATION.md`.
5. (Cutover, executed manually per runbook.)
6. Delete `.github/` tree — final commit.

Steps 1–4 land in a single prep PR. Step 6 is a separate commit after the runbook is executed and Codeberg CI is verified green.
