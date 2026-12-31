import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  db,
  initDatabase,
  getSettingsMap,
  formatStaffRow,
  formatServiceRow,
  getQualifiedStaff,
  isStaffAvailableForWindow,
  getDayAvailability,
  timeToMinutes,
  minutesToTime,
  todayDateStr,
  generateBookingReference,
  hashPassword,
  verifyPassword,
} from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

initDatabase();

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto
    .createHash('sha256')
    .update(`lazone-spa-local:${ROOT_DIR}:${process.env.USER || 'spa'}`)
    .digest('hex');

const app = express();
app.use(express.json({ limit: '1mb' }));

// ---- Security & CORS headers ----
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---- Token signing helpers ----
function createToken(adminUser) {
  const payload = Buffer.from(
    JSON.stringify({
      id: adminUser.id,
      email: adminUser.email,
      name: adminUser.name,
      role: adminUser.role,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 jours
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (!data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

function getBearerOrCookie(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const cookieHeader = req.headers.cookie || '';
  for (const part of cookieHeader.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === 'lz_session') return decodeURIComponent(v.join('='));
  }
  return null;
}

function requireAdmin(req, res, next) {
  const token = getBearerOrCookie(req);
  const user = verifyToken(token);
  if (!user) {
    return res.status(401).json({ error: 'Authentification requise. Veuillez vous connecter.' });
  }
  req.adminUser = user;
  next();
}

function makeInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'LZ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function isValidDate(str) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(str || ''));
}

function isValidTime(str) {
  return /^\d{2}:\d{2}$/.test(String(str || ''));
}

function hydrateBooking(row) {
  if (!row) return null;
  const items = db
    .prepare('SELECT id, service_id, service_name, duration_min, price_mad FROM booking_items WHERE booking_id = ?')
    .all(row.id);
  return {
    id: row.id,
    reference: row.reference,
    client_id: row.client_id,
    client_name: row.client_name,
    client_phone: row.client_phone,
    client_email: row.client_email,
    staff_id: row.staff_id,
    staff_name: row.staff_name,
    staff_role: row.staff_role,
    staff_initials: row.staff_initials,
    requested_any_staff: Boolean(row.requested_any_staff),
    booking_date: row.booking_date,
    start_time: row.start_time,
    end_time: row.end_time,
    total_duration_min: row.total_duration_min,
    total_price_mad: row.total_price_mad,
    is_club_member: Boolean(row.is_club_member),
    status: row.status,
    client_notes: row.client_notes,
    admin_notes: row.admin_notes,
    created_at: row.created_at,
    items,
  };
}

// =============================================================================
// PUBLIC API
// =============================================================================

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'la-zone-spa-beauty', date: todayDateStr() });
});

app.get('/api/bootstrap', (_req, res) => {
  const settings = getSettingsMap();
  const categories = db
    .prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM services s WHERE s.category_slug = c.slug AND s.is_active = 1) AS services_count
      FROM categories c
      WHERE c.is_active = 1
      ORDER BY c.sort_order ASC
    `)
    .all()
    .map((c) => ({ ...c, is_active: Boolean(c.is_active) }));

  const popularServices = db
    .prepare(`
      SELECT * FROM services
      WHERE is_active = 1 AND is_popular = 1
      ORDER BY sort_order ASC
      LIMIT 8
    `)
    .all()
    .map(formatServiceRow);

  const reviews = db
    .prepare(`
      SELECT * FROM reviews
      WHERE is_approved = 1
      ORDER BY is_featured DESC, review_date DESC, id DESC
      LIMIT 12
    `)
    .all()
    .map((r) => ({ ...r, is_featured: Boolean(r.is_featured), is_approved: Boolean(r.is_approved) }));

  const totalActiveServices = db.prepare('SELECT COUNT(*) AS c FROM services WHERE is_active = 1').get().c;
  const totalStaff = db.prepare('SELECT COUNT(*) AS c FROM staff WHERE is_active = 1').get().c;
  const extraReviews = db.prepare('SELECT COUNT(*) AS c FROM reviews WHERE is_approved = 1').get().c;
  const baseCount = Number(settings.base_reviews_count || 81);
  const effectiveReviewsCount = Math.max(baseCount, extraReviews);

  res.json({
    settings,
    categories,
    popularServices,
    reviews,
    stats: {
      total_services: totalActiveServices,
      total_staff: totalStaff,
      rating: Number(settings.base_rating || 4.6),
      reviews_total: effectiveReviewsCount,
    },
  });
});

app.get('/api/services', (req, res) => {
  const { category, search, popular, includeInactive } = req.query;
  const clauses = [];
  const params = [];

  if (includeInactive !== 'true') {
    clauses.push('is_active = 1');
  }
  if (category && category !== 'all') {
    clauses.push('category_slug = ?');
    params.push(String(category));
  }
  if (popular === 'true') {
    clauses.push('is_popular = 1');
  }
  if (search && String(search).trim()) {
    const term = `%${String(search).trim()}%`;
    clauses.push('(name LIKE ? OR description LIKE ? OR subcategory LIKE ?)');
    params.push(term, term, term);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM services ${where} ORDER BY sort_order ASC, id ASC`)
    .all(...params)
    .map(formatServiceRow);

  res.json({ services: rows });
});

app.get('/api/staff', (req, res) => {
  const categoriesParam = String(req.query.categories || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const staff =
    categoriesParam.length > 0
      ? getQualifiedStaff(categoriesParam)
      : db
          .prepare('SELECT * FROM staff WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
          .all()
          .map(formatStaffRow);

  res.json({ staff });
});

app.get('/api/availability', (req, res) => {
  const dateStr = String(req.query.date || '');
  if (!isValidDate(dateStr)) {
    return res.status(400).json({ error: 'Format de date invalide (attendu : YYYY-MM-DD).' });
  }
  const durationMin = Math.max(15, Number(req.query.duration) || 60);
  const staffId = String(req.query.staffId || 'any');
  const categorySlugs = String(req.query.categories || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const result = getDayAvailability({ dateStr, durationMin, staffId, categorySlugs });
  res.json(result);
});

app.get('/api/availability/month', (req, res) => {
  const year = Number(req.query.year);
  const month = Number(req.query.month); // 1..12
  if (!year || !month || month < 1 || month > 12) {
    return res.status(400).json({ error: 'Paramètres year et month invalides.' });
  }
  const durationMin = Math.max(15, Number(req.query.duration) || 60);
  const staffId = String(req.query.staffId || 'any');
  const categorySlugs = String(req.query.categories || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days = {};
  const today = todayDateStr();

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (dateStr < today) {
      days[dateStr] = { status: 'past', openSlots: 0 };
      continue;
    }
    const dayInfo = getDayAvailability({ dateStr, durationMin, staffId, categorySlugs });
    if (!dayInfo.isOpen) {
      days[dateStr] = { status: 'closed', openSlots: 0, reason: dayInfo.reason };
      continue;
    }
    const openCount = dayInfo.slots.filter((s) => s.available).length;
    days[dateStr] = {
      status: openCount === 0 ? 'full' : openCount <= 4 ? 'limited' : 'available',
      openSlots: openCount,
    };
  }

  res.json({ year, month, days });
});

// ---- Atomic booking creation (prevents double bookings!) ----
app.post('/api/bookings', (req, res) => {
  const {
    serviceIds,
    staffId = 'any',
    date,
    startTime,
    client,
    notes = '',
    isClubMember = false,
  } = req.body || {};

  if (!Array.isArray(serviceIds) || serviceIds.length === 0) {
    return res.status(400).json({ error: 'Veuillez sélectionner au moins une prestation.' });
  }
  if (!isValidDate(date) || !isValidTime(startTime)) {
    return res.status(400).json({ error: 'Veuillez choisir une date et un créneau horaire valides.' });
  }
  const fullName = String(client?.fullName || '').trim();
  const phone = String(client?.phone || '').trim();
  const email = String(client?.email || '').trim().toLowerCase();

  if (fullName.length < 2) {
    return res.status(400).json({ error: 'Veuillez renseigner votre nom complet.' });
  }
  if (phone.length < 8) {
    return res.status(400).json({ error: 'Veuillez renseigner un numéro de téléphone valide.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Veuillez renseigner une adresse e-mail valide.' });
  }

  // Fetch active services inside transaction to lock authoritative prices/durations
  db.exec('BEGIN IMMEDIATE');
  try {
    const placeholders = serviceIds.map(() => '?').join(',');
    const services = db
      .prepare(`SELECT * FROM services WHERE id IN (${placeholders}) AND is_active = 1`)
      .all(...serviceIds.map(Number));

    if (services.length !== new Set(serviceIds.map(Number)).size) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: 'Certaines prestations sélectionnées ne sont plus disponibles.' });
    }

    const totalDuration = services.reduce((acc, s) => acc + s.duration_min, 0);
    const totalPrice = services.reduce((acc, s) => {
      const price = isClubMember && s.member_price_mad ? s.member_price_mad : s.price_mad;
      return acc + price;
    }, 0);

    const startMin = timeToMinutes(startTime);
    const endMin = startMin + totalDuration;
    const endTime = minutesToTime(endMin);

    if (date < todayDateStr()) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: 'Impossible de réserver à une date passée.' });
    }

    const today = todayDateStr();
    const now = new Date();
    if (date === today && startMin < now.getHours() * 60 + now.getMinutes() + 10) {
      db.exec('ROLLBACK');
      return res.status(409).json({ error: 'Ce créneau est déjà passé. Veuillez choisir une heure ultérieure.' });
    }

    const categorySlugs = [...new Set(services.map((s) => s.category_slug))];
    const requestedAny = !staffId || staffId === 'any';
    let assignedStaff = null;

    if (!requestedAny) {
      const member = db.prepare('SELECT * FROM staff WHERE id = ? AND is_active = 1').get(Number(staffId));
      if (!member) {
        db.exec('ROLLBACK');
        return res.status(404).json({ error: 'Praticienne introuvable.' });
      }
      if (!isStaffAvailableForWindow(member.id, date, startMin, endMin)) {
        db.exec('ROLLBACK');
        return res.status(409).json({
          error: `Ce créneau n’est plus disponible avec ${member.name}. Merci de sélectionner un autre horaire.`,
        });
      }
      assignedStaff = formatStaffRow(member);
    } else {
      const candidates = getQualifiedStaff(categorySlugs);
      const freeCandidates = candidates.filter((c) => isStaffAvailableForWindow(c.id, date, startMin, endMin));
      if (freeCandidates.length === 0) {
        db.exec('ROLLBACK');
        return res.status(409).json({
          error: 'Ce créneau vient d’être réservé. Veuillez choisir un autre horaire disponible.',
        });
      }
      // Pick the least-loaded practitioner on that date for balanced scheduling
      freeCandidates.sort((a, b) => {
        const countA = db
          .prepare(`SELECT COUNT(*) AS c FROM bookings WHERE staff_id = ? AND booking_date = ? AND status IN ('pending','confirmed')`)
          .get(a.id, date).c;
        const countB = db
          .prepare(`SELECT COUNT(*) AS c FROM bookings WHERE staff_id = ? AND booking_date = ? AND status IN ('pending','confirmed')`)
          .get(b.id, date).c;
        return countA - countB || a.sort_order - b.sort_order;
      });
      assignedStaff = freeCandidates[0];
    }

    // Upsert client record
    const existingClient = db.prepare('SELECT * FROM clients WHERE email = ?').get(email);
    let clientId;
    if (existingClient) {
      db.prepare(`UPDATE clients SET full_name = ?, phone = ?, updated_at = datetime('now') WHERE id = ?`).run(
        fullName,
        phone,
        existingClient.id
      );
      clientId = existingClient.id;
    } else {
      const cRes = db
        .prepare('INSERT INTO clients (full_name, phone, email, notes) VALUES (?, ?, ?, ?)')
        .run(fullName, phone, email, '');
      clientId = Number(cRes.lastInsertRowid);
    }

    let reference = generateBookingReference();
    while (db.prepare('SELECT id FROM bookings WHERE reference = ?').get(reference)) {
      reference = generateBookingReference();
    }

    const bRes = db
      .prepare(`
        INSERT INTO bookings (
          reference, client_id, staff_id, requested_any_staff,
          booking_date, start_time, end_time, total_duration_min,
          total_price_mad, is_club_member, status, client_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)
      `)
      .run(
        reference,
        clientId,
        assignedStaff.id,
        requestedAny ? 1 : 0,
        date,
        startTime,
        endTime,
        totalDuration,
        totalPrice,
        isClubMember ? 1 : 0,
        String(notes || '').trim()
      );
    const bookingId = Number(bRes.lastInsertRowid);

    const insertItem = db.prepare(`
      INSERT INTO booking_items (booking_id, service_id, service_name, duration_min, price_mad)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const s of services) {
      const price = isClubMember && s.member_price_mad ? s.member_price_mad : s.price_mad;
      insertItem.run(bookingId, s.id, s.name, s.duration_min, price);
    }

    db.exec('COMMIT');

    const fullRow = db
      .prepare(`
        SELECT b.*, c.full_name AS client_name, c.phone AS client_phone, c.email AS client_email,
               st.name AS staff_name, st.role AS staff_role, st.initials AS staff_initials
        FROM bookings b
        JOIN clients c ON c.id = b.client_id
        JOIN staff st ON st.id = b.staff_id
        WHERE b.id = ?
      `)
      .get(bookingId);

    res.status(201).json({ booking: hydrateBooking(fullRow) });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    console.error('Booking error:', err);
    res.status(500).json({ error: 'Une erreur est survenue lors de l’enregistrement de votre réservation.' });
  }
});

app.get('/api/bookings/:reference', (req, res) => {
  const ref = String(req.params.reference || '').trim().toUpperCase();
  const row = db
    .prepare(`
      SELECT b.*, c.full_name AS client_name, c.phone AS client_phone, c.email AS client_email,
             st.name AS staff_name, st.role AS staff_role, st.initials AS staff_initials
      FROM bookings b
      JOIN clients c ON c.id = b.client_id
      JOIN staff st ON st.id = b.staff_id
      WHERE b.reference = ?
    `)
    .get(ref);
  if (!row) return res.status(404).json({ error: 'Réservation introuvable.' });
  res.json({ booking: hydrateBooking(row) });
});

app.get('/api/reviews', (_req, res) => {
  const reviews = db
    .prepare('SELECT * FROM reviews WHERE is_approved = 1 ORDER BY is_featured DESC, review_date DESC, id DESC')
    .all()
    .map((r) => ({ ...r, is_featured: Boolean(r.is_featured), is_approved: Boolean(r.is_approved) }));
  res.json({ reviews });
});

app.post('/api/reviews', (req, res) => {
  const authorName = String(req.body?.authorName || '').trim();
  const rating = Math.min(5, Math.max(1, Number(req.body?.rating) || 5));
  const text = String(req.body?.text || '').trim();
  const context = String(req.body?.context || 'Avis déposé sur le site').trim();

  if (authorName.length < 2 || text.length < 10) {
    return res.status(400).json({ error: 'Veuillez renseigner votre nom et un avis d’au moins 10 caractères.' });
  }

  const info = db
    .prepare(`
      INSERT INTO reviews (author_name, initials, rating, text, context, review_date, is_featured, is_approved)
      VALUES (?, ?, ?, ?, ?, ?, 0, 1)
    `)
    .run(authorName, makeInitials(authorName), rating, text, context, todayDateStr());

  const review = db.prepare('SELECT * FROM reviews WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json({ review: { ...review, is_featured: Boolean(review.is_featured), is_approved: Boolean(review.is_approved) } });
});

app.post('/api/contact', (req, res) => {
  const fullName = String(req.body?.fullName || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const phone = String(req.body?.phone || '').trim();
  const subject = String(req.body?.subject || 'Demande d’information').trim();
  const message = String(req.body?.message || '').trim();

  if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 5) {
    return res.status(400).json({ error: 'Merci de remplir votre nom, e-mail et message.' });
  }

  const info = db
    .prepare(`
      INSERT INTO contact_messages (full_name, email, phone, subject, message)
      VALUES (?, ?, ?, ?, ?)
    `)
    .run(fullName, email, phone, subject, message);

  res.status(201).json({ id: Number(info.lastInsertRowid), message: 'Votre message a bien été transmis à notre équipe.' });
});

// =============================================================================
// AUTH API
// =============================================================================

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  const user = db.prepare('SELECT * FROM admin_users WHERE lower(email) = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Identifiants invalides. Vérifiez votre e-mail et mot de passe.' });
  }

  const token = createToken(user);
  res.setHeader(
    'Set-Cookie',
    `lz_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`
  );
  res.json({
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  });
});

app.post('/api/auth/logout', (_req, res) => {
  res.setHeader('Set-Cookie', 'lz_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const user = verifyToken(getBearerOrCookie(req));
  if (!user) return res.status(401).json({ error: 'Non authentifié' });
  res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
});

// =============================================================================
// ADMIN API (Protected)
// =============================================================================

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const today = todayDateStr();
  const todayBookings = db
    .prepare(`SELECT COUNT(*) AS c FROM bookings WHERE booking_date = ? AND status IN ('pending','confirmed','completed')`)
    .get(today).c;
  const upcomingBookings = db
    .prepare(`SELECT COUNT(*) AS c FROM bookings WHERE booking_date >= ? AND status IN ('pending','confirmed')`)
    .get(today).c;
  const totalRevenue = db
    .prepare(`SELECT COALESCE(SUM(total_price_mad), 0) AS s FROM bookings WHERE status IN ('confirmed','completed')`)
    .get().s;
  const clientsCount = db.prepare('SELECT COUNT(*) AS c FROM clients').get().c;
  const servicesCount = db.prepare('SELECT COUNT(*) AS c FROM services WHERE is_active = 1').get().c;
  const staffCount = db.prepare('SELECT COUNT(*) AS c FROM staff WHERE is_active = 1').get().c;
  const unreadMessages = db.prepare('SELECT COUNT(*) AS c FROM contact_messages WHERE is_read = 0').get().c;

  const nextAppointments = db
    .prepare(`
      SELECT b.*, c.full_name AS client_name, c.phone AS client_phone, c.email AS client_email,
             st.name AS staff_name, st.role AS staff_role, st.initials AS staff_initials
      FROM bookings b
      JOIN clients c ON c.id = b.client_id
      JOIN staff st ON st.id = b.staff_id
      WHERE b.booking_date >= ? AND b.status IN ('pending','confirmed')
      ORDER BY b.booking_date ASC, b.start_time ASC
      LIMIT 8
    `)
    .all(today)
    .map(hydrateBooking);

  const topServices = db
    .prepare(`
      SELECT service_name, COUNT(*) AS bookings_count, SUM(price_mad) AS revenue
      FROM booking_items bi
      JOIN bookings b ON b.id = bi.booking_id
      WHERE b.status != 'cancelled'
      GROUP BY service_name
      ORDER BY bookings_count DESC, revenue DESC
      LIMIT 6
    `)
    .all();

  const statusBreakdown = db
    .prepare(`SELECT status, COUNT(*) AS count FROM bookings GROUP BY status`)
    .all();

  res.json({
    kpis: {
      todayBookings,
      upcomingBookings,
      totalRevenue,
      clientsCount,
      servicesCount,
      staffCount,
      unreadMessages,
    },
    nextAppointments,
    topServices,
    statusBreakdown,
  });
});

// ---- Bookings CRUD ----
app.get('/api/admin/bookings', requireAdmin, (req, res) => {
  const { status, date, staffId, search } = req.query;
  const clauses = [];
  const params = [];

  if (status && status !== 'all') {
    clauses.push('b.status = ?');
    params.push(String(status));
  }
  if (date && isValidDate(date)) {
    clauses.push('b.booking_date = ?');
    params.push(String(date));
  }
  if (staffId && staffId !== 'all') {
    clauses.push('b.staff_id = ?');
    params.push(Number(staffId));
  }
  if (search && String(search).trim()) {
    const t = `%${String(search).trim()}%`;
    clauses.push('(b.reference LIKE ? OR c.full_name LIKE ? OR c.phone LIKE ? OR c.email LIKE ?)');
    params.push(t, t, t, t);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`
      SELECT b.*, c.full_name AS client_name, c.phone AS client_phone, c.email AS client_email,
             st.name AS staff_name, st.role AS staff_role, st.initials AS staff_initials
      FROM bookings b
      JOIN clients c ON c.id = b.client_id
      JOIN staff st ON st.id = b.staff_id
      ${where}
      ORDER BY b.booking_date DESC, b.start_time DESC
    `)
    .all(...params)
    .map(hydrateBooking);

  res.json({ bookings: rows });
});

app.patch('/api/admin/bookings/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Rendez-vous introuvable.' });

  const newStatus = req.body.status ?? existing.status;
  const newDate = req.body.booking_date ?? existing.booking_date;
  const newStart = req.body.start_time ?? existing.start_time;
  const newStaffId = req.body.staff_id ? Number(req.body.staff_id) : existing.staff_id;
  const newAdminNotes = req.body.admin_notes ?? existing.admin_notes;

  const validStatuses = ['pending', 'confirmed', 'completed', 'cancelled'];
  if (!validStatuses.includes(newStatus)) {
    return res.status(400).json({ error: 'Statut de rendez-vous invalide.' });
  }
  if (!isValidDate(newDate) || !isValidTime(newStart)) {
    return res.status(400).json({ error: 'Date ou heure invalide.' });
  }

  const startMin = timeToMinutes(newStart);
  const endMin = startMin + existing.total_duration_min;
  const newEnd = minutesToTime(endMin);

  db.exec('BEGIN IMMEDIATE');
  try {
    const slotChanged =
      newDate !== existing.booking_date ||
      newStart !== existing.start_time ||
      newStaffId !== existing.staff_id ||
      (existing.status === 'cancelled' && ['pending', 'confirmed'].includes(newStatus));

    if (slotChanged && ['pending', 'confirmed'].includes(newStatus)) {
      if (!isStaffAvailableForWindow(newStaffId, newDate, startMin, endMin, id)) {
        db.exec('ROLLBACK');
        return res.status(409).json({
          error: 'Conflit horaire : la praticienne n’est pas disponible sur ce nouveau créneau.',
        });
      }
    }

    db.prepare(`
      UPDATE bookings
      SET status = ?, booking_date = ?, start_time = ?, end_time = ?,
          staff_id = ?, admin_notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(newStatus, newDate, newStart, newEnd, newStaffId, String(newAdminNotes || ''), id);

    db.exec('COMMIT');

    const row = db
      .prepare(`
        SELECT b.*, c.full_name AS client_name, c.phone AS client_phone, c.email AS client_email,
               st.name AS staff_name, st.role AS staff_role, st.initials AS staff_initials
        FROM bookings b
        JOIN clients c ON c.id = b.client_id
        JOIN staff st ON st.id = b.staff_id
        WHERE b.id = ?
      `)
      .get(id);
    res.json({ booking: hydrateBooking(row) });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: 'Impossible de mettre à jour le rendez-vous.' });
  }
});

app.delete('/api/admin/bookings/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM bookings WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Rendez-vous introuvable.' });
  res.json({ ok: true });
});

// ---- Services CRUD ----
app.get('/api/admin/services', requireAdmin, (_req, res) => {
  const services = db
    .prepare('SELECT * FROM services ORDER BY category_slug ASC, sort_order ASC, id ASC')
    .all()
    .map(formatServiceRow);
  res.json({ services });
});

app.post('/api/admin/services', requireAdmin, (req, res) => {
  const {
    category_slug,
    subcategory = '',
    name,
    description = '',
    duration_min,
    price_mad,
    price_type = 'FIXED',
    member_price_mad = null,
    image_url = '',
    is_popular = false,
    is_active = true,
  } = req.body || {};

  if (!name || !category_slug || Number(duration_min) <= 0 || Number(price_mad) < 0) {
    return res.status(400).json({ error: 'Veuillez renseigner nom, catégorie, durée et tarif.' });
  }

  const cat = db.prepare('SELECT image_url FROM categories WHERE slug = ?').get(category_slug);
  if (!cat) return res.status(400).json({ error: 'Catégorie invalide.' });

  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM services').get().m;
  const info = db
    .prepare(`
      INSERT INTO services (
        category_slug, subcategory, name, description, duration_min, price_mad,
        price_type, member_price_mad, image_url, is_popular, is_active, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      category_slug,
      String(subcategory).trim(),
      String(name).trim(),
      String(description).trim(),
      Number(duration_min),
      Number(price_mad),
      price_type === 'STARTS_AT' ? 'STARTS_AT' : 'FIXED',
      member_price_mad === '' || member_price_mad == null ? null : Number(member_price_mad),
      String(image_url).trim() || cat.image_url,
      is_popular ? 1 : 0,
      is_active ? 1 : 0,
      maxOrder + 1
    );

  const created = db.prepare('SELECT * FROM services WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json({ service: formatServiceRow(created) });
});

app.patch('/api/admin/services/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM services WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Prestation introuvable.' });

  const b = req.body || {};
  db.prepare(`
    UPDATE services
    SET category_slug = ?, subcategory = ?, name = ?, description = ?,
        duration_min = ?, price_mad = ?, price_type = ?, member_price_mad = ?,
        image_url = ?, is_popular = ?, is_active = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    b.category_slug ?? existing.category_slug,
    b.subcategory ?? existing.subcategory,
    b.name ?? existing.name,
    b.description ?? existing.description,
    b.duration_min != null ? Number(b.duration_min) : existing.duration_min,
    b.price_mad != null ? Number(b.price_mad) : existing.price_mad,
    b.price_type === 'STARTS_AT' ? 'STARTS_AT' : b.price_type === 'FIXED' ? 'FIXED' : existing.price_type,
    b.member_price_mad === undefined
      ? existing.member_price_mad
      : b.member_price_mad === '' || b.member_price_mad === null
      ? null
      : Number(b.member_price_mad),
    b.image_url ?? existing.image_url,
    b.is_popular !== undefined ? (b.is_popular ? 1 : 0) : existing.is_popular,
    b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active,
    id
  );

  const updated = db.prepare('SELECT * FROM services WHERE id = ?').get(id);
  res.json({ service: formatServiceRow(updated) });
});

app.delete('/api/admin/services/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM services WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Prestation introuvable.' });
  res.json({ ok: true });
});

// ---- Staff CRUD & Schedules ----
app.get('/api/admin/staff', requireAdmin, (_req, res) => {
  const staff = db
    .prepare('SELECT * FROM staff ORDER BY sort_order ASC, id ASC')
    .all()
    .map((s) => {
      const formatted = formatStaffRow(s);
      const schedules = db
        .prepare('SELECT day_of_week, is_working, start_time, end_time FROM staff_schedules WHERE staff_id = ? ORDER BY day_of_week ASC')
        .all(s.id)
        .map((sc) => ({ ...sc, is_working: Boolean(sc.is_working) }));
      return { ...formatted, schedules };
    });
  res.json({ staff });
});

app.post('/api/admin/staff', requireAdmin, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const role = String(req.body?.role || '').trim();
  const bio = String(req.body?.bio || '').trim();
  const categories = Array.isArray(req.body?.specialty_categories) ? req.body.specialty_categories : [];
  if (!name || !role) {
    return res.status(400).json({ error: 'Le nom et la spécialité sont obligatoires.' });
  }

  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM staff').get().m;
  const info = db
    .prepare(`
      INSERT INTO staff (name, role, bio, initials, specialty_categories, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `)
    .run(name, role, bio, makeInitials(name), JSON.stringify(categories), maxOrder + 1);

  const staffId = Number(info.lastInsertRowid);
  const insertSched = db.prepare(`
    INSERT INTO staff_schedules (staff_id, day_of_week, is_working, start_time, end_time)
    VALUES (?, ?, ?, '10:00', '20:00')
  `);
  for (let dow = 0; dow <= 6; dow++) {
    insertSched.run(staffId, dow, dow === 1 ? 0 : 1);
  }

  const created = db.prepare('SELECT * FROM staff WHERE id = ?').get(staffId);
  const schedules = db
    .prepare('SELECT day_of_week, is_working, start_time, end_time FROM staff_schedules WHERE staff_id = ? ORDER BY day_of_week ASC')
    .all(staffId)
    .map((sc) => ({ ...sc, is_working: Boolean(sc.is_working) }));

  res.status(201).json({ member: { ...formatStaffRow(created), schedules } });
});

app.patch('/api/admin/staff/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM staff WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Membre du personnel introuvable.' });

  const b = req.body || {};
  const newName = b.name !== undefined ? String(b.name).trim() : existing.name;
  const newCategories = Array.isArray(b.specialty_categories)
    ? JSON.stringify(b.specialty_categories)
    : existing.specialty_categories;

  db.prepare(`
    UPDATE staff
    SET name = ?, role = ?, bio = ?, initials = ?, specialty_categories = ?, is_active = ?
    WHERE id = ?
  `).run(
    newName,
    b.role !== undefined ? String(b.role).trim() : existing.role,
    b.bio !== undefined ? String(b.bio).trim() : existing.bio,
    makeInitials(newName),
    newCategories,
    b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active,
    id
  );

  const updated = db.prepare('SELECT * FROM staff WHERE id = ?').get(id);
  res.json({ member: formatStaffRow(updated) });
});

app.put('/api/admin/staff/:id/schedules', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM staff WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Membre introuvable.' });

  const schedules = Array.isArray(req.body?.schedules) ? req.body.schedules : [];
  const upsert = db.prepare(`
    INSERT INTO staff_schedules (staff_id, day_of_week, is_working, start_time, end_time)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(staff_id, day_of_week) DO UPDATE SET
      is_working = excluded.is_working,
      start_time = excluded.start_time,
      end_time = excluded.end_time
  `);

  db.exec('BEGIN');
  try {
    for (const sc of schedules) {
      const dow = Number(sc.day_of_week);
      if (dow < 0 || dow > 6) continue;
      upsert.run(id, dow, sc.is_working ? 1 : 0, sc.start_time || '10:00', sc.end_time || '20:00');
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'Erreur lors de la sauvegarde des horaires.' });
  }

  const fresh = db
    .prepare('SELECT day_of_week, is_working, start_time, end_time FROM staff_schedules WHERE staff_id = ? ORDER BY day_of_week ASC')
    .all(id)
    .map((sc) => ({ ...sc, is_working: Boolean(sc.is_working) }));
  res.json({ schedules: fresh });
});

app.delete('/api/admin/staff/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const hasActiveBookings = db
    .prepare(`SELECT COUNT(*) AS c FROM bookings WHERE staff_id = ? AND status IN ('pending','confirmed')`)
    .get(id).c;
  if (hasActiveBookings > 0) {
    return res.status(409).json({
      error: 'Cette praticienne a des rendez-vous à venir. Désactivez-la ou réaffectez ses rendez-vous d’abord.',
    });
  }
  const info = db.prepare('DELETE FROM staff WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Membre introuvable.' });
  res.json({ ok: true });
});

// ---- Blocked slots (global closures or staff time off) ----
app.get('/api/admin/blocked-slots', requireAdmin, (_req, res) => {
  const slots = db
    .prepare(`
      SELECT bs.*, st.name AS staff_name
      FROM blocked_slots bs
      LEFT JOIN staff st ON st.id = bs.staff_id
      ORDER BY bs.block_date DESC, bs.start_time ASC
    `)
    .all();
  res.json({ blockedSlots: slots });
});

app.post('/api/admin/blocked-slots', requireAdmin, (req, res) => {
  const staffId = req.body?.staff_id ? Number(req.body.staff_id) : null;
  const blockDate = String(req.body?.block_date || '');
  const startTime = String(req.body?.start_time || '10:00');
  const endTime = String(req.body?.end_time || '20:00');
  const reason = String(req.body?.reason || '').trim();

  if (!isValidDate(blockDate) || !isValidTime(startTime) || !isValidTime(endTime) || startTime >= endTime) {
    return res.status(400).json({ error: 'Veuillez saisir une date et une plage horaire valides.' });
  }

  const info = db
    .prepare(`
      INSERT INTO blocked_slots (staff_id, block_date, start_time, end_time, reason)
      VALUES (?, ?, ?, ?, ?)
    `)
    .run(staffId, blockDate, startTime, endTime, reason || 'Indisponibilité');

  const created = db
    .prepare(`
      SELECT bs.*, st.name AS staff_name
      FROM blocked_slots bs
      LEFT JOIN staff st ON st.id = bs.staff_id
      WHERE bs.id = ?
    `)
    .get(Number(info.lastInsertRowid));
  res.status(201).json({ blockedSlot: created });
});

app.delete('/api/admin/blocked-slots/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM blocked_slots WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Blocage introuvable.' });
  res.json({ ok: true });
});

// ---- Clients directory ----
app.get('/api/admin/clients', requireAdmin, (req, res) => {
  const search = String(req.query.search || '').trim();
  const where = search ? `WHERE c.full_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?` : '';
  const params = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];

  const clients = db
    .prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM bookings b WHERE b.client_id = c.id AND b.status != 'cancelled') AS bookings_count,
        (SELECT COALESCE(SUM(total_price_mad), 0) FROM bookings b WHERE b.client_id = c.id AND b.status IN ('confirmed','completed')) AS total_spent,
        (SELECT MAX(booking_date) FROM bookings b WHERE b.client_id = c.id) AS last_visit
      FROM clients c
      ${where}
      ORDER BY last_visit DESC, c.created_at DESC
    `)
    .all(...params);
  res.json({ clients });
});

app.get('/api/admin/clients/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(id);
  if (!client) return res.status(404).json({ error: 'Cliente introuvable.' });
  const bookings = db
    .prepare(`
      SELECT b.*, c.full_name AS client_name, c.phone AS client_phone, c.email AS client_email,
             st.name AS staff_name, st.role AS staff_role, st.initials AS staff_initials
      FROM bookings b
      JOIN clients c ON c.id = b.client_id
      JOIN staff st ON st.id = b.staff_id
      WHERE b.client_id = ?
      ORDER BY b.booking_date DESC, b.start_time DESC
    `)
    .all(id)
    .map(hydrateBooking);
  res.json({ client, bookings });
});

app.patch('/api/admin/clients/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Cliente introuvable.' });

  db.prepare(`UPDATE clients SET notes = ?, phone = ?, full_name = ?, updated_at = datetime('now') WHERE id = ?`).run(
    req.body?.notes ?? existing.notes,
    req.body?.phone ?? existing.phone,
    req.body?.full_name ?? existing.full_name,
    id
  );
  res.json({ client: db.prepare('SELECT * FROM clients WHERE id = ?').get(id) });
});

// ---- Contact messages ----
app.get('/api/admin/messages', requireAdmin, (_req, res) => {
  const messages = db
    .prepare('SELECT * FROM contact_messages ORDER BY is_read ASC, created_at DESC')
    .all()
    .map((m) => ({ ...m, is_read: Boolean(m.is_read) }));
  res.json({ messages });
});

app.patch('/api/admin/messages/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE contact_messages SET is_read = ? WHERE id = ?').run(req.body?.is_read ? 1 : 0, id);
  res.json({ ok: true });
});

// ---- Reviews moderation ----
app.get('/api/admin/reviews', requireAdmin, (_req, res) => {
  const reviews = db
    .prepare('SELECT * FROM reviews ORDER BY review_date DESC, id DESC')
    .all()
    .map((r) => ({ ...r, is_featured: Boolean(r.is_featured), is_approved: Boolean(r.is_approved) }));
  res.json({ reviews });
});

app.patch('/api/admin/reviews/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Avis introuvable.' });

  db.prepare('UPDATE reviews SET is_featured = ?, is_approved = ? WHERE id = ?').run(
    req.body?.is_featured !== undefined ? (req.body.is_featured ? 1 : 0) : existing.is_featured,
    req.body?.is_approved !== undefined ? (req.body.is_approved ? 1 : 0) : existing.is_approved,
    id
  );
  res.json({ ok: true });
});

app.delete('/api/admin/reviews/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM reviews WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---- Settings & password ----
app.get('/api/admin/settings', requireAdmin, (_req, res) => {
  res.json({ settings: getSettingsMap() });
});

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const updates = req.body?.settings || {};
  const upsert = db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  db.exec('BEGIN');
  try {
    for (const [k, v] of Object.entries(updates)) {
      if (typeof k === 'string' && k.length < 64) {
        upsert.run(k, String(v ?? ''));
      }
    }
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: 'Erreur lors de la mise à jour des paramètres.' });
  }
  res.json({ settings: getSettingsMap() });
});

app.post('/api/admin/change-password', requireAdmin, (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 8 caractères.' });
  }
  const user = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(req.adminUser.id);
  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    return res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
  }
  db.prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
  res.json({ ok: true, message: 'Mot de passe mis à jour avec succès.' });
});

// ---- Static assets & SPA fallback ----
app.use('/images', express.static(path.join(PUBLIC_DIR, 'images'), { maxAge: 0, etag: true }));

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR, { maxAge: 0, etag: true }));
  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Endpoint API introuvable.' });
    }
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 3001);
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`La Zone SPA & Beauty API démarrée sur http://localhost:${PORT}`);
  });
}

export default app;
