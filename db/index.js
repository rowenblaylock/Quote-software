const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

// DATA_DIR should point at a persistent volume/disk in production (see README) —
// most PaaS filesystems are ephemeral and wipe this SQLite file on every deploy otherwise.
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, 'luxview.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

function nextQuoteNumber() {
  const year = new Date().getFullYear();
  const prefix = `Q-${year}-`;
  const row = db.prepare(
    `SELECT quote_number FROM projects WHERE quote_number LIKE ? ORDER BY id DESC LIMIT 1`
  ).get(prefix + '%');
  let seq = 1;
  if (row) {
    const n = parseInt(row.quote_number.slice(prefix.length), 10);
    if (Number.isFinite(n)) seq = n + 1;
  }
  return prefix + String(seq).padStart(4, '0');
}

function seed() {
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount > 0) return;

  // Demo accounts/data are for local evaluation only and use well-known passwords.
  // In production set SEED_DEMO_DATA=false and provide ADMIN_EMAIL + ADMIN_PASSWORD instead —
  // that creates a single real admin account you can use to create everyone else via /admin.html.
  if (process.env.SEED_DEMO_DATA === 'false') {
    if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
      db.prepare(`INSERT INTO users (email, password_hash, name, role, dealer_id) VALUES (?,?,?, 'admin', NULL)`)
        .run(process.env.ADMIN_EMAIL.toLowerCase().trim(), bcrypt.hashSync(process.env.ADMIN_PASSWORD, 10), process.env.ADMIN_NAME || 'Admin');
      console.log(`Created initial admin account: ${process.env.ADMIN_EMAIL}`);
    } else {
      console.warn('SEED_DEMO_DATA=false but no ADMIN_EMAIL/ADMIN_PASSWORD set — no accounts exist yet and nobody can log in. Set those env vars and restart.');
    }
    return;
  }

  const insertUser = db.prepare(
    `INSERT INTO users (email, password_hash, name, role, dealer_id) VALUES (?,?,?,?,?)`
  );
  const hash = (pw) => bcrypt.hashSync(pw, 10);

  const adminId = insertUser.run('admin@luxview.test', hash('admin123'), 'LuxView Admin', 'admin', null).lastInsertRowid;
  const dealerId = insertUser.run('dealer@luxview.test', hash('dealer123'), 'Acme Glazing Co.', 'dealer', null).lastInsertRowid;
  const customerId = insertUser.run('customer@luxview.test', hash('customer123'), 'Jane Homeowner', 'customer', dealerId).lastInsertRowid;

  const pricing = [
    { system: 'Slide', type: 'Slide 54', barcode: 'SL54-BLK-01', profileLF: 48, glassSF: 34, face: 3.0, depth: 5.4 },
    { system: 'Slide', type: 'Slide 33', barcode: 'SL33-BLK-01', profileLF: 39, glassSF: 34, face: 2.4, depth: 3.3 },
    { system: 'Window', type: 'LX80 Fixed', barcode: 'LX80-FX-01', profileLF: 31, glassSF: 30, face: 2.0, depth: 3.15 },
    { system: 'Window', type: 'LX80 Operable', barcode: 'LX80-OP-01', profileLF: 38, glassSF: 30, face: 2.0, depth: 3.15 },
    { system: 'Door', type: 'Swing', barcode: 'SWG-01', profileLF: 44, glassSF: 32, face: 2.5, depth: 3.5 },
    { system: 'Door', type: 'Pivot', barcode: 'PVT-01', profileLF: 52, glassSF: 32, face: 3.0, depth: 4.0 }
  ];
  const insertPricing = db.prepare(
    `INSERT INTO pricing_catalog (dealer_id, system, type, barcode, profile_lf_cost, glass_sf_cost, face, depth) VALUES (NULL,?,?,?,?,?,?,?)`
  );
  pricing.forEach(p => insertPricing.run(p.system, p.type, p.barcode, p.profileLF, p.glassSF, p.face, p.depth));

  const quoteNumber = nextQuoteNumber();
  const projectId = db.prepare(
    `INSERT INTO projects (quote_number, name, client_name, target_budget, dealer_id, customer_id, status, terms) VALUES (?,?,?,?,?,?,?,?)`
  ).run(
    quoteNumber, 'Hillside Residence - Hybrid Offering', 'Jane Homeowner', 500000,
    dealerId, customerId, 'sent',
    'Materials: 25% deposit / 50% manufacturing / 100% prior to shipping.\nLabor: 25% deposit / 50% start / 75% frames complete / 100% substantial completion.'
  ).lastInsertRowid;

  const demoPositions = [
    { level: 'L1', room: '205', window: 'D01', selected: 1, revs: [
      { system: 'Slide', type: 'Slide 54', config: 'OXXO', mullions: 3, transoms: 0, operation: 'Sliding', glass: 'SNX 62/27', color: 'Black', width: 240, height: 120, install: 4200, dealerCost: 22608, price: 31400 },
      { system: 'Slide', type: 'Slide 54', config: 'OXXO', mullions: 3, transoms: 0, operation: 'Sliding', glass: 'SNX 62/27', color: 'Black', width: 228, height: 120, install: 3900, dealerCost: 20808, price: 28900 },
      { system: 'Slide', type: 'Slide 33', config: 'OXO', mullions: 2, transoms: 0, operation: 'Sliding', glass: 'SNX 62/27', color: 'Black', width: 228, height: 120, install: 3400, dealerCost: 17712, price: 24600 }
    ]},
    { level: 'L1', room: '205', window: 'W02', selected: 2, revs: [
      { system: 'Window', type: 'LX80 Operable', config: 'OXO', mullions: 2, transoms: 1, operation: 'Casement', glass: 'Laminated', color: 'Warm Bronze', width: 144, height: 96, install: 1800, dealerCost: 8928, price: 12400 },
      { system: 'Window', type: 'LX80 Operable', config: 'OXO', mullions: 2, transoms: 0, operation: 'Casement', glass: 'SNX 62/27', color: 'Warm Bronze', width: 144, height: 84, install: 1500, dealerCost: 7416, price: 10300 },
      { system: 'Window', type: 'LX80 Fixed', config: 'OOO', mullions: 2, transoms: 0, operation: 'Fixed', glass: 'SNX 62/27', color: 'Warm Bronze', width: 144, height: 84, install: 1300, dealerCost: 5472, price: 7600 }
    ]},
    { level: 'L2', room: '301', window: 'W01', selected: 0, revs: [
      { system: 'Window', type: 'LX80 Operable', config: 'XO', mullions: 1, transoms: 0, operation: 'Casement', glass: 'SNX 62/27', color: 'Black', width: 96, height: 84, install: 1100, dealerCost: 5832, price: 8100 }
    ]}
  ];

  const insertPosition = db.prepare(
    `INSERT INTO positions (project_id, level, room, window_id, selected, sort_order) VALUES (?,?,?,?,?,?)`
  );
  const insertRevision = db.prepare(
    `INSERT INTO revisions (position_id, rev_index, system, type, config, mullions, transoms, operation, glass, color, width, height, install, dealer_cost, customer_cost)
     VALUES (@position_id,@rev_index,@system,@type,@config,@mullions,@transoms,@operation,@glass,@color,@width,@height,@install,@dealer_cost,@customer_cost)`
  );

  demoPositions.forEach((p, idx) => {
    const posId = insertPosition.run(projectId, p.level, p.room, p.window, p.selected, idx).lastInsertRowid;
    p.revs.forEach((r, ri) => {
      insertRevision.run({
        position_id: posId, rev_index: ri, system: r.system, type: r.type, config: r.config,
        mullions: r.mullions, transoms: r.transoms, operation: r.operation, glass: r.glass, color: r.color,
        width: r.width, height: r.height, install: r.install, dealer_cost: r.dealerCost, customer_cost: r.price
      });
    });
  });

  console.log('Seeded database with demo admin/dealer/customer accounts and one demo project.');
  console.log('  admin@luxview.test / admin123');
  console.log('  dealer@luxview.test / dealer123');
  console.log('  customer@luxview.test / customer123');
}

seed();

module.exports = { db, nextQuoteNumber };
