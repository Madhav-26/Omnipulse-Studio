import type { DatabaseDriver, ConnectionConfig, QueryResult, DatabaseSchema } from './types.ts';
import { SQLiteDriver } from './drivers/sqlite.ts';
import { PostgresDriver } from './drivers/postgres.ts';
import { MySQLDriver } from './drivers/mysql.ts';

/**
 * Standard IPC Response envelope
 */
export interface IPCResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Production-Grade Connection Manager
 * Manages active database driver instances, connection pooling, and lifecycle cleanup.
 */
export class ConnectionManager {
  private static instance: ConnectionManager;
  // Map of active connection IDs to their driver instances
  private activeDrivers: Map<string, DatabaseDriver> = new Map();

  private constructor() {}

  public static getInstance(): ConnectionManager {
    if (!ConnectionManager.instance) {
      ConnectionManager.instance = new ConnectionManager();
    }
    return ConnectionManager.instance;
  }

  /**
   * Factory method to instantiate the correct driver based on engine type
   */
  private createDriver(config: ConnectionConfig): DatabaseDriver {
    switch (config.type) {
      case 'sqlite':
        return new SQLiteDriver();
      case 'postgres':
        return new PostgresDriver();
      case 'mysql':
        return new MySQLDriver();
      case 'redis':
        throw new Error('Redis driver will be loaded via Pluggable Strategy.');
      case 'mongodb':
        throw new Error('MongoDB driver will be loaded via Pluggable Strategy.');
      default:
        throw new Error(`Unsupported database engine: ${(config as ConnectionConfig).type}`);
    }
  }

  /**
   * Tests a database connection without caching it as active
   */
  public async testConnection(config: ConnectionConfig): Promise<IPCResponse<void>> {
    let tempDriver: DatabaseDriver | null = null;
    try {
      tempDriver = this.createDriver(config);
      await tempDriver.connect(config);
      await tempDriver.disconnect();
      return { success: true };
    } catch (err) {
      if (tempDriver) {
        try {
          await tempDriver.disconnect();
        } catch {
          // ignore cleanup error
        }
      }
      return {
        success: false,
        error: (err as Error).message,
      };
    }
  }

  /**
   * Connects to a database and caches the active driver
   */
  public async connect(config: ConnectionConfig): Promise<IPCResponse<{ connectionId: string }>> {
    try {
      // Disconnect existing if reconnecting on same ID
      if (this.activeDrivers.has(config.id)) {
        await this.disconnect(config.id);
      }

      const driver = this.createDriver(config);
      await driver.connect(config);
      this.activeDrivers.set(config.id, driver);

      return {
        success: true,
        data: { connectionId: config.id },
      };
    } catch (err) {
      return {
        success: false,
        error: (err as Error).message,
      };
    }
  }

  /**
   * Disconnects a specific connection
   */
  public async disconnect(connectionId: string): Promise<IPCResponse<void>> {
    const driver = this.activeDrivers.get(connectionId);
    if (!driver) {
      return { success: true };
    }

    try {
      await driver.disconnect();
      this.activeDrivers.delete(connectionId);
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: (err as Error).message,
      };
    }
  }

  /**
   * Executes a query on an active connection
   */
  public async executeQuery(
    connectionId: string,
    sql: string,
    params: unknown[] = []
  ): Promise<IPCResponse<QueryResult>> {
    const driver = this.activeDrivers.get(connectionId);
    if (!driver) {
      return {
        success: false,
        error: `No active connection found with ID: ${connectionId}. Please connect first.`,
      };
    }

    try {
      const result = await driver.query(sql, params);
      return {
        success: true,
        data: result,
      };
    } catch (err) {
      return {
        success: false,
        error: (err as Error).message,
      };
    }
  }

  /**
   * Retrieves schema introspected by the driver
   */
  public async getSchema(connectionId: string): Promise<IPCResponse<DatabaseSchema>> {
    const driver = this.activeDrivers.get(connectionId);
    if (!driver) {
      return {
        success: false,
        error: `No active connection found with ID: ${connectionId}`,
      };
    }

    try {
      const schema = await driver.getSchema();
      return {
        success: true,
        data: schema,
      };
    } catch (err) {
      return {
        success: false,
        error: (err as Error).message,
      };
    }
  }

  /**
   * Simulates a mutation query inside an uncommitted transaction and returns visual diffs
   */
  public async simulateMutation(
    connectionId: string,
    sql: string
  ): Promise<IPCResponse<import('./aiSafety').MutationSimulationResult>> {
    const driver = this.activeDrivers.get(connectionId);
    if (!driver) {
      return {
        success: false,
        error: `No active connection found with ID: ${connectionId}`,
      };
    }

    try {
      const result = await driver.simulateMutation(sql);
      return {
        success: true,
        data: result,
      };
    } catch (err) {
      return {
        success: false,
        error: (err as Error).message,
      };
    }
  }

  /**
   * Gracefully close all active connections during app shutdown
   */
  public async shutdown(): Promise<void> {
    for (const [id, driver] of this.activeDrivers.entries()) {
      try {
        await driver.disconnect();
      } catch {
        // Suppress errors on shutdown
      }
      this.activeDrivers.delete(id);
    }
  }
}
