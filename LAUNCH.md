# Launching the new app

Do these in order. Each step works with the app that is live at that moment.

1. **Database.** Run `dapp/supabase/gas-server.sql`, `dapp/supabase/focus-tags.sql` and `dapp/supabase/wallet-kinds.sql` in Supabase.
2. **Contract.** In `contracts/`, rehearse against a fork first (see the top of each script), then:
   - `CONFIRM=upgrade npx hardhat run scripts/upgrade.js --network celo`, and note the forwarder address it prints
   - `CONFIRM=items npx hardhat run scripts/add-items.js --network celo`
3. **Indexer.** In `subgraph/foccc-analytics/`: `npm run codegen && npm run build && npm run deploy`. Wait until Goldsky shows it fully synced, then `npm run promote`. The new app can't read the old version.
4. **App.** Set everything in `dapp/.env.example` in Vercel, then deploy. In Magic's dashboard, allow the app's domains and `<app url>/auth/callback`.
5. **Try it on phones.** Sign in, hatch, focus for 30 seconds and buy something, once each in MiniPay, in Valora and on the web.

## No reset

Everyone keeps their progress, so **don't call `startSeason()`** (decided 24 December 2026). It would send every pet back to level 1 at its player's next action, and it can't be undone. Before ever using it, tell players in the app first, as the terms promise, and write a message for them: the app has none.

## If something goes wrong

- `GAS_PAUSED=true` stops paying players' fees at once.
- The owner can pause G$ or USDT sales in the contract. Earned items can still be claimed.
