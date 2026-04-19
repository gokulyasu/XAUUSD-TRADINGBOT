import { tradesStorage, configStorage } from '../storage/index.js';
import { recordLog } from '../utils/logger.js';

const orderState = new Map();

export class ExecutionEngine {
  constructor() {
    this.config = configStorage.read();
    this.orders = tradesStorage.read().trades || [];
    this.restoreState();
  }

  refreshConfig() {
    this.config = configStorage.read();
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
    tradesStorage.write({ trades: this.orders }).catch((err) => recordLog('error', 'Failed saving simulated fill', { err: err.message }));
    recordLog('info', 'Simulated order fill', { orderId: order.orderId, price: order.price });
    return order;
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
    for (const order of activeOrders) {
      order.status = 'closed';
      order.closedAt = new Date().toISOString();
      order.closePrice = closingPrice;
    }
    tradesStorage.write({ trades: this.orders }).catch((err) => recordLog('error', 'Failed saving closed positions', { err: err.message }));
    recordLog('info', 'Closed positions for setup', { setupId: setup.setupId, closingPrice });
  }

  async sendLiveOrder(order) {
    recordLog('warn', 'Live execution is not fully implemented; using simulated fill for safety', { orderId: order.orderId });
    return this.simulateFill(order);
  }
}
