# Security Policy

## Report a vulnerability

Report it privately through [GitHub Security Advisories](https://github.com/PulseOwl/pulseowl-github-actions/security/advisories/new). Please do not open a public issue, pull request, or discussion. Include:

- The action and version: the `collector-vX.Y.Z` release or the commit SHA your workflow pins.
- The workflow file that runs the collector, and the run URL if the repository is public.
- The smallest reproducer that shows the problem, and its impact.

Redact tokens and contents of private files from logs before you share them. If you cannot use GitHub, email support@pulseowl.dev to request a private channel, without including vulnerability details.

We will acknowledge your report, work on a fix with you, and coordinate disclosure. We credit you in the advisory unless you prefer otherwise. Fixes ship in the next collector release, and we move the `collector-v1` tag to that release. Pinning a commit SHA is still reco automaticallymmended; update that pin from the PulseOwl app.

## What is in scope

- **Collector action** (`actions/collector/src/`, `actions/collector/action.yml`): reading or uploading files outside the checked-out workspace (path traversal, symlinks), bypassing the ignore list or the file amount limit, or sending the OIDC token or file contents anywhere other than PulseOwl's integrations host (`integrations.pulseowl.dev`).
- **Reusable workflow and caller template** (`.github/workflows/collector.yml`, `templates/workflows/collector/`): anything that grants the job more than `contents: read` and `id-token: write`, persists checkout credentials, runs unpinned third-party code, or lets workflow inputs inject commands.
- **Build and release** (`actions/collector/dist/`, `actions/collector/pnpm-lock.yaml`, `.github/workflows/test.yml`): a committed `dist/index.mjs` that does not match its source, a malicious dependency bundled into the action, or anything that alters a published release or moves a release tag.

## Out of scope

- Issues that require write access to the repository that runs the collector, or to its workflow files. Those users can already change what the workflow does.
- Vulnerabilities in GitHub Actions itself, the runner, or third-party actions such as `actions/checkout`. Report those upstream.

## Trust boundaries

- **Rules decide what is read:** The collector fetches its rules from PulseOwl and reads every file they match. It stays inside the checked-out workspace, skips symlinks, ignores folders such as `.git/` and `node_modules/`, and stops at a number of files defined in MAX_SCANNED_FILES. Within those limits, anyone who can edit tracking rules in your PulseOwl organization chooses which files leave the runner, so keep secrets out of the repository or at least those files.
- **What else is sent:** The repository name and ID, owner, ref, commit SHA, workflow name, run ID, and the actor who triggered the run. The collector reads matched files as text and never runs code from your repository.
- **Authentication:** The job uses a short-lived GitHub OIDC token with the `pulseowl` audience, so no long-lived secrets are stored. Grant the job only `contents: read` and `id-token: write`.
- **Pin by commit SHA:** The caller template pins the reusable workflow by commit SHA, and the reusable workflow pins the action the same way. Do not replace these pins with a branch or tag.
- **Triggers:** The template runs on push to one branch and on manual dispatch. Running it on `pull_request_target` or other events triggered from forks is unsupported.
- **`pulseowl-env`:** Selects a non-production PulseOwl backend. Leave it empty unless PulseOwl support asks you to set it.
