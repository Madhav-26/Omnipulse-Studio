import { createRequire } from 'node:module';
import type {
  DatabaseDriver,
  DatabaseType,
  ConnectionConfig,
  QueryResult,
  DatabaseSchema,
  TableSchema,
  ColumnMeta,
} from '../types.ts';

const require = createRequire(import.meta.url);
const mysql = require('mysql2/promise');

export class MySQLDriver implements DatabaseDriver {
  public readonly type: DatabaseType = 'mysql';
  private pool: any = null;
  private config: ConnectionConfig | null = null;

  async connect(config: ConnectionConfig): Promise<void> {
    if (!config.host || !config.database) {
      throw new Error('MySQL requires valid Host and Database Name.');
    }

    try {
      this.config = config;
      const poolInstance = mysql.createPool({
        host: config.host,
        port: config.port || 3306,
        user: config.username || 'root',
        password: config.password || '',
        database: config.database,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        connectTimeout: 7000,
      });

      // Test connection
      const conn = await poolInstance.getConnection();
      conn.release();
      this.pool = poolInstance;
    } catch (err: unknown) {
      this.pool = null;
      const message = (err as Error).message || 'Unknown MySQL connection error';
      if (message.includes('ER_ACCESS_DENIED_ERROR')) {
        throw new Error(`Authentication Failed: Wrong Username or Password for MySQL user '${config.username}'.`);
      } else if (message.includes('ER_BAD_DB_ERROR')) {
        throw new Error(`Database Not Found: Database '${config.database}' does not exist on MySQL server.`);
      } else if (message.includes('ECONNREFUSED') || message.includes('ENOTFOUND')) {
        throw new Error(`Host Unreachable: Could not connect to MySQL server at ${config.host}:${config.port || 3306}.`);
      } else if (message.includes('ETIMEDOUT') || message.includes('timeout')) {
        throw new Error(`Connection Timeout: MySQL server at ${config.host}:${config.port || 3306} took too long to respond.`);
      }
      throw new Error(`MySQL Connection Error: ${message}`);
    }
  }

  async disconnect(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
      this.config = null;
    }
  }

  async query(sql: string, params: unknown[] = []): Promise<QueryResult> {
    if (!this.pool) {
      throw new Error('MySQL driver is not connected. Call connect() first.');
    }

    const startTime = performance.now();
    try {
      const [rows, fields] = await this.pool.query(sql, params);
      const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;

      if (Array.isArray(rows)) {
        const columns: ColumnMeta[] = (fields || []).map((f: any) => ({
          name: f.name,
          type: this.mapMysqlType(f.columnType),
        }));

        return {
          columns,
          rows: rows as Record<string, unknown>[],
          rowCount: rows.length,
          executionTimeMs,
        };
      } else {
        // Mutation result (ResultSetHeader: affectedRows, insertId)
        const header = rows as { affectedRows?: number; insertId?: number };
        return {
          columns: [{ name: 'affectedRows', type: 'INTEGER' }, { name: 'insertId', type: 'INTEGER' }],
          rows: [{ affectedRows: header.affectedRows ?? 0, insertId: header.insertId ?? 0 }],
          rowCount: header.affectedRows ?? 0,
          executionTimeMs,
        };
      }
    } catch (err) {
      throw new Error(`MySQL Query Execution Error: ${(err as Error).message}`);
    }
  }

  async getSchema(): Promise<DatabaseSchema> {
    if (!this.pool) {
      throw new Error('MySQL driver is not connected.');
    }

    const databaseName = this.config?.database || 'mysql';

    const [tableRows] = await this.pool.query(`
      SELECT TABLE_NAME, TABLE_TYPE 
      FROM information_schema.TABLES 
      WHERE TABLE_SCHEMA = ? 
      ORDER BY TABLE_NAME ASC;
    `, [databaseName]);

    const [colRows] = await this.pool.query(`
      SELECT 
        TABLE_NAME, 
        COLUMN_NAME, 
        DATA_TYPE, 
        IS_NULLABLE, 
        COLUMN_KEY 
      FROM information_schema.COLUMNS 
      WHERE TABLE_SCHEMA = ? 
      ORDER BY TABLE_NAME, ORDINAL_POSITION;
    `, [databaseName]);

    const tableMap = new Map<string, TableSchema>();

    for (const t of (tableRows as any[])) {
      tableMap.set(t.TABLE_NAME, {
        name: t.TABLE_NAME,
        type: t.TABLE_TYPE === 'VIEW' ? 'view' : 'table',
        columns: [],
      });
    }

    for (const c of (colRows as any[])) {
      const table = tableMap.get(c.TABLE_NAME);
      if (table) {
        table.columns.push({
          name: c.COLUMN_NAME,
          type: c.DATA_TYPE.toUpperCase(),
          nullable: c.IS_NULLABLE === 'YES',
          isPrimaryKey: c.COLUMN_KEY === 'PRI',
        });
      }
    }

    return {
      databaseName,
      tables: Array.from(tableMap.values()),
    };
  }

  async simulateMutation(sql: string): Promise<import('../aiSafety').MutationSimulationResult> {
    if (!this.pool) {
      throw new Error('MySQL driver is not connected.');
    }
    const { ZeroBlindWriteService } = await import('../aiSafety.ts');
    const opType = ZeroBlindWriteService.detectOperation(sql);
    const targetTable = ZeroBlindWriteService.extractTableName(sql);

    const conn = await this.pool.getConnection();
    try {
      await conn.beginTransaction();

      let oldRows: Record<string, unknown>[] = [];
      try {
        const [rows] = await conn.query(`SELECT * FROM ${targetTable}`);
        if (Array.isArray(rows)) oldRows = rows as Record<string, unknown>[];
      } catch {
        // ignore
      }

      const [mutRes] = await conn.query(sql);
      const affectedRowCount = (mutRes as any)?.affectedRows ?? 0;

      let newRows: Record<string, unknown>[] = [];
      try {
        const [rows] = await conn.query(`SELECT * FROM ${targetTable}`);
        if (Array.isArray(rows)) newRows = rows as Record<string, unknown>[];
      } catch {
        // ignore
      }

      await conn.rollback();

      const diffs: import('../aiSafety').RowDiff[] = [];
      if (opType === 'DELETE') {
        const remainingIds = new Set(newRows.map((r: any) => r.id ?? JSON.stringify(r)));
        for (const row of oldRows) {
          const rowId = (row as any).id ?? JSON.stringify(row);
          if (!remainingIds.has(rowId)) {
            diffs.push({
              type: 'DELETE',
              primaryKey: String((row as any).id ?? 'row'),
              oldRow: row,
            });
          }
        }
      } else if (opType === 'UPDATE') {
        const oldMap = new Map(oldRows.map((r: any) => [r.id ?? JSON.stringify(r), r]));
        for (const newR of newRows) {
          const rowId = (newR as any).id ?? JSON.stringify(newR);
          const oldR = oldMap.get(rowId);
          if (oldR && JSON.stringify(oldR) !== JSON.stringify(newR)) {
            diffs.push({
              type: 'UPDATE',
              primaryKey: String((newR as any).id ?? 'row'),
              oldRow: oldR,
              newRow: newR,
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
        await conn.rollback();
      } catch {
        // ignore rollback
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
    } finally {
      conn.release();
    }
  }

  private mapMysqlType(colType?: number): string {
    // Standard basic mysql type mapping
    switch (colType) {
      case 1:
      case 2:
      case 3:
      case 8:
      case 9:
        return 'INTEGER';
      case 0:
      case 4:
      case 5:
      case 246:
        return 'DECIMAL';
      case 10:
      case 11:
      case 12:
        return 'DATETIME';
      default:
        return 'VARCHAR';
    }
  }
}
