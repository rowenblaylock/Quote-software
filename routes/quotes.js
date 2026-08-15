const express = require('express');
const { db } = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { canAccessProject, loadProject } = require('./projects');

const router = express.Router({ mergeParams: true });
router.use(requireAuth);

function loadPosition(projectId, positionId) {
  return db.prepare('SELECT * FROM positions WHERE id = ? AND project_id = ?').get(positionId, projectId);
}

function requireProjectAccess(req, res, next) {
  const project = loadProject(req.params.projectId);
  if (!canAccessProject(req.session.user, project)) return res.status(404).json({ error: 'Project not found.' });
  req.project = project;
  next();
}
router.use(requireProjectAccess);

const REV_FIELDS = ['system', 'type', 'config', 'mullions', 'transoms', 'operation', 'glass', 'color', 'width', 'height', 'install', 'dealer_cost', 'customer_cost'];

function insertRevision(positionId, revIndex, body) {
  const stmt = db.prepare(`
    INSERT INTO revisions (position_id, rev_index, system, type, config, mullions, transoms, operation, glass, color, width, height, install, dealer_cost, customer_cost)
    VALUES (@position_id,@rev_index,@system,@type,@config,@mullions,@transoms,@operation,@glass,@color,@width,@height,@install,@dealer_cost,@customer_cost)`);
  stmt.run({
    position_id: positionId, rev_index: revIndex,
    system: body.system || '', type: body.type || '', config: body.config || '',
    mullions: +body.mullions || 0, transoms: +body.transoms || 0,
    operation: body.operation || '', glass: body.glass || '', color: body.color || '',
    width: +body.width || 0, height: +body.height || 0, install: +body.install || 0,
    dealer_cost: +body.dealer_cost || 0, customer_cost: +body.customer_cost || 0
  });
}

// --- Positions ---

router.post('/positions', requireRole('admin', 'dealer'), (req, res) => {
  const { level, room, window_id } = req.body || {};
  if (!level || !room || !window_id) return res.status(400).json({ error: 'level, room, and window_id are required.' });

  const dup = db.prepare('SELECT id FROM positions WHERE project_id=? AND level=? AND room=? AND window_id=?')
    .get(req.project.id, level, room, window_id);
  if (dup) return res.status(409).json({ error: `Position ${level}-${room}-${window_id} already exists.` });

  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order),-1) AS m FROM positions WHERE project_id=?').get(req.project.id).m;
  const info = db.prepare('INSERT INTO positions (project_id, level, room, window_id, selected, sort_order) VALUES (?,?,?,?,0,?)')
    .run(req.project.id, level, room, window_id, maxOrder + 1);

  const rev = req.body.revision || {};
  insertRevision(info.lastInsertRowid, 0, rev);

  db.prepare("UPDATE projects SET updated_at = datetime('now') WHERE id = ?").run(req.project.id);
  const position = db.prepare('SELECT * FROM positions WHERE id = ?').get(info.lastInsertRowid);
  position.revs = db.prepare('SELECT * FROM revisions WHERE position_id = ? ORDER BY rev_index').all(position.id);
  res.status(201).json({ position });
});

router.patch('/positions/:id', (req, res) => {
  const position = loadPosition(req.project.id, req.params.id);
  if (!position) return res.status(404).json({ error: 'Position not found.' });

  const user = req.session.user;
  const body = req.body || {};

  // Customers may only change which revision is selected (present the money model).
  if (user.role === 'customer') {
    if (!Object.prototype.hasOwnProperty.call(body, 'selected') || Object.keys(body).length > 1) {
      return res.status(403).json({ error: 'Customers may only select a revision.' });
    }
  }

  const updates = [];
  const values = [];
  ['level', 'room', 'window_id', 'selected'].forEach(f => {
    if (Object.prototype.hasOwnProperty.call(body, f)) { updates.push(`${f} = ?`); values.push(body[f]); }
  });
  if (updates.length) {
    values.push(position.id);
    db.prepare(`UPDATE positions SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  }
  db.prepare("UPDATE projects SET updated_at = datetime('now') WHERE id = ?").run(req.project.id);

  const updated = db.prepare('SELECT * FROM positions WHERE id = ?').get(position.id);
  updated.revs = db.prepare('SELECT * FROM revisions WHERE position_id = ? ORDER BY rev_index').all(position.id);
  res.json({ position: updated });
});

router.delete('/positions/:id', requireRole('admin', 'dealer'), (req, res) => {
  const position = loadPosition(req.project.id, req.params.id);
  if (!position) return res.status(404).json({ error: 'Position not found.' });
  db.prepare('DELETE FROM positions WHERE id = ?').run(position.id);
  db.prepare("UPDATE projects SET updated_at = datetime('now') WHERE id = ?").run(req.project.id);
  res.json({ ok: true });
});

// --- Revisions ---

router.post('/positions/:id/revisions', requireRole('admin', 'dealer'), (req, res) => {
  const position = loadPosition(req.project.id, req.params.id);
  if (!position) return res.status(404).json({ error: 'Position not found.' });

  const nextIndex = db.prepare('SELECT COALESCE(MAX(rev_index),-1) AS m FROM revisions WHERE position_id=?').get(position.id).m + 1;
  insertRevision(position.id, nextIndex, req.body || {});
  db.prepare("UPDATE projects SET updated_at = datetime('now') WHERE id = ?").run(req.project.id);

  const revs = db.prepare('SELECT * FROM revisions WHERE position_id = ? ORDER BY rev_index').all(position.id);
  res.status(201).json({ revs });
});

router.put('/positions/:id/revisions/:revIndex', requireRole('admin', 'dealer'), (req, res) => {
  const position = loadPosition(req.project.id, req.params.id);
  if (!position) return res.status(404).json({ error: 'Position not found.' });
  const rev = db.prepare('SELECT * FROM revisions WHERE position_id = ? AND rev_index = ?').get(position.id, req.params.revIndex);
  if (!rev) return res.status(404).json({ error: 'Revision not found.' });

  const body = req.body || {};
  const updates = [];
  const values = [];
  REV_FIELDS.forEach(f => {
    if (Object.prototype.hasOwnProperty.call(body, f)) { updates.push(`${f} = ?`); values.push(body[f]); }
  });
  if (updates.length) {
    values.push(rev.id);
    db.prepare(`UPDATE revisions SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  }
  db.prepare("UPDATE projects SET updated_at = datetime('now') WHERE id = ?").run(req.project.id);

  const updated = db.prepare('SELECT * FROM revisions WHERE id = ?').get(rev.id);
  res.json({ revision: updated });
});

router.delete('/positions/:id/revisions/:revIndex', requireRole('admin', 'dealer'), (req, res) => {
  const position = loadPosition(req.project.id, req.params.id);
  if (!position) return res.status(404).json({ error: 'Position not found.' });
  db.prepare('DELETE FROM revisions WHERE position_id = ? AND rev_index = ?').run(position.id, req.params.revIndex);
  db.prepare("UPDATE projects SET updated_at = datetime('now') WHERE id = ?").run(req.project.id);
  res.json({ ok: true });
});

module.exports = router;
