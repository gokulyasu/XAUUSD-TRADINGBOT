import { MarketDataService } from '../src/data/marketData.js';

(async () => {
  try {
    const service = new MarketDataService();
    const candles = await service.fetchLatestCandle();
    console.log('fetched candles', candles);
  } catch (err) {
    console.error('err', err.message);
  }
})();
