import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, type TestContext } from 'node:test';

const installer = fileURLToPath(new URL('../../scripts/install-paseo.sh', import.meta.url));
const npmMock = String.raw`#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path');
const a = process.argv.slice(2);
fs.appendFileSync(process.env.MOCK_LOG, JSON.stringify(a) + '\n');
const prefix = a[a.indexOf('--prefix') + 1];
function install(version) {
  const dir = path.join(prefix, 'lib/node_modules/@getpaseo/cli');
  const bin = path.join(prefix, 'bin/paseo');
  fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
  fs.mkdirSync(path.dirname(bin), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
    name: '@getpaseo/cli', version, bin: { paseo: 'bin/paseo' }
  }));
  fs.writeFileSync(path.join(dir, 'bin/paseo'),
    '#!/usr/bin/env node\n' +
    'const fs=require("node:fs"); const a=process.argv.slice(2);\n' +
    'fs.appendFileSync(process.env.MOCK_CLI_LOG, JSON.stringify(a)+"\\n");\n' +
    'if(a[0]==="--version"){if(process.env.MOCK_VERSION_FAIL==="1")process.exit(1); console.log(' + JSON.stringify(version) + ');}\n' +
    'else if(a[0]==="daemon" && a[1]==="status"){if(process.env.MOCK_STATUS_FAIL==="1" || process.env.PASEO_HOST)process.exit(2); console.log(JSON.stringify({localDaemon:process.env.MOCK_STATUS || "stopped"}));}\n' +
    'else process.exit(3);\n', { mode: 0o755 });
  try { fs.unlinkSync(bin); } catch (e) { if(e.code !== 'ENOENT') throw e; }
  fs.symlinkSync(path.join(dir, 'bin/paseo'), bin);
}
switch(a[0]) {
  case 'config': console.log(process.env.MOCK_NO_GUARD ? 'unrelated = null' : 'min-release-age = ' + (process.env.MOCK_AGE || 'null')); break;
  case 'root': console.log(prefix + '/lib/node_modules'); break;
  case 'view':
    if(process.env.MOCK_REGISTRY_FAIL) process.exit(1);
    console.log(process.env.MOCK_METADATA); break;
  case 'install':
    if(process.env.MOCK_INSTALL_FAIL) process.exit(2);
    if(!a.includes('--min-release-age=' + Math.max(7, Number(process.env.MOCK_AGE || 0))) || !a.includes('--engine-strict') ||
       !a.includes('--registry=https://registry.npmjs.org')) process.exit(3);
    install(a.at(-1).split('@').at(-1)); break;
  default: process.exit(4);
}
`;

function metadata(versions = ['1.0.0', '1.1.0', '1.2.0', '2.0.0-beta.1']) {
  return JSON.stringify({
    'dist-tags': { latest: '1.2.0', beta: '2.0.0-beta.1' },
    versions,
    time: Object.fromEntries(versions.map(v =>
      [v, new Date(Date.now() - (v === '1.2.0' ? 1 : 14) * 86400000).toISOString()])),
  });
}

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'paseo-installer-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, 'mock-bin');
  const home = join(root, 'home');
  const prefix = join(home, 'managed prefix');
  const log = join(root, 'npm.log');
  const cliLog = join(root, 'cli.log');
  mkdirSync(bin);
  mkdirSync(home);
  writeFileSync(join(bin, 'npm'), npmMock, { mode: 0o755 });
  const env = {
    ...process.env, HOME: home, PATH: `${bin}:${process.env.PATH}`,
    PASEO_INSTALL_PREFIX: prefix, PASEO_HOME: '', PASEO_HOST: '',
    MOCK_LOG: log, MOCK_CLI_LOG: cliLog, MOCK_METADATA: metadata(),
  };
  writeFileSync(log, '');
  writeFileSync(cliLog, '');
  function run(extra: NodeJS.ProcessEnv = {}, args: string[] = []) {
    const result = spawnSync('bash', [installer, ...args], {
      encoding: 'utf8', env: { ...env, ...extra }, cwd: root, timeout: 20_000,
    });
    assert.ifError(result.error);
    return result;
  }
  function seed(version: string, selectedPrefix = prefix) {
    const result = spawnSync(join(bin, 'npm'), ['install', '--prefix', selectedPrefix,
      '--min-release-age=7', '--engine-strict', '--registry=https://registry.npmjs.org',
      `@getpaseo/cli@${version}`], { env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    writeFileSync(log, '');
  }
  function invocations(path: string) {
    return readFileSync(path, 'utf8').trim().split('\n').filter(Boolean).map(s => JSON.parse(s) as string[]);
  }
  return {
    root, bin, home, prefix, env, run, seed,
    installs: () => invocations(log).filter(a => a[0] === 'install'),
    cliCalls: () => invocations(cliLog),
    version: (p = prefix) => JSON.parse(readFileSync(join(p, 'lib/node_modules/@getpaseo/cli/package.json'), 'utf8')).version,
  };
}

test('fresh install chooses newest eligible stable, rerun does not reinstall', t => {
  const f = fixture(t);
  const first = f.run();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(f.version(), '1.1.0');
  assert.match(first.stdout, /Installing Paseo 1\.1\.0/);
  assert.match(first.stdout, /export PATH=/);
  assert.equal(f.installs().length, 1);
  assert.equal(f.installs()[0].at(-1), '@getpaseo/cli@1.1.0');
  const second = f.run();
  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /No update needed/);
  assert.equal(f.installs().length, 1);
  assert.deepEqual(f.cliCalls(), [['--version'], ['--version']]);
  assert.equal(existsSync(join(f.home, '.paseo')), false);
});

test('default user-local prefix works without PATH or cwd changes', t => {
  const f = fixture(t);
  const result = f.run({ PASEO_INSTALL_PREFIX: '' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(f.version(join(f.home, '.local')), '1.1.0');
});

test('older install updates after confirming default and custom daemons stopped', t => {
  const f = fixture(t);
  f.seed('1.0.0');
  const custom = join(f.home, 'paseo-custom');
  const result = f.run({ PASEO_HOME: custom, PASEO_HOST: 'untrusted.invalid:6767' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(f.version(), '1.1.0');
  assert.match(result.stdout, /Updating Paseo 1\.0\.0 -> 1\.1\.0/);
  assert.deepEqual(f.cliCalls(), [
    ['daemon', 'status', '--home', join(f.home, '.paseo'), '--json'],
    ['daemon', 'status', '--home', custom, '--json'],
    ['--version'],
  ]);
});

for (const version of ['1.3.0', '2.0.0-beta.1']) {
  test(`retains existing newer or prerelease version ${version}`, t => {
    const f = fixture(t);
    f.seed(version);
    const result = f.run();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(f.version(), version);
    assert.equal(f.installs().length, 0);
    assert.deepEqual(f.cliCalls(), [['--version']]);
  });
}

test('existing unmanaged executable is never overwritten or shadowed', t => {
  const f = fixture(t);
  const other = join(f.bin, 'paseo');
  writeFileSync(other, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const result = f.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Unmanaged Paseo/);
  assert.equal(f.installs().length, 0);
  assert.equal(readFileSync(other, 'utf8'), '#!/bin/sh\nexit 0\n');
});

test('another executable shadowing managed prefix blocks changes', t => {
  const f = fixture(t);
  f.seed('1.0.0');
  writeFileSync(join(f.bin, 'paseo'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const result = f.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /shadows the managed executable/);
  assert.equal(f.version(), '1.0.0');
  assert.equal(f.installs().length, 0);
});

test('managed executable present on PATH is recognized', t => {
  const f = fixture(t);
  f.seed('1.1.0');
  const result = f.run({ PATH: `${f.prefix}/bin:${f.env.PATH}` });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(f.installs().length, 0);
});

test('incomplete managed installation fails closed', t => {
  const f = fixture(t);
  f.seed('1.0.0');
  rmSync(join(f.prefix, 'bin/paseo'));
  const result = f.run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /incomplete or ambiguous/);
  assert.equal(f.installs().length, 0);
});

for (const [label, extra] of [
  ['active daemon', { MOCK_STATUS: 'running' }],
  ['unready daemon', { MOCK_STATUS: 'not_ready' }],
  ['unknown daemon status', { MOCK_STATUS: 'different_schema' }],
  ['failed status query', { MOCK_STATUS_FAIL: '1' }],
] as const) {
  test(`upgrade blocks on ${label}`, t => {
    const f = fixture(t);
    f.seed('1.0.0');
    const result = f.run(extra);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /daemon/i);
    assert.equal(f.version(), '1.0.0');
    assert.equal(f.installs().length, 0);
  });
}

test('stricter configured npm age policy is not weakened', t => {
  const f = fixture(t);
  const result = f.run({ MOCK_AGE: '30' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /eligible stable Paseo release/);
  assert.equal(f.installs().length, 0);
});

test('stricter configured age reaches the exact npm install', t => {
  const f = fixture(t);
  const result = f.run({ MOCK_AGE: '10' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(f.version(), '1.1.0');
  assert.ok(f.installs()[0].includes('--min-release-age=10'));
});

test('unsupported npm guard fails before installation', t => {
  const f = fixture(t);
  const result = f.run({ MOCK_NO_GUARD: '1' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /lacks the min-release-age guard/);
  assert.equal(f.installs().length, 0);
});

for (const [label, extra] of [
  ['registry failure', { MOCK_REGISTRY_FAIL: '1' }],
  ['malformed metadata', { MOCK_METADATA: '{' }],
  ['no eligible stable version', { MOCK_METADATA: metadata(['1.2.0']) }],
] as const) {
  test(`${label} fails without mutating existing install`, t => {
    const f = fixture(t);
    f.seed('1.0.0');
    const result = f.run(extra);
    assert.notEqual(result.status, 0);
    assert.equal(f.version(), '1.0.0');
    assert.equal(f.installs().length, 0);
  });
}

test('npm installation failure reports failure, not success', t => {
  const f = fixture(t);
  const result = f.run({ MOCK_INSTALL_FAIL: '1' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /npm installation failed/);
  assert.doesNotMatch(result.stdout, /Daemon configuration/);
});

test('CLI version smoke-test failure reports failure, not success', t => {
  const f = fixture(t);
  const result = f.run({ MOCK_VERSION_FAIL: '1' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /version smoke test/);
  assert.doesNotMatch(result.stdout, /Daemon configuration/);
});

test('invalid prefix and unexpected arguments fail closed', t => {
  const f = fixture(t);
  assert.notEqual(f.run({ PASEO_INSTALL_PREFIX: 'relative/path' }).status, 0);
  assert.notEqual(f.run({ PASEO_INSTALL_PREFIX: '/tmp/..' }).status, 0);
  assert.notEqual(f.run({}, ['--unknown']).status, 0);
  assert.equal(f.run({}, ['--help']).status, 0);
  assert.equal(f.installs().length, 0);
});

test('singleton-array metadata supports fresh install and idempotent rerun', t => {
  const f = fixture(t);
  const extra = { MOCK_METADATA: JSON.stringify([JSON.parse(metadata())]) };
  const first = f.run(extra);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(f.version(), '1.1.0');
  assert.equal(f.installs()[0].at(-1), '@getpaseo/cli@1.1.0');
  const second = f.run(extra);
  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /No update needed/);
  assert.equal(f.installs().length, 1);
});

test('singleton-array upgrade retains stricter age and stopped-daemon guards', t => {
  const f = fixture(t);
  f.seed('1.0.0');
  const extra = { MOCK_METADATA: JSON.stringify([JSON.parse(metadata())]), MOCK_AGE: '10' };
  const blocked = f.run({ ...extra, MOCK_STATUS: 'running' });
  assert.notEqual(blocked.status, 0);
  assert.equal(f.version(), '1.0.0');
  assert.equal(f.installs().length, 0);
  const updated = f.run(extra);
  assert.equal(updated.status, 0, updated.stderr);
  assert.equal(f.version(), '1.1.0');
  assert.equal(f.installs().length, 1);
  assert.ok(f.installs()[0].includes('--min-release-age=10'));
  assert.equal(f.installs()[0].at(-1), '@getpaseo/cli@1.1.0');
});

test('singleton-array metadata cannot bypass the release-age cutoff', t => {
  const f = fixture(t);
  const result = f.run({ MOCK_METADATA: JSON.stringify([JSON.parse(metadata(['1.2.0']))]) });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /eligible stable Paseo release/);
  assert.equal(f.installs().length, 0);
});

for (const [label, value] of [
  ['empty array', []],
  ['multiple objects', [JSON.parse(metadata()), JSON.parse(metadata())]],
  ['nested array', [[JSON.parse(metadata())]]],
  ['null element', [null]],
  ['scalar element', ['metadata']],
  ['missing fields', [{}]],
] as const) {
  test(`rejects ${label} metadata without installing or updating`, t => {
    const f = fixture(t);
    const extra = { MOCK_METADATA: JSON.stringify(value) };
    assert.notEqual(f.run(extra).status, 0);
    assert.equal(f.installs().length, 0);
    f.seed('1.0.0');
    assert.notEqual(f.run(extra).status, 0);
    assert.equal(f.version(), '1.0.0');
    assert.equal(f.installs().length, 0);
  });
}
