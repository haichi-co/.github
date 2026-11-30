// Consumer skill planning and explicit local application. Source content is data, never executable.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { link, lstat, mkdir, mkdtemp, open, readdir, realpath, rename, rm, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import type { Stats } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import {
  CONSUMER_SELECTION_PATH, isSkillId, isManagedRelativePath, resolveSelection, validateManifest, validateSelection, validateSource,
  type SkillSource,
} from './skill-catalog.ts';

export const LOCK_PATH = '.haichi/skills.lock.json';
const CATALOG_PATH = '.github/skill-sync.json';
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const COMMIT = /^[0-9a-f]{40}$/;
const DIGEST = /^[0-9a-f]{64}$/;
const exec = promisify(execFile);

function assert(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
function object(value: unknown, label: string): Record<string, unknown> {
  assert(value !== null && typeof value === 'object' && !Array.isArray(value), `Invalid ${label}`);
  return value as Record<string, unknown>;
}
function exact(value: Record<string, unknown>, keys: string[], label: string) {
  assert(Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)), `Invalid ${label} fields`);
}

export type ResolvedSource = SkillSource & { commit: string };
export type OwnedFile = { skill: string; path: string; digest: string };
export type SkillLock = {
  schema: 'haichi-skill-lock/v1';
  source: ResolvedSource;
  selected: string[];
  files: OwnedFile[];
};

export function isOwnedPath(path: unknown, skill: unknown): path is string {
  if (typeof path !== 'string' || !isSkillId(skill)) return false;
  const prefix = `.agents/skills/${skill}/`;
  return path.startsWith(prefix) && isManagedRelativePath(path.slice(prefix.length));
}

// Reject both path/file overlap and different spellings of a case-insensitive ancestor.
function assertPathSet(paths: readonly string[]) {
  const names = new Set<string>();
  const prefixes = new Map<string, string>();
  for (const path of paths) {
    const name = path.toLowerCase();
    assert(![...names].some(p => p === name || p.startsWith(name + '/') || name.startsWith(p + '/')),
      `Duplicate or overlapping managed path: ${path}`);
    names.add(name);
    const parts = path.split('/');
    for (let i = 1; i <= parts.length; i++) {
      const prefix = parts.slice(0, i).join('/');
      const key = prefix.toLowerCase();
      assert(!prefixes.has(key) || prefixes.get(key) === prefix, `Case-aliased managed path: ${path}`);
      prefixes.set(key, prefix);
    }
  }
}

function digest(bytes: string | Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** UTF-8 text only, CRLF normalized to LF; preserve lone CR and BOM as content. */
export function normalizeText(bytes: Uint8Array, label: string): string {
  assert(bytes.length <= MAX_FILE_BYTES, `File too large: ${label}`);
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { throw new Error(`Not valid UTF-8: ${label}`); }
  assert(!text.includes('\0'), `NUL byte in text: ${label}`);
  return text.replace(/\r\n/g, '\n');
}

export function validateLock(raw: unknown): SkillLock {
  const value = object(raw, 'skill lock');
  exact(value, ['schema', 'source', 'selected', 'files'], 'skill lock');
  assert(value.schema === 'haichi-skill-lock/v1', 'Unsupported skill lock schema');
  const source = object(value.source, 'lock source');
  exact(source, ['repository', 'ref', 'commit'], 'lock source');
  const identity = validateSource({ repository: source.repository, ref: source.ref });
  assert(typeof source.commit === 'string' && COMMIT.test(source.commit), 'Invalid lock commit');
  assert(Array.isArray(value.selected), 'Invalid lock selection');
  const selected: string[] = [];
  for (const id of value.selected) {
    assert(isSkillId(id) && !selected.includes(id), 'Invalid or duplicate lock skill');
    selected.push(id);
  }
  assert(Array.isArray(value.files), 'Invalid lock files');
  const files: OwnedFile[] = [];
  for (const raw of value.files) {
    const file = object(raw, 'lock file');
    exact(file, ['skill', 'path', 'digest'], 'lock file');
    assert(isSkillId(file.skill) && isOwnedPath(file.path, file.skill), 'Unsafe owned file path');
    assert(typeof file.digest === 'string' && DIGEST.test(file.digest), 'Invalid owned file digest');
    files.push({ skill: file.skill, path: file.path, digest: file.digest });
  }
  assertPathSet(files.map(file => file.path));
  return {
    schema: 'haichi-skill-lock/v1', source: { ...identity, commit: source.commit },
    selected: selected.sort(), files: files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0),
  };
}

// A generated lock has a canonical encoding; malformed/duplicate JSON keys cannot
// silently replace ownership entries. CRLF checkout conversion is tolerated.
export function serializeLock(lock: SkillLock): string {
  return JSON.stringify(validateLock(lock), null, 2) + '\n';
}
export function parseLock(text: string): SkillLock {
  const lock = validateLock(JSON.parse(text));
  assert(serializeLock(lock) === text, 'Noncanonical skill lock; reconcile generated state explicitly');
  return lock;
}

export type FileObservation =
  | { kind: 'missing' }
  | { kind: 'file'; digest: string; rawDigest: string };
type LocalText =
  | { observation: { kind: 'missing' } }
  | { observation: { kind: 'file'; digest: string; rawDigest: string }; text: string; bytes: Buffer; stat: Stats };

export async function canonicalConsumerRoot(root: string): Promise<string> {
  const path = resolve(root);
  assert((await lstat(path)).isDirectory(), 'Consumer root must be a real directory');
  return realpath(path);
}

function isAllowedLocalPath(path: string): boolean {
  if (path === CONSUMER_SELECTION_PATH || path === LOCK_PATH) return true;
  return isOwnedPath(path, path.split('/')[2]);
}

/** No casing aliases, symlinks, junctions, or non-directory ancestors. */
async function locateLocalPath(root: string, path: string) {
  assert(isAllowedLocalPath(path), `Unsafe consumer path: ${path}`);
  const parts = path.split('/');
  await checkedDirectory(root);
  let current = root;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const matches = (await readdir(current)).filter(name => name.toLowerCase() === part.toLowerCase());
    if (!matches.length) return null;
    assert(matches.length === 1 && matches[0] === part, `Case-aliased consumer path: ${path}`);
    current = join(current, part);
    const stat = await lstat(current);
    assert(!stat.isSymbolicLink() && await realpath(current) === current, `Linked consumer path: ${path}`);
    if (i === parts.length - 1) {
      assert(stat.isFile(), `Consumer path is not a regular file: ${path}`);
      return { absolute: current, stat };
    }
    assert(stat.isDirectory(), `Non-directory consumer ancestor: ${path}`);
  }
  throw new Error('Empty consumer path');
}

/** Read-only observation; confirm file identity and raw bytes for apply-time revalidation. */
export async function readLocalText(root: string, path: string): Promise<LocalText> {
  const located = await locateLocalPath(root, path);
  if (!located) return { observation: { kind: 'missing' } };
  assert(located.stat.size <= MAX_FILE_BYTES, `File too large: ${path}`);
  const handle = await open(located.absolute, constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NOFOLLOW ?? 0));
  try {
    const before = await handle.stat();
    assert(before.isFile() && before.dev === located.stat.dev && before.ino === located.stat.ino &&
      before.size <= MAX_FILE_BYTES && await realpath(located.absolute) === located.absolute, `Consumer path changed while reading: ${path}`);
    // Read at most the bounded size; a concurrent extension must not allocate unbounded memory.
    const bytes = Buffer.alloc(before.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const count = (await handle.read(bytes, offset, bytes.length - offset, offset)).bytesRead;
      if (!count) break;
      offset += count;
    }
    const after = await handle.stat();
    const again = await locateLocalPath(root, path);
    assert(again && again.stat.dev === before.dev && again.stat.ino === before.ino &&
      before.size === offset && after.size === before.size && after.mtimeMs === before.mtimeMs &&
      after.ctimeMs === before.ctimeMs && again.stat.mtimeMs === after.mtimeMs && again.stat.ctimeMs === after.ctimeMs,
    `Consumer path changed while reading: ${path}`);
    const data = bytes.subarray(0, offset);
    const text = normalizeText(data, path);
    return { observation: { kind: 'file', digest: digest(text), rawDigest: digest(data) }, text, bytes: data, stat: after };
  } finally { await handle.close(); }
}

export type GitBlob = { mode: '100644' | '100755'; bytes: Uint8Array };
export type SkillSnapshot = { commit: string; readBlob(path: string): Promise<GitBlob> };
export type SnapshotProvider = <T>(source: SkillSource, use: (snapshot: SkillSnapshot) => Promise<T>) => Promise<T>;
export type GitRunner = (cwd: string, args: string[]) => Promise<Buffer>;

// Isolate Git's configuration and credential helpers; public HTTPS is the only
// supported remote transport. No checkout, submodule, hooks, or fetched code.
export async function runSnapshotGit(cwd: string, args: string[]): Promise<Buffer> {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(?:GIT_|SSH_ASKPASS$)/i.test(name)));
  Object.assign(env, {
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(cwd, 'empty-global-config'),
    GIT_TERMINAL_PROMPT: '0', GIT_ALLOW_PROTOCOL: 'https', GIT_OPTIONAL_LOCKS: '0',
  });
  try {
    const result = await exec('git', [
      '-c', 'protocol.allow=never', '-c', 'protocol.https.allow=always',
      '-c', 'credential.helper=', '-c', 'http.followRedirects=false', ...args,
    ], { cwd, env, encoding: 'buffer', timeout: 60_000, maxBuffer: MAX_FILE_BYTES + 1024 });
    return result.stdout;
  } catch {
    throw new Error(`Git ${args[0]} failed; verify source ref, network and public HTTPS access`);
  }
}

export async function withGitSnapshot<T>(
  input: SkillSource, use: (snapshot: SkillSnapshot) => Promise<T>, run: GitRunner = runSnapshotGit,
): Promise<T> {
  const source = validateSource(input);
  const directory = await mkdtemp(join(tmpdir(), 'haichi-skill-source-'));
  try {
    await writeFile(join(directory, 'empty-global-config'), '', { flag: 'wx' });
    await run(directory, ['init', '--bare', '--template=', '.']);
    const ref = /^[0-9a-f]{40}$/i.test(source.ref) ? source.ref.toLowerCase() :
      source.ref.startsWith('refs/') ? source.ref : `refs/heads/${source.ref}`;
    await run(directory, ['fetch', '--depth=1', '--no-tags', '--no-recurse-submodules', '--', source.repository, ref]);
    const commit = (await run(directory, ['rev-parse', '--verify', 'FETCH_HEAD^{commit}'])).toString('ascii').trim();
    assert(COMMIT.test(commit), 'Source did not resolve to a commit');
    if (/^[0-9a-f]{40}$/i.test(ref)) assert(commit === ref.toLowerCase(), 'Fetched commit differs from exact requested revision');
    const snapshot: SkillSnapshot = {
      commit,
      async readBlob(path) {
        assert(path === CATALOG_PATH || (path.startsWith('skills/') &&
          isSkillId(path.split('/')[1]) && isManagedRelativePath(path.split('/').slice(2).join('/'))), `Unsafe source path: ${path}`);
        const tree = (await run(directory, ['ls-tree', '-z', commit, '--', `:(literal)${path}`])).toString('utf8');
        const match = /^(100644|100755) blob ([0-9a-f]{40})\t([^\0]+)\0$/.exec(tree);
        assert(match && match[3] === path, `Missing or nonregular source file: ${path}`);
        return { mode: match[1] as GitBlob['mode'], bytes: await run(directory, ['cat-file', 'blob', match[2]]) };
      },
    };
    return await use(snapshot);
  } finally { await rm(directory, { recursive: true, force: true }); }
}

export type FileStatus = 'missing' | 'matching_unowned' | 'current' | 'outdated' | 'conflict' | 'retired' | 'deselected';
export type ConflictReason = 'owned_missing' | 'owned_modified' | 'unowned_nonmatching';
export type PlannedFile = {
  skill: string;
  path: string;
  status: FileStatus;
  observed: FileObservation;
  previous?: OwnedFile;
  expected?: { text: string; bytes: Uint8Array; digest: string; mode: GitBlob['mode'] };
  conflict?: ConflictReason;
};
export type SkillPullPlan = {
  root: string;
  source: ResolvedSource;
  declaration: FileObservation;
  lockObservation: FileObservation;
  previousLock: SkillLock | null;
  selected: string[];
  added: string[];
  removed: string[];
  files: PlannedFile[];
};

function sourceText(blob: GitBlob, label: string) {
  assert(blob.mode === '100644' || blob.mode === '100755', `Nonregular source file: ${label}`);
  return normalizeText(blob.bytes, label);
}

export async function planSkillPull(rootInput: string, withSnapshot: SnapshotProvider = withGitSnapshot): Promise<SkillPullPlan> {
  const root = await canonicalConsumerRoot(rootInput);
  const declaration = await readLocalText(root, CONSUMER_SELECTION_PATH);
  assert('text' in declaration, `Missing ${CONSUMER_SELECTION_PATH}; declare desired skills or profiles first`);
  const selection = validateSelection(JSON.parse(declaration.text));
  const localLock = await readLocalText(root, LOCK_PATH);
  const previousLock = 'text' in localLock ? parseLock(localLock.text) : null;
  assert(!previousLock || (previousLock.source.repository === selection.source.repository &&
    previousLock.source.ref === selection.source.ref), 'Skill source differs from the last-applied lock; reconcile ownership explicitly');
  return withSnapshot(selection.source, async snapshot => {
    assert(COMMIT.test(snapshot.commit), 'Invalid source commit');
    if (/^[0-9a-f]{40}$/i.test(selection.source.ref)) assert(snapshot.commit === selection.source.ref.toLowerCase(), 'Source commit mismatches requested revision');
    const manifest = validateManifest(JSON.parse(sourceText(await snapshot.readBlob(CATALOG_PATH), CATALOG_PATH)));
    const resolved = resolveSelection(manifest, selection);
    const selected = resolved.map(entry => entry.skill);
    const previouslySelected = previousLock?.selected ?? [];
    const old = new Map((previousLock?.files ?? []).map(file => [file.path, file]));
    const desired = new Map<string, { skill: string; source: string }>();
    for (const entry of resolved) {
      for (const path of entry.managed_files) desired.set(`${entry.destination}/${path}`, { skill: entry.skill, source: `${entry.source}/${path}` });
    }
    const paths = [...new Set([...desired.keys(), ...old.keys()])].sort();
    assertPathSet(paths);
    const files: PlannedFile[] = [];
    for (const path of paths) {
      const wanted = desired.get(path), previous = old.get(path);
      const { observation: observed } = await readLocalText(root, path);
      if (!wanted) {
        assert(previous, 'Missing prior ownership');
        const existsInCatalog = manifest.skills.some(entry => entry.skill === previous.skill);
        const status = !existsInCatalog || selected.includes(previous.skill) ? 'retired' : 'deselected';
        files.push({ path, skill: previous.skill, status, observed, previous });
        continue;
      }
      const blob = await snapshot.readBlob(wanted.source);
      const text = sourceText(blob, wanted.source);
      assert(text.length > 0, `Empty canonical managed file: ${wanted.source}`);
      const expected = { text, bytes: Buffer.from(blob.bytes), digest: digest(text), mode: blob.mode };
      let status: FileStatus;
      let conflict: ConflictReason | undefined;
      if (previous) {
        if (observed.kind === 'missing') conflict = 'owned_missing';
        else if (observed.digest !== previous.digest) conflict = 'owned_modified';
        if (conflict) status = 'conflict';
        else status = previous.digest === expected.digest ? 'current' : 'outdated';
      } else if (observed.kind === 'missing') status = 'missing';
      else if (observed.digest === expected.digest) status = 'matching_unowned';
      else { status = 'conflict'; conflict = 'unowned_nonmatching'; }
      files.push({ path, skill: wanted.skill, status, observed, ...(previous ? { previous } : {}), expected, ...(conflict ? { conflict } : {}) });
    }
    return {
      root, source: { ...selection.source, commit: snapshot.commit }, declaration: declaration.observation,
      lockObservation: localLock.observation, previousLock, selected,
      added: selected.filter(id => !previouslySelected.includes(id)), removed: previouslySelected.filter(id => !selected.includes(id)), files,
    };
  });
}

function planLines(plan: SkillPullPlan): string[] {
  return [
    `Source: ${plan.source.repository} @ ${plan.source.commit} (ref ${plan.source.ref})`,
    `Selected: ${plan.selected.join(', ') || '(none)'}`,
    `Added: ${plan.added.join(', ') || '(none)'}`,
    `Removed: ${plan.removed.join(', ') || '(none)'}`,
    ...plan.files.map(file => `${file.status}: ${file.path}${file.conflict ? ` (${file.conflict})` : ''}`),
  ];
}

export function formatPlan(plan: SkillPullPlan): string {
  return [...planLines(plan), 'Read-only check; no consumer files or Git index changed.'].join('\n');
}

const GUARD_NAME = 'skills.syncing';
type Identity = { dev: number; ino: number };
function sameIdentity(a: Identity, b: Identity) { return a.dev === b.dev && a.ino === b.ino; }
function sameObservation(a: FileObservation, b: FileObservation) {
  return a.kind === 'missing' ? b.kind === 'missing' : b.kind === 'file' &&
    a.digest === b.digest && a.rawDigest === b.rawDigest;
}
async function checkedDirectory(path: string): Promise<Stats> {
  const stat = await lstat(path);
  assert(stat.isDirectory() && !stat.isSymbolicLink() && await realpath(path) === path, `Unsafe consumer directory: ${path}`);
  return stat;
}
type DirectoryStamp = { path: string; identity: Identity };
async function assertDirectories(dirs: DirectoryStamp[]) {
  for (const { path, identity } of dirs)
    assert(sameIdentity(await checkedDirectory(path), identity), `Consumer directory changed: ${path}`);
}
async function exactName(parent: string, name: string) {
  const matches = (await readdir(parent)).filter(child => child.toLowerCase() === name.toLowerCase());
  assert(!matches.length || (matches.length === 1 && matches[0] === name), `Case-aliased consumer path: ${join(parent, name)}`);
  return matches.length === 1;
}
async function parents(root: DirectoryStamp, path: string, created?: string[]): Promise<DirectoryStamp[]> {
  assert(isAllowedLocalPath(path), `Unsafe consumer path: ${path}`);
  const dirs = [root];
  await assertDirectories(dirs);
  let current = root.path;
  for (const name of path.split('/').slice(0, -1)) {
    const exists = await exactName(current, name);
    const next = join(current, name);
    if (!exists) {
      assert(created, `Missing consumer directory: ${next}`);
      await assertDirectories(dirs);
      await mkdir(next); // Never follow existing links or silently adopt a concurrent creation.
      created.push(next);
    }
    dirs.push({ path: next, identity: await checkedDirectory(next) });
    await assertDirectories(dirs);
    current = next;
  }
  return dirs;
}
async function verifyObservation(root: string, path: string, expected: FileObservation): Promise<LocalText> {
  const local = await readLocalText(root, path);
  assert(sameObservation(local.observation, expected), `Consumer state changed since check: ${path}; rerun check`);
  return local;
}
function message(error: unknown) { return error instanceof Error ? error.message : String(error); }

/** The fixture hook runs before the final revalidation; never supplied by the CLI. */
export type SyncHooks = { beforePublish?: (path: string) => Promise<void> };
type Published = { path: string; previous: LocalText; identity: Identity; observation: FileObservation };
type PublishContext = {
  root: DirectoryStamp;
  created: string[];
  hooks: SyncHooks;
  onPublished: (record: Published) => void;
};

/** Stage regular text in a private same-directory temporary directory, then publish.
 * A hard link installs without clobbering; a same-filesystem rename replaces an
 * observed unchanged file. Node's path APIs cannot provide atomic compare-and-swap.
 */
async function publish(
  context: PublishContext, path: string, baseline: LocalText, bytes: Uint8Array, mode?: number,
) {
  const { root, created, hooks, onPublished } = context;
  const directoryStamps = await parents(root, path, created);
  const destination = join(root.path, ...path.split('/'));
  const parent = dirname(destination);
  await verifyObservation(root.path, path, baseline.observation);
  await assertDirectories(directoryStamps);
  const temporary = await mkdtemp(join(parent, '.haichi-skill-stage-'));
  let privateStamp: DirectoryStamp | undefined;
  let stageIdentity: Identity | undefined;
  const staging = join(temporary, 'content');
  let published = false;
  try {
    privateStamp = { path: temporary, identity: await checkedDirectory(temporary) };
    await assertDirectories([...directoryStamps, privateStamp]);
    const handle = await open(staging, 'wx', mode === undefined ? 0o666 : mode & 0o777);
    try {
      stageIdentity = await handle.stat();
      await handle.writeFile(bytes);
      if (mode !== undefined && process.platform !== 'win32') await handle.chmod(mode & 0o777);
      await handle.sync();
    } finally { await handle.close(); }
    await hooks.beforePublish?.(path);
    await assertDirectories([...directoryStamps, privateStamp]);
    const staged = await lstat(staging);
    assert(staged.isFile() && !staged.isSymbolicLink() && sameIdentity(staged, stageIdentity) &&
      staged.size === bytes.length, `Staging file changed: ${path}`);
    const stagedHandle = await open(staging, constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NOFOLLOW ?? 0));
    try {
      const checked = await stagedHandle.stat();
      assert(sameIdentity(checked, stageIdentity) && checked.size === bytes.length, `Staging file changed: ${path}`);
      const data = Buffer.alloc(bytes.length + 1);
      let offset = 0;
      while (offset < data.length) {
        const count = (await stagedHandle.read(data, offset, data.length - offset, offset)).bytesRead;
        if (!count) break;
        offset += count;
      }
      const after = await stagedHandle.stat();
      assert(offset === bytes.length && digest(data.subarray(0, offset)) === digest(bytes) &&
        after.mtimeMs === checked.mtimeMs && after.ctimeMs === checked.ctimeMs, `Staged bytes changed: ${path}`);
    } finally { await stagedHandle.close(); }
    const actual = await verifyObservation(root.path, path, baseline.observation);
    if ('stat' in baseline) {
      assert('stat' in actual && sameIdentity(actual.stat, baseline.stat) &&
        (actual.stat.mode & 0o777) === (baseline.stat.mode & 0o777), `Consumer file identity or mode changed: ${path}`);
    }
    await assertDirectories([...directoryStamps, privateStamp]);
    const observation: FileObservation = { kind: 'file', digest: digest(normalizeText(bytes, path)), rawDigest: digest(bytes) };
    if (baseline.observation.kind === 'missing') await link(staging, destination);
    else await rename(staging, destination);
    published = true;
    onPublished({ path, previous: baseline, identity: stageIdentity, observation });
    const confirmed = await verifyObservation(root.path, path, observation);
    assert('stat' in confirmed && sameIdentity(confirmed.stat, stageIdentity), `Published file changed: ${path}`);
  } finally {
    // Only remove our own known private staging file and empty directory. On
    // suspicious drift leave them for recovery rather than removing other data.
    if (privateStamp) {
      await assertDirectories([...directoryStamps, privateStamp]);
      let staged: Stats | undefined;
      try { staged = await lstat(staging); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
      if (staged) {
        assert(stageIdentity && !staged.isSymbolicLink() && sameIdentity(staged, stageIdentity),
          `Staging file identity changed: ${staging}`);
        await unlink(staging);
      } else if (!published) {
        // Opening/mkdir may fail before any staging file was created.
        assert(stageIdentity === undefined, `Staging file disappeared: ${staging}`);
      }
      await rmdir(temporary);
    }
  }
}

function proposedLock(plan: SkillPullPlan): SkillLock {
  const files = plan.files.map(file => {
    if (file.expected) return { skill: file.skill, path: file.path, digest: file.expected.digest };
    assert(file.previous, `Missing ownership for ${file.path}`);
    return file.previous; // Retirement and deselection retain baseline ownership.
  });
  const next = validateLock({ schema: 'haichi-skill-lock/v1', source: plan.source, selected: plan.selected, files });
  const prior = plan.previousLock;
  if (prior && JSON.stringify(prior.selected) === JSON.stringify(next.selected) &&
    JSON.stringify(prior.files) === JSON.stringify(next.files)) return prior;
  return next;
}

export type SkillSyncResult = {
  plan: SkillPullPlan;
  installed: string[];
  updated: string[];
  adopted: string[];
  lockChanged: boolean;
  lock: SkillLock;
};

/** Explicit local application only. The plan is produced internally, never
 * deserialized from the caller, and the source provider is invoked once. */
export async function syncSkillPull(
  rootInput: string, withSnapshot: SnapshotProvider = withGitSnapshot, hooks: SyncHooks = {},
): Promise<SkillSyncResult> {
  const canonical = await canonicalConsumerRoot(rootInput);
  const root = { path: canonical, identity: await checkedDirectory(canonical) };
  const plan = await planSkillPull(canonical, withSnapshot);
  const conflicts = plan.files.filter(file => file.status === 'conflict');
  assert(!conflicts.length, [
    'Synchronization refused; unresolved conflicts (no consumer writes):',
    ...conflicts.map(file => `  ${file.path}: ${file.conflict}`),
    'Restore last-applied content or reconcile ownership manually; no force option.',
  ].join('\n'));
  const lock = proposedLock(plan);
  const lockChanged = !plan.previousLock || serializeLock(lock) !== serializeLock(plan.previousLock);
  const installs = plan.files.filter(file => file.status === 'missing');
  const updates = plan.files.filter(file => file.status === 'outdated');
  const adopts = plan.files.filter(file => file.status === 'matching_unowned');
  const result = { plan, installed: installs.map(file => file.path), updated: updates.map(file => file.path),
    adopted: adopts.map(file => file.path), lockChanged, lock };
  const writes = plan.files.filter(file => file.status === 'missing' || file.status === 'outdated');
  const lockBytes = Buffer.from(serializeLock(lock), 'utf8');
  normalizeText(lockBytes, LOCK_PATH);
  // All bytes are already validated from the single immutable plan, staged in
  // memory; retain raw pre-images of updates for an ordinary I/O rollback.
  const staged = new Map(writes.map(file => {
    assert(file.expected, `Missing source content: ${file.path}`);
    const data = Buffer.from(file.expected.bytes);
    assert(digest(normalizeText(data, file.path)) === file.expected.digest, `Invalid staged content: ${file.path}`);
    return [file.path, data] as const;
  }));
  const originals = new Map<string, LocalText>();
  const allObservations = [
    { path: CONSUMER_SELECTION_PATH, observed: plan.declaration },
    { path: LOCK_PATH, observed: plan.lockObservation }, ...plan.files,
  ];
  async function preflight() {
    await assertDirectories([root]);
    for (const item of allObservations) originals.set(item.path, await verifyObservation(root.path, item.path, item.observed));
  }
  await preflight();
  const guardParents = await parents(root, LOCK_PATH);
  const guardParent = guardParents.at(-1)!.path;
  const guardPath = join(guardParent, GUARD_NAME);
  assert(!await exactName(guardParent, GUARD_NAME), `Another sync or interrupted sync guard exists: ${guardPath}; reconcile before retrying`);
  if (!writes.length && !lockChanged) return result;
  await assertDirectories(guardParents);
  // Atomic exclusion among cooperating sync processes; do not steal a guard.
  try { await mkdir(guardPath); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST')
      throw new Error(`Another sync or interrupted sync guard exists: ${guardPath}; reconcile before retrying`);
    throw error;
  }
  let guard: DirectoryStamp;
  try { guard = { path: guardPath, identity: await checkedDirectory(guardPath) }; }
  catch (error) { throw new Error(`Created sync guard could not be confirmed: ${guardPath}; inspect before retrying: ${message(error)}`); }
  const published: Published[] = [];
  const created: string[] = [];
  let lockPublished = false;
  let failure: unknown;
  try {
    // Revalidate after acquiring the guard, before creating destinations.
    await preflight();
    const context: PublishContext = { root, created, hooks: { beforePublish: async path => {
      await hooks.beforePublish?.(path);
      await assertDirectories([...guardParents, guard]);
      await verifyObservation(root.path, CONSUMER_SELECTION_PATH, plan.declaration);
      await verifyObservation(root.path, LOCK_PATH, plan.lockObservation);
    } }, onPublished: record => published.push(record) };
    for (const file of writes) {
      await assertDirectories([...guardParents, guard]);
      await verifyObservation(root.path, CONSUMER_SELECTION_PATH, plan.declaration);
      await verifyObservation(root.path, LOCK_PATH, plan.lockObservation);
      const original = originals.get(file.path)!;
      await publish(context, file.path, original, staged.get(file.path)!, 'stat' in original ? original.stat.mode : undefined);
    }
    // Before lock publication, verify ALL selected files, including adopted and
    // unchanged files, and ensure declaration/previous lock didn't drift.
    await assertDirectories([...guardParents, guard]);
    await verifyObservation(root.path, CONSUMER_SELECTION_PATH, plan.declaration);
    await verifyObservation(root.path, LOCK_PATH, plan.lockObservation);
    for (const file of plan.files) {
      const written = published.find(record => record.path === file.path);
      await verifyObservation(root.path, file.path, written?.observation ?? file.observed);
    }
    if (lockChanged) {
      const oldLock = originals.get(LOCK_PATH)!;
      await publish({
        root, created, hooks: { beforePublish: async path => {
          await hooks.beforePublish?.(path);
          await assertDirectories([...guardParents, guard]);
          await verifyObservation(root.path, CONSUMER_SELECTION_PATH, plan.declaration);
          for (const file of plan.files) {
            const written = published.find(record => record.path === file.path);
            await verifyObservation(root.path, file.path, written?.observation ?? file.observed);
          }
        } },
        onPublished: () => { lockPublished = true; },
      }, LOCK_PATH, oldLock, lockBytes, 'stat' in oldLock ? oldLock.stat.mode : undefined);
      await assertDirectories([...guardParents, guard]);
      for (const file of plan.files) {
        const written = published.find(record => record.path === file.path);
        await verifyObservation(root.path, file.path, written?.observation ?? file.observed);
      }
    }
  } catch (error) {
    const recovery: string[] = [];
    if (!lockPublished) {
      for (const record of [...published].reverse()) {
        if (!('bytes' in record.previous)) {
          recovery.push(`Installed file retained: ${record.path} (never delete on recovery)`);
          continue;
        }
        try {
          await assertDirectories([...guardParents, guard]);
          const current = await verifyObservation(root.path, record.path, record.observation);
          assert('stat' in current && sameIdentity(current.stat, record.identity), 'Written file identity changed');
          await publish({ root, created, hooks: {}, onPublished: () => {} }, record.path, current,
            record.previous.bytes, record.previous.stat.mode);
          recovery.push(`Restored prior bytes: ${record.path}`);
        } catch (rollbackError) { recovery.push(`Could not safely restore ${record.path}: ${message(rollbackError)}`); }
      }
    }
    failure = new Error([
      `Synchronization failed: ${message(error)}`,
      lockPublished ? 'Lock publication occurred but could not be fully confirmed; inspect lock and files.' : 'Last-applied lock was not advanced by this sync.',
      ...(published.length ? [`Published before failure: ${published.map(record => record.path).join(', ')}`] : ['No managed content published.']),
      ...recovery, ...(created.length ? [`Created directories may remain: ${created.join(', ')}`] : []),
      'Inspect the working tree, restore/reconcile prior content if needed, and rerun check before sync.',
    ].join('\n'));
  } finally {
    try {
      await assertDirectories([...guardParents, guard]);
      await rmdir(guard.path);
    } catch (error) {
      failure = new Error(`${failure ? message(failure) + '\n' : lockPublished ? 'Lock was written and verified; sync guard cleanup failed.\n' : ''}Cannot safely remove sync guard ${guard.path}: ${message(error)}. Inspect state and recover manually.`);
    }
  }
  if (failure) throw failure;
  return result;
}

export function formatSync(result: SkillSyncResult): string {
  return [...planLines(result.plan),
    `Installed: ${result.installed.length}; updated: ${result.updated.length}; adopted: ${result.adopted.length}`,
    `Lock: ${result.lockChanged ? 'updated' : 'unchanged'} @ ${result.lock.source.commit}`,
    'Retired/deselected files preserved. No Git index or commits changed; review local changes before committing.',
  ].join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  assert((args[0] === 'check' || args[0] === 'sync') && args.length <= 2, 'Usage: node src/skill-pull.ts check|sync [consumer-root]');
  const root = args[1] ?? process.cwd();
  if (args[0] === 'check') console.log(formatPlan(await planSkillPull(root)));
  else console.log(formatSync(await syncSkillPull(root)));
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error instanceof Error ? error.message : 'Skill operation failed'); process.exitCode = 1; });
}
