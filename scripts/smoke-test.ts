// Post-deploy smoke test: verifies health, SEO endpoints, security headers, and public search APIs.
// Usage: APP_URL=https://staging.safarsetu.example npx tsx scripts/smoke-test.ts

const baseUrl = (process.env.APP_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');

async function assertEndpoint(path: string, check: (res: Response, body: string) => void) {
  const url = `${baseUrl}${path}`;
  const res = await fetch(url, { redirect: 'manual' });
  const body = await res.text();
  check(res, body);
  console.log(`PASS ${path} -> ${res.status}`);
}

async function run() {
  await assertEndpoint('/api/health', (res, body) => {
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!body.includes('"ok":true')) throw new Error('Health response missing ok:true');
    if (!res.headers.get('x-request-id')) throw new Error('Missing X-Request-Id header');
  });

  await assertEndpoint('/api/flights?from=DEL&to=BOM', (res, body) => {
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!body.includes('items')) throw new Error('Missing flight items');
  });

  await assertEndpoint('/api/hotels?city=Goa', (res) => {
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  });

  await assertEndpoint('/robots.txt', (res, body) => {
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!body.includes('Disallow: /admin')) throw new Error('robots.txt must disallow /admin');
  });

  await assertEndpoint('/sitemap.xml', (res, body) => {
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!body.includes('sitemapindex')) throw new Error('Expected sitemap index XML');
  });

  await assertEndpoint('/api/admin/payments', (res) => {
    if (res.status !== 401) throw new Error(`Expected 401 for unauthenticated admin endpoint, got ${res.status}`);
  });

  console.log('All post-deploy smoke checks passed.');
}

run().catch((err) => {
  console.error('Smoke test FAILED:', err);
  process.exit(1);
});
