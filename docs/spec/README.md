# The agentop wire format, as a spec

This directory is for a consumer writing their own client against agentop's
JSON output: `agentop runs --json`, `agentop show --json`, `agentop watch
--ndjson`, and the equivalent routes under `agentop serve` (`GET /runs`, `GET
/runs/{id}`, `GET /events`). If you only want to read the format, the
[JSON contract section of the main README](../../README.md#reading-it-from-a-script)
already covers the flags, the routes and the safety rules; this document does
not repeat that. What it adds is a machine-checkable shape for every document
and message, so a client can validate what it receives instead of trusting a
paragraph.

## Files

| File | What it describes |
|---|---|
| `wire.schema.json` | shared struct definitions, under `$defs`: `AgentView`, `TimelineGroupView`, `TokenTotals`, `ModelTotals`, `ScopeView`, `RunListItem`, `RunDetail` |
| `runs.schema.json` | the whole body of `agentop runs --json` and `GET /runs` |
| `run.schema.json` | the whole body of `agentop show --json` and `GET /runs/{id}`, including the brief variant (see below) |
| `hello.schema.json` | the first line of every watch stream |
| `snapshot.schema.json` | the full state for a watch target, sent once after hello |
| `delta.schema.json` | a changed full state for a watch target |
| `tick.schema.json` | the heartbeat sent when nothing changed |
| `gone.schema.json` | a tracked run disappearing from disk |
| `error.schema.json` | a stream problem that does not end the stream |

All nine files are plain [JSON Schema, draft 2020-12](https://json-schema.org/draft/2020-12).
`runs.schema.json` and the six watch-message schemas `$ref` into
`wire.schema.json` by a relative path (`wire.schema.json#/$defs/RunListItem`),
so a general-purpose validator such as [ajv](https://ajv.js.org/) reads them
correctly when all nine files sit in the same directory, exactly as they are
checked in here.

**"a run detail" and "the brief detail" are one schema, not two.**
`--brief` and `?brief=true` send the identical shape as a full `show`: the
same `run.schema.json`, with `run.brief` set to `true` and each agent's
`prompt`, `result`, `timeline` and `lastText` absent. Those four keys are
already optional in the schema for exactly that reason, so a second file would
describe the same shape twice. Decode `run.brief` to know which you were sent,
never the presence of the four fields; an agent that genuinely produced no
result and a brief response look the same on the wire unless you check the
flag.

## How a consumer reads the stream

`hello` is always first and is the one message a client should decode without
checking `v` against its own `schemaVersion`: it is how the stream announces
what it speaks, and refusing it *for* its version would leave a client unable
to tell "too new for me" apart from "not answering at all". Read
`schemaVersion` off it, compare against the version this client was written
for, and decide there whether to proceed.

Every message after `hello` carries `v`, `type` and `at`. `type` says which of
the six schemas to validate the line against; `snapshot` and `delta` also
carry `target` (`"list"` or `"run"`), which says whether `runs` or `run` is the
field that is set. Validate each line against the schema its `type` names, not
against one schema that tries to describe every message shape at once: this is
also how the two message-type tests in
[`internal/jsonout/spec_test.go`](../../internal/jsonout/spec_test.go) are
built, so the golden files checked into this repository are proof the schemas
here actually match what the binary sends.

A field that exists in the schema but is absent from a particular message is
not an error. `scope` on `runs.schema.json` and on the watch messages, `run` or
`runs` depending on `target`, and the four transcript fields on `run.schema.json`,
are all optional for a real reason documented on the field itself; check
`required` before treating an absent key as malformed.

## Versioning

`schemaVersion` (on `hello`) and `v` (on every document and every wire object)
are the same number, currently **2**, and they move together. The promise:

- **A field is added without moving the number.** Fields are additive within a
  schema version, so a decoder must ignore any key it does not recognize
  rather than reject the document for carrying one. Every schema here sets
  `"additionalProperties": true` for exactly this reason; a stricter schema
  would refuse a perfectly good document from a newer binary.
- **A field is renamed, removed, or changes shape only with a version bump.**
  That is the one kind of change this format calls breaking. `v` changed from
  1 to 2 when `timeline` stopped being an array of strings and became an array
  of `TimelineGroupView` objects, which is the shape it has today.
- **A schema version this client does not know is a hard stop, not a best
  effort.** Decode `hello`, compare `schemaVersion`, and refuse to render
  anything past the greeting if it is not the version you were built against.
  Rendering a newer or older shape against the wrong schema does not fail
  loudly; it produces blank fields that read as a broken client rather than as
  a version mismatch.

A future schema version publishes its own set of files here rather than
editing these in place, so a client pinned to `schemaVersion: 2` can keep
validating against exactly what shipped when it was written.

## Where the shapes come from, and how they stay honest

`internal/jsonout/types.go` is the only place in the binary that knows the
wire format; nothing here is hand-guessed. `testdata/contract/keys.json` is a
golden file reflected straight off those structs
(`internal/jsonout/keys_test.go`), and `internal/jsonout/spec_test.go`
compares every schema in this directory against that golden file: a key
added, removed, or retyped in `types.go` changes `keys.json` first, and the
schema, unchanged, is what the test then reports as out of date. The same test
also validates every golden document and NDJSON stream already checked into
`testdata/contract/` against these schemas, so the files here are proven
against real output, not only against each other.

There is no JSON Schema validator dependency behind that test. `docs/spec/`
only uses a small, closed vocabulary (`object`, `array`, `string`, `boolean`,
`integer`, `properties`, `required`, `items`, `additionalProperties`, `const`,
`enum`, and a `$ref` that only ever points into `wire.schema.json`), and
`spec_test.go` implements exactly that subset by hand rather than adding a
library sized for a much larger spec this package never uses.

## Stability promises

- **Machine values are never translated or reworded.** `state`, `kind`,
  `liveness`, and every attention reason are a closed, matched-on vocabulary;
  see the main README's ["What the words mean"](../../README.md#what-the-words-mean)
  for the current set. A new value is additive the same way a new field is; an
  existing one is never renamed without a version bump.
- **Every JSON key is public API the moment a consumer ships against it.**
  This has held since `v0.2.0`; nothing before that tag is covered.
- **A schema's `integer` versus `number` follows the Go field it comes from,
  not a blanket rule.** Every numeric field in `types.go` today is an integer
  (a count, or a duration always in milliseconds, always a field name ending
  in `Ms`), so every schema here currently declares `integer` and no real
  document in `testdata/contract/` carries a fractional value. `spec_test.go`
  checks this by reflection against the actual Go type, field by field, so a
  future field that is genuinely a float would have to declare `number` here
  too, and the test would catch a schema that still said `integer`.
- **Timestamps are RFC 3339 in UTC**, or the empty string on a field that
  allows it, never a local offset.

## Export only

This spec describes what agentop sends. It is not, and will not become, an
import format: agentop does not read a document shaped like these schemas back
in, from another vendor's tool or from anything else. See
[`docs/decisions/boundaries.md` § 2.1](../decisions/boundaries.md#21-cross-vendor-codex-grok-gemini-antigravity-pi-hermes-opencode-rejected-as-a-decision-rather-than-a-delay):
agentop reads Claude Code's own on-disk artifacts, and only those, and that
boundary is a decision rather than a gap this spec is waiting to fill.
