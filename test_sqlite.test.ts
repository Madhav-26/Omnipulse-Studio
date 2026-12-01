import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SQLiteDriver } from './src/main/db/drivers/sqlite.ts';
import fs from 'node:fs';
import path from 'node:path';

describe('SQLiteDriver Test Suite', () => {
  const driver = new SQLiteDriver();
  const testDbPath = path.join(process.cwd(), 'test_temp.db');

  before(async () => {
    // Clean up old test db if exists
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  after(async () => {
    await driver.disconnect();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  test('1. Connect to SQLite database', async () => {
    await driver.connect({
      id: 'test-1',
      name: 'Test SQLite',
      type: 'sqlite',
      filePath: testDbPath,
    });
    assert.strictEqual(driver.type, 'sqlite');
  });

  test('2. Create Table & Insert Data (Mutation Query)', async () => {
    await driver.query(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const insertResult = driver.query(
      'INSERT INTO users (name, email) VALUES (?, ?)',
      ['Alice Dev', 'alice@omnipulse.local']
    );

    const res = await insertResult;
    assert.strictEqual(res.rowCount, 1);
    assert.ok(res.executionTimeMs >= 0);
  });

  test('3. Select Query & Columns Metadata', async () => {
    const res = await driver.query('SELECT id, name, email FROM users WHERE name = ?', ['Alice Dev']);
    assert.strictEqual(res.rowCount, 1);
    assert.strictEqual(res.rows[0].name, 'Alice Dev');
    assert.strictEqual(res.rows[0].email, 'alice@omnipulse.local');
    assert.ok(res.columns.some((c) => c.name === 'id'));
    assert.ok(res.columns.some((c) => c.name === 'name'));
  });

  test('4. Introspect Schema (Tables & Columns tree)', async () => {
    const schema = await driver.getSchema();
    assert.strictEqual(schema.databaseName, 'Test SQLite');
    const userTable = schema.tables.find((t) => t.name === 'users');
    assert.ok(userTable);
    assert.strictEqual(userTable.type, 'table');

    const idCol = userTable.columns.find((c) => c.name === 'id');
    assert.ok(idCol);
    assert.strictEqual(idCol.isPrimaryKey, true);
  });
});
