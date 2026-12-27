# Changelog for PulseOwl GitHub Workflow Collector

All notable changes to this workflow will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html), albeit with a prefix of `collector-` since this repo houses multiple workflows.

### [Unreleased]

- **Added**: Support for tracking mode `repository_usage`.

### [collector-v1.0.3] - 2026-12-27

Caller workflow commit SHA: 0e139290caf61cfc6aea7c930c1ea28aab465af0

- **Security**: Reject `pulseowl-env` values that are not a single DNS label (lowercase letters, numbers, and hyphens), so the OIDC token cannot be sent to a host other than PulseOwl.
- **Added**: Added SECURITY.md with the vulnerability reporting process and collector trust boundaries.

### [collector-v1.0.2] - 2026-12-24

Caller workflow commit SHA: 1a055bb3f9e15bfe6c18c9afab0bc623aecc1c44

- **Changed**: Updated the support contact in the caller workflow to `support@pulseowl.dev`.
- **Changed**: Pinned `actions/checkout` to 7.0.1.
- **Changed**: Upgraded collector dependencies, including `glob` from 13 to 15 and `zod` from 4.3 to 4.6.

### [collector-v1.0.1] - 2025-11-17

Caller workflow commit SHA: 9ee56d8ea48494ab9ff364bb8cd230cbac77d0d4

- **Fixed**: The collector now sends an empty heartbeat request when there are no rules or files matched. This allows deleting dependencies if all related files were removed.
- **Added**: Added LICENSE file for Apache 2.0 License.

### [collector-v1.0.0] - 2025-09-17

Caller workflow commit SHA: f1fb94068e73adac95b70d72cccd8fe5b4fab31b

- **Added**: Initial release of the collector worflow with support for tracking mode `file_occurrence`.
