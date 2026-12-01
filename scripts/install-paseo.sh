#!/usr/bin/env bash
# Install or update the official Paseo CLI; never manage daemon life cycle.
set -euo pipefail

die() { printf 'install-paseo: %s\n' "$*" >&2; exit 1; }

if [[ $# -eq 1 && $1 == --help ]]; then
  printf '%s\n' 'Usage: bash scripts/install-paseo.sh' \
    'Requires Linux, Node.js 24+ and npm with min-release-age support.' \
    'PASEO_INSTALL_PREFIX overrides the default user-local prefix ($HOME/.local).' \
    'Selects the newest stable release at least seven days old (or stricter npm policy); never downgrades.' \
    'Stop every daemon using this installation before an upgrade.'
  exit 0
fi
[[ $# -eq 0 ]] || die 'Only --help is supported.'
[[ $(uname -s) == Linux ]] || die 'Linux is required.'
[[ $EUID -ne 0 ]] || die 'Run as an unprivileged user, not root or sudo.'
: "${HOME:?HOME is required}"
command -v node >/dev/null || die 'Install Node.js 24+ first.'
command -v npm >/dev/null || die 'Install a compatible npm first.'
node -e 'if (+process.versions.node.split(".")[0] < 24) process.exit(1)' ||
  die 'Node.js 24+ is required.'
npm_config=$(npm config list --long) || die 'Cannot read npm configuration.'
grep -q '^min-release-age = ' <<<"$npm_config" ||
  die 'npm lacks the min-release-age guard; update npm before continuing.'
configured_age=$(sed -n 's/^min-release-age = //p' <<<"$npm_config")
release_age=$(node -e '
const value=process.argv[1];
if(value==="null") { console.log(7); process.exit(0); }
if(!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) process.exit(1);
console.log(Math.max(7, Number(value)));
' "$configured_age") || die 'Cannot interpret npm release-age policy.'

package=@getpaseo/cli
registry=https://registry.npmjs.org
prefix=${PASEO_INSTALL_PREFIX:-"$HOME/.local"}
[[ "$prefix" == /* && "$prefix" != / ]] || die 'Choose an absolute, non-root npm prefix.'
prefix=$(node -p 'require("node:path").resolve(process.argv[1])' "$prefix")
[[ "$prefix" != / ]] || die 'Choose a non-root npm prefix.'
npm_root=$(npm root --global --prefix "$prefix") || die 'Cannot locate the managed npm root.'
[[ "$npm_root" == "$prefix/lib/node_modules" ]] || die 'Unexpected npm global layout.'
package_dir="$npm_root/$package"
binary="$prefix/bin/paseo"

# Check the actual npm package and its linked executable, not just a command on PATH.
read_installed() {
  node - "$package_dir" "$binary" <<'JS'
const fs = require('node:fs');
const path = require('node:path');
const [dir, bin] = process.argv.slice(2);
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
if (fs.lstatSync(dir).isSymbolicLink() ||
    manifest.name !== '@getpaseo/cli' ||
    typeof manifest.version !== 'string' ||
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.version) ||
    manifest.bin?.paseo !== 'bin/paseo' ||
    fs.realpathSync(bin) !== fs.realpathSync(path.join(dir, manifest.bin.paseo))) {
  throw new Error('Unrecognized Paseo installation or executable');
}
fs.accessSync(bin, fs.constants.X_OK);
console.log(manifest.version);
JS
}

installed=''
if [[ -e "$package_dir" || -L "$package_dir" || -e "$binary" || -L "$binary" ]]; then
  installed=$(read_installed) || die 'Managed installation is incomplete or ambiguous; inspect it first.'
fi
existing=$(type -P paseo || true)
if [[ -n "$existing" ]]; then
  [[ -n "$installed" ]] || die "Unmanaged Paseo on PATH: $existing. Choose its actual npm prefix or remove the conflict yourself."
  node -e 'const fs=require("node:fs"); if(fs.realpathSync(process.argv[1])!==fs.realpathSync(process.argv[2]))process.exit(1)' "$existing" "$binary" ||
    die "Another Paseo shadows the managed executable: $existing"
fi

report_installation() {
  local cli_version
  cli_version=$("$binary" --version) || die 'Paseo CLI failed its version smoke test.'
  [[ "$cli_version" == "$1" ]] || die "Paseo CLI version does not match package metadata ($1)."
  printf 'Paseo %s: %s\n' "$1" "$binary"
  printf 'For this shell: export PATH=%q:"$PATH"\n' "$prefix/bin"
  printf '%s\n' 'Daemon configuration, provider authentication, service startup and deployment are separate.'
}

# Preserve an intentional prerelease rather than silently switching release channels.
if [[ "$installed" == *-* ]]; then
  printf '%s\n' 'Existing prerelease retained; installer manages stable releases only.'
  report_installation "$installed"
  exit 0
fi

# Resolve the exact stable version from official registry metadata. A very recent
# latest tag is not an excuse to bypass the organization's release-age guard.
metadata=$(npm view "$package" dist-tags versions time --json --registry="$registry" --prefer-online --fetch-retries=1) ||
  die 'Cannot fetch Paseo release metadata; no installation attempted.'
target=$(node -e '
const fs = require("node:fs");
const raw = JSON.parse(fs.readFileSync(0, "utf8"));
// npm view may return a singleton array even for a single package.
if (Array.isArray(raw) && raw.length !== 1) throw new Error("Ambiguous release metadata");
const m = Array.isArray(raw) ? raw[0] : raw;
if (!m || typeof m !== "object" || Array.isArray(m)) throw new Error("Unusable stable release metadata");
const stable = v => typeof v === "string" && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(v);
function compare(a,b) {
  const x = a.split(".").map(BigInt), y = b.split(".").map(BigInt);
  for (let i=0;i<3;i++) if (x[i]!==y[i]) return x[i]>y[i]?1:-1;
  return 0;
}
const latest = m["dist-tags"]?.latest;
if (!stable(latest) || !Array.isArray(m.versions) || !m.versions.includes(latest) ||
    !m.time || !Number.isFinite(Date.parse(m.time[latest]))) throw new Error("Unusable stable release metadata");
const age = Number(process.argv[1]);
const cutoff = Date.now() - age*24*60*60*1000;
const eligible = m.versions.filter(v => stable(v) && compare(v,latest)<=0 &&
  typeof m.time[v] === "string" && Date.parse(m.time[v])<=cutoff);
if (!eligible.length) throw new Error("No eligible stable release satisfies the release-age policy");
console.log(eligible.sort(compare).at(-1));
' "$release_age" <<<"$metadata") || die 'Cannot resolve an eligible stable Paseo release.'

if [[ -n "$installed" ]]; then
  comparison=$(node -e '
const x=process.argv[1].split(".").map(BigInt), y=process.argv[2].split(".").map(BigInt);
for(let i=0;i<3;i++) if(x[i]!==y[i]) {console.log(x[i]>y[i]?"newer":"older"); process.exit(0);}
console.log("equal");
' "$installed" "$target")
  if [[ "$comparison" != older ]]; then
    printf 'No update needed (eligible stable release: %s).\n' "$target"
    report_installation "$installed"
    exit 0
  fi
  # Only query local homes; never target a remote daemon via inherited PASEO_HOST.
  # Additional explicitly managed homes must also be quiesced by the operator.
  homes=("$HOME/.paseo")
  if [[ -n "${PASEO_HOME:-}" && "$PASEO_HOME" != "${homes[0]}" ]]; then homes+=("$PASEO_HOME"); fi
  for home in "${homes[@]}"; do
    status=$(env -u PASEO_HOST timeout 20s "$binary" daemon status --home "$home" --json) ||
      die "Cannot verify stopped daemon for $home; no upgrade attempted."
    node -e 'const s=JSON.parse(require("node:fs").readFileSync(0,"utf8")); if(s.localDaemon!=="stopped")process.exit(1)' <<<"$status" ||
      die "Daemon running or status uncertain for $home; stop it and rerun."
  done
  printf 'Updating Paseo %s -> %s\n' "$installed" "$target"
else
  printf 'Installing Paseo %s\n' "$target"
fi

# Enforce release age for dependencies as well as the selected top-level package.
# Retain normal npm lifecycle scripts required by upstream native packages.
npm install --global --prefix "$prefix" --registry="$registry" --min-release-age="$release_age" --engine-strict --no-audit --no-fund "$package@$target" ||
  die 'npm installation failed; inspect the managed prefix before retrying.'
actual=$(read_installed) || die 'npm completed but the managed package or executable is invalid.'
[[ "$actual" == "$target" ]] || die "Expected $target, found $actual."
report_installation "$actual"
