import { Capacitor } from '@capacitor/core';
import { CapacitorSqliteDriver } from './drivers/capacitorSqliteDriver';
import { WebSqliteDriver } from './drivers/webSqliteDriver';
import { runMigrations } from './migrations';
import type { IDatabaseDriver } from './types';

class DatabaseManager {
  private driver: IDatabaseDriver | null = null;
  private initPromise: Promise<IDatabaseDriver> | null = null;

  async getDriver(): Promise<IDatabaseDriver> {
    if (this.driver) return this.driver;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const isNative = Capacitor.isNativePlatform();
      const driver: IDatabaseDriver = isNative
        ? new CapacitorSqliteDriver('selah')
        : new WebSqliteDriver('selah.sqlite');

      await driver.init();
      await runMigrations(driver);
      this.driver = driver;
      return driver;
    })();

    try {
      return await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }
}

export const dbManager = new DatabaseManager();
