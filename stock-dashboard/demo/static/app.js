/* Stock Research Dashboard - single page app (hash routes). */
const $ = (s, el = document) => el.querySelector(s);
const esc = Charts.esc;
const view = $("#view");
const state = { version: -1, watchlist: [], range: "6M", trendRange: "6M", reportFilter: "ALL", picked: null };

const RATING_CLASS = r => "r-" + (r || "none").toLowerCase().replace(/\s+/g, "-");
const ratingBadge = (r, extra = "") => r ? `<span class="rating ${RATING_CLASS(r)}" ${extra}>${esc(r)}</span>` : `<span class="rating r-none">None yet</span>`;
const money = v => v == null ? "–" : "$" + Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const big = v => {
  if (v == null) return "–";
  const a = Math.abs(v), s = v < 0 ? "-" : "";
  return a >= 1e12 ? `${s}$${(a / 1e12).toFixed(2)}T` : a >= 1e9 ? `${s}$${(a / 1e9).toFixed(1)}B` : a >= 1e6 ? `${s}$${(a / 1e6).toFixed(1)}M` : `${s}$${a.toFixed(0)}`;
};
const pct = (v, d = 1) => v == null ? "–" : (v >= 0 ? "+" : "") + (v * 100).toFixed(d) + "%";
const chg = v => `<span class="chip ${v > 0 ? "up" : v < 0 ? "down" : "flat"}">${v > 0 ? "▲" : v < 0 ? "▼" : "•"} ${pct(v, 2).replace(/^[+-]/, "")}</span>`;
const ago = iso => {
  if (!iso) return "";
  const m = (Date.now() - new Date(iso).getTime()) / 60000;
  return m < 1 ? "just now" : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const colorFor = tk => Charts.SERIES[Math.max(0, state.watchlist.indexOf(tk)) % Charts.SERIES.length];
const RATING_COLORS = { "Strong Buy": "#15803d", "Buy": "#4ade80", "Hold": "#facc15", "Sell": "#fb923c", "Strong Sell": "#dc2626" };
const RATINGS = ["Strong Buy", "Buy", "Hold", "Sell", "Strong Sell"];

/* Demo mode: the public portfolio copy has no server. Every GET reads a saved
   snapshot file (made by export_demo.py); anything that would change data is turned off. */
const DEMO = window.DEMO_SNAPSHOT || null;
const DEMO_OFF = "This is turned off in the live demo. In the real dashboard it works normally.";
function demoPath(url) {
  const [path, qs] = url.split("?");
  const p = path.replace(/^\/api\//, "");
  if (p.startsWith("stock/")) return `api/stock/${p.slice(6).toUpperCase()}.json`;
  if (p === "prompt") return null;
  return `api/${p}.json`;
}
// The demo has no local setup, so its prompt is stand-alone: it works in any Claude chat with web search on.
function demoPrompt(url) {
  const tks = (new URLSearchParams(url.split("?")[1] || "").get("tickers") || "").split(",").filter(Boolean);
  const many = tks.length > 1;
  return { ages_hours: {}, prompt: [
`You are a careful stock research assistant. Write a beginner-friendly research report on: ${tks.join(", ")}.`,
`Use web search to get current facts. Today's date is the date of this chat; say which date your prices are from.`,
``,
`GROUND RULES`,
`- This is personal research, not financial advice. Never tell me to buy or sell; use neutral research language ("the analysis sees more value near $X"), never "you should buy".`,
`- Never invent a number, event or date. Every news item and key number needs a source link from a reputable source (company investor relations, SEC filings, Reuters, Bloomberg, CNBC, WSJ, AP). If you can't confirm something, leave it out. Call analyst or data-firm figures "estimates".`,
`- Write at about an 8th-grade reading level, in short sentences. Explain every finance term in the same sentence the first time you use it (e.g. "P/E ratio, which is how many dollars investors pay for each $1 of yearly profit").`,
`- Explain why, not just what. Be honest about uncertainty.`,
``,
`STEPS (do them in order${many ? ", for each stock" : ""})`,
`1. Facts: current price; 1-, 3-, 6- and 12-month returns; 50- and 200-day moving averages; RSI; 52-week high/low; the typical daily move; revenue, profit and EPS growth; margins; free cash flow; P/E, forward P/E and PEG vs. the company's own multi-year average (say how many years); P/E vs. the S&P 500 and vs. 2-4 named peers (with source and date); share buybacks; net cash (cash + marketable securities - total debt); analyst price targets; the next earnings date.`,
`2. Four analysts. Write a short summary plus a signal (bullish / bearish / neutral) for each:`,
`   - Trend: price vs. its averages, momentum, support and resistance levels.`,
`   - Fundamentals: growth, profits, cash, valuation vs. its own history and vs. growth.`,
`   - News: company events and wider economy (rates, tariffs, sector moves) that matter for the next 1-3 months. Find the reason behind the 3-6 biggest daily moves of the last 6 months.`,
`   - Sentiment: tone of recent news, analyst rating trend, short interest. Treat insider selling as weak evidence unless it is unusual, since most of it is pre-scheduled.`,
`3. Bull vs. bear debate: two rounds (bull opens, bear rebuts, bull counters, bear closes). Then, as a neutral judge, say which side is more convincing and why. Keep the best 3-5 points per side.`,
`4. Rating on a 5-step scale: Strong Buy / Buy / Hold / Sell / Strong Sell, with a one-sentence verdict and exactly 3 top reasons.`,
`5. Confidence (0-100): the estimated chance this rating beats simply owning the S&P 500 (SPY) over the next 3 months (Buy: the stock does better than SPY; Sell: it does worse; Hold: it ends within 5% of SPY). Most honest values are 40-65. State this definition.`,
`6. Price levels to watch, each with a plain-words reason:`,
`   - Buy ratings: an entry range near support or the 50-day average; an "upside level" (1-3 month target, capped by a realistic 3-month move); a "downside level" (below it the reasoning is likely wrong, about 1.5-2.5 typical daily moves below the entry range). Order: downside < entry low <= entry high < upside.`,
`   - Hold: a lower price zone where it would look more interesting, plus an upside and a downside level.`,
`   - Sell ratings: no target. Give a downside level (where it could fall to) and an "avoid above" level it would need to climb back over. Order: downside < today's price < avoid above.`,
`   - Reward-to-risk in dollars and as a ratio ("about 2 to 1"), from today's price and from the middle of the entry range.`,
`7. Risks: 3-6 risks rated low / medium / high, plus short aggressive, cautious and neutral views.`,
`8. 1-3 month outlook: direction (up / down / sideways) and a low-high price range. A typical 3-month move = price x yearly volatility x 0.5; half the range's width must be at least that (15% wider if earnings fall inside the window). Call it an estimate, not a prediction.`,
`9. Key news: 5-10 dated events from the last 6 months, each marked positive or negative, with 1-2 sentences on why it mattered and a source link.`,
`10. A short glossary of every finance term you used.`,
``,
`FORMAT`,
`Start with a summary box: rating, confidence, price levels, and the one-sentence verdict.${many ? " End with a one-line-per-stock comparison table." : ""} Then the sections above, with headings. End with: "Personal research, not financial advice."`,
  ].join("\n") };
}
async function api(url, opts) {
  if (DEMO) {
    if (opts && opts.method && opts.method !== "GET") return { ok: false, error: DEMO_OFF };
    if (url.startsWith("/api/prompt")) return demoPrompt(url);
    const r = await fetch(demoPath(url));
    if (!r.ok) return { error: "Not part of the demo snapshot." };
    return r.json();
  }
  const r = await fetch(url, opts);
  const j = await r.json().catch(() => ({}));
  if (!r.ok && !j.error) j.error = `Server error ${r.status}`;
  return j;
}
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2200);
}
function setHeader(title, sub = "", actions = "") {
  $("#pageTitle").textContent = title; $("#pageSub").innerHTML = sub; $("#topActions").innerHTML = actions;
  document.title = title + " · Stock Research";
}
function loading() { view.innerHTML = `<div class="grid"><div class="skeleton" style="height:320px"></div><div class="skeleton" style="height:180px"></div></div>`; }

/* ======================================================== OVERVIEW */
async function pageOverview() {
  setHeader("Watchlist", "Your stocks at a glance",
    `<form class="add-form" id="addForm"><input class="input" id="addInput" placeholder="Add ticker e.g. GOOGL" maxlength="12" aria-label="Ticker to add" autocomplete="off"><button class="btn primary" type="submit">Add</button></form>`);
  if (!view.children.length || !$("#ovRoot")) loading();
  const d = await api("/api/overview");
  state.watchlist = d.cards.map(c => c.ticker);
  state.overview = d;
  const cards = d.cards;
  const counts = Object.fromEntries(RATINGS.map(r => [r, cards.filter(c => c.quick?.rating === r).length]));
  const avgScore = cards.filter(c => c.quick).reduce((a, c) => a + c.quick.score, 0) / Math.max(1, cards.filter(c => c.quick).length);
  const avgDay = cards.reduce((a, c) => a + (c.change_pct || 0), 0) / Math.max(1, cards.length);
  const disagree = cards.filter(c => c.disagree).length;
  const nextE = cards.filter(c => c.next_earnings).sort((a, b) => a.next_earnings.localeCompare(b.next_earnings))[0];

  view.innerHTML = `
  <div class="grid layout-overview" id="ovRoot">
    <div class="stack">
      <div class="card">
        <div class="card-head">
          <h2>Performance trend</h2><span class="muted small">% change since start of period</span>
          <div class="spacer"></div>
          <div class="pills" id="trendPills">${["1M", "3M", "6M", "1Y"].map(r => `<button class="${r === state.trendRange ? "on" : ""}" data-r="${r}">${r}</button>`).join("")}</div>
        </div>
        <div id="trendChart" style="min-height:300px"></div>
        <div class="legend" style="margin-top:10px">${cards.map(c => `<span><i class="line" style="background:${colorFor(c.ticker)}"></i>${esc(c.ticker)}</span>`).join("")}</div>
      </div>

      <div class="cols-4">
        <div class="card kpi"><div class="label">Stocks watched</div><div class="value">${cards.length}</div><div class="small muted">${nextE ? `Next earnings: <b>${esc(nextE.ticker)}</b> ${Charts.fmtDate(nextE.next_earnings)}` : "&nbsp;"}</div></div>
        <div class="card kpi"><div class="label">Avg. move today</div><div class="value">${pct(avgDay, 2)}</div><div class="small muted">across your watchlist</div></div>
        <div class="card kpi"><div class="label">Avg. quick score</div><div class="value">${avgScore >= 0 ? "+" : ""}${avgScore.toFixed(0)}<small> /100</small></div><div class="small muted">automated, −100 to +100</div></div>
        <div class="card kpi"><div class="label">Quick vs Claude disagree</div><div class="value">${disagree}</div><div class="small muted">${disagree ? "see flagged cards below" : "no conflicts right now"}</div></div>
      </div>

      <div class="card">
        <div class="card-head"><h2>Ratings & quick scores</h2><span class="muted small">Quick score (automated)</span></div>
        <div class="cols-2" style="align-items:center">
          <div class="row" style="gap:20px;flex-wrap:nowrap">
            <div id="donut"></div>
            <div class="legend" style="flex-direction:column;gap:8px">${RATINGS.map(r => `<span><i style="background:${RATING_COLORS[r]}"></i>${r} <b style="color:var(--text)">${counts[r]}</b></span>`).join("")}</div>
          </div>
          <div id="scoreBars"></div>
        </div>
      </div>

      <div>
        <div class="card-head"><h2>Your stocks</h2><div class="spacer"></div><span class="muted small">Click a card for details</span></div>
        <div class="stock-grid" id="stockGrid">${cards.map(stockCard).join("") || `<div class="card empty"><b>Your watchlist is empty</b>Add a ticker above to begin.</div>`}</div>
      </div>
    </div>

    <div class="stack">
      <div class="card">
        <div class="card-head"><h2>Latest Claude reports</h2></div>
        ${d.reports.length ? d.reports.map(r => `
          <div class="report-mini"><div class="tk-badge">${esc(r.ticker)}</div>
            <div style="flex:1;min-width:0"><div>${ratingBadge(r.rating)}</div><div class="tiny muted">${Charts.fmtDate(r.date, true)}</div></div>
            ${r.pdf_url ? `<a class="btn small" href="${r.pdf_url}" target="_blank" rel="noopener">PDF</a>` : ""}
          </div>`).join("") : `<div class="empty"><b>No Claude reports yet</b>Use the <a href="#/prompt">Claude prompt</a> page to make one.</div>`}
        <a class="btn" style="width:100%;margin-top:10px" href="#/reports">Show all reports</a>
      </div>
      <div class="card">
        <div class="card-head"><h2>Latest headlines</h2></div>
        <div class="feed">${d.feed.map(f => `
          <div class="feed-item"><span class="bullet ${f.sentiment}" title="${esc(f.sentiment)} headline"></span>
            <div><div class="t">${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.title)}</a>` : esc(f.title)}</div>
            <div class="m"><b>${esc(f.ticker)}</b> · ${ago(f.time)} · ${esc(f.sentiment)}</div></div></div>`).join("") || `<div class="empty">No headlines yet.</div>`}
        </div>
      </div>
    </div>
  </div>`;

  // charts
  // Sparkline color follows its own 60-day direction (not today's move).
  cards.forEach(c => c.spark && Charts.spark($(`#sp-${c.ticker}`), c.spark, c.spark[c.spark.length - 1] >= c.spark[0] ? "#16a34a" : "#dc2626"));
  Charts.donut($("#donut"), RATINGS.map(r => ({ label: r, value: counts[r], color: RATING_COLORS[r] })), [String(cards.filter(c => c.quick).length), "scored"]);
  Charts.bars($("#scoreBars"), {
    labels: cards.map(c => c.ticker), values: cards.map(c => c.quick ? c.quick.score : null),
    colors: cards.map(c => c.quick ? RATING_COLORS[c.quick.rating] : "#cbd5e1"), min: -60, max: 60, height: 190,
    valueLabels: true, labelFormat: v => (v > 0 ? "+" : "") + v.toFixed(0), yFormat: v => v,
    tipFormat: v => `Quick score ${(v > 0 ? "+" : "") + v.toFixed(0)}`, ariaLabel: "Quick score per stock",
  });
  drawTrend();
  $("#trendPills").onclick = e => { const r = e.target.dataset.r; if (!r) return; state.trendRange = r; [...e.currentTarget.children].forEach(b => b.classList.toggle("on", b.dataset.r === r)); drawTrend(); };
  $("#addForm").onsubmit = async e => {
    e.preventDefault();
    const tk = $("#addInput").value.trim().toUpperCase(); if (!tk) return;
    const btn = e.target.querySelector("button"); btn.disabled = true; btn.textContent = "Adding…";
    const r = await api("/api/watchlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticker: tk }) });
    btn.disabled = false; btn.textContent = "Add";
    if (r.ok) { toast(`${r.ticker} added - fetching its data…`); $("#addInput").value = ""; pageOverview(); }
    else toast(r.error || "Couldn't add that ticker");
  };
  $("#stockGrid").onclick = async e => {
    const x = e.target.closest(".x"); if (!x) return;
    e.preventDefault(); e.stopPropagation();
    const tk = x.dataset.tk;
    if (DEMO) { toast(DEMO_OFF); return; }
    if (!confirm(`Remove ${tk} from your watchlist?\n(Its saved data and reports are kept.)`)) return;
    await api(`/api/watchlist/${tk}`, { method: "DELETE" }); toast(`${tk} removed`); pageOverview();
  };
}

function stockCard(c) {
  return `<a class="stock-card" href="#/stock/${esc(c.ticker)}">
    <div class="top"><div class="tk-badge">${esc(c.ticker)}</div>
      <div style="min-width:0"><div class="name">${esc(c.ticker)}</div><div class="co" title="${esc(c.name)}">${esc(c.name)}</div></div>
      <button class="x" data-tk="${esc(c.ticker)}" aria-label="Remove ${esc(c.ticker)}" title="Remove from watchlist"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="row" style="gap:8px"><span class="price">${money(c.price)}</span>${c.change_pct != null ? chg(c.change_pct) : ""}</div>
    <div class="spark" id="sp-${esc(c.ticker)}"></div>
    <div class="ratings-row">
      <div><div class="lbl">Quick score</div>${c.quick ? `${ratingBadge(c.quick.rating)} <span class="small muted num">${c.quick.score > 0 ? "+" : ""}${c.quick.score.toFixed(0)}</span>` : ratingBadge(null)}</div>
      <div><div class="lbl">Claude</div>${c.claude ? ratingBadge(c.claude.rating) : `<span class="small muted">No report yet</span>`}</div>
    </div>
    ${c.disagree ? `<div class="flag">⚠ Quick score and Claude disagree, so worth a closer look</div>` : ""}
    ${Object.keys(c.errors || {}).length ? `<div class="tiny muted">Some data couldn't refresh (${Object.keys(c.errors).join(", ")}); showing last saved.</div>` : ""}
  </a>`;
}

async function drawTrend() {
  const days = { "1M": 21, "3M": 63, "6M": 126, "1Y": 252 }[state.trendRange];
  const el = $("#trendChart"); if (!el) return;
  const datas = await Promise.all(state.watchlist.map(t => state.stockCache?.[t] || api(`/api/stock/${t}`)));
  state.stockCache = state.stockCache || {};
  datas.forEach(d => d.ticker && (state.stockCache[d.ticker] = d));
  const valid = datas.filter(d => d.prices);
  if (!valid.length) { el.innerHTML = `<div class="empty">No price data yet.</div>`; return; }
  const dates = valid[0].prices.dates.slice(-days);
  const series = valid.map(d => {
    const map = new Map(d.prices.dates.map((x, i) => [x, d.prices.close[i]]));
    const base = map.get(dates.find(x => map.get(x) != null));
    return { name: d.ticker, color: colorFor(d.ticker), values: dates.map(x => map.has(x) ? (map.get(x) / base - 1) * 100 : null), endLabel: d.ticker };
  });
  Charts.line(el, { dates, series, height: 300, padRight: 48, yFormat: v => (v > 0 ? "+" : "") + v.toFixed(0) + "%",
    tipFormat: v => (v > 0 ? "+" : "") + v.toFixed(1) + "%", hlines: [{ y: 0, color: "#cbd5e1", dash: "0" }], ariaLabel: "Watchlist performance" });
}

/* ========================================================== DETAIL */
async function pageStock(tk) {
  if (!tk) {
    const o = state.overview || await api("/api/overview");
    state.watchlist = o.cards.map(c => c.ticker);
    tk = state.lastStock && state.watchlist.includes(state.lastStock) ? state.lastStock : state.watchlist[0];
    if (!tk) { setHeader("Stock detail"); view.innerHTML = `<div class="card empty"><b>No stocks yet</b>Add one on the Watchlist page.</div>`; return; }
    location.replace(`#/stock/${tk}`); return;
  }
  state.lastStock = tk;
  setHeader(tk, "", `<select class="input" id="tkSelect" aria-label="Choose stock">${(state.watchlist.length ? state.watchlist : [tk]).map(t => `<option ${t === tk ? "selected" : ""}>${t}</option>`).join("")}</select>`);
  $("#tkSelect").onchange = e => (location.hash = `#/stock/${e.target.value}`);
  loading();
  const d = await api(`/api/stock/${tk}`);
  if (!d.prices) { view.innerHTML = `<div class="card empty"><b>No data for ${esc(tk)}</b>It may still be downloading. Try again in a minute.</div>`; return; }
  (state.stockCache = state.stockCache || {})[tk] = d;
  const c = d.card, q = d.quick, rep = d.report, info = d.info || {};
  setHeader(`${c.name}`, `${esc(tk)} · ${esc(info.sector || "")}${info.industry ? " · " + esc(info.industry) : ""}`, $("#topActions").innerHTML);
  $("#tkSelect").onchange = e => (location.hash = `#/stock/${e.target.value}`);
  const lv = rep?.levels || q?.levels || {};
  const lvSource = rep ? `Claude analysis, ${Charts.fmtDate(rep.report_date, true)}` : "Quick score (automated)";
  const lvRating = rep ? rep.rating : q?.rating;
  const isSellLv = lvRating === "Sell" || lvRating === "Strong Sell" || lv.downside != null;
  const vsPrice = v => (c.price && v != null ? ` (${pct(v / c.price - 1)})` : "");
  const levelCards = isSellLv ? `
          <div class="level stop"><div class="k">Downside</div><div class="v num">${money(lv.downside)}</div><div class="d">Where the price could fall to${vsPrice(lv.downside)}</div></div>
          <div class="level target" style="border-color:#d97706"><div class="k">Avoid above</div><div class="v num">${money(lv.avoid_above)}</div><div class="d">Only worth a fresh look above this${vsPrice(lv.avoid_above)}</div></div>
          <div class="level entry"><div class="k">No upside target</div><div class="v num">–</div><div class="d">Sell ratings don't get a profit target</div></div>`
    : `
          <div class="level entry"><div class="k">${lvRating === "Hold" ? "Would become interesting" : "Entry range"}</div><div class="v num">${money(lv.entry_low)}–${money(lv.entry_high)}</div><div class="d">${lvRating === "Hold" ? "Lower price zone" : "A good price to buy around"}</div></div>
          <div class="level target"><div class="k">Target</div><div class="v num">${money(lv.target)}</div><div class="d">Upside level${vsPrice(lv.target)}</div></div>
          <div class="level stop"><div class="k">Stop-loss</div><div class="v num">${money(lv.stop_loss)}</div><div class="d">Downside level${vsPrice(lv.stop_loss)}</div></div>`;
  const reasons = isSellLv
    ? [["Downside", lv.downside_reason], ["Avoid above", lv.avoid_above_reason], ["Entry", lv.entry_reason]]
    : [["Entry", lv.entry_reason], ["Target", lv.target_reason], ["Stop", lv.stop_reason]];
  const rr = lv.reward_risk && typeof lv.reward_risk === "object" ? lv.reward_risk : null;
  const bull = rep ? (rep.debate?.bull_case || []).map(b => ({ t: b.point, d: b.detail })) : (q?.bull || []).map(t => ({ t }));
  const bear = rep ? (rep.debate?.bear_case || []).map(b => ({ t: b.point, d: b.detail })) : (q?.bear || []).map(t => ({ t }));
  const news = d.news.slice(0, 25);
  const repNews = rep?.news || [];

  view.innerHTML = `
  <div class="stack">
    <div class="card">
      <div class="detail-head">
        <div><div class="big num">${money(c.price)}</div><div class="row" style="gap:8px">${chg(c.change_pct)}<span class="muted small">${c.change >= 0 ? "+" : ""}${c.change?.toFixed(2)} today · ${esc(c.date)}</span></div></div>
        <div class="spacer" style="flex:1"></div>
        <div><div class="tiny muted" style="font-weight:600">QUICK SCORE (AUTOMATED)</div>${q ? `${ratingBadge(q.rating)} <span class="muted small num">${q.score > 0 ? "+" : ""}${q.score.toFixed(0)}/100</span>` : ratingBadge(null)}</div>
        <div><div class="tiny muted" style="font-weight:600">CLAUDE ANALYSIS</div>${rep ? `${ratingBadge(rep.rating)} <span class="muted small">${esc(rep.confidence_label || "")} confidence</span>` : `<a class="btn small" href="#/prompt?t=${tk}">Make a Claude prompt</a>`}</div>
        ${rep?.pdf_url ? `<a class="btn primary" href="${rep.pdf_url}" target="_blank" rel="noopener">Open PDF</a>` : ""}
      </div>
      ${c.disagree ? `<div class="flag" style="margin-top:12px">⚠ The quick score says <b>${esc(q.rating)}</b> but Claude says <b>${esc(rep.rating)}</b>. Read both sets of reasons below.</div>` : ""}
      ${rep?.verdict ? `<p style="margin:14px 0 0;font-size:15px">${esc(rep.verdict)}</p>` : ""}
    </div>

    <div class="card">
      <div class="card-head"><h2>Price chart</h2>
        <div class="spacer"></div>
        <div class="pills" id="rangePills">${["3M", "6M", "1Y", "2Y"].map(r => `<button class="${r === state.range ? "on" : ""}" data-r="${r}">${r}</button>`).join("")}</div></div>
      <div id="priceChart"></div>
      <div class="legend" style="margin-top:10px">
        <span><i class="line" style="background:#257de0"></i>Price</span>
        <span><i class="line" style="background:#f47230"></i>50-day avg</span>
        <span><i class="line" style="background:#6a4ce2"></i>200-day avg</span>
        ${lv.entry_low != null ? `<span><i style="background:#dbeafe"></i>Entry range</span>` : ""}
        ${isSellLv ? `<span><i class="line" style="background:#dc2626"></i>Downside</span>
        <span><i class="line" style="background:#d97706"></i>Avoid above</span>` : `<span><i class="line" style="background:#16a34a"></i>Target</span>
        <span><i class="line" style="background:#dc2626"></i>Stop-loss</span>`}
        ${rep?.outlook ? `<span><i style="background:#257de0;opacity:.3"></i>1–3 month estimate</span>` : ""}
        <span><i style="background:#16a34a;border-radius:50%"></i>Good news</span>
        <span><i style="background:#dc2626;border-radius:50%"></i>Bad news</span>
        <span><i style="background:#0f172a"></i>Earnings date</span>
      </div>
      <div class="tiny muted" style="margin-top:6px">Lines from: ${esc(lvSource)}. Numbered dots match the news list below.</div>
    </div>

    <div class="cols-2">
      <div class="card">
        <div class="card-head"><h2>Price levels to watch</h2><span class="muted small">${esc(lvSource)}</span></div>
        <div class="levels">${levelCards}
        </div>
        ${rep ? `<div class="small" style="margin-top:12px">${reasons.filter(([, t]) => t).map(([k, t]) => `<p style="margin:4px 0"><b>${k}:</b> ${esc(t)}</p>`).join("")}
          ${rr ? `<p style="margin:8px 0 4px"><b>Reward vs. risk if you already own it:</b> ${esc(rr.owners || "")}</p><p style="margin:4px 0"><b>…if you're thinking of buying:</b> ${esc(rr.new_buyers || "")}</p>` : ""}</div>`
        : `<p class="small muted" style="margin-top:12px">${esc(q?.levels?.method || "")}</p>`}
        ${rep?.confidence_definition ? `<p class="tiny muted" style="margin-top:8px"><b>Confidence ${esc(String(rep.confidence))}/100</b> = ${esc(rep.confidence_definition)}</p>` : ""}
        ${rep?.outlook ? `<div style="margin-top:12px;padding:12px;border-radius:12px;background:#f8fafc"><b>1–3 month outlook (estimate, not a prediction):</b> ${esc(rep.outlook.direction)}, roughly ${money(rep.outlook.low)}–${money(rep.outlook.high)}, ${esc(rep.outlook.confidence)} confidence.<div class="small muted" style="margin-top:4px">${esc(rep.outlook.reasoning || "")}</div></div>` : ""}
      </div>
      <div class="card">
        <div class="card-head"><h2>Quick score breakdown</h2><span class="muted small">automated, no AI</span></div>
        ${q ? `
          ${[["Trend", q.components.trend, "moving averages, RSI, momentum"], ["Fundamentals", q.components.fundamentals, "valuation vs history, growth"], ["Headlines", q.components.sentiment, `${q.sentiment_facts.count} recent headlines`]].map(([n, v, h]) => `
          <div class="comp"><div><b>${n}</b><div class="tiny muted">${h}</div></div>
            <div class="meter center"><span style="${v >= 0 ? `left:50%;width:${v / 2}%` : `left:${50 + v / 2}%;width:${-v / 2}%`};background:${v >= 0 ? "#16a34a" : "#dc2626"}"></span></div>
            <div class="num" style="text-align:right;font-weight:700">${v > 0 ? "+" : ""}${v.toFixed(0)}</div></div>`).join("")}
          <div class="comp"><div><b>Risk</b><div class="tiny muted">how bumpy the ride is</div></div>
            <div class="meter"><span style="left:0;width:${{ low: 33, medium: 66, high: 100 }[q.risk.level]}%;background:${{ low: "#16a34a", medium: "#d97706", high: "#dc2626" }[q.risk.level]}"></span></div>
            <div style="text-align:right;font-weight:700;text-transform:capitalize">${q.risk.level}</div></div>
          <div class="cols-3" style="gap:10px;margin-top:12px">
            <div class="fund-tile"><div class="tiny muted">RSI (14)</div><div class="v num">${q.indicators.rsi14?.toFixed(0) ?? "–"}</div><div class="tiny muted">70+ hot, 30− cold</div></div>
            <div class="fund-tile"><div class="tiny muted">Yearly swings</div><div class="v num">${q.risk.volatility ? (q.risk.volatility * 100).toFixed(0) + "%" : "–"}</div><div class="tiny muted">volatility</div></div>
            <div class="fund-tile"><div class="tiny muted">Worst drop (1y)</div><div class="v num">${q.risk.max_drawdown_1y != null ? (q.risk.max_drawdown_1y * 100).toFixed(0) + "%" : "–"}</div><div class="tiny muted">from a high</div></div>
          </div>` : `<div class="empty">Not scored yet.</div>`}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>Bull vs. bear case</h2><span class="muted small">${rep ? "From Claude's bull vs. bear debate" : "From the quick score's signal lists (run a Claude analysis for a full debate)"}</span></div>
      <div class="cols-2">
        <div class="case bull"><h3>▲ The good (bull case)</h3><ul>${bull.map(b => `<li>${b.d ? `<b>${esc(b.t)}</b>${esc(b.d)}` : esc(b.t)}</li>`).join("") || "<li>No strong positives found.</li>"}</ul></div>
        <div class="case bear"><h3>▼ The worrying (bear case)</h3><ul>${bear.map(b => `<li>${b.d ? `<b>${esc(b.t)}</b>${esc(b.d)}` : esc(b.t)}</li>`).join("") || "<li>No strong negatives found.</li>"}</ul></div>
      </div>
      ${rep?.debate?.judge ? `<p class="small" style="margin:14px 0 0"><b>Who won the debate:</b> ${esc(rep.debate.judge)}</p>` : ""}
    </div>

    <div class="cols-2">
      <div class="card">
        <div class="card-head"><h2>${repNews.length ? "Key news (Claude)" : "Recent headlines"}</h2><span class="muted small">${repNews.length ? "marked good or bad, with why" : "keyword sentiment"}</span></div>
        <div class="news-list" id="newsList">
          ${(repNews.length ? repNews : news).map((n, i) => {
            const s = n.impact || n.sentiment_label;
            return `<div class="news-row" id="news-${i + 1}"><span class="n ${s}">${i + 1}</span>
            <div><div class="small" style="font-weight:600">${n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener" style="color:inherit">${esc(n.title)}</a>` : esc(n.title)}</div>
            ${n.why ? `<div class="small muted">${esc(n.why)}</div>` : ""}
            <div class="tiny muted">${esc(n.source || n.publisher || "")} · ${esc((n.date || n.published || "").slice(0, 10))}</div></div>
            <span class="chip ${s === "positive" ? "up" : s === "negative" ? "down" : "flat"}">${esc(s || "neutral")}</span></div>`;
          }).join("") || `<div class="empty">No recent headlines.</div>`}
        </div>
      </div>
      <div class="stack">
        <div class="card">
          <div class="card-head"><h2>Company health</h2><span class="muted small">yearly, from Yahoo Finance</span></div>
          <div class="cols-2" style="gap:14px">
            <div><div class="small" style="font-weight:600">Sales (revenue)</div><div id="fRev"></div></div>
            <div><div class="small" style="font-weight:600">Profit (net income)</div><div id="fNi"></div></div>
          </div>
          <div class="cols-3" style="gap:10px;margin-top:12px">
            <div class="fund-tile"><div class="tiny muted">P/E ratio</div><div class="v num">${info.trailingPE?.toFixed(1) ?? "–"}</div><div class="tiny muted">$ paid per $1 profit</div></div>
            <div class="fund-tile"><div class="tiny muted">Profit margin</div><div class="v num">${info.profitMargins != null ? (info.profitMargins * 100).toFixed(0) + "%" : "–"}</div><div class="tiny muted">kept from each sale</div></div>
            <div class="fund-tile"><div class="tiny muted">Market value</div><div class="v num">${big(info.marketCap)}</div><div class="tiny muted">whole company</div></div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h2>Rating history</h2></div>
          ${d.history.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Claude rating</th><th class="n">Price then</th><th class="n">Target</th><th></th></tr></thead><tbody>
            ${d.history.map(h => `<tr><td>${esc(h.date)}</td><td>${ratingBadge(h.rating)}</td><td class="n">${money(h.price)}</td><td class="n">${money(h.levels?.target)}</td><td>${h.pdf_url ? `<a class="btn small" href="${h.pdf_url}" target="_blank" rel="noopener">PDF</a>` : ""}</td></tr>`).join("")}
          </tbody></table></div>` : `<div class="empty"><b>No Claude reports for ${esc(tk)} yet</b><a href="#/prompt?t=${tk}">Generate a prompt</a> and paste it into Claude Code.</div>`}
          <div class="small muted" style="margin-top:10px">Next earnings: <b>${d.earnings?.next ? Charts.fmtDate(d.earnings.next, true) : "unknown"}</b></div>
        </div>
      </div>
    </div>
  </div>`;

  drawPrice(d);
  $("#rangePills").onclick = e => { const r = e.target.dataset.r; if (!r) return; state.range = r; [...e.currentTarget.children].forEach(b => b.classList.toggle("on", b.dataset.r === r)); drawPrice(d); };
  const ann = (d.annual || []).slice(-5);
  const yrs = ann.map(a => a.period.slice(0, 4));
  Charts.bars($("#fRev"), { labels: yrs, values: ann.map(a => a["Total Revenue"] != null ? a["Total Revenue"] / 1e9 : null), colors: "#257de0", height: 150, yFormat: v => "$" + v.toFixed(0) + "B", labelFormat: v => "$" + v.toFixed(0) + "B", barWidth: 26 });
  Charts.bars($("#fNi"), { labels: yrs, values: ann.map(a => a["Net Income"] != null ? a["Net Income"] / 1e9 : null), colors: ann.map(a => (a["Net Income"] || 0) >= 0 ? "#16a34a" : "#dc2626"), height: 150, yFormat: v => "$" + v.toFixed(0) + "B", labelFormat: v => "$" + v.toFixed(0) + "B", barWidth: 26 });
}

function drawPrice(d) {
  const days = { "3M": 63, "6M": 126, "1Y": 252, "2Y": 504 }[state.range];
  const P = d.prices, n = P.dates.length, s = Math.max(0, n - days);
  const dates = P.dates.slice(s);
  const rep = d.report, q = d.quick, lv = rep?.levels || q?.levels || {};
  const first = dates[0];
  const repNews = rep?.news || [];
  const newsSrc = repNews.length ? repNews : d.news.slice(0, 25);
  const markers = [];
  newsSrc.forEach((nw, i) => {
    const date = (nw.date || nw.published || "").slice(0, 10);
    const s2 = nw.impact || nw.sentiment_label;
    if (!date || date < first || s2 === "neutral") return;
    markers.push({ date, color: s2 === "positive" ? "#16a34a" : "#dc2626", text: String(i + 1), label: `${i + 1}. ${nw.title}`,
      onClick: () => { const el = $(`#news-${i + 1}`); if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("hl"); setTimeout(() => el.classList.remove("hl"), 2000); } } });
  });
  (d.earnings?.history || []).forEach(e => {
    if (e.date >= first) markers.push({ date: e.date, kind: "earn", label: `Earnings ${e.date}${e.surprise_pct != null ? ` · surprise ${e.surprise_pct.toFixed(1)}%` : " (upcoming)"}` });
  });
  const out = rep?.outlook;
  Charts.line($("#priceChart"), {
    dates, height: 340, yFormat: v => "$" + v.toFixed(0), tipFormat: v => money(v),
    series: [
      { name: "Price", color: "#257de0", values: P.close.slice(s), area: true, width: 2 },
      { name: "50-day avg", color: "#f47230", values: P.sma50.slice(s), width: 1.5 },
      { name: "200-day avg", color: "#6a4ce2", values: P.sma200.slice(s), width: 1.5 },
    ],
    bands: lv.entry_low ? [{ y0: lv.entry_low, y1: lv.entry_high, color: "#2563eb", opacity: 0.1, label: "Entry range", textColor: "#1e40af" }] : [],
    hlines: [lv.target && { y: lv.target, color: "#16a34a", label: `Target ${money(lv.target)}` }, lv.stop_loss && { y: lv.stop_loss, color: "#dc2626", label: `Stop ${money(lv.stop_loss)}` },
      lv.downside && { y: lv.downside, color: "#dc2626", label: `Downside ${money(lv.downside)}` }, lv.avoid_above && { y: lv.avoid_above, color: "#d97706", label: `Avoid above ${money(lv.avoid_above)}` }].filter(Boolean),
    future: out && out.low && out.high ? { days: Math.round(days * 0.25), low: out.low, high: out.high, label: "1–3 mo estimate" } : null,
    markers, ariaLabel: `${d.ticker} price chart`,
  });
}

/* ========================================================== PROMPT */
async function pagePrompt(params) {
  setHeader("Claude prompt", DEMO ? "Pick stocks, copy the prompt, paste it into any Claude chat"
    : "Pick stocks, copy the prompt, paste it into Claude Code");
  const info = await api("/api/info");
  state.watchlist = info.watchlist;
  const pre = params.get("t");
  if (!state.picked || pre) state.picked = new Set(pre ? [pre] : info.watchlist.slice(0, 1));
  view.innerHTML = `
  <div class="cols-2" style="align-items:start">
    <div class="card">
      <div class="card-head"><h2>1. Pick stocks</h2><div class="spacer"></div>
        <button class="btn small" id="selAll">Select all</button><button class="btn small" id="selNone">Clear</button></div>
      <div class="pick-grid" id="picks">${info.watchlist.map(t => `<label class="pick ${state.picked.has(t) ? "on" : ""}"><input type="checkbox" value="${t}" ${state.picked.has(t) ? "checked" : ""}><b>${t}</b><span class="tiny muted" id="age-${t}"></span></label>`).join("")}</div>
      ${DEMO ? `<label class="small" style="display:block;margin-top:12px">Or type other tickers, separated by commas:
        <input type="text" id="extraTk" placeholder="e.g. TSLA, GOOGL" autocomplete="off" spellcheck="false" value="${esc(state.extraTk || "")}" style="display:block;width:100%;margin-top:6px;padding:8px 10px;border:1px solid var(--line, #ccc);border-radius:8px;font:inherit;text-transform:uppercase"></label>` : ""}
      <div class="card-head" style="margin-top:20px"><h2>2. Copy the prompt</h2></div>
      <textarea class="prompt-box" id="promptBox" readonly></textarea>
      <div class="row" style="margin-top:12px"><button class="btn primary" id="copyBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>Copy</button><span class="small muted" id="ageNote"></span></div>
    </div>
    ${DEMO ? `<div class="card">
      <h2 style="margin-bottom:10px">3. Paste it into Claude</h2>
      <ol class="steps">
        <li>Open <b>claude.ai</b> (or the Claude app) and start a new chat.</li>
        <li>Make sure <b>web search</b> is turned on, so Claude can look up today's prices and news.</li>
        <li>Paste the prompt (<b>Ctrl + V</b>, or <b>Cmd + V</b> on a Mac) and press <b>Enter</b>.</li>
        <li>Claude follows the same research steps as the full dashboard (analysts → bull vs. bear debate → risk check → final rating) and writes the report in the chat.</li>
      </ol>
      <p class="small muted">This version needs no setup. The full dashboard also saves the data, builds the PDF and keeps a track record; this prompt gives you the written analysis only, with numbers from Claude's web search, so double-check key figures against the sources it links.</p>
      <p class="small muted">Personal research, not financial advice.</p>
    </div>` : `<div class="card">
      <h2 style="margin-bottom:10px">3. Paste it into Claude Code</h2>
      <ol class="steps">
        <li>Open the <b>Claude</b> desktop app and click the <b>Code</b> tab.</li>
        <li>Make sure the session's folder is <b>StockDashboard</b> (the folder this dashboard lives in).</li>
        <li>Click in the message box, press <b>Ctrl + V</b> to paste, then press <b>Enter</b>.</li>
        <li>Claude refreshes old data, runs the full analysis (analysts → bull vs. bear debate → risk check → final rating), and saves a report + PDF.</li>
        <li>Come back here: the new report shows up by itself on the <a href="#/reports">Reports</a> page and on each stock's page.</li>
      </ol>
      <p class="small muted">Tip: you can also just type <b>update reports</b> in Claude Code to re-analyze every stock on your watchlist.</p>
      <p class="small muted">Uses your existing Claude subscription. No API keys or paid services.</p>
    </div>`}
  </div>`;
  const update = async () => {
    const extra = DEMO ? (state.extraTk || "").toUpperCase().split(/[\s,]+/).filter(t => /^[A-Z][A-Z0-9.\-]{0,9}$/.test(t)) : [];
    const tks = [...new Set([...[...state.picked].filter(t => info.watchlist.includes(t)), ...extra])];
    $("#copyBtn").disabled = !tks.length;
    if (!tks.length) { $("#promptBox").value = "Pick at least one stock."; return; }
    const r = await api(`/api/prompt?tickers=${tks.join(",")}`);
    $("#promptBox").value = r.prompt;
    Object.entries(r.ages_hours).forEach(([t, h]) => { const el = $(`#age-${t}`); if (el) el.textContent = h == null ? "no data" : h < 24 ? "fresh" : `${Math.round(h / 24)}d old`; });
    const old = Object.entries(r.ages_hours).filter(([, h]) => h == null || h > 24).map(([t]) => t);
    $("#ageNote").textContent = DEMO ? "Works in any Claude chat with web search on. No setup needed."
      : old.length ? `${old.join(", ")}: data over 1 day old, so Claude will refresh it first.` : "All picked data is fresh (under 1 day old).";
  };
  $("#picks").onchange = e => { const cb = e.target; cb.checked ? state.picked.add(cb.value) : state.picked.delete(cb.value); cb.closest(".pick").classList.toggle("on", cb.checked); update(); };
  $("#selAll").onclick = () => { info.watchlist.forEach(t => state.picked.add(t)); pagePrompt(new URLSearchParams()); };
  $("#selNone").onclick = () => { state.picked.clear(); state.extraTk = ""; pagePrompt(new URLSearchParams()); };
  if (DEMO) $("#extraTk").oninput = e => { state.extraTk = e.target.value; update(); };
  $("#copyBtn").onclick = async () => {
    const txt = $("#promptBox").value;
    try { await navigator.clipboard.writeText(txt); }
    catch { const b = $("#promptBox"); b.removeAttribute("readonly"); b.select(); document.execCommand("copy"); b.setAttribute("readonly", ""); }
    toast(DEMO ? "Copied! Now paste it into a Claude chat." : "Copied! Now paste it into Claude Code.");
  };
  update();
}

/* ========================================================= REPORTS */
async function pageReports() {
  setHeader("Reports", "Every Claude analysis, newest first");
  loading();
  const d = await api("/api/reports");
  const tickers = ["ALL", ...new Set(d.reports.map(r => r.ticker))];
  const draw = () => {
    const rows = d.reports.filter(r => state.reportFilter === "ALL" || r.ticker === state.reportFilter);
    $("#repBody").innerHTML = rows.map(r => `<tr>
      <td style="white-space:nowrap">${esc(r.date)}</td>
      <td><b>${esc(r.ticker === "SUMMARY" ? "Summary" : r.ticker)}</b></td>
      <td>${r.ticker === "SUMMARY" ? `<span class="chip blue">All stocks</span>` : ratingBadge(r.rating)}</td>
      <td class="small" style="min-width:220px">${esc(r.verdict || "")}</td>
      <td class="n">${r.price ? money(r.price) : ""}</td>
      <td style="white-space:nowrap">${r.pdf_url ? `<a class="btn small primary" href="${r.pdf_url}" target="_blank" rel="noopener">Open PDF</a>` : `<span class="tiny muted">no PDF</span>`}
        ${r.ticker !== "SUMMARY" ? `<a class="btn small" href="#/stock/${esc(r.ticker)}">View</a>` : ""}</td></tr>`).join("")
      || `<tr><td colspan="6"><div class="empty"><b>No reports yet</b>Make one from the <a href="#/prompt">Claude prompt</a> page.</div></td></tr>`;
  };
  view.innerHTML = `<div class="card">
    <div class="card-head"><h2>Report archive</h2><div class="spacer"></div>
      <div class="filters" id="filters">${tickers.map(t => `<button class="${t === state.reportFilter ? "on" : ""}" data-t="${t}">${t === "ALL" ? "All" : t === "SUMMARY" ? "Summaries" : t}</button>`).join("")}</div></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Stock</th><th>Rating</th><th>Verdict</th><th class="n">Price then</th><th></th></tr></thead><tbody id="repBody"></tbody></table></div>
    <p class="tiny muted" style="margin-top:12px">Files live in the project's <b>reports</b> folder, one sub-folder per day.</p></div>`;
  $("#filters").onclick = e => { const t = e.target.dataset.t; if (!t) return; state.reportFilter = t; [...e.currentTarget.children].forEach(b => b.classList.toggle("on", b.dataset.t === t)); draw(); };
  draw();
}

/* =========================================================== TRACK */
async function pageTrack() {
  setHeader("Track record", "Were past ratings right, and did they beat simply owning the market (SPY)?");
  loading();
  const d = await api("/api/track");
  // Tolerate older/partial data (e.g. a server still running older code) instead of crashing.
  const fixS = s => s && Object.assign({ calls: 0, direction_checked: 0, beat_spy_checked: 0, open: 0 }, s, {
    buy_levels: s.buy_levels || { target_hit: s.target_hit ?? 0, stop_hit: s.stop_hit ?? 0 },
    sell_levels: s.sell_levels || { downside_hit: 0, avoid_hit: 0 } });
  d.claude = d.claude || { summary: null, calls: [] }; d.quick = d.quick || { summary: null, calls: [] };
  d.claude.summary = fixS(d.claude.summary || {}); d.quick.summary = fixS(d.quick.summary || {});
  const B = d.backtest || {};
  if (B.summary) B.summary = fixS(B.summary);
  const oldServer = !B.label && B.summary;
  const btName = "Backtest: " + (B.label || "trend-only");
  const S = [["Claude analysis", d.claude.summary, "#257de0"], ["Quick score", d.quick.summary, "#f47230"], [btName, B.summary, "#94a3b8"]].filter(s => s[1]);
  const rate = v => v == null ? "–" : Math.round(v * 100) + "%";
  const calls = [...d.claude.calls, ...d.quick.calls].sort((a, b) => b.date.localeCompare(a.date));
  const yes = v => v == null ? `<span class="muted">not yet</span>` : v ? `<span class="outcome o-target_hit">Yes</span>` : `<span class="outcome o-stop_hit">No</span>`;
  const oname = { target_hit: "Target hit", stop_hit: "Stop hit", downside_hit: "Downside reached", avoid_hit: "Rose above 'avoid'", open: "Open", expired: "Expired", no_levels: "–" };
  const bt = B.by_ticker || {}, tks = Object.keys(bt), vh = B.vs_holding || {};
  view.innerHTML = `
  <div class="stack">
    ${oldServer ? `<div class="flag">The dashboard program is still running an older version. Close the black dashboard window and start it again to see the new Track record.</div>` : ""}
    ${d.benchmark_available || oldServer ? "" : `<div class="flag">SPY prices aren't saved yet, so the "vs. SPY" numbers are blank. They fill in after the next data refresh.</div>`}
    <div class="cols-3">${S.map(([name, s, col]) => `
      <div class="card kpi"><div class="label"><i style="width:10px;height:10px;border-radius:3px;background:${col};display:inline-block"></i>${esc(name)}</div>
        <div class="value">${rate(s.direction_rate)}</div>
        <div class="small muted">direction right after 1 month · ${s.direction_checked} of ${s.calls} calls checked</div>
        <div class="small" style="margin-top:6px">"Always rate Buy" baseline: <b>${rate(s.always_buy_rate)}</b></div>
        <div class="small">Beat SPY (Buy &amp; Sell calls): <b>${rate(s.beat_spy_rate)}</b> <span class="muted">(${s.beat_spy_checked} checked)</span></div>
        <div class="tiny muted" style="margin-top:4px">Buy levels: ${s.buy_levels.target_hit} targets / ${s.buy_levels.stop_hit} stops · Sell levels: ${s.sell_levels.downside_hit} downside / ${s.sell_levels.avoid_hit} avoid · ${s.open} open</div>
      </div>`).join("")}</div>
    <div class="cols-2">
      <div class="card"><div class="card-head"><h2>Right vs. the "always Buy" baseline</h2><span class="muted small">% of calls with the direction right after 1 month</span></div><div id="cmpBars"></div>
        <p class="tiny muted" style="margin:8px 0 0">A method is only useful if it beats simply calling everything a Buy (grey bars). New calls need about a month before they can be checked.</p></div>
      <div class="card"><div class="card-head"><h2>${esc(btName)}</h2><span class="muted small">direction right, by stock</span></div><div id="btBars"></div>
        <p class="tiny muted" style="margin:8px 0 0">${esc(B.note || "")}</p></div>
    </div>
    ${tks.length ? `<div class="card">
      <div class="card-head"><h2>Backtest vs. simply holding</h2><span class="muted small">${esc(B.label || "")}</span></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Stock</th><th class="n">Direction right</th><th class="n">Always-Buy baseline</th><th class="n">Beat SPY</th><th class="n">Follow the ratings</th><th class="n">Just hold the stock</th><th class="n">Weeks owned</th></tr></thead><tbody>
        ${tks.map(t => { const v = bt[t], h = v.vs_holding || {}; return `<tr><td><b>${esc(t)}</b></td><td class="n">${rate(v.direction_rate)}</td><td class="n">${rate(v.always_buy_rate)}</td><td class="n">${rate(v.beat_spy_rate)}</td>
          <td class="n">${pct(h.follow_ratings_return)}</td><td class="n">${pct(h.hold_return)}</td><td class="n">${h.weeks_owned ?? "–"} / ${h.weeks_total ?? "–"}</td></tr>`; }).join("")}
        <tr><td><b>Average</b></td><td></td><td></td><td></td><td class="n"><b>${pct(vh.avg_follow_ratings_return)}</b></td><td class="n"><b>${pct(vh.avg_hold_return)}</b></td><td></td></tr>
        <tr><td><b>SPY</b> (the market)</td><td></td><td></td><td></td><td></td><td class="n"><b>${pct(vh.spy_return)}</b></td><td></td></tr>
      </tbody></table></div>
      <p class="tiny muted" style="margin:8px 0 0">"Follow the ratings" = own the stock only in weeks the backtest rated it Buy or Strong Buy, otherwise hold cash (0%). No trading costs or taxes. Past results don't predict future ones.</p>
    </div>` : ""}
    <div class="card">
      <div class="card-head"><h2>Every call</h2><span class="muted small">Claude reports + quick scores (one per stock per week)</span></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Stock</th><th>Source</th><th>Rating</th><th class="n">Price then</th><th class="n">1 month later</th><th class="n">SPY same days</th><th>Direction right?</th><th>Levels</th><th class="n">Since</th></tr></thead><tbody>
        ${calls.slice(0, 200).map(c => `<tr><td style="white-space:nowrap">${esc(c.date)}</td><td><b>${esc(c.ticker)}</b></td>
          <td>${c.source === "claude" ? `<span class="chip blue">Claude</span>` : `<span class="chip warn">Quick</span>`}</td><td>${ratingBadge(c.rating)}</td>
          <td class="n">${money(c.price)}</td><td class="n">${pct(c.return_1m)}</td><td class="n">${pct(c.spy_return_1m)}</td>
          <td>${yes(c.direction_ok)}</td>
          <td><span class="outcome o-${c.outcome}">${oname[c.outcome] || esc(c.outcome)}</span>${c.outcome_date ? `<div class="tiny muted">${esc(c.outcome_date)}</div>` : ""}</td>
          <td class="n">${pct(c.return_since)}</td></tr>`).join("") || `<tr><td colspan="10"><div class="empty">No calls yet.</div></td></tr>`}
      </tbody></table></div>
    </div>
    <div class="card"><h2 style="margin-bottom:8px">How grading works</h2>
      <ul class="small" style="margin:0;padding-left:18px">
        <li><b>Direction right</b> (the main grade): 21 trading days (~1 month) later, Buy calls are right if the price rose, Sell calls if it fell, Hold if it moved less than 5%.</li>
        <li><b>"Always rate Buy" baseline</b>: how often you'd be right by calling every stock a Buy. Stocks rise more often than they fall, so this is the bar to beat.</li>
        <li><b>Beat SPY</b>: a Buy beats SPY if the stock did better than the S&amp;P 500 fund over the same days; a Sell beats SPY if the stock did worse.</li>
        <li><b>Levels</b> (secondary): Buy calls, target reached before the stop-loss. Sell calls, the downside level reached before the price climbed above the "avoid above" level. A target hit never counts as a win for a Sell. Hold calls have no level grade.</li>
        <li><b>Backtest</b>: ${esc(B.label || "")}. ${esc(B.note || "")}</li>
      </ul></div>
  </div>`;
  const cmp = [];
  S.forEach(([name, s, col]) => { cmp.push([name.startsWith("Backtest") ? "Backtest" : name, s.direction_rate, col]); cmp.push(["Always Buy", s.always_buy_rate, "#cbd5e1"]); });
  Charts.bars($("#cmpBars"), { labels: cmp.map(x => x[0]), values: cmp.map(x => x[1] == null ? null : x[1] * 100), colors: cmp.map(x => x[2]),
    min: 0, max: 100, height: 200, valueLabels: true, yFormat: v => v + "%", labelFormat: v => v.toFixed(0) + "%" });
  Charts.bars($("#btBars"), { labels: tks, values: tks.map(t => bt[t].direction_rate == null ? null : bt[t].direction_rate * 100), colors: tks.map(t => colorFor(t)),
    min: 0, max: 100, height: 200, valueLabels: true, yFormat: v => v + "%", labelFormat: v => v.toFixed(0) + "%", tipFormat: v => `${v.toFixed(0)}% direction right after 1 month` });
}

/* ========================================================== ROUTER */
async function route() {
  const [path, qs] = (location.hash || "#/overview").slice(1).split("?");
  const parts = path.split("/").filter(Boolean);
  const page = parts[0] || "overview";
  document.querySelectorAll("#nav a").forEach(a => a.classList.toggle("active", a.dataset.page === page));
  closeMenu();
  window.scrollTo(0, 0);
  try {
    if (page === "stock") await pageStock(parts[1]?.toUpperCase());
    else if (page === "prompt") await pagePrompt(new URLSearchParams(qs || ""));
    else if (page === "reports") await pageReports();
    else if (page === "track") await pageTrack();
    else await pageOverview();
  } catch (err) {
    console.error(err);
    view.innerHTML = `<div class="err">Something went wrong loading this page: ${esc(err.message)}. Is the dashboard still running?</div>`;
  }
}
function closeMenu() { $("#sidebar").classList.remove("open"); $("#scrim").classList.remove("open"); }
$("#menuBtn").onclick = () => { $("#sidebar").classList.add("open"); $("#scrim").classList.add("open"); };
$("#scrim").onclick = closeMenu;
window.addEventListener("hashchange", route);

async function pollStatus() {
  try {
    const s = await api("/api/status");
    const busy = s.state === "refreshing";
    $("#status").innerHTML = `<span class="dot ${busy ? "busy" : ""}"></span><span>${busy ? esc(s.message) : `Prices updated ${ago(s.last_prices) || "…"}`}</span>`;
    const ver = s.version + "|" + s.reports_sig;
    if (state.version !== -1 && ver !== state.version && !busy) {
      state.stockCache = {};
      const page = (location.hash || "#/overview").split("/")[1] || "overview";
      // Don't yank the prompt page out from under the user; everything else re-renders.
      if (page !== "prompt") route();
    }
    if (!busy) state.version = ver;
  } catch { $("#status").innerHTML = `<span class="dot" style="background:#dc2626"></span><span>Dashboard not running</span>`; }
}
(async () => {
  if (DEMO) {
    const when = new Date(DEMO.date + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    $("#phoneNote").innerHTML = `Live demo: a frozen snapshot of my personal dashboard from ${esc(when)}.`;
    $("#status").innerHTML = `<span class="dot" style="background:#94a3b8"></span><span>Snapshot · ${esc(when)}</span>`;
    const b = document.createElement("div");
    b.className = "demo-banner";
    b.innerHTML = `<b>Live demo</b><span>A frozen snapshot (${esc(when)}) of a stock research dashboard I built and use. Click around: charts, stock pages, PDF reports and the track record all work. Adding stocks and running new AI analyses are turned off.</span>${DEMO.about ? `<a class="btn small" href="${esc(DEMO.about)}">How I built it</a>` : ""}`;
    if (!/[?&]shot\b/.test(location.search)) $(".main").insertBefore(b, $(".topbar"));  // ?shot = clean portfolio screenshots
  } else {
    api("/api/info").then(i => {
      state.watchlist = i.watchlist;
      if (i.phone_mode && i.lan_url) $("#lanUrl").textContent = i.lan_url + " (PIN needed)";
      else $("#phoneNote").innerHTML = 'Phone access is off.<br><span class="tiny">To use your phone, start with "Start (phone mode)".</span>';
    });
  }
  await route();
  if (!DEMO) { pollStatus(); setInterval(pollStatus, 30000); }
})();
