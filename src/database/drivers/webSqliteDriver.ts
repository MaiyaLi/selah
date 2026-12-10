import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type { IDatabaseDriver, RunResult, SqlParam, SqlRow } from '../types';

const IDB_NAME = 'selah_sqlite_storage';
const IDB_VERSION = 1;
const IDB_STORE = 'databases';

function openIndexedDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

async function readBinaryFromIndexedDb(key: string): Promise<Uint8Array | null> {
  const idb = await openIndexedDb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    const req = store.get(key);
    req.onsuccess = () => {
      const value = req.result;
      if (value instanceof Uint8Array) {
        resolve(value);
      } else if (value instanceof ArrayBuffer) {
        resolve(new Uint8Array(value));
      } else {
        resolve(null);
      }
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read SQLite database from IndexedDB.'));
    tx.oncomplete = () => idb.close();
  });
}

async function writeBinaryToIndexedDb(key: string, data: Uint8Array): Promise<void> {
  const idb = await openIndexedDb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    store.put(copy, key);
    tx.oncomplete = () => {
      idb.close();
      resolve();
    };
    tx.onerror = () => {
      idb.close();
      reject(tx.error ?? new Error('Failed to persist SQLite database to IndexedDB.'));
    };
  });
}

export class WebSqliteDriver implements IDatabaseDriver {
  readonly engine = 'sqlite-wasm-idb' as const;
  readonly databaseName: string;

  private SQL: SqlJsStatic | null = null;
  private db: Database | null = null;
  private inTransaction = false;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(databaseName = 'selah.sqlite') {
    this.databaseName = databaseName;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async init(): Promise<void> {
    if (this.db) return;
    this.SQL = await initSqlJs({
      locateFile: () => '/sql-wasm.wasm',
      useOldExtensionFunctions: false,
    });
    const existingBytes = await readBinaryFromIndexedDb(this.databaseName);
    this.db = existingBytes ? new this.SQL.Database(existingBytes) : new this.SQL.Database();
    this.db.run('PRAGMA foreign_keys = ON;');
    if (!existingBytes) {
      await this.persist();
    }
  }

  private ensureDb(): Database {
    if (!this.db) {
      throw new Error('SQLite database is not initialized.');
    }
    return this.db;
  }

  private async persist(): Promise<void> {
    const db = this.ensureDb();
    const bytes = db.export();
    await writeBinaryToIndexedDb(this.databaseName, bytes);
  }

  async execute(sql: string): Promise<void> {
    const execInner = async () => {
      const db = this.ensureDb();
      db.run(sql);
      db.run('PRAGMA foreign_keys = ON;');
      if (!this.inTransaction) {
        await this.persist();
      }
    };

    if (this.inTransaction) {
      await execInner();
      return;
    }
    await this.enqueue(execInner);
  }

  async run(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    const runInner = async (): Promise<RunResult> => {
      const db = this.ensureDb();
      const stmt = db.prepare(sql);
      try {
        stmt.bind(params as (string | number | null | Uint8Array)[]);
        stmt.step();
      } finally {
        stmt.free();
      }
      const changes = db.getRowsModified();
      if (!this.inTransaction) {
        await this.persist();
      }
      return { changes };
    };

    if (this.inTransaction) {
      return runInner();
    }
    return this.enqueue(runInner);
  }

  async query<T = SqlRow>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const queryInner = async (): Promise<T[]> => {
      const db = this.ensureDb();
      const stmt = db.prepare(sql);
      const rows: T[] = [];
      try {
        stmt.bind(params as (string | number | null | Uint8Array)[]);
        while (stmt.step()) {
          rows.push(stmt.getAsObject() as T);
        }
      } finally {
        stmt.free();
      }
      return rows;
    };

    if (this.inTransaction) {
      return queryInner();
    }
    return this.enqueue(queryInner);
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    if (this.inTransaction) {
      return fn();
    }
    return this.enqueue(async () => {
      const db = this.ensureDb();
      this.inTransaction = true;
      db.run('BEGIN IMMEDIATE TRANSACTION;');
      try {
        const result = await fn();
        db.run('COMMIT;');
        await this.persist();
        return result;
      } catch (err) {
        try {
          db.run('ROLLBACK;');
        } catch {
          // Ignore rollback error if transaction already rolled back
        }
        throw err;
      } finally {
        this.inTransaction = false;
      }
    });
  }

  async getEstimatedSizeBytes(): Promise<number> {
    const db = this.ensureDb();
    return db.export().byteLength;
  }

  async supportsFts5(): Promise<boolean> {
    try {
      const rows = await this.query<{ compile_options: string }>('PRAGMA compile_options;');
      return rows.some((r) => String(r.compile_options).toUpperCase().includes('ENABLE_FTS5'));
    } catch {
      return false;
    }
  }

  async exportDatabaseBytes(): Promise<Uint8Array> {
    return this.enqueue(async () => {
      const db = this.ensureDb();
      return new Uint8Array(db.export());
    });
  }

  async replaceDatabaseBytes(bytes: Uint8Array): Promise<void> {
    return this.enqueue(async () => {
      if (!this.SQL) {
        this.SQL = await initSqlJs({
          locateFile: () => '/sql-wasm.wasm',
          useOldExtensionFunctions: false,
        });
      }
      const nextDb = new this.SQL.Database(bytes);
      try {
        nextDb.run('PRAGMA foreign_keys = ON;');
        const checkStmt = nextDb.prepare('PRAGMA integrity_check;');
        let integrity = '';
        if (checkStmt.step()) {
          const row = checkStmt.getAsObject() as { integrity_check?: string };
          integrity = String(row.integrity_check ?? '');
        }
        checkStmt.free();
        if (integrity.toLowerCase() !== 'ok') {
          throw new Error('Backup SQLite database failed integrity verification.');
        }

        const previousDb = this.db;
        this.db = nextDb;
        try {
          await writeBinaryToIndexedDb(this.databaseName, new Uint8Array(nextDb.export()));
          if (previousDb) {
            previousDb.close();
          }
        } catch (persistErr) {
          this.db = previousDb;
          nextDb.close();
          throw persistErr;
        }
      } catch (err) {
        if (this.db !== nextDb) {
          nextDb.close();
        }
        throw err;
      }
    });
  }

  async close(): Promise<void> {
    if (this.db) {
      await this.persist();
      this.db.close();
      this.db = null;
    }
  }
}
