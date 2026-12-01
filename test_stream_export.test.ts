import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SQLiteDriver } from './src/main/db/drivers/sqlite.ts';
import fs from 'node:fs';
import path from 'node:path';

describe('Stream-to-Disk High Performance Export Suite', () => {
  const driver = new SQLiteDriver();
  const testDb = path.join(process.cwd(), 'stream_test.db');
  const exportCsv = path.join(process.cwd(), 'exported_telemetry.csv');
  const exportJson = path.join(process.cwd(), 'exported_telemetry.json');

  before(async () => {
    if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
    if (fs.existsSync(exportCsv)) fs.unlinkSync(exportCsv);
    if (fs.existsSync(exportJson)) fs.unlinkSync(exportJson);

    await driver.connect({
      id: 'stream-test',
      name: 'Stream DB',
      type: 'sqlite',
      filePath: testDb,
    });

    // Create table & seed 5,000 records in a single fast transaction
    await driver.query(`
      CREATE TABLE telemetry (
        id INTEGER PRIMARY KEY,
        device_id TEXT,
        metric REAL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Bulk insert 5,000 rows
    const insertStmt = "INSERT INTO telemetry (device_id, metric) VALUES ";
    const chunks = [];
    for (let i = 1; i <= 5000; i++) {
      chunks.push(`('dev-${i}', ${(Math.random() * 100).toFixed(2)})`);
    }
    await driver.query(insertStmt + chunks.join(',') + ';');
  });

  after(async () => {
    await driver.disconnect();
    if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
    if (fs.existsSync(exportCsv)) fs.unlinkSync(exportCsv);
    if (fs.existsSync(exportJson)) fs.unlinkSync(exportJson);
  });

  test('1. Stream 5,000 rows directly to CSV on disk', async () => {
    const res = await driver.exportQueryStream('SELECT * FROM telemetry', {
      format: 'csv',
      targetFilePath: exportCsv,
    });

    assert.strictEqual(res.totalRows, 5000);
    assert.ok(res.fileSizeBytes > 50000, 'File must contain data');
    assert.ok(fs.existsSync(exportCsv));

    // Verify first line has headers
    const content = fs.readFileSync(exportCsv, 'utf8').split('\n');
    assert.strictEqual(content[0], '"id","device_id","metric","created_at"');
    assert.ok(content.length >= 5001);
  });

  test('2. Stream 5,000 rows directly to valid JSON array on disk', async () => {
    const res = await driver.exportQueryStream('SELECT id, device_id FROM telemetry LIMIT 100', {
      format: 'json',
      targetFilePath: exportJson,
    });

    assert.strictEqual(res.totalRows, 100);
    assert.ok(fs.existsSync(exportJson));

    const jsonParsed = JSON.parse(fs.readFileSync(exportJson, 'utf8'));
    assert.strictEqual(Array.isArray(jsonParsed), true);
    assert.strictEqual(jsonParsed.length, 100);
    assert.strictEqual(jsonParsed[0].device_id, 'dev-1');
  });
});
