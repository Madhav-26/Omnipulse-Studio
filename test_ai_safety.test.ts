import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SQLiteDriver } from './src/main/db/drivers/sqlite.ts';
import fs from 'node:fs';
import path from 'node:path';

describe('Zero-Blind-Write AI Simulation Suite', () => {
  const driver = new SQLiteDriver();
  const testDbPath = path.join(process.cwd(), 'ai_safety_test.db');

  before(async () => {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    await driver.connect({
      id: 'ai-test-conn',
      name: 'AI Safety Test DB',
      type: 'sqlite',
      filePath: testDbPath,
    });

    // Create table & seed 2 users
    await driver.query(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        status TEXT,
        credits INTEGER
      )
    `);

    await driver.query(`
      INSERT INTO users (name, status, credits) VALUES 
      ('Rahul', 'INACTIVE', 10),
      ('Simran', 'ACTIVE', 50)
    `);
  });

  after(async () => {
    await driver.disconnect();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  test('1. Dry-run simulation of UPDATE query produces exact visual diff', async () => {
    // Propose an AI query that updates Rahul's credits to 100
    const simResult = await driver.simulateMutation("UPDATE users SET credits = 100 WHERE name = 'Rahul'");

    assert.strictEqual(simResult.simulatedSuccessfully, true);
    assert.strictEqual(simResult.requiresApproval, true);
    assert.strictEqual(simResult.operationType, 'UPDATE');
    assert.strictEqual(simResult.affectedRowCount, 1);
    assert.strictEqual(simResult.diffs.length, 1);

    const diff = simResult.diffs[0];
    assert.strictEqual(diff.oldRow?.credits, 10);
    assert.strictEqual(diff.newRow?.credits, 100);

    // CRITICAL: Verify that the DB was ROLLED BACK and NOT changed!
    const verifyDb = await driver.query("SELECT credits FROM users WHERE name = 'Rahul'");
    assert.strictEqual(verifyDb.rows[0].credits, 10, 'Database must remain untouched during simulation!');
  });

  test('2. Dry-run simulation of DELETE query produces deleted row diff without permanent loss', async () => {
    const simResult = await driver.simulateMutation("DELETE FROM users WHERE status = 'INACTIVE'");

    assert.strictEqual(simResult.simulatedSuccessfully, true);
    assert.strictEqual(simResult.operationType, 'DELETE');
    assert.strictEqual(simResult.affectedRowCount, 1);
    assert.strictEqual(simResult.diffs[0].oldRow?.name, 'Rahul');

    // Verify Rahul still exists in DB
    const verifyDb = await driver.query("SELECT COUNT(*) as count FROM users");
    assert.strictEqual(verifyDb.rows[0].count, 2, 'No rows should be deleted during simulation!');
  });
});
