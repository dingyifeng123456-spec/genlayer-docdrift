# DocDrift — Consensus Documentation vs. Source Code Sync Auditor

**DocDrift** is a decentralized documentation-to-code audit protocol and interactive Web3 dApp built on **GenLayer**. It detects stale READMEs, phantom functions, and outdated contract addresses by combining **deterministic source signal extraction** with **two-stage GenLayer web + LLM validator consensus**.

- **Live Web App (GitHub Pages):** https://dingyifeng123456-spec.github.io/genlayer-docdrift/
- **GenLayer Studio Contract:** `0x6bB2DA30Fe97392F378052cA5D221ECab0c1985e` ([Studio Explorer](https://explorer-studio.genlayer.com/address/0x6bB2DA30Fe97392F378052cA5D221ECab0c1985e))

---

## Why GenLayer Consensus?

Traditional EVM smart contracts cannot fetch external documentation or verify whether a repository's `README.md` still matches its source code. `DocDrift` solves this natively on-chain:

```text
  register_project(slug, repo_name, docs_url, code_url)
           │
           ▼
  audit_sync(slug)
   ├─ Stage 1 [gl.eq_principle.strict_eq + gl.nondet.web.get]
   │    • Verifies HTTP 2xx + non-empty bodies on both URLs
   │    • Deterministically extracts public functions & 0x addresses (_extract_code_signals)
   ├─ Stage 2 [gl.eq_principle.prompt_comparative + web.render + exec_prompt]
   │    • Compares live docs excerpt against extracted source symbols & code excerpt
   └─ Stage 3 [Deterministic Thresholds + Bounded Ring Buffer]
        • Enforces IN_SYNC (>= 80) | MINOR_DRIFT (50–79) | MAJOR_DRIFT (< 50)
        • Appends AuditRecord into a 50-slot ring buffer (MAX_AUDIT_HISTORY = 50)
```

---

## Features

- **4 Interactive Views (`index.html`, `assets/app.js`, `assets/styles.css`, `assets/logic.js`)**:
  - **Audited Repos**: Interactive HTML5 `<canvas>` 3D horizon hero, QuickScan URL bar, left-accent Bento metrics, search/filter/sort, CSV export, and dual inline SVG gauges (`Sync Score` ring + `Drift Risk` speedometer).
  - **Audit Workbench**: Register `(docs_url, code_url)` pairs with anti-spam/pair deduplication, quick presets, and real-time 3-stage dispatch progress bar & terminal log.
  - **Diagnosis Report (`#project=<slug>`)**: Shareable deep-link report with telemetry pills, multi-segment SVG Donut chart, mismatch checklist, audit history timeline, JSON report export, and **Copy README Badge**.
  - **Consensus Architecture**: Interactive overview + full **EN / 中文** switching + EIP-6963 multi-wallet connect & one-click GenLayer Studio (`61999`) network switch.

---

## Live GenLayer Studio Proof

- **Network:** GenLayer Studio (`chainId: 61999`, `https://studio.genlayer.com/api`)
- **Contract (`DocDrift`):** `0x6bB2DA30Fe97392F378052cA5D221ECab0c1985e`
- **Deploy Tx (`in_sync_threshold=80`, `minor_drift_threshold=50`):** `0x353576827370c0c194df9602dc149bf570687d0f5afe855844ebd0ffaaab799d` (`FINALIZED`)
- **Verified Live Transactions:**
  - `register_project("genlayer-sla-oracle", ...)`: `0x32461f1b2089489c842416173c36f68ab93542f786882b2e79e70fc160ec7d29` (`FINALIZED`)
  - `audit_sync("genlayer-sla-oracle")`: `0x4ecdce0d97ef4c2008d4b196bf833888dbfb78b6294f341ed0c1b90d59fe51f2` (`FINALIZED` — `IN_SYNC`, `90/100`, `12` extracted symbols; accurately detected two undocumented methods `set_sla_thresholds` and `update_service` in README!)
  - `register_project("genlayer-semantic-registry", ...)`: `0x6f4b8acc8eea466c18c130db8503674b27070805668c192cff9faf7682455267` (`FINALIZED`)

---

## Running Tests Locally

```bash
python3 -m unittest discover -s tests -v
```

Serves static web app locally:

```bash
python3 -m http.server 8790 --bind 127.0.0.1
```

---

## Limitations

- Single-file excerpts in Stage 2 LLM evaluation are capped at `MAX_PAGE_CHARS = 6000`; deterministic symbol extraction (`_extract_code_signals`) runs on the full fetched `code_url` payload first to preserve symbol coverage.
- Works best with raw plain-text URLs (`raw.githubusercontent.com/...`) rather than heavy HTML wrappers.