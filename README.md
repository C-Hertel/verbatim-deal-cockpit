<p align="center">
  <a href="https://claude.ai/artifact/Gji3tZHtvcj7wZEvCNmRA2">
    <img src="docs/img/hero.png" alt="Verbatim. Deal qualification from what the buyer said. MEDDPICC from your sales call transcripts, every score tied to a sentence the buyer said, checked against the source." width="100%">
  </a>
</p>

<p align="center">
  <a href="https://claude.ai/artifact/Gji3tZHtvcj7wZEvCNmRA2"><b>Open Verbatim</b></a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="docs/USER-GUIDE.md">User guide</a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="docs/INSTALL.md">Install</a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="docs/HOW-IT-WORKS.md">How it works</a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="docs/COMPLIANCE.md">Data protection</a>
</p>

<br>

Reps fill in qualification fields from memory, so the CRM holds what the rep assumed. **Verbatim holds what the buyer said.** It reads your call transcripts, scores each deal on MEDDPICC, and shows the sentence behind every score.

It runs inside Claude as an app. Your calls stay in your own Claude account, the analysis runs on your own plan, and there is no server to operate.

<br>

## Every finding shows its evidence

<p align="center"><img src="docs/img/anatomy.png" alt="A finding in Verbatim: the score, the finding, the buyer's sentence marked as verified, and the next question to ask." width="100%"></p>

- **A score needs a quote.** "Buyer stated" requires a sentence from the buyer's side that is found word for word in the transcript. A seller's sentence never counts as evidence of what the buyer wants.
- **Nothing counts until you accept it.** Findings wait in a review queue. Approve, edit or reject each one with a key.
- **Your corrections become rules.** Edits and rejections are distilled into rules that every later analysis follows.

<br>

## A zero says why

<p align="center"><img src="docs/img/scale.png" alt="The score scale: 3 stated with specifics, 2 buyer stated, 1 hinted, 0 asked with no answer, 0 not asked yet." width="100%"></p>

"Not asked yet" and "Asked, no answer" are different problems. The first is a habit to coach. The second is a buyer to go back to. Verbatim tells them apart by finding the seller's own question in the transcript, and counts both per MEDDPICC element across all your calls.

<br>

## From a transcript to a deal you can act on

<p align="center"><img src="docs/img/flow.png" alt="Six steps: transcript, consent, analysis, review, deal, use it." width="100%"></p>

<br>

## What you get

### The deal in one view

<p align="center"><img src="docs/img/screen-deal.png" alt="Deal overview: how far the deal is qualified, open gaps, risks and the eight MEDDPICC elements." width="100%"></p>

How far the deal is qualified, which gaps are open, what puts it at risk, and the questions for your next call.

<br>

### Customer voice

<p align="center"><img src="docs/img/detail-voice.png" alt="Customer voice: the buyer's exact phrases, filtered by type and by subcategories learned from the calls." width="100%"></p>

The buyer's exact phrases, word for word. Verbatim has no fixed list of topics: it reads the subcategories from your first calls, in the words your industry uses, and reuses them on later calls.

<br>

### Handover to delivery

<p align="center"><img src="docs/img/detail-handover.png" alt="Handover briefing: why they bought, what they will judge us by, what we promised, what was never confirmed." width="100%"></p>

The team that delivers inherits whatever qualification was done. The handover gives them why the customer bought, what was promised and what was never confirmed, with the sentences behind it. Sent to a Slack channel or saved as a PDF.

<br>

### Coaching

<p align="center"><img src="docs/img/coach.png" alt="Where the gaps come from: per MEDDPICC element, how many calls answered it, asked without a clear answer, or never asked." width="100%"></p>

Per MEDDPICC element: how often the buyer answered, how often you asked without a clear answer, and how often nobody asked. The element left unasked most often is named.

<br>

### And the rest

| | |
|---|---|
| **Buyer read** | Communication style, decision drivers and commitment signals, with advice on how to respond. Can be switched off |
| **Answer library** | Every buyer question folded into one canonical question, with approved answers that export as an FAQ page |
| **Copy** | Follow-up emails and messaging that reuse the customer's wording, with the mirrored phrases marked |
| **Call preparation** | Objective, opening line, questions, expected objections and proof for the next call |
| **Ask your calls** | A question across all transcripts or one deal, answered with checked quotes |
| **Your own material** | Messaging framework, positioning and product explanation as files. Answers and copy draw facts from them |
| **Team workspace** | A shared workspace next to your private one, with changes by others appearing as they happen |

<sub>Screens show Northline Freight, a fictional deal. The coaching table uses example numbers.</sub>

<br>

## What it does not do

- It does not record or join calls. You bring the transcript: a file from Zoom, Teams or Google Meet, pasted text, or meeting notes.
- It does not replace your CRM. It can add a note to a HubSpot deal, and the CRM stays the system of record.
- It does not replace a conversation intelligence suite such as Gong. There is no call library with audio, no talk-time analytics, no forecasting.
- It does not decide for you. It shows evidence and gaps; the judgment on the deal is yours.

<br>

## Get started

**Use it.** Open the public page, sign in to Claude and choose "Make your own". The copy is private to you and runs on your Claude plan. Without signing in you see a demo on a fictional deal.

<p>
  <a href="https://claude.ai/artifact/Gji3tZHtvcj7wZEvCNmRA2"><b>Open Verbatim</b></a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="docs/INSTALL.md">All ways to install</a>
</p>

**Build it.**

```
npm install
npm run check && npm test
npm run build:share      # writes share/, the build to publish
```

<br>

## Documentation

| | |
|---|---|
| [User guide](docs/USER-GUIDE.md) | From the first transcript to a reviewed deal, screen by screen |
| [Install](docs/INSTALL.md) | Into your Claude account, for a team, or from source |
| [How it works](docs/HOW-IT-WORKS.md) | The mechanics behind each feature and the file that holds them |
| [Architecture](docs/ARCHITECTURE.md) | Functional core, effects at the edge, storage and sync |
| [Data protection](docs/COMPLIANCE.md) | Consent gate, retention, erasure, audit trail, and what remains your duty |

## Your data

- Calls, deals and documents are stored in your own Claude account. The author of Verbatim cannot see them.
- A team workspace is shared only with the people you share your copy with.
- With data protection mode on (the default in European time zones), a call is stored and analyzed only with a complete consent record.
- Transcripts are sent to Claude for analysis under your own Claude plan and its terms.

Verbatim supports a compliant process and does not make you compliant by itself. Read [docs/COMPLIANCE.md](docs/COMPLIANCE.md) before you use it with real customer calls.

## Status

Working product, early. The core is covered by 25 unit tests and a set of headless-browser suites. Analysis quality depends on the transcript and on the model; review the findings before you rely on them.

## License

[MIT](LICENSE). The published builds are set in Inter under the SIL Open Font License. Built by [Christian Hertel](https://www.linkedin.com/in/christian-hertel/).
