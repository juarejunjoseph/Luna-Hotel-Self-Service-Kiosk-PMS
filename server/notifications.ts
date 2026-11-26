import { db, getSetting } from './db.ts';

export async function dispatchConciergeAlert(
  bookingId: number,
  message: string
): Promise<{ channels: string[] }> {
  const channels: string[] = ['dashboard'];
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  const semaphoreKey = process.env.SEMAPHORE_API_KEY?.trim();
  const conciergePhone =
    process.env.CONCIERGE_PHONE?.trim() ||
    getSetting('concierge_phone', '+63 917 555 0199');

  if (botToken && chatId) {
    try {
      const resp = await fetch(
        `https://api.telegram.org/bot${botToken}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: `Luna Hotel Concierge Alert\n${message}`,
          }),
          signal: AbortSignal.timeout(5000),
        }
      );
      if (resp.ok) channels.push('telegram');
    } catch {
      // Keep dashboard alert active even if external network fails
    }
  }

  if (semaphoreKey && conciergePhone) {
    try {
      const body = new URLSearchParams({
        apikey: semaphoreKey,
        number: conciergePhone,
        message: `Luna Hotel: ${message}`,
      });
      const resp = await fetch('https://api.semaphore.co/api/v4/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(5000),
      });
      if (resp.ok) channels.push('sms');
    } catch {
      // Keep dashboard alert active even if external SMS fails
    }
  }

  db.prepare(
    `INSERT INTO concierge_alerts (booking_id, channel, message, status, created_at)
     VALUES (?, ?, ?, 'open', ?)`
  ).run(bookingId, channels.join(', '), message, new Date().toISOString());

  return { channels };
}
