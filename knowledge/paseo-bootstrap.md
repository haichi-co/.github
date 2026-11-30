---
type: Reference
title: "Paseo CLI bootstrap"
description: "Opt-in Linux Paseo installer, version policy, safety boundaries, and offline verification."
sources:
  - resource: "https://github.com/haichi-co/.github/blob/main/scripts/install-paseo.sh"
    x-haichi-git-blob: "b9e663a6b7e0da2250ff8067466a96fc303a3644"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/paseo/installer.test.mts"
    x-haichi-git-blob: "b78998c3e4c809981ab99535ea38af33f71df490"
---

# Paseo CLI bootstrap

[Paseo](https://github.com/getpaseo/paseo) provides a remote daemon, CLI, SDK and
MCP orchestration surface for provider CLIs. The installer in
[`scripts/install-paseo.sh`](https://github.com/haichi-co/.github/blob/main/scripts/install-paseo.sh)
is independent of the OpenCode-specific runtime, GitHub Actions runner pool and
portable PDSE skill. It does not implement a new agent harness.

- Run explicitly as a non-root Linux user with Bash, Node 24+ and npm supporting
  the seven-day release-age guard. The default npm prefix is `$HOME/.local`;
  `PASEO_INSTALL_PREFIX` selects a different absolute, user-controlled prefix.
- Resolve the highest published stable version no greater than the registry's
  latest tag and at least seven days old (or a stricter npm policy). Install the exact version, retain the
  npm dependency age guard, and verify package identity, linked executable and
  the CLI version command. Retain newer or prerelease installs.
  The metadata parser accepts an object or a singleton array of one object
  (as observed with npm 12.2.1); empty, multiple, nested or invalid responses
  fail closed. An ambiguous existing executable or missing metadata fails closed.
- The script will not start, configure, stop or restart a daemon. Quiesce all
  daemons using the selected prefix before upgrading; the local status checks
  cover the default and selected caller home, not every possible custom service
  or a concurrent start. Run serially. No automatic rollback or privilege
  escalation; inspect the prefix if npm fails.
- Provider CLIs, account sign-in, tokens, quota verification, service identity,
  systemd startup, Tailscale/SSH access, resource ceilings and security isolation
  are separate operational concerns. Do not mix the GitHub Actions runner's
  credentials with Paseo's. Worktrees alone do not provide the blinded
  input-only isolation required by PDSE #72.
- The source [offline tests](https://github.com/haichi-co/.github/blob/main/tests/paseo/installer.test.mts)
  use fake npm/CLI and temporary homes; run
  `node --test tests/paseo/installer.test.mts`. The required hosted
  validation workflow runs them without installing the real package or invoking
  a model. Host-specific live deployment is not implied by passing these tests.

Upstream references: [headless installation](https://paseo.sh/docs),
[CLI commands](https://paseo.sh/docs/cli), and
[daemon configuration](https://paseo.sh/docs/configuration). The installer
contract and acceptance are tracked by [#85](https://github.com/haichi-co/.github/issues/85).
