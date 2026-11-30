import { strict as assert } from 'node:assert';
import test from 'node:test';
import { CONSUMER_SELECTION_PATH, DEFAULT_SKILL_SOURCE, resolveSelection, validateManifest, validateSelection } from './skill-catalog.ts';
import { discoverTargets, type Api } from './skill-sync.ts';

const entry = (skill: string) => ({
  skill, source: `skills/${skill}`, destination: `.agents/skills/${skill}`,
  managed_files: ['SKILL.md', 'references/guide.md'], opt_in_topic: `haichi-skill-${skill}`,
});
const raw = { schema: 'haichi-skill-sync/v3', owner: 'haichi-co', skills: [entry('zeta'), entry('alpha'), entry('beta')] };
const catalog = validateManifest({ ...raw, profiles: { core: ['alpha', 'beta'], review: ['beta', 'zeta'], empty: [] } });
const ids = (selection: unknown, manifest = catalog) => resolveSelection(manifest, validateSelection(selection)).map(e => e.skill);

test('legacy manifests and the additive profiles map remain compatible', () => {
  assert.equal(validateManifest(raw).profiles, undefined);
  assert.deepEqual(catalog.profiles, { core: ['alpha', 'beta'], review: ['beta', 'zeta'], empty: [] });
  assert.deepEqual(catalog.skills, validateManifest(raw).skills);
  assert.equal(CONSUMER_SELECTION_PATH, '.haichi/skills.json');
});

test('selection unions individuals and flat profiles, deduplicated in deterministic order', () => {
  assert.deepEqual(ids({ skills: ['zeta', 'alpha', 'zeta'] }), ['alpha', 'zeta']);
  assert.deepEqual(ids({ profiles: ['review', 'core', 'core'], skills: ['zeta'] }), ['alpha', 'beta', 'zeta']);
  assert.deepEqual(ids({ profiles: ['all'] }), ['alpha', 'beta', 'zeta']);
  assert.deepEqual(ids({ profiles: [] }), []);
  assert.deepEqual(ids({ skills: [], profiles: [] }), []);
  assert.deepEqual(ids({ profiles: ['empty'] }), []);
  assert.deepEqual(ids({ profiles: ['all'] }, validateManifest(raw)), ['alpha', 'beta', 'zeta']);
});

test('all resolves dynamically, but unknown selections never implicitly enroll', () => {
  assert.deepEqual(ids({ profiles: ['all'] }, validateManifest({ ...raw, skills: [...raw.skills, entry('delta')] })), ['alpha', 'beta', 'delta', 'zeta']);
  for (const selection of [{ skills: ['all'] }, { skills: ['missing'], profiles: ['all'] },
    { profiles: ['unknown', 'all'] }, { profiles: ['constructor'] }, { profiles: ['core'] }]) {
    assert.throws(() => ids(selection, validateManifest(raw)), /Unknown skill|Unknown profile/);
  }
});

test('catalog validates profiles and rejects unsafe managed paths', () => {
  for (const profiles of [null, [], { all: ['alpha'] }, { 'Bad Name': ['alpha'] }, { core: 'alpha' },
    { core: ['unknown'] }, { core: [['alpha']] }, { core: ['alpha', 'alpha'] }, { core: ['core'] }]) {
    assert.throws(() => validateManifest({ ...raw, profiles }));
  }
  for (const skill of ['all', 'con', 'NUL', '../escape']) {
    assert.throws(() => validateManifest({ ...raw, skills: [entry(skill)] }), /Invalid skill/);
  }
  for (const managed_files of [
    ['SKILL.md', 'foo/../bad'], ['SKILL.md', 'x/NUL.txt'], ['SKILL.md', 'x/a.'],
    ['SKILL.md', 'Scripts/a.md', 'scripts/b.md'], ['SKILL.md', 'x', 'x/y'],
    ['SKILL.md', 'x/A.md', 'x/a.md'],
  ]) {
    assert.throws(() => validateManifest({ ...raw, skills: [{ ...entry('alpha'), managed_files }] }));
  }
});

test('consumer declaration must explicitly select skills or profiles and reject unknown fields and types', () => {
  for (const raw of [null, [], {}, { source: DEFAULT_SKILL_SOURCE }, { skills: 'alpha' }, { profiles: null },
    { skills: ['Alpha'] }, { profiles: ['../escape'] }, { skills: [1] }, { skills: [], extra: true },
    { skills: [], source: null }]) assert.throws(() => validateSelection(raw));
  assert.deepEqual(validateSelection({ skills: ['alpha'] }), { skills: ['alpha'], profiles: [], source: DEFAULT_SKILL_SOURCE });
  assert.equal(validateSelection({ profiles: [] }).source.repository, 'https://github.com/haichi-co/.github.git');
});

test('source only accepts credential-free HTTPS Git URLs and bounded unambiguous refs', () => {
  const repository = 'https://example.org/team/repo.git';
  for (const ref of ['main', 'release/next', 'refs/heads/dev', 'refs/tags/v1', 'a'.repeat(40)]) {
    assert.deepEqual(validateSelection({ profiles: [], source: { repository, ref } }).source, { repository, ref });
  }
  for (const url of ['http://host/repo', 'file:///repo', 'git@host:repo', 'https://token@host/repo',
    'https://host/repo?secret=abc', 'https://host/repo#main', 'https://host/', 'https:///repo',
    'https://host/repo\\evil', 'https://host/repo with space']) {
    assert.throws(() => validateSelection({ skills: [], source: { repository: url, ref: 'main' } }));
  }
  for (const ref of ['', '-option', 'main~1', 'main..other', 'main:refs/heads/foo', 'main@{1}', 'main*',
    'foo//bar', 'foo/.bar', 'foo.lock', 'foo.', 'refs/pull/1/head', 'refs/tags/', 'a b', '@']) {
    assert.throws(() => validateSelection({ skills: [], source: { repository, ref } }));
  }
});

test('profiles do not enroll repositories in the existing push workflow', async () => {
  const api = { async call() {
    return [
      { full_name: 'haichi-co/no-topics', owner: { login: 'haichi-co' }, topics: [], archived: false },
      { full_name: 'haichi-co/tagged', owner: { login: 'haichi-co' }, topics: ['haichi-skill-zeta'], archived: false },
    ];
  } } as unknown as Api;
  assert.deepEqual(await discoverTargets(api, catalog), [{ repository: 'tagged', skill: 'zeta' }]);
  assert.deepEqual(await discoverTargets(api, catalog), await discoverTargets(api, validateManifest(raw)));
});
