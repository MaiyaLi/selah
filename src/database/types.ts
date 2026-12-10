export type SqlParam = string | number | null | Uint8Array;

export type SqlRow = Record<string, unknown>;

export interface RunResult {
  changes: number;
}

export interface IDatabaseDriver {
  readonly engine: 'sqlite-wasm-idb' | 'capacitor-sqlite-android';
  readonly databaseName: string;
  init(): Promise<void>;
  execute(sql: string): Promise<void>;
  run(sql: string, params?: SqlParam[]): Promise<RunResult>;
  query<T = SqlRow>(sql: string, params?: SqlParam[]): Promise<T[]>;
  transaction<T>(fn: () => Promise<T>): Promise<T>;
  getEstimatedSizeBytes(): Promise<number>;
  supportsFts5(): Promise<boolean>;
  exportDatabaseBytes(): Promise<Uint8Array>;
  replaceDatabaseBytes(bytes: Uint8Array): Promise<void>;
  close(): Promise<void>;
}
