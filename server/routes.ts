import crypto from 'crypto';
import express from 'express';
import QRCode from 'qrcode';
import {
  type AuthenticatedRequest,
  hashSecret,
  isAdminConfigured,
  isHousekeepingConfigured,
  requireRole,
  saveInitialCredentials,
  signToken,
  validateAdminPassword,
  validateHousekeepingPin,
  verifyToken,
} from './auth.ts';
import { db, getManilaDate, getSetting, hasDateOverlap, setSetting } from './db.ts';
import { generateRoomICS, syncRoomIcalFeed, validateExternalIcalUrl } from './ical.ts';
import { dispatchConciergeAlert } from './notifications.ts';
import {
  resolveSafePhotoPath,
  runIdRetentionCleanup,
  saveBase64Photo,
} from './retention.ts';

export const apiRouter = express.Router();

apiRouter.use(express.json({ limit: '12mb' }));

// ==========================================
// 1. PUBLIC KIOSK ROUTES (NEVER EXPOSE LOCKBOX CODE UNCONDITIONALLY)
// ==========================================

apiRouter.get('/kiosk/config', (_req, res) => {
  res.json({
    hotelName: getSetting('hotel_name', 'Luna Hotel'),
    conciergePhone: getSetting('concierge_phone', '+63 917 555 0199'),
    checkInTime: getSetting('check_in_time', '15:00'),
    checkOutTime: getSetting('check_out_time', '11:00'),
    cleaningWindow: getSetting('cleaning_window', '11:00 AM – 5:00 PM'),
    idRetentionDays: parseInt(getSetting('id_retention_days', '7'), 10) || 7,
    today: getManilaDate(0),
    tomorrow: getManilaDate(1),
    paymongoEnabled: Boolean(process.env.PAYMONGO_SECRET_KEY?.trim()),
  });
});

apiRouter.get('/kiosk/rooms', (req, res) => {
  const checkIn =
    typeof req.query.checkIn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.checkIn)
      ? req.query.checkIn
      : getManilaDate(0);
  const nightsRaw = parseInt(String(req.query.nights || '1'), 10);
  const nights = Number.isFinite(nightsRaw) && nightsRaw >= 1 && nightsRaw <= 30 ? nightsRaw : 1;

  const baseDate = new Date(`${checkIn}T00:00:00Z`);
  baseDate.setUTCDate(baseDate.getUTCDate() + nights);
  const checkOut = baseDate.toISOString().slice(0, 10);

  const rooms = db
    .prepare(
      `SELECT id, room_number, name, room_type, rate_per_night, capacity, image_url,
              lockbox_location, cleaning_status
       FROM rooms
       ORDER BY room_number ASC`
    )
    .all() as Array<{
    id: number;
    room_number: string;
    name: string;
    room_type: string;
    rate_per_night: number;
    capacity: number;
    image_url: string;
    lockbox_location: string;
    cleaning_status: 'dirty' | 'cleaning' | 'ready';
  }>;

  const enriched = rooms.map((room) => ({
    ...room,
    available: !hasDateOverlap(room.id, checkIn, checkOut),
    checkInDate: checkIn,
    checkOutDate: checkOut,
    nights,
    totalAmount: room.rate_per_night * nights,
  }));

  res.json({ rooms: enriched, checkInDate: checkIn, checkOutDate: checkOut, nights });
});

apiRouter.post('/kiosk/airbnb/lookup', (req, res) => {
  const rawCode = String(req.body?.confirmationCode || '')
    .trim()
    .toUpperCase();
  if (!rawCode || rawCode.length < 4) {
    res.status(400).json({ error: 'Please enter a valid Airbnb confirmation code.' });
    return;
  }

  const booking = db
    .prepare(
      `SELECT b.id, b.booking_ref, b.airbnb_confirmation_code, b.guest_name_preview,
              b.check_in_date, b.check_out_date, b.nights, b.total_amount,
              b.status, b.payment_status,
              r.id as room_id, r.room_number, r.name as room_name, r.room_type,
              r.image_url, r.cleaning_status, r.lockbox_location
       FROM bookings b
       JOIN rooms r ON r.id = b.room_id
       WHERE b.source = 'airbnb'
         AND (UPPER(b.airbnb_confirmation_code) = ? OR UPPER(b.booking_ref) = ?)
         AND b.status IN ('confirmed', 'checked_in')
       LIMIT 1`
    )
    .get(rawCode, rawCode) as Record<string, unknown> | undefined;

  if (!booking) {
    res.status(404).json({
      error: 'No active Airbnb booking found for that confirmation code.',
    });
    return;
  }

  res.json({ booking });
});

apiRouter.post('/kiosk/checkin/airbnb', (req, res) => {
  try {
    const {
      confirmationCode,
      fullName,
      address,
      contactNumber,
      consentAccepted,
      idPhotoDataUrl,
      selfiePhotoDataUrl,
    } = req.body || {};

    const cleanCode = String(confirmationCode || '').trim().toUpperCase();
    const cleanName = String(fullName || '').trim();
    const cleanAddress = String(address || '').trim();
    const cleanContact = String(contactNumber || '').trim();

    if (!cleanCode || !cleanName || !cleanAddress || !cleanContact || !consentAccepted) {
      res.status(400).json({
        error: 'All guest registration fields and privacy consent are required.',
      });
      return;
    }

    if (!idPhotoDataUrl || !selfiePhotoDataUrl) {
      res.status(400).json({
        error: 'Both government ID photo and selfie photo are required.',
      });
      return;
    }

    const booking = db
      .prepare(
        `SELECT b.*, r.room_number, r.name as room_name, r.cleaning_status, r.lockbox_code, r.lockbox_location
         FROM bookings b
         JOIN rooms r ON r.id = b.room_id
         WHERE b.source = 'airbnb'
           AND (UPPER(b.airbnb_confirmation_code) = ? OR UPPER(b.booking_ref) = ?)
           AND b.status IN ('confirmed', 'checked_in')
         LIMIT 1`
      )
      .get(cleanCode, cleanCode) as
      | {
          id: number;
          booking_ref: string;
          room_id: number;
          room_number: string;
          room_name: string;
          check_in_date: string;
          check_out_date: string;
          cleaning_status: string;
          lockbox_code: string;
          lockbox_location: string;
        }
      | undefined;

    if (!booking) {
      res.status(404).json({ error: 'Confirmed Airbnb booking not found.' });
      return;
    }

    const idFile = saveBase64Photo(idPhotoDataUrl, 'id');
    const selfieFile = saveBase64Photo(selfiePhotoDataUrl, 'selfie');
    if (!idFile || !selfieFile) {
      res.status(400).json({ error: 'Invalid photo format. Please retake photos.' });
      return;
    }

    const now = new Date().toISOString();
    const roomReady = booking.cleaning_status === 'ready';

    const tx = db.transaction(() => {
      const guestResult = db
        .prepare(
          `INSERT INTO guests (full_name, address, contact_number, consent_accepted, consent_accepted_at, id_photo_path, selfie_photo_path, created_at)
           VALUES (?, ?, ?, 1, ?, ?, ?, ?)`
        )
        .run(cleanName, cleanAddress, cleanContact, now, idFile, selfieFile, now);

      db.prepare(
        `UPDATE bookings
         SET guest_id = ?, guest_name_preview = ?, status = 'checked_in',
             payment_status = 'paid', code_revealed_at = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        guestResult.lastInsertRowid,
        cleanName,
        roomReady ? now : null,
        now,
        booking.id
      );

      if (roomReady) {
        db.prepare(
          `INSERT INTO lockbox_audit_logs (room_id, booking_ref, actor_type, actor_label, action, viewed_at)
           VALUES (?, ?, 'guest_kiosk', ?, 'Lockbox code revealed after Airbnb confirmation & ID registration', ?)`
        ).run(booking.room_id, booking.booking_ref, cleanName, now);
      }
    });

    tx();

    res.json({
      bookingRef: booking.booking_ref,
      roomNumber: booking.room_number,
      roomName: booking.room_name,
      checkInDate: booking.check_in_date,
      checkOutDate: booking.check_out_date,
      cleaningStatus: booking.cleaning_status,
      paymentStatus: 'paid',
      codeRevealed: roomReady,
      lockboxCode: roomReady ? booking.lockbox_code : null,
      lockboxLocation: roomReady ? booking.lockbox_location : null,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Check-in failed',
    });
  }
});

apiRouter.post('/kiosk/checkin/walkin', async (req, res) => {
  try {
    const {
      roomId,
      nights: rawNights,
      fullName,
      address,
      contactNumber,
      consentAccepted,
      idPhotoDataUrl,
      selfiePhotoDataUrl,
      paymentMethod,
    } = req.body || {};

    const cleanRoomId = Number(roomId);
    const nights = Math.max(1, Math.min(30, parseInt(String(rawNights || '1'), 10) || 1));
    const cleanName = String(fullName || '').trim();
    const cleanAddress = String(address || '').trim();
    const cleanContact = String(contactNumber || '').trim();
    const method = String(paymentMethod || '').trim();

    if (
      !Number.isInteger(cleanRoomId) ||
      !cleanName ||
      !cleanAddress ||
      !cleanContact ||
      !consentAccepted
    ) {
      res.status(400).json({
        error: 'Room selection, guest details, and privacy consent are required.',
      });
      return;
    }

    if (!['qrph', 'gcash', 'card', 'cash'].includes(method)) {
      res.status(400).json({ error: 'Invalid payment method selected.' });
      return;
    }

    if (!idPhotoDataUrl || !selfiePhotoDataUrl) {
      res.status(400).json({
        error: 'Both government ID photo and selfie photo are required.',
      });
      return;
    }

    const room = db
      .prepare('SELECT * FROM rooms WHERE id = ?')
      .get(cleanRoomId) as
      | {
          id: number;
          room_number: string;
          name: string;
          rate_per_night: number;
          cleaning_status: string;
          lockbox_location: string;
        }
      | undefined;

    if (!room) {
      res.status(404).json({ error: 'Selected room not found.' });
      return;
    }

    const checkInDate = getManilaDate(0);
    const checkOutObj = new Date(`${checkInDate}T00:00:00Z`);
    checkOutObj.setUTCDate(checkOutObj.getUTCDate() + nights);
    const checkOutDate = checkOutObj.toISOString().slice(0, 10);

    const idFile = saveBase64Photo(idPhotoDataUrl, 'id');
    const selfieFile = saveBase64Photo(selfiePhotoDataUrl, 'selfie');
    if (!idFile || !selfieFile) {
      res.status(400).json({ error: 'Invalid photo format. Please retake photos.' });
      return;
    }

    const totalAmount = room.rate_per_night * nights;
    const bookingRef = `WLK-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const now = new Date().toISOString();

    let bookingId = 0;
    try {
      const tx = db.transaction(() => {
        if (hasDateOverlap(room.id, checkInDate, checkOutDate)) {
          throw new Error('ROOM_UNAVAILABLE');
        }

        const guestResult = db
          .prepare(
            `INSERT INTO guests (full_name, address, contact_number, consent_accepted, consent_accepted_at, id_photo_path, selfie_photo_path, created_at)
             VALUES (?, ?, ?, 1, ?, ?, ?, ?)`
          )
          .run(cleanName, cleanAddress, cleanContact, now, idFile, selfieFile, now);

        const bookingResult = db
          .prepare(
            `INSERT INTO bookings (
              booking_ref, room_id, guest_id, source, guest_name_preview,
              check_in_date, check_out_date, nights, total_amount,
              payment_method, payment_status, status, notes, created_at, updated_at
            ) VALUES (?, ?, ?, 'walk_in', ?, ?, ?, ?, ?, ?, 'pending', 'confirmed', ?, ?, ?)`
          )
          .run(
            bookingRef,
            room.id,
            guestResult.lastInsertRowid,
            cleanName,
            checkInDate,
            checkOutDate,
            nights,
            totalAmount,
            method,
            method === 'cash'
              ? 'Walk-in Cash · Awaiting concierge collection'
              : `Walk-in ${method.toUpperCase()} · Awaiting payment`,
            now,
            now
          );

        bookingId = Number(bookingResult.lastInsertRowid);
      });
      tx();
    } catch (err) {
      if (err instanceof Error && err.message === 'ROOM_UNAVAILABLE') {
        res.status(409).json({
          error: 'This room was just booked for those dates. Please pick another room.',
        });
        return;
      }
      throw err;
    }

    if (method === 'cash') {
      const alertMsg = `Cash walk-in at Kiosk: ${cleanName} (${cleanContact}) for Room ${room.room_number} (${nights} night/s, PHP ${totalAmount.toLocaleString()}). Ref: ${bookingRef}`;
      const alertResult = await dispatchConciergeAlert(bookingId, alertMsg);

      res.json({
        bookingRef,
        roomNumber: room.room_number,
        roomName: room.name,
        checkInDate,
        checkOutDate,
        nights,
        totalAmount,
        paymentMethod: method,
        paymentStatus: 'pending',
        cleaningStatus: room.cleaning_status,
        conciergePhone: getSetting('concierge_phone', '+63 917 555 0199'),
        alertChannels: alertResult.channels,
      });
      return;
    }

    // Digital Payment (QR Ph / GCash / Card)
    const qrPayload = `LUNA-HOTEL|REF:${bookingRef}|ROOM:${room.room_number}|AMT:PHP${totalAmount}|METHOD:${method.toUpperCase()}`;
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 280,
      margin: 2,
      color: { dark: '#14362B', light: '#FFFFFF' },
    });

    res.json({
      bookingRef,
      roomNumber: room.room_number,
      roomName: room.name,
      checkInDate,
      checkOutDate,
      nights,
      totalAmount,
      paymentMethod: method,
      paymentStatus: 'pending',
      cleaningStatus: room.cleaning_status,
      qrDataUrl,
      paymongoLive: Boolean(process.env.PAYMONGO_SECRET_KEY?.trim()),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Walk-in check-in failed',
    });
  }
});

apiRouter.post('/kiosk/payment/confirm', (req, res) => {
  const bookingRef = String(req.body?.bookingRef || '').trim().toUpperCase();
  const paymentRef = String(req.body?.paymentReference || `GW-${Date.now().toString().slice(-6)}`).trim();

  const booking = db
    .prepare(
      `SELECT b.*, r.room_number, r.name as room_name, r.cleaning_status, r.lockbox_code, r.lockbox_location
       FROM bookings b
       JOIN rooms r ON r.id = b.room_id
       WHERE UPPER(b.booking_ref) = ?
       LIMIT 1`
    )
    .get(bookingRef) as
    | {
        id: number;
        booking_ref: string;
        room_id: number;
        room_number: string;
        room_name: string;
        guest_name_preview: string;
        payment_method: string;
        payment_status: string;
        cleaning_status: string;
        lockbox_code: string;
        lockbox_location: string;
        check_in_date: string;
        check_out_date: string;
      }
    | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Booking reference not found.' });
    return;
  }

  if (booking.payment_method === 'cash') {
    res.status(403).json({
      error: 'Cash payments must be confirmed by the on-call concierge/admin.',
    });
    return;
  }

  const now = new Date().toISOString();
  const roomReady = booking.cleaning_status === 'ready';

  db.transaction(() => {
    db.prepare(
      `UPDATE bookings
       SET payment_status = 'paid', payment_reference = ?, status = 'checked_in',
           code_revealed_at = CASE WHEN ? = 1 THEN ? ELSE code_revealed_at END,
           updated_at = ?
       WHERE id = ?`
    ).run(paymentRef, roomReady ? 1 : 0, now, now, booking.id);

    if (roomReady) {
      db.prepare(
        `INSERT INTO lockbox_audit_logs (room_id, booking_ref, actor_type, actor_label, action, viewed_at)
         VALUES (?, ?, 'guest_kiosk', ?, ?, ?)`
      ).run(
        booking.room_id,
        booking.booking_ref,
        booking.guest_name_preview,
        `Lockbox code revealed on kiosk after ${booking.payment_method.toUpperCase()} payment confirmation`,
        now
      );
    }
  })();

  res.json({
    bookingRef: booking.booking_ref,
    roomNumber: booking.room_number,
    roomName: booking.room_name,
    checkInDate: booking.check_in_date,
    checkOutDate: booking.check_out_date,
    paymentStatus: 'paid',
    cleaningStatus: booking.cleaning_status,
    codeRevealed: roomReady,
    lockboxCode: roomReady ? booking.lockbox_code : null,
    lockboxLocation: roomReady ? booking.lockbox_location : null,
  });
});

apiRouter.get('/kiosk/booking/:ref/status', (req, res) => {
  const ref = String(req.params.ref || '').trim().toUpperCase();
  const booking = db
    .prepare(
      `SELECT b.*, r.room_number, r.name as room_name, r.cleaning_status, r.lockbox_code, r.lockbox_location
       FROM bookings b
       JOIN rooms r ON r.id = b.room_id
       WHERE (UPPER(b.booking_ref) = ? OR UPPER(b.airbnb_confirmation_code) = ?)
         AND b.status IN ('confirmed', 'checked_in')
       ORDER BY b.updated_at DESC
       LIMIT 1`
    )
    .get(ref, ref) as
    | {
        id: number;
        booking_ref: string;
        room_id: number;
        room_number: string;
        room_name: string;
        guest_name_preview: string;
        payment_status: string;
        payment_method: string;
        cleaning_status: string;
        lockbox_code: string;
        lockbox_location: string;
        code_revealed_at: string | null;
        check_in_date: string;
        check_out_date: string;
      }
    | undefined;

  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  const canReveal =
    booking.payment_status === 'paid' && booking.cleaning_status === 'ready';

  if (canReveal && !booking.code_revealed_at) {
    const now = new Date().toISOString();
    db.transaction(() => {
      db.prepare(
        `UPDATE bookings SET status = 'checked_in', code_revealed_at = ?, updated_at = ? WHERE id = ?`
      ).run(now, now, booking.id);
      db.prepare(
        `INSERT INTO lockbox_audit_logs (room_id, booking_ref, actor_type, actor_label, action, viewed_at)
         VALUES (?, ?, 'guest_kiosk', ?, 'Lockbox code unlocked on kiosk once room ready & payment confirmed', ?)`
      ).run(booking.room_id, booking.booking_ref, booking.guest_name_preview, now);
    })();
  }

  res.json({
    bookingRef: booking.booking_ref,
    roomNumber: booking.room_number,
    roomName: booking.room_name,
    checkInDate: booking.check_in_date,
    checkOutDate: booking.check_out_date,
    paymentStatus: booking.payment_status,
    paymentMethod: booking.payment_method,
    cleaningStatus: booking.cleaning_status,
    codeRevealed: canReveal,
    lockboxCode: canReveal ? booking.lockbox_code : null,
    lockboxLocation: canReveal ? booking.lockbox_location : null,
  });
});

apiRouter.post('/kiosk/checkout', (req, res) => {
  const identifier = String(req.body?.identifier || '').trim().toUpperCase();
  if (!identifier) {
    res.status(400).json({ error: 'Please enter your Room Number or Booking Reference.' });
    return;
  }

  const booking = db
    .prepare(
      `SELECT b.id, b.booking_ref, b.room_id, b.guest_name_preview, r.room_number, r.name as room_name, r.lockbox_location
       FROM bookings b
       JOIN rooms r ON r.id = b.room_id
       WHERE (UPPER(b.booking_ref) = ? OR UPPER(b.airbnb_confirmation_code) = ? OR UPPER(r.room_number) = ?)
         AND b.status = 'checked_in'
       ORDER BY b.updated_at DESC
       LIMIT 1`
    )
    .get(identifier, identifier, identifier) as
    | {
        id: number;
        booking_ref: string;
        room_id: number;
        guest_name_preview: string;
        room_number: string;
        room_name: string;
        lockbox_location: string;
      }
    | undefined;

  if (!booking) {
    res.status(404).json({
      error: 'No active checked-in stay matched that Room Number or Booking Code.',
    });
    return;
  }

  const now = new Date().toISOString();
  db.transaction(() => {
    db.prepare(
      `UPDATE bookings SET status = 'checked_out', updated_at = ? WHERE id = ?`
    ).run(now, booking.id);
    db.prepare(
      `UPDATE rooms SET cleaning_status = 'dirty', updated_at = ? WHERE id = ?`
    ).run(now, booking.room_id);
  })();

  res.json({
    bookingRef: booking.booking_ref,
    guestName: booking.guest_name_preview,
    roomNumber: booking.room_number,
    roomName: booking.room_name,
    lockboxLocation: booking.lockbox_location,
    checkedOutAt: now,
  });
});

// ==========================================
// 2. PUBLIC ICAL EXPORT & PAYMENT WEBHOOK
// ==========================================

apiRouter.get('/ical/:roomNumber.ics', (req, res) => {
  const roomNumber = String(req.params.roomNumber || '').trim();
  const room = db
    .prepare('SELECT id, room_number FROM rooms WHERE room_number = ?')
    .get(roomNumber) as { id: number; room_number: string } | undefined;

  if (!room) {
    res.status(404).send('Room not found');
    return;
  }

  const ics = generateRoomICS(room.id, room.room_number);
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="luna-room-${room.room_number}.ics"`
  );
  res.send(ics);
});

apiRouter.post('/payments/webhook', (req, res) => {
  const webhookSecret = process.env.PAYMONGO_WEBHOOK_SECRET?.trim();
  if (webhookSecret) {
    const sigHeader = String(req.headers['paymongo-signature'] || '');
    const rawBody = JSON.stringify(req.body || {});
    const parts = Object.fromEntries(
      sigHeader.split(',').map((p) => {
        const [k, v] = p.split('=');
        return [k?.trim(), v?.trim()];
      })
    );
    if (!parts.t || !parts.te) {
      res.status(401).json({ error: 'Missing webhook signature' });
      return;
    }
    const expected = crypto
      .createHmac('sha256', webhookSecret)
      .update(`${parts.t}.${rawBody}`)
      .digest('hex');
    if (expected !== parts.te) {
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }
  }

  const bookingRef = String(
    req.body?.bookingRef || req.body?.data?.attributes?.data?.attributes?.remarks || ''
  )
    .trim()
    .toUpperCase();

  if (bookingRef) {
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE bookings SET payment_status = 'paid', updated_at = ? WHERE UPPER(booking_ref) = ?`
    ).run(now, bookingRef);
  }

  res.json({ received: true });
});

// ==========================================
// 3. AUTHENTICATION & FIRST-RUN SETUP
// ==========================================

apiRouter.get('/auth/status', (req, res) => {
  let currentRole: string | null = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const payload = verifyToken(authHeader.slice('Bearer '.length).trim());
    if (payload) currentRole = payload.role;
  }

  res.json({
    adminConfigured: isAdminConfigured(),
    housekeepingConfigured: isHousekeepingConfigured(),
    envAdminOverride: Boolean(process.env.ADMIN_PASSWORD?.trim()),
    currentRole,
  });
});

apiRouter.post('/auth/setup', (req, res) => {
  if (isAdminConfigured()) {
    res.status(409).json({
      error: 'Admin credentials are already configured. Please sign in.',
    });
    return;
  }

  const adminPassword = String(req.body?.adminPassword || '');
  const housekeepingPin = String(req.body?.housekeepingPin || '');

  if (adminPassword.length < 6) {
    res.status(400).json({
      error: 'Admin password must be at least 6 characters.',
    });
    return;
  }

  if (housekeepingPin && housekeepingPin.length < 4) {
    res.status(400).json({
      error: 'Housekeeping PIN must be at least 4 characters.',
    });
    return;
  }

  saveInitialCredentials(adminPassword, housekeepingPin || '1234');
  const token = signToken('admin');
  res.json({ token, role: 'admin' });
});

apiRouter.post('/auth/login', (req, res) => {
  const role = req.body?.role === 'housekeeping' ? 'housekeeping' : 'admin';
  const secret = String(req.body?.secret || '');

  if (role === 'admin') {
    if (!validateAdminPassword(secret)) {
      res.status(401).json({ error: 'Incorrect admin password.' });
      return;
    }
    res.json({ token: signToken('admin'), role: 'admin' });
    return;
  }

  if (!validateHousekeepingPin(secret) && !validateAdminPassword(secret)) {
    res.status(401).json({ error: 'Incorrect housekeeping PIN.' });
    return;
  }
  res.json({ token: signToken('housekeeping'), role: 'housekeeping' });
});

// ==========================================
// 4. HOUSEKEEPING VIEW ROUTES
// ==========================================

apiRouter.get(
  '/housekeeping/rooms',
  requireRole(['housekeeping', 'admin']),
  (_req, res) => {
    const today = getManilaDate(0);

    const rooms = db
      .prepare(
        `SELECT id, room_number, name, room_type, cleaning_status, lockbox_code, lockbox_location, updated_at
         FROM rooms
         ORDER BY room_number ASC`
      )
      .all() as Array<{
      id: number;
      room_number: string;
      name: string;
      room_type: string;
      cleaning_status: 'dirty' | 'cleaning' | 'ready';
      lockbox_code: string;
      lockbox_location: string;
      updated_at: string;
    }>;

    const nextBookingsStmt = db.prepare(
      `SELECT id, booking_ref, source, guest_name_preview, check_in_date, check_out_date, status, payment_status
       FROM bookings
       WHERE room_id = ?
         AND status IN ('confirmed', 'checked_in')
         AND check_out_date >= ?
       ORDER BY check_in_date ASC
       LIMIT 1`
    );

    const issues = db
      .prepare(
        `SELECT i.*, r.room_number
         FROM housekeeping_issues i
         JOIN rooms r ON r.id = i.room_id
         WHERE i.status = 'open'
         ORDER BY i.created_at DESC`
      )
      .all();

    const enriched = rooms
      .map((room) => {
        const nextBooking = nextBookingsStmt.get(room.id, today) as
          | {
              id: number;
              booking_ref: string;
              source: string;
              guest_name_preview: string;
              check_in_date: string;
              check_out_date: string;
              status: string;
              payment_status: string;
            }
          | undefined;

        const urgencyRank =
          room.cleaning_status === 'dirty'
            ? 0
            : room.cleaning_status === 'cleaning'
              ? 1
              : 2;

        return {
          ...room,
          nextBooking: nextBooking || null,
          arrivingToday: nextBooking?.check_in_date === today,
          urgencyRank,
        };
      })
      .sort((a, b) => {
        if (a.urgencyRank !== b.urgencyRank) return a.urgencyRank - b.urgencyRank;
        const aDate = a.nextBooking?.check_in_date || '9999-99-99';
        const bDate = b.nextBooking?.check_in_date || '9999-99-99';
        return aDate.localeCompare(bDate);
      });

    res.json({
      rooms: enriched,
      issues,
      cleaningWindow: getSetting('cleaning_window', '11:00 AM – 5:00 PM'),
    });
  }
);

apiRouter.post(
  '/housekeeping/rooms/:id/start',
  requireRole(['housekeeping', 'admin']),
  (req, res) => {
    const roomId = Number(req.params.id);
    const now = new Date().toISOString();
    const info = db
      .prepare(`UPDATE rooms SET cleaning_status = 'cleaning', updated_at = ? WHERE id = ?`)
      .run(now, roomId);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    res.json({ ok: true, cleaningStatus: 'cleaning' });
  }
);

apiRouter.post(
  '/housekeeping/rooms/:id/ready',
  requireRole(['housekeeping', 'admin']),
  (req: AuthenticatedRequest, res) => {
    const roomId = Number(req.params.id);
    const lockboxCode = String(req.body?.lockboxCode || '').trim();
    if (!/^\d{4,6}$/.test(lockboxCode)) {
      res.status(400).json({
        error: 'Please enter the new 4 to 6 digit lockbox code.',
      });
      return;
    }

    const now = new Date().toISOString();
    const room = db
      .prepare('SELECT id, room_number FROM rooms WHERE id = ?')
      .get(roomId) as { id: number; room_number: string } | undefined;

    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }

    db.transaction(() => {
      db.prepare(
        `UPDATE rooms SET cleaning_status = 'ready', lockbox_code = ?, updated_at = ? WHERE id = ?`
      ).run(lockboxCode, now, roomId);

      db.prepare(
        `INSERT INTO lockbox_audit_logs (room_id, booking_ref, actor_type, actor_label, action, viewed_at)
         VALUES (?, NULL, ?, ?, ?, ?)`
      ).run(
        roomId,
        req.staff?.role === 'admin' ? 'admin' : 'housekeeping',
        req.staff?.role === 'admin' ? 'Admin Staff' : 'Housekeeping Staff',
        `Updated Room ${room.room_number} lockbox code & marked Ready`,
        now
      );
    })();

    res.json({ ok: true, cleaningStatus: 'ready', lockboxCode });
  }
);

apiRouter.post(
  '/housekeeping/issues',
  requireRole(['housekeeping', 'admin']),
  (req, res) => {
    const roomId = Number(req.body?.roomId);
    const issueType = String(req.body?.issueType || 'damage');
    const description = String(req.body?.description || '').trim();
    const reportedBy = String(req.body?.reportedBy || 'Housekeeping Staff').trim();

    if (!Number.isInteger(roomId) || !description) {
      res.status(400).json({ error: 'Room and issue description are required.' });
      return;
    }
    if (!['damage', 'missing_item', 'maintenance'].includes(issueType)) {
      res.status(400).json({ error: 'Invalid issue type.' });
      return;
    }

    const now = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO housekeeping_issues (room_id, issue_type, description, reported_by, status, created_at)
         VALUES (?, ?, ?, ?, 'open', ?)`
      )
      .run(roomId, issueType, description, reportedBy, now);

    res.json({ id: info.lastInsertRowid, ok: true });
  }
);

// ==========================================
// 5. ADMIN DASHBOARD ROUTES
// ==========================================

apiRouter.get('/admin/overview', requireRole(['admin']), (_req, res) => {
  const today = getManilaDate(0);

  const rooms = db
    .prepare('SELECT * FROM rooms ORDER BY room_number ASC')
    .all() as Array<Record<string, unknown>>;

  const bookings = db
    .prepare(
      `SELECT b.*, r.room_number, r.name as room_name
       FROM bookings b
       JOIN rooms r ON r.id = b.room_id
       ORDER BY b.check_in_date DESC, b.id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const cashAlerts = db
    .prepare(
      `SELECT a.*, b.booking_ref, b.guest_name_preview, b.total_amount, b.nights,
              r.room_number, r.cleaning_status
       FROM concierge_alerts a
       JOIN bookings b ON b.id = a.booking_id
       JOIN rooms r ON r.id = b.room_id
       WHERE a.status = 'open'
       ORDER BY a.created_at DESC`
    )
    .all();

  const issues = db
    .prepare(
      `SELECT i.*, r.room_number, r.name as room_name
       FROM housekeeping_issues i
       JOIN rooms r ON r.id = i.room_id
       ORDER BY CASE WHEN i.status = 'open' THEN 0 ELSE 1 END, i.created_at DESC`
    )
    .all();

  const auditLogs = db
    .prepare(
      `SELECT l.*, r.room_number
       FROM lockbox_audit_logs l
       JOIN rooms r ON r.id = l.room_id
       ORDER BY l.viewed_at DESC
       LIMIT 60`
    )
    .all();

  // Compute reports
  const totalRooms = rooms.length || 1;
  const occupiedToday = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT room_id) as count
         FROM bookings
         WHERE status IN ('confirmed', 'checked_in')
           AND check_in_date <= ?
           AND check_out_date > ?`
      )
      .get(today, today) as { count: number }
  ).count;

  const checkInsToday = (
    db
      .prepare(
        `SELECT COUNT(*) as count
         FROM bookings
         WHERE check_in_date = ? AND status != 'cancelled'`
      )
      .get(today) as { count: number }
  ).count;

  const paymentSummary = db
    .prepare(
      `SELECT payment_method, payment_status, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total
       FROM bookings
       WHERE status != 'cancelled'
       GROUP BY payment_method, payment_status`
    )
    .all();

  const settings = {
    hotelName: getSetting('hotel_name', 'Luna Hotel'),
    conciergePhone: getSetting('concierge_phone', '+63 917 555 0199'),
    checkInTime: getSetting('check_in_time', '15:00'),
    checkOutTime: getSetting('check_out_time', '11:00'),
    cleaningWindow: getSetting('cleaning_window', '11:00 AM – 5:00 PM'),
    idRetentionDays: parseInt(getSetting('id_retention_days', '7'), 10) || 7,
  };

  res.json({
    today,
    rooms,
    bookings,
    cashAlerts,
    issues,
    auditLogs,
    settings,
    reports: {
      totalRooms,
      occupiedToday,
      occupancyRate: Math.round((occupiedToday / totalRooms) * 100),
      checkInsToday,
      paymentSummary,
    },
  });
});

apiRouter.post(
  '/admin/rooms/:id/log-view',
  requireRole(['admin']),
  (req, res) => {
    const roomId = Number(req.params.id);
    const room = db
      .prepare('SELECT id, room_number FROM rooms WHERE id = ?')
      .get(roomId) as { id: number; room_number: string } | undefined;
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO lockbox_audit_logs (room_id, booking_ref, actor_type, actor_label, action, viewed_at)
       VALUES (?, NULL, 'admin', 'Admin Staff', ?, ?)`
    ).run(roomId, `Revealed Room ${room.room_number} lockbox code in Admin Dashboard`, now);
    res.json({ ok: true });
  }
);

apiRouter.patch('/admin/rooms/:id', requireRole(['admin']), (req, res) => {
  try {
    const roomId = Number(req.params.id);
    const existing = db
      .prepare('SELECT * FROM rooms WHERE id = ?')
      .get(roomId) as
      | {
          id: number;
          room_number: string;
          lockbox_code: string;
          lockbox_location: string;
          rate_per_night: number;
          cleaning_status: string;
          airbnb_ical_url: string;
        }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }

    const nextCode =
      req.body?.lockbox_code !== undefined
        ? String(req.body.lockbox_code).trim()
        : existing.lockbox_code;

    if (!/^\d{4,6}$/.test(nextCode)) {
      res.status(400).json({ error: 'Lockbox code must be 4 to 6 digits.' });
      return;
    }

    const nextIcal =
      req.body?.airbnb_ical_url !== undefined
        ? String(req.body.airbnb_ical_url).trim()
        : existing.airbnb_ical_url;

    if (nextIcal) {
      validateExternalIcalUrl(nextIcal);
    }

    const nextRate =
      req.body?.rate_per_night !== undefined
        ? Math.max(100, Number(req.body.rate_per_night))
        : existing.rate_per_night;

    const nextStatus =
      req.body?.cleaning_status !== undefined &&
      ['dirty', 'cleaning', 'ready'].includes(req.body.cleaning_status)
        ? req.body.cleaning_status
        : existing.cleaning_status;

    const nextLocation =
      req.body?.lockbox_location !== undefined
        ? String(req.body.lockbox_location).trim()
        : existing.lockbox_location;

    const now = new Date().toISOString();

    db.transaction(() => {
      db.prepare(
        `UPDATE rooms
         SET lockbox_code = ?, lockbox_location = ?, rate_per_night = ?,
             cleaning_status = ?, airbnb_ical_url = ?, updated_at = ?
         WHERE id = ?`
      ).run(nextCode, nextLocation, nextRate, nextStatus, nextIcal, now, roomId);

      if (nextCode !== existing.lockbox_code) {
        db.prepare(
          `INSERT INTO lockbox_audit_logs (room_id, booking_ref, actor_type, actor_label, action, viewed_at)
           VALUES (?, NULL, 'admin', 'Admin Staff', ?, ?)`
        ).run(roomId, `Changed Room ${existing.room_number} lockbox code`, now);
      }
    })();

    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to update room',
    });
  }
});

apiRouter.post('/admin/ical/sync', requireRole(['admin']), async (req, res) => {
  try {
    const roomId = req.body?.roomId ? Number(req.body.roomId) : null;
    if (roomId) {
      const result = await syncRoomIcalFeed(roomId);
      res.json({ ok: true, results: [{ roomId, ...result }] });
      return;
    }

    const rooms = db
      .prepare(`SELECT id FROM rooms WHERE airbnb_ical_url != ''`)
      .all() as Array<{ id: number }>;

    const results = [];
    for (const r of rooms) {
      const outcome = await syncRoomIcalFeed(r.id);
      results.push({ roomId: r.id, ...outcome });
    }
    res.json({ ok: true, results });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'iCal sync failed',
    });
  }
});

apiRouter.post('/admin/bookings', requireRole(['admin']), (req, res) => {
  const {
    roomId,
    source,
    airbnbConfirmationCode,
    guestName,
    checkInDate,
    checkOutDate,
    paymentMethod,
    paymentStatus,
    notes,
  } = req.body || {};

  const cleanRoomId = Number(roomId);
  const cleanName = String(guestName || '').trim();
  const cleanSource = source === 'airbnb' ? 'airbnb' : 'walk_in';

  if (!Number.isInteger(cleanRoomId) || !cleanName || !checkInDate || !checkOutDate) {
    res.status(400).json({ error: 'Room, guest name, and dates are required.' });
    return;
  }

  if (checkOutDate <= checkInDate) {
    res.status(400).json({ error: 'Check-out date must be after check-in date.' });
    return;
  }

  const room = db
    .prepare('SELECT id, rate_per_night FROM rooms WHERE id = ?')
    .get(cleanRoomId) as { id: number; rate_per_night: number } | undefined;

  if (!room) {
    res.status(404).json({ error: 'Room not found.' });
    return;
  }

  if (hasDateOverlap(cleanRoomId, checkInDate, checkOutDate)) {
    res.status(409).json({
      error: 'Double-booking blocked: selected dates overlap with an existing booking.',
    });
    return;
  }

  const nights = Math.max(
    1,
    Math.round(
      (new Date(`${checkOutDate}T00:00:00Z`).getTime() -
        new Date(`${checkInDate}T00:00:00Z`).getTime()) /
        86400000
    )
  );
  const totalAmount = nights * room.rate_per_night;
  const cleanAbCode = airbnbConfirmationCode
    ? String(airbnbConfirmationCode).trim().toUpperCase()
    : null;
  const bookingRef =
    cleanSource === 'airbnb' && cleanAbCode
      ? `AB-${cleanAbCode}`
      : `ADM-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const now = new Date().toISOString();

  const method =
    cleanSource === 'airbnb'
      ? 'airbnb_prepaid'
      : ['qrph', 'gcash', 'card', 'cash'].includes(paymentMethod)
        ? paymentMethod
        : 'cash';
  const payStatus =
    cleanSource === 'airbnb' || paymentStatus === 'paid' ? 'paid' : 'pending';

  const info = db
    .prepare(
      `INSERT INTO bookings (
        booking_ref, room_id, source, airbnb_confirmation_code, guest_name_preview,
        check_in_date, check_out_date, nights, total_amount, payment_method,
        payment_status, status, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?)`
    )
    .run(
      bookingRef,
      cleanRoomId,
      cleanSource,
      cleanAbCode,
      cleanName,
      checkInDate,
      checkOutDate,
      nights,
      totalAmount,
      method,
      payStatus,
      String(notes || '').trim(),
      now,
      now
    );

  res.json({ id: info.lastInsertRowid, bookingRef });
});

apiRouter.patch('/admin/bookings/:id', requireRole(['admin']), (req, res) => {
  const bookingId = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM bookings WHERE id = ?')
    .get(bookingId) as
    | {
        id: number;
        room_id: number;
        guest_name_preview: string;
        check_in_date: string;
        check_out_date: string;
        status: string;
        payment_status: string;
        notes: string;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  const nextRoomId =
    req.body?.room_id !== undefined ? Number(req.body.room_id) : existing.room_id;
  const nextCheckIn =
    req.body?.check_in_date !== undefined
      ? String(req.body.check_in_date)
      : existing.check_in_date;
  const nextCheckOut =
    req.body?.check_out_date !== undefined
      ? String(req.body.check_out_date)
      : existing.check_out_date;
  const nextStatus =
    req.body?.status !== undefined &&
    ['confirmed', 'checked_in', 'checked_out', 'cancelled'].includes(req.body.status)
      ? req.body.status
      : existing.status;
  const nextPayStatus =
    req.body?.payment_status !== undefined &&
    ['pending', 'paid', 'refunded'].includes(req.body.payment_status)
      ? req.body.payment_status
      : existing.payment_status;
  const nextGuestName =
    req.body?.guest_name_preview !== undefined
      ? String(req.body.guest_name_preview).trim()
      : existing.guest_name_preview;
  const nextNotes =
    req.body?.notes !== undefined ? String(req.body.notes) : existing.notes;

  if (nextCheckOut <= nextCheckIn) {
    res.status(400).json({ error: 'Check-out date must be after check-in date.' });
    return;
  }

  if (
    ['confirmed', 'checked_in'].includes(nextStatus) &&
    hasDateOverlap(nextRoomId, nextCheckIn, nextCheckOut, bookingId)
  ) {
    res.status(409).json({
      error: 'Double-booking blocked: dates overlap with another active reservation.',
    });
    return;
  }

  const room = db
    .prepare('SELECT rate_per_night FROM rooms WHERE id = ?')
    .get(nextRoomId) as { rate_per_night: number } | undefined;

  const nights = Math.max(
    1,
    Math.round(
      (new Date(`${nextCheckOut}T00:00:00Z`).getTime() -
        new Date(`${nextCheckIn}T00:00:00Z`).getTime()) /
        86400000
    )
  );
  const now = new Date().toISOString();

  db.transaction(() => {
    db.prepare(
      `UPDATE bookings
       SET room_id = ?, guest_name_preview = ?, check_in_date = ?, check_out_date = ?,
           nights = ?, total_amount = ?, status = ?, payment_status = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextRoomId,
      nextGuestName,
      nextCheckIn,
      nextCheckOut,
      nights,
      nights * (room?.rate_per_night || 0),
      nextStatus,
      nextPayStatus,
      nextNotes,
      now,
      bookingId
    );

    if (nextStatus === 'checked_out' && existing.status !== 'checked_out') {
      db.prepare(
        `UPDATE rooms SET cleaning_status = 'dirty', updated_at = ? WHERE id = ?`
      ).run(now, nextRoomId);
    }
  })();

  res.json({ ok: true });
});

apiRouter.post(
  '/admin/bookings/:id/mark-cash-paid',
  requireRole(['admin']),
  (req, res) => {
    const bookingId = Number(req.params.id);
    const booking = db
      .prepare(
        `SELECT b.*, r.room_number
         FROM bookings b
         JOIN rooms r ON r.id = b.room_id
         WHERE b.id = ?`
      )
      .get(bookingId) as
      | { id: number; booking_ref: string; room_id: number; room_number: string }
      | undefined;

    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.transaction(() => {
      db.prepare(
        `UPDATE bookings SET payment_status = 'paid', status = 'checked_in', updated_at = ? WHERE id = ?`
      ).run(now, bookingId);

      db.prepare(
        `UPDATE concierge_alerts SET status = 'resolved', resolved_at = ? WHERE booking_id = ? AND status = 'open'`
      ).run(now, bookingId);

      db.prepare(
        `INSERT INTO lockbox_audit_logs (room_id, booking_ref, actor_type, actor_label, action, viewed_at)
         VALUES (?, ?, 'admin', 'Admin / Concierge', ?, ?)`
      ).run(
        booking.room_id,
        booking.booking_ref,
        `Marked Cash received for Room ${booking.room_number} & released lockbox code`,
        now
      );
    })();

    res.json({ ok: true });
  }
);

apiRouter.patch(
  '/admin/issues/:id/resolve',
  requireRole(['admin']),
  (req, res) => {
    const issueId = Number(req.params.id);
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE housekeeping_issues SET status = 'resolved', resolved_at = ? WHERE id = ?`
    ).run(now, issueId);
    res.json({ ok: true });
  }
);

apiRouter.get('/admin/guests', requireRole(['admin']), (_req, res) => {
  const retentionDays = parseInt(getSetting('id_retention_days', '7'), 10) || 7;
  const guests = db
    .prepare(
      `SELECT g.id, g.full_name, g.address, g.contact_number, g.consent_accepted,
              g.consent_accepted_at, g.id_photo_path, g.selfie_photo_path,
              g.photos_deleted_at, g.created_at,
              b.booking_ref, b.check_in_date, b.check_out_date, b.source, r.room_number
       FROM guests g
       LEFT JOIN bookings b ON b.guest_id = g.id
       LEFT JOIN rooms r ON r.id = b.room_id
       ORDER BY g.created_at DESC`
    )
    .all() as Array<{
    id: number;
    full_name: string;
    address: string;
    contact_number: string;
    consent_accepted: number;
    consent_accepted_at: string | null;
    id_photo_path: string | null;
    selfie_photo_path: string | null;
    photos_deleted_at: string | null;
    created_at: string;
    booking_ref: string | null;
    check_in_date: string | null;
    check_out_date: string | null;
    source: string | null;
    room_number: string | null;
  }>;

  const formatted = guests.map((g) => ({
    id: g.id,
    full_name: g.full_name,
    address: g.address,
    contact_number: g.contact_number,
    consent_accepted: Boolean(g.consent_accepted),
    consent_accepted_at: g.consent_accepted_at,
    hasIdPhoto: Boolean(g.id_photo_path),
    hasSelfiePhoto: Boolean(g.selfie_photo_path),
    photosDeletedAt: g.photos_deleted_at,
    created_at: g.created_at,
    booking_ref: g.booking_ref,
    check_in_date: g.check_in_date,
    check_out_date: g.check_out_date,
    source: g.source,
    room_number: g.room_number,
    retentionDays,
  }));

  res.json({ guests: formatted });
});

apiRouter.get(
  '/admin/guests/:id/photo/:type',
  requireRole(['admin']),
  (req, res) => {
    const guestId = Number(req.params.id);
    const isSelfie = req.params.type === 'selfie';

    const row = db
      .prepare('SELECT id_photo_path, selfie_photo_path FROM guests WHERE id = ?')
      .get(guestId) as
      | { id_photo_path: string | null; selfie_photo_path: string | null }
      | undefined;

    const photoPath = isSelfie ? row?.selfie_photo_path : row?.id_photo_path;

    if (!row || !photoPath) {
      res.status(404).json({ error: 'Photo not found or already deleted by retention policy.' });
      return;
    }

    const safePath = resolveSafePhotoPath(photoPath);
    if (!safePath) {
      res.status(404).json({ error: 'Photo file no longer exists.' });
      return;
    }

    res.sendFile(safePath);
  }
);

apiRouter.post(
  '/admin/retention/cleanup',
  requireRole(['admin']),
  (_req, res) => {
    const result = runIdRetentionCleanup();
    res.json(result);
  }
);

apiRouter.patch('/admin/settings', requireRole(['admin']), (req, res) => {
  const { conciergePhone, idRetentionDays, housekeepingPin } = req.body || {};

  if (conciergePhone !== undefined) {
    setSetting('concierge_phone', String(conciergePhone).trim());
  }
  if (idRetentionDays !== undefined) {
    const days = Math.max(1, Math.min(365, parseInt(String(idRetentionDays), 10) || 7));
    setSetting('id_retention_days', String(days));
  }
  if (housekeepingPin !== undefined && String(housekeepingPin).trim().length >= 4) {
    setSetting('housekeeping_pin_hash', hashSecret(String(housekeepingPin).trim()));
  }

  res.json({ ok: true });
});
