import { createRequire } from 'node:module';
import type { Database as DatabaseInstance } from 'better-sqlite3';
import type {
  DatabaseDriver,
  DatabaseType,
  ConnectionConfig,
  QueryResult,
  DatabaseSchema,
  TableSchema,
  ColumnMeta,
} from '../types.ts';

// Use createRequire to load C++ native addon cleanly without bundler breaking __dirname
const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');

export class SQLiteDriver implements DatabaseDriver {
  public readonly type: DatabaseType = 'sqlite';
  private db: DatabaseInstance | null = null;
  private config: ConnectionConfig | null = null;

  async connect(config: ConnectionConfig): Promise<void> {
    if (!config.filePath) {
      throw new Error('SQLite connection requires a valid filePath.');
    }

    try {
      this.config = config;
      // Connect to local SQLite file
      const databaseInstance = new Database(config.filePath, {
        fileMustExist: false,
        timeout: 5000,
      });

      // Enable Write-Ahead Logging (WAL) mode for high-concurrency reading
      databaseInstance.pragma('journal_mode = WAL');
      databaseInstance.pragma('foreign_keys = ON');

      this.db = databaseInstance;
    } catch (err) {
      this.db = null;
      throw new Error(`Failed to connect to SQLite: ${(err as Error).message}`);
    }
  }

  async disconnect(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
      this.config = null;
    }
  }

  async query(sql: string, params: unknown[] = []): Promise<QueryResult> {
    if (!this.db) {
      throw new Error('SQLite driver is not connected. Call connect() first.');
    }

    const startTime = performance.now();
    const trimmedSql = sql.trim();

    try {
      const stmt = this.db.prepare(trimmedSql);

      // Check if query produces a result set (e.g. SELECT, PRAGMA)
      if (stmt.reader) {
        const rows = stmt.all(...params) as Record<string, unknown>[];
        const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;

        // Extract column names and inferred types
        const columns: ColumnMeta[] = stmt.columns().map((col: { name: string; type?: string | null }) => ({
          name: col.name,
          type: col.type || 'TEXT',
        }));

        return {
          columns,
          rows,
          rowCount: rows.length,
          executionTimeMs,
        };
      } else {
        // Mutation statements (INSERT, UPDATE, DELETE, CREATE, etc.)
        const info = stmt.run(...params);
        const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;

        return {
          columns: [{ name: 'changes', type: 'INTEGER' }, { name: 'lastInsertRowid', type: 'INTEGER' }],
          rows: [{ changes: info.changes, lastInsertRowid: info.lastInsertRowid }],
          rowCount: info.changes,
          executionTimeMs,
        };
      }
    } catch (err) {
      throw new Error(`SQLite Query Execution Error: ${(err as Error).message}`);
    }
  }

  async getSchema(): Promise<DatabaseSchema> {
    if (!this.db) {
      throw new Error('SQLite driver is not connected.');
    }

    const databaseName = this.config?.name || 'main';

    // 1. Fetch all user tables and views (exclude sqlite internal tables)
    const tableRows = this.db
      .prepare(
        `SELECT name, type 
         FROM sqlite_master 
         WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'
         ORDER BY name ASC`
      )
      .all() as Array<{ name: string; type: string }>;

    const tables: TableSchema[] = [];

    // 2. Fetch column definitions for each table using table_info PRAGMA
    for (const table of tableRows) {
      const colRows = this.db
        .prepare(`PRAGMA table_info("${table.name}")`)
        .all() as Array<{
          cid: number;
          name: string;
          type: string;
          notnull: number;
          dflt_value: unknown;
          pk: number;
        }>;

      tables.push({
        name: table.name,
        type: table.type === 'view' ? 'view' : 'table',
        columns: colRows.map((col) => ({
          name: col.name,
          type: col.type || 'TEXT',
          nullable: col.notnull === 0,
          isPrimaryKey: col.pk > 0,
        })),
      });
    }

    return {
      databaseName,
      tables,
    };
  }

  /**
   * Streams large queries directly to a CSV or JSON file on disk
   */
  async exportQueryStream(
    sql: string,
    options: import('../streamExport').StreamExportOptions
  ): Promise<import('../streamExport').StreamExportResult> {
    if (!this.db) {
      throw new Error('SQLite driver is not connected.');
    }

    const { StreamExportEngine } = await import('../streamExport.ts');
    const stmt = this.db.prepare(sql.trim());

    // stmt.iterate() returns an iterator yielding 1 row at a time (RAM remains flat)
    const rowIterator = stmt.iterate() as Iterable<Record<string, unknown>>;

    return await StreamExportEngine.exportRows(rowIterator, options);
  }

  async simulateMutation(sql: string): Promise<import('../aiSafety').MutationSimulationResult> {
    if (!this.db) {
      throw new Error('SQLite driver is not connected.');
    }

    const { ZeroBlindWriteService } = await import('../aiSafety.ts');
    const opType = ZeroBlindWriteService.detectOperation(sql);
    const targetTable = ZeroBlindWriteService.extractTableName(sql);

    // If it's a DDL (DROP, TRUNCATE) or unknown, don't simulate row-by-row
    if (opType === 'DDL' || opType === 'UNKNOWN') {
      return {
        sql,
        operationType: opType,
        targetTable,
        affectedRowCount: 0,
        diffs: [],
        simulatedSuccessfully: true,
        requiresApproval: true,
      };
    }

    try {
      // 1. BEGIN EXPLICIT SIMULATION TRANSACTION
      this.db.exec('BEGIN IMMEDIATE TRANSACTION;');

      // 2. Capture rows BEFORE mutation
      let oldRows: Record<string, unknown>[] = [];
      try {
        oldRows = this.db.prepare(`SELECT * FROM ${targetTable}`).all() as Record<string, unknown>[];
      } catch {
        // Table might be non-existent or query invalid
      }

      // 3. Execute the mutation inside the transaction
      const stmt = this.db.prepare(sql);
      const runInfo = stmt.run();
      const affectedRowCount = runInfo.changes;

      // 4. Capture rows AFTER mutation
      let newRows: Record<string, unknown>[] = [];
      try {
        newRows = this.db.prepare(`SELECT * FROM ${targetTable}`).all() as Record<string, unknown>[];
      } catch {
        // ignore
      }

      // 5. ROLLBACK IMMEDIATELY — Zero permanent state change!
      this.db.exec('ROLLBACK;');

      // 6. Compute Row Diffs (Primary key or index matching)
      const diffs: import('../aiSafety').RowDiff[] = [];

      if (opType === 'DELETE') {
        const remainingIds = new Set(newRows.map((r) => r.id ?? JSON.stringify(r)));
        for (const row of oldRows) {
          const rowId = row.id ?? JSON.stringify(row);
          if (!remainingIds.has(rowId)) {
            diffs.push({
              type: 'DELETE',
              primaryKey: String(row.id ?? 'row'),
              oldRow: row,
            });
          }
        }
      } else if (opType === 'UPDATE') {
        const oldMap = new Map(oldRows.map((r) => [r.id ?? JSON.stringify(r), r]));
        for (const newR of newRows) {
          const rowId = newR.id ?? JSON.stringify(newR);
          const oldR = oldMap.get(rowId);
          if (oldR && JSON.stringify(oldR) !== JSON.stringify(newR)) {
            diffs.push({
              type: 'UPDATE',
              primaryKey: String(newR.id ?? 'row'),
              oldRow: oldR,
              newRow: newR,
            });
          }
        }
      } else if (opType === 'INSERT') {
        const oldIds = new Set(oldRows.map((r) => r.id ?? JSON.stringify(r)));
        for (const row of newRows) {
          const rowId = row.id ?? JSON.stringify(row);
          if (!oldIds.has(rowId)) {
            diffs.push({
              type: 'INSERT',
              primaryKey: String(row.id ?? 'new'),
              newRow: row,
            });
          }
        }
      }

      return {
        sql,
        operationType: opType,
        targetTable,
        affectedRowCount,
        diffs,
        simulatedSuccessfully: true,
        requiresApproval: true,
      };
    } catch (err) {
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // ignore rollback error if already rolled back
      }

      return {
        sql,
        operationType: opType,
        targetTable,
        affectedRowCount: 0,
        diffs: [],
        simulatedSuccessfully: false,
        requiresApproval: false,
        error: (err as Error).message,
      };
    }
  }
}
