import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { db, getManilaDate, getSetting } from './db.ts';

const ID_PHOTOS_DIR = path.resolve(process.cwd(), 'data', 'id_photos');

if (!fs.existsSync(ID_PHOTOS_DIR)) {
  fs.mkdirSync(ID_PHOTOS_DIR, { recursive: true });
}

export function saveBase64Photo(
  dataUrl: string,
  prefix: 'id' | 'selfie'
): string | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;

  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error('Image exceeds 5MB limit');
  }

  const fileName = `${prefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const resolved = path.resolve(ID_PHOTOS_DIR, fileName);
  if (!resolved.startsWith(ID_PHOTOS_DIR + path.sep)) {
    throw new Error('Invalid file path');
  }

  fs.writeFileSync(resolved, buffer);
  return fileName;
}

export function resolveSafePhotoPath(fileName: string): string | null {
  if (!fileName || fileName.includes('/') || fileName.includes('\\')) {
    return null;
  }
  const resolved = path.resolve(ID_PHOTOS_DIR, fileName);
  if (!resolved.startsWith(ID_PHOTOS_DIR + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolved)) {
    return null;
  }
  return resolved;
}

export function runIdRetentionCleanup(): { purgedGuests: number; deletedFiles: number } {
  const retentionDays = Math.max(
    1,
    parseInt(getSetting('id_retention_days', '7'), 10) || 7
  );
  const cutoffDate = getManilaDate(-retentionDays);

  // Find guests whose latest booking checked out on or before cutoffDate (or created_at older than retentionDays if no booking)
  const candidates = db
    .prepare(
      `SELECT g.id, g.id_photo_path, g.selfie_photo_path, g.created_at,
              MAX(b.check_out_date) as latest_checkout
       FROM guests g
       LEFT JOIN bookings b ON b.guest_id = g.id
       WHERE (g.id_photo_path IS NOT NULL OR g.selfie_photo_path IS NOT NULL)
         AND g.photos_deleted_at IS NULL
       GROUP BY g.id`
    )
    .all() as Array<{
    id: number;
    id_photo_path: string | null;
    selfie_photo_path: string | null;
    created_at: string;
    latest_checkout: string | null;
  }>;

  let purgedGuests = 0;
  let deletedFiles = 0;
  const now = new Date().toISOString();

  const markDeleted = db.prepare(
    `UPDATE guests
     SET id_photo_path = NULL, selfie_photo_path = NULL, photos_deleted_at = ?
     WHERE id = ?`
  );

  for (const guest of candidates) {
    const referenceDate = guest.latest_checkout || guest.created_at.slice(0, 10);
    if (referenceDate <= cutoffDate) {
      for (const file of [guest.id_photo_path, guest.selfie_photo_path]) {
        if (file) {
          const safePath = resolveSafePhotoPath(file);
          if (safePath) {
            fs.unlinkSync(safePath);
            deletedFiles++;
          }
        }
      }
      markDeleted.run(now, guest.id);
      purgedGuests++;
    }
  }

  return { purgedGuests, deletedFiles };
}
