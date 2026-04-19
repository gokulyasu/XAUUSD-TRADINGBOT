import { configStorage, tradesStorage } from '../storage/index.js';
import { recordLog } from '../utils/logger.js';

export class RiskManager {
  constructor() {
    this.config = configStorage.read();
  }

  refreshConfig() {
    this.config = configStorage.read();
  }

  canOpenNewBasket() {
    this.refreshConfig();
    const trades = tradesStorage.read().trades || [];
    const today = new Date().toISOString().slice(0, 10);
    const todaysBaskets = trades.filter((t) => t.createdAt?.startsWith(today));
    const dailyLoss = todaysBaskets.reduce((sum, trade) => sum + Math.min(trade.basketPnl || 0, 0), 0);
    if (todaysBaskets.length >= (this.config.maxBasketsPerDay || 3)) {
      recordLog('warn', 'Daily basket limit reached');
      return false;
    }
    if (Math.abs(dailyLoss) >= (this.config.dailyLossCapUsd || 0)) {
      recordLog('warn', 'Daily loss cap reached', { dailyLoss });
      return false;
    }
    return true;
  }

  allowedRiskForTrade() {
    this.refreshConfig();
    return this.config.riskPerTradeUsd || 0;
  }
}
