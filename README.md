# Brawl Bets

An original browser game by Bradley Errock: two random cartoon fighters, both controlled by the computer, slug it out in a 2D side-on arena while you bet **pretend coins** on the winner.

- Best of 3 rounds, 30-second timer; on time-out the lower HP% loses the round.
- Every fight is simulated tick by tick from a fresh random seed. Nothing is decided in advance.
- Odds come from a 400-fight Monte Carlo of the same simulation, with a 5% house edge.
- Coins save in your browser (localStorage). Go broke and you're topped back up to 100.
- Pretend coins only. No real money, ads or accounts.

Run locally: `node server.js` then open http://localhost:3000. Tests: `node tests/calibration.js`.

v0.2
