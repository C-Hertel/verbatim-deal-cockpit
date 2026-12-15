# Verbatim

**Deal qualification from what the buyer said.** Verbatim reads your sales call transcripts and scores each deal on MEDDPICC. Every score is tied to a sentence from the transcript, and every quote is checked against the source before you see it.

It runs inside Claude as an app. Your calls stay in your own Claude account, the analysis runs on your own plan, and there is no server to operate.

![A deal in Verbatim: eight MEDDPICC elements, each with the buyer's own sentence](docs/img/qualification.png)

## Why it exists

Reps fill in qualification fields from memory, so the CRM holds what the rep assumed. Verbatim holds what the buyer said.

- **A score needs a quote.** "Buyer stated" requires a sentence from the buyer's side that is found word for word in the transcript. A seller's sentence never counts as evidence of what the buyer wants.
- **A zero says why.** "Not asked yet" and "Asked, no answer" are different problems. The first is a habit to coach, the second is a buyer to go back to.
- **Nothing counts until you accept it.** Findings wait in a review queue. Your edits and rejections become rules that later analyses follow.

## What you get

| | |
|---|---|
| **Qualification** | MEDDPICC per call and per deal, scored 0 to 3, each with the quote, the speaker and the question to ask next |
| **Buyer read** | Communication style, decision drivers and commitment signals, with advice on how to respond. Can be switched off |
| **Customer voice** | The buyer's exact phrases, sorted by type and by subcategories learned from your own calls |
| **Answer library** | Every buyer question folded into one canonical question, with approved answers that export as an FAQ page |
| **Copy** | Follow-up emails and messaging that reuse the customer's wording, with the mirrored phrases marked |
| **Call preparation** | Objective, opening line, questions, expected objections and proof for the next call |
| **Handover** | A briefing for the team that delivers after the deal closes: what was promised, what is open, in the buyer's words. Sent to Slack or saved as PDF |
| **Coaching** | Per element: how often it was answered, asked without a clear answer, or never asked |
| **Ask your calls** | A question across all transcripts or one deal, answered with checked quotes |

![Deal overview](docs/img/deal.png)

## What it does not do

- It does not record or join calls. You bring the transcript: a file from Zoom, Teams or Google Meet, pasted text, or meeting notes.
- It does not replace your CRM. It can add a note to a HubSpot deal, and the CRM stays the system of record.
- It does not replace a conversation intelligence suite such as Gong. There is no call library with audio, no talk-time analytics, no forecasting.
- It does not decide for you. It shows evidence and gaps; the judgment on the deal is yours.

## Get started

**Use it.** Open the public page, sign in to Claude and choose "Make your own". The copy is private to you and runs on your Claude plan.

→ [Open Verbatim](https://claude.ai/artifact/Gji3tZHtvcj7wZEvCNmRA2)

Without signing in you see a demo on a fictional deal. Details and the other ways to install are in [docs/INSTALL.md](docs/INSTALL.md).

**Build it.**

```
npm install
npm run check && npm test
npm run build:share      # writes share/, the build to publish
```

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

[MIT](LICENSE). The published builds are set in Inter under the SIL Open Font License.
