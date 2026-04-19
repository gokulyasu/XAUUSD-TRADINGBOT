import { EventEmitter } from 'events';
import { setupsStorage, configStorage } from '../storage/index.js';
import { prettyStrategyLog } from '../utils/logger.js';

const fibLevels = [0.618, 0.5, 0.382, 0.236];
const lotSizes = [0.01, 0.02, 0.04, 0.08];

function createSetupId() {
  const prefix = 'XAU';
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
}

function directionOf(candle) {
  if (candle.close > candle.open) return 'buy';
  if (candle.close < candle.open) return 'sell';
  return 'neutral';
}

export class XauFibBasketStrategy extends EventEmitter {
  constructor() {
    super();
    this.setup = null;
    this.activeSetupId = null;
    this.restoreState();
    this.maxActiveBasket = 1;
  }

  restoreState() {
    const data = setupsStorage.read();
    if (data.setups.length > 0) {
      const active = data.setups.find((s) => ['waiting', 'active'].includes(s.status));
      if (active) {
        this.setup = active;
        this.activeSetupId = active.setupId;
        prettyStrategyLog('Restored active setup', { setupId: active.setupId, status: active.status });
      }
    }
  }

  persistState() {
    const data = setupsStorage.read();
    const existingIndex = data.setups.findIndex((s) => s.setupId === this.setup.setupId);
    if (existingIndex >= 0) {
      data.setups[existingIndex] = this.setup;
    } else {
      data.setups.push(this.setup);
    }
    setupsStorage.write(data).catch((err) => console.error('setup persist failed', err));
  }

  isActiveBasket() {
    return Boolean(this.setup && ['waiting', 'active'].includes(this.setup.status));
  }

  evaluate(candle) {
    if (!candle || directionOf(candle) === 'neutral') return;
    if (this.isActiveBasket()) {
      this.processActiveSetup(candle);
      return;
    }
    this.detectSetup(candle);
  }

  detectSetup(candle) {
    const data = setupsStorage.read();
    const lastCandles = data.lastCandles || [];
    const currentDirection = directionOf(candle);
    if (currentDirection === 'neutral') {
      lastCandles.push(candle);
      if (lastCandles.length > 20) lastCandles.shift();
      data.lastCandles = lastCandles;
      setupsStorage.write(data).catch(() => {});
      return;
    }

    const previousCandle = lastCandles[lastCandles.length - 1];
    const previousDirection = previousCandle ? directionOf(previousCandle) : null;
    if (!previousDirection || previousDirection === currentDirection) {
      lastCandles.push(candle);
      if (lastCandles.length > 20) lastCandles.shift();
      data.lastCandles = lastCandles;
      setupsStorage.write(data).catch(() => {});
      return;
    }

    const runDirection = previousDirection;
    const runCandles = [];
    for (let i = lastCandles.length - 1; i >= 0; i -= 1) {
      const dir = directionOf(lastCandles[i]);
      if (dir === runDirection) {
        runCandles.unshift(lastCandles[i]);
      } else {
        break;
      }
    }

    if (runCandles.length >= 3) {
      const setup = this.createSetup(runDirection, runCandles);
      this.setup = setup;
      this.activeSetupId = setup.setupId;
      this.persistState();
      this.emit('setupDetected', setup);
      prettyStrategyLog('Setup detected and frozen on opposite candle close', { setupId: setup.setupId, direction: runDirection });
    }

    lastCandles.push(candle);
    if (lastCandles.length > 20) lastCandles.shift();
    data.lastCandles = lastCandles;
    setupsStorage.write(data).catch(() => {});
  }

  createSetup(direction, runCandles) {
    const lows = runCandles.map((c) => c.low);
    const highs = runCandles.map((c) => c.high);
    const anchorLow = Math.min(...lows);
    const anchorHigh = Math.max(...highs);
    const setup = {
      setupId: createSetupId(),
      createdAt: new Date().toISOString(),
      direction,
      status: 'waiting',
      anchorLow,
      anchorHigh,
      activeLevelIndex: 0,
      filledLevels: [],
      pendingOrders: [],
      basketPnl: 0,
      expiryCounter: 0,
      entryPrices: [],
      stopLoss: direction === 'buy' ? anchorLow : anchorHigh,
      takeProfit: direction === 'buy' ? anchorHigh : anchorLow,
      runCandles: runCandles.map((c) => ({ ...c })),
      lastCandleTime: runCandles[runCandles.length - 1]?.time || null
    };
    return setup;
  }

  processActiveSetup(candle) {
    if (!this.setup || this.setup.status === 'closed' || this.setup.status === 'expired') return;
    this.setup.expiryCounter += 1;
    if (this.setup.expiryCounter > 6 && this.setup.activeLevelIndex === 0) {
      this.expireSetup('setup expired because first entry did not fill within 6 candles');
      return;
    }

    if (this.setup.status === 'waiting') {
      this.tryPlaceNextEntry(candle);
      return;
    }
    if (this.setup.status === 'active') {
      this.evaluateBasket(candle);
    }
  }

  tryPlaceNextEntry(candle) {
    if (this.setup.pendingOrders.length > 0) {
      prettyStrategyLog('Pending order already exists; waiting', { setupId: this.setup.setupId });
      return;
    }

    const spreadOk = this.checkSpread(candle);
    if (!spreadOk) {
      prettyStrategyLog('Spread too wide, blocking entry', { setupId: this.setup.setupId });
      return;
    }

    if (this.setup.activeLevelIndex >= fibLevels.length) {
      this.expireSetup('all levels used and no fills');
      return;
    }

    const fib = fibLevels[this.setup.activeLevelIndex];
    const entryPrice = this.calculateEntryPrice(fib);
    const order = {
      orderId: `${this.setup.setupId}-${this.setup.activeLevelIndex}`,
      level: this.setup.activeLevelIndex,
      fib,
      quantity: lotSizes[this.setup.activeLevelIndex],
      price: entryPrice,
      status: 'pending'
    };
    this.setup.pendingOrders.push(order);
    this.setup.status = 'waiting';
    this.persistState();
    this.emit('placeOrder', { setup: this.setup, order });
    prettyStrategyLog('Placed pending entry order', { setupId: this.setup.setupId, order });
  }

  calculateEntryPrice(fib) {
    if (this.setup.direction === 'buy') {
      return Number((this.setup.anchorLow + (this.setup.anchorHigh - this.setup.anchorLow) * fib).toFixed(2));
    }
    return Number((this.setup.anchorHigh - (this.setup.anchorHigh - this.setup.anchorLow) * fib).toFixed(2));
  }

  checkSpread(candle) {
    const config = configStorage.read();
    const spreadLimit = config.spreadLimitPips || 10;
    const spread = Math.abs(candle.high - candle.low) * 100; // approximate pip size
    return spread <= spreadLimit;
  }

  confirmFill(order, fillPrice) {
    if (!this.setup || !this.setup.pendingOrders.length) return;
    const pending = this.setup.pendingOrders.find((o) => o.orderId === order.orderId);
    if (!pending) return;
    pending.status = 'filled';
    pending.fillPrice = fillPrice;
    pending.filledAt = new Date().toISOString();
    this.setup.filledLevels.push(pending);
    this.setup.entryPrices.push(fillPrice);
    this.setup.pendingOrders = this.setup.pendingOrders.filter((o) => o.orderId !== order.orderId);
    this.setup.activeLevelIndex += 1;
    this.setup.status = 'active';
    this.persistState();
    this.emit('basketUpdated', this.setup);
    prettyStrategyLog('Order filled; moving basket active', { setupId: this.setup.setupId, level: pending.level });
  }

  evaluateBasket(candle) {
    if (!this.setup || this.setup.filledLevels.length === 0) return;
    const closePrice = candle.close;
    const stop = this.setup.stopLoss;
    const target = this.setup.takeProfit;
    const basketProfit = this.calculateBasketPnl(closePrice);
    this.setup.basketPnl = basketProfit;
    this.persistState();
    if (this.setup.direction === 'buy') {
      if (closePrice <= stop || closePrice >= target || basketProfit >= 10) {
        this.closeSetup(candle, closePrice, closePrice <= stop ? 'stop' : 'target');
      }
      return;
    }
    if (this.setup.direction === 'sell') {
      if (closePrice >= stop || closePrice <= target || basketProfit >= 10) {
        this.closeSetup(candle, closePrice, closePrice >= stop ? 'stop' : 'target');
      }
    }
  }

  calculateBasketPnl(price) {
    return this.setup.filledLevels.reduce((sum, order) => {
      const directionSign = this.setup.direction === 'buy' ? 1 : -1;
      const pnl = (price - order.fillPrice) * directionSign * order.quantity * 10; // approximate contract multiplier
      return sum + pnl;
    }, 0);
  }

  closeSetup(candle, closePrice, reason) {
    this.setup.status = 'closed';
    this.setup.closedAt = new Date().toISOString();
    this.setup.closeReason = reason;
    this.setup.finalPrice = closePrice;
    this.setup.basketPnl = this.calculateBasketPnl(closePrice);
    const pending = [...this.setup.pendingOrders];
    this.setup.pendingOrders = [];
    this.persistState();
    this.emit('closeBasket', { setup: this.setup, pending, candle });
    prettyStrategyLog('Basket closed', { setupId: this.setup.setupId, reason, pnl: this.setup.basketPnl });
  }

  expireSetup(reason) {
    this.setup.status = 'expired';
    this.setup.closedAt = new Date().toISOString();
    this.setup.closeReason = reason;
    this.persistState();
    this.emit('expireSetup', this.setup);
    prettyStrategyLog('Setup expired', { setupId: this.setup.setupId, reason });
  }
}
