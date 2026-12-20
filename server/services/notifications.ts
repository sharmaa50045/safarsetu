import nodemailer from 'nodemailer';
import type { BookingRecord } from '../../src/types/booking.ts';
import { formatPaise } from '../../src/utils/priceEngine.ts';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createTransport() {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  // Safe mock/console transport when SMTP credentials are not configured
  return nodemailer.createTransport({ jsonTransport: true });
}

const transporter = createTransport();

export async function sendBookingConfirmationNotifications(booking: BookingRecord): Promise<{
  emailTo: string;
  smsTo: string;
  sentAt: string;
}> {
  const safeTitle = escapeHtml(booking.snapshot.title);
  const safePnr = escapeHtml(booking.pnr);
  const safeTotal = formatPaise(booking.pricing.totalPayablePaise, 'INR');
  const safeDate = escapeHtml(booking.snapshot.travelDate);

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#0F1E36;">
      <h2 style="color:#0B3B70;">Booking Confirmed · ${safePnr}</h2>
      <p>Your Safarsetu reservation is confirmed.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tr><td style="padding:6px 0;color:#475569;">Itinerary</td><td style="padding:6px 0;font-weight:700;">${safeTitle}</td></tr>
        <tr><td style="padding:6px 0;color:#475569;">Travel Date</td><td style="padding:6px 0;">${safeDate}</td></tr>
        <tr><td style="padding:6px 0;color:#475569;">Travellers</td><td style="padding:6px 0;">${booking.travellers.length}</td></tr>
        <tr><td style="padding:6px 0;color:#475569;">Amount Paid</td><td style="padding:6px 0;font-weight:700;">${escapeHtml(safeTotal)}</td></tr>
      </table>
      <p style="font-size:12px;color:#64748B;">Please carry a valid government photo ID during travel.</p>
    </div>
  `;

  const text = `Safarsetu Booking Confirmed (${booking.pnr})\nItinerary: ${booking.snapshot.title}\nDate: ${booking.snapshot.travelDate}\nTotal Paid: ${safeTotal}`;

  await transporter.sendMail({
    from: process.env.SMTP_FROM || 'bookings@safarsetu.example',
    to: booking.contact.email,
    subject: `Safarsetu Confirmation — ${booking.pnr}`,
    text,
    html,
  });

  const smsTo = `${booking.contact.countryCode}${booking.contact.phone}`;
  const smsBody = `Safarsetu: Booking ${booking.pnr} confirmed for ${booking.snapshot.title} on ${booking.snapshot.travelDate}. Paid ${safeTotal}.`;

  // Console log for mock/development preview only (no card/sensitive PII logged)
  if (process.env.NODE_ENV !== 'test') {
    console.log(`[Mock Email] -> ${booking.contact.email} | Subject: Safarsetu Confirmation — ${booking.pnr}`);
    console.log(`[Mock SMS]   -> ${smsTo} | ${smsBody}`);
  }

  return {
    emailTo: booking.contact.email,
    smsTo,
    sentAt: new Date().toISOString(),
  };
}
