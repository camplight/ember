// store.mjs — where the public fire is kept. Every write is a compare-and-swap on the revision.
import fs from 'node:fs';
import path from 'node:path';

/** SQLite store. The revision check holds across processes that share the file. */
class SqliteStore {
  constructor(file, Database) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new Database(file);
    this.db.exec(
      'PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS hearth (id INTEGER PRIMARY KEY CHECK (id = 1), rev INTEGER NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL)',
    );
    this.kind = 'sqlite';
  }
  load() {
    const r = this.db.prepare('SELECT rev, data FROM hearth WHERE id = 1').get();
    return r ? { rev: Number(r.rev), world: JSON.parse(r.data) } : { rev: 0, world: null };
  }
  commit(expected, world, now) {
    const data = JSON.stringify(world);
    if (expected === 0) {
      const r = this.db
        .prepare('INSERT INTO hearth (id, rev, data, at) VALUES (1, 1, ?, ?) ON CONFLICT(id) DO NOTHING')
        .run(data, now);
      return Number(r.changes) === 1 ? 1 : false;
    }
    const r = this.db
      .prepare('UPDATE hearth SET rev = rev + 1, data = ?, at = ? WHERE id = 1 AND rev = ?')
      .run(data, now, expected);
    return Number(r.changes) === 1 ? expected + 1 : false;
  }
  close() {
    this.db.close();
  }
}
/** One JSON file, replaced atomically. For a single process, or Node without node:sqlite. */
class FileStore {
  constructor(file) {
    this.file = file;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.kind = 'file';
  }
  load() {
    try {
      const j = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return { rev: j.rev, world: j.world };
    } catch {
      return { rev: 0, world: null };
    }
  }
  commit(expected, world, now) {
    if (this.load().rev !== expected) return false;
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ rev: expected + 1, at: now, world }));
    fs.renameSync(tmp, this.file);
    return expected + 1;
  }
  close() {}
}
export async function openStore(dir, prefer = process.env.EMBER_STORE || 'sqlite') {
  if (prefer !== 'file') {
    try {
      const { DatabaseSync } = await import('node:sqlite');
      return new SqliteStore(path.join(dir, 'ember.db'), DatabaseSync);
    } catch {
      /* older Node: use the file store */
    }
  }
  return new FileStore(path.join(dir, 'ember.json'));
}
export { FileStore };
