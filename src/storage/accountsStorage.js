import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const storagePath = (file) => path.join(__dirname, '../../data', file);

const readJson = (filepath, defaultValue) => {
  try {
    if (fs.existsSync(filepath)) {
      return JSON.parse(fs.readFileSync(filepath, 'utf-8'));
    }
  } catch (err) {
    console.error(`Error reading ${filepath}:`, err.message);
  }
  return defaultValue;
};

const writeJson = async (filepath, data) => {
  return new Promise((resolve, reject) => {
    try {
      const dir = path.dirname(filepath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filepath, JSON.stringify(data, null, 2), 'utf-8');
      resolve(data);
    } catch (err) {
      reject(err);
    }
  });
};

const defaultAccounts = {
  paper: {
    id: 'paper',
    type: 'paper',
    name: 'Paper Trading (Demo)',
    balance: 200,
    initialCapital: 200,
    totalPnl: 0,
    trades: 0,
    winRate: 0,
    createdAt: new Date().toISOString(),
    lastResetAt: new Date().toISOString()
  },
  live: {
    id: 'live',
    type: 'live',
    name: 'Live Trading',
    balance: 0,
    initialCapital: 0,
    totalPnl: 0,
    trades: 0,
    winRate: 0,
    createdAt: new Date().toISOString()
  }
};

export const accountsStorage = {
  file: storagePath('accounts.json'),
  
  read: () => {
    return readJson(accountsStorage.file, { accounts: defaultAccounts });
  },

  write: async (data) => {
    return writeJson(accountsStorage.file, data);
  },

  getAccount: (accountId) => {
    const data = accountsStorage.read();
    return data.accounts?.[accountId] || null;
  },

  updateAccount: async (accountId, updates) => {
    const data = accountsStorage.read();
    if (!data.accounts) data.accounts = {};
    if (!data.accounts[accountId]) data.accounts[accountId] = defaultAccounts[accountId];
    
    data.accounts[accountId] = {
      ...data.accounts[accountId],
      ...updates,
      id: accountId
    };
    
    await accountsStorage.write(data);
    return data.accounts[accountId];
  },

  updateBalance: async (accountId, newBalance) => {
    return accountsStorage.updateAccount(accountId, {
      balance: newBalance,
      totalPnl: newBalance - (defaultAccounts[accountId]?.initialCapital || 200)
    });
  },

  resetPaperAccount: async () => {
    const data = accountsStorage.read();
    data.accounts.paper = {
      ...data.accounts.paper,
      balance: 200,
      initialCapital: 200,
      totalPnl: 0,
      trades: 0,
      winRate: 0,
      lastResetAt: new Date().toISOString()
    };
    await accountsStorage.write(data);
    return data.accounts.paper;
  },

  getAccountStats: (accountId) => {
    const account = accountsStorage.getAccount(accountId);
    if (!account) return null;
    return {
      balance: account.balance,
      totalPnl: account.totalPnl,
      initialCapital: account.initialCapital,
      trades: account.trades,
      winRate: account.winRate,
      type: account.type,
      name: account.name
    };
  }
};
