import { createHash, randomBytes, randomUUID } from 'node:crypto';

const lifetime = 7 * 24 * 60 * 60 * 1000;
const digest = value => createHash('sha256').update(value).digest('hex');

export class SessionStore {
  constructor(database) {
    this.db = database;
    this.db.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS holyclaude_sessions (
        id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, user_id INTEGER NOT NULL,
        generation TEXT NOT NULL, upstream_token TEXT NOT NULL, expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS holyclaude_session_users ON holyclaude_sessions(user_id)`);
  }

  transaction(operation) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  account(username) {
    return this.db.prepare(`SELECT id, username, password_hash,
      COALESCE((SELECT value FROM app_config WHERE key='auth_token_generation'),'') AS generation
      FROM users WHERE username=? AND is_active=1`).get(username);
  }

  issue(snapshot, upstreamToken) {
    return this.transaction(() => {
      const active = this.account(snapshot.username);
      if (!active || active.id !== snapshot.id || active.password_hash !== snapshot.password_hash ||
          active.generation !== snapshot.generation) return null;
      const token = 'hc1.session.' + randomBytes(32).toString('base64url');
      const now = Date.now();
      this.db.prepare('DELETE FROM holyclaude_sessions WHERE expires_at<=?').run(now);
      this.db.prepare(`INSERT INTO holyclaude_sessions
        (id, token_hash, user_id, generation, upstream_token, expires_at, created_at)
        VALUES(?,?,?,?,?,?,?)`).run(randomUUID(), digest(token), active.id, active.generation,
        upstreamToken, now + lifetime, now);
      return token;
    });
  }

  resolve(token) {
    if (typeof token !== 'string' || !/^hc1\.session\.[\w-]{43}$/.test(token)) return undefined;
    return this.db.prepare(`SELECT s.*,u.username FROM holyclaude_sessions s
      JOIN users u ON u.id=s.user_id WHERE u.is_active=1 AND s.token_hash=? AND s.expires_at>?
      AND s.generation=COALESCE((SELECT value FROM app_config WHERE key='auth_token_generation'),'')`)
      .get(digest(token), Date.now());
  }

  list(token) {
    const session = this.resolve(token);
    if (!session) return [];
    return this.db.prepare(`SELECT id,created_at,expires_at FROM holyclaude_sessions
      WHERE user_id=? AND generation=? AND expires_at>? ORDER BY created_at DESC`)
      .all(session.user_id, session.generation, Date.now())
      .map(row => ({ ...row, current: row.id === session.id }));
  }

  revoke(token, id) {
    return this.transaction(() => {
      const session = this.resolve(token);
      if (!session) return false;
      return this.db.prepare('DELETE FROM holyclaude_sessions WHERE id=? AND user_id=?')
        .run(id, session.user_id).changes === 1;
    });
  }

  refresh(token, upstreamToken) {
    return this.transaction(() => {
      const session = this.resolve(token);
      if (!session) return false;
      this.db.prepare('UPDATE holyclaude_sessions SET upstream_token=?, expires_at=? WHERE id=?')
        .run(upstreamToken, Date.now() + lifetime, session.id);
      return true;
    });
  }

  rotate(token, previousHash, nextHash) {
    return this.transaction(() => {
      const session = this.resolve(token);
      if (!session) return false;
      const update = this.db.prepare('UPDATE users SET password_hash=? WHERE id=? AND is_active=1 AND password_hash=?')
        .run(nextHash, session.user_id, previousHash);
      if (!update.changes) return false;
      // Preserve the historical single-account generation and its rollback contract.
      this.db.prepare(`INSERT INTO app_config(key,value) VALUES('auth_token_generation',?)
        ON CONFLICT(key) DO UPDATE SET value=excluded.value`).run(randomUUID());
      this.db.exec('DELETE FROM holyclaude_sessions');
      return true;
    });
  }
}
