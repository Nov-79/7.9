// ===================================================================
//  AI品牌舆情预警与危机回应官 v2.0 — 核心逻辑
//  企业级设计系统 / Ant Design 风格
// ===================================================================

let currentComments = [];
let currentScenario = null;
let currentAnalysisConfig = null;
let currentSelectedPlatforms = ["weibo", "xiaohongshu", "douyin", "bilibili"];
let charts = {};
let scenarioCardsBuilt = false;
let commentFilter = "all";

// ===== 浅色主题 ECharts 通用配色 (对齐 v2.1) =====
const LC = {
  tooltipBg: "#fff",
  tooltipBorder: "#d5dae2",
  tooltipText: "#0f1419",
  label: "#303942",
  muted: "#556270",
  axisLine: "#d5dae2",
  splitLine: "#e2e6ed",
};

// ========== 初始化 ==========
document.addEventListener("DOMContentLoaded", () => {
  updateTime();
  setInterval(updateTime, 1000);
  buildScenarioCards();
  initTabs();
  initPlatformTags();
  initScenarioCards();
  initAnalyzeBtn();
  initDemoBtn();
  initExportBtns();
  initCommentFilterTabs();
  initResizeHandler();
  initBackToInputBtn();
});

function updateTime() {
  document.getElementById("headerTime").textContent =
    new Date().toLocaleString("zh-CN", { hour12: false });
}

// ========== 动态构建场景卡片 ==========
function buildScenarioCards() {
  if (scenarioCardsBuilt) return;
  const container = document.getElementById("scenarioList");
  const keys = Object.keys(SCENARIOS);
  container.innerHTML = keys.map((key, idx) => {
    const s = SCENARIOS[key];
    return `
    <div class="scenario-card${idx === 0 ? ' active' : ''}" data-scenario="${key}">
      <div class="sc-card-top">
        <span class="sc-badge" style="background:${s.badgeColor}22;color:${s.badgeColor}">${s.badge}</span>
        <span class="sc-count">${s.comments.length}条评论</span>
      </div>
      <div class="sc-name">${s.name}</div>
      <div class="sc-sub">${s.subtitle}</div>
      <div class="sc-desc">${s.desc}</div>
      <div class="sc-tags">
        ${(s.analysisConfig.crisisTypes || []).map(t => `<span>${t.name}</span>`).join("")}
      </div>
    </div>`;
  }).join("");
  scenarioCardsBuilt = true;
}

function initTabs() {
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const tab = btn.dataset.tab;
      document.getElementById("tabManual").classList.toggle("hidden", tab !== "manual");
      document.getElementById("tabDemo").classList.toggle("hidden", tab !== "demo");
    });
  });
}

function initScenarioCards() {
  document.querySelectorAll(".scenario-card").forEach(card => {
    card.addEventListener("click", () => {
      document.querySelectorAll(".scenario-card").forEach(c => c.classList.remove("active"));
      card.classList.add("active");
      currentScenario = SCENARIOS[card.dataset.scenario];
      currentAnalysisConfig = currentScenario.analysisConfig;
    });
  });
  currentScenario = SCENARIOS.scenario1;
  currentAnalysisConfig = currentScenario.analysisConfig;
}

function initPlatformTags() {
  document.querySelectorAll(".tag-plat").forEach(tag => {
    tag.addEventListener("click", () => {
      const p = tag.dataset.p;
      if (currentSelectedPlatforms.includes(p) && currentSelectedPlatforms.length <= 1) return;
      tag.classList.toggle("sel");
      if (tag.classList.contains("sel")) currentSelectedPlatforms.push(p);
      else currentSelectedPlatforms = currentSelectedPlatforms.filter(x => x !== p);
    });
  });
}

function initAnalyzeBtn() {
  document.getElementById("btnAnalyze").addEventListener("click", () => {
    const raw = document.getElementById("commentInput").value.trim();
    if (!raw) { showToast("请先输入评论内容"); return; }
    const lines = raw.split(/[\n;；]/).filter(l => l.trim());
    if (lines.length === 0) { showToast("未识别到有效评论"); return; }
    const comments = lines.map(text => {
      const negWords = ["差","坏","烂","坑","垃圾","投诉","退款","退货","假","骗","贵","死了","烦","恶心","火大","失望","无语","后悔","有毒","有毒","危险","可怕"];
      const posWords = ["好","棒","赞","不错","喜欢","满意","推荐","值","给力","牛","靠谱","香","完美"];
      let score = 0;
      negWords.forEach(w => { if (text.includes(w)) score--; });
      posWords.forEach(w => { if (text.includes(w)) score++; });
      const sentiment = score < 0 ? "negative" : score > 0 ? "positive" : "neutral";
      const platform = currentSelectedPlatforms[Math.floor(Math.random() * currentSelectedPlatforms.length)];
      return { text: text.trim(), platform, sentiment, keywords: [] };
    });
    if (comments.length < 3) { showToast("评论数量过少，建议至少输入3条评论"); return; }
    currentComments = comments;
    currentAnalysisConfig = SCENARIOS.scenario1.analysisConfig;
    currentScenario = null;
    runAnalysis();
  });
}

function initDemoBtn() {
  document.getElementById("btnDemo").addEventListener("click", () => {
    if (!currentScenario) { currentScenario = SCENARIOS.scenario1; currentAnalysisConfig = currentScenario.analysisConfig; }
    currentComments = currentScenario.comments.filter(c => currentSelectedPlatforms.includes(c.platform));
    runAnalysis();
  });
}

// ========== 返回输入按钮 ==========
function initBackToInputBtn() {
  document.getElementById("btnBackToInput").addEventListener("click", () => {
    document.getElementById("reportView").classList.add("hidden");
    document.getElementById("resultContainer").classList.add("hidden");
    document.getElementById("emptyState").classList.remove("hidden");
    document.getElementById("inputView").classList.remove("hidden");
    disposeAllCharts();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

// ========== 导出按钮 ==========
function initExportBtns() {
  document.getElementById("btnExportReport").addEventListener("click", generateReport);
  document.getElementById("btnExportText").addEventListener("click", exportTextSummary);
  document.getElementById("btnExportJSON").addEventListener("click", exportJSON);
}

function exportTextSummary() {
  const cfg = currentAnalysisConfig || SCENARIOS.scenario1.analysisConfig;
  const total = currentComments.length;
  const neg = currentComments.filter(c => c.sentiment === "negative").length;
  const negRate = Math.round(neg / total * 100);
  const riskLabel = negRate >= 75 ? "极高风险" : negRate >= 55 ? "高风险" : negRate >= 35 ? "中风险" : "低风险";

  let text = "═══════════════════════════════\n";
  text += "  AI品牌舆情预警 · 分析报告 v2.0\n";
  text += "═══════════════════════════════\n\n";
  if (currentScenario) {
    text += `【品牌】${currentScenario.brand}\n`;
    text += `【行业】${currentScenario.industry}\n`;
    text += `【危机类型】${cfg.crisisTypeLabel || "综合危机"}\n`;
    text += `【风险等级】${riskLabel}\n`;
    text += `【事件概述】${currentScenario.crisisBackground}\n\n`;
  }
  text += "───────────────────────────────\n";
  text += "  数据概览\n";
  text += "───────────────────────────────\n";
  text += `  评论总数：${total}  负面：${neg}(${negRate}%)  中性：${currentComments.filter(c=>c.sentiment==="neutral").length}  正面：${currentComments.filter(c=>c.sentiment==="positive").length}\n\n`;
  text += "───────────────────────────────\n";
  text += "  危机类型分布\n";
  text += "───────────────────────────────\n";
  cfg.crisisTypes.forEach(t => { text += `  · ${t.name}：${t.weight}% — ${t.description}\n`; });
  text += "\n───────────────────────────────\n";
  text += "  5S原则回应策略\n";
  text += "───────────────────────────────\n";
  PRINCIPLES_5S.forEach(p => { text += `  · ${p.name}(${p.en})：${p.desc}\n`; });
  text += "\n───────────────────────────────\n";
  text += "  危机应对行动清单\n";
  text += "───────────────────────────────\n";
  const checklist = (cfg.actionChecklist || DEFAULT_CHECKLIST);
  checklist.forEach((item, i) => {
    const prio = item.priority === "urgent" ? "🔴" : item.priority === "important" ? "🟡" : "🟢";
    text += `  ${prio} [${item.deadline}] ${item.title}\n`;
  });
  text += "\n═══════════════════════════════\n";
  text += `  生成时间：${new Date().toLocaleString("zh-CN")}\n`;
  text += "  AI品牌舆情预警与危机回应官 v2.0\n";
  text += "═══════════════════════════════\n";

  copyToClipboard(text, "文字摘要已复制到剪贴板");
}

function exportJSON() {
  const cfg = currentAnalysisConfig || SCENARIOS.scenario1.analysisConfig;
  const total = currentComments.length;
  const neg = currentComments.filter(c => c.sentiment === "negative").length;
  const data = {
    reportType: "AI品牌舆情预警分析报告 v2.0",
    generatedAt: new Date().toISOString(),
    scenario: currentScenario ? { brand: currentScenario.brand, industry: currentScenario.industry, background: currentScenario.crisisBackground } : null,
    overview: {
      totalComments: total,
      negative: { count: neg, rate: Math.round(neg / total * 100) + "%" },
      neutral: { count: currentComments.filter(c => c.sentiment === "neutral").length, rate: Math.round(currentComments.filter(c => c.sentiment === "neutral").length / total * 100) + "%" },
      positive: { count: currentComments.filter(c => c.sentiment === "positive").length, rate: Math.round(currentComments.filter(c => c.sentiment === "positive").length / total * 100) + "%" },
    },
    crisisTypes: cfg.crisisTypes,
    keywords: cfg.keywordCloud,
    responseTemplates: cfg.responseTemplates,
    interactions: cfg.interactions,
    trustRepair: cfg.trustRepair,
    publishPlan: cfg.publishPlan,
    actionChecklist: cfg.actionChecklist || [],
    principles5S: PRINCIPLES_5S,
    mediaChannels: MEDIA_CHANNELS,
    spreadPath: SPREAD_PATH,
    historicalCases: HISTORICAL_CASES,
    summary: cfg.summary,
    comments: currentComments.map(c => ({ text: c.text, platform: c.platform, sentiment: c.sentiment })),
  };
  copyToClipboard(JSON.stringify(data, null, 2), "JSON数据已复制到剪贴板");
}

// ========== 生成专业报告（新窗口打开 + 自动打印为PDF） ==========
function generateReport() {
  const cfg = currentAnalysisConfig || SCENARIOS.scenario1.analysisConfig;
  const total = currentComments.length;
  const neg = currentComments.filter(c => c.sentiment === "negative").length;
  const neu = currentComments.filter(c => c.sentiment === "neutral").length;
  const pos = currentComments.filter(c => c.sentiment === "positive").length;
  const negRate = Math.round(neg / total * 100);
  const riskLevel = negRate >= 75 ? "极高风险" : negRate >= 55 ? "高风险" : negRate >= 35 ? "中风险" : "低风险";
  const heat = negRate >= 75 ? "极高" : negRate >= 50 ? "较高" : "一般";
  const respTime = negRate >= 75 ? "2小时内" : negRate >= 50 ? "6小时内" : "24小时内";
  const nowStr = new Date().toLocaleString("zh-CN", { hour12: false });
  const checklist = cfg.actionChecklist || DEFAULT_CHECKLIST;
  const summary = cfg.summary || SCENARIOS.scenario1.analysisConfig.summary;

  const reportHTML = buildReportHTML({
    cfg, total, neg, neu, pos, negRate,
    riskLevel, heat, respTime, nowStr, checklist, summary,
    scenario: currentScenario,
  });

  const w = window.open("", "_blank");
  w.document.write(reportHTML);
  w.document.close();
  // 延迟触发打印，等页面渲染完成
  setTimeout(() => { w.print(); }, 600);
  showToast("报告已在新窗口打开，请保存为PDF");
}

function buildReportHTML(d) {
  const C = d.cfg;
  const S = d.scenario;
  const checklist = d.checklist;
  const negRate = d.negRate;
  const total = d.total;
  const neg = d.neg;
  const neu = d.neu;
  const pos = d.pos;
  const riskLevel = d.riskLevel;
  const heat = d.heat;
  const respTime = d.respTime;
  const nowStr = d.nowStr;
  const summary = d.summary;
  const riskColor = negRate >= 75 ? '#dc2626' : negRate >= 35 ? '#ea580c' : '#16a34a';
  const riskBg = negRate >= 75 ? '#fef2f2' : negRate >= 35 ? '#fff7ed' : '#f0fdf4';
  const brandName = S ? S.brand : '自定义分析';

  // --- 危机类型进度条（紧凑）---
  const typeBars = C.crisisTypes.map(t => `
    <div style="margin-bottom:6px;">
      <div style="display:flex;justify-content:space-between;margin-bottom:1px;">
        <span style="font-weight:700;font-size:13pt;">${t.name}</span>
        <span style="font-weight:700;font-size:13pt;">${t.weight}%</span>
      </div>
      <div style="height:5px;background:#e8e8e8;overflow:hidden;">
        <div style="height:100%;width:${t.weight}%;background:#555;"></div>
      </div>
    </div>
  `).join("");

  // --- 关键词列表 ---
  const topKeywords = (C.keywordCloud || [])
    .sort((a, b) => b.value - a.value).slice(0, 12)
    .map(k => `<span style="margin:0 4px;">${k.name}<small style="color:#888;">(${k.value})</small></span>`)
    .join("、");

  // --- 5S策略列表 ---
  const s5cards = PRINCIPLES_5S.map(p => `
    <div style="margin-bottom:6px;padding-left:8px;border-left:2px solid #ccc;">
      <span style="font-weight:700;">${p.name}（${p.en}）</span>：${p.desc}
    </div>
  `).join("");

  // --- 回应模板 ---
  const respCards = C.responseTemplates.map((t, i) => `
    <div style="margin-bottom:10px;padding-left:14px;">
      <div style="font-weight:700;margin-bottom:1px;">${i+1}. ${t.type}</div>
      <p style="margin:0;white-space:pre-wrap;">${t.text}</p>
      <div style="font-size:10pt;color:#888;margin-top:1px;">适用原则：${t.principles.join('、')}</div>
    </div>
  `).join("");

  // --- 信任修复 ---
  const trustCards = C.trustRepair.map((t, i) => `
    <div style="margin-bottom:8px;">
      <div style="font-weight:700;margin-bottom:1px;">▸ ${t.label}</div>
      <div style="padding-left:14px;">${t.text}</div>
    </div>
  `).join("");

  // --- 发布计划时间线 ---
  const planItems = C.publishPlan.map((p, i) => `
    <div style="display:flex;align-items:flex-start;margin-bottom:8px;gap:14px;">
      <div style="min-width:72px;text-align:center;">
        <div style="font-weight:700;">${p.phase}</div>
        <div style="font-size:9pt;color:#888;">${p.day}</div>
      </div>
      <div style="flex:1;padding:4px 0;">${p.content}</div>
    </div>
  `).join("");

  // --- 行动清单 ---
  const prioLabel = { urgent: "紧急", important: "重要", normal: "常规" };
  const prioMark = { urgent: "【紧急】", important: "【重要】", normal: "" };
  const checkRows = checklist.map(c => `
    <div style="margin-bottom:4px;display:flex;align-items:flex-start;gap:8px;">
      <span style="font-weight:700;white-space:nowrap;">${prioMark[c.priority]}</span>
      <div>
        <span style="font-weight:700;">${c.title}</span>
        <span style="font-size:10pt;color:#555;"> — ${c.desc}</span>
        <span style="font-weight:700;margin-left:8px;white-space:nowrap;">(${c.deadline})</span>
      </div>
    </div>
  `).join("");

  // --- 历史案例 ---
  const caseCards = HISTORICAL_CASES.map(c => `
    <div style="margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid #e8e8e8;">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:1px;">
        <span style="font-weight:700;">${c.brand}</span>
        <span style="font-size:9pt;color:#888;">${c.industry} · ${c.crisisType}</span>
        <span style="margin-left:auto;font-weight:700;">${c.result}</span>
      </div>
      <div style="font-size:11pt;">
        策略：${c.strategy}；恢复：${c.recovery}；借鉴：${c.takeaway}
      </div>
    </div>
  `).join("");

  // --- 摘要--- 
  const sumCards = summary.map(s => `
    <div style="margin-bottom:6px;">
      <div style="font-weight:700;margin-bottom:1px;">▎${s.title}</div>
      <div>${s.text}</div>
    </div>
  `).join("");

  // --- 情感柱状图（紧凑缩放）---
  const maxCount = Math.max(neg, neu, pos, 1);
  const barH = (v) => Math.max(v / maxCount * 110, 5);
  const sentimentBars = `
    <div style="display:flex;align-items:flex-end;justify-content:center;gap:28px;height:150px;padding:0 8px;font-family:'PingFang SC','Microsoft YaHei',sans-serif;">
      <div style="text-align:center;">
        <div style="width:48px;height:${barH(neg)}px;background:#444;margin:0 auto 4px;"></div>
        <div style="font-weight:700;font-size:15px;">${negRate}%</div>
        <div style="font-size:9pt;color:#555;">负面 (${neg})</div>
      </div>
      <div style="text-align:center;">
        <div style="width:48px;height:${barH(neu)}px;background:#888;margin:0 auto 4px;"></div>
        <div style="font-weight:700;font-size:15px;">${Math.round(neu/total*100)}%</div>
        <div style="font-size:9pt;color:#555;">中性 (${neu})</div>
      </div>
      <div style="text-align:center;">
        <div style="width:48px;height:${barH(pos)}px;background:#bbb;margin:0 auto 4px;"></div>
        <div style="font-weight:700;font-size:15px;">${Math.round(pos/total*100)}%</div>
        <div style="font-size:9pt;color:#555;">正面 (${pos})</div>
      </div>
    </div>
  `;

  const reportCSS = `
    <style>
      *{margin:0;padding:0;box-sizing:border-box;}
      body{font-family:"SimSun","宋体","Songti SC",serif;font-size:14pt;color:#000;line-height:1.5;background:#fff;width:210mm;padding:0;}
      .cover{text-align:center;padding:52px 60px 40px;border-bottom:3px double #000;margin-bottom:0;font-family:"PingFang SC","Microsoft YaHei",sans-serif;}
      .cover h1{font-size:21pt;color:#000;margin-bottom:6px;font-weight:700;letter-spacing:2px;}
      .cover .sub{font-size:11pt;color:#444;margin-bottom:20px;}
      .cover .meta-row{display:flex;justify-content:center;gap:0;flex-wrap:nowrap;}
      .cover .meta-item{flex:1;max-width:160px;text-align:center;padding:10px 6px;margin:0 3px;}
      .cover .meta-val{font-size:18px;font-weight:700;color:#000;}
      .cover .meta-lbl{font-size:8pt;color:#888;margin-top:1px;}
      .cover .stamp{display:none;}
      .section{margin:0 48px 20px;}
      .section-title{font-size:14pt;font-weight:700;color:#000;margin-bottom:10px;padding-bottom:4px;border-bottom:1px solid #000;display:flex;align-items:center;gap:8px;font-family:"PingFang SC","Microsoft YaHei",sans-serif;}
      .section-title .num{display:none;}
      .info-table{width:100%;border-collapse:collapse;}
      .info-table td{padding:5px 8px;font-size:13pt;border-bottom:1px solid #ccc;color:#000;}
      .info-table td:first-child{font-weight:700;width:90px;white-space:nowrap;}
      .info-table tr{break-inside:avoid;}
      .kpi-row{display:flex;gap:6px;margin:10px 0;flex-wrap:nowrap;font-family:"PingFang SC","Microsoft YaHei",sans-serif;}
      .kpi-item{flex:1;text-align:center;padding:12px 6px;border:1px solid #ccc;}
      .kpi-item .kv{font-size:22px;font-weight:700;color:#000;}
      .kpi-item .kl{font-size:9pt;color:#666;margin-top:1px;}
      .kpi-item.danger .kv{font-weight:700;}
      .kpi-item.warning .kv{font-weight:700;}
      .kpi-item.success .kv{font-weight:700;}
      .alert-box{padding:10px 14px;margin:10px 0;font-size:13pt;line-height:1.5;color:#000;border-left:3px solid #000;background:#f9f9f9;}
      .footer{margin:24px 48px 0;padding-top:10px;border-top:1px solid #000;text-align:center;font-size:9pt;color:#666;}
      table{break-inside:auto;}
      thead{display:table-header-group;}
      @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;zoom:0.95;}}
      h3, p, li, div{orphans:2;widows:2;}
    </style>`;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
${reportCSS}
</head>
<body>

<div class="cover">
  <h1>品牌舆情预警与危机回应分析报告</h1>
  <div class="sub">${S ? S.brand + ' · ' + S.industry : '自定义评论数据分析'}</div>
  <div class="meta-row">
    <div class="meta-item"><div class="meta-val">${total}</div><div class="meta-lbl">分析评论数</div></div>
    <div class="meta-item"><div class="meta-val" style="color:${riskColor}">${negRate}%</div><div class="meta-lbl">负面率</div></div>
    <div class="meta-item"><div class="meta-val" style="color:${riskColor}">${riskLevel}</div><div class="meta-lbl">风险等级</div></div>
    <div class="meta-item"><div class="meta-val">${respTime}</div><div class="meta-lbl">建议响应</div></div>
  </div>
  <div class="stamp">机 密 · 仅 供 内 部 参 考</div>
</div>

<div class="section">
  <div class="section-title">一、 事件概要</div>
  ${S ? `
  <table class="info-table">
    <tr><td>品牌名称</td><td style="font-weight:700;">${S.brand}</td></tr>
    <tr><td>所属行业</td><td>${S.industry}</td></tr>
    <tr><td>危机类型</td><td style="font-weight:700;">${C.crisisTypeLabel || '综合危机'}</td></tr>
    <tr><td>风险等级</td><td style="font-weight:700;">${riskLevel}</td></tr>
    <tr><td>事件概述</td><td>${S.crisisBackground}</td></tr>
    <tr><td>关键时间线</td><td>${C.timeline || '--'}</td></tr>
  </table>
  ` : `
  <div class="alert-box">
    <strong>注意：</strong>当前为手动输入评论模式，无预设场景上下文。以下分析基于输入的 <strong>${total}</strong> 条评论数据。
  </div>
  `}
</div>

<div class="section">
  <div class="section-title">二、 数据总览</div>
  <div class="kpi-row">
    <div class="kpi-item"><div class="kv">${total}</div><div class="kl">评论总数</div></div>
    <div class="kpi-item danger"><div class="kv">${neg} <span>(${negRate}%)</span></div><div class="kl">负面评论</div></div>
    <div class="kpi-item warning"><div class="kv">${neu} <span>(${Math.round(neu/total*100)}%)</span></div><div class="kl">中性评论</div></div>
    <div class="kpi-item success"><div class="kv">${pos} <span>(${Math.round(pos/total*100)}%)</span></div><div class="kl">正面评论</div></div>
  </div>
  ${sentimentBars}
  <div class="alert-box">
    <strong>核心判断：</strong>负面率 <strong>${negRate}%</strong>，舆情传播热度 <strong>${heat}</strong>，建议 <strong>${respTime}</strong> 内启动响应。负面情绪主要集中在${C.crisisTypes.slice(0,2).map(t=>t.name).join('和')}层面。
  </div>
</div>

<div class="section">
  <div class="section-title">三、 关键词与危机类型分析</div>
  <p style="color:#555;margin-bottom:6px;">从 ${total} 条评论中提取的高频关键词，反映公众核心关注点和情绪触发点：</p>
  <div style="line-height:2;margin-bottom:16px;">${topKeywords}</div>
  ${typeBars}
</div>

<div class="section">
  <div class="section-title">四、 危机公关策略框架</div>
  
  <h3 style="font-weight:700;color:#000;margin:10px 0 6px;">5S 原则应用</h3>
  ${s5cards}

  <h3 style="font-weight:700;color:#000;margin:14px 0 6px;">官方回应模板</h3>
  ${respCards}

  <h3 style="font-weight:700;color:#000;margin:14px 0 6px;">信任修复方案</h3>
  ${trustCards}
</div>

<div class="section">
  <div class="section-title">五、 执行计划与行动清单</div>
  
  <h3 style="font-weight:700;color:#000;margin:10px 0 6px;">危机应对行动清单</h3>
  ${checkRows}

  <h3 style="font-weight:700;color:#000;margin:14px 0 6px;">后续内容发布矩阵</h3>
  ${planItems}
</div>

<div class="section">
  <div class="section-title">六、 历史案例参考</div>
  <p style="color:#555;margin-bottom:8px;">同行业或同类型危机事件的应对案例，供决策参考：</p>
  ${caseCards}
</div>

<div class="section">
  <div class="section-title">七、 分析报告摘要</div>
  ${sumCards}
</div>

<div class="footer">
  <p>本报告由 AI品牌舆情预警与危机回应官 v2.0 自动生成</p>
  <p>生成时间：${nowStr} ｜ 数据来源：多平台社媒评论分析 ｜ 仅供内部决策参考</p>
</div>

</body>
</html>`;
}

function copyToClipboard(str, successMsg) {
  navigator.clipboard.writeText(str).then(() => {
    showExportMsg(successMsg);
  }).catch(() => {
    const ta = document.createElement("textarea");
    ta.value = str; document.body.appendChild(ta);
    ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
    showExportMsg(successMsg);
  });
}

function showExportMsg(txt) {
  const el = document.getElementById("exportMsg");
  el.textContent = txt;
  el.style.display = "inline";
  setTimeout(() => { el.style.display = "none"; }, 2500);
}

// ========== 评论筛选 Tabs ==========
function initCommentFilterTabs() {
  document.querySelectorAll("#commentFilterTabs .at-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#commentFilterTabs .at-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      commentFilter = btn.dataset.filter;
      renderCommentTable();
    });
  });
}

// ========== 核心分析流程 ==========
function runAnalysis() {
  disposeAllCharts();
  commentFilter = "all";
  document.querySelectorAll("#commentFilterTabs .at-btn").forEach((b, i) => b.classList.toggle("active", i === 0));
  showLoading();
  setTimeout(() => {
    hideLoading();
    // 切换到报告视图
    document.getElementById("inputView").classList.add("hidden");
    document.getElementById("reportView").classList.remove("hidden");
    document.getElementById("emptyState").classList.add("hidden");
    document.getElementById("resultContainer").classList.remove("hidden");
    renderCrisisBackground();
    renderKPIOverview();
    renderSentimentChart();
    renderRiskGauge();
    renderSentimentTrend();
    renderWordCloud();
    renderCrisisType();
    renderPlatformChart();
    renderStakeholderRadar();
    renderAISASChart();
    renderMediaChart();
    renderSpreadPath();
    renderCommentTable();
    render5SPrinciples();
    renderLifecycle();
    renderResponses();
    renderInteractions();
    renderTrustRepair();
    renderPublishPlan();
    renderActionChecklist();
    renderHistoricalCases();
    renderComparison();
    renderSummary();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, 1600);
}

function disposeAllCharts() {
  Object.keys(charts).forEach(k => { try { charts[k].dispose(); } catch(e) {} });
  charts = {};
}

// ===================================================================
//  渲染函数
// ===================================================================

function renderCrisisBackground() {
  const panel = document.getElementById("crisisBgPanel");
  if (currentScenario && currentAnalysisConfig) {
    panel.style.display = "block";
    document.getElementById("bgBrand").textContent = currentScenario.brand;
    document.getElementById("bgIndustry").textContent = currentScenario.industry;
    document.getElementById("bgCrisisType").textContent = currentAnalysisConfig.crisisTypeLabel || "综合危机";
    const negRate = Math.round(currentComments.filter(c => c.sentiment === "negative").length / currentComments.length * 100);
    const level = negRate >= 75 ? "高风险" : negRate >= 50 ? "中风险" : "低风险";
    const lc = negRate >= 75 ? "#f53f3f" : negRate >= 50 ? "#ff7d00" : "#00b42a";
    document.getElementById("bgRiskLevel").innerHTML = `<span style="color:${lc};font-weight:700">${level}</span>`;
    document.getElementById("bgOverview").textContent = currentScenario.crisisBackground;
    document.getElementById("bgTimeline").textContent = currentAnalysisConfig.timeline || "--";
  } else {
    panel.style.display = "none";
  }
}

function renderKPIOverview() {
  const total = currentComments.length;
  const neg = currentComments.filter(c => c.sentiment === "negative").length;
  const neutral = currentComments.filter(c => c.sentiment === "neutral").length;
  const pos = currentComments.filter(c => c.sentiment === "positive").length;
  document.getElementById("cvTotal").textContent = total;
  document.getElementById("cvNegative").textContent = neg + ` (${Math.round(neg / total * 100)}%)`;
  document.getElementById("cvNeutral").textContent = neutral + ` (${Math.round(neutral / total * 100)}%)`;
  document.getElementById("cvPositive").textContent = pos + ` (${Math.round(pos / total * 100)}%)`;
  const negRate = Math.round(neg / total * 100);
  document.getElementById("cvSentimentIndex").textContent = negRate + "%";
  document.getElementById("cvSpreadHeat").textContent = negRate >= 75 ? "极高" : negRate >= 50 ? "较高" : "一般";
  document.getElementById("cvResponseTime").textContent = negRate >= 75 ? "2小时" : negRate >= 50 ? "6小时" : "24小时";
}

// ----- 情绪饼图 -----
function renderSentimentChart() {
  const dom = document.getElementById("chartSentiment");
  const neg = currentComments.filter(c => c.sentiment === "negative").length;
  const neutral = currentComments.filter(c => c.sentiment === "neutral").length;
  const pos = currentComments.filter(c => c.sentiment === "positive").length;
  charts.sentiment = echarts.init(dom);
  charts.sentiment.setOption({
    tooltip: { trigger: "item", backgroundColor: LC.tooltipBg, borderColor: LC.tooltipBorder, textStyle: { color: LC.tooltipText } },
    series: [{
      type: "pie", radius: ["55%", "78%"], center: ["50%", "52%"], avoidLabelOverlap: false,
      itemStyle: { borderRadius: 4, borderColor: "#fff", borderWidth: 3 },
      label: { show: true, position: "outside", color: LC.label, fontSize: 13, formatter: "{b}\n{d}%" },
      labelLine: { lineStyle: { color: LC.axisLine } },
      data: [
        { value: neg, name: "负面", itemStyle: { color: "#f53f3f" } },
        { value: neutral, name: "中性", itemStyle: { color: "#ff7d00" } },
        { value: pos, name: "正面", itemStyle: { color: "#00b42a" } },
      ],
      emphasis: { label: { fontSize: 16, fontWeight: "bold" }, scaleSize: 8 },
    }],
  });
}

// ----- 风险仪表盘 -----
function renderRiskGauge() {
  const dom = document.getElementById("chartRisk");
  const negRate = Math.round(currentComments.filter(c => c.sentiment === "negative").length / currentComments.length * 100);
  let riskLabel, riskColor;
  if (negRate >= 75) { riskLabel = "极高风险\n立即响应"; riskColor = "#f53f3f"; }
  else if (negRate >= 55) { riskLabel = "高风险\n紧急关注"; riskColor = "#f53f3f"; }
  else if (negRate >= 35) { riskLabel = "中风险\n密切关注"; riskColor = "#ff7d00"; }
  else { riskLabel = "低风险\n常规监测"; riskColor = "#00b42a"; }
  charts.risk = echarts.init(dom);
  charts.risk.setOption({
    series: [{
      type: "gauge", startAngle: 210, endAngle: -30, center: ["50%", "55%"], radius: "88%", min: 0, max: 100,
      axisLine: { lineStyle: { width: 18, color: [[0.3, "#00b42a"], [0.55, "#ff7d00"], [0.75, "#f53f3f"], [1, "#cb2634"]] } },
      pointer: { length: "65%", width: 7, offsetCenter: [0, "-10%"], itemStyle: { color: "#303942" } },
      axisTick: { distance: -18, length: 5, lineStyle: { width: 1, color: "#556270" } },
      splitLine: { distance: -22, length: 12, lineStyle: { width: 2, color: "#556270" } },
      axisLabel: { color: "#303942", fontSize: 11, distance: 28, formatter: "{value}%" },
      detail: { valueAnimation: true, formatter: riskLabel, color: riskColor, fontSize: 16, fontWeight: "bold", offsetCenter: [0, "68%"] },
      data: [{ value: negRate }],
    }],
  });
}

// ----- 情感趋势图 -----
function renderSentimentTrend() {
  const dom = document.getElementById("chartTrend");
  const trend = (currentAnalysisConfig && currentAnalysisConfig.sentimentTrend) ? currentAnalysisConfig.sentimentTrend : SCENARIOS.scenario1.analysisConfig.sentimentTrend;
  charts.trend = echarts.init(dom);
  charts.trend.setOption({
    tooltip: { trigger: "axis", backgroundColor: LC.tooltipBg, borderColor: LC.tooltipBorder, textStyle: { color: LC.tooltipText } },
    legend: { top: 0, textStyle: { color: LC.label, fontSize: 12 }, data: ["负面", "中性", "正面"] },
    grid: { left: "3%", right: "4%", bottom: "3%", top: "14%", containLabel: true },
    xAxis: { type: "category", data: trend.dates, axisLabel: { color: LC.label }, axisLine: { lineStyle: { color: LC.axisLine } } },
    yAxis: { type: "value", name: "评论数量", nameTextStyle: { color: LC.label, fontSize: 11 }, axisLabel: { color: LC.label }, splitLine: { lineStyle: { color: LC.splitLine, type: "dashed" } } },
    series: [
      { name: "负面", type: "line", data: trend.negative, smooth: true, lineStyle: { color: "#f53f3f", width: 2.5 }, itemStyle: { color: "#f53f3f" }, symbol: "circle", symbolSize: 6, areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: "rgba(245,63,63,0.2)" }, { offset: 1, color: "rgba(245,63,63,0.02)" }]) } },
      { name: "中性", type: "line", data: trend.neutral, smooth: true, lineStyle: { color: "#ff7d00", width: 2 }, itemStyle: { color: "#ff7d00" }, symbol: "diamond", symbolSize: 5 },
      { name: "正面", type: "line", data: trend.positive, smooth: true, lineStyle: { color: "#00b42a", width: 2 }, itemStyle: { color: "#00b42a" }, symbol: "triangle", symbolSize: 5 },
    ],
  });
}

// ----- 关键词云图 -----
function renderWordCloud() {
  const dom = document.getElementById("chartWordCloud");
  const keywordData = currentAnalysisConfig ? currentAnalysisConfig.keywordCloud : SCENARIOS.scenario1.analysisConfig.keywordCloud;
  const cloudData = keywordData.map((item, i) => {
    const angle = (i / keywordData.length) * Math.PI * 2 * 3.5;
    const radius = 38 + (item.value / 150) * 82 + Math.random() * 14;
    return {
      name: item.name,
      value: [Math.cos(angle) * radius + 50, Math.sin(angle) * radius + 50],
      symbolSize: Math.max(20, (item.value / 150) * 48),
      itemStyle: { color: `hsl(${(i * 41) % 360}, 60%, ${48 + (item.value / 150) * 14}%)` },
    };
  });
  charts.wordcloud = echarts.init(dom);
  charts.wordcloud.setOption({
    grid: { show: false, left: 0, right: 0, top: 0, bottom: 0 },
    xAxis: { show: false, min: -20, max: 120 }, yAxis: { show: false, min: -20, max: 120 },
    series: [{ type: "scatter", data: cloudData, symbolSize: v => v[2],
      label: { show: true, formatter: p => p.data.name, fontSize: p => Math.max(11, p.data.symbolSize * 0.48), color: "#1d2129" },
      animationDelay: idx => idx * 40,
    }],
    backgroundColor: "transparent",
  });
}

// ----- 危机类型玫瑰图 -----
function renderCrisisType() {
  const dom = document.getElementById("chartCrisisType");
  const types = currentAnalysisConfig ? currentAnalysisConfig.crisisTypes : SCENARIOS.scenario1.analysisConfig.crisisTypes;
  charts.crisisType = echarts.init(dom);
  charts.crisisType.setOption({
    tooltip: { trigger: "item", backgroundColor: LC.tooltipBg, borderColor: LC.tooltipBorder, textStyle: { color: LC.tooltipText }, formatter: "{b}: {c}%" },
    series: [{
      type: "pie", radius: ["35%", "68%"], center: ["50%", "52%"], roseType: "area",
      data: types.map(t => ({ value: t.weight, name: t.name, itemStyle: { borderRadius: 3, borderColor: "#fff", borderWidth: 2 } })),
      label: { fontSize: 11, color: LC.label, formatter: "{b}\n{d}%" },
      labelLine: { lineStyle: { color: LC.axisLine } },
    }],
  });
}

// ----- 平台情绪对比 -----
function renderPlatformChart() {
  const dom = document.getElementById("chartPlatform");
  const plats = ["weibo", "xiaohongshu", "douyin", "bilibili"];
  const labels = ["微博", "小红书", "抖音", "B站"];
  const counts = {};
  plats.forEach(p => {
    const cs = currentComments.filter(c => c.platform === p);
    counts[p] = { negative: cs.filter(c => c.sentiment === "negative").length, neutral: cs.filter(c => c.sentiment === "neutral").length, positive: cs.filter(c => c.sentiment === "positive").length };
  });
  charts.platform = echarts.init(dom);
  charts.platform.setOption({
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, backgroundColor: LC.tooltipBg, borderColor: LC.tooltipBorder, textStyle: { color: LC.tooltipText } },
    legend: { bottom: 0, textStyle: { color: LC.label, fontSize: 12 }, data: ["负面", "中性", "正面"] },
    grid: { left: "3%", right: "4%", bottom: "14%", top: "6%", containLabel: true },
    xAxis: { type: "category", data: labels, axisLabel: { color: LC.label }, axisLine: { lineStyle: { color: LC.axisLine } } },
    yAxis: { type: "value", axisLabel: { color: LC.label }, splitLine: { lineStyle: { color: LC.splitLine, type: "dashed" } } },
    series: [
      { name: "负面", type: "bar", stack: "total", data: plats.map(p => counts[p].negative), itemStyle: { color: "#f53f3f" }, barWidth: 40 },
      { name: "中性", type: "bar", stack: "total", data: plats.map(p => counts[p].neutral), itemStyle: { color: "#ff7d00" } },
      { name: "正面", type: "bar", stack: "total", data: plats.map(p => counts[p].positive), itemStyle: { color: "#00b42a" } },
    ],
  });
}

// ----- 利益相关者雷达图 -----
function renderStakeholderRadar() {
  const dom = document.getElementById("chartStakeholder");
  const stakeholders = (currentAnalysisConfig && currentAnalysisConfig.stakeholders) ? currentAnalysisConfig.stakeholders : SCENARIOS.scenario1.analysisConfig.stakeholders;
  charts.stakeholder = echarts.init(dom);
  charts.stakeholder.setOption({
    tooltip: {},
    radar: {
      center: ["50%", "54%"], radius: "70%",
      indicator: stakeholders.map(s => ({ name: s.name, max: 100 })),
      axisName: { color: "#1d2129", fontSize: 10 },
      splitArea: { areaStyle: { color: ["#f5f6f8", "#fff", "#f5f6f8", "#fff"] } },
      splitLine: { lineStyle: { color: "#e4e7ed" } },
      axisLine: { lineStyle: { color: "#e4e7ed" } },
    },
    series: [{ type: "radar", data: [{ value: stakeholders.map(s => s.value), name: "影响力", areaStyle: { color: "rgba(22,93,255,0.15)" }, lineStyle: { color: "#165dff", width: 2 }, itemStyle: { color: "#165dff" }, symbol: "circle", symbolSize: 5 }] }],
  });
}

// ----- AISAS模型 -----
function renderAISASChart() {
  const dom = document.getElementById("chartAISAS");
  const aisas = (currentAnalysisConfig && currentAnalysisConfig.aisasData) ? currentAnalysisConfig.aisasData : SCENARIOS.scenario1.analysisConfig.aisasData;
  charts.aisas = echarts.init(dom);
  charts.aisas.setOption({
    tooltip: { trigger: "axis", backgroundColor: LC.tooltipBg, borderColor: LC.tooltipBorder, textStyle: { color: LC.tooltipText } },
    grid: { left: "8%", right: "4%", bottom: "3%", top: "12%", containLabel: true },
    xAxis: { type: "category", data: ["关注\nAttention", "兴趣\nInterest", "搜索\nSearch", "行动\nAction", "分享\nShare"], axisLabel: { color: LC.label, fontSize: 10 }, axisLine: { lineStyle: { color: LC.axisLine } } },
    yAxis: { type: "value", name: "影响力指数", nameTextStyle: { color: LC.label, fontSize: 11 }, axisLabel: { color: LC.label }, splitLine: { lineStyle: { color: LC.splitLine, type: "dashed" } } },
    series: [
      { name: "危机前", type: "line", data: aisas.before, smooth: true, lineStyle: { color: "#00b42a", width: 2 }, itemStyle: { color: "#00b42a" }, symbol: "circle", symbolSize: 5 },
      { name: "危机期", type: "line", data: aisas.crisis, smooth: true, lineStyle: { color: "#f53f3f", width: 2.5, type: "dashed" }, itemStyle: { color: "#f53f3f" }, symbol: "diamond", symbolSize: 7 },
      { name: "修复后(预测)", type: "line", data: aisas.after, smooth: true, lineStyle: { color: "#722ed1", width: 2, type: "dotted" }, itemStyle: { color: "#722ed1" }, symbol: "triangle", symbolSize: 6 },
    ],
    legend: { top: 0, textStyle: { color: LC.label, fontSize: 11 } },
  });
}

// ----- 媒体渠道影响力 -----
function renderMediaChart() {
  const dom = document.getElementById("chartMedia");
  charts.media = echarts.init(dom);
  charts.media.setOption({
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, backgroundColor: LC.tooltipBg, borderColor: LC.tooltipBorder, textStyle: { color: LC.tooltipText } },
    grid: { left: "3%", right: "8%", bottom: "3%", top: "6%", containLabel: true },
    xAxis: { type: "value", max: 100, axisLabel: { color: LC.label }, splitLine: { lineStyle: { color: LC.splitLine, type: "dashed" } } },
    yAxis: { type: "category", data: MEDIA_CHANNELS.map(c => c.name), axisLabel: { color: "#1d2129", fontSize: 12 }, axisLine: { lineStyle: { color: LC.axisLine } }, inverse: true },
    series: [{
      type: "bar", data: MEDIA_CHANNELS.map(c => ({ value: c.influence, itemStyle: { color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [{ offset: 0, color: "#165dff" }, { offset: 1, color: "#722ed1" }]), borderRadius: [0, 4, 4, 0] } })),
      barWidth: 18, label: { show: true, position: "right", color: "#303942", fontSize: 11, formatter: "{c}分" }
    }],
  });
}

// ----- 传播路径图（纯HTML渲染）-----
function renderSpreadPath() {
  document.getElementById("spreadDiagram").innerHTML = SPREAD_PATH.map((node, i, arr) => {
    const isLast = i === arr.length - 1;
    let html = `<div class="spread-node${node.highlight ? ' spread-source' : ''}">
      <span class="sp-icon">${node.icon}</span>
      <span class="sp-name">${node.name}</span>
      <span class="sp-stat">${node.stat}</span>
    </div>`;
    if (!isLast) html += `<span class="spread-arrow">→</span>`;
    return html;
  }).join("");
}

// ----- 评论明细表格 -----
function renderCommentTable() {
  const platformNames = { weibo: "微博", xiaohongshu: "小红书", douyin: "抖音", bilibili: "B站" };
  const sentClass = { negative: "sent-neg", neutral: "sent-neu", positive: "sent-pos" };
  const sentLabel = { negative: "负面", neutral: "中性", positive: "正面" };
  let comments = currentComments;
  if (commentFilter !== "all") {
    comments = currentComments.filter(c => c.sentiment === commentFilter);
  }
  document.getElementById("commentTableBody").innerHTML = comments.map((c, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${c.text}</td>
      <td><span class="plat-tag">${platformNames[c.platform] || c.platform}</span></td>
      <td><span class="${sentClass[c.sentiment]}">${sentLabel[c.sentiment]}</span></td>
      <td>${(c.keywords || []).join(", ") || "-"}</td>
    </tr>
  `).join("");
}

// ----- 5S原则 -----
function render5SPrinciples() {
  document.getElementById("principle5S").innerHTML = PRINCIPLES_5S.map(p => `
    <div class="principle-card"><div class="pr-letter">${p.letter}</div><div class="pr-name">${p.name}</div><div class="pr-en">${p.en}</div><div class="pr-desc">${p.desc}</div></div>
  `).join("");
}

// ----- 危机生命周期 -----
function renderLifecycle() {
  const dom = document.getElementById("chartLifecycle");
  charts.lifecycle = echarts.init(dom);
  charts.lifecycle.setOption({
    tooltip: { trigger: "axis", backgroundColor: LC.tooltipBg, borderColor: LC.tooltipBorder, textStyle: { color: LC.tooltipText }, formatter: p => `${p[0].name}<br/>危机强度: ${p[0].value}` },
    grid: { left: "5%", right: "5%", bottom: "12%", top: "8%" },
    xAxis: { type: "category", data: CRISIS_LIFECYCLE.stages, axisLabel: { color: "#1d2129", fontSize: 11 }, axisLine: { lineStyle: { color: LC.axisLine } } },
    yAxis: { type: "value", show: false, min: 0, max: 110 },
    series: [{
      type: "line", data: CRISIS_LIFECYCLE.height, smooth: true,
      lineStyle: { color: "#f53f3f", width: 3 }, itemStyle: { color: "#f53f3f" }, symbol: "circle", symbolSize: 12,
      areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: "rgba(245,63,63,0.25)" }, { offset: 1, color: "rgba(245,63,63,0.02)" }]) },
      label: { show: true, formatter: p => CRISIS_LIFECYCLE.actions[p.dataIndex], color: "#1d2129", fontSize: 10, position: "top", distance: 18 },
      markLine: { silent: true, symbol: "none", data: [{ yAxis: 75, label: { formatter: "预警线", color: "#ff7d00", fontSize: 10 }, lineStyle: { color: "#ff7d00", type: "dashed", width: 1.5 } }] },
    }],
  });
}

// ----- 回应模板 -----
function renderResponses() {
  const templates = currentAnalysisConfig ? currentAnalysisConfig.responseTemplates : SCENARIOS.scenario1.analysisConfig.responseTemplates;
  document.getElementById("responseTemplates").innerHTML = templates.map(t => `
    <div class="template-block"><div class="tmp-type">${t.type}</div><div class="tmp-text">${t.text.replace(/\n/g, "<br>")}</div><div class="tmp-principles">${t.principles.map(p => `<span class="pr-tag">${p}</span>`).join("")}</div></div>
  `).join("");
}

// ----- 互动策略 -----
function renderInteractions() {
  const items = currentAnalysisConfig ? currentAnalysisConfig.interactions : SCENARIOS.scenario1.analysisConfig.interactions;
  document.getElementById("interactionList").innerHTML = items.map(i => `
    <div class="strategy-item"><div class="st-label">${i.label}</div><div class="st-text">${i.text}</div></div>
  `).join("");
}

// ----- 信任修复 -----
function renderTrustRepair() {
  const items = currentAnalysisConfig ? currentAnalysisConfig.trustRepair : SCENARIOS.scenario1.analysisConfig.trustRepair;
  document.getElementById("trustList").innerHTML = items.map(i => `
    <div class="strategy-item"><div class="st-label">${i.label}</div><div class="st-text">${i.text}</div></div>
  `).join("");
}

// ----- 发布计划时间轴 -----
function renderPublishPlan() {
  const items = currentAnalysisConfig ? currentAnalysisConfig.publishPlan : SCENARIOS.scenario1.analysisConfig.publishPlan;
  document.getElementById("publishTimeline").innerHTML = items.map(i => `
    <div class="timeline-node"><div class="tl-dot"></div><div class="tl-phase">${i.phase}</div><div class="tl-content">${i.content}</div><div class="tl-day">${i.day}</div></div>
  `).join("");
}

// ----- 行动清单 -----
function renderActionChecklist() {
  const items = (currentAnalysisConfig && currentAnalysisConfig.actionChecklist) ? currentAnalysisConfig.actionChecklist : DEFAULT_CHECKLIST;
  const prioIcon = { urgent: "!", important: "●", normal: "✓" };
  document.getElementById("actionChecklist").innerHTML = items.map(i => `
    <div class="checklist-item">
      <div class="cl-check ${i.priority}">${prioIcon[i.priority] || "●"}</div>
      <div class="cl-body"><div class="cl-title">${i.title}</div><div class="cl-desc">${i.desc}</div></div>
      <div class="cl-deadline">${i.deadline}</div>
    </div>
  `).join("");
}

// ----- 历史案例对比 -----
function renderHistoricalCases() {
  document.getElementById("caseTableBody").innerHTML = HISTORICAL_CASES.map(c => `
    <tr>
      <td style="font-weight:600">${c.brand}</td>
      <td>${c.industry}</td>
      <td>${c.crisisType}</td>
      <td style="max-width:220px;font-size:11px">${c.strategy}</td>
      <td>${c.recovery}</td>
      <td><span class="${c.resultClass}">${c.result}</span></td>
      <td style="max-width:200px;font-size:11px">${c.takeaway}</td>
    </tr>
  `).join("");
}

// ----- 场景对比 -----
function renderComparison() {
  const divider = document.getElementById("compareDivider");
  const card = document.getElementById("compareCard");
  if (currentScenario) {
    divider.style.display = "flex";
    card.style.display = "block";
    const dom = document.getElementById("chartCompare");
    if (charts.compare) charts.compare.dispose();
    charts.compare = echarts.init(dom);
    charts.compare.setOption({
      tooltip: { trigger: "axis", backgroundColor: LC.tooltipBg, borderColor: LC.tooltipBorder, textStyle: { color: LC.tooltipText } },
      legend: { top: 0, textStyle: { color: LC.label, fontSize: 11 }, data: ["负面率(%)", "风险评分", "信任损伤", "恢复难度"] },
      grid: { left: "3%", right: "4%", bottom: "3%", top: "14%", containLabel: true },
      xAxis: { type: "category", data: SCENARIO_COMPARISON.scenarios, axisLabel: { color: LC.label }, axisLine: { lineStyle: { color: LC.axisLine } } },
      yAxis: { type: "value", max: 100, axisLabel: { color: LC.label }, splitLine: { lineStyle: { color: LC.splitLine, type: "dashed" } } },
      series: [
        { name: "负面率(%)", type: "bar", data: SCENARIO_COMPARISON.negativeRate, itemStyle: { color: "#f53f3f", borderRadius: [4, 4, 0, 0] }, barWidth: "16%", barGap: "20%" },
        { name: "风险评分", type: "bar", data: SCENARIO_COMPARISON.riskScore, itemStyle: { color: "#ff7d00", borderRadius: [4, 4, 0, 0] }, barWidth: "16%" },
        { name: "信任损伤", type: "bar", data: SCENARIO_COMPARISON.trustDamage, itemStyle: { color: "#165dff", borderRadius: [4, 4, 0, 0] }, barWidth: "16%" },
        { name: "恢复难度", type: "bar", data: SCENARIO_COMPARISON.recoverDifficulty, itemStyle: { color: "#722ed1", borderRadius: [4, 4, 0, 0] }, barWidth: "16%" },
      ],
    });
  } else {
    divider.style.display = "none";
    card.style.display = "none";
  }
}

// ----- 报告摘要 -----
function renderSummary() {
  const summary = (currentAnalysisConfig && currentAnalysisConfig.summary) ? currentAnalysisConfig.summary : SCENARIOS.scenario1.analysisConfig.summary;
  document.getElementById("summaryGrid").innerHTML = summary.map(s => `
    <div class="summary-cell"><div class="sm-title">${s.title}</div><div class="sm-text">${s.text}</div></div>
  `).join("");
}

// ----- Loading -----
function showLoading() {
  const overlay = document.createElement("div");
  overlay.className = "loading-overlay";
  overlay.id = "loadingOverlay";
  overlay.innerHTML = `<div class="loading-spinner"></div><div class="loading-text">AI正在进行多维度舆情分析...</div>`;
  document.body.appendChild(overlay);
}
function hideLoading() {
  const el = document.getElementById("loadingOverlay");
  if (el) el.remove();
}

// ----- Toast -----
function showToast(msg) {
  const toast = document.createElement("div");
  toast.style.cssText = `position:fixed;top:76px;left:50%;transform:translateX(-50%);background:#fff;color:#0f1419;padding:14px 32px;border-radius:8px;font-size:15px;z-index:1000;border:1px solid #d5dae2;box-shadow:0 6px 20px rgba(0,0,0,0.1);animation:fadeInOut 2.5s ease forwards;`;
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2600);
}

// ----- 响应式 -----
function initResizeHandler() {
  window.addEventListener("resize", () => {
    Object.values(charts).forEach(c => { try { c.resize(); } catch(e) {} });
  });
}
