const express = require('express');
const bcrypt = require('bcryptjs');
const { db } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

function publicUser(u) {
  return { id: u.id, email: u.email, name: u.name, role: u.role, dealer_id: u.dealer_id };
}

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email).toLowerCase().trim());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  req.session.user = publicUser(user);
  res.json({ user: req.session.user });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

router.get('/me', (req, res) => {
  res.json({ user: req.session.user || null });
});

// Admins and dealers can create accounts (dealer creates their own customers).
router.post('/users', requireAuth, requireRole('admin', 'dealer'), (req, res) => {
  const actor = req.session.user;
  const { email, password, name, role } = req.body || {};
  if (!email || !password || !name || !role) return res.status(400).json({ error: 'email, password, name, and role are required.' });

  if (actor.role === 'dealer' && role !== 'customer') {
    return res.status(403).json({ error: 'Dealers may only create customer accounts.' });
  }
  if (!['admin', 'dealer', 'customer'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });

  const dealer_id = role === 'customer' ? (actor.role === 'dealer' ? actor.id : (req.body.dealer_id || null)) : null;

  try {
    const hash = bcrypt.hashSync(password, 10);
    const info = db.prepare(
      'INSERT INTO users (email, password_hash, name, role, dealer_id) VALUES (?,?,?,?,?)'
    ).run(String(email).toLowerCase().trim(), hash, name, role, dealer_id);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ user: publicUser(user) });
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'A user with that email already exists.' });
    res.status(500).json({ error: 'Could not create user.' });
  }
});

// Dealers listing for admin (e.g. to assign projects/customers)
router.get('/dealers', requireAuth, requireRole('admin'), (req, res) => {
  const dealers = db.prepare("SELECT id, email, name FROM users WHERE role = 'dealer' ORDER BY name").all();
  res.json({ dealers });
});

module.exports = router;
