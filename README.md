# PulseOwl GitHub Actions [![Tests](https://github.com/PulseOwl/pulseowl-github-actions/actions/workflows/test.yml/badge.svg)](https://github.com/PulseOwl/pulseowl-github-actions/actions/workflows/test.yml)

[PulseOwl](https://pulseowl.dev) automates software maintenance and security across your tech stack, from runtimes and cloud infrastructure to third-party APIs and packages. It continuously monitors dependencies, uses AI agents to triage and remediate issues, and delivers actionable notifications to teams in Slack. All maintenance and tech stack data is also available via MCP for your own agents and automations.

> **Note:** PulseOwl is currently in early access. You can apply for access on our [website](https://pulseowl.dev).

---

## Available Actions

### Collector (`actions/collector`) [![Coverage Status](https://coveralls.io/repos/github/PulseOwl/pulseowl-github-actions/badge.svg?branch=main)](https://coveralls.io/github/PulseOwl/pulseowl-github-actions?branch=main)

The Collector action is built with Zero Trust principles. It securely sends minimal, user-selected files to the PulseOwl backend for analysis. This enables PulseOwl to track your dependencies, runtimes, third-party APIs, and cloud services across your entire tech stack without over-exposing your source code.

#### Usage Example

- Create a PulseOwl account and install the PulseOwl GitHub App.
  The app is used to link your PulseOwl workspace with a GitHub organization.
  It requests minimal permissions (e.g. repository metadata) and **does not** require read or write access to repository contents.

- Define tracking rules at the organization or repository level in PulseOwl, such as "track container runtimes".

- Install the [PulseOwl Collector workflow](https://github.com/PulseOwl/pulseowl-github-actions/blob/main/templates/workflows/collector/v1/pulseowl-collector.yml) to start tracking dependencies.

Once installed, PulseOwl will start tracking dependencies on the default branch. It monitors for issues such as end-of-life/deprecations and vulnerabilities, for more info, see [PulseOwl.dev](https://pulseowl.dev).

#### Authentication

The Collector action uses GitHub's OIDC (OpenID Connect) to authenticate securely with the PulseOwl backend. This means no long-lived secrets or API keys are required. Ensure that your workflow job has `id-token: write` permissions.

## Security & Support

To report a security concern see [SECURITY.md](.github/SECURITY.md), if you have questions about this integration or want general support please reach out to [support@pulseowl.dev](mailto:support@pulseowl.dev).

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
