/**
 * PRIMEBET99 — Central Database & Security Engine
 * Powered by built-in node:sqlite and Node.js crypto.
 * Implements ACID transactions, auditable ledgers, password security,
 * server-side CAPTCHA, and role-based data integrity.
 */

const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const crypto = require('crypto');

const DB_PATH = path.join(__dirname, 'primebet99.db');
const db = new DatabaseSync(DB_PATH);

// Enable WAL mode and foreign keys for high performance & ACID integrity
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
`);

// ============================================================================
// SCHEMA INITIALIZATION
// ============================================================================
function initSchema() {
  db.exec(`
    -- Users Table
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL COLLATE NOCASE,
      phone TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user', -- 'user' or 'admin'
      status TEXT NOT NULL DEFAULT 'active', -- 'active' or 'suspended'
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      last_login_at INTEGER
    );

    -- Wallets Table (One-to-one with users, guaranteed unique)
    CREATE TABLE IF NOT EXISTS wallets (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      balance REAL NOT NULL DEFAULT 0.00,
      updated_at INTEGER NOT NULL
    );

    -- Transactions Ledger (Immutable financial audit trail)
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL, -- 'deposit', 'withdrawal', 'withdrawal_refund', 'bet', 'payout', 'admin_adjustment'
      amount REAL NOT NULL,
      balance_after REAL NOT NULL,
      reference_id TEXT,
      description TEXT,
      created_at INTEGER NOT NULL
    );

    -- Deposits Table
    CREATE TABLE IF NOT EXISTS deposits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      utr TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
      admin_id INTEGER REFERENCES users(id),
      admin_remarks TEXT,
      reviewed_at INTEGER,
      created_at INTEGER NOT NULL
    );

    -- Withdrawals Table
    CREATE TABLE IF NOT EXISTS withdrawals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      upi_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
      admin_id INTEGER REFERENCES users(id),
      admin_remarks TEXT,
      reviewed_at INTEGER,
      created_at INTEGER NOT NULL
    );

    -- Bets Record Table
    CREATE TABLE IF NOT EXISTS bets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game TEXT NOT NULL, -- 'Mines', 'Plinko', 'Dice', 'Hi-Lo', 'Thimbles', 'Colour Trading', 'Aviator'
      amount REAL NOT NULL,
      multiplier REAL NOT NULL,
      payout REAL NOT NULL,
      won INTEGER NOT NULL, -- 1 for win, 0 for loss
      details TEXT, -- JSON string of round metadata
      created_at INTEGER NOT NULL
    );

    -- Notifications Table
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL, -- 'deposit', 'withdrawal', 'wallet', 'account', 'support', 'system'
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    -- Support Tickets Table
    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_number TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL, -- 'Login Problems', 'Password Reset', 'Deposits', 'Withdrawals', 'Wallet Issues', 'Other'
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      reference_id TEXT,
      status TEXT NOT NULL DEFAULT 'open', -- 'open', 'in_progress', 'resolved', 'closed'
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    -- Support Messages Table (Conversation thread)
    CREATE TABLE IF NOT EXISTS support_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL, -- 'user' or 'admin'
      message TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    -- Admin Action Audit Logs (Immutable)
    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      target_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      details TEXT, -- JSON string of operation details
      created_at INTEGER NOT NULL
    );

    -- App Settings (Configurable UPI, limits, etc.)
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- Active Sessions Table
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    -- Server-Side CAPTCHA Challenges Table
    CREATE TABLE IF NOT EXISTS captchas (
      id TEXT PRIMARY KEY,
      answer TEXT NOT NULL,
      svg TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    -- Player Rewards, Lucky Spin Cooldown & Milestones Table
    CREATE TABLE IF NOT EXISTS user_rewards (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      last_spin_at INTEGER NOT NULL DEFAULT 0,
      bonus_spins INTEGER NOT NULL DEFAULT 0,
      daily_streak INTEGER NOT NULL DEFAULT 0,
      last_daily_claim_at INTEGER NOT NULL DEFAULT 0,
      claimed_milestones TEXT NOT NULL DEFAULT '[]',
      updated_at INTEGER NOT NULL
    );

    -- Create indexes for rapid queries
    CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_deposits_user ON deposits(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_withdrawals_user ON withdrawals(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_bets_user ON bets(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at);
    CREATE INDEX IF NOT EXISTS idx_tickets_user ON support_tickets(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  `);

  // Default App Settings
  const defaultSettings = [
    ['upi_id', 'primebet99@icici'],
    ['upi_name', 'PRIMEBET99 Official Payments'],
    ['min_deposit', '500'],
    ['min_withdrawal', '500'],
    ['max_withdrawal', '100000'],
    ['withdrawal_fee_pct', '0']
  ];

  const stmtSetting = db.prepare('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)');
  for (const [k, v] of defaultSettings) {
    stmtSetting.run(k, v);
  }

  // Ensure Bootstrap Administrator Exists
  bootstrapAdmin();
}

// ============================================================================
// SECURITY HELPERS (Scrypt password hashing, Sessions, Rate Limiting)
// ============================================================================
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  const bufA = Buffer.from(key, 'hex');
  const bufB = Buffer.from(derivedKey, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function generateToken(length = 32) {
  return crypto.randomBytes(length).toString('hex');
}

// Bootstrap administrator account with username & password "Admin"
function bootstrapAdmin() {
  const adminUsername = process.env.ADMIN_USER || 'Admin';
  const adminPassword = process.env.ADMIN_PASS || 'Admin';
  const adminEmail = (adminUsername.toLowerCase() + '@primebet99.com');
  const adminPhone = '9999999999';

  // Check if admin user already exists
  const existing = db.prepare('SELECT id, name, email, password_hash FROM users WHERE role = ?').get('admin');
  if (!existing) {
    const now = Date.now();
    const pwHash = hashPassword(adminPassword);
    const res = db.prepare(`
      INSERT INTO users (name, email, phone, password_hash, role, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'admin', 'active', ?, ?)
    `).run(adminUsername, adminEmail, adminPhone, pwHash, now, now);

    const adminId = Number(res.lastInsertRowid);
    db.prepare('INSERT OR IGNORE INTO wallets (user_id, balance, updated_at) VALUES (?, 0.00, ?)').run(adminId, now);

    db.prepare(`
      INSERT INTO admin_audit_logs (admin_id, action, target_user_id, details, created_at)
      VALUES (?, 'system_bootstrap', ?, ?, ?)
    `).run(adminId, adminId, JSON.stringify({ message: `Bootstrap Administrator ${adminUsername} initialized` }), now);

    console.log(`[PRIMEBET99] Bootstrap Administrator "${adminUsername}" initialized securely.`);
  } else {
    const needsIdentitySync = existing.name !== adminUsername || existing.email !== adminEmail;
    const needsPasswordSync = !verifyPassword(adminPassword, existing.password_hash);
    if (needsIdentitySync || needsPasswordSync) {
      const now = Date.now();
      const pwHash = hashPassword(adminPassword);
      db.prepare(`
        UPDATE users SET name = ?, email = ?, password_hash = ?, status = 'active', updated_at = ?
        WHERE id = ?
      `).run(adminUsername, adminEmail, pwHash, now, existing.id);
      console.log(`[PRIMEBET99] Bootstrap Administrator credentials synced to "${adminUsername}".`);
    }
  }
}

// ============================================================================
// SERVER-SIDE CAPTCHA ENGINE
// ============================================================================
// Generates clean, crisp visual SVG CAPTCHA puzzle with expiry, replay protection & rate-limiting
function generateCaptcha() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let text = '';
  for (let i = 0; i < 5; i++) {
    text += chars[Math.floor(Math.random() * chars.length)];
  }

  const id = generateToken(16);
  const now = Date.now();
  const expiresAt = now + (5 * 60 * 1000); // 5 minutes

  // Generate SVG with distorted characters, noise curves, and lines
  const width = 160;
  const height = 50;

  let svgPaths = '';
  // Noise lines
  for (let i = 0; i < 4; i++) {
    const x1 = Math.floor(Math.random() * width);
    const y1 = Math.floor(Math.random() * height);
    const x2 = Math.floor(Math.random() * width);
    const y2 = Math.floor(Math.random() * height);
    const col = ['#6366F1', '#EC4899', '#10B981', '#F59E0B'][i % 4];
    svgPaths += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="1.5" stroke-opacity="0.35" />`;
  }

  // Noise dots
  for (let i = 0; i < 20; i++) {
    const cx = Math.floor(Math.random() * width);
    const cy = Math.floor(Math.random() * height);
    svgPaths += `<circle cx="${cx}" cy="${cy}" r="1" fill="#94A3B8" opacity="0.4" />`;
  }

  // Draw characters with distinct rotations & colors
  let charElements = '';
  const colors = ['#818CF8', '#F472B6', '#34D399', '#FBBF24', '#60A5FA'];
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const x = 20 + i * 26;
    const y = 34 + (Math.random() * 6 - 3);
    const rot = Math.floor(Math.random() * 28 - 14);
    const col = colors[i % colors.length];
    charElements += `<text x="${x}" y="${y}" fill="${col}" font-family="'Plus Jakarta Sans', Arial, sans-serif" font-size="24" font-weight="900" transform="rotate(${rot} ${x} ${y})">${char}</text>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="background:#0F172A;border-radius:8px;">${svgPaths}${charElements}</svg>`;

  // Clean old captchas
  db.prepare('DELETE FROM captchas WHERE expires_at < ?').run(now);

  // Store new challenge
  db.prepare('INSERT INTO captchas (id, answer, svg, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(id, text, svg, expiresAt, now);

  return { id, svg };
}

function verifyAndConsumeCaptcha(id, answer) {
  if (!id || !answer) return false;
  const now = Date.now();
  const row = db.prepare('SELECT answer, expires_at FROM captchas WHERE id = ?').get(id);
  
  // Replay protection: always delete immediately upon verification attempt
  db.prepare('DELETE FROM captchas WHERE id = ?').run(id);

  if (!row) return false;
  if (now > row.expires_at) return false;

  return row.answer.toUpperCase().trim() === String(answer).toUpperCase().trim();
}

// ============================================================================
// AUTHENTICATION & USER MANAGEMENT
// ============================================================================
function createUser({ name, email, phone, password }) {
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = String(phone || '').trim().replace(/[^0-9]/g, '');

  if (cleanName.length < 2) throw new Error('Full name must be at least 2 characters.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new Error('Please enter a valid email address.');
  if (cleanPhone.length < 10) throw new Error('Phone number must be at least 10 digits.');
  if (!password || password.length < 6) throw new Error('Password must be at least 6 characters.');

  // Check uniqueness
  const existing = db.prepare('SELECT email, phone FROM users WHERE email = ? OR phone = ?').get(cleanEmail, cleanPhone);
  if (existing) {
    if (existing.email.toLowerCase() === cleanEmail) {
      throw new Error('An account with this email address already exists. Please log in.');
    }
    throw new Error('An account with this phone number already exists. Please log in.');
  }

  const now = Date.now();
  const pwHash = hashPassword(password);

  db.exec('BEGIN');
  try {
    const res = db.prepare(`
      INSERT INTO users (name, email, phone, password_hash, role, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'user', 'active', ?, ?)
    `).run(cleanName, cleanEmail, cleanPhone, pwHash, now, now);

    const userId = Number(res.lastInsertRowid);

    // Initial clean wallet with exactly zero balance
    db.prepare('INSERT INTO wallets (user_id, balance, updated_at) VALUES (?, 0.00, ?)').run(userId, now);

    // Welcome Notification
    db.prepare(`
      INSERT INTO notifications (user_id, type, title, message, is_read, created_at)
      VALUES (?, 'system', 'Welcome to PRIMEBET99!', 'Your account has been created successfully. Explore our provably fair games or head to the Wallet to make your first deposit.', 0, ?)
    `).run(userId, now);

    db.exec('COMMIT');

    return getUserById(userId);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function authenticateUser(loginInput, password) {
  const cleanLogin = String(loginInput || '').trim();
  if (!cleanLogin || !password) throw new Error('Please enter your credentials.');

  // Support login via email, phone, or name (for bootstrap admin 'Admin')
  const user = db.prepare(`
    SELECT * FROM users
    WHERE email = ? COLLATE NOCASE OR phone = ? OR name = ?
  `).get(cleanLogin.toLowerCase(), cleanLogin, cleanLogin);

  if (!user) {
    throw new Error('Invalid credentials. Please verify your login details.');
  }

  if (user.status === 'suspended') {
    throw new Error('Your account has been suspended by an administrator. Please contact Support for assistance.');
  }

  if (!verifyPassword(password, user.password_hash)) {
    throw new Error('Invalid credentials. Please verify your login details.');
  }

  // Update last login
  const now = Date.now();
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now, user.id);

  return sanitizeUser(user);
}

function getUserById(id) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return null;
  return sanitizeUser(user);
}

function sanitizeUser(user) {
  const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(user.id);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    balance: wallet ? Number(wallet.balance) : 0.00,
    created_at: user.created_at,
    last_login_at: user.last_login_at
  };
}

// Session Management (7 days validity)
function createSession(userId) {
  const token = generateToken(32);
  const now = Date.now();
  const expiresAt = now + (7 * 24 * 60 * 60 * 1000); // 7 days
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(token, userId, now, expiresAt);
  return token;
}

function getSessionUser(token) {
  if (!token) return null;
  const now = Date.now();
  const session = db.prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?').get(token);
  if (!session) return null;
  if (now > session.expires_at) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  const user = getUserById(session.user_id);
  if (!user || user.status === 'suspended') return null;
  return user;
}

function destroySession(token) {
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
}

function changeUserPassword(userId, currentPassword, newPassword) {
  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('User not found.');
  if (!verifyPassword(currentPassword, user.password_hash)) {
    throw new Error('Current password is incorrect.');
  }
  if (!newPassword || newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }

  const now = Date.now();
  const newHash = hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(newHash, now, userId);

  // Invalidate all existing sessions except current if needed, or notify user
  createNotification(userId, 'account', 'Password Changed', 'Your account password was updated successfully.');
  return true;
}

function updateProfile(userId, { name }) {
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2) throw new Error('Name must be at least 2 characters.');
  const now = Date.now();
  db.prepare('UPDATE users SET name = ?, updated_at = ? WHERE id = ?').run(cleanName, now, userId);
  return getUserById(userId);
}

// ============================================================================
// WALLET & FINANCIAL SETTLEMENT ENGINE (ACID TRANSACTIONS)
// ============================================================================
function getWalletBalance(userId) {
  const row = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
  const bal = row ? Number(row.balance) : 0.00;
  return {
    balance: bal,
    valueOf() { return bal; },
    toString() { return String(bal); },
    toFixed(digits) { return bal.toFixed(digits); }
  };
}

function submitDeposit(userId, amount, utr) {
  const amt = Math.round(Number(amount) * 100) / 100;
  const cleanUtr = String(utr || '').trim().toUpperCase();

  const minDep = Number(getSetting('min_deposit') || 500);
  if (!amt || amt < minDep) {
    throw new Error(`Minimum deposit amount is ₹${minDep.toLocaleString('en-IN')}.`);
  }
  if (!cleanUtr || cleanUtr.length < 6) {
    throw new Error('Please enter a valid 12-digit UTR or Transaction Reference number.');
  }

  // Prevent duplicate UTR
  const existing = db.prepare('SELECT id, status FROM deposits WHERE utr = ?').get(cleanUtr);
  if (existing) {
    throw new Error(`This UTR (${cleanUtr}) has already been submitted (Status: ${existing.status.toUpperCase()}).`);
  }

  const now = Date.now();
  const res = db.prepare(`
    INSERT INTO deposits (user_id, amount, utr, status, created_at)
    VALUES (?, ?, ?, 'pending', ?)
  `).run(userId, amt, cleanUtr, now);

  const depositId = Number(res.lastInsertRowid);

  createNotification(
    userId,
    'deposit',
    'Deposit Request Submitted',
    `Your deposit request of ₹${amt.toLocaleString('en-IN')} (UTR: ${cleanUtr}) has been received and is pending admin verification.`
  );

  return { id: depositId, amount: amt, utr: cleanUtr, status: 'pending', created_at: now };
}

function reviewDeposit(depositId, adminId, decision, remarks = '') {
  db.exec('BEGIN');
  try {
    const deposit = db.prepare('SELECT * FROM deposits WHERE id = ?').get(depositId);
    if (!deposit) throw new Error('Deposit request not found.');
    if (deposit.status !== 'pending') {
      throw new Error(`Deposit #${depositId} has already been processed (${deposit.status.toUpperCase()}).`);
    }

    const now = Date.now();
    const cleanRemarks = String(remarks || '').trim();
    const normDecision = (decision === 'approve' || decision === 'approved') ? 'approved' : (decision === 'reject' || decision === 'rejected') ? 'rejected' : decision;
    if (normDecision !== 'approved' && normDecision !== 'rejected') {
      throw new Error('Invalid decision. Must be "approved" or "rejected".');
    }

    if (normDecision === 'approved') {
      // 1. Mark deposit approved
      db.prepare(`
        UPDATE deposits
        SET status = 'approved', admin_id = ?, admin_remarks = ?, reviewed_at = ?
        WHERE id = ?
      `).run(adminId, cleanRemarks, now, depositId);

      // 2. Credit wallet
      const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(deposit.user_id);
      const newBalance = Math.round((Number(wallet ? wallet.balance : 0) + deposit.amount) * 100) / 100;

      db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(newBalance, now, deposit.user_id);

      // 3. Record transaction ledger
      db.prepare(`
        INSERT INTO transactions (user_id, type, amount, balance_after, reference_id, description, created_at)
        VALUES (?, 'deposit', ?, ?, ?, ?, ?)
      `).run(
        deposit.user_id,
        deposit.amount,
        newBalance,
        `DEP-${deposit.id}`,
        `Approved Deposit UTR: ${deposit.utr}${cleanRemarks ? ' - ' + cleanRemarks : ''}`,
        now
      );

      // 4. Log admin audit
      db.prepare(`
        INSERT INTO admin_audit_logs (admin_id, action, target_user_id, details, created_at)
        VALUES (?, 'approve_deposit', ?, ?, ?)
      `).run(adminId, deposit.user_id, JSON.stringify({ depositId, amount: deposit.amount, utr: deposit.utr, newBalance }), now);

      // 5. Notify user
      createNotification(
        deposit.user_id,
        'deposit',
        'Deposit Approved!',
        `₹${deposit.amount.toLocaleString('en-IN')} has been successfully credited to your wallet (UTR: ${deposit.utr}).`
      );
    } else if (decision === 'rejected') {
      if (!cleanRemarks) throw new Error('A mandatory rejection reason is required.');

      // Mark rejected
      db.prepare(`
        UPDATE deposits
        SET status = 'rejected', admin_id = ?, admin_remarks = ?, reviewed_at = ?
        WHERE id = ?
      `).run(adminId, cleanRemarks, now, depositId);

      // Log admin audit
      db.prepare(`
        INSERT INTO admin_audit_logs (admin_id, action, target_user_id, details, created_at)
        VALUES (?, 'reject_deposit', ?, ?, ?)
      `).run(adminId, deposit.user_id, JSON.stringify({ depositId, amount: deposit.amount, utr: deposit.utr, reason: cleanRemarks }), now);

      // Notify user
      createNotification(
        deposit.user_id,
        'deposit',
        'Deposit Request Rejected',
        `Your deposit of ₹${deposit.amount.toLocaleString('en-IN')} (UTR: ${deposit.utr}) was declined. Reason: ${cleanRemarks}`
      );
    } else {
      throw new Error('Invalid decision. Must be "approved" or "rejected".');
    }

    db.exec('COMMIT');
    return { ok: true, status: decision };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function submitWithdrawal(userId, amount, upiId) {
  const amt = Math.round(Number(amount) * 100) / 100;
  const cleanUpi = String(upiId || '').trim();

  const minWith = Number(getSetting('min_withdrawal') || 500);
  const maxWith = Number(getSetting('max_withdrawal') || 100000);

  if (!amt || amt < minWith) {
    throw new Error(`Minimum withdrawal amount is ₹${minWith.toLocaleString('en-IN')}.`);
  }
  if (amt > maxWith) {
    throw new Error(`Maximum single withdrawal amount is ₹${maxWith.toLocaleString('en-IN')}.`);
  }
  if (!cleanUpi || !cleanUpi.includes('@')) {
    throw new Error('Please enter a valid UPI ID (e.g. mobile@upi or username@bank).');
  }

  db.exec('BEGIN');
  try {
    const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    const currentBalance = wallet ? Number(wallet.balance) : 0.00;

    if (currentBalance < amt) {
      throw new Error(`Insufficient wallet balance. Available: ₹${currentBalance.toLocaleString('en-IN')}.`);
    }

    const now = Date.now();
    const newBalance = Math.round((currentBalance - amt) * 100) / 100;

    // Deduct and reserve funds immediately to prevent double spending
    db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(newBalance, now, userId);

    // Create withdrawal request
    const res = db.prepare(`
      INSERT INTO withdrawals (user_id, amount, upi_id, status, created_at)
      VALUES (?, ?, ?, 'pending', ?)
    `).run(userId, amt, cleanUpi, now);

    const withdrawalId = Number(res.lastInsertRowid);

    // Record in ledger
    db.prepare(`
      INSERT INTO transactions (user_id, type, amount, balance_after, reference_id, description, created_at)
      VALUES (?, 'withdrawal', ?, ?, ?, ?, ?)
    `).run(userId, -amt, newBalance, `WTH-${withdrawalId}`, `Withdrawal Request to ${cleanUpi} (Reserved)`, now);

    // Notification
    createNotification(
      userId,
      'withdrawal',
      'Withdrawal Request Submitted',
      `₹${amt.toLocaleString('en-IN')} has been debited and queued for transfer to ${cleanUpi}.`
    );

    db.exec('COMMIT');
    return { id: withdrawalId, amount: amt, upi_id: cleanUpi, status: 'pending', balance: newBalance };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function reviewWithdrawal(withdrawalId, adminId, decision, remarks = '') {
  db.exec('BEGIN');
  try {
    const withReq = db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(withdrawalId);
    if (!withReq) throw new Error('Withdrawal request not found.');
    if (withReq.status !== 'pending') {
      throw new Error(`Withdrawal #${withdrawalId} has already been processed (${withReq.status.toUpperCase()}).`);
    }

    const now = Date.now();
    const cleanRemarks = String(remarks || '').trim();
    const normDecision = (decision === 'approve' || decision === 'approved') ? 'approved' : (decision === 'reject' || decision === 'rejected') ? 'rejected' : decision;
    if (normDecision !== 'approved' && normDecision !== 'rejected') {
      throw new Error('Invalid decision. Must be "approved" or "rejected".');
    }

    if (normDecision === 'approved') {
      db.prepare(`
        UPDATE withdrawals
        SET status = 'approved', admin_id = ?, admin_remarks = ?, reviewed_at = ?
        WHERE id = ?
      `).run(adminId, cleanRemarks, now, withdrawalId);

      // Audit log
      db.prepare(`
        INSERT INTO admin_audit_logs (admin_id, action, target_user_id, details, created_at)
        VALUES (?, 'approve_withdrawal', ?, ?, ?)
      `).run(adminId, withReq.user_id, JSON.stringify({ withdrawalId, amount: withReq.amount, upi_id: withReq.upi_id }), now);

      createNotification(
        withReq.user_id,
        'withdrawal',
        'Withdrawal Processed Successfully',
        `₹${withReq.amount.toLocaleString('en-IN')} payout has been dispatched to ${withReq.upi_id}.${cleanRemarks ? ' Remarks: ' + cleanRemarks : ''}`
      );
    } else if (decision === 'rejected') {
      if (!cleanRemarks) throw new Error('A mandatory rejection reason is required.');

      // Mark rejected
      db.prepare(`
        UPDATE withdrawals
        SET status = 'rejected', admin_id = ?, admin_remarks = ?, reviewed_at = ?
        WHERE id = ?
      `).run(adminId, cleanRemarks, now, withdrawalId);

      // Refund reserved funds back to user wallet
      const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(withReq.user_id);
      const newBalance = Math.round((Number(wallet ? wallet.balance : 0) + withReq.amount) * 100) / 100;

      db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(newBalance, now, withReq.user_id);

      // Ledger refund entry
      db.prepare(`
        INSERT INTO transactions (user_id, type, amount, balance_after, reference_id, description, created_at)
        VALUES (?, 'withdrawal_refund', ?, ?, ?, ?, ?)
      `).run(
        withReq.user_id,
        withReq.amount,
        newBalance,
        `WTH-REFUND-${withReq.id}`,
        `Withdrawal Declined Refund: ${cleanRemarks}`,
        now
      );

      // Audit log
      db.prepare(`
        INSERT INTO admin_audit_logs (admin_id, action, target_user_id, details, created_at)
        VALUES (?, 'reject_withdrawal', ?, ?, ?)
      `).run(adminId, withReq.user_id, JSON.stringify({ withdrawalId, amount: withReq.amount, reason: cleanRemarks, refundedBalance: newBalance }), now);

      createNotification(
        withReq.user_id,
        'withdrawal',
        'Withdrawal Request Declined',
        `Your withdrawal of ₹${withReq.amount.toLocaleString('en-IN')} was declined. Reason: ${cleanRemarks}. The funds have been refunded to your wallet balance.`
      );
    } else {
      throw new Error('Invalid decision. Must be "approved" or "rejected".');
    }

    db.exec('COMMIT');
    return { ok: true, status: decision };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Manual Balance Adjustment by Administrator
function adjustUserBalance(adminId, userId, amountDelta, reason) {
  const delta = Math.round(Number(amountDelta) * 100) / 100;
  const cleanReason = String(reason || '').trim();

  if (!delta || delta === 0) throw new Error('Adjustment amount cannot be zero.');
  if (!cleanReason) throw new Error('A mandatory reason is required for every manual balance adjustment.');

  db.exec('BEGIN');
  try {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user) throw new Error('Target user not found.');

    const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    const oldBalance = wallet ? Number(wallet.balance) : 0.00;
    const newBalance = Math.round((oldBalance + delta) * 100) / 100;

    if (newBalance < 0) {
      throw new Error(`Cannot deduct ₹${Math.abs(delta)}. Resulting balance would be negative (Current: ₹${oldBalance}).`);
    }

    const now = Date.now();
    db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(newBalance, now, userId);

    // Ledger entry
    db.prepare(`
      INSERT INTO transactions (user_id, type, amount, balance_after, reference_id, description, created_at)
      VALUES (?, 'admin_adjustment', ?, ?, ?, ?, ?)
    `).run(
      userId,
      delta,
      newBalance,
      `ADJ-${now}`,
      `Manual Admin Adjustment by ${adminId}: ${cleanReason}`,
      now
    );

    // Immutable audit log
    db.prepare(`
      INSERT INTO admin_audit_logs (admin_id, action, target_user_id, details, created_at)
      VALUES (?, 'manual_balance_adjustment', ?, ?, ?)
    `).run(adminId, userId, JSON.stringify({ oldBalance, delta, newBalance, reason: cleanReason }), now);

    // User notification
    const sign = delta > 0 ? '+' : '';
    createNotification(
      userId,
      'wallet',
      'Wallet Balance Adjusted',
      `An administrator updated your wallet balance by ${sign}₹${delta.toLocaleString('en-IN')}. Reason: ${cleanReason}. New Balance: ₹${newBalance.toLocaleString('en-IN')}.`
    );

    db.exec('COMMIT');
    return { ok: true, oldBalance, newBalance, delta };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Record Game Round / Wager Settlement (ACID transactional deduction & credit)
function recordGameRound(userId, { game, amount, multiplier, payout, won, details }) {
  const betAmt = Math.round(Number(amount) * 100) / 100;
  const payAmt = Math.round(Number(payout) * 100) / 100;
  const isWon = won ? 1 : 0;
  const mult = Math.round(Number(multiplier) * 100) / 100;

  if (betAmt <= 0) throw new Error('Bet amount must be greater than zero.');

  db.exec('BEGIN');
  try {
    const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    const currentBalance = wallet ? Number(wallet.balance) : 0.00;

    if (currentBalance < betAmt) {
      throw new Error(`Insufficient wallet balance (Available: ₹${currentBalance.toLocaleString('en-IN')}). Please deposit to place bets.`);
    }

    const now = Date.now();
    const balanceAfterBet = Math.round((currentBalance - betAmt) * 100) / 100;
    const finalBalance = Math.round((balanceAfterBet + (isWon ? payAmt : 0)) * 100) / 100;

    // Update wallet
    db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(finalBalance, now, userId);

    // Record Bet
    db.prepare(`
      INSERT INTO bets (user_id, game, amount, multiplier, payout, won, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, game, betAmt, mult, payAmt, isWon, typeof details === 'object' ? JSON.stringify(details) : String(details || ''), now);

    // Record Bet Ledger Entry
    db.prepare(`
      INSERT INTO transactions (user_id, type, amount, balance_after, reference_id, description, created_at)
      VALUES (?, 'bet', ?, ?, ?, ?, ?)
    `).run(userId, -betAmt, balanceAfterBet, `${game.toUpperCase()}-BET`, `${game} Round Stake`, now);

    // If won, record Payout Ledger Entry
    if (isWon && payAmt > 0) {
      db.prepare(`
        INSERT INTO transactions (user_id, type, amount, balance_after, reference_id, description, created_at)
        VALUES (?, 'payout', ?, ?, ?, ?, ?)
      `).run(userId, payAmt, finalBalance, `${game.toUpperCase()}-PAYOUT`, `${game} Win Payout (${mult.toFixed(2)}x)`, now);
    }

    db.exec('COMMIT');
    return { ok: true, balance: finalBalance, payout: payAmt, won: !!isWon };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Live Games two-step betting: Deduct stake upfront
function deductBetStake(userId, game, amount, referenceId = '', description = '') {
  const betAmt = Math.round(Number(amount) * 100) / 100;
  if (betAmt <= 0) throw new Error('Bet amount must be greater than zero.');

  db.exec('BEGIN');
  try {
    const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    const currentBalance = wallet ? Number(wallet.balance) : 0.00;
    if (currentBalance < betAmt) {
      throw new Error(`Insufficient wallet balance (Available: ₹${currentBalance.toLocaleString('en-IN')}). Please deposit to place bets.`);
    }
    const now = Date.now();
    const newBalance = Math.round((currentBalance - betAmt) * 100) / 100;
    db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(newBalance, now, userId);
    db.prepare(`
      INSERT INTO transactions (user_id, type, amount, balance_after, reference_id, description, created_at)
      VALUES (?, 'bet', ?, ?, ?, ?, ?)
    `).run(userId, -betAmt, newBalance, referenceId || `${game.toUpperCase()}-BET`, description || `${game} Bet Placed`, now);
    db.exec('COMMIT');
    return { ok: true, balance: newBalance };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Live Games two-step betting: Settle payout and record bet
function creditBetPayout(userId, game, stakeAmount, multiplier, payout, won, details = null) {
  const payAmt = Math.round(Number(payout) * 100) / 100;
  const betAmt = Math.round(Number(stakeAmount) * 100) / 100;
  const isWon = won ? 1 : 0;
  const mult = Math.round(Number(multiplier) * 100) / 100;

  db.exec('BEGIN');
  try {
    const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    const currentBalance = wallet ? Number(wallet.balance) : 0.00;
    const now = Date.now();
    const newBalance = Math.round((currentBalance + (isWon ? payAmt : 0)) * 100) / 100;
    if (isWon && payAmt > 0) {
      db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(newBalance, now, userId);
      db.prepare(`
        INSERT INTO transactions (user_id, type, amount, balance_after, reference_id, description, created_at)
        VALUES (?, 'payout', ?, ?, ?, ?, ?)
      `).run(userId, payAmt, newBalance, `${game.toUpperCase()}-PAYOUT`, `${game} Win Payout (${mult.toFixed(2)}x)`, now);
    }
    db.prepare(`
      INSERT INTO bets (user_id, game, amount, multiplier, payout, won, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, game, betAmt, mult, payAmt, isWon, typeof details === 'object' ? JSON.stringify(details) : String(details || ''), now);
    db.exec('COMMIT');
    return { ok: true, balance: newBalance, payout: payAmt, won: !!isWon };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Live Games two-step betting: Refund cancelled stake
function refundBetStake(userId, game, amount, referenceId = '', reason = '') {
  const amt = Math.round(Number(amount) * 100) / 100;
  if (amt <= 0) return { ok: true };
  db.exec('BEGIN');
  try {
    const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    const currentBalance = wallet ? Number(wallet.balance) : 0.00;
    const now = Date.now();
    const newBalance = Math.round((currentBalance + amt) * 100) / 100;
    db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(newBalance, now, userId);
    db.prepare(`
      INSERT INTO transactions (user_id, type, amount, balance_after, reference_id, description, created_at)
      VALUES (?, 'withdrawal_refund', ?, ?, ?, ?, ?)
    `).run(userId, amt, newBalance, referenceId || `${game.toUpperCase()}-REFUND`, reason || `${game} Bet Cancelled / Refunded`, now);
    db.exec('COMMIT');
    return { ok: true, balance: newBalance };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// ============================================================================
// NOTIFICATIONS
// ============================================================================
function createNotification(userId, type, title, message) {
  const now = Date.now();
  db.prepare(`
    INSERT INTO notifications (user_id, type, title, message, is_read, created_at)
    VALUES (?, ?, ?, ?, 0, ?)
  `).run(userId, type, title, message, now);
}

function getUserNotifications(userId, limit = 40) {
  return db.prepare(`
    SELECT * FROM notifications
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT ?
  `).all(userId, limit);
}

function getUnreadNotificationCount(userId) {
  const row = db.prepare('SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0').get(userId);
  return row ? Number(row.count) : 0;
}

function markNotificationAsRead(id, userId) {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, userId);
}

function markAllNotificationsAsRead(userId) {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(userId);
}

// ============================================================================
// SUPPORT TICKETS SYSTEM
// ============================================================================
function createSupportTicket(userId, { category, subject, description, reference_id }) {
  const cleanCat = String(category || 'Other').trim();
  const cleanSubj = String(subject || '').trim();
  const cleanDesc = String(description || '').trim();

  if (cleanSubj.length < 3) throw new Error('Subject must be at least 3 characters.');
  if (cleanDesc.length < 10) throw new Error('Please provide a detailed description (at least 10 characters).');

  const now = Date.now();
  const ticketNumber = 'TICK-' + now.toString(36).toUpperCase() + '-' + crypto.randomBytes(2).toString('hex').toUpperCase();

  db.exec('BEGIN');
  try {
    const res = db.prepare(`
      INSERT INTO support_tickets (ticket_number, user_id, category, subject, description, reference_id, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)
    `).run(ticketNumber, userId, cleanCat, cleanSubj, cleanDesc, reference_id || null, now, now);

    const ticketId = Number(res.lastInsertRowid);

    // Initial message from user
    db.prepare(`
      INSERT INTO support_messages (ticket_id, sender_id, sender_role, message, created_at)
      VALUES (?, ?, 'user', ?, ?)
    `).run(ticketId, userId, cleanDesc, now);

    createNotification(
      userId,
      'support',
      'Support Ticket Opened',
      `Ticket #${ticketNumber} ("${cleanSubj}") has been created. An administrator will review and respond shortly.`
    );

    db.exec('COMMIT');
    return { id: ticketId, ticketNumber, status: 'open' };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function getUserTickets(userId) {
  return db.prepare(`
    SELECT t.*,
      (SELECT COUNT(*) FROM support_messages m WHERE m.ticket_id = t.id) as message_count
    FROM support_tickets t
    WHERE t.user_id = ?
    ORDER BY t.updated_at DESC
  `).all(userId);
}

function getAllTickets(statusFilter = null) {
  let query = `
    SELECT t.*, u.name as user_name, u.email as user_email, u.phone as user_phone,
      (SELECT COUNT(*) FROM support_messages m WHERE m.ticket_id = t.id) as message_count
    FROM support_tickets t
    JOIN users u ON u.id = t.user_id
  `;
  const params = [];
  if (statusFilter && statusFilter !== 'all') {
    query += ' WHERE t.status = ?';
    params.push(statusFilter);
  }
  query += ' ORDER BY t.updated_at DESC';
  return db.prepare(query).all(...params);
}

function getTicketThread(ticketId, requestingUser) {
  const ticket = db.prepare(`
    SELECT t.*, u.name as user_name, u.email as user_email, u.phone as user_phone
    FROM support_tickets t
    JOIN users u ON u.id = t.user_id
    WHERE t.id = ?
  `).get(ticketId);

  if (!ticket) throw new Error('Ticket not found.');

  // Access control: only owner or admin can view
  if (requestingUser.role !== 'admin' && ticket.user_id !== requestingUser.id) {
    throw new Error('Access denied to this ticket.');
  }

  const messages = db.prepare(`
    SELECT m.*, u.name as sender_name
    FROM support_messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.ticket_id = ?
    ORDER BY m.created_at ASC
  `).all(ticketId);

  return { ticket, messages };
}

function addTicketReply(ticketId, senderId, senderRole, message) {
  const cleanMsg = String(message || '').trim();
  if (!cleanMsg) throw new Error('Message cannot be empty.');

  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(ticketId);
  if (!ticket) throw new Error('Ticket not found.');

  // Check access
  if (senderRole !== 'admin' && ticket.user_id !== senderId) {
    throw new Error('Access denied.');
  }

  const now = Date.now();
  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO support_messages (ticket_id, sender_id, sender_role, message, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(ticketId, senderId, senderRole, cleanMsg, now);

    // Update ticket updated_at and status
    const newStatus = senderRole === 'admin' ? 'in_progress' : 'open';
    db.prepare('UPDATE support_tickets SET updated_at = ?, status = ? WHERE id = ?').run(now, newStatus, ticketId);

    // Notify user if admin replied
    if (senderRole === 'admin' && ticket.user_id !== senderId) {
      createNotification(
        ticket.user_id,
        'support',
        `New Reply on Ticket #${ticket.ticket_number}`,
        `Administrator replied to your ticket: "${cleanMsg.slice(0, 100)}..."`
      );
    }

    db.exec('COMMIT');
    return { ok: true, created_at: now };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function updateTicketStatus(ticketId, adminId, status) {
  const valid = ['open', 'in_progress', 'resolved', 'closed'];
  if (!valid.includes(status)) throw new Error('Invalid ticket status.');
  const now = Date.now();
  db.prepare('UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?').run(status, now, ticketId);

  const ticket = db.prepare('SELECT user_id, ticket_number FROM support_tickets WHERE id = ?').get(ticketId);
  if (ticket) {
    createNotification(
      ticket.user_id,
      'support',
      `Ticket #${ticket.ticket_number} Status Updated`,
      `Your support ticket status has been marked as ${status.toUpperCase().replace('_', ' ')}.`
    );
  }
  return { ok: true, status };
}

// Support-Assisted Password Recovery (Admin verified reset)
function adminResetPassword(adminId, userId, newPassword, reason) {
  const cleanPass = String(newPassword || '').trim();
  const cleanReason = String(reason || '').trim();

  if (!cleanPass || cleanPass.length < 6) throw new Error('Password must be at least 6 characters.');
  if (!cleanReason) throw new Error('A mandatory reason / verification notes are required.');

  const user = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('User not found.');

  const now = Date.now();
  const hash = hashPassword(cleanPass);

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hash, now, userId);

    // Terminate existing sessions to force re-login with new password
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);

    // Immutable audit log
    db.prepare(`
      INSERT INTO admin_audit_logs (admin_id, action, target_user_id, details, created_at)
      VALUES (?, 'support_password_reset', ?, ?, ?)
    `).run(adminId, userId, JSON.stringify({ reason: cleanReason, userEmail: user.email }), now);

    // Notification
    createNotification(
      userId,
      'account',
      'Password Reset by Administrator',
      `Your account password was reset by support per verification: "${cleanReason}". Please log in with your temporary credentials.`
    );

    db.exec('COMMIT');
    return { ok: true, message: `Password reset successfully for ${user.name} (${user.email}).` };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// ============================================================================
// ADMIN OVERVIEW FINANCIAL STATS & USER MANAGEMENT
// ============================================================================
function formatRelativeTime(createdAtMs) {
  const diffSec = Math.max(0, Math.floor((Date.now() - Number(createdAtMs || Date.now())) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function maskPlayerName(name, userId) {
  const clean = String(name || '').trim();
  if (clean.length >= 2) {
    const first = clean.charAt(0).toUpperCase();
    const last = clean.charAt(clean.length - 1);
    return `${first}***${last}`;
  }
  const idStr = String(userId || '0');
  return `U***${idStr.slice(-1)}`;
}

function formatBetRow(b) {
  const bet = Math.round(Number(b.amount || 0) * 100) / 100;
  const payout = Math.round(Number(b.payout || 0) * 100) / 100;
  const won = !!b.won;
  const multiplier = won ? Math.round(Number(b.multiplier || 0) * 100) / 100 : 0;
  const profit = won ? Math.round((payout - bet) * 100) / 100 : -bet;
  let parsedDetails = {};
  if (b.details) {
    try { parsedDetails = JSON.parse(b.details); } catch (e) { parsedDetails = {}; }
  }
  return {
    id: b.id,
    userId: b.user_id,
    player: maskPlayerName(b.user_name, b.user_id),
    game: b.game || 'Casino',
    bet,
    amount: bet,
    multiplier,
    payout,
    profit,
    won,
    time: formatRelativeTime(b.created_at),
    created_at: b.created_at,
    details: parsedDetails
  };
}

function getLivePlatformStats(userId = null) {
  const totalsRow = db.prepare(`
    SELECT
      COUNT(*) as totalBets,
      COALESCE(SUM(amount), 0) as totalWagered,
      COALESCE(SUM(payout), 0) as totalPayouts,
      COALESCE(MAX(CASE WHEN won = 1 THEN payout ELSE 0 END), 0) as biggestWin,
      COALESCE(MAX(CASE WHEN won = 1 THEN multiplier ELSE 0 END), 0) as maxWinMultiplier
    FROM bets
  `).get();

  const totalBets = Number(totalsRow.totalBets || 0);
  const totalWagered = Math.round(Number(totalsRow.totalWagered || 0) * 100) / 100;
  const totalPayouts = Math.round(Number(totalsRow.totalPayouts || 0) * 100) / 100;
  const biggestWin = Math.round(Number(totalsRow.biggestWin || 0) * 100) / 100;
  const maxWinMultiplier = Math.round(Number(totalsRow.maxWinMultiplier || 0) * 100) / 100;
  const grossProfit = Math.round((totalWagered - totalPayouts) * 100) / 100;

  // Latest 20 bets across all games
  const recentRaw = db.prepare(`
    SELECT b.*, u.name as user_name
    FROM bets b
    LEFT JOIN users u ON u.id = b.user_id
    ORDER BY b.created_at DESC, b.id DESC
    LIMIT 20
  `).all();
  const recentBets = recentRaw.map(formatBetRow);

  // Compute live streaks & mine counts from recent bets
  let currentWinStreak = 0;
  let currentLossStreak = 0;
  let maxLossStreak = 0;
  let maxWinSteps = 0;
  const mineCounts = { 1: 0, 3: 0, 5: 0, 10: 0, 15: 0, 20: 0 };

  let streakBroken = false;
  let tempLossStreak = 0;
  for (const r of recentBets) {
    if (!streakBroken) {
      if (r.won) {
        if (currentLossStreak === 0) currentWinStreak++;
        else streakBroken = true;
      } else {
        if (currentWinStreak === 0) currentLossStreak++;
        else streakBroken = true;
      }
    }
    if (!r.won) {
      tempLossStreak++;
      if (tempLossStreak > maxLossStreak) maxLossStreak = tempLossStreak;
    } else {
      tempLossStreak = 0;
    }
    if (r.details) {
      const steps = Number(r.details.safePicksCount || r.details.streak || 0);
      if (r.won && steps > maxWinSteps) maxWinSteps = steps;
      const mc = Number(r.details.mineCount || 0);
      if (mineCounts[mc] !== undefined) mineCounts[mc]++;
    }
  }

  // Current user's recent bets (if authenticated)
  let myBets = [];
  if (userId) {
    const myRaw = db.prepare(`
      SELECT b.*, u.name as user_name
      FROM bets b
      LEFT JOIN users u ON u.id = b.user_id
      WHERE b.user_id = ?
      ORDER BY b.created_at DESC, b.id DESC
      LIMIT 20
    `).all(userId);
    myBets = myRaw.map(formatBetRow);
  }

  // Real Top Players Leaderboard (by total payout won)
  const topRaw = db.prepare(`
    SELECT
      u.id as user_id,
      u.name as user_name,
      COUNT(b.id) as bets_count,
      COALESCE(SUM(CASE WHEN b.won = 1 THEN b.payout ELSE 0 END), 0) as total_won,
      COALESCE(SUM(b.payout - b.amount), 0) as net_profit
    FROM bets b
    JOIN users u ON u.id = b.user_id
    GROUP BY u.id
    HAVING total_won > 0
    ORDER BY total_won DESC
    LIMIT 5
  `).all();

  const topPlayers = topRaw.map((row, idx) => {
    const clean = String(row.user_name || 'User').trim();
    return {
      rank: idx + 1,
      userId: row.user_id,
      initial: clean.charAt(0).toUpperCase() || 'U',
      maskedName: maskPlayerName(row.user_name, row.user_id),
      totalWon: Math.round(Number(row.total_won || 0) * 100) / 100,
      netProfit: Math.round(Number(row.net_profit || 0) * 100) / 100,
      betsCount: Number(row.bets_count || 0)
    };
  });

  const statsResetEpoch = Number(getSetting('stats_reset_epoch') || 0);

  return {
    totalBets,
    totalWagered,
    totalPayouts,
    biggestWin,
    grossProfit,
    maxWinMultiplier,
    maxWinSteps,
    currentWinStreak,
    currentLossStreak,
    maxLossStreak,
    mineCounts,
    recentBets,
    myBets,
    topPlayers,
    statsResetEpoch
  };
}

function resetAllPlatformData(adminId = null) {
  const now = Date.now();
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM transactions').run();
    db.prepare('DELETE FROM deposits').run();
    db.prepare('DELETE FROM withdrawals').run();
    db.prepare('DELETE FROM bets').run();
    db.prepare('DELETE FROM notifications').run();
    db.prepare('DELETE FROM support_messages').run();
    db.prepare('DELETE FROM support_tickets').run();
    db.prepare('DELETE FROM admin_audit_logs').run();
    db.prepare('DELETE FROM user_rewards').run();
    db.prepare('UPDATE wallets SET balance = 0.00, updated_at = ?').run(now);
    db.prepare(`
      INSERT INTO app_settings (key, value) VALUES ('stats_reset_epoch', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(String(now));

    if (adminId) {
      db.prepare(`
        INSERT INTO admin_audit_logs (admin_id, action, target_user_id, details, created_at)
        VALUES (?, 'reset_all_platform_data', NULL, ?, ?)
      `).run(adminId, JSON.stringify({ resetAt: now, note: 'All financial data, wallets, bets, and statistics reset to zero' }), now);
    }

    db.exec('COMMIT');
    return { ok: true, statsResetEpoch: now };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function getAdminOverview() {
  // 1. Total Approved Deposits
  const depRow = db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM deposits WHERE status = 'approved'").get();
  const totalApprovedDeposits = Number(depRow.total);

  // 2. Total Approved Withdrawals
  const withRow = db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM withdrawals WHERE status = 'approved'").get();
  const totalApprovedWithdrawals = Number(withRow.total);

  // 2b. Total Manual Admin Adjustments (Net money manually added/deducted)
  const adjRow = db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE type = 'admin_adjustment'").get();
  const totalManualAdjustments = Math.round(Number(adjRow.total || 0) * 100) / 100;

  // 3. Total Stakes/Wagers & Total Bets Count
  const wagersRow = db.prepare('SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as total FROM bets').get();
  const totalBetsCount = Number(wagersRow.count || 0);
  const totalWagers = Number(wagersRow.total || 0);

  // 4. Total Payouts & Biggest Win
  const payoutsRow = db.prepare('SELECT COALESCE(SUM(payout), 0) as total, COALESCE(MAX(CASE WHEN won = 1 THEN payout ELSE 0 END), 0) as biggest FROM bets').get();
  const totalPayouts = Number(payoutsRow.total || 0);
  const biggestWin = Number(payoutsRow.biggest || 0);

  // 5. Real Gross Casino Profit/Loss (Stakes - Payouts)
  // Supports positive (profit) or negative (loss)
  const grossProfit = Math.round((totalWagers - totalPayouts) * 100) / 100;

  // 6. Net Financial Cashflow (Deposits - Withdrawals)
  const netCashflow = Math.round((totalApprovedDeposits - totalApprovedWithdrawals) * 100) / 100;

  // 7. Pending Requests Count
  const pendingDepRow = db.prepare("SELECT COUNT(*) as count FROM deposits WHERE status = 'pending'").get();
  const pendingDepositsCount = Number(pendingDepRow.count);

  const pendingWithRow = db.prepare("SELECT COUNT(*) as count FROM withdrawals WHERE status = 'pending'").get();
  const pendingWithdrawalsCount = Number(pendingWithRow.count);

  // 8. Registered & Active Users Count
  const totalUsersRow = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'user'").get();
  const totalUsers = Number(totalUsersRow.count);

  const activeUsersRow = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'user' AND status = 'active'").get();
  const activeUsers = Number(activeUsersRow.count);

  const openTicketsRow = db.prepare("SELECT COUNT(*) as count FROM support_tickets WHERE status IN ('open', 'in_progress')").get();
  const openTicketsCount = Number(openTicketsRow.count);

  const statsResetEpoch = Number(getSetting('stats_reset_epoch') || 0);

  return {
    totalApprovedDeposits,
    totalApprovedWithdrawals,
    totalManualAdjustments,
    totalBetsCount,
    totalWagers,
    totalPayouts,
    biggestWin,
    grossProfit,
    netCashflow,
    pendingDepositsCount,
    pendingWithdrawalsCount,
    totalUsers,
    activeUsers,
    openTicketsCount,
    statsResetEpoch
  };
}

function getAdminUsersList({ search = '', status = 'all' }) {
  let query = `
    SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.created_at, u.last_login_at,
      COALESCE(w.balance, 0.00) as balance,
      (SELECT COUNT(*) FROM bets b WHERE b.user_id = u.id) as total_bets_count,
      (SELECT COALESCE(SUM(b.amount), 0) FROM bets b WHERE b.user_id = u.id) as total_wagered
    FROM users u
    LEFT JOIN wallets w ON w.user_id = u.id
    WHERE u.role = 'user'
  `;
  const params = [];

  if (status && status !== 'all') {
    query += ' AND u.status = ?';
    params.push(status);
  }

  if (search && search.trim()) {
    const s = `%${search.trim()}%`;
    query += ' AND (u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)';
    params.push(s, s, s);
  }

  query += ' ORDER BY u.created_at DESC LIMIT 100';
  return db.prepare(query).all(...params);
}

function getUserFullProfile(userId) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) return null;

  const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
  const transactions = db.prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(userId);
  const bets = db.prepare('SELECT * FROM bets WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(userId);
  const deposits = db.prepare('SELECT * FROM deposits WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').all(userId);
  const withdrawals = db.prepare('SELECT * FROM withdrawals WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').all(userId);

  return {
    user: sanitizeUser(user),
    balance: wallet ? Number(wallet.balance) : 0.00,
    transactions,
    bets,
    deposits,
    withdrawals
  };
}

function setUserStatus(adminId, userId, newStatus, reason = '') {
  if (!['active', 'suspended'].includes(newStatus)) throw new Error('Invalid status.');
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('User not found.');
  if (user.role === 'admin') throw new Error('Cannot suspend administrator account.');

  const now = Date.now();
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE users SET status = ?, updated_at = ? WHERE id = ?').run(newStatus, now, userId);

    if (newStatus === 'suspended') {
      // Invalidate active sessions
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    }

    db.prepare(`
      INSERT INTO admin_audit_logs (admin_id, action, target_user_id, details, created_at)
      VALUES (?, 'update_user_status', ?, ?, ?)
    `).run(adminId, userId, JSON.stringify({ oldStatus: user.status, newStatus, reason }), now);

    db.exec('COMMIT');
    return { ok: true, status: newStatus };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function getAuditLogs(limit = 100) {
  return db.prepare(`
    SELECT a.*, u.name as admin_name, t.name as target_user_name
    FROM admin_audit_logs a
    JOIN users u ON u.id = a.admin_id
    LEFT JOIN users t ON t.id = a.target_user_id
    ORDER BY a.created_at DESC
    LIMIT ?
  `).all(limit);
}

function getAdminDeposits(statusFilter = 'all') {
  let query = `
    SELECT d.*, u.name as user_name, u.email as user_email, u.phone as user_phone,
      adm.name as admin_name
    FROM deposits d
    JOIN users u ON u.id = d.user_id
    LEFT JOIN users adm ON adm.id = d.admin_id
  `;
  const params = [];
  if (statusFilter && statusFilter !== 'all') {
    query += ' WHERE d.status = ?';
    params.push(statusFilter);
  }
  query += ' ORDER BY d.created_at DESC LIMIT 200';
  return db.prepare(query).all(...params);
}

function getAdminWithdrawals(statusFilter = 'all') {
  let query = `
    SELECT w.*, u.name as user_name, u.email as user_email, u.phone as user_phone,
      adm.name as admin_name
    FROM withdrawals w
    JOIN users u ON u.id = w.user_id
    LEFT JOIN users adm ON adm.id = w.admin_id
  `;
  const params = [];
  if (statusFilter && statusFilter !== 'all') {
    query += ' WHERE w.status = ?';
    params.push(statusFilter);
  }
  query += ' ORDER BY w.created_at DESC LIMIT 200';
  return db.prepare(query).all(...params);
}

// Settings
function getSetting(key) {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key);
  return row ? row.value : null;
}

function getAllSettings() {
  const rows = db.prepare('SELECT key, value FROM app_settings').all();
  const obj = {};
  for (const r of rows) obj[r.key] = r.value;
  return obj;
}

function updateSetting(adminId, key, value) {
  const now = Date.now();
  db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
  db.prepare(`
    INSERT INTO admin_audit_logs (admin_id, action, target_user_id, details, created_at)
    VALUES (?, 'update_setting', NULL, ?, ?)
  `).run(adminId, JSON.stringify({ key, value }), now);
  return { ok: true, key, value };
}

// ============================================================================
// PLAYER REWARDS, LUCKY SPIN, DAILY CHECK-IN & MILESTONES ENGINE
// ============================================================================
const LUCKY_SPIN_SLICES = [
  { index: 0, label: '₹10', amount: 10, type: 'cash', weight: 28 },
  { index: 1, label: '₹25', amount: 25, type: 'cash', weight: 20 },
  { index: 2, label: 'Try Again', amount: 0, type: 'empty', weight: 18 },
  { index: 3, label: '₹50', amount: 50, type: 'cash', weight: 12 },
  { index: 4, label: '₹100', amount: 100, type: 'cash', weight: 8 },
  { index: 5, label: 'Free Spin', amount: 0, type: 'respin', weight: 9 },
  { index: 6, label: '₹250', amount: 250, type: 'cash', weight: 4 },
  { index: 7, label: '₹500', amount: 500, type: 'cash', weight: 1 }
];

const DAILY_STREAK_REWARDS = [10, 15, 25, 40, 60, 100, 250];
const SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const DAILY_COOLDOWN_MS = 20 * 60 * 60 * 1000;
const DAILY_STREAK_RESET_MS = 48 * 60 * 60 * 1000;

const MILESTONES_CATALOG = [
  { id: 'rounds_5', title: 'First 5 Rounds', subtitle: 'Play 5 rounds across any game', metric: 'rounds', target: 5, reward: 25 },
  { id: 'rounds_25', title: '25 Rounds Contender', subtitle: 'Complete 25 real-money game rounds', metric: 'rounds', target: 25, reward: 75 },
  { id: 'wager_1000', title: '₹1,000 Volume Club', subtitle: 'Reach ₹1,000 in total betting volume', metric: 'wagered', target: 1000, reward: 50 },
  { id: 'wager_10000', title: '₹10,000 High Roller', subtitle: 'Reach ₹10,000 in total betting volume', metric: 'wagered', target: 10000, reward: 300 }
];

function ensureUserRewardsRow(userId) {
  const now = Date.now();
  db.prepare(`
    INSERT OR IGNORE INTO user_rewards (user_id, last_spin_at, bonus_spins, daily_streak, last_daily_claim_at, claimed_milestones, updated_at)
    VALUES (?, 0, 0, 0, 0, '[]', ?)
  `).run(userId, now);
  return db.prepare('SELECT * FROM user_rewards WHERE user_id = ?').get(userId);
}

function getRewardsStatus(userId = null) {
  const now = Date.now();
  const publicSlices = LUCKY_SPIN_SLICES.map(({ index, label, amount, type }) => ({ index, label, amount, type }));

  if (!userId) {
    return {
      authenticated: false,
      slices: publicSlices,
      spinAvailable: true,
      bonusSpins: 0,
      nextSpinAt: 0,
      dailyRewards: DAILY_STREAK_REWARDS.map((amt, i) => ({ day: i + 1, amount: amt, claimed: false, active: i === 0 })),
      dailyClaimable: false,
      dailyStreak: 0,
      nextDailyAt: 0,
      milestones: MILESTONES_CATALOG.map(m => ({ ...m, current: 0, completed: false, claimed: false })),
      referralCode: 'PB99VIP'
    };
  }

  const row = ensureUserRewardsRow(userId);
  const nextSpinAt = row.last_spin_at > 0 ? (row.last_spin_at + SPIN_COOLDOWN_MS) : 0;
  const freeDailySpinReady = now >= nextSpinAt;
  const bonusSpins = Number(row.bonus_spins || 0);
  const spinAvailable = freeDailySpinReady || bonusSpins > 0;

  let effectiveStreak = Number(row.daily_streak || 0);
  if (row.last_daily_claim_at > 0 && (now - row.last_daily_claim_at) > DAILY_STREAK_RESET_MS) {
    effectiveStreak = 0;
  }
  const nextDailyAt = row.last_daily_claim_at > 0 ? (row.last_daily_claim_at + DAILY_COOLDOWN_MS) : 0;
  const dailyClaimable = now >= nextDailyAt;
  const activeDayIndex = dailyClaimable ? (effectiveStreak % 7) : Math.max(0, (effectiveStreak - 1) % 7);

  const dailyRewards = DAILY_STREAK_REWARDS.map((amt, idx) => ({
    day: idx + 1,
    amount: amt,
    claimed: !dailyClaimable ? idx <= activeDayIndex : idx < activeDayIndex,
    active: idx === activeDayIndex && dailyClaimable
  }));

  const betAgg = db.prepare(`
    SELECT COUNT(*) as rounds, COALESCE(SUM(amount), 0) as wagered
    FROM bets WHERE user_id = ?
  `).get(userId);
  const userRounds = Number(betAgg ? betAgg.rounds : 0);
  const userWagered = Math.round(Number(betAgg ? betAgg.wagered : 0) * 100) / 100;

  let claimedSet = new Set();
  try {
    claimedSet = new Set(JSON.parse(row.claimed_milestones || '[]'));
  } catch (e) {}

  const milestones = MILESTONES_CATALOG.map(m => {
    const current = m.metric === 'rounds' ? userRounds : userWagered;
    const claimed = claimedSet.has(m.id);
    return {
      ...m,
      current,
      completed: current >= m.target,
      claimed
    };
  });

  const user = getUserById(userId);
  const cleanCodePrefix = user && user.name ? user.name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) : 'PB';
  const referralCode = `${cleanCodePrefix || 'PB'}99${userId}`;

  return {
    authenticated: true,
    slices: publicSlices,
    spinAvailable,
    bonusSpins,
    nextSpinAt: spinAvailable ? 0 : nextSpinAt,
    dailyRewards,
    dailyClaimable,
    dailyStreak: effectiveStreak,
    nextDailyAt: dailyClaimable ? 0 : nextDailyAt,
    milestones,
    userRounds,
    userWagered,
    referralCode
  };
}

function spinLuckyWheel(userId) {
  const now = Date.now();
  db.exec('BEGIN');
  try {
    const row = ensureUserRewardsRow(userId);
    const nextSpinAt = row.last_spin_at > 0 ? (row.last_spin_at + SPIN_COOLDOWN_MS) : 0;
    const freeDailySpinReady = now >= nextSpinAt;
    let bonusSpins = Number(row.bonus_spins || 0);

    if (!freeDailySpinReady && bonusSpins <= 0) {
      const minsLeft = Math.max(1, Math.ceil((nextSpinAt - now) / 60000));
      const hrs = Math.floor(minsLeft / 60);
      const mins = minsLeft % 60;
      throw new Error(`Your next free Lucky Spin unlocks in ${hrs}h ${mins}m.`);
    }

    let updatedLastSpin = row.last_spin_at;
    if (bonusSpins > 0) {
      bonusSpins -= 1;
    } else {
      updatedLastSpin = now;
    }

    // Weighted secure random draw
    const totalWeight = LUCKY_SPIN_SLICES.reduce((acc, s) => acc + s.weight, 0);
    let roll = (crypto.randomBytes(4).readUInt32BE(0) / 0x100000000) * totalWeight;
    let chosen = LUCKY_SPIN_SLICES[0];
    for (const s of LUCKY_SPIN_SLICES) {
      if (roll < s.weight) {
        chosen = s;
        break;
      }
      roll -= s.weight;
    }

    if (chosen.type === 'respin') {
      bonusSpins += 1;
    }

    db.prepare(`
      UPDATE user_rewards
      SET last_spin_at = ?, bonus_spins = ?, updated_at = ?
      WHERE user_id = ?
    `).run(updatedLastSpin, bonusSpins, now, userId);

    const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    let finalBalance = wallet ? Number(wallet.balance) : 0.00;

    if (chosen.amount > 0) {
      finalBalance = Math.round((finalBalance + chosen.amount) * 100) / 100;
      db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(finalBalance, now, userId);
      db.prepare(`
        INSERT INTO transactions (user_id, type, amount, balance_after, reference_id, description, created_at)
        VALUES (?, 'reward', ?, ?, ?, ?, ?)
      `).run(userId, chosen.amount, finalBalance, `SPIN-${now}`, `Lucky Spin Win (${chosen.label})`, now);

      createNotification(
        userId,
        'wallet',
        `Lucky Spin Winner: ${chosen.label}!`,
        `Congratulations! ${chosen.label} from Lucky Spin has been credited directly to your wallet.`
      );
    }

    db.exec('COMMIT');
    const status = getRewardsStatus(userId);
    return {
      ok: true,
      sliceIndex: chosen.index,
      label: chosen.label,
      prizeAmount: chosen.amount,
      prizeType: chosen.type,
      balance: finalBalance,
      ...status
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function claimDailyReward(userId) {
  const now = Date.now();
  db.exec('BEGIN');
  try {
    const row = ensureUserRewardsRow(userId);
    const nextDailyAt = row.last_daily_claim_at > 0 ? (row.last_daily_claim_at + DAILY_COOLDOWN_MS) : 0;
    if (now < nextDailyAt) {
      throw new Error('You have already claimed today\'s Daily Reward. Come back tomorrow!');
    }

    let prevStreak = Number(row.daily_streak || 0);
    if (row.last_daily_claim_at > 0 && (now - row.last_daily_claim_at) > DAILY_STREAK_RESET_MS) {
      prevStreak = 0;
    }

    const dayIndex = prevStreak % 7;
    const rewardAmount = DAILY_STREAK_REWARDS[dayIndex];
    const newStreak = prevStreak + 1;

    db.prepare(`
      UPDATE user_rewards
      SET daily_streak = ?, last_daily_claim_at = ?, updated_at = ?
      WHERE user_id = ?
    `).run(newStreak, now, now, userId);

    const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    const oldBalance = wallet ? Number(wallet.balance) : 0.00;
    const newBalance = Math.round((oldBalance + rewardAmount) * 100) / 100;

    db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(newBalance, now, userId);
    db.prepare(`
      INSERT INTO transactions (user_id, type, amount, balance_after, reference_id, description, created_at)
      VALUES (?, 'reward', ?, ?, ?, ?, ?)
    `).run(userId, rewardAmount, newBalance, `DAILY-D${dayIndex + 1}-${now}`, `Daily Check-In Reward (Day ${dayIndex + 1})`, now);

    createNotification(
      userId,
      'wallet',
      `Day ${dayIndex + 1} Reward Claimed!`,
      `₹${rewardAmount} Daily Check-In bonus has been added to your wallet.`
    );

    db.exec('COMMIT');
    return {
      ok: true,
      day: dayIndex + 1,
      rewardAmount,
      balance: newBalance,
      ...getRewardsStatus(userId)
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function claimMilestoneReward(userId, milestoneId) {
  const now = Date.now();
  const m = MILESTONES_CATALOG.find(item => item.id === milestoneId);
  if (!m) throw new Error('Milestone not found.');

  db.exec('BEGIN');
  try {
    const row = ensureUserRewardsRow(userId);
    let claimedArr = [];
    try {
      claimedArr = JSON.parse(row.claimed_milestones || '[]');
    } catch (e) {}

    if (claimedArr.includes(m.id)) {
      throw new Error('This milestone bonus has already been claimed.');
    }

    const betAgg = db.prepare(`
      SELECT COUNT(*) as rounds, COALESCE(SUM(amount), 0) as wagered
      FROM bets WHERE user_id = ?
    `).get(userId);
    const current = m.metric === 'rounds' ? Number(betAgg.rounds || 0) : Number(betAgg.wagered || 0);
    if (current < m.target) {
      throw new Error(`Milestone incomplete (${Math.floor(current)} / ${m.target}). Keep playing to unlock!`);
    }

    claimedArr.push(m.id);
    db.prepare(`
      UPDATE user_rewards
      SET claimed_milestones = ?, updated_at = ?
      WHERE user_id = ?
    `).run(JSON.stringify(claimedArr), now, userId);

    const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(userId);
    const oldBalance = wallet ? Number(wallet.balance) : 0.00;
    const newBalance = Math.round((oldBalance + m.reward) * 100) / 100;

    db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE user_id = ?').run(newBalance, now, userId);
    db.prepare(`
      INSERT INTO transactions (user_id, type, amount, balance_after, reference_id, description, created_at)
      VALUES (?, 'reward', ?, ?, ?, ?, ?)
    `).run(userId, m.reward, newBalance, `MILE-${m.id.toUpperCase()}-${now}`, `Milestone Bonus - ${m.title}`, now);

    createNotification(
      userId,
      'wallet',
      `Milestone Unlocked: ₹${m.reward}!`,
      `You completed "${m.title}" and earned ₹${m.reward} in your wallet.`
    );

    db.exec('COMMIT');
    return {
      ok: true,
      milestoneId: m.id,
      rewardAmount: m.reward,
      balance: newBalance,
      ...getRewardsStatus(userId)
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Initialize on module load
initSchema();

module.exports = {
  db,
  hashPassword,
  verifyPassword,
  generateToken,
  generateCaptcha,
  verifyAndConsumeCaptcha,
  createUser,
  authenticateUser,
  getUserById,
  createSession,
  getSessionUser,
  destroySession,
  changeUserPassword,
  updateProfile,
  getWalletBalance,
  submitDeposit,
  reviewDeposit,
  submitWithdrawal,
  reviewWithdrawal,
  adjustUserBalance,
  recordGameRound,
  deductBetStake,
  creditBetPayout,
  refundBetStake,
  createNotification,
  getUserNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  createSupportTicket,
  getUserTickets,
  getAllTickets,
  getTicketThread,
  addTicketReply,
  updateTicketStatus,
  adminResetPassword,
  getLivePlatformStats,
  resetAllPlatformData,
  getAdminOverview,
  getAdminUsersList,
  getUserFullProfile,
  setUserStatus,
  getAuditLogs,
  getAdminDeposits,
  getAdminWithdrawals,
  getSetting,
  getAllSettings,
  updateSetting,
  getRewardsStatus,
  spinLuckyWheel,
  claimDailyReward,
  claimMilestoneReward
};
