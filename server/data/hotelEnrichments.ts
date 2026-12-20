import type {
  Hotel,
  HotelPolicies,
  HotelReview,
  HotelRoom,
  HolidayPackage,
  PackageTheme,
} from '../../src/types/travel.ts';

const REVIEW_POOL = [
  {
    author: 'Priya Menon',
    city: 'Mumbai',
    travellerType: 'Family' as const,
    rating: 5,
    date: 'November 2026',
    title: 'Calm setting and attentive staff',
    comment: 'Rooms matched the photos accurately, check-in took under five minutes, and breakfast had strong regional options.',
  },
  {
    author: 'Siddharth Rao',
    city: 'Bengaluru',
    travellerType: 'Couple' as const,
    rating: 5,
    date: 'October 2026',
    title: 'Worth every rupee',
    comment: 'Spotless linen, quiet corridors, and effortless airport pickup arranged by the front desk.',
  },
  {
    author: 'Neha Bansal',
    city: 'New Delhi',
    travellerType: 'Business' as const,
    rating: 4,
    date: 'September 2026',
    title: 'Reliable Wi-Fi and great location',
    comment: 'Smooth desk setup for morning calls and easy cab access. Evening room service was slightly slow on Sunday.',
  },
  {
    author: 'Karanveer Gill',
    city: 'Chandigarh',
    travellerType: 'Solo' as const,
    rating: 4,
    date: 'August 2026',
    title: 'Warm hospitality, neat property',
    comment: 'Liked the late check-out flexibility and clean common areas. Would return for a longer weekend.',
  },
  {
    author: 'Farah Siddiqui',
    city: 'Hyderabad',
    travellerType: 'Family' as const,
    rating: 5,
    date: 'July 2026',
    title: 'Kids loved the pool and courtyard',
    comment: 'Very safe neighbourhood and staff helped arrange a child-friendly day sightseeing cab without upselling.',
  },
];

export const EXTRA_HOTELS: Hotel[] = [
  {
    id: 'ht-017',
    name: 'Fort Kochi Spice Courtyard',
    city: 'Kochi',
    locality: 'Princess Street, Fort Kochi',
    state: 'Kerala',
    starRating: 4,
    guestRating: 4.7,
    reviewCount: 498,
    pricePerNightInr: 6200,
    originalPriceInr: 7900,
    amenities: ['Wi-Fi', 'Breakfast Included', 'Pool', 'AC', 'Parking'],
    propertyType: 'Heritage',
    accentTheme: 'backwater',
    freeCancellation: true,
    payAtHotel: true,
    breakfastIncluded: true,
    coordinates: { lat: 9.9658, lng: 76.2421 },
    description: 'Restored merchant bungalow walking distance from art cafés and the harbour promenade.',
  },
  {
    id: 'ht-018',
    name: 'Aravalli Stepwell Boutique',
    city: 'Jaipur',
    locality: 'Bani Park',
    state: 'Rajasthan',
    starRating: 3,
    guestRating: 4.4,
    reviewCount: 612,
    pricePerNightInr: 3650,
    originalPriceInr: 4900,
    amenities: ['Wi-Fi', 'AC', 'Breakfast Included', 'Parking'],
    propertyType: 'Boutique',
    accentTheme: 'heritage',
    freeCancellation: true,
    payAtHotel: true,
    breakfastIncluded: true,
    coordinates: { lat: 26.9296, lng: 75.7905 },
    description: 'Sunlit courtyard stay near Jaipur Junction offering calm rooms and home-style thalis.',
  },
  {
    id: 'ht-019',
    name: 'Palolem Palm Sanctuary',
    city: 'Goa',
    locality: 'Palolem Beach, South Goa',
    state: 'Goa',
    starRating: 4,
    guestRating: 4.5,
    reviewCount: 785,
    pricePerNightInr: 5400,
    originalPriceInr: 7100,
    amenities: ['Wi-Fi', 'Pool', 'AC', 'Parking', 'Beach Access'],
    propertyType: 'Resort',
    accentTheme: 'coastal',
    freeCancellation: true,
    payAtHotel: false,
    breakfastIncluded: false,
    coordinates: { lat: 15.01, lng: 74.0232 },
    description: 'Relaxed palm-shaded cottages two minutes from Palolem’s crescent swimming bay.',
  },
  {
    id: 'ht-020',
    name: 'Lutyens Garden Suites',
    city: 'New Delhi',
    locality: 'Aerocity',
    state: 'Delhi NCR',
    starRating: 4,
    guestRating: 4.5,
    reviewCount: 1094,
    pricePerNightInr: 6900,
    originalPriceInr: 8600,
    amenities: ['Wi-Fi', 'Pool', 'Breakfast Included', 'AC', 'Parking', 'Airport Shuttle'],
    propertyType: 'Business',
    accentTheme: 'skyline',
    freeCancellation: true,
    payAtHotel: true,
    breakfastIncluded: true,
    coordinates: { lat: 28.5504, lng: 77.1213 },
    description: 'Sound-insulated contemporary suites five minutes from Indira Gandhi International Airport.',
  },
];

export function enrichHotel(hotel: Hotel, index: number): Hotel {
  const base = hotel.pricePerNightInr;
  const amenities = Array.from(new Set([...hotel.amenities, 'Free Wi-Fi', 'AC']));
  const payAtHotel = hotel.payAtHotel ?? index % 2 === 0;

  const gallery = [
    hotel.imageUrl || '',
    hotel.accentTheme === 'coastal'
      ? '/src/assets/images/dest_goa_coast_1797736305990.jpg'
      : hotel.accentTheme === 'heritage'
        ? '/src/assets/images/dest_jaipur_palace_1797736306627.jpg'
        : hotel.accentTheme === 'mountain'
          ? '/src/assets/images/dest_ladakh_mountains_1797736305432.jpg'
          : hotel.accentTheme === 'backwater'
            ? '/src/assets/images/dest_kerala_backwaters_1797736305079.jpg'
            : '/src/assets/images/dest_dubai_skyline_1797736306364.jpg',
    '/src/assets/images/hero_india_travel_1797736303931.jpg',
  ].filter(Boolean);

  const uniqueGallery = Array.from(new Set(gallery));

  const rooms: HotelRoom[] = [
    {
      id: `${hotel.id}-rm-1`,
      name: 'Deluxe King Room',
      areaSqft: 310,
      bedType: '1 King Bed',
      maxAdults: 2,
      maxChildren: 1,
      basePricePerNightInr: base,
      roomsLeft: 4,
      features: ['High-speed Wi-Fi', 'Rain shower', 'Work desk', 'Smart TV'],
      mealPlans: [
        { id: 'room-only', label: 'Room Only', addonPerNightInr: 0 },
        { id: 'breakfast', label: 'Breakfast Included', addonPerNightInr: 650 },
        { id: 'half-board', label: 'Breakfast + Dinner', addonPerNightInr: 1650 },
      ],
    },
    {
      id: `${hotel.id}-rm-2`,
      name: 'Premier Balcony Suite',
      areaSqft: 460,
      bedType: '1 King Bed + Daybed',
      maxAdults: 3,
      maxChildren: 1,
      basePricePerNightInr: Math.round(base * 1.32),
      roomsLeft: 3,
      features: ['Private balcony', 'Bathtub', 'Espresso station', 'Late check-out'],
      mealPlans: [
        { id: 'room-only', label: 'Room Only', addonPerNightInr: 0 },
        { id: 'breakfast', label: 'Breakfast Included', addonPerNightInr: 750 },
        { id: 'half-board', label: 'Breakfast + Dinner', addonPerNightInr: 1850 },
      ],
    },
    {
      id: `${hotel.id}-rm-3`,
      name: 'Family Interconnected Suite',
      areaSqft: 640,
      bedType: '1 King + 2 Twin Beds',
      maxAdults: 4,
      maxChildren: 2,
      basePricePerNightInr: Math.round(base * 1.68),
      roomsLeft: 2,
      features: ['Two bathrooms', 'Sitting lounge', 'Complimentary airport drop', 'Mini fridge'],
      mealPlans: [
        { id: 'breakfast', label: 'Breakfast Included', addonPerNightInr: 0 },
        { id: 'half-board', label: 'Breakfast + Dinner', addonPerNightInr: 2200 },
      ],
    },
  ];

  const reviews: HotelReview[] = REVIEW_POOL.map((rev, rIdx) => ({
    ...rev,
    id: `${hotel.id}-rev-${rIdx + 1}`,
    rating: hotel.starRating === 5 ? Math.max(4, rev.rating) : rev.rating,
    helpfulCount: 6 + ((index * 3 + rIdx * 5) % 24),
  }));

  const policies: HotelPolicies = {
    checkIn: '2:00 PM IST',
    checkOut: '11:00 AM IST',
    cancellation: hotel.freeCancellation
      ? 'Free cancellation up to 48 hours before check-in. 1-night fee thereafter.'
      : 'Non-refundable promotional rate. Date changes may incur supplier charges.',
    idProof: 'Valid government photo ID required at check-in (Aadhaar, Passport, Driving Licence).',
    children: 'Children under 6 stay free using existing bedding. Extra beds on request.',
    pets: hotel.propertyType === 'Homestay' ? 'Pets allowed with advance notice.' : 'Pets are not permitted.',
  };

  return {
    ...hotel,
    amenities,
    payAtHotel,
    gallery: uniqueGallery,
    rooms,
    reviews,
    policies,
  };
}

const PACKAGE_THEME_MAP: Record<string, PackageTheme> = {
  'pkg-001': 'Honeymoon',
  'pkg-002': 'Heritage',
  'pkg-003': 'Honeymoon',
  'pkg-004': 'Adventure',
  'pkg-005': 'Family',
  'pkg-006': 'Honeymoon',
  'pkg-007': 'Adventure',
  'pkg-008': 'Family',
  'pkg-009': 'Honeymoon',
  'pkg-010': 'Adventure',
  'pkg-011': 'Family',
  'pkg-012': 'Wellness',
};

export function enrichPackage(pkg: HolidayPackage): HolidayPackage {
  const theme = pkg.theme || PACKAGE_THEME_MAP[pkg.id] || 'Family';
  const hotelsCovered = pkg.hotelsCovered || [
    {
      name: `${pkg.destination} Signature Stay`,
      city: pkg.destination,
      starRating: pkg.startingPriceInr > 30000 ? 5 : 4,
      nights: Math.max(2, pkg.nights - 1),
    },
    ...(pkg.nights >= 4
      ? [
          {
            name: `${pkg.destination} Heritage Retreat`,
            city: pkg.destination,
            starRating: 4,
            nights: 1,
          },
        ]
      : []),
  ];
  return { ...pkg, theme, hotelsCovered };
}
