require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { timingSafeEqual } = require('node:crypto');
const path = require('node:path');
const db = require('./db');

const app = express();
const port = Number(process.env.PORT) || 4000;
const jwtSecret = process.env.JWT_SECRET || 'local-development-secret-change-me';
const adminSignupKey = (process.env.ADMIN_SIGNUP_KEY || '').trim();
const landUseTypes = ['Agriculture', 'Residential', 'Orchard', 'Commercial', 'Recreation'];

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '15mb' }));

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function createToken(user) {
  return jwt.sign(publicUser(user), jwtSecret, { expiresIn: '7d' });
}

function authenticate(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Please sign in to continue.' });
  try {
    req.user = jwt.verify(token, jwtSecret);
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) return res.status(403).json({ error: 'You do not have permission to do that.' });
    return next();
  };
}

function optionalAuthenticate(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (token) {
    try {
      req.user = jwt.verify(token, jwtSecret);
    } catch {
      req.user = null;
    }
  }
  return next();
}

function listingResponse(listing, includeOwnerEmail = false, isFavorite = false) {
  if (!listing) return listing;
  const result = { ...listing };
  result.gallery_images = JSON.parse(listing.gallery_images || '[]');
  if (!Array.isArray(result.gallery_images)) result.gallery_images = [];
  result.images = [...new Set([listing.image_url, ...result.gallery_images].filter(Boolean))];
  result.is_favorite = Boolean(isFavorite || listing.is_favorite);
  if (!includeOwnerEmail) delete result.owner_email;
  return result;
}

function isValidListingImage(value) {
  if (typeof value !== 'string') return false;
  if (/^https?:\/\//i.test(value)) return true;
  if (!/^data:image\/(?:jpeg|png|webp|gif);base64,/i.test(value)) return false;
  const base64 = value.slice(value.indexOf(',') + 1);
  return Math.ceil(base64.length * 3 / 4) <= 2 * 1024 * 1024;
}

function profileResponse(user, isOwner = false) {
  return {
    id: user.id,
    name: isOwner || user.share_name ? user.name : null,
    phone: isOwner || user.share_phone ? user.phone : null,
    city: isOwner || user.share_city ? user.city : null,
    bio: isOwner || user.share_bio ? user.bio : null,
  };
}

function isGmailAddress(email) {
  return /^[^\s@]+@gmail\.com$/i.test(email);
}

function validateListing(body) {
  const required = ['title', 'location', 'land_use', 'description', 'benefits', 'owner_name', 'owner_email'];
  for (const key of required) {
    if (typeof body[key] !== 'string' || !body[key].trim()) return `Please provide ${key.replace('_', ' ')}.`;
  }
  if (!landUseTypes.includes(body.land_use.trim())) return 'Choose a supported land category.';
  if (/\b(room|rooms|house|houses|apartment|apartments|flat|flats|bedroom|bedrooms)\b/i.test(body.title.trim())) {
    return 'Please use a title that clearly describes land.';
  }
  if (body.owner_name.trim().length > 100 || body.benefits.trim().length > 1000) return 'Owner name or land benefits are too long.';
  if (body.amenities !== undefined && (typeof body.amenities !== 'string' || body.amenities.length > 1000)) return 'Amenities must be text under 1000 characters.';
  if (!isGmailAddress(body.owner_email.trim())) return 'Land owner email must end with @gmail.com.';
  if (!Number.isFinite(Number(body.area_acres)) || Number(body.area_acres) <= 0) return 'Area must be greater than zero.';
  if (!Number.isFinite(Number(body.monthly_price)) || Number(body.monthly_price) < 0) return 'Monthly rent must be zero or more.';
  if (body.image_url && !isValidListingImage(body.image_url)) return 'Choose a valid image URL or an image file smaller than 2 MB.';
  if (body.gallery_images !== undefined) {
    if (!Array.isArray(body.gallery_images) || body.gallery_images.length > 4) return 'Add no more than four extra gallery photos.';
    if (body.gallery_images.some((image) => !isValidListingImage(image))) return 'Gallery photos must be valid image URLs or files smaller than 2 MB.';
  }
  return null;
}

async function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || 'admin.land.rental.demo@gmail.com').trim().toLowerCase();
  if (!isGmailAddress(email)) {
    throw new Error('ADMIN_EMAIL must be a Gmail address ending in @gmail.com.');
  }
  const defaultName = 'Land-Rental Administrator';
  const existing = db.prepare('SELECT id, name, role FROM users WHERE email = ?').get(email);
  if (existing && existing.role !== 'admin') {
    throw new Error('ADMIN_EMAIL is already registered as a renter account.');
  }
  if (existing) {
    if (existing.name === 'Lrental Administrator' && !process.env.ADMIN_NAME) {
      db.prepare('UPDATE users SET name = ? WHERE id = ?').run(defaultName, existing.id);
    }
    return;
  }

  const legacyAdmin = db.prepare("SELECT id, name FROM users WHERE email = ? AND role = 'admin'").get('admin@lrental.local');
  if (legacyAdmin) {
    db.prepare('UPDATE users SET email = ?, name = ? WHERE id = ?')
      .run(email, process.env.ADMIN_NAME || defaultName, legacyAdmin.id);
  } else {
    const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'Admin@123', 12);
    db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(process.env.ADMIN_NAME || defaultName, email, hash, 'admin');
  }
}

app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'land-rental-api' }));

app.post('/api/auth/register', async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (name.length < 2) return res.status(400).json({ error: 'Name must be at least 2 characters.' });
  if (!isGmailAddress(email)) return res.status(400).json({ error: 'Use an email address ending in @gmail.com.' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }
  const hash = await bcrypt.hash(password, 12);
  const result = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(name, email, hash, 'user');
  const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(result.lastInsertRowid);
  return res.status(201).json({ token: createToken(user), user });
});

app.post('/api/auth/admin-register', async (req, res) => {
  if (Buffer.byteLength(adminSignupKey, 'utf8') < 24) {
    return res.status(503).json({ error: 'Admin account creation is disabled until a secure ADMIN_SIGNUP_KEY is configured.' });
  }
  const inviteCode = typeof req.body.invite_code === 'string' ? req.body.invite_code : '';
  const suppliedKey = Buffer.from(inviteCode, 'utf8');
  const expectedKey = Buffer.from(adminSignupKey, 'utf8');
  if (suppliedKey.length > 256 || suppliedKey.length !== expectedKey.length || !timingSafeEqual(suppliedKey, expectedKey)) {
    return res.status(401).json({ error: 'The admin invitation code is incorrect.' });
  }

  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
  if (!isGmailAddress(email)) return res.status(400).json({ error: 'Use an email address ending in @gmail.com.' });
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ error: 'Password must be 8 to 72 bytes long.' });
  }
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }
  const hash = await bcrypt.hash(password, 12);
  const result = db.prepare('INSERT OR IGNORE INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(name, email, hash, 'admin');
  if (!result.changes) return res.status(409).json({ error: 'An account with this email already exists.' });
  const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(result.lastInsertRowid);
  return res.status(201).json({ token: createToken(user), user });
});

app.post('/api/auth/login', async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const requestedRole = req.body.role === 'admin' ? 'admin' : 'user';
  if (requestedRole === 'user' && !isGmailAddress(email)) {
    return res.status(400).json({ error: 'Use the Gmail address ending in @gmail.com you registered with.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  if (user.role !== requestedRole) {
    return res.status(403).json({ error: `This account is not registered for ${requestedRole === 'admin' ? 'admin' : 'renter'} sign in.` });
  }
  return res.json({ token: createToken(user), user: publicUser(user) });
});

app.get('/api/auth/me', authenticate, (req, res) => {
  const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(401).json({ error: 'Account no longer exists.' });
  return res.json({ user });
});

app.get('/api/listings', optionalAuthenticate, (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const use = typeof req.query.use === 'string' ? req.query.use.trim() : '';
  const amenities = typeof req.query.amenities === 'string' ? req.query.amenities.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'available';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
  const numericFilters = [
    ['min_price', req.query.min_price],
    ['max_price', req.query.max_price],
    ['min_area', req.query.min_area],
    ['max_area', req.query.max_area],
  ];
  const parsedFilters = {};
  for (const [key, value] of numericFilters) {
    if (value === undefined || value === '') continue;
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0) return res.status(400).json({ error: `${key.replace('_', ' ')} must be a non-negative number.` });
    parsedFilters[key] = number;
  }
  if (parsedFilters.min_price > parsedFilters.max_price) return res.status(400).json({ error: 'Minimum price cannot exceed maximum price.' });
  if (parsedFilters.min_area > parsedFilters.max_area) return res.status(400).json({ error: 'Minimum area cannot exceed maximum area.' });
  const allowedStatuses = ['available', 'leased', 'all'];
  if (!allowedStatuses.includes(status)) return res.status(400).json({ error: 'Choose a valid availability status.' });
  const sortOrders = {
    newest: 'created_at DESC, id DESC',
    price_low: 'monthly_price ASC, id DESC',
    price_high: 'monthly_price DESC, id DESC',
    area_low: 'area_acres ASC, id DESC',
    area_high: 'area_acres DESC, id DESC',
    random: 'RANDOM()',
  };
  if (!Object.prototype.hasOwnProperty.call(sortOrders, sort)) return res.status(400).json({ error: 'Choose a valid sort order.' });

  const where = [];
  const params = [];
  where.push('land_use IN (?, ?, ?, ?, ?)');
  params.push(...landUseTypes);
  if (status !== 'all') {
    where.push('status = ?');
    params.push(status);
  }
  if (search) {
    where.push('(title LIKE ? OR location LIKE ? OR description LIKE ? OR benefits LIKE ? OR amenities LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (use && use !== 'All types') {
    where.push('land_use = ?');
    params.push(use);
  }
  if (parsedFilters.min_price !== undefined) { where.push('monthly_price >= ?'); params.push(parsedFilters.min_price); }
  if (parsedFilters.max_price !== undefined) { where.push('monthly_price <= ?'); params.push(parsedFilters.max_price); }
  if (parsedFilters.min_area !== undefined) { where.push('area_acres >= ?'); params.push(parsedFilters.min_area); }
  if (parsedFilters.max_area !== undefined) { where.push('area_acres <= ?'); params.push(parsedFilters.max_area); }
  if (amenities) { where.push('LOWER(amenities) LIKE ?'); params.push(`%${amenities.toLowerCase()}%`); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const favoriteSelect = req.user?.role === 'user'
    ? 'EXISTS (SELECT 1 FROM favorites f WHERE f.user_id = ? AND f.listing_id = listings.id) AS is_favorite'
    : '0 AS is_favorite';
  const listingParams = req.user?.role === 'user' ? [req.user.id, ...params] : params;
  const listings = db.prepare(`SELECT listings.*, ${favoriteSelect} FROM listings ${whereSql} ORDER BY ${sortOrders[sort]}`).all(...listingParams)
    .map((listing) => listingResponse(listing, req.user?.role === 'user'));
  return res.json({ listings });
});

app.get('/api/listings/:id', optionalAuthenticate, (req, res) => {
  const listing = db.prepare('SELECT * FROM listings WHERE id = ? AND land_use IN (?, ?, ?, ?, ?)')
    .get(req.params.id, ...landUseTypes);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  const isFavorite = req.user?.role === 'user'
    && Boolean(db.prepare('SELECT 1 FROM favorites WHERE user_id = ? AND listing_id = ?').get(req.user.id, listing.id));
  return res.json({ listing: listingResponse(listing, req.user?.role === 'user', isFavorite) });
});

app.get('/api/dashboard', authenticate, requireRole('user'), (req, res) => {
  const favorites = db.prepare(`
    SELECT l.* FROM listings l JOIN favorites f ON f.listing_id = l.id
    WHERE f.user_id = ? AND l.land_use IN (?, ?, ?, ?, ?) ORDER BY f.created_at DESC
  `).all(req.user.id, ...landUseTypes);
  const inquiries = db.prepare(`
    SELECT i.*, l.title AS listing_title, l.location AS listing_location
    FROM inquiries i JOIN listings l ON l.id = i.listing_id
    WHERE i.user_id = ? AND l.land_use IN (?, ?, ?, ?, ?) ORDER BY i.created_at DESC
  `).all(req.user.id, ...landUseTypes);
  const siteVisits = db.prepare(`
    SELECT v.*, l.title AS listing_title, l.location AS listing_location
    FROM site_visits v JOIN listings l ON l.id = v.listing_id
    WHERE v.user_id = ? AND l.land_use IN (?, ?, ?, ?, ?) ORDER BY v.scheduled_at DESC
  `).all(req.user.id, ...landUseTypes);
  return res.json({
    favorites: favorites.map((listing) => listingResponse(listing, true, true)),
    inquiries,
    site_visits: siteVisits,
  });
});

app.post('/api/site-visits', authenticate, requireRole('user'), (req, res) => {
  const listingId = Number(req.body.listing_id);
  const scheduledAt = typeof req.body.scheduled_at === 'string' ? req.body.scheduled_at : '';
  const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';
  const timestamp = Date.parse(scheduledAt);
  const listing = Number.isInteger(listingId)
    ? db.prepare("SELECT id FROM listings WHERE id = ? AND status = 'available' AND land_use IN (?, ?, ?, ?, ?)")
      .get(listingId, ...landUseTypes)
    : null;
  if (!listing) return res.status(400).json({ error: 'Choose an available listing to visit.' });
  if (!scheduledAt || !Number.isFinite(timestamp) || timestamp <= Date.now()) {
    return res.status(400).json({ error: 'Choose a site visit time in the future.' });
  }
  if (timestamp > Date.now() + 365 * 24 * 60 * 60 * 1000) {
    return res.status(400).json({ error: 'Site visits can only be scheduled up to one year ahead.' });
  }
  if (notes.length > 500) return res.status(400).json({ error: 'Visit notes must be 500 characters or fewer.' });
  const duplicate = db.prepare(`
    SELECT id FROM site_visits
    WHERE user_id = ? AND listing_id = ? AND scheduled_at = ? AND status IN ('requested', 'confirmed')
  `).get(req.user.id, listingId, new Date(timestamp).toISOString());
  if (duplicate) return res.status(409).json({ error: 'You already requested a visit for this time.' });
  const visit = db.prepare(`
    INSERT INTO site_visits (user_id, listing_id, scheduled_at, notes)
    VALUES (?, ?, ?, ?)
  `).run(req.user.id, listingId, new Date(timestamp).toISOString(), notes);
  return res.status(201).json({ visit_id: visit.lastInsertRowid, status: 'requested', message: 'Your site visit request has been sent.' });
});

app.patch('/api/site-visits/:id/cancel', authenticate, requireRole('user'), (req, res) => {
  const visit = db.prepare('SELECT id, status FROM site_visits WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!visit) return res.status(404).json({ error: 'Site visit request not found.' });
  if (visit.status !== 'requested') return res.status(409).json({ error: 'Only requested site visits can be cancelled.' });
  db.prepare("UPDATE site_visits SET status = 'cancelled' WHERE id = ?").run(visit.id);
  return res.json({ status: 'cancelled' });
});

app.get('/api/profile', authenticate, requireRole('user'), (req, res) => {
  const profile = db.prepare(`
    SELECT id, name, email, phone, city, bio, share_name, share_phone, share_city, share_bio
    FROM users WHERE id = ?
  `).get(req.user.id);
  return res.json({ profile });
});

app.put('/api/profile', authenticate, requireRole('user'), (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
  const city = typeof req.body.city === 'string' ? req.body.city.trim() : '';
  const bio = typeof req.body.bio === 'string' ? req.body.bio.trim() : '';
  if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
  if (phone.length > 30 || city.length > 100 || bio.length > 500) return res.status(400).json({ error: 'Profile fields are too long.' });
  db.prepare(`
    UPDATE users SET name = ?, phone = ?, city = ?, bio = ?,
      share_name = ?, share_phone = ?, share_city = ?, share_bio = ?
    WHERE id = ?
  `).run(
    name, phone, city, bio,
    req.body.share_name === true ? 1 : 0, req.body.share_phone === true ? 1 : 0,
    req.body.share_city === true ? 1 : 0, req.body.share_bio === true ? 1 : 0, req.user.id,
  );
  const profile = db.prepare(`
    SELECT id, name, email, phone, city, bio, share_name, share_phone, share_city, share_bio
    FROM users WHERE id = ?
  `).get(req.user.id);
  return res.json({ profile });
});

app.get('/api/profiles/:id', authenticate, (req, res) => {
  const user = db.prepare('SELECT id, name, phone, city, bio, share_name, share_phone, share_city, share_bio FROM users WHERE id = ? AND role = ?')
    .get(req.params.id, 'user');
  if (!user) return res.status(404).json({ error: 'Profile not found.' });
  return res.json({ profile: profileResponse(user, Number(user.id) === Number(req.user.id)) });
});

app.post('/api/favorites/:listingId', authenticate, requireRole('user'), (req, res) => {
  const listing = db.prepare('SELECT id FROM listings WHERE id = ? AND land_use IN (?, ?, ?, ?, ?)')
    .get(req.params.listingId, ...landUseTypes);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  db.prepare('INSERT OR IGNORE INTO favorites (user_id, listing_id) VALUES (?, ?)').run(req.user.id, listing.id);
  return res.status(201).json({ saved: true });
});

app.delete('/api/favorites/:listingId', authenticate, requireRole('user'), (req, res) => {
  db.prepare('DELETE FROM favorites WHERE user_id = ? AND listing_id = ?').run(req.user.id, req.params.listingId);
  return res.json({ saved: false });
});

app.post('/api/inquiries', authenticate, requireRole('user'), (req, res) => {
  const listingId = Number(req.body.listing_id);
  const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
  if (!Number.isInteger(listingId) || !db.prepare("SELECT id FROM listings WHERE id = ? AND status = 'available' AND land_use IN (?, ?, ?, ?, ?)")
    .get(listingId, ...landUseTypes)) {
    return res.status(400).json({ error: 'Choose an available listing.' });
  }
  if (message.length < 10 || message.length > 1000) {
    return res.status(400).json({ error: 'Your message must be between 10 and 1000 characters.' });
  }
  const result = db.prepare('INSERT INTO inquiries (user_id, listing_id, message) VALUES (?, ?, ?)')
    .run(req.user.id, listingId, message);
  return res.status(201).json({ inquiry_id: result.lastInsertRowid, message: 'Your inquiry has been sent.' });
});

app.post('/api/chat/listings/:listingId', authenticate, requireRole('user'), (req, res) => {
  const listing = db.prepare("SELECT id FROM listings WHERE id = ? AND status = 'available' AND land_use IN (?, ?, ?, ?, ?)")
    .get(req.params.listingId, ...landUseTypes);
  if (!listing) return res.status(404).json({ error: 'Available listing not found.' });
  db.prepare('INSERT OR IGNORE INTO conversations (listing_id, renter_id) VALUES (?, ?)')
    .run(listing.id, req.user.id);
  const conversation = db.prepare('SELECT id FROM conversations WHERE listing_id = ? AND renter_id = ?')
    .get(listing.id, req.user.id);
  return res.status(201).json({ conversation_id: conversation.id });
});

app.get('/api/chat', authenticate, (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const conversations = db.prepare(`
    SELECT c.id, c.listing_id, c.renter_id, c.created_at, c.updated_at,
      l.title AS listing_title, l.location AS listing_location, l.owner_name,
      CASE WHEN u.share_name = 1 THEN u.name ELSE 'Private renter' END AS renter_name,
      (SELECT body FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_message
    FROM conversations c
    JOIN listings l ON l.id = c.listing_id
    JOIN users u ON u.id = c.renter_id
    ${isAdmin ? '' : 'WHERE c.renter_id = ?'}
    ORDER BY c.updated_at DESC, c.id DESC
  `).all(...(isAdmin ? [] : [req.user.id]));
  return res.json({ conversations });
});

app.get('/api/chat/:conversationId/messages', authenticate, (req, res) => {
  const conversation = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.conversationId);
  if (!conversation) return res.status(404).json({ error: 'Conversation not found.' });
  if (req.user.role !== 'admin' && Number(conversation.renter_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'You do not have access to this conversation.' });
  }
  const messages = db.prepare(`
    SELECT m.id, m.body, m.created_at, u.role AS sender_role,
      CASE WHEN u.role = 'admin' THEN 'Land-Rental Admin'
        WHEN u.share_name = 1 THEN u.name ELSE 'Private renter' END AS sender_name,
      m.sender_id
    FROM messages m JOIN users u ON u.id = m.sender_id
    WHERE m.conversation_id = ? ORDER BY m.id ASC
  `).all(conversation.id).map((message) => ({
    ...message,
    is_mine: Number(message.sender_id) === Number(req.user.id),
  }));
  return res.json({ messages });
});

app.post('/api/chat/:conversationId/messages', authenticate, (req, res) => {
  const conversation = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.conversationId);
  if (!conversation) return res.status(404).json({ error: 'Conversation not found.' });
  if (req.user.role !== 'admin' && Number(conversation.renter_id) !== Number(req.user.id)) {
    return res.status(403).json({ error: 'You do not have access to this conversation.' });
  }
  const body = typeof req.body.body === 'string' ? req.body.body.trim() : '';
  if (!body || body.length > 2000) return res.status(400).json({ error: 'Message must contain 1 to 2000 characters.' });
  db.prepare('INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)')
    .run(conversation.id, req.user.id, body);
  db.prepare('UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(conversation.id);
  return res.status(201).json({ sent: true });
});

app.get('/api/admin/overview', authenticate, requireRole('admin'), (req, res) => {
  const stats = {
    listings: db.prepare('SELECT COUNT(*) AS count FROM listings').get().count,
    available: db.prepare("SELECT COUNT(*) AS count FROM listings WHERE status = 'available'").get().count,
    renters: db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'user'").get().count,
    inquiries: db.prepare('SELECT COUNT(*) AS count FROM inquiries').get().count,
  };
  const listings = db.prepare('SELECT * FROM listings ORDER BY created_at DESC, id DESC').all()
    .map((listing) => listingResponse(listing, true));
  const inquiries = db.prepare(`
    SELECT i.*, CASE WHEN u.share_name = 1 THEN u.name ELSE 'Private renter' END AS renter_name,
      l.title AS listing_title
    FROM inquiries i JOIN users u ON u.id = i.user_id JOIN listings l ON l.id = i.listing_id
    ORDER BY i.created_at DESC LIMIT 8
  `).all();
  return res.json({ stats, listings, inquiries });
});

app.post('/api/listings', authenticate, requireRole('admin'), (req, res) => {
  const error = validateListing(req.body);
  if (error) return res.status(400).json({ error });
  const result = db.prepare(`
    INSERT INTO listings (title, location, area_acres, monthly_price, land_use, description, benefits, amenities, gallery_images, image_url, owner_name, owner_email)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.body.title.trim(), req.body.location.trim(), Number(req.body.area_acres),
    Number(req.body.monthly_price), req.body.land_use.trim(), req.body.description.trim(), req.body.benefits.trim(),
    (req.body.amenities || '').trim(), JSON.stringify(req.body.gallery_images || []),
    (req.body.image_url || 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=85').trim(),
    req.body.owner_name.trim(), req.body.owner_email.trim().toLowerCase(),
  );
  return res.status(201).json({ listing: listingResponse(db.prepare('SELECT * FROM listings WHERE id = ?').get(result.lastInsertRowid), true) });
});

app.put('/api/listings/:id', authenticate, requireRole('admin'), (req, res) => {
  const error = validateListing(req.body);
  if (error) return res.status(400).json({ error });
  const result = db.prepare(`
    UPDATE listings SET title = ?, location = ?, area_acres = ?, monthly_price = ?,
      land_use = ?, description = ?, benefits = ?, amenities = ?, gallery_images = ?, image_url = ?, owner_name = ?, owner_email = ?, status = ?
    WHERE id = ?
  `).run(
    req.body.title.trim(), req.body.location.trim(), Number(req.body.area_acres),
    Number(req.body.monthly_price), req.body.land_use.trim(), req.body.description.trim(), req.body.benefits.trim(),
    (req.body.amenities || '').trim(), JSON.stringify(req.body.gallery_images || []),
    (req.body.image_url || 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=85').trim(),
    req.body.owner_name.trim(), req.body.owner_email.trim().toLowerCase(),
    req.body.status === 'leased' ? 'leased' : 'available', req.params.id,
  );
  if (!result.changes) return res.status(404).json({ error: 'Listing not found.' });
  return res.json({ listing: listingResponse(db.prepare('SELECT * FROM listings WHERE id = ?').get(req.params.id), true) });
});

app.delete('/api/listings/:id', authenticate, requireRole('admin'), (req, res) => {
  const result = db.prepare('DELETE FROM listings WHERE id = ?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Listing not found.' });
  return res.status(204).end();
});

app.patch('/api/inquiries/:id', authenticate, requireRole('admin'), (req, res) => {
  const status = ['new', 'reviewed', 'closed'].includes(req.body.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ error: 'Choose a valid inquiry status.' });
  const result = db.prepare('UPDATE inquiries SET status = ? WHERE id = ?').run(status, req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Inquiry not found.' });
  return res.json({ updated: true });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
app.use(express.static(path.join(__dirname, '..', '..', 'client', 'dist')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', '..', 'client', 'dist', 'index.html'));
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body must be valid JSON.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

db.initialize().then(seedAdmin).then(() => {
  app.listen(port, () => console.log(`Land-Rental API listening on http://localhost:${port}`));
}).catch((error) => {
  console.error('Could not initialize the Land-Rental API:', error);
  process.exitCode = 1;
});
