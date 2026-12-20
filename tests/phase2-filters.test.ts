import assert from 'node:assert/strict';
import test from 'node:test';
import { EXTRA_HOTELS, enrichHotel, enrichPackage } from '../server/data/hotelEnrichments.ts';
import { SEED_FLIGHTS } from '../server/data/seedFlights.ts';
import { SEED_HOTELS } from '../server/data/seedHotels.ts';
import { SEED_PACKAGES } from '../server/data/seedPackages.ts';
import {
  filterAndSortFlights,
  filterAndSortHotels,
  filterAndSortPackages,
} from '../src/utils/search.ts';

const ENRICHED_HOTELS = [...SEED_HOTELS, ...EXTRA_HOTELS].map((h, i) => enrichHotel(h, i));
const ENRICHED_PACKAGES = SEED_PACKAGES.map((p) => enrichPackage(p));

test('Phase 2 seed counts meet targets (30 flights, 20 hotels, 12 packages)', () => {
  assert.equal(SEED_FLIGHTS.length, 30);
  assert.equal(ENRICHED_HOTELS.length, 20);
  assert.equal(ENRICHED_PACKAGES.length, 12);
  assert.ok(ENRICHED_HOTELS.every((h) => (h.rooms?.length || 0) >= 3));
  assert.ok(ENRICHED_HOTELS.every((h) => (h.reviews?.length || 0) >= 5));
});

test('filterAndSortFlights supports allowedStops buckets, time slots, and refundable filter', () => {
  const twoStops = filterAndSortFlights(SEED_FLIGHTS, { allowedStops: [2] });
  assert.ok(twoStops.length >= 1);
  assert.ok(twoStops.every((f) => f.stops >= 2));

  const nightDepartures = filterAndSortFlights(SEED_FLIGHTS, { departureSlot: 'night' });
  assert.ok(nightDepartures.length >= 1);
  assert.ok(
    nightDepartures.every((f) => {
      const h = Number(f.departureTime.split(':')[0]);
      return h >= 21 || h < 5;
    }),
  );

  const morningRefundable = filterAndSortFlights(SEED_FLIGHTS, {
    departureSlot: 'morning',
    refundableOnly: true,
    sort: 'departure',
  });
  assert.ok(morningRefundable.length >= 2);
  assert.ok(morningRefundable.every((f) => f.refundable));
  assert.ok(morningRefundable[0].departureTime <= morningRefundable[1].departureTime);
});

test('filterAndSortHotels filters by amenities, locality, rating, free cancellation, and payAtHotel', () => {
  const poolAndBreakfast = filterAndSortHotels(ENRICHED_HOTELS, {
    amenities: ['Pool', 'Breakfast'],
    minRating: 4.5,
    sort: 'popularity',
  });
  assert.ok(poolAndBreakfast.length >= 3);
  assert.ok(poolAndBreakfast[0].reviewCount >= poolAndBreakfast[1].reviewCount);

  const payAtHotelOnly = filterAndSortHotels(ENRICHED_HOTELS, {
    payAtHotelOnly: true,
    freeCancelOnly: true,
  });
  assert.ok(payAtHotelOnly.length >= 1);
  assert.ok(payAtHotelOnly.every((h) => h.payAtHotel && h.freeCancellation));

  const localityMatch = filterAndSortHotels(ENRICHED_HOTELS, {
    locality: 'Cavelossim',
  });
  assert.equal(localityMatch.length, 1);
  assert.equal(localityMatch[0].city, 'Goa');
});

test('filterAndSortPackages filters by theme, duration, maxPrice, and sorts by rating', () => {
  const honeymoon = filterAndSortPackages(ENRICHED_PACKAGES, {
    theme: 'Honeymoon',
    sort: 'rating',
  });
  assert.ok(honeymoon.length >= 3);
  assert.ok(honeymoon.every((p) => p.theme === 'Honeymoon'));
  assert.ok(honeymoon[0].rating >= honeymoon[1].rating);

  const budgetShort = filterAndSortPackages(ENRICHED_PACKAGES, {
    duration: 'short',
    maxPrice: 20000,
    sort: 'price_asc',
  });
  assert.ok(budgetShort.length >= 2);
  assert.ok(budgetShort.every((p) => p.nights <= 4 && p.startingPriceInr <= 20000));
});
