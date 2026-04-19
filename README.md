# Termux XAUUSD Fibonacci Basket Trading Bot

A local, Termux-ready automated trading system for XAUUSD using JSON storage, Express backend, and a React PWA dashboard.

## Project Structure

- `src/` - backend modules
- `src/data` - market data service and candle aggregation
- `src/strategy` - XAUUSD Fibonacci basket strategy logic
- `src/execution` - order execution engine
- `src/risk` - risk manager and daily limits
- `src/telegram` - Telegram notification integration
- `src/storage` - JSON persistence layer
- `dashboard/` - React dashboard PWA
- `config.json` - sample configuration
- `trades.json`, `setups.json`, `logs.json` - persisted state files

## Installation

1. Install Termux and update packages:

```bash
pkg update && pkg upgrade
pkg install nodejs git wget curl nano tmux
```

2. Clone the repository into Termux storage or a local folder.
3. Install backend dependencies:

```bash
cd /path/to/project
npm install
```

4. Install dashboard dependencies:

```bash
cd dashboard
npm install
```

## Running the bot

### Development

```bash
cd /path/to/project
npm run start
```

### Dashboard

In another Termux pane:

```bash
cd /path/to/project/dashboard
npm run dev
```

Then open `http://localhost:5173` in a browser.

## Production-style Termux setup

Use `tmux` to keep processes running:

```bash
tmux new -s xau-bot
cd /path/to/project
npm run start
```

Detach with `Ctrl+B` then `D`.

For the dashboard:

```bash
tmux new -s xau-dashboard
cd /path/to/project/dashboard
npm run dev
```

### Auto-restart handling

Use a simple loop in Termux or a shell script:

```bash
while true; do
  node /path/to/project/src/server.js
  sleep 5
done
```

### Wakelock support

Install Termux wakelock plugin:

```bash
pkg install termux-api
termux-wake-lock
```

Then release with:

```bash
termux-wake-unlock
```

## Configuration

Edit `config.json` before starting:

- `executionMode`: `simulation`, `paper`, or `live`
- `spreadLimitPips`: maximum spread allowed for entry
- `maxBasketsPerDay`: basket limit per day
- `dailyLossCapUsd`: daily loss cap
- `riskPerTradeUsd`: configured risk per trade
- `telegram.botToken`: Telegram bot token
- `telegram.chatId`: chat ID for notifications

## Notes

- The system uses only closed 15-minute candles for setup detection.
- The strategy maintains state across restarts in `setups.json` and `trades.json`.
- Order execution uses a safe simulation fallback for live mode.
- Telegram updates and daily reports are available via `/api/report`.

## Safety and fault tolerance

- Per-candle execution lock prevents duplicate triggers.
- JSON storage is written safely on every state update.
- Restart resumes any active setup from `setups.json`.
- Duplicate order IDs are blocked by the execution engine.
