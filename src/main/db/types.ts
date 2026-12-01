/**
 * Supported Database Engine Types
 */
export type DatabaseType = 'sqlite' | 'postgres' | 'mysql' | 'redis' | 'mongodb';

/**
 * Common Connection Configuration for all database engines
 */
export interface ConnectionConfig {
  id: string;                      // Unique UUID for the saved connection
  name: string;                    // Human-readable connection name (e.g. "Local Analytics DB")
  type: DatabaseType;              // Engine type
  host?: string;                   // Host address (e.g. "localhost", "127.0.0.1")
  port?: number;                   // Port number (e.g. 5432 for PG, 3306 for MySQL, 6379 for Redis)
  database?: string;               // Database or keyspace name
  username?: string;               // Database user
  password?: string;               // Database password
  ssl?: boolean;                   // SSL/TLS connection flag
  filePath?: string;               // SQLite local file path
}

/**
 * Standard Column Metadata returned from queries
 */
export interface ColumnMeta {
  name: string;
  type: string;                    // Inferred type (e.g. "INTEGER", "VARCHAR", "BOOLEAN")
}

/**
 * Standard Query Result returned to the UI Grid
 */
export interface QueryResult<T = Record<string, unknown>> {
  columns: ColumnMeta[];
  rows: T[];
  rowCount: number;
  executionTimeMs: number;
}

/**
 * Table & Column structure for the Schema Explorer Tree
 */
export interface TableSchema {
  name: string;
  type: 'table' | 'view';
  columns: Array<{
    name: string;
    type: string;
    nullable: boolean;
    isPrimaryKey: boolean;
  }>;
}

export interface DatabaseSchema {
  databaseName: string;
  tables: TableSchema[];
}

/**
 * Unified Pluggable Database Driver Interface (Strategy Pattern)
 * Every database engine (Postgres, SQLite, MySQL, Redis, etc.) must implement this interface.
 */
export interface DatabaseDriver {
  readonly type: DatabaseType;
  
  /**
   * Initializes and tests the database connection / connection pool
   */
  connect(config: ConnectionConfig): Promise<void>;

  /**
   * Gracefully shuts down connection pools and sockets
   */
  disconnect(): Promise<void>;

  /**
   * Executes a query and returns structured results with metadata
   */
  query(sql: string, params?: unknown[]): Promise<QueryResult>;

  /**
   * Introspects database metadata to retrieve full table and column schema
   */
  getSchema(): Promise<DatabaseSchema>;

  /**
   * Simulates an AI mutation inside an uncommitted transaction to return a visual diff
   */
  simulateMutation(sql: string): Promise<import('./aiSafety').MutationSimulationResult>;
}
