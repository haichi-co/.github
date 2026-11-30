// Read-only consumer skill update planning. Source content is data, never executable.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdtemp, open, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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
  | { observation: { kind: 'file'; digest: string; rawDigest: string }; text: string };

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
    return { observation: { kind: 'file', digest: digest(text), rawDigest: digest(data) }, text };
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
  expected?: { text: string; digest: string; mode: GitBlob['mode'] };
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
      const expected = { text, digest: digest(text), mode: blob.mode };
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

export function formatPlan(plan: SkillPullPlan): string {
  return [
    `Source: ${plan.source.repository} @ ${plan.source.commit} (ref ${plan.source.ref})`,
    `Selected: ${plan.selected.join(', ') || '(none)'}`,
    `Added: ${plan.added.join(', ') || '(none)'}`,
    `Removed: ${plan.removed.join(', ') || '(none)'}`,
    ...plan.files.map(file => `${file.status}: ${file.path}${file.conflict ? ` (${file.conflict})` : ''}`),
    'Read-only check; no consumer files or Git index changed.',
  ].join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  assert(args[0] === 'check' && args.length <= 2, 'Usage: node src/skill-pull.ts check [consumer-root]');
  console.log(formatPlan(await planSkillPull(args[1] ?? process.cwd())));
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error instanceof Error ? error.message : 'Skill check failed'); process.exitCode = 1; });
}
