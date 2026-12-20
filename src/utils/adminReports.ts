import type { BookingRecord } from '../types/booking.ts';

export interface SalesReportRow {
  date: string;
  bookings: number;
  grossPaise: number;
  discountPaise: number;
  taxesPaise: number;
  netPaise: number;
}

export interface GstReportRow {
  category: 'flight' | 'hotel' | 'package';
  taxablePaise: number;
  gstRatePercent: number;
  cgstPaise: number;
  sgstPaise: number;
  totalGstPaise: number;
}

export interface CancellationReportRow {
  bookingId: string;
  pnr: string;
  type: string;
  customerEmail: string;
  paidPaise: number;
  feePaise: number;
  refundPaise: number;
  reason: string;
  date: string;
}

export interface CouponUsageRow {
  code: string;
  uses: number;
  discountPaise: number;
  grossSalesPaise: number;
}

export interface AgentPerformanceRow {
  agent: string;
  assigned: number;
  resolved: number;
  open: number;
  resolutionRatePct: number;
}

export function calcDeltaPct(current: number, previous: number): number {
  if (previous <= 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export function aggregateSalesReport(bookings: BookingRecord[]): SalesReportRow[] {
  const byDate = new Map<string, SalesReportRow>();
  for (const b of bookings) {
    if (b.status === 'FAILED') continue;
    const date = b.createdAt.slice(0, 10);
    const row = byDate.get(date) ?? {
      date,
      bookings: 0,
      grossPaise: 0,
      discountPaise: 0,
      taxesPaise: 0,
      netPaise: 0,
    };
    row.bookings += 1;
    row.grossPaise += b.pricing.subtotalPaise + b.pricing.addOnsPaise;
    row.discountPaise += b.pricing.couponDiscountPaise + b.pricing.fareTypeDiscountPaise;
    row.taxesPaise += b.pricing.taxesPaise;
    row.netPaise += b.pricing.totalPayablePaise;
    byDate.set(date, row);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function aggregateGstReport(
  bookings: BookingRecord[],
  rates = { flight: 5, hotel: 12, package: 5 },
): GstReportRow[] {
  const buckets: Record<'flight' | 'hotel' | 'package', { taxablePaise: number; totalGstPaise: number }> = {
    flight: { taxablePaise: 0, totalGstPaise: 0 },
    hotel: { taxablePaise: 0, totalGstPaise: 0 },
    package: { taxablePaise: 0, totalGstPaise: 0 },
  };
  for (const b of bookings) {
    if (b.status !== 'CONFIRMED') continue;
    const bucket = buckets[b.type];
    if (!bucket) continue;
    bucket.taxablePaise += b.pricing.subtotalPaise + b.pricing.addOnsPaise;
    bucket.totalGstPaise += b.pricing.taxesPaise;
  }
  return (['flight', 'hotel', 'package'] as const).map((category) => {
    const { taxablePaise, totalGstPaise } = buckets[category];
    const cgstPaise = Math.floor(totalGstPaise / 2);
    const sgstPaise = totalGstPaise - cgstPaise;
    return {
      category,
      taxablePaise,
      gstRatePercent: rates[category],
      cgstPaise,
      sgstPaise,
      totalGstPaise,
    };
  });
}

export function aggregateCancellationReport(bookings: BookingRecord[]): CancellationReportRow[] {
  return bookings
    .filter((b) => b.status === 'CANCELLED' || b.status === 'REFUNDED')
    .map((b) => ({
      bookingId: b.id,
      pnr: b.pnr,
      type: b.type,
      customerEmail: b.contact.email,
      paidPaise: b.pricing.totalPayablePaise,
      feePaise: b.cancellation?.cancellationFeePaise ?? 0,
      refundPaise: b.cancellation?.refundAmountPaise ?? 0,
      reason: b.cancellation?.reason ?? 'Not specified',
      date: (b.cancellation?.cancelledAt ?? b.updatedAt).slice(0, 10),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function aggregateCouponUsage(bookings: BookingRecord[]): CouponUsageRow[] {
  const byCode = new Map<string, CouponUsageRow>();
  for (const b of bookings) {
    const code = b.pricing.couponCode;
    if (!code || b.status === 'FAILED') continue;
    const row = byCode.get(code) ?? { code, uses: 0, discountPaise: 0, grossSalesPaise: 0 };
    row.uses += 1;
    row.discountPaise += b.pricing.couponDiscountPaise;
    row.grossSalesPaise += b.pricing.totalPayablePaise;
    byCode.set(code, row);
  }
  return [...byCode.values()].sort((a, b) => b.uses - a.uses);
}

export function aggregateAgentPerformance(
  tickets: { assignedTo: string | null; status: string }[],
): AgentPerformanceRow[] {
  const byAgent = new Map<string, { assigned: number; resolved: number; open: number }>();
  for (const t of tickets) {
    const agent = t.assignedTo || 'Unassigned';
    const row = byAgent.get(agent) ?? { assigned: 0, resolved: 0, open: 0 };
    row.assigned += 1;
    if (t.status === 'RESOLVED') row.resolved += 1;
    else row.open += 1;
    byAgent.set(agent, row);
  }
  return [...byAgent.entries()]
    .map(([agent, stats]) => ({
      agent,
      ...stats,
      resolutionRatePct: stats.assigned ? Math.round((stats.resolved / stats.assigned) * 100) : 0,
    }))
    .sort((a, b) => b.resolved - a.resolved);
}

// Neutralize CSV formula injection for Excel/Sheets safety
export function sanitizeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsvString(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(sanitizeCsvCell).join(','));
  }
  return lines.join('\n');
}
