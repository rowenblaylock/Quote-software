const express = require('express');
const { db, nextQuoteNumber } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

function canAccessProject(user, project) {
  if (!project) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'dealer') return project.dealer_id === user.id;
  if (user.role === 'customer') return project.customer_id === user.id;
  return false;
}

function loadProject(id) {
  return db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
}

router.use(requireAuth);

router.get('/', (req, res) => {
  const user = req.session.user;
  let rows;
  if (user.role === 'admin') {
    rows = db.prepare(`
      SELECT p.*, d.name AS dealer_name, c.name AS customer_name
      FROM projects p LEFT JOIN users d ON d.id = p.dealer_id LEFT JOIN users c ON c.id = p.customer_id
      ORDER BY p.updated_at DESC`).all();
  } else if (user.role === 'dealer') {
    rows = db.prepare(`
      SELECT p.*, d.name AS dealer_name, c.name AS customer_name
      FROM projects p LEFT JOIN users d ON d.id = p.dealer_id LEFT JOIN users c ON c.id = p.customer_id
      WHERE p.dealer_id = ? ORDER BY p.updated_at DESC`).all(user.id);
  } else {
    rows = db.prepare(`
      SELECT p.*, d.name AS dealer_name, c.name AS customer_name
      FROM projects p LEFT JOIN users d ON d.id = p.dealer_id LEFT JOIN users c ON c.id = p.customer_id
      WHERE p.customer_id = ? ORDER BY p.updated_at DESC`).all(user.id);
  }

  const withTotals = rows.map(p => {
    const total = db.prepare(`
      SELECT COALESCE(SUM(r.customer_cost),0) AS customer_total, COALESCE(SUM(r.dealer_cost),0) AS dealer_total
      FROM positions pos JOIN revisions r ON r.position_id = pos.id AND r.rev_index = pos.selected
      WHERE pos.project_id = ?`).get(p.id);
    return { ...p, customer_total: total.customer_total, dealer_total: total.dealer_total };
  });

  res.json({ projects: withTotals });
});

router.post('/', requireRole('admin', 'dealer'), (req, res) => {
  const user = req.session.user;
  const { name, client_name, target_budget, customer_id } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Project name is required.' });

  const dealer_id = user.role === 'dealer' ? user.id : (req.body.dealer_id || user.id);
  const quote_number = nextQuoteNumber();

  const info = db.prepare(
    `INSERT INTO projects (quote_number, name, client_name, target_budget, dealer_id, customer_id, status, terms)
     VALUES (?,?,?,?,?,?, 'draft', '')`
  ).run(quote_number, name, client_name || '', +target_budget || 0, dealer_id, customer_id || null);

  const project = loadProject(info.lastInsertRowid);
  res.status(201).json({ project });
});

router.get('/:id', (req, res) => {
  const project = loadProject(req.params.id);
  if (!canAccessProject(req.session.user, project)) return res.status(404).json({ error: 'Project not found.' });

  const positions = db.prepare('SELECT * FROM positions WHERE project_id = ? ORDER BY sort_order').all(project.id);
  const revStmt = db.prepare('SELECT * FROM revisions WHERE position_id = ? ORDER BY rev_index');
  positions.forEach(p => { p.revs = revStmt.all(p.id); });

  res.json({ project, positions });
});

router.patch('/:id', requireRole('admin', 'dealer'), (req, res) => {
  const project = loadProject(req.params.id);
  if (!canAccessProject(req.session.user, project)) return res.status(404).json({ error: 'Project not found.' });

  const fields = ['name', 'client_name', 'target_budget', 'status', 'terms', 'customer_id'];
  const updates = [];
  const values = [];
  fields.forEach(f => {
    if (req.body && Object.prototype.hasOwnProperty.call(req.body, f)) {
      updates.push(`${f} = ?`);
      values.push(req.body[f]);
    }
  });
  if (!updates.length) return res.json({ project });

  values.push(project.id);
  db.prepare(`UPDATE projects SET ${updates.join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...values);
  res.json({ project: loadProject(project.id) });
});

router.delete('/:id', requireRole('admin', 'dealer'), (req, res) => {
  const project = loadProject(req.params.id);
  if (!canAccessProject(req.session.user, project)) return res.status(404).json({ error: 'Project not found.' });
  db.prepare('DELETE FROM projects WHERE id = ?').run(project.id);
  res.json({ ok: true });
});

module.exports = router;
module.exports.canAccessProject = canAccessProject;
module.exports.loadProject = loadProject;
