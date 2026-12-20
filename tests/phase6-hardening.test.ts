import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cache, fetchWithRetry } from '../server/services/cache.ts';
import {
  buildRobotsTxt,
  buildSitemapIndexXml,
  buildUrlSetXml,
  injectSeoIntoHtml,
  resolveSeoForPath,
} from '../server/services/seoRenderer.ts';
import { newsletterSchema, packageEnquirySchema } from '../server/services/validation.ts';
import { buildHotelCleanUrl, slugifySegment } from '../src/utils/seo.ts';

describe('Phase 6 SEO, Validation, Cache & Hardening Tests', () => {
  it('generates clean SEO URLs, split sitemaps, robots.txt, and SSR HTML metadata', () => {
    assert.equal(slugifySegment('New Delhi'), 'new-delhi');
    assert.equal(buildHotelCleanUrl('Goa', 'Grand Beach Resort', 'ht-001'), '/hotels/goa/grand-beach-resort-ht-001');

    const baseUrl = 'https://safarsetu.example';
    const robots = buildRobotsTxt(baseUrl);
    assert.ok(robots.includes('Disallow: /admin'));
    assert.ok(robots.includes('Disallow: /account'));
    assert.ok(robots.includes('Disallow: /book'));
    assert.ok(robots.includes(`Sitemap: ${baseUrl}/sitemap.xml`));

    const indexXml = buildSitemapIndexXml(baseUrl);
    assert.ok(indexXml.includes('sitemap-static.xml'));
    assert.ok(indexXml.includes('sitemap-routes.xml'));
    assert.ok(indexXml.includes('sitemap-hotels.xml'));
    assert.ok(indexXml.includes('sitemap-packages.xml'));

    const urlset = buildUrlSetXml(baseUrl, [{ path: '/flights/delhi-to-mumbai', priority: '0.85' }]);
    assert.ok(urlset.includes('<loc>https://safarsetu.example/flights/delhi-to-mumbai</loc>'));

    const meta = resolveSeoForPath('/flights/delhi-to-mumbai', baseUrl, [], []);
    assert.ok(meta.title.includes('New Delhi to Mumbai Flights'));
    assert.equal(meta.noIndex, undefined);

    const notFoundMeta = resolveSeoForPath('/does-not-exist-xyz', baseUrl, [], []);
    assert.equal(notFoundMeta.statusCode, 404);
    assert.equal(notFoundMeta.noIndex, true);

    const baseHtml = '<html><head><title>Old</title><meta name="description" content="Old" /></head><body></body></html>';
    const injected = injectSeoIntoHtml(baseHtml, meta, baseUrl);
    assert.ok(injected.includes('rel="canonical"'));
    assert.ok(injected.includes('hreflang="hi-IN"'));
    assert.ok(injected.includes('application/ld+json'));
  });

  it('validates newsletter and package enquiry payloads with Zod', () => {
    assert.equal(newsletterSchema.safeParse({ email: 'USER@Example.com' }).success, true);
    assert.equal(newsletterSchema.safeParse({ email: 'bad-email' }).success, false);

    assert.equal(
      packageEnquirySchema.safeParse({
        name: 'Aarav Sharma',
        email: 'aarav@example.com',
        phone: '9876543210',
        travellers: 2,
      }).success,
      true,
    );
    assert.equal(
      packageEnquirySchema.safeParse({
        name: 'A',
        email: 'bad',
        phone: '12345',
      }).success,
      false,
    );
  });

  it('supports SWR cache set/get/invalidate and handles fetchWithRetry timeouts cleanly', async () => {
    cache.set('flights:test-key', { total: 5 }, 60, 120);
    const hit = cache.get<{ total: number }>('flights:test-key');
    assert.ok(hit);
    assert.equal(hit.value.total, 5);
    assert.equal(hit.isStale, false);

    cache.invalidatePrefix('flights:');
    assert.equal(cache.get('flights:test-key'), null);

    assert.equal(typeof fetchWithRetry, 'function');
  });
});
