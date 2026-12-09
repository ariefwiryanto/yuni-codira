const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'yuni.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS chats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    user_label TEXT DEFAULT 'Anonim',
    created_at TEXT DEFAULT (datetime('now','localtime')),
    updated_at TEXT DEFAULT (datetime('now','localtime')),
    status TEXT DEFAULT 'aktif'
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id INTEGER NOT NULL REFERENCES chats(id),
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT UNIQUE NOT NULL,
    user_label TEXT,
    plan TEXT NOT NULL,
    amount INTEGER NOT NULL,
    method TEXT DEFAULT '',
    status TEXT DEFAULT 'pending',
    snap_token TEXT,
    midtrans_data TEXT,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    updated_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS affiliates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT,
    code TEXT UNIQUE NOT NULL,
    rate INTEGER DEFAULT 20,
    status TEXT DEFAULT 'aktif',
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS referrals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    affiliate_id INTEGER NOT NULL REFERENCES affiliates(id),
    payment_id INTEGER REFERENCES payments(id),
    commission INTEGER DEFAULT 0,
    status TEXT DEFAULT 'pending',
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS knowledge (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT DEFAULT 'Panduan Konsultasi',
    content TEXT NOT NULL,
    tags TEXT DEFAULT '',
    file_name TEXT,
    file_path TEXT,
    created_at TEXT DEFAULT (datetime('now','localtime')),
    updated_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS visitors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    visitor_id TEXT NOT NULL,
    page TEXT DEFAULT '/',
    user_agent TEXT,
    ip TEXT,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT UNIQUE NOT NULL,
    name TEXT DEFAULT '',
    email TEXT DEFAULT '',
    picture TEXT DEFAULT '',
    status TEXT DEFAULT 'aktif',
    created_at TEXT DEFAULT (datetime('now','localtime')),
    last_login TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_visitors_date ON visitors(created_at);

  CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id);
  CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
  CREATE INDEX IF NOT EXISTS idx_users_userid ON users(user_id);
`);

try { db.exec('ALTER TABLE knowledge ADD COLUMN file_name TEXT'); } catch (e) {}
try { db.exec('ALTER TABLE knowledge ADD COLUMN file_path TEXT'); } catch (e) {}
try { db.exec('ALTER TABLE users ADD COLUMN bonus_replies INTEGER DEFAULT 0'); } catch (e) {}
try { db.exec('ALTER TABLE chats ADD COLUMN rating INTEGER DEFAULT NULL'); } catch (e) {}

try { db.exec("INSERT OR IGNORE INTO site_settings (key, value) VALUES ('audio_enabled', '1')"); } catch (e) {}

db.exec(`CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT,
  message_text TEXT,
  reason TEXT DEFAULT '',
  status TEXT DEFAULT 'baru',
  created_at TEXT DEFAULT (datetime('now','localtime'))
)`);

module.exports = db;
