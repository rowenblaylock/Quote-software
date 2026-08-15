const path = require('path');
const express = require('express');
const session = require('express-session');
const SqliteStore = require('better-sqlite3-session-store')(session);
const { db } = require('./db'); // initializes + seeds the database

const authRoutes = require('./routes/auth');
const projectRoutes = require('./routes/projects');
const quoteRoutes = require('./routes/quotes');
const pricingRoutes = require('./routes/pricing');
const { requireAuth, requireRole } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production';

if (isProd && !process.env.SESSION_SECRET) {
  console.error('SESSION_SECRET must be set in production. Refusing to start with an insecure default.');
  process.exit(1);
}

// Railway/Render terminate TLS at their edge and forward plain HTTP — trust their proxy
// so express-session can tell the request was actually HTTPS and set secure cookies.
app.set('trust proxy', 1);

app.use(express.json());
app.use(session({
  store: new SqliteStore({ client: db, expired: { clear: true, intervalMs: 15 * 60 * 1000 } }),
  secret: process.env.SESSION_SECRET || 'luxview-dev-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, secure: isProd, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 8 }
}));

app.use('/api/auth', authRoutes);
app.use('/api/pricing', pricingRoutes);
app.use('/api/projects/:projectId', quoteRoutes);
app.use('/api/projects', projectRoutes);

// Static assets (css/js) are always public; HTML pages are gated below.
app.use('/css', express.static(path.join(__dirname, 'public/css')));
app.use('/js', express.static(path.join(__dirname, 'public/js')));
app.get('/login.html', (req, res) => res.sendFile(path.join(__dirname, 'public/login.html')));
app.get('/', (req, res) => res.redirect(req.session.user ? '/portal.html' : '/login.html'));
app.get('/portal.html', requireAuth, (req, res) => res.sendFile(path.join(__dirname, 'public/portal.html')));
app.get('/quote.html', requireAuth, (req, res) => res.sendFile(path.join(__dirname, 'public/quote.html')));
app.get('/admin.html', requireAuth, requireRole('admin', 'dealer'), (req, res) => res.sendFile(path.join(__dirname, 'public/admin.html')));

app.listen(PORT, () => console.log(`LuxView Quote Software running on http://localhost:${PORT}`));
