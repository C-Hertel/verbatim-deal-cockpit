# Architecture

TypeScript, strict. A functional core and an imperative shell, in the sense of "Functional Programming in Scala": the program is a pure description; effects happen at the edge.

```
src/
  core/      pure. No DOM, no network, no clock, no random. Safe to run in Node.
    fp.ts        Option, Result, immutable record helpers, total decoders for untrusted JSON
    types.ts     the domain as algebraic data types: Model, Msg, Cmd, Item, CallStatus ...
    verify.ts    quote verification, locating a quote in a transcript, transcript cleanup
    deal.ts      queries over the data: qualification, health, risks, calibration, retrieval
    prompts.ts   prompt builders (Model -> string)
    analysis.ts  model output -> verified domain values; autonomy rules; question merging
    exports.ts   markdown, CSV and JSON documents
    demo.ts      the demo deal
    compliance.ts  consent record, the gate, retention, the privacy notice
    files.ts     deal name and date from a file name, Word and notes cleanup
    topics.ts    subcategories learned from the calls: tidy, fold, assign, rename
    sources.ts   reference documents: cleanup, kinds, the per-request budget
    handover.ts  the delivery briefing as data, as Slack text, as PDF blocks
    pdf.ts       a small PDF writer, no library
    slack.ts     reading the Slack connector's answers: argument names, channels, links
    build.ts     which build this is: app, demo or share
    update.ts    update(model, msg, env) -> [model, commands]
  shell/
    host.ts      storage, Claude, connectors, file saving. The only code that performs effects.
  ui/
    h.ts, parts.ts, views.ts   functions from the model to DOM; handlers only dispatch messages
    guide.ts                   the built-in walkthrough, flow map and reference
    chrome.ts                  the application frame (drawer, rail, search bar, bottom bar), built once and synced to the model
    widgets.ts                 dialogs; they end by dispatching a message
  main.ts    the runtime: one mutable cell holding the current model, the dispatch loop, the command interpreter
```

## The rules the code keeps

1. **State is immutable.** Every type is `readonly`. `update` returns a new `Model`; it never changes the one it was given. The tests run it on deep-frozen input.
2. **One way to change state.** A `Msg` describes what happened. `update` is the only function that turns a model and a message into the next model.
3. **Effects are values.** `update` returns `Cmd`s (save this, ask Claude that, show a toast). It does not run them. `main.ts` interprets them and feeds results back in as messages (`AiDone`).
4. **Impure inputs are passed in.** Time and fresh ids arrive in `Env`, so `update` is deterministic.
5. **Failure is data.** Host calls return `Result`; a missing value is handled where it is read; untrusted JSON goes through total decoders (`str`, `num`, `arr`, `obj`) that never throw.
6. **Illegal states do not typecheck.** A call's status is a tagged union (`new | analyzing(stage) | done | error(message)`), a review item is a union over its kind, and `switch` statements over them are checked for exhaustiveness.

Two deliberate exceptions, both caches that cannot change a result: the transcript index memo and the last-shown figure values in `ui/parts.ts`.

## Data flow

```
user action -> Msg -> update(model, msg, env) -> [model', Cmd[]]
                                   render(model')        run(Cmd) -> host -> Msg (e.g. AiDone)
```

Analyzing a call is three messages: `Analyze` emits an `Ai` command tagged `qualify`; its `AiDone` emits a second tagged `read`; that `AiDone` builds the verified analysis, merges questions, applies the autonomy level and emits the saves.

## Workspaces and live sync

`host.ts` holds the open scope (`me` or `team`) and maps it to a base path: `data/users/<id>` or `team`. `load` reads the person's `prefs` document to reopen the last scope. `sync` subscribes once per list and forwards only confirmed snapshots (not from cache, no pending writes) as `Remote` messages. `update` decodes the list with the same `normalize` used at load, compares it to the local list with `canon` (key-ordered JSON), and returns the unchanged model when they match. `switchScope` stops the subscriptions, stores the choice, reads the other workspace and starts them again. The access rule `{path: "team", read: "interact", write: "interact"}` in `capabilities.json` keeps the team workspace away from view-only access.

## Commands

```
npm install
npm run check    # type-check
npm test         # unit tests of the pure core
npm run build    # bundle src/main.ts to app/app.js
```

## Porting to standalone

Only `src/shell/host.ts` knows about Claude. Replace its functions with calls to your own server (database, Anthropic API with your key kept server-side, Granola and HubSpot OAuth), keep their signatures, and the rest runs unchanged. Then add sign-in, billing, and an upload route that runs `scripts/transcribe.py`.
