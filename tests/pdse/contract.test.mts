// Offline conformance fixture checks only; NOT an exported parser, validator or skill runtime.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, lstatSync, readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const base = join(repo, 'skills/pdse/examples');
const native = join(base, 'native');
const transport = readFileSync(join(base, 'native.transport.md'));
const yaml = createRequire(join(repo, 'src/okf/package.json'))('yaml');
const UTF8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
type FileEntry = { path: string; bytes: number | null };
type FixtureJob = { id: string; state: string; applicability: string };
type Manifest = { format: string; id: string; revision: number; files: FileEntry[] };
const MiB = 1024 * 1024;
const OPEN = '# Research bundle transport\n\n```json\n';
const END = '<!-- research-bundle:end -->\n';

function text(bytes: Buffer) {
  assert(!bytes.includes(0) && !bytes.includes(13) && !bytes.subarray(0,3).equals(Buffer.from([0xef,0xbb,0xbf])));
  return UTF8.decode(bytes);
}
function grammarPath(p: string) {
  assert.equal(typeof p, 'string');
  assert(p.length <= 200);
  const parts = p.split('/');
  assert(parts.length <= 16);
  for (const part of parts) {
    assert(/^[A-Za-z0-9_][A-Za-z0-9._ -]*$/.test(part) && !/[. ]$/.test(part));
    assert(!/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(part.split('.')[0].trimEnd()));
  }
  return parts;
}
function manifestCheck(m: Manifest) {
  assert.deepEqual(Object.keys(m), ['format','id','revision','files']);
  assert.equal(m.format, 'research-markdown/1');
  assert(typeof m.id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(m.id));
  assert(Number.isSafeInteger(m.revision) && m.revision > 0);
  assert(Array.isArray(m.files) && m.files.length > 0 && m.files.length <= 1024);
  const seen = new Map<string, { path: string; file: boolean }>();
  let previous = '', sum = 0;
  for (const e of m.files) {
    assert.deepEqual(Object.keys(e), ['path','bytes']);
    const parts = grammarPath(e.path);
    assert(e.path > previous, 'duplicate or out-of-order path');
    previous = e.path;
    assert(e.bytes === null || (Number.isSafeInteger(e.bytes) && e.bytes >= 0 && e.bytes <= 4*MiB));
    sum += e.bytes ?? 0;
    for (let i=1;i<=parts.length;i++) {
      const path = parts.slice(0,i).join('/'), key = path.toLowerCase(), file = i === parts.length;
      const old = seen.get(key);
      if (old) assert(old.path === path && !old.file && !file, 'case or file/directory collision');
      else seen.set(key,{path,file});
    }
  }
  assert(sum <= 16*MiB && m.files.some(e=>e.path==='index.md'));
}
function fence(payload: Buffer) {
  let n = 3;
  for (const m of text(payload).matchAll(/`+/g)) n = Math.max(n, m[0].length+1);
  return '`'.repeat(n);
}
function lang(p: string) {
  return /\.md$/i.test(p) ? 'markdown' : /\.json$/i.test(p) ? 'json' : 'text';
}
function frontmatter(content: Buffer) {
  const s = text(content);
  assert(s.startsWith('---\n'));
  const end = s.indexOf('\n---\n',4);
  assert(end > 0);
  return yaml.parse(s.slice(4,end));
}
function decode(raw: Buffer): { manifest: Manifest; files: Map<string,Buffer> } {
  assert(raw.length <= 32*MiB);
  text(raw);
  let at=0;
  const consume=(s:string)=>{
    const b=Buffer.from(s);
    assert(raw.subarray(at,at+b.length).equals(b), 'framing mismatch');
    at+=b.length;
  };
  const line=()=>{
    const end=raw.indexOf(10,at);
    assert(end>=at, 'missing LF');
    const v=text(raw.subarray(at,end)); at=end+1; return v;
  };
  consume(OPEN);
  const json=line(), manifest=JSON.parse(json) as Manifest;
  manifestCheck(manifest);
  assert.equal(JSON.stringify(manifest),json,'noncanonical/duplicate manifest keys');
  consume('```\n\n');
  const files=new Map<string,Buffer>(), groups=new Set<string>();
  let next=0, sum=0;
  function group(parent: string, depth: number) {
    assert(depth<=16);
    consume('<details>\n');
    const s=line(), match=/^<summary>([^<>]+)<\/summary>$/.exec(s);
    assert(match); const label=match[1];
    consume('\n');
    assert(label.startsWith(parent));
    if (label.endsWith('/')) {
      grammarPath(label.slice(0,-1));
      assert(label!==parent && !groups.has(label));
      groups.add(label);
      const before=next;
      while (raw.subarray(at,at+10).toString()==='<details>\n') group(label,depth+1);
      assert(next>before,'empty group');
    } else {
      const e=manifest.files[next++];
      assert(e && label===e.path,'unexpected leaf path/order');
      const opener=line();
      const opening=/^(`{3,})(markdown|json|text)$/.exec(opener);
      assert(opening && opening[2]===lang(label));
      const f=opening[1], end=raw.indexOf(Buffer.from('\n'+f+'\n'),at);
      assert(end>=at,'missing closing fence');
      const payload=Buffer.from(raw.subarray(at,end)); at=end;
      assert.equal(fence(payload),f);
      assert(payload.length<=4*MiB); sum+=payload.length; assert(sum<=16*MiB);
      if(e.bytes!==null) assert.equal(payload.length,e.bytes,'measured length mismatch');
      consume('\n'+f+'\n\n');
      files.set(label,payload);
    }
    consume('</details>\n\n');
  }
  while(raw.subarray(at,at+10).toString()==='<details>\n') group('',1);
  assert.equal(next,manifest.files.length);
  consume(END);
  assert.equal(at,raw.length);
  const meta=frontmatter(files.get('index.md')!);
  assert.equal(meta['x-research-id'],manifest.id);
  assert.equal(meta['x-research-revision'],manifest.revision);
  return {manifest,files};
}
function readTree(root: string, prefix=''): Map<string,Buffer> {
  const files=new Map<string,Buffer>();
  for (const name of readdirSync(root).sort()) {
    const p=prefix+name, full=join(root,name), st=lstatSync(full);
    if (st.isDirectory()) {
      const sub=readTree(full,p+'/'); assert(sub.size>0);
      for (const [path,bytes] of sub) files.set(path,bytes);
    } else { assert(st.isFile() && st.nlink===1); files.set(p,readFileSync(full)); }
  }
  return new Map([...files].sort(([a],[b])=>a<b?-1:a>b?1:0));
}
const saved=readTree(native);
const decoded=decode(transport);
function leaf(p:string,b:Buffer) {
  const f=fence(b);
  return Buffer.concat([Buffer.from('<details>\n<summary>'+p+'</summary>\n\n'+f+lang(p)+'\n'),b,Buffer.from('\n'+f+'\n\n</details>\n\n')]);
}
function header(m:Manifest) { return OPEN+JSON.stringify(m)+'\n```\n\n'; }
function replace(s:string,to:string) {
  const str=transport.toString('utf8');
  assert(str.includes(s)); return Buffer.from(str.replace(s,to));
}

test('nested native transport is byte-identical; flat presentation decodes identically',()=>{
  assert.deepEqual(decoded.files,saved);
  const flat=Buffer.concat([Buffer.from(header(decoded.manifest)),...Array.from(saved,([p,b])=>leaf(p,b)),Buffer.from(END)]);
  assert.deepEqual(decode(flat).files,saved);
  // Counts can be absent on a chat-only host; exact delimiters still preserve bytes.
  const unmeasured={...decoded.manifest,files:decoded.manifest.files.map(e=>({...e,bytes:null}))};
  const noCounts=Buffer.concat([Buffer.from(header(unmeasured)),...Array.from(saved,([p,b])=>leaf(p,b)),Buffer.from(END)]);
  assert.deepEqual(decode(noCounts).files,saved);
  const edgeFiles=new Map(saved);
  edgeFiles.set('evidence/format sample.txt',Buffer.from('  trailing spaces  \n\n'));
  const edgeManifest={...unmeasured};
  const edge=Buffer.concat([Buffer.from(header(edgeManifest)),...Array.from(edgeFiles,([p,b])=>leaf(p,b)),Buffer.from(END)]);
  assert.deepEqual(decode(edge).files,edgeFiles);
  assert.equal(saved.get('evidence/empty.txt')!.length,0);
  const sample=saved.get('evidence/format sample.txt')!;
  assert(!sample.toString().endsWith('\n') && sample.toString().includes('Café'));
  assert(sample.toString().includes('<details>') && sample.toString().includes('````'));
  assert(saved.get('index.md')!.toString().endsWith('\n'));
});

test('reject unsafe paths, duplicate/case/prefix conflicts and reserved devices',()=>{
  const m=(paths:string[])=>({...decoded.manifest,files:[...paths,'index.md'].sort().map(path=>({path,bytes:0}))});
  for (const paths of [['../escape'],['/absolute'],['C:/drive'],['a\\b'],['a/%2e%2e/b'],['.git/config'],['a/CON.txt'],['a/COM1 .txt'],['a/trailing.'],['a/trailing '],['A/file','a/other'],['a','a/b'],['same','same']]) {
    assert.throws(()=>manifestCheck(m(paths)),paths.join(','));
  }
});
test('reject truncated, malformed, extra, mismatched and noncanonical transport',()=>{
  for(const invalid of [
    transport.subarray(0,transport.length-9),
    Buffer.concat([transport,Buffer.from('extra\n')]),
    replace('"format":"research-markdown/1"','"format":"research-markdown/2"'),
    replace('"revision":2','"revision":3'),
    replace('"revision":2','"revision":2,"revision":2'),
    replace('<summary>decisions/</summary>','<summary>evidence/</summary>'),
    replace('<summary>decisions/authority.md</summary>','<summary>../escape</summary>'),
    replace('"bytes":0','"bytes":1'),
    replace('`````text\n','````text\n'),
    replace('Café','Cafe'),
    replace('No final LF','No final LF\n'),
    Buffer.from([0xff])
  ]) assert.throws(()=>decode(invalid));
});

function inspectFixture(files: Map<string,Buffer>) {
  const r=JSON.parse(text(files.get('run.json')!));
  const root=frontmatter(files.get('index.md')!), report=frontmatter(files.get('report.md')!);
  assert.equal(root.okf_version,'0.3');
  assert.equal(root['x-research-profile'],'research-bundle/1');
  assert.equal(root['x-pdse-profile'],'pdse/1');
  assert.equal(root['x-research-id'],r.run_id);
  assert.equal(root['x-research-revision'],r.revision);
  assert.equal(root['x-research-status'],r.status);
  assert.equal(r.record_version,'pdse-record/1');
  assert.equal(r.report.path,'report.md'); assert.equal(r.report.revision,r.revision);
  assert.equal(report['x-pdse-record-revision'],r.revision);
  assert.equal(report['x-research-id'],r.run_id);
  assert.equal(report['x-research-revision'],r.revision);
  assert.equal(report.status,'draft');
  assert.equal(r.status,'partial'); assert.equal(r.profile.requested,'comprehensive'); assert.equal(r.profile.achieved,null);
  // Check every record-local reference in this fixture. This is not a general schema validator.
  const objects=[...r.baseline.statements,...r.sources,...r.concepts,...r.assertions,...r.jobs];
  const byId=new Map(objects.map(o=>[o.id,o]));
  assert.equal(byId.size,objects.length);
  const refs=(ids:string[])=>{for(const id of ids) assert(byId.has(id),'dangling '+id);};
  const sourceIds=new Set(r.sources.map((s: {id:string})=>s.id));
  for(const s of r.sources) assert(files.has(s.locator));
  for(const o of [...r.baseline.statements,...r.concepts,...r.assertions]) {
    for(const s of o.sources) assert(sourceIds.has(s));
    if(o.depends_on) refs(o.depends_on);
  }
  const seed=text(files.get('evidence/seed.txt')!);
  for(const s of r.baseline.statements) assert(seed.includes(s.text));
  for(const c of r.concepts) {
    if(c.kind==='question') {
      assert.equal(c.details.selection,'exclusive'); assert.equal(c.details.baseline_choice,null);
      assert.equal(c.details.options.length,new Set(c.details.options).size);
      for(const o of c.details.options) {
        assert.equal(byId.get(o)?.kind,'option'); assert.equal(byId.get(o)?.details.question,c.id);
      }
    }
    if(c.kind==='option') assert(byId.get(c.details.question)?.details.options.includes(c.id));
    if(c.kind==='question'||c.kind==='option') {
      assert(c.path && files.has(c.path));
      const meta=frontmatter(files.get(c.path)!);
      assert.equal(meta['x-pdse-id'],c.id); assert.equal(meta['x-pdse-record-revision'],r.revision);
      assert.equal(meta['x-research-id'],r.run_id); assert.equal(meta['x-research-revision'],r.revision);
      assert.equal(meta.status,'draft'); assert.equal(c.authority,'hypothetical');
    }
  }
  for(const a of r.assertions) { assert(a.subjects.length && a.targets.length); refs([...a.subjects,...a.targets,...a.antecedents]); }
  const a=byId.get('A1')!;
  assert.deepEqual(a.antecedents,['O1','O3','C2','B1']); assert.equal(a.logic,'sufficient'); assert.equal(a.force,'hard');
  assert.equal(a.state,'current'); assert.equal(a.authority,'hypothetical');
  for(const j of r.jobs) { refs([...j.targets,...j.outcomes]); assert.equal(j.scope_revision,r.scope.revision); if(j.state==='findings') assert(j.outcomes.length); }
  for(const area of [...Object.values(r.coverage.spaces),...Object.values(r.coverage.directions)] as {jobs:string[]}[]) refs(area.jobs);
  assert.equal(Object.keys(r.coverage.spaces).length,8); assert.equal(Object.keys(r.coverage.directions).length,6);
  refs(r.coverage.meta.jobs); refs(r.coverage.critique.jobs); refs(r.coverage.frontier);
  const undone=r.jobs.filter((j: FixtureJob)=>['pending','blocked','deferred','stale','reopened'].includes(j.state)).map((j: FixtureJob)=>j.id).sort();
  assert.deepEqual([...r.coverage.frontier].sort(),undone);
  assert.equal(r.jobs.filter((j: FixtureJob)=>j.applicability==='applicable').length,5);
  assert.equal(r.jobs.filter((j: FixtureJob)=>j.applicability==='applicable'&&['findings','no-findings'].includes(j.state)).length,2);
  assert.equal(r.coverage.interactions[0].ratio,null);
  refs(r.coverage.interactions[0].factors);
  assert.equal(r.coverage.meta.state,'examined'); assert.equal(r.coverage.critique.state,'pending');
  const change=r.changes[0]; refs(change.affected); refs(change.previous.J1.outcomes); refs(change.previous.J4.outcomes);
  assert.equal(byId.get('J1')!.state,'reopened'); assert.deepEqual(byId.get('J1')!.outcomes,[]);
  assert.equal(change.from_scope,1); assert.equal(change.to_scope,r.scope.revision);
  assert.equal(change.previous.J1.scope_revision,1); assert.equal(change.previous.J1.state,'findings');
  assert.equal(change.from_revision,r.previous.revision); assert.equal(change.to_revision,r.revision);
  // Manual semantic review still needed: correct scope, claims, evidence, independence and report text.
  const body=text(files.get('report.md')!);
  assert(body.includes('2/5 at scope 2') && body.includes('J1') && body.includes('J3') && body.includes('J5'));
}

test('native and reconstructed fixture meet tested profile/record invariants',()=>{
  inspectFixture(saved); inspectFixture(decoded.files);
  const badRecords=[
    (r: any)=>{r.coverage.frontier=['J3','J5'];},
    (r: any)=>{r.concepts[1].id='C1';},
    (r: any)=>{r.assertions[0].antecedents.push('MISSING');},
    (r: any)=>{r.concepts.find((c: {id:string})=>c.id==='O5').details.question='Q1';},
    (r: any)=>{r.jobs[0].scope_revision=1;},
    (r: any)=>{r.report.revision=1;},
    (r: any)=>{r.status='complete';}
  ];
  for(const mutate of badRecords) {
    const malformed=new Map(saved), r=JSON.parse(text(malformed.get('run.json')!));
    mutate(r);
    malformed.set('run.json',Buffer.from(JSON.stringify(r)));
    assert.throws(()=>inspectFixture(malformed));
  }
  const stale=new Map(saved);
  stale.set('decisions/authority.md',Buffer.from(text(stale.get('decisions/authority.md')!).replace('x-pdse-record-revision: 2','x-pdse-record-revision: 1')));
  assert.throws(()=>inspectFixture(stale));
});

test('both native and reconstructed bundles pass existing generic OKF validator',()=>{
  const root=mkdtempSync(join(realpathSync(tmpdir()),'pdse-fixture-'));
  try {
    for(const [p,b] of decoded.files) {
      // All data equals trusted checked-in fixture; fresh private scratch only, exclusive file creation.
      const path=join(root,p);
      assert(path.startsWith(root+'/'));
      mkdirSync(dirname(path),{recursive:true});
      writeFileSync(path,b,{flag:'wx'});
    }
    assert.deepEqual(readTree(root),saved);
    for(const dir of [native,root])
      assert.equal(execFileSync(process.execPath,[resolve(repo,'src/okf/validate.mts'),'--bundle',dir],{encoding:'utf8'}).trim(),'');
  } finally { rmSync(root,{recursive:true,force:true}); }
});
