// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆
// ☆ Author: ☆ MelodyHSong ☆
// ☆ Language: JavaScript (ES6+) / IndexedDB
// ☆ File Name: js/tapes-db.js
// ☆ Date: 2026-12-03
// ☆
// ☆ Description: Zero-dependency IndexedDB persistence layer for
// ☆              Limina Tapes so recorded videos and snapshots
// ☆              survive reloads, iOS background unloads, and
// ☆              offline Airplane Mode sessions.
// ☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆☆

(() => {
  "use strict";

  const DB_NAME = "limina_tapes_db_v1";
  const DB_VERSION = 1;
  const STORE_NAME = "tapes";

  let dbPromise = null;

  function isSupported() {
    return typeof window !== "undefined" && "indexedDB" in window && Boolean(window.indexedDB);
  }

  function openDB() {
    if (!isSupported()) return Promise.resolve(null);
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve) => {
      try {
        const req = window.indexedDB.open(DB_NAME, DB_VERSION);

        req.onupgradeneeded = (event) => {
          const db = event.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
            store.createIndex("createdAt", "createdAt", { unique: false });
          }
        };

        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return dbPromise;
  }

  async function saveTape(record) {
    const db = await openDB();
    if (!db || !record || !record.id) return false;

    const payload = {
      id: record.id,
      kind: record.kind,
      blob: record.blob,
      posterBlob: record.posterBlob || null,
      filename: record.filename,
      mimeType: record.mimeType,
      duration: record.duration || "00:00",
      timestamp: record.timestamp || "",
      filterName: record.filterName || "Limina",
      size: (record.blob && record.blob.size) || 0,
      createdAt: record.createdAt || Date.now()
    };

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(payload);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async function loadTapes() {
    const db = await openDB();
    if (!db) return [];

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? req.result : [];
          rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          resolve(rows);
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  async function deleteTape(id) {
    const db = await openDB();
    if (!db || !id) return false;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async function clearAll() {
    const db = await openDB();
    if (!db) return false;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  function formatBytes(bytes) {
    const b = Math.max(0, Number(bytes) || 0);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  window.LiminaTapesDB = Object.freeze({
    isSupported,
    saveTape,
    loadTapes,
    deleteTape,
    clearAll,
    formatBytes
  });
})();
