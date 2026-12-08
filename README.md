# Token Time Machine

**What would that bag be worth now?** Pick a token, an amount and a date. Get the honest number:
units bought, value today, the peak you did not sell, and the drawdown you sat through.

```bash
node machine.mjs --token bonk --amount 1000 --days 90
node machine.mjs --fixture fixtures/bonk-90d.json --amount 1000   # offline demo
node machine.mjs --token jupiter-exchange-solana --amount 500 --json
```

Node 20+. No dependencies, no build step.

## Sample output (offline fixture, BONK 90 days)

```
Put $1.00K into $BONK on 2026-09-08 and you would have $620.26 today (-38.0%).
At the peak on 2026-09-23 it was $1.31K; at the worst point on 2026-12-05 it was $525.48.

  invested      $1.00K
  worth now     $620.26   (-38.0%)
  peak          $1.31K  on 2026-09-23
  trough        $525.48  on 2026-12-05
  max drawdown  -59.9%
  history       2161 points, 2026-09-08 to 2026-12-07
```

## Why it is more than a calculator

Most "what if" tools show you the end number and stop. That hides the part people actually live
through: this position was **up 31% at one point and down 47% at another**, and both of those
happened inside ninety days. The peak and the trough are the point.

The output is a single shareable sentence plus an HTML card with a sparkline, so the answer can be
posted without anyone having to run anything.

## Data

Coingecko `/coins/{id}/market_chart` — the full price series at the resolution the window allows
(hourly inside two days, daily beyond that). Every figure is computed from that series; nothing is
inferred or filled in. The JSON output keeps the series so the numbers can be re-derived.

## Honest limits

- It is a **price series**, not a tradable return. A real round trip pays slippage and fees — see the
  sister tool *Exit Simulator* for what exiting a given size actually costs.
- Start price is the first point in the series, not necessarily the exact date you meant.
- Tokens that did not exist for the whole window simply have a shorter series.

## Files

```
machine.mjs                  fetch + compute + render, single file
fixtures/bonk-90d.json       a frozen Coingecko market_chart response (offline demo)
out/time-machine.html        the shareable card
out/time-machine.md          same, as Markdown
out/time-machine.json        full report including the series
```
