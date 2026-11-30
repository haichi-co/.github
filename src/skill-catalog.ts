// Pure catalog and consumer selection validation; no filesystem, network or credentials.
export type SkillSyncEntry = {
  owner: string;
  skill: string;
  source: string;
  destination: string;
  managed_files: string[];
  opt_in_topic: string;
};

export type SkillSyncManifest = {
  schema: 'haichi-skill-sync/v3';
  owner: string;
  skills: SkillSyncEntry[];
  profiles?: Record<string, string[]>;
};

const SAFE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
const SAFE_SEGMENT = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function object(raw: unknown): Record<string, unknown> {
  assert(raw && typeof raw === 'object' && !Array.isArray(raw) &&
    (Object.getPrototypeOf(raw) === Object.prototype || Object.getPrototypeOf(raw) === null), 'Invalid manifest or selection object');
  return raw as Record<string, unknown>;
}

function exactKeys(value: Record<string, unknown>, keys: string[]) {
  assert(Object.keys(value).every(key => keys.includes(key)), 'Unexpected manifest property');
}

const SKILL_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const WINDOWS_DEVICE = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:[.]|$)/i;

function identifier(value: unknown): value is string {
  return typeof value === 'string' && SKILL_ID.test(value);
}

function safeSegment(segment: string): boolean {
  return SAFE_SEGMENT.test(segment) && !segment.endsWith('.') && !WINDOWS_DEVICE.test(segment);
}

export function isSkillId(value: unknown): value is string {
  return identifier(value) && safeSegment(value) && value !== 'all';
}

export function isManagedRelativePath(value: unknown): value is string {
  return typeof value === 'string' && value.split('/').every(safeSegment);
}

export function validateManifest(raw: unknown): SkillSyncManifest {
  const value = object(raw);
  assert(value.schema === 'haichi-skill-sync/v3', 'Unsupported manifest schema');
  exactKeys(value, ['schema', 'owner', 'skills', 'profiles']);
  assert(typeof value.owner === 'string' && SAFE_NAME.test(value.owner), 'Invalid owner');
  const owner = value.owner;
  assert(Array.isArray(value.skills) && value.skills.length > 0, 'No skills configured');
  const identifiers = new Set<string>(), topics = new Set<string>();
  const skills = value.skills.map((raw: unknown): SkillSyncEntry => {
    const entry = object(raw);
    exactKeys(entry, ['skill', 'source', 'destination', 'managed_files', 'opt_in_topic']);
    assert(isSkillId(entry.skill), 'Invalid skill');
    assert(!identifiers.has(entry.skill), 'Duplicate skill');
    identifiers.add(entry.skill);
    assert(entry.source === `skills/${entry.skill}`, 'Unexpected skill source');
    assert(entry.destination === `.agents/skills/${entry.skill}`, 'Unexpected skill destination');
    assert(Array.isArray(entry.managed_files) && entry.managed_files.length > 0, 'No managed files');
    const files = new Set<string>();
    const prefixes = new Map<string, string>();
    for (const path of entry.managed_files) {
      assert(isManagedRelativePath(path), `Invalid file: ${path}`);
      const normalized = path.toLowerCase();
      assert(![...files].some(previous => previous === normalized || previous.startsWith(normalized + '/') || normalized.startsWith(previous + '/')), `Duplicate or overlapping managed file: ${path}`);
      const parts = path.split('/');
      for (let i = 1; i <= parts.length; i++) {
        const prefix = parts.slice(0, i).join('/');
        const key = prefix.toLowerCase();
        assert(!prefixes.has(key) || prefixes.get(key) === prefix, `Case-aliased managed path: ${path}`);
        prefixes.set(key, prefix);
      }
      files.add(normalized);
    }
    assert(entry.managed_files.includes('SKILL.md'), 'SKILL.md must be managed');
    assert(typeof entry.opt_in_topic === 'string' && /^haichi-skill-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.opt_in_topic), 'Invalid opt-in topic');
    assert(!topics.has(entry.opt_in_topic), 'Duplicate opt-in topic');
    topics.add(entry.opt_in_topic);
    return { owner, skill: entry.skill, source: entry.source as string, destination: entry.destination as string, managed_files: entry.managed_files as string[], opt_in_topic: entry.opt_in_topic };
  });
  // The exact destination convention and unique lowercase skill keys ensure disjoint directories.
  const manifest: SkillSyncManifest = { schema: 'haichi-skill-sync/v3', owner, skills };
  if (Object.hasOwn(value, 'profiles')) {
    const profileEntries = Object.entries(object(value.profiles));
    const profiles: [string, string[]][] = [];
    for (const [name, rawMembers] of profileEntries) {
      assert(identifier(name) && name !== 'all', `Invalid or reserved profile: ${name}`);
      assert(Array.isArray(rawMembers), `Invalid members of profile: ${name}`);
      const members = new Set<string>();
      for (const member of rawMembers) {
        assert(identifier(member) && identifiers.has(member), `Unknown skill in profile: ${name}`);
        assert(!members.has(member), `Duplicate member in profile: ${name}`);
        members.add(member);
      }
      profiles.push([name, [...members]]);
    }
    manifest.profiles = Object.fromEntries(profiles);
  }
  return manifest;
}

export const CONSUMER_SELECTION_PATH = '.haichi/skills.json';

export type SkillSource = { repository: string; ref: string };
export type SkillSelection = { source: SkillSource; skills: string[]; profiles: string[] };

export const DEFAULT_SKILL_SOURCE: Readonly<SkillSource> = Object.freeze({
  repository: 'https://github.com/haichi-co/.github.git',
  ref: 'main',
});

/** A bare ref means a branch; explicit refs/heads/... or refs/tags/... and full commit IDs are also valid. */
export function validateSource(raw: unknown): SkillSource {
  const value = object(raw);
  exactKeys(value, ['repository', 'ref']);
  const { repository, ref } = value;
  assert(typeof repository === 'string' && /^https:\/\/[^/]/.test(repository) && !/[\x00-\x20\x7f\s\\?#]/.test(repository),
    'Source must be a public HTTPS Git repository URL without query or fragment');
  let url: URL;
  try { url = new URL(repository); } catch { throw new Error('Invalid source repository URL'); }
  assert(url.protocol === 'https:' && url.hostname && !url.username && !url.password &&
    url.pathname !== '/' && !url.search && !url.hash, 'Invalid source repository URL');
  assert(typeof ref === 'string' && ref.length > 0 && ref.length <= 1024, 'Invalid source ref');
  if (!/^[0-9a-f]{40}$/i.test(ref)) {
    assert(!ref.startsWith('refs/') || /^(refs\/heads\/|refs\/tags\/)/.test(ref), 'Invalid source ref namespace');
    const name = ref.replace(/^refs\/(heads|tags)\//, '');
    assert(name !== '@' && !name.startsWith('-') && !name.endsWith('.') &&
      !name.includes('..') && !name.includes('@{') && !/[\x00-\x20\x7f~^:?*\[\\]/.test(name) &&
      name.split('/').every(part => part.length > 0 && !part.startsWith('.') && !part.endsWith('.lock')),
    'Invalid source ref');
  }
  return { repository: url.href, ref };
}

function selectors(raw: unknown, field: string): string[] {
  assert(Array.isArray(raw), `Invalid ${field} selection`);
  for (const id of raw) assert(identifier(id), `Invalid identifier in ${field} selection`);
  return [...new Set(raw as string[])].sort();
}

/** Validate the repository-owned declaration. Absent properties are empty, never implicit all. */
export function validateSelection(raw: unknown): SkillSelection {
  const value = object(raw);
  exactKeys(value, ['source', 'skills', 'profiles']);
  assert(Object.hasOwn(value, 'skills') || Object.hasOwn(value, 'profiles'), 'Declare skills or profiles explicitly');
  return {
    source: Object.hasOwn(value, 'source') ? validateSource(value.source) : { ...DEFAULT_SKILL_SOURCE },
    skills: Object.hasOwn(value, 'skills') ? selectors(value.skills, 'skills') : [],
    profiles: Object.hasOwn(value, 'profiles') ? selectors(value.profiles, 'profiles') : [],
  };
}

/** Resolve a validated declaration against the catalog from the same source snapshot. */
export function resolveSelection(manifest: SkillSyncManifest, selection: SkillSelection): SkillSyncEntry[] {
  const catalog = new Map(manifest.skills.map(entry => [entry.skill, entry]));
  const selected = new Set<string>();
  for (const id of selection.skills) {
    assert(catalog.has(id), `Unknown skill: ${id}`);
    selected.add(id);
  }
  for (const profile of selection.profiles) {
    if (profile === 'all') {
      for (const id of catalog.keys()) selected.add(id);
      continue;
    }
    assert(manifest.profiles && Object.hasOwn(manifest.profiles, profile), `Unknown profile: ${profile}`);
    for (const id of manifest.profiles[profile]) selected.add(id);
  }
  return [...selected].sort().map(id => catalog.get(id)!);
}
