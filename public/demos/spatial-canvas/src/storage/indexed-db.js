import { migrateWorkspace, WORKSPACE_SCHEMA_VERSION } from '../domain/migrations.js';

const DATABASE_NAME = 'spatial-canvas-portfolio-demo';
const DATABASE_VERSION = 2;
const WORKSPACE_ID = 'local-workspace';
const RECOVERY_KEY = 'spatial-canvas-portfolio-demo-recovery-v1';

export function loadRecoveryDraft(storage = globalThis.localStorage) {
  try {
    const draft = JSON.parse(storage?.getItem(RECOVERY_KEY) || 'null');
    return [1, WORKSPACE_SCHEMA_VERSION].includes(draft?.schemaVersion) ? migrateWorkspace(draft.state) : null;
  } catch { return null; }
}

export function saveRecoveryDraft(state, storage = globalThis.localStorage) {
  try {
    storage?.setItem(RECOVERY_KEY, JSON.stringify({ schemaVersion: WORKSPACE_SCHEMA_VERSION, savedAt: new Date().toISOString(), state }));
    return Boolean(storage);
  } catch { return false; }
}

export function clearRecoveryDraft(storage = globalThis.localStorage) {
  try { storage?.removeItem(RECOVERY_KEY); } catch { /* best-effort cleanup */ }
}

export function openWorkspaceDatabase(factory = globalThis.indexedDB) {
  if (!factory) return Promise.reject(new Error('このブラウザーではIndexedDBを利用できません'));
  return new Promise((resolve, reject) => {
    const request = factory.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('workspaces')) db.createObjectStore('workspaces', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDBを開けませんでした'));
    request.onblocked = () => reject(new Error('別のタブがデータベース更新を待っています'));
  });
}

function transactionRequest(db, mode, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('workspaces', mode);
    const request = action(tx.objectStore('workspaces'));
    let result;
    request.onsuccess = () => { result = request.result; };
    request.onerror = () => reject(request.error || new Error('IndexedDBの操作に失敗しました'));
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error('IndexedDBの操作に失敗しました'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDBの保存を完了できませんでした'));
  });
}

export async function loadWorkspace(factory = globalThis.indexedDB) {
  const db = await openWorkspaceDatabase(factory);
  try {
    const record = await transactionRequest(db, 'readonly', (store) => store.get(WORKSPACE_ID));
    if (!record) return null;
    if (![1, WORKSPACE_SCHEMA_VERSION].includes(record.schemaVersion)) throw new Error(`未対応の保存データです (schemaVersion ${record.schemaVersion})`);
    return migrateWorkspace(record.state);
  } finally { db.close(); }
}

export async function saveWorkspace(state, factory = globalThis.indexedDB) {
  if (state?.schemaVersion !== WORKSPACE_SCHEMA_VERSION) throw new Error('保存データのschemaVersionが不正です');
  const db = await openWorkspaceDatabase(factory);
  try {
    await transactionRequest(db, 'readwrite', (store) => store.put({ id: WORKSPACE_ID, schemaVersion: WORKSPACE_SCHEMA_VERSION, savedAt: new Date().toISOString(), state: structuredClone(state) }));
  } finally { db.close(); }
}

// Public demo only: never delete the database or touch another application's keys.
export async function clearDemoWorkspace(factory = globalThis.indexedDB, storage = globalThis.localStorage) {
  const db = await openWorkspaceDatabase(factory);
  try {
    if (!storage) throw new Error('復旧用のストレージを利用できません');
    storage.removeItem(RECOVERY_KEY);
    if (storage.getItem(RECOVERY_KEY) !== null) throw new Error('復旧用の草稿を削除できません');
    await transactionRequest(db, 'readwrite', (store) => store.delete(WORKSPACE_ID));
  } finally { db.close(); }
}
