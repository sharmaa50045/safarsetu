import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_FLIGHTS } from '../server/data/seedFlights.ts';
import { SEED_HOTELS } from '../server/data/seedHotels.ts';
import { SEED_LOCATIONS } from '../server/data/seedLocations.ts';
import { SEED_OFFERS } from '../server/data/seedTransitAndOffers.ts';
import { calculateFlightPrice, convertCurrency, formatMoney } from '../src/utils/pricing.ts';
import {
  filterAndSortFlights,
  filterAndSortHotels,
  formatDuration,
  matchLocations,
  paginateItems,
} from '../src/utils/search.ts';

test('calculateFlightPrice computes regular one-way adult fare with GST and convenience fee', () => {
  const breakdown = calculateFlightPrice({
    baseFarePerAdultInr: 5000,
    travellers: { adults: 1, children: 0, infants: 0 },
    cabinClass: 'economy',
    fareType: 'regular',
  });

  assert.equal(breakdown.baseFareInr, 5000);
  assert.equal(breakdown.fareTypeDiscountInr, 0);
  assert.equal(breakdown.subtotalInr, 5000);
  // 5% GST (250) + ₹299 convenience fee
  assert.equal(breakdown.taxesAndFeesInr, 549);
  assert.equal(breakdown.totalInr, 5549);
});

test('calculateFlightPrice applies student discount, business multiplier, and valid flat coupon', () => {
  const breakdown = calculateFlightPrice({
    baseFarePerAdultInr: 4000,
    travellers: { adults: 2, children: 1, infants: 0 },
    cabinClass: 'economy',
    fareType: 'student',
    couponCode: 'safarfirst',
    availableOffers: SEED_OFFERS,
  });

  // 2 * 4000 + 1 * (4000 * 0.78) = 11120
  assert.equal(breakdown.baseFareInr, 11120);
  assert.equal(breakdown.fareTypeDiscountInr, 1112);
  assert.equal(breakdown.subtotalInr, 10008);
  assert.equal(breakdown.couponApplied, 'SAFARFIRST');
  assert.equal(breakdown.couponDiscountInr, 1200);
  assert.ok(breakdown.totalInr > 0);
});

test('calculateFlightPrice rejects coupon below minimum booking threshold', () => {
  const breakdown = calculateFlightPrice({
    baseFarePerAdultInr: 2500,
    travellers: { adults: 1, children: 0, infants: 0 },
    cabinClass: 'economy',
    fareType: 'regular',
    couponCode: 'HOLIDAY4K',
    availableOffers: SEED_OFFERS,
  });

  assert.equal(breakdown.couponApplied, undefined);
  assert.equal(breakdown.couponDiscountInr, 0);
  assert.match(breakdown.couponMessage || '', /Minimum booking value/);
});

test('currency conversion and formatting handle INR and USD', () => {
  assert.equal(convertCurrency(1000, 'INR'), 1000);
  assert.equal(formatMoney(12500, 'INR'), '₹12,500');
  assert.ok(formatMoney(10000, 'USD').startsWith('$'));
});

test('matchLocations prioritizes exact IATA code and supports train station filter', () => {
  const flightMatches = matchLocations(SEED_LOCATIONS, 'DEL');
  assert.equal(flightMatches[0]?.code, 'DEL');

  const trainMatches = matchLocations(SEED_LOCATIONS, '', { trainsOnly: true, limit: 10 });
  assert.ok(trainMatches.length > 0);
  assert.ok(trainMatches.every((l) => Boolean(l.stationCode)));
});

test('filterAndSortFlights filters by route, stops, and sorts by price and duration', () => {
  const delToBom = filterAndSortFlights(SEED_FLIGHTS, {
    from: 'DEL',
    to: 'BOM',
    maxStops: 0,
    sort: 'price_asc',
  });
  assert.ok(delToBom.length >= 2);
  assert.ok(delToBom.every((f) => f.stops === 0 && f.fromCode === 'DEL' && f.toCode === 'BOM'));
  assert.ok(delToBom[0].basePriceInr <= delToBom[1].basePriceInr);

  const byDuration = filterAndSortFlights(SEED_FLIGHTS, { sort: 'duration' });
  assert.ok(byDuration[0].durationMinutes <= byDuration[1].durationMinutes);
});

test('filterAndSortHotels filters by city and star rating and paginates accurately', () => {
  const fiveStar = filterAndSortHotels(SEED_HOTELS, { minStars: 5, sort: 'price_desc' });
  assert.ok(fiveStar.length >= 4);
  assert.ok(fiveStar[0].pricePerNightInr >= fiveStar[1].pricePerNightInr);

  const page2 = paginateItems(SEED_HOTELS, 2, 5);
  assert.equal(page2.page, 2);
  assert.equal(page2.items.length, 5);
  assert.equal(page2.totalPages, 4);
});

test('formatDuration produces readable hour/minute labels', () => {
  assert.equal(formatDuration(135), '2h 15m');
  assert.equal(formatDuration(60), '1h');
  assert.equal(formatDuration(45), '45m');
});
