export const COOKIE_CONSENT_KEY = 'ss_cookie_consent_v1';

export interface CookieConsentState {
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  decidedAt: string;
}

export function getCookieConsent(): CookieConsentState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CookieConsentState;
    return parsed && typeof parsed.analytics === 'boolean' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCookieConsent(consent: Omit<CookieConsentState, 'decidedAt' | 'necessary'>) {
  if (typeof window === 'undefined') return;
  const full: CookieConsentState = {
    necessary: true,
    analytics: Boolean(consent.analytics),
    marketing: Boolean(consent.marketing),
    decidedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(full));
  } catch {
    // ignore storage quota errors
  }
}

export type AnalyticsEventName =
  | 'search'
  | 'view_item'
  | 'add_to_cart'
  | 'begin_checkout'
  | 'purchase';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function trackEvent(event: AnalyticsEventName, params: Record<string, unknown> = {}) {
  if (typeof window === 'undefined') return;
  const consent = getCookieConsent();
  if (!consent?.analytics) return; // Strictly respect DPDP / GDPR analytics consent
  if (typeof window.gtag === 'function') {
    window.gtag('event', event, params);
  }
}
