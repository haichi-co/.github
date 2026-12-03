import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const decisionsPath = 'skills/issue-lifecycle/references/decisions.md';

function filesUnder(path: string): string[] {
  return readdirSync(join(root, path), { withFileTypes: true }).flatMap(entry => {
    const child = `${path}/${entry.name}`;
    return entry.isDirectory() ? filesUnder(child) : [child];
  });
}

test('Decision issue rule is canonical, complete, and linked by the lifecycle skill', () => {
  const decisions = read(decisionsPath);
  const skill = read('skills/issue-lifecycle/SKILL.md');

  for (const phrase of [
    'Decision: <option>',
    'Every assignee must concur.',
    'Decidable by: @user[, @user]',
    'Each identity acts only as itself.',
    'Reversing a completed decision requires reopening',
  ]) assert.ok(decisions.includes(phrase), `missing canonical decision rule: ${phrase}`);
  assert.match(skill, /\[GitHub Decision issue mechanism\]\(references\/decisions\.md\)/);
});

test('Decision issue rule is not duplicated outside its canonical reference', () => {
  const signatures = ['Decision: <option>', 'Every assignee must concur.', 'Decidable by: @user[, @user]'];
  const paths = ['AGENTS.md', ...filesUnder('skills').filter(path => path !== decisionsPath), ...filesUnder('.github/ISSUE_TEMPLATE')];
  for (const path of paths) {
    const content = read(path);
    for (const signature of signatures)
      assert.equal(content.includes(signature), false, `${signature} must live only in ${decisionsPath}; found in ${path}`);
  }
});

const delegationPath = 'skills/issue-lifecycle/references/delegation.md';

test('delegated authority is canonical, bounded, and linked at execution and review', () => {
  const delegation = read(delegationPath);
  const skill = read('skills/issue-lifecycle/SKILL.md');
  for (const phrase of [
    'owner-issued assignment of a bounded issue to a non-owner contributor',
    'without routine owner reapproval',
    'assignment actor/history',
    'if provenance or authority cannot be established, stop',
    'self-assignment of an ordinary issue',
    'Assignment alone is not permission',
    "cannot override a child's explicit restrictions",
    'Revocation or reassignment ends the previous assignment',
    'Re-read live assignment provenance',
    'incremental-mode instruction',
    '[Decision mechanism](decisions.md) unchanged',
    'participation only, not a new execution or review grant',
    'genuine independent GitHub approving review of the exact current PR head',
    'PR authors cannot independently approve their own PRs',
    'stale-review requirements, branch protections, CODEOWNERS',
    'any stronger owner-only review gate intact',
    'Never bypass it, borrow another identity',
  ]) assert.ok(delegation.includes(phrase), `missing delegation safeguard: ${phrase}`);
  assert.match(skill, /\[assignment-based delegation\]\(references\/delegation\.md\)/);
  assert.match(skill, /\[delegated review contract\]\(references\/delegation\.md\)/);
  assert.match(skill, /existing policies and approval gates first/);
  assert.doesNotMatch(delegation, /dddominikk|agent-hachi|haichi-co/);
  const catalog = JSON.parse(read('.github/skill-sync.json'));
  const entry = catalog.skills.find((item: { skill: string }) => item.skill === 'issue-lifecycle');
  assert.ok(entry?.managed_files.includes('references/delegation.md'));
  assert.ok(entry?.managed_files.includes('references/decisions.md'));
  const knowledge = read('knowledge/issue-lifecycle.md');
  assert.ok(knowledge.includes('/blob/main/' + delegationPath));
  assert.ok(knowledge.includes('/blob/main/AGENTS.md'));
  assert.match(read('AGENTS.md'), /personally reviews and approves the exact current PR head/);
});

test('delegation reference includes positive, negative, and exception scenarios', () => {
  // These are textual contract fixtures, not a GitHub authorization engine.
  const cases: Record<string, string> = {
    'Owner-assigned pre-approved task': 'without another owner confirmation',
    'Explicit decision-discretion remit': 'only material alternatives expressly inside the remit',
    'Sole delegated decider': 'without an extra owner vote',
    'Mixed-assignee quorum or restriction': 'stop on missing concurrence or disagreement',
    'Owner-reserved decision': 'does not override it',
    'Self-assignment or unauthorized assignment': 'no new execution or review grant',
    'Revoked or reassigned grant': 'stop relying on the former grant',
    'Scope escalation': 'obtain separately authorized scope',
    'PR author is the assignee': 'Self-verification only',
    'Eligible independent review': 'fulfill all remaining merge gates',
    'Stronger central owner-review exception': 'wait for personal owner approval and required native checks',
  };
  const delegation = read(delegationPath);
  for (const [scenario, outcome] of Object.entries(cases)) {
    const row = delegation.split('\n').find(line => line.startsWith(`| ${scenario} |`));
    assert.ok(row?.includes(outcome), `missing or weakened contract case: ${scenario}`);
  }
});

test('discussion screening is linked at required transitions and distributed with the skill', () => {
  const skill = read('skills/issue-lifecycle/SKILL.md');
  const reference = 'references/discussion-screening.md';
  const link = `[discussion screening](${reference})`;
  // Guard against accidentally dropping a transition link or shipping a dangling reference.
  for (const [heading, expectedLinks] of [
    ['Source of truth and scope', 1],
    ['Research and decision phase', 1],
    ['Execution', 2],
    ['Completion and handoff', 1],
  ] as const) {
    const section = skill.split(`## ${heading}\n`)[1]?.split('\n## ')[0];
    assert.ok(section, `missing lifecycle section: ${heading}`);
    assert.ok(section.split(link).length - 1 >= expectedLinks, `missing screening links in ${heading}`);
  }
  const path = `skills/issue-lifecycle/${reference}`;
  assert.ok(read(path).trim());
  const catalog = JSON.parse(read('.github/skill-sync.json'));
  const entry = catalog.skills.find((item: { skill: string }) => item.skill === 'issue-lifecycle');
  assert.ok(entry?.managed_files.includes(reference));
  assert.ok(read('knowledge/issue-lifecycle.md').includes('/blob/main/' + path));
});

test('native planning-status lifecycle is portable, evidence-backed, and bounded', () => {
  const skill = read('skills/issue-lifecycle/SKILL.md');
  const readiness = read('skills/issue-lifecycle/references/task-readiness.md');
  for (const phrase of [
    '### Native planning status',
    'read the scoped issue before a meaningful transition',
    'then read back the result',
    'Do not hard-code organization-specific IDs',
    'Status neither authorizes work nor overrides dependencies',
    'approved or merged partial change returns to **In progress**',
    'auto-closed by a linked PR, explicitly reopen it',
    'never bulk-reclassify a backlog',
  ]) assert.ok(skill.includes(phrase), `missing planning-status safeguard: ${phrase}`);
  for (const phrase of [
    'Native planning status:',
    'Status reconciliation at handoff',
    'A merged PR alone does not prove Done',
    'Preserve a parent\'s actual state',
  ]) assert.ok(readiness.includes(phrase), `missing readiness status safeguard: ${phrase}`);
  assert.ok(read('knowledge/issue-lifecycle.md').includes('/blob/main/skills/issue-lifecycle/SKILL.md'));
});
