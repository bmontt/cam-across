// Loads a versioned, checked-in content bank. A shipped bank is never edited in place.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function bankDir(version) {
  return path.join(ROOT, 'data', 'banks', version);
}

export function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

const cache = new Map();

export function loadBank(version) {
  if (cache.has(version)) return cache.get(version);
  const dir = bankDir(version);
  const wordsRaw = readFileSync(path.join(dir, 'words.json'));
  const themesRaw = readFileSync(path.join(dir, 'themes.json'));
  const lockPath = path.join(dir, 'bank.lock.json');
  if (existsSync(lockPath)) {
    const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
    if (lock.words !== sha256(wordsRaw) || lock.themes !== sha256(themesRaw)) {
      throw new Error(`bank ${version} was edited after it was frozen; add a new bank version instead`);
    }
  }
  const bank = { version, words: JSON.parse(wordsRaw), themes: JSON.parse(themesRaw) };
  cache.set(version, bank);
  return bank;
}

export function loadConfig() {
  return JSON.parse(readFileSync(path.join(ROOT, 'data', 'config.json'), 'utf8'));
}
