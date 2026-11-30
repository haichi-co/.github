import { strict as assert } from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, chmod, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { DEFAULT_SKILL_SOURCE, type SkillSource } from './skill-catalog.ts';
import {
  canonicalConsumerRoot, formatPlan, formatSync, LOCK_PATH, normalizeText, parseLock, planSkillPull,
  readLocalText, runSnapshotGit, serializeLock, syncSkillPull, validateLock, withGitSnapshot,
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
  const fetchedBefore = tempDirs.length;
  const applied = await syncSkillPull(a, fixture);
  assert.equal(tempDirs.length, fetchedBefore + 1);
  assert.equal(applied.lock.source.commit, first);
  assert.equal(await readFile(join(a, target('alpha')), 'utf8'), 'old\n');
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

const guardPath = '.haichi/skills.syncing';
const readLock = async (root: string) => parseLock((await readFile(join(root, LOCK_PATH), 'utf8')).replace(/\r\n/g, '\n'));
async function absent(root: string, path: string) { await assert.rejects(access(join(root, path)), { code: 'ENOENT' }); }
async function ensureNoTemps(root: string) {
  const walk = async (path: string) => {
    for (const item of await readdir(path, { withFileTypes: true })) {
      assert(!item.name.startsWith('.haichi-skill-stage-') && item.name !== 'skills.syncing', `Temporary state remains: ${item.name}`);
      if (item.isDirectory() && item.name !== '.git') await walk(join(path, item.name));
    }
  };
  await walk(root);
}
test('explicit sync installs union and all selections, stores exact provenance, and no-ops on unrelated upstream commits', async t => {
  const catalog = manifest([entry('alpha'), entry('beta'), entry('gamma')], { core: ['beta'] });
  const blobs = { 'skills/alpha/SKILL.md': raw('alpha\n'), 'skills/beta/SKILL.md': raw('beta\r\n'), 'skills/gamma/SKILL.md': raw('gamma\r\r\n') };
  const root = await consumer(t, { skills: ['alpha'], profiles: ['core'] });
  const index = await readFile(join(root, '.git/index'));
  await put(root, 'local.txt', 'dirty unrelated\n');
  await put(root, '.github/workflows/unrelated.yml', 'untouched\n');
  let calls = 0;
  const snapshot: SnapshotProvider = (source, use) => { calls++; return provider(catalog, blobs, shaA)(source, use); };
  const first = await syncSkillPull(root, snapshot);
  assert.equal(calls, 1);
  assert.deepEqual(first.installed, [target('alpha'), target('beta')]);
  assert.deepEqual(first.lock.selected, ['alpha', 'beta']);
  assert.equal(first.lock.source.commit, shaA);
  assert.equal(await readFile(join(root, target('beta')), 'utf8'), 'beta\r\n');
  assert.match(formatSync(first), /Installed: 2; updated: 0; adopted: 0/);
  assert.deepEqual(await readLock(root), first.lock);
  assert((await planSkillPull(root, snapshot)).files.every(file => file.status === 'current'));
  const previous = await inventory(root);
  const priorStat = await lstat(join(root, LOCK_PATH));
  const next = await syncSkillPull(root, provider(catalog, blobs, shaB));
  assert(!next.lockChanged);
  assert.equal(next.lock.source.commit, shaA);
  assert.deepEqual(await inventory(root), previous);
  const afterStat = await lstat(join(root, LOCK_PATH));
  assert.equal(afterStat.ino, priorStat.ino);
  assert.equal(afterStat.mtimeMs, priorStat.mtimeMs);
  await put(root, selectionPath, JSON.stringify({ profiles: ['all'] }));
  const all = await syncSkillPull(root, provider(catalog, blobs, shaB));
  assert.deepEqual(all.installed, [target('gamma')]);
  assert.equal(all.lock.source.commit, shaB);
  assert.deepEqual(all.lock.selected, ['alpha', 'beta', 'gamma']);
  assert.equal(await readFile(join(root, target('gamma')), 'utf8'), 'gamma\r\r\n');
  assert((await planSkillPull(root, provider(catalog, blobs, shaB))).files.every(f => f.status === 'current'));
  assert.equal(await readFile(join(root, 'AGENTS.md'), 'utf8'), 'unrelated\n');
  assert.equal(await readFile(join(root, 'local.txt'), 'utf8'), 'dirty unrelated\n');
  assert.equal(await readFile(join(root, '.github/workflows/unrelated.yml'), 'utf8'), 'untouched\n');
  assert.deepEqual(await readFile(join(root, '.git/index')), index);
  await ensureNoTemps(root);
});

test('sync deliberately adopts matching CRLF, updates baseline, retains retirement/deselection and adds profile members', async t => {
  const root = await consumer(t);
  const old = manifest([entry('alpha', ['SKILL.md', 'old.md']), entry('beta'), entry('gone')], { core: ['alpha', 'beta', 'gone'] });
  const oldBlobs = { 'skills/alpha/SKILL.md': raw('old\n'), 'skills/alpha/old.md': raw('retire\n'),
    'skills/beta/SKILL.md': raw('beta\n'), 'skills/gone/SKILL.md': raw('gone\n') };
  await put(root, target('alpha'), 'old\r\n');
  const inode = (await lstat(join(root, target('alpha')))).ino;
  const first = await syncSkillPull(root, provider(old, oldBlobs, shaA));
  assert.deepEqual(first.adopted, [target('alpha')]);
  assert.equal((await lstat(join(root, target('alpha')))).ino, inode);
  assert.equal(await readFile(join(root, target('alpha')), 'utf8'), 'old\r\n');
  const next = manifest([entry('alpha'), entry('beta'), entry('delta')], { core: ['alpha', 'delta'] });
  const nextBlobs = { 'skills/alpha/SKILL.md': raw('new\n'), 'skills/delta/SKILL.md': raw('delta\n') };
  await put(root, target('beta'), 'local deselected content\n');
  await put(root, target('alpha', 'old.md'), 'local retired content\n');
  const result = await syncSkillPull(root, provider(next, nextBlobs, shaB));
  assert.deepEqual(result.updated, [target('alpha')]);
  assert.deepEqual(result.installed, [target('delta')]);
  assert.deepEqual(result.plan.removed, ['beta', 'gone']);
  assert.deepEqual(result.lock.selected, ['alpha', 'delta']);
  assert.equal(result.lock.files.length, 5);
  assert.equal(result.lock.files.find(f => f.path === target('beta'))?.digest, sha('beta\n'));
  assert.equal(await readFile(join(root, target('beta')), 'utf8'), 'local deselected content\n');
  assert.equal(await readFile(join(root, target('alpha', 'old.md')), 'utf8'), 'local retired content\n');
  assert.equal(await readFile(join(root, target('gone')), 'utf8'), 'gone\n');
  const inventoryBefore = await inventory(root);
  assert(!(await syncSkillPull(root, provider(next, nextBlobs, shaB))).lockChanged);
  assert.deepEqual(await inventory(root), inventoryBefore);
  await ensureNoTemps(root);
});

test('all unresolved conflicts refuse entire sync before any writes; source mismatch and path aliases also fail closed', async t => {
  const root = await consumer(t);
  const beforeManifest = manifest([entry('alpha'), entry('beta')], { core: ['alpha', 'beta'] });
  await syncSkillPull(root, provider(beforeManifest, { 'skills/alpha/SKILL.md': raw('a\n'), 'skills/beta/SKILL.md': raw('b\n') }, shaA));
  await put(root, target('alpha'), 'locally edited\n');
  await unlink(join(root, target('beta')));
  await put(root, target('delta'), 'unowned conflict\n');
  const next = manifest([entry('alpha'), entry('beta'), entry('delta'), entry('epsilon')], { core: ['alpha', 'beta', 'delta', 'epsilon'] });
  const expected = { 'skills/alpha/SKILL.md': raw('new a\n'), 'skills/beta/SKILL.md': raw('new b\n'),
    'skills/delta/SKILL.md': raw('delta\n'), 'skills/epsilon/SKILL.md': raw('epsilon\n') };
  const original = await inventory(root);
  await assert.rejects(syncSkillPull(root, provider(next, expected)), error => {
    const text = String(error);
    assert.match(text, /owned_modified/);
    assert.match(text, /owned_missing/);
    assert.match(text, /unowned_nonmatching/);
    return true;
  });
  assert.deepEqual(await inventory(root), original);
  await absent(root, target('epsilon'));
  await put(root, selectionPath, JSON.stringify({ profiles: ['core'], source: { ...DEFAULT_SKILL_SOURCE, ref: 'other' } }));
  const sourceMismatch = await inventory(root);
  await assert.rejects(syncSkillPull(root, provider(next, expected)), /source differs/);
  assert.deepEqual(await inventory(root), sourceMismatch);
  const other = await consumer(t);
  await put(other, '.Agents/local.txt', 'unrelated\n');
  const alias = await inventory(other);
  await assert.rejects(syncSkillPull(other, provider(manifest(), { 'skills/alpha/SKILL.md': raw('a\n') })), /Case-aliased/);
  assert.deepEqual(await inventory(other), alias);
});

test('drift after planning but before apply is detected without any managed mutation', async t => {
  const root = await consumer(t);
  const initial = await inventory(root);
  const changing: SnapshotProvider = async (_source, use) => use({ commit: shaA, async readBlob(path) {
    if (path === '.github/skill-sync.json') return raw(JSON.stringify(manifest()));
    await put(root, selectionPath, JSON.stringify({ skills: [] })); // Source callback simulates a separate editor.
    return raw('a\n');
  } });
  await assert.rejects(syncSkillPull(root, changing), /Consumer state changed since check: .haichi\/skills.json/);
  const after = await inventory(root);
  delete initial[selectionPath]; delete after[selectionPath];
  assert.deepEqual(after, initial);
  await absent(root, LOCK_PATH);
  await ensureNoTemps(root);
});

test('ordinary I/O failure during update rolls back previous bytes and mode; leaves old lock and unrelated index intact', async t => {
  const root = await consumer(t);
  const catalog = manifest([entry('alpha'), entry('beta')], { core: ['alpha', 'beta'] });
  const oldSource = provider(catalog, { 'skills/alpha/SKILL.md': raw('old a\r\n'), 'skills/beta/SKILL.md': raw('old b\n') }, shaA);
  await syncSkillPull(root, oldSource);
  if (process.platform !== 'win32') await chmod(join(root, target('alpha')), 0o640);
  const before = await inventory(root);
  const oldMode = (await lstat(join(root, target('alpha')))).mode & 0o777;
  const newSource = provider(catalog, { 'skills/alpha/SKILL.md': raw('new a\n'), 'skills/beta/SKILL.md': raw('new b\n') }, shaB);
  await assert.rejects(syncSkillPull(root, newSource, { async beforePublish(path) {
    if (path === target('beta')) throw Object.assign(new Error('fixture I/O failure'), { code: 'EIO' });
  } }), /Restored prior bytes: .agents\/skills\/alpha\/SKILL.md/);
  assert.deepEqual(await inventory(root), before);
  assert.equal((await lstat(join(root, target('alpha')))).mode & 0o777, oldMode);
  assert.equal((await readLock(root)).source.commit, shaA);
  await ensureNoTemps(root);
});

test('drift during publication is not clobbered, including user changes to already-written content', async t => {
  const root = await consumer(t);
  const catalog = manifest([entry('alpha'), entry('beta')], { core: ['alpha', 'beta'] });
  await syncSkillPull(root, provider(catalog, { 'skills/alpha/SKILL.md': raw('a\n'), 'skills/beta/SKILL.md': raw('b\n') }, shaA));
  const lockBefore = await readFile(join(root, LOCK_PATH));
  const source = provider(catalog, { 'skills/alpha/SKILL.md': raw('new a\n'), 'skills/beta/SKILL.md': raw('new b\n') }, shaB);
  await assert.rejects(syncSkillPull(root, source, { async beforePublish(path) {
    if (path === target('beta')) {
      await put(root, target('alpha'), 'edited after publish\n');
      await put(root, target('beta'), 'edited before publish\n');
    }
  } }), /Could not safely restore .agents\/skills\/alpha\/SKILL.md/);
  assert.equal(await readFile(join(root, target('alpha')), 'utf8'), 'edited after publish\n');
  assert.equal(await readFile(join(root, target('beta')), 'utf8'), 'edited before publish\n');
  assert.deepEqual(await readFile(join(root, LOCK_PATH)), lockBefore);
  await ensureNoTemps(root);
});

test('lock publication failure retains installs for explicit adoption; another run or stale guard refuses before mutation', async t => {
  const root = await consumer(t);
  const source = provider(manifest(), { 'skills/alpha/SKILL.md': raw('a\n') });
  const index = await readFile(join(root, '.git/index'));
  await assert.rejects(syncSkillPull(root, source, { async beforePublish(path) {
    if (path === target('alpha')) await assert.rejects(syncSkillPull(root, source), /Another sync or interrupted sync guard/);
    if (path === LOCK_PATH) throw new Error('fixture lock publication failure');
  } }), /Installed file retained: .agents\/skills\/alpha\/SKILL.md/);
  assert.equal(await readFile(join(root, target('alpha')), 'utf8'), 'a\n');
  await absent(root, LOCK_PATH);
  await ensureNoTemps(root);
  assert.equal((await planSkillPull(root, source)).files[0].status, 'matching_unowned');
  assert.deepEqual((await syncSkillPull(root, source)).adopted, [target('alpha')]);
  assert.deepEqual(await readFile(join(root, '.git/index')), index);
  await mkdir(join(root, guardPath));
  const before = await inventory(root);
  await assert.rejects(syncSkillPull(root, source), /Another sync or interrupted sync guard/);
  assert.deepEqual(await inventory(root), before);
});

test('revalidate staged bytes and reject parent replacement with a symlink without writing outside consumer', async t => {
  const root = await consumer(t);
  const source = provider(manifest(), { 'skills/alpha/SKILL.md': raw('alpha\n') });
  await assert.rejects(syncSkillPull(root, source, { async beforePublish(path) {
    const parent = dirname(join(root, path));
    const stage = (await readdir(parent)).find(name => name.startsWith('.haichi-skill-stage-'))!;
    await writeFile(join(parent, stage, 'content'), 'other\n');
  } }), /Staged bytes changed/);
  await absent(root, target('alpha'));
  await absent(root, LOCK_PATH);
  await ensureNoTemps(root);
  // Symlink creation on Windows may require developer mode; hosted Linux runs this case.
  if (process.platform === 'win32') return;
  const outside = await temp(t);
  await put(outside, 'SKILL.md', 'outside\n');
  await assert.rejects(syncSkillPull(root, source, { async beforePublish(path) {
    const parent = dirname(join(root, path));
    await rename(parent, parent + '-moved');
    await symlink(outside, parent, 'dir');
  } }), /Consumer directory|Unsafe consumer directory/);
  assert.equal(await readFile(join(outside, 'SKILL.md'), 'utf8'), 'outside\n');
  assert.deepEqual(await readdir(outside), ['SKILL.md']);
  await absent(root, LOCK_PATH);
});

test('abrupt interruption after content publication never advances lock; stale guard is explicit', async t => {
  const root = await consumer(t);
  const source = provider(manifest(), { 'skills/alpha/SKILL.md': raw('a\n') }, shaA);
  const idx = await readFile(join(root, '.git/index'));
  const script = `
    import { syncSkillPull, LOCK_PATH } from './src/skill-pull.ts';
    const root = process.argv[1];
    const catalog = ${JSON.stringify(manifest())};
    const provider = async (_source, use) => use({commit: '${shaA}', async readBlob(path) {
      return {mode:'100644',bytes:Buffer.from(path === '.github/skill-sync.json' ? JSON.stringify(catalog) : 'a\\n')};
    }});
    await syncSkillPull(root, provider, {async beforePublish(path){ if(path === LOCK_PATH) process.exit(91); }});
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '--eval', script, root], { encoding: 'utf8' });
  assert.equal(result.status, 91, result.stderr);
  assert.equal(await readFile(join(root, target('alpha')), 'utf8'), 'a\n');
  await absent(root, LOCK_PATH);
  assert((await lstat(join(root, guardPath))).isDirectory());
  assert.deepEqual(await readFile(join(root, '.git/index')), idx);
  assert.equal((await planSkillPull(root, source)).files[0].status, 'matching_unowned');
  await assert.rejects(syncSkillPull(root, source), /Another sync or interrupted sync guard/);
});

test('explicit empty selection writes only initial provenance and repeated sync is a no-op', async t => {
  const root = await consumer(t, { skills: [] });
  const source = provider(manifest(), {});
  const result = await syncSkillPull(root, source);
  assert(result.lockChanged);
  assert.deepEqual(result.lock.selected, []);
  assert.deepEqual(result.lock.files, []);
  await absent(root, '.agents');
  const before = await inventory(root);
  assert(!(await syncSkillPull(root, source)).lockChanged);
  assert.deepEqual(await inventory(root), before);
  await ensureNoTemps(root);
});

test('actual filesystem permission failure does not advance lock or overwrite blocked file', async t => {
  if (process.platform === 'win32' || process.getuid?.() === 0) {
    t.skip('POSIX non-root permission semantics required');
    return;
  }
  const root = await consumer(t);
  const catalog = manifest([entry('alpha'), entry('beta')], { core: ['alpha', 'beta'] });
  const old = provider(catalog, { 'skills/alpha/SKILL.md': raw('a\n'), 'skills/beta/SKILL.md': raw('b\n') }, shaA);
  await syncSkillPull(root, old);
  const beforeLock = await readFile(join(root, LOCK_PATH));
  const index = await readFile(join(root, '.git/index'));
  const blocked = dirname(join(root, target('beta')));
  try {
    const newer = provider(catalog, { 'skills/alpha/SKILL.md': raw('A\n'), 'skills/beta/SKILL.md': raw('B\n') }, shaB);
    await assert.rejects(syncSkillPull(root, newer, { async beforePublish(path) {
      if (path === target('beta')) await chmod(blocked, 0o500);
    } }), /Synchronization failed:.*EACCES|Synchronization failed:.*EPERM/s);
    assert.equal(await readFile(join(root, target('alpha')), 'utf8'), 'a\n');
    assert.equal(await readFile(join(root, target('beta')), 'utf8'), 'b\n');
    assert.deepEqual(await readFile(join(root, LOCK_PATH)), beforeLock);
    assert.deepEqual(await readFile(join(root, '.git/index')), index);
  } finally { await chmod(blocked, 0o700); }
});
