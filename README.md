# Brawl Bets

An original browser game by Bradley Errock: two random cartoon fighters, both controlled by the computer, slug it out in a 2D side-on arena while you bet **pretend coins** on the winner.

- Best of 3 rounds, 30-second timer; on time-out the lower HP% loses the round.
- Every fight is simulated tick by tick from a fresh random seed. Nothing is decided in advance.
- Odds come from a 400-fight Monte Carlo of the same simulation, with a 5% house edge.
- Coins save in your browser (localStorage). Go broke and you're topped back up to 100.
- Pretend coins only. No real money, ads or accounts.

Run locally: `node server.js` then open http://localhost:3000. Tests: `node tests/calibration.js`.

v0.2

## v0.3
- **Champion Mode**: build a fighter (12 styles, 3 fight brains, look builder, 10 stat points) and survive an endless best-of-3 gauntlet. Each win pays 10 + 5 × streak coins, gives +3 stat points and a pick of 3 perks (18 perks). Every 3 wins you learn 1 of 3 moves from other styles. A boss turns up every 10th fight. One loss ends the run and it goes into the Hall of Champions. Win chances are an honest 300-fight Monte Carlo using your real stats, perks and moves.
- Rebalance: fixed a melee-AI bug (fighters with a projectile jab never walked in), and retuned Mortis, Pyra, Vex, Hiro, Guru, Borya, Rook and Wren. Normal-roster win rates are now 46–57% (were 38–64%).
- Bigger shop thumbnails.

## v0.4
- Big **Retire Champion** button (between-fights screen, main screen, Hall), with a clear confirm dialog. Retiring gives slightly more Legacy than losing.
- **Path choices** after every win: Easy (×0.6 coins), Normal, Tough (×1.6, next perk offer Rare+), Mystery (hidden foe + twist), plus Events (Merchant, Dojo, Shrine, Gamble Chest, Healer's Rest, Sparring Partner, Oracle). Boss every 10th fight is forced.
- **Legacy** meta progression: points from every finished run (retroactive for old Hall runs), spent on permanent unlocks.
- **Perk rarity** (Common/Rare/Legendary, 70/25/5) with 6 new Legendaries and 2 Legacy perks.
