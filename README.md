# Haichi · GitHub

Repository for Haichi's organization-wide GitHub resources and public profile.

See the [organization profile](profile/README.md) for information about Haichi.

## Workflow templates

[Node 24 CI](workflow-templates/node24-ci.yml) is a GitHub Actions starter workflow for npm projects. From a repository's **Actions → New workflow** page, select **Node 24 CI with self-hosted fallback** to copy it into `.github/workflows/`. This is a template, not a workflow that runs in this repository or automatically applies to other repositories.

- **Shared CI implementation:** The template calls [`.github/workflows/node-ci.yml`](.github/workflows/node-ci.yml) using `@main`. That reusable workflow handles checkout, Node 24 setup, npm's seven-day release-age guard, installation, checks, and tests. Updating the shared workflow changes CI for all template consumers that still reference `@main`; use an exact reviewed commit SHA for stricter reproducibility.
- **Default runners:** `[self-hosted, linux]` (labels are case-insensitive, no architecture restriction).
- **Override:** Set the repository variable `CI_RUNNERS` to JSON, for example `"ubuntu-latest"` or `["self-hosted","linux"]`.
- **Fork pull requests:** Use GitHub-hosted runners regardless of the override, to avoid running fork code on persistent self-hosted machines.
- **Fallback:** A GitHub-hosted watchdog checks every five minutes and cancels a qualifying self-hosted CI run whose check job has remained queued for at least 30 minutes. It then dispatches a GitHub-hosted run against the original commit SHA. Scheduling is best-effort, not an exact 30-minute guarantee.
- **npm:** Node 24, `npm ci`, optional `check` and `test` scripts, and a verified seven-day `min-release-age` policy during CI.

**Limitations:** A `workflow_dispatch` replacement does **not** satisfy a required `pull_request` status check for the canceled run. Do not select this template unchanged where the CI check is mandatory for merging PRs; that needs a separately validated status-reporting solution. The watchdog also consumes GitHub-hosted Actions minutes and depends on scheduled workflows remaining enabled. Runner dispatch/cancellation has small unavoidable races and requires repository Actions write permission for the scheduled watchdog.

For security, do not give persistent privileged self-hosted runners access to untrusted same-repository PR code merely because the workflow excludes forks.

## Paseo CLI bootstrap (opt-in)

The [Linux installer](scripts/install-paseo.sh) provisions the official
`@getpaseo/cli` npm package without creating a daemon, service, provider
installation, or credentials. Run it from a reviewed repository checkout as a
dedicated, unprivileged user with Linux, Bash, Node.js 24+ and npm supporting
`min-release-age`:

```bash
bash scripts/install-paseo.sh
export PATH="$HOME/.local/bin:$PATH"
```

The default npm prefix is `$HOME/.local`; set `PASEO_INSTALL_PREFIX` to an
absolute user-writable prefix for a separate installation. The script resolves
the highest stable version at or below npm's `latest` tag that is at least seven
days old (respecting any stricter configured npm age), then installs that exact
version with the same npm release-age guard for dependencies. An unchanged or newer managed version is retained; an
intentional prerelease is not changed. A different or ambiguous installation is
reported rather than silently replaced. No shell profile changes are made.

Before updating, stop **all** daemons using the selected installation (including
foreground, service-managed and additional custom homes), and prevent them
from restarting until the upgrade completes. The script checks the default
Paseo home and the caller's `PASEO_HOME` if different, fails closed if either
cannot be confirmed stopped, and never starts or stops a daemon. This is not a
process supervisor or concurrency lock; run installers sequentially. If npm
fails mid-install, inspect the prefix before retrying; global npm installation
is not a transactional rollback mechanism. Preserve daemon state and credentials
separately from the package prefix.

Paseo provider installation and authentication, the dedicated service account,
persistent service setup, local-only listener/SSH access, quota verification,
and agent execution are separate operational work. Keep the GitHub Actions
runner identity and credentials separate. The installer does not perform those
operations or claim that a host or provider is usable. See
[Paseo bootstrap knowledge](knowledge/paseo-bootstrap.md).

## Dependency maintenance and versioning

Managed workflows pin external Actions to full 40-character upstream commit SHAs, with the exact published version in a comment. The hosted validation check inspects the parsed workflow and template `uses` references for these pins and comments; the starter's shared reusable-workflow `@main` call is the deliberate exception. This check does not establish upstream authenticity by itself.

Update dependencies in a reviewed PR: inspect the upstream release, its changes and compatibility/security implications; resolve its exact tag (peel annotated tags to the commit) in the canonical upstream repository and verify the full SHA. Change the reference and version comment together in every affected managed workflow. Run pin validation, relevant workflow and disposable-consumer checks, and OKF validation; review affected concept summaries and refresh their exact committed source blob pins. For the skill-sync workflow, verify the currently enrolled managed files and pending PRs are already reconciled before merging changes that trigger synchronization. Roll back a bad update with a reviewed revert or replacement using the previous verified SHA and matching comment, refreshing related knowledge pins and re-running checks. Do not substitute a mutable upstream tag.

The repository does not have a unified release version. Copied workflow templates are snapshots in the consumer's own commit history; synced skills and necessary relative dependencies are versioned by consumer Git history (manual pull commits or legacy push PRs); the generated pull lock records the exact last-applied source commit and content digests. Review and commit the declaration, generated lock and managed files together when using consumer Git history; the reviewed tool checkout can be pinned independently. Shared informational OKF knowledge links to current `main` by default, with exact commit snapshots optional. Reusable workflow compatibility version tags are deferred until an actual external caller, imminent incompatible interface change or consumer rollback need warrants them. Any future compatibility promise applies only to that executable workflow surface: use a moving plain major tag for compatible fixes and immutable exact releases only if separately authorized. Do not publish releases for routine changes to knowledge, skills or templates.

## Agent workflow

[Issue lifecycle](skills/issue-lifecycle/SKILL.md) is a portable, GitHub-native skill for research, Decision sub-issues, hierarchical planning, and independently verifiable implementation. Its [task-readiness reference](skills/issue-lifecycle/references/task-readiness.md) helps produce actionable leaves for less-capable agents.

Execution stops after one verified unit by default, or continues sequentially within an explicitly authorized issue scope (and beyond it only when expressly requested). This skill is **opt-in**: files under `skills/` are not inherited automatically by other GitHub repositories or agent hosts.

## Central main protection

[Decision #38](https://github.com/haichi-co/.github/issues/38) requires personal owner review in this central repository. [CODEOWNERS](.github/CODEOWNERS) designates `dddominikk` for every path, and [AGENTS.md](AGENTS.md) defines the agent operating boundary. The owner retains Admin; `agent-hachi` has a non-admin repository role (Maintain) here, independently of its role in other repositories. Agents open PRs and may merge as themselves only after the owner personally approves the current head and the required checks pass. Agent reviews are evidence, not the owner's approval. Agents must not approve, merge or bypass using the owner's credentials.

The desired main protection is versioned as two independent branch rulesets:

- [main-owner-review](.github/rulesets/main.json): one approving code-owner review; new reviewable commits dismiss stale approvals. Only the exact owner account (user ID 47727604) has PR-only bypass, reserved for the owner's own PR when self-approval is unavailable. The owner uses that bypass personally, only after CI passes.
- [main-integrity](.github/rulesets/main-integrity.json): no bypass actors; requires a PR, passing `verify` and `validate-okf` from GitHub Actions (integration ID 15368) on the latest base, and blocks force pushes and branch deletion. Both rulesets match exactly `refs/heads/main`. The review bypass cannot bypass integrity.

Both checks report on every PR targeting `main`, including profile-only or documentation-only changes and PRs retargeted to main. `verify` checks skill-sync and repository Admin reconciliation code/config without minting App tokens in PRs; `validate-okf` checks the knowledge, source pins and workflow pins. The reusable `node-ci.yml` is not a native check in this repository. Read-only PR verification is isolated by PR from the existing shared writer queue, so one PR cannot cancel a pending sync or another PR check. Push/schedule/dispatch remain supported, but synchronization authorization is governed by the reviewed sync policy described below.

The JSON files describe desired state; committing them does not activate GitHub rulesets. After the governance PR is personally approved and merged, verify both check contexts on a benign profile-only PR. With separate owner authorization, an administrator applies the exact reviewed JSON from `.github/rulesets/` using the repository ruleset API or import UI (review rule **and** integrity rule). First inspect existing rulesets/roles, stop on unexpected configuration, and do not broaden the bypass if GitHub rejects the exact User actor. Read back both active definitions and effective rules for `main`, confirm the machine user has no bypass or rule administration, then verify an agent-authored green PR without personal owner review cannot merge. Do not attempt destructive push/deletion tests. Record evidence in [#37](https://github.com/haichi-co/.github/issues/37). Ruleset edits, disabling, or rollback require separately authorized owner action; never remove protection to unblock a PR.

Main protection alone does not isolate repository-level Actions secrets. Repository writers can invoke branch workflows; the separately authorized skill-sync environment migration in [#39](https://github.com/haichi-co/.github/issues/39) must remove the legacy repository-level key before the credential boundary can be considered established. Neither policy protects against a compromised owner or previously exposed credentials. Do not copy these owner-specific rulesets into other repositories unchanged.

## Agent skill synchronization

The shared [v3 catalog](.github/skill-sync.json) is authoritative for both **manual consumer pull** (Decision #3; the supported distribution mechanism) and the legacy opt-in push implementation pending retirement. Manual pull needs only public Git read access, Node 24 and a local Git working tree; the consumer controls selection, synchronization and Git review. Never let both mechanisms write the same consumer skill.

To publish an additional skill, place the canonical files under `skills/<skill>/` and add its unique lowercase hyphenated ID, `source` of `skills/<skill>`, `destination` of `.agents/skills/<skill>`, explicit `managed_files` (including `SKILL.md`), and unique `opt_in_topic` starting with `haichi-skill-` to the shared catalog. Run `node src/skill-sync.ts --validate-config` before committing. Currently the catalog contains [issue-lifecycle](skills/issue-lifecycle/SKILL.md) and its supporting references; directories not in the catalog are not distributed by `all`.

### Manual consumer pull

**Get the tool and try it in a disposable repository.** Use a trusted, independently reviewed checkout of the tool, not code downloaded and executed from an arbitrary consumer declaration. The following POSIX-shell example is also a repeatable smoke test. Run it in a fresh directory with Node 24 and Git installed; the shown SHA is a reviewed implementation snapshot, not a moving executable reference. A real consumer uses its existing working tree instead of `git init`.

```bash
git clone --no-checkout https://github.com/haichi-co/.github.git haichi-skill-tools
git -C haichi-skill-tools checkout --detach bd06a65d10732036759df96a8529199b53942c2b
git -C haichi-skill-tools rev-parse HEAD
git init -b main haichi-skill-consumer
mkdir haichi-skill-consumer/.haichi
printf '%s\n' '{"skills":["issue-lifecycle"],"source":{"repository":"https://github.com/haichi-co/.github.git","ref":"bd06a65d10732036759df96a8529199b53942c2b"}}' > haichi-skill-consumer/.haichi/skills.json
node haichi-skill-tools/src/skill-pull.ts check haichi-skill-consumer
node haichi-skill-tools/src/skill-pull.ts sync haichi-skill-consumer
node haichi-skill-tools/src/skill-pull.ts check haichi-skill-consumer
node haichi-skill-tools/src/skill-pull.ts sync haichi-skill-consumer
git -C haichi-skill-consumer status --short
# Optional consumer-controlled stage and review (only these disposable paths).
git -C haichi-skill-consumer add -- .haichi/skills.json .haichi/skills.lock.json .agents/skills/issue-lifecycle
git -C haichi-skill-consumer diff --cached
```

Expected: first check reports three missing managed files, first sync installs them and creates `.haichi/skills.lock.json` at the exact source SHA, follow-up check reports three current files, repeat sync reports zero changes and unchanged lock. Only declaration, lock and selected skill appear in the staged diff. Native Windows is not yet verified; the smoke and filesystem-failure fixtures passed on Linux (Node 24), and the Bash example can be run in a Linux environment such as WSL2 on its Linux filesystem. The Node commands also accept an explicit consumer path, including quoted paths with spaces; omit that argument only when already in the consumer working directory.

**Declare selection:** create `.haichi/skills.json` in the consumer root. The catalog's [pure validator and resolver](src/skill-catalog.ts) recognizes flat named profiles (`core` currently includes `issue-lifecycle`) and explicit skills. Use any one of these JSON declarations:

| Intent | Declaration |
| --- | --- |
| One skill | `{"skills":["issue-lifecycle"]}` |
| Named profile | `{"profiles":["core"]}` |
| Mix explicit skills and profiles | `{"skills":["issue-lifecycle"],"profiles":["core"]}` |
| All current catalog entries | `{"profiles":["all"]}` |
| No skills | `{"skills":[]}` |
| Custom source/ref | `{"profiles":["core"],"source":{"repository":"https://github.com/haichi-co/.github.git","ref":"main"}}` |

Either selector array may be omitted; at least one must be present. Explicit empty selection enrolls none. Union and deduplication are deterministic. Profiles may gain or lose members as the catalog evolves; `all` follows current catalog membership, never arbitrary repository paths. Unknown IDs, malformed config and unsafe paths fail closed. Default source is the public canonical URL and branch `main`. Configurable source accepts public HTTPS Git URLs with a compatible catalog; bare refs denote branches, or use explicit `refs/heads/...`, `refs/tags/...` or a full commit SHA. Choose a moving branch for ongoing updates or a commit for reproducibility; changing URL/ref after adoption is an explicit ownership-reconciliation event, not a silent rebind. The tool checkout and skill source are independent: update the tool only to another reviewed commit, and inspect incoming skill text before letting an agent use it, even though the sync engine never executes it. No private-source access, App token or remote write password is required or tested.

For routine updates, run check, review reported changes, then run sync and review local tracked plus untracked files. The sync fetches again and reports the exact revision actually applied; a moving ref may advance between check and sync. Review the resulting Git diff and commit the declaration, generated lock and selected content using the consumer's normal process if desired. No central registry, enrollment topic, webhook or automatic consumer job is required.

**Manual read-only check (#76):** from a trusted local checkout of this repository, run `node src/skill-pull.ts check /path/to/consumer` with Node 24 and Git installed (or omit the consumer path to use the current directory). Declare the selection in that consumer first. The check fetches the configured public HTTPS Git ref into a temporary bare object store, resolves one exact commit, validates the catalog and reads only its selected managed text blobs. No App credentials, checkout of downloaded code, hooks, consumer writes or Git index changes are needed. It reports the commit, selected/added/removed skills and file statuses: missing (install candidate), matching but unowned, current, outdated, conflict (locally edited/deleted or nonmatching unowned), retired or deselected. Ordinary differences are reported successfully; invalid declarations, unsafe paths, invalid source/lock or failed fetch return nonzero.

The generated `.haichi/skills.lock.json` contract records schema `haichi-skill-lock/v1`, canonical source URL/ref and exact last-applied commit, resolved selection and per-owned-path skill ID and SHA-256 digest. Compare UTF-8 text with CRLF normalized to LF (BOM and lone CR preserved); reject invalid encoding, NUL, nonregular files, symlinks and case/path aliases. Changing the source URL or ref requires explicit ownership reconciliation. No lock is created or updated by check. Retired/deselected entries are reported, not pruned.

**Manual sync (#77):** run `node src/skill-pull.ts sync /path/to/consumer` from the same trusted checkout. The command resolves the selection at a single fetched source commit again; it installs missing managed files, updates only previously owned unchanged files, deliberately adopts matching preexisting files without rewriting them, and writes the generated lock after verifying content. Any selected-file conflict blocks the entire operation before writes; restore last-applied bytes or reconcile ownership explicitly, then check again. Unrelated dirty files are allowed. Deselected and retired files and their last ownership digests are retained, never deleted. Repeating sync with unchanged resolved selection and content does not rewrite files or lock merely because upstream advanced. New files copy exact source UTF-8 bytes with normal nonexecutable permissions; existing ordinary permissions are retained where supported, but file metadata/ACLs are not synchronized. Git index, commits, branches, PRs and unrelated files remain untouched; review and commit local changes through the consumer's usual process.

**Failure and recovery:** sync stages validated bytes, rechecks paths and observations, uses no-clobber installation (hard links on the destination filesystem) and per-file atomic replacement, and publishes the lock last. A local `.haichi/skills.syncing` directory prevents overlapping cooperating syncs. These are not multi-file transactions: an interrupted operation can leave installed files, empty created directories or private `.haichi-skill-stage-*` staging directories; ordinary failures attempt to restore prior updated bytes only if still safe, never delete files to recover. On error, review the reported paths and Git diff/untracked files; match the prior lock baselines, restore unchanged prior content if needed or manually reconcile; a retained matching unowned install can be adopted on the next explicit sync. If the guard remains, first ensure no sync is running, inspect the working tree and lock, and remove only verified leftover staging artifacts and the empty guard. Then rerun check before sync. Do not run sync concurrently with editors, other writers or checkout changes: path/identity checks narrow races but cannot provide an atomic compare-and-swap against arbitrary concurrent filesystem modifications. Filesystems lacking hard-link or atomic replacement support fail closed. No privileged remote credentials or automatic commits. See [#78](https://github.com/haichi-co/.github/issues/78) for the disposable public-HTTPS smoke and regression evidence.

### Transition an existing push consumer (plan only)

Historical handover guidance; the sole enrolled consumer has transitioned to pull and no consumers remain enrolled. Do not apply these steps to new consumers. Any rollback or new live cutover requires separate owner authorization.

1. Privately inventory enrolled repo/skill pairs, current default branches and managed content, active/queued writer runs, and pending PR heads/bases. Compare against an exact reviewed catalog revision; keep private metadata out of public issues/docs. Recheck immediately before authorized live changes.
2. Decide pending PR disposition: review and merge an appropriate exact-head push PR before handover, or separately authorize closing/superseding a stale one. Do not automatically merge, close or delete branches; no pending PR may later overwrite pull-managed files.
3. Remove **only that skill's** push enrollment topic with separate authorization; confirm it is gone, wait for in-flight or queued writers to settle, and verify no remaining writer/merge path to the affected files. Other enrollments remain untouched. A preview check may run before handover, but do not sync/adopt while push can write those paths.
4. Declare the consumer's selection and run check. Absent managed files may install; identical preexisting files can be deliberately adopted without rewriting; divergent unowned or modified/deleted owned files require explicit manual reconciliation before sync (preserve local customizations elsewhere or keep that skill deselected, not a force overwrite). Run sync, check for current/expected retained statuses, inspect lock provenance, review and commit using the consumer's normal process, then repeat no-op and confirm no pending push.
5. For rollback, stop pull sync and review the consumer's declaration, lock and relevant file history. Explicitly reconcile/relinquish pull ownership without automatically deleting skill files; verify the intended previous content and resolve pending PRs. Only after pull is no longer a writer, and with separate authorization, restore the former topic if appropriate and verify push behavior. Do not restore unreviewed content or recreate broad credential access.
6. Retire or disable the push service only after every intended live handover is verified and a separate owner-approved decision covers residual consumers, PRs, active runs, policy, App credentials and rollback. The separate retirement decision is [#88](https://github.com/haichi-co/.github/issues/88); track the staged work in [#87](https://github.com/haichi-co/.github/issues/87).

### Existing topic-based push service

Legacy push opt-in is per skill and repo via its catalog topic (for example `haichi-skill-issue-lifecycle`). Removing one topic stops future updates for that skill without deleting files or affecting other enrollments; in-flight runs and pending PRs require explicit handling as above. The reviewed policy now sets `enabled: false` ([#89](https://github.com/haichi-co/.github/issues/89)); token minting and target operations are gated off, while required verification remains. The workflow, credentials and protections are retained temporarily for staged retirement. Do not enroll new consumers or re-enable push; use manual pull instead. The sync never changes the target's `AGENTS.md` or unrelated skills.

The retained workflow runs on a GitHub-hosted runner after relevant `main` updates (including changes under any `skills/` directory), daily at **05:19 UTC**, or by manual dispatch (defaults to **dry-run**). When enabled (historical behavior), each enrolled repository-skill pair is compared against the default branch and its dedicated `haichi-skill-sync/<skill>` branch and PR. A matching default branch or pending PR makes **no writes**; otherwise the workflow creates or updates one reviewable PR per skill, with read-back verification. Unexpected edits fail closed. Approved PRs are merged by the repository's normal process; the workflow never auto-merges.

**Historical authentication and authorization (retained for retirement):** The existing organization-wide `haichi-skill-sync` GitHub App has **Contents: read/write** and **Pull requests: read/write**. Its intended protected environment is `skill-sync`, configured by the owner in this public central repository:

- Selected deployment branches/tags: one rule of type **branch**, pattern `main`; no tag rules, wildcards, PR refs, or broad protected-branches mode. Disable administrator bypass where supported; do not require per-deployment reviewers for scheduled sync.
- Environment variable `SKILL_SYNC_APP_CLIENT_ID`: the public App client ID, checked against the exact reviewed identifier.
- Environment secret `SKILL_SYNC_APP_PRIVATE_KEY`: the existing App private key (PEM), provisioned securely by the owner. No duplicate key at repository or organization level.

**Historical provisioning (do not provision or restore for retirement):** Prefer Doppler's `haichi-co` integration synced only to repository `haichi-co/.github`, environment `skill-sync`, using the stable secret name above. If synchronization fails, the owner can manually restore the key into that same protected environment from a secure recovery source; never use an unprotected repository or organization secret as a fallback. See [the OKF credential decision and recovery rationale](knowledge/skill-sync.md#credential-provisioning-and-recovery-decision) for the rejected broad sync, configuration ownership, and safe recovery procedure.

[Decision #50](https://github.com/haichi-co/.github/issues/50) selects [reviewed policy JSON](.github/skill-sync-policy.json) as the sole enable switch. A literal Actions variable (or boolean secret) can fall back to another scope; `vars` does not establish scope provenance and the built-in workflow token cannot read environment variables directly through the API. No extra PAT or App permission is introduced. The committed file has exactly three fields in canonical two-space JSON with a final newline: `enabled` and `dry_run_only` must be JSON booleans; `app_client_id` is the expected nonsecret App identifier. The runner validates the configured client ID against this value; a matching lower-scope fallback cannot change App identity, but scope isolation of the **key** must be verified independently. The legacy `SKILL_SYNC_ENABLED` variable has no authority in the new workflow.

- `enabled: false`: no App tokens or synchronization, including manual dispatch. Verification continues on all PRs and schedules.
- `enabled: true, dry_run_only: true`: only explicit manual dispatch with `dry_run: true` can mint tokens and preview; pushes, schedules and non-dry-run dispatches cannot.
- `enabled: true, dry_run_only: false`: normal sync on reviewed main, including the existing manual dry-run default.

The `sync` job depends on credential-free `verify`, declares `environment: skill-sync`, and runs only in this repository on `refs/heads/main` for push, schedule or manual dispatch. [The guard](src/skill-sync-policy.ts) rejects malformed/missing/ambiguous policy, wrong App identity or checkout/ref/event; using only the read-only workflow token, it checks the current main SHA before producing an authorization output. All token/discovery/sync steps require this output; authorization and current main are checked again before writer token minting and synchronization. Historical reruns on an old main SHA cannot authorize. This is a freshness check, not an atomic lock on main: an in-flight run may have passed its last check before a change, and already minted tokens are not instantaneously revoked just by changing the flag.

**Historical staged migration (#39):** The initial policy was disabled. The following records the original activation procedure, not authorization to re-enable. Do not merge the migration PR until the owner separately authorizes and configures the exact main-only environment and stages the key/client ID. Snapshot enrolled targets, pending PRs and active runs; pause/cancel active or queued runs only with owner authorization if needed. After the owner-approved merge, prove the disabled job skips every App token and target step, and verify the environment boundary using only a benign dummy/non-secret probe on non-main branch/tag refs. Remove the legacy repository key and both old repository variables only with separate explicit owner authorization and after verifying the protected replacement is ready; verify no repo/org duplicate by metadata, never extract or display secrets. If the original credential is unavailable, stop for owner-approved key rotation; do not export the existing secret. Then use a reviewed change to enable dry-run-only mode, explicitly dispatch the main dry run, verify token scope/results and unchanged target state, and only after successful evidence use another approved change to enable normal synchronization. Avoid enabling when the environment, role, visibility, or main protection is not as documented. This source change does not by itself activate any environment or migrate any credentials.

**Disable/recover (historical):** Change `enabled` to false through a reviewed PR. Any rollback now requires a new owner-approved decision; never automatically re-enable. For an urgent stop, separately authorized owner administration must cancel active/queued runs and restrict environment deployments (or remove access to the key with a secure recovery plan); canceling runs and stale-head checks are needed because the config change alone does not stop in-flight operations. Recover using a reviewed policy and the protected environment only; never restore a repository-level key, broaden branch/tag policies or bypass review. Recovery of a potentially exposed key requires separate rotation/revocation authorization. Keep #37 main rulesets and #38 owner/non-admin machine boundary intact. The public Free repo must remain public for these environment protections to apply.

With synchronization enabled, the workflow first mints an organization-wide **read-only** token to discover opted-in repository-skill pairs (including private repositories) from topics. It derives the unique repository union from that validated plan and mints a separate **read/write token restricted to those discovered repositories**; zero matches skips the writer token entirely. Before every write, the specific skill enrollment and repository identity are rechecked. Unexpected missing topic metadata or repository identity fails closed. Adding a repository to the organization-wide App installation alone does not enroll it. The workflow never executes target-repository code, and does not change repository-specific agent instructions or other workflows. Scheduled workflows in public repositories can be disabled by GitHub after extended inactivity; check their enabled status periodically.

## Machine-user repository Admin reconciliation

[Task #41](https://github.com/haichi-co/.github/issues/41) defines eventual Admin access for the designated machine account on active organization repositories, excluding central `.github` by name and immutable ID. The [reviewed configuration](.github/repo-admin-reconcile.json) starts disabled and unbound; the [dispatch workflow](.github/workflows/reconcile-repo-admin.yml) defaults to dry-run and has no schedule until live acceptance. The existing credential-free `verify` check tests the reconciler. Already-Admin, archived and disabled repositories need no write; no organization base-role changes or automatic downgrades.

[Decision #57](https://github.com/haichi-co/.github/issues/57) selects a dedicated private all-repository App for automatic future repository coverage. The reconciler uses read-only discovery and exact single-repository Admin tokens, never a central writer token. The raw App key can still mint a central Admin-capable token, so an owner-created main-only environment `repo-admin-reconcile`, separately scoped Doppler config or same-environment owner provisioning, and protected main are mandatory. Source alone does not provision them. Follow the [provisioning, verification, recovery and cross-org adoption rationale](knowledge/repository-admin-reconciliation.md); live App/role/credential changes and schedule activation require separate owner authorization. Do not copy local deployment identities or credentials to a different organization unchanged.

## Shared knowledge (OKF v0.3)

The public [Haichi shared GitHub knowledge](https://github.com/haichi-co/.github/blob/main/knowledge/index.md) bundle describes the shared skills, workflows, onboarding and security resources. Its concepts link to the canonical source files rather than duplicating their instructions.

To opt in, open the consuming repository's existing README or another owner-maintained documentation entry point and add this Markdown link once, through the repository's normal review process:

```markdown
[Haichi shared GitHub knowledge](https://github.com/haichi-co/.github/blob/main/knowledge/index.md)
```

Follow the index to the relevant concept and its canonical source. Reading it requires public GitHub access, not a GitHub App credential or an enrollment topic. This is deliberate human/agent discovery, not automatic discovery or installation by every agent host. If a link is unavailable, report that limitation and use a previously reviewed revision if available; do not invent guidance or implicitly execute fetched artifacts.

Link to moving `main` by default to receive centrally reviewed corrections without updating the consumer. When an exact snapshot is needed, replace `main` in the link with the full commit SHA; resolve linked canonical sources at that same reviewed revision for strict historical reproduction. GitHub Releases are not required. Central source mappings and blob pins are validated in CI; a consumer need not install the validator, adopt OKF or change its own specification layout. Consumer-local OKF is independently optional (the generic validator is separate from this repository's coverage policy).

Canonical executable or instruction sources govern their behavior; the consuming repository retains authority over its own requirements, instructions, knowledge and specifications. Skill sync remains independent: it copies actual opted-in skill files and necessary relative dependencies, not the shared knowledge bundle. To opt out of shared knowledge, remove only the link. No managed files, topics, workflows or unrelated local documentation need to change.

## Post-merge branch cleanup

For repositories using disposable same-repository PR head branches, prefer GitHub's native [automatic head-branch deletion](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-the-automatic-deletion-of-branches). A repository Admin enables **Settings → General → Pull Requests → Automatically delete head branches**, or sets `delete_branch_on_merge: true` through the repository API. This is a per-repository setting, not inherited from this repository or synchronized as a skill. No Actions workflow, App permission expansion, or shared credential is needed. Adopt explicitly per repository; never apply to unrelated repositories. Review the setting and verify protected/default and persistent branches first. Disable it to stop future automatic cleanup.

Use unique, disposable topic branches, do not reuse them or push additional work after merge, and protect persistent/release branches against deletion. Do not enable this setting for repositories that rely on long-lived or stacked PR head branches without separately reviewing that workflow: GitHub can retarget PRs that use a deleted head as their base. Forks have their own setting and authorization boundary; this policy does not enable or delete branches in forks. Native cleanup concerns newly merged PRs, not a sweep of pre-existing or closed-unmerged branches. Verify adoption with a harmless merged same-repository PR and read back the setting and resulting refs; never test by deleting a protected branch.

### Historical branch audit and cleanup

Keep historical cleanup a separate, read-only preview followed by specifically authorized deletion, not a scheduled writer:

- Inventory current remote branch names and exact SHAs, effective branch protections, all relevant PRs (including their heads **and bases**), and the current default branch. Exclude default, protected, persistent/release branches, forks, and any branch referenced by an open PR or with incomplete/ambiguous metadata.
- Require a same-repository merged PR targeting the current default branch whose recorded head SHA exactly matches the current branch. Verify the merge result remains reachable from the default branch and that the branch head is an ancestor of it. For a squash merge, where head ancestry is absent, separately verify that reconstructing the merge against its recorded first parent produces exactly the merged commit's tree without conflicts; otherwise report only. Closed-unmerged, advanced, or unverified branches are report-only.
- Present each candidate as an exact branch name, SHA, PR number, and verification result. Only delete a specifically approved candidate after repeating the checks and verifying the ref has not advanced. Use an exact expected-SHA conditional ref deletion (a Git deletion with an explicit lease, not a force update of any branch); an unconditional REST delete after a read cannot guarantee that a concurrently advanced ref is preserved. If safe conditional deletion is unavailable, or concurrent PR activity cannot be ruled out, stop rather than automate deletion. Never delete an unapproved ref or bypass branch protection. Re-read refs and record results; a missing candidate is already clean.
- GitHub can restore the head of a closed PR from the PR page where supported. Retain the exact reviewed branch SHA and PR link as recovery evidence; restoration requires the same repository's authorization. Never recreate or overwrite a branch that has since been reused.

See [#40](https://github.com/haichi-co/.github/issues/40) for central adoption and the historical audit. No custom CI is needed for routine merged-branch deletion; revisit only if an evidenced gap warrants it.

## Repository scaffolding

[Baseline `.gitignore`](templates/base.gitignore) excludes Node dependencies, local `.env` files (while allowing `.env.example` and `.env.sample`), and common operating-system files. Copy it into a new repository's root as `.gitignore`, or incorporate it into repository provisioning.

GitHub does **not** automatically inherit `.gitignore` files from the organization's `.github` repository; this file is an opt-in starter, not an organization-wide enforced default.
