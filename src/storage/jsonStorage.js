import fs from 'fs';
import path from 'path';

const lockMap = new Map();

function ensureDirExists(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function readJson(filePath, defaultValue = {}) {
  try {
    ensureDirExists(filePath);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2));
      return defaultValue;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw.trim() ? JSON.parse(raw) : defaultValue;
  } catch (err) {
    console.error(`Failed reading JSON ${filePath}:`, err);
    return defaultValue;
  }
}

export function writeJson(filePath, data) {
  ensureDirExists(filePath);
  const json = JSON.stringify(data, null, 2);

  // simple file lock to avoid concurrent writes in the same process
  const lock = lockMap.get(filePath) || Promise.resolve();
  const next = lock.then(() => {
    return new Promise((resolve, reject) => {
      fs.writeFile(filePath, json, 'utf8', (err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });
  });
  lockMap.set(filePath, next.catch(() => {}));
  return next;
}

export function safeMergeJson(filePath, patch) {
  const existing = readJson(filePath, {});
  const merged = { ...existing, ...patch };
  writeJson(filePath, merged).catch((err) => console.error('safeMergeJson failed', err));
  return merged;
}
