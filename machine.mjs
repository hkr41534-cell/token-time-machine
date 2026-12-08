#!/usr/bin/env node
// Token Time Machine - what would that bag be worth now?
//
// Pick a token and a date, get the honest answer: units bought, value today, the peak
// you did not sell, and the drawdown you sat through. Uses the full price history, not
// a headline number.
//
//   node machine.mjs --token bonk --amount 1000 --days 90
//   node machine.mjs --fixture fixtures/bonk-90d.json --amount 1000
//   node machine.mjs --token bonk --amount 500 --json
//
// Data: Coingecko /coins/{id}/market_chart.

import fs from "node:fs";
import path from "node:path";

const BASE = "https://api.coingecko.com/api/v3";
const argv = process.argv.slice(2);
const arg = (n, d) => (argv.indexOf(n) >= 0 ? argv[argv.indexOf(n) + 1] : d);

const tokenId = arg("--token", "bonk");
const amount = Number(arg("--amount", "1000"));
const days = Number(arg("--days", "90"));
const fixture = arg("--fixture", null);
const asJson = argv.includes("--json");

const money = (n) => {
  const a = Math.abs(n);
  if (a >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return "$" + (n / 1e3).toFixed(2) + "K";
  return "$" + n.toFixed(2);
};
const pct = (x) => (x * 100).toFixed(1) + "%";
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const day = (ts) => new Date(ts).toISOString().slice(0, 10);

async function loadSeries() {
  if (fixture) {
    const j = JSON.parse(fs.readFileSync(fixture, "utf8"));
    return { prices: j.prices || j.value?.prices || j, source: "fixture " + path.basename(fixture) };
  }
  const url = `${BASE}/coins/${encodeURIComponent(tokenId)}/market_chart?vs_currency=usd&days=${days}`;
  const headers = { accept: "application/json" };
  if (process.env.COINGECKO_API_KEY) headers["x-cg-pro-api-key"] = process.env.COINGECKO_API_KEY;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`Coingecko ${res.status}`);
  const j = await res.json();
  return { prices: j.prices, source: url };
}

function analyse(prices, invest) {
  const clean = prices.filter((p) => Array.isArray(p) && p[1] > 0);
  if (clean.length < 2) throw new Error("not enough price history");
  const [t0, p0] = clean[0];
  const [t1, p1] = clean[clean.length - 1];
  const units = invest / p0;
  let peak = { value: 0, ts: t1, price: p1 };
  let trough = { value: Infinity, ts: t1, price: p1 };
  for (const [ts, price] of clean) {
    const v = units * price;
    if (v > peak.value) peak = { value: v, ts, price };
    if (v < trough.value) trough = { value: v, ts, price };
  }
  const valueNow = units * p1;
  const series = clean.map(([ts, price]) => ({ ts, price, value: units * price }));
  return {
    start: { ts: t0, price: p0, date: day(t0) },
    end: { ts: t1, price: p1, date: day(t1) },
    units,
    valueNow,
    invested: invest,
    pnl: valueNow - invest,
    pnlPct: valueNow / invest - 1,
    peak: { ...peak, date: day(peak.ts) },
    trough: { ...trough, date: day(trough.ts) },
    maxDrawdownPct: trough.value / peak.value - 1,
    series,
    points: clean.length,
  };
}

function sparkline(series, w = 720, h = 160) {
  const vals = series.map((s) => s.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const pts = series
    .map((s, i) => `${((i / (series.length - 1)) * w).toFixed(1)},${(h - ((s.value - min) / span) * h).toFixed(1)}`)
    .join(" ");
  const zeroY = h - ((250 - min) / span) * h; // not used, kept simple
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="spark"><polyline points="${pts}" fill="none" stroke="#2563eb" stroke-width="2"/></svg>`;
}

async function main() {
  const { prices, source } = await loadSeries();
  const r = analyse(prices, amount);

  const report = {
    generatedAt: new Date().toISOString(),
    token: tokenId,
    source,
    ...r,
    headline:
      `Put ${money(amount)} into $${tokenId.toUpperCase()} on ${r.start.date} and you would have ` +
      `${money(r.valueNow)} today (${pct(r.pnlPct)}). At the peak on ${r.peak.date} it was ${money(r.peak.value)}; ` +
      `at the worst point on ${r.trough.date} it was ${money(r.trough.value)}.`,
  };

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log("\n" + report.headline + "\n");
  console.log(`  invested      ${money(r.invested)}`);
  console.log(`  worth now     ${money(r.valueNow)}   (${pct(r.pnlPct)})`);
  console.log(`  peak          ${money(r.peak.value)}  on ${r.peak.date}`);
  console.log(`  trough        ${money(r.trough.value)}  on ${r.trough.date}`);
  console.log(`  max drawdown  ${pct(r.maxDrawdownPct)}`);
  console.log(`  history       ${r.points} points, ${r.start.date} to ${r.end.date}`);

  fs.mkdirSync("out", { recursive: true });
  fs.writeFileSync("out/time-machine.json", JSON.stringify(report, null, 2));
  fs.writeFileSync("out/time-machine.html", renderHtml(report));
  fs.writeFileSync("out/time-machine.md", renderMd(report));
  console.log("\nwritten: out/time-machine.html  out/time-machine.md  out/time-machine.json");
}

function renderMd(r) {
  return [
    `# ${money(r.invested)} of $${r.token.toUpperCase()} - ${r.start.date} to ${r.end.date}`,
    "",
    r.headline,
    "",
    "| | value | date |",
    "|---|---|---|",
    `| invested | ${money(r.invested)} | ${r.start.date} |`,
    `| now | ${money(r.valueNow)} | ${r.end.date} |`,
    `| peak | ${money(r.peak.value)} | ${r.peak.date} |`,
    `| trough | ${money(r.trough.value)} | ${r.trough.date} |`,
    "",
    `Max drawdown along the way: **${pct(r.maxDrawdownPct)}**`,
  ].join("\n");
}

function renderHtml(r) {
  const up = r.pnlPct >= 0;
  const tone = up ? "#0f7b3f" : "#a01b1b";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${esc(r.token.toUpperCase())} time machine</title>
<style>
 *{box-sizing:border-box}
 body{margin:0;background:#fbfcfd;color:#101418;font:15px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial}
 .wrap{max-width:860px;margin:0 auto;padding:48px 24px 80px}
 .tag{display:inline-block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#5b6570}
 h1{font-size:30px;letter-spacing:-.02em;margin:6px 0 10px}
 .head{background:#fff;border:1px solid #e3e7ec;border-left:3px solid ${tone};border-radius:8px;padding:16px 18px;margin:18px 0 26px}
 .hero{font-size:44px;font-weight:700;letter-spacing:-.03em;color:${tone};margin:6px 0}
 .hero small{font-size:16px;font-weight:500;color:#5b6570;margin-left:10px}
 .spark{width:100%;height:170px;display:block;background:#fff;border:1px solid #e3e7ec;border-radius:10px;padding:14px}
 .grid{display:flex;gap:14px;flex-wrap:wrap;margin:24px 0}
 .k{flex:1 1 160px;background:#fff;border:1px solid #e3e7ec;border-radius:10px;padding:14px 16px}
 .k b{display:block;font-size:22px;letter-spacing:-.02em}
 .k span{color:#5b6570;font-size:11px;text-transform:uppercase;letter-spacing:.07em}
 footer{margin-top:32px;color:#5b6570;font-size:12px}
</style></head><body><div class="wrap">
 <div class="tag">token time machine</div>
 <h1>${money(r.invested)} of ${esc(r.token.toUpperCase())}</h1>
 <div class="head">${esc(r.headline)}</div>
 <div class="hero">${money(r.valueNow)}<small>${pct(r.pnlPct)} since ${esc(r.start.date)}</small></div>
 ${sparkline(r.series)}
 <div class="grid">
  <div class="k"><b>${money(r.peak.value)}</b><span>peak · ${esc(r.peak.date)}</span></div>
  <div class="k"><b>${money(r.trough.value)}</b><span>trough · ${esc(r.trough.date)}</span></div>
  <div class="k"><b>${pct(r.maxDrawdownPct)}</b><span>max drawdown</span></div>
  <div class="k"><b>${r.points}</b><span>price points</span></div>
 </div>
 <footer>Price history from Coingecko market_chart. Values are what the price series says, not what a round trip through a DEX would have cost you. Not financial advice.</footer>
</div></body></html>`;
}

main().catch((e) => {
  console.error("failed:", e.message);
  process.exit(1);
});
