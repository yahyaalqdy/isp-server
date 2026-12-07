// server.js — سيرفر الكمبيوتر المركزي لنظام شبكات الإنترنت (النسخة النهائية مع المحادثات)
// التشغيل: npm install ثم npm start
// يتطلب Node.js الإصدار 22.5.0 أو أحدث (لدعم node:sqlite)

const express = require('express');
const cors = require('cors');
const { DatabaseSync } = require('node:sqlite');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const PORT = process.env.PORT || 4100;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// مفتاح أمان للـ API
const API_SECRET_KEY = process.env.API_SECRET_KEY || 'NetMaster_Secure_Key_2026';

const db = new DatabaseSync(path.join(DATA_DIR, 'isp.db'));
db.exec('PRAGMA journal_mode = WAL;');

// ===== دوال مساعدة حول node:sqlite =====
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
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  phone TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  price REAL NOT NULL DEFAULT 0,
  upload_limit TEXT,
  download_limit TEXT,
  validity_days INTEGER NOT NULL DEFAULT 30,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS networks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  network_code TEXT, network_name TEXT NOT NULL, owner_name TEXT,
  owner_phone TEXT, address TEXT, is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS main_devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_name TEXT NOT NULL, device_type TEXT, ip_address TEXT, mac_address TEXT,
  location_desc TEXT, latitude TEXT, longitude TEXT,
  status TEXT NOT NULL DEFAULT 'online',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS antennas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  main_device_id INTEGER, antenna_name TEXT NOT NULL, model TEXT, ip_address TEXT,
  ssid TEXT, frequency TEXT, latitude TEXT, longitude TEXT,
  status TEXT NOT NULL DEFAULT 'online',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS modems (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  modem_name TEXT NOT NULL, antenna_id INTEGER, model TEXT, ip_address TEXT,
  mac_address TEXT, pppoe_user TEXT, location TEXT, latitude TEXT, longitude TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL, phone TEXT, id_number TEXT,
  package_id INTEGER, package_name TEXT, price REAL NOT NULL DEFAULT 0,
  modem_id INTEGER, modem_name TEXT,
  subscription_date TEXT, expiry_date TEXT,
  status TEXT NOT NULL DEFAULT 'active', notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS vouchers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE, package_id INTEGER, package_name TEXT,
  price REAL NOT NULL DEFAULT 0, validity_days INTEGER NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'active', batch_number TEXT,
  used_by_subscriber_id INTEGER, used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wallets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wallet_name TEXT NOT NULL, wallet_code TEXT,
  opening_balance REAL NOT NULL DEFAULT 0, balance REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone_number TEXT, voucher_code TEXT, package_id INTEGER, package_name TEXT,
  amount_paid REAL NOT NULL DEFAULT 0, wallet_id INTEGER, wallet_name TEXT,
  transaction_id TEXT, notes TEXT,
  sale_date TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subscriber_id INTEGER, subscriber_name TEXT, issue_type TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'متوسطة', description TEXT, assigned_tech TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deposits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_name TEXT NOT NULL, amount REAL NOT NULL DEFAULT 0, notes TEXT,
  deposit_date TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT, action TEXT NOT NULL, details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ===== المزامنة =====
CREATE TABLE IF NOT EXISTS sync_changes (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  tbl TEXT NOT NULL,
  row_id INTEGER NOT NULL,
  op TEXT NOT NULL,
  data TEXT,
  origin TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sync_seq ON sync_changes(seq);

CREATE TABLE IF NOT EXISTS ip_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  rule TEXT NOT NULL DEFAULT 'block',
  reason TEXT,
  expires_at TEXT,
  hits INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ip_rules_ip ON ip_rules(ip);

CREATE TABLE IF NOT EXISTS ip_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  path TEXT,
  method TEXT,
  status INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ip_attempts_ip ON ip_attempts(ip);

CREATE TABLE IF NOT EXISTS devices (
  device_id TEXT PRIMARY KEY,
  device_name TEXT,
  last_seq INTEGER NOT NULL DEFAULT 0,
  last_seen TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_chat_pair ON chat_messages(sender_key, receiver_key, id);
`);

// ===================== أعمدة المزامنة =====================
const SYNC_TABLES = [
  'users','packages','networks','main_devices','antennas','modems',
  'subscribers','vouchers','wallets','sales','tickets','deposits',
];
for (const t of SYNC_TABLES) {
  const cols = db.prepare(`PRAGMA table_info(${t})`).all();
  const names = cols.map((c) => c.name);
  if (!names.includes('updated_at')) db.exec(`ALTER TABLE ${t} ADD COLUMN updated_at TEXT`);
  if (!names.includes('dirty')) db.exec(`ALTER TABLE ${t} ADD COLUMN dirty INTEGER NOT NULL DEFAULT 0`);
}

// ===================== مطابقة أعمدة المستخدمين وتصفية الحقول =====================
const USER_EXTRA_COLS = {
  email: 'TEXT',
  job_title: 'TEXT',
  bio: 'TEXT',
  serial: 'TEXT',
  biometric_enabled: 'INTEGER NOT NULL DEFAULT 0',
  face_enabled: 'INTEGER NOT NULL DEFAULT 0',
  pin: 'TEXT',
};

const existingUserCols = db
  .prepare('PRAGMA table_info(users)')
  .all()
  .map((c) => c.name);

for (const [colName, colDef] of Object.entries(USER_EXTRA_COLS)) {
  if (!existingUserCols.includes(colName)) {
    db.exec(`ALTER TABLE users ADD COLUMN ${colName} ${colDef}`);
  }
}

function filterValidColumns(t, obj) {
  const cols = db
    .prepare(`PRAGMA table_info(${t})`)
    .all()
    .map((c) => c.name);
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (cols.includes(k) && v !== undefined) {
      out[k] = typeof v === 'boolean' ? (v ? 1 : 0) : v;
    }
  }
  return out;
}

// ===================== أدوات =====================
const TABLES = [
  'users', 'packages', 'networks', 'main_devices', 'antennas', 'modems',
  'subscribers', 'vouchers', 'wallets', 'sales', 'tickets', 'deposits', 'audit_log',
];

const hashPassword = (pwd) =>
  crypto.createHash('sha256').update(`isp::${String(pwd).trim()}`).digest('hex');

function logChange(tbl, rowId, op, data, origin) {
  prep(
    'INSERT INTO sync_changes (tbl, row_id, op, data, origin) VALUES (?,?,?,?,?)'
  ).run(tbl, rowId, op, data ? JSON.stringify(data) : null, origin || null);
}

// المستخدم الأول
const userCount = prep('SELECT COUNT(*) AS c FROM users').get().c;
if (userCount === 0) {
  prep(
    'INSERT INTO users (username, password_hash, full_name, role, is_active) VALUES (?,?,?,?,1)'
  ).run('admin', hashPassword('admin'), 'مدير النظام', 'admin');
  prep(
    "INSERT INTO packages (name, price, upload_limit, download_limit, validity_days) VALUES ('باقة 1 ميجا — شهري', 3000, '512 Kbps', '1 Mbps', 30)"
  ).run();
  prep(
    "INSERT INTO wallets (wallet_name, wallet_code, opening_balance, balance) VALUES ('المحفظة الرئيسية','MAIN',0,0)"
  ).run();
}

// ===================== التطبيق =====================
const app = express();
app.use(cors());
app.use(express.json({ limit: '20mb' }));

app.use((req, res, next) => {
  res.setHeader('X-Powered-By', 'ISP-Billing-Server');
  next();
});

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
  const rows = prep(
    'SELECT * FROM ip_rules WHERE ip = ? AND is_active = 1 ORDER BY id DESC'
  ).all(ip);
  for (const r of rows) {
    if (r.rule === 'allow') return r;
    if (r.rule === 'temp' && r.expires_at) {
      if (new Date(r.expires_at).getTime() < Date.now()) continue;
    }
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
    prep('INSERT INTO ip_attempts (ip, path, method, status) VALUES (?,?,?,403)')
      .run(ip, req.path, req.method);
    return res.status(403).json({
      ok: false,
      blocked: true,
      error: 'عنوانك محظور من الوصول إلى السيرفر',
      reason: rule.reason || 'حظر إداري',
    });
  }
  next();
});

function registerFailure(ip, pathName, reason) {
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip === 'unknown') return;
  prep('INSERT INTO ip_attempts (ip, path, method, status) VALUES (?,?,?,401)')
    .run(ip, pathName, 'POST');
  const since = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const n = prep(
    "SELECT COUNT(*) AS c FROM ip_attempts WHERE ip = ? AND status = 401 AND created_at >= ?"
  ).get(ip, since).c;
  if (n >= MAX_ATTEMPTS && !activeRule(ip)) {
    const exp = new Date(Date.now() + AUTO_BLOCK_MIN * 60 * 1000).toISOString();
    prep(
      "INSERT INTO ip_rules (ip, rule, reason, expires_at, created_by) VALUES (?,?,?,?,?)"
    ).run(ip, 'temp', `حظر تلقائي: ${n} محاولات فاشلة — ${reason || ''}`, exp, 'system');
    console.log(`  [حظر تلقائي] ${ip} — ${n} محاولات فاشلة`);
  }
}

// ===================== حماية الـ API =====================
app.use('/api', (req, res, next) => {
  if (
    req.path === '/login' ||
    req.path === '/security/whoami' ||
    req.path.startsWith('/sync/') ||
    req.path.startsWith('/chat/')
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
  res.json({
    ok: true,
    name: 'ISP Billing Server',
    version: '1.0.0',
    tables: TABLES,
    now: new Date().toISOString(),
  });
});

// ---- تسجيل الدخول ----
app.post('/api/login', (req, res) => {
  const ip = clientIp(req);
  const { username, password } = req.body || {};
  const u = db
    .prepare('SELECT * FROM users WHERE username = ? AND is_active = 1')
    .get(String(username || '').trim());
  if (!u || u.password_hash !== hashPassword(password)) {
    registerFailure(ip, '/api/login', 'كلمة مرور خاطئة');
    const nowBlocked = !!activeRule(ip);
    return res.status(401).json({
      ok: false,
      error: nowBlocked
        ? 'تم حظر عنوانك مؤقتاً بعد تكرار المحاولات الفاشلة'
        : 'اسم المستخدم أو كلمة المرور غير صحيحة',
      blocked: nowBlocked,
    });
  }
  try {
    prep('DELETE FROM ip_attempts WHERE ip = ? AND status = 401').run(ip);
  } catch (_) {}
  res.json({
    ok: true,
    user: { id: u.id, username: u.username, full_name: u.full_name, role: u.role },
  });
});

// ---- إحصاءات ----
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

// ===================== المزامنة =====================
app.get('/api/sync/pull', (req, res) => {
  const since = Number(req.query.since || 0);
  const device = req.query.device || null;
  const limit = Math.min(Number(req.query.limit || 1000), 5000);

  const rows = db
    .prepare('SELECT * FROM sync_changes WHERE seq > ? ORDER BY seq ASC LIMIT ?')
    .all(since, limit);

  const maxSeq = prep('SELECT COALESCE(MAX(seq),0) AS m FROM sync_changes').get().m;

  if (device) {
    prep(
      `INSERT INTO devices (device_id, last_seq, last_seen) VALUES (?,?,datetime('now'))
       ON CONFLICT(device_id) DO UPDATE SET last_seq=excluded.last_seq, last_seen=datetime('now')`
    ).run(device, maxSeq);
  }

  res.json({
    ok: true,
    changes: rows.map((r) => ({
      seq: r.seq,
      table: r.tbl,
      id: r.row_id,
      op: r.op,
      data: r.data ? JSON.parse(r.data) : null,
      origin: r.origin,
    })),
    lastSeq: maxSeq,
    hasMore: rows.length === limit,
  });
});

app.post('/api/sync/push', (req, res) => {
  const { device, changes } = req.body || {};
  if (!Array.isArray(changes)) return res.status(400).json({ ok: false, error: 'changes مطلوبة' });

  const results = [];
  const tx = () => {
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
          let existing = ch.id !== undefined && ch.id !== null
            ? prep(`SELECT id FROM ${t} WHERE id = ?`).get(ch.id)
            : null;

          if (!existing && t === 'users' && cleanData.username) {
            existing = prep(`SELECT id FROM users WHERE username = ?`).get(String(cleanData.username).trim());
          }

          let row;
          if (existing) {
            row = updateRow(t, existing.id, cleanData, device);
          } else {
            const keys = Object.keys(cleanData).filter((k) => cleanData[k] !== undefined);
            if (keys.length === 0) continue;
            const hasId = ch.id !== undefined && ch.id !== null && !keys.includes('id');
            const cols = hasId ? ['id', ...keys] : keys;
            const vals = hasId ? [ch.id, ...keys.map((k) => cleanData[k])] : keys.map((k) => cleanData[k]);
            const info = prep(
              `INSERT INTO ${t} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`
            ).run(...vals);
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
  };
  tx();

  const maxSeq = prep('SELECT COALESCE(MAX(seq),0) AS m FROM sync_changes').get().m;
  res.json({ ok: true, results, lastSeq: maxSeq });
});

app.get('/api/sync/devices', (req, res) => {
  res.json({ ok: true, devices: prep('SELECT * FROM devices ORDER BY last_seen DESC').all() });
});

// ===================== إدارة حظر العناوين =====================
app.get('/api/security/blocked', (req, res) => {
  const rows = prep(
    'SELECT * FROM ip_rules WHERE is_active = 1 ORDER BY id DESC'
  ).all();
  res.json({ ok: true, rows });
});

app.post('/api/security/block', (req, res) => {
  const { ip, rule, reason, minutes, created_by } = req.body || {};
  if (!ip) return res.status(400).json({ ok: false, error: 'العنوان مطلوب' });
  const kind = ['block', 'temp', 'allow'].includes(rule) ? rule : 'block';
  const expires =
    kind === 'temp' && minutes
      ? new Date(Date.now() + Number(minutes) * 60 * 1000).toISOString()
      : null;
  const info = prep(
    'INSERT INTO ip_rules (ip, rule, reason, expires_at, created_by) VALUES (?,?,?,?,?)'
  ).run(String(ip).trim(), kind, reason || '', expires, created_by || clientIp(req));
  prep('INSERT INTO audit_log (username, action, details) VALUES (?,?,?)').run(
    created_by || 'server',
    'حظر IP',
    `${ip} — ${kind} — ${reason || ''}`
  );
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
  const rows = prep(
    'SELECT * FROM ip_attempts ORDER BY id DESC LIMIT 200'
  ).all();
  const failed = prep(
    'SELECT ip, COUNT(*) AS n FROM ip_attempts WHERE status = 401 GROUP BY ip ORDER BY n DESC LIMIT 20'
  ).all();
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

  if (!peerKey) {
    return res.status(400).json({ ok: false, error: 'peer_key مطلوب' });
  }

  let rows;
  if (meKey) {
    rows = prep(
      `SELECT * FROM chat_messages
       WHERE id > ? AND (
         (sender_key = ? AND receiver_key = ?) OR
         (sender_key = ? AND receiver_key = ?)
       )
       ORDER BY id ASC LIMIT 500`
    ).all(afterId, meKey, peerKey, peerKey, meKey);
  } else {
    rows = prep(
      `SELECT * FROM chat_messages
       WHERE id > ? AND (sender_key = ? OR receiver_key = ?)
       ORDER BY id ASC LIMIT 500`
    ).all(afterId, peerKey, peerKey);
  }

  res.json({ ok: true, messages: rows });
});

app.post('/api/chat/send', (req, res) => {
  const {
    sender_key,
    receiver_key,
    sender_name,
    message_type,
    message,
    file_path,
  } = req.body || {};

  const sKey = String(sender_key || '').trim();
  const rKey = String(receiver_key || '').trim();
  const msgType = String(message_type || 'text').trim();
  const text = String(message || '').trim();
  const fPath = String(file_path || '').trim();

  if (!rKey || (!text && !fPath)) {
    return res.status(400).json({ ok: false, error: 'receiver_key ومحتوى الرسالة مطلوبان' });
  }

  const info = prep(
    `INSERT INTO chat_messages (sender_key, receiver_key, sender_name, message_type, message, file_path, is_read, created_at)
     VALUES (?,?,?,?,?,?,0,datetime('now'))`
  ).run(
    sKey || 'device:unknown',
    rKey,
    String(sender_name || '').trim(),
    msgType,
    text,
    fPath
  );

  const row = prep('SELECT * FROM chat_messages WHERE id = ?').get(info.lastInsertRowid);
  res.json({ ok: true, message: row });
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

// ===================== تشغيل =====================
app.listen(PORT, '0.0.0.0', () => {
  const os = require('os');
  const nets = os.networkInterfaces();
  const ips = [];
  for (const k of Object.keys(nets)) {
    for (const n of nets[k]) {
      if (n.family === 'IPv4' && !n.internal) ips.push(n.address);
    }
  }
  console.log('');
  console.log('  ============================================');
  console.log('   سيرفر شبكات الإنترنت يعمل');
  console.log('  ============================================');
  console.log(`   محلياً     : http://localhost:${PORT}`);
  ips.forEach((ip) => console.log(`   الشبكة     : http://${ip}:${PORT}`));
  console.log('');
  console.log('   الدخول الأول: admin / admin');
  console.log('   قاعدة البيانات: ' + path.join(DATA_DIR, 'isp.db'));
  console.log('');
});
```[cite: 1]

### تنبيه بسيط للمطابقة بين الجهازين:
* في `chat_screen.dart`، يتم تحديد هوية المرسل (`_mySenderKey`) من إعدادات المستخدم الحالي (`current_user_id` أو `current_username`) إن كانت محفوظة في `Settings`، وإلا فإنه يأخذ أول مستخدم في جدول `users` أو معرّف الجهاز[cite: 13].
* تأكد من تسجيل الدخول بنفس المستخدم على الجهازين أو حفظ `current_user_id` و`current_username` عند تسجيل الدخول لكي يتطابق الطرف المرسل مع الطرف المستقبل في الاستعلامات.

هل رفعت هذا الكود إلى GitHub وأعدت نشره على Render، وما النتيجة عند إرسال رسالة بين الجهازين؟
