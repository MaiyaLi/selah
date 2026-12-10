import { CapacitorSQLite } from '@capacitor-community/sqlite';
import { Filesystem } from '@capacitor/filesystem';
import type { IDatabaseDriver, RunResult, SqlParam, SqlRow } from '../types';

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
}

function base64ToUint8(base64: string): Uint8Array {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export class CapacitorSqliteDriver implements IDatabaseDriver {
  readonly engine = 'capacitor-sqlite-android' as const;
  readonly databaseName: string;

  private initialized = false;
  private inTransaction = false;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(databaseName = 'selah') {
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
    if (this.initialized) return;
    await CapacitorSQLite.createConnection({
      database: this.databaseName,
      encrypted: false,
      mode: 'no-encryption',
      version: 1,
      readonly: false,
    });
    await CapacitorSQLite.open({ database: this.databaseName, readonly: false });
    await CapacitorSQLite.execute({
      database: this.databaseName,
      statements: 'PRAGMA foreign_keys = ON;',
      transaction: false,
    });
    this.initialized = true;
  }

  async execute(sql: string): Promise<void> {
    const execInner = async () => {
      await CapacitorSQLite.execute({
        database: this.databaseName,
        statements: sql,
        transaction: false,
      });
    };
    if (this.inTransaction) {
      await execInner();
      return;
    }
    await this.enqueue(execInner);
  }

  async run(sql: string, params: SqlParam[] = []): Promise<RunResult> {
    const runInner = async (): Promise<RunResult> => {
      const res = await CapacitorSQLite.run({
        database: this.databaseName,
        statement: sql,
        values: params,
        transaction: false,
      });
      return { changes: res.changes?.changes ?? 0 };
    };
    if (this.inTransaction) {
      return runInner();
    }
    return this.enqueue(runInner);
  }

  async query<T = SqlRow>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const queryInner = async (): Promise<T[]> => {
      const res = await CapacitorSQLite.query({
        database: this.databaseName,
        statement: sql,
        values: params,
      });
      return (res.values ?? []) as T[];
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
      this.inTransaction = true;
      await CapacitorSQLite.beginTransaction({ database: this.databaseName });
      try {
        const result = await fn();
        await CapacitorSQLite.commitTransaction({ database: this.databaseName });
        return result;
      } catch (err) {
        try {
          await CapacitorSQLite.rollbackTransaction({ database: this.databaseName });
        } catch {
          // Ignore rollback failure
        }
        throw err;
      } finally {
        this.inTransaction = false;
      }
    });
  }

  async getEstimatedSizeBytes(): Promise<number> {
    try {
      const rows = await this.query<{ page_count: number; page_size: number }>(
        'SELECT (SELECT page_count FROM pragma_page_count()) AS page_count, (SELECT page_size FROM pragma_page_size()) AS page_size;',
      );
      if (rows.length > 0) {
        return Number(rows[0].page_count || 0) * Number(rows[0].page_size || 0);
      }
    } catch {
      // Fallback
    }
    return 0;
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
      try {
        await CapacitorSQLite.execute({
          database: this.databaseName,
          statements: 'PRAGMA wal_checkpoint(TRUNCATE);',
          transaction: false,
        });
      } catch {
        // Ignore if WAL mode is not enabled
      }

      const urlRes = await CapacitorSQLite.getUrl({ database: this.databaseName });
      if (!urlRes.url) {
        throw new Error('Could not locate native SQLite database file path.');
      }

      const fileRes = await Filesystem.readFile({ path: urlRes.url });
      if (typeof fileRes.data === 'string') {
        return base64ToUint8(fileRes.data);
      }
      return new Uint8Array(await fileRes.data.arrayBuffer());
    });
  }

  async replaceDatabaseBytes(bytes: Uint8Array): Promise<void> {
    return this.enqueue(async () => {
      const urlRes = await CapacitorSQLite.getUrl({ database: this.databaseName });
      if (!urlRes.url) {
        throw new Error('Could not locate native SQLite database path for restoration.');
      }
      const dbFileUrl = urlRes.url;

      // Capture previous DB bytes for rollback
      let previousBytes: Uint8Array | null = null;
      try {
        const prevRead = await Filesystem.readFile({ path: dbFileUrl });
        previousBytes =
          typeof prevRead.data === 'string'
            ? base64ToUint8(prevRead.data)
            : new Uint8Array(await prevRead.data.arrayBuffer());
      } catch {
        previousBytes = null;
      }

      if (this.initialized) {
        await CapacitorSQLite.closeConnection({ database: this.databaseName });
        this.initialized = false;
      }

      try {
        await Filesystem.writeFile({
          path: dbFileUrl,
          data: uint8ToBase64(bytes),
        });
        await CapacitorSQLite.createConnection({
          database: this.databaseName,
          encrypted: false,
          mode: 'no-encryption',
          version: 1,
          readonly: false,
        });
        await CapacitorSQLite.open({ database: this.databaseName, readonly: false });
        await CapacitorSQLite.execute({
          database: this.databaseName,
          statements: 'PRAGMA foreign_keys = ON;',
          transaction: false,
        });
        this.initialized = true;
      } catch (err) {
        if (previousBytes) {
          try {
            await Filesystem.writeFile({
              path: dbFileUrl,
              data: uint8ToBase64(previousBytes),
            });
            await CapacitorSQLite.createConnection({
              database: this.databaseName,
              encrypted: false,
              mode: 'no-encryption',
              version: 1,
              readonly: false,
            });
            await CapacitorSQLite.open({ database: this.databaseName, readonly: false });
            this.initialized = true;
          } catch {
            // Rollback fallback attempted
          }
        }
        throw err;
      }
    });
  }

  async close(): Promise<void> {
    if (this.initialized) {
      await CapacitorSQLite.closeConnection({ database: this.databaseName });
      this.initialized = false;
    }
  }
}
