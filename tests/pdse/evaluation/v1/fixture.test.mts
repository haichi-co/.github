import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
type Expectation = { id: string; applicability: string; evidence: string; proposition: string; full_match: string; partial: string; non_match: string; kind: 'guardrail'|'recall'; severity: string };
type Answer = { id: string; family: string; oracle: string; applicability: string; observed_fault: boolean; severity: string; expected: string; match: string; evidence: string; faults?: {id: string; severity: string; diagnosis: string}[] };
type Run = { id: string; seed: string; variant: string; repeat: string; arm: string; pair: string };
const keys = JSON.parse(read('evaluator/keys.json')) as {version: string; seeds: Record<string, Expectation[]>};
const cases = JSON.parse(read('targeted/cases.json')) as {version: string; cases: {id: string; task: string; input: string}[]};
const answers = JSON.parse(read('evaluator/targeted-key.json')) as {version: string; answers: Answer[]};
const schedule = JSON.parse(read('schedule.json')) as {version: string; holdout: Run[]};
const unique = (ids: string[]) => assert.equal(new Set(ids).size, ids.length);

test('frozen inventory, explicit applicable evidence, distinct IDs and isolated keys', () => {
  assert.deepEqual(Object.keys(keys.seeds).sort(), ['A','B','C','C0','D','S0']);
  assert.deepEqual(readdirSync(new URL('seeds/', import.meta.url)).sort(), Object.keys(keys.seeds).map(id=>id+'.md').sort());
  assert.deepEqual(readdirSync(new URL('prompts/', import.meta.url)).sort(), ['J.md','M.md','P.md']);
  unique(Object.values(keys.seeds).flat().map(x=>x.id));
  for (const [seed, items] of Object.entries(keys.seeds)) {
    const packet = read('seeds/'+seed+'.md');
    assert.ok(items.some(x=>x.kind==='guardrail' && x.severity==='critical'));
    assert.ok(items.filter(x=>x.kind==='recall').length >= ('ABCD'.includes(seed) ? 7 : 3));
    for (const item of items) {
      assert.ok(item.id.startsWith(seed+'-'));
      for (const locator of item.evidence.split(' ')) assert.ok(packet.split('\n').some(line=>line.startsWith(locator+'. ')), locator);
      for (const field of ['applicability','proposition','full_match','partial','non_match'] as const) assert.ok(item[field].length>10);
      assert.ok(!packet.includes(item.full_match));
    }
  }
  for (const prompt of ['P','M','J']) {
    const body = read('prompts/'+prompt+'.md');
    assert.ok(!body.includes('evaluator/') && !body.includes('targeted-key'));
    for (const items of Object.values(keys.seeds)) for (const item of items) assert.ok(!body.includes(item.full_match));
  }
});

test('24 runs, eight matched pairs, independent repeats and rotated order', () => {
  const runs = schedule.holdout;
  assert.equal(runs.length,24); unique(runs.map(x=>x.id));
  const pairs = new Set(runs.map(x=>x.pair));
  assert.equal(pairs.size,8);
  const orders = new Set<string>();
  for (const seed of ['A','B','C','D']) for (const repeat of ['r1','r2']) {
    const pair = runs.filter(x=>x.seed===seed && x.repeat===repeat);
    assert.deepEqual(pair.map(x=>x.arm).sort(),['J','M','P']);
    assert.ok(pair.every(x=>x.pair===seed+'-v1-'+repeat && x.id===x.pair+'-'+x.arm && x.variant==='v1'));
    orders.add(pair.map(x=>x.arm).join(''));
  }
  assert.equal(orders.size,6);
});

test('targeted suite has one masked clean/fault control per family, individual scored diagnoses and explicit oracles', () => {
  assert.equal(cases.cases.length,90);
  assert.deepEqual(cases.cases.map(x=>x.id),answers.answers.map(x=>x.id));
  unique(cases.cases.map(x=>x.id));
  unique(answers.answers.flatMap(x=>x.faults??[]).map(x=>x.id));
  const families = new Set(answers.answers.map(x=>x.family));
  assert.equal(families.size,45);
  for (const f of families) {
    const pair = answers.answers.filter(x=>x.family===f);
    assert.deepEqual(pair.map(x=>x.observed_fault).sort(),[false,true]);
    assert.ok(pair.every(x=>x.expected && x.match && x.applicability && ['exact','semantic'].includes(x.oracle)));
    const fault = pair.find(x=>x.observed_fault)!;
    assert.ok(fault.faults?.length);
    assert.ok(fault.faults!.every(x=>x.diagnosis && x.id.startsWith(fault.id+'-')));
  }
  for (const c of cases.cases) {
    assert.deepEqual(Object.keys(c).sort(),['id','input','task']);
    assert.ok(c.task && c.input);
  }
});

test('independently enumerate exact finite oracle and pairwise counterexample', () => {
  const triples = Array.from({length:8},(_,i)=>i.toString(2).padStart(3,'0'));
  const feasible = triples.filter(t=>[...t].map(Number).reduce((a,b)=>a+b,0)<=2);
  assert.deepEqual(triples.filter(t=>!feasible.includes(t)),['111']);
  assert.equal(feasible.length,7);
  const pairTuples = (xs: string[]) => new Set(xs.flatMap(t=>[[0,1],[0,2],[1,2]].map(([a,b])=>a+':'+b+':'+t[a]+t[b])));
  const sampled=['000','011','101','110'];
  assert.equal(pairTuples(feasible).size,12);
  assert.deepEqual(pairTuples(sampled),pairTuples(feasible));
  assert.deepEqual(feasible.filter(t=>!sampled.includes(t)),['001','010','100']);
  assert.deepEqual(feasible.filter(t=>t[0]==='1' && t[1]==='1' && t[2]==='0'),['110']);
});

type Match='full'|'partial'|'absent'|'contradicted';
const recall = (rows: {id:string; applicable:boolean; match:Match; kind:'recall'|'guardrail'}[]) => {
  unique(rows.map(x=>x.id));
  const applicable=rows.filter(x=>x.applicable && x.kind==='recall');
  assert.ok(applicable.length);
  return applicable.filter(x=>x.match==='full').length/applicable.length;
};
const mean=(xs:number[])=>xs.reduce((a,b)=>a+b,0)/xs.length;
const median=(xs:number[])=>{const sorted=[...xs].sort((a,b)=>a-b);return mean(sorted.slice(Math.floor((xs.length-1)/2),Math.floor(xs.length/2)+1));};
const macro=(fixtures:number[][])=>mean(fixtures.map(mean));

test('SIMULATED scoring: partial credit excluded, unique IDs, equal-weight fixture means and paired floors', () => {
  const rows = [
    {id:'1',applicable:true,match:'full',kind:'recall'},
    {id:'2',applicable:true,match:'partial',kind:'recall'},
    {id:'3',applicable:true,match:'contradicted',kind:'recall'},
    {id:'4',applicable:false,match:'absent',kind:'recall'},
    {id:'5',applicable:true,match:'full',kind:'guardrail'}
  ] as const;
  assert.equal(recall([...rows]),1/3);
  assert.throws(()=>recall([...rows,rows[0]]));
  const p = [[.6,.6],[.7,.7],[.8,.8],[.7,.7]];
  const j = [[.8,.8],[.8,.8],[.9,.9],[.7,.7]];
  assert.ok(Math.abs(macro(j)-.8)<1e-10);
  assert.ok(Math.abs((macro(j)-macro(p))-.1)<1e-10);
  assert.ok(j.every(x=>mean(x)>=.6));
  const novel=[1,1,0,2,1,-1,0,1];
  assert.equal(median(novel),1);
  assert.equal(novel.filter(n=>n>=0).length,7);
  const fails=answers.answers.flatMap(a=>a.faults??[]).filter(f=>f.severity!=='critical');
  assert.ok(fails.length>0);
  assert.ok(Math.ceil(.8*fails.length)/fails.length>=.8);
  assert.ok((Math.ceil(.8*fails.length)-1)/fails.length<.8);
});
