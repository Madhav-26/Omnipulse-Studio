/**
 * Difference between an old row and a newly mutated row
 */
export interface RowDiff {
  type: 'UPDATE' | 'DELETE' | 'INSERT';
  primaryKey: string | number;
  oldRow?: Record<string, unknown>;
  newRow?: Record<string, unknown>;
}

/**
 * Result of a Zero-Blind-Write dry-run simulation
 */
export interface MutationSimulationResult {
  sql: string;
  operationType: 'UPDATE' | 'DELETE' | 'INSERT' | 'DDL' | 'UNKNOWN';
  targetTable: string;
  affectedRowCount: number;
  diffs: RowDiff[];
  simulatedSuccessfully: boolean;
  requiresApproval: boolean;
  error?: string;
}

/**
 * Service that simulates SQL mutations inside an uncommitted transaction
 * and generates a side-by-side visual diff (Red vs Green).
 */
export class ZeroBlindWriteService {
  /**
   * Detects the type of operation from SQL string
   */
  public static detectOperation(sql: string): 'UPDATE' | 'DELETE' | 'INSERT' | 'DDL' | 'UNKNOWN' {
    const trimmed = sql.trim().toUpperCase();
    if (trimmed.startsWith('UPDATE')) return 'UPDATE';
    if (trimmed.startsWith('DELETE')) return 'DELETE';
    if (trimmed.startsWith('INSERT')) return 'INSERT';
    if (trimmed.startsWith('DROP') || trimmed.startsWith('ALTER') || trimmed.startsWith('TRUNCATE')) return 'DDL';
    return 'UNKNOWN';
  }

  /**
   * Extracts the table name from simple SQL statements
   */
  public static extractTableName(sql: string): string {
    const matches = sql.match(/(?:FROM|UPDATE|INTO|TABLE)\s+([a-zA-Z0-9_]+)/i);
    return matches ? matches[1] : 'unknown_table';
  }
}
