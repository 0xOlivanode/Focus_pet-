# FocusPet

FocusPet turns deep work into a on-chain progression system. Complete focus sessions, earn XP, and watch your pet evolve — from egg to elder — based purely on your real-world consistency. Built on Celo and integrated with the GoodDollar UBI economy.

Live at [focus-pet.xyz](https://focus-pet.xyz) — app at [app.focus-pet.xyz](https://app.focus-pet.xyz)

---

## How it works

### Focus sessions

Set a timer — 10, 25, 45 minutes, or a custom duration up to 2 hours — and stay focused. When the session ends, your pet receives XP and health is restored. Sessions are recorded on-chain via the FocusPet smart contract on Celo.

### Pet evolution

Pets have ten levels, set by the XP they earned this season (about one XP for every second of focus):

| Level | Name    | From XP   |
| ----- | ------- | --------- |
| 1     | Ember   | 0         |
| 2     | Glitch  | 10,800    |
| 3     | Byte    | 54,000    |
| 4     | Spark   | 144,000   |
| 5     | Volt    | 324,000   |
| 6     | Rogue   | 648,000   |
| 7     | Titan   | 1,152,000 |
| 8     | Nova    | 1,980,000 |
| 9     | Zenith  | 3,240,000 |
| 10    | Eternal | 5,400,000 |

### Health and decay

Pets lose 10 health every 24 hours. Neglect long enough and the pet goes dormant and stops earning XP. Feed it with G$ from the shop, or use a shield to protect your streak.

### Streaks and bonuses

A daily streak is maintained by completing at least one session per day. Streak length adds a percentage bonus to XP earned. A streak shield (purchasable in the shop) absorbs one missed day without resetting the counter.

---

## Supercharge

Supercharging streams GoodDollar (G$) directly to the official GoodDollar UBI Pool on Celo in real time using Superfluid. In return, the pet receives an XP boost, health decay is paused, and the stream contributes to the global UBI economy.

Three tiers are available:

| Tier         | Rate       | XP Multiplier |
| ------------ | ---------- | ------------- |
| Gentle flow  | 10 G$/mo   | 1.2x          |
| Power surge  | 50 G$/mo   | 1.4x          |
| Max overdrive| 100 G$/mo  | 1.7x          |

Streams can be stopped at any time.

---

## Shop

Headwear, eyewear, spirits, auras, worlds and power-ups. Some are sold, some unlock at a level, and some can only be earned with streaks or focus time. Prices are in G$ in Valora and on the web, and in USDT in MiniPay.

Items live in `dapp/src/config/items.ts` (how they look) and `contracts/scripts/items.json` (what they cost). A test checks that the two agree.

---

## Leaderboard

The best 100 players of the week and of the season. The week starts on Monday at midnight UTC.

---

## Signing in

| Where           | How                     | Pays in | Network fees                      |
| --------------- | ----------------------- | ------- | --------------------------------- |
| Web             | Email or Google (Magic) | G$      | Paid by FocusPet                  |
| Inside Valora   | Valora wallet           | G$      | Paid by the player                |
| Inside MiniPay  | MiniPay wallet          | USDT    | Paid by the player                |

---

## Tech stack

| Layer          | Technology                                      |
| -------------- | ----------------------------------------------- |
| Frontend       | Next.js 16 (App Router), React 19, Tailwind v4  |
| Auth           | Magic, Valora (WalletConnect), MiniPay         |
| Blockchain     | Celo                                            |
| Contract       | Solidity — UUPS upgradeable (OpenZeppelin)      |
| Chain reads    | wagmi + viem                                    |
| Streaming      | Superfluid CFA Forwarder                        |
| GoodDollar     | Citizen SDK, Identity SDK, Engagement SDK       |
| Backend        | Supabase (leaderboard, session sync)            |
| Notifications  | Upstash QStash + Web Push API                   |
| Animations     | Framer Motion                                   |

---

## Smart contract

The `FocusPet` contract is deployed on Celo and handles:

- Recording focus sessions and computing XP with all active multipliers
- Health decay calculation based on time since last interaction
- Streak tracking and shield consumption
- G$ payments for shop items, with 10% routed to the UBI pool
- Superfluid flow rate reads via `ICFAv1Forwarder` to apply the correct Supercharge multiplier
- Cosmetic inventory and equipped state

The contract is UUPS upgradeable and owned by the deployer address.

---

## Running locally

```bash
cd dapp
cp .env.example .env.local   # fill in your keys
npm install
npm run dev
```

Tests: `npm test` in `dapp/`, `contracts/` and `subgraph/foccc-analytics/`. Launch steps are in [LAUNCH.md](LAUNCH.md).

---

## Project structure

```
foccc/
  contracts/        Solidity source, artifacts, and deployment scripts
  dapp/
    src/
      app/          Next.js App Router pages and API routes
      components/   UI components
      hooks/        Wagmi and app-specific React hooks
      lib/          Game rules, wallets, formatting
      providers/    Session, game and timer state
      server/       Code that only runs on the server
    public/         Static assets — pet sprites, shop images, icons
```
