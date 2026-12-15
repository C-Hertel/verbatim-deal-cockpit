# Install

Verbatim is a Claude artifact: a page that runs inside Claude and uses your Claude account for analysis and storage. There is nothing to host.

## What you need

- A Claude account. Saving data and using connected apps need a paid plan.
- Transcripts of your calls as `.vtt`, `.srt`, `.txt`, `.md` or `.docx`, or text to paste.
- Optional: the Slack, HubSpot, Gmail or Granola connector in Claude, each connected by you.

## Option 1: make your own copy

1. Open [Verbatim](https://claude.ai/artifact/Gji3tZHtvcj7wZEvCNmRA2).
2. Sign in to Claude.
3. Choose "Make your own" (or "Duplicate" in the artifact's menu).
4. Open your copy and add a call.

Your copy is private. It starts with a fictional demo deal, which disappears with your first real call.

In the Claude desktop app on Mac or Windows, "Install as app" gives your copy its own icon and window.

If analysis, saving or a connector does not work in your copy, use option 2. Claude's artifact features are in beta and may differ by plan.

## Option 2: publish from this repository

Use this when you want your own version, or when option 1 is not available to you.

1. Open a chat in Claude with this repository attached.
2. Ask: *"Publish the `share` folder of this repository as an artifact, and declare the capabilities in `capabilities.json`."*
3. Open the artifact Claude creates.

`share/` is committed ready to publish: `index.html`, `app.js` and the Inter font files. `capabilities.json` lists what the page may use:

| Capability | Used for |
|---|---|
| `sample` | Asking Claude to analyze a transcript |
| `db` | Storing calls, deals and documents in your account |
| `user` | Your name on the consent record and the audit trail |
| `downloads` | Exports: CSV, PDF, FAQ page |
| `mcp` | Slack, HubSpot, Gmail and Granola through your own connectors |
| `desktop` | "Install as app" |

## Option 3: for a team

On a Claude Team or Enterprise plan, one person installs Verbatim and shares the artifact inside the organization.

- Each person has a private Personal workspace.
- The Team workspace is shared by everyone the artifact is shared with. Switch to it in Setup, or copy your data into it with "Copy to team".
- Each person connects their own Slack, HubSpot, Gmail and Granola.
- Usage counts toward each person's own plan limits.

Put only calls into the Team workspace that the whole group may see.

## From source

```
npm install
npm run check          # TypeScript, strict
npm test               # 25 unit tests on the core
npm run build:share    # share/  the build to publish
npm run build:demo     # demo/   fixed demo, no storage, no Claude
```

Browser tests use Python and Playwright:

```
pip install playwright && playwright install chromium
python3 test/browser/t.py
```

## Recordings

Verbatim takes text. To turn a recording into a transcript on your own machine:

```
pip install -r scripts/requirements.txt    # plus ffmpeg
python scripts/transcribe.py call.mp4       # local model, no key
```

The transcript has no speaker names. Verbatim still checks every quote against it, but telling buyer from seller is less reliable.

## After installing

1. Open **Setup** and describe what you sell. Add your messaging framework, positioning and product explanation as files.
2. Check **Data protection** in Setup. It is on by default in European time zones.
3. Add your first call. The [user guide](USER-GUIDE.md) takes it from there.
