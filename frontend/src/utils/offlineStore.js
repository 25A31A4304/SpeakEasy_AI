/**
 * Offline Storage Engine combining IndexedDB (primary async persistent store)
 * with localStorage synchronous mirror/fallback for instant startup & offline queue safety.
 */

const DB_NAME = 'speakeasy_ai_db';
const DB_VERSION = 1;
const STORE_KV = 'kv_store';
const STORE_QUEUE = 'offline_queue';

const QUEUE_KEY = 'speakeasy_offline_queue_v1';
const CACHE_PREFIX = 'speakeasy_cache_v1_';

function openIDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'client_offline_id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(storeName, value) {
  try {
    const db = await openIDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

async function idbDelete(storeName, key) {
  try {
    const db = await openIDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

async function idbClear(storeName) {
  try {
    const db = await openIDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export async function hydrateFromIndexedDB() {
  try {
    const db = await openIDB();
    const queue = await new Promise((resolve) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
    if (queue.length > 0 && getOfflineQueue().length === 0) {
      saveOfflineQueue(queue);
    }
    return { indexedDbSupported: true, queuedCount: queue.length };
  } catch {
    return { indexedDbSupported: false, queuedCount: getOfflineQueue().length };
  }
}

export function getOfflineQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function enqueueOfflineMessage(messagePayload) {
  const queue = getOfflineQueue();
  const item = {
    ...messagePayload,
    client_offline_id:
      messagePayload.client_offline_id ||
      `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    queued_at: new Date().toISOString(),
    sync_status: 'queued',
  };
  queue.push(item);
  saveOfflineQueue(queue);
  idbPut(STORE_QUEUE, item);
  return item;
}

export function removeFromOfflineQueue(clientOfflineId) {
  const queue = getOfflineQueue().filter((item) => item.client_offline_id !== clientOfflineId);
  saveOfflineQueue(queue);
  idbDelete(STORE_QUEUE, clientOfflineId);
  return queue;
}

export function clearOfflineQueue() {
  saveOfflineQueue([]);
  idbClear(STORE_QUEUE);
}

export function cacheSet(key, value) {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // ignore
  }
  idbPut(STORE_KV, { key, value, updated_at: new Date().toISOString() });
}

export function cacheGet(key, fallback = null) {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
