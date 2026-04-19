import express from 'express';
import cors from 'cors';
import { MarketDataService } from './data/marketData.js';
import { XauFibBasketStrategy } from './strategy/xauFibBasket.js';
import { RiskManager } from './risk/riskManager.js';
import { ExecutionEngine } from './execution/executionEngine.js';
import { TelegramBot } from './telegram/telegramBot.js';
import { configStorage, tradesStorage, setupsStorage, logsStorage, accountsStorage } from './storage/index.js';
import { recordLog } from './utils/logger.js';
import { ReportGenerator } from './reports/reportGenerator.js';

const app = express();
app.use(cors());
app.use(express.json());

const marketData = new MarketDataService();
const strategy = new XauFibBasketStrategy();
const risk = new RiskManager();
const execution = new ExecutionEngine();
const telegram = new TelegramBot();
let botRunning = false;
let reportScheduler = null;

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
  
  startReportScheduler();
  
  res.json({ status: 'started' });
});

app.post('/api/stop', async (req, res) => {
  if (!botRunning) return res.json({ status: 'already stopped' });
  botRunning = false;
  marketData.stop();
  
  if (reportScheduler) {
    clearInterval(reportScheduler);
    reportScheduler = null;
  }
  
  await telegram.sendMessage('Trading bot stopped');
  res.json({ status: 'stopped' });
});

function startReportScheduler() {
  if (reportScheduler) clearInterval(reportScheduler);
  
  const config = configStorage.read();
  const reportHour = config.reportHour || 16;
  
  reportScheduler = setInterval(async () => {
    const now = new Date();
    if (now.getUTCHours() === reportHour && now.getUTCMinutes() === 0) {
      try {
        const accountId = config.tradingMode || 'paper';
        const html = ReportGenerator.generateHTMLReport(accountId);
        if (html) {
          await telegram.sendHtmlReport(html, accountId);
        }
      } catch (err) {
        recordLog('error', 'Failed sending scheduled report', { err: err.message });
      }
    }
  }, 60000);
}

app.post('/api/report', async (req, res) => {
  const config = configStorage.read();
  const accountId = config.tradingMode || 'paper';
  const html = ReportGenerator.generateHTMLReport(accountId);
  
  if (html) {
    await telegram.sendHtmlReport(html, accountId);
    res.json({ success: true, accountId });
  } else {
    res.json({ success: false, error: 'Failed generating report' });
  }
});

app.get('/api/accounts', (req, res) => {
  const accountsData = accountsStorage.read();
  res.json(accountsData);
});

app.get('/api/accounts/:accountId', (req, res) => {
  const account = accountsStorage.getAccount(req.params.accountId);
  if (account) {
    res.json(account);
  } else {
    res.status(404).json({ error: 'Account not found' });
  }
});

app.post('/api/accounts/paper/reset', async (req, res) => {
  try {
    const account = await accountsStorage.resetPaperAccount();
    await telegram.sendMessage('📊 Paper trading account reset to $200');
    recordLog('info', 'Paper account reset', { newBalance: account.balance });
    res.json({ success: true, account });
  } catch (err) {
    recordLog('error', 'Failed resetting paper account', { err: err.message });
    res.status(500).json({ error: 'Failed resetting account' });
  }
});

app.get('/api/config/mode', (req, res) => {
  const config = configStorage.read();
  res.json({ tradingMode: config.tradingMode || 'paper' });
});

app.post('/api/config/mode', async (req, res) => {
  const { mode } = req.body;
  if (!['paper', 'live'].includes(mode)) {
    return res.status(400).json({ error: 'Invalid mode. Use paper or live' });
  }
  
  configStorage.merge({ tradingMode: mode });
  execution.refreshConfig();
  
  const modeLabel = mode === 'paper' ? '📊 Paper Trading' : '💰 Live Trading';
  await telegram.sendMessage(`Trading mode switched to ${modeLabel}`);
  recordLog('info', 'Trading mode switched', { newMode: mode });
  
  res.json({ success: true, tradingMode: mode });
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
