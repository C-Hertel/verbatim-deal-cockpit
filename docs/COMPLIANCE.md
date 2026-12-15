# Data protection and security

This file says what Verbatim does for GDPR compliance, what the company using it still has to do, and how both map to SOC 2. It is written for a small company in Germany or the EU that analyzes sales calls.

It is not legal advice. No software makes a company compliant by itself: the gate below records what a person confirms, and the confirmations have to be true. Have a data protection officer or lawyer review the setup and the notice text before the first real call.

## 1. Roles

| Role | Who |
|---|---|
| Controller | The company whose sales team uses Verbatim. It decides why and how calls are processed. |
| Processor | Anthropic, which runs Claude, the app and its storage. Granola and HubSpot too, when connected. |
| Data subjects | The buyer's people on the call, and the company's own employees on the call. |

Verbatim is an app inside the company's Claude account. It has no server of its own and sends data nowhere else, apart from the HubSpot note a user confirms.

## 2. What the app enforces

Data protection mode is on by default when the device is set to a European time zone, and can be switched in Setup. With it on:

| Control | Behavior | Where in the code |
|---|---|---|
| Consent gate | A call is stored only with a complete record: recording basis, how agreement was given, that participants received the privacy notice, that the text holds no special-category data. Applies to paste, upload and Granola import. | `core/compliance.ts` `consentValid`, `mayProcess`; enforced in `update` `AddCalls` |
| No analysis without record | A call stored before the gate existed is not sent to the AI until its record is added. | `update` `Analyze`, `AnalyzeAllNew` |
| Record contents | The statements, the user id of the person who made them, the time, an optional note (for example where the written agreement is filed). | `Consent` in `core/types.ts` |
| Retention | A period in months. Calls past it are counted in Setup and deleted in one confirmed step, with findings and question quotes. | `expired`, `Purge` |
| Access and erasure | Find every call that mentions a person; open them for an access request or delete them for an erasure request. | `mentions`, `EraseSubject` |
| Audit trail | Call added with its consent summary, consent recorded, call or deal deleted, export, retention purge, erasure, settings change, workspace copy or deletion. Each line has time and user id and no call content. An erasure line holds a count and never the name. Deleting the workspace keeps the trail. Export as CSV. | `auditOf` in `core/update.ts` |
| Privacy notice | Generated in English and German from the company name, contact and retention period. | `noticeText` |
| Behavioral read switch | The reading of communication style, decision drivers and commitment signals can be turned off. Analysis then skips that step and the notice text drops the sentence about it. | `Settings.behavior` |
| Human review | Autonomy defaults to "Review all": every finding is approved, edited or rejected by a person. No decision about a person is automated. | autonomy levels |
| Access control | Personal workspace: readable by that person only. Team workspace: Contributor access and above; view-only access and outside visitors read nothing. | `capabilities.json` db rules |
| Data minimization | Unverified quotes are dropped; names of people are looked up at display time and never stored; the audit trail stores ids. | `core/verify.ts`, `namesOf` |

All of this is covered by unit tests in `test/core.test.ts`.

## 3. What the company has to do

The app cannot do these. Without them the setup is incomplete.

1. **Use a commercial Claude plan with a data processing agreement.** Check with Anthropic which plans include the DPA and standard contractual clauses, and which offer EU data residency. Published commentary says Team and Enterprise include a DPA and that EU-only storage is not the default; verify this for your plan and keep the answer on file. Request the SOC 2 report through Anthropic's trust center.
2. **Get real agreement before recording.** In Germany, recording a non-public conversation without the agreement of everyone on it is a criminal offence under § 201 StGB. Ask at the start of the call and record the answer. A pop-up of a meeting tool alone is weak evidence of informed agreement; the spoken yes on the recording or a written agreement is stronger.
3. **Send the notice.** Put the generated notice in the meeting invite and on your website. Fill in company, contact and retention first.
4. **Decide and document the legal basis.** The notice template names consent for the recording and legitimate interest for the follow-up. Write the balancing of interests down. Do this separately for the behavioral read, which is profiling of a person, or switch it off.
5. **Keep a record of processing (Art. 30)** with this activity in it: purpose, categories of data and people, recipients, transfers, retention, security measures.
6. **Assess whether a DPIA is needed (Art. 35).** Systematic AI analysis of conversations can require one. Document the decision either way.
7. **Inform employees.** The sellers on the calls are data subjects too. Where a works council exists, involve it before rollout. Verbatim does not score sellers.
8. **Handle requests within a month.** Use "Request from a person" in Setup, then delete the person in HubSpot and Granola as well.
9. **Run retention.** Open Setup regularly and delete calls past the period. Deletion is a confirmed manual step, on purpose.
10. **Control who has access.** Share the app with named people at Contributor level. Remove leavers from the Claude organization.
11. **Have a breach procedure (Art. 33):** who decides, who notifies the authority within 72 hours.
12. **Keep sensitive content out.** If a call touches health, religion, politics, union membership or similar, remove those passages before adding it.

## 4. EU AI Act

The AI Act prohibits AI systems that infer emotions of people at work from biometric data such as voice or facial expression. Verbatim works on transcript text only, takes no audio or video, and reads the buyer's stated words. The Commission's guidelines name emotion inference from written text as outside that prohibition. Keep it that way: do not feed voice-tone or video analysis into the app, and do not use the buyer read to assess your own employees.

## 5. SOC 2

SOC 2 Type 2 is an auditor's report on a company's controls over several months. A company gets it; an app cannot hold it. What this means in practice:

- **The platform:** Anthropic publishes SOC 2 Type 2 (security, availability, confidentiality) and ISO 27001 for Claude. Verbatim's storage, AI calls and access control run there.
- **Your company:** if a customer asks for your SOC 2, your own controls are audited. The table shows what Verbatim contributes as evidence.

| Trust services criteria | Evidence from Verbatim | Still yours |
|---|---|---|
| Security: logical access (CC6) | Private per-person storage; team storage limited to Contributor and above; owner-only deletion of the team workspace | SSO, offboarding, device security |
| Security: change management (CC8) | Versioned repo, typed pure core, unit tests, published versions with history | Review and release process |
| Security: monitoring (CC7) | Audit trail with CSV export | Reviewing it on a schedule |
| Confidentiality (C1) | Retention period, purge, erasure, no data sent outside Claude without a confirmed step | Classification policy, NDAs |
| Processing integrity (PI1) | Every quote verified against the transcript; scores capped without a verified quote; human review by default | Training users to review |
| Privacy (P1 to P8) | Notice text, consent record, access and erasure tool, retention | Legal basis, record of processing, DPIA |
| Availability (A1) | Provided by the platform | Export backups if you need them |

## 6. Known limits

- The gate records a statement by the user. It cannot verify that agreement was given.
- Retention deletion is manual. Nothing is deleted without a person confirming it.
- The audit trail is stored in the same workspace. A Contributor with technical skill could alter it; it is evidence of normal use and is not tamper-proof. Export it regularly if you need a fixed copy.
- Person search matches the name as written in the transcript. Misspelled names from speech recognition can be missed; check the transcript spelling.
- Where data is stored and processed depends on your Claude plan and settings. Verbatim cannot see or change that.
- Calls added before data protection mode was on keep their findings. They show "Record consent" until a record is added, and cannot be analyzed again before that.
