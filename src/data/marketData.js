import EventEmitter from 'events';
import fetch from 'node-fetch';
import WebSocket from 'ws';
import { recordLog } from '../utils/logger.js';
import { configStorage } from '../storage/index.js';

const candleCache = [];
const yahooSymbolMap = {
  XAUUSD: 'GC=F'
};

export class MarketDataService extends EventEmitter {
  constructor() {
    super();
    this.ws = null;
    this.pollInterval = 15000;
    this.symbol = 'XAUUSD';
    this.timeframe = '15m';
    this.provider = 'binance';
    this.yahooSymbol = null;
    this.connectionActive = false;
    this.retryCount = 0;
    this.maxRetries = 10;
    this.lastCandleCloseTime = null;
    this.restoreConfig();
  }

  restoreConfig() {
    const config = configStorage.read();
    if (config.exchange) this.symbol = config.exchange;
    if (config.timeframe) this.timeframe = config.timeframe;
    if (yahooSymbolMap[this.symbol]) {
      this.provider = 'yahoo';
      this.yahooSymbol = yahooSymbolMap[this.symbol];
    } else {
      this.provider = 'binance';
      this.yahooSymbol = null;
    }
  }

  start() {
    if (this.provider === 'binance') {
      this.connectWebSocket();
    } else {
      recordLog('info', `Using polling provider for ${this.symbol}: ${this.provider}`);
    }
    this.poller = setInterval(() => this.fetchLatestCandle(), this.pollInterval);
    this.fetchLatestCandle();
  }

  stop() {
    if (this.ws) {
      this.ws.close();
    }
    clearInterval(this.poller);
  }

  connectWebSocket() {
    const wsUrl = `wss://stream.binance.com:9443/ws/${this.symbol.toLowerCase()}@kline_${this.timeframe}`;
    this.ws = new WebSocket(wsUrl);

    this.ws.on('open', () => {
      this.connectionActive = true;
      this.retryCount = 0;
      recordLog('info', `MarketData WS connected to ${wsUrl}`);
    });

    this.ws.on('message', (raw) => {
      try {
        const data = JSON.parse(raw);
        if (!data.k) return;
        const k = data.k;
        if (!k.x) return;
        const candle = {
          time: k.t,
          open: Number(k.o),
          high: Number(k.h),
          low: Number(k.l),
          close: Number(k.c),
          volume: Number(k.v)
        };
        this.onCandle(candle);
      } catch (err) {
        recordLog('error', 'WS parse failed', { err: err.message });
      }
    });

    this.ws.on('close', () => {
      this.connectionActive = false;
      recordLog('warn', 'MarketData WS disconnected, retrying');
      this.retryConnection();
    });

    this.ws.on('error', (err) => {
      recordLog('error', 'MarketData WS error', { err: err.message });
      this.connectionActive = false;
      this.ws.terminate();
      this.retryConnection();
    });
  }

  retryConnection() {
    if (this.retryCount >= this.maxRetries) {
      recordLog('warn', 'Max WS retries reached, only polling');
      return;
    }
    this.retryCount += 1;
    setTimeout(() => this.connectWebSocket(), 2000 * this.retryCount);
  }

  async fetchLatestCandle() {
    if (this.provider === 'yahoo') {
      return this.fetchYahooCandle();
    }

    const url = `https://api.binance.com/api/v3/klines?symbol=${this.symbol.toUpperCase()}&interval=${this.timeframe}&limit=3`;
    try {
      const response = await fetch(url, { timeout: 10000 });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const raw = await response.json();
      const candles = raw.map((row) => ({
        time: row[0],
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5])
      }));
      this.onCandle(candles[candles.length - 1]);
      return candles;
    } catch (err) {
      recordLog('warn', 'Candle fetch failed; using latest cached if available', { err: err.message, provider: 'binance' });
    }
  }

  async fetchYahooCandle() {
    const range = this.timeframe === '15m' ? '5d' : this.timeframe === '1h' ? '30d' : '1mo';
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(this.yahooSymbol)}?interval=${this.timeframe}&range=${range}`;
    try {
      const response = await fetch(url, { timeout: 10000 });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const raw = await response.json();
      const result = raw.chart?.result?.[0];
      const quote = result?.indicators?.quote?.[0];
      const timestamps = result?.timestamp || [];
      if (!quote || !timestamps.length) throw new Error('Yahoo data format invalid');
      let idx = -1;
      for (let i = timestamps.length - 1; i >= 0; i -= 1) {
        if (
          quote.open?.[i] != null &&
          quote.high?.[i] != null &&
          quote.low?.[i] != null &&
          quote.close?.[i] != null
        ) {
          idx = i;
          break;
        }
      }
      if (idx < 0) throw new Error('Yahoo returned no complete candle');
      const candle = {
        time: timestamps[idx] * 1000,
        open: Number(quote.open[idx]),
        high: Number(quote.high[idx]),
        low: Number(quote.low[idx]),
        close: Number(quote.close[idx]),
        volume: Number(quote.volume?.[idx] ?? 0)
      };
      this.onCandle(candle);
      return [candle];
    } catch (err) {
      recordLog('warn', 'Yahoo candle fetch failed; using latest cached if available', { err: err.message, provider: 'yahoo' });
    }
  }

  onCandle(candle) {
    if (!candle || !candle.time) return;
    if (this.lastCandleCloseTime === candle.time) return;
    this.lastCandleCloseTime = candle.time;
    candleCache.push(candle);
    if (candleCache.length > 1000) candleCache.shift();
    this.emit('candle', candle);
    recordLog('info', 'Closed candle received', { time: candle.time, close: candle.close, provider: this.provider });
  }

  getRecentCandles(count = 10) {
    return candleCache.slice(-count);
  }
}
