// server.js — سيرفر الكمبيوتر المركزي لنظام شبكات الإنترنت (النسخة النهائية مع المحادثات والسينما وحرب الأبراج)
// التشغيل: npm install ثم npm start
// يتطلب Node.js الإصدار 22.5.0 أو أحدث (لدعم node:sqlite)

const express = require('express');
const cors = require('cors');
const { DatabaseSync } = require('node:sqlite');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const os = require('os');

const PORT = process.env.PORT || 4100;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const API_SECRET_KEY = process.env.API_SECRET_KEY || 'NetMaster_Secure_Key_2026';

const db = new DatabaseSync(path.join(DATA_DIR, 'isp.db'));
db.exec('PRAGMA journal_mode = WAL;');

function prep(sql) {
  const stmt = db.prepare(sql);
  return {
    get: (...args) => stmt.get(...args),
    all: (...args) => stmt.all(...args),
    run: (...args) => stmt.run(...args),
  };
}

// ===================== المخطط الكامل =====================
db.exec(`
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, full_name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin', phone TEXT, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS packages (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, price REAL NOT NULL DEFAULT 0, upload_limit TEXT, download_limit TEXT, validity_days INTEGER NOT NULL DEFAULT 30, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS networks (id INTEGER PRIMARY KEY AUTOINCREMENT, network_code TEXT, network_name TEXT NOT NULL, owner_name TEXT, owner_phone TEXT, address TEXT, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS main_devices (id INTEGER PRIMARY KEY AUTOINCREMENT, device_name TEXT NOT NULL, device_type TEXT, ip_address TEXT, mac_address TEXT, location_desc TEXT, latitude TEXT, longitude TEXT, status TEXT NOT NULL DEFAULT 'online', created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS antennas (id INTEGER PRIMARY KEY AUTOINCREMENT, main_device_id INTEGER, antenna_name TEXT NOT NULL, model TEXT, ip_address TEXT, ssid TEXT, frequency TEXT, latitude TEXT, longitude TEXT, status TEXT NOT NULL DEFAULT 'online', created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS modems (id INTEGER PRIMARY KEY AUTOINCREMENT, modem_name TEXT NOT NULL, antenna_id INTEGER, model TEXT, ip_address TEXT, mac_address TEXT, pppoe_user TEXT, location TEXT, latitude TEXT, longitude TEXT, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS subscribers (id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT NOT NULL, phone TEXT, id_number TEXT, package_id INTEGER, package_name TEXT, price REAL NOT NULL DEFAULT 0, modem_id INTEGER, modem_name TEXT, subscription_date TEXT, expiry_date TEXT, status TEXT NOT NULL DEFAULT 'active', notes TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS vouchers (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, package_id INTEGER, package_name TEXT, price REAL NOT NULL DEFAULT 0, validity_days INTEGER NOT NULL DEFAULT 30, status TEXT NOT NULL DEFAULT 'active', batch_number TEXT, used_by_subscriber_id INTEGER, used_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS wallets (id INTEGER PRIMARY KEY AUTOINCREMENT, wallet_name TEXT NOT NULL, wallet_code TEXT, opening_balance REAL NOT NULL DEFAULT 0, balance REAL NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sales (id INTEGER PRIMARY KEY AUTOINCREMENT, phone_number TEXT, voucher_code TEXT, package_id INTEGER, package_name TEXT, amount_paid REAL NOT NULL DEFAULT 0, wallet_id INTEGER, wallet_name TEXT, transaction_id TEXT, notes TEXT, sale_date TEXT NOT NULL DEFAULT (datetime('now')), created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_id INTEGER, subscriber_name TEXT, issue_type TEXT NOT NULL, priority TEXT NOT NULL DEFAULT 'متوسطة', description TEXT, assigned_tech TEXT, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS deposits (id INTEGER PRIMARY KEY AUTOINCREMENT, provider_name TEXT NOT NULL, amount REAL NOT NULL DEFAULT 0, notes TEXT, deposit_date TEXT NOT NULL DEFAULT (datetime('now')), created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, action TEXT NOT NULL, details TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sync_changes (seq INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT NOT NULL, row_id INTEGER NOT NULL, op TEXT NOT NULL, data TEXT, origin TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_sync_seq ON sync_changes(seq);
CREATE TABLE IF NOT EXISTS ip_rules (id INTEGER PRIMARY KEY AUTOINCREMENT, ip TEXT NOT NULL, rule TEXT NOT NULL DEFAULT 'block', reason TEXT, expires_at TEXT, hits INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1, created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_ip_rules_ip ON ip_rules(ip);
CREATE TABLE IF NOT EXISTS ip_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, ip TEXT NOT NULL, path TEXT, method TEXT, status INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_ip_attempts_ip ON ip_attempts(ip);
CREATE TABLE IF NOT EXISTS devices (device_id TEXT PRIMARY KEY, device_name TEXT, last_seq INTEGER NOT NULL DEFAULT 0, last_seen TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')));

-- ===== المحادثات المباشرة =====
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_key TEXT NOT NULL,
  receiver_key TEXT NOT NULL,
  sender_name TEXT DEFAULT '',
  message_type TEXT NOT NULL DEFAULT 'text',
  message TEXT NOT NULL DEFAULT '',
  file_path TEXT DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  deleted_for_everyone INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_chat_pair ON chat_messages(sender_key, receiver_key, id);

-- ===== السينما المجانية وحرب الأبراج الحية =====
CREATE TABLE IF NOT EXISTS media_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'movies',
  quality TEXT NOT NULL DEFAULT 'HD',
  duration TEXT DEFAULT '',
  description TEXT DEFAULT '',
  stream_url TEXT NOT NULL,
  is_free INTEGER NOT NULL DEFAULT 1,
  views INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS game_rooms (
  room_code TEXT PRIMARY KEY,
  host_name TEXT NOT NULL,
  guest_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'waiting',
  winner_name TEXT NOT NULL DEFAULT '',
  state_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS game_scores (
  player_name TEXT PRIMARY KEY,
  wins INTEGER NOT NULL DEFAULT 0,
  points INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

const SYNC_TABLES = ['users','packages','networks','main_devices','antennas','modems','subscribers','vouchers','wallets','sales','tickets','deposits'];
for (const t of SYNC_TABLES) {
  const cols = db.prepare(`PRAGMA table_info(${t})`).all();
  const names = cols.map((c) => c.name);
  if (!names.includes('updated_at')) db.exec(`ALTER TABLE ${t} ADD COLUMN updated_at TEXT`);
  if (!names.includes('dirty')) db.exec(`ALTER TABLE ${t} ADD COLUMN dirty INTEGER NOT NULL DEFAULT 0`);
}

const USER_EXTRA_COLS = {
  email: 'TEXT',
  job_title: 'TEXT',
  bio: 'TEXT',
  serial: 'TEXT',
  biometric_enabled: 'INTEGER NOT NULL DEFAULT 0',
  face_enabled: 'INTEGER NOT NULL DEFAULT 0',
  pin: 'TEXT',
};
const existingUserCols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
for (const [colName, colDef] of Object.entries(USER_EXTRA_COLS)) {
  if (!existingUserCols.includes(colName)) db.exec(`ALTER TABLE users ADD COLUMN ${colName} ${colDef}`);
}

const existingChatCols = db.prepare('PRAGMA table_info(chat_messages)').all().map((c) => c.name);
if (!existingChatCols.includes('deleted_for_everyone')) {
  db.exec('ALTER TABLE chat_messages ADD COLUMN deleted_for_everyone INTEGER NOT NULL DEFAULT 0');
}

function filterValidColumns(t, obj) {
  const cols = db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (cols.includes(k) && v !== undefined) out[k] = typeof v === 'boolean' ? (v ? 1 : 0) : v;
  }
  return out;
}

const TABLES = ['users', 'packages', 'networks', 'main_devices', 'antennas', 'modems', 'subscribers', 'vouchers', 'wallets', 'sales', 'tickets', 'deposits', 'audit_log'];
const hashPassword = (pwd) => crypto.createHash('sha256').update(`isp::${String(pwd).trim()}`).digest('hex');

function logChange(tbl, rowId, op, data, origin) {
  prep('INSERT INTO sync_changes (tbl, row_id, op, data, origin) VALUES (?,?,?,?,?)').run(tbl, rowId, op, data ? JSON.stringify(data) : null, origin || null);
}

const userCount = prep('SELECT COUNT(*) AS c FROM users').get().c;
if (userCount === 0) {
  prep('INSERT INTO users (username, password_hash, full_name, role, is_active) VALUES (?,?,?,?,1)').run('admin', hashPassword('admin'), 'مدير النظام', 'admin');
  prep("INSERT INTO packages (name, price, upload_limit, download_limit, validity_days) VALUES ('باقة 1 ميجا — شهري', 3000, '512 Kbps', '1 Mbps', 30)").run();
  prep("INSERT INTO wallets (wallet_name, wallet_code, opening_balance, balance) VALUES ('المحفظة الرئيسية','MAIN',0,0)").run();
}

const mediaCount = prep('SELECT COUNT(*) AS c FROM media_items').get().c;
if (mediaCount === 0) {
  const seedMedia = [
    ['رحلة الفضاء والنجوم (وثائقي مجاني)', 'docs', 'FHD 1080p', '48 د', 'فيلم وثائقي مجاني لمشتركي الشبكة حول استكشاف الفضاء.', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'],
    ['مغامرات الغابة الرقمية (أفلام)', 'movies', 'HD 720p', '1س 25د', 'فيلم مغامرات وتشويق متاح مجاناً عبر استراحة الشبكة.', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4'],
    ['حكايات الأبطال الصغار (مسلسلات وأطفال)', 'kids', 'HD 720p', '24 د', 'حلقة عائلية ممتعة للأطفال بدون إعلانات مزعجة.', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4'],
    ['أسرار المحيطات العميقة (مسلسلات)', 'series', 'FHD 1080p', '42 د', 'سلسلة وثائقية درامية عن الكائنات البحرية.', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4'],
  ];
  for (const item of seedMedia) {
    prep('INSERT INTO media_items (title, category, quality, duration, description, stream_url, is_free) VALUES (?,?,?,?,?,?,1)').run(...item);
  }
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use((req, res, next) => { res.setHeader('X-Powered-By', 'ISP-Billing-Server'); next(); });

// ===================== حظر العناوين =====================
const MAX_ATTEMPTS = 3;
const AUTO_BLOCK_MIN = 30;

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  let ip = fwd ? String(fwd).split(',')[0].trim() : (req.socket.remoteAddress || '');
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  return ip || 'unknown';
}

function activeRule(ip) {
  const rows = prep('SELECT * FROM ip_rules WHERE ip = ? AND is_active = 1 ORDER BY id DESC').all(ip);
  for (const r of rows) {
    if (r.rule === 'allow') return r;
    if (r.rule === 'temp' && r.expires_at && new Date(r.expires_at).getTime() < Date.now()) continue;
    return r;
  }
  return null;
}

app.use((req, res, next) => {
  const ip = clientIp(req);
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'unknown') return next();
  if (req.path.startsWith('/api/security/')) return next();
  if (req.path === '/' || req.path === '/health') return next();

  const rule = activeRule(ip);
  if (rule && rule.rule !== 'allow') {
    prep('UPDATE ip_rules SET hits = hits + 1 WHERE id = ?').run(rule.id);
    prep('INSERT INTO ip_attempts (ip, path, method, status) VALUES (?,?,?,403)').run(ip, req.path, req.method);
    return res.status(403).json({ ok: false, blocked: true, error: 'عنوانك محظور', reason: rule.reason || 'حظر إداري' });
  }
  next();
});

function registerFailure(ip, pathName, reason) {
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip === 'unknown') return;
  prep('INSERT INTO ip_attempts (ip, path, method, status) VALUES (?,?,?,401)').run(ip, pathName, 'POST');
  const since = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const n = prep("SELECT COUNT(*) AS c FROM ip_attempts WHERE ip = ? AND status = 401 AND created_at >= ?").get(ip, since).c;
  if (n >= MAX_ATTEMPTS && !activeRule(ip)) {
    const exp = new Date(Date.now() + AUTO_BLOCK_MIN * 60 * 1000).toISOString();
    prep("INSERT INTO ip_rules (ip, rule, reason, expires_at, created_by) VALUES (?,?,?,?,?)").run(ip, 'temp', `حظر تلقائي: ${n} محاولات`, exp, 'system');
  }
}

app.use('/api', (req, res, next) => {
  if (
    req.path === '/login' ||
    req.path === '/security/whoami' ||
    req.path.startsWith('/sync/') ||
    req.path.startsWith('/chat/') ||
    req.path === '/media' ||
    req.path.startsWith('/media/') ||
    req.path.startsWith('/game/')
  ) {
    return next();
  }
  const providedKey = req.headers['x-api-key'];
  if (providedKey && providedKey !== API_SECRET_KEY) {
    return res.status(401).json({ ok: false, error: 'غير مصرح لك بالوصول (API Key غير صحيح)' });
  }
  next();
});

app.get('/', (req, res) => {
  res.json({ ok: true, name: 'ISP Billing Server', version: '1.1.0', tables: TABLES, now: new Date().toISOString() });
});

app.post('/api/login', (req, res) => {
  const ip = clientIp(req);
  const { username, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE username = ? AND is_active = 1').get(String(username || '').trim());
  if (!u || u.password_hash !== hashPassword(password)) {
    registerFailure(ip, '/api/login', 'كلمة مرور خاطئة');
    const nowBlocked = !!activeRule(ip);
    return res.status(401).json({ ok: false, error: nowBlocked ? 'تم حظر عنوانك مؤقتاً بعد تكرار المحاولات الفاشلة' : 'اسم المستخدم أو كلمة المرور غير صحيحة', blocked: nowBlocked });
  }
  try { prep('DELETE FROM ip_attempts WHERE ip = ? AND status = 401').run(ip); } catch (_) {}
  res.json({ ok: true, user: { id: u.id, username: u.username, full_name: u.full_name, role: u.role } });
});

app.get('/api/stats/summary', (req, res) => {
  const c = (sql) => prep(sql).get().c;
  res.json({
    ok: true,
    stats: {
      subscribers: c('SELECT COUNT(*) AS c FROM subscribers'),
      active: c("SELECT COUNT(*) AS c FROM subscribers WHERE status='active'"),
      expired: c("SELECT COUNT(*) AS c FROM subscribers WHERE status='expired'"),
      packages: c('SELECT COUNT(*) AS c FROM packages'),
      modems: c('SELECT COUNT(*) AS c FROM modems'),
      vouchers: c('SELECT COUNT(*) AS c FROM vouchers'),
      vouchersActive: c("SELECT COUNT(*) AS c FROM vouchers WHERE status='active'"),
      ticketsOpen: c("SELECT COUNT(*) AS c FROM tickets WHERE status='open'"),
    },
    salesTotal: prep('SELECT COALESCE(SUM(amount_paid),0) AS t FROM sales').get().t,
  });
});

app.get('/api/sync/pull', (req, res) => {
  const since = Number(req.query.since || 0);
  const device = req.query.device || null;
  const limit = Math.min(Number(req.query.limit || 1000), 5000);
  const rows = db.prepare('SELECT * FROM sync_changes WHERE seq > ? ORDER BY seq ASC LIMIT ?').all(since, limit);
  const maxSeq = prep('SELECT COALESCE(MAX(seq),0) AS m FROM sync_changes').get().m;
  if (device) {
    prep(`INSERT INTO devices (device_id, last_seq, last_seen) VALUES (?,?,datetime('now')) ON CONFLICT(device_id) DO UPDATE SET last_seq=excluded.last_seq, last_seen=datetime('now')`).run(device, maxSeq);
  }
  res.json({
    ok: true,
    changes: rows.map((r) => ({ seq: r.seq, table: r.tbl, id: r.row_id, op: r.op, data: r.data ? JSON.parse(r.data) : null, origin: r.origin })),
    lastSeq: maxSeq,
    hasMore: rows.length === limit,
  });
});

app.post('/api/sync/push', (req, res) => {
  const { device, changes } = req.body || {};
  if (!Array.isArray(changes)) return res.status(400).json({ ok: false, error: 'changes مطلوبة' });

  const results = [];
  for (const ch of changes) {
    const t = ch.table;
    if (!TABLES.includes(t)) continue;
    try {
      if (ch.op === 'delete') {
        prep(`DELETE FROM ${t} WHERE id = ?`).run(ch.id);
        logChange(t, ch.id, 'delete', null, device);
        results.push({ table: t, id: ch.id, ok: true });
      } else {
        const cleanData = filterValidColumns(t, ch.data || {});
        let existing = ch.id !== undefined && ch.id !== null ? prep(`SELECT id FROM ${t} WHERE id = ?`).get(ch.id) : null;
        if (!existing && t === 'users' && cleanData.username) existing = prep(`SELECT id FROM users WHERE username = ?`).get(String(cleanData.username).trim());

        let row;
        if (existing) {
          row = updateRow(t, existing.id, cleanData, device);
        } else {
          const keys = Object.keys(cleanData).filter((k) => cleanData[k] !== undefined);
          if (keys.length === 0) continue;
          const hasId = ch.id !== undefined && ch.id !== null && !keys.includes('id');
          const cols = hasId ? ['id', ...keys] : keys;
          const vals = hasId ? [ch.id, ...keys.map((k) => cleanData[k])] : keys.map((k) => cleanData[k]);
          const info = prep(`INSERT INTO ${t} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...vals);
          const targetId = hasId ? ch.id : info.lastInsertRowid;
          row = prep(`SELECT * FROM ${t} WHERE id = ?`).get(targetId);
          logChange(t, row.id, 'upsert', row, device);
        }
        results.push({ table: t, id: ch.id ?? row?.id, ok: true, serverRow: row });
      }
    } catch (e) {
      results.push({ table: t, id: ch.id, ok: false, error: e.message });
    }
  }
  const maxSeq = prep('SELECT COALESCE(MAX(seq),0) AS m FROM sync_changes').get().m;
  res.json({ ok: true, results, lastSeq: maxSeq });
});

app.get('/api/sync/devices', (req, res) => {
  res.json({ ok: true, devices: prep('SELECT * FROM devices ORDER BY last_seen DESC').all() });
});

app.get('/api/security/blocked', (req, res) => {
  const rows = prep('SELECT * FROM ip_rules WHERE is_active = 1 ORDER BY id DESC').all();
  res.json({ ok: true, rows });
});

app.post('/api/security/block', (req, res) => {
  const { ip, rule, reason, minutes, created_by } = req.body || {};
  if (!ip) return res.status(400).json({ ok: false, error: 'العنوان مطلوب' });
  const kind = ['block', 'temp', 'allow'].includes(rule) ? rule : 'block';
  const expires = kind === 'temp' && minutes ? new Date(Date.now() + Number(minutes) * 60 * 1000).toISOString() : null;
  const info = prep('INSERT INTO ip_rules (ip, rule, reason, expires_at, created_by) VALUES (?,?,?,?,?)').run(String(ip).trim(), kind, reason || '', expires, created_by || clientIp(req));
  prep('INSERT INTO audit_log (username, action, details) VALUES (?,?,?)').run(created_by || 'server', 'حظر IP', `${ip} — ${kind} — ${reason || ''}`);
  res.json({ ok: true, id: info.lastInsertRowid, expires_at: expires });
});

app.post('/api/security/unblock', (req, res) => {
  const { ip, id } = req.body || {};
  if (id) {
    prep('UPDATE ip_rules SET is_active = 0 WHERE id = ?').run(Number(id));
  } else if (ip) {
    prep('UPDATE ip_rules SET is_active = 0 WHERE ip = ?').run(String(ip).trim());
    prep('DELETE FROM ip_attempts WHERE ip = ?').run(String(ip).trim());
  } else {
    return res.status(400).json({ ok: false, error: 'أدخل العنوان أو رقم القاعدة' });
  }
  res.json({ ok: true });
});

app.get('/api/security/attempts', (req, res) => {
  const rows = prep('SELECT * FROM ip_attempts ORDER BY id DESC LIMIT 200').all();
  const failed = prep('SELECT ip, COUNT(*) AS n FROM ip_attempts WHERE status = 401 GROUP BY ip ORDER BY n DESC LIMIT 20').all();
  res.json({ ok: true, rows, top: failed });
});

app.get('/api/security/whoami', (req, res) => {
  res.json({ ok: true, ip: clientIp(req), blocked: !!activeRule(clientIp(req)) });
});

// ===================== المحادثات المباشرة =====================
app.get('/api/chat/messages', (req, res) => {
  const peerKey = String(req.query.peer_key || '').trim();
  const meKey = String(req.query.me_key || '').trim();
  const afterId = Number(req.query.after_id || 0);

  if (!peerKey) return res.status(400).json({ ok: false, error: 'peer_key مطلوب' });

  let rows;
  if (meKey) {
    rows = prep(`
      SELECT * FROM chat_messages
      WHERE (id > ? OR deleted_for_everyone = 1)
        AND ((sender_key = ? AND receiver_key = ?) OR (sender_key = ? AND receiver_key = ?))
      ORDER BY id ASC LIMIT 500
    `).all(afterId, meKey, peerKey, peerKey, meKey);
  } else {
    rows = prep(`
      SELECT * FROM chat_messages
      WHERE (id > ? OR deleted_for_everyone = 1)
        AND (sender_key = ? OR receiver_key = ?)
      ORDER BY id ASC LIMIT 500
    `).all(afterId, peerKey, peerKey);
  }
  res.json({ ok: true, messages: rows });
});

app.post('/api/chat/send', (req, res) => {
  const { sender_key, receiver_key, sender_name, message_type, message, file_path, created_at } = req.body || {};
  const sKey = String(sender_key || '').trim();
  const rKey = String(receiver_key || '').trim();
  const msgType = String(message_type || 'text').trim();
  const text = String(message || '').trim();
  const fPath = String(file_path || '').trim();

  if (!rKey || (!text && !fPath)) {
    return res.status(400).json({ ok: false, error: 'receiver_key ومحتوى الرسالة مطلوبان' });
  }

  const finalTime = created_at ? String(created_at).trim() : new Date().toISOString();

  const info = prep(`
    INSERT INTO chat_messages (sender_key, receiver_key, sender_name, message_type, message, file_path, is_read, deleted_for_everyone, created_at)
    VALUES (?,?,?,?,?,?,0,0,?)
  `).run(sKey || 'device:unknown', rKey, String(sender_name || '').trim(), msgType, text, fPath, finalTime);

  const row = prep('SELECT * FROM chat_messages WHERE id = ?').get(info.lastInsertRowid);
  res.json({ ok: true, message: row });
});

app.post('/api/chat/delete', (req, res) => {
  const { message_id, server_msg_id, deleted_for_everyone } = req.body || {};
  const mId = Number(server_msg_id || message_id || 0);

  if (!mId) return res.status(400).json({ ok: false, error: 'معرف الرسالة مطلوب' });

  try {
    if (Number(deleted_for_everyone) === 1) {
      prep(`
        UPDATE chat_messages
        SET message = '🚫 تم حذف هذه الرسالة',
            message_type = 'text',
            file_path = '',
            deleted_for_everyone = 1,
            is_read = 1
        WHERE id = ?
      `).run(mId);
    }
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ===================== منصة السينما والمشاهدة المجانية =====================
app.get('/api/media', (req, res) => {
  const cat = String(req.query.category || 'all').trim();
  const q = String(req.query.q || '').trim().toLowerCase();

  let items = cat && cat !== 'all'
    ? prep('SELECT * FROM media_items WHERE category = ? ORDER BY id DESC').all(cat)
    : prep('SELECT * FROM media_items ORDER BY id DESC').all();

  if (q) {
    items = items.filter(
      (m) =>
        String(m.title || '').toLowerCase().includes(q) ||
        String(m.description || '').toLowerCase().includes(q)
    );
  }
  res.json({ ok: true, items });
});

app.post('/api/media', (req, res) => {
  const { title, category, quality, duration, description, stream_url } = req.body || {};
  if (!title || !stream_url) {
    return res.status(400).json({ ok: false, error: 'عنوان العمل ورابط المشاهدة مطلوبان' });
  }
  const info = prep(
    'INSERT INTO media_items (title, category, quality, duration, description, stream_url, is_free) VALUES (?,?,?,?,?,?,1)'
  ).run(
    String(title).trim(),
    String(category || 'movies').trim(),
    String(quality || 'HD').trim(),
    String(duration || '').trim(),
    String(description || '').trim(),
    String(stream_url).trim()
  );
  const row = prep('SELECT * FROM media_items WHERE id = ?').get(info.lastInsertRowid);
  res.json({ ok: true, item: row });
});

app.post('/api/media/:id/view', (req, res) => {
  const id = Number(req.params.id || 0);
  if (!id) return res.status(400).json({ ok: false });
  prep('UPDATE media_items SET views = views + 1 WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ===================== لعبة حرب الأبراج الحية (NetClash Arena) =====================
function createInitialTowers() {
  return [
    { id: 1, name: 'برج النواة الرئيسي', owner: 'neutral', signal: 50, level: 1, shield: false },
    { id: 2, name: 'مقوي الشمال 5G', owner: 'p1', signal: 75, level: 1, shield: false },
    { id: 3, name: 'برج الألياف الأوسط', owner: 'neutral', signal: 60, level: 1, shield: false },
    { id: 4, name: 'مقوي الجنوب السريع', owner: 'p2', signal: 75, level: 1, shield: false },
    { id: 5, name: 'محطة البث الحية', owner: 'neutral', signal: 50, level: 1, shield: false },
  ];
}

function recordWin(winnerName) {
  if (!winnerName) return;
  prep(`
    INSERT INTO game_scores (player_name, wins, points, updated_at)
    VALUES (?, 1, 100, datetime('now'))
    ON CONFLICT(player_name) DO UPDATE SET
      wins = wins + 1,
      points = points + 100,
      updated_at = datetime('now')
  `).run(winnerName);
}

app.get('/api/game/rooms', (req, res) => {
  const rooms = prep("SELECT * FROM game_rooms WHERE status != 'finished' ORDER BY updated_at DESC LIMIT 20").all();
  res.json({
    ok: true,
    rooms: rooms.map((r) => ({
      room_code: r.room_code,
      host_name: r.host_name,
      guest_name: r.guest_name,
      status: r.status,
      winner_name: r.winner_name,
      state: JSON.parse(r.state_json || '{}'),
      updated_at: r.updated_at,
    })),
  });
});

app.post('/api/game/rooms', (req, res) => {
  const playerName = String((req.body || {}).player_name || 'مشترك').trim() || 'مشترك';
  const requestedCode = String((req.body || {}).room_code || '').trim().toUpperCase();
  const roomCode = requestedCode || `CLASH-${Math.floor(1000 + Math.random() * 9000)}`;

  const existing = prep('SELECT * FROM game_rooms WHERE room_code = ?').get(roomCode);
  if (existing) {
    let guest = existing.guest_name;
    let status = existing.status;
    if (!guest && existing.host_name !== playerName) {
      guest = playerName;
      status = 'active';
      prep("UPDATE game_rooms SET guest_name = ?, status = 'active', updated_at = datetime('now') WHERE room_code = ?")
        .run(guest, roomCode);
    }
    const updated = prep('SELECT * FROM game_rooms WHERE room_code = ?').get(roomCode);
    return res.json({
      ok: true,
      room: {
        room_code: updated.room_code,
        host_name: updated.host_name,
        guest_name: updated.guest_name,
        status: updated.status,
        winner_name: updated.winner_name,
        state: JSON.parse(updated.state_json || '{}'),
      },
    });
  }

  const initialState = {
    towers: createInitialTowers(),
    p1Energy: 100,
    p2Energy: 100,
    turn: 'p1',
    round: 1,
    log: [`أنشأ ${playerName} غرفة حرب الأبراج (${roomCode}) — بانتظار انضمام منافس أو بدء اللعب.`],
  };

  prep('INSERT INTO game_rooms (room_code, host_name, status, state_json) VALUES (?,?,?,?)')
    .run(roomCode, playerName, 'waiting', JSON.stringify(initialState));

  res.json({
    ok: true,
    room: {
      room_code: roomCode,
      host_name: playerName,
      guest_name: '',
      status: 'waiting',
      winner_name: '',
      state: initialState,
    },
  });
});

app.post('/api/game/move', (req, res) => {
  const { room_code, player_name, tower_id, action_type } = req.body || {};
  const code = String(room_code || '').trim().toUpperCase();
  const pName = String(player_name || 'مشترك').trim();
  const tId = Number(tower_id || 1);
  const act = String(action_type || 'boost').trim();

  const room = prep('SELECT * FROM game_rooms WHERE room_code = ?').get(code);
  if (!room) return res.status(404).json({ ok: false, error: 'الغرفة غير موجودة' });

  const state = JSON.parse(room.state_json || '{}');
  const towers = Array.isArray(state.towers) ? state.towers : createInitialTowers();
  const isHost = room.host_name === pName;
  const side = isHost ? 'p1' : 'p2';
  const enemySide = side === 'p1' ? 'p2' : 'p1';

  const target = towers.find((t) => Number(t.id) === tId) || towers[0];
  let note = '';

  if (act === 'boost') {
    if (target.owner === side) {
      target.signal = Math.min(100, Number(target.signal || 50) + 25);
      note = `${pName} عزّز إشارة «${target.name}» إلى ${target.signal}%`;
    } else if (target.shield) {
      target.shield = false;
      note = `${pName} كسر جدار الحماية عن «${target.name}»`;
    } else {
      const dmg = 28 * Number(target.level || 1);
      target.signal = Number(target.signal || 50) - dmg;
      if (target.signal <= 0) {
        target.owner = side;
        target.signal = 50;
        target.level = 1;
        note = `🔥 سيطر ${pName} على «${target.name}»!`;
      } else {
        note = `⚡ وجّه ${pName} نبضة بيانات ضد «${target.name}» (الإشارة: ${target.signal}%)`;
      }
    }
  } else if (act === 'upgrade') {
    if (target.owner === side && Number(target.level || 1) < 5) {
      target.level = Number(target.level || 1) + 1;
      target.signal = Math.min(100, Number(target.signal || 50) + 20);
      note = `🚀 رقّى ${pName} برج «${target.name}» إلى المستوى Lv.${target.level}`;
    } else {
      note = `${pName} حاول ترقية برج غير مملوك له.`;
    }
  } else if (act === 'shield') {
    if (target.owner === side) {
      target.shield = true;
      note = `🛡️ فعّل ${pName} جدار الحماية على «${target.name}»`;
    }
  } else if (act === 'jam') {
    const enemyTower = towers.find((t) => t.owner === enemySide);
    if (enemyTower) {
      enemyTower.signal = Math.max(10, Number(enemyTower.signal || 50) - 25);
      note = `📡 شوّش ${pName} على برج الخصم «${enemyTower.name}»`;
    }
  }

  state.towers = towers;
  state.round = Number(state.round || 1) + 1;
  state.log = [note, ...(Array.isArray(state.log) ? state.log : [])].slice(0, 12);

  const p1Count = towers.filter((t) => t.owner === 'p1').length;
  const p2Count = towers.filter((t) => t.owner === 'p2').length;

  let status = room.status === 'waiting' && !isHost ? 'active' : room.status;
  let winnerName = room.winner_name || '';

  if (p1Count >= 4) {
    status = 'finished';
    winnerName = room.host_name;
    recordWin(winnerName);
    state.log = [`🏆 حسم ${winnerName} المعركة بالسيطرة على ${p1Count} أبراج!`, ...state.log].slice(0, 12);
  } else if (p2Count >= 4 && room.guest_name) {
    status = 'finished';
    winnerName = room.guest_name;
    recordWin(winnerName);
    state.log = [`🏆 حسم ${winnerName} المعركة بالسيطرة على ${p2Count} أبراج!`, ...state.log].slice(0, 12);
  }

  prep(`
    UPDATE game_rooms
    SET guest_name = CASE WHEN guest_name = '' AND host_name != ? THEN ? ELSE guest_name END,
        status = ?,
        winner_name = ?,
        state_json = ?,
        updated_at = datetime('now')
    WHERE room_code = ?
  `).run(pName, pName, status, winnerName, JSON.stringify(state), code);

  const updated = prep('SELECT * FROM game_rooms WHERE room_code = ?').get(code);
  res.json({
    ok: true,
    room: {
      room_code: updated.room_code,
      host_name: updated.host_name,
      guest_name: updated.guest_name,
      status: updated.status,
      winner_name: updated.winner_name,
      state,
    },
  });
});

app.get('/api/game/leaderboard', (req, res) => {
  const rows = prep('SELECT * FROM game_scores ORDER BY points DESC, wins DESC LIMIT 15').all();
  res.json({ ok: true, leaders: rows });
});

// ---- CRUD عام لكل الجداول ----
app.get('/api/:table', (req, res) => {
  const t = req.params.table;
  if (!TABLES.includes(t)) return res.status(404).json({ ok: false, error: 'جدول غير معروف' });
  const q = req.query.q;
  let rows;
  if (q) {
    rows = prep(`SELECT * FROM ${t} WHERE CAST(id AS TEXT) LIKE ? ORDER BY id DESC`).all(`%${q}%`);
  } else {
    rows = prep(`SELECT * FROM ${t} ORDER BY id DESC`).all();
  }
  res.json({ ok: true, rows });
});

app.get('/api/:table/:id', (req, res) => {
  const t = req.params.table;
  if (!TABLES.includes(t)) return res.status(404).json({ ok: false, error: 'جدول غير معروف' });
  const row = prep(`SELECT * FROM ${t} WHERE id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ ok: false, error: 'غير موجود' });
  res.json({ ok: true, row });
});

function insertRow(t, body, origin) {
  const cleanBody = filterValidColumns(t, body);
  const keys = Object.keys(cleanBody).filter((k) => k !== 'id');
  if (keys.length === 0) return null;
  const sql = `INSERT INTO ${t} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`;
  const info = prep(sql).run(...keys.map((k) => cleanBody[k]));
  const row = prep(`SELECT * FROM ${t} WHERE id = ?`).get(info.lastInsertRowid);
  logChange(t, row.id, 'upsert', row, origin);
  return row;
}

function updateRow(t, id, body, origin) {
  const cleanBody = filterValidColumns(t, body);
  const keys = Object.keys(cleanBody).filter((k) => k !== 'id');
  if (keys.length === 0) return null;
  const sql = `UPDATE ${t} SET ${keys.map((k) => `${k}=?`).join(',')} WHERE id = ?`;
  prep(sql).run(...keys.map((k) => cleanBody[k]), id);
  const row = prep(`SELECT * FROM ${t} WHERE id = ?`).get(id);
  if (row) logChange(t, row.id, 'upsert', row, origin);
  return row;
}

app.post('/api/:table', (req, res) => {
  const t = req.params.table;
  if (!TABLES.includes(t)) return res.status(404).json({ ok: false, error: 'جدول غير معروف' });
  const row = insertRow(t, req.body || {}, req.headers['x-device-id']);
  if (!row) return res.status(400).json({ ok: false, error: 'لا بيانات' });
  res.json({ ok: true, row });
});

app.put('/api/:table/:id', (req, res) => {
  const t = req.params.table;
  if (!TABLES.includes(t)) return res.status(404).json({ ok: false, error: 'جدول غير معروف' });
  const row = updateRow(t, req.params.id, req.body || {}, req.headers['x-device-id']);
  if (!row) return res.status(404).json({ ok: false, error: 'غير موجود' });
  res.json({ ok: true, row });
});

app.delete('/api/:table/:id', (req, res) => {
  const t = req.params.table;
  if (!TABLES.includes(t)) return res.status(404).json({ ok: false, error: 'جدول غير معروف' });
  prep(`DELETE FROM ${t} WHERE id = ?`).run(req.params.id);
  logChange(t, Number(req.params.id), 'delete', null, req.headers['x-device-id']);
  res.json({ ok: true });
});

app.listen(PORT, '0.0.0.0', () => {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const k of Object.keys(nets)) {
    for (const n of nets[k]) {
      if (n.family === 'IPv4' && !n.internal) ips.push(n.address);
    }
  }
  console.log('\n  ============================================');
  console.log('   سيرفر شبكات الإنترنت يعمل');
  console.log('  ============================================');
  console.log(`   محلياً     : http://localhost:${PORT}`);
  ips.forEach((ip) => console.log(`   الشبكة     : http://${ip}:${PORT}`));
  console.log('\n   الدخول الأول: admin / admin');
  console.log('   قاعدة البيانات: ' + path.join(DATA_DIR, 'isp.db'));
  console.log('');
});
