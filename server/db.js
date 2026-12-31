import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = process.env.VERCEL ? '/tmp/lazonespa-data' : path.join(ROOT_DIR, 'data');
const DB_PATH = path.join(DATA_DIR, 'lazonespa.db');
const SEED_PATH = path.join(__dirname, 'real-seed-data.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

// ---- Password hashing (scrypt with random per-user salt) ----
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

// ---- Time helpers ----
export function timeToMinutes(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getDayOfWeek(dateStr) {
  // Parse YYYY-MM-DD in UTC noon to avoid timezone shifts
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay(); // 0=Dimanche..6=Samedi
}

export function todayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

export function generateBookingReference() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `LZ-${code.slice(0, 3)}-${code.slice(3)}`;
}

// ---- Schema creation ----
export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      slug TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      external_id TEXT UNIQUE,
      category_slug TEXT NOT NULL REFERENCES categories(slug) ON UPDATE CASCADE,
      subcategory TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      duration_min INTEGER NOT NULL CHECK(duration_min > 0),
      price_mad REAL NOT NULL CHECK(price_mad >= 0),
      price_type TEXT NOT NULL DEFAULT 'FIXED' CHECK(price_type IN ('FIXED', 'STARTS_AT')),
      member_price_mad REAL,
      image_url TEXT NOT NULL DEFAULT '',
      rating REAL,
      reviews_count INTEGER,
      is_popular INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      initials TEXT NOT NULL,
      specialty_categories TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staff_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
      day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 0 AND 6),
      is_working INTEGER NOT NULL DEFAULT 1,
      start_time TEXT NOT NULL DEFAULT '10:00',
      end_time TEXT NOT NULL DEFAULT '20:00',
      UNIQUE(staff_id, day_of_week)
    );

    CREATE TABLE IF NOT EXISTS blocked_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER REFERENCES staff(id) ON DELETE CASCADE,
      block_date TEXT NOT NULL,
      start_time TEXT NOT NULL DEFAULT '00:00',
      end_time TEXT NOT NULL DEFAULT '23:59',
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference TEXT NOT NULL UNIQUE,
      client_id INTEGER NOT NULL REFERENCES clients(id),
      staff_id INTEGER NOT NULL REFERENCES staff(id),
      requested_any_staff INTEGER NOT NULL DEFAULT 0,
      booking_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      total_duration_min INTEGER NOT NULL CHECK(total_duration_min > 0),
      total_price_mad REAL NOT NULL CHECK(total_price_mad >= 0),
      is_club_member INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('pending', 'confirmed', 'completed', 'cancelled')),
      client_notes TEXT NOT NULL DEFAULT '',
      admin_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS booking_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      service_id INTEGER REFERENCES services(id) ON DELETE SET NULL,
      service_name TEXT NOT NULL,
      duration_min INTEGER NOT NULL,
      price_mad REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author_name TEXT NOT NULL,
      initials TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      text TEXT NOT NULL,
      context TEXT NOT NULL DEFAULT '',
      review_date TEXT NOT NULL,
      is_featured INTEGER NOT NULL DEFAULT 1,
      is_approved INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_services_cat ON services(category_slug);
    CREATE INDEX IF NOT EXISTS idx_bookings_lookup ON bookings(booking_date, staff_id, status);
    CREATE INDEX IF NOT EXISTS idx_blocked_date ON blocked_slots(block_date);
  `);

  seedIfEmpty();
}

const DEFAULT_CATEGORIES = [
  {
    slug: 'hammam',
    name: 'Hammam & Rituels Marocains',
    short_name: 'Hammam',
    tagline: 'Chaleur enveloppante & savoir-faire ancestral',
    description:
      'Savon noir parfumé, tabrima traditionnelle, henné et gommage au gant de crin dans un sanctuaire 100% femme.',
    image_url: '/images/cat-hammam.jpg',
    sort_order: 1,
  },
  {
    slug: 'massages',
    name: 'Massages Relaxants & Thérapeutiques',
    short_name: 'Massages',
    tagline: 'Lâcher-prise absolu & sérénité profonde',
    description:
      'Pierres chaudes, pochons aux plantes, modelage relaxant ou amincissant pour libérer chaque tension.',
    image_url: '/images/cat-massage.jpg',
    sort_order: 2,
  },
  {
    slug: 'visage',
    name: 'Soins du Visage & Skincare',
    short_name: 'Visage',
    tagline: 'Éclat cellulaire & protocoles d’exception',
    description:
      'Du soin éclat purifiant aux protocoles avancés Hydra-Oxygénant Kuo’s, Aquasafir, microneedling et peeling.',
    image_url: '/images/cat-facial.jpg',
    sort_order: 3,
  },
  {
    slug: 'corps',
    name: 'Soins du Corps & Épilation',
    short_name: 'Corps',
    tagline: 'Douceur satinée & respect des peaux sensibles',
    description:
      'Épilation au sucre naturelle Halawa et cire tiède délicate pour une peau nette, douce et veloutée.',
    image_url: '/images/cat-body.jpg',
    sort_order: 4,
  },
  {
    slug: 'capillaire',
    name: 'Soins Capillaires & Coiffure',
    short_name: 'Capillaire',
    tagline: 'Matière soyeuse, brillance & haute coloration',
    description:
      'Brushings lumineux, balayage sur mesure, Botox bio et soins protéinés Ker Factor Diamond Gold & Vitasilk.',
    image_url: '/images/cat-hair.jpg',
    sort_order: 5,
  },
  {
    slug: 'onglerie',
    name: 'Manucure & Pédicure',
    short_name: 'Onglerie',
    tagline: 'Précision russe & rituel mains et pieds',
    description:
      'Manucure russe + BIAB The GelBottle, soins Emmy Secret, manucure japonaise et Pédicure Royale.',
    image_url: '/images/cat-nails.jpg',
    sort_order: 6,
  },
  {
    slug: 'beaute',
    name: 'Beauté & Soins Esthétiques',
    short_name: 'Beauté',
    tagline: 'Regard sculpté & micropigmentation délicate',
    description:
      'Rehaussement de cils, Botox sourcils, microblading, microshading, Hydra Lips et blanchiment dentaire.',
    image_url: '/images/cat-beauty.jpg',
    sort_order: 7,
  },
  {
    slug: 'forfaits',
    name: 'Forfaits & Expériences Bien-Être',
    short_name: 'Forfaits',
    tagline: 'Privilèges Club La Zone & escapades signatures',
    description:
      'Nos rituels signatures Hammam au tarif privilégié (-20%) réservé aux membres du Club La Zone.',
    image_url: '/images/cat-packages.jpg',
    sort_order: 8,
  },
];

const DEFAULT_STAFF = [
  {
    name: 'Loubna',
    role: 'Maître Hammam & Rituels',
    bio: 'Reconnue pour la précision de son gommage traditionnel et son sens inné de l’hospitalité marocaine.',
    initials: 'LO',
    specialty_categories: ['hammam', 'forfaits', 'corps'],
    sort_order: 1,
  },
  {
    name: 'Fatima Ezzahra',
    role: 'Praticienne Hammam & Gommage',
    bio: 'Un geste à la fois doux et revitalisant, plébiscité par nos clientes pour les rituels purifiants.',
    initials: 'FE',
    specialty_categories: ['hammam', 'forfaits', 'corps'],
    sort_order: 2,
  },
  {
    name: 'Imane',
    role: 'Praticienne Hammam & Bien-Être',
    bio: 'Experte des parcours sensoriels et enveloppements à l’argile, du Hammam Classique au Voyage Olfactif.',
    initials: 'IM',
    specialty_categories: ['hammam', 'forfaits', 'massages'],
    sort_order: 3,
  },
  {
    name: 'Amal',
    role: 'Massothérapeute Senior',
    bio: 'Spécialiste des modelages relaxants, pierres chaudes et pochons aux plantes aromatiques.',
    initials: 'AM',
    specialty_categories: ['massages', 'forfaits'],
    sort_order: 4,
  },
  {
    name: 'Souad',
    role: 'Esthéticienne & Experte Skincare',
    bio: 'Dévouée à l’éclat de la peau : protocoles Kuo’s, Aquasafir, microneedling et soins du regard.',
    initials: 'SO',
    specialty_categories: ['visage', 'beaute', 'corps'],
    sort_order: 5,
  },
  {
    name: 'Radia',
    role: 'Spécialiste Onglerie & Coiffure',
    bio: 'Passionnée par le détail parfait : manucure russe, BIAB, Pédicure Spa Emmy Secret et finitions soyeuses.',
    initials: 'RA',
    specialty_categories: ['onglerie', 'capillaire'],
    sort_order: 6,
  },
  {
    name: 'Binta',
    role: 'Prothésiste Ongulaire & Nail Art',
    bio: 'Artiste de la pose gel Nailac, faux ongles élégants et créations délicates peintes à la main.',
    initials: 'BI',
    specialty_categories: ['onglerie'],
    sort_order: 7,
  },
  {
    name: 'Nabila',
    role: 'Responsable Accueil & Conciergerie',
    bio: 'L’âme chaleureuse de La Zone SPA & Beauty, à l’écoute de chaque cliente pour composer son rituel sur mesure.',
    initials: 'NA',
    specialty_categories: ['capillaire', 'beaute', 'forfaits'],
    sort_order: 8,
  },
  {
    name: 'Habiba',
    role: 'Coordinatrice Spa & Soins Capillaires',
    bio: 'Garante d’un accueil irréprochable et experte des rituels capillaires profonds et brushings d’exception.',
    initials: 'HA',
    specialty_categories: ['capillaire', 'visage', 'beaute'],
    sort_order: 9,
  },
];

const DEFAULT_SETTINGS = {
  salon_name: 'La Zone SPA & Beauty',
  salon_tagline: 'Sanctuaire Bien-Être 100% Femme',
  address: 'Lotissement Maamoura, Lot N° E Hssaine, Sala Al Jadida, 11102, Maroc',
  city: 'Sala Al Jadida',
  phone: '+212 6 79 64 02 17',
  phone_display: '06 79 64 02 17',
  whatsapp: '212679640217',
  email: 'contact@lazonespa.ma',
  instagram_handle: '@lazonespa.beauty',
  instagram_url: 'https://www.instagram.com/lazonespa.beauty/',
  fresha_url: 'https://www.fresha.com/',
  club_website: 'https://lazoneclub.com',
  hours_summary: 'Mardi – Dimanche · 10h00 – 20h00',
  closed_day_label: 'Fermé le Lundi',
  open_time: '10:00',
  close_time: '20:00',
  base_rating: '4.6',
  base_reviews_count: '81',
  map_query: 'Lotissement Maamoura Sala Al Jadida Maroc',
  announcement: 'Offre privilège : -20% sur nos rituels Hammam pour les membres du Club La Zone',
};

function seedIfEmpty() {
  const catCount = db.prepare('SELECT COUNT(*) AS c FROM categories').get().c;
  if (catCount === 0) {
    const insertCat = db.prepare(`
      INSERT INTO categories (slug, name, short_name, tagline, description, image_url, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of DEFAULT_CATEGORIES) {
      insertCat.run(c.slug, c.name, c.short_name, c.tagline, c.description, c.image_url, c.sort_order);
    }
  }

  const serviceCount = db.prepare('SELECT COUNT(*) AS c FROM services').get().c;
  if (serviceCount === 0 && fs.existsSync(SEED_PATH)) {
    const seedData = JSON.parse(fs.readFileSync(SEED_PATH, 'utf-8'));
    const insertSvc = db.prepare(`
      INSERT INTO services (
        external_id, category_slug, subcategory, name, description,
        duration_min, price_mad, price_type, member_price_mad, image_url,
        rating, reviews_count, is_popular, is_active, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    db.exec('BEGIN');
    try {
      for (const s of seedData.services || []) {
        insertSvc.run(
          s.external_id || null,
          s.category_slug,
          s.subcategory || '',
          s.name,
          s.description || '',
          s.duration_min,
          s.price_mad,
          s.price_type || 'FIXED',
          s.member_price_mad ?? null,
          s.image_url || '/images/hero-spa.jpg',
          s.rating ?? null,
          s.reviews_count ?? null,
          s.is_popular ? 1 : 0,
          s.is_active === false ? 0 : 1,
          s.sort_order || 0
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const reviewCount = db.prepare('SELECT COUNT(*) AS c FROM reviews').get().c;
    if (reviewCount === 0) {
      const insertReview = db.prepare(`
        INSERT INTO reviews (author_name, initials, rating, text, context, review_date, is_featured, is_approved)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1)
      `);
      for (const r of seedData.reviews || []) {
        insertReview.run(
          r.author_name,
          r.initials,
          r.rating,
          r.text,
          r.context || '',
          r.review_date || todayDateStr(),
          r.is_featured ? 1 : 0
        );
      }
    }
  }

  const staffCount = db.prepare('SELECT COUNT(*) AS c FROM staff').get().c;
  if (staffCount === 0) {
    const insertStaff = db.prepare(`
      INSERT INTO staff (name, role, bio, initials, specialty_categories, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `);
    const insertSched = db.prepare(`
      INSERT INTO staff_schedules (staff_id, day_of_week, is_working, start_time, end_time)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const member of DEFAULT_STAFF) {
      const res = insertStaff.run(
        member.name,
        member.role,
        member.bio,
        member.initials,
        JSON.stringify(member.specialty_categories),
        member.sort_order
      );
      const staffId = Number(res.lastInsertRowid);
      for (let dow = 0; dow <= 6; dow++) {
        // Fermé le Lundi (dow === 1)
        const isWorking = dow !== 1 ? 1 : 0;
        insertSched.run(staffId, dow, isWorking, '10:00', '20:00');
      }
    }
  }

  const settingCount = db.prepare('SELECT COUNT(*) AS c FROM settings').get().c;
  if (settingCount === 0) {
    const insertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      insertSetting.run(k, v);
    }
  }

  const adminCount = db.prepare('SELECT COUNT(*) AS c FROM admin_users').get().c;
  if (adminCount === 0) {
    const initialPassword = process.env.ADMIN_INITIAL_PASSWORD || 'LaZone2026!';
    db.prepare(`
      INSERT INTO admin_users (email, name, password_hash, role)
      VALUES (?, ?, ?, 'admin')
    `).run('admin@lazonespa.ma', 'Direction La Zone SPA', hashPassword(initialPassword));
  }

  // Seed a few realistic sample bookings if empty so admin & calendar feel alive immediately
  const bookingCount = db.prepare('SELECT COUNT(*) AS c FROM bookings').get().c;
  if (bookingCount === 0) {
    const today = todayDateStr();
    // Pick next open day (skip Monday)
    const nextOpen = (offset) => {
      let d = addDays(today, offset);
      while (getDayOfWeek(d) === 1) d = addDays(d, 1);
      return d;
    };

    const staffByName = (name) => db.prepare('SELECT id FROM staff WHERE name = ?').get(name)?.id;
    const svcByName = (name) => db.prepare('SELECT * FROM services WHERE name = ?').get(name);

    const sampleBookings = [
      {
        ref: 'LZ-841-KRM',
        clientName: 'Salma Benjelloun',
        phone: '06 61 44 82 19',
        email: 'salma.benjelloun@exemple.ma',
        staffName: 'Loubna',
        date: nextOpen(1),
        startTime: '11:00',
        serviceNames: ['Hammam Royal – La Zone Spa (2h)'],
        status: 'confirmed',
        notes: 'Senteur préférée : Jasmin & Vanille',
      },
      {
        ref: 'LZ-309-NDR',
        clientName: 'Kenza El Fassi',
        phone: '06 72 19 35 08',
        email: 'kenza.elfassi@exemple.ma',
        staffName: 'Amal',
        date: nextOpen(1),
        startTime: '14:30',
        serviceNames: ['Massage aux pierres chaudes (1h)'],
        status: 'confirmed',
        notes: 'Pression douce sur les épaules',
      },
      {
        ref: 'LZ-512-HYT',
        clientName: 'Meryem Tazi',
        phone: '06 54 90 12 44',
        email: 'meryem.tazi@exemple.ma',
        staffName: 'Radia',
        date: nextOpen(2),
        startTime: '10:30',
        serviceNames: ['Manucure Russe + BIAB', 'Pédicure Spa Gamme Emmy Secret'],
        status: 'confirmed',
        notes: 'Teinte nude champagne',
      },
      {
        ref: 'LZ-776-SRH',
        clientName: 'Imane Chraïbi',
        phone: '06 63 28 71 90',
        email: 'imane.chraibi@exemple.ma',
        staffName: 'Souad',
        date: nextOpen(2),
        startTime: '16:00',
        serviceNames: ["Soin Hydra-Oxygénant Kuo's"],
        status: 'pending',
        notes: 'Peau sensible, première visite',
      },
      {
        ref: 'LZ-198-LML',
        clientName: 'Yasmine Berrada',
        phone: '06 70 55 31 22',
        email: 'yasmine.berrada@exemple.ma',
        staffName: 'Loubna',
        date: nextOpen(0),
        startTime: '15:00',
        serviceNames: ['Le Voyage Olfactif (1h30)'],
        status: 'confirmed',
        notes: 'Senteur Fleur d’Orient',
      },
    ];

    const insertClient = db.prepare(`
      INSERT OR IGNORE INTO clients (full_name, phone, email, notes) VALUES (?, ?, ?, ?)
    `);
    const insertBooking = db.prepare(`
      INSERT INTO bookings (
        reference, client_id, staff_id, requested_any_staff,
        booking_date, start_time, end_time, total_duration_min,
        total_price_mad, is_club_member, status, client_notes
      ) VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, 0, ?, ?)
    `);
    const insertItem = db.prepare(`
      INSERT INTO booking_items (booking_id, service_id, service_name, duration_min, price_mad)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const b of sampleBookings) {
      const staffId = staffByName(b.staffName);
      if (!staffId) continue;
      const svcs = b.serviceNames.map(svcByName).filter(Boolean);
      if (svcs.length === 0) continue;

      const totalDur = svcs.reduce((sum, s) => sum + s.duration_min, 0);
      const totalPrice = svcs.reduce((sum, s) => sum + s.price_mad, 0);
      const endTime = minutesToTime(timeToMinutes(b.startTime) + totalDur);

      insertClient.run(b.clientName, b.phone, b.email, '');
      const client = db.prepare('SELECT id FROM clients WHERE email = ?').get(b.email);
      const res = insertBooking.run(
        b.ref,
        client.id,
        staffId,
        b.date,
        b.startTime,
        endTime,
        totalDur,
        totalPrice,
        b.status,
        b.notes
      );
      const bookingId = Number(res.lastInsertRowid);
      for (const s of svcs) {
        insertItem.run(bookingId, s.id, s.name, s.duration_min, s.price_mad);
      }
    }
  }
}

// ---- Query & availability helpers ----
export function getSettingsMap() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  return map;
}

export function formatStaffRow(row) {
  if (!row) return null;
  let categories = [];
  try {
    categories = JSON.parse(row.specialty_categories || '[]');
  } catch {
    categories = [];
  }
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    bio: row.bio,
    initials: row.initials,
    specialty_categories: categories,
    is_active: Boolean(row.is_active),
    sort_order: row.sort_order,
  };
}

export function formatServiceRow(row) {
  if (!row) return null;
  return {
    ...row,
    is_popular: Boolean(row.is_popular),
    is_active: Boolean(row.is_active),
  };
}

export function getQualifiedStaff(categorySlugs = []) {
  const all = db
    .prepare('SELECT * FROM staff WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
    .all()
    .map(formatStaffRow);

  if (!categorySlugs || categorySlugs.length === 0) return all;

  // Prefer staff matching ALL selected categories; fallback to staff matching ANY selected category
  const matchAll = all.filter((member) =>
    categorySlugs.every((slug) => member.specialty_categories.includes(slug))
  );
  if (matchAll.length > 0) return matchAll;

  const matchAny = all.filter((member) =>
    categorySlugs.some((slug) => member.specialty_categories.includes(slug))
  );
  return matchAny.length > 0 ? matchAny : all;
}

export function isStaffAvailableForWindow(staffId, dateStr, startMin, endMin, excludeBookingId = null) {
  const dow = getDayOfWeek(dateStr);
  const sched = db
    .prepare('SELECT * FROM staff_schedules WHERE staff_id = ? AND day_of_week = ?')
    .get(staffId, dow);

  if (!sched || !sched.is_working) return false;
  const workStart = timeToMinutes(sched.start_time);
  const workEnd = timeToMinutes(sched.end_time);
  if (startMin < workStart || endMin > workEnd) return false;

  const startStr = minutesToTime(startMin);
  const endStr = minutesToTime(endMin);

  // Check global or personal blocked slots
  const block = db
    .prepare(`
      SELECT id FROM blocked_slots
      WHERE block_date = ?
        AND (staff_id IS NULL OR staff_id = ?)
        AND start_time < ?
        AND end_time > ?
      LIMIT 1
    `)
    .get(dateStr, staffId, endStr, startStr);
  if (block) return false;

  // Check existing active bookings
  let query = `
    SELECT id FROM bookings
    WHERE staff_id = ?
      AND booking_date = ?
      AND status IN ('pending', 'confirmed')
      AND start_time < ?
      AND end_time > ?
  `;
  const params = [staffId, dateStr, endStr, startStr];
  if (excludeBookingId) {
    query += ' AND id != ?';
    params.push(excludeBookingId);
  }
  query += ' LIMIT 1';

  const conflict = db.prepare(query).get(...params);
  return !conflict;
}

export function getDayAvailability({ dateStr, durationMin, staffId = 'any', categorySlugs = [] }) {
  const dow = getDayOfWeek(dateStr);
  if (dow === 1) {
    return { date: dateStr, isOpen: false, reason: 'Fermé le lundi', slots: [] };
  }

  // Check full-day global block
  const globalFullBlock = db
    .prepare(`
      SELECT reason FROM blocked_slots
      WHERE staff_id IS NULL AND block_date = ? AND start_time <= '10:00' AND end_time >= '20:00'
      LIMIT 1
    `)
    .get(dateStr);
  if (globalFullBlock) {
    return {
      date: dateStr,
      isOpen: false,
      reason: globalFullBlock.reason || 'Fermeture exceptionnelle',
      slots: [],
    };
  }

  const today = todayDateStr();
  if (dateStr < today) {
    return { date: dateStr, isOpen: false, reason: 'Date passée', slots: [] };
  }

  const settings = getSettingsMap();
  const openMin = timeToMinutes(settings.open_time || '10:00');
  const closeMin = timeToMinutes(settings.close_time || '20:00');
  const step = 30;
  const dur = Math.max(15, Number(durationMin) || 60);

  let candidates;
  if (staffId && staffId !== 'any') {
    const member = db.prepare('SELECT * FROM staff WHERE id = ? AND is_active = 1').get(Number(staffId));
    candidates = member ? [formatStaffRow(member)] : [];
  } else {
    candidates = getQualifiedStaff(categorySlugs);
  }

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes() + 15; // 15-min lead buffer

  const slots = [];
  for (let start = openMin; start + dur <= closeMin; start += step) {
    const time = minutesToTime(start);
    const end = start + dur;

    if (dateStr === today && start < nowMinutes) {
      slots.push({
        time,
        endTime: minutesToTime(end),
        available: false,
        reason: 'Passé',
        availableStaffIds: [],
        availableStaffCount: 0,
      });
      continue;
    }

    const availableStaffIds = [];
    for (const c of candidates) {
      if (isStaffAvailableForWindow(c.id, dateStr, start, end)) {
        availableStaffIds.push(c.id);
      }
    }

    slots.push({
      time,
      endTime: minutesToTime(end),
      available: availableStaffIds.length > 0,
      reason: availableStaffIds.length > 0 ? null : 'Complet',
      availableStaffIds,
      availableStaffCount: availableStaffIds.length,
    });
  }

  const anyAvailable = slots.some((s) => s.available);
  return {
    date: dateStr,
    isOpen: true,
    reason: anyAvailable ? null : 'Aucun créneau disponible ce jour',
    slots,
  };
}
