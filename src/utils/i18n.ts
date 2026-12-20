import type { LanguageCode, TravelMode } from '../types/travel.ts';

export const COPY: Record<
  LanguageCode,
  {
    brand: string;
    nav: Record<TravelMode, string>;
    myTrips: string;
    loginCta: string;
    heroHeadline: string;
    heroSubtitle: string;
    searchButton: Record<TravelMode, string>;
    recentSearches: string;
    clear: string;
    dealsTitle: string;
    dealsSubtitle: string;
    destinationsTitle: string;
    destinationsSubtitle: string;
    packagesTitle: string;
    packagesSubtitle: string;
    whyTitle: string;
    whySubtitle: string;
    testimonialsTitle: string;
    appTitle: string;
    appSubtitle: string;
    newsletterTitle: string;
    newsletterSubtitle: string;
    subscribe: string;
    startingAt: string;
    copyCode: string;
    copied: string;
  }
> = {
  en: {
    brand: 'Safarsetu',
    nav: {
      flights: 'Flights',
      hotels: 'Hotels',
      holidays: 'Holidays',
      trains: 'Trains',
      cabs: 'Cabs',
      bus: 'Bus',
    },
    myTrips: 'My Trips',
    loginCta: 'Login / Sign Up',
    heroHeadline: 'Every journey across India, priced honestly.',
    heroSubtitle: 'Compare flights, stays, trains, cabs, and curated holidays with transparent taxes and instant confirmations.',
    searchButton: {
      flights: 'Search Flights',
      hotels: 'Search Hotels',
      holidays: 'Search Packages',
      trains: 'Search Trains',
      cabs: 'Search Cabs',
      bus: 'Search Buses',
    },
    recentSearches: 'Recent searches',
    clear: 'Clear',
    dealsTitle: 'Active offers and coupon codes',
    dealsSubtitle: 'Tap any code to copy it for checkout across flights, hotels, and seasonal holidays.',
    destinationsTitle: 'Popular destinations right now',
    destinationsSubtitle: 'Direct routes and hand-picked stays with lowest upcoming fares.',
    packagesTitle: 'Curated holiday packages',
    packagesSubtitle: 'Flexible itineraries with flights, verified hotels, and private local transfers.',
    whyTitle: 'Why travellers book with Safarsetu',
    whySubtitle: 'Built around clear pricing, responsive human support, and dependable Indian payment rails.',
    testimonialsTitle: 'Notes from recent travellers',
    appTitle: 'Plan and modify trips on the go',
    appSubtitle: 'Live flight status alerts, offline boarding passes, and one-tap UPI refunds on iOS and Android.',
    newsletterTitle: 'Weekly fare drops, zero clutter',
    newsletterSubtitle: 'Get quiet email alerts when domestic and international fares hit seasonal lows.',
    subscribe: 'Subscribe',
    startingAt: 'Starting @',
    copyCode: 'Copy code',
    copied: 'Copied',
  },
  hi: {
    brand: 'सफ़रसेतु',
    nav: {
      flights: 'उड़ानें',
      hotels: 'होटल',
      holidays: 'हॉलिडे',
      trains: 'ट्रेनें',
      cabs: 'कैब',
      bus: 'बस',
    },
    myTrips: 'मेरी यात्राएं',
    loginCta: 'लॉगिन / साइन अप',
    heroHeadline: 'भारत की हर यात्रा, पारदर्शी किराए के साथ।',
    heroSubtitle: 'उड़ानें, होटल, ट्रेनें, कैब और हॉलिडे पैकेज की तुलना करें — बिना छुपे शुल्क और तुरंत पुष्टि के साथ।',
    searchButton: {
      flights: 'उड़ान खोजें',
      hotels: 'होटल खोजें',
      holidays: 'पैकेज खोजें',
      trains: 'ट्रेन खोजें',
      cabs: 'कैब खोजें',
      bus: 'बस खोजें',
    },
    recentSearches: 'हाल की खोजें',
    clear: 'हटाएं',
    dealsTitle: 'चालू ऑफ़र और कूपन कोड',
    dealsSubtitle: 'उड़ानों, होटलों और हॉलिडे बुकिंग पर छूट पाने के लिए कोई भी कोड कॉपी करें।',
    destinationsTitle: 'लोकप्रिय गंतव्य',
    destinationsSubtitle: 'सीधी उड़ानों और चुनिंदा होटलों के सबसे कम आगामी किराए।',
    packagesTitle: 'चुनिंदा हॉलिडे पैकेज',
    packagesSubtitle: 'फ्लाइट, सत्यापित होटल और निजी लोकल ट्रांसफर के साथ आसान यात्रा कार्यक्रम।',
    whyTitle: 'यात्री सफ़रसेतु क्यों चुनते हैं',
    whySubtitle: 'साफ़ कीमतें, 24×7 हिंदी/अंग्रेज़ी सहायता और भरोसेमंद भारतीय भुगतान विकल्प।',
    testimonialsTitle: 'यात्रियों के अनुभव',
    appTitle: 'यात्रा के दौरान हर अपडेट हाथ में',
    appSubtitle: 'लाइव फ्लाइट अलर्ट, ऑफ़लाइन ई-टिकट और तुरंत UPI रिफंड अब iOS और Android पर।',
    newsletterTitle: 'सप्ताह के सबसे कम किराए पाएं',
    newsletterSubtitle: 'जब भी घरेलू या अंतरराष्ट्रीय किराए कम हों, सीधे ईमेल पर सूचना पाएं।',
    subscribe: 'सदस्यता लें',
    startingAt: 'शुरुआत @',
    copyCode: 'कोड कॉपी करें',
    copied: 'कॉपी हो गया',
  },
};
