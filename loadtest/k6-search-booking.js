// k6 Load Test Script for Safarsetu Search & Booking APIs
// Run: k6 run -e BASE_URL=http://127.0.0.1:3000 loadtest/k6-search-booking.js
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 25 },
    { duration: '1m', target: 100 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<350'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:3000';

export default function () {
  const health = http.get(`${BASE_URL}/api/health`);
  check(health, { 'health 200': (r) => r.status === 200 });

  const flights = http.get(`${BASE_URL}/api/flights?from=DEL&to=BOM&sort=price_asc`);
  check(flights, {
    'flights 200': (r) => r.status === 200,
    'flights cacheable': (r) => Boolean(r.headers['Cache-Control']),
  });

  const hotels = http.get(`${BASE_URL}/api/hotels?city=Goa&sort=rating`);
  check(hotels, { 'hotels 200': (r) => r.status === 200 });

  const sitemap = http.get(`${BASE_URL}/sitemap.xml`);
  check(sitemap, { 'sitemap 200': (r) => r.status === 200 });

  sleep(0.5);
}
