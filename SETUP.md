# 🤖 NFT Wallet Tracker Bot — Setup Guide

## Step 1 — Install Node.js
Download and install Node.js from https://nodejs.org (LTS version)

---

## Step 2 — Install dependencies
Open a terminal in this folder and run:
```
npm install
```

---

## Step 3 — Create a Discord Bot

1. Go to https://discord.com/developers/applications
2. Click **New Application** → give it a name
3. Go to **Bot** tab → click **Add Bot**
4. Under **Token** → click **Reset Token** → copy it
5. Under **Privileged Gateway Intents** — no special intents needed
6. Go to **OAuth2 → URL Generator**
   - Scopes: `bot`, `applications.commands`
   - Bot Permissions: `Send Messages`, `Embed Links`, `View Channels`
7. Copy the generated URL → open it → invite bot to your server

---

## Step 4 — Get API Keys (optional but recommended)

### Reservoir (ETH/Base/Polygon)
1. Go to https://dashboard.reservoir.tools
2. Sign up free → create a project → copy API key

### Helius (Solana)
1. Go to https://dev.helius.xyz
2. Sign up free → copy API key

---

## Step 5 — Configure .env

Copy the example file:
```
copy .env.example .env
```
Then open `.env` and fill in:
- `DISCORD_TOKEN` — your bot token from Step 3
- `CLIENT_ID` — your Application ID (top of the app page)
- `RESERVOIR_API_KEY` — from Step 4 (or leave as "demo")
- `HELIUS_API_KEY` — from Step 4 (leave blank to skip Solana)

---

## Step 6 — Run the bot
```
npm start
```

---

## Bot Commands

| Command | Description |
|---|---|
| `/addwallet <address> <nickname>` | Start tracking a wallet |
| `/removewallet <address>` | Stop tracking a wallet |
| `/listwallet` | List all tracked wallets |
| `/setalertchannel <address>` | Move alerts for a wallet to current channel |

---

## Alert Format
When a tracked wallet buys or sells an NFT, the bot sends an embed like this:

```
🔴 SOLD 1x CoolCollection
👤 Trader:     MyWallet
🎨 Collection: CoolCollection
💰 Price:      0.5 ETH ($1200)
📦 Amount:     1 NFT
🏪 Source:     Seaport
🔷 Chain:      Ethereum
🔗 Links:      [TX] | [OpenSea]
```
