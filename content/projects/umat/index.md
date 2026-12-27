---
title: "UMAT"
seoTitle: "UMAT: Malware Analysis Suite for Windows and Android | Om Nagda"
os: "Linux"
team: true
date: 2026-11-02
weight: 2
description: "UMAT, a team-built malware analysis suite: Windows executables and Android APKs run in isolated guests, ending in one hash-chained report."
lede: "Unified Malware Analysis and Triage. An investigator submits a suspicious Windows executable or Android APK and gets back one report: what the sample touched on the device, what it sent over the network, and how sure the system is about each finding."
stack: ["Python", "PostgreSQL", "CAPEv2", "MobSF", "Frida"]
language: "Python"
summary: "A malware detection and behavioural analysis suite for Windows executables and Android APKs, built as a team of four. One intake, isolated detonation, one hash-chained report."
build:
  publishResources: false  # Publish only the image variants used by the site.
screenshots:
  - src: screen-case.png
    caption: "A finished case: the unified verdict, what the sample accessed and where it connected, with PDF, JSON and CSV export"
  - src: screen-case-findings.png
    caption: "Findings from the Windows and C2 modules, each with its confidence tier, evidence level and ATT&CK technique"
  - src: screen-queue.png
    caption: "The case queue across Windows and Android samples, with run status and verdict"
  - src: screen-submit.png
    caption: "Starting an analysis: one upload, the platform is detected, isolated networking by default"
highlights:
  - "One intake for Windows executables and Android APKs: static triage, then detonation in a disposable guest on a network with no route out."
  - "Host behaviour and full packet capture are recorded from outside the guest, then correlated: what the sample accessed against what it sent."
  - "Every finding carries the rule that produced it and one of five confidence tiers, in a role-filtered, hash-chained report."
---

## What it does

Windows and Android malware are usually studied with different tools that produce different outputs and differently shaped reports. UMAT puts both through one process: the same upload step, the same isolated test environment, the same evidence vocabulary and the same report layout. Everything runs offline.

The report is built to be used as evidence, not just as a quick check. Every finding shows which rule produced it, how confident the system is, and what limits applied to that run. Evidence records are chained with SHA-256 hashes, so a later change can be detected.

## How a case runs

1. **Static triage.** The sample is examined without running it. Archives such as `.zip` are rejected with a request to submit the file inside, and a sample seen before is flagged for confirmation instead of being re-analysed.
2. **Detonation.** The sample runs inside a disposable guest, reset for every file, on a network with no route out unless an operator allows it.
3. **Capture.** Host activity and network traffic are recorded from outside the guest, where the sample cannot reach or alter them.
4. **Correlation and report.** What the sample accessed on the device is compared with what it sent, every finding is graded, and one role-filtered report is produced as PDF, JSON or CSV.

## Architecture

The suite is four parts. UMAT is the control plane: intake, chain of custody, scheduling, aggregation, reporting, the web console and the PostgreSQL database. Three analysis workers do the work and never talk to the database directly:

| Worker | Role |
|---|---|
| Windows | Static triage, CAPEv2 detonation, host telemetry, packet capture |
| C2 and exfiltration | Offline network analysis, attribution, host and network correlation |
| Android | MobSF static analysis, a ReDroid dynamic run with Frida instrumentation, traffic capture |

Workers ask the control plane for work and report back with signed evidence bundles. They hold a scoped credential and an Ed25519 key, never the database password, and a worker that stops responding has its lease recorded as expired rather than timed out, because the two mean different things in an evidence log.

## Evidence model

Both platforms land in the same vocabulary: 17 data types (credentials, keystrokes, SMS, location and so on) and five ordered confidence tiers, from allowlisted to confirmed. A behavioural signal on its own stays a candidate; reaching a higher tier needs an independent source. Findings are capped automatically when a run had limits, for example when network responses were simulated or host telemetry was degraded.

## Safety boundary

- Samples run only inside a disposable guest on an isolated network; capture happens outside it.
- Outbound traffic is blocked by default. The Android network is internal only.
- TLS certificate pinning is reported, never bypassed, because a bypassed pin is an altered run.

## Team

Built by a team of four for problem statement ERH26_PS_04 (Cybersecurity and Malware Analysis). The source code is private.

The screenshots show the control plane running locally with demo cases. Every address and domain in them comes from the ranges reserved for documentation, not from a real sample.
