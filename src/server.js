import express from 'express';
import cors from 'cors';
import { MarketDataService } from './data/marketData.js';
import { XauFibBasketStrategy } from './strategy/xauFibBasket.js';
import { RiskManager } from './risk/riskManager.js';
import { ExecutionEngine } from './execution/executionEngine.js';
import { TelegramBot } from './telegram/telegramBot.js';
import { configStorage, tradesStorage, setupsStorage, logsStorage } from './storage/index.js';
import { recordLog } from './utils/logger.js';

const app = express();
app.use(cors());
app.use(express.json());

const marketData = new MarketDataService();
const strategy = new XauFibBasketStrategy();
const risk = new RiskManager();
const execution = new ExecutionEngine();
const telegram = new TelegramBot();
let botRunning = false;

strategy.on('placeOrder', async ({ setup, order }) => {
  if (!risk.canOpenNewBasket()) {
    await telegram.sendMessage(`Risk manager blocked order for setup ${setup.setupId}`);
    recordLog('warn', 'Risk manager blocked order placement', { setupId: setup.setupId });
    return;
  }
  const fill = await execution.placeOrder(order);
  if (fill && fill.status === 'filled') {
    strategy.confirmFill(fill, fill.fillPrice);
    await telegram.sendMessage(`Order filled: ${fill.orderId} ${fill.quantity}@${fill.fillPrice}`);
  }
});

strategy.on('closeBasket', async ({ setup, pending }) => {
  await execution.closePositions(setup);
  if (pending.length) {
    for (const order of pending) {
      await execution.cancelOrder(order.orderId);
    }
  }
  await telegram.sendMessage(`Basket closed ${setup.setupId} reason=${setup.closeReason} pnl=${setup.basketPnl.toFixed(2)}`);
});

strategy.on('expireSetup', async (setup) => {
  if (setup.pendingOrders?.length) {
    for (const pending of setup.pendingOrders) {
      await execution.cancelOrder(pending.orderId);
    }
  }
  await telegram.sendMessage(`Setup expired ${setup.setupId}`);
});

marketData.on('candle', (candle) => {
  if (!botRunning) return;
  strategy.evaluate(candle);
});

app.get('/api/status', (req, res) => {
  const config = configStorage.read();
  const setups = setupsStorage.read().setups || [];
  const trades = tradesStorage.read().trades || [];
  const logs = logsStorage.read().logs.slice(-100);
  res.json({ running: botRunning, config, setupCount: setups.length, trades: trades.length, logs });
});

app.get('/api/setups', (req, res) => {
  res.json(setupsStorage.read());
});

app.get('/api/trades', (req, res) => {
  res.json(tradesStorage.read());
});

app.post('/api/config', (req, res) => {
  const patch = req.body;
  configStorage.merge(patch);
  res.json({ success: true, config: configStorage.read() });
});

app.post('/api/start', async (req, res) => {
  if (botRunning) return res.json({ status: 'already running' });
  botRunning = true;
  marketData.start();
  await telegram.sendMessage('Trading bot started');
  res.json({ status: 'started' });
});

app.post('/api/stop', async (req, res) => {
  if (!botRunning) return res.json({ status: 'already stopped' });
  botRunning = false;
  marketData.stop();
  await telegram.sendMessage('Trading bot stopped');
  res.json({ status: 'stopped' });
});

app.post('/api/report', async (req, res) => {
  const trades = tradesStorage.read().trades || [];
  const totalPnl = trades.reduce((sum, trade) => sum + (trade.basketPnl || 0), 0);
  const winRate = trades.filter((trade) => (trade.basketPnl || 0) > 0).length / Math.max(trades.length, 1);
  const report = `Daily report:\nTotal trades: ${trades.length}\nWin rate: ${(winRate * 100).toFixed(1)}%\nPnL: ${totalPnl.toFixed(2)}`;
  await telegram.sendMessage(report);
  res.json({ report });
});

app.post('/api/telegram/test', async (req, res) => {
  await telegram.sendMessage('Telegram integration test from trading bot');
  res.json({ success: true });
});

app.use(express.static('dashboard/dist'));

const PORT = process.env.PORT || 4010;
app.listen(PORT, () => {
  recordLog('info', `Server started on port ${PORT}`);
});
