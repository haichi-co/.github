import { strict as assert } from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { DEFAULT_SKILL_SOURCE, type SkillSource } from './skill-catalog.ts';
import {
  canonicalConsumerRoot, formatPlan, LOCK_PATH, normalizeText, parseLock, planSkillPull,
  readLocalText, runSnapshotGit, serializeLock, validateLock, withGitSnapshot,
  type GitBlob, type GitRunner, type SkillLock, type SnapshotProvider,
} from './skill-pull.ts';

const shaA = 'a'.repeat(40), shaB = 'b'.repeat(40);
const selectionPath = '.haichi/skills.json';
const target = (skill: string, file = 'SKILL.md') => `.agents/skills/${skill}/${file}`;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const entry = (skill: string, files = ['SKILL.md']) => ({
  skill, source: `skills/${skill}`, destination: `.agents/skills/${skill}`,
  managed_files: files, opt_in_topic: `haichi-skill-${skill}`,
});
const manifest = (skills = [entry('alpha')], profiles = { core: ['alpha'] }) =>
  ({ schema: 'haichi-skill-sync/v3', owner: 'haichi-co', skills, profiles });
const raw = (text: string): GitBlob => ({ mode: '100644', bytes: Buffer.from(text) });
const owned = (skill: string, file: string, text: string) => ({ skill, path: target(skill, file), digest: sha(text) });
const lock = (files: SkillLock['files'], selected = ['alpha'], source: SkillSource = DEFAULT_SKILL_SOURCE): SkillLock =>
  ({ schema: 'haichi-skill-lock/v1', source: { ...source, commit: shaA }, selected, files });
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'buffer', env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
async function temp(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'haichi-pull-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}
async function put(root: string, path: string, data: string | Uint8Array) {
  const full = join(root, ...path.split('/'));
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, data);
}
async function consumer(t: TestContext, config: unknown = { profiles: ['core'] }) {
  const root = await temp(t);
  git(root, 'init', '-b', 'main');
  await put(root, selectionPath, JSON.stringify(config) + '\n');
  await put(root, 'AGENTS.md', 'unrelated\n');
  await put(root, 'local.txt', 'tracked\n');
  git(root, 'add', '.');
  git(root, '-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'consumer');
  return root;
}
async function inventory(root: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  async function walk(path: string) {
    for (const item of await readdir(join(root, path), { withFileTypes: true })) {
      if (item.name === '.git' && !path) continue;
      const name = path ? `${path}/${item.name}` : item.name;
      if (item.isDirectory()) await walk(name);
      else if (item.isFile()) files[name] = (await readFile(join(root, name))).toString('base64');
    }
  }
  await walk('');
  files['.git/index'] = (await readFile(join(root, '.git', 'index'))).toString('base64');
  return files;
}
function provider(catalog: ReturnType<typeof manifest>, blobs: Record<string, GitBlob>, commit = shaB): SnapshotProvider {
  return async (_source, use) => use({ commit, async readBlob(path) {
    if (path === '.github/skill-sync.json') return raw(JSON.stringify(catalog));
    assert(Object.hasOwn(blobs, path), `Unexpected snapshot path: ${path}`);
    return blobs[path];
  } });
}

test('read-only check distinguishes fresh/matching files and explicit none; leaves working tree and index unchanged', async t => {
  const root = await consumer(t);
  const source = provider(manifest(), { 'skills/alpha/SKILL.md': raw('alpha\n') });
  const before = await inventory(root);
  const initial = await planSkillPull(root, source);
  assert.deepEqual(initial.selected, ['alpha']);
  assert.deepEqual(initial.added, ['alpha']);
  assert.equal(initial.files[0].status, 'missing');
  assert.equal(initial.lockObservation.kind, 'missing');
  assert.match(formatPlan(initial), /missing: .agents\/skills\/alpha\/SKILL.md/);
  assert.deepEqual(initial, await planSkillPull(root, source));
  assert.deepEqual(await inventory(root), before);
  await put(root, target('alpha'), 'alpha\r\n');
  const matching = await planSkillPull(root, source);
  assert.equal(matching.files[0].status, 'matching_unowned');
  assert.deepEqual(matching.files[0].observed, { kind: 'file', digest: sha('alpha\n'), rawDigest: sha('alpha\r\n') });
  await put(root, selectionPath, JSON.stringify({ skills: [] }));
  assert.deepEqual((await planSkillPull(root, source)).files, []);
  assert.deepEqual((await planSkillPull(root, source)).selected, []);
});

test('plan reports all updates, local conflicts, profile additions, retirement and deselection', async t => {
  const root = await consumer(t);
  const old = lock([
    owned('alpha', 'SKILL.md', 'old\n'),
    owned('alpha', 'current.md', 'same\n'),
    owned('alpha', 'edited.md', 'old\n'),
    owned('alpha', 'deleted.md', 'old\n'),
    owned('alpha', 'retired.md', 'retired\n'),
    owned('beta', 'SKILL.md', 'beta\n'),
    owned('gone', 'SKILL.md', 'gone\n'),
  ], ['alpha', 'beta', 'gone']);
  await put(root, LOCK_PATH, serializeLock(old).replace(/\n/g, '\r\n'));
  for (const [path, text] of [
    [target('alpha'), 'old\r\n'], [target('alpha', 'current.md'), 'same\n'],
    [target('alpha', 'edited.md'), 'mine\n'], [target('alpha', 'retired.md'), 'retired\n'],
    [target('beta'), 'beta\n'], [target('gone'), 'gone\n'], [target('delta'), 'local unrelated\n'],
  ]) await put(root, path, text);
  const cat = manifest([entry('alpha', ['SKILL.md', 'current.md', 'edited.md', 'deleted.md', 'new.md']), entry('beta'), entry('delta')], { core: ['alpha', 'delta'] });
  const source = provider(cat, {
    'skills/alpha/SKILL.md': raw('new\n'), 'skills/alpha/current.md': raw('same\n'),
    'skills/alpha/edited.md': raw('new\n'), 'skills/alpha/deleted.md': raw('new\n'),
    'skills/alpha/new.md': raw('new file\n'), 'skills/delta/SKILL.md': raw('delta\n'),
  });
  const before = await inventory(root);
  const plan = await planSkillPull(root, source);
  assert.deepEqual(plan.selected, ['alpha', 'delta']);
  assert.deepEqual(plan.added, ['delta']);
  assert.deepEqual(plan.removed, ['beta', 'gone']);
  assert.deepEqual(Object.fromEntries(plan.files.map(f => [f.path, f.conflict ?? f.status])), {
    [target('alpha')]: 'outdated', [target('alpha', 'current.md')]: 'current',
    [target('alpha', 'edited.md')]: 'owned_modified', [target('alpha', 'deleted.md')]: 'owned_missing',
    [target('alpha', 'retired.md')]: 'retired', [target('alpha', 'new.md')]: 'missing',
    [target('beta')]: 'deselected', [target('gone')]: 'retired', [target('delta')]: 'unowned_nonmatching',
  });
  assert.equal(plan.files.filter(f => f.status === 'conflict').length, 3);
  assert.equal(plan.files.find(f => f.path === target('alpha'))?.expected?.digest, sha('new\n'));
  assert.deepEqual(plan.previousLock, validateLock(old));
  assert.deepEqual(await inventory(root), before);
});

test('lock schema rejects unsafe ownership, aliasing, unknown keys, invalid identities and duplicate JSON keys', () => {
  const valid = lock([owned('alpha', 'SKILL.md', 'one\n')]);
  assert.deepEqual(parseLock(serializeLock(valid)), validateLock(valid));
  for (const raw of [
    { ...valid, extra: true }, { ...valid, schema: 'v2' }, { ...valid, selected: ['alpha', 'alpha'] },
    { ...valid, source: { ...valid.source, commit: 'main' } },
    { ...valid, files: [{ ...valid.files[0], path: '.haichi/skills.json' }] },
    { ...valid, files: [{ ...valid.files[0], path: '.agents/skills/alpha/../beta/SKILL.md' }] },
    { ...valid, files: [{ ...valid.files[0], path: target('beta') }] },
    { ...valid, files: [{ ...valid.files[0], digest: 'wrong' }] },
    { ...valid, files: [valid.files[0], owned('alpha', 'skill.md', '')] },
    { ...valid, files: [owned('alpha', 'ref', ''), owned('alpha', 'ref/more', '')] },
    { ...valid, files: [owned('alpha', 'Ref/a', ''), owned('alpha', 'ref/b', '')] },
  ]) assert.throws(() => validateLock(raw));
  assert.throws(() => parseLock(serializeLock(valid).replace('"schema":', '"schema":"ignored","schema":')), /Noncanonical/);
  assert.throws(() => parseLock(JSON.stringify(valid)), /Noncanonical/);
});

test('missing selection, malformed selection and source identity changes fail before fetch', async t => {
  const root = await consumer(t);
  const deny: SnapshotProvider = async () => { assert.fail('unexpected fetch'); };
  await rm(join(root, selectionPath));
  await assert.rejects(planSkillPull(root, deny), /Missing .haichi\/skills.json/);
  await put(root, selectionPath, JSON.stringify({ profiles: [], source: { repository: 'file:///tmp/repo', ref: 'main' } }));
  await assert.rejects(planSkillPull(root, deny), /HTTPS/);
  await put(root, selectionPath, JSON.stringify({ profiles: ['core'] }));
  await put(root, LOCK_PATH, serializeLock(lock([], [], { ...DEFAULT_SKILL_SOURCE, ref: 'other' })));
  await assert.rejects(planSkillPull(root, deny), /source differs/);
});

test('local containment rejects case aliases, nonregular files and symlink ancestors', async t => {
  const root = await consumer(t);
  const source = provider(manifest(), { 'skills/alpha/SKILL.md': raw('alpha\n') });
  await put(root, '.agents/skills/alpha/skill.md', 'alias');
  await assert.rejects(planSkillPull(root, source), /Case-aliased/);
  await rm(join(root, '.agents'), { recursive: true });
  await mkdir(join(root, target('alpha')), { recursive: true });
  await assert.rejects(planSkillPull(root, source), /not a regular file/);
  await rm(join(root, '.agents'), { recursive: true });
  await put(root, '.agents', 'not directory');
  await assert.rejects(planSkillPull(root, source), /Non-directory/);
  await rm(join(root, '.agents'));
  const outside = await temp(t);
  await put(outside, 'skills/alpha/SKILL.md', 'outside\n');
  try { await symlink(outside, join(root, '.agents'), process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'EPERM') { t.diagnostic('symlink creation unavailable'); return; } throw error; }
  await assert.rejects(planSkillPull(root, source), /Linked consumer path/);
  assert.equal(await readFile(join(outside, 'skills/alpha/SKILL.md'), 'utf8'), 'outside\n');
  await assert.rejects(readLocalText(await canonicalConsumerRoot(root), '.git/config'), /Unsafe consumer path/);
});

test('invalid source blobs, invalid UTF-8 and exact commit mismatch fail without touching consumer state', async t => {
  const root = await consumer(t);
  const before = await inventory(root);
  const path = 'skills/alpha/SKILL.md';
  for (const blob of [
    { mode: '120000', bytes: Buffer.from('/outside') } as unknown as GitBlob,
    { mode: '100644', bytes: Uint8Array.from([0xff]) } as GitBlob,
    raw('binary\0data'), raw(''),
  ]) await assert.rejects(planSkillPull(root, provider(manifest(), { [path]: blob })));
  assert.deepEqual(await inventory(root), before);
  await put(root, selectionPath, JSON.stringify({ profiles: ['core'], source: { ...DEFAULT_SKILL_SOURCE, ref: shaA } }));
  await assert.rejects(planSkillPull(root, provider(manifest(), { [path]: raw('alpha\n') })), /mismatches/);
  assert.equal(normalizeText(Buffer.from('a\r\nb\rc'), 'test'), 'a\nb\rc');
});

test('actual Git fixture fetch resolves one immutable source snapshot even if branch changes mid-operation', async t => {
  const repo = await temp(t);
  git(repo, 'init', '-b', 'main');
  await put(repo, '.github/skill-sync.json', JSON.stringify(manifest()));
  await put(repo, 'skills/alpha/SKILL.md', 'old\n');
  git(repo, 'add', '.'); git(repo, '-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'old');
  const first = git(repo, 'rev-parse', 'HEAD').toString().trim();
  git(repo, '-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'tag', '-a', 'fixture-v1', '-m', 'original snapshot');
  await put(repo, '.github/skill-sync.json', JSON.stringify(manifest([entry('alpha'), entry('beta')], { core: ['beta'] })));
  await put(repo, 'skills/alpha/SKILL.md', 'changed\n');
  await put(repo, 'skills/beta/SKILL.md', 'beta\n');
  git(repo, 'add', '.'); git(repo, '-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'new');
  const second = git(repo, 'rev-parse', 'HEAD').toString().trim();
  git(repo, 'update-ref', 'refs/heads/main', first, second);
  const tempDirs: string[] = [];
  const run: GitRunner = async (cwd, args) => {
    if (args[0] === 'init') tempDirs.push(cwd);
    if (args[0] === 'fetch') {
      assert.equal(args[args.length - 2], DEFAULT_SKILL_SOURCE.repository);
      const result = git(cwd, '-c', 'protocol.file.allow=always', ...args.slice(0, -2), repo, args.at(-1)!);
      git(repo, 'update-ref', 'refs/heads/main', second);
      return result;
    }
    return runSnapshotGit(cwd, args);
  };
  const fixture: SnapshotProvider = (source, use) => withGitSnapshot(source, use, run);
  const a = await consumer(t), b = await consumer(t);
  const beforeA = await inventory(a), beforeB = await inventory(b);
  const old = await planSkillPull(a, fixture);
  const next = await planSkillPull(b, fixture);
  assert.equal(old.source.commit, first);
  assert.equal(old.files[0].expected?.text, 'old\n');
  assert.deepEqual(old.selected, ['alpha']);
  assert.equal(next.source.commit, second);
  assert.equal(next.files[0].expected?.text, 'beta\n');
  assert.deepEqual(next.selected, ['beta']);
  assert.deepEqual(await inventory(a), beforeA);
  assert.deepEqual(await inventory(b), beforeB);
  for (const dir of tempDirs) await assert.rejects(access(dir), { code: 'ENOENT' });
  await put(a, selectionPath, JSON.stringify({ profiles: ['core'], source: { ...DEFAULT_SKILL_SOURCE, ref: first } }));
  assert.equal((await planSkillPull(a, fixture)).source.commit, first);
  await put(a, selectionPath, JSON.stringify({ profiles: ['core'], source: { ...DEFAULT_SKILL_SOURCE, ref: 'refs/tags/fixture-v1' } }));
  assert.equal((await planSkillPull(a, fixture)).source.commit, first);
  // Real Git tree symlink: its link target must not be read as text.
  git(repo, 'update-index', '--cacheinfo', '120000', git(repo, 'hash-object', '-w', 'skills/beta/SKILL.md').toString().trim(), 'skills/beta/SKILL.md');
  git(repo, '-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'unsafe symlink');
  const unsafe = git(repo, 'rev-parse', 'HEAD').toString().trim();
  await put(b, selectionPath, JSON.stringify({ profiles: ['core'], source: { ...DEFAULT_SKILL_SOURCE, ref: unsafe } }));
  const beforeUnsafe = await inventory(b);
  await assert.rejects(planSkillPull(b, fixture), /Missing or nonregular source file/);
  assert.deepEqual(await inventory(b), beforeUnsafe);
  for (const dir of tempDirs) await assert.rejects(access(dir), { code: 'ENOENT' });
});

test('source fetch failure cleans temporary Git storage and returns a clear failure', async () => {
  let directory: string | undefined;
  const run: GitRunner = async (cwd, args) => {
    directory = cwd;
    if (args[0] === 'fetch') throw new Error('simulated Git fetch failure');
    return git(cwd, ...args);
  };
  await assert.rejects(withGitSnapshot(DEFAULT_SKILL_SOURCE, async () => assert.fail('snapshot not available'), run), /fetch failure/);
  assert(directory);
  await assert.rejects(access(directory), { code: 'ENOENT' });
});

test('CLI reports missing declaration with nonzero exit and does not create files', async t => {
  const root = await temp(t);
  const result = spawnSync(process.execPath, ['src/skill-pull.ts', 'check', root], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing .haichi\/skills.json/);
  assert.deepEqual(await readdir(root), []);
});
