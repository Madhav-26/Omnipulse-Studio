import fs from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable, Transform } from 'node:stream';

export interface StreamExportOptions {
  format: 'csv' | 'json';
  targetFilePath: string;
}

export interface StreamExportResult {
  filePath: string;
  totalRows: number;
  fileSizeBytes: number;
  durationMs: number;
}

/**
 * High-Performance, Zero-Memory-Bloat Streaming Exporter
 * Streams database row generators directly to disk without loading datasets into RAM.
 */
export class StreamExportEngine {
  /**
   * Streams iterable rows into a CSV or JSON file on disk
   */
  public static async exportRows(
    rowGenerator: Iterable<Record<string, unknown>> | AsyncIterable<Record<string, unknown>>,
    options: StreamExportOptions
  ): Promise<StreamExportResult> {
    const startTime = performance.now();
    let totalRows = 0;
    let headersWritten = false;
    let columns: string[] = [];

    const writeStream = fs.createWriteStream(options.targetFilePath, { encoding: 'utf8' });

    if (options.format === 'csv') {
      const csvTransform = new Transform({
        objectMode: true,
        transform(row: Record<string, unknown>, _encoding, callback) {
          totalRows++;
          let chunk = '';

          // 1. Write headers once from the first row keys
          if (!headersWritten) {
            columns = Object.keys(row);
            chunk += columns.map((c) => `"${c.replace(/"/g, '""')}"`).join(',') + '\n';
            headersWritten = true;
          }

          // 2. Format row values to CSV
          const line = columns
            .map((col) => {
              const val = row[col];
              if (val === null || val === undefined) return '""';
              if (typeof val === 'object') return `"${JSON.stringify(val).replace(/"/g, '""')}"`;
              return `"${String(val).replace(/"/g, '""')}"`;
            })
            .join(',');

          chunk += line + '\n';
          callback(null, chunk);
        },
      });

      const sourceStream = Readable.from(rowGenerator);
      await pipeline(sourceStream, csvTransform, writeStream);
    } else {
      // JSON Streaming
      let isFirstRow = true;
      writeStream.write('[\n');

      const jsonTransform = new Transform({
        objectMode: true,
        transform(row: Record<string, unknown>, _encoding, callback) {
          totalRows++;
          const prefix = isFirstRow ? '  ' : ',\n  ';
          isFirstRow = false;
          callback(null, prefix + JSON.stringify(row));
        },
        flush(callback) {
          callback(null, '\n]\n');
        },
      });

      const sourceStream = Readable.from(rowGenerator);
      await pipeline(sourceStream, jsonTransform, writeStream);
    }

    const durationMs = Math.round((performance.now() - startTime) * 100) / 100;
    const stats = fs.statSync(options.targetFilePath);

    return {
      filePath: options.targetFilePath,
      totalRows,
      fileSizeBytes: stats.size,
      durationMs,
    };
  }
}
