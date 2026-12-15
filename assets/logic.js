export const IN_SYNC_THRESHOLD = 80;
export const MINOR_DRIFT_THRESHOLD = 50;

export function validateSlug(slug) {
  const cleaned = String(slug || "").trim().toLowerCase();
  if (!cleaned || cleaned.length > 64) {
    return { ok: false, errorKey: "errSlugLen" };
  }
  if (!/^[a-z0-9_-]+$/.test(cleaned)) {
    return { ok: false, errorKey: "errSlugChars" };
  }
  return { ok: true, value: cleaned };
}

export function validateHttpUrl(raw) {
  const cleaned = String(raw || "").trim();
  if (!cleaned || cleaned.length > 512 || /\s/.test(cleaned)) {
    return { ok: false, errorKey: "errUrlInvalid" };
  }
  try {
    const u = new URL(cleaned);
    if (u.protocol !== "https:" && u.protocol !== "http:") {
      return { ok: false, errorKey: "errUrlProto" };
    }
    return { ok: true, value: cleaned };
  } catch {
    return { ok: false, errorKey: "errUrlInvalid" };
  }
}

export function verdictFromScore(score, hi = IN_SYNC_THRESHOLD, lo = MINOR_DRIFT_THRESHOLD) {
  const n = Number(score);
  if (n >= hi) return "IN_SYNC";
  if (n >= lo) return "MINOR_DRIFT";
  return "MAJOR_DRIFT";
}

export function filterAndSortProjects(projects, { query = "", verdict = "ALL", sort = "scoreDesc" } = {}) {
  const q = String(query || "").trim().toLowerCase();
  const filtered = projects.filter((p) => {
    if (verdict !== "ALL" && p.verdict !== verdict) return false;
    if (!q) return true;
    const hay = [p.slug, p.repo_name, p.last_summary, p.docs_url, p.code_url]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });

  const copy = [...filtered];
  copy.sort((a, b) => {
    if (sort === "scoreAsc") return (a.sync_score || 0) - (b.sync_score || 0);
    if (sort === "auditsDesc") return (b.audit_count || 0) - (a.audit_count || 0);
    if (sort === "nameAsc") return String(a.repo_name).localeCompare(String(b.repo_name));
    return (b.sync_score || 0) - (a.sync_score || 0);
  });
  return copy;
}

export function escapeCsvCell(val) {
  const s = String(val ?? "");
  if (/[",\n\r]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

export function projectsToCsv(projects) {
  const headers = [
    "slug",
    "repo_name",
    "verdict",
    "sync_score",
    "audit_count",
    "docs_url",
    "code_url",
    "last_summary",
  ];
  const lines = [headers.join(",")];
  for (const p of projects) {
    lines.push(headers.map((h) => escapeCsvCell(p[h])).join(","));
  }
  return lines.join("\n");
}
