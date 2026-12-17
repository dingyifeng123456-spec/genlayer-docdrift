import {
  validateSlug,
  validateHttpUrl,
  verdictFromScore,
  filterAndSortProjects,
  projectsToCsv,
} from "./logic.js";

const STUDIO_CHAIN = {
  id: 61999,
  hex: "0xf22f",
  name: "GenLayer Studio",
  rpcUrl: "https://studio.genlayer.com/api",
  explorerUrl: "https://explorer-studio.genlayer.com",
};

const DEFAULT_CONTRACT_ADDRESS = "0xc6908C7f86Ad945E6e550e7791FeF690d40D955C";

const SEED_PROJECTS = [
  {
    slug: "genlayer-sla-oracle",
    repo_name: "GenLayer SLA Oracle",
    owner: "0x5E9a5Eade944E6492BAD6CC3b1A131D698A90D98",
    docs_url: "https://raw.githubusercontent.com/dingyifeng123456-spec/genlayer-sla-oracle/main/README.md",
    code_url: "https://raw.githubusercontent.com/dingyifeng123456-spec/genlayer-sla-oracle/main/contracts/sla_oracle.py",
    verdict: "IN_SYNC",
    sync_score: 90,
    audit_count: 1,
    symbols_count: 12,
    addresses_count: 0,
    mismatches: [
      "Documented public methods (register_service, probe_service, classify_incident, get_uptime_bps, is_sla_breached, get_service_status, get_incident_history, list_services) match code",
      "Constructor defaults (3, 9900), the 50-incident cap, and the 4 severity values match the code",
      "Docs omit set_sla_thresholds and update_service, which are public write methods",
    ],
    mismatches_zh: [
      "文档记录的公开方法（register_service、probe_service、classify_incident 等）与源码吻合",
      "构造函数默认值（3, 9900）、50 条事件上限与 4 种严重度枚举一致",
      "文档遗漏了 set_sla_thresholds 和 update_service 两个公开写方法",
    ],
    last_summary: "Docs match the source API and defaults. Minor omissions: set_sla_thresholds and update_service are undocumented.",
    last_summary_zh: "文档与源码接口及默认值基本一致；仅遗漏 set_sla_thresholds 和 update_service 两个方法说明。",
    active: true,
    history: [
      { audit_index: 1, auditor: "0x5E9a...0D98", verdict: "IN_SYNC", sync_score: 90, summary: "Finalized Studio consensus audit (tx 0x4ecd...51f2).", summary_zh: "GenLayer Studio 真机共识审计已确认（交易 0x4ecd...51f2）。" },
    ],
  },
  {
    slug: "genlayer-semantic-registry",
    repo_name: "GenLayer Semantic Registry",
    owner: "0x1d0337d2062eb3e512e2fe55b2e7a73bee371306",
    docs_url: "https://raw.githubusercontent.com/dingyifeng123456-spec/genlayer-semantic-registry/main/README.md",
    code_url: "https://raw.githubusercontent.com/dingyifeng123456-spec/genlayer-semantic-registry/main/contracts/semantic_registry.py",
    verdict: "IN_SYNC",
    sync_score: 94,
    audit_count: 1,
    symbols_count: 9,
    addresses_count: 1,
    mismatches: [],
    mismatches_zh: [],
    last_summary: "Two-stage strict_eq + prompt_comparative lifecycle and challenge_entry docs align with contract implementation.",
    last_summary_zh: "两阶段 strict_eq + prompt_comparative 共识流程与 challenge_entry 复议逻辑和合约源码一致。",
    active: true,
    history: [
      { audit_index: 1, auditor: "0x1d03...1306", verdict: "IN_SYNC", sync_score: 94, summary: "Policy rubric, quotas, and Studio contract address verified.", summary_zh: "已核验评审准则、作者限额与 Studio 部署合约地址。" },
    ],
  },
  {
    slug: "legacy-escrow-v3-docs",
    repo_name: "Legacy Escrow Snapshot",
    owner: "0xe90be75a2c4f2707a641f825841cfe35a3b7befb",
    docs_url: "https://example.org/legacy-v3-readme",
    code_url: "https://example.org/current-v31-contract",
    verdict: "MAJOR_DRIFT",
    sync_score: 38,
    audit_count: 1,
    symbols_count: 82,
    addresses_count: 2,
    mismatches: [
      "Docs claim 21 public methods (v3), but source exports 82 methods (interface_version 31).",
      "README references superseded contract 0x51A9...eCC9 instead of active deployment.",
      "Documented judge() function renamed to judge_delivery() in contract source.",
    ],
    mismatches_zh: [
      "文档仍宣称 21 个接口（v3），但实际源码已导出 82 个方法（interface_version 31）。",
      "README 仍指向已废弃旧合约 0x51A9...eCC9，而非当前活跃部署。",
      "文档中的 judge() 函数在源码中已更名为 judge_delivery()。",
    ],
    last_summary: "Documentation describes obsolete v3 interface and outdated contract address.",
    last_summary_zh: "文档仍停留在已废弃的 v3 接口描述，且合约地址与当前部署不匹配。",
    active: true,
    history: [
      { audit_index: 1, auditor: "0xe90b...befb", verdict: "MAJOR_DRIFT", sync_score: 38, summary: "3 critical mismatches detected between README and v31 contract.", summary_zh: "检测到 README 与 v31 合约之间存在 3 处严重不一致。" },
    ],
  },
];

const ROTATING_WORDS = {
  en: ["Verify Code Sync", "Catch Stale Docs", "Prove Spec Integrity"],
  zh: ["核验代码一致性", "抓出过期文档", "链上存证不撒谎"],
};

const I18N = {
  en: {
    brandSub: "GenLayer Docs vs. Code Auditor",
    navBoard: "Audited Repos",
    navAudit: "Audit Workbench",
    navReport: "Diagnosis Report",
    navConsensus: "Consensus",
    modeDemo: "Demo Mode",
    modeLive: "Studio Live",
    connectWallet: "Connect Wallet",
    networkLabel: "Network:",
    contractLabel: "Contract:",
    contractPending: "Demo Simulation",
    switchChain: "Switch Studio Net",
    refresh: "Refresh",
    heroKicker: "GENLAYER TWO-STAGE WEB + LLM CONSENSUS",
    heroTitleLead: "Audit Every Protocol",
    heroCtaPrimary: "Launch QuickScan →",
    heroCtaPrimarySub: "Register Docs + Source & Dispatch AI Nodes",
    heroCtaSecondary: "How Consensus Works",
    heroCtaSecondarySub: "strict_eq + prompt_comparative Architecture",
    quickScanBadge: "QUICKSCAN",
    quickScanBtn: "Scan Pair →",
    qsDocsPlaceholder: "Docs raw URL (https://raw.githubusercontent.com/.../README.md)",
    qsCodePlaceholder: "Source raw URL (https://raw.githubusercontent.com/.../contract.py)",
    workbenchKicker: "ON-CHAIN DISPATCH TERMINAL",
    consKicker: "PROTOCOL ARCHITECTURE",
    boardDesc: "Catch stale READMEs, phantom functions, and outdated contract addresses before users or integrators do. Every audit runs deterministic symbol extraction + two-stage GenLayer validator consensus.",
    optAll: "All verdicts",
    sortScoreDesc: "Score: High to Low",
    sortScoreAsc: "Score: Low to High",
    sortAuditsDesc: "Most Audited",
    sortNameAsc: "Name A–Z",
    exportCsv: "Export CSV",
    searchPlaceholder: "Search repo, slug, or summary...",
    statProjects: "Audited Projects",
    statAudits: "Consensus Audits",
    statInSync: "In Sync (>= 80)",
    statDrifted: "Drifted (< 80)",
    heroMetricPass: "Sync Pass Rate",
    lblDocs: "Docs:",
    lblCode: "Code:",
    lblSyncScore: "Sync Score",
    lblDriftRisk: "Drift Risk",
    auditsSuffix: "audits",
    symbolsSuffix: "symbols",
    addrsSuffix: "0x addr",
    btnOpenReport: "Open Report",
    btnReaudit: "Re-audit",
    btnCopyLink: "Copy Share Link",
    btnCopyBadge: "Copy README Badge",
    badgeCopied: "Markdown badge copied for README.md",
    linkCopied: "Share link copied to clipboard",
    auditTitle: "Register & Run Consensus Audit",
    auditDesc: "Register a public documentation URL alongside its canonical source code URL, then dispatch GenLayer validators to verify reachability, extract source symbols, and compute a semantic drift report.",
    registerHeading: "1. Register Docs + Code Pair",
    presetSla: "Preset: SLAOracle (In Sync)",
    presetReg: "Preset: SemanticRegistry (In Sync)",
    presetDrift: "Preset: Drifted Docs Example",
    lblSlug: "Project Slug",
    hintSlug: "Lowercase letters, digits, '-' or '_' (1–64 chars).",
    lblRepoName: "Project Name",
    lblDocsUrl: "Documentation URL (Raw Markdown / Docs Page)",
    lblCodeUrl: "Source Code URL (Raw Contract / Source File)",
    btnRegister: "Register Project Pair",
    runAuditHeading: "2. Dispatch Consensus Audit",
    runAuditHint: "Select a registered project below to run Stage 1 (reachability + symbol extraction) and Stage 2 (prompt_comparative semantic diff).",
    lblTargetProject: "Target Project (Registered)",
    btnRunAudit: "Run audit_sync(slug)",
    auditIdleLabel: "Ready for validator dispatch",
    auditStage1Lbl: "Stage 1: strict_eq signal extraction...",
    auditStage2Lbl: "Stage 2: prompt_comparative semantic diff...",
    auditStage3Lbl: "Stage 3: finalizing on-chain verdict...",
    stage1Title: "Stage 1 · strict_eq Reachability & Signal Extraction",
    stage1Desc: "Validators fetch both URLs via gl.nondet.web.get() and deterministically extract public function names and 0x addresses.",
    stage2Title: "Stage 2 · prompt_comparative Semantic Diff",
    stage2Desc: "Validators cross-check docs against extracted symbols and source excerpts within +/- 10 score tolerance.",
    stage3Title: "Stage 3 · Deterministic State & Ring Buffer",
    stage3Desc: "Contract maps sync_score to IN_SYNC / MINOR_DRIFT / MAJOR_DRIFT and appends an AuditRecord to bounded history.",
    consTitle: "How DocDrift Consensus Works",
    consDesc: "Traditional EVM contracts cannot read external documentation or source repositories. DocDrift combines deterministic symbol extraction with GenLayer's native web + LLM consensus primitives.",
    consCard1Title: "1. Deterministic Anti-Spam & Pair Deduplication",
    consCard1Body: "Slugs and (docs_url, code_url) pairs are deduplicated on-chain via TreeMap indexes. Only project owners or the contract owner can update URLs or pause a project.",
    consCard2Title: "2. Signal Extraction + Two-Stage Consensus",
    consCard2Body: "Stage 1 enforces gl.eq_principle.strict_eq on HTTP status and extracts full-source function signatures & 0x addresses. Stage 2 runs prompt_comparative against those anchors.",
    consCard3Title: "3. Threshold-Enforced Verdicts & Ring History",
    consCard3Body: "Instead of trusting raw LLM verdict labels, the contract deterministically computes IN_SYNC (>= 80), MINOR_DRIFT (50–79), or MAJOR_DRIFT (< 50) from sync_score and keeps a 50-slot ring buffer.",
    errSlugLen: "Slug must be 1–64 characters.",
    errSlugChars: "Slug may only contain lowercase letters, digits, '-' or '_'.",
    errRepoName: "Project name must be 1–100 characters.",
    errUrlInvalid: "Enter a valid HTTP/HTTPS URL with no spaces.",
    errUrlProto: "URL must start with https:// or http://.",
    errUrlsSame: "Documentation URL and Source Code URL must be different.",
    errSlugExists: "A project with this slug already exists.",
    errPairExists: "This docs_url and code_url pair is already registered.",
    noMatches: "No projects match the current filter.",
    reportEmpty: "Select a project from Audited Repos to view its detailed diagnosis report.",
    backToBoard: "← Back to Audited Repos",
    reportScore: "Sync Score",
    reportSymbols: "Extracted Symbols",
    reportAddrs: "0x Addresses",
    reportBarLabel: "Consensus Verification Progress",
    reportBreakdownTitle: "Integrity & Drift Breakdown",
    reportTileSync: "Sync Coverage",
    reportTileDrift: "Drift Gap",
    reportTileIssues: "Flagged Mismatches",
    reportTileAudits: "Completed Audits",
    reportMismatches: "Detected Mismatches & Notes",
    reportNoMismatches: "No mismatches detected — documentation accurately reflects source code.",
    reportTimeline: "Consensus Audit History",
    exportJson: "Export Audit Report JSON →",
    close: "Close",
    cancel: "Cancel",
    confirm: "Confirm",
    walletPickTitle: "Select Wallet Provider",
    walletMissingTitle: "No Browser Wallet Detected",
    walletMissingBody: "No MetaMask / OKX wallet extension was detected in this browser. You can test every page and run full Demo Mode audits right away, or install an EVM wallet to sign live GenLayer Studio transactions.",
    registeredOk: "Project registered!",
    auditComplete: "Consensus audit finalized: {verdict} ({score}/100)",
    livePendingNeedWallet: "Connect a wallet on GenLayer Studio (61999) to submit live write transactions, or switch to Demo Mode.",
    chainSwitched: "Wallet switched to GenLayer Studio (61999).",
    chainSwitchErr: "Could not switch wallet network automatically. Add RPC https://studio.genlayer.com/api (Chain ID 61999).",
  },
  zh: {
    brandSub: "GenLayer 文档与代码一致性巡检台",
    navBoard: "巡检仓库榜",
    navAudit: "发起巡检台",
    navReport: "诊断报告详情",
    navConsensus: "共识原理",
    modeDemo: "演示模式",
    modeLive: "链上模式",
    connectWallet: "连接钱包",
    networkLabel: "网络：",
    contractLabel: "合约：",
    contractPending: "演示模拟模式",
    switchChain: "切换 Studio 网络",
    refresh: "刷新数据",
    heroKicker: "GENLAYER 两阶段网页 + 多模型共识",
    heroTitleLead: "审计每一份协议文档",
    heroCtaPrimary: "立即发起巡检 →",
    heroCtaPrimarySub: "登记文档与源码并派遣 AI 节点核对",
    heroCtaSecondary: "查看共识架构",
    heroCtaSecondarySub: "strict_eq 信号抽取 + prompt_comparative",
    quickScanBadge: "快速扫描",
    quickScanBtn: "一键对比 →",
    qsDocsPlaceholder: "文档 Raw 链接（https://raw.githubusercontent.com/.../README.md）",
    qsCodePlaceholder: "源码 Raw 链接（https://raw.githubusercontent.com/.../contract.py）",
    workbenchKicker: "链上共识巡检终端",
    consKicker: "协议技术架构",
    boardDesc: "提前抓出过期 README、文档写了但代码里没有的“幽灵函数”以及错误合约地址。每次审计都由链上确定性符号抽取 + 两阶段 GenLayer 共识完成。",
    optAll: "全部状态",
    sortScoreDesc: "健康分：高 → 低",
    sortScoreAsc: "健康分：低 → 高",
    sortAuditsDesc: "审计次数最多",
    sortNameAsc: "名称 A–Z",
    exportCsv: "导出 CSV",
    searchPlaceholder: "搜索项目名、Slug 或摘要...",
    statProjects: "已巡检项目",
    statAudits: "累计共识审计",
    statInSync: "同步达标 (>= 80)",
    statDrifted: "存在漂移 (< 80)",
    heroMetricPass: "同步达标率",
    lblDocs: "文档：",
    lblCode: "源码：",
    lblSyncScore: "同步健康分",
    lblDriftRisk: "漂移风险分",
    auditsSuffix: "次审计",
    symbolsSuffix: "个函数符号",
    addrsSuffix: "个地址",
    btnOpenReport: "查看诊断报告",
    btnReaudit: "复检更新",
    btnCopyLink: "复制分享链接",
    btnCopyBadge: "复制 README 徽章",
    badgeCopied: "已复制 Markdown 徽章，可直接贴入 README.md",
    linkCopied: "分享链接已复制",
    auditTitle: "注册并执行链上一致性巡检",
    auditDesc: "填入公开文档地址与对应源码地址，派遣 GenLayer 节点验证网页可达性、自动抽取源码符号，并生成结构化差异诊断报告。",
    registerHeading: "1. 注册文档 + 源码组合",
    presetSla: "预设：SLAOracle（同步良好）",
    presetReg: "预设：SemanticRegistry（同步良好）",
    presetDrift: "预设：过期文档漂移示例",
    lblSlug: "项目标识（Slug）",
    hintSlug: "仅限小写字母、数字、'-' 或 '_'（1–64 字符）。",
    lblRepoName: "项目名称",
    lblDocsUrl: "文档地址（Raw Markdown 或公开文档页）",
    lblCodeUrl: "源码地址（Raw 合约或源码文件）",
    btnRegister: "注册巡检项目",
    runAuditHeading: "2. 触发链上共识巡检",
    runAuditHint: "选择一个已注册的项目，执行第一阶段（可达性与符号抽取）与第二阶段（prompt_comparative 语义比对）。",
    lblTargetProject: "选择要检查的项目（已注册）",
    btnRunAudit: "执行 audit_sync(slug)",
    auditIdleLabel: "等待派遣验证节点",
    auditStage1Lbl: "阶段一：strict_eq 抽取函数签名与地址...",
    auditStage2Lbl: "阶段二：prompt_comparative 多节点语义对比...",
    auditStage3Lbl: "阶段三：写入链上裁决与环形审计日志...",
    stage1Title: "阶段一 · strict_eq 链接可达性与符号抽取",
    stage1Desc: "验证节点通过 gl.nondet.web.get() 独立抓取文档与源码，确定性抽取出公开函数名和 0x 地址清单。",
    stage2Title: "阶段二 · prompt_comparative 语义差异审计",
    stage2Desc: "验证节点基于抽取出的真实函数清单和文本摘要做交叉比对，评分容差控制在 ±10 分内。",
    stage3Title: "阶段三 · 确定性阈值判定与环形历史",
    stage3Desc: "合约按阈值确定性映射到 IN_SYNC / MINOR_DRIFT / MAJOR_DRIFT，并写入最多 50 条的环形审计记录。",
    consTitle: "DocDrift 共识机制说明",
    consDesc: "传统 EVM 智能合约无法读取外部文档与 GitHub 源码。DocDrift 结合确定性符号抽取与 GenLayer 原生联网+多模型共识，产出可公开核验的裁决。",
    consCard1Title: "1. 防垃圾与 URL 组合去重",
    consCard1Body: "通过 TreeMap 索引对 Slug 和（文档 URL + 源码 URL）组合去重，仅项目创建者或合约所有者可修改链接或暂停项目。",
    consCard2Title: "2. 符号抽取 + 两阶段共识",
    consCard2Body: "第一阶段用 strict_eq 过滤死链并抽取源码函数签名与 0x 地址；第二阶段用 prompt_comparative 锚定这些符号比对文档。",
    consCard3Title: "3. 阈值强制映射与有界存储",
    consCard3Body: "合约不盲信 LLM 输出的标签，而是由链上阈值（>=80 同步、50–79 轻度漂移、<50 严重漂移）强制决定最终状态。",
    errSlugLen: "Slug 长度需在 1–64 个字符之间。",
    errSlugChars: "Slug 只能包含小写字母、数字、'-' 或 '_'。",
    errRepoName: "项目名称需在 1–100 个字符之间。",
    errUrlInvalid: "请输入有效的 HTTP/HTTPS 网址（不能含空格）。",
    errUrlProto: "网址必须以 https:// 或 http:// 开头。",
    errUrlsSame: "文档地址与源码地址不能相同。",
    errSlugExists: "该 Slug 已被注册。",
    errPairExists: "这组文档与源码链接已经注册过了。",
    noMatches: "没有符合当前筛选条件的项目。",
    reportEmpty: "请先在「巡检仓库榜」点击任意项目查看完整诊断报告。",
    backToBoard: "← 返回巡检仓库榜",
    reportScore: "同步健康分",
    reportSymbols: "抽取函数符号",
    reportAddrs: "0x 合约地址",
    reportBarLabel: "多节点共识核验进度",
    reportBreakdownTitle: "一致性与风险分布",
    reportTileSync: "同步覆盖率",
    reportTileDrift: "漂移缺口",
    reportTileIssues: "检出差异项",
    reportTileAudits: "累计审计次数",
    reportMismatches: "检测到的差异清单与说明",
    reportNoMismatches: "未发现不一致项——文档描述与源码实现高度吻合。",
    reportTimeline: "链上共识审计历史",
    exportJson: "导出 JSON 审计报告 →",
    close: "关闭",
    cancel: "取消",
    confirm: "确认",
    walletPickTitle: "选择钱包插件",
    walletMissingTitle: "未检测到浏览器钱包插件",
    walletMissingBody: "当前浏览器未检测到 MetaMask / OKX 等 EVM 钱包扩展。您依然可以直接在「演示模式」完整体验注册、多阶段共识巡检、报告导出和分享功能；如需发送真实链上交易，请安装钱包后重试。",
    registeredOk: "项目注册成功！",
    auditComplete: "共识审计完成：{verdict}（{score}/100）",
    livePendingNeedWallet: "请先连接 GenLayer Studio（链 ID 61999）钱包以发送写交易，或切换回「演示模式」体验。",
    chainSwitched: "钱包已切换至 GenLayer Studio（61999）。",
    chainSwitchErr: "无法自动切换网络，请在钱包手动添加 RPC https://studio.genlayer.com/api（链 ID 61999）。",
  },
};

const state = {
  lang: "en",
  mode: DEFAULT_CONTRACT_ADDRESS ? "live" : "demo",
  contractAddress: DEFAULT_CONTRACT_ADDRESS,
  view: "board",
  selectedSlug: SEED_PROJECTS[0].slug,
  projects: structuredClone(SEED_PROJECTS),
  account: null,
  provider: null,
  discoveredWallets: [],
  busy: false,
  glModule: null,
  rotateIdx: 0,
};

const $ = (id) => document.getElementById(id);

function t(key, vars = {}) {
  const dict = I18N[state.lang] || I18N.en;
  let str = dict[key] ?? I18N.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    str = str.replaceAll(`{${k}}`, String(v));
  }
  return str;
}

function localizedText(obj, field) {
  if (state.lang === "zh" && obj[`${field}_zh`]) return obj[`${field}_zh`];
  return obj[field];
}

function esc(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function shortAddr(addr) {
  if (!addr) return "";
  return addr.length > 12 ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : addr;
}

let toastTimer = null;
function showToast(msg, isErr = false) {
  const el = $("toastEl");
  el.textContent = msg;
  el.classList.toggle("err", isErr);
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 4000);
}

function openDialog({ title, bodyHtml, confirmText, showCancel = false, onConfirm = null }) {
  $("modalTitle").textContent = title;
  $("modalBody").innerHTML = bodyHtml;
  $("modalConfirmBtn").textContent = confirmText || t("confirm");
  $("modalCancelBtn").textContent = t("cancel");
  $("modalCancelBtn").classList.toggle("hidden", !showCancel);

  const close = () => {
    $("modalBackdrop").hidden = true;
  };
  $("modalCloseX").onclick = close;
  $("modalCancelBtn").onclick = close;
  $("modalConfirmBtn").onclick = async () => {
    if (onConfirm) await onConfirm();
    close();
  };
  $("modalBackdrop").hidden = false;
}

// ---------- SVG Micro-Gauges & Donut Charts (SolidityScan style) ----------
function renderMiniRingSvg(score, verdict) {
  const r = 14;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, Number(score || 0)));
  const offset = c - (pct / 100) * c;
  const colors = { IN_SYNC: "#34d399", MINOR_DRIFT: "#f59e0b", MAJOR_DRIFT: "#f43f5e", PENDING: "#22d3ee" };
  const stroke = colors[verdict] || "#22d3ee";
  return `<svg width="36" height="36" viewBox="0 0 36 36" style="transform:rotate(-90deg);flex-shrink:0" aria-hidden="true">
    <circle cx="18" cy="18" r="${r}" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="4" />
    <circle cx="18" cy="18" r="${r}" fill="none" stroke="${stroke}" stroke-width="4"
      stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" stroke-linecap="round" />
  </svg>`;
}

function renderSpeedometerSvg(riskScore) {
  const pct = Math.max(0, Math.min(100, Number(riskScore || 0)));
  const r = 15;
  const halfC = Math.PI * r;
  const offset = halfC - (pct / 100) * halfC;
  const color = pct >= 50 ? "#f43f5e" : pct >= 25 ? "#f59e0b" : "#34d399";
  return `<svg width="38" height="24" viewBox="0 0 38 24" style="flex-shrink:0" aria-hidden="true">
    <path d="M 4 20 A 15 15 0 0 1 34 20" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="4" stroke-linecap="round" />
    <path d="M 4 20 A 15 15 0 0 1 34 20" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"
      stroke-dasharray="${halfC.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" />
  </svg>`;
}

function renderDonutChartSvg(score, verdict) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, Number(score || 0)));
  const syncLen = (pct / 100) * c;
  const driftLen = c - syncLen;
  const syncColor = verdict === "IN_SYNC" ? "#10b981" : verdict === "MINOR_DRIFT" ? "#f59e0b" : "#22d3ee";
  return `<svg width="116" height="116" viewBox="0 0 116 116" aria-hidden="true" style="flex-shrink:0">
    <circle cx="58" cy="58" r="${r}" fill="none" stroke="rgba(244,63,94,0.28)" stroke-width="11"
      stroke-dasharray="${driftLen.toFixed(2)} ${c.toFixed(2)}" transform="rotate(${((pct / 100) * 360 - 90).toFixed(1)} 58 58)" />
    <circle cx="58" cy="58" r="${r}" fill="none" stroke="${syncColor}" stroke-width="11" stroke-linecap="round"
      stroke-dasharray="${syncLen.toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 58 58)" />
    <text x="58" y="55" text-anchor="middle" fill="#ffffff" font-family="monospace" font-size="22" font-weight="800">${pct}</text>
    <text x="58" y="72" text-anchor="middle" fill="#9ca3af" font-family="monospace" font-size="10">/ 100</text>
  </svg>`;
}

// ---------- Interactive HTML5 3D Perspective Cyber-Grid Canvas (Arena42 style) ----------
function initHeroCanvas() {
  const canvas = $("heroCanvas");
  const stage = $("heroStage");
  if (!canvas || !stage) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let width = 0;
  let height = 0;
  let mouseX = 0.5;
  let mouseY = 0.5;
  let tPhase = 0;

  const particles = Array.from({ length: 34 }, () => ({
    x: Math.random(),
    y: Math.random(),
    vy: 0.0007 + Math.random() * 0.0014,
    r: 1 + Math.random() * 1.8,
    amber: Math.random() > 0.45,
  }));

  function resize() {
    const rect = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(300, Math.floor(rect.width));
    height = Math.max(240, Math.floor(rect.height));
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  stage.addEventListener("pointermove", (e) => {
    const rect = stage.getBoundingClientRect();
    mouseX = (e.clientX - rect.left) / Math.max(1, rect.width);
    mouseY = (e.clientY - rect.top) / Math.max(1, rect.height);
  });

  function drawFrame() {
    ctx.clearRect(0, 0, width, height);

    const horizonY = height * (0.44 + (mouseY - 0.5) * 0.05);
    const vanishX = width * (0.72 + (mouseX - 0.5) * 0.08);

    // Subtle 3D wireframe perspective floor grid
    ctx.strokeStyle = "rgba(34, 211, 238, 0.12)";
    ctx.lineWidth = 1;
    const cols = 16;
    for (let i = -cols; i <= cols; i++) {
      ctx.beginPath();
      ctx.moveTo(vanishX, horizonY);
      ctx.lineTo(vanishX + i * (width * 0.11), height + 20);
      ctx.stroke();
    }
    const rows = 9;
    for (let r = 1; r <= rows; r++) {
      const progress = ((r / rows) + (tPhase % 1) / rows) % 1;
      const y = horizonY + Math.pow(progress, 2.1) * (height - horizonY);
      ctx.strokeStyle = `rgba(34, 211, 238, ${(0.04 + progress * 0.12).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Glowing consensus ring core on the right side
    const coreX = width * (0.76 + (mouseX - 0.5) * 0.04);
    const coreY = height * (0.56 + (mouseY - 0.5) * 0.04);
    const grad = ctx.createRadialGradient(coreX, coreY, 8, coreX, coreY, 130);
    grad.addColorStop(0, "rgba(245, 158, 11, 0.28)");
    grad.addColorStop(0.45, "rgba(16, 185, 129, 0.12)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(coreX, coreY, 130, 0, Math.PI * 2);
    ctx.fill();

    // Wireframe orbital rings
    ctx.strokeStyle = "rgba(251, 191, 36, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(coreX, coreY, 86, 26, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(34, 211, 238, 0.28)";
    ctx.beginPath();
    ctx.ellipse(coreX, coreY - 10, 62, 18, -0.15, 0, Math.PI * 2);
    ctx.stroke();

    // Rising spark particles
    for (const p of particles) {
      if (!reduced) {
        p.y -= p.vy;
        if (p.y < 0.05) {
          p.y = 0.98;
          p.x = 0.45 + Math.random() * 0.52;
        }
      }
      ctx.fillStyle = p.amber ? "rgba(251, 191, 36, 0.72)" : "rgba(52, 211, 153, 0.65)";
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!reduced) {
      tPhase += 0.004;
      requestAnimationFrame(drawFrame);
    }
  }

  resize();
  window.addEventListener("resize", resize);
  drawFrame();
}

function startRotatingWords() {
  setInterval(() => {
    const el = $("heroRotatingWord");
    if (!el) return;
    const words = ROTATING_WORDS[state.lang] || ROTATING_WORDS.en;
    state.rotateIdx = (state.rotateIdx + 1) % words.length;
    el.style.opacity = "0";
    setTimeout(() => {
      const currentWords = ROTATING_WORDS[state.lang] || ROTATING_WORDS.en;
      el.textContent = currentWords[state.rotateIdx % currentWords.length];
      el.style.opacity = "1";
    }, 180);
  }, 3200);
}

function applyTranslations() {
  document.documentElement.lang = state.lang === "zh" ? "zh-CN" : "en";
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  $("searchInput").placeholder = t("searchPlaceholder");
  $("qsDocsInput").placeholder = t("qsDocsPlaceholder");
  $("qsCodeInput").placeholder = t("qsCodePlaceholder");
  $("langToggleBtn").textContent = state.lang === "en" ? "中文" : "EN";
  const words = ROTATING_WORDS[state.lang] || ROTATING_WORDS.en;
  if ($("heroRotatingWord")) $("heroRotatingWord").textContent = words[state.rotateIdx % words.length];
  renderHeaderState();
  renderAll();
}

function renderHeaderState() {
  const modeBtn = $("modeToggleBtn");
  modeBtn.textContent = state.mode === "live" ? t("modeLive") : t("modeDemo");
  modeBtn.classList.toggle("live", state.mode === "live");

  const link = $("contractExplorerLink");
  if (state.contractAddress) {
    link.textContent = shortAddr(state.contractAddress);
    link.href = `${STUDIO_CHAIN.explorerUrl}/address/${state.contractAddress}`;
  } else {
    link.textContent = t("contractPending");
    link.removeAttribute("href");
  }

  $("walletBtn").textContent = state.account ? shortAddr(state.account) : t("connectWallet");
}

function setView(viewName, slug = null) {
  state.view = viewName;
  if (slug) state.selectedSlug = slug;

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });
  ["board", "audit", "report", "consensus"].forEach((v) => {
    $(`view-${v}`).classList.toggle("hidden", v !== viewName);
  });

  if (viewName === "report" && state.selectedSlug) {
    try {
      history.replaceState(null, "", `#project=${encodeURIComponent(state.selectedSlug)}`);
    } catch {}
  } else if (viewName !== "report") {
    try {
      history.replaceState(null, "", `#${viewName}`);
    } catch {}
  }
  renderAll();
}

function renderStats() {
  const total = state.projects.length;
  const totalAudits = state.projects.reduce((acc, p) => acc + (p.audit_count || 0), 0);
  const inSync = state.projects.filter((p) => p.verdict === "IN_SYNC").length;
  const drifted = state.projects.filter((p) => p.verdict === "MINOR_DRIFT" || p.verdict === "MAJOR_DRIFT").length;
  const passPct = total ? Math.round((inSync / total) * 100) : 0;

  if ($("heroInlineMetrics")) {
    $("heroInlineMetrics").innerHTML = [
      { val: `${total}`, lbl: t("statProjects") },
      { val: `${totalAudits}`, lbl: t("statAudits") },
      { val: `${passPct}%`, lbl: t("heroMetricPass") },
    ]
      .map(
        (m) => `<div>
          <div class="hero-metric-val">${esc(m.val)}</div>
          <div class="hero-metric-lbl">${esc(m.lbl)}</div>
        </div>`
      )
      .join("");
  }

  const cards = [
    { label: t("statProjects"), val: total, cls: "" },
    { label: t("statAudits"), val: totalAudits, cls: "" },
    { label: t("statInSync"), val: inSync, cls: "accent-green" },
    { label: t("statDrifted"), val: drifted, cls: drifted ? "accent-red" : "accent-amber" },
  ];
  $("statsGrid").innerHTML = cards
    .map(
      (c) => `<div class="bento-tile ${c.cls}">
        <div class="bento-tile-lbl">${esc(c.label)}</div>
        <div class="bento-tile-num">${esc(c.val)}</div>
      </div>`
    )
    .join("");
}

function renderBoard() {
  const list = filterAndSortProjects(state.projects, {
    query: $("searchInput").value,
    verdict: $("verdictFilter").value,
    sort: $("sortSelect").value,
  });

  if (!list.length) {
    $("projectsGrid").innerHTML = `<div class="panel">${esc(t("noMatches"))}</div>`;
    return;
  }

  $("projectsGrid").innerHTML = list
    .map((p) => {
      const score = Number(p.sync_score || 0);
      const risk = Math.max(0, 100 - score);
      const summary = localizedText(p, "last_summary");
      const symCount = Number(p.symbols_count || 0);
      const addrCount = Number(p.addresses_count || 0);
      return `<article class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">${esc(p.repo_name)}</h3>
            <div class="card-slug">${esc(p.slug)} · ${esc(p.audit_count)} ${esc(t("auditsSuffix"))}</div>
          </div>
          <span class="badge badge-${esc(p.verdict)}">${esc(p.verdict)}</span>
        </div>

        <div class="inset-gauges">
          <div class="micro-gauge">
            ${renderMiniRingSvg(score, p.verdict)}
            <div>
              <div class="micro-gauge-label">${esc(t("lblSyncScore"))}</div>
              <div class="micro-gauge-val">${score}/100</div>
            </div>
          </div>
          <div class="micro-gauge">
            ${renderSpeedometerSvg(risk)}
            <div>
              <div class="micro-gauge-label">${esc(t("lblDriftRisk"))}</div>
              <div class="micro-gauge-val">${risk}/100</div>
            </div>
          </div>
        </div>

        <p class="summary-text">${esc(summary)}</p>

        <div class="url-list">
          <div class="url-item"><strong>${esc(t("lblDocs"))}</strong> <a href="${esc(p.docs_url)}" target="_blank" rel="noopener noreferrer">${esc(p.docs_url)}</a></div>
          <div class="url-item"><strong>${esc(t("lblCode"))}</strong> <a href="${esc(p.code_url)}" target="_blank" rel="noopener noreferrer">${esc(p.code_url)}</a></div>
          <div class="mono" style="font-size:11px;color:#67e8f9;margin-top:2px">${symCount} ${esc(t("symbolsSuffix"))} · ${addrCount} ${esc(t("addrsSuffix"))}</div>
        </div>

        <div class="card-actions">
          <button type="button" class="btn btn-sm btn-primary" data-open-report="${esc(p.slug)}">${esc(t("btnOpenReport"))}</button>
          <button type="button" class="btn btn-sm" data-reaudit="${esc(p.slug)}">${esc(t("btnReaudit"))}</button>
          <button type="button" class="btn btn-sm" data-copy-link="${esc(p.slug)}">${esc(t("btnCopyLink"))}</button>
        </div>
      </article>`;
    })
    .join("");
}

function renderAuditTargetSelect() {
  const sel = $("auditTargetSelect");
  const prev = sel.value || state.selectedSlug;
  sel.innerHTML = state.projects
    .map((p) => `<option value="${esc(p.slug)}">${esc(p.repo_name)} (${esc(p.slug)})</option>`)
    .join("");
  if (state.projects.some((p) => p.slug === prev)) {
    sel.value = prev;
  }
}

function renderReport() {
  const proj = state.projects.find((p) => p.slug === state.selectedSlug) || state.projects[0];
  if (!proj) {
    $("reportContainer").innerHTML = `<div class="panel">${esc(t("reportEmpty"))}</div>`;
    return;
  }

  const score = Number(proj.sync_score || 0);
  const driftGap = Math.max(0, 100 - score);
  const mismatches = (state.lang === "zh" && Array.isArray(proj.mismatches_zh)) ? proj.mismatches_zh : (proj.mismatches || []);
  const summary = localizedText(proj, "last_summary");

  const mismatchesHtml =
    mismatches.length
      ? `<ul class="mismatch-list">${mismatches.map((m) => `<li>⚠ ${esc(m)}</li>`).join("")}</ul>`
      : `<div class="hint" style="color:var(--accent)">✓ ${esc(t("reportNoMismatches"))}</div>`;

  const historyHtml =
    proj.history && proj.history.length
      ? `<ul class="timeline">${[...proj.history]
          .reverse()
          .map(
            (h) => `<li>
              <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px">
                <span class="mono">#${esc(h.audit_index)} · ${esc(shortAddr(h.auditor))}</span>
                <span class="badge badge-${esc(h.verdict)}">${esc(h.verdict)} · ${esc(h.sync_score)}/100</span>
              </div>
              <div>${esc(localizedText(h, "summary"))}</div>
            </li>`
          )
          .join("")}</ul>`
      : `<div class="hint">—</div>`;

  $("reportContainer").innerHTML = `
    <div style="margin-bottom:14px">
      <button type="button" class="btn btn-sm" id="backBoardBtn">${esc(t("backToBoard"))}</button>
    </div>

    <div class="report-two-col">
      <div class="panel">
        <div class="card-head">
          <div>
            <h1 style="margin:0 0 4px;font-size:24px">${esc(proj.repo_name)}</h1>
            <div class="card-slug">${esc(proj.slug)} · owner ${esc(shortAddr(proj.owner))}</div>
          </div>
          <span class="badge badge-${esc(proj.verdict)}">${esc(proj.verdict)}</span>
        </div>

        <div class="telemetry-pills-3">
          <div class="telemetry-pill">
            ${renderMiniRingSvg(score, proj.verdict)}
            <div>
              <div class="micro-gauge-label">${esc(t("reportScore"))}</div>
              <div class="micro-gauge-val">${score}/100</div>
            </div>
          </div>
          <div class="telemetry-pill">
            <span class="mono" style="color:var(--cyan);font-size:18px">ƒ()</span>
            <div>
              <div class="micro-gauge-label">${esc(t("reportSymbols"))}</div>
              <div class="micro-gauge-val">${Number(proj.symbols_count || 0)}</div>
            </div>
          </div>
          <div class="telemetry-pill">
            <span class="mono" style="color:var(--amber);font-size:16px">0x</span>
            <div>
              <div class="micro-gauge-label">${esc(t("reportAddrs"))}</div>
              <div class="micro-gauge-val">${Number(proj.addresses_count || 0)}</div>
            </div>
          </div>
        </div>

        <p style="margin:0 0 14px;color:#d4d4d8;font-size:14px">${esc(summary)}</p>

        <div class="url-list">
          <div><strong>${esc(t("lblDocs"))}</strong> <a href="${esc(proj.docs_url)}" target="_blank" rel="noopener noreferrer">${esc(proj.docs_url)}</a></div>
          <div><strong>${esc(t("lblCode"))}</strong> <a href="${esc(proj.code_url)}" target="_blank" rel="noopener noreferrer">${esc(proj.code_url)}</a></div>
        </div>

        <div class="striped-bar-wrap">
          <div class="striped-bar-head">
            <span>${esc(t("reportBarLabel"))}</span>
            <strong class="mono" style="color:var(--accent)">100% VERIFIED</strong>
          </div>
          <div class="striped-track">
            <div class="striped-fill" style="width:100%"></div>
          </div>
        </div>

        <div class="controls" style="margin-top:16px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm btn-primary" data-reaudit="${esc(proj.slug)}">${esc(t("btnReaudit"))}</button>
          <button type="button" class="btn btn-sm" data-copy-link="${esc(proj.slug)}">${esc(t("btnCopyLink"))}</button>
          <button type="button" class="btn btn-sm" id="copyBadgeBtn">${esc(t("btnCopyBadge"))}</button>
        </div>
      </div>

      <div class="panel">
        <h3 style="margin-top:0">${esc(t("reportBreakdownTitle"))}</h3>
        <div class="donut-center">
          ${renderDonutChartSvg(score, proj.verdict)}
          <div class="donut-meta">
            <div style="font-size:13px;color:var(--text-muted);margin-bottom:8px">${esc(proj.verdict)}</div>
            <button type="button" class="btn btn-primary" style="width:100%" id="exportReportJsonBtn">${esc(t("exportJson"))}</button>
          </div>
        </div>

        <div class="severity-grid-2x2">
          <div class="bento-tile accent-green">
            <div class="bento-tile-lbl">${esc(t("reportTileSync"))}</div>
            <div class="bento-tile-num">${score}%</div>
          </div>
          <div class="bento-tile ${driftGap > 20 ? "accent-red" : "accent-amber"}">
            <div class="bento-tile-lbl">${esc(t("reportTileDrift"))}</div>
            <div class="bento-tile-num">${driftGap}%</div>
          </div>
          <div class="bento-tile ${mismatches.length ? "accent-red" : "accent-green"}">
            <div class="bento-tile-lbl">${esc(t("reportTileIssues"))}</div>
            <div class="bento-tile-num">${mismatches.length}</div>
          </div>
          <div class="bento-tile">
            <div class="bento-tile-lbl">${esc(t("reportTileAudits"))}</div>
            <div class="bento-tile-num">${Number(proj.audit_count || 0)}</div>
          </div>
        </div>
      </div>
    </div>

    <div class="split-grid">
      <div class="panel">
        <h3 style="margin-top:0">${esc(t("reportMismatches"))}</h3>
        ${mismatchesHtml}
      </div>
      <div class="panel">
        <h3 style="margin-top:0">${esc(t("reportTimeline"))}</h3>
        ${historyHtml}
      </div>
    </div>
  `;

  $("backBoardBtn").onclick = () => setView("board");
  $("copyBadgeBtn").onclick = () => {
    const color = proj.verdict === "IN_SYNC" ? "10b981" : proj.verdict === "MINOR_DRIFT" ? "f59e0b" : "f43f5e";
    const statusText = encodeURIComponent(`${score}/100 ${proj.verdict}`.replaceAll("_", "__"));
    const reportUrl = `${location.origin}${location.pathname}#project=${encodeURIComponent(proj.slug)}`;
    const md = `[![DocDrift Audit](https://img.shields.io/badge/DocDrift-${statusText}-${color})](${reportUrl})`;
    navigator.clipboard?.writeText(md).catch(() => {});
    showToast(t("badgeCopied"));
  };
  $("exportReportJsonBtn").onclick = () => {
    downloadBlob(`${proj.slug}-docdrift-report.json`, JSON.stringify(proj, null, 2), "application/json");
  };
}

function renderAll() {
  renderStats();
  renderBoard();
  renderAuditTargetSelect();
  renderReport();
}

function downloadBlob(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Wallet Discovery (EIP-6963 + window.ethereum) ----------
function initWalletDiscovery() {
  window.addEventListener("eip6963:announceProvider", (ev) => {
    const { info, provider } = ev.detail || {};
    if (!info || !provider) return;
    if (!state.discoveredWallets.some((w) => w.info.rdns === info.rdns)) {
      state.discoveredWallets.push({ info, provider });
      renderHeaderState();
    }
  });
  try {
    window.dispatchEvent(new Event("eip6963:requestProvider"));
  } catch {}
}

async function connectWalletFlow() {
  const candidates = [...state.discoveredWallets];
  if (!candidates.length && window.ethereum) {
    candidates.push({ info: { name: "Browser Wallet", rdns: "window.ethereum" }, provider: window.ethereum });
  }
  if (!candidates.length) {
    openDialog({
      title: t("walletMissingTitle"),
      bodyHtml: `<p>${esc(t("walletMissingBody"))}</p>`,
      confirmText: t("close"),
    });
    return;
  }

  let chosen = candidates[0];
  if (candidates.length > 1) {
    const html = candidates
      .map(
        (c, i) => `<button type="button" class="btn" style="width:100%;margin-bottom:8px" data-pick-wallet="${i}">${esc(c.info.name)}</button>`
      )
      .join("");
    await new Promise((resolve) => {
      openDialog({
        title: t("walletPickTitle"),
        bodyHtml: html,
        confirmText: t("close"),
        onConfirm: resolve,
      });
      document.querySelectorAll("[data-pick-wallet]").forEach((b) => {
        b.onclick = () => {
          chosen = candidates[Number(b.dataset.pickWallet)];
          $("modalBackdrop").hidden = true;
          resolve();
        };
      });
    });
  }

  try {
    const accounts = await chosen.provider.request({ method: "eth_requestAccounts" });
    if (accounts && accounts[0]) {
      state.account = accounts[0];
      state.provider = chosen.provider;
      renderHeaderState();
      showToast(`Connected ${shortAddr(state.account)}`);
    }
  } catch (err) {
    showToast(err?.message || "Wallet connection cancelled", true);
  }
}

async function switchStudioChain() {
  const provider = state.provider || window.ethereum;
  if (!provider) {
    showToast(t("walletMissingTitle"), true);
    return;
  }
  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: STUDIO_CHAIN.hex }],
    });
    showToast(t("chainSwitched"));
  } catch (err) {
    if (err && err.code === 4902) {
      try {
        await provider.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: STUDIO_CHAIN.hex,
              chainName: STUDIO_CHAIN.name,
              rpcUrls: [STUDIO_CHAIN.rpcUrl],
              nativeCurrency: { name: "GEN", symbol: "GEN", decimals: 18 },
              blockExplorerUrls: [STUDIO_CHAIN.explorerUrl],
            },
          ],
        });
        showToast(t("chainSwitched"));
      } catch {
        showToast(t("chainSwitchErr"), true);
      }
    } else {
      showToast(t("chainSwitchErr"), true);
    }
  }
}

// ---------- GenLayer Live RPC + Simulation Engine ----------
async function ensureGenlayerClient() {
  if (!state.glModule) {
    const urls = [
      "https://cdn.jsdelivr.net/npm/genlayer-js@2.2.1/+esm",
      "https://esm.sh/genlayer-js@2.2.1",
    ];
    for (const url of urls) {
      try {
        state.glModule = await import(url);
        break;
      } catch {}
    }
  }
  if (!state.glModule) {
    throw new Error("genlayer-js could not be loaded from CDN; switch to Demo Mode.");
  }
  const { createClient, chains } = state.glModule;
  const studionet = chains?.studionet || {
    id: STUDIO_CHAIN.id,
    name: STUDIO_CHAIN.name,
    rpcUrls: { default: { http: [STUDIO_CHAIN.rpcUrl] } },
  };
  return createClient({
    chain: studionet,
    ...(state.account ? { account: state.account } : {}),
  });
}

async function loadLiveFromStudio(silent = false) {
  if (!state.contractAddress) return;
  try {
    const client = await ensureGenlayerClient();
    const projects = await client.readContract({
      address: state.contractAddress,
      functionName: "list_projects",
      args: [""],
    });
    if (Array.isArray(projects) && projects.length > 0) {
      const enriched = await Promise.all(
        projects.map(async (p) => {
          let history = [];
          try {
            history = await client.readContract({
              address: state.contractAddress,
              functionName: "get_audit_history",
              args: [p.slug],
            });
          } catch {}
          return { ...p, history: Array.isArray(history) ? history : [] };
        })
      );
      state.projects = enriched;
      renderAll();
    }
  } catch (err) {
    if (!silent) showToast(err?.message || "Studio RPC read failed", true);
  }
}

async function runAuditAction(slug) {
  const proj = state.projects.find((p) => p.slug === slug);
  if (!proj || state.busy) return;
  state.busy = true;
  setView("audit");
  $("auditTargetSelect").value = slug;

  const logEl = $("auditLogOutput");
  const barFill = $("auditBarFill");
  const barPct = $("auditBarPct");
  const barStatus = $("auditBarStatus");
  const stages = Array.from(document.querySelectorAll("#auditPipeline .step-item"));

  const markStage = (idx, pct, statusKey, msg) => {
    stages.forEach((el, i) => el.classList.toggle("active", i === idx));
    if (barFill) barFill.style.width = `${pct}%`;
    if (barPct) barPct.textContent = `${pct}%`;
    if (barStatus && statusKey) barStatus.textContent = t(statusKey);
    if (logEl && msg) logEl.textContent = msg;
  };

  try {
    if (state.mode === "live" && state.contractAddress) {
      if (!state.account) {
        showToast(t("livePendingNeedWallet"), true);
        return;
      }
      markStage(0, 33, "auditStage1Lbl", `$ stage1: gl.eq_principle.strict_eq checking & extracting signals...`);
      const client = await ensureGenlayerClient();
      markStage(1, 66, "auditStage2Lbl", `$ stage2: dispatching audit_sync("${slug}") to GenLayer validators...`);
      const txHash = await client.writeContract({
        address: state.contractAddress,
        functionName: "audit_sync",
        args: [slug],
        leaderOnly: false,
      });
      markStage(2, 92, "auditStage3Lbl", `$ stage3: awaiting FINALIZED receipt for ${txHash}...`);
      await client.waitForTransactionReceipt({ hash: txHash, status: "FINALIZED" });
      markStage(2, 100, "auditIdleLabel", `$ finalized: ${txHash}`);
      await loadLiveFromStudio();
      const updated = state.projects.find((p) => p.slug === slug);
      if (updated) {
        showToast(t("auditComplete", { verdict: updated.verdict, score: updated.sync_score }));
      }
      setView("report", slug);
      return;
    }

    markStage(0, 34, "auditStage1Lbl", `$ stage1 [strict_eq]: fetching URLs & extracting symbols/addresses for "${slug}" -> 200 OK`);
    await new Promise((r) => setTimeout(r, 380));
    markStage(1, 72, "auditStage2Lbl", `$ stage2 [prompt_comparative]: comparing extracted symbols against docs excerpt...`);
    await new Promise((r) => setTimeout(r, 420));
    markStage(2, 100, "auditStage3Lbl", `$ stage3 [state]: persisting verdict & ring buffer AuditRecord...`);

    const isDriftPreset = proj.docs_url.includes("legacy") || proj.slug.includes("drift");
    const nextScore = isDriftPreset ? 41 : Math.min(99, Math.max(84, (proj.sync_score || 90) + 1));
    const nextVerdict = verdictFromScore(nextScore);
    const nextCount = (proj.audit_count || 0) + 1;
    const summary = isDriftPreset
      ? "Simulated consensus detected stale API signatures and outdated address in docs."
      : "Simulated two-stage consensus confirmed docs match extracted source symbols.";
    const summaryZh = isDriftPreset
      ? "模拟共识检测到文档接口签名过期且合约地址未同步更新。"
      : "两阶段模拟共识确认文档描述与抽取出的源码符号保持一致。";
    const mismatches = isDriftPreset
      ? ["Documented method name mismatches extracted source symbol", "Contract address out of date"]
      : [];
    const mismatchesZh = isDriftPreset
      ? ["文档记载的函数名称与抽取出的源码符号不一致", "文档引用的合约地址已过期"]
      : [];

    proj.sync_score = nextScore;
    proj.verdict = nextVerdict;
    proj.audit_count = nextCount;
    proj.symbols_count = proj.symbols_count || (isDriftPreset ? 14 : 8);
    proj.addresses_count = proj.addresses_count || 1;
    proj.last_summary = summary;
    proj.last_summary_zh = summaryZh;
    proj.mismatches = mismatches;
    proj.mismatches_zh = mismatchesZh;
    proj.history = [
      ...(proj.history || []),
      {
        audit_index: nextCount,
        auditor: state.account || "0xDemo...Sim",
        verdict: nextVerdict,
        sync_score: nextScore,
        summary,
        summary_zh: summaryZh,
      },
    ];
    renderAll();
    showToast(t("auditComplete", { verdict: nextVerdict, score: nextScore }));
    setView("report", slug);
  } finally {
    state.busy = false;
    stages.forEach((el) => el.classList.remove("active"));
    if (barFill) barFill.style.width = "0%";
    if (barPct) barPct.textContent = "0%";
    if (barStatus) barStatus.textContent = t("auditIdleLabel");
  }
}

function clearFormErrors() {
  ["errSlug", "errRepoName", "errDocsUrl", "errCodeUrl"].forEach((id) => {
    const el = $(id);
    el.classList.add("hidden");
    el.textContent = "";
  });
}

function showFieldError(id, key) {
  const el = $(id);
  el.textContent = t(key);
  el.classList.remove("hidden");
}

async function handleRegisterSubmit(ev) {
  ev.preventDefault();
  clearFormErrors();

  const slugRes = validateSlug($("fSlug").value);
  if (!slugRes.ok) return showFieldError("errSlug", slugRes.errorKey);
  const slug = slugRes.value;

  const repoName = $("fRepoName").value.trim();
  if (!repoName || repoName.length > 100) return showFieldError("errRepoName", "errRepoName");

  const docsRes = validateHttpUrl($("fDocsUrl").value);
  if (!docsRes.ok) return showFieldError("errDocsUrl", docsRes.errorKey);

  const codeRes = validateHttpUrl($("fCodeUrl").value);
  if (!codeRes.ok) return showFieldError("errCodeUrl", codeRes.errorKey);

  if (docsRes.value === codeRes.value) {
    return showFieldError("errCodeUrl", "errUrlsSame");
  }
  if (state.projects.some((p) => p.slug === slug)) {
    return showFieldError("errSlug", "errSlugExists");
  }
  if (state.projects.some((p) => p.docs_url === docsRes.value && p.code_url === codeRes.value)) {
    return showFieldError("errCodeUrl", "errPairExists");
  }

  if (state.mode === "live" && state.contractAddress) {
    if (!state.account) {
      showToast(t("livePendingNeedWallet"), true);
      return;
    }
    const client = await ensureGenlayerClient();
    const txHash = await client.writeContract({
      address: state.contractAddress,
      functionName: "register_project",
      args: [slug, repoName, docsRes.value, codeRes.value],
      leaderOnly: false,
    });
    await client.waitForTransactionReceipt({ hash: txHash, status: "FINALIZED" });
    await loadLiveFromStudio();
  } else {
    state.projects.unshift({
      slug,
      repo_name: repoName,
      owner: state.account || "0x1d0337d2062eb3e512e2fe55b2e7a73bee371306",
      docs_url: docsRes.value,
      code_url: codeRes.value,
      verdict: "PENDING",
      sync_score: 0,
      audit_count: 0,
      symbols_count: 0,
      addresses_count: 0,
      mismatches: [],
      mismatches_zh: [],
      last_summary: "Registered locally — ready for audit_sync().",
      last_summary_zh: "已完成本地注册——随时可触发 audit_sync() 共识巡检。",
      active: true,
      history: [],
    });
  }

  renderAll();
  $("auditTargetSelect").value = slug;
  showToast(t("registeredOk"));
}

function handleQuickScan(ev) {
  ev.preventDefault();
  const docs = $("qsDocsInput").value.trim();
  const code = $("qsCodeInput").value.trim();
  setView("audit");
  if (docs) $("fDocsUrl").value = docs;
  if (code) $("fCodeUrl").value = code;
  if (docs && !$("fSlug").value.trim()) {
    try {
      const hostPart = new URL(docs).pathname.split("/").filter(Boolean)[1] || "custom-repo";
      $("fSlug").value = hostPart.toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(0, 32);
      $("fRepoName").value = hostPart;
    } catch {}
  }
}

function applyPreset(kind) {
  clearFormErrors();
  if (kind === "sla") {
    $("fSlug").value = "sla-oracle-demo";
    $("fRepoName").value = "SLAOracle Primitive";
    $("fDocsUrl").value = "https://raw.githubusercontent.com/dingyifeng123456-spec/genlayer-sla-oracle/main/README.md";
    $("fCodeUrl").value = "https://raw.githubusercontent.com/dingyifeng123456-spec/genlayer-sla-oracle/main/contracts/sla_oracle.py";
  } else if (kind === "reg") {
    $("fSlug").value = "semantic-reg-demo";
    $("fRepoName").value = "SemanticRegistry Primitive";
    $("fDocsUrl").value = "https://raw.githubusercontent.com/dingyifeng123456-spec/genlayer-semantic-registry/main/README.md";
    $("fCodeUrl").value = "https://raw.githubusercontent.com/dingyifeng123456-spec/genlayer-semantic-registry/main/contracts/semantic_registry.py";
  } else {
    $("fSlug").value = "drifted-demo-v2";
    $("fRepoName").value = "Drifted Docs Sample";
    $("fDocsUrl").value = "https://example.org/legacy-docs-v1";
    $("fCodeUrl").value = "https://example.org/updated-contract-v2";
  }
}

function wireEvents() {
  $("brandHome").onclick = () => setView("board");
  $("heroLaunchAuditBtn").onclick = () => setView("audit");
  $("heroViewConsensusBtn").onclick = () => setView("consensus");
  $("quickScanForm").onsubmit = handleQuickScan;

  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.onclick = () => setView(b.dataset.view);
  });

  $("langToggleBtn").onclick = () => {
    state.lang = state.lang === "en" ? "zh" : "en";
    applyTranslations();
  };

  $("modeToggleBtn").onclick = () => {
    if (state.mode === "demo" && !state.contractAddress) {
      showToast(t("contractPending"), true);
      return;
    }
    state.mode = state.mode === "demo" ? "live" : "demo";
    renderHeaderState();
    if (state.mode === "live") loadLiveFromStudio();
  };

  $("walletBtn").onclick = connectWalletFlow;
  $("switchChainBtn").onclick = switchStudioChain;
  $("refreshBtn").onclick = () => {
    if (state.mode === "live" && state.contractAddress) {
      loadLiveFromStudio();
    } else {
      renderAll();
      showToast(state.lang === "zh" ? "已刷新" : "Refreshed");
    }
  };

  $("searchInput").oninput = renderBoard;
  $("verdictFilter").onchange = renderBoard;
  $("sortSelect").onchange = renderBoard;
  $("exportBoardCsvBtn").onclick = () => {
    const filtered = filterAndSortProjects(state.projects, {
      query: $("searchInput").value,
      verdict: $("verdictFilter").value,
      sort: $("sortSelect").value,
    });
    downloadBlob("docdrift-registry.csv", projectsToCsv(filtered), "text/csv;charset=utf-8");
  };

  // Spotlight radial glow tracking on cards
  document.body.addEventListener("pointermove", (e) => {
    const card = e.target.closest(".card");
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    card.style.setProperty("--my", `${e.clientY - rect.top}px`);
  });

  document.body.addEventListener("click", (e) => {
    const reportBtn = e.target.closest("[data-open-report]");
    if (reportBtn) return setView("report", reportBtn.dataset.openReport);

    const reauditBtn = e.target.closest("[data-reaudit]");
    if (reauditBtn) return runAuditAction(reauditBtn.dataset.reaudit);

    const copyBtn = e.target.closest("[data-copy-link]");
    if (copyBtn) {
      const slug = copyBtn.dataset.copyLink;
      const url = `${location.origin}${location.pathname}#project=${encodeURIComponent(slug)}`;
      navigator.clipboard?.writeText(url).catch(() => {});
      showToast(t("linkCopied"));
    }

    const presetBtn = e.target.closest("[data-preset]");
    if (presetBtn) applyPreset(presetBtn.dataset.preset);
  });

  $("registerForm").onsubmit = handleRegisterSubmit;
  $("runAuditBtn").onclick = () => runAuditAction($("auditTargetSelect").value);
}

function initFromHash() {
  const h = location.hash || "";
  if (h.startsWith("#project=")) {
    const slug = decodeURIComponent(h.slice("#project=".length));
    if (state.projects.some((p) => p.slug === slug)) {
      setView("report", slug);
      return;
    }
  } else if (["#board", "#audit", "#report", "#consensus"].includes(h)) {
    setView(h.slice(1));
    return;
  }
  renderAll();
}

initWalletDiscovery();
initHeroCanvas();
startRotatingWords();
wireEvents();
applyTranslations();
initFromHash();
if (state.mode === "live" && state.contractAddress) {
  loadLiveFromStudio(true);
}