import { logsStorage } from '../storage/index.js';

export async function recordLog(level, message, meta = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    meta
  };
  try {
    const store = logsStorage.read();
    store.logs.push(entry);
    await logsStorage.write(store);
  } catch (err) {
    console.error('Logger write failed:', err);
  }
  console[level === 'error' ? 'error' : 'log'](`${entry.timestamp} [${level.toUpperCase()}] ${message}`);
}

export function prettyStrategyLog(message, meta = {}) {
  return recordLog('info', `[strategy] ${message}`, meta);
}
