import net from 'net';
import { db, hasDateOverlap } from './db.ts';

interface BookingRow {
  id: number;
  booking_ref: string;
  source: string;
  guest_name_preview: string;
  check_in_date: string;
  check_out_date: string;
  status: string;
}

function escapeIcsText(val: string): string {
  return val
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

function toIcsDate(yyyyMmDd: string): string {
  return yyyyMmDd.replace(/-/g, '');
}

export function generateRoomICS(roomId: number, roomNumber: string): string {
  const bookings = db
    .prepare(
      `SELECT id, booking_ref, source, guest_name_preview, check_in_date, check_out_date, status
       FROM bookings
       WHERE room_id = ?
         AND status IN ('confirmed', 'checked_in')
       ORDER BY check_in_date ASC`
    )
    .all(roomId) as BookingRow[];

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Luna Hotel//Self Check-In PMS//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:Luna Hotel Room ${roomNumber}`,
  ];

  const stamp =
    new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  for (const b of bookings) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${b.booking_ref}@lunahotel.local`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${toIcsDate(b.check_in_date)}`);
    lines.push(`DTEND;VALUE=DATE:${toIcsDate(b.check_out_date)}`);
    lines.push(
      `SUMMARY:${escapeIcsText(
        `Reserved (${b.source === 'airbnb' ? 'Airbnb' : 'Direct'}) - ${b.booking_ref}`
      )}`
    );
    lines.push('STATUS:CONFIRMED');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function isPrivateOrBlockedIp(ip: string): boolean {
  if (ip === '::1' || ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) {
    return true;
  }
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) return false;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

export function validateExternalIcalUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only HTTP/HTTPS iCal URLs are supported');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    isPrivateOrBlockedIp(host)
  ) {
    throw new Error('Private or loopback iCal host is not permitted');
  }
  if (net.isIP(host) && isPrivateOrBlockedIp(host)) {
    throw new Error('Private IP address is not permitted');
  }
  return parsed;
}

interface ParsedIcsEvent {
  uid: string;
  startDate: string;
  endDate: string;
  summary: string;
  confirmationCode: string | null;
}

function normalizeIcsDate(raw: string): string | null {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.length < 8) return null;
  const y = digits.slice(0, 4);
  const m = digits.slice(4, 6);
  const d = digits.slice(6, 8);
  return `${y}-${m}-${d}`;
}

export function parseICS(icsText: string): ParsedIcsEvent[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);
  const events: ParsedIcsEvent[] = [];

  let inEvent = false;
  let uid = '';
  let start = '';
  let end = '';
  let summary = '';
  let description = '';

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      uid = '';
      start = '';
      end = '';
      summary = '';
      description = '';
      continue;
    }
    if (line === 'END:VEVENT') {
      inEvent = false;
      if (start && end && end > start) {
        const combined = `${summary} ${description}`;
        const codeMatch = combined.match(/\b(HM[A-Z0-9]{6,10})\b/);
        events.push({
          uid: uid || `ICS-${start}-${end}`,
          startDate: start,
          endDate: end,
          summary: summary || 'Airbnb Reservation',
          confirmationCode: codeMatch ? codeMatch[1] : null,
        });
      }
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx).split(';')[0].toUpperCase();
    const valuePart = line.slice(colonIdx + 1).trim();

    if (keyPart === 'UID') uid = valuePart;
    else if (keyPart === 'DTSTART') start = normalizeIcsDate(valuePart) || '';
    else if (keyPart === 'DTEND') end = normalizeIcsDate(valuePart) || '';
    else if (keyPart === 'SUMMARY') summary = valuePart;
    else if (keyPart === 'DESCRIPTION') description = valuePart;
  }

  return events;
}

export async function syncRoomIcalFeed(roomId: number): Promise<{
  imported: number;
  skipped: number;
}> {
  const room = db
    .prepare('SELECT id, room_number, rate_per_night, airbnb_ical_url FROM rooms WHERE id = ?')
    .get(roomId) as
    | { id: number; room_number: string; rate_per_night: number; airbnb_ical_url: string }
    | undefined;

  if (!room || !room.airbnb_ical_url) {
    return { imported: 0, skipped: 0 };
  }

  const safeUrl = validateExternalIcalUrl(room.airbnb_ical_url);
  const response = await fetch(safeUrl.toString(), {
    headers: { Accept: 'text/calendar' },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch iCal feed (${response.status})`);
  }
  const icsText = await response.text();
  const events = parseICS(icsText);

  let imported = 0;
  let skipped = 0;
  const now = new Date().toISOString();

  const insertBooking = db.prepare(`
    INSERT INTO bookings (
      booking_ref, room_id, source, airbnb_confirmation_code, guest_name_preview,
      check_in_date, check_out_date, nights, total_amount, payment_method,
      payment_status, status, notes, created_at, updated_at
    ) VALUES (?, ?, 'airbnb', ?, ?, ?, ?, ?, ?, 'airbnb_prepaid', 'paid', 'confirmed', ?, ?, ?)
  `);

  const runSync = db.transaction(() => {
    for (const ev of events) {
      // Skip "Not available" blocked dates if desired, or import them as Airbnb blocks
      const isBlockedOnly = /not available/i.test(ev.summary);
      const ref = ev.confirmationCode
        ? `AB-${ev.confirmationCode}`
        : `ICAL-${room.room_number}-${ev.startDate.replace(/-/g, '')}`;

      const existing = db
        .prepare('SELECT id FROM bookings WHERE booking_ref = ?')
        .get(ref);
      if (existing) {
        skipped++;
        continue;
      }

      if (hasDateOverlap(room.id, ev.startDate, ev.endDate)) {
        skipped++;
        continue;
      }

      const nights = Math.max(
        1,
        Math.round(
          (new Date(ev.endDate).getTime() - new Date(ev.startDate).getTime()) /
            86400000
        )
      );

      insertBooking.run(
        ref,
        room.id,
        ev.confirmationCode,
        isBlockedOnly ? 'Airbnb Calendar Block' : ev.summary.slice(0, 60),
        ev.startDate,
        ev.endDate,
        nights,
        nights * room.rate_per_night,
        'Imported from Airbnb iCal feed',
        now,
        now
      );
      imported++;
    }

    db.prepare('UPDATE rooms SET last_ical_sync = ? WHERE id = ?').run(
      now,
      room.id
    );
  });

  runSync();
  return { imported, skipped };
}
