# Codeberg Migration — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prepare the chordcraft repo for migration from GitHub to Codeberg by adding Forgejo Actions workflows, updating repo metadata, and writing a cutover runbook. The actual repo move is a manual cutover documented in `MIGRATION.md` and out of scope for this plan.

**Architecture:** Add a parallel `.forgejo/workflows/` tree (CI + Renovate) alongside the existing `.github/workflows/`, both coexisting until the cutover. CI runs on a self-hosted Forgejo runner with label `debian` → `debian:bookworm-slim`; mise.toml drives toolchain versions with installs cached. Repo metadata files updated to point at the Codeberg URL. Final `.github/` deletion happens post-cutover and is out of scope here.

**Tech Stack:** Forgejo Actions YAML, mise, Rust toolchain, bun, Cargo. Validation via `python3 -c "import yaml; yaml.safe_load(...)"`, `cargo metadata`, `mise tasks`, `bun run check`.

**Spec:** [`docs/superpowers/specs/2026-05-27-codeberg-migration-design.md`](../specs/2026-05-27-codeberg-migration-design.md)

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `.forgejo/workflows/ci.yml` | Create | CI pipeline: rust-checks, web-checks, build, deploy |
| `.forgejo/workflows/renovate.yml` | Create | Weekly Renovate run + workflow_dispatch |
| `Cargo.toml` | Modify line 15 | Update `repository` URL to Codeberg |
| `README.md` | Modify line 23 + insert | Update clone URL; add CI badge |
| `web/src/lib/components/shared/Footer.svelte` | Modify line 23 | Update user-facing repo link |
| `mise.toml` | Modify line 162 | Update task description comment |
| `MIGRATION.md` | Create | Manual cutover runbook |

CI workflow steps are duplicated across the 4 jobs (no composite action extracted — explicit duplication is fine at this scale; revisit if it grows). All YAML uses `code.forgejo.org/actions/*` for hosted action mirrors, drops `jdx/mise-action` (replaced by manual mise install + cache), and drops `Swatinem/rust-cache` (replaced by plain `actions/cache`).

---

## Task 1: Add `.forgejo/workflows/ci.yml`

**Files:**
- Create: `.forgejo/workflows/ci.yml`

- [ ] **Step 1: Create the directory**

```bash
mkdir -p .forgejo/workflows
```

- [ ] **Step 2: Write `.forgejo/workflows/ci.yml`**

Create the file with this exact content:

```yaml
name: CI

on:
  pull_request_review:
    types: [submitted]
  push:
    branches: [main]

concurrency:
  group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true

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

      - name: Checkout
        uses: https://code.forgejo.org/actions/checkout@v4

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

  web-checks:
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

      - name: Checkout
        uses: https://code.forgejo.org/actions/checkout@v4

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

      - name: Cache web/node_modules
        uses: https://code.forgejo.org/actions/cache@v4
        with:
          path: web/node_modules
          key: node-modules-${{ hashFiles('bun.lock') }}

      - name: Run web checks
        run: mise run web:checks

  build:
    needs: [rust-checks, web-checks]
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

      - name: Checkout
        uses: https://code.forgejo.org/actions/checkout@v4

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

      - name: Cache web/node_modules
        uses: https://code.forgejo.org/actions/cache@v4
        with:
          path: web/node_modules
          key: node-modules-${{ hashFiles('bun.lock') }}

      - name: Build
        run: mise run build

      - name: Upload build artifact
        uses: https://code.forgejo.org/actions/upload-artifact@v4
        with:
          name: web-build
          path: web/build
          retention-days: 7

  deploy:
    needs: build
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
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

      - name: Checkout
        uses: https://code.forgejo.org/actions/checkout@v4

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

      - name: Download build artifact
        uses: https://code.forgejo.org/actions/download-artifact@v4
        with:
          name: web-build
          path: web/build

      - name: Deploy to Cloudflare Pages
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
        run: mise run deploy main
```

- [ ] **Step 3: Validate the YAML parses**

Run: `python3 -c "import yaml; yaml.safe_load(open('.forgejo/workflows/ci.yml'))" && echo OK`
Expected: `OK`

- [ ] **Step 4: Sanity-check structure**

Run: `python3 -c "import yaml; d=yaml.safe_load(open('.forgejo/workflows/ci.yml')); print(list(d['jobs'].keys()))"`
Expected: `['rust-checks', 'web-checks', 'build', 'deploy']`

- [ ] **Step 5: Commit**

```bash
git add .forgejo/workflows/ci.yml
git commit -m "$(cat <<'EOF'
ci: add Forgejo Actions workflow for Codeberg migration

Parallel CI pipeline alongside .github/workflows/ci.yml. Runs on
self-hosted Forgejo runner (label: debian → debian:bookworm-slim),
uses mise install with cached toolchain, and mirrors the existing
4-job structure (rust-checks, web-checks, build, deploy).

Refs spec docs/superpowers/specs/2026-05-27-codeberg-migration-design.md
EOF
)"
```

---

## Task 2: Add `.forgejo/workflows/renovate.yml`

**Files:**
- Create: `.forgejo/workflows/renovate.yml`

- [ ] **Step 1: Write `.forgejo/workflows/renovate.yml`**

Create the file with this exact content:

```yaml
name: Renovate
on:
    schedule:
        # Saturday 05:00 UTC ≈ 07:00 CEST / 08:00 Kyiv
        - cron: '0 5 * * 6'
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

- [ ] **Step 2: Validate the YAML parses**

Run: `python3 -c "import yaml; yaml.safe_load(open('.forgejo/workflows/renovate.yml'))" && echo OK`
Expected: `OK`

- [ ] **Step 3: Sanity-check repo name**

Run: `grep "RENOVATE_REPOSITORIES" .forgejo/workflows/renovate.yml`
Expected: `RENOVATE_REPOSITORIES: kblcuk/chordcraft`

- [ ] **Step 4: Commit**

```bash
git add .forgejo/workflows/renovate.yml
git commit -m "$(cat <<'EOF'
ci: add Forgejo Renovate workflow

Weekly (Saturday 05:00 UTC) + workflow_dispatch with dry-run and
log-level inputs. Configured for Codeberg via gitea platform with
RENOVATE_TOKEN secret. First run will auto-onboard Renovate by
opening a configure PR.

Refs spec docs/superpowers/specs/2026-05-27-codeberg-migration-design.md
EOF
)"
```

---

## Task 3: Update Repo Metadata

**Files:**
- Modify: `Cargo.toml` (line 15)
- Modify: `README.md` (line 23 + add badge near top)
- Modify: `web/src/lib/components/shared/Footer.svelte` (line 23)
- Modify: `mise.toml` (line 162)

- [ ] **Step 1: Update `Cargo.toml` repository URL**

Change line 15 from:
```toml
repository = "https://github.com/kblcuk/chordcraft"
```
to:
```toml
repository = "https://codeberg.org/kblcuk/chordcraft"
```

- [ ] **Step 2: Verify Cargo.toml change took effect**

Run: `grep -n "^repository" Cargo.toml`
Expected: `15:repository = "https://codeberg.org/kblcuk/chordcraft"` (line number may vary if file is edited above; URL must be codeberg.org).

- [ ] **Step 3: Update `README.md` clone URL**

Find line 23 (or whichever line contains the clone command — verify with `grep -n "git clone" README.md`). Change:
```
git clone https://github.com/yourusername/chordcraft.git
```
to:
```
git clone https://codeberg.org/kblcuk/chordcraft.git
```

- [ ] **Step 4: Add CI badge near the top of README.md**

`README.md` starts with `# ChordCraft` on line 1 and a blank line 2. Insert the badge on line 2 (so it becomes line 2, pushing the rest down). The final structure of the first 4 lines should be:

```markdown
# ChordCraft

[![CI](https://codeberg.org/kblcuk/chordcraft/badges/workflows/ci.yml/badge.svg)](https://codeberg.org/kblcuk/chordcraft/actions)

A multi-platform tool for bidirectional chord-fingering conversion, supporting guitar and other stringed instruments.
```

Note: the badge URL path follows Forgejo's `/badges/workflows/<file>/badge.svg` convention. If the badge doesn't render after cutover, swap to `/actions/workflows/ci.yml/badge.svg` (alternate path some Forgejo versions use). Documented in the runbook.

- [ ] **Step 5: Update `web/src/lib/components/shared/Footer.svelte`**

Find line 23 (or whichever line contains the GitHub repo link — verify with `grep -n "github.com/kblcuk" web/src/lib/components/shared/Footer.svelte`). Change:
```html
href="https://github.com/kblcuk/chordcraft"
```
to:
```html
href="https://codeberg.org/kblcuk/chordcraft"
```

- [ ] **Step 6: Verify web type-check still passes**

Run: `cd web && bun run check`
Expected: `svelte-check found 0 errors and 0 warnings` (or similar success output; pre-existing warnings unrelated to the link change are acceptable, but no NEW errors should appear).

- [ ] **Step 7: Update `mise.toml` comment**

Find line 162 — the description for the `ci` task. Change:
```toml
description = "Run all CI checks and build (like GitHub Actions)"
```
to:
```toml
description = "Run all CI checks and build (like Forgejo Actions)"
```

- [ ] **Step 8: Verify mise.toml still parses**

Run: `mise tasks --no-header | grep '^ci '`
Expected: A line showing the `ci` task with the updated description fragment `(like Forgejo Actions)`.

- [ ] **Step 9: Commit**

```bash
git add Cargo.toml README.md web/src/lib/components/shared/Footer.svelte mise.toml
git commit -m "$(cat <<'EOF'
chore: update repo references for Codeberg migration

- Cargo.toml: repository URL → codeberg.org
- README.md: clone URL → codeberg.org, add CI badge
- Footer.svelte: user-facing repo link → codeberg.org
- mise.toml: ci task description references Forgejo Actions

Refs spec docs/superpowers/specs/2026-05-27-codeberg-migration-design.md
EOF
)"
```

---

## Task 4: Add `MIGRATION.md` Runbook

**Files:**
- Create: `MIGRATION.md`

- [ ] **Step 1: Write `MIGRATION.md`**

Create the file with this exact content:

````markdown
# Codeberg Migration Runbook

Steps to complete the move from `github.com/kblcuk/chordcraft` to `codeberg.org/kblcuk/chordcraft`. Run in order; checkboxes are for manual tracking during the cutover.

## Pre-migration

- [ ] Create empty repository `kblcuk/chordcraft` on Codeberg (no init, no README).

- [ ] Register a self-hosted Forgejo runner against the repo with label `debian` mapped to `debian:bookworm-slim`. Runner config snippet (lives on the runner host, not in this repo):

  ```yaml
  server:
    connections:
      codeberg_chordcraft:
        url: https://codeberg.org/
        uuid: "<runner-uuid>"
        token: "<runner-token>"
        labels:
          - debian:docker://debian:bookworm-slim
  ```

- [ ] Add the following secrets in Codeberg → Repo Settings → Actions → Secrets:
  - `CLOUDFLARE_API_TOKEN` — Cloudflare API token (Pages:Edit scope)
  - `CLOUDFLARE_ACCOUNT_ID` — Cloudflare account ID
  - `RENOVATE_TOKEN` — Codeberg PAT with repo + issue + PR scopes
  - `RENOVATE_GITHUB_COM_TOKEN` — GitHub PAT for release-note fetches (optional but recommended to avoid rate limits)

## Cutover

- [ ] Add the Codeberg remote:
  ```bash
  git remote add codeberg ssh://git@codeberg.org/kblcuk/chordcraft.git
  ```

- [ ] Push `main` and tags:
  ```bash
  git push codeberg main
  git push codeberg --tags
  ```

- [ ] Watch the first push CI run on Codeberg. Verify all 4 jobs (`rust-checks`, `web-checks`, `build`, `deploy`) complete green.

- [ ] Open a test PR. Approve it. Verify the `pull_request_review` trigger fires the workflow. **If it doesn't fire**, apply the fallback in [`pull_request_review` fallback](#pull_request_review-fallback) below.

- [ ] If the CI badge in `README.md` doesn't render after the first push, swap the badge URL path:
  - From: `/badges/workflows/ci.yml/badge.svg`
  - To: `/actions/workflows/ci.yml/badge.svg`
  (Forgejo versions vary on which endpoint serves badges.)

- [ ] Trigger the Renovate workflow manually with `dry-run: true` to validate config. Then merge the onboarding PR Renovate opens (it configures `renovate.json` with sane defaults).

- [ ] Repoint local `origin` to Codeberg:
  ```bash
  git remote set-url origin ssh://git@codeberg.org/kblcuk/chordcraft.git
  ```

## Post-cutover

- [ ] Delete the `.github/` directory (it contains only `workflows/ci.yml`):
  ```bash
  git rm -r .github
  git commit -m "ci: remove GitHub Actions workflow after Codeberg migration"
  git push
  ```

- [ ] Archive the GitHub repo: GitHub → Settings → "Archive this repository". Preserves history; signals the move.

- [ ] Update the GitHub repo description to: `Moved to https://codeberg.org/kblcuk/chordcraft`.

- [ ] Migrate any open issues/PRs from GitHub manually (expected: few).

## `pull_request_review` fallback

If the review-gated trigger doesn't fire on Forgejo Actions, replace the trigger in `.forgejo/workflows/ci.yml` with a label-based one. Maintainers apply the `ci-approved` label after reviewing a PR.

Replace:

```yaml
on:
  pull_request_review:
    types: [submitted]
  push:
    branches: [main]
```

with:

```yaml
on:
  pull_request:
    types: [labeled, synchronize]
  push:
    branches: [main]
```

And update each job's `if:` condition from:

```yaml
if: github.event_name == 'push' || github.event.review.state == 'approved'
```

to:

```yaml
if: >
  github.event_name == 'push' ||
  (github.event_name == 'pull_request' &&
   contains(github.event.pull_request.labels.*.name, 'ci-approved'))
```

Then commit and push. Subsequent pushes to a labeled PR will re-trigger CI as long as the `ci-approved` label remains applied.

## Rollback

If Codeberg CI is broken mid-cutover and you need to revert:

- Repoint `origin` back to GitHub: `git remote set-url origin https://github.com/kblcuk/chordcraft.git`.
- Restore `.github/workflows/ci.yml` from git history if deleted: `git checkout HEAD~N -- .github/` (substitute correct N).
- Unarchive the GitHub repo via Settings.
````

- [ ] **Step 2: Verify the file is valid Markdown (no broken code fences)**

Run: `awk '/^```/ {n++} END {print (n%2==0 ? "OK: balanced fences" : "FAIL: unbalanced fences")}' MIGRATION.md`
Expected: `OK: balanced fences`

- [ ] **Step 3: Commit**

```bash
git add MIGRATION.md
git commit -m "$(cat <<'EOF'
docs: add Codeberg migration runbook

Captures the manual cutover steps that prep PRs can't automate:
remote creation, secret setup, runner registration, post-cutover
cleanup, and fallback/rollback paths.

Refs spec docs/superpowers/specs/2026-05-27-codeberg-migration-design.md
EOF
)"
```

---

## Final Verification

After all 4 tasks are complete:

- [ ] **Step 1: Confirm all expected files exist**

Run:
```bash
ls -la .forgejo/workflows/ MIGRATION.md
```
Expected: `ci.yml`, `renovate.yml`, and `MIGRATION.md` present.

- [ ] **Step 2: Confirm no stray GitHub references remain (in scope)**

Run:
```bash
grep -n "github\.com/kblcuk/chordcraft\|github\.com/yourusername/chordcraft" \
  Cargo.toml README.md web/src/lib/components/shared/Footer.svelte mise.toml
```
Expected: no output (all replaced).

- [ ] **Step 3: Confirm GitHub workflow file is still present (deletion is post-cutover)**

Run: `ls .github/workflows/ci.yml`
Expected: `.github/workflows/ci.yml` exists.

- [ ] **Step 4: Confirm commit log**

Run: `git log --oneline -5`
Expected: 4 new commits in this order (top = newest):
  1. `docs: add Codeberg migration runbook`
  2. `chore: update repo references for Codeberg migration`
  3. `ci: add Forgejo Renovate workflow`
  4. `ci: add Forgejo Actions workflow for Codeberg migration`

  (Plus the earlier design-spec commit and any pre-existing commits.)

---

## Out of Scope (Captured for Cutover, Not Implementation)

These belong to the manual cutover documented in `MIGRATION.md`, not this plan:

- Creating the Codeberg repository
- Registering the Forgejo runner
- Adding secrets in Codeberg settings
- Pushing the repo to Codeberg
- Verifying CI runs green on Codeberg
- Deleting `.github/`
- Archiving the GitHub repo
