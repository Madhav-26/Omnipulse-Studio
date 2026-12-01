import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { ConnectionManager } from './src/main/db/index.ts';
import fs from 'node:fs';
import path from 'node:path';

describe('ConnectionManager Factory Suite', () => {
  const manager = ConnectionManager.getInstance();
  const testDb = path.join(process.cwd(), 'factory_test.db');

  after(async () => {
    await manager.shutdown();
    if (fs.existsSync(testDb)) {
      fs.unlinkSync(testDb);
    }
  });

  test('1. Connect via Factory to SQLite', async () => {
    const connResult = await manager.connect({
      id: 'conn-prod-1',
      name: 'Production Test SQLite',
      type: 'sqlite',
      filePath: testDb,
    });

    assert.strictEqual(connResult.success, true);
    assert.strictEqual(connResult.data?.connectionId, 'conn-prod-1');
  });

  test('2. Execute DDL and DML Queries via Manager', async () => {
    // Create Table
    const ddl = await manager.executeQuery('conn-prod-1', `
      CREATE TABLE orders (
        order_id INTEGER PRIMARY KEY,
        customer TEXT NOT NULL,
        amount REAL NOT NULL
      )
    `);
    assert.strictEqual(ddl.success, true);

    // Insert Record
    const insert = await manager.executeQuery(
      'conn-prod-1',
      'INSERT INTO orders (customer, amount) VALUES (?, ?)',
      ['Deepak', 1499.50]
    );
    assert.strictEqual(insert.success, true);
    assert.strictEqual(insert.data?.rowCount, 1);

    // Select Record
    const select = await manager.executeQuery(
      'conn-prod-1',
      'SELECT customer, amount FROM orders WHERE order_id = 1'
    );
    assert.strictEqual(select.success, true);
    assert.strictEqual(select.data?.rows[0].customer, 'Deepak');
    assert.strictEqual(select.data?.rows[0].amount, 1499.50);
  });

  test('3. Schema Introspection via Manager', async () => {
    const schemaRes = await manager.getSchema('conn-prod-1');
    assert.strictEqual(schemaRes.success, true);
    assert.strictEqual(schemaRes.data?.tables[0].name, 'orders');
  });

  test('4. Safe Error Handling for non-existent connection', async () => {
    const invalidRes = await manager.executeQuery('invalid-id', 'SELECT 1');
    assert.strictEqual(invalidRes.success, false);
    assert.ok(invalidRes.error?.includes('No active connection found'));
  });

  test('5. Graceful Disconnect', async () => {
    const disResult = await manager.disconnect('conn-prod-1');
    assert.strictEqual(disResult.success, true);
  });
});
