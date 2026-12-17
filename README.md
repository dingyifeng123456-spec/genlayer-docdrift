# DocDrift — Consensus Documentation vs. Source Code Sync Auditor

**DocDrift** is a decentralized documentation-to-code audit protocol and interactive Web3 dApp built on **GenLayer**. It detects stale READMEs, phantom functions, and outdated contract addresses by combining **deterministic source signal extraction** with **two-stage GenLayer web + LLM validator consensus**.

- **Live Web App (GitHub Pages):** https://dingyifeng123456-spec.github.io/genlayer-docdrift/
- **GenLayer Studio Contract:** `0xc6908C7f86Ad945E6e550e7791FeF690d40D955C` ([Studio Explorer](https://explorer-studio.genlayer.com/address/0xc6908C7f86Ad945E6e550e7791FeF690d40D955C))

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
- **Contract (`DocDrift`):** `0xc6908C7f86Ad945E6e550e7791FeF690d40D955C`
- **Deploy Tx (`in_sync_threshold=80`, `minor_drift_threshold=50`):** `0x1e1943b3420b98ef9f0bb7fd0446dd106b63f4ed2c4ac298753992d916fa58cb` (`FINALIZED`)
- **Verified Live Transactions:**
  - `register_project("genlayer-sla-oracle", ...)`: `0x4ab877d3a5e61fbfc480ecc9b4db951c13574aa1c331032c2c26465bd8bd6cf8` (`FINALIZED`)
  - `audit_sync("genlayer-sla-oracle")`: `0x47af3e38c8b6f10b77dd8985ba612cd2f4a60fa28342f5b1a0ee6906cde5140a` (`FINALIZED` — `IN_SYNC`, `95/100`, `12` extracted symbols)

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