# Roadmap

What to build next for the Aion 2 crafting calculator, in order. Each item says what the
player gets, why it is worth doing, what it depends on, and a rough size. Sizes: **S** is an
afternoon, **M** is one or two days, **L** is a week. Dates are absent on purpose; the order
is the commitment.

The calculator's edge over every other Aion 2 crafting tool (aion2hub, Guild Order, metabot)
is live prices with an expected-cost model that counts failures and combos. The roadmap
either closes a gap those tools have already filled, or widens that edge.

## Done

- The Ledger UI in Aion's own art direction, the game's grade colours and names.
- Public copy on Vercel with the two proxy rewrites.
- Owned materials: a Have column per world, the plan spends stock first, Copy list as text.
- Share links: the address bar holds the plan's world, item, quantity, mastery and options, and Copy link copies it.
- Depth-aware prices: a bulk buy follows the exchange's listing ladder for the units the player does not hold, and the row says how many listings it spans.
- Per-component source choice: buy, craft or morph per part under steps, held per world, with what the choice costs over the cheapest way on the row.
- Where to get it: each item in the buy table and under steps links to its AION2 Hub page, which lists where it is gathered, dropped, crafted or sold.
- Multi-craft list: several items on one per-world list, planned in one pass with stock spent once and bulk prices for the total, as one buy table, one Copy list text and a link that carries the list.
- Price history: a seven-day line of the lowest listing under the buy figure with the week's low and high, so a margin reads as a trend or a one-hour blip, and behind it the full chart over 7 or 30 days with the low-high band and a readout per bucket.
- Cost at risk: under the craft figure, the cost nine runs in ten come in under, from a seeded Monte Carlo over the plan tree that rolls every step's attempts and spends stock in tree order, and under rates the attempts nine runs in ten finish within.
- Watchlist: a Watch button next to Add to list pins an item, and a Watching table above Best margins on the calculator home shows the pinned items' margins on every price refresh, held per world like the stock.
- Profession leveling planner: the `leveling` view prices the cheapest route between two mastery levels per profession on the player's world, picking the recipe with the lowest Kina per EXP at each level, with the quest gate at 50 called out. EXP per craft is not published anywhere, so the planner ships the values measured on the Korean client and takes the player's own, per recipe, in a table under the route.
- Sales volume: the exchange's 28-day units sold as Sold / day and Kina / day in the scanner, a volume filter, and a Best sellers table on the calculator home, so a big margin on something nobody buys no longer ranks first.
- Sell tab: break-even and trial list prices, how many a budget makes, Kina per hour from the player's own craft time, and the most each material may cost before the craft stops paying.
- Leveling comparison: every recipe of a profession with its crafts, Kina and Kina per EXP to the end level, sortable, as RuneScape's skill calculators list their methods.

## Next

### 9. UI cleanup pass (S)

The scanner rail below 900 px, the density of the Details tabs on phones, and the empty
states. Screenshots first, then a marked-up list, then the fixes in one PR.

### 10. Installable, works offline (S)

A manifest and a service worker that serves the shell and the last prices, so the phone
copy opens at a crafting station without signal. The app already keeps the last quotes in
localStorage.

### 11. Data refresh on a schedule (M)

A GitHub Action that reruns `fetch-recipes.mjs` and `fetch-rates.mjs` weekly and opens a
PR when the generated files change, so a game patch does not depend on someone remembering.
Needs the scripts to run clean in CI, including the `.cache/` warm-up.

### 12. Korea and Taiwan recipes (L)

aion2hub lists 1,080 KR/TW recipes against 604 Global ones. The catalog builder is
per-race already; a per-region catalog would let players preview what Global gets next.
Only worth it once there is demand, and only if a price source exists for those regions.

## Not planned

- Accounts or a server. Everything stays in the browser, as the README promises.
- Cross-world arbitrage. Items do not move between worlds.
- Automatic in-game inventory. There is no API, and reading the client is out of scope.
