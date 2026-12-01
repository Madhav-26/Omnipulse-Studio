import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { CredentialManager } from './src/main/security/keychain.ts';
import fs from 'node:fs';
import path from 'node:path';

describe('CredentialManager Security Suite', () => {
  const vaultPath = path.join(process.cwd(), '.credentials.vault');

  before(() => {
    if (fs.existsSync(vaultPath)) fs.unlinkSync(vaultPath);
  });

  after(() => {
    if (fs.existsSync(vaultPath)) fs.unlinkSync(vaultPath);
  });

  test('1. Encrypt and Save Database Password', async () => {
    const rawSecret = 'P@ssw0rd_Super_Secret_2026!';
    await CredentialManager.saveCredential('pg-production-cluster', rawSecret);

    assert.ok(fs.existsSync(vaultPath));
    const vaultContent = fs.readFileSync(vaultPath, 'utf8');
    // Secret must NEVER be stored in plaintext
    assert.strictEqual(vaultContent.includes(rawSecret), false, 'Plaintext passwords must never appear in vault file!');
  });

  test('2. Decrypt and Retrieve Password', async () => {
    const retrieved = await CredentialManager.getCredential('pg-production-cluster');
    assert.strictEqual(retrieved, 'P@ssw0rd_Super_Secret_2026!');
  });

  test('3. Return null for non-existent connection', async () => {
    const nonExistent = await CredentialManager.getCredential('invalid-conn-id');
    assert.strictEqual(nonExistent, null);
  });

  test('4. Delete Credential from Vault', () => {
    CredentialManager.deleteCredential('pg-production-cluster');
    assert.strictEqual(fs.existsSync(vaultPath), true);
  });
});
