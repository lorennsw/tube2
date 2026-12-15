const express = require('express'), { Pool } = require('pg'), bcrypt = require('bcryptjs'), crypto = require('crypto'), path = require('path');
const { DATABASE_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TOKEN_KEY, BASE_URL } = process.env;
const pool = new Pool({ connectionString: DATABASE_URL, ssl: DATABASE_URL && !/localhost|127\.0\.0\.1/.test(DATABASE_URL) ? { rejectUnauthorized: false } : false });
const KEY = crypto.createHash('sha256').update(TOKEN_KEY || 'clave-solo-para-pruebas').digest();
const secure = (BASE_URL || '').startsWith('https');
const h = t => crypto.createHash('sha256').update(t).digest('hex');
const enc = t => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEY, iv), b = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), b].map(x => x.toString('base64')).join('.'); };
const dec = s => { const [iv, tag, b] = s.split('.').map(x => Buffer.from(x, 'base64')), d = crypto.createDecipheriv('aes-256-gcm', KEY, iv); d.setAuthTag(tag); return Buffer.concat([d.update(b), d.final()]).toString('utf8'); };
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i).trim(), decodeURIComponent(c.slice(i + 1))]; }));
const setCookie = (res, n, v, age) => res.append('Set-Cookie', `${n}=${encodeURIComponent(v)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`);
const w = f => (a, b, c) => f(a, b, c).catch(e => { console.error(e); b.status(500).json({ error: 'Error del servidor.' }); });
const base = req => BASE_URL || `${req.protocol}://${req.get('host')}`;

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '300kb' }));

/* Sesiones */
async function startSession(res, uid) {
  const t = crypto.randomBytes(32).toString('hex');
  await pool.query("insert into sessions(token,user_id,expires) values($1,$2,now()+interval '30 days')", [h(t), uid]);
  setCookie(res, 'sid', t, 30 * 86400);
}
async function auth(req, res, next) {
  try {
    const t = cookies(req).sid;
    const r = t && await pool.query('select u.id,u.email,u.name from sessions s join users u on u.id=s.user_id where s.token=$1 and s.expires>now()', [h(t)]);
    if (!r || !r.rows[0]) return res.status(401).json({ error: 'No has iniciado sesión.' });
    req.user = r.rows[0]; next();
  } catch (e) { console.error(e); res.status(500).json({ error: 'Error del servidor.' }); }
}
const tries = new Map();
const limited = k => { const n = (tries.get(k) || []).filter(t => Date.now() - t < 6e5); n.push(Date.now()); tries.set(k, n); return n.length > 8; };

app.post('/api/signup', w(async (req, res) => {
  const { email = '', password = '', name = '' } = req.body || {}, e = String(email).trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) || e.length > 254) return res.status(400).json({ error: 'Escribe un correo válido.' });
  if (String(password).length < 8 || String(password).length > 200) return res.status(400).json({ error: 'La contraseña necesita al menos 8 caracteres.' });
  const nm = (String(name).trim() || e.split('@')[0]).slice(0, 40);
  const u = await pool.query('insert into users(email,name,pass) values($1,$2,$3) on conflict do nothing returning id,email,name', [e, nm, await bcrypt.hash(String(password), 10)]);
  if (!u.rows[0]) return res.status(409).json({ error: 'Ese correo ya tiene cuenta.' });
  await startSession(res, u.rows[0].id);
  res.json({ user: { email: e, name: nm } });
}));
app.post('/api/login', w(async (req, res) => {
  const { email = '', password = '' } = req.body || {}, e = String(email).trim().toLowerCase();
  if (limited(req.ip + e)) return res.status(429).json({ error: 'Demasiados intentos. Espera unos minutos.' });
  const r = await pool.query('select id,email,name,pass from users where email=$1', [e]);
  const u = r.rows[0];
  if (!u || !(await bcrypt.compare(String(password), u.pass))) return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
  await startSession(res, u.id);
  res.json({ user: { email: u.email, name: u.name } });
}));
app.post('/api/logout', w(async (req, res) => {
  const t = cookies(req).sid; if (t) await pool.query('delete from sessions where token=$1', [h(t)]);
  setCookie(res, 'sid', '', 0); res.json({ ok: true });
}));
app.get('/api/me', auth, (req, res) => res.json({ user: { email: req.user.email, name: req.user.name } }));

/* Favoritos, ver luego e historial */
const clean = (l, max) => (Array.isArray(l) ? l : []).filter(v => v && /^[\w-]{11}$/.test(v.id)).slice(0, max).map(v => ({ id: v.id, title: String(v.title || '').slice(0, 200), author: String(v.author || '').slice(0, 100) }));
app.get('/api/data', auth, w(async (req, res) => {
  const r = await pool.query('select data from user_data where user_id=$1', [req.user.id]);
  res.json(r.rows[0] ? r.rows[0].data : { fav: [], later: [], hist: [] });
}));
app.put('/api/data', auth, w(async (req, res) => {
  const b = req.body || {}, d = { fav: clean(b.fav, 500), later: clean(b.later, 500), hist: clean(b.hist, 100) };
  await pool.query('insert into user_data(user_id,data) values($1,$2) on conflict(user_id) do update set data=$2', [req.user.id, d]);
  res.json({ ok: true });
}));

/* Conexión con YouTube (OAuth de Google, el token se guarda cifrado) */
const TOKEN_URL = 'https://oauth2.googleapis.com/token', access = new Map();
app.get('/auth/google', auth, (req, res) => {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) return res.status(500).send('Falta configurar GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el servidor.');
  const state = crypto.randomBytes(16).toString('hex'); setCookie(res, 'gstate', state, 600);
  res.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, redirect_uri: base(req) + '/auth/google/callback', response_type: 'code', scope: 'https://www.googleapis.com/auth/youtube.readonly', access_type: 'offline', prompt: 'consent', state }));
});
app.get('/auth/google/callback', auth, w(async (req, res) => {
  const { code, state, error } = req.query;
  if (error || !code || state !== cookies(req).gstate) return res.redirect('/?yterr=1#foryou');
  const r = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, redirect_uri: base(req) + '/auth/google/callback', grant_type: 'authorization_code' }) });
  const j = await r.json();
  if (!r.ok || !j.refresh_token) return res.redirect('/?yterr=1#foryou');
  await pool.query('insert into yt_tokens(user_id,refresh) values($1,$2) on conflict(user_id) do update set refresh=$2', [req.user.id, enc(j.refresh_token)]);
  access.set(req.user.id, { t: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 });
  res.redirect('/#foryou');
}));
async function ytToken(uid) {
  const c = access.get(uid); if (c && c.exp > Date.now()) return c.t;
  const r = await pool.query('select refresh from yt_tokens where user_id=$1', [uid]); if (!r.rows[0]) return null;
  const x = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ refresh_token: dec(r.rows[0].refresh), client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, grant_type: 'refresh_token' }) });
  const j = await x.json();
  if (!x.ok) { if (j.error === 'invalid_grant') await pool.query('delete from yt_tokens where user_id=$1', [uid]); return null; }
  access.set(uid, { t: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 });
  return j.access_token;
}
app.get('/api/yt/status', auth, w(async (req, res) => {
  const r = await pool.query('select 1 from yt_tokens where user_id=$1', [req.user.id]); res.json({ connected: !!r.rows[0] });
}));
app.post('/api/yt/disconnect', auth, w(async (req, res) => {
  const r = await pool.query('select refresh from yt_tokens where user_id=$1', [req.user.id]);
  if (r.rows[0]) { try { await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: dec(r.rows[0].refresh) }) }); } catch (e) {} }
  await pool.query('delete from yt_tokens where user_id=$1', [req.user.id]); access.delete(req.user.id); res.json({ ok: true });
}));
const OK = new Set(['subscriptions', 'videos', 'playlists', 'playlistItems']);
app.get('/api/yt/:res', auth, w(async (req, res) => {
  if (!OK.has(req.params.res)) return res.status(404).json({ error: 'No permitido.' });
  const t = await ytToken(req.user.id); if (!t) return res.status(409).json({ error: 'YouTube no está conectado.' });
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${req.params.res}?${new URLSearchParams(req.query)}`, { headers: { Authorization: 'Bearer ' + t } });
  res.status(r.status).json(await r.json());
}));

app.use(express.static(path.join(__dirname, 'public')));

pool.query(`create table if not exists users(id serial primary key,email text unique not null,name text not null,pass text not null,created timestamptz default now());
create table if not exists sessions(token text primary key,user_id int references users(id) on delete cascade,expires timestamptz not null);
create table if not exists user_data(user_id int primary key references users(id) on delete cascade,data jsonb not null);
create table if not exists yt_tokens(user_id int primary key references users(id) on delete cascade,refresh text not null);`)
  .then(() => app.listen(process.env.PORT || 3000, () => console.log('Tube2 listo')))
  .catch(e => { console.error('No se pudo preparar la base de datos:', e.message); process.exit(1); });
