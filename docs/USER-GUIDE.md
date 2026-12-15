# User guide

From the first transcript to a deal you can act on. The same walkthrough is built into the app under **Guide**.

## The flow in one view

```
Transcript  →  Consent  →  Analysis  →  Review  →  Deal  →  Use it
   file          gate       ~2 min      accept     MEDDPICC   prep, copy,
   or text                              or edit    + gaps     handover
                                           │
                                           └──→  Learning: your edits become rules
```

## 1. Set up once

Open **Setup**.

- **Your offer.** Write what you sell, to whom, and the facts you can prove. Answers and copy use only facts written here or in your documents.
- **Reference documents.** Add your messaging framework, positioning, product explanation, pricing or proof as `.md`, `.txt` or `.docx`. Drop the files on the page. Each one gets a kind, and you can turn a document off without removing it. Call scoring never reads these files; scores rest on what the buyer said.
- **Output language.** English or German. Calls can be in either. Quotes always stay in the language they were spoken in.
- **Autonomy.** How much you review:
  - *Review all* (default): nothing counts toward a deal until you accept it.
  - *Auto if verified*: findings with a checked quote are accepted for you.
  - *Full auto*: everything is accepted. Use it once you trust the results.
- **Data protection.** See section 9.

## 2. Add a call

Press **Add call**, or drop files anywhere in the app.

- **Upload** takes exports from Zoom, Teams and Google Meet as they are (`.vtt`, `.srt`, `.docx`, `.txt`). Several files at once are fine.
- **Paste text** takes any transcript or your own notes.
- **Granola** imports meeting notes through your Granola connector.

The deal name and the call date are read from the file name where possible, for example `Sales_Call_Northline(26022026).docx`. To add a second call to a deal, pick the deal in the dialog or use the same name; calls with the same deal name join one deal.

Notes and reports are marked as such. They are left out of the customer voice bank, because they are your words.

## 3. Confirm consent

With data protection mode on, each call needs a consent record before it is stored or analyzed:

- how the recording was agreed (said on the recording, in writing, or by the meeting tool's notice), or that the text is your own notes
- that the participants received the privacy notice
- that the text holds no sensitive personal details

You state this yourself. Verbatim records who confirmed it and when.

## 4. Analysis

One call takes about two minutes and runs in three steps: qualifying the deal, reading the buyer, collecting words and questions. You can keep working meanwhile.

Every quote the model cites is then looked up in the transcript:

- A quote that is found is marked **verified** and shows who said it.
- A quote that is not found is flagged, and the score it supported is cut.
- A buyer phrase that is not found is dropped.

## 5. Review

Open **Review**. Findings come one at a time.

| Key | Action |
|---|---|
| `A` | Approve |
| `E` | Edit, then approve |
| `R` | Reject, with a reason |
| `S` | Skip for now |

Click a quote to see it in the transcript. An edit or a rejection is logged; see section 8.

## 6. Read the deal

Open **Deals** and pick one.

![Deal overview](img/deal.png)

- **Overview** shows how far the deal is qualified, the open gaps, the risks and the questions for your next call.
- **Qualification** shows each MEDDPICC element with its quote.
- **Buyer read** describes how this buyer communicates and decides.
- **Calls** lists the calls behind the deal. "Analyze again" re-runs a call with the current rules.
- **Handover** is the briefing for the delivering team.
- **Ask** answers a question from this deal's transcripts.

### What the scores mean

| Score | Label | Meaning |
|---|---|---|
| 3 | Stated with specifics | The buyer said it, with a number, a name or a date |
| 2 | Buyer stated | The buyer said it in their own words |
| 1 | Hinted | Implied, or only the seller said it |
| 0 | Not asked yet | Nobody raised it |
| 0 | Asked, no answer | You asked, the question is in the transcript, the buyer did not answer |

"Not discussed" appears only for calls analyzed before the two kinds of zero were told apart. "Analyze again" sorts them.

## 7. Use it

- **Prepare next call** (on a deal) writes a brief: objective, opening line, questions, expected objections, proof to bring.
- **Voice** is the bank of buyer phrases. Filter by type (pain, goal, objection, term, metaphor, trigger), by deal and by subcategory.
- **Answers** holds every buyer question once, with how many deals asked it. Approve an answer and export the set as an FAQ web page or as training data.
- **Copy** drafts follow-ups and messaging in the customer's wording. "Save as Gmail draft" puts a draft in your Gmail; nothing is sent.
- **Handover** sends the briefing to a Slack channel through your Slack connection, or downloads it as a PDF. The dialog shows the channel and the exact text before anything is posted.
- **Link HubSpot** attaches a deal to a HubSpot deal and can add the summary as a note, after you confirm.

![Customer voice with subcategories](img/voice.png)

### Subcategories

Verbatim has no fixed list of topics. It reads them from your first calls, in the words your industry uses, and reuses them on later calls. "Edit" renames one everywhere, merges two by giving them the same name, or removes one. Calls analyzed earlier are sorted with the "Sort … unsorted" button.

## 8. Learning

- **Rules.** Your edits and rejections are distilled into rules that every later analysis carries. You can add, switch off or delete a rule.
- **Accuracy.** How many findings you approved as written, edited or rejected.
- **Where the gaps come from.** Per MEDDPICC element: how many calls answered it, asked without a clear answer, or never asked. The element left unasked most often is named.
- **Outcome calibration.** Mark deals won or lost. After three closed deals, Verbatim shows which elements separated the two.

![Coaching view](img/learning.png)

## 9. Workspaces and data

- **Personal workspace.** Private to you.
- **Team workspace.** Shared with everyone your copy of Verbatim is shared with. Changes by others appear as they happen.
- **Export everything** gives you one file with the whole open workspace. **Restore from export** reads it back.
- **Delete all data** empties the open workspace. The audit trail stays.

### Data protection mode

On by default in European time zones. With it on:

- a call without a complete consent record is neither stored nor analyzed
- calls past the retention period (24 months unless you change it) are flagged for deletion
- you can find every call a named person appears in and erase them
- every such act is written to an audit trail, without call content
- the buyer read can be switched off
- "Privacy notice for participants" gives you a notice in English and German to send before a call

What remains your duty is listed in [COMPLIANCE.md](COMPLIANCE.md).

## Limits to know

- Verbatim reads text. A poor transcript gives a poor analysis.
- A transcript without speaker names still works and quotes are still checked, but telling buyer from seller is less reliable.
- Analysis runs on your Claude plan and counts toward your usage limits.
- The model can misjudge. The review step exists for that reason.
