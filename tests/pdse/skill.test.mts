// Static package integrity only; no model invocation, runtime helper or holdout data.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cpSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const root = join(repo, 'skills/pdse');
const yaml = createRequire(join(repo, 'src/okf/package.json'))('yaml');
const required = [
  'references/record.md', 'references/research-bundle.md', 'references/single-file-transport.md',
  'references/exploration-method.md', 'references/discovery-catalog.md',
  'examples/native/index.md', 'examples/native.transport.md',
];

function walk(root: string, dir = root): string[] {
  return readdirSync(dir).sort().flatMap(name => {
    const path = join(dir, name), stat = lstatSync(path);
    assert(!stat.isSymbolicLink(), 'skill must not depend on a symlink');
    if (stat.isDirectory()) return walk(root, path);
    assert(stat.isFile());
    return [relative(root, path).split(sep).join('/')];
  });
}
function markdownLinks(markdown: string) {
  // The portable reference files use ordinary inline Markdown links. Ignore code fences.
  const prose = markdown.replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, '');
  return [...prose.matchAll(/\[[^\]\n]*\]\(([^)\n]+)\)/g)].map(m => m[1]);
}
function checkPackage(path: string) {
  const files = walk(path), skill = readFileSync(join(path, 'SKILL.md'), 'utf8');
  const end = skill.indexOf('\n---\n', 4);
  assert(skill.startsWith('---\n') && end >= 4);
  const fm = yaml.parse(skill.slice(4, end));
  assert.deepEqual(Object.keys(fm).sort(), ['description','name']);
  assert.equal(fm.name, 'pdse');
  assert(typeof fm.description === 'string' && fm.description.length > 0 && fm.description.length <= 1024);
  assert(skill.split('\n').length <= 500);
  assert(files.every(file => file === 'SKILL.md' || file.startsWith('references/') || file.startsWith('examples/')));
  const links = markdownLinks(skill);
  for (const file of required) {
    assert(files.includes(file), 'missing '+file);
    assert(links.includes(file), 'not discoverable from entrypoint: '+file);
  }
  for (const file of files.filter(f => f.endsWith('.md') && f !== 'examples/native.transport.md')) {
    for (const link of markdownLinks(readFileSync(join(path,file), 'utf8'))) {
      if (/^https:\/\//.test(link) || link.startsWith('#')) continue; // External evidence is not required for structural portability.
      const target = decodeURIComponent(link.split('#')[0]);
      assert(!target.startsWith('/') && !target.includes('\\') && !/^[a-z]+:/i.test(target), 'nonportable link: '+link);
      const dest = resolve(dirname(join(path,file)),target);
      assert(dest.startsWith(path+sep), 'link escapes skill: '+file+' -> '+link);
      assert(lstatSync(dest).isFile() || lstatSync(dest).isDirectory());
    }
  }
}
test('portable PDSE package has discovery metadata and all relative references', () => checkPackage(root));
test('copied package resolves without repository or held-out fixtures', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'pdse-skill-test-'));
  try {
    const copy = join(scratch, 'pdse');
    cpSync(root, copy, {recursive:true});
    checkPackage(copy);
    assert.deepEqual(walk(copy),walk(root));
  } finally { rmSync(scratch,{recursive:true,force:true}); }
});
