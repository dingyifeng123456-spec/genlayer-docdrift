# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
from dataclasses import dataclass
import json
import re
import typing
from genlayer import *


ALLOWED_VERDICTS = ("IN_SYNC", "MINOR_DRIFT", "MAJOR_DRIFT")
MAX_AUDIT_HISTORY = 50
MAX_PAGE_CHARS = 6000
MAX_MISMATCHES = 6
DEFAULT_IN_SYNC_THRESHOLD = 80
DEFAULT_MINOR_DRIFT_THRESHOLD = 50


@allow_storage
@dataclass
class MonitoredProject:
    slug: str
    repo_name: str
    owner: Address
    docs_url: str
    code_url: str
    verdict: str  # PENDING | IN_SYNC | MINOR_DRIFT | MAJOR_DRIFT
    sync_score: u256
    audit_count: u256
    symbols_count: u256
    addresses_count: u256
    mismatches_json: str
    last_summary: str
    active: bool


@allow_storage
@dataclass
class AuditRecord:
    slug: str
    audit_index: u256
    auditor: Address
    verdict: str
    sync_score: u256
    summary: str


def _validate_slug(slug: str) -> str:
    cleaned = slug.strip().lower()
    if not cleaned or len(cleaned) > 64:
        raise ValueError("slug must be 1..64 characters")
    for ch in cleaned:
        if not (ch.isalnum() or ch in ("-", "_")):
            raise ValueError("slug must only contain lowercase alphanumeric, '-', or '_'")
    return cleaned


def _validate_http_url(url: str) -> str:
    cleaned = url.strip()
    if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
        raise ValueError("URL must start with https:// or http://")
    if len(cleaned) > 512 or any(c.isspace() for c in cleaned):
        raise ValueError("URL is invalid or too long")
    return cleaned


def _strip_code_fences(raw: str) -> str:
    text = raw.strip()
    fence = "```"
    if text.startswith(fence):
        lines = text.splitlines()
        if lines and lines[0].startswith(fence):
            lines = lines[1:]
        if lines and lines[-1].strip() == fence:
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def _extract_code_signals(code_text: str) -> tuple[list[str], list[str]]:
    """Deterministically extract function/class symbols and EVM 0x addresses from full fetched source."""
    raw_funcs = re.findall(r"(?:def|function)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(", code_text)
    seen_fn = []
    for fn in raw_funcs:
        if not fn.startswith("_") and fn not in seen_fn:
            seen_fn.append(fn)
        if len(seen_fn) >= 40:
            break

    raw_addrs = re.findall(r"0x[a-fA-F0-9]{40}", code_text)
    seen_addr = []
    for addr in raw_addrs:
        low = addr.lower()
        if low not in seen_addr:
            seen_addr.append(low)
        if len(seen_addr) >= 15:
            break

    return seen_fn, seen_addr


class DocDrift(gl.Contract):
    """Consensus-verified documentation vs. source code drift auditor with deterministic signal extraction."""

    owner: Address
    in_sync_threshold: u256
    minor_drift_threshold: u256
    total_audits: u256
    audit_cursor: u256
    slugs: DynArray[str]
    projects: TreeMap[str, MonitoredProject]
    pair_to_slug: TreeMap[str, str]
    author_counts: TreeMap[Address, u256]
    audits: DynArray[AuditRecord]

    def __init__(
        self,
        in_sync_threshold: int = DEFAULT_IN_SYNC_THRESHOLD,
        minor_drift_threshold: int = DEFAULT_MINOR_DRIFT_THRESHOLD,
    ):
        hi = DEFAULT_IN_SYNC_THRESHOLD if in_sync_threshold == 0 else in_sync_threshold
        lo = DEFAULT_MINOR_DRIFT_THRESHOLD if minor_drift_threshold == 0 else minor_drift_threshold
        if hi < 20 or hi > 100:
            raise ValueError("in_sync_threshold must be between 20 and 100")
        if lo < 1 or lo >= hi:
            raise ValueError("minor_drift_threshold must be >= 1 and < in_sync_threshold")
        self.owner = gl.message.sender_address
        self.in_sync_threshold = u256(hi)
        self.minor_drift_threshold = u256(lo)
        self.total_audits = u256(0)
        self.audit_cursor = u256(0)

    @gl.public.write
    def set_thresholds(self, in_sync_threshold: int, minor_drift_threshold: int) -> None:
        if gl.message.sender_address != self.owner:
            raise PermissionError("Only contract owner can update thresholds")
        if in_sync_threshold < 20 or in_sync_threshold > 100:
            raise ValueError("in_sync_threshold must be between 20 and 100")
        if minor_drift_threshold < 1 or minor_drift_threshold >= in_sync_threshold:
            raise ValueError("minor_drift_threshold must be >= 1 and < in_sync_threshold")
        self.in_sync_threshold = u256(in_sync_threshold)
        self.minor_drift_threshold = u256(minor_drift_threshold)

    @gl.public.write
    def register_project(
        self,
        slug: str,
        repo_name: str,
        docs_url: str,
        code_url: str,
    ) -> None:
        clean_slug = _validate_slug(slug)
        clean_name = repo_name.strip()
        if not clean_name or len(clean_name) > 100:
            raise ValueError("repo_name must be 1..100 characters")
        clean_docs = _validate_http_url(docs_url)
        clean_code = _validate_http_url(code_url)
        if clean_docs == clean_code:
            raise ValueError("docs_url and code_url must be distinct URLs")
        if clean_slug in self.projects:
            raise ValueError(f"Project '{clean_slug}' already exists")

        pair_key = f"{clean_docs}|{clean_code}"
        if pair_key in self.pair_to_slug:
            raise ValueError("This docs_url and code_url pair is already registered")

        sender = gl.message.sender_address
        proj = MonitoredProject(
            slug=clean_slug,
            repo_name=clean_name,
            owner=sender,
            docs_url=clean_docs,
            code_url=clean_code,
            verdict="PENDING",
            sync_score=u256(0),
            audit_count=u256(0),
            symbols_count=u256(0),
            addresses_count=u256(0),
            mismatches_json="[]",
            last_summary="Awaiting first consensus audit.",
            active=True,
        )
        self.projects[clean_slug] = proj
        self.pair_to_slug[pair_key] = clean_slug
        self.slugs.append(clean_slug)
        self.author_counts[sender] = u256(int(self.author_counts.get(sender, u256(0))) + 1)

    @gl.public.write
    def update_project_urls(
        self,
        slug: str,
        docs_url: str,
        code_url: str,
        active: bool,
    ) -> None:
        clean_slug = _validate_slug(slug)
        if clean_slug not in self.projects:
            raise ValueError(f"Unknown project '{clean_slug}'")
        proj = self.projects[clean_slug]
        sender = gl.message.sender_address
        if sender != proj.owner and sender != self.owner:
            raise PermissionError("Only project owner or contract owner can update URLs")

        clean_docs = _validate_http_url(docs_url)
        clean_code = _validate_http_url(code_url)
        if clean_docs == clean_code:
            raise ValueError("docs_url and code_url must be distinct URLs")

        old_pair = f"{proj.docs_url}|{proj.code_url}"
        new_pair = f"{clean_docs}|{clean_code}"
        urls_changed = (clean_docs != proj.docs_url) or (clean_code != proj.code_url)
        if new_pair != old_pair:
            if new_pair in self.pair_to_slug:
                raise ValueError("Target docs_url and code_url pair is already registered")
            if old_pair in self.pair_to_slug:
                del self.pair_to_slug[old_pair]
            self.pair_to_slug[new_pair] = clean_slug

        if urls_changed:
            # Clear stale audit verdict/findings so live reads do not pair old results with unaudited URLs.
            proj.verdict = "PENDING"
            proj.sync_score = u256(0)
            proj.symbols_count = u256(0)
            proj.addresses_count = u256(0)
            proj.mismatches_json = "[]"
            proj.last_summary = "URLs updated; awaiting consensus audit."

        proj.docs_url = clean_docs
        proj.code_url = clean_code
        proj.active = active
        self.projects[clean_slug] = proj

    @gl.public.write
    def audit_sync(self, slug: str) -> str:
        clean_slug = _validate_slug(slug)
        if clean_slug not in self.projects:
            raise ValueError(f"Unknown project '{clean_slug}'")
        proj = self.projects[clean_slug]
        if not proj.active:
            raise ValueError(f"Project '{clean_slug}' is paused")

        docs_url = proj.docs_url
        code_url = proj.code_url
        repo_name = proj.repo_name

        # Stage 1: Deterministic reachability + symbol/address extraction via strict_eq.
        def check_and_extract_signals() -> str:
            docs_resp = gl.nondet.web.get(docs_url)
            if not (200 <= int(docs_resp.status) < 300):
                return json.dumps({"ok": False, "err": f"DOCS_HTTP_ERROR:{int(docs_resp.status)}"})
            docs_body = docs_resp.body.decode("utf-8", errors="replace").strip()
            if len(docs_body) < 30:
                return json.dumps({"ok": False, "err": "DOCS_EMPTY"})

            code_resp = gl.nondet.web.get(code_url)
            if not (200 <= int(code_resp.status) < 300):
                return json.dumps({"ok": False, "err": f"CODE_HTTP_ERROR:{int(code_resp.status)}"})
            code_body = code_resp.body.decode("utf-8", errors="replace").strip()
            if len(code_body) < 30:
                return json.dumps({"ok": False, "err": "CODE_EMPTY"})

            symbols, addrs = _extract_code_signals(code_body)
            return json.dumps({"ok": True, "symbols": symbols, "addrs": addrs}, sort_keys=True)

        signal_json = gl.eq_principle.strict_eq(check_and_extract_signals)
        signal_data = json.loads(signal_json)
        if not signal_data.get("ok"):
            raise ValueError(f"Reachability consensus failed: {signal_data.get('err', 'UNKNOWN')}")

        extracted_symbols = signal_data.get("symbols", [])
        extracted_addrs = signal_data.get("addrs", [])

        hi = int(self.in_sync_threshold)
        lo = int(self.minor_drift_threshold)

        # Stage 2: Comparative cross-page semantic diff anchored on extracted source symbols.
        def run_semantic_diff() -> str:
            docs_text = gl.nondet.web.render(docs_url, mode="text").strip()[:MAX_PAGE_CHARS]
            code_text = gl.nondet.web.render(code_url, mode="text").strip()[:MAX_PAGE_CHARS]

            prompt = (
                f"You are auditing documentation vs. source code consistency for '{repo_name}'.\n"
                f"Extracted public symbols from full source: {json.dumps(extracted_symbols)}\n"
                f"Extracted 0x addresses from full source: {json.dumps(extracted_addrs)}\n"
                f"Compare the documentation excerpt against those extracted symbols/addresses and the code excerpt.\n"
                f"Scoring rubric:\n"
                f"- {hi}..100 => IN_SYNC (docs accurately reflect public symbols, params, and addresses)\n"
                f"- {lo}..{hi - 1} => MINOR_DRIFT (small omissions, outdated examples, or minor mismatches)\n"
                f"- 0..{lo - 1} => MAJOR_DRIFT (documented APIs/addresses contradict or are absent from source)\n\n"
                f"=== DOCUMENTATION EXCERPT ===\n{docs_text}\n\n"
                f"=== SOURCE CODE EXCERPT ===\n{code_text}\n\n"
                "Respond ONLY with valid JSON matching:\n"
                '{"sync_score": <integer 0..100>, "verdict": "IN_SYNC" | "MINOR_DRIFT" | "MAJOR_DRIFT", '
                '"mismatches": ["<concise mismatch or confirmation item>"], '
                '"summary": "<concise summary under 180 characters>"}'
            )
            return gl.nondet.exec_prompt(prompt)

        raw_eval = gl.eq_principle.prompt_comparative(
            run_semantic_diff,
            "Both evaluations must agree on 'verdict' (exact string: IN_SYNC, MINOR_DRIFT, or MAJOR_DRIFT) "
            "and have 'sync_score' within +/- 10 points.",
        )

        parsed = json.loads(_strip_code_fences(raw_eval))
        score = int(parsed.get("sync_score", 0))
        if score < 0 or score > 100:
            raise ValueError(f"sync_score out of range: {score}")

        if score >= hi:
            verdict = "IN_SYNC"
        elif score >= lo:
            verdict = "MINOR_DRIFT"
        else:
            verdict = "MAJOR_DRIFT"

        raw_mismatches = parsed.get("mismatches", [])
        if not isinstance(raw_mismatches, list):
            raw_mismatches = []
        clean_mismatches = [
            str(item).strip()[:160]
            for item in raw_mismatches
            if str(item).strip()
        ][:MAX_MISMATCHES]

        summary = str(parsed.get("summary", "")).strip()[:180]
        if not summary:
            raise ValueError("Audit summary must not be empty")

        next_audit_count = int(proj.audit_count) + 1
        next_total = int(self.total_audits) + 1

        proj.verdict = verdict
        proj.sync_score = u256(score)
        proj.audit_count = u256(next_audit_count)
        proj.symbols_count = u256(len(extracted_symbols))
        proj.addresses_count = u256(len(extracted_addrs))
        proj.mismatches_json = json.dumps(clean_mismatches, ensure_ascii=False)
        proj.last_summary = summary
        self.projects[clean_slug] = proj
        self.total_audits = u256(next_total)

        self._append_audit(
            AuditRecord(
                slug=clean_slug,
                audit_index=u256(next_audit_count),
                auditor=gl.message.sender_address,
                verdict=verdict,
                sync_score=u256(score),
                summary=summary,
            )
        )
        return verdict

    def _append_audit(self, record: AuditRecord) -> None:
        if len(self.audits) < MAX_AUDIT_HISTORY:
            self.audits.append(record)
            return
        slot = int(self.audit_cursor) % MAX_AUDIT_HISTORY
        self.audits[slot] = record
        self.audit_cursor = u256((slot + 1) % MAX_AUDIT_HISTORY)

    def _serialize_project(self, p: MonitoredProject) -> dict[str, typing.Any]:
        try:
            mismatches = json.loads(p.mismatches_json)
        except Exception:
            mismatches = []
        return {
            "slug": p.slug,
            "repo_name": p.repo_name,
            "owner": str(p.owner),
            "docs_url": p.docs_url,
            "code_url": p.code_url,
            "verdict": p.verdict,
            "sync_score": int(p.sync_score),
            "audit_count": int(p.audit_count),
            "symbols_count": int(p.symbols_count),
            "addresses_count": int(p.addresses_count),
            "mismatches": mismatches,
            "last_summary": p.last_summary,
            "active": p.active,
        }

    @gl.public.view
    def get_project(self, slug: str) -> dict[str, typing.Any]:
        clean_slug = _validate_slug(slug)
        if clean_slug not in self.projects:
            raise ValueError(f"Unknown project '{clean_slug}'")
        return self._serialize_project(self.projects[clean_slug])

    @gl.public.view
    def list_projects(self, verdict_filter: str = "") -> list[dict[str, typing.Any]]:
        filt = verdict_filter.strip().upper()
        items = []
        for i in range(len(self.slugs)):
            s = self.slugs[i]
            proj = self.projects[s]
            if not filt or proj.verdict == filt:
                items.append(self._serialize_project(proj))
        return items

    @gl.public.view
    def get_audit_history(self, slug: str) -> list[dict[str, typing.Any]]:
        clean_slug = _validate_slug(slug)
        if clean_slug not in self.projects:
            raise ValueError(f"Unknown project '{clean_slug}'")
        out = []
        for i in range(len(self.audits)):
            rec = self.audits[i]
            if rec.slug == clean_slug:
                out.append(
                    {
                        "slug": rec.slug,
                        "audit_index": int(rec.audit_index),
                        "auditor": str(rec.auditor),
                        "verdict": rec.verdict,
                        "sync_score": int(rec.sync_score),
                        "summary": rec.summary,
                    }
                )
        return out

    @gl.public.view
    def get_stats(self) -> dict[str, typing.Any]:
        in_sync = 0
        minor = 0
        major = 0
        pending = 0
        for i in range(len(self.slugs)):
            v = self.projects[self.slugs[i]].verdict
            if v == "IN_SYNC":
                in_sync += 1
            elif v == "MINOR_DRIFT":
                minor += 1
            elif v == "MAJOR_DRIFT":
                major += 1
            else:
                pending += 1
        return {
            "project_count": len(self.slugs),
            "total_audits": int(self.total_audits),
            "in_sync_count": in_sync,
            "minor_drift_count": minor,
            "major_drift_count": major,
            "pending_count": pending,
            "in_sync_threshold": int(self.in_sync_threshold),
            "minor_drift_threshold": int(self.minor_drift_threshold),
            "owner": str(self.owner),
      }
