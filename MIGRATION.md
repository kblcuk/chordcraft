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

- [ ] Verify local `main` contains all migration prep commits (`.forgejo/workflows/ci.yml`, `.forgejo/workflows/renovate.yml`, `MIGRATION.md`, plus the metadata updates). Quick check:
  ```bash
  ls .forgejo/workflows/ MIGRATION.md
  git log main --oneline | head -10
  ```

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

And update the `if:` condition on the three non-deploy jobs (`rust-checks`, `web-checks`, `build`) from:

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
