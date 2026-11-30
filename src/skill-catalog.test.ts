import { strict as assert } from 'node:assert';
import test from 'node:test';
import { CONSUMER_SELECTION_PATH, DEFAULT_SKILL_SOURCE, resolveSelection, validateManifest, validateSelection } from './skill-catalog.ts';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeText } from './skill-pull.ts';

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

test('legacy v3 topic metadata remains required for older pull tools, not enrollment', () => {
  for (const opt_in_topic of [undefined, '', 'other-topic', 'haichi-skill-BAD']) {
    assert.throws(() => validateManifest({ ...raw, skills: [{ ...entry('alpha'), opt_in_topic }] }));
  }
  assert.throws(() => validateManifest({ ...raw, skills: [entry('alpha'), { ...entry('beta'), opt_in_topic: 'haichi-skill-alpha' }] }));
  assert.deepEqual(ids({ profiles: ['all'] }), ['alpha', 'beta', 'zeta']);
});

test('committed catalog and all canonical managed text files are valid and regular', () => {
  const root = process.cwd();
  function readRegular(path: string) {
    let current = root;
    const parts = path.split('/');
    for (const [i, part] of parts.entries()) {
      const matches = readdirSync(current).filter(name => name.toLowerCase() === part.toLowerCase());
      assert.deepEqual(matches, [part], 'Missing or case-aliased canonical path: ' + path);
      current = join(current, part);
      const stat = lstatSync(current);
      assert.ok(i === parts.length - 1 ? stat.isFile() : stat.isDirectory(), 'Nonregular or linked canonical path: ' + path);
    }
    const text = normalizeText(readFileSync(current), path);
    assert.ok(text.length > 0, 'Empty canonical file: ' + path);
    return text;
  }
  const manifest = validateManifest(JSON.parse(readRegular('.github/skill-sync.json')));
  for (const skill of manifest.skills) {
    for (const file of skill.managed_files) readRegular(skill.source + '/' + file);
  }
});
