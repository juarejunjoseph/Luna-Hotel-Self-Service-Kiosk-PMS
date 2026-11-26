import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'hotel.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function getManilaDate(offsetDays = 0): string {
  const now = new Date();
  const manilaMs = now.getTime() + 8 * 60 * 60 * 1000 + offsetDays * 86400000;
  return new Date(manilaMs).toISOString().slice(0, 10);
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_number TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      room_type TEXT NOT NULL,
      rate_per_night INTEGER NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 2,
      image_url TEXT NOT NULL,
      lockbox_code TEXT NOT NULL,
      lockbox_location TEXT NOT NULL,
      cleaning_status TEXT NOT NULL DEFAULT 'ready' CHECK(cleaning_status IN ('dirty', 'cleaning', 'ready')),
      airbnb_ical_url TEXT DEFAULT '',
      last_ical_sync TEXT DEFAULT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS guests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      address TEXT NOT NULL,
      contact_number TEXT NOT NULL,
      consent_accepted INTEGER NOT NULL DEFAULT 0,
      consent_accepted_at TEXT,
      id_photo_path TEXT,
      selfie_photo_path TEXT,
      photos_deleted_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_ref TEXT NOT NULL UNIQUE,
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      guest_id INTEGER REFERENCES guests(id) ON DELETE SET NULL,
      source TEXT NOT NULL CHECK(source IN ('airbnb', 'walk_in')),
      airbnb_confirmation_code TEXT,
      guest_name_preview TEXT NOT NULL,
      check_in_date TEXT NOT NULL,
      check_out_date TEXT NOT NULL,
      nights INTEGER NOT NULL DEFAULT 1,
      total_amount INTEGER NOT NULL DEFAULT 0,
      payment_method TEXT CHECK(payment_method IN ('airbnb_prepaid', 'qrph', 'gcash', 'card', 'cash')),
      payment_status TEXT NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending', 'paid', 'refunded')),
      payment_reference TEXT,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed', 'checked_in', 'checked_out', 'cancelled')),
      code_revealed_at TEXT,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS concierge_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      channel TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'resolved')),
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS housekeeping_issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      issue_type TEXT NOT NULL CHECK(issue_type IN ('damage', 'missing_item', 'maintenance')),
      description TEXT NOT NULL,
      reported_by TEXT NOT NULL DEFAULT 'Housekeeping',
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'resolved')),
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS lockbox_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      booking_ref TEXT,
      actor_type TEXT NOT NULL CHECK(actor_type IN ('guest_kiosk', 'admin', 'housekeeping')),
      actor_label TEXT NOT NULL,
      action TEXT NOT NULL,
      viewed_at TEXT NOT NULL
    );
  `);

  const defaultSettings: Record<string, string> = {
    hotel_name: 'Luna Hotel',
    concierge_phone: process.env.CONCIERGE_PHONE || '+63 917 555 0199',
    check_in_time: '15:00',
    check_out_time: '11:00',
    cleaning_window: '11:00 AM – 5:00 PM',
    id_retention_days: '7',
  };

  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  const roomCount = (
    db.prepare('SELECT COUNT(*) as count FROM rooms').get() as { count: number }
  ).count;

  if (roomCount === 0) {
    const now = new Date().toISOString();
    const insertRoom = db.prepare(`
      INSERT INTO rooms (
        room_number, name, room_type, rate_per_night, capacity, image_url,
        lockbox_code, lockbox_location, cleaning_status, airbnb_ical_url, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertRoom.run(
      '101',
      'Room 101 — Courtyard Queen',
      'Standard Queen',
      2400,
      2,
      '/src/assets/images/room_standard_queen_1795607346287.jpg',
      '4821',
      'Mounted left of Room 101 oak door frame',
      'ready',
      '',
      now
    );
    insertRoom.run(
      '102',
      'Room 102 — Garden Queen',
      'Standard Queen',
      2400,
      2,
      '/src/assets/images/room_standard_queen_1795607346287.jpg',
      '7390',
      'Mounted left of Room 102 oak door frame',
      'ready',
      '',
      now
    );
    insertRoom.run(
      '201',
      'Room 201 — Travertine Deluxe King',
      'Deluxe King',
      3500,
      2,
      '/src/assets/images/room_deluxe_king_1795607346589.jpg',
      '6154',
      'Brass lockbox beside Room 201 handle',
      'ready',
      '',
      now
    );
    insertRoom.run(
      '202',
      'Room 202 — Terrace Deluxe King',
      'Deluxe King',
      3500,
      2,
      '/src/assets/images/room_deluxe_king_1795607346589.jpg',
      '9028',
      'Brass lockbox beside Room 202 handle',
      'dirty',
      '',
      now
    );
    insertRoom.run(
      '301',
      'Room 301 — Family Loft Suite',
      'Family Loft',
      4800,
      4,
      '/src/assets/images/room_family_loft_1795607347515.jpg',
      '3572',
      'Right corridor wall lockbox outside Room 301',
      'cleaning',
      '',
      now
    );
    insertRoom.run(
      '302',
      'Room 302 — Horizon Family Loft',
      'Family Loft',
      4800,
      4,
      '/src/assets/images/room_family_loft_1795607347515.jpg',
      '1486',
      'Right corridor wall lockbox outside Room 302',
      'ready',
      '',
      now
    );

    const today = getManilaDate(0);
    const yesterday = getManilaDate(-1);
    const tomorrow = getManilaDate(1);
    const day2 = getManilaDate(2);
    const day3 = getManilaDate(3);
    const day4 = getManilaDate(4);

    const insertGuest = db.prepare(`
      INSERT INTO guests (full_name, address, contact_number, consent_accepted, consent_accepted_at, created_at)
      VALUES (?, ?, ?, 1, ?, ?)
    `);

    const g1 = insertGuest.run(
      'Marco Villanueva',
      'Makati City, Metro Manila',
      '+63 917 812 4401',
      now,
      now
    ).lastInsertRowid;

    const g2 = insertGuest.run(
      'Clarissa Mendoza',
      'Iloilo City, Iloilo',
      '+63 918 402 9910',
      now,
      now
    ).lastInsertRowid;

    const insertBooking = db.prepare(`
      INSERT INTO bookings (
        booking_ref, room_id, guest_id, source, airbnb_confirmation_code,
        guest_name_preview, check_in_date, check_out_date, nights, total_amount,
        payment_method, payment_status, status, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Today's confirmed Airbnb arrival (Room 101 - Ready!) -> Guest can test immediately with code HM84K29P
    insertBooking.run(
      'AB-HM84K29P',
      1,
      null,
      'airbnb',
      'HM84K29P',
      'Rafael Santos',
      today,
      day2,
      2,
      4800,
      'airbnb_prepaid',
      'paid',
      'confirmed',
      'Synced from Airbnb · Arriving 3:00 PM',
      now,
      now
    );

    // Today's confirmed Airbnb arrival (Room 301 - Currently Cleaning!) -> Demonstrates waiting gate until housekeeping marks Ready
    insertBooking.run(
      'AB-HM52T91X',
      5,
      null,
      'airbnb',
      'HM52T91X',
      'Elena Navarro',
      today,
      day3,
      3,
      14400,
      'airbnb_prepaid',
      'paid',
      'confirmed',
      'Synced from Airbnb · Room currently cleaning',
      now,
      now
    );

    // Currently checked-in Walk-in guest (Room 202 - Checked in yesterday, checks out tomorrow? Wait: Room 202 is dirty from earlier check-out today!)
    insertBooking.run(
      'WLK-2026-01',
      4,
      g1,
      'walk_in',
      null,
      'Marco Villanueva',
      yesterday,
      today,
      1,
      3500,
      'gcash',
      'paid',
      'checked_out',
      'Checked out at 10:45 AM · Room awaiting cleaning',
      now,
      now
    );

    // Occupied right now (Room 102 -> Wait, let's leave 102 and 201 and 302 free today for Walk-in testing, and put future bookings on day 2-4!)
    // Actually let's put an active checked-in guest on Room 302 starting yesterday -> tomorrow? No, let's keep 102, 201, 302 available today so walk-in has all 3 room types available, and add upcoming bookings on day2-day4!
    insertBooking.run(
      'WLK-2026-02',
      2,
      g2,
      'walk_in',
      null,
      'Clarissa Mendoza',
      tomorrow,
      day3,
      2,
      4800,
      'qrph',
      'paid',
      'confirmed',
      'Pre-booked walk-in reservation',
      now,
      now
    );

    insertBooking.run(
      'AB-HM99Q14L',
      3,
      null,
      'airbnb',
      'HM99Q14L',
      'Daniel Kim',
      day2,
      day4,
      2,
      7000,
      'airbnb_prepaid',
      'paid',
      'confirmed',
      'Synced from Airbnb',
      now,
      now
    );

    // Seed one sample housekeeping issue on Room 202 so Admin sees it right away
    db.prepare(`
      INSERT INTO housekeeping_issues (room_id, issue_type, description, reported_by, status, created_at)
      VALUES (?, 'missing_item', '1 bath towel missing after 11:00 AM check-out; restock needed before 3:00 PM.', 'Ana (Housekeeping)', 'open', ?)
    `).run(4, now);

    // Seed initial audit log entry
    db.prepare(`
      INSERT INTO lockbox_audit_logs (room_id, booking_ref, actor_type, actor_label, action, viewed_at)
      VALUES (?, 'WLK-2026-01', 'guest_kiosk', 'Marco Villanueva', 'Lockbox code revealed on kiosk after GCash verification', ?)
    `).run(4, now);
  }
}

export function hasDateOverlap(
  roomId: number,
  checkInDate: string,
  checkOutDate: string,
  excludeBookingId?: number
): boolean {
  if (excludeBookingId !== undefined) {
    const row = db
      .prepare(
        `SELECT id FROM bookings
         WHERE room_id = ?
           AND id != ?
           AND status IN ('confirmed', 'checked_in')
           AND check_in_date < ?
           AND check_out_date > ?
         LIMIT 1`
      )
      .get(roomId, excludeBookingId, checkOutDate, checkInDate);
    return Boolean(row);
  }

  const row = db
    .prepare(
      `SELECT id FROM bookings
       WHERE room_id = ?
         AND status IN ('confirmed', 'checked_in')
         AND check_in_date < ?
         AND check_out_date > ?
       LIMIT 1`
    )
    .get(roomId, checkOutDate, checkInDate);
  return Boolean(row);
}

export function getSetting(key: string, fallback = ''): string {
  const row = db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}
