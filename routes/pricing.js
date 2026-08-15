const express = require('express');
const { db } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireRole('admin', 'dealer'));

router.get('/', (req, res) => {
  const user = req.session.user;
  const rows = user.role === 'admin'
    ? db.prepare('SELECT * FROM pricing_catalog WHERE dealer_id IS NULL ORDER BY system, type').all()
    : db.prepare('SELECT * FROM pricing_catalog WHERE dealer_id IS NULL OR dealer_id = ? ORDER BY system, type').all(user.id);
  res.json({ pricing: rows });
});

router.post('/', (req, res) => {
  const user = req.session.user;
  const { system, type, barcode, profile_lf_cost, glass_sf_cost, face, depth } = req.body || {};
  if (!system || !type) return res.status(400).json({ error: 'system and type are required.' });
  const dealer_id = user.role === 'dealer' ? user.id : null;
  const info = db.prepare(
    `INSERT INTO pricing_catalog (dealer_id, system, type, barcode, profile_lf_cost, glass_sf_cost, face, depth) VALUES (?,?,?,?,?,?,?,?)`
  ).run(dealer_id, system, type, barcode || '', +profile_lf_cost || 0, +glass_sf_cost || 0, +face || 2, +depth || 3);
  res.status(201).json({ pricing: db.prepare('SELECT * FROM pricing_catalog WHERE id = ?').get(info.lastInsertRowid) });
});

function ownedRow(req) {
  const user = req.session.user;
  const row = db.prepare('SELECT * FROM pricing_catalog WHERE id = ?').get(req.params.id);
  if (!row) return null;
  if (user.role === 'admin' && row.dealer_id === null) return row;
  if (user.role === 'dealer' && row.dealer_id === user.id) return row;
  return null;
}

router.put('/:id', (req, res) => {
  const row = ownedRow(req);
  if (!row) return res.status(404).json({ error: 'Pricing row not found or not editable.' });
  const fields = ['system', 'type', 'barcode', 'profile_lf_cost', 'glass_sf_cost', 'face', 'depth'];
  const updates = [], values = [];
  fields.forEach(f => {
    if (Object.prototype.hasOwnProperty.call(req.body || {}, f)) { updates.push(`${f} = ?`); values.push(req.body[f]); }
  });
  if (updates.length) {
    values.push(row.id);
    db.prepare(`UPDATE pricing_catalog SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  }
  res.json({ pricing: db.prepare('SELECT * FROM pricing_catalog WHERE id = ?').get(row.id) });
});

router.delete('/:id', (req, res) => {
  const row = ownedRow(req);
  if (!row) return res.status(404).json({ error: 'Pricing row not found or not editable.' });
  db.prepare('DELETE FROM pricing_catalog WHERE id = ?').run(row.id);
  res.json({ ok: true });
});

module.exports = router;
