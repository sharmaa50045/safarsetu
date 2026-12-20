import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import type { BookingRecord } from '../../src/types/booking.ts';
import { formatPaise } from '../../src/utils/priceEngine.ts';

export async function generateBookingTicketPdf(booking: BookingRecord): Promise<Buffer> {
  const qrPayload = JSON.stringify({
    pnr: booking.pnr,
    id: booking.id,
    type: booking.type,
    status: booking.status,
    date: booking.snapshot.travelDate,
  });

  const qrPngBuffer = await QRCode.toBuffer(qrPayload, {
    type: 'png',
    width: 140,
    margin: 1,
    color: { dark: '#0B3B70', light: '#FFFFFF' },
  });

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header band
    doc.rect(0, 0, doc.page.width, 96).fill('#0B3B70');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(22).text('Safarsetu', 48, 30);
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#DBEAFE')
      .text(
        booking.type === 'hotel'
          ? 'HOTEL CONFIRMATION VOUCHER'
          : booking.type === 'package'
            ? 'HOLIDAY ITINERARY VOUCHER'
            : 'ELECTRONIC FLIGHT TICKET',
        48,
        58,
      );

    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor('#FFFFFF')
      .text(`PNR: ${booking.pnr}`, 380, 34, { align: 'right', width: 165 });
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#FDE68A')
      .text(`STATUS: ${booking.status}`, 380, 54, { align: 'right', width: 165 });

    // Itinerary + QR block
    doc.fillColor('#0F1E36').font('Helvetica-Bold').fontSize(15).text(booking.snapshot.title, 48, 122, { width: 350 });
    doc.font('Helvetica').fontSize(10).fillColor('#475569').text(booking.snapshot.subtitle, 48, 144, { width: 350 });
    doc.moveDown(0.5);
    doc.font('Helvetica').fontSize(10).fillColor('#0F1E36');
    doc.text(`Travel Date: ${booking.snapshot.travelDate}`, 48, 170);
    if (booking.snapshot.returnDate) {
      doc.text(`Return / Check-out: ${booking.snapshot.returnDate}`, 48, 186);
    }
    if (booking.snapshot.departureTime && booking.snapshot.arrivalTime) {
      doc.text(`Timings: ${booking.snapshot.departureTime} – ${booking.snapshot.arrivalTime}`, 48, 202);
    }
    if (booking.snapshot.baggageSummary) {
      doc.text(`Baggage: ${booking.snapshot.baggageSummary}`, 48, 218);
    }
    if (booking.seats.length > 0) {
      doc.text(`Selected Seats: ${booking.seats.join(', ')}`, 48, 234);
    }

    doc.image(qrPngBuffer, 430, 118, { width: 112 });
    doc.fontSize(8).fillColor('#64748B').text('Scan at check-in', 430, 234, { width: 112, align: 'center' });

    // Divider
    doc.moveTo(48, 262).lineTo(547, 262).strokeColor('#E2E8F0').lineWidth(1).stroke();

    // Travellers
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#0B3B70').text('Traveller Details', 48, 278);
    let y = 300;
    booking.travellers.forEach((tr, idx) => {
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#0F1E36')
        .text(`${idx + 1}. ${tr.title} ${tr.firstName} ${tr.lastName}`, 48, y);
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#475569')
        .text(
          `${tr.type.toUpperCase()} · ${tr.gender} · DOB ${tr.dateOfBirth} · ${tr.nationality}${tr.passportNumber ? ` · Passport ${tr.passportNumber}` : ''}`,
          62,
          y + 13,
        );
      y += 32;
    });

    // Contact
    y += 8;
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#0B3B70').text('Contact Information', 48, y);
    y += 18;
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#334155')
      .text(`Email: ${booking.contact.email}   |   Mobile: ${booking.contact.countryCode} ${booking.contact.phone}`, 48, y);

    if (booking.gstDetails?.gstNumber) {
      y += 15;
      doc.text(`GSTIN: ${booking.gstDetails.gstNumber} (${booking.gstDetails.companyName})`, 48, y);
    }

    // Fare Summary
    y += 28;
    doc.moveTo(48, y).lineTo(547, y).strokeColor('#E2E8F0').stroke();
    y += 14;
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#0B3B70').text('Payment Breakup', 48, y);
    y += 20;

    const money = (p: number) => formatPaise(p, 'INR').replace('₹', 'INR ');
    const rows: [string, string][] = [
      ['Base fare', money(booking.pricing.baseFarePaise)],
      ['Taxes & GST', money(booking.pricing.taxesPaise)],
      ['Add-ons & seats', money(booking.pricing.addOnsPaise)],
      ['Convenience fee', money(booking.pricing.convenienceFeePaise)],
    ];
    if (booking.pricing.fareTypeDiscountPaise > 0) {
      rows.push(['Fare type discount', `-${money(booking.pricing.fareTypeDiscountPaise)}`]);
    }
    if (booking.pricing.couponDiscountPaise > 0) {
      rows.push([`Coupon (${booking.pricing.couponCode || ''})`, `-${money(booking.pricing.couponDiscountPaise)}`]);
    }
    if (booking.pricing.walletRedeemedPaise > 0) {
      rows.push(['Wallet / rewards redeemed', `-${money(booking.pricing.walletRedeemedPaise)}`]);
    }

    doc.font('Helvetica').fontSize(9.5).fillColor('#334155');
    for (const [label, val] of rows) {
      doc.text(label, 48, y);
      doc.text(val, 400, y, { align: 'right', width: 145 });
      y += 16;
    }

    doc.moveTo(48, y + 4).lineTo(547, y + 4).strokeColor('#CBD5E1').stroke();
    y += 12;
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#0F1E36');
    doc.text('Total Payable', 48, y);
    doc.text(money(booking.pricing.totalPayablePaise), 400, y, { align: 'right', width: 145 });

    if (booking.payment?.reference) {
      y += 18;
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#475569')
        .text(
          `Payment Ref: ${booking.payment.reference} · Method: ${booking.payment.method.toUpperCase()}${booking.payment.maskedDetail ? ` (${booking.payment.maskedDetail})` : ''}`,
          48,
          y,
        );
    }

    // Terms & Conditions
    y = Math.max(y + 40, 680);
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#0B3B70').text('Terms & Conditions', 48, y);
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#64748B')
      .text(
        `1. Carry valid original government photo ID matching traveller names. 2. Cancellation policy: ${booking.snapshot.policiesSummary} 3. Safarsetu Travel Pvt. Ltd. · 24x7 Support: 1800-102-7237. Raw card credentials are never stored on our servers.`,
        48,
        y + 13,
        { width: 499, lineGap: 2 },
      );

    doc.end();
  });
}
