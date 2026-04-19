import path from 'path';
import { fileURLToPath } from 'url';
import { readJson, writeJson, safeMergeJson } from './jsonStorage.js';
import { accountsStorage } from './accountsStorage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..', '..');

const storagePath = (filename) => path.join(root, filename);

export const configStorage = {
  file: storagePath('config.json'),
  read: () => readJson(storagePath('config.json'), {}),
  write: (data) => writeJson(storagePath('config.json'), data),
  merge: (patch) => safeMergeJson(storagePath('config.json'), patch)
};

export const tradesStorage = {
  file: storagePath('trades.json'),
  read: () => readJson(storagePath('trades.json'), { trades: [] }),
  write: (data) => writeJson(storagePath('trades.json'), data)
};

export const setupsStorage = {
  file: storagePath('setups.json'),
  read: () => readJson(storagePath('setups.json'), { setups: [] }),
  write: (data) => writeJson(storagePath('setups.json'), data)
};

export const logsStorage = {
  file: storagePath('logs.json'),
  read: () => readJson(storagePath('logs.json'), { logs: [] }),
  write: (data) => writeJson(storagePath('logs.json'), data)
};

export { accountsStorage };
