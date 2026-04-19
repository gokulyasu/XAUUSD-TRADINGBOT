import { tradesStorage, configStorage, accountsStorage } from '../storage/index.js';
import { recordLog } from '../utils/logger.js';

const orderState = new Map();

export class ExecutionEngine {
  constructor() {
    this.config = configStorage.read();
    this.orders = tradesStorage.read().trades || [];
    this.tradingMode = this.config.tradingMode || 'paper';
    this.restoreState();
  }

  refreshConfig() {
    this.config = configStorage.read();
    this.tradingMode = this.config.tradingMode || 'paper';
  }

  restoreState() {
    for (const order of this.orders) {
      orderState.set(order.orderId, order);
    }
  }

  getMode() {
    this.refreshConfig();
    return this.config.executionMode || 'simulation';
  }

  async placeOrder(order) {
    if (orderState.has(order.orderId)) {
      recordLog('warn', 'Duplicate order blocked', { orderId: order.orderId });
      return orderState.get(order.orderId);
    }
    
    order.status = 'pending';
    order.timestamp = new Date().toISOString();
    order.accountId = this.tradingMode;
    orderState.set(order.orderId, order);
    this.orders.push(order);
    tradesStorage.write({ trades: this.orders }).catch((err) => recordLog('error', 'Failed saving order', { err: err.message }));

    if (this.getMode() === 'simulation' || this.getMode() === 'paper') {
      return this.simulateFill(order);
    }
    return this.sendLiveOrder(order);
  }

  async simulateFill(order) {
    order.status = 'filled';
    order.fillPrice = order.price;
    order.filledAt = new Date().toISOString();
    
    await tradesStorage.write({ trades: this.orders }).catch((err) => recordLog('error', 'Failed saving simulated fill', { err: err.message }));
    
    const accountId = this.tradingMode === 'paper' ? 'paper' : 'live';
    await this.updateAccountBalance(accountId, order);
    
    recordLog('info', 'Simulated order fill', { orderId: order.orderId, price: order.price, accountId });
    return order;
  }

  async updateAccountBalance(accountId, order) {
    try {
      const account = accountsStorage.getAccount(accountId);
      if (!account) return;

      const directionSign = order.direction === 'buy' ? 1 : -1;
      const orderPnl = (order.price - order.price) * directionSign * order.quantity * 10;
      
      const newBalance = account.balance - (order.quantity * order.price);
      await accountsStorage.updateBalance(accountId, Math.max(0, newBalance));
    } catch (err) {
      recordLog('error', 'Failed updating account balance', { err: err.message, accountId });
    }
  }

  async cancelOrder(orderId) {
    const order = orderState.get(orderId);
    if (!order || order.status === 'filled' || order.status === 'cancelled') return null;
    order.status = 'cancelled';
    order.cancelledAt = new Date().toISOString();
    tradesStorage.write({ trades: this.orders }).catch((err) => recordLog('error', 'Failed saving cancel', { err: err.message }));
    recordLog('info', 'Order cancelled', { orderId });
    return order;
  }

  async closePositions(setup) {
    const closingPrice = setup.finalPrice || setup.entryPrices.slice(-1)[0] || 0;
    const activeOrders = this.orders.filter((order) => order.orderId.startsWith(setup.setupId) && order.status === 'filled');
    
    let setupPnl = 0;
    for (const order of activeOrders) {
      order.status = 'closed';
      order.closedAt = new Date().toISOString();
      order.closePrice = closingPrice;
      
      const directionSign = order.direction === 'buy' ? 1 : -1;
      const orderPnl = (closingPrice - order.fillPrice) * directionSign * order.quantity * 10;
      setupPnl += orderPnl;
    }
    
    tradesStorage.write({ trades: this.orders }).catch((err) => recordLog('error', 'Failed saving closed positions', { err: err.message }));
    
    const accountId = this.tradingMode === 'paper' ? 'paper' : 'live';
    if (setupPnl !== 0) {
      await this.creditAccountPnl(accountId, setupPnl);
    }
    
    recordLog('info', 'Closed positions for setup', { setupId: setup.setupId, closingPrice, pnl: setupPnl });
  }

  async creditAccountPnl(accountId, pnl) {
    try {
      const account = accountsStorage.getAccount(accountId);
      if (!account) return;

      const newBalance = account.balance + pnl;
      const updatedAccount = await accountsStorage.updateBalance(accountId, newBalance);
      recordLog('info', 'Account balance updated', { accountId, pnl, newBalance: updatedAccount.balance });
    } catch (err) {
      recordLog('error', 'Failed crediting account PnL', { err: err.message, accountId });
    }
  }

  async sendLiveOrder(order) {
    recordLog('warn', 'Live execution is not fully implemented; using simulated fill for safety', { orderId: order.orderId });
    return this.simulateFill(order);
  }
}
