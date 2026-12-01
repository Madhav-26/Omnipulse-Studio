import { createRequire } from 'node:module';
import type { Pool as PgPool, PoolClient } from 'pg';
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
const { Pool } = require('pg');

export class PostgresDriver implements DatabaseDriver {
  public readonly type: DatabaseType = 'postgres';
  private pool: PgPool | null = null;
  private config: ConnectionConfig | null = null;

  async connect(config: ConnectionConfig): Promise<void> {
    if (!config.host || !config.database) {
      throw new Error('PostgreSQL requires valid Host and Database Name.');
    }

    try {
      this.config = config;
      const poolInstance = new Pool({
        host: config.host,
        port: config.port || 5432,
        database: config.database,
        user: config.username || 'postgres',
        password: config.password || '',
        ssl: config.ssl ? { rejectUnauthorized: false } : false,
        connectionTimeoutMillis: 7000,
        max: 10,
        idleTimeoutMillis: 30000,
      });

      // Test connection immediately
      const client: PoolClient = await poolInstance.connect();
      client.release();
      this.pool = poolInstance;
    } catch (err: unknown) {
      this.pool = null;
      const message = (err as Error).message || 'Unknown PostgreSQL connection error';
      if (message.includes('password authentication failed')) {
        throw new Error(`Authentication Failed: Wrong Username or Password for PostgreSQL user '${config.username}'.`);
      } else if (message.includes('database') && message.includes('does not exist')) {
        throw new Error(`Database Not Found: Database '${config.database}' does not exist on PostgreSQL server.`);
      } else if (message.includes('ECONNREFUSED') || message.includes('ENOTFOUND')) {
        throw new Error(`Host Unreachable: Could not connect to PostgreSQL server at ${config.host}:${config.port || 5432}.`);
      } else if (message.includes('timeout')) {
        throw new Error(`Connection Timeout: PostgreSQL server at ${config.host}:${config.port || 5432} took too long to respond.`);
      }
      throw new Error(`PostgreSQL Connection Error: ${message}`);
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
      throw new Error('PostgreSQL driver is not connected. Call connect() first.');
    }

    const startTime = performance.now();
    try {
      const res = await this.pool.query(sql, params);
      const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;

      const columns: ColumnMeta[] = (res.fields || []).map((f: { name: string; dataTypeID?: number }) => ({
        name: f.name,
        type: this.mapPgType(f.dataTypeID),
      }));

      return {
        columns,
        rows: res.rows || [],
        rowCount: res.rowCount ?? (res.rows ? res.rows.length : 0),
        executionTimeMs,
      };
    } catch (err) {
      throw new Error(`PostgreSQL Query Execution Error: ${(err as Error).message}`);
    }
  }

  async getSchema(): Promise<DatabaseSchema> {
    if (!this.pool) {
      throw new Error('PostgreSQL driver is not connected.');
    }

    const databaseName = this.config?.database || 'postgres';

    // Query tables in public schema
    const tablesQuery = `
      SELECT table_name, table_type
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name ASC;
    `;
    const tablesResult = await this.pool.query(tablesQuery);

    const columnsQuery = `
      SELECT 
        table_name,
        column_name,
        data_type,
        is_nullable,
        column_default
      FROM information_schema.columns
      WHERE table_schema = 'public'
      ORDER BY table_name, ordinal_position;
    `;
    const columnsResult = await this.pool.query(columnsQuery);

    // Primary keys query
    const pkQuery = `
      SELECT kcu.table_name, kcu.column_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
      WHERE tc.constraint_type = 'PRIMARY KEY'
        AND tc.table_schema = 'public';
    `;
    const pkResult = await this.pool.query(pkQuery);
    const pkSet = new Set(pkResult.rows.map((r: { table_name: string; column_name: string }) => `${r.table_name}.${r.column_name}`));

    const tableMap = new Map<string, TableSchema>();

    for (const t of tablesResult.rows) {
      tableMap.set(t.table_name, {
        name: t.table_name,
        type: t.table_type === 'VIEW' ? 'view' : 'table',
        columns: [],
      });
    }

    for (const c of columnsResult.rows) {
      const table = tableMap.get(c.table_name);
      if (table) {
        table.columns.push({
          name: c.column_name,
          type: c.data_type.toUpperCase(),
          nullable: c.is_nullable === 'YES',
          isPrimaryKey: pkSet.has(`${c.table_name}.${c.column_name}`),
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
      throw new Error('PostgreSQL driver is not connected.');
    }
    const { ZeroBlindWriteService } = await import('../aiSafety.ts');
    const opType = ZeroBlindWriteService.detectOperation(sql);
    const targetTable = ZeroBlindWriteService.extractTableName(sql);

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN;');

      let oldRows: Record<string, unknown>[] = [];
      try {
        const oldRes = await client.query(`SELECT * FROM ${targetTable}`);
        oldRows = oldRes.rows || [];
      } catch {
        // ignore
      }

      const mutRes = await client.query(sql);
      const affectedRowCount = mutRes.rowCount ?? 0;

      let newRows: Record<string, unknown>[] = [];
      try {
        const newRes = await client.query(`SELECT * FROM ${targetTable}`);
        newRows = newRes.rows || [];
      } catch {
        // ignore
      }

      await client.query('ROLLBACK;');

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
        await client.query('ROLLBACK;');
      } catch {
        // ignore rollback error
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
      client.release();
    }
  }

  private mapPgType(typeId?: number): string {
    switch (typeId) {
      case 20:
      case 21:
      case 23:
        return 'INTEGER';
      case 700:
      case 701:
      case 1700:
        return 'NUMERIC';
      case 16:
        return 'BOOLEAN';
      case 1082:
      case 1114:
      case 1184:
        return 'TIMESTAMP';
      case 114:
      case 3802:
        return 'JSON';
      case 1043:
      case 25:
      default:
        return 'VARCHAR';
    }
  }
}
