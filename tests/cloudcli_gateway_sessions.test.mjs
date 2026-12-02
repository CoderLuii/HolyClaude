import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { SessionStore } from '../scripts/holyclaude-cloudcli-sessions.mjs';

test('password rotation is atomic and invalidates in-flight login, refresh, and existing sessions', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT, password_hash TEXT, is_active INTEGER);
    CREATE TABLE app_config(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO users VALUES(7,'fixture','old-hash',1)`);
  const store = new SessionStore(db);
  const snapshot = store.account('fixture');
  const token = store.issue(snapshot, 'private-jwt');
  assert.equal(store.resolve(token).upstream_token, 'private-jwt');
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM holyclaude_sessions').all()).includes(token));
  db.exec("CREATE TRIGGER fail_rotate BEFORE INSERT ON app_config BEGIN SELECT RAISE(ABORT,'fault'); END");
  assert.throws(() => store.rotate(token, 'old-hash', 'new-hash'), /fault/);
  assert.equal(store.account('fixture').password_hash, 'old-hash');
  assert.ok(store.resolve(token));
  db.exec('DROP TRIGGER fail_rotate');
  assert.equal(store.rotate(token, 'old-hash', 'new-hash'), true);
  assert.equal(store.account('fixture').password_hash, 'new-hash');
  assert.equal(store.resolve(token), undefined);
  assert.equal(store.issue(snapshot, 'stale-jwt'), null);
  assert.equal(store.refresh(token, 'stale-jwt'), false);
  db.close();
});

test('session listing hides credentials, targeted revoke checks ownership, and inactive users are rejected', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT, password_hash TEXT, is_active INTEGER);
    CREATE TABLE app_config(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO users VALUES(1,'first','one',1),(2,'second','two',1)`);
  const store = new SessionStore(db);
  const current = store.issue(store.account('first'), 'private-one');
  const other = store.issue(store.account('second'), 'private-two');
  const [session] = store.list(other);
  assert.ok(session.current);
  assert.equal(store.revoke(current, session.id), false);
  assert.ok(store.resolve(other));
  assert.equal(store.revoke(other, session.id), true);
  assert.equal(store.resolve(other), undefined);
  db.exec('UPDATE users SET is_active=0 WHERE id=1');
  assert.equal(store.resolve(current), undefined);
  db.close();
});
