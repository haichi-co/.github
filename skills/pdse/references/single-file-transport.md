# Research Markdown transport v1

`research-markdown/1` is a reversible serialization of a native [research bundle](research-bundle.md), not normative OKF or a new source of truth. The raw Markdown (not rendered HTML) is the decoding authority. Native directory and Markdown deliver the same revision, including assets such as `run.json`; a report-only synopsis is not equivalent.

## Portable text subset and limits

- All payloads are valid UTF-8, without BOM, NUL, or CR, with LF line endings where present. Preserve exact bytes, including whitespace, zero-byte files, and presence/absence of terminal LF; reject rather than normalize incompatible files. Binary assets, symlinks, hardlinks, special files, permissions/executable bits and empty directories are outside this text format. Use an authorized native/archive representation when needed; never silently drop or reinterpret unsupported content. Research consumers must not execute any asset.
- Flat slash-separated relative paths, case-sensitive, at most 200 ASCII bytes and 16 components. Each component starts with an ASCII letter, digit or underscore; remaining characters may include ASCII letters, digits, underscore, hyphen, dot and space. No trailing dot/space, dotfiles, empty segments, absolute/drive/UNC paths, percent escapes, backslashes, control characters, or Windows device stems (case-insensitive CON, PRN, AUX, NUL, COM1–9, LPT1–9, including extensions; ignore trailing spaces in the stem before an extension). Reject case collisions at **any** component (including directories), duplicate paths, and file/directory prefix conflicts. Hidden/reserved names and nonportable names are unsupported, not renamed. A space in an OKF URI link is percent-encoded; the manifest path itself is literal. This subset needs no HTML escaping in summaries: reject characters such as &amp;, &lt;, &gt; rather than interpolate HTML.
- At most 1,024 files, 4 MiB per file, 16 MiB combined payload and 32 MiB raw transport. These are version-1 safety ceilings, not host/UI capabilities or discovery budgets. A host may have a much lower limit: check actual size and availability before claiming delivery. No empty directory entries; derive directories from paths. Native bundles may exceed these ceilings; explicitly select a supported representation, never truncate a Markdown bundle.

## Exact serialization

All grammar lines below start in column one and end with LF. A blank line is a single LF. No extra whitespace, interstitial prose, or arbitrary HTML outside payloads.

1. Write the heading `# Research bundle transport`, blank line, fixed opening fence of three backticks followed by `json`, one manifest JSON line, three closing backticks, blank line. Manifest is a compact JSON object in this exact field order, with no whitespace outside strings: `{"format":"research-markdown/1","id":"<bundle-id>","revision":2,"files":[{"path":"index.md","bytes":123}]}`. ID is the research profile ID; revision is a positive safe integer. List every file, including zero-byte files, once in ascending ASCII path order. Each entry has exactly `path` then `bytes` (nonnegative integer if reliably measured, otherwise null; UTF-8 bytes, not characters). The null form allows a chat-only author to create a complete transport without guessing a byte count or requiring a helper. No unknown/duplicate keys; canonical numbers/strings as emitted by JSON.stringify on these ASCII fields. Use actual inventory and only measured counts, not the illustrative numbers.
2. Each file is a leaf: exact `<details>` line, exact `<summary>FULL/PATH</summary>` line (literal manifest path), blank line. Write a backtick fence of length N = max(3, 1 + longest contiguous backtick run anywhere in the payload). Add language suffix `markdown` for .md, `json` for .json, otherwise `text` (case-insensitive extension), then LF. Append the raw payload, then one mandatory separator LF even for a payload already ending in LF or empty. Append exactly N backticks then LF, blank line, exact `</details>` line, blank line. The extra separator is framing, never part of the reconstructed file.
3. Leaves may be flat or grouped in optional directory wrappers: exact `<details>` line, `<summary>FULL/DIRECTORY/</summary>` line, blank line; one or more leaves or nested wrappers (strict descendant paths, optionally skipping intermediate directories); exact `</details>` line, blank line. Wrappers are navigation only; full paths, not indentation or wrapper names, identify files. A directory wrapper names a unique actual manifest directory, may appear only once, cannot be empty, and must contain only descendants of its path. Flattened leaves MUST match manifest order exactly. Nothing outside the grammar may be interpreted as a path or file.
4. Finish with exact `<!-- research-bundle:end -->` line and EOF. Verify the decoded root index ID/revision matches manifest and complete profile. End marker, inventory, delimiters and available byte counts detect missing leaves, broken framing and many truncations; without a measured count, even a shorter payload with intact framing may not be detected. They do **not** authenticate changed content. Compare exact native contents when available, or use trusted revision/published digest metadata if separately supplied.

Example leaf containing a Markdown triple-backtick block (illustrative, not the full fixture):

~~~~~markdown
<details>
<summary>evidence/example.md</summary>

````markdown
Example:
```text
Café
```

````

</details>

~~~~~

The blank line just before the outer closing fence in this example is the framing LF after a payload ending in LF. For a nonterminated payload the closing fence is on the next line; for an empty payload there is exactly one blank line after the opening fence. See [actual complete fixture](../examples/native.transport.md).

## Decoding and safety

Parse raw bytes as a finite grammar: validate encoding/limits/header and manifest first; reject an unsupported version, malformed or duplicate fields, paths/prefixes/reserved names, mismatch in byte counts, fences, order, groups, missing/extra content or missing end marker. Read the opening fence and find the first exact column-one matching closing fence followed by LF, preceded by the mandatory separator LF. Recover all bytes before that separator; verify the opening/closing fence length is canonical for the payload and check declared byte count when non-null. Never search embedded HTML for the next leaf. Validate payload encoding, fence length, language, inventory, directory grouping and identity; do not evaluate any content or substitute rendering output. Reject untrusted input rather than recover by guessing file boundaries. A truncated transport can still describe a useful incomplete result but cannot be extracted as a conforming bundle.

Only materialize after all bytes/path conflicts are checked, into a new empty isolated scratch root with no symlink in its ancestors; confirm real path containment, require regular files/directories, reject symlink/hardlink/device targets, existing files, filesystem races and attempted overwrites. Create exclusively, no writes into a working product or canonical knowledge tree. Treat validation errors as a failed delivery; discard only your own isolated incomplete scratch copy, preserve the prior coherent artifact. A safe extractor never runs payload, uses archive extraction blind, interprets shell commands, or resolves source references against external local paths. Avoid external writes entirely when inspecting/decoding in memory.

The conformance example intentionally includes nested Markdown fences and embedded details, Unicode, an empty asset, a literal space in a legal filename, and an asset without a final LF. The offline fixture test reconstructs and compares bytes and paths (including grouped and flat presentations), rejects malformed inputs and supplies a scratch bundle for generic OKF validation. Visual collapsibility in an actual GitHub issue artifact, platform body limits, live publication and archive integration are separate later tests; successful raw round-trip does not establish those properties.
