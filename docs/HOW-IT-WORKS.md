# How Verbatim works

The mechanics behind each feature, with the file that holds the logic. For what the product does, see the [README](../README.md); for using it, the [user guide](USER-GUIDE.md).

## The three ideas it is built on

1. **Fast verification.** Every quote the model cites is checked against the transcript in code (`makeVerifier`). A quote that is not there word for word is flagged, a voice phrase that is not there is dropped, and a MEDDPICC score above 1 without a verified quote is cut to 1.
2. **Autonomy slider.** Review all, Auto if verified, Full auto. The default is Review all: nothing counts toward a deal until a human accepts it.
3. **Learning loop.** Edits and rejections are logged and distilled into rules that every later prompt carries. Won and lost deals produce a per-element calibration that feeds the risk read once three deals are closed.

## First open

An empty workspace shows a fictional demo deal, built from the sample transcript through the same verification code as real calls. It lives in memory only and disappears with the first real call.

## The build to hand out

`npm run build:share` writes `share/`: the full product in Inter, with one difference at start. It asks the platform whether this viewer can use Claude (`canUseClaude` in `shell/host.ts`).

- A visitor to a public link cannot, so the page switches to the demo (`visitorMode`): the fictional deal, nothing stored, and three steps to get a working copy ("Make your own").
- Whoever owns a copy gets everything: Claude analysis, their own storage, their own connectors, on their own plan.

One artifact is the shop window and the installable product. `app/` stays the owner's private working copy (it carries the licensed typeface), `demo/` is the fixed demo.

## Not asked versus not answered

A score of 0 says why it is a 0. The qualification step also returns, per element, the seller's own question if there was one (`asked`). It counts only when the question is found in the transcript and the buyer's side did not say it (`buildAnalysis`).

- **Not asked yet**: no seller question, no buyer statement. A habit to coach.
- **Asked, no answer**: the seller's question is in the transcript, the buyer did not answer. Shown with the question and "Ask again".
- **Not discussed**: only for calls analyzed before this was tracked.

`dealMed` carries the state to the deal (any call of the deal that asked counts), the handover marks open questions that were already asked, and Learning has "Where the gaps come from": per element, how many calls answered it, asked without a clear answer, or never asked (`askStats`).

## Subcategories learned from the calls

The fixed categories (pain, goal, objection; pricing, proof, risk) are the same for every seller. What they are about is different in every industry, so Verbatim has no list for that. `src/core/topics.ts` holds the logic:

- The step that collects buyer phrases and questions also gives each one a subcategory of 1 to 3 words in the industry's own terms. The prompt carries the workspace's existing subcategories and asks to reuse them, so the first calls create the set and later calls settle into it.
- Labels that differ only in case, spacing, hyphens or a plural ending are folded into the spelling the workspace already has (`matchTopic`, `alignTopics`). Generic labels such as "Other" are dropped.
- Calls analyzed earlier are sorted with one request (`SortTopics`, `promptTopics`): items go out with a reference, assignments come back by reference, unknown references are ignored.
- Voice and Answers show the subcategories as a second filter row with counts. "Edit" renames one everywhere, merges two by giving them the same name, or removes one.
- Nothing is stored as a separate list: the set is derived from the phrases and questions, so it follows the Personal or Team workspace and the export.

## Reference documents

Setup takes the seller's own material as files: messaging framework, positioning, product explanation, pricing, proof, tone of voice (`.md`, `.txt`, `.docx`; picked or dropped on the Setup page). `src/core/sources.ts` cleans each file (front matter, HTML comments, blank runs), guesses its kind from the file name, and builds the block the prompts carry.

- Answers, copy, call preparation, Ask and content angles read the documents as the source of facts and wording.
- Call scoring does not read them. Scores rest on what the buyer said.
- One request reads up to `SOURCE_BUDGET` characters across all active documents, in the order added. The Setup list shows per document whether it is read in full. One document is kept up to `SOURCE_MAX` characters.
- The documents are marked as data in the prompt, so an instruction inside a file is ignored.
- They are stored like every other list (`lists/sources`), so they sync, follow the Personal or Team workspace, and are part of export and restore.

## Handover to delivery

Each deal has a Handover tab (`src/core/handover.ts`) for the team that does the work after the close: why the buyer bought, what they will judge the work by, what the seller promised, what was never confirmed, who is on the buyer side, and the open questions. It is built from approved findings only and leaves the behavioral read out. A promise counts only with a verified quote that the buyer did not say. Output: a message posted to a Slack channel through the person's Slack connector, and a PDF written by `src/core/pdf.ts` without a library. The Slack tool's argument names and message format are read from the connector at run time (`describeTool`), never assumed; the dialog shows the channel and the exact text before anything is sent, and the last channel is remembered.

## Guide and onboarding

The Guide screen (`src/ui/guide.ts`) is the product's documentation and its onboarding. It holds a six-step walkthrough that plays by itself, the full user flow as a clickable map, and a reference. Home points new users to it until they have opened it once. The walkthrough pauses while the pointer or keyboard focus is on it and stands still for people who have reduced motion switched on.

## Three builds

| Build | Command | For |
|---|---|---|
| Share | `npm run build:share` → `share/` | The one to publish and hand out. Full product for whoever owns a copy; a visitor without Claude access sees the demo. Set in Inter (SIL Open Font License). |
| Demo | `npm run build:demo` → `demo/` | A fixed demo of the fictional Northline Freight deal. No storage, no Claude calls, no connectors, no outside requests. |
| App | `npm run build` → `app/` | The author's private working copy. It expects a licensed typeface in `app/fonts/` that is not part of this repository and falls back to the system font without it. |

## Getting calls in

Manual upload is the main road, so it is built to take whatever a meeting tool exports:

| Source | File | What Verbatim does with it |
|---|---|---|
| Zoom | `.vtt` | Removes cue numbers and times, merges a speaker's consecutive cues into one turn |
| Microsoft Teams | `.vtt` with `<v Name>` tags, or the `.docx` transcript | Reads the name from the tag or from the "Name  0:03" line above each turn |
| Google Meet | the transcript document saved as `.docx` or `.txt` | Reads `Name:` turns, drops standalone time lines |
| Recorder apps | `.docx`, `.txt`, `.srt` | Folds "00:00:05 Speaker 2" header lines into turns |
| Granola | connector | Picks meetings from the account |

Drop files anywhere on the app. They wait in a queue while the consent section is filled in, then "Add and analyze" runs them all. A transcript that is already in the workspace is not added twice. Audio and video need `scripts/transcribe.py` first.

Out of the app: a written draft can be saved as a Gmail draft (nothing is sent), a deal note can be added to HubSpot, and approved answers export as a FAQ web page with schema.org `FAQPage` data.

Learning shows measured accuracy: the share of findings the reviewer approved as written, per qualification element.

## What real calls changed

Running real transcripts through the app led to these rules:

- **The speaker is read from the transcript.** A quote is located in the text and its speaker taken from that line. The model's own attribution is ignored.
- **A buyer score needs the buyer's sentence.** The analysis maps each speaker label ("Sprecher 2") to a name and a side. A score of "buyer stated" or higher needs a verified quote that is not from the seller's side. Seller phrases never enter the customer voice bank.
- **Reports are labelled.** A written analysis or someone's notes are marked as such and stay out of the voice bank, because their wording belongs to their author.
- **Files name their deals.** Uploading several files with "New deal" and no name typed gives each file its own deal, named after the file, or adds it to an existing deal of that name. A date in the file name becomes the call date.
- **Word files are read without a library.** `.docx` is unzipped with the browser's own `DecompressionStream`.

## Workspaces

Verbatim keeps everything it learns in the Claude account it runs in. There are two workspaces, chosen in Setup.

| Workspace | Where it lives | Who reads it |
|---|---|---|
| Personal | `data/users/<id>/` | Only that person. The owner of the app cannot read it. |
| Team | `team/` | Everyone with Contributor access or higher. View-only people and outside visitors read nothing. |

Both are live. Each list (deals, calls, answers, rules, corrections, copy, asks) is subscribed once; a confirmed change from another device or a teammate arrives as a `Remote` message and is merged by the pure `update`. A remote state equal to the local one returns the same model, so nothing re-renders and typing is never interrupted. A call that is being analyzed on this device keeps its local state.

"Copy this workspace to the team" writes the personal items into the team workspace under the same ids, so copying twice does not duplicate. Calls carry the id of the person who added them; names are looked up at render time and never stored. Only the owner of the app can delete the team workspace.

## Data protection

With data protection mode on (default in European time zones), a call is stored and analyzed only with a complete consent record, calls past the retention period are flagged for deletion, a person's calls can be found and erased, and every such act lands in an audit trail without call content. Setup also generates the privacy notice for participants in English and German. [COMPLIANCE.md](COMPLIANCE.md) lists what the app enforces, what the company still has to do, and how both map to GDPR and SOC 2.

## Design

Material Design 3 structure with one palette: warm ink and paper neutrals for everything; moss, ember and brick for state only. The published builds are set in Inter.

### The grid

One rule set drives every screen. It is written at the top of the `<style>` block in `app/index.html`.

| | Phone, below 600px | Tablet, 600 to 1199px | Desktop, from 1200px |
| --- | --- | --- | --- |
| Columns | 4 | 8 | 12 |
| Gutter | 4u | 6u | 6u |
| Outer margin | 4u | 8u | 8u |
| KPI tile | 2 columns | 4 | 3 |
| Card | 4 | 4 | 4 |
| Main and side panel | 4 and 4 | 8 and 8 | 7 and 5 |
| Navigation | bottom bar | rail | drawer |

- **Unit:** 1u is 0.25rem. Every size, space and radius is a multiple of it.
- **Baseline:** every line height is a multiple of 1u.
- **Type:** a 1.2 scale from 15px: 12.5, 15, 18, 21.6, 25.9, 31.1, 37.3.
- **Scaling:** between 600 and 1440px the root size is fixed and the columns reflow. From 1440px up the root size grows with the window (1rem is 1/90 of the width), so the 1440 layout enlarges in proportion without an upper limit. On phones the root size follows the width within a narrow range.
- **Proof:** Shift+G, or Setup, shows the columns and the baseline over any screen.

## Code

TypeScript with a pure functional core and effects at the edge: immutable state, one `update(model, msg, env)` function, effects returned as data. See [ARCHITECTURE.md](ARCHITECTURE.md).

```
npm install && npm run check && npm test && npm run build
```

## Run it

See [INSTALL.md](INSTALL.md).

**Recordings.** The app takes text. For mp4 and audio:

```
pip install -r scripts/requirements.txt   # plus ffmpeg
python scripts/transcribe.py call.mp4      # local model, no key
python scripts/transcribe.py call.mp4 --engine openai   # needs OPENAI_API_KEY
```

Upload the resulting `.transcript.txt` under Calls.

**Standalone.** Only `src/shell/host.ts` touches Claude. Replacing it ports the app; see [ARCHITECTURE.md](ARCHITECTURE.md).

## Tests

- `npm test`: 25 unit tests on the pure core (verification, scoring rules, consent gate, sync merge, exports, subcategories, reference documents, handover).
- `test/browser/*.py`: headless-browser suites with a stand-in for Claude. They cover the walkthrough, data protection mode, team workspace, file drop, Slack send, reference documents, subcategories, the coaching split, the guide, the demo and the share build. Run one with `python3 test/browser/t.py` after `pip install playwright && playwright install chromium`.
