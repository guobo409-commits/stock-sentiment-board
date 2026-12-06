/* 43 股舆情预警台 · 静态手机看板 */
(() => {
"use strict";
const $app = document.getElementById("app");
const V = Date.now().toString(36);           // 防缓存
let IDX = null;
const cache = {};
let charts = [];

const fmt = (v, n = 2) => v == null || isNaN(v) ? "—" : Number(v).toFixed(n);
const sgn = (v, n = 2) => v == null || isNaN(v) ? "—" : (v > 0 ? "+" : "") + Number(v).toFixed(n);
const cls = v => v == null ? "mut" : v > 0 ? "up" : v < 0 ? "dn" : "mut";
const scls = v => v == null ? "mut" : v > 0.05 ? "pos" : v < -0.05 ? "neg" : "mut";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const md5 = d => d ? d.slice(5) : "—";
const shortNum = v => v == null ? "—" : v >= 1e9 ? (v / 1e9).toFixed(2) + "B" : v >= 1e6 ? (v / 1e6).toFixed(2) + "M" : v >= 1e3 ? (v / 1e3).toFixed(1) + "K" : String(v);
const css = k => getComputedStyle(document.body).getPropertyValue(k).trim();

async function getJSON(url) {
  if (cache[url]) return cache[url];
  const r = await fetch(url + "?v=" + V);
  if (!r.ok) throw new Error(url + " " + r.status);
  return (cache[url] = await r.json());
}
async function getText(url) {
  const r = await fetch(url + "?v=" + V);
  if (!r.ok) throw new Error(url + " " + r.status);
  return r.text();
}

function killCharts() { charts.forEach(c => c.destroy()); charts = []; }

function setHeader(title, sub, back) {
  document.getElementById("title").textContent = title;
  document.getElementById("subtitle").textContent = sub || "";
  document.getElementById("back").classList.toggle("hidden", !back);
}

function spark(arr, color, w = 74, h = 30) {
  const a = arr.filter(v => v != null);
  if (a.length < 2) return "<svg></svg>";
  const mn = Math.min(...a), mx = Math.max(...a), r = mx - mn || 1;
  const pts = a.map((v, i) => `${(i / (a.length - 1) * w).toFixed(1)},${(h - 2 - (v - mn) / r * (h - 4)).toFixed(1)}`).join(" ");
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.6"/></svg>`;
}

function heatColor(v) {
  if (v == null) return "#1a2133";
  const t = Math.max(-1, Math.min(1, v));
  return t >= 0 ? `rgba(49,208,170,${0.15 + t * 0.85})` : `rgba(255,107,129,${0.15 - t * 0.85})`;
}

// Chart.js 全局主题
if (window.Chart) {
  Chart.defaults.color = "#8b97ad";
  Chart.defaults.borderColor = "rgba(36,48,73,.6)";
  Chart.defaults.font.size = 10;
  Chart.defaults.animation = false;
  Chart.defaults.plugins.legend.labels.boxWidth = 10;
  Chart.defaults.plugins.legend.labels.boxHeight = 10;
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.interaction = { mode: "index", intersect: false };
}
function mkChart(el, cfg) {
  const c = new Chart(el.getContext("2d"), cfg);
  charts.push(c);
  return c;
}
const xTicks = { maxTicksLimit: 5, maxRotation: 0, autoSkip: true,
  callback(v) { const s = String(this.getLabelForValue(v) ?? ""); if (s.length < 10) return s; const n = this.chart.data.labels.length; return n > 140 ? s.slice(2, 7) : s.slice(5); } };

const RANGES = [["1M", 22], ["3M", 66], ["6M", 130], ["1Y", 260], ["全部", 1e9]];
function rangeSeg(cur, attr) {
  return `<div class="seg" data-${attr}>${RANGES.map(([k]) => `<button class="${k === cur ? "on" : ""}" data-k="${k}">${k}</button>`).join("")}</div>`;
}
const rangeN = k => (RANGES.find(r => r[0] === k) || RANGES[1])[1];

function stockRow(s) {
  const tags = [];
  if (s.n_high) tags.push(`<span class="tag hi">高预警 ${s.n_high}</span>`);
  if (s.n_alerts - s.n_high > 0) tags.push(`<span class="tag">预警 ${s.n_alerts - s.n_high}</span>`);
  if (s.net != null) tags.push(`<span class="tag ${scls(s.net)}">情绪 ${sgn(s.net)}</span>`);
  if (s.add_news + s.add_cmt) tags.push(`<span class="tag">+${s.add_news + s.add_cmt} 条</span>`);
  const col = (s.spark.at(-1) ?? 0) >= (s.spark[0] ?? 0) ? css("--up") : css("--dn");
  return `<a class="srow" href="#/s/${encodeURIComponent(s.code)}">
    <div style="min-width:0"><div class="nm">${esc(s.cn)}</div><div class="cd">${esc(s.code)} · ${md5(s.d)}</div><div class="tags">${tags.join("")}</div></div>
    <div class="px"><b>${fmt(s.close)}</b><span class="${cls(s.ret)}">${sgn(s.ret)}%</span></div>
    ${spark(s.spark, col)}
  </a>`;
}

// ---------------------------------------------------------------- 总览
let homeRange = "3M";
function viewHome() {
  const T = IDX.totals;
  const dd = IDX.data_days;
  setHeader("43 股舆情预警台", `数据日 美 ${md5((dd.US || []).at(-1))} · 港 ${md5((dd.HK || []).at(-1))} · 更新 ${IDX.generated.slice(5, 16).replace("T", " ")}`);
  const evs = [];
  IDX.stocks.forEach(s => (s.events || []).forEach(e => {
    const days = Math.ceil((new Date(e.date + "T00:00:00+08:00") - new Date()) / 864e5);
    if (days >= -1 && days <= 45) evs.push(`<div class="banner">⏰ <b>${esc(s.cn)} ${esc(e.title)}</b> · ${e.date}（${days > 0 ? "还有 " + days + " 天" : days === 0 ? "今天" : "已过"}）<div class="mut" style="font-size:12px">${esc(e.detail || "")}</div></div>`);
  }));
  const highs = [];
  IDX.stocks.forEach(s => s.alerts_last.forEach(a => { if (a.lv === "high") highs.push({ ...a, s }); }));
  const core = IDX.stocks.filter(s => s.core);
  const nets = IDX.stocks.filter(s => s.net != null).sort((a, b) => b.net - a.net);
  $app.innerHTML = `
    ${evs.join("")}
    <div class="kpis">
      <div class="kpi"><div class="l">平均情绪</div><div class="v ${scls(T.avg_net)}">${sgn(T.avg_net)}</div><div class="s">${T.pos} 正 / ${T.neg} 负</div></div>
      <div class="kpi"><div class="l">涨跌家数</div><div class="v"><span class="up">${T.up}</span><span class="mut"> / </span><span class="dn">${T.dn}</span></div><div class="s">最新交易日</div></div>
      <div class="kpi"><div class="l">预警 / 高级</div><div class="v">${T.alerts}<span class="neg" style="font-size:14px"> / ${T.high}</span></div><div class="s">最新交易日</div></div>
      <div class="kpi"><div class="l">今日入库（${md5(IDX.latest_added)}）</div><div class="v">${T.add_news + T.add_cmt}</div><div class="s">资讯 ${T.add_news} · 评论 ${T.add_cmt}</div></div>
    </div>
    <div class="card"><h3>市场情绪走势 <small>43 股平均综合情绪 · 涨跌家数</small></h3>${rangeSeg(homeRange, "hr")}<div class="chart" style="margin-top:8px"><canvas id="cMkt"></canvas></div></div>
    <div class="card"><h3>每日入库量 <small>资讯 + 评论（按采集日）</small></h3><div class="chart sm"><canvas id="cAdd"></canvas></div></div>
    <div class="card"><h3>高级预警 <small>${highs.length} 条</small></h3>${highs.length ? highs.map(a => alertHTML(a, true)).join("") : '<div class="mut">暂无</div>'}</div>
    <div class="grp">核心关注</div><div class="slist">${core.map(stockRow).join("")}</div>
    <div class="card" style="margin-top:12px"><h3>情绪排行 <small>最新交易日</small></h3>
      <div class="grid2"><div>${nets.slice(0, 5).map(s => `<div class="news"><a href="#/s/${encodeURIComponent(s.code)}">${esc(s.cn)}</a><div class="m"><span class="sc pos">${sgn(s.net)}</span><span class="${cls(s.ret)}">${sgn(s.ret)}%</span></div></div>`).join("")}</div>
      <div>${nets.slice(-5).reverse().map(s => `<div class="news"><a href="#/s/${encodeURIComponent(s.code)}">${esc(s.cn)}</a><div class="m"><span class="sc neg">${sgn(s.net)}</span><span class="${cls(s.ret)}">${sgn(s.ret)}%</span></div></div>`).join("")}</div></div></div>
    <div class="card"><h3>情绪热力图 <small>近 ${IDX.heat.days.length} 个交易日 · 绿正红负</small></h3><div class="tscroll" id="heat"></div></div>
    <div class="foot">累计 ${T.items.toLocaleString()} 条资讯/评论 · 水位线 ${esc(IDX.watermark || "—")}</div>`;
  drawMarket();
  drawAdd();
  drawHeat();
  $app.querySelector("[data-hr]").onclick = e => { const k = e.target.dataset.k; if (!k) return; homeRange = k; viewHome(); };
}
function drawMarket() {
  const rows = IDX.market.slice(-rangeN(homeRange));
  mkChart(document.getElementById("cMkt"), { type: "bar",
    data: {
      labels: rows.map(r => r[0]),
      datasets: [
        { type: "line", label: "平均情绪", data: rows.map(r => r[1]), borderColor: css("--acc"), backgroundColor: "rgba(91,140,255,.12)", fill: true, pointRadius: 0, borderWidth: 1.6, tension: .25, yAxisID: "y" },
        { type: "bar", label: "上涨", data: rows.map(r => r[4]), backgroundColor: "rgba(239,79,95,.35)", yAxisID: "y1", stack: "a" },
        { type: "bar", label: "下跌", data: rows.map(r => -r[5]), backgroundColor: "rgba(34,192,138,.35)", yAxisID: "y1", stack: "a" },
      ]
    },
    options: { scales: { x: { ticks: xTicks, stacked: true }, y: { position: "left", suggestedMin: -1, suggestedMax: 1 }, y1: { position: "right", stacked: true, grid: { display: false } } } }
  });
}
function drawAdd() {
  const rows = IDX.daily_add.filter(r => r[0] >= "2026-10-01");
  mkChart(document.getElementById("cAdd"), {
    type: "bar",
    data: { labels: rows.map(r => r[0].slice(5)), datasets: [
      { label: "资讯", data: rows.map(r => r[1]), backgroundColor: "rgba(91,140,255,.7)", stack: "s" },
      { label: "评论", data: rows.map(r => r[2]), backgroundColor: "rgba(255,181,71,.7)", stack: "s" }] },
    options: { scales: { x: { stacked: true, ticks: xTicks }, y: { stacked: true } } }
  });
}
function drawHeat() {
  const H = IDX.heat, days = H.days;
  const order = IDX.stocks;
  let h = `<div class="heat" style="grid-template-columns:76px repeat(${days.length},minmax(9px,1fr));min-width:${76 + days.length * 10}px">`;
  order.forEach(s => {
    h += `<a class="hl" href="#/s/${encodeURIComponent(s.code)}">${esc(s.cn.replace(/（.*?）/, ""))}</a>`;
    (H.rows[s.code] || []).forEach((v, i) => { h += `<div class="hc" title="${days[i]} ${fmt(v)}" style="background:${heatColor(v)}"></div>`; });
  });
  h += `<div></div>${days.map((d, i) => `<div class="mut" style="font-size:8px;text-align:center">${i % 5 === 0 ? d.slice(8) : ""}</div>`).join("")}</div>`;
  document.getElementById("heat").innerHTML = h;
}

function alertHTML(a, withStock) {
  const st = withStock ? (a.s ? a.s : { code: a.c, cn: a.cn }) : null;
  return `<div class="alert"><div class="dot ${a.lv}"></div><div style="min-width:0">
    <div class="t">${st ? `<a href="#/s/${encodeURIComponent(st.code)}">${esc(st.cn)}</a> · ` : ""}${esc(a.t)}</div>
    <div class="x">${esc(a.d)} · ${esc(a.x || "")}</div></div></div>`;
}

// ---------------------------------------------------------------- 个股列表
let listGroup = "全部", listSort = "group";
function viewList() {
  setHeader("个股 · 43 只", `数据日 ${md5((IDX.data_days.US || []).at(-1))}（美）/ ${md5((IDX.data_days.HK || []).at(-1))}（港）`);
  const groups = ["全部", "核心", ...IDX.groups];
  const sorts = [["group", "分组"], ["ret", "涨跌"], ["net", "情绪"], ["alerts", "预警"], ["add", "新增"], ["profit", "获利盘"]];
  let arr = IDX.stocks.filter(s => listGroup === "全部" || (listGroup === "核心" ? s.core : s.group === listGroup));
  const key = { ret: s => s.ret ?? -999, net: s => s.net ?? -999, alerts: s => s.n_high * 100 + s.n_alerts, add: s => s.add_news + s.add_cmt, profit: s => s.profit ?? -1 }[listSort];
  let body = "";
  if (key) { arr = [...arr].sort((a, b) => key(b) - key(a)); body = `<div class="slist">${arr.map(stockRow).join("")}</div>`; }
  else {
    const gs = listGroup === "全部" ? IDX.groups : [listGroup];
    body = gs.map(g => { const a = arr.filter(s => listGroup === "核心" || s.group === g); return a.length ? `${listGroup === "核心" ? "" : `<div class="grp">${esc(g)} · ${a.length}</div>`}<div class="slist">${a.map(stockRow).join("")}</div>` : ""; }).join("");
  }
  $app.innerHTML = `<div class="seg" data-g style="margin-bottom:8px">${groups.map(g => `<button class="${g === listGroup ? "on" : ""}" data-k="${g}">${g}</button>`).join("")}</div>
    <div class="seg" data-o style="margin-bottom:6px"><span class="mut" style="font-size:12px;padding:4px 2px;flex:none;white-space:nowrap">排序</span>${sorts.map(([k, n]) => `<button class="${k === listSort ? "on" : ""}" data-k="${k}">${n}</button>`).join("")}</div>${body}`;
  $app.querySelector("[data-g]").onclick = e => { if (e.target.dataset.k) { listGroup = e.target.dataset.k; viewList(); } };
  $app.querySelector("[data-o]").onclick = e => { if (e.target.dataset.k) { listSort = e.target.dataset.k; viewList(); } };
}

// ---------------------------------------------------------------- 个股详情
let stRange = "3M", newsFilter = "all", newsQ = "", newsShown = 40;
async function viewStock(code) {
  const meta = IDX.stocks.find(s => s.code === code);
  if (!meta) { $app.innerHTML = '<div class="loading">未找到该股票</div>'; return; }
  setHeader(meta.cn, `${meta.code} · ${meta.group} · ${meta.cur}`, true);
  $app.innerHTML = '<div class="loading">加载历史数据…</div>';
  const S = await getJSON(`data/s/${meta.slug}.json`);
  if (location.hash !== "#/s/" + encodeURIComponent(code)) return;
  const R = S.rows, last = R.filter(r => r[4] != null).at(-1) || [];
  const evs = (S.events || []).map(e => {
    const days = Math.ceil((new Date(e.date + "T00:00:00+08:00") - new Date()) / 864e5);
    return `<div class="banner">⏰ <b>${esc(e.title)}</b> ${e.date}（${days > 0 ? "还有 " + days + " 天" : days === 0 ? "今天" : "已过 " + (-days) + " 天"}）<div class="mut" style="font-size:12px">${esc(e.detail || "")}</div></div>`;
  }).join("");
  const sh = S.short, shl = sh.at(-1), shp = sh.at(-2);
  const shChg = shl && shp && shp.si ? (shl.si / shp.si - 1) * 100 : null;
  const hi52 = Math.max(...R.slice(-252).map(r => r[2] ?? r[4] ?? -Infinity)), lo52 = Math.min(...R.slice(-252).map(r => r[3] ?? r[4] ?? Infinity));
  const badShort = code === "BA";
  $app.innerHTML = `${evs}
    <div class="card">
      <div class="hero"><div><div class="mut" style="font-size:12px">${esc(last[0] || "")} 收盘</div><div class="p">${fmt(last[4])}</div></div>
        <div style="text-align:right"><div class="r ${cls(last[6])}">${sgn(last[6])}%</div><div class="mut" style="font-size:12px">情绪 <span class="${scls(last[11])}">${sgn(last[11])}</span></div></div></div>
      <div class="grid2">
        <div class="mini"><div class="l">获利盘</div><div class="v">${fmt(meta.profit, 1)}% <span class="${cls(meta.profit_chg)}" style="font-size:11px">${meta.profit_chg != null ? sgn(meta.profit_chg, 1) : ""}</span></div></div>
        <div class="mini"><div class="l">平均成本</div><div class="v">${fmt(S.chips.avg_cost)}</div></div>
        <div class="mini"><div class="l">52 周区间</div><div class="v" style="font-size:13px">${fmt(lo52)} – ${fmt(hi52)}</div></div>
        <div class="mini"><div class="l">空头（${shl ? md5(shl.d) : "—"}）</div><div class="v" style="font-size:13px">${badShort ? '<span class="mut">口径异常·不可用</span>' : shl ? shortNum(shl.si) + ` <span class="${cls(shChg)}" style="font-size:11px">${sgn(shChg, 1)}%</span>` : '<span class="mut">无披露</span>'}</div></div>
      </div>
    </div>
    <div class="bar">${rangeSeg(stRange, "sr")}</div>
    <div class="card"><h3>价格 · 平均成本 <small>MA20 / 筹码均价</small></h3><div class="chart lg"><canvas id="cP"></canvas></div></div>
    <div class="card"><h3>综合情绪 · 讨论量 <small>资讯60% + 评论40%</small></h3><div class="chart"><canvas id="cS"></canvas></div></div>
    <div class="card"><h3>获利盘 % <small>${S.rows.some(r => r[16] != null) ? "· Put/Call" : ""}</small></h3><div class="chart sm"><canvas id="cC"></canvas></div></div>
    ${S.chips.buckets.length ? `<div class="card"><h3>筹码分布 <small>${esc(S.chips.d || "")} · 现价 ${fmt(S.chips.close)}</small></h3><div id="chipsb" class="chips-b"></div></div>` : ""}
    ${sh.length && !badShort ? `<div class="card"><h3>空头持仓 <small>半月披露</small></h3><div class="tscroll"><table class="t"><tr><th>结算日</th><th>空头股数</th><th>环比</th><th>回补天数</th><th>占流通%</th></tr>
      ${sh.slice().reverse().slice(0, 12).map((x, i, a) => { const p = a[i + 1]; const c = p && p.si ? (x.si / p.si - 1) * 100 : null; return `<tr><td>${x.d}</td><td>${shortNum(x.si)}</td><td class="${cls(c)}">${sgn(c, 1)}%</td><td>${fmt(x.dtc)}</td><td>${fmt(x.pf)}</td></tr>`; }).join("")}</table></div></div>` : ""}
    <div class="card"><h3>预警记录 <small>共 ${S.alerts.length} 条</small></h3><div id="alist">${S.alerts.slice(0, 15).map(a => alertHTML(a)).join("") || '<div class="mut">暂无</div>'}</div>
      ${S.alerts.length > 15 ? '<button class="more" id="amore">显示全部预警</button>' : ""}</div>
    <div class="card"><h3>资讯与评论 <small id="ncount"></small></h3>
      <input class="search" id="nq" placeholder="搜索标题关键词" value="${esc(newsQ)}">
      <div class="seg" data-nf style="margin-bottom:6px">${[["all", "全部"], ["news", "资讯"], ["cmt", "评论"], ["pos", "正面"], ["neg", "负面"]].map(([k, n]) => `<button class="${k === newsFilter ? "on" : ""}" data-k="${k}">${n}</button>`).join("")}</div>
      <div id="nlist"><div class="mut">加载中…</div></div></div>
    ${S.holders.length ? `<div class="card"><h3>机构持仓 <small>${esc(S.holders_d || "")}</small></h3><div class="tscroll"><table class="t"><tr><th>机构</th><th>持股%</th><th>变动%</th></tr>${S.holders.map(h => `<tr><td style="max-width:180px;overflow:hidden;text-overflow:ellipsis">${esc(h.n)}</td><td>${fmt(h.pct)}</td><td class="${cls(h.chg)}">${sgn(h.chg)}</td></tr>`).join("")}</table></div></div>` : ""}
    <div class="card"><h3>日度明细 <small>近 30 个交易日</small></h3><div class="tscroll"><table class="t"><tr><th>日期</th><th>收盘</th><th>涨跌%</th><th>情绪</th><th>资讯</th><th>评论</th><th>获利盘</th></tr>
      ${R.slice(-30).reverse().map(r => `<tr><td>${r[0].slice(5)}</td><td>${fmt(r[4])}</td><td class="${cls(r[6])}">${sgn(r[6])}</td><td class="${scls(r[11])}">${sgn(r[11])}</td><td>${r[7] ?? "—"}</td><td>${r[8] ?? "—"}</td><td>${fmt(r[13], 1)}</td></tr>`).join("")}</table></div></div>`;
  drawStock(S);
  if (S.chips.buckets.length) {
    const mx = Math.max(...S.chips.buckets.map(b => b[2] || 0)) || 1;
    document.getElementById("chipsb").innerHTML = S.chips.buckets.slice().reverse().filter(b => b[2] > 0.05).map(b =>
      `<div><span style="width:78px;flex:none">${fmt(b[0])}–${fmt(b[1])}</span><i style="width:${(b[2] / mx * 70).toFixed(1)}%;background:${b[1] <= S.chips.close ? css("--up") : css("--acc")}"></i><span>${fmt(b[2], 1)}%</span></div>`).join("");
  }
  $app.querySelector("[data-sr]").onclick = e => { const k = e.target.dataset.k; if (!k) return; stRange = k; killCharts(); drawStock(S); $app.querySelectorAll("[data-sr] button").forEach(b => b.classList.toggle("on", b.dataset.k === k)); };
  const am = document.getElementById("amore");
  if (am) am.onclick = () => { document.getElementById("alist").innerHTML = S.alerts.map(a => alertHTML(a)).join(""); am.remove(); };
  const N = await getJSON(`data/n/${meta.slug}.json`);
  const renderNews = () => {
    const q = newsQ.trim().toLowerCase();
    const arr = N.items.filter(it => (newsFilter === "all" || (newsFilter === "news" && !it[1]) || (newsFilter === "cmt" && it[1]) || (newsFilter === "pos" && it[5] > 0.15) || (newsFilter === "neg" && it[5] < -0.15)) && (!q || it[3].toLowerCase().includes(q)));
    document.getElementById("ncount").textContent = `${arr.length.toLocaleString()} / ${N.items.length.toLocaleString()} 条`;
    let lastD = "";
    document.getElementById("nlist").innerHTML = arr.slice(0, newsShown).map(it => {
      const hd = it[0] !== lastD ? `<div class="grp" style="margin:10px 0 0">${esc(it[0])}</div>` : ""; lastD = it[0];
      const t = it[4] ? `<a href="${esc(it[4])}" target="_blank" rel="noopener">${esc(it[3])}</a>` : `<a>${esc(it[3])}</a>`;
      return `${hd}<div class="news">${t}<div class="m"><span class="sc ${scls(it[5])}">${sgn(it[5])}</span><span>${it[1] ? "评论" : "资讯"}</span><span>${esc(it[2])}</span>${it[6] ? `<span>入库 ${esc(it[6].slice(5, 10))}</span>` : ""}</div></div>`;
    }).join("") + (arr.length > newsShown ? '<button class="more" id="nmore">加载更多</button>' : "") || '<div class="mut">没有匹配的条目</div>';
    const nm = document.getElementById("nmore");
    if (nm) nm.onclick = () => { newsShown += 60; renderNews(); };
  };
  renderNews();
  let tmr;
  document.getElementById("nq").oninput = e => { clearTimeout(tmr); tmr = setTimeout(() => { newsQ = e.target.value; newsShown = 40; renderNews(); }, 250); };
  $app.querySelector("[data-nf]").onclick = e => { const k = e.target.dataset.k; if (!k) return; newsFilter = k; newsShown = 40; $app.querySelectorAll("[data-nf] button").forEach(b => b.classList.toggle("on", b.dataset.k === k)); renderNews(); };
}
function drawStock(S) {
  const R = S.rows.filter(r => r[4] != null);
  const ma = R.map((r, i) => i < 19 ? null : +(R.slice(i - 19, i + 1).reduce((s, x) => s + x[4], 0) / 20).toFixed(2));
  const n = rangeN(stRange), rows = R.slice(-n), mas = ma.slice(-n), L = rows.map(r => r[0]);
  const up = css("--up"), dn = css("--dn");
  mkChart(document.getElementById("cP"), { type: "bar",
    data: { labels: L, datasets: [
      { type: "line", label: "收盘", data: rows.map(r => r[4]), borderColor: "#e6ebf5", borderWidth: 1.5, pointRadius: 0, yAxisID: "y" },
      { type: "line", label: "MA20", data: mas, borderColor: "#ffb547", borderWidth: 1, pointRadius: 0, yAxisID: "y" },
      { type: "line", label: "平均成本", data: rows.map(r => r[14]), borderColor: "#5b8cff", borderDash: [4, 3], borderWidth: 1, pointRadius: 0, yAxisID: "y" },
      { type: "bar", label: "成交量", data: rows.map(r => r[5]), backgroundColor: rows.map(r => (r[6] ?? 0) >= 0 ? "rgba(239,79,95,.3)" : "rgba(34,192,138,.3)"), yAxisID: "yv" }] },
    options: { scales: { x: { ticks: xTicks }, y: { position: "right", beginAtZero: false, grace: "4%" }, yv: { display: false, max: Math.max(...rows.map(r => r[5] || 0)) * 4 } },
      plugins: { tooltip: { callbacks: { label: c => c.dataset.label === "成交量" ? "成交量 " + shortNum(c.raw) : `${c.dataset.label} ${fmt(c.raw)}` } } } }
  });
  mkChart(document.getElementById("cS"), { type: "bar",
    data: { labels: L, datasets: [
      { type: "bar", label: "综合情绪", data: rows.map(r => r[11]), backgroundColor: rows.map(r => (r[11] ?? 0) >= 0 ? "rgba(49,208,170,.75)" : "rgba(255,107,129,.75)"), yAxisID: "y" },
      { type: "line", label: "讨论量", data: rows.map(r => (r[7] || 0) + (r[8] || 0)), borderColor: "#5b8cff", borderWidth: 1.2, pointRadius: 0, yAxisID: "y1" }] },
    options: { scales: { x: { ticks: xTicks }, y: { min: -1, max: 1 }, y1: { position: "right", grid: { display: false } } } }
  });
  const hasPC = rows.some(r => r[16] != null);
  mkChart(document.getElementById("cC"), { type: "line",
    data: { labels: L, datasets: [
      { type: "line", label: "获利盘%", data: rows.map(r => r[13]), borderColor: up, backgroundColor: "rgba(239,79,95,.12)", fill: true, borderWidth: 1.3, pointRadius: 0, yAxisID: "y" },
      ...(hasPC ? [{ type: "line", label: "Put/Call", data: rows.map(r => r[16]), borderColor: "#c08bff", borderWidth: 1.2, pointRadius: 1.5, spanGaps: true, yAxisID: "y1" }] : [])] },
    options: { scales: { x: { ticks: xTicks }, y: { min: 0, max: 100 }, ...(hasPC ? { y1: { position: "right", grid: { display: false } } } : {}) } }
  });
}

// ---------------------------------------------------------------- 预警
let alLevel = "high", alShown = 80;
async function viewAlerts() {
  setHeader("预警中心", "全部历史预警");
  $app.innerHTML = '<div class="loading">加载预警…</div>';
  const A = await getJSON("data/alerts.json");
  const arr = A.filter(a => alLevel === "all" || a.lv === alLevel);
  const byD = {};
  arr.slice(0, alShown).forEach(a => (byD[a.d] = byD[a.d] || []).push(a));
  const cnt = {}; A.forEach(a => cnt[a.d] = (cnt[a.d] || 0) + 1);
  const ds = Object.keys(cnt).sort().slice(-60);
  $app.innerHTML = `<div class="card"><h3>每日预警数 <small>近 60 个交易日</small></h3><div class="chart sm"><canvas id="cA"></canvas></div></div>
    <div class="seg" data-al style="margin-bottom:10px">${[["high", "高级"], ["mid", "中级"], ["info", "提示"], ["all", "全部"]].map(([k, n]) => `<button class="${k === alLevel ? "on" : ""}" data-k="${k}">${n} ${k === "all" ? A.length : A.filter(a => a.lv === k).length}</button>`).join("")}</div>
    ${Object.entries(byD).map(([d, l]) => `<div class="card"><h3>${d} <small>${l.length} 条</small></h3>${l.map(a => alertHTML(a, true)).join("")}</div>`).join("")}
    ${arr.length > alShown ? '<button class="more" id="almore">加载更多</button>' : ""}`;
  const hi = {}; A.forEach(a => { if (a.lv === "high") hi[a.d] = (hi[a.d] || 0) + 1; });
  mkChart(document.getElementById("cA"), { type: "bar", data: { labels: ds.map(d => d.slice(5)), datasets: [
    { label: "高级", data: ds.map(d => hi[d] || 0), backgroundColor: "rgba(255,77,109,.8)", stack: "a" },
    { label: "其他", data: ds.map(d => cnt[d] - (hi[d] || 0)), backgroundColor: "rgba(255,181,71,.5)", stack: "a" }] },
    options: { scales: { x: { stacked: true, ticks: xTicks }, y: { stacked: true } } } });
  $app.querySelector("[data-al]").onclick = e => { const k = e.target.closest("button")?.dataset.k; if (!k) return; alLevel = k; alShown = 80; killCharts(); viewAlerts(); };
  const m = document.getElementById("almore"); if (m) m.onclick = () => { alShown += 120; killCharts(); viewAlerts(); };
}

// ---------------------------------------------------------------- 晨报
function viewReports() {
  setHeader("晨报", `${IDX.reports.length} 份历史晨报`);
  $app.innerHTML = `<div class="card rlist">${IDX.reports.map(r => `<a href="#/r/${r.id}"><span>${esc(r.id)}</span><span class="mut" style="font-size:12px;max-width:62%;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.title.replace(/^.*?晨报\s*/, ""))}</span></a>`).join("")}</div>
    <div class="card rlist"><h3>文档</h3>${IDX.docs.map(d => `<a href="#/r/${d.id}"><span>${esc(d.title)}</span><span class="mut">›</span></a>`).join("")}</div>`;
}
async function viewReport(id) {
  setHeader(id.match(/^\d/) ? "晨报 " + id : (IDX.docs.find(d => d.id === id) || {}).title || id, "", true);
  $app.innerHTML = '<div class="loading">加载…</div>';
  const t = await getText(`reports/${encodeURIComponent(id)}.md`);
  $app.innerHTML = `<div class="card md">${mdRender(t)}</div>`;
}
function mdInline(s) {
  return esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
function mdRender(src) {
  const L = src.replace(/\r/g, "").split("\n"); let out = "", i = 0;
  while (i < L.length) {
    const l = L[i];
    if (/^```/.test(l)) { let b = []; i++; while (i < L.length && !/^```/.test(L[i])) b.push(L[i++]); i++; out += `<pre><code>${esc(b.join("\n"))}</code></pre>`; continue; }
    const h = l.match(/^(#{1,4})\s+(.*)/); if (h) { out += `<h${h[1].length}>${mdInline(h[2])}</h${h[1].length}>`; i++; continue; }
    if (/^\s*\|/.test(l) && i + 1 < L.length && /^\s*\|?\s*:?-{2,}/.test(L[i + 1])) {
      const cells = r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
      let t = `<table><tr>${cells(l).map(c => `<th>${mdInline(c)}</th>`).join("")}</tr>`; i += 2;
      while (i < L.length && /^\s*\|/.test(L[i])) { t += `<tr>${cells(L[i]).map(c => `<td>${mdInline(c)}</td>`).join("")}</tr>`; i++; }
      out += t + "</table>"; continue;
    }
    if (/^>\s?/.test(l)) { let b = []; while (i < L.length && /^>\s?/.test(L[i])) b.push(L[i++].replace(/^>\s?/, "")); out += `<blockquote>${b.map(mdInline).join("<br>")}</blockquote>`; continue; }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const ol = /^\s*\d+\./.test(l); let b = [];
      while (i < L.length && /^\s*([-*]|\d+\.)\s+/.test(L[i])) { b.push(L[i].replace(/^\s*([-*]|\d+\.)\s+/, "")); i++; while (i < L.length && /^\s{2,}\S/.test(L[i]) && !/^\s*([-*]|\d+\.)\s+/.test(L[i])) b[b.length - 1] += " " + L[i++].trim(); }
      out += `<${ol ? "ol" : "ul"}>${b.map(x => `<li>${mdInline(x)}</li>`).join("")}</${ol ? "ol" : "ul"}>`; continue;
    }
    if (/^---+\s*$/.test(l)) { out += "<hr style='border-color:var(--line)'>"; i++; continue; }
    if (!l.trim()) { i++; continue; }
    let p = [l]; i++;
    while (i < L.length && L[i].trim() && !/^(#|>|```|\s*\||\s*[-*]\s|\s*\d+\.\s)/.test(L[i])) p.push(L[i++]);
    out += `<p>${p.map(mdInline).join("<br>")}</p>`;
  }
  return out;
}

// ---------------------------------------------------------------- 路由
async function route() {
  killCharts();
  const h = location.hash.replace(/^#/, "") || "/";
  const tab = h.startsWith("/s/") ? "list" : h.startsWith("/r/") ? "reports" : (h.slice(1) || "home");
  document.querySelectorAll(".tabs a").forEach(a => a.classList.toggle("on", a.dataset.tab === tab));
  try {
    if (!IDX) IDX = await getJSON("data/index.json");
    if (h.startsWith("/s/")) { const c = decodeURIComponent(h.slice(3)); if (route.lastStock !== c) { newsFilter = "all"; newsQ = ""; newsShown = 40; route.lastStock = c; } await viewStock(c); }
    else if (h.startsWith("/r/")) await viewReport(decodeURIComponent(h.slice(3)));
    else if (h === "/list") viewList();
    else if (h === "/alerts") await viewAlerts();
    else if (h === "/reports") viewReports();
    else viewHome();
    if (!h.startsWith("/s/") || route.prev !== h) window.scrollTo(0, 0);
    route.prev = h;
  } catch (e) {
    console.error(e);
    $app.innerHTML = `<div class="loading">加载失败：${esc(e.message)}<br><button class="more" onclick="location.reload()">重试</button></div>`;
  }
}
window.addEventListener("hashchange", route);
document.getElementById("back").onclick = () => history.length > 1 ? history.back() : (location.hash = "#/");
document.getElementById("refresh").onclick = () => location.reload();
route();
})();
