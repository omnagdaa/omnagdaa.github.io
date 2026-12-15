---
title: "DumpScope"
seoTitle: "DumpScope: Volatility 3 Memory Forensics Workbench | Om Nagda"
os: "Linux, Windows, macOS"
date: 2026-05-07
weight: 1
description: "Open-source Windows memory forensics workbench built on Volatility 3, with case management, incident timelines, automatic triage and reports."
lede: "A desktop workbench for Windows memory forensics, built on Volatility 3. It adds a guided interface and a case database, so you can work through a memory image without memorising command-line syntax and come back days later with your results, notes and bookmarks still there."
repo: "https://github.com/omnagdaa/dumpscope"
stack: ["Python", "PyQt6", "Volatility 3", "SQLite"]
language: "Python"
summary: "A desktop workbench for Windows memory forensics, built on Volatility 3, with cases, a merged incident timeline, automatic triage and verifiable reports."
screenshots:
  - src: screen-triage.png
    caption: "Triage: leads ranked by severity beside the timeline, each with what the rule checks and how to confirm it"
  - src: screen-timeline.png
    caption: "The timeline: every timestamped artefact on one chart and table, with key moments marked"
  - src: screen-graph.png
    caption: "Investigation graph: processes, connections and findings linked by PID and parent, with notes drawn around them"
  - src: screen-memory.png
    caption: "Memory usage: which programs held the machine's memory when it was captured"
  - src: screen-palette.png
    caption: "Command palette: every plugin and action, searchable from the keyboard"
  - src: screen-report.png
    caption: "The examination report: executive summary, insights, timeline, graph, audit trail and sign-off"
  - src: screen-light.png
    caption: "Plugin results in the light theme; both themes meet WCAG AA contrast"
highlights:
  - "Triage flags hidden processes, masquerading binaries, code injection and suspicious command lines, beside a timeline of the capture."
  - "Treats evidence as hostile: no markup from the image, CSP-locked reports, no CSV formula injection."
  - "About 1,200 headless tests, run on Linux and Windows for every change."
---

## Why I built it

Volatility 3 is the standard tool for memory analysis, but it only runs from the command line. That makes it slow to learn, and its plain-text output isn't tied to an investigation. DumpScope keeps Volatility as the engine and adds what an examiner needs around it: cases, streaming result tables, a merged timeline, automatic triage and a report you can hand over.

| Problem with the bare CLI | What DumpScope does |
| --- | --- |
| Long plugins freeze a naive GUI | Every vol3 run happens in a `QThread` worker that streams rows back through Qt signals. |
| Concurrent runs fight over the symbol cache | A run gate lets one vol3 process run at a time by default. Other runs queue and can be cancelled while they wait. |
| A corrupted symbol cache breaks every later run | The corruption is recognised on stderr and the run is retried once with `--clear-cache`. |
| Downloaded symbols land in a cache shared by every investigation | Each case keeps its own symbols and identifier cache, so a case folder carries every symbol table its results depended on. |
| Investigations span days | A case is a self-contained folder you can reopen, move, archive or hand over. |

## How an investigation runs

1. **New case.** Record the case and examiner details, then drop in the memory image.
2. **Identify the image.** The Case tab shows the OS, how confident the detection is, and the Windows build.
3. **Hash the evidence.** MD5 and SHA-256 are recorded for the image.
4. **Run plugins** from the Artifacts panel. Rows stream into a tab per plugin and are saved to the case.
5. **Bookmark, tag and extract.** Dump a suspicious process's executable, DLLs or memory for further analysis.
6. **Review Triage.** Collect Data runs any plugins it still needs.
7. **Generate a report** with **Ctrl+R**. Verify the folder with `sha256sum -c SHA256SUMS`.

## Triage

The Triage tab puts the leads an examiner would look at first beside a timeline of the whole capture. Selecting a lead shows its evidence and narrows the timeline to its process.

Each lead has a severity, an explanation, the evidence behind it, and the plugin it came from. The rules are written to stay quiet on a clean host: exited parents (normal for `csrss.exe` and `explorer.exe`), System32 paths in any spelling, private-network traffic and listening sockets are not flagged.

The timeline merges timestamps from every plugin run on the image into one chronology: process creation and exit, DLL loads, network connections, threads, user sessions, UserAssist and ShimCache execution, MFT file activity and unloaded drivers. Events reported by several plugins are de-duplicated, and command lines from `cmdline` annotate process and network events.

Time ranges are relative to the image's own first and last events, not to today, because a memory image is frozen at the moment it was acquired.

## Investigation graph

The Graph tab is where you lay out how the evidence connects. Right-click a result row, a bookmark or a finding to put it on the graph, and related items link up on their own: a process to its parent and children, a connection or file to the process with its PID. Draw boxes, arrows and notes around them, group and undo, and the graph goes into the report as laid out.

## Treating evidence as hostile

Everything in a memory image (process names, command lines, paths) can be chosen by an attacker, and a case folder can come from someone else. DumpScope treats both as hostile:

- **No markup from the image.** Qt would otherwise render a process named `<img src="\\host\share\x">` as HTML and fetch the file, which on Windows leaks the examiner's NTLM hash. Image text is always shown as plain text.
- **Reports load nothing.** The HTML report carries a Content-Security-Policy that blocks scripts and remote content.
- **No option injection.** Plugin arguments are passed as `--flag=value`, so a value starting with `-` can't be read as another vol3 option.
- **No formulas in exports.** CSV and TSV cells starting with `= + - @` are defused, following the OWASP rule.
- **Reports can't exfiltrate.** Only files that really lie inside the case folder are bundled, so a planted symlink can't pull `~/.ssh` into a report.
- **No code from the working directory.** Volatility is started with `python -P`, so a planted `volatility3/` package is never imported.

## Reporting

A report is a self-contained folder inside the case: an `index.html` that needs no network or JavaScript, a machine-readable `report.json`, every plugin run as CSV, the timeline, insights, bookmarks, extracted files, the audit trail, and a `SHA256SUMS` manifest compatible with `sha256sum -c`. The investigation graph is drawn in the report as laid out, with tables of its nodes and links.

## Testing

The suite runs headless on Qt's offscreen platform. A stub Volatility emits the awkward output shapes the real CLI can produce, and a fixture of a compromised host (encoded PowerShell, a lookalike `scvhost.exe`, an injected explorer, a rogue `lsass.exe`) drives end-to-end tests through collect, triage and report. GitHub Actions runs ruff, ty and the tests on Linux and Windows for every change.

## Install

DumpScope needs Python 3.12 or newer. [uv](https://docs.astral.sh/uv/) is recommended.

```bash
git clone https://github.com/omnagdaa/dumpscope.git
cd dumpscope
uv sync
uv run python main.py
```

Full details, packaging and troubleshooting are in the [README on GitHub](https://github.com/omnagdaa/dumpscope#readme).

The screenshots show a synthetic test case built from DumpScope's own test fixtures, not real evidence.
