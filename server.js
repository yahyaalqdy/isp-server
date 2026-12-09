// server.js — سيرفر الكمبيوتر المركزي لنظام شبكات الإنترنت (النسخة النهائية مع المحادثات والسينما وحرب الأبراج والترخيص)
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
  if (req.path.startsWith('/admin/') || req.path.startsWith('/api/admin/')) return next(); // admin dashboard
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
    req.path.startsWith('/license/') || // ✅ جديد: مسارات الترخيص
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

// ========================================================================
// ============ قسم الترخيص + لوحة التحكم (أضف قبل CRUD العام) ============
// ========================================================================

const LICENSE_SECRET =
  process.env.LICENSE_SECRET || 'CHANGE_THIS_TO_YOUR_PRIVATE_SECRET_KEY_2026';
const LICENSE_VERSION = 'NETMASTER_V3';
const ADMIN_KEY = process.env.ADMIN_KEY || 'ChangeMe_AdminKey_2026';

// ---------- 1) جدول التراخيص ----------
db.exec(`
CREATE TABLE IF NOT EXISTS licenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_code TEXT UNIQUE,
  device_fp TEXT,
  trial_start TEXT NOT NULL,
  activated INTEGER NOT NULL DEFAULT 0,
  is_blocked INTEGER NOT NULL DEFAULT 0,
  activation_code TEXT,
  last_seen TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_license_fp ON licenses(device_fp);
`);

// ---------- 2) توليد كود التفعيل (مطابق لـ license.dart) ----------
function generateLicenseKey(deviceCode) {
  const clean = String(deviceCode || '').trim().toUpperCase();
  if (!clean) return '';
  const hash = (s) => crypto.createHash('sha256').update(s).digest();
  const l1 = hash(`${clean}|${LICENSE_SECRET}|${LICENSE_VERSION}`);
  const l2 = hash(`${l1.toString('hex')}|netmaster|salt`);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 16; i++) {
    code += chars[l2[i % l2.length] % chars.length];
    if ((i + 1) % 4 === 0 && i < 15) code += '-';
  }
  return code;
}

// ============ 3) مسارات الترخيص (يستدعيها license.dart) ============

// تفعيل
app.post('/api/license/activate', (req, res) => {
  const { device_code, activation_code } = req.body || {};
  const code = String(device_code || '').trim().toUpperCase();
  const input = String(activation_code || '').trim().toUpperCase();
  if (!code || !input) {
    return res.status(400).json({ ok: false, error: 'بيانات ناقصة' });
  }

  const expected = generateLicenseKey(code);
  if (input !== expected) {
    return res.status(403).json({ ok: false, error: 'كود تفعيل غير صحيح' });
  }

  const now = new Date().toISOString();
  const existing = prep('SELECT * FROM licenses WHERE device_code = ?').get(code);
  if (existing) {
    if (existing.is_blocked === 1) {
      return res.status(403).json({ ok: false, error: 'الجهاز موقوف' });
    }
    prep(
      'UPDATE licenses SET activated = 1, activation_code = ?, last_seen = ? WHERE device_code = ?'
    ).run(expected, now, code);
  } else {
    prep(
      'INSERT INTO licenses (device_code, trial_start, activated, activation_code, last_seen) VALUES (?,?,?,?,?)'
    ).run(code, now, 1, expected, now);
  }
  prep('INSERT INTO audit_log (username, action, details) VALUES (?,?,?)')
    .run('license_server', 'تفعيل عبر السيرفر', `Device: ${code}`);
  res.json({ ok: true });
});

// حالة الترخيص
app.get('/api/license/status', (req, res) => {
  const code = String(req.query.device_code || '').trim().toUpperCase();
  const fp = String(req.query.device_fp || '').trim();

  let existing = null;
  if (code) existing = prep('SELECT * FROM licenses WHERE device_code = ?').get(code);
  if (!existing && fp) existing = prep('SELECT * FROM licenses WHERE device_fp = ?').get(fp);

  if (existing) {
    prep("UPDATE licenses SET last_seen = datetime('now') WHERE id = ?").run(existing.id);
    return res.json({
      ok: true,
      license: {
        trial_start_at: existing.trial_start,
        is_activated: existing.activated === 1,
        is_blocked: existing.is_blocked === 1,
        activation_code: existing.activation_code || '',
      },
    });
  }

  const now = new Date().toISOString();
  try {
    prep('INSERT INTO licenses (device_code, device_fp, trial_start) VALUES (?,?,?)')
      .run(code || null, fp || null, now);
  } catch (_) {}
  res.json({
    ok: true,
    license: {
      trial_start_at: now,
      is_activated: false,
      is_blocked: false,
    },
  });
});

// نبضة دورية
app.post('/api/license/heartbeat', (req, res) => {
  const { device_code, device_fp, trial_start_at, is_activated } = req.body || {};
  const code = String(device_code || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ ok: false });

  const existing = prep('SELECT id FROM licenses WHERE device_code = ?').get(code);
  if (existing) {
    prep("UPDATE licenses SET last_seen = datetime('now') WHERE id = ?").run(existing.id);
  } else {
    prep(
      "INSERT INTO licenses (device_code, device_fp, trial_start, activated, last_seen) VALUES (?,?,?,?,datetime('now'))"
    ).run(
      code,
      String(device_fp || ''),
      String(trial_start_at || new Date().toISOString()),
      is_activated ? 1 : 0
    );
  }
  res.json({ ok: true });
});

// ============ 4) مسارات لوحة التحكم ============

function requireAdmin(req, res, next) {
  const key = req.headers['x-admin-key'] || req.query.key || '';
  if (String(key) !== ADMIN_KEY) {
    return res.status(401).json({ ok: false, error: 'غير مصرح' });
  }
  next();
}

app.get('/api/admin/licenses/stats', requireAdmin, (req, res) => {
  try {
    const total = prep('SELECT COUNT(*) AS c FROM licenses').get().c;
    const activated = prep('SELECT COUNT(*) AS c FROM licenses WHERE activated = 1').get().c;
    const blocked = prep('SELECT COUNT(*) AS c FROM licenses WHERE is_blocked = 1').get().c;
    const trial = prep('SELECT COUNT(*) AS c FROM licenses WHERE activated = 0 AND is_blocked = 0').get().c;
    const active24h = prep(
      "SELECT COUNT(*) AS c FROM licenses WHERE last_seen >= datetime('now','-24 hours')"
    ).get().c;
    res.json({ ok: true, stats: { total, activated, blocked, trial, active24h } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.get('/api/admin/licenses', requireAdmin, (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, parseInt(req.query.limit, 10) || 20);
    const offset = (page - 1) * limit;
    const q = String(req.query.q || '').trim();
    const filter = String(req.query.filter || 'all');

    const whereParts = ['1=1'];
    const params = [];
    if (q) {
      whereParts.push('(device_code LIKE ? OR device_fp LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like);
    }
    if (filter === 'activated') whereParts.push('activated = 1');
    else if (filter === 'trial') whereParts.push('activated = 0 AND is_blocked = 0');
    else if (filter === 'blocked') whereParts.push('is_blocked = 1');
    const where = whereParts.join(' AND ');

    const total = prep(`SELECT COUNT(*) AS c FROM licenses WHERE ${where}`).get(...params).c;
    const rows = prep(
      `SELECT * FROM licenses WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`
    ).all(...params, limit, offset);

    const nowMs = Date.now();
    const enriched = rows.map((r) => {
      let daysLeft = null;
      let expired = false;
      if (r.trial_start) {
        const startMs = new Date(r.trial_start).getTime();
        const expiryMs = startMs + 10 * 24 * 60 * 60 * 1000;
        const remaining = Math.ceil((expiryMs - nowMs) / (24 * 60 * 60 * 1000));
        daysLeft = Math.max(0, remaining);
        expired = remaining <= 0;
      }
      return {
        id: r.id,
        device_code: r.device_code || '',
        device_fp_short: r.device_fp ? String(r.device_fp).substring(0, 12) : '',
        device_fp: r.device_fp || '',
        trial_start: r.trial_start || '',
        trial_days_left: daysLeft,
        trial_expired: expired,
        activated: r.activated === 1,
        is_blocked: r.is_blocked === 1,
        last_seen: r.last_seen || '',
        created_at: r.created_at || '',
      };
    });
    res.json({ ok: true, rows: enriched, total, page, limit });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/api/admin/licenses/:id/block', requireAdmin, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    prep('UPDATE licenses SET is_blocked = 1 WHERE id = ?').run(id);
    prep('INSERT INTO audit_log (username, action, details) VALUES (?,?,?)')
      .run('admin_dashboard', 'حظر جهاز', `ID: ${id}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/api/admin/licenses/:id/unblock', requireAdmin, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    prep('UPDATE licenses SET is_blocked = 0 WHERE id = ?').run(id);
    prep('INSERT INTO audit_log (username, action, details) VALUES (?,?,?)')
      .run('admin_dashboard', 'فك حظر', `ID: ${id}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post('/api/admin/licenses/:id/reset-trial', requireAdmin, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const now = new Date().toISOString();
    prep(
      'UPDATE licenses SET trial_start = ?, activated = 0, activation_code = NULL, is_blocked = 0 WHERE id = ?'
    ).run(now, id);
    prep('INSERT INTO audit_log (username, action, details) VALUES (?,?,?)')
      .run('admin_dashboard', 'إعادة تعيين التجربة', `ID: ${id}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.delete('/api/admin/licenses/:id', requireAdmin, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    prep('DELETE FROM licenses WHERE id = ?').run(id);
    prep('INSERT INTO audit_log (username, action, details) VALUES (?,?,?)')
      .run('admin_dashboard', 'حذف ترخيص', `ID: ${id}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ============ 5) صفحة لوحة التحكم (HTML) ============
app.get('/admin/licenses', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>لوحة تحكم الترخيص — NetMaster</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, 'Segoe UI', Tahoma, sans-serif; }
  body { background: #0F172A; color: #E2E8F0; min-height: 100vh; }
  .login-overlay { position: fixed; inset: 0; background: #0F172A; display: flex; align-items: center; justify-content: center; z-index: 1000; }
  .login-card { background: #1E293B; border-radius: 16px; padding: 32px 24px; max-width: 420px; width: 90%; border: 1px solid #334155; box-shadow: 0 10px 40px rgba(0,0,0,.5); }
  .login-card h1 { color: #22D3EE; font-size: 22px; text-align: center; margin-bottom: 8px; }
  .login-card p { color: #94A3B8; font-size: 12px; text-align: center; margin-bottom: 20px; }
  .login-card input { width: 100%; padding: 12px 16px; border-radius: 10px; border: 1px solid #334155; background: #0F172A; color: #fff; font-size: 14px; margin-bottom: 12px; }
  .login-card button { width: 100%; padding: 12px; border-radius: 10px; border: none; background: #22D3EE; color: #0F172A; font-weight: bold; font-size: 15px; cursor: pointer; }
  .login-card button:hover { background: #06B6D4; }
  .login-error { color: #EF4444; font-size: 12px; text-align: center; margin-top: 8px; }
  .container { max-width: 1400px; margin: 0 auto; padding: 20px; }
  .header { display: flex; justify-content: space-between; align-items: center; padding: 16px 0; margin-bottom: 20px; border-bottom: 1px solid #334155; }
  .header h1 { color: #22D3EE; font-size: 22px; }
  .header .actions { display: flex; gap: 10px; }
  .btn { padding: 8px 16px; border-radius: 8px; border: none; cursor: pointer; font-size: 13px; font-weight: 600; }
  .btn-refresh { background: #1E293B; color: #22D3EE; border: 1px solid #22D3EE; }
  .btn-logout { background: #7F1D1D; color: #FECACA; }
  .btn:hover { opacity: 0.85; }
  .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 20px; }
  .stat-card { background: #1E293B; border-radius: 12px; padding: 16px; border: 1px solid #334155; }
  .stat-card .label { color: #94A3B8; font-size: 12px; margin-bottom: 6px; }
  .stat-card .value { font-size: 28px; font-weight: bold; }
  .stat-card.total .value { color: #22D3EE; }
  .stat-card.activated .value { color: #10B981; }
  .stat-card.trial .value { color: #F59E0B; }
  .stat-card.blocked .value { color: #EF4444; }
  .stat-card.active .value { color: #A78BFA; }
  .toolbar { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; }
  .toolbar input { flex: 1; min-width: 200px; padding: 10px 14px; border-radius: 8px; border: 1px solid #334155; background: #1E293B; color: #fff; }
  .filter-group { display: flex; gap: 6px; }
  .filter-btn { padding: 8px 14px; border-radius: 8px; border: 1px solid #334155; background: #1E293B; color: #94A3B8; cursor: pointer; font-size: 12px; }
  .filter-btn.active { background: #22D3EE; color: #0F172A; border-color: #22D3EE; font-weight: bold; }
  .table-wrap { background: #1E293B; border-radius: 12px; overflow: auto; border: 1px solid #334155; }
  table { width: 100%; border-collapse: collapse; min-width: 900px; }
  th { background: #0F172A; padding: 12px; text-align: right; font-size: 12px; color: #94A3B8; }
  td { padding: 12px; border-top: 1px solid #334155; font-size: 12px; }
  tr:hover { background: #0F172A; }
  .badge { display: inline-block; padding: 3px 10px; border-radius: 12px; font-size: 11px; font-weight: bold; }
  .badge.activated { background: #064E3B; color: #6EE7B7; }
  .badge.trial { background: #78350F; color: #FCD34D; }
  .badge.expired { background: #450A0A; color: #FCA5A5; }
  .badge.blocked { background: #7F1D1D; color: #FECACA; }
  .actions-cell { display: flex; gap: 4px; flex-wrap: wrap; }
  .action-btn { padding: 5px 10px; border-radius: 6px; border: none; cursor: pointer; font-size: 11px; font-weight: 600; color: #fff; }
  .action-btn.block { background: #DC2626; }
  .action-btn.unblock { background: #059669; }
  .action-btn.reset { background: #D97706; }
  .action-btn.delete { background: #7F1D1D; }
  .pagination { display: flex; gap: 8px; align-items: center; justify-content: center; padding: 16px; color: #94A3B8; }
  .pagination button { padding: 8px 14px; border-radius: 8px; border: 1px solid #334155; background: #1E293B; color: #E2E8F0; cursor: pointer; }
  .pagination button:disabled { opacity: 0.4; cursor: not-allowed; }
  .empty { text-align: center; padding: 40px; color: #64748B; }
  .loading { text-align: center; padding: 40px; color: #22D3EE; }
  .toast { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); background: #1E293B; border: 1px solid #22D3EE; border-radius: 10px; padding: 12px 20px; color: #22D3EE; z-index: 999; font-size: 13px; }
  @media (max-width: 640px) { .container { padding: 12px; } .header h1 { font-size: 18px; } .stats-grid { grid-template-columns: repeat(2, 1fr); } .stat-card .value { font-size: 22px; } }
</style>
</head>
<body>

<div class="login-overlay" id="loginOverlay">
  <div class="login-card">
    <h1>🔐 لوحة تحكم الترخيص</h1>
    <p>NetMaster License Dashboard</p>
    <input type="password" id="adminKeyInput" placeholder="أدخل مفتاح الأدمن" />
    <button onclick="login()">دخول</button>
    <div class="login-error" id="loginError"></div>
  </div>
</div>

<div class="container" id="mainContainer" style="display:none;">
  <div class="header">
    <h1>📱 إدارة تراخيص الأجهزة</h1>
    <div class="actions">
      <button class="btn btn-refresh" onclick="refreshAll()">🔄 تحديث</button>
      <button class="btn btn-logout" onclick="logout()">🚪 خروج</button>
    </div>
  </div>

  <div class="stats-grid">
    <div class="stat-card total"><div class="label">إجمالي الأجهزة</div><div class="value" id="statTotal">—</div></div>
    <div class="stat-card activated"><div class="label">مفعّلة</div><div class="value" id="statActivated">—</div></div>
    <div class="stat-card trial"><div class="label">تجربة</div><div class="value" id="statTrial">—</div></div>
    <div class="stat-card blocked"><div class="label">محظورة</div><div class="value" id="statBlocked">—</div></div>
    <div class="stat-card active"><div class="label">نشطة (24 ساعة)</div><div class="value" id="statActive24h">—</div></div>
  </div>

  <div class="toolbar">
    <input type="text" id="searchInput" placeholder="🔍 ابحث بكود الجهاز أو البصمة..." oninput="debouncedSearch()" />
    <div class="filter-group">
      <button class="filter-btn active" data-filter="all" onclick="setFilter('all')">الكل</button>
      <button class="filter-btn" data-filter="activated" onclick="setFilter('activated')">مفعّلة</button>
      <button class="filter-btn" data-filter="trial" onclick="setFilter('trial')">تجربة</button>
      <button class="filter-btn" data-filter="blocked" onclick="setFilter('blocked')">محظورة</button>
    </div>
  </div>

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>ID</th>
          <th>كود الجهاز</th>
          <th>البصمة</th>
          <th>الحالة</th>
          <th>أيام التجربة</th>
          <th>آخر ظهور</th>
          <th>إجراءات</th>
        </tr>
      </thead>
      <tbody id="tableBody">
        <tr><td colspan="7" class="loading">⏳ جاري التحميل...</td></tr>
      </tbody>
    </table>
  </div>

  <div class="pagination">
    <button id="btnPrev" onclick="changePage(-1)">◀ السابق</button>
    <span id="pageInfo">—</span>
    <button id="btnNext" onclick="changePage(1)">التالي ▶</button>
  </div>
</div>

<script>
let adminKey = localStorage.getItem('adminKey') || '';
let currentPage = 1;
let currentFilter = 'all';
let currentQuery = '';
let totalPages = 1;
let searchTimer = null;

function showToast(msg, isError = false) {
  const t = document.createElement('div');
  t.className = 'toast';
  if (isError) { t.style.borderColor = '#EF4444'; t.style.color = '#FCA5A5'; }
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

async function api(path, opts = {}) {
  const headers = { 'x-admin-key': adminKey, ...(opts.headers || {}) };
  const res = await fetch(path, { ...opts, headers });
  if (res.status === 401) { logout(); throw new Error('جلسة منتهية'); }
  return res.json();
}

async function login() {
  const key = document.getElementById('adminKeyInput').value.trim();
  if (!key) return;
  try {
    const res = await fetch('/api/admin/licenses/stats', { headers: { 'x-admin-key': key } });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'مفتاح خاطئ');
    adminKey = key;
    localStorage.setItem('adminKey', key);
    document.getElementById('loginOverlay').style.display = 'none';
    document.getElementById('mainContainer').style.display = 'block';
    refreshAll();
  } catch (e) {
    document.getElementById('loginError').textContent = '❌ مفتاح غير صحيح';
  }
}

function logout() {
  localStorage.removeItem('adminKey');
  location.reload();
}

async function loadStats() {
  try {
    const data = await api('/api/admin/licenses/stats');
    if (!data.ok) return;
    document.getElementById('statTotal').textContent = data.stats.total;
    document.getElementById('statActivated').textContent = data.stats.activated;
    document.getElementById('statTrial').textContent = data.stats.trial;
    document.getElementById('statBlocked').textContent = data.stats.blocked;
    document.getElementById('statActive24h').textContent = data.stats.active24h;
  } catch (_) {}
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const diffMs = Date.now() - d;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'الآن';
  if (diffMin < 60) return 'منذ ' + diffMin + ' دقيقة';
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return 'منذ ' + diffHr + ' ساعة';
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return 'منذ ' + diffDay + ' يوم';
  return d.toLocaleDateString('ar');
}

async function loadLicenses() {
  const body = document.getElementById('tableBody');
  body.innerHTML = '<tr><td colspan="7" class="loading">⏳ جاري التحميل...</td></tr>';
  try {
    const q = new URLSearchParams({ page: currentPage, limit: 20, filter: currentFilter, q: currentQuery });
    const data = await api('/api/admin/licenses?' + q.toString());
    if (!data.ok) { body.innerHTML = '<tr><td colspan="7" class="empty">خطأ في التحميل</td></tr>'; return; }

    totalPages = Math.max(1, Math.ceil(data.total / data.limit));
    document.getElementById('pageInfo').textContent = 'صفحة ' + data.page + ' من ' + totalPages;
    document.getElementById('btnPrev').disabled = data.page <= 1;
    document.getElementById('btnNext').disabled = data.page >= totalPages;

    if (data.rows.length === 0) {
      body.innerHTML = '<tr><td colspan="7" class="empty">لا توجد أجهزة مسجلة</td></tr>';
      return;
    }

    body.innerHTML = data.rows.map(function(r) {
      let statusBadge;
      if (r.is_blocked) statusBadge = '<span class="badge blocked">🚫 محظور</span>';
      else if (r.activated) statusBadge = '<span class="badge activated">✅ مفعّل</span>';
      else if (r.trial_expired) statusBadge = '<span class="badge expired">⌛ انتهت التجربة</span>';
      else statusBadge = '<span class="badge trial">⏳ تجربة</span>';

      const trialText = r.activated ? '—' : (r.trial_expired ? '0' : (r.trial_days_left + ' يوم'));

      let actions = '';
      if (r.is_blocked) {
        actions += '<button class="action-btn unblock" onclick="doAction(' + r.id + ', \'unblock\')">فك الحظر</button>';
      } else {
        actions += '<button class="action-btn block" onclick="confirmAction(' + r.id + ', \'block\', \'حظر هذا الجهاز؟\')">حظر</button>';
      }
      actions += '<button class="action-btn reset" onclick="confirmAction(' + r.id + ', \'reset-trial\', \'إعادة تعيين التجربة؟\')">إعادة تجربة</button>';
      actions += '<button class="action-btn delete" onclick="confirmAction(' + r.id + ', \'delete\', \'حذف نهائي؟\')">حذف</button>';

      return '<tr>' +
        '<td>#' + r.id + '</td>' +
        '<td style="font-family:monospace;font-size:11px">' + r.device_code + '</td>' +
        '<td style="font-family:monospace;font-size:11px" title="' + r.device_fp + '">' + r.device_fp_short + '</td>' +
        '<td>' + statusBadge + '</td>' +
        '<td>' + trialText + '</td>' +
        '<td>' + formatDate(r.last_seen) + '</td>' +
        '<td><div class="actions-cell">' + actions + '</div></td>' +
        '</tr>';
    }).join('');
  } catch (e) {
    body.innerHTML = '<tr><td colspan="7" class="empty">خطأ: ' + e.message + '</td></tr>';
  }
}

function confirmAction(id, action, msg) {
  if (!confirm(msg)) return;
  doAction(id, action);
}

async function doAction(id, action) {
  try {
    let res;
    if (action === 'delete') {
      res = await api('/api/admin/licenses/' + id, { method: 'DELETE' });
    } else {
      res = await api('/api/admin/licenses/' + id + '/' + action, { method: 'POST' });
    }
    if (res.ok) { showToast('✅ تم التنفيذ'); refreshAll(); }
    else { showToast('❌ ' + (res.error || 'خطأ'), true); }
  } catch (e) {
    showToast('❌ ' + e.message, true);
  }
}

function setFilter(f) {
  currentFilter = f;
  currentPage = 1;
  document.querySelectorAll('.filter-btn').forEach(function(b) {
    b.classList.toggle('active', b.dataset.filter === f);
  });
  loadLicenses();
}

function debouncedSearch() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(function() {
    currentQuery = document.getElementById('searchInput').value.trim();
    currentPage = 1;
    loadLicenses();
  }, 400);
}

function changePage(delta) {
  const newPage = currentPage + delta;
  if (newPage < 1 || newPage > totalPages) return;
  currentPage = newPage;
  loadLicenses();
}

function refreshAll() { loadStats(); loadLicenses(); }

window.addEventListener('DOMContentLoaded', function() {
  if (adminKey) {
    document.getElementById('loginOverlay').style.display = 'none';
    document.getElementById('mainContainer').style.display = 'block';
    refreshAll();
  }
});

setInterval(function() {
  if (document.getElementById('mainContainer').style.display !== 'none') loadStats();
}, 30000);
</script>
</body>
</html>`);
});

// ========================================================================
// ==================== نهاية قسم الترخيص ================================
// ========================================================================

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
